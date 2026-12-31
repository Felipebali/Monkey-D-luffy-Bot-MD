// 📂 plugins/owner-listanegra.js
// 🤖 WHATSAPP-BOT — BLACKLIST V8.0 — ENLACE KICKLID · PERSISTENCIA SEGURA
// ⚡ Node.js 24 — PN/LID
//
// 🚀 Liberación rápida
// 📋 Consulta independiente
// 💾 Base de datos compatible con V4.3
// 🛡️ Protección de owners
// 🔄 Cola de autoexpulsiones
// 🔒 Protección contra errores 429
// 🔄 Reintentos PN/LID reales y avisos independientes
// 🆔 Diagnóstico de identidades pendientes y revisión puntual
// 💾 Pendientes persistentes y mapeos confirmados de la lista negra
// 🔔 Eventos de ingreso y mapeo PN/LID
// 🔄 Reintentos de ingreso sin esperar a que el usuario hable
// 📋 Informe de todos los grupos con JID y LID pendientes
// 📨 Confirmación real de avisos por ACK/recibos, sin envíos duplicados
// 🔎 Una sola revisión automática por ingreso confirmado del bot.
// Sin análisis al iniciar, reconectar, sincronizar o por temporizador.
// 👥 Solo grupos

import fs from 'node:fs'
import path from 'node:path'
import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
import { Mutex } from 'async-mutex'
import PQueue from 'p-queue'
import { LRUCache } from 'lru-cache'
import pino from 'pino'
import { z } from 'zod'
import writeFileAtomic from 'write-file-atomic'
import * as baileys from '@whiskeysockets/baileys'
import { randomBytes } from 'node:crypto'

// ============================================================
// ⚙️ GRUPOS AUTORIZADOS
// ============================================================

const GRUPOS_AUTORIZADOS = new Set([
    '120363411879032168@g.us',
    '120363431552029002@g.us',
    '120363414746978056@g.us',
    '120363433317962849@g.us',
    '120363415687056340@g.us',
    '120363415105402232@g.us',
    '120363407332966093@g.us',
    '120363417751589576@g.us',
    '120363415329520797@g.us'
])

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const FILE = path.resolve('./database/blacklist.json')
const PENDIENTES_FILE = path.resolve('./database/blacklist-pendientes.json')
const SERVICIO_PENDIENTES = Symbol.for('whatsapp-bot.blacklist.pendientes-lid.v1')
const SERVICIO_LS_PENDIENTES = Symbol.for('whatsapp-bot.blacklist.pendientes-ls.v1')
const SERVICIO_AVISOS = Symbol.for('whatsapp-bot.blacklist.avisos-agrupados.v1')
const MAX_VISIBLES_AVISO = 12
const MAX_PENDIENTES_VINCULADOS = 30
const INGRESOS_FILE = path.resolve('./database/blacklist-ingresos.json')
const VIDA_INGRESO = 24 * 60 * 60 * 1000

const CONFIG = {
    intervalo: 4000,
    antispam: 15000,
    pausa429: 15 * 60 * 1000,
    timeoutLid: 1500,
    timeoutLidReintento: 4000,
    reintentosIdentidad: 2,
    maxPendientes: 1000,
    retencionPendientes: 7 * 24 * 60 * 60 * 1000,
    cooldownPendiente: 60000,
    maxDetallePendientes: 15,
    maxLidsInformeGrupo: 12,
    intentosAviso: 5,
    esperaInformeAvisos: 16000,
    esperaAvisoPostExpulsion: 5000,
    timeoutAvisoEnvio: 15000,
    timeoutAvisoAck: 12000,
    timeoutAvisoRecibo: 22000,
    timeoutMetadata: 10000,
    cooldownIntento: 60000,
    maxCola: 500,
    maxCache: 5000,
    cacheIdentidad: 60 * 60 * 1000,
    cacheNegativa: 120000,
    reintentosIngreso: [0, 1500, 4000, 9000, 18000],
    maxIngresos: 500,
    // Esperar a que WhatsApp actualice los participantes y permisos.
    reintentosIngresoBot: [2500, 10000, 30000, 60000],
    cooldownIngresoBot: 10 * 60 * 1000,
    // La revisión automática nace únicamente de un ingreso real.
}

const KEY = Symbol.for(
    'whatsapp-bot.blacklist.v44.fast'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        pausa: 0,
        ultima: 0,
        avisos: new Map(),
        intentos: new Map(),
        identidades: new Map(),
        cola: new Map(),
        revisiones: new Map(),
        procesando: false,
        apiTail: Promise.resolve()
    }
}

const mem = globalThis[KEY]
// Motor compartido: una sola cola de red, cachés acotadas por conexión y
// mutex de escritura. Los dos módulos pueden seguir cargándose por separado.
const MOTOR_KEY = Symbol.for('whatsapp-bot.moderacion.unified.v1')
const motor = globalThis[MOTOR_KEY] || (globalThis[MOTOR_KEY] = {
    cola: new PQueue({ concurrency: 1 }),
    escritura: new Mutex(),
    ultima: 0,
    conexiones: new WeakMap()
})
function estadoMotor(conn) {
    let e = motor.conexiones.get(conn)
    if (!e) {
        e = { metas: new LRUCache({max: 150, ttl: 10000}),
            eliminados: new LRUCache({max: 1500, ttl: 15000}),
            mapeos: new LRUCache({max: 4000, ttl: 120000}),
            versiones: new LRUCache({max: 300, ttl: 120000}),
            pendientes: new Map(), reingresos: new LRUCache({max:300,ttl:120000}), cambios: 0 }
        motor.conexiones.set(conn,e)
    }
    return e
}
function invalidarMotor(conn, chat, reingreso=false) {
    const e=estadoMotor(conn)
    e.metas.delete(chat)
    e.pendientes.delete(chat)
    e.versiones.set(chat,++e.cambios)
    if(reingreso){
        e.reingresos.set(chat,e.cambios)
        for(const key of [...e.eliminados.keys()])if(key.startsWith(chat+'|'))e.eliminados.delete(key)
    }
}
function resetMotor(conn) {
    if(conn) motor.conexiones.delete(conn)
}
async function metaMotor(conn,chat,fresco=false) {
    const e=estadoMotor(conn)
    if(!fresco){
        const c=e.metas.get(chat)
        if(c)return structuredClone(c)
        const enCurso=e.pendientes.get(chat)
        if(enCurso)return structuredClone(await enCurso)
    }
    const tarea=api(async()=>{
        const version=e.versiones.get(chat)||0
        const meta=await lecturaMetaMotor(conn,chat)
        if(!Array.isArray(meta?.participants))throw Error('Participantes no disponibles')
        if((e.versiones.get(chat)||0)===version)e.metas.set(chat,structuredClone(meta))
        else if(fresco)throw Error('Participantes cambiaron durante la consulta')
        return meta
    },fresco?5:0)
    e.pendientes.set(chat,tarea)
    try{return structuredClone(await tarea)}
    finally{if(e.pendientes.get(chat)===tarea)e.pendientes.delete(chat)}
}
async function lecturaMetaMotor(conn,chat){
    let timer
    try{return await Promise.race([
        Promise.resolve().then(()=>conn.groupMetadata(chat)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo de espera metadata')),10000)})
    ])}finally{clearTimeout(timer)}
}
async function consultarMapaMotor(conn,jid,method,ms=1500,fresco=false){
    const e=estadoMotor(conn),key=method+'|'+jid
    if(!fresco&&e.mapeos.has(key))return e.mapeos.get(key)
    const mapa=conn.signalRepository?.lidMapping
    if(typeof mapa?.[method]!=='function')return null
    let timer
    try{
        const v=await Promise.race([
            Promise.resolve().then(()=>mapa[method](jid)),
            new Promise(r=>{timer=setTimeout(()=>r(null),ms)})
        ])
        // Solo almacenar respuestas directas del repositorio de Baileys.
        // El consumidor valida dominio y contradicciones.
        if(typeof v==='string'&&v)e.mapeos.set(key,v)
        return v
    }finally{clearTimeout(timer)}
}
function clavesRemocion(chat,refs){
    return ids(refs).map(j=>chat+'|'+j)
}
function remocionReciente(conn,chat,refs){
    const e=estadoMotor(conn)
    return clavesRemocion(chat,refs).some(j=>e.eliminados.has(j))
}
function registrarRemocion(conn,chat,refs,entrada){
    invalidarMotor(conn,chat)
    const e=estadoMotor(conn)
    if(entrada!==(e.reingresos.get(chat)||0))return
    for(const key of clavesRemocion(chat,refs))e.eliminados.set(key,true)
}
function respuestaRemocion200(result,refs){
    const rows=Array.isArray(result)?result:[result]
    return rows.length===1&&Number(rows[0]?.status)===200&&
        (!ids(rows[0]?.jid,rows[0]?.id,rows[0]?.participant).length||
          same(ids(rows[0]?.jid,rows[0]?.id,rows[0]?.participant),ids(refs)))
}
async function rotarCopias(file,validar){
    // No recuperar automáticamente copias antiguas: podrían contener
    // bloqueos que ya fueron liberados. Solo historial de recuperación.
    for(const [desde,hasta] of [['.bak.2','.bak.3'],['.bak','.bak.2']]){
        let raw
        try{raw=await fs.promises.readFile(file+desde,'utf8')}
        catch(e){if(e.code==='ENOENT')continue;throw e}
        try{validar(raw)}catch{continue}
        await writeFileAtomic(file+hasta,raw,{mode:0o600,fsync:true})
    }
}


// Un mismo mutex sobrevive a la recarga del plugin. Las operaciones
// de red nunca se esperan dentro del bloqueo de la base.
if (!mem.mutexDB || typeof mem.mutexDB.runExclusive !== 'function') mem.mutexDB = new Mutex()
if (!(mem.preparacionesLN instanceof Set)) mem.preparacionesLN = new Set()
if (!(mem.liberacionesLN instanceof Map)) mem.liberacionesLN = new Map()
if (!Number.isSafeInteger(mem.ordenLN)) mem.ordenLN = 0
const transaccion = fn => mem.mutexDB.runExclusive(fn)

// Una liberación invalida solamente las altas anteriores pendientes.
// Se conserva el historial mientras exista alguna preparación antigua.
function depurarLiberacionesLN() {
    if (!mem.preparacionesLN.size) {
        mem.liberacionesLN.clear()
        return
    }
    const menor = Math.min(...[...mem.preparacionesLN].map(p => p.orden))
    for (const [id, orden] of mem.liberacionesLN) {
        if (orden <= menor) mem.liberacionesLN.delete(id)
    }
}

function marcarLiberacionLN(refs, orden) {
    if (!mem.preparacionesLN.size) return
    for (const id of ids(refs)) {
        mem.liberacionesLN.set(id, Math.max(orden, mem.liberacionesLN.get(id) || 0))
    }
    for (const prep of mem.preparacionesLN) {
        if (prep.orden < orden && same(prep.refs, refs)) prep.cancelada = true
    }
    depurarLiberacionesLN()
    if (mem.liberacionesLN.size > CONFIG.maxCache) {
        // Priorizar seguridad: no reactivar altas antiguas si se satura el historial.
        for (const prep of mem.preparacionesLN) prep.cancelada = true
        mem.liberacionesLN.clear()
    }
}

function altaCancelada(prep, refs) {
    prep.refs = ids(refs)
    return prep.cancelada || prep.refs.some(id =>
        (mem.liberacionesLN.get(id) || 0) > prep.orden
    )
}

// Pendientes de revisión: nunca modifican una entrada de blacklist por sí solos.
if (!(mem.pendientesIdentidad instanceof Map)) mem.pendientesIdentidad = new Map()
if (!(mem.pendientesAuto instanceof Map)) mem.pendientesAuto = new Map()
if (!(mem.listenersIdentidad instanceof WeakMap)) mem.listenersIdentidad = new WeakMap()
const INSTANCIA_IDENTIDAD = Symbol('blacklist.v58.listener')
if (!(mem.ingresos instanceof Map)) mem.ingresos = new Map()
if (!(mem.revisionesIngresoBot instanceof Map)) mem.revisionesIngresoBot = new Map()
if (!(mem.ingresosBotVistos instanceof Map)) mem.ingresosBotVistos = new Map()
if (!(mem.ingresosBotFallidos instanceof Set)) mem.ingresosBotFallidos = new Set()
if (!(mem.listenersIngreso instanceof WeakMap)) mem.listenersIngreso = new WeakMap()
if (!(mem.estadoRevisionBot instanceof Map)) mem.estadoRevisionBot = new Map()
const INSTANCIA_INGRESO = Symbol('blacklist.v66.join')
// La primera actualización descarta las revisiones de arranque/conciliación
// encoladas por la versión antigua. Los bloqueos y las demás colas se conservan.
if (!(mem.entradasRealesBot instanceof Map)) {
    mem.entradasRealesBot = new Map()
    mem.revisionesIngresoBot.clear()
    mem.ingresosBotVistos.clear()
    mem.ingresosBotFallidos.clear()
    mem.estadoRevisionBot.clear()
}
const arranqueBot = { conn: null, ev: null, abierto: false }
mem.instanciaIngreso = INSTANCIA_INGRESO
if (mem.timerIngreso) clearTimeout(mem.timerIngreso)
if (mem.timerConexionIngreso) clearInterval(mem.timerConexionIngreso)
mem.timerIngreso = null

try {
    const estado = JSON.parse(fs.readFileSync(FILE + '.pause.json', 'utf8'))
    if (Number.isFinite(estado.pausa) && estado.pausa > Date.now() && estado.pausa <= Date.now() + 3600000) {
        mem.pausa = Math.max(mem.pausa, estado.pausa)
    }
    if (Number.isFinite(estado.ultimo429)) mem.ultimo429 = estado.ultimo429
    if ([0, 1, 2].includes(estado.nivel429)) mem.nivel429 = estado.nivel429
} catch {}
function programarReanudacion() {
    if (mem.timer429) clearTimeout(mem.timer429)
    mem.timer429 = setTimeout(() => {
        mem.timer429 = null
        iniciarProcesador()
    }, Math.max(1000, mem.pausa - Date.now() + 1000))
    mem.timer429.unref?.()
}

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

const grupo = jid =>
    typeof jid === 'string' &&
    jid.endsWith('@g.us')

function gruposAutorizados() {
    return [...new Set([...GRUPOS_AUTORIZADOS,
        ...Object.keys(global.db?.data?.chats || {}).filter(autorizado)])]
}

function autorizado(chat) {
    return grupo(chat) && (
        GRUPOS_AUTORIZADOS.has(chat) ||
        global.db?.data?.chats?.[chat]
            ?.blacklistGlobal === true
    )
}

// ============================================================
// 🆔 NORMALIZACIÓN PN/LID
// ============================================================

function normalize(
    value,
    domain = 's.whatsapp.net'
) {
    let jid = String(value ?? '')
        .trim()
        .toLowerCase()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/^\+/, '') +
            '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// Validación telefónica independiente del mapeo PN/LID.
function informacionNumero(value) {
    const jid = normalize(value)
    if (!jid.endsWith('@s.whatsapp.net')) return null
    const phone = parsePhoneNumberFromString('+' + jid.split('@')[0])
    if (!phone) return null
    return {
        valido: phone.isValid(),
        posible: phone.isPossible(),
        pais: phone.country || '',
        internacional: phone.formatInternational(),
        prefijo: '+' + phone.countryCallingCode,
        tipo: phone.getType() || ''
    }
}

const nombresPaises = new Intl.DisplayNames(['es'], { type: 'region' })
const tiposTelefono = {
    MOBILE: 'Celular', FIXED_LINE: 'Fijo',
    FIXED_LINE_OR_MOBILE: 'Fijo o celular', VOIP: 'VoIP',
    TOLL_FREE: 'Gratuito', PREMIUM_RATE: 'Tarifa especial',
    PERSONAL_NUMBER: 'Personal', SHARED_COST: 'Costo compartido',
    UAN: 'Acceso universal', PAGER: 'Buscapersonas', VOICEMAIL: 'Buzón de voz'
}

function detalleTelefono(refs) {
    const pn = ids(refs).find(j => j.endsWith('@s.whatsapp.net'))
    const info = informacionNumero(pn)
    if (!info?.pais || !info.valido) return '🌐 País no disponible'
    const pais = nombresPaises.of(info.pais)
    const bandera = /^[A-Z]{2}$/.test(info.pais)
        ? String.fromCodePoint(...[...info.pais].map(c => 127397 + c.charCodeAt(0)))
        : '🌐'
    return `${bandera} ${pais} (${info.prefijo})`
}

function ids(...values) {
    return [...new Set(
        values.flat(Infinity)
            .map(value => normalize(value))
            .filter(Boolean)
    )]
}

function pids(p) {
    if (!p) return []

    return ids(
        p.id,
        p.jid,
        normalize(p.lid, 'lid'),
        p.phoneNumber,
        p.pn
    )
}

function senderIds(m) {
    return ids(
        m.sender,
        m.senderAlt,
        m.senderPn,
        normalize(m.senderLid, 'lid'),
        m.key?.participant,
        m.key?.participantAlt,
        m.key?.participantPn,
        normalize(m.key?.participantLid, 'lid')
    )
}

function refsBot(conn) {
    const base=pids(conn?.user)
    const cred=pids(conn?.authState?.creds?.me)
    if(valid(base)&&valid(cred)&&same(base,cred)&&valid(ids(base,cred)))return ids(base,cred)
    return base
}

const same = (a, b) =>
    a.some(jid => b.includes(jid))

const valid = a =>
    Array.isArray(a) &&
    a.length > 0 &&
    a.filter(j => j.endsWith('@lid')).length <= 1 &&
    a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1

const comparable = (a, b) =>
    a.some(j => b.some(k =>
        j.split('@')[1] === k.split('@')[1]
    ))

// ============================================================
// ⏳ TIMEOUT
// ============================================================

async function timeout(fn, ms, fallback) {
    let timer

    try {
        return await Promise.race([
            Promise.resolve().then(fn),

            new Promise((resolve, reject) => {
                timer = setTimeout(() => {
                    if (fallback !== undefined) {
                        resolve(fallback)
                    } else {
                        reject(Error('Tiempo de espera agotado'))
                    }
                }, ms)
            })
        ])
    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// 🧹 LIMPIEZA DE CACHÉ
// ============================================================

function limpiarCache(map) {
    const ahora = Date.now()

    for (const [key, value] of map) {
        const expira = typeof value === 'number'
            ? value
            : value.expira

        if (expira <= ahora) {
            map.delete(key)
        }
    }

    while (map.size >= CONFIG.maxCache) {
        map.delete(map.keys().next().value)
    }
}

// ============================================================
// 🔗 RESOLVER IDENTIDADES PN/LID
// ============================================================

function recordarPar(a, b) {
    const par = ids(a, b)
    if (!valid(par) || par.length !== 2) return false

    limpiarCache(mem.identidades)
    const [x, y] = par
    const conflicto = (jid, otro) => {
        const previo = mem.identidades.get(jid)
        return previo && previo.expira > Date.now() &&
            (previo.conflicto || (previo.value && previo.value !== otro))
    }

    if (conflicto(x, y) || conflicto(y, x)) {
        const afectados = ids(x, y, mem.identidades.get(x)?.value, mem.identidades.get(y)?.value)
        for (const jid of afectados) {
            mem.identidades.set(jid, {
                value: '', conflicto: true,
                expira: Date.now() + CONFIG.cacheNegativa
            })
        }
        throw Error('Mapeo PN/LID contradictorio')
    }

    const expira = Date.now() + CONFIG.cacheIdentidad
    mem.identidades.set(x, { value: y, expira })
    mem.identidades.set(y, { value: x, expira })
    return true
}

async function aprenderMetadata(meta, guardar = false) {
    if (!Array.isArray(meta?.participants)) return
    const pares = []
    for (const p of meta.participants) {
        const par = pids(p)
        if (!valid(par) || par.length !== 2) continue
        try {
            recordarPar(par[0], par[1])
            if (guardar) pares.push(par)
        } catch (error) {
            console.warn('[BLACKLIST IDENTIDAD]', error.message)
        }
    }
    if (!pares.length) return
    try {
        await transaccion(async () => {
            const db = readDB()
            const activos = lista(db).map(([jid, data]) => rids(jid, data))
            let cambio = false
            for (const par of pares) {
                if (!activos.some(refs => same(refs, par))) continue
                try {
                    if (combinarAliases(db, par)) cambio = true
                } catch (error) {
                    console.warn('[BLACKLIST ALIAS]', error.message)
                }
            }
            if (cambio) await saveDB(db)
        })
    } catch (error) {
        console.warn('[BLACKLIST ALIAS]', error.message)
    }
}

async function resolver(conn, refs, reintento = false) {
    const base = ids(refs)
    if (!valid(base)) throw Error('Identidad ambigua')

    limpiarCache(mem.identidades)
    if (base.some(jid => mem.identidades.get(jid)?.conflicto)) {
        throw Error('Mapeo PN/LID contradictorio')
    }
    if (base.length === 2) {
        const conflicto = base.some(jid => {
            const otro = mem.identidades.get(jid)?.value
            return otro && !base.includes(otro)
        })
        if (conflicto) throw Error('Mapeo PN/LID contradictorio')
        return base
    }

    const mapping = conn.signalRepository?.lidMapping
    const jid = base[0]
    const cache = mem.identidades.get(jid)

    if (cache?.value) {
        const result = ids(base, cache.value)
        if (!valid(result) || mem.identidades.get(cache.value)?.conflicto) {
            throw Error('Mapeo PN/LID contradictorio')
        }
        return result
    }

    // Un reintento real ignora la caché negativa; no borra coincidencias válidas.
    if (cache && !reintento) return base
    if (!mapping || paused()) return base

    const esLid = jid.endsWith('@lid')
    const domain = esLid ? 's.whatsapp.net' : 'lid'
    const method = esLid ? mapping.getPNForLID : mapping.getLIDForPN
    if (typeof method !== 'function') return base

    try {
        const result = await consultarMapaMotor(conn,jid,esLid?'getPNForLID':'getLIDForPN',reintento?CONFIG.timeoutLidReintento:CONFIG.timeoutLid,reintento)
        const normalized = normalize(result, domain)
        if (normalized && normalized.endsWith('@' + domain)) {
            recordarPar(jid, normalized)
            return ids(jid, normalized)
        }

        mem.identidades.set(jid, {
            value: '',
            expira: Date.now() + CONFIG.cacheNegativa
        })
    } catch (error) {
        if (rate(error)) {
            pause()
            throw error
        }
        if (/contradictorio/i.test(error.message)) throw error
        console.warn('[BLACKLIST LID]', error.message)
    }
    return base
}

// ============================================================
// 🔎 IDENTIFICAR PARTICIPANTE
// ============================================================

function persona(meta, refs) {
    if (!Array.isArray(meta?.participants)) {
        throw Error(
            'Participantes no disponibles'
        )
    }

    const found = meta.participants.filter(
        p => same(pids(p), refs)
    )

    if (
        found.length > 1 ||
        (
            found.length &&
            !valid(ids(refs, pids(found[0])))
        )
    ) {
        throw Error(
            'Identidad contradictoria'
        )
    }

    return found[0] || null
}

// ============================================================
// 👑 PROTECCIÓN DE OWNERS
// ============================================================

function owners() {
    const raw = Array.isArray(global.owner)
        ? global.owner
        : global.owner
            ? [global.owner]
            : []

    return raw.map(entry => {
        const value = Array.isArray(entry)
            ? entry[0]
            : entry

        return value && typeof value === 'object'
            ? ids(
                pids(value),
                value.number,
                value.numero
            )
            : ids(value)
    })
}

async function protegido(
    conn,
    meta,
    p,
    refs,
    reintento = false
) {
    const propietarios = owners()
    const bot = refsBot(conn)

    if (
        !propietarios.length ||
        propietarios.some(a => !valid(a)) ||
        !valid(bot)
    ) {
        return true
    }

    if (
        ['admin', 'superadmin', 'creator'].includes(p?.admin) ||
        p?.admin === true ||
        p?.isAdmin === true ||
        p?.isSuperAdmin === true
    ) {
        return true
    }

    const protegidos = [
        bot,
        ...propietarios,
        ids(meta?.owner, meta?.ownerPn)
    ].filter(a => a.length)

    for (const entry of protegidos) {
        let linked = await resolver(
            conn,
            entry,
            reintento
        )

        const member = persona(meta, linked)

        if (member) {
            linked = ids(
                linked,
                pids(member)
            )

            if (!valid(linked)) return true

            if (member === p) return true
        }

        if (same(refs, linked)) return true

        if (!comparable(refs, linked)) {
            throw Error(
                'Identidad protegida sin resolver'
            )
        }
    }

    return false
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

const dbSnapshots = new WeakMap()
function validarDB(raw) {
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        Object.entries(data).some(([key, v]) =>
            ['__proto__', 'prototype', 'constructor'].includes(key) ||
            !v || typeof v !== 'object' || Array.isArray(v))) {
        throw Error('Base de datos inválida')
    }
    return data
}

function readDB() {
    let raw
    try { raw = fs.readFileSync(FILE, 'utf8') }
    catch (error) {
        if (error.code !== 'ENOENT') throw error
        // Una copia anterior no prueba que los bloqueos sigan vigentes.
        // No crear una lista vacía ni recuperar bloqueos liberados automáticamente.
        if (fs.existsSync(FILE + '.bak')) throw Error('Base principal ausente; revisar copia de seguridad')
        const data = {}
        dbSnapshots.set(data, null)
        return data
    }
    const data = validarDB(raw)
    dbSnapshots.set(data, raw)
    return data
}

async function saveDB(data) {
    return motor.escritura.runExclusive(()=>guardarDBInterno(data))
}
async function guardarDBInterno(data) {
    if (!dbSnapshots.has(data)) throw Error('Transacción sin snapshot')
    const anterior = dbSnapshots.get(data)
    const nuevo = JSON.stringify(data, null, 2)
    validarDB(nuevo)
    if (nuevo === anterior) return
    await fs.promises.mkdir(path.dirname(FILE), { recursive: true })
    const leerActual = async () => {
        try { return await fs.promises.readFile(FILE, 'utf8') }
        catch (e) { if (e.code === 'ENOENT') return null; throw e }
    }
    if (await leerActual() !== anterior) throw Error('La base cambió durante la operación')
    if (anterior !== null) {
        validarDB(anterior)
        await rotarCopias(FILE,validarDB)
        await writeFileAtomic(FILE + '.bak', anterior, { encoding: 'utf8', mode: 0o600, fsync: true })
    }
    if (await leerActual() !== anterior) throw Error('La base cambió antes del guardado')
    await writeFileAtomic(FILE, nuevo, { encoding: 'utf8', mode: 0o600, fsync: true })
    dbSnapshots.set(data, nuevo)
}


const lista = db =>
    Object.entries(db).filter(
        ([, value]) => value.banned === true
    )

function rids(jid, data) {
    return ids(
        jid,
        normalize(data?.lid, 'lid'),
        data?.phoneNumber,
        Array.isArray(data?.aliases)
            ? data.aliases
            : []
    )
}

// ============================================================
// 🔎 BUSCAR REGISTRO LOCAL
// ============================================================

const indicesBL=new WeakMap()
function indiceBL(db){
    let index=indicesBL.get(db)
    if(!index){
        const aliases=new Map(),orden=new Map()
        for(const [jid,row] of lista(db)){
            const refs=rids(jid,row)
            const entrada={jid,row,refs}
            orden.set(jid,orden.size)
            for(const id of refs){
                if(!aliases.has(id))aliases.set(id,[])
                aliases.get(id).push(entrada)
            }
        }
        index={aliases,orden}
        indicesBL.set(db,index)
    }
    return index
}
function buscar(db,refs){
    const a=new Set(ids(refs)),hits=new Map(),index=indiceBL(db)
    if(!valid([...a]))throw Error('Identidad ambigua')
    for(const id of a){
        for(const entrada of index.aliases.get(id)||[]){
            if(hits.has(entrada.jid))continue
            hits.set(entrada.jid,entrada.row)
            for(const ref of entrada.refs)a.add(ref)
            if(!valid([...a]))throw Error('Identidad ambigua')
        }
    }
    return {a:[...a],hits:[...hits.entries()].sort((x,y)=>index.orden.get(x[0])-index.orden.get(y[0]))}
}

// Coincidencia exclusivamente con registros activos que YA contienen el LID.
// Un identificador encontrado solo en el archivo de pendientes nunca es un bloqueo.
function coincidenciaLidGuardado(db, refs) {
    if (!valid(refs)) return null
    try {
        const found = buscar(db, refs)
        const lid = found.a.find(j => j.endsWith('@lid'))
        if (!lid || !found.hits.some(([jid,row]) => rids(jid,row).includes(lid))) return null
        return found
    } catch {
        // Una coincidencia ambigua no es evidencia suficiente.
        return null
    }
}

// ============================================================
// 💾 GUARDAR ALIAS SIN REACTIVAR BLOQUEOS
// ============================================================

function combinarAliases(db, refs) {
    const found = buscar(db, refs)
    if (!found.hits.length) return false
    const [key, registro] = found.hits[0]
    if (found.hits.length === 1 && Array.isArray(registro.aliases) &&
        registro.aliases.length === found.a.length && found.a.every(j => registro.aliases.includes(j))) return false

    indicesBL.delete(db)
    db[key] = { ...registro, aliases: found.a }
    for (const [other] of found.hits) {
        if (other !== key) db[other].banned = false
    }
    return true
}

async function guardarAliases(refs) {
    return transaccion(async () => {
        const db = readDB()
        if (!combinarAliases(db, refs)) return false
        await saveDB(db)
        return true
    })
}

// ============================================================
// 🚨 PROTECCIÓN CONTRA ERRORES 429
// ============================================================

const rate = error => [
    error,
    error?.message,
    error?.data,
    error?.status,
    error?.statusCode,
    error?.output?.statusCode
].some(value =>
    /(\b429\b|rate[-_ ]?overlimit|rate limit|too many requests)/i
        .test(String(value ?? ''))
)

const paused = () =>
    Date.now() < mem.pausa

function pause() {
    if (paused()) return

    const ahora = Date.now()
    mem.nivel429 = ahora - (mem.ultimo429 || 0) < 6 * 3600000
        ? Math.min(2, (mem.nivel429 || 0) + 1) : 0
    mem.ultimo429 = ahora
    mem.pausa = ahora + CONFIG.pausa429 * (2 ** mem.nivel429)
    try {
        fs.mkdirSync(path.dirname(FILE), { recursive: true })
        writeFileAtomic.sync(FILE + '.pause.json', JSON.stringify({ pausa: mem.pausa, nivel429: mem.nivel429, ultimo429: ahora }), { mode: 0o600, fsync: true })
    } catch (error) { console.warn('[BLACKLIST PAUSA]', error.message) }
    programarReanudacion()

    console.warn(
        `[BLACKLIST] Pausa 429: ${15 * (2 ** mem.nivel429)} minutos.`
    )
}

// ============================================================
// 🌐 COLA DE OPERACIONES WHATSAPP
// ============================================================

function api(fn,priority=0) {
    if(motor.cola.size>=250)return Promise.reject(Error('Cola de red llena'))
    return motor.cola.add(async()=>{
        const otra=globalThis[Symbol.for('whatsapp-bot.blacklist.aviso')]
        const enPausa=()=>Date.now()<Math.max(mem.pausa||0,otra?.pausa||0)
        if(enPausa())throw Error('PAUSA_429')
        await sleep(Math.max(0,Math.max(motor.ultima,mem.ultima||0,otra?.ultima||0)+CONFIG.intervalo-Date.now()))
        if(enPausa())throw Error('PAUSA_429')
        try{return await fn()}catch(e){if(rate(e))pause();throw e}
        finally{motor.ultima=mem.ultima=Date.now()}
    },{priority})
}
async function metadata(conn, chat, fresco=true) {
    const meta=await metaMotor(conn,chat,fresco)
    await aprenderMetadata(meta,autorizado(chat))
    return meta
}

// ============================================================
// 🎨 MENSAJES
// ============================================================

const tag = jid => {
    const id = normalize(jid)
    return id ? '@' + id.split('@')[0] : 'Identidad no disponible'
}

const motivo = text =>
    String(text || '')
        .replace(/[\x00-\x1f]/g, ' ')
        .trim()
        .slice(0, 160) ||
    'No especificado'

// Presentación V6.2: no repetir la marca en cada respuesta.
const panel = (titulo, cuerpo) =>
    titulo + '\n\n' + cuerpo

// Mismo aviso para alta, ingreso, mensaje, análisis y revisión de pendientes.
// El envío, la comprobación de la expulsión y los recibos siguen a cargo
// de las funciones de la V6.1.
function formatoAvisoExpulsion(usuarios) {
    const varios=usuarios.length>1
    const visibles=usuarios.slice(0,MAX_VISIBLES_AVISO)
    return (varios?'🚫 *Expulsados: '+usuarios.length+'*':'🚫 *Lista negra*')+'\n'+
        visibles.map((u,i)=>(varios?'*'+(i+1)+'.* ':'👤 ')+tag(u.jid)+'\n📝 '+motivo(u.reason)).join('\n\n')+
        (usuarios.length>visibles.length?'\n… '+(usuarios.length-visibles.length)+' más.':'')
}

function permitir(map, key, ms) {
    limpiarCache(map)

    const now = Date.now()

    if (map.has(key)) return false

    map.set(key, now + ms)

    return true
}

// ============================================================
// 💬 ENVÍO INDEPENDIENTE DE CONFIRMACIONES
// ============================================================

async function enviar(
    conn,
    chat,
    text,
    mentions = []
) {
    if (!grupo(chat)) return false

    try {
        await conn.sendMessage(chat, {
            text,
            mentions: ids(mentions)
        })

        return true

    } catch (error) {
        if (rate(error)) pause()

        console.warn(
            '[BLACKLIST MENSAJE NO ENVIADO]',
            error.message
        )

        return false
    }
}

// ============================================================
// 📡 AVISOS DE EXPULSIÓN: CONFIRMACIÓN REAL DE TRANSPORTE
// ============================================================
// sendMessage puede crear una copia local aunque el servidor no acepte
// el mensaje. Solo se confirma el aviso por eventos del ID real de envío.
// No se reintenta un envío cuyo resultado sigue siendo desconocido.

function idAviso(conn) {
    const generar = baileys.generateMessageIDV2 || baileys.default?.generateMessageIDV2 ||
        baileys.generateMessageID || baileys.default?.generateMessageID
    try {
        if (typeof generar === 'function') {
            const id = generar(conn.user?.id)
            if (typeof id === 'string' && id) return id
        }
    } catch {}
    return randomBytes(16).toString('hex').toUpperCase()
}

function escucharAviso(emitter, event, listener) {
    const off = emitter?.off || emitter?.removeListener
    if (typeof emitter?.on !== 'function' || typeof off !== 'function') return null
    try {
        emitter.on(event, listener)
        return () => { try { off.call(emitter, event, listener) } catch {} }
    } catch { return null }
}

function codigoAviso(error) {
    return Number(error?.output?.statusCode || error?.response?.status ||
        error?.statusCode || error?.status || error?.code) || 0
}

function detalleErrorAviso(error) {
    return String(error?.message || error?.name || 'Error')
        .replace(/https?:\/\/[^\s]+/gi, '[URL]')
        .replace(/\d{7,}/g, '[ID]')
        .replace(/[\x00-\x1f]/g, ' ')
        .replace(/[a-z0-9_+=/-]{40,}/gi, '[VALOR]')
        .slice(0, 150)
}

function observarAviso(conn, chat, messageId, item) {
    let target = messageId
    let cerrado = false
    let resuelto = false
    let aceptado = false
    let entregado = false
    let rechazado = false
    let timerAck, timerRecibo
    const removers = []
    let resolver
    const resultado = new Promise(resolve => { resolver = resolve })
    const log = detail => console.log('[BLACKLIST AVISOS V6.6.1]', detail, '| grupo:', chat)
    const resolverUnaVez = value => {
        if (resuelto) return
        resuelto = true
        clearTimeout(timerAck)
        resolver(value)
    }
    const cerrar = () => {
        if (cerrado) return
        cerrado = true
        clearTimeout(timerAck)
        clearTimeout(timerRecibo)
        for (const off of removers) off()
    }
    const coincide = key => key?.id === target &&
        (!key.remoteJid || key.remoteJid === chat) && key.fromMe !== false
    const aceptar = () => {
        if (cerrado || rechazado || aceptado) return
        aceptado = true
        item.ack = true
        if (item.estado === 'sin_confirmar') item.estado = 'enviado'
        log('ACK del servidor observado')
        resolverUnaVez({ estado: 'enviado' })
    }
    const recibir = () => {
        if (cerrado || rechazado || entregado) return
        entregado = true
        item.entregado = true
        if (item.estado === 'sin_confirmar') item.estado = 'enviado'
        log('Recibo de entrega o lectura observado')
        resolverUnaVez({ estado: 'enviado' })
        cerrar()
    }
    const rechazar = code => {
        if (cerrado || rechazado || entregado) return
        rechazado = true
        const codigo = /^\d{1,4}$/.test(String(code || '')) ? Number(code) : 0
        log('Rechazo del servidor | código: ' + (codigo || 'no especificado'))
        if (codigo === 429 && !paused()) pause()
        resolverUnaVez({ estado: 'rechazado', codigo })
        // Un rechazo tardío no debe generar una retransmisión automática.
        if (item.estado === 'enviado' || item.estado === 'sin_confirmar') item.estado = 'fallido'
        cerrar()
    }
    const wire = escucharAviso(conn.ws, 'CB:ack,class:message', node => {
        const a = node?.attrs
        if (cerrado || !a || a.id !== target || (a.from && a.from !== chat)) return
        if (a.error) rechazar(a.error)
        else if (Array.isArray(node.content) && node.content.some(n => n?.tag === 'error')) {
            rechazar(node.content.find(n => n?.tag === 'error')?.attrs?.code)
        } else aceptar()
    })
    if (wire) removers.push(wire)
    const updates = escucharAviso(conn.ev, 'messages.update', updates => {
        if (cerrado || !Array.isArray(updates)) return
        for (const e of updates) {
            if (!coincide(e?.key)) continue
            const u = e.update || {}
            if (u.status === 0 || u.status === 'ERROR') rechazar(u.messageStubParameters?.[0])
            else if (u.status === 2 || u.status === 'SERVER_ACK') aceptar()
            else if ([3, 4, 5, 'DELIVERY_ACK', 'READ', 'PLAYED'].includes(u.status)) recibir()
        }
    })
    if (updates) removers.push(updates)
    const receipts = escucharAviso(conn.ev, 'message-receipt.update', receipts => {
        if (cerrado || !Array.isArray(receipts)) return
        for (const e of receipts) {
            if (coincide(e?.key) && (e.receipt?.receiptTimestamp ||
                e.receipt?.readTimestamp || e.receipt?.playedTimestamp)) recibir()
        }
    })
    if (receipts) removers.push(receipts)
    if (!removers.length) {
        log('Esta conexión no expone eventos de confirmación')
        resolverUnaVez({ estado: 'sin_confirmar' })
        cerrar()
    } else {
        timerAck = setTimeout(() => {
            log('Sin ACK o recibo en el plazo de espera; no se reenviará a ciegas')
            resolverUnaVez({ estado: 'sin_confirmar' })
        }, CONFIG.timeoutAvisoAck)
        timerRecibo = setTimeout(() => {
            if (!entregado && aceptado) log('Aceptado por servidor; sin recibo de entrega observado')
            resolverUnaVez({ estado: 'sin_confirmar' })
            cerrar()
        }, Math.max(CONFIG.timeoutAvisoAck, CONFIG.timeoutAvisoRecibo))
        timerAck.unref?.()
        timerRecibo.unref?.()
    }
    return {
        resultado,
        cerrar,
        actualizarId(id) {
            if (typeof id === 'string' && id && id !== target && !aceptado && !entregado && !rechazado) target = id
        },
        get positivo() { return aceptado || entregado },
        get rechazado() { return rechazado }
    }
}

async function intentoAviso(item, mentions) {
    if (!autorizado(item.chat)) return { estado: 'cancelado' }
    if (paused()) return { estado: 'pausa' }
    const conn = item.conn
    const chat = item.chat
    const id = idAviso(conn)
    const tracker = observarAviso(conn, chat, id, item)
    try {
        // Después de expulsar, pedir a Baileys metadatos actualizados.
        // No modifica sesiones, no borra sender keys y no altera la expulsión.
        const payload = mentions.length
            ? { text: item.text, mentions }
            : { text: item.text }
        const message = await timeout(
            () => conn.sendMessage(chat, payload, {
                messageId: id,
                useCachedGroupMetadata: false
            }),
            CONFIG.timeoutAvisoEnvio
        )
        if (message?.key?.id && (!message.key.remoteJid || message.key.remoteJid === chat)) {
            tracker.actualizarId(message.key.id)
        }
        // Una copia local o una clave producida por sendMessage NO es ACK.
        const resultado = await tracker.resultado
        if (tracker.positivo && !tracker.rechazado) return { estado: 'enviado' }
        if (tracker.positivo && tracker.rechazado) return { estado: 'fallido' }
        return resultado
    } catch (error) {
        if (tracker.positivo) {
            tracker.cerrar()
            return { estado: 'enviado' }
        }
        if (tracker.rechazado) return await tracker.resultado
        tracker.cerrar()
        const codigo = codigoAviso(error)
        console.warn('[BLACKLIST AVISOS V6.6.1] Fallo de envío | estado:', codigo || 'sin código',
            '| error:', detalleErrorAviso(error))
        if (rate(error)) { pause(); return { estado: 'pausa' } }
        // Rechazos explícitos, no cortes ni timeouts de resultado incierto.
        const incierto = /timeout|tiempo.*agotado|connection.closed|network|econnreset|socket.hang.up/i
            .test(String(error?.message || '') + ' ' + String(error?.code || ''))
        const denegado = /privacy|forbidden|not.authorized|permission|blocked/i.test(String(error?.message || ''))
        if (incierto || (!codigo && !denegado)) return { estado: 'sin_confirmar' }
        if ([400, 401, 403, 404, 406].includes(codigo) || denegado) {
            return { estado: 'rechazado', codigo: denegado ? 403 : codigo }
        }
        return { estado: 'sin_confirmar' }
    }
}

async function enviarAvisoVerificado(item) {
    let mentions = item.sinMencion ? [] : ids(item.mentions || [])
    let resultado = await intentoAviso(item, mentions)
    if (resultado.estado === 'rechazado') {
        if (resultado.codigo === 429) return { estado: 'pausa' }
        // Si el servidor rechaza la mención, el mismo aviso puede enviarse
        // una sola vez como texto visible; nunca se hace ante falta de ACK.
        if ([400, 404, 406].includes(resultado.codigo) && mentions.length &&
            !item.sinMencion && !paused() && autorizado(item.chat)) {
            item.sinMencion = true
            console.warn('[BLACKLIST AVISOS V6.6.1] Rechazo explícito; un único intento sin mención activa.')
            resultado = await intentoAviso(item, [])
        }
        if (resultado.estado === 'rechazado' && resultado.codigo === 429) return { estado: 'pausa' }
        if (resultado.estado === 'rechazado') return { estado: 'fallido' }
    }
    return resultado
}

// Cola independiente de avisos confirmados; nunca repite expulsiones.
if (!mem.avisosPendientes) mem.avisosPendientes = []

function avisoExpulsion(conn, chat, text, mentions) {
    if (!autorizado(chat)) return { estado: 'cancelado' }
    const item = {
        conn, chat, text, mentions: ids(mentions || []),
        intentos: 0, proximo: Date.now() + CONFIG.esperaAvisoPostExpulsion, estado: 'pendiente'
    }
    mem.avisosPendientes.push(item)
    // Recalcular el turno: un chat en cooldown no bloquea a los demás.
    if (mem.timerAvisos) {
        clearTimeout(mem.timerAvisos)
        mem.timerAvisos = null
    }
    procesarAvisos()
    return item
}

// Acumular avisos confirmados de BLACKLIST y KICKLID mientras el
// aviso del grupo no haya empezado a transmitirse. Jamás duplicar un
// envío incierto ni extender indefinidamente el primer plazo.
function avisoUsuarios(conn,chat,usuarios){
    if(!autorizado(chat))return {estado:'no_autorizado'}
    const filas=(Array.isArray(usuarios)?usuarios:[]).map(u=>({
        jid:normalize(u?.jid),reason:motivo(u?.reason??u?.motivo)
    })).filter(u=>u.jid)
    if(!filas.length)return {estado:'omitido'}
    let item=mem.avisosPendientes.find(a=>a.chat===chat&&a.conn===conn&&
        Array.isArray(a.usuarios)&&a.estado==='pendiente'&&!a.enCurso&&!a.sinMencion&&!a.intentos)
    if(!item){
        item={conn,chat,usuarios:[],intentos:0,proximo:Date.now()+CONFIG.esperaAvisoPostExpulsion,estado:'pendiente'}
        mem.avisosPendientes.push(item)
    }
    item.usuarios=[...new Map([...item.usuarios,...filas].map(u=>[u.jid,u])).values()]
    item.text=formatoAvisoExpulsion(item.usuarios)
    item.mentions=item.usuarios.slice(0,MAX_VISIBLES_AVISO).map(u=>u.jid)
    if(mem.timerAvisos){clearTimeout(mem.timerAvisos);mem.timerAvisos=null}
    procesarAvisos()
    return item
}

function procesarAvisos() {
    if (mem.enviandoAvisos || mem.timerAvisos || !mem.avisosPendientes.length) return
    const esperar = ms => {
        mem.timerAvisos = setTimeout(() => {
            mem.timerAvisos = null
            procesarAvisos()
        }, Math.max(100, ms))
        mem.timerAvisos.unref?.()
    }
    if (paused()) {
        esperar(mem.pausa - Date.now() + 1000)
        return
    }

    const finalizar = (item, estado) => {
        item.estado = estado
        const i = mem.avisosPendientes.indexOf(item)
        if (i >= 0) mem.avisosPendientes.splice(i, 1)
    }

    for (const item of [...mem.avisosPendientes]) {
        if (!autorizado(item.chat)) finalizar(item, 'cancelado')
    }
    if (!mem.avisosPendientes.length) return

    const ahora = Date.now()
    const vence = item => Math.max(item.proximo || 0, mem.avisos.get(item.chat) || 0)
    const item = mem.avisosPendientes.find(a => vence(a) <= ahora)
    if (!item) {
        esperar(Math.min(...mem.avisosPendientes.map(vence)) - ahora)
        return
    }

    mem.enviandoAvisos = true
    item.enCurso=true
    Promise.resolve().then(async () => {
        if (!autorizado(item.chat)) { finalizar(item, 'cancelado'); return }
        if (paused()) return

        const resultado = await enviarAvisoVerificado(item)
        if (resultado.estado === 'pausa') {
            // Solo un 429 explícito permite retomar el aviso después de la pausa.
            if (!paused()) pause()
            item.intentos = (item.intentos || 0) + 1
            if (item.intentos >= CONFIG.intentosAviso) finalizar(item, 'fallido')
            else item.proximo = mem.pausa + 1000
            return
        }
        limpiarCache(mem.avisos)
        mem.avisos.set(item.chat, Date.now() + CONFIG.antispam)
        finalizar(item, resultado.estado === 'enviado'
            ? 'enviado'
            : resultado.estado === 'sin_confirmar' ? 'sin_confirmar'
            : resultado.estado === 'cancelado' ? 'cancelado' : 'fallido')
        if (resultado.estado === 'sin_confirmar') {
            console.warn('[BLACKLIST AVISOS V6.6.1] Aviso sin confirmación; no se duplica:', item.chat)
        }
    }).catch(error => {
        // Un error inesperado no demuestra que el aviso no haya llegado.
        finalizar(item, 'sin_confirmar')
        console.warn('[BLACKLIST AVISOS V6.6.1]', detalleErrorAviso(error))
    }).finally(() => {
        item.enCurso=false
        mem.enviandoAvisos = false
        if (mem.avisosPendientes.length) esperar(1000)
    })
}

async function estadoAvisos(avisos) {
    const limite = Date.now() + CONFIG.esperaInformeAvisos
    while (!paused() && avisos.some(a => a.estado === 'pendiente') && Date.now() < limite) {
        await sleep(Math.min(300, Math.max(0, limite - Date.now())))
    }
    return {
        enviados: avisos.filter(a => a.estado === 'enviado').length,
        recibidos: avisos.filter(a => a.entregado).length,
        sinConfirmar: avisos.filter(a => a.estado === 'sin_confirmar').length,
        pendientes: avisos.filter(a => a.estado === 'pendiente').length,
        fallidos: avisos.filter(a => ['fallido', 'cancelado'].includes(a.estado)).length
    }
}

// ============================================================
// 😀 REACCIONES SIN BLOQUEAR COMANDOS
// ============================================================

function reaccionar(m, emoji) {
    if (
        paused() ||
        typeof m.react !== 'function'
    ) {
        return
    }

    Promise.resolve()
        .then(() => m.react(emoji))
        .catch(error => {
            if (rate(error)) pause()

            console.warn(
                '[BLACKLIST REACCIÓN]',
                error.message
            )
        })
}

// ============================================================
// 📅 FORMATO DE FECHA
// ============================================================

function fecha(value) {
    const date = new Date(Number(value))

    if (
        !value ||
        !Number.isFinite(date.getTime())
    ) {
        return 'Sin fecha'
    }

    return date.toLocaleDateString('es-UY', {
        timeZone: 'America/Montevideo', day: '2-digit', month: '2-digit', year: 'numeric'
    })
}

// ============================================================
// 🎯 SELECCIONAR USUARIO
// ============================================================

function seleccionar(m, cmd, input, list) {
    if (
        cmd === 'unln' &&
        /^\d{1,6}$/.test(input)
    ) {
        const item = list[Number(input) - 1]

        if (!item) {
            throw Error('Consultá .vln')
        }

        return {
            refs: rids(...item),
            reason: '',
            tipo: 'indice'
        }
    }

    const formateado = input.match(/^\+\d[\d ()-]*\d(?=\s|$)/)?.[0]
    const first = formateado || input.split(/\s+/)[0] || ''
    const directo = formateado ? first.replace(/[^+0-9]/g, '') : first

    const contexts = [
        m.msg?.contextInfo,
        m.contextInfo,
        m.message?.extendedTextMessage
            ?.contextInfo
    ].filter(Boolean)

    const menc = ids(
        m.mentionedJid || [],
        contexts.flatMap(
            c => c.mentionedJid || []
        )
    )

    const ctx = contexts.find(c =>
        c.stanzaId || c.quotedMessage
    )

    const q = m.quoted

    // Número o JID directo.

    if (
        /^\+?[1-9]\d{6,14}$/.test(directo) ||
        /^\d+@(lid|s\.whatsapp\.net|c\.us)$/i
            .test(first)
    ) {
        if (menc.length || q || ctx) {
            throw Error(
                'Usá el número sin citar ni mencionar'
            )
        }

        let refs = ids(directo)
        if (cmd === 'ln' && refs[0]?.endsWith('@s.whatsapp.net')) {
            const info = informacionNumero(refs[0])
            if (!info?.valido) {
                throw Error('Número internacional inválido. Incluí el prefijo del país.')
            }
            refs = ids(info.internacional.replace(/[^+0-9]/g, ''))
        }
        return {
            refs,
            reason: input
                .slice(first.length)
                .trim(),
            tipo: 'numero'
        }
    }

    // Mención.

    if (menc.length) {
        return {
            refs: menc,
            reason: input
                .replace(/@\S+/g, '')
                .trim(),
            tipo: 'mencion'
        }
    }

    // Mensaje citado.

    if (q || ctx) {
        const chats = [
            ctx?.remoteJid,
            q?.chat,
            q?.key?.remoteJid
        ].filter(Boolean)

        if (chats.some(jid => jid !== m.chat)) {
            throw Error(
                'Citá un mensaje de este grupo'
            )
        }

        const qid = q?.key?.id || q?.id

        if (
            ctx?.stanzaId &&
            qid &&
            ctx.stanzaId !== qid
        ) {
            throw Error(
                'Cita contradictoria'
            )
        }

        return {
            refs: ids(
                ctx?.participant,
                q?.sender,
                q?.senderAlt,
                q?.senderPn,
                normalize(q?.senderLid, 'lid'),
                q?.key?.participant,
                q?.key?.participantAlt
            ),
            reason: input,
            tipo: 'cita'
        }
    }

    return {
        refs: [],
        reason: input,
        tipo: 'desconocido'
    }
}

// ============================================================
// 📋 .VLN — CONSULTA LOCAL INSTANTÁNEA
// ============================================================

const listasLN = globalThis[Symbol.for('whatsapp-bot.blacklist.lista.v8')] ||
    (globalThis[Symbol.for('whatsapp-bot.blacklist.lista.v8')] = new LRUCache({max:500,ttl:600000}))
const claveListaLN=m=>m.chat+'|'+senderIds(m).sort().join('|')
function filaListaLN(m,n){
    return listasLN.get(claveListaLN(m))?.[n-1]||null
}
async function verLista(
    conn,
    m,
    input
) {
    const list = lista(readDB())
    listasLN.delete(claveListaLN(m))

    if (!list.length) {
        await enviar(
            conn,
            m.chat,
            panel(
                '📋 *Lista negra*',
                '✅ No hay usuarios bloqueados.'
            )
        )

        return
    }

    const registros = list

    const cuerpo =
        `🔒 ${list.length} ${list.length === 1 ? 'usuario bloqueado' : 'usuarios bloqueados'}\n\n` +

        registros.map(([jid, data], i) =>
`*${String(i + 1).padStart(2, '0')}.* ${tag(jid)}
📝 ${motivo(data.reason)}
${detalleTelefono(rids(jid, data))} · ${fecha(data.addedAt)}`
        ).join('\n──────────────\n') +

        '\n\n💡 *.unln 1* — Liberar usuario\n*.motivo 1 texto* — Editar motivo'

    const ok=await enviar(conn,m.chat,panel('📋 *Lista negra*',cuerpo),registros.map(([jid])=>jid))
    if(ok)listasLN.set(claveListaLN(m),registros.map(item=>rids(...item)))
}

// ============================================================
// 🧹 RETIRAR OPERACIONES PENDIENTES
// ============================================================

function cancelarPendientes(refs) {
    for (const [key, item] of mem.pendientesIdentidad) {
        if (same(item.refs, refs)) {
            mem.pendientesIdentidad.delete(key)
            mem.pendientesAuto.delete(key)
        }
    }
    guardarPendientesDisco()
    for (const [key, item] of mem.ingresos) {
        if (same(item.refs, refs)) mem.ingresos.delete(key)
    }
    programarIngresos()
    for (const [key, item] of mem.cola) {
        if (same(item.refs, refs)) {
            mem.cola.delete(key)
        }
    }

    for (const [key, item] of mem.revisiones) {
        if (same(item.refs, refs)) {
            item.cancelado = true
            mem.revisiones.delete(key)
        }
    }
    guardarRevisiones(arranqueBot.conn||global.conn)
}

// ============================================================
// 🕊️ .UNLN — LIBERACIÓN RÁPIDA
// ============================================================

async function actualizarMotivo(conn, m, input) {
    const match = input.match(/^(\d{1,6})\s+([\s\S]+)$/)
    if (!match || Number(match[1]) < 1 || !match[2].trim()) {
        return enviar(conn, m.chat, '💡 Uso: *.motivo 1 nuevo motivo*')
    }

    // Capturar la identidad de la fila antes de esperar el mutex.
    // Si otra liberación renumera la lista, no editar a otra persona.
    const objetivo=filaListaLN(m,Number(match[1]))
    if(!objetivo)return enviar(conn,m.chat,'📋 Consultá *.vln* y elegí el número de la lista.')
    const actualizado = await transaccion(async () => {
        const db = readDB()
        const found = buscar(db, objetivo)
        if (!found.hits.length) return null

        const [jid, registro] = found.hits[0]
        const anterior = motivo(registro.reason)
        const nuevo = motivo(match[2])
        indicesBL.delete(db)
        for (const [key, data] of found.hits) {
            db[key] = { ...data, reason: nuevo }
        }
        await saveDB(db)

        for (const tarea of mem.revisiones.values()) {
            if (same(tarea.refs, found.a)) tarea.reason = nuevo
        }

        return { jid, anterior, nuevo }
    })
    if (!actualizado) return enviar(conn, m.chat, '🔍 Registro no encontrado. Usá *.vln*.')
    const { jid, anterior, nuevo } = actualizado
    const SERVICIO_MOTIVOS=Symbol.for('whatsapp-bot.kicklid.motivos.v1')
    const providers=[...new Set(Object.values(global.plugins||{}).filter(p=>typeof p==='function'&&!p.disabled&&typeof p[SERVICIO_MOTIVOS]==='function'))]
    if(providers.length===1){
        try{await providers[0][SERVICIO_MOTIVOS]()}catch(e){console.warn('[BLACKLIST MOTIVO] Sincronización diferida.')}
    }

    await enviar(conn, m.chat, panel(
        '📝 *Motivo actualizado*',
        `👤 ${tag(jid)} · Registro ${String(Number(match[1])).padStart(2, '0')}\n\n*Anterior:* ${anterior}\n*Nuevo:* ${nuevo}\n\n🔒 Bloqueo vigente.`
    ), [jid])
}

async function liberar(
    conn,
    m,
    input
) {
    const orden = ++mem.ordenLN
    let db = readDB()

    const numero=input.match(/^#?(\d{1,6})$/)
    const fila=numero?filaListaLN(m,Number(numero[1])):null
    if(numero&&!fila)return enviar(conn,m.chat,'📋 Consultá *.vln* y elegí el número que querés liberar.')
    const selected=fila?{refs:fila,reason:'',tipo:'indice'}:seleccionar(m,'unln',input,lista(db))

    if (!valid(selected.refs)) {
        await enviar(
            conn,
            m.chat,
            '👤 Mencioná, citá o indicá un número.'
        )

        return
    }

    let refs = selected.refs
    marcarLiberacionLN(refs, orden)

    // 🚀 Primera búsqueda:
    // exclusivamente en la base de datos.

    let found = buscar(db, refs)

    // Consultar PN/LID únicamente si
    // no existe una coincidencia local.

    if (!found.hits.length && !paused()) {
        try {
            refs = await resolver(
                conn,
                refs
            )

            db = readDB()

            found = buscar(db, refs)

        } catch (error) {
            if (rate(error)) pause()

            console.warn(
                '[BLACKLIST UNLN]',
                error.message
            )
        }
    }

    // Último recurso:
    // comprobar identidad en el grupo.

    if (!found.hits.length && !paused()) {
        try {
            const meta = await metadata(conn,m.chat,false)

            const p = persona(meta, refs)

            if (p) {
                refs = ids(
                    refs,
                    pids(p)
                )

                if (!valid(refs)) {
                    throw Error(
                        'Identidad contradictoria'
                    )
                }

                refs = await resolver(
                    conn,
                    refs
                )
            }

        } catch (error) {
            if (rate(error)) pause()

            console.warn(
                '[BLACKLIST UNLN METADATA]',
                error.message
            )

            if (!valid(refs)) {
                throw error
            }
        }
    }

    // Ninguna consulta de red dentro de la transacción.
    // Se comprueba de nuevo la lista y se cancelan las altas anteriores.
    const liberado = await transaccion(async () => {
        db = readDB()
        found = buscar(db, refs)
        marcarLiberacionLN(found.hits.length ? found.a : refs, orden)
        if (!found.hits.length) return null

        const jid = found.hits[0][0]
        indicesBL.delete(db)
        for (const [key, data] of found.hits) {
            db[key] = {
                ...data,
                banned: false,
                removedAt: Date.now(),
                removedBy: m.sender
            }
        }

        await saveDB(db)
        if (!lista(db).length) {
            mem.pendientesIdentidad.clear()
            mem.pendientesAuto.clear()
            mem.pendientesSaturados = false
            guardarPendientesDisco()
        }
        cancelarPendientes(found.a)
        return { jid }
    })

    if (!liberado) {
        await enviar(conn, m.chat, paused()
            ? '🔍 Identidad no encontrada. Usá *.vln* y liberá por número de lista.'
            : 'ℹ️ Este usuario no tiene un bloqueo activo.')
        return
    }
    const { jid } = liberado
    console.log('[BLACKLIST] Usuario liberado correctamente.')

    const enviado = await enviar(
        conn,
        m.chat,
        panel(
            '🕊️ *Bloqueo retirado*',
            `${tag(jid)}\n\n✅ Ya no está bloqueado en los grupos autorizados.`
        ),
        [jid]
    )

    if (enviado) {
        reaccionar(m, '🕊️')
    } else {
        console.warn(
            '[BLACKLIST] Liberación guardada, pero WhatsApp no permitió enviar la confirmación.'
        )
    }
}

// ============================================================
// 🧹 .CLRN — LIMPIEZA INDEPENDIENTE
// ============================================================

async function limpiarLista(conn, m) {
    const orden = ++mem.ordenLN
    // Cancelar altas que comenzaron antes de este vaciado.
    for (const prep of mem.preparacionesLN) {
        if (prep.orden < orden) prep.cancelada = true
    }
    const list = await transaccion(async () => {
        const db = readDB()
        const list = lista(db)

        indicesBL.delete(db)
        for (const [, data] of list) {
            data.banned = false
            data.removedAt = Date.now()
            data.removedBy = m.sender
        }

        await saveDB(db)

        mem.cola.clear()
        mem.ingresos.clear()
        for (const entrada of mem.entradasRealesBot.values()) entrada.estado = 'finalizado'
        mem.revisionesIngresoBot.clear()
        programarIngresos()
        mem.pendientesIdentidad.clear()
        mem.pendientesAuto.clear()
        mem.pendientesSaturados = false
        guardarPendientesDisco()

        for (const item of mem.revisiones.values()) {
            item.cancelado = true
        }

        mem.revisiones.clear()
        guardarRevisiones(conn)
        mem.intentos.clear()

        console.log(
            `[BLACKLIST] ${list.length} registros liberados.`
        )

        return list
    })

    const enviado = await enviar(
        conn,
        m.chat,
        panel(
            '🧹 *Lista negra restablecida*',
            `🕊️ Usuarios liberados: ${list.length}\n✅ No quedan bloqueos activos.`
        )
    )

    if (enviado) {
        reaccionar(m, '🧹')
    }
}

// ============================================================
// 🚫 EXPULSIÓN VERIFICADA
// ============================================================

async function kickUser(
    conn,
    chat,
    refs,
    meta,
    avisar = true,
    confirmados = null,
    avisoCorto = false,
    reintento = false,
    opciones = null
) {
    if (!autorizado(chat) || paused()) {
        return 'omitido'
    }

    try {
        // Comprobar que el usuario siga
        // bloqueado antes de consultar.

        const actualInicial=readDB()
        const bloqueo=buscar(actualInicial,refs)
        if (!bloqueo.hits.length) return 'liberado'
        // Para .analizar2, un LID guardado como bloqueo activo es un
        // identificador completo por sí mismo. No exigir resolver su
        // número si el participante del grupo coincide exactamente.
        const guardado=opciones?.lidDirecto
            ? coincidenciaLidGuardado(actualInicial,refs) : null
        const lid=guardado?.a.find(j=>j.endsWith('@lid'))
        meta = meta || await metadata(conn,chat)
        const exactos=lid?meta.participants.filter(p=>pids(p).includes(lid)):[]
        if(exactos.length>1)throw Error('Identidad contradictoria')
        const directo=exactos.length===1
        const resolved=directo
            ? ids(bloqueo.a,pids(exactos[0]))
            : await resolver(conn,refs,reintento)
        if(!valid(resolved))throw Error('Identidad contradictoria')
        let p=persona(meta,resolved)

        if (!p) {
            return meta.participants.every(member =>
                valid(pids(member)) && comparable(resolved, pids(member))
            ) ? 'ausente' : 'sin_resolver'
        }
        // A scan snapshot may be stale. Get fresh permissions before removing.
        meta=await metadata(conn,chat,true)
        const versionPermisos=estadoMotor(conn).versiones.get(chat)||0
        p=persona(meta,resolved)
        if(!p)return meta.participants.every(member=>valid(pids(member))&&comparable(resolved,pids(member)))?'ausente':'sin_resolver'
        const a=directo?ids(resolved,pids(p)):await resolver(conn,ids(resolved,pids(p)),reintento)
        if(!valid(a))throw Error('Identidad contradictoria')

        // En revisión vinculada, usar el mismo verificador de .ls.
        // Conserva todas las cuentas protegidas aunque el PN del objetivo
        // no esté disponible. En el resto de comandos no cambia nada.
        if(typeof opciones?.verificarProteccion==='function'){
            const permiso=await opciones.verificarProteccion(meta,p,a)
            if(permiso!=='permitido')return ['protegido','sin_admin','sin_resolver'].includes(permiso)?permiso:'sin_resolver'
        }else{
            if(await protegido(conn,meta,p,a,reintento))return 'protegido'
            const botRefs=await resolver(conn,refsBot(conn),reintento)
            const bot=persona(meta,botRefs)
            if(!['admin','superadmin','creator'].includes(bot?.admin)&&
                bot?.admin!==true&&bot?.isAdmin!==true&&bot?.isSuperAdmin!==true)return 'sin_admin'
        }

        const registro =
            buscar(readDB(), a).hits[0]

        if (!registro) {
            return 'liberado'
        }

        const user = p.id || p.jid

        if (!normalize(user)) {
            return 'fallo'
        }

        // En modo directo no volver a agregar un alias que pudo ser
        // retirado del bloqueo durante la operación.
        if(!directo)await guardarAliases(a)

        // Verificación final justo antes
        // de solicitar la expulsión.

        let motivoConfirmado = motivo(registro[1].reason)
        let entradaSolicitud=estadoMotor(conn).reingresos.get(chat)||0
        const result = await api(async () => {
            const decision = await transaccion(() => {
                const vigente=readDB()
                const actual=buscar(vigente,a).hits[0]
                if (!autorizado(chat) || !actual ||
                    (directo&&!coincidenciaLidGuardado(vigente,[lid]))) return { liberado: true }
                motivoConfirmado = motivo(actual[1].reason)

                // Iniciar la solicitud mientras se verifica el registro.
                // Devolver un objeto, no la promesa directamente: el mutex
                // se libera antes de esperar la respuesta de WhatsApp.
                if(remocionReciente(conn,chat,ids(user,a)))return {duplicado:true}
                if((estadoMotor(conn).versiones.get(chat)||0)!==versionPermisos)throw Error('Permisos o participantes cambiaron; repetir revisión')
                entradaSolicitud=estadoMotor(conn).reingresos.get(chat)||0
                const operacion = Promise.resolve(conn.groupParticipantsUpdate(chat, [user], 'remove'))
                    .then(r=>{if(respuestaRemocion200(r,ids(user,a)))registrarRemocion(conn,chat,ids(user,a),entradaSolicitud);return r})
                operacion.catch(() => {})
                return { operacion }
            })
            if (decision.liberado||decision.duplicado) return decision
            return decision.operacion
        },10)

        if(result?.duplicado)return 'ausente'
        if (result?.liberado) {
            return 'liberado'
        }

        const fila=Array.isArray(result)
            ? result.find(x=>same(ids(x?.jid,x?.id,x?.participant),ids(user,a)))||
              (result.length===1&&!ids(result[0]?.jid,result[0]?.id,result[0]?.participant).length?result[0]:null)
            : (!ids(result?.jid,result?.id,result?.participant).length||same(ids(result?.jid,result?.id,result?.participant),ids(user,a))?result:null)
        const status=fila?.status

        if (rate(status)||(Array.isArray(result)&&result.some(x=>rate(x?.status)))) {
            pause()

            return 'fallo'
        }

        if (
            status != null &&
            Number(status) !== 200
        ) {
            return 'fallo'
        }

        if (status == null) {
            const fresh = await metadata(
                conn,
                chat,true
            )

            if (
                persona(fresh, a) ||
                fresh.participants.some(
                    p => !comparable(a, pids(p))
                )
            ) {
                return 'fallo'
            }
        }

        if(status==null)registrarRemocion(conn,chat,ids(user,a),entradaSolicitud)
        if (avisar) {
            const fila={jid:normalize(user),reason:motivoConfirmado}
            if(typeof opciones?.acumularAviso==='function')opciones.acumularAviso(chat,fila)
            else avisoUsuarios(conn,chat,[fila])
        }

        if (Array.isArray(confirmados)) {
            confirmados.push({ jid: normalize(user), reason: motivoConfirmado })
        }
        return 'expulsado'

    } catch (error) {
        if (rate(error)) pause()

        console.warn(
            '[BLACKLIST EXPULSIÓN]',
            error.message
        )

        if (error?.code==='VINCULO_PNLID'||/identidad.*(sin resolver|ambigua|contradictoria)|mapeo.*contradictorio/i.test(error.message)) {
            return 'sin_resolver'
        }
        return 'fallo'
    }
}

// ============================================================
// 🌐 REVISIÓN GLOBAL DE GRUPOS
// ============================================================

async function revisarGrupos(
    conn,
    refs,
    origen,
    tarea
) {
    const resultado = {
        revisados: 0,
        encontrados: 0,
        expulsados: 0,
        sinAdmin: 0,
        fallos: 0,
        protegidos: 0,
        incompleto: false,
        cancelado: false,
        estadoOrigen: 'ausente'
    }

    let identidad = await resolver(
        conn,
        refs
    )

    const chats = new Set(
        [...GRUPOS_AUTORIZADOS]
            .filter(grupo)
    )

    for (const chat of Object.keys(
        global.db?.data?.chats || {}
    )) {
        if (autorizado(chat)) {
            chats.add(chat)
        }
    }

    // Priorizar el grupo donde se
    // ejecutó el comando.

    const orden = [
        ...new Set([
            origen,
            ...chats
        ])
    ].filter(autorizado)

    const metadatos = new Map()

    const cancelado = () =>
        tarea.cancelado ||
        !buscar(readDB(), identidad)
            .hits.length

    // Primera revisión:
    // identificar correctamente PN/LID.

    for (const chat of orden) {
        if (cancelado()) {
            resultado.cancelado = true
            break
        }

        if (paused()) {
            resultado.incompleto = true
            break
        }

        try {
            const meta = await metadata(
                conn,
                chat
            )

            metadatos.set(chat, meta)

            resultado.revisados++

            const p = persona(
                meta,
                identidad
            )

            if (p) {
                identidad = await resolver(
                    conn,
                    ids(
                        identidad,
                        pids(p)
                    )
                )
            }

        } catch (error) {
            if (rate(error)) pause()

            resultado.fallos++
            resultado.incompleto = true

            if (chat === origen) {
                resultado.estadoOrigen =
                    'fallo'
            }
        }
    }

    if (cancelado()) {
        resultado.cancelado = true

        return resultado
    }

    await guardarAliases(identidad)

    // Segunda revisión:
    // aplicar expulsiones verificadas.

    for (const [chat, meta] of metadatos) {
        if (cancelado()) {
            resultado.cancelado = true
            break
        }

        if (paused()) {
            resultado.incompleto = true
            break
        }

        try {
            const p = persona(
                meta,
                identidad
            )

            if (!p) continue

            resultado.encontrados++

            const estado = await kickUser(
                conn,
                chat,
                identidad,
                meta,
                true,
                null,
                tarea.tipo === 'mencion'
            )

            if (chat === origen) {
                resultado.estadoOrigen =
                    estado
            }

            if (estado === 'expulsado') {
                resultado.expulsados++

            } else if (estado === 'sin_admin') {
                resultado.sinAdmin++

            } else if (estado === 'protegido') {
                resultado.protegidos++

            } else if (estado === 'liberado') {
                resultado.cancelado = true
                break

            } else if (estado !== 'ausente') {
                resultado.fallos++
            }

        } catch (error) {
            if (rate(error)) pause()

            resultado.fallos++

            if (chat === origen) {
                resultado.estadoOrigen =
                    'fallo'
            }
        }
    }

    return resultado
}

// ============================================================
// 📊 INFORME DE REVISIÓN
// ============================================================

// Persistir exclusivamente revisiones de altas manuales .ln.
// Al recuperar se comprueba la cuenta, la vigencia del bloqueo y los
// miembros reales antes de solicitar una expulsión. No se reenvían avisos antiguos.
const REVISIONES_FILE=path.resolve('./database/blacklist-revisiones.json')
const logMotorBL=pino({name:'BLACKLIST V8.0'})
const esquemaRevisiones=z.object({
    version:z.literal(1),cuenta:z.array(z.string()).min(1).max(2),
    tareas:z.array(z.object({chat:z.string(),refs:z.array(z.string()).min(1).max(2),
        creado:z.number().finite()})).max(CONFIG.maxCola)
})
function cargarRevisiones(conn){
    if(mem.revisionesCuentaV8)return mismoBotDiario(conn,mem.revisionesCuentaV8)
    if(!conexionListaBot(conn))return false
    const cuenta=refsBot(conn)
    try{
        const raw=fs.readFileSync(REVISIONES_FILE,'utf8'),d=esquemaRevisiones.parse(JSON.parse(raw))
        if(d.version!==1||!Array.isArray(d.cuenta)||!mismoBotDiario(conn,ids(d.cuenta))||!Array.isArray(d.tareas))
            throw Error('Diario de revisiones no verificable')
        const db=readDB()
        for(const t of d.tareas.slice(0,CONFIG.maxCola)){
            if(!t||!Array.isArray(t.refs)||!valid(ids(t.refs))||!grupo(t.chat)||
                !Number.isFinite(t.creado)||Date.now()-t.creado>VIDA_INGRESO||t.creado>Date.now())continue
            const found=buscar(db,ids(t.refs))
            if(!found.hits.length)continue
            const [jid,row]=found.hits[0]
            if(!mem.revisiones.has(jid))mem.revisiones.set(jid,{conn,chat:t.chat,refs:found.a,
                jid,reason:motivo(row.reason),tipo:'mencion',creado:t.creado,cancelado:false})
        }
        mem.revisionesTextoV8=raw
    }catch(e){
        if(e.code!=='ENOENT'){logMotorBL.warn('No se recuperó el diario de revisiones; se conservó sin cambios');return false}
    }
    mem.revisionesCuentaV8=cuenta
    return true
}
function guardarRevisiones(conn){
    if(!conn||!cargarRevisiones(conn))return false
    try{
        const tareas=[...mem.revisiones.values()].filter(t=>!t.cancelado&&valid(t.refs)&&grupo(t.chat)&&
            (!t.conn||mismoBotDiario(conn,refsBot(t.conn))))
            .slice(0,CONFIG.maxCola).map(t=>({chat:t.chat,refs:t.refs,creado:t.creado||(t.creado=Date.now())}))
        const raw=JSON.stringify({version:1,cuenta:mem.revisionesCuentaV8,tareas},null,2)
        if(raw!==mem.revisionesTextoV8){
            fs.mkdirSync(path.dirname(REVISIONES_FILE),{recursive:true})
            writeFileAtomic.sync(REVISIONES_FILE,raw,{mode:0o600,fsync:true})
            mem.revisionesTextoV8=raw
        }
        return true
    }catch(e){logMotorBL.warn('No se pudo guardar la cola manual');return false}
}

async function ejecutarRevision(tarea) {
    const {
        conn,
        chat,
        refs,
        jid,
        reason,
        tipo
    } = tarea

    if (
        tarea.cancelado ||
        !buscar(readDB(), refs).hits.length
    ) {
        return
    }

    const resultado = await revisarGrupos(
        conn,
        refs,
        chat,
        tarea
    )

    if (
        resultado.cancelado ||
        tarea.cancelado ||
        !buscar(readDB(), refs).hits.length
    ) {
        return
    }

    // Número o JID: una sola confirmación final, con incidencias si existen.
    if (tipo === 'numero') {
        const lineas = [
            tag(jid),
            '📝 Motivo: ' + motivo(buscar(readDB(), refs).hits[0]?.[1]?.reason || reason),
            '',
            '🔒 Bloqueo global activo.',
            '👥 Grupos revisados: ' + resultado.revisados + '/' + GRUPOS_AUTORIZADOS.size,
            '🔍 Coincidencias: ' + resultado.encontrados,
            '🚫 Expulsiones: ' + resultado.expulsados,
            ...(resultado.sinAdmin ? ['⚠️ Sin administrador: ' + resultado.sinAdmin] : []),
            ...(resultado.protegidos ? ['🛡️ Protegidos: ' + resultado.protegidos] : []),
            ...(resultado.fallos ? ['❌ Fallos: ' + resultado.fallos] : []),
            '',
            resultado.revisados === 0 ? '⚠️ No se pudo revisar ningún grupo.'
                : resultado.incompleto ? '⚠️ Revisión incompleta.'
                : resultado.fallos || resultado.sinAdmin ? '⚠️ Revisión finalizada con incidencias.'
                : '✅ Revisión finalizada.'
        ]
        await enviar(conn, chat, panel('🚫 *Usuario bloqueado*', lineas.join('\n')), [jid])
        return
    }

    // La mención solo recibe avisos de expulsión confirmada.
    if (tipo === 'mencion') return

    // Informe simplificado por cita.

    let estado =
        '🔒 Bloqueo global activo.'

    if (
        resultado.estadoOrigen === 'expulsado'
    ) {
        estado =
            '✅ Expulsión confirmada en este grupo.'

    } else if (
        resultado.estadoOrigen === 'sin_admin'
    ) {
        estado =
            '⚠️ Bloqueado, pero sin permisos para expulsarlo en este grupo.'

    } else if (
        resultado.estadoOrigen === 'protegido'
    ) {
        estado =
            '🛡️ Bloqueado, con protección en este grupo.'

    } else if (
        resultado.estadoOrigen === 'fallo' ||
        resultado.incompleto
    ) {
        estado =
            '⏳ Bloqueo activo. Expulsión aún sin confirmar.'

    } else if (resultado.expulsados > 0) {
        estado =
            '🚫 Bloqueado. Expulsiones confirmadas en otros grupos.'
    }

    await enviar(
        conn,
        chat,
        panel(
            '🔒 *Bloqueo global*',
            `👤 ${tag(jid)}\n📝 Motivo: ${motivo(buscar(readDB(), refs).hits[0]?.[1]?.reason || reason)}\n\n${estado}`
        ),
        [jid]
    )
}

// ============================================================
// 🚫 .LN — AGREGAR A LISTA NEGRA
// ============================================================

async function bloquear(
    conn,
    m,
    input
) {
    if (paused()) {
        await enviar(
            conn,
            m.chat,
            '⏸️ Consultas temporalmente limitadas por WhatsApp. Podés usar *.unln*, *.vln* y *.clrn*.'
        )

        return
    }

    const selected = seleccionar(
        m,
        'ln',
        input,
        lista(readDB())
    )

    if (!valid(selected.refs)) {
        await enviar(
            conn,
            m.chat,
            '👤 Mencioná, citá o indicá un número.'
        )

        return
    }

    if (mem.preparacionesLN.size >= CONFIG.maxCola) {
        return enviar(conn, m.chat, '⏳ Hay operaciones en curso. Probá nuevamente en unos instantes.')
    }
    const prep = { orden: ++mem.ordenLN, refs: selected.refs, cancelada: false }
    mem.preparacionesLN.add(prep)
    try {
        let refs = await resolver(
            conn,
            selected.refs
        )

        if (altaCancelada(prep, refs)) {
            return enviar(conn, m.chat, '🕊️ La solicitud de bloqueo fue cancelada.')
        }

        const meta = await metadata(
            conn,
            m.chat
        )

        const p = persona(meta, refs)

        if (p) {
            refs = await resolver(
                conn,
                ids(refs, pids(p))
            )
        }

        if (altaCancelada(prep, refs)) {
            return enviar(conn, m.chat, '🕊️ La solicitud de bloqueo fue cancelada.')
        }

        const actor = await resolver(
            conn,
            senderIds(m)
        )

        const actorP = persona(
            meta,
            actor
        )

        if (
            !actorP ||
            same(
                refs,
                ids(actor, pids(actorP))
            ) ||
            await protegido(
                conn,
                meta,
                p,
                refs
            )
        ) {
            await enviar(
                conn,
                m.chat,
                '🛡️ Este usuario está protegido.'
            )

            return
        }

        // Lectura actualizada después de
        // todas las operaciones asíncronas.

        const resultado = await transaccion(async () => {
            const db = readDB()

            const found = buscar(
                db,
                refs
            )

            const jid =
                found.hits[0]?.[0] ||
                found.a.find(
                    j => j.endsWith('@s.whatsapp.net')
                ) ||
                found.a[0]

            const reason = found.hits.length
                ? motivo(found.hits[0][1].reason)
                : motivo(selected.reason)

            // Comprobar nuevamente los alias
            // incorporados desde la base local.

            if (!same(refs, found.a)) {
                throw Error(
                    'No se pudo verificar la identidad'
                )
            }

            if (
                found.a.some(id => !refs.includes(id))
            ) {
                throw Error(
                    'Existen alias adicionales sin verificar'
                )
            }

            if (altaCancelada(prep, found.a)) return { estado: 'cancelada' }

            indicesBL.delete(db)
            db[jid] = {
                ...db[jid],
                banned: true,
                reason,
                addedBy:
                    found.hits[0]?.[1]?.addedBy ||
                    m.sender,
                addedAt:
                    found.hits[0]?.[1]?.addedAt ||
                    Date.now(),
                aliases: found.a
            }

            for (const [key] of found.hits) {
                if (key !== jid) {
                    db[key].banned = false
                }
            }

            await saveDB(db)

            console.log(
                '[BLACKLIST] Bloqueo guardado correctamente.'
            )

            const existente = mem.revisiones.get(jid)
            if (existente) return { estado: 'existente' }
            if (mem.revisiones.size >= CONFIG.maxCola) return { estado: 'llena' }

            const tarea = {
                conn,
                chat: m.chat,
                refs: found.a,
                jid,
                reason,
                tipo: selected.tipo,
                cancelado: false
            }

            mem.revisiones.set(
                jid,
                tarea
            )
            guardarRevisiones(conn)

            return { estado: 'guardado', jid, reason, found, tarea }
        })

        if (resultado.estado === 'cancelada') {
            return enviar(conn, m.chat, '🕊️ La solicitud de bloqueo fue cancelada.')
        }
        if (resultado.estado === 'existente') {
            return enviar(conn, m.chat, '🔒 Ya está bloqueado. Revisión en curso.')
        }
        if (resultado.estado === 'llena') {
            return enviar(conn, m.chat, '🔒 Bloqueo activo. Revisión en espera.')
        }
        const { jid, reason, found, tarea } = resultado
        if (tarea.cancelado || altaCancelada(prep, found.a) || !buscar(readDB(), found.a).hits.length) {
            iniciarProcesador()
            return
        }

        // La mención no tiene informe final: conservar una confirmación breve.
        // Número/JID y cita solo reciben la reacción de alta y el informe final.
        if (selected.tipo === 'mencion') {
            await enviar(conn, m.chat, panel('🔒 *Bloqueo global*',
                `👤 ${tag(jid)}\n📝 Motivo: ${reason}\n\n_Bloqueo activo en los grupos autorizados._`), [jid])
        }

        if (!tarea.cancelado) {
            reaccionar(m, '🚫')
            iniciarProcesador()
        }
    } finally {
        mem.preparacionesLN.delete(prep)
        depurarLiberacionesLN()
    }
}


// ============================================================
// 🆔 DIAGNÓSTICO DE IDENTIDADES PENDIENTES
// ============================================================

function guardarPendientesDisco() {
    try {
        const ahora = Date.now()
        const items = []
        for (const [key, item] of mem.pendientesIdentidad) {
            if (!autorizado(item.chat) || ahora - item.actualizado > CONFIG.retencionPendientes) {
                mem.pendientesIdentidad.delete(key)
                mem.pendientesAuto.delete(key)
                continue
            }
            items.push({
                key, chat: item.chat, nombre: String(item.nombre || 'Grupo').slice(0, 80),
                refs: ids(item.refs).slice(0, 4),
                motivo: String(item.motivo || '').slice(0, 220),
                intentos: Math.min(100000, Number(item.intentos) || 0),
                actualizado: item.actualizado,
                proximo: item.proximo || 0
            })
        }
        fs.mkdirSync(path.dirname(PENDIENTES_FILE), { recursive: true })
        writeFileAtomic.sync(PENDIENTES_FILE, JSON.stringify({ version: 1, items, saturados: Boolean(mem.pendientesSaturados) }, null, 2), { mode: 0o600, fsync: true })
    } catch (error) {
        console.warn('[BLACKLIST PENDIENTES DISCO]', error.message)
    }
}

function cargarPendientesDisco() {
    if (mem.pendientesDiscoCargados) return
    mem.pendientesDiscoCargados = true
    try {
        const data = JSON.parse(fs.readFileSync(PENDIENTES_FILE, 'utf8'))
        if (data?.version !== 1 || !Array.isArray(data.items)) throw Error('Formato de pendientes inválido')
        if (!lista(readDB()).length) {
            mem.pendientesIdentidad.clear()
            mem.pendientesAuto.clear()
            mem.pendientesSaturados = false
            guardarPendientesDisco()
            return
        }

        const ahora = Date.now()
        for (const [indice, raw] of data.items.slice(0, CONFIG.maxPendientes).entries()) {
            if (!raw || !autorizado(raw.chat) || !Number.isFinite(raw.actualizado) ||
                raw.actualizado > ahora || ahora - raw.actualizado > CONFIG.retencionPendientes ||
                !Array.isArray(raw.refs) || raw.refs.length > 4) continue
            const refs = ids(raw.refs)
            if (raw.refs.length && refs.length !== raw.refs.length) continue
            const key = clavePendiente(raw.chat, refs, indice + 1)
            if (mem.pendientesIdentidad.has(key)) continue
            if (mem.pendientesIdentidad.size >= CONFIG.maxPendientes) break
            mem.pendientesIdentidad.set(key, {
                key, chat: raw.chat, refs,
                nombre: String(raw.nombre || 'Grupo').replace(/[\r\n\x00-\x1f]/g, ' ').slice(0, 80),
                motivo: String(raw.motivo || 'Identidad pendiente.').replace(/[\r\n\x00-\x1f]/g, ' ').slice(0, 220),
                intentos: Math.max(0, Math.min(100000, Number(raw.intentos) || 0)),
                actualizado: raw.actualizado,
                proximo: Math.min(ahora + CONFIG.cooldownPendiente, Number(raw.proximo) || 0)
            })
        }
        mem.pendientesSaturados = Boolean(mem.pendientesSaturados || data.saturados)
        guardarPendientesDisco()
    } catch (error) {
        if (error?.code !== 'ENOENT') console.warn('[BLACKLIST PENDIENTES DISCO]', error.message)
    }
}

function clavePendiente(chat, refs, indice = 0) {
    return chat + ':' + (ids(refs).sort().join('|') || 'sin-identificador:' + indice)
}

function registrarPendientes(chat, nombre, pendientes, razones, completo) {
    // Una revisión parcial no puede borrar registros de una revisión anterior.
    const nuevos = new Map()
    let indice = 0
    for (const p of pendientes) {
        const data = razones.get(p) || {}
        const refs = ids(data.refs || pids(p))
        const key = clavePendiente(chat, refs, ++indice)
        const anterior = mem.pendientesIdentidad.get(key)
        nuevos.set(key, {
            key, chat, nombre,
            refs,
            motivo: data.motivo || 'WhatsApp no proporcionó datos comparables.',
            intentos: anterior?.intentos || 0,
            actualizado: Date.now(),
            proximo: anterior?.proximo || 0
        })
    }
    if (completo) {
        for (const [key, item] of mem.pendientesIdentidad) {
            if (item.chat === chat && !nuevos.has(key)) {
                mem.pendientesIdentidad.delete(key)
                mem.pendientesAuto.delete(key)
            }
        }
    }

    for (const [key, item] of nuevos) {
        if (mem.pendientesIdentidad.has(key) ||
            mem.pendientesIdentidad.size < CONFIG.maxPendientes) {
            mem.pendientesIdentidad.set(key, item)
        } else {
            mem.pendientesSaturados = true
        }
    }
    guardarPendientesDisco()
}

function quitarPendiente(item) {
    if (mem.pendientesIdentidad.get(item.key) === item) {
        mem.pendientesIdentidad.delete(item.key)
        mem.pendientesAuto.delete(item.key)
        guardarPendientesDisco()
    }
    return true
}

function cambiarPendiente(item, motivo) {
    item.motivo = motivo
    item.actualizado = Date.now()
    guardarPendientesDisco()
    return 'pendiente'
}

// Solo acepta identificadores del remitente real; no texto ni menciones.
function observarPendientes(conn, chat, refs) {
    if (!conn || !autorizado(chat) || !valid(refs)) return false
    if (refs.length === 2) {
        try {
            const relevante = mem.pendientesIdentidad.size ||
                buscar(readDB(), refs).hits.length
            if (relevante) {
                recordarPar(refs[0], refs[1])
            }
        }
        catch (error) {
            console.warn('[BLACKLIST DIAGNÓSTICO]', error.message)
            return false
        }
    }

    const ahora = Date.now()
    let programados = false
    let mismoGrupo = false
    for (const item of mem.pendientesIdentidad.values()) {
        if (!autorizado(item.chat) || !valid(item.refs) || !same(refs, item.refs)) continue
        const combinados = ids(refs, item.refs)
        if (!valid(combinados)) continue

        // Una pareja PN/LID nueva puede desbloquear el diagnóstico antes del cooldown.
        const evidenciaNueva = combinados.length === 2 &&
            item.refs.length < combinados.length && item.nuevaEvidencia !== combinados.sort().join('|')
        if (mem.pendientesAuto.has(item.key)) {
            if (item.chat === chat) mismoGrupo = true
            continue
        }
        if (!evidenciaNueva && item.proximo > ahora) continue
        if (mem.pendientesAuto.size >= CONFIG.maxCola) break
        if (evidenciaNueva) item.nuevaEvidencia = combinados.sort().join('|')
        item.proximo = ahora + CONFIG.cooldownPendiente
        mem.pendientesAuto.set(item.key, { conn, key: item.key })
        programados = true
        if (item.chat === chat) mismoGrupo = true
    }

    if (programados) iniciarProcesador()
    return mismoGrupo
}

function recibirMapeoBaileys(conn, dato) {
    const pares = Array.isArray(dato) ? dato : [dato]
    let programados = false
    for (const item of pares.slice(0, CONFIG.maxCache)) {
        try {
            // LIDMapping { lid, pn }. Una señal por sí sola no prueba identidad.
            const lid = normalize(item?.lid, 'lid')
            const pn = normalize(item?.pn, 's.whatsapp.net')
            if (!lid.endsWith('@lid') || !pn.endsWith('@s.whatsapp.net')) continue
            const par = ids(lid, pn)
            if (!valid(par) || par.length !== 2) continue

            const ahora = Date.now()
            for (const p of mem.pendientesIdentidad.values()) {
                if (!autorizado(p.chat) || !valid(p.refs) || !same(p.refs, par) ||
                    !valid(ids(p.refs, par)) || mem.pendientesAuto.has(p.key)) continue
                if (p.ultimoEvento && ahora - p.ultimoEvento < CONFIG.cooldownPendiente) continue
                if (mem.pendientesAuto.size >= CONFIG.maxCola) break
                p.ultimoEvento = ahora
                p.proximo = ahora + CONFIG.cooldownPendiente
                // No alimentar la caché ni escribir la lista negra con el evento.
                // Exigir corroboración explícita mediante metadata del grupo.
                mem.pendientesAuto.set(p.key, { conn, key: p.key, parEvento: par })
                programados = true
            }
        } catch (error) {
            console.warn('[BLACKLIST LID EVENTO]', error.message)
        }
    }
    if (programados) iniciarProcesador()
}

function activarEventoIdentidad(conn) {
    const ev = conn?.ev
    if (!ev || typeof ev.on !== 'function') return
    const anterior = mem.listenersIdentidad.get(ev)
    if (anterior?.instancia === INSTANCIA_IDENTIDAD) return
    if (anterior) {
        const quitar = ev.off || ev.removeListener
        if (typeof quitar !== 'function') return
        quitar.call(ev, 'lid-mapping.update', anterior.listener)
    }
    const listener = dato => recibirMapeoBaileys(conn, dato)
    ev.on('lid-mapping.update', listener)
    mem.listenersIdentidad.set(ev, { instancia: INSTANCIA_IDENTIDAD, listener })
}

async function revisarPendiente(conn, item, metadatos = new Map(), bloqueados = new Map(), parEvento = null, soloLidGuardado = false, opciones = null) {
    if (mem.pendientesIdentidad.get(item.key) !== item) return 'omitido'
    if (!autorizado(item.chat)) { quitarPendiente(item); return 'desautorizado' }
    if (paused()) return 'pendiente'

    item.intentos++
    item.proximo = Date.now() + CONFIG.cooldownPendiente

    try {
        const dbInicial = readDB()
        if (!lista(dbInicial).length) {
            if (soloLidGuardado) return 'omitido'
            quitarPendiente(item); return 'sin_coincidencia'
        }
        if (soloLidGuardado && !coincidenciaLidGuardado(dbInicial,item.refs)) return 'omitido'
        if (!valid(item.refs)) {
            return cambiarPendiente(item, item.refs.length
                ? 'Identificadores contradictorios; requiere un análisis global nuevo.'
                : 'El registro del participante no contiene un identificador válido; requiere un análisis global nuevo.')
        }

        let meta = metadatos.get(item.chat)
        if (!meta) {
            meta = await metadata(conn, item.chat)
            if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
            metadatos.set(item.chat, meta)
        }
        if (parEvento) {
            const corroborados = meta.participants.filter(p => {
                const reales = pids(p)
                return valid(reales) && reales.length === 2 &&
                    parEvento.every(id => reales.includes(id)) &&
                    same(item.refs, reales)
            })
            if (corroborados.length !== 1) {
                return cambiarPendiente(item, 'Nueva señal PN/LID recibida; falta confirmación explícita en el grupo.')
            }
        }
        // No iniciar una consulta de número si el LID pendiente ya está
        // guardado como bloqueo activo. La acción vuelve a consultar el
        // grupo, verifica presencia exacta y aplica la protección de .ls.
        const directo=opciones?.lidDirecto&&coincidenciaLidGuardado(readDB(),item.refs)
        if(directo&&directo.a.some(j=>j.endsWith('@lid')&&item.refs.includes(j))){
            const estado=await kickUser(conn,item.chat,directo.a,null,true,null,true,true,opciones)
            if(['expulsado','protegido','liberado','ausente'].includes(estado)){
                quitarPendiente(item)
                return estado
            }
            if(estado==='sin_admin')return cambiarPendiente(item,'Coincidencia confirmada, pero el bot no tiene permisos de administrador.')
            if(estado==='sin_resolver')return cambiarPendiente(item,'No se pudo confirmar la identidad o descartar una cuenta protegida.')
            return cambiarPendiente(item,'No se pudo completar la acción; se verificará nuevamente.')
        }
        // Antes de iniciar consultas, usar las equivalencias vigentes del
        // propio blacklist.json. También ayuda en el comando .pendientes.
        const local = buscar(readDB(), item.refs)
        if (soloLidGuardado && !coincidenciaLidGuardado(readDB(),item.refs)) return 'omitido'
        let refs = await resolver(conn, local.hits.length ? local.a : item.refs, true)
        let p = persona(meta, refs)
        if (!p) {
            if (meta.participants.every(member => valid(pids(member)) && comparable(refs, pids(member)))) {
                quitarPendiente(item)
                return 'ausente'
            }
            return cambiarPendiente(item, 'No se pudo confirmar su presencia con los identificadores actuales del grupo.')
        }

        refs = await resolver(conn, ids(refs, pids(p)), true)
        if (!valid(refs)) return cambiarPendiente(item, 'Identidad contradictoria.')
        const data = readDB()
        let found = buscar(data, refs)
        if (soloLidGuardado && !coincidenciaLidGuardado(data,refs)) return 'omitido'
        if (!found.hits.length) {
            for (const [jid, entry] of lista(data)) {
                const base = rids(jid, entry)
                if (!valid(base) || comparable(refs, base)) continue
                const clave = base.slice().sort().join('|')
                let linked = bloqueados.get(clave)
                if (!linked) {
                    linked = await resolver(conn, base, true)
                    bloqueados.set(clave, linked)
                }
                if (same(refs, linked)) {
                    refs = ids(refs, linked)
                    if (!valid(refs)) return cambiarPendiente(item, 'Coincidencia PN/LID contradictoria.')
                    break
                }
                if (paused()) return cambiarPendiente(item, 'WhatsApp limitó temporalmente las consultas.')
            }
            const actual = readDB()
            found = buscar(actual, refs)
            if (!found.hits.length && lista(actual).some(([jid, entry]) => {
                const base = rids(jid, entry)
                return !valid(base) || !comparable(refs, bloqueados.get(base.slice().sort().join('|')) || base)
            })) {
                return cambiarPendiente(item, 'Falta una relación PN/LID verificable para comparar con la lista negra.')
            }
        }

        if (!found.hits.length) {
            quitarPendiente(item)
            return 'sin_coincidencia'
        }

        // La expulsión usa datos frescos, revisa protección y confirma que el bloqueo sigue vigente.
        const estado = await kickUser(conn, item.chat, found.a, null, true, null, true, true, opciones)
        if (['expulsado', 'protegido', 'liberado', 'ausente'].includes(estado)) {
            quitarPendiente(item)
            return estado
        }
        if (estado === 'sin_admin') return cambiarPendiente(item, 'Coincidencia confirmada, pero el bot no tiene permisos de administrador.')
        if (estado === 'sin_resolver') return cambiarPendiente(item, 'No se pudo confirmar la identidad o descartar una cuenta protegida.')
        return cambiarPendiente(item, 'No se pudo completar la acción; se verificará nuevamente.')
    } catch (error) {
        if (rate(error)) {
            pause()
            return cambiarPendiente(item, 'WhatsApp limitó temporalmente las consultas.')
        }
        if (/ambigua|contradictori|sin resolver/i.test(error?.message || '')) {
            return cambiarPendiente(item, 'Identidad contradictoria o insuficiente; no se realizará una expulsión.')
        }
        console.warn('[BLACKLIST PENDIENTE]', error.message)
        return cambiarPendiente(item, 'No se pudo consultar o verificar el participante.')
    }
}

// Texto de grupo apto para el informe: no altera sus datos en disco.
function nombreInforme(nombre) {
    return String(nombre || 'Grupo sin identificar')
        .replace(/[\r\n\x00-\x1f\u202A-\u202E\u2066-\u2069]/g, ' ')
        .replace(/[*_~`]/g, '')
        .trim()
        .slice(0, 80) || 'Grupo sin identificar'
}

function lidsInforme(refs) {
    return ids(refs).filter(id => id.endsWith('@lid'))
}

function motivoVisible(razon) {
    const texto = String(razon || '')
    if (/no tiene permisos de administrador/i.test(texto)) return 'Coincidencia confirmada. Sin permisos para expulsar.'
    if (/contradictori|ambigua/i.test(texto)) return 'Los identificadores no coinciden o son insuficientes.'
    if (/falta una relación PN\/LID|datos comparables/i.test(texto)) return 'WhatsApp todavía no proporcionó información suficiente para verificar esta identidad.'
    if (/señal PN\/LID/i.test(texto)) return 'Nueva información recibida. Pendiente de confirmación.'
    if (/sin identificador|identificador válido/i.test(texto)) return 'Identidad no disponible.'
    if (/limitó/i.test(texto)) return 'Consultas temporalmente pausadas.'
    if (/presencia|incorporación/i.test(texto)) return 'No se pudo confirmar su presencia.'
    if (/protegida|protección/i.test(texto)) return 'Se requiere una comprobación adicional.'
    if (/expulsión|completar la acción/i.test(texto)) return 'Expulsión pendiente de verificación.'
    return 'No se pudo verificar al participante.'
}

function detallePendientes() {
    const items = [...mem.pendientesIdentidad.values()]
    const visibles = items.slice(0, CONFIG.maxDetallePendientes)
    const grupos = new Map()

    for (const item of visibles) {
        if (!grupos.has(item.chat)) grupos.set(item.chat, [])
        grupos.get(item.chat).push(item)
    }

    const listado = [...grupos].map(([chat, registros]) => {
        const nombre = nombreInforme(registros[0].nombre)
        const total = items.filter(item => item.chat === chat).length
        const lineas = [
            `📍 *${nombre}*`,
            `🆔 Grupo: \`${chat}\``,
            `⏳ Pendientes: ${total}`
        ]
        for (const [i, item] of registros.entries()) {
            const lids = lidsInforme(item.refs)
            const ident = lids.length
                ? lids.map(id => '`' + id + '`').join(' / ')
                : item.refs.length ? 'PN disponible; LID no proporcionado.' : 'Sin JID válido.'
            lineas.push(`${i + 1}. ${ident}\n⚠️ ${motivoVisible(item.motivo)}`)
        }
        if (total > registros.length) lineas.push(`… ${total - registros.length} registros adicionales de este grupo.`)
        return lineas.join('\n')
    }).join('\n\n')

    const extra = items.length - visibles.length
    return (listado || '✅ No quedan identidades pendientes registradas.') +
        (extra ? '\n\n… ' + extra + ' registros no mostrados en este informe.' : '') +
        (mem.pendientesSaturados ? '\n⚠️ Hay identidades adicionales por revisar. Repetí .analizar más tarde.' : '')
}

async function diagnosticarPendientes(conn, origen, soloLidGuardado = false) {
    const todos = [...mem.pendientesIdentidad.values()]
    const db = soloLidGuardado ? readDB() : null
    const items = soloLidGuardado
        ? todos.filter(p => autorizado(p.chat) && coincidenciaLidGuardado(db,p.refs))
        : todos
    const metadatos = new Map()
    const bloqueados = new Map()
    let revisados = 0, resueltos = 0, expulsados = 0, protegidos = 0
    for (const item of soloLidGuardado ? items.slice(0,MAX_PENDIENTES_VINCULADOS) : items) {
        if (paused()) break
        const estado = await revisarPendiente(conn, item, metadatos, bloqueados, null, soloLidGuardado)
        revisados++
        if (!['pendiente','omitido'].includes(estado)) resueltos++
        if (estado === 'expulsado') expulsados++
        if (estado === 'protegido') protegidos++
    }
    if (!mem.pendientesIdentidad.size) mem.pendientesSaturados = false

    if (soloLidGuardado) {
        const restantes=mem.pendientesIdentidad.size
        await enviar(conn, origen, panel('🪪 *Pendientes de BLACKLIST*', [
            '🔗 Coincidencias con LID guardado: '+items.length,
            '🔄 Revisadas: '+revisados+'/'+items.length,
            '✅ Resueltas: '+resueltos,
            '🚫 Expulsiones: '+expulsados,
            ...(protegidos?['🛡️ Protegidos: '+protegidos]:[]),
            '⏳ Identidades aún pendientes: '+restantes,
            ...(items.length>MAX_PENDIENTES_VINCULADOS?['','Se revisan hasta '+MAX_PENDIENTES_VINCULADOS+' coincidencias por comando. Repetí .analizar2 para continuar.']:[]),
            ...(restantes?['','Las identidades no confirmadas se mantienen pendientes.']:[]),
            ...(paused()?['','⏸️ Consultas temporalmente pausadas.']:[])
        ].join('\n')))
        return
    }

    await enviar(conn, origen, panel('🪪 *Identidades por verificar*',
        [
            `🔄 Revisadas: ${revisados}/${items.length}`,
            '✅ Resueltas: ' + resueltos,
            ...(expulsados ? ['🚫 Expulsiones: ' + expulsados] : []),
            ...(protegidos ? ['🛡️ Protegidos: ' + protegidos] : []),
            '⏳ Restantes: ' + mem.pendientesIdentidad.size,
            '', detallePendientes(),
            ...(mem.pendientesIdentidad.size ? ['', '🛡️ La protección automática sigue activa.'] : []),
            ...(paused() ? ['', '⏳ Consultas pausadas temporalmente.'] : [])
        ].join('\n')))
}

// Revisión manual vinculada: primero los LID pendientes, incluso si el
// PN/LID todavía no está vinculado en blacklist.json; después coincidencias
// directas con LID activo. Nunca expulsar por existir como pendiente.
async function revisarLidsEnGrupos(conn, origen, revision) {
    const grupos=gruposAutorizados()
    const metas=revision.metas
    const opciones={lidDirecto:true,verificarProteccion:revision.verificarProteccion,acumularAviso:revision.agregarAviso}
    const detalles=grupos.map(chat=>({
        chat,meta:metas.get(chat),candidatos:0,expulsados:0,pendientes:0,ambiguos:0,
        diag:0,diagRevisados:0,diagResueltos:0
    }))
    const porChat=new Map(detalles.map(d=>[d.chat,d]))
    const accesible=d=>d&&autorizado(d.chat)&&Array.isArray(d.meta?.participants)
    const saldo=MAX_PENDIENTES_VINCULADOS
    let operaciones=0,expulsados=0,protegidos=0,resueltos=0
    let diagLeidos=0,diagRevisados=0,diagResueltos=0,diagExpulsados=0,diagSinCoincidencia=0
    // Aprovechar únicamente pares de metadatos oficiales de grupos
    // autorizados. No escribir aliases de personas ajenas a la lista.
    for(const d of detalles) if(accesible(d)) await aprenderMetadata(d.meta,false)
    const inicial=readDB()
    const excluidos=revision.excluirPendientesLids instanceof Set?revision.excluirPendientesLids:new Set()
    const pendientes=[...mem.pendientesIdentidad.values()].filter(item=>
        autorizado(item.chat)&&lidsInforme(item.refs).length&&!item.refs.some(j=>excluidos.has(j)))
    diagLeidos=pendientes.length
    for(const item of pendientes){
        const d=porChat.get(item.chat)
        if(d)d.diag++
    }
    // Mantener la revisión equitativa entre grupos. Primero coincidencias
    // con identidad guardada y después LID aún sin relación verificada.
    function intercalar(items,getChat) {
        const colas=new Map()
        for(const item of items){
            const chat=getChat(item)
            if(!colas.has(chat))colas.set(chat,[])
            colas.get(chat).push(item)
        }
        const filas=[...colas.values()],orden=[]
        for(let i=0;i<Math.max(0,...filas.map(c=>c.length));i++)
            for(const c of filas)if(c[i])orden.push(c[i])
        return orden
    }
    const exactos=[],porResolver=[]
    for(const item of pendientes){
        if(!accesible(porChat.get(item.chat)))continue
        if(!valid(item.refs))continue
        if(coincidenciaLidGuardado(inicial,item.refs))exactos.push(item)
        else porResolver.push(item)
    }
    const rotar=(items,key)=>{
        if(!items.length)return items
        const inicio=(Number.isSafeInteger(mem[key])&&mem[key]>=0?mem[key]:0)%items.length
        return [...items.slice(inicio),...items.slice(0,inicio)]
    }
    const priorizados=[
        ...rotar(intercalar(exactos,c=>c.chat),'cursorPendientesExactosV69'),
        ...rotar(intercalar(porResolver,c=>c.chat),'cursorPendientesResolverV69')
    ]
    const intentadas=new Map()
    const negativas=new Map(),frescos=new Map()
    const anotar=(chat,refs)=>{
        if(!intentadas.has(chat))intentadas.set(chat,new Set())
        for(const ref of refs)intentadas.get(chat).add(ref)
    }
    function yaIntentado(chat,refs){
        const set=intentadas.get(chat)
        return Boolean(set&&refs.some(ref=>set.has(ref)))
    }
    let hechasExactas=0,hechasNuevas=0
    const clavesExactas=new Set(exactos.map(i=>i.key))
    // Reservar hasta cinco verificaciones para coincidencias directas,
    // cuando existan muchas identidades pendientes. Se conserva el
    // límite total de la revisión y el ritmo de la cola.
    const limitePendientes=inicial&&lista(inicial).some(([jid,row])=>
        rids(jid,row).some(id=>id.endsWith('@lid')))?saldo-5:saldo
    async function revisarItem(item){
        const d=porChat.get(item.chat)
        if(!accesible(d)||mem.pendientesIdentidad.get(item.key)!==item)return
        const refs=ids(item.refs)
        if(yaIntentado(item.chat,refs))return
        operaciones++
        diagRevisados++
        d.diagRevisados++
        if(clavesExactas.has(item.key))hechasExactas++
        else hechasNuevas++
        anotar(item.chat,refs)
        // Usar el diagnóstico normal (incluye reintentos de mapeo,
        // metadatos frescos y búsqueda de PN bloqueados).
        const estado=await revisarPendiente(conn,item,frescos,negativas,null,false,opciones)
        // Si la revisión descubrió un par oficial, kickUser pudo guardarlo.
        // Recordar solo la relación coherente y actual para evitar duplicados.
        try{
            const encontrado=buscar(readDB(),refs)
            if(encontrado.hits.length)anotar(item.chat,encontrado.a)
        }catch{}
        if(!['pendiente','omitido'].includes(estado)){
            diagResueltos++
            d.diagResueltos++
            resueltos++
            if(estado==='sin_coincidencia')diagSinCoincidencia++
        }
        if(estado==='expulsado'){diagExpulsados++;expulsados++;d.expulsados++}
        if(estado==='protegido')protegidos++
    }
    let cursor=0
    for(;cursor<priorizados.length&&operaciones<limitePendientes&&!paused();cursor++){
        await revisarItem(priorizados[cursor])
    }
    // Leer de nuevo: la revisión de pendientes puede haber guardado
    // un PN/LID que permite detectar al mismo bloqueado en otros grupos.
    const db=readDB(),index=new Set()
    for(const [jid,row] of lista(db)){
        const refs=rids(jid,row)
        if(refs.some(id=>id.endsWith('@lid')))for(const id of refs)index.add(id)
    }
    const candidatos=new Map()
    for(const d of detalles){
        if(!accesible(d))continue
        for(const p of d.meta.participants){
            const refs=pids(p)
            if(!refs.some(id=>index.has(id)))continue
            const found=coincidenciaLidGuardado(db,refs)
            if(!found){d.ambiguos++;continue}
            if(yaIntentado(d.chat,found.a))continue
            const key=d.chat+'|'+found.a.slice().sort().join('|')
            if(candidatos.has(key))continue
            candidatos.set(key,{d,refs:found.a})
            d.candidatos++
        }
    }
    const orden=rotar(intercalar([...candidatos.values()],c=>c.d.chat),'cursorRevisionLids')
    let directos=0
    for(const c of orden){
        const {d,refs}=c
        if(paused()||operaciones>=saldo){d.pendientes++;continue}
        operaciones++
        directos++
        anotar(d.chat,refs)
        if(!autorizado(d.chat)||!coincidenciaLidGuardado(readDB(),refs))continue
        const estado=await kickUser(conn,d.chat,refs,null,true,null,true,true,opciones)
        if(['expulsado','protegido','liberado','ausente'].includes(estado)){
            resueltos++
            if(estado==='expulsado'){expulsados++;d.expulsados++}
            if(estado==='protegido')protegidos++
            // Quitar únicamente diagnósticos compatibles de ese grupo.
            for(const item of [...mem.pendientesIdentidad.values()]){
                if(item.chat===d.chat&&same(item.refs,refs)&&valid(ids(item.refs,refs)))quitarPendiente(item)
            }
        }else d.pendientes++
    }
    // Si no se necesitó la reserva, aprovecharla para más pendientes.
    for(;cursor<priorizados.length&&operaciones<saldo&&!paused();cursor++){
        await revisarItem(priorizados[cursor])
    }
    const avanzar=(key,n,total)=>{
        const old=Number.isSafeInteger(mem[key])&&mem[key]>=0?mem[key]:0
        mem[key]=total?(old+n)%total:0
    }
    avanzar('cursorPendientesExactosV69',hechasExactas,exactos.length)
    avanzar('cursorPendientesResolverV69',hechasNuevas,porResolver.length)
    avanzar('cursorRevisionLids',directos,orden.length)
    const consultados=detalles.filter(accesible).length
    const restantes=[...mem.pendientesIdentidad.values()].filter(item=>lidsInforme(item.refs).length)
    const pendientesPorChat=new Map()
    for(const item of restantes)pendientesPorChat.set(item.chat,(pendientesPorChat.get(item.chat)||0)+1)
    const porRevisar=detalles.reduce((n,d)=>n+d.pendientes+d.ambiguos,0)
    const body=[
        '👥 Grupos consultados: '+consultados+'/'+grupos.length,
        '🪪 LID pendientes encontrados: '+diagLeidos,
        '🔄 Pendientes revisados: '+diagRevisados+'/'+diagLeidos,
        '✅ Pendientes resueltos: '+diagResueltos,
        '🚫 Expulsiones de pendientes: '+diagExpulsados,
        ...(diagSinCoincidencia?['🕊️ Pendientes sin bloqueo confirmado: '+diagSinCoincidencia]:[]),
        '🔗 Coincidencias adicionales con LID guardado: '+candidatos.size,
        '🚫 Expulsiones totales: '+expulsados,
        ...(protegidos?['🛡️ Protegidos: '+protegidos]:[]),
        '⏳ LID aún pendientes: '+restantes.length,
        '', '📋 *Grupos*',
        ...detalles.map(d=>{
            const ok=accesible(d),faltan=pendientesPorChat.get(d.chat)||0
            return (ok?(d.pendientes||d.ambiguos||faltan?'🟡 ':'🟢 '):'⚪ ')+
                nombreInforme(d.meta?.subject||d.chat)+'\n'+
                (ok?'Pendientes revisados: '+d.diagRevisados+'/'+d.diag+
                    ' · Expulsiones: '+d.expulsados+
                    (faltan?' · LID restantes: '+faltan:'')+
                    (d.pendientes||d.ambiguos?' · Otras coincidencias por revisar: '+(d.pendientes+d.ambiguos):''):'No consultado.')
        }),
        ...(porRevisar||consultados<grupos.length||restantes.length?['','⚠️ Revisión parcial. Las identidades no confirmadas no fueron expulsadas.']:[]),
        ...(operaciones>=saldo?['Se alcanzó el límite de '+saldo+' comprobaciones. Repetí .analizar2 para continuar.']:[]),
        ...(paused()?['⏸️ Consultas temporalmente pausadas.']:[])
    ].join('\n')
    if(typeof revision.finalizar==='function'){
        await revision.finalizar({estado:paused()?'pausa':'ok',consultados,total:grupos.length,
            expulsados,protegidos,restantes:restantes.length,porRevisar,diagResueltos,
            limite:operaciones>=saldo,
            detalles:detalles.map(d=>({chat:d.chat,consultado:accesible(d),expulsados:d.expulsados,
                pendientes:d.pendientes+d.ambiguos+(pendientesPorChat.get(d.chat)||0)}))})
    }else if(paused())console.warn('[BLACKLIST LID GRUPOS] Revisión parcial:',consultados,'/',grupos.length)
    else await enviar(conn,origen,panel('🪪 *Revisión BLACKLIST · LID pendientes*',body))
}

// Consulta de solo lectura para .analizar2 manual (root owner).
// La decisión de convertir LID pendientes en bloqueos corresponde al
// comando manual KICKLID; no modifica ni inventa bloqueos en blacklist.json.
function pendientesParaLS(m,{conn,isROwner,accion='leer',lid,chat,resultado}={}){
    if(!conn||!m?.isGroup||!grupo(m.chat)||isROwner!==true)return {estado:'denegado'}
    if(accion==='leer'){
        if(paused())return {estado:'pausa'}
        cargarPendientesDisco()
        const lids=new Set()
        let omitidos=0
        for(const item of mem.pendientesIdentidad.values()){
            if(!autorizado(item.chat))continue
            const refs=ids(item.refs)
            const ls=lidsInforme(refs)
            if(!valid(refs)||ls.length!==1){if(ls.length)omitidos++;continue}
            lids.add(ls[0])
        }
        return {estado:'ok',lids:[...lids],omitidos}
    }
    if(accion==='resolver'&&autorizado(chat)&&typeof lid==='string'&&
        /^\d+@lid$/.test(lid)&&['expulsado','ausente'].includes(resultado)){
        let limpiados=0
        for(const item of [...mem.pendientesIdentidad.values()]){
            // No borrar entradas de otro grupo ni registros contradictorios.
            if(item.chat!==chat||!valid(item.refs)||!item.refs.includes(lid))continue
            quitarPendiente(item)
            limpiados++
        }
        return {estado:'ok',limpiados}
    }
    return {estado:'omitido'}
}

// Acceso privado entre plugins. Nunca procesa como bloqueo un LID que solo
// figure en el fichero de diagnóstico. Se ejecuta en la misma cola.

async function solicitarPendientesLid(m,{conn,isROwner,revision=null}={}) {
    if (!conn || !m?.isGroup || !grupo(m.chat) || isROwner!==true) return {estado:'denegado'}
    activarEventos(conn)
    try {
        if (paused()) return {estado:'pausa'}
        if (mem.diagnosticoPendiente) return {estado:'ocupado'}
        if (revision && revision.metas instanceof Map) {
            // Solo aceptar metadata de grupos autorizados. El análisis
            // original continúa disponible para la versión anterior.
            const metas=new Map([...revision.metas].filter(([chat,meta])=>
                autorizado(chat)&&Array.isArray(meta?.participants)&&(!meta.id||meta.id===chat)))
            mem.diagnosticoPendiente={conn,chat:m.chat,revisionLids:{metas,verificarProteccion:typeof revision.verificarProteccion==='function'?revision.verificarProteccion:null,excluirPendientesLids:revision.excluirPendientesLids instanceof Set?new Set(revision.excluirPendientesLids):new Set(),agregarAviso:typeof revision.agregarAviso==='function'?revision.agregarAviso:null,finalizar:typeof revision.finalizar==='function'?revision.finalizar:null}}
            iniciarProcesador()
            return {estado:'en_cola'}
        }
        const db=readDB()
        const items=[...mem.pendientesIdentidad.values()]
        const coincidencias=items.filter(p=>autorizado(p.chat)&&coincidenciaLidGuardado(db,p.refs)).length
        if (!coincidencias) return {estado:'sin_coincidencias',pendientes:items.length}
        mem.diagnosticoPendiente={conn,chat:m.chat,soloLidGuardado:true}
        iniciarProcesador()
        return {estado:'en_cola',coincidencias,pendientes:items.length}
    } catch(e) {
        if(rate(e))pause()
        console.warn('[BLACKLIST PENDIENTES LID]',e.message)
        return {estado:'error'}
    }
}

async function solicitarPendientes(conn, m) {
    if (mem.diagnosticoPendiente) {
        if (permitir(mem.avisos, 'pendientes:' + m.chat, CONFIG.antispam)) {
            await enviar(conn, m.chat, '⏳ Las identidades pendientes están siendo revisadas.')
        }
        return
    }

    if (!mem.pendientesIdentidad.size) {
        return enviar(conn, m.chat, '✅ No hay identidades pendientes registradas. Usá *.analizar* si querés una nueva revisión.')
    }
    if (paused()) {
        return enviar(conn, m.chat, panel('🪪 *Identidades por verificar*',
            detallePendientes() + '\n\n⏳ Consultas pausadas temporalmente.'))
    }

    mem.diagnosticoPendiente = { conn, chat: m.chat }
    iniciarProcesador()
}

// ============================================================
// 🔄 PROCESADOR DE COLAS
// ============================================================

function iniciarProcesador() {
    if (paused()) { programarReanudacion(); return }
    if (
        mem.procesando ||
        paused()
    ) {
        return
    }

    mem.procesando = true

    Promise.resolve()
        .then(async () => {
            while (!paused()) {
                // Un ingreso listo tiene prioridad entre las tareas.
                const ingreso = [...mem.ingresos.values()].find(item => item.proximo <= Date.now() && conexionIngresos(item))
                if (ingreso) {
                    await procesarIngreso(ingreso)
                    continue
                }
                const ingresoBot = [...mem.revisionesIngresoBot.values()].find(item => item.proximo <= Date.now() && conexionIngresos(item))
                if (ingresoBot) {
                    await procesarIngresoBot(ingresoBot)
                    continue
                }
                if (mem.analisis) {
                    const tarea = mem.analisis
                    try {
                        await analizarGrupos(tarea.conn, tarea.chat)
                    } catch (error) {
                        if (rate(error)) pause()
                        console.warn('[BLACKLIST ANALIZAR]', error.message)
                        await enviar(tarea.conn, tarea.chat, '⚠️ Revisión interrumpida. Probá nuevamente con *.analizar*.')
                    } finally {
                        if (mem.analisis === tarea) mem.analisis = null
                    }
                    continue
                }
                if (mem.diagnosticoPendiente) {
                    const tarea = mem.diagnosticoPendiente
                    try {
                        if (tarea.revisionLids) await revisarLidsEnGrupos(tarea.conn,tarea.chat,tarea.revisionLids)
                        else await diagnosticarPendientes(tarea.conn, tarea.chat, tarea.soloLidGuardado===true)
                    }
                    catch (error) {
                        if (rate(error)) pause()
                        console.warn('[BLACKLIST DIAGNÓSTICO]', error.message)
                        if(typeof tarea.revisionLids?.finalizar==='function')await tarea.revisionLids.finalizar({estado:'error'}).catch(()=>{})
                    } finally {
                        if (mem.diagnosticoPendiente === tarea) mem.diagnosticoPendiente = null
                    }
                    continue
                }
                // Prioridad para revisiones
                // solicitadas por owners.

                const revision = [...mem.revisiones.entries()].find(([,t])=>conexionIngresos(t))

                if (revision) {
                    const [key, tarea] = revision
                    tarea.conn=conexionIngresos(tarea)
                    try {
                        if (!tarea.cancelado) {
                            await ejecutarRevision(
                                tarea
                            )
                        }

                    } catch (error) {
                        if (rate(error)) {
                            pause()
                        }

                        console.warn(
                            '[BLACKLIST REVISIÓN]',
                            error.message
                        )

                        if (
                            tarea.tipo !== 'mencion' &&
                            !tarea.cancelado &&
                            buscar(
                                readDB(),
                                tarea.refs
                            ).hits.length
                        ) {
                            await enviar(
                                tarea.conn,
                                tarea.chat,
                                '⚠️ Usuario bloqueado. Revisión incompleta.'
                            )
                        }

                    } finally {
                        if (
                            !paused() && mem.revisiones.get(key) ===
                            tarea
                        ) {
                            mem.revisiones.delete(key)
                        }
                        guardarRevisiones(tarea.conn)
                    }

                    continue
                }

                const pendienteAuto = mem.pendientesAuto.entries().next().value
                if (pendienteAuto) {
                    const [key, tarea] = pendienteAuto
                    mem.pendientesAuto.delete(key)
                    const item = mem.pendientesIdentidad.get(key)
                    if (item) await revisarPendiente(tarea.conn, item, new Map(), new Map(), tarea.parEvento || null)
                    if (paused() && mem.pendientesIdentidad.has(key)) {
                        mem.pendientesAuto.set(key, tarea)
                    }
                    continue
                }

                const siguiente =
                    mem.cola.entries()
                        .next().value

                if (!siguiente) break

                const [key, item] =
                    siguiente

                mem.cola.delete(key)

                try {
                    if (
                        !autorizado(item.chat) ||
                        !lista(readDB()).length
                    ) {
                        continue
                    }

                    const refs = await resolver(
                        item.conn,
                        item.refs
                    )

                    const found = buscar(
                        readDB(),
                        refs
                    )

                    if (!found.hits.length) {
                        continue
                    }

                    const intento =
                        item.chat + ':' +
                        found.hits[0][0]

                    if (
                        !permitir(
                            mem.intentos,
                            intento,
                            CONFIG.cooldownIntento
                        )
                    ) {
                        continue
                    }

                    const estado = await kickUser(
                        item.conn,
                        item.chat,
                        found.a,
                        null,
                        true
                    )
                    if (['fallo', 'sin_resolver', 'ausente', 'omitido'].includes(estado)) {
                        mem.intentos.set(intento, Date.now() + 10000)
                    }

                } catch (error) {
                    if (rate(error)) pause()

                    console.warn(
                        '[BLACKLIST AUTO]',
                        error.message
                    )
                } finally {
                    if (paused() && !mem.cola.has(key) && mem.cola.size < CONFIG.maxCola) {
                        mem.cola.set(key, item)
                    }
                }
            }
        })
        .catch(error => {
            if (rate(error)) pause()

            console.error(
                '[BLACKLIST COLA]',
                error.message
            )
        })
        .finally(async () => {
            if (paused() && mem.analisis) {
                const tarea = mem.analisis
                mem.analisis = null
                await enviar(tarea.conn, tarea.chat, '⏸️ Revisión interrumpida por un límite de WhatsApp. Probá *.analizar* más tarde.')
            }
            mem.procesando = false
            programarIngresos()
            if (paused()) programarReanudacion()

            if (
                !paused() &&
                (
                    mem.analisis ||
                    [...mem.revisionesIngresoBot.values()].some(item => item.proximo <= Date.now() && conexionIngresos(item)) ||
                    mem.diagnosticoPendiente ||
                    mem.pendientesAuto.size ||
                    mem.cola.size ||
                    [...mem.revisiones.values()].some(t=>conexionIngresos(t))
                )
            ) {
                iniciarProcesador()
            }
        })
}

// ============================================================
// 🚨 AUTOEXPULSIÓN SIN BLOQUEAR HANDLER
// ============================================================

function auto(conn, m, refs) {
    if (
        !conn ||
        !autorizado(m?.chat) ||
        !valid(refs)
    ) {
        return
    }

    try {
        // Si ya entró por el detector de ingresos, fusionar evidencia
        // del remitente sin duplicar la cola ni la expulsión.
        const ingreso = [...mem.ingresos.values()].find(item =>
            item.chat === m.chat && same(item.refs, refs))
        if (ingreso) {
            const combinados = ids(ingreso.refs, refs)
            if (valid(combinados) && combinados.length !== ingreso.refs.length) {
                ingreso.refs = combinados
                persistirIngresos()
            }
            return
        }
        if (observarPendientes(conn, m.chat, refs)) return

        const db = readDB()

        if (!lista(db).length) return

        const found = buscar(
            db,
            refs
        )

        let identidad = refs

        if (found.hits.length) {
            identidad = found.a

        } else {
            // Aprovechar alias conocidos
            // sin consultar WhatsApp.

            const cached = refs
                .map(jid =>
                    mem.identidades.get(jid)
                )
                .filter(entry =>
                    entry &&
                    entry.expira > Date.now() &&
                    entry.value
                )
                .map(entry => entry.value)

            identidad = ids(
                refs,
                cached
            )

            if (!valid(identidad)) {
                return
            }

            const local = buscar(
                db,
                identidad
            )

            if (local.hits.length) {
                identidad = local.a

            } else {
                // Solo consultar identidades
                // cuando exista un registro
                // de otro dominio sin resolver.

                const necesitaResolver =
                    lista(db).some(([jid, data]) =>
                        !comparable(
                            identidad,
                            rids(jid, data)
                        )
                    )

                if (!necesitaResolver) {
                    return
                }

                const negativo =
                    'negativo:' +
                    m.chat + ':' +
                    identidad[0]

                if (
                    !permitir(
                        mem.intentos,
                        negativo,
                        CONFIG.cacheNegativa
                    )
                ) {
                    return
                }
            }
        }

        const key =
            m.chat + ':' +
            identidad.slice().sort().join('|')

        if (mem.cola.has(key)) return

        if (
            mem.cola.size >=
            CONFIG.maxCola
        ) {
            console.warn(
                '[BLACKLIST] Cola automática llena.'
            )

            return
        }

        mem.cola.set(key, {
            conn,
            chat: m.chat,
            refs: identidad
        })

        iniciarProcesador()

    } catch (error) {
        if (rate(error)) pause()

        console.warn(
            '[BLACKLIST AUTO]',
            error.message
        )
    }
}


// ============================================================
// 👥 INGRESOS DIRECTOS — EVENTO BAILEYS + STUB DE RESPALDO
// ============================================================

// Algunas versiones entregan JIDs; otras entregan objetos o JSON en stubs.
// Nunca usar author, authorPn, m.sender ni quien agregó al participante.
function refsIngreso(value) {
    if (typeof value === 'string') {
        const raw = value.trim()
        if (raw.startsWith('{')) {
            try { return refsIngreso(JSON.parse(raw)) } catch { return [] }
        }
        return ids(raw)
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    return ids(
        pids(value),
        value.participant,
        value.participantAlt,
        value.participantPn,
        normalize(value.participantLid, 'lid'),
        typeof value.id === 'object' ? pids(value.id) : [],
        typeof value.participant === 'object' ? pids(value.participant) : []
    )
}

function ingresoPendiente(item, refs, nombre, razon) {
    if (!valid(refs) || !autorizado(item.chat) || !lista(readDB()).length) return
    const p = { id: refs[0] }
    registrarPendientes(item.chat, nombre || item.chat, [p],
        new Map([[p, { refs, motivo: razon }]]), false)
}

function limpiarPendientesIngreso(chat, refs) {
    let cambio = false
    for (const [key, pendiente] of mem.pendientesIdentidad) {
        if (pendiente.chat !== chat || !same(pendiente.refs, refs)) continue
        mem.pendientesIdentidad.delete(key)
        mem.pendientesAuto.delete(key)
        cambio = true
    }
    if (cambio) guardarPendientesDisco()
}

// Diario de ingresos: conserva únicamente hechos ya recibidos por Baileys.
// Nunca reconstruye ingresos a partir de la lista de grupos.
function mismoBotDiario(conn, ref) {
    const actual = refsBot(conn)
    return valid(actual) && valid(ref) && same(actual, ref) && valid(ids(actual, ref))
}
function cargarIngresosDisco(conn) {
    if (mem.diarioIngresosCargadoV66 || !valid(refsBot(conn))) return
    try {
        const ahora = Date.now()
        const raw = fs.readFileSync(INGRESOS_FILE, 'utf8')
        const data = JSON.parse(raw)
        if (data?.version !== 1 || !Array.isArray(data.ingresos) || !Array.isArray(data.bot)) {
            throw Error('Diario de ingresos inválido')
        }
        if (!mismoBotDiario(conn, ids(data.cuenta))) {
            throw Error('Diario de otra cuenta o identidad no verificable')
        }
        for (const item of data.ingresos.slice(0, CONFIG.maxIngresos)) {
            if (!item || !autorizado(item.chat) || !Number.isFinite(item.creado) ||
                item.creado > ahora || ahora - item.creado > VIDA_INGRESO ||
                !Number.isInteger(item.intentos) || item.intentos < 0 ||
                item.intentos >= CONFIG.reintentosIngreso.length ||
                !Array.isArray(item.refs)) continue
            const refs = ids(item.refs)
            // No recuperar barridos por payload incompleto: sólo personas identificadas.
            if (!valid(refs) || refs.length !== item.refs.length) continue
            const key = clavePendiente(item.chat, refs)
            if (!mem.ingresos.has(key) && mem.ingresos.size < CONFIG.maxIngresos) {
                mem.ingresos.set(key, { key, chat: item.chat, conn, refs,
                    creado: item.creado, intentos: item.intentos,
                    proximo: Math.max(ahora, Math.min(ahora + 60000, Number(item.proximo) || ahora)) })
            }
        }
        for (const row of data.bot.slice(0, CONFIG.maxIngresos)) {
            if (!row || !autorizado(row.chat) || !Number.isFinite(row.creado) ||
                row.creado > ahora || !['pendiente','finalizado'].includes(row.estado)) continue
            if (mem.entradasRealesBot.has(row.chat)) continue
            const entrada = {
                estado: row.estado === 'pendiente' && ahora - row.creado <= VIDA_INGRESO
                    ? 'pendiente' : 'finalizado',
                creado: row.creado
            }
            mem.entradasRealesBot.set(row.chat, entrada)
            if (entrada.estado === 'pendiente' && row.tarea &&
                Number.isInteger(row.tarea.intentos) && row.tarea.intentos >= 0 &&
                row.tarea.intentos < CONFIG.reintentosIngresoBot.length) {
                mem.revisionesIngresoBot.set(row.chat, { conn, chat: row.chat, entrada,
                    evento: 'add', intentos: row.tarea.intentos, enCurso: false,
                    proximo: Math.max(ahora, Math.min(ahora + 60000, Number(row.tarea.proximo) || ahora)) })
            }
        }
        mem.diarioIngresosTextoV66 = raw
        mem.diarioIngresosCuentaV66 = refsBot(conn)
        mem.diarioIngresosCargadoV66 = true
        console.log('[BLACKLIST V6.6.1] Diario de ingresos recuperado.')
    } catch (e) {
        if (e.code !== 'ENOENT') {
            // Conservar intacto el archivo dudoso y esperar una revisión humana.
            if (!mem.diarioIngresosErrorV66) console.warn('[BLACKLIST DIARIO]', e.message)
            mem.diarioIngresosErrorV66 = true
            return
        }
        mem.diarioIngresosCuentaV66 = refsBot(conn)
        mem.diarioIngresosCargadoV66 = true
    }
}
function persistirIngresos() {
    if (!mem.diarioIngresosCargadoV66 || mem.instanciaIngreso !== INSTANCIA_INGRESO ||
        (arranqueBot.conn && !mismoBotDiario(arranqueBot.conn, mem.diarioIngresosCuentaV66))) return false
    try {
        const ahora = Date.now()
        const ingresos = [...mem.ingresos.values()].filter(item =>
            !item.sinIdentidad && valid(item.refs) && autorizado(item.chat) &&
            ahora - (item.creado || ahora) <= VIDA_INGRESO)
            .slice(0, CONFIG.maxIngresos).map(item => ({
                chat: item.chat, refs: item.refs, creado: item.creado || (item.creado = ahora),
                intentos: item.intentos, proximo: item.proximo
            }))
        const bot = [...mem.entradasRealesBot].filter(([chat]) => autorizado(chat))
            .slice(0, CONFIG.maxIngresos).map(([chat, entrada]) => {
                const tarea = mem.revisionesIngresoBot.get(chat)
                return { chat, creado: entrada.creado || (entrada.creado = ahora), estado: entrada.estado,
                    tarea: tarea && entrada.estado === 'pendiente'
                        ? { intentos: tarea.intentos, proximo: tarea.proximo } : null }
            })
        const raw = JSON.stringify({ version: 1, cuenta: mem.diarioIngresosCuentaV66, ingresos, bot }, null, 2)
        if (raw !== mem.diarioIngresosTextoV66) {
            fs.mkdirSync(path.dirname(INGRESOS_FILE), { recursive: true })
            writeFileAtomic.sync(INGRESOS_FILE, raw, { mode: 0o600, fsync: true })
            mem.diarioIngresosTextoV66 = raw
        }
        return true
    } catch (e) {
        console.warn('[BLACKLIST DIARIO]', e.message)
        return false
    }
}
function conexionIngresos(item) {
    const conn = arranqueBot.conn || global.conn || item?.conn
    if (arranqueBot.conn && !arranqueBot.abierto) return null
    if (!conexionListaBot(conn)) return null
    const previo = item?.conn
    if (previo && !mismoBotDiario(conn, refsBot(previo))) return null
    if (mem.diarioIngresosCuentaV66 && !mismoBotDiario(conn, mem.diarioIngresosCuentaV66)) return null
    return conn
}
function depurarIngresosV66() {
    const ahora = Date.now()
    for (const [key, item] of mem.ingresos) {
        if (!item.creado) item.creado = ahora
        if (!autorizado(item.chat) || ahora - item.creado > VIDA_INGRESO) mem.ingresos.delete(key)
    }
    for (const [chat, item] of mem.revisionesIngresoBot) {
        if (!item.entrada.creado) item.entrada.creado = ahora
        if (!autorizado(chat) || ahora - item.entrada.creado > VIDA_INGRESO) {
            item.entrada.estado = 'finalizado'
            mem.revisionesIngresoBot.delete(chat)
        }
    }
}

function programarIngresos() {
    if (mem.timerIngreso) clearTimeout(mem.timerIngreso)
    mem.timerIngreso = null
    depurarIngresosV66()
    persistirIngresos()
    const tareas = [...mem.ingresos.values(), ...mem.revisionesIngresoBot.values()].filter(conexionIngresos)
    if (!tareas.length) return
    if (paused()) {
        programarReanudacion()
        return
    }
    const siguiente = Math.min(...tareas.map(item => item.proximo))
    // El finally del procesador vuelve a programar si ya hay trabajo activo.
    if (mem.procesando && siguiente <= Date.now()) return
    mem.timerIngreso = setTimeout(() => {
        mem.timerIngreso = null
        iniciarProcesador()
    }, Math.max(0, siguiente - Date.now()))
    mem.timerIngreso.unref?.()
}

function registrarIngreso(conn, chat, participantes) {
    if (!conn || !autorizado(chat) || !Array.isArray(participantes)) return
    try {
        const db = readDB()
        if (!lista(db).length) return
        let payloadIncompleto = false
        for (const value of participantes) {
            const base = refsIngreso(value)
            if (!valid(base)) {
                payloadIncompleto = true
                continue
            }
            const alias = base.map(jid => {
                const cache = mem.identidades.get(jid)
                return cache && cache.expira > Date.now() && !cache.conflicto ? cache.value : ''
            })
            const refs = ids(base, alias)
            if (!valid(refs)) continue
            const found = buscar(db, refs)
            // Si todos los registros son comparables y no coinciden, no consultar.
            if (!found.hits.length && !lista(db).some(([jid, data]) =>
                !comparable(refs, rids(jid, data)))) continue
            const identidad = found.a
            const existente = [...mem.ingresos.values()].find(item =>
                item.chat === chat && same(item.refs, identidad))
            if (existente) {
                const combinados = ids(existente.refs, identidad)
                if (valid(combinados)) existente.refs = combinados
                existente.conn = conn
                continue
            }
            if (mem.ingresos.size >= CONFIG.maxIngresos) {
                console.warn('[BLACKLIST INGRESO] Cola llena; revisión al hablar sigue activa.')
                break
            }
            const key = clavePendiente(chat, identidad)
            mem.ingresos.set(key, {
                key, conn, chat, refs: identidad,
                intentos: 0, creado: Date.now(), proximo: Date.now()
            })
            // Una única tarea de ingreso, aunque lleguen stub, evento y mensaje.
            for (const [k, item] of mem.cola) {
                if (item.chat === chat && same(item.refs, identidad)) mem.cola.delete(k)
            }
        }
        // Algunas versiones entregan parámetros ilegibles, por ejemplo
        // "[object Object]". Revisar únicamente este grupo, sin usar al autor
        // del evento como sustituto del participante.
        if (payloadIncompleto || !participantes.length) {
            const key = chat + ':ingreso-sin-identidad'
            const anterior = mem.ingresos.get(key)
            if (anterior) anterior.conn = conn
            else if (mem.ingresos.size < CONFIG.maxIngresos) {
                mem.ingresos.set(key, {
                    key, conn, chat, refs: [], sinIdentidad: true,
                    intentos: 0, creado: Date.now(), proximo: Date.now()
                })
            }
        }
        if (!paused()) iniciarProcesador()
        programarIngresos()
    } catch (error) {
        if (rate(error)) pause()
        console.warn('[BLACKLIST INGRESO]', error.message)
    }
}

async function procesarIngreso(item) {
    let refs = item.refs
    let nombre = item.chat
    let razon = ''
    let presente = false
    let pendiente = false
    let finalizado = false
    const conn = conexionIngresos(item)
    const {chat, key} = item
    if (!conn) return
    item.conn = conn
    try {
        if (!autorizado(chat) || !lista(readDB()).length) {
            finalizado = true
            return
        }
        if (paused()) return
        // No aplicar el cooldown normal: un usuario expulsado puede volver a entrar.
        // La metadata recién consultada confirma la presencia real y el JID de expulsión.
        const meta = await metadata(conn, chat)
        nombre = meta?.subject || chat
        if (item.sinIdentidad) {
            if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
            const db = readDB()
            // Nunca adivinar a partir del autor. Solo programar coincidencias
            // verificables a partir de la metadata y los alias confirmados.
            const encontrados = []
            for (const p of meta.participants) {
                const base = pids(p)
                if (!valid(base)) continue
                const alias = base.map(jid => {
                    const cache = mem.identidades.get(jid)
                    return cache && cache.expira > Date.now() && !cache.conflicto ? cache.value : ''
                })
                const reales = ids(base, alias)
                if (!valid(reales)) continue
                try {
                    if (buscar(db, reales).hits.length) encontrados.push(p)
                } catch {}
            }
            if (encontrados.length) registrarIngreso(conn, chat, encontrados)
            // La primera metadata podría ser anterior al ingreso.
            finalizado = item.intentos >= 2
            return
        }
        refs = await resolver(conn, item.refs, true)
        const p = persona(meta, refs)
        if (!p) {
            razon = 'La incorporación todavía no aparece con una identidad verificable en el grupo.'
            pendiente = meta.participants.some(member =>
                !valid(pids(member)) || !comparable(refs, pids(member)))
            return
        }
        presente = true
        refs = await resolver(conn, ids(refs, pids(p)), true)
        if (!valid(refs)) throw Error('Identidad ambigua')
        const db = readDB()
        const found = buscar(db, refs)
        if (!found.hits.length) {
            pendiente = lista(db).some(([jid, data]) =>
                !comparable(refs, rids(jid, data)))
            if (!pendiente) {
                finalizado = true
                limpiarPendientesIngreso(chat, refs)
                return
            }
            razon = 'Falta una relación PN/LID verificable después del ingreso.'
            return
        }
        if (mem.ingresos.get(key) !== item) return
        const estado = await kickUser(conn, chat, found.a, meta, true, null, true, true)
        if (['expulsado', 'protegido', 'liberado'].includes(estado)) {
            finalizado = true
            limpiarPendientesIngreso(chat, found.a)
            if (estado === 'expulsado') {
                mem.intentos.set(chat + ':' + found.hits[0][0], Date.now() + CONFIG.cooldownIntento)
                console.log('[BLACKLIST INGRESO] Expulsión confirmada:', chat)
            }
            return
        }
        pendiente = true
        razon = estado === 'sin_admin'
            ? 'Coincidencia confirmada, pero el bot no tiene permisos de administrador.'
            : estado === 'sin_resolver'
                ? 'No se pudo verificar identidad o protección al ingresar.'
                : 'No se pudo completar la expulsión; se requiere otra verificación.'
    } catch (error) {
        if (rate(error)) pause()
        pendiente = true
        razon = 'No se pudo verificar el ingreso: ' + motivo(error.message)
        console.warn('[BLACKLIST INGRESO]', error.message)
    } finally {
        if (mem.ingresos.get(key) === item) {
            if (finalizado) {
                mem.ingresos.delete(key)
            } else if (!paused()) {
                item.intentos++
                const espera = CONFIG.reintentosIngreso[item.intentos]
                if (espera == null) {
                    mem.ingresos.delete(key)
                    // No confundir una ausencia confirmada con identidad pendiente.
                    // La detección normal y .pendientes siguen disponibles.
                    if (pendiente || presente) {
                        try { ingresoPendiente(item, refs, nombre, razon) }
                        catch (error) { console.warn('[BLACKLIST INGRESO PENDIENTE]', error.message) }
                    }
                } else {
                    item.proximo = Date.now() + espera
                }
            }
        }
        persistirIngresos()
    }
}

// ============================================================
// 🔎 REVISIÓN AL INGRESAR EL BOT (cola compartida y permisos reales)
// ============================================================
// No tomar al autor del evento como participante. No comparar dígitos PN/LID.
function esBotEvento(conn, refs) {
    const base = refsBot(conn)
    if (!valid(base) || !valid(refs)) return false
    const aliases = base.map(id => {
        const item = mem.identidades.get(id)
        return item && item.expira > Date.now() && !item.conflicto ? item.value : ''
    })
    const bot = ids(base, aliases)
    return valid(bot) && same(bot, refs) && valid(ids(bot, refs))
}

function programarRevisionIngresoBot(conn, chat, evento = 'add') {
    if (!conn?.user || !autorizado(chat) || mem.instanciaIngreso !== INSTANCIA_INGRESO ||
        !['add','promote'].includes(evento)) return
    try {
        // Un add propio inicia un único ciclo de pertenencia. Una promoción
        // solo puede concluir una revisión inicial que aún no comenzó.
        let entrada = mem.entradasRealesBot.get(chat)
        if (evento === 'add') {
            if (entrada) return
            entrada = { estado: 'pendiente', creado: Date.now() }
            mem.entradasRealesBot.set(chat, entrada)
        } else if (!entrada || entrada.estado !== 'pendiente' || Date.now() - (entrada.creado || Date.now()) > VIDA_INGRESO) return

        if (!lista(readDB()).length) { entrada.estado = 'finalizado'; persistirIngresos(); return }
        const anterior = mem.revisionesIngresoBot.get(chat)
        if (anterior) {
            anterior.conn = conn
            if (evento === 'promote') {
                if (anterior.enCurso) anterior.promocionPendiente = true
                else {
                    anterior.proximo = Date.now() + CONFIG.reintentosIngresoBot[0]
                    anterior.intentos = 0
                }
            }
            programarIngresos()
            return
        }
        if (mem.revisionesIngresoBot.size >= CONFIG.maxIngresos) return
        mem.revisionesIngresoBot.set(chat, {
            conn, chat, evento, entrada, intentos: 0, enCurso: false,
            proximo: Date.now() + CONFIG.reintentosIngresoBot[0]
        })
        mem.estadoRevisionBot.set(chat, 'en_cola')
        console.log('[BLACKLIST V6.6.1] Revisión inicial por ingreso:', chat)
        programarIngresos()
    } catch (error) {
        console.warn('[BLACKLIST INGRESO BOT]', error.message)
    }
}

async function procesarIngresoBot(tarea) {
    const { chat } = tarea
    if (mem.revisionesIngresoBot.get(chat) !== tarea) return
    tarea.enCurso = true
    let terminar = false
    let guardarCooldown = false
    try {
        if (mem.entradasRealesBot.get(chat) !== tarea.entrada ||
            tarea.entrada?.estado !== 'pendiente') { terminar = true; return }
        if (!autorizado(chat) || !lista(readDB()).length) {
            tarea.entrada.estado = 'finalizado'
            terminar = true
            return
        }
        // Después de una reconexión, preferir la conexión actual del bot.
        const conn = conexionIngresos(tarea)
        if (!conn) {
            mem.estadoRevisionBot.set(chat, 'sin_conexion')
            return
        }
        const meta = await metadata(conn, chat)
        if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
        const bot = persona(meta, await resolver(conn, refsBot(conn), true))
        if (!bot) {
            mem.estadoRevisionBot.set(chat, 'membresia_sin_verificar')
            console.log('[BLACKLIST INGRESO BOT] No se pudo confirmar la presencia del bot:', chat)
            return
        }
        if (!(['admin', 'superadmin', 'creator'].includes(bot.admin) ||
            bot.admin === true || bot.isAdmin === true || bot.isSuperAdmin === true)) {
            mem.estadoRevisionBot.set(chat, 'sin_admin')
            console.log('[BLACKLIST INGRESO BOT] El bot está en el grupo, pero no es administrador:', chat)
            // No repetir consultas por falta de permisos. Si se promueve al
            // bot, podrá terminar el análisis del ingreso original.
            terminar = true
            return
        }
        console.log('[BLACKLIST INGRESO BOT] Analizando participantes:', chat)
        if (paused() || mem.revisionesIngresoBot.get(chat) !== tarea ||
            mem.entradasRealesBot.get(chat) !== tarea.entrada ||
            mem.instanciaIngreso !== INSTANCIA_INGRESO) return
        // Consumir el único análisis de este ingreso antes de iniciarlo.
        // Un informe interrumpido se retoma manualmente con .analizar.
        tarea.entrada.estado = 'finalizado'
        terminar = true
        // Consumir de forma duradera antes de empezar el único análisis.
        if (!persistirIngresos()) {
            console.warn('[BLACKLIST INGRESO BOT] Diario no disponible; usar .analizar manualmente.')
            return
        }
        const informe = await analizarGrupos(conn, chat, {
            grupos: [chat], automatico: true, primeraMetadata: meta
        })
        if (!informe || paused()) return
        const r = informe.r
        console.log('[BLACKLIST INGRESO BOT]', chat, '| Coincidencias:', r.coincidencias,
            '| Expulsiones:', r.expulsados, '| Identidades pendientes:', r.sinResolver,
            '| Fallos:', r.fallos)
        // Las identidades pendientes se resuelven por el mecanismo habitual.
        // Si hubo un fallo en el análisis, la revisión siguiente será manual.
        guardarCooldown = autorizado(chat) && r.grupos === 1 && !r.fallos && !r.sinAdmin &&
            informe.detalles[0]?.admin === 'sí'
        mem.estadoRevisionBot.set(chat, guardarCooldown ? 'verificado' : 'incompleto')
    } catch (error) {
        if (rate(error)) pause()
        const status = Number(error?.output?.statusCode || error?.statusCode || error?.status)
        const mensaje = String(error?.message || '')
        if (!paused() && ([403,404].includes(status) || /not-authorized|not-participant|item-not-found|forbidden/i.test(mensaje))) {
            // En un grupo inaccesible no insistir en ráfaga. Un nuevo ingreso
            // o el comando manual puede volver a comprobarlo.
            mem.estadoRevisionBot.set(chat,'sin_acceso')
            tarea.intentos = CONFIG.reintentosIngresoBot.length - 1
        } else mem.estadoRevisionBot.set(chat,'error')
        console.warn('[BLACKLIST INGRESO BOT]', chat, '|', mensaje)
    } finally {
        tarea.enCurso = false
        if (mem.revisionesIngresoBot.get(chat) === tarea) {
            if (tarea.promocionPendiente && tarea.entrada?.estado === 'pendiente') {
                tarea.promocionPendiente = false
                tarea.intentos = 0
                tarea.proximo = Date.now() + CONFIG.reintentosIngresoBot[0]
            } else if (terminar) {
                mem.revisionesIngresoBot.delete(chat)
                if (!guardarCooldown) mem.estadoRevisionBot.delete(chat)
                if (guardarCooldown) {
                    mem.ingresosBotFallidos.delete(chat)
                    mem.ingresosBotVistos.set(chat, Date.now() + CONFIG.cooldownIngresoBot)
                }
            } else if (!paused()) {
                tarea.intentos++
                const espera = CONFIG.reintentosIngresoBot[tarea.intentos]
                if (espera == null) {
                    mem.revisionesIngresoBot.delete(chat)
                    // Una nueva promoción del bot puede volver a activar la revisión.
                    mem.ingresosBotFallidos.add(chat)
                    mem.ingresosBotVistos.set(chat, Date.now() + CONFIG.cooldownIngresoBot)
                    console.warn('[BLACKLIST INGRESO BOT] Revisión pospuesta:', chat)
                } else tarea.proximo = Date.now() + espera
            }
        }
        persistirIngresos()
    }
}

function procesarEventoParticipantes(conn, chat, accion, participantes) {
    invalidarMotor(conn,chat,accion==='add')
    if (!autorizado(chat) || (mem.diarioIngresosCuentaV66 &&
        !mismoBotDiario(conn, mem.diarioIngresosCuentaV66))) return
    const listaEvento = Array.isArray(participantes) ? participantes : []
    const propio = listaEvento.some(p => esBotEvento(conn, refsIngreso(p)))
    if ((accion === 'remove' || accion === 'demote') && propio) {
        if (accion === 'remove') {
            mem.entradasRealesBot.delete(chat)
            for (const [key, item] of mem.ingresos) if (item.chat === chat) mem.ingresos.delete(key)
            for (const [key, item] of mem.cola) if (item.chat === chat) mem.cola.delete(key)
        }
        mem.revisionesIngresoBot.delete(chat)
        mem.ingresosBotVistos.delete(chat)
        mem.ingresosBotFallidos.delete(chat)
        mem.estadoRevisionBot.delete(chat)
        programarIngresos()
        return
    }
    if ((accion === 'add' || accion === 'promote') && propio) {
        // Si hubo salida comprobada, el cooldown se limpió antes.
        programarRevisionIngresoBot(conn, chat, accion)
    }
    if (accion === 'add') {
        const otros = listaEvento.filter(p => !esBotEvento(conn, refsIngreso(p)))
        if (otros.length || !listaEvento.length) registrarIngreso(conn, chat, otros)
    }
}

function conexionListaBot(conn) {
    if (!conn?.user || !valid(refsBot(conn)) || typeof conn.groupMetadata !== 'function') return false
    if (conn.ws?.isOpen === false) return false
    if (typeof conn.ws?.readyState === 'number' && conn.ws.readyState !== 1) return false
    return true
}

function observarConexionRevision(conn, cambio = null) {
    if(cambio==='close'||cambio==='connecting')resetMotor(conn)
    if (!conn?.ev || mem.instanciaIngreso !== INSTANCIA_INGRESO) return
    const principal = global.conn
    if (principal?.ev && principal.ev !== conn.ev) return
    const antes = arranqueBot.conn
    const estabaAbierto = arranqueBot.abierto
    arranqueBot.ev = conn.ev
    arranqueBot.conn = conn
    arranqueBot.abierto = cambio === 'open' ? conexionListaBot(conn)
        : cambio === 'close' || cambio === 'connecting' ? false
        : arranqueBot.abierto === false && ['close','connecting'].includes(arranqueBot.cambio) && arranqueBot.ultimoEv === conn.ev
            ? false : conexionListaBot(conn)
    if (cambio) { arranqueBot.cambio = cambio; arranqueBot.ultimoEv = conn.ev }
    if (arranqueBot.abierto) {
        cargarIngresosDisco(conn)
        if(cargarRevisiones(conn)&&mem.revisiones.size&&!paused())iniciarProcesador()
        if (antes !== conn || !estabaAbierto || cambio === 'open') programarIngresos()
    }
    // Reconectar no genera una revisión. Solo se conserva la conexión
    // para el ingreso real previamente encolado y para la moderación normal.
}

function activarEventoIngreso(conn) {
    const ev = conn?.ev
    if (!ev || typeof ev.on !== 'function') return
    const anterior = mem.listenersIngreso.get(ev)
    if (anterior?.instancia === INSTANCIA_INGRESO) return
    if (anterior) {
        const quitar = ev.off || ev.removeListener
        if (typeof quitar === 'function') {
            quitar.call(ev, 'group-participants.update', anterior.listener)
            if (anterior.upsert) quitar.call(ev, 'groups.upsert', anterior.upsert)
            if (anterior.conexion) quitar.call(ev, 'connection.update', anterior.conexion)
        }
    }
    const listener = dato => {
        // Los callbacks viejos se desactivan incluso si el emisor no ofrece off().
        if (mem.instanciaIngreso !== INSTANCIA_INGRESO || arranqueBot.ev !== ev) return
        const accion = String(dato?.action || '').toLowerCase()
        if (!['add', 'remove', 'promote', 'demote'].includes(accion)) return
        procesarEventoParticipantes(conn, dato.id, accion, dato.participants)
    }
    const conexion = update => {
        if (mem.instanciaIngreso !== INSTANCIA_INGRESO ||
            (arranqueBot.ev && arranqueBot.ev !== ev)) return
        if (['open','close','connecting'].includes(update?.connection)) {
            observarConexionRevision(conn,update.connection)
        }
    }
    ev.on('group-participants.update', listener)
    ev.on('connection.update', conexion)
    mem.listenersIngreso.set(ev, { instancia: INSTANCIA_INGRESO, listener, conexion })
}

function activarEventos(conn) {
    activarEventoIdentidad(conn)
    activarEventoIngreso(conn)
    observarConexionRevision(conn)
}


// ============================================================
// 👑 COMANDOS PRINCIPALES
// ============================================================

// ============================================================
// 🔎 .ANALIZAR — REVISIÓN GLOBAL DE GRUPOS
// ============================================================

// Un único bloque por cada grupo autorizado, también si la consulta
// no llegó a ejecutarse. Solo mostrar LID de identidades pendientes;
// no publicar números telefónicos ni generar menciones en el informe.
function detalleGrupoAnalisis(d, i) {
    const correcto = d.completo && !d.fallos && !d.pendientes && d.admin === 'sí'
    const estado = !d.intentado ? '⚪' : !d.consultado ? '🔴' : correcto ? '🟢' : '🟡'
    const lineas = [
        `${estado} *${i + 1}. ${nombreInforme(d.nombre)}*`,
        `🆔 Grupo: \`${d.chat}\``
    ]

    if (!d.consultado) {
        lineas.push(d.intentado ? '⚠️ No se pudieron consultar los participantes.' : '⏸️ Sin revisar en este análisis.')
        if (d.fallos) lineas.push(`❌ Fallos: ${d.fallos}`)
        return lineas.join('\n')
    }

    if (correcto) {
        lineas.push(`👥 ${d.verificados}/${d.total} verificados · Bot admin: sí`)
        if (d.coincidencias || d.expulsados) {
            lineas.push(`🔍 Coincidencias: ${d.coincidencias} · 🚫 Expulsiones: ${d.expulsados}`)
        }
        return lineas.join('\n')
    }
    lineas.push(
        `👥 Verificadas: ${d.verificados}/${d.total} | Pendientes: ${d.pendientes}`,
        `🛡️ Bot admin: ${d.admin} | Fallos: ${d.fallos}`,
        `🔍 Coincidencias: ${d.coincidencias} | Expulsiones: ${d.expulsados}`
    )

    if (d.pendientes) {
        const visibles = d.lidsPendientes.slice(0, CONFIG.maxLidsInformeGrupo)
        if (visibles.length) {
            lineas.push('🆔 *LID pendientes (sin confirmar):*')
            for (const id of visibles) lineas.push('  • \`' + id + '\`')
            const extra = d.lidsPendientes.length - visibles.length
            if (extra) lineas.push(`  … ${extra} LID adicionales.`)
        }
        if (d.pendientesSinLid) {
            lineas.push(`❔ Sin LID disponible: ${d.pendientesSinLid}`)
        }
    }

    // Pendientes de identidad no es lo mismo que una revisión interrumpida.
    const faltantes = Math.max(0, d.total - d.verificados - d.pendientes)
    if (faltantes) lineas.push(`⏳ Otros sin verificar: ${faltantes}`)

    return lineas.join('\n')
}

async function analizarGrupos(conn, origen, {
    grupos = gruposAutorizados(), automatico = false, primeraMetadata = null
} = {}) {
    const r = { grupos: 0, coincidencias: 0, expulsados: 0,
        sinAdmin: 0, protegidos: 0, fallos: 0, sinResolver: 0,
        liberados: 0, reintentos: 0, incompleto: false }

    const detalles = [...new Set(grupos)].filter(autorizado).map(chat => ({
        chat, nombre: 'Grupo sin identificar', admin: 'sin verificar',
        intentado: false, consultado: false, total: 0,
        verificados: 0, pendientes: 0, fallos: 0, completo: false,
        coincidencias: 0, expulsados: 0, lidsPendientes: [], pendientesSinLid: 0
    }))
    const avisos = [],confirmadosOrigen=[]
    if (!automatico) mem.pendientesSaturados = false

    for (const d of detalles) {
        if (paused()) { r.incompleto = true; break }
        const chat = d.chat
        d.intentado = true
        const antes = { ...r }
        const confirmados = []

        try {
            let meta = automatico && primeraMetadata && detalles.length === 1
                ? primeraMetadata : await metadata(conn, chat)
            if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
            const originales = meta.participants.slice()
            d.consultado = true
            d.total = originales.length
            r.grupos++
            d.nombre = String(meta.subject || 'Grupo').replace(/[\r\n\x00-\x1f]/g, ' ').slice(0, 80)

            const verificarPermisos = async (forzar = false) => {
                d.admin = 'sin verificar'
                try {
                    const botRefs = await resolver(conn, refsBot(conn), forzar)
                    const bot = persona(meta, botRefs)
                    if (bot) d.admin = (['admin', 'superadmin', 'creator'].includes(bot.admin) ||
                        bot.admin === true || bot.isAdmin === true || bot.isSuperAdmin === true) ? 'sí' : 'no'
                } catch (error) {
                    if (rate(error)) pause()
                }
            }
            await verificarPermisos()

            const verificados = new Set()
            const coincidencias = new Set()
            const marcar = p => { verificados.add(p); d.verificados = verificados.size }
            // Caché de consultas de registros bloqueados, renovada en cada ronda.
            const bloqueadosRevisados = new Map()
            const razones = new Map()
            const pendiente = (p, motivo, refs = pids(p)) => {
                razones.set(p, { motivo, refs: ids(refs) })
                return false
            }

            const revisar = async (original, segundo = false) => {
                let refs = pids(original)
                if (!valid(refs)) return pendiente(original, refs.length ? 'Identificadores contradictorios.' : 'Sin identificador válido.', refs)

                if (segundo) {
                    // Usar la identidad actual del grupo, no una copia vieja.
                    let actual = persona(meta, refs)
                    if (!actual) {
                        refs = await resolver(conn, refs, true)
                        actual = persona(meta, refs)
                    }
                    if (!actual) {
                        // Solo declarar ausencia si todos son comparables con certeza.
                        if (meta.participants.every(p => valid(pids(p)) && comparable(refs, pids(p)))) {
                            marcar(original)
                            return true
                        }
                        return pendiente(original, 'No se pudo confirmar su presencia con los identificadores actuales.', refs)
                    }
                    refs = ids(refs, pids(actual))
                    if (!valid(refs)) return pendiente(original, 'Identificadores contradictorios.', refs)
                }

                const db = readDB()
                const activos = lista(db)
                if (!activos.length) { marcar(original); return true }

                let found = buscar(db, refs)
                if (!found.hits.length && activos.some(([jid, data]) => !comparable(refs, rids(jid, data)))) {
                    refs = await resolver(conn, refs, segundo)

                    if (segundo && !paused()) {
                        for (const [jid, data] of lista(readDB())) {
                            const base = rids(jid, data)
                            if (!valid(base) || comparable(refs, base)) continue
                            const clave = base.slice().sort().join('|')
                            let linked = bloqueadosRevisados.get(clave)
                            if (!linked) {
                                linked = await resolver(conn, base, true)
                                bloqueadosRevisados.set(clave, linked)
                            }
                            if (same(refs, linked)) {
                                // Persistir alias solamente tras una coincidencia verificada.
                                refs = ids(refs, linked)
                                if (!valid(refs)) throw Error('Identidad contradictoria')
                                break
                            }
                            if (paused()) return pendiente(original, 'WhatsApp limitó temporalmente las consultas.', refs)
                        }
                    }

                    const actual = readDB()
                    found = buscar(actual, refs)
                    if (!found.hits.length && lista(actual).some(([jid, data]) => {
                        const base = rids(jid, data)
                        return !valid(base) || !comparable(refs, bloqueadosRevisados.get(base.slice().sort().join('|')) || base)
                    })) return pendiente(original, 'Falta una relación PN/LID verificable para comparar con la lista negra.', refs)
                }

                if (found.hits.length) {
                    if (!coincidencias.has(original)) {
                        coincidencias.add(original)
                        r.coincidencias++
                    }
                    // Metadatos nuevos antes de expulsar: no confiar en permisos viejos.
                    const estado = await kickUser(conn, chat, found.a, meta, false, confirmados, false, segundo)
                    if (estado === 'sin_resolver') return pendiente(original, 'No se pudo confirmar la identidad o descartar una cuenta protegida.', refs)
                    if (estado === 'expulsado') r.expulsados++
                    else if (estado === 'sin_admin') r.sinAdmin++
                    else if (estado === 'protegido') r.protegidos++
                    else if (estado === 'liberado' || estado === 'ausente') r.liberados++
                    else r.fallos++
                }

                marcar(original)
                return true
            }

            const ejecutar = async (p, segundo) => {
                try { return await revisar(p, segundo) }
                catch (error) {
                    if (rate(error)) pause()
                    if (/identidad.*(sin resolver|ambigua|contradictoria)|mapeo.*contradictorio/i.test(error.message)) {
                        return pendiente(p, 'Identidad contradictoria o insuficiente; no se realizará una expulsión.')
                    }
                    r.fallos++
                    console.warn('[BLACKLIST ANALIZAR PARTICIPANTE]', error.message)
                    return true
                }
            }

            let pendientes = []
            let primeraCompleta = true
            for (const p of originales) {
                if (paused()) { r.incompleto = true; primeraCompleta = false; break }
                if (!(await ejecutar(p, false))) pendientes.push(p)
            }

            for (let ronda = 0; ronda < CONFIG.reintentosIdentidad &&
                (pendientes.length || d.admin === 'sin verificar') && !paused(); ronda++) {
                await sleep(CONFIG.intervalo * (ronda + 1))
                if (paused()) break
                try {
                    const nuevo = await metadata(conn, chat)
                    if (!Array.isArray(nuevo?.participants)) throw Error('Participantes no disponibles')
                    meta = nuevo
                    await verificarPermisos(true)
                } catch (error) {
                    if (rate(error)) pause()
                    console.warn('[BLACKLIST REINTENTO METADATA]', error.message)
                    continue
                }

                bloqueadosRevisados.clear()
                const restantes = []
                for (let i = 0; i < pendientes.length; i++) {
                    if (paused()) {
                        restantes.push(...pendientes.slice(i))
                        break
                    }
                    r.reintentos++
                    if (!(await ejecutar(pendientes[i], true))) restantes.push(pendientes[i])
                }
                pendientes = restantes
            }
            r.sinResolver += pendientes.length
            // Capturar el resultado de esta ronda, no registros viejos del disco.
            // Aún si el mapeo es ambiguo, estos LID son únicamente diagnósticos.
            const porParticipante = pendientes.map(p =>
                lidsInforme(razones.get(p)?.refs || pids(p))
            )
            d.lidsPendientes = [...new Set(porParticipante.flat())]
            d.pendientesSinLid = porParticipante.filter(lids => !lids.length).length
            registrarPendientes(chat, d.nombre, pendientes, razones, primeraCompleta && !paused())
            d.completo = !paused() && d.verificados === originales.length
        } catch (error) {
            if (rate(error)) pause()
            r.fallos++
            r.incompleto = true
            console.warn('[BLACKLIST ANALIZAR GRUPO]', error.message)
        } finally {
            d.pendientes = r.sinResolver - antes.sinResolver
            d.fallos = r.fallos - antes.fallos
            d.coincidencias = r.coincidencias - antes.coincidencias
            d.expulsados = r.expulsados - antes.expulsados
            if (confirmados.length) {
                const unicos = [...new Map(confirmados.map(u => [u.jid, u])).values()]
                if(!automatico&&chat===origen)confirmadosOrigen.push(...unicos)
                else avisos.push(avisoUsuarios(conn,chat,unicos))
            }
        }
    }

    const gruposSinAdmin = detalles.filter(d => d.admin === 'no').length
    const permisosPendientes = detalles.filter(d => d.admin === 'sin verificar').length
    const verificados = detalles.filter(d => d.completo && !d.fallos && !d.pendientes && d.admin === 'sí').length
    // Mostrar todos los grupos elegidos, incluso los no consultados.
    const detalle = detalles.map(detalleGrupoAnalisis).join('\n\n')

    if (gruposSinAdmin || permisosPendientes || verificados !== detalles.length) r.incompleto = true
    if (paused() || r.grupos < detalles.length || r.fallos || r.sinResolver || r.sinAdmin) r.incompleto = true

    // La revisión al entrar solo publica expulsiones confirmadas.
    // No exponer diagnósticos ni LID por iniciativa automática en el grupo.
    if (automatico) return { r, detalles }
    // Dar tiempo al primer envío; no frenar el análisis por un aviso en backoff.
    const estado = await estadoAvisos(avisos)
    const propias=[...new Map(confirmadosOrigen.map(u=>[u.jid,u])).values()]
    const texto=formatoAnalisis(r,estado,verificados,gruposSinAdmin,permisosPendientes,detalle,detalles.length)
    if(paused()){if(propias.length)avisoUsuarios(conn,origen,propias);return}
    await enviar(conn,origen,texto+(propias.length?'\n\n'+formatoAvisoExpulsion(propias):''),
        propias.slice(0,MAX_VISIBLES_AVISO).map(u=>u.jid))
}

function formatoAnalisis(r, estado, verificados, gruposSinAdmin, permisosPendientes, detalle, total) {
    const lineas = [
        `👥 Grupos revisados: ${r.grupos}/${total}`,
        `🟢 Grupos verificados: ${verificados}/${total}`,
        `🔍 Coincidencias: ${r.coincidencias}`,
        `🚫 Expulsiones: ${r.expulsados}`,
        ...(r.protegidos ? ['🛡️ Protegidos: ' + r.protegidos] : []),
        ...(r.liberados ? ['🕊️ Liberados o ausentes: ' + r.liberados] : []),
        ...(r.reintentos ? ['🔄 Reintentos de identidad: ' + r.reintentos] : []),
        ...(r.sinResolver ? ['🆔 Identidades sin resolver: ' + r.sinResolver] : []),
        ...(gruposSinAdmin ? ['⚠️ Grupos sin administrador: ' + gruposSinAdmin] : []),
        ...(r.sinAdmin ? ['⚠️ Expulsiones sin permisos: ' + r.sinAdmin] : []),
        ...(permisosPendientes ? ['❔ Permisos sin verificar: ' + permisosPendientes] : []),
        ...(r.fallos ? ['❌ Fallos: ' + r.fallos] : [])
    ]
    // El ACK del servidor no equivale a entrega al dispositivo.
    const avisosTotal = estado.enviados + estado.sinConfirmar + estado.pendientes + estado.fallidos
    if (avisosTotal || estado.recibidos) {
        lineas.push('', '📨 *Notificaciones*',
            '✅ Aceptados o recibidos: ' + estado.enviados + '/' + avisosTotal,
            ...(estado.recibidos ? ['📬 Con recibo observado: ' + estado.recibidos] : []),
            ...(estado.sinConfirmar ? ['❔ Sin confirmación: ' + estado.sinConfirmar] : []),
            ...(estado.pendientes ? ['⏳ Pendientes: ' + estado.pendientes] : []),
            ...(estado.fallidos ? ['❌ No enviados: ' + estado.fallidos] : []))
    }
    lineas.push('', '📋 *Grupos revisados (' + total + ')*', detalle, '',
        r.incompleto ? '⚠️ Revisión incompleta. Las identidades dudosas no fueron expulsadas.' : '✅ Revisión completada.')
    if (r.incompleto) lineas.push('🛡️ La protección automática sigue activa.')
    if (r.sinResolver) lineas.push('💡 *.pendientes* — revisar identidades.')
    if (estado.pendientes) lineas.push('⏳ Los avisos pendientes se procesarán cuando sea posible.')
    return panel('🔎 *ANÁLISIS GLOBAL*', lineas.join('\n'))
}

async function solicitarAnalisis(conn, m) {
    if (paused()) {
        await enviar(conn, m.chat, '⏸️ Consultas temporalmente limitadas por WhatsApp. Probá más tarde.')
        return
    }
    if (mem.analisis) {
        if (permitir(mem.avisos, 'analizar:' + m.chat, CONFIG.antispam)) {
            await enviar(conn, m.chat, '🔎 Ya hay una revisión en curso o en espera.')
        }
        return
    }
    mem.analisis = { conn, chat: m.chat }
    reaccionar(m,'🔎')
    if (paused() && !mem.procesando) {
        mem.analisis = null
        return
    }
    iniciarProcesador()
}

function mensajeErrorComando(error) {
    const texto = String(error?.message || '')
    if (/Consultá \.vln/i.test(texto)) return '🔍 Registro no encontrado. Usá *.vln*.'
    if (/Número internacional inválido/i.test(texto)) return '📱 Indicá un número válido con su prefijo internacional.'
    if (/Usá el número sin citar/i.test(texto)) return '⚠️ Seleccioná un solo usuario, sin combinar número y cita.'
    if (/Citá un mensaje de este grupo/i.test(texto)) return '💬 Respondé a un mensaje de este grupo.'
    if (/Cita contradictoria/i.test(texto)) return '⚠️ No pude verificar el mensaje citado.'
    if (/base (principal|de datos|cambió)|snapshot|JSON/i.test(texto)) return '⚠️ No se pudo verificar la lista negra. Revisá los archivos antes de realizar cambios.'
    if (/identidad|alias|mapeo PN\/LID/i.test(texto)) return '🪪 No pude confirmar la identidad del usuario.'
    if (rate(error) || paused()) return '⏸️ Consultas temporalmente limitadas por WhatsApp.'
    return '⚠️ No pude completar la operación.'
}

const handler = async (
    m,
    {
        conn,
        command,
        isROwner,
        text = ''
    } = {}
) => {
    if (
        !conn ||
        !m.isGroup ||
        !grupo(m.chat)
    ) {
        return
    }

    const cmd = String(command || '')
        .toLowerCase()
        .replace(/^\./, '')

    if (
        !['ln', 'unln', 'vln', 'clrn', 'analizar', 'motivo', 'pendientes']
            .includes(cmd)
    ) {
        return
    }

    // Exclusivamente propietarios.

    if (isROwner !== true) {
        if (
            permitir(
                mem.avisos,
                'permiso:' + m.chat,
                CONFIG.antispam
            )
        ) {
            await enviar(
                conn,
                m.chat,
                '🔒 Acceso restringido.'
            )
        }

        return
    }

    activarEventos(conn)
    const input = String(text).trim()

    try {
        // 🚀 Operaciones locales.
        // No dependen de la cola de expulsión.

        if (cmd === 'motivo') {
            await actualizarMotivo(conn, m, input)
            return
        }

        if (cmd === 'pendientes') {
            await solicitarPendientes(conn, m)
            return
        }

        if (cmd === 'analizar') {
            await solicitarAnalisis(conn, m)
            return
        }

        if (cmd === 'vln') {
            await verLista(
                conn,
                m,
                input
            )

            return
        }

        if (cmd === 'unln') {
            await liberar(
                conn,
                m,
                input
            )

            return
        }

        if (cmd === 'clrn') {
            await limpiarLista(
                conn,
                m
            )

            return
        }

        // Agregar usuario y programar
        // revisión global independiente.

        if (cmd === 'ln') {
            await bloquear(
                conn,
                m,
                input
            )
        }

    } catch (error) {
        if (rate(error)) pause()

        console.warn(
            '[BLACKLIST COMANDO]',
            cmd,
            error.message
        )

        await enviar(
            conn,
            m.chat,
            mensajeErrorComando(error)
        )
    }
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL HABLAR
// ============================================================

handler.all = async function (m) {
    activarEventos(this)
    if (
        !m?.isGroup ||
        m.fromMe ||
        m.key?.fromMe ||
        m.messageStubType
    ) {
        return
    }

    // Evitar que el comando del owner
    // tenga que esperar una expulsión.

    auto(
        this,
        m,
        senderIds(m)
    )
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL INGRESAR
// ============================================================

handler.before = async function (m, { conn, chatUpdate } = {}) {
    const conexion = conn || this
    activarEventos(conexion)
    const chat = m?.chat || m?.key?.remoteJid
    const tipo = Number(m?.messageStubType)
    if (autorizado(chat) && [27, 31].includes(tipo)) {
        const participantes = Array.isArray(m.messageStubParameters) ? m.messageStubParameters : []
        const t = Number(m.messageTimestamp)
        const ms = t < 1e12 ? t * 1000 : t
        const reciente = chatUpdate?.type !== 'append' &&
            Number.isFinite(ms) && ms > 0 && Math.abs(Date.now() - ms) <= 120000
        // Un stub histórico no es un nuevo ingreso. La detección por eventos
        // actuales y por mensajes sigue disponible.
        if (reciente) procesarEventoParticipantes(conexion, chat, 'add', participantes)
    } else if (autorizado(chat) && [28, 32].includes(tipo) &&
        chatUpdate?.type !== 'append') {
        const t = Number(m.messageTimestamp)
        const ms = t < 1e12 ? t * 1000 : t
        if (Number.isFinite(ms) && ms > 0 && Math.abs(Date.now() - ms) <= 120000 &&
            (m.messageStubParameters || []).some(p => esBotEvento(conexion, refsIngreso(p)))) {
            procesarEventoParticipantes(conexion, chat, 'remove', m.messageStubParameters)
        }
    }
    return false
}

// ============================================================
// ⚙️ HANDLER
// ============================================================

handler.command =
    /^(ln|unln|vln|clrn|analizar|motivo|pendientes)$/i

handler.help = [
    'ln @usuario [motivo]',
    'ln +número [motivo]',
    'unln @usuario',
    'unln +número',
    'unln número',
    'vln',
    'motivo número texto',
    'clrn',
    'analizar',
    'pendientes'
]

handler[SERVICIO_PENDIENTES] = solicitarPendientesLid
handler[SERVICIO_LS_PENDIENTES] = pendientesParaLS
handler[SERVICIO_AVISOS] = avisoUsuarios
handler.tags = ['owner']
handler.group = true

// Recuperar pendientes una vez por arranque; compatibilidad con recargas.
cargarPendientesDisco()
if (paused()) programarReanudacion()
if (global.conn?.ev) activarEventos(global.conn)
// Instalación sin esperar mensajes y recuperación tras reconexiones.
// Un único temporizador por proceso; no realiza llamadas de red.
let vistoEnPlugins = false
mem.timerConexionIngreso = setInterval(() => {
    if (mem.instanciaIngreso !== INSTANCIA_INGRESO) return
    if (global.plugins && typeof global.plugins === 'object') {
        const activo = Object.values(global.plugins).includes(handler)
        if (activo) vistoEnPlugins = true
        else if (vistoEnPlugins) {
            clearInterval(mem.timerConexionIngreso)
            mem.timerConexionIngreso = null
            mem.instanciaIngreso = null
            mem.ingresos.clear()
            mem.revisionesIngresoBot.clear()
            mem.ingresosBotVistos.clear()
            mem.ingresosBotFallidos.clear()
            mem.estadoRevisionBot.clear()
            arranqueBot.conn=null
            if (mem.timerIngreso) clearTimeout(mem.timerIngreso)
            mem.timerIngreso = null
            return
        }
    }
    // También funciona si el handler nos entregó la conexión y no existe global.conn.
    if (global.conn?.ev) activarEventos(global.conn)
    else if (arranqueBot.conn?.ev) observarConexionRevision(arranqueBot.conn)
    // Recuperar tareas tras recargar mientras la versión anterior procesaba.
    if ((mem.ingresos.size || mem.revisionesIngresoBot.size) && !mem.procesando && !mem.timerIngreso && !paused()) programarIngresos()
}, 2000)
mem.timerConexionIngreso.unref?.()
programarIngresos()

export default handler
