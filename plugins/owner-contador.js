// 📂 plugins/grupo-contador.js
// 🏆 CONTADOR ULTRA V3.1
// RANKING PREMIUM EDITION
// WHATSAPP-BOT · Node.js 24 · Baileys ESM

import fs from 'node:fs'
import path from 'node:path'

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

// ============================================================
// 📁 BASE DE DATOS
// ============================================================

function cargarDB() {

    if (memoria.db) return memoria.db

    if (!fs.existsSync(FILE)) {

        memoria.db = {
            version: 1,
            grupos: {}
        }

        return memoria.db
    }

    const data = JSON.parse(
        fs.readFileSync(FILE, 'utf8')
    )

    if (
        !data ||
        typeof data !== 'object' ||
        !data.grupos ||
        typeof data.grupos !== 'object' ||
        Array.isArray(data.grupos)
    ) {
        throw new Error(
            'Base de datos del contador inválida'
        )
    }

    memoria.db = data

    return memoria.db
}

function guardarDB() {

    if (!memoria.modificado || !memoria.db) {
        return
    }

    const temporal = FILE + '.tmp'

    try {

        fs.mkdirSync(
            path.dirname(FILE),
            { recursive: true }
        )

        fs.writeFileSync(
            temporal,
            JSON.stringify(memoria.db, null, 2),
            { mode: 0o600 }
        )

        fs.renameSync(temporal, FILE)

        memoria.modificado = false

    } catch (error) {

        console.error(
            '[CONTADOR] Error guardando:',
            error.message
        )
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
            .map(normalizarJid)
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

    let timer

    try {

        return await Promise.race([
            promesa,

            new Promise(resolve => {
                timer = setTimeout(
                    () => resolve(null),
                    tiempo
                )
            })
        ])

    } finally {

        clearTimeout(timer)
    }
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
        memoria.identidades.set(id, {
            ids,
            expira: ahora + (ids.length === 2 ? CONFIG.cacheIdentidad : CONFIG.cacheNegativa)
        })
    }

    while (memoria.identidades.size > CONFIG.maxCache) {
        memoria.identidades.delete(memoria.identidades.keys().next().value)
    }
    return ids
}

async function resolverIdentidad(conn, m) {
    const base = obtenerIds(
        m.sender, m.senderAlt, m.senderPn,
        normalizarJid(m.senderLid, 'lid'),
        m.key?.participant, m.key?.participantAlt,
        m.key?.participantPn, normalizarJid(m.key?.participantLid, 'lid')
    )
    if (!identidadValida(base)) return []
    if (base.length === 2) return guardarIdentidad(base)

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

function mensajeDuplicado(m) {

    const id = m.key?.id || m.id

    if (!id) return true

    const clave = `${m.chat}:${id}`

    const ahora = Date.now()

    const anterior =
        memoria.duplicados.get(clave)

    if (
        anterior &&
        ahora - anterior <
        CONFIG.tiempoDuplicados
    ) {
        return true
    }

    memoria.duplicados.delete(clave)

    memoria.duplicados.set(
        clave,
        ahora
    )

    while (memoria.duplicados.size) {

        const primero =
            memoria.duplicados.keys().next().value

        const tiempo =
            memoria.duplicados.get(primero)

        if (
            memoria.duplicados.size >
            CONFIG.maxDuplicados ||

            ahora - tiempo >
            CONFIG.tiempoDuplicados
        ) {

            memoria.duplicados.delete(primero)

        } else {

            break
        }
    }

    return false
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

function registrarMensaje(grupo, ids, sender) {

    if (!identidadValida(ids)) return

    const usuarios = grupo.usuarios

    const coincidencias = Object.entries(
        usuarios
    ).filter(([jid, usuario]) => {

        return coinciden(
            obtenerIds(jid, usuario.ids || []),
            ids
        )
    })

    const todosIds = obtenerIds(
        ids,
        coincidencias.map(
            ([jid, usuario]) =>
                obtenerIds(jid, usuario.ids || [])
        )
    )

    // Evita fusionar identidades contradictorias.

    if (!identidadValida(todosIds)) {
        return
    }

    const clave = todosIds.find(
        id => id.endsWith('@s.whatsapp.net')
    ) || todosIds[0]

    let cantidad = 1

    let primero = Date.now()

    for (const [jid, usuario] of coincidencias) {

        cantidad += Number(usuario.mensajes) || 0

        primero = Math.min(
            primero,
            usuario.primero || primero
        )

        delete usuarios[jid]
    }

    usuarios[clave] = {
        ids: todosIds,

        mencion:
            normalizarJid(sender) || clave,

        mensajes: cantidad,

        primero,

        ultimo: Date.now()
    }

    marcarGuardado()
}

// ============================================================
// 📈 OBTENER RANKING
// ============================================================

// Roles actuales: caché breve para el contador, consulta fresca para rankings.
const roles = new Map()
const consultasRoles = new Map()
function idsPersona(p) {
    if (typeof p === 'string') return obtenerIds(p)
    return obtenerIds(p?.id, p?.jid, p?.phoneNumber, p?.pn,
        /^\d+$/.test(String(p?.lid || '')) ? p.lid + '@lid' : p?.lid)
}
function idsOwners() {
    return obtenerIds((Array.isArray(global.owner) ? global.owner : []).map(o =>
        Array.isArray(o) ? o[0] : typeof o === 'object' && o ? o.id || o.number || o.numero || o.jid : o))
}
async function rolesGrupo(conn, jid, fresco = false) {
    const previo = roles.get(jid)
    if (!fresco && previo?.conn === conn && previo.vence > Date.now()) return previo.lista
    const pendiente = consultasRoles.get(jid)
    if (pendiente?.conn === conn) return pendiente.tarea
    const tarea = (async () => {
        const meta = await conTimeout(Promise.resolve().then(() => conn.groupMetadata(jid)), 8000)
        if (!Array.isArray(meta?.participants) || !meta.participants.length) throw new Error('Roles no disponibles')
        const protegidos = obtenerIds(idsOwners(), idsPersona(conn.user), meta.owner, meta.ownerPn)
        const lista = []
        for (const p of meta.participants) {
            const ids = idsPersona(p)
            if (!identidadValida(ids)) continue
            const admin = p.admin === true || ['admin', 'superadmin'].includes(p.admin) || p.isAdmin === true || p.isSuperAdmin === true
            lista.push({ ids, admin })
            if (admin) protegidos.push(...ids)
        }
        // Resolver solo identidades protegidas, no todos los miembros.
        const unicos = [...new Set(protegidos)]
        for (let i = 0; i < unicos.length; i += 12) {
            const res = await Promise.all(unicos.slice(i, i + 12).map(id => resolverIdentidad(conn, {sender:id})))
            protegidos.push(...res.flat())
        }
        const excluidos = [...new Set(protegidos)]
        const comunes = lista.filter(p => !p.admin && !coinciden(p.ids, excluidos)).map(p => p.ids)
        roles.set(jid, {conn, lista: comunes, vence: Date.now() + CONFIG.cacheRoles})
        while (roles.size > 1000) roles.delete(roles.keys().next().value)
        return comunes
    })()
    consultasRoles.set(jid, {conn, tarea})
    try { return await tarea } finally {
        if (consultasRoles.get(jid)?.tarea === tarea) consultasRoles.delete(jid)
    }
}
function participanteComun(ids, comunes) {
    if (!identidadValida(ids) || coinciden(ids, idsOwners())) return null
    const candidatos = comunes.filter(p => coinciden(p, ids))
    if (candidatos.length !== 1 || !identidadValida(obtenerIds(ids, candidatos[0]))) return null
    return candidatos[0]
}

function miembroComun(ids, comunes) {
    return Boolean(participanteComun(ids, comunes))
}

function obtenerRanking(grupo, comunes) {
    const resultados = new Map()
    for (const [jid, usuario] of Object.entries(grupo.usuarios || {})) {
        if (!usuario || typeof usuario !== 'object') continue
        const cantidad = Number(usuario.mensajes)
        if (!Number.isSafeInteger(cantidad) || cantidad <= 0) continue
        const ids = obtenerIds(jid, usuario.ids || [])
        const miembro = participanteComun(ids, comunes)
        if (!miembro) continue
        const clave = miembro.find(id => id.endsWith('@s.whatsapp.net')) || miembro[0]
        const anterior = resultados.get(clave)
        const unidos = obtenerIds(ids, miembro, anterior?.ids || [])
        if (!identidadValida(unidos)) continue

        const primero = Number(usuario.primero) || 0
        const ultimo = Number(usuario.ultimo) || 0
        resultados.set(clave, {
            jid: clave,
            // La dirección real del participante en este grupo, no un alias antiguo.
            mencion: miembro[0],
            ids: unidos,
            mensajes: cantidad + (anterior?.mensajes || 0),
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

const handler = async (m, { conn, command, isOwner, isROwner, usedPrefix = '.' }) => {
    if (!conn || !m.isGroup || typeof m.chat !== 'string' || !m.chat.endsWith('@g.us')) return
    if (!isOwner && !isROwner) return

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
                datos = resumen(obtenerRanking(grupo, comunes), comunes, chat, grupo)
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

        const grupo = obtenerGrupo(m.chat)
        const comunes = await rolesGrupo(conn, m.chat, true)
        const ranking = obtenerRanking(grupo, comunes)
        const total = sumarRanking(ranking)

        if (/^(mismensajes|mismsg)$/.test(cmd)) {
            const mencionados = obtenerIds(m.mentionedJid || [])
            const citado = obtenerIds(m.quoted?.sender, m.quoted?.senderAlt,
                m.quoted?.key?.participant, m.quoted?.key?.participantAlt)
            let refs = mencionados.length ? mencionados : citado.length ? citado : await resolverIdentidad(conn, m)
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

            const posicion = ranking.findIndex(u => coinciden(u.ids, miembro))
            const usuario = ranking[posicion]
            const cantidad = usuario?.mensajes || 0
            return conn.sendMessage(m.chat, {
                text: panel('👤 *ACTIVIDAD DEL USUARIO*', conBloques(
                    progreso(cantidad),
                    `👤 ${etiqueta(miembro[0])}
📨 Mensajes: *${formato(cantidad)}*
🏆 Posición: *${posicion >= 0 ? (posicion + 1) + ' de ' + ranking.length : 'Sin posición'}*
📊 Participación: *${porcentaje(cantidad, total)}*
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
                return `${puesto} ${etiqueta(u.mencion)}\n╰─ 📨 *${formato(u.mensajes)} mensajes*${logro}`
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
        console.error('[CONTADOR]', error.message)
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

    if (mensajeDuplicado(m)) return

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

        console.error(
            '[CONTADOR] Error registrando:',
            error.message
        )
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
    'resetcontador'
]

handler.tags = ['owner']

handler.command =
    /^(contador|topmensajes|topmsg|rankingmensajes|masactivo|másactivo|mismensajes|mismsg|resetcontador)$/i

handler.group = true

export default handler
