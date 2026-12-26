// 📂 plugins/grupo-contador.js
// 🏆 CONTADOR ULTRA V3.2
// SOCIAL PERFORMANCE EDITION
// WHATSAPP-BOT · Node.js 24 · Baileys ESM

import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { LRUCache } from 'lru-cache'
import { z } from 'zod'
import pino from 'pino'
import pTimeout from 'p-timeout'
import writeFileAtomic from 'write-file-atomic'
import { parsePhoneNumberFromString } from 'libphonenumber-js'

const logger = pino({ name: 'CONTADOR V3.2' })
const logError = (scope, error) => logger.warn({
    scope, type: error?.name, code: error?.code
}, 'No se pudo completar la operación')

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxRanking: 10,
    // Meta por integrante, acumulada desde el último reset.
    metaPremio: 2000,
    mostrarPremio: true, // false: oculta TODO lo relacionado con el premio.
    // No se envían avisos automáticos ni se entregan premios desde el bot.
    cacheRoles: 15000,
    maxRoles: 500,
    cacheNegativa: 15000,
    maxDuplicados: 20000,
    tiempoDuplicados: 10 * 60 * 1000,
    intervaloGuardado: 15000,
    maxCache: 5000,
    cacheIdentidad: 5 * 60 * 1000,
    timeoutLid: 1500
}

const FILE = path.resolve(
    './database/contador-mensajes.json'
)

const KEY = Symbol.for(
    'whatsapp-bot.contador.v10'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        db: null,
        modificado: false,
        timer: null,
        duplicados: new Map(),
        identidades: new Map(),
        generaciones: new Map()
    }
}

const memoria = globalThis[KEY]
if (!(memoria.resolviendo instanceof Map)) memoria.resolviendo = new Map()
// Compartir buffers y cachés con recargas, sin cambiar el contrato que usa
// RESET ABSOLUTO: db/modificado/timer/generaciones.
function lru(previous, max, ttl) {
    if (previous instanceof LRUCache) return previous
    const next = new LRUCache({ max, ttl })
    if (previous instanceof Map) {
        for (const [key,value] of previous) {
            if (typeof value === 'number') {
                const remaining = ttl - (Date.now() - value)
                if (remaining > 0) next.set(key, value, {ttl:remaining})
            } else if (value?.expira > Date.now()) {
                next.set(key, value, {ttl:Math.min(ttl,value.expira-Date.now())})
            }
        }
    }
    return next
}
memoria.duplicados = lru(memoria.duplicados,CONFIG.maxDuplicados,CONFIG.tiempoDuplicados)
memoria.identidades = lru(memoria.identidades,CONFIG.maxCache,CONFIG.cacheIdentidad)
if (!(memoria.rolesCache instanceof LRUCache)) memoria.rolesCache = new LRUCache({max:CONFIG.maxRoles,ttl:CONFIG.cacheRoles})
if (!(memoria.consultasRoles instanceof Map)) memoria.consultasRoles = new Map()
const indices = new WeakMap()
const memberIndexes = new WeakMap()
let validated = null
const recordSchema = z.object({
    mensajes:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    ids:z.array(z.string()).optional()
}).passthrough()
const dbSchema = z.object({
    grupos:z.record(z.string(),z.object({
        usuarios:z.record(z.string(),recordSchema)
    }).passthrough())
}).passthrough()
function validateDB(data) {
    if(!dbSchema.safeParse(data).success)throw Error('Base de datos del contador inválida')
    if(Object.keys(data.grupos).some(key=>['__proto__','prototype','constructor'].includes(key)))throw Error('Grupo de contador inválido')
    for(const group of Object.values(data.grupos)){
        if(Object.keys(group.usuarios).some(key=>['__proto__','prototype','constructor'].includes(key)))throw Error('Registro de contador inválido')
    }
    validated=data
    return data
}

// ============================================================
// 📁 BASE DE DATOS
// ============================================================

function cargarDB() {
    if (memoria.db) {
        return validated===memoria.db?memoria.db:validateDB(memoria.db)
    }
    if (!fs.existsSync(FILE)) {
        memoria.db = validateDB({version:1,grupos:{}})
        return memoria.db
    }
    memoria.db = validateDB(JSON.parse(fs.readFileSync(FILE,'utf8')))
    return memoria.db
}

// Escritura atómica síncrona deliberada: RESET ABSOLUTO V3.3 reemplaza
// memoria.db y el archivo en un paso síncrono; un guardado antiguo en vuelo
// no debe restaurar los registros ya eliminados.
function guardarDB() {
    if (!memoria.modificado || !memoria.db) return true
    try {
        fs.mkdirSync(path.dirname(FILE),{recursive:true})
        writeFileAtomic.sync(FILE,JSON.stringify(memoria.db,null,2),{mode:0o600})
        memoria.modificado=false
        return true
    } catch(error) {
        logError('guardado',error)
        return false
    }
}

function marcarGuardado() {

    memoria.modificado = true

    if (memoria.timer) return

    memoria.timer = setTimeout(() => {

        memoria.timer = null

        guardarDB()

        if (memoria.modificado) {
            marcarGuardado()
        }

    }, CONFIG.intervaloGuardado)

    memoria.timer.unref?.()
}

function obtenerGrupo(jid) {

    const db = cargarDB()

    if (!db.grupos[jid]) {

        db.grupos[jid] = {
            inicio: Date.now(),
            usuarios: {}
        }
    }

    return db.grupos[jid]
}

function obtenerChat(jid) {

    if (!global.db?.data) return null

    if (!global.db.data.chats) {
        global.db.data.chats = {}
    }

    if (!global.db.data.chats[jid]) {
        global.db.data.chats[jid] = {}
    }

    return global.db.data.chats[jid]
}

// ============================================================
// 👤 NORMALIZACIÓN PN / LID
// ============================================================

function normalizarJid(value, dominio = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d -]+$/.test(jid)) jid = jid.replace(/\D/g, '') + '@' + dominio

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function obtenerIds(...values) {

    return [...new Set(
        values
            .flat(Infinity)
            .map(value => normalizarJid(value))
            .filter(Boolean)
    )]
}

function identidadValida(ids) {

    const pn = ids.filter(
        id => id.endsWith('@s.whatsapp.net')
    )

    const lid = ids.filter(
        id => id.endsWith('@lid')
    )

    return ids.length > 0 &&
        pn.length <= 1 &&
        lid.length <= 1
}

function coinciden(a, b) {

    return a.some(id => b.includes(id))
}

async function conTimeout(promesa, tiempo) {
    try {
        return await pTimeout(Promise.resolve(promesa),{milliseconds:tiempo,fallback:()=>null})
    } catch { return null }
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES
// ============================================================

function guardarIdentidad(ids) {
    if (!identidadValida(ids)) return []
    const ahora = Date.now()
    // Una asociación conflictiva no debe fusionar estadísticas.
    if (ids.length === 2 && ids.some(id => {
        const previo = memoria.identidades.get(id)
        return previo?.expira > ahora && previo.ids?.length === 2 &&
            !identidadValida(obtenerIds(ids, previo.ids))
    })) return []

    for (const id of ids) {
        const previo = memoria.identidades.get(id)
        if (ids.length === 1 && previo?.expira > ahora && previo.ids?.length === 2) {
            return previo.ids
        }
        memoria.identidades.delete(id)
        const ttl=ids.length===2?CONFIG.cacheIdentidad:CONFIG.cacheNegativa
        memoria.identidades.set(id,{ids,expira:ahora+ttl},{ttl})
    }

    return ids
}

async function resolverIdentidad(conn, m) {
    // La clave original del mensaje tiene prioridad sobre el serializer.
    // No relacionar un LID con un PN inventado por coincidencia de dígitos.
    const primary=normalizarJid(m.key?.participant)||normalizarJid(m.sender)
    if(!primary)return []
    const base=obtenerIds(primary,m.key?.participantAlt,m.key?.participantPn,
        normalizarJid(m.key?.participantLid,'lid'),
        normalizarJid(m.sender)===primary?m.senderAlt:null,
        normalizarJid(m.sender)===primary?m.senderPn:null,
        normalizarJid(m.sender)===primary?normalizarJid(m.senderLid,'lid'):null)
    if (!identidadValida(base)) return []
    if (base.length===2) return guardarIdentidad(base)

    const jid = base[0]
    const cache = memoria.identidades.get(jid)
    if (cache?.expira > Date.now() && cache.ids.includes(jid) && identidadValida(cache.ids)) {
        return cache.ids
    }

    const pendiente = memoria.resolviendo.get(jid)
    if (pendiente?.conn === conn) return pendiente.tarea
    const tarea = (async () => {
        const mapping = conn?.signalRepository?.lidMapping
        const esLid = jid.endsWith('@lid')
        const dominio = esLid ? 's.whatsapp.net' : 'lid'
        const method = esLid ? mapping?.getPNForLID : mapping?.getLIDForPN
        let ids = base
        if (typeof method === 'function') {
            try {
                const result = await conTimeout(
                    Promise.resolve().then(() => method.call(mapping, jid)),
                    CONFIG.timeoutLid
                )
                const par = normalizarJid(result, dominio)
                if (par && par.endsWith('@' + dominio)) {
                    const candidato = obtenerIds(jid, par)
                    if (identidadValida(candidato)) ids = candidato
                }
            } catch {}
        }
        return guardarIdentidad(ids)
    })()
    memoria.resolviendo.set(jid, { conn, tarea })
    try { return await tarea }
    finally {
        if (memoria.resolviendo.get(jid)?.tarea === tarea) memoria.resolviendo.delete(jid)
    }
}

// ============================================================
// 🛡️ PROTECCIÓN CONTRA DUPLICADOS
// ============================================================

// Reservar antes de cualquier await. Solo liberar ante fallo transitorio,
// no cuando el autor no es elegible ni cuando ocurrió un reset.
function reservarMensaje(m) {
    const id=m.key?.id||m.id
    if(!id)return null
    const key=m.chat+':'+id
    if(memoria.duplicados.has(key))return null
    memoria.duplicados.set(key,Date.now())
    return key
}

// ============================================================
// 📨 VALIDAR MENSAJES
// ============================================================

function mensajeValido(m) {

    if (!m?.isGroup) return false

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) {
        return false
    }

    if (m.fromMe || m.key?.fromMe) {
        return false
    }

    if (Number(m.messageStubType)) {
        return false
    }

    let contenido = m.message

    if (!contenido) return false

    for (let i = 0; i < 5; i++) {

        const interno =
            contenido.ephemeralMessage?.message ||
            contenido.viewOnceMessage?.message ||
            contenido.viewOnceMessageV2?.message ||
            contenido.viewOnceMessageV2Extension?.message ||
            contenido.documentWithCaptionMessage?.message

        if (!interno) break

        contenido = interno
    }

    const tiposValidos = [
        'conversation',
        'extendedTextMessage',
        'imageMessage',
        'videoMessage',
        'audioMessage',
        'stickerMessage',
        'documentMessage',
        'contactMessage',
        'contactsArrayMessage',
        'locationMessage',
        'liveLocationMessage',
        'pollCreationMessage',
        'pollCreationMessageV2',
        'pollCreationMessageV3',
        'buttonsResponseMessage',
        'listResponseMessage',
        'interactiveResponseMessage',
        'templateButtonReplyMessage',
        'eventMessage'
    ]

    return tiposValidos.some(
        tipo => Boolean(contenido[tipo])
    )
}

// ============================================================
// 📊 REGISTRAR MENSAJES
// ============================================================

function getIndex(grupo) {
    let index=indices.get(grupo)
    if(index?.source===grupo.usuarios)return index.aliases
    const aliases=new Map()
    for(const [key,row] of Object.entries(grupo.usuarios)){
        for(const id of obtenerIds(key,row.ids||[])){
            if(!aliases.has(id))aliases.set(id,new Set())
            aliases.get(id).add(key)
        }
    }
    indices.set(grupo,{source:grupo.usuarios,aliases})
    return aliases
}
function registrarMensaje(grupo,ids,sender) {
    if(!identidadValida(ids))return false
    const usuarios=grupo.usuarios,index=getIndex(grupo),all=new Set(ids),keys=new Set()
    for(const id of all){
        for(const key of index.get(id)||[]){
            if(keys.has(key)||!usuarios[key])continue
            keys.add(key)
            for(const alias of obtenerIds(key,usuarios[key].ids||[]))all.add(alias)
            if(!identidadValida([...all]))return false
        }
    }
    const todosIds=[...all]
    const clave=todosIds.find(id=>id.endsWith('@s.whatsapp.net'))||todosIds[0]
    let cantidad=1,primero=Date.now()
    for(const key of keys){
        const row=usuarios[key]
        if(!Number.isSafeInteger(row.mensajes)||row.mensajes<0)return false
        cantidad+=row.mensajes
        if(!Number.isSafeInteger(cantidad))return false
        const date=Number(row.primero)
        if(Number.isFinite(date)&&date>0)primero=Math.min(primero,date)
    }
    // No perder registros ante una contradicción: sólo mutar tras validar todo.
    for(const key of keys){
        for(const id of obtenerIds(key,usuarios[key].ids||[])){
            const set=index.get(id)
            set?.delete(key)
            if(set&&!set.size)index.delete(id)
        }
        delete usuarios[key]
    }
    usuarios[clave]={ids:todosIds,mencion:normalizarJid(sender)||clave,mensajes:cantidad,primero,ultimo:Date.now()}
    for(const id of todosIds){
        if(!index.has(id))index.set(id,new Set())
        index.get(id).add(clave)
    }
    marcarGuardado()
    return true
}

// ============================================================
// 📈 OBTENER RANKING
// ============================================================

// Roles actuales: caché breve para el contador, consulta fresca para rankings.
const roles = memoria.rolesCache
const consultasRoles = memoria.consultasRoles
function idsPersona(p) {
    if (typeof p === 'string') return obtenerIds(p)
    return obtenerIds(p?.id, p?.jid, p?.phoneNumber, p?.pn,
        normalizarJid(p?.lid,'lid'))
}
function idsOwners() {
    return obtenerIds((Array.isArray(global.owner) ? global.owner : [global.owner]).map(o =>
        Array.isArray(o) ? o[0] : typeof o === 'object' && o ? o.id || o.number || o.numero || o.jid : o))
}
async function rolesGrupo(conn, jid, fresco = false) {
    const previo = roles.get(jid)
    const ownerSignature=idsOwners().sort().join('|')
    if (!fresco && previo?.conn === conn && previo.vence > Date.now() && previo.ownerSignature===ownerSignature) return previo.lista
    const pendiente = consultasRoles.get(jid)
    if (pendiente?.conn === conn) return pendiente.tarea
    const tarea = (async () => {
        const meta = await conTimeout(Promise.resolve().then(() => conn.groupMetadata(jid)), 8000)
        if (!Array.isArray(meta?.participants) || !meta.participants.length) throw new Error('Roles no disponibles')
        const protegidos = obtenerIds(idsOwners(), idsPersona(conn.user), meta.owner, meta.ownerPn)
        for(const p of meta.participants){
            const ids=idsPersona(p)
            if(identidadValida(ids)&&ids.length===2){
                guardarIdentidad(ids)
                if(ids.some(id=>protegidos.includes(id)))protegidos.push(...ids)
            }
        }
        const lista = []
        for (const p of meta.participants) {
            const ids = idsPersona(p)
            if (!identidadValida(ids)) continue
            const admin = p.admin === true || ['admin', 'superadmin'].includes(p.admin) || p.isAdmin === true || p.isSuperAdmin === true
            lista.push({ ids, admin })
            if (admin) protegidos.push(...ids)
        }
        // Resolver solo identidades protegidas, no todos los miembros.
        // Consultar únicamente identidades protegidas sin par conocido.
        const paired=new Set(meta.participants.flatMap(p=>{
            const refs=idsPersona(p)
            return identidadValida(refs)&&refs.length===2?refs:[]
        }))
        const unicos=[...new Set(protegidos)].filter(id=>!paired.has(id))
        for (let i=0;i<unicos.length;i+=12) {
            const res=await Promise.all(unicos.slice(i,i+12).map(id=>resolverIdentidad(conn,{sender:id})))
            protegidos.push(...res.flat())
        }
        const excluidos = [...new Set(protegidos)]
        const comunes = lista.filter(p => !p.admin && !coinciden(p.ids, excluidos)).map(p => p.ids)
        roles.set(jid, {conn, lista: comunes, ownerSignature, vence: Date.now() + CONFIG.cacheRoles})
        return comunes
    })()
    consultasRoles.set(jid, {conn, tarea})
    try { return await tarea } finally {
        if (consultasRoles.get(jid)?.tarea === tarea) consultasRoles.delete(jid)
    }
}
function memberIndex(comunes) {
    if(memberIndexes.has(comunes))return memberIndexes.get(comunes)
    const map=new Map()
    for(const refs of comunes) {
        for(const id of refs) {
            if(!map.has(id))map.set(id,new Set())
            map.get(id).add(refs)
        }
    }
    memberIndexes.set(comunes,map)
    return map
}
function participanteComun(ids, comunes) {
    if (!identidadValida(ids) || coinciden(ids, idsOwners())) return null
    const index=memberIndex(comunes)
    const candidatos=[...new Set(ids.flatMap(id=>[...(index.get(id)||[])]))]
    if (candidatos.length !== 1 || !identidadValida(obtenerIds(ids, candidatos[0]))) return null
    return candidatos[0]
}

function miembroComun(ids, comunes) {
    return Boolean(participanteComun(ids, comunes))
}

function obtenerRanking(grupo, comunes) {
    const resultados = new Map()
    const miembros=memberIndex(comunes)
    for (const [jid, usuario] of Object.entries(grupo.usuarios || {})) {
        if (!usuario || typeof usuario !== 'object') continue
        const cantidad = Number(usuario.mensajes)
        if (!Number.isSafeInteger(cantidad) || cantidad <= 0) continue
        const ids = obtenerIds(jid, usuario.ids || [])
        if(!identidadValida(ids)||coinciden(ids,idsOwners()))continue
        const candidatos=[...new Set(ids.flatMap(id=>[...(miembros.get(id)||[])]))]
        if(candidatos.length!==1||!identidadValida(obtenerIds(ids,candidatos[0])))continue
        const miembro=candidatos[0]
        const clave = miembro.find(id => id.endsWith('@s.whatsapp.net')) || miembro[0]
        const anterior = resultados.get(clave)
        const unidos = obtenerIds(ids, miembro, anterior?.ids || [])
        if (!identidadValida(unidos)) continue
        const total=cantidad+(anterior?.mensajes||0)
        if(!Number.isSafeInteger(total))continue

        const primero = Number(usuario.primero) || 0
        const ultimo = Number(usuario.ultimo) || 0
        resultados.set(clave, {
            jid: clave,
            // La dirección real del participante en este grupo, no un alias antiguo.
            mencion: miembro[0],
            ids: unidos,
            mensajes: total,
            primero: anterior?.primero && primero ? Math.min(anterior.primero, primero) : primero || anterior?.primero || 0,
            ultimo: Math.max(ultimo, anterior?.ultimo || 0)
        })
    }
    return [...resultados.values()].sort((a, b) =>
        b.mensajes - a.mensajes || a.primero - b.primero || a.jid.localeCompare(b.jid)
    )
}

function formato(numero) {

    return Number(numero || 0)
        .toLocaleString('es-UY')
}

function fecha(timestamp) {

    if (!timestamp) return 'Sin actividad'

    return new Date(timestamp)
        .toLocaleString('es-UY', {
            timeZone: 'America/Montevideo',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        })
}

function etiqueta(jid) {

    return '@' + jid.split('@')[0]
}

// ============================================================
// 🎨 PRESENTACIÓN
// ============================================================

const linea = '━━━━━━━━━━━━━━━━━━━━━━'

function panel(titulo, cuerpo) {
    return `╭━━━〔 ${titulo} 〕
┃ 🤖 WhatsApp-Bot
╰━━━━━━━━━━━━━━━━━━━━━━

${cuerpo}`
}

function metaActiva() {
    return CONFIG.mostrarPremio === true &&
        Number.isSafeInteger(CONFIG.metaPremio) && CONFIG.metaPremio > 0
}

function premio() {
    if (!metaActiva()) return ''
    return `╭─〔 🎁 *PREMIO SORPRESA* 〕
│ 🎯 Meta individual: *${formato(CONFIG.metaPremio)} mensajes*
│ Quien alcance la meta recibirá un
│ premio sorpresa.
╰─ _¡Participá sin hacer spam!_`
}

function progreso(cantidad) {
    if (!metaActiva()) return ''
    const meta = CONFIG.metaPremio
    const porc = Math.min(100, Math.max(0, cantidad / meta * 100))
    const llenos = Math.floor(porc / 10)
    const barra = '█'.repeat(llenos) + '░'.repeat(10 - llenos)

    return `🎯 *Progreso:* ${formato(cantidad)} / ${formato(meta)}
${barra} *${Math.floor(porc)}%*
${cantidad >= meta ? '🎁 *¡Meta alcanzada!*' : 'Faltan *' + formato(meta - cantidad) + '* mensajes.'}`
}

function estadoContador(chat) {
    return chat.contador === true ? '🟢 Activado' : '🔴 En pausa'
}

function sumarRanking(ranking) {
    return ranking.reduce((suma, p) => suma + p.mensajes, 0)
}

function resumen(ranking, comunes, chat, grupo) {
    const total = sumarRanking(ranking)
    const n = ranking.length
    const metas = metaActiva()
        ? '\n🎁 Alcanzaron la meta: *' + formato(ranking.filter(p => p.mensajes >= CONFIG.metaPremio).length) + '*'
        : ''
    return `📊 *RESUMEN DEL GRUPO*
📨 Mensajes totales: *${formato(total)}*
👥 Integrantes activos: *${formato(n)} / ${formato(comunes.length)}*
📈 Promedio por integrante activo: *${formato(n ? Math.round(total / n) : 0)}*${metas}
⚙️ Contador: ${estadoContador(chat)}
📅 Desde: ${fecha(grupo.inicio)}`
}

function porcentaje(cantidad, total) {
    return (total > 0 ? cantidad / total * 100 : 0).toLocaleString('es-UY', {
        minimumFractionDigits: 1, maximumFractionDigits: 1
    }) + '%'
}

function conBloques(...partes) {
    return partes.filter(Boolean).join('\n\n' + linea + '\n\n')
}

// ============================================================
// 🚀 COMANDOS PRINCIPALES — SOLO OWNERS
// ============================================================

function requestedMember(m,text) {
    const ctx=m.message?.extendedTextMessage?.contextInfo||m.msg?.contextInfo||m.contextInfo
    const mentions=obtenerIds(ctx?.mentionedJid||[],m.mentionedJid||[])
    if(mentions.length)return mentions
    const raw=String(text||'').trim()
    if(raw){
        if(!/^\+?[\d ()-]+$/.test(raw))return []
        const num=raw.replace(/\D/g,'')
        if(num.length<7||num.length>15||num.startsWith('0'))return []
        const parsed=parsePhoneNumberFromString('+'+num,{extract:false})
        return parsed?.isPossible()?obtenerIds(parsed.number):[]
    }
    const q=m.quoted
    if(q||ctx?.stanzaId){
        const chat=m.chat
        if([q?.chat,q?.key?.remoteJid,ctx?.remoteJid].filter(id=>String(id||'').endsWith('@g.us')).some(id=>id!==chat))return []
        const qid=q?.key?.id||q?.id
        if(qid&&ctx?.stanzaId&&qid!==ctx.stanzaId)return []
        const primary=normalizarJid(ctx?.participant||q?.key?.participant||q?.sender)
        return obtenerIds(primary,
            normalizarJid(ctx?.participant)===primary?ctx?.participantAlt:null,
            normalizarJid(q?.key?.participant)===primary?q?.key?.participantAlt:null,
            normalizarJid(q?.sender)===primary?q?.senderAlt:null)
    }
    return null
}
const handler = async (m, { conn, command, isOwner, isROwner, usedPrefix = '.', text = '' }) => {
    if (!conn || !m.isGroup || typeof m.chat !== 'string' || !m.chat.endsWith('@g.us')) return
    if (!isOwner && !isROwner && !m.key?.fromMe && !m.fromMe) return

    const chat = obtenerChat(m.chat)
    if (!chat) return
    const cmd = String(command || '').toLowerCase()
    const p = usedPrefix || '.'

    try {
        if (cmd === 'contador') {
            const grupo = obtenerGrupo(m.chat)
            // El estado se puede modificar incluso si falla la consulta de estadísticas.
            chat.contador = chat.contador !== true
            memoria.generaciones.set(m.chat, (memoria.generaciones.get(m.chat) || 0) + 1)
            marcarGuardado()
            let datos
            try {
                const comunes = await rolesGrupo(conn, m.chat, true)
                const actual = obtenerGrupo(m.chat)
                datos = resumen(obtenerRanking(actual, comunes), comunes, chat, actual)
            } catch {
                datos = `⚙️ Contador: ${estadoContador(chat)}
⚠️ Estadísticas temporalmente no disponibles.`
            }

            return conn.sendMessage(m.chat, {
                text: panel('📊 *CONTADOR DE ACTIVIDAD*', conBloques(
                    chat.contador === true ? '✅ *Contador activado.*' : '💤 *Contador en pausa.*\nLos datos se conservan.',
                    chat.contador === true ? premio() : '',
                    datos,
                    `🏆 ${p}topmensajes — Ranking
👑 ${p}masactivo — Líder
👤 ${p}mismensajes @usuario — Consultar
🗑️ ${p}resetcontador — Reiniciar`
                ))
            })
        }

        if (cmd === 'resetcontador') {
            const db = cargarDB()
            const anterior = db.grupos[m.chat]
            // Guardar sólo el grupo afectado, incluidos mensajes todavía en memoria.
            if(anterior&&Object.keys(anterior.usuarios).length){
                const dir=path.resolve('database/contador-backups')
                fs.mkdirSync(dir,{recursive:true,mode:0o700})
                writeFileAtomic.sync(path.join(dir,randomUUID()+'.json'),
                    JSON.stringify({grupo:m.chat,fecha:new Date().toISOString(),datos:anterior},null,2),{mode:0o600})
            }
            memoria.generaciones.set(m.chat, (memoria.generaciones.get(m.chat) || 0) + 1)
            db.grupos[m.chat] = { inicio: Date.now(), usuarios: {} }
            memoria.modificado = true
            guardarDB()
            if (memoria.modificado) {
                marcarGuardado()
                return m.reply('⚠️ Estadísticas reiniciadas en memoria. El guardado sigue pendiente.')
            }

            return conn.sendMessage(m.chat, {
                text: panel('♻️ *ESTADÍSTICAS REINICIADAS*', conBloques(
                    chat.contador === true ? premio() : '',
                    `📨 Mensajes: *0*
👥 Integrantes con actividad: *0*
⚙️ Contador: ${estadoContador(chat)}`
                ))
            })
        }

        const comunes = await rolesGrupo(conn, m.chat, true)
        // Leer la versión actual tras la espera de metadatos; RESET ABSOLUTO
        // puede haber sustituido todo el objeto en memoria.
        const grupo = obtenerGrupo(m.chat)
        const ranking = obtenerRanking(grupo, comunes)
        const total = sumarRanking(ranking)

        if (/^(mismensajes|mismsg)$/.test(cmd)) {
            const solicitado=requestedMember(m,text)
            let refs=solicitado===null?await resolverIdentidad(conn,m):solicitado
            if (!identidadValida(refs)) return m.reply('⚠️ Mencioná o citá a un único integrante.')
            let miembro = participanteComun(refs, comunes)
            if (!miembro && refs.length === 1) {
                refs = await resolverIdentidad(conn, { sender: refs[0] })
                miembro = participanteComun(refs, comunes)
            }
            if (!miembro) {
                return m.reply(`⚠️ Solo se contabilizan integrantes comunes.
Mencioná a uno o respondé a su mensaje: *${p}mismensajes*.`)
            }

            const vigente=obtenerRanking(obtenerGrupo(m.chat),comunes)
            const posicion = vigente.findIndex(u => coinciden(u.ids, miembro))
            const usuario = vigente[posicion]
            const cantidad = usuario?.mensajes || 0
            return conn.sendMessage(m.chat, {
                text: panel('👤 *ACTIVIDAD DEL USUARIO*', conBloques(
                    progreso(cantidad),
                    `👤 ${etiqueta(miembro[0])}
📨 Mensajes: *${formato(cantidad)}*
🏆 Posición: *${posicion >= 0 ? (posicion + 1) + ' de ' + vigente.length : 'Sin posición'}*
📊 Participación: *${porcentaje(cantidad, sumarRanking(vigente))}*
🕐 Última actividad: ${fecha(usuario?.ultimo)}`,
                    `⚙️ Contador: ${estadoContador(chat)}`
                )),
                mentions: [miembro[0]]
            })
        }

        if (!ranking.length) {
            return conn.sendMessage(m.chat, {
                text: panel('📊 *ACTIVIDAD DEL GRUPO*', conBloques(
                    chat.contador === true ? premio() : '',
                    'Todavía no hay mensajes registrados de integrantes comunes.',
                    resumen(ranking, comunes, chat, grupo)
                ))
            })
        }

        if (/^(topmensajes|topmsg|rankingmensajes)$/.test(cmd)) {
            const top = ranking.slice(0, CONFIG.maxRanking)
            const medallas = ['🥇', '🥈', '🥉']
            const listado = top.map((u, i) => {
                const puesto = medallas[i] || `*${String(i + 1).padStart(2, '0')}.*`
                const logro = metaActiva() && u.mensajes >= CONFIG.metaPremio
                    ? ' · 🎁 Meta alcanzada' : ''
                return `${puesto} ${etiqueta(u.mencion)}\n   📨 *${formato(u.mensajes)} mensajes* · ${porcentaje(u.mensajes,total)}${logro}`
            }).join('\n\n')
            const primero = top[0]
            const segundo = ranking[1]
            const diferencia = segundo ? '\n📈 Ventaja del líder: *' + formato(primero.mensajes - segundo.mensajes) + ' mensajes*' : ''
            return conn.sendMessage(m.chat, {
                text: panel('🏆 *RANKING DE ACTIVIDAD*', conBloques(
                    metaActiva() ? premio() + '\n\n📈 *Así va el líder*\n' + progreso(primero.mensajes) : '',
                    `🏅 *TOP ${top.length} — MÁS ACTIVOS*\n\n${listado}`,
                    resumen(ranking, comunes, chat, grupo) + diferencia
                )),
                mentions: [...new Set(top.map(u => u.mencion))]
            })
        }

        if (/^(masactivo|másactivo)$/.test(cmd)) {
            const primero = ranking[0]
            const segundo = ranking[1]
            return conn.sendMessage(m.chat, {
                text: panel('👑 *USUARIO MÁS ACTIVO*', conBloques(
                    progreso(primero.mensajes),
                    `🥇 ${etiqueta(primero.mencion)}
📨 Mensajes: *${formato(primero.mensajes)}*
📊 Participación: *${porcentaje(primero.mensajes, total)}*
🏆 Posición: *1 de ${ranking.length}*
🕐 Última actividad: ${fecha(primero.ultimo)}${segundo ? '\n📈 Ventaja: ' + formato(primero.mensajes - segundo.mensajes) + ' mensajes' : ''}`,
                    `⚙️ Contador: ${estadoContador(chat)}`
                )),
                mentions: [primero.mencion]
            })
        }
    } catch (error) {
        logError('comando',error)
        return m.reply('⚠️ No pude consultar las estadísticas.')
    }
}

// ============================================================
// 📨 CONTADOR AUTOMÁTICO
// Registra mensajes de integrantes comunes.
// No aplica restricciones de owner.
// ============================================================

handler.all = async function (m) {

    if (!mensajeValido(m)) return

    const chat =
        global.db?.data?.chats?.[m.chat]

    if (chat?.contador !== true) return

    const reservation=reservarMensaje(m)
    if(!reservation)return

    const generacion =
        memoria.generaciones.get(m.chat) || 0

    try {

        const ids = await resolverIdentidad(
            this,
            m
        )

        if (!ids.length) return

        const comunes = await rolesGrupo(this, m.chat)
        const miembro = participanteComun(ids, comunes)
        if (!miembro) return
        const confirmados = obtenerIds(ids, miembro)
        if (!identidadValida(confirmados)) return

        const actual =
            global.db?.data?.chats?.[m.chat]

        if (actual?.contador !== true) return

        if (
            generacion !==
            (memoria.generaciones.get(m.chat) || 0)
        ) return

        const botIds = obtenerIds(
            this.user?.id,
            this.user?.jid,
            this.user?.lid
        )

        if (coinciden(ids, botIds)) return

        const grupo = obtenerGrupo(m.chat)

        registrarMensaje(
            grupo,
            confirmados,
            miembro[0]
        )

    } catch (error) {

        logError('registro',error)
        // Un fallo de lectura de roles/base no debe bloquear una retransmisión
        // legítima, excepto si el reset ya invalidó esta generación.
        if(generacion===(memoria.generaciones.get(m.chat)||0))memoria.duplicados.delete(reservation)
    }
}

// ============================================================
// ⚙️ HANDLER
// ============================================================

handler.help = [
    'contador',
    'topmensajes',
    'masactivo',
    'mismensajes',
    'mismensajes +598XXXXXXXX',
    'resetcontador'
]

handler.tags = ['owner']

handler.command =
    /^(contador|topmensajes|topmsg|rankingmensajes|masactivo|másactivo|mismensajes|mismsg|resetcontador)$/i

handler.group = true

export default handler
