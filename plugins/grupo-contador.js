// 📂 plugins/grupo-contador.js
// 🏆 CONTADOR ULTRA V1.0
// Activity Ranking Edition
// WHATSAPP-BOT · Node.js 24 · Baileys ESM

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxRanking: 10,
    maxDuplicados: 20000,
    tiempoDuplicados: 10 * 60 * 1000,
    intervaloGuardado: 15000,
    cooldownRanking: 10000,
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
        consultas: new Map(),
        generaciones: new Map()
    }
}

const memoria = globalThis[KEY]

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

function normalizarJid(value) {

    const jid = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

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

async function resolverIdentidad(conn, m) {

    const base = obtenerIds(
        m.sender,
        m.key?.participant,
        m.key?.participantAlt
    )

    if (!identidadValida(base)) return []

    if (base.length === 2) {
        return base
    }

    const jid = base[0]

    const cache = memoria.identidades.get(jid)

    if (
        cache &&
        cache.expira > Date.now()
    ) {
        return cache.ids
    }

    const mapping =
        conn?.signalRepository?.lidMapping

    let ids = base

    try {

        if (jid.endsWith('@lid')) {

            if (
                typeof mapping?.getPNForLID ===
                'function'
            ) {

                const pn = await conTimeout(
                    Promise.resolve(
                        mapping.getPNForLID(jid)
                    ),
                    CONFIG.timeoutLid
                )

                const candidato = obtenerIds(
                    jid,
                    pn
                )

                if (identidadValida(candidato)) {
                    ids = candidato
                }
            }

        } else {

            if (
                typeof mapping?.getLIDForPN ===
                'function'
            ) {

                const lid = await conTimeout(
                    Promise.resolve(
                        mapping.getLIDForPN(jid)
                    ),
                    CONFIG.timeoutLid
                )

                const candidato = obtenerIds(
                    jid,
                    lid
                )

                if (identidadValida(candidato)) {
                    ids = candidato
                }
            }
        }

    } catch {

        // Mantener la identidad original.
    }

    if (ids.length === 2) {

        for (const id of ids) {

            memoria.identidades.delete(id)

            memoria.identidades.set(id, {
                ids,
                expira:
                    Date.now() +
                    CONFIG.cacheIdentidad
            })
        }
    }

    while (
        memoria.identidades.size >
        CONFIG.maxCache
    ) {

        memoria.identidades.delete(
            memoria.identidades.keys().next().value
        )
    }

    return ids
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

function obtenerRanking(grupo) {

    return Object.entries(grupo.usuarios)

        .map(([jid, usuario]) => ({
            jid,

            mencion:
                normalizarJid(usuario.mencion) ||
                normalizarJid(jid),

            ids: obtenerIds(
                jid,
                usuario.ids || []
            ),

            mensajes:
                Number(usuario.mensajes) || 0,

            primero: usuario.primero || 0,

            ultimo: usuario.ultimo || 0
        }))

        .filter(usuario =>
            usuario.mencion &&
            usuario.mensajes > 0
        )

        .sort((a, b) =>
            b.mensajes - a.mensajes ||
            a.primero - b.primero ||
            a.jid.localeCompare(b.jid)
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
// ⏳ ANTISPAM DE CONSULTAS
// ============================================================

function permitirConsulta(chat, sender) {

    const clave = `${chat}:${sender}`

    const ahora = Date.now()

    const anterior =
        memoria.consultas.get(clave) || 0

    if (
        ahora - anterior <
        CONFIG.cooldownRanking
    ) {
        return false
    }

    memoria.consultas.delete(clave)

    memoria.consultas.set(clave, ahora)

    while (
        memoria.consultas.size >
        CONFIG.maxCache
    ) {

        memoria.consultas.delete(
            memoria.consultas.keys().next().value
        )
    }

    return true
}

// ============================================================
// 🚀 COMANDOS PRINCIPALES
// ============================================================

const handler = async (m, {
    conn,
    command,
    isAdmin,
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const chat = obtenerChat(m.chat)

    if (!chat) return

    const propietario = Boolean(
        isOwner || isROwner || m.fromMe
    )

    const administrador = Boolean(
        isAdmin || propietario
    )

    const cmd = String(command || '')
        .toLowerCase()

    try {

        // ====================================================
        // ⚙️ ACTIVAR / DESACTIVAR
        // ====================================================

        if (cmd === 'contador') {

            if (!administrador) {

                return m.reply(
                    '⚠️ Solo administradores y owners pueden configurar el contador.'
                )
            }

            const grupo = obtenerGrupo(m.chat)

            chat.contador =
                chat.contador !== true

            memoria.generaciones.set(
                m.chat,
                (memoria.generaciones.get(m.chat) || 0) + 1
            )

            marcarGuardado()

            const ranking =
                obtenerRanking(grupo)

            const total = ranking.reduce(
                (suma, user) =>
                    suma + user.mensajes,
                0
            )

            const mensaje = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 🤖 *WHATSAPP-BOT*
┃ 📊 *CONTADOR ULTRA*
╰━━━━━━━━━━━━━━━━━━━━━━╯

${chat.contador
    ? '🟢 *ACTIVADO*'
    : '🔴 *DESACTIVADO*'}

${chat.contador
    ? '📨 Los mensajes comenzarán a contabilizarse.'
    : '🔕 El contador quedó en pausa.'}

━━━━━━━━━━━━━━━━━━━━━━

📊 *Mensajes:* ${formato(total)}
👥 *Usuarios registrados:* ${ranking.length}

━━━━━━━━━━━━━━━━━━━━━━

🏆 *.topmensajes*
👑 *.masactivo*
👤 *.mismensajes*

💾 Las estadísticas se conservan.

> Activity Ranking Edition V1.0
`.trim()

            return m.reply(mensaje)
        }

        // ====================================================
        // 🗑️ REINICIAR ESTADÍSTICAS
        // ====================================================

        if (cmd === 'resetcontador') {

            if (!propietario) {

                return m.reply(
                    '⚠️ Solo los owners pueden reiniciar las estadísticas.'
                )
            }

            const db = cargarDB()

            memoria.generaciones.set(
                m.chat,
                (memoria.generaciones.get(m.chat) || 0) + 1
            )

            db.grupos[m.chat] = {
                inicio: Date.now(),
                usuarios: {}
            }

            memoria.modificado = true

            guardarDB()

            if (memoria.modificado) {

                marcarGuardado()

                return m.reply(
                    '⚠️ Estadísticas reiniciadas en memoria. El guardado está pendiente.'
                )
            }

            return m.reply(`
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 📊 *CONTADOR ULTRA*
╰━━━━━━━━━━━━━━━━━━━━━━╯

🗑️ *Estadísticas reiniciadas.*

📨 Mensajes: *0*
👥 Usuarios: *0*

⚙️ Contador: ${chat.contador === true
    ? '🟢 ACTIVADO'
    : '🔴 DESACTIVADO'}

> WHATSAPP-BOT
`.trim())
        }

        // ====================================================
        // ⏳ CONSULTAS
        // ====================================================

        if (
            !administrador &&
            !permitirConsulta(
                m.chat,
                m.sender
            )
        ) {
            return
        }

        const grupo = obtenerGrupo(m.chat)

        const ranking = obtenerRanking(grupo)

        const total = ranking.reduce(
            (suma, user) =>
                suma + user.mensajes,
            0
        )

        const estado =
            chat.contador === true
                ? '🟢 ACTIVADO'
                : '🔴 DESACTIVADO'

        if (!ranking.length) {

            return m.reply(`
📊 *CONTADOR ULTRA*

Todavía no hay mensajes registrados.

⚙️ Estado: ${estado}

💡 Usá *.contador* para activarlo si está desactivado.
`.trim())
        }

        // ====================================================
        // 🏆 TOP DE MENSAJES
        // ====================================================

        if (
            /^(topmensajes|topmsg|rankingmensajes)$/
                .test(cmd)
        ) {

            const top = ranking.slice(
                0,
                CONFIG.maxRanking
            )

            const medallas = [
                '🥇',
                '🥈',
                '🥉'
            ]

            const lista = top.map(
                (usuario, i) => {

                    const posicion =
                        medallas[i] ||
                        `*${i + 1}.*`

                    return `${posicion} ${etiqueta(usuario.mencion)}
└─ 📨 *${formato(usuario.mensajes)} mensajes*`
                }
            ).join('\n\n')

            const primero = ranking[0]

            const mensaje = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 🏆 *TOP DE ACTIVIDAD*
┃ 🤖 *WHATSAPP-BOT*
╰━━━━━━━━━━━━━━━━━━━━━━╯

${lista}

━━━━━━━━━━━━━━━━━━━━━━
👑 *USUARIO MÁS ACTIVO*
━━━━━━━━━━━━━━━━━━━━━━

👤 ${etiqueta(primero.mencion)}
📨 *${formato(primero.mensajes)} mensajes*

━━━━━━━━━━━━━━━━━━━━━━

📊 *Total:* ${formato(total)} mensajes
👥 *Usuarios registrados:* ${ranking.length}
⚙️ *Contador:* ${estado}

📅 *Desde:* ${fecha(grupo.inicio)}

> Activity Ranking Edition
`.trim()

            return conn.sendMessage(
                m.chat,
                {
                    text: mensaje,

                    mentions: [...new Set(
                        top.map(
                            user => user.mencion
                        )
                    )]
                },
                { quoted: m }
            )
        }

        // ====================================================
        // 👑 USUARIO MÁS ACTIVO
        // ====================================================

        if (
            /^(masactivo|másactivo)$/.test(cmd)
        ) {

            const usuario = ranking[0]

            const porcentaje = total
                ? (
                    usuario.mensajes /
                    total * 100
                ).toFixed(1)
                : '0'

            const mensaje = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 👑 *USUARIO MÁS ACTIVO*
╰━━━━━━━━━━━━━━━━━━━━━━╯

🏆 *REY DE LA ACTIVIDAD*

👤 ${etiqueta(usuario.mencion)}

📨 *Mensajes:* ${formato(usuario.mensajes)}

📊 *Participación:* ${porcentaje}%

🥇 *Posición:* 1 de ${ranking.length}

🕐 *Última actividad:*
${fecha(usuario.ultimo)}

━━━━━━━━━━━━━━━━━━━━━━

🔥 ¡Nadie supera su actividad!

📊 Total del grupo: *${formato(total)}*

⚙️ Contador: ${estado}

> WHATSAPP-BOT
`.trim()

            return conn.sendMessage(
                m.chat,
                {
                    text: mensaje,
                    mentions: [usuario.mencion]
                },
                { quoted: m }
            )
        }

        // ====================================================
        // 👤 MIS MENSAJES
        // ====================================================

        if (
            /^(mismensajes|mismsg)$/.test(cmd)
        ) {

            const ids = await resolverIdentidad(
                conn,
                m
            )

            if (!ids.length) {

                return m.reply(
                    '⚠️ No pude identificar tu usuario.'
                )
            }

            const posicion = ranking.findIndex(
                usuario =>
                    coinciden(usuario.ids, ids)
            )

            const usuario = ranking[posicion]

            const cantidad =
                usuario?.mensajes || 0

            const porcentaje = total
                ? (cantidad / total * 100)
                    .toFixed(1)
                : '0'

            const mencion =
                normalizarJid(m.sender) ||
                ids[0]

            const mensaje = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 👤 *MI ACTIVIDAD*
╰━━━━━━━━━━━━━━━━━━━━━━╯

👤 *Usuario:* ${etiqueta(mencion)}

📨 *Mensajes:* ${formato(cantidad)}

🏆 *Posición:* ${posicion >= 0
    ? `${posicion + 1} de ${ranking.length}`
    : 'Sin posición'}

📊 *Participación:* ${porcentaje}%

🕐 *Última actividad:*
${fecha(usuario?.ultimo)}

━━━━━━━━━━━━━━━━━━━━━━

⚙️ Contador: ${estado}

> WHATSAPP-BOT
`.trim()

            return conn.sendMessage(
                m.chat,
                {
                    text: mensaje,
                    mentions: [mencion]
                },
                { quoted: m }
            )
        }

    } catch (error) {

        console.error(
            '[CONTADOR]',
            error.message
        )

        return m.reply(
            '⚠️ No pude consultar las estadísticas.'
        )
    }
}

// ============================================================
// 📨 CONTADOR AUTOMÁTICO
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
            ids,
            m.sender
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

handler.tags = ['grupo']

handler.command =
    /^(contador|topmensajes|topmsg|rankingmensajes|masactivo|másactivo|mismensajes|mismsg|resetcontador)$/i

handler.group = true

export default handler
