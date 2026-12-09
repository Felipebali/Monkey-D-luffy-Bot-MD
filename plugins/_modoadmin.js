/**
 * 📂 plugins/_modoadmin.js
 * 🛡️ WHATSAPP-BOT — MODO ADMINISTRADOR V2.1
 *
 * • Compatible con Node.js 24
 * • Soporte PN / LID
 * • Solo grupos
 * • Owners y administradores exentos
 * • Aviso máximo cada 15 segundos por grupo
 * • Sin mensajes privados
 * • Sin registros de consola
 */

const avisos = new Map()
const TIEMPO_AVISO = 15000

const PERMITIDOS = new Set([
    'modoadmin',
    'menu',
    'bot'
])

// ============================================================
// 🔐 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizar(valor) {
    if (!valor) return ''

    if (Array.isArray(valor)) {
        valor = valor[0]
    }

    if (typeof valor === 'object' && valor !== null) {
        return normalizar(
            valor.id ||
            valor.jid ||
            valor.phoneNumber ||
            valor.number ||
            valor.lid ||
            valor.pn
        )
    }

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s-]+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// 👑 OBTENER OWNERS
// ============================================================

function obtenerOwners() {
    const lista = Array.isArray(global.owner)
        ? global.owner
        : global.owner
            ? [global.owner]
            : []

    return new Set(
        lista.map(normalizar).filter(Boolean)
    )
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(conn, valor) {
    const ids = new Set()
    const jid = normalizar(valor)

    if (!jid) return ids

    ids.add(jid)

    try {
        const repository = conn.signalRepository || {}
        const mapping = repository.lidMapping

        if (!mapping) return ids

        let resultado

        if (
            jid.endsWith('@lid') &&
            typeof mapping.getPNForLID === 'function'
        ) {
            resultado = await mapping.getPNForLID(jid)

            if (
                typeof resultado === 'string' &&
                /^\d+$/.test(resultado)
            ) {
                resultado += '@s.whatsapp.net'
            }

        } else if (
            jid.endsWith('@s.whatsapp.net') &&
            typeof mapping.getLIDForPN === 'function'
        ) {
            resultado = await mapping.getLIDForPN(jid)

            if (
                typeof resultado === 'string' &&
                /^\d+$/.test(resultado)
            ) {
                resultado += '@lid'
            }
        }

        const equivalente = normalizar(resultado)

        if (equivalente) {
            ids.add(equivalente)
        }

    } catch (error) {}

    return ids
}

// ============================================================
// 🛡️ COMPROBAR PERMISOS
// ============================================================

async function tienePermisos(conn, m, contexto = {}) {
    const {
        isAdmin,
        isOwner,
        isROwner,
        participants,
        groupMetadata
    } = contexto

    if (
        isAdmin === true ||
        isOwner === true ||
        isROwner === true
    ) {
        return true
    }

    const autor = new Set()
    const key = m.key || {}

    const candidatos = [
        m.sender,
        key.participant,
        key.participantAlt
    ]

    const identidades = await Promise.all(
        candidatos.map(
            jid => obtenerIdentidades(conn, jid)
        )
    )

    for (const conjunto of identidades) {
        for (const id of conjunto) {
            autor.add(id)
        }
    }

    const owners = obtenerOwners()

    // Comprobar owners directamente.

    for (const id of autor) {
        if (owners.has(id)) return true
    }

    // Obtener participantes del grupo.

    let miembros = groupMetadata
        ? groupMetadata.participants
        : null

    if (!Array.isArray(miembros) || !miembros.length) {
        miembros = participants
    }

    if (!Array.isArray(miembros) || !miembros.length) {
        try {
            const metadata = await conn.groupMetadata(m.chat)

            miembros = metadata && metadata.participants
                ? metadata.participants
                : []

        } catch (error) {
            miembros = []
        }
    }

    // Comprobar administradores y equivalencias.

    for (const participante of miembros) {
        if (!participante) continue

        const ids = [
            participante.id,
            participante.jid,
            participante.lid,
            participante.phoneNumber,
            participante.pn,
            participante
        ].map(normalizar).filter(Boolean)

        if (!ids.some(id => autor.has(id))) {
            continue
        }

        if (
            participante.admin === 'admin' ||
            participante.admin === 'superadmin' ||
            participante.admin === true ||
            participante.isAdmin === true ||
            participante.isSuperAdmin === true
        ) {
            return true
        }

        for (const id of ids) {
            autor.add(id)
        }
    }

    // Comprobar owners con las equivalencias.

    for (const id of autor) {
        if (owners.has(id)) return true
    }

    const ownersIds = await Promise.all(
        [...owners].map(
            jid => obtenerIdentidades(conn, jid)
        )
    )

    for (const conjunto of ownersIds) {
        for (const id of conjunto) {
            if (autor.has(id)) return true
        }
    }

    return false
}

// ============================================================
// 📝 OBTENER TEXTO DEL MENSAJE
// ============================================================

function obtenerTexto(m) {
    const message = m.message || {}
    const msg = m.msg || {}

    const extended = message.extendedTextMessage || {}
    const image = message.imageMessage || {}
    const video = message.videoMessage || {}

    const candidatos = [
        m.text,
        m.body,
        message.conversation,
        extended.text,
        image.caption,
        video.caption,
        msg.text,
        msg.caption
    ]

    for (const texto of candidatos) {
        if (
            typeof texto === 'string' &&
            texto.trim()
        ) {
            return texto.trim()
        }
    }

    return ''
}

// ============================================================
// ⏳ CONTROL ANTISPAM DE AVISOS
// ============================================================

function puedeAvisar(chatId) {
    const ahora = Date.now()
    const anterior = avisos.get(chatId) || 0

    if (ahora - anterior < TIEMPO_AVISO) {
        return false
    }

    avisos.set(chatId, ahora)

    if (avisos.size > 1000) {
        for (const [id, tiempo] of avisos) {
            if (ahora - tiempo >= TIEMPO_AVISO) {
                avisos.delete(id)
            }
        }
    }

    return true
}

// ============================================================
// 🔘 ACTIVAR / DESACTIVAR MODO ADMIN
// ============================================================

const handler = async (m, contexto = {}) => {
    const conn = contexto.conn

    if (!m.isGroup) return
    if (!conn) return

    try {
        if (!global.db || !global.db.data) {
            return
        }

        const data = global.db.data

        // Inicialización compatible con el analizador.

        if (!data.chats) {
            data.chats = {}
        }

        if (!data.chats[m.chat]) {
            data.chats[m.chat] = {}
        }

        const chat = data.chats[m.chat]

        const autorizado = await tienePermisos(
            conn,
            m,
            contexto
        )

        if (!autorizado) {
            return conn.sendMessage(
                m.chat,
                {
                    text:
                        '⛔ *ACCESO DENEGADO*\n\n' +
                        'Solo los administradores y owners pueden activar o desactivar el modo admin.'
                },
                { quoted: m }
            )
        }

        // Alternar estado.

        chat.modoadmin = !chat.modoadmin

        avisos.delete(m.chat)

        const mensaje = chat.modoadmin
            ? `╭━━〔 🔒 *MODO ADMIN* 〕━━╮
┃
┃ 🟢 Estado: *ACTIVADO*
┃
┃ 👑 Solo administradores y
┃ owners pueden usar comandos.
┃
┃ 📌 Comandos disponibles:
┃ • .menu
┃ • .bot
┃
╰━━━━━━━━━━━━━━━━━━╯`
            : `╭━━〔 🔓 *MODO ADMIN* 〕━━╮
┃
┃ 🔴 Estado: *DESACTIVADO*
┃
┃ ✅ Todos los usuarios pueden
┃ utilizar los comandos.
┃
╰━━━━━━━━━━━━━━━━━━╯`

        await conn.sendMessage(
            m.chat,
            { text: mensaje },
            { quoted: m }
        )

    } catch (error) {
        await conn.sendMessage(
            m.chat,
            {
                text: '❌ No se pudo cambiar el modo admin.'
            },
            { quoted: m }
        ).catch(() => {})
    }
}

// ============================================================
// 🛡️ FILTRO ANTES DE EJECUTAR COMANDOS
// ============================================================

handler.before = async function (m, contexto = {}) {
    const conn = contexto.conn || this

    try {
        if (!conn) return false
        if (!m.isGroup) return false
        if (m.key && m.key.fromMe) return false
        if (m.isBaileys) return false

        if (
            !global.db ||
            !global.db.data ||
            !global.db.data.chats
        ) {
            return false
        }

        const chat = global.db.data.chats[m.chat]

        // Modo admin desactivado.

        if (!chat || !chat.modoadmin) {
            return false
        }

        const body = obtenerTexto(m)

        if (!body) return false

        // Detectar comandos con prefijo punto.

        if (!body.startsWith('.')) {
            return false
        }

        const command = body
            .slice(1)
            .trim()
            .split(/\s+/)[0]
            .toLowerCase()

        if (!command) return false

        // Comandos adicionales permitidos.

        const extras = Array.isArray(chat.modoadminAllow)
            ? chat.modoadminAllow
                .map(x =>
                    String(x)
                        .trim()
                        .toLowerCase()
                        .replace(/^\./, '')
                )
                .filter(Boolean)
            : []

        const permitidos = new Set([
            ...PERMITIDOS,
            ...extras
        ])

        if (permitidos.has(command)) {
            return false
        }

        // Administradores y owners exentos.

        const autorizado = await tienePermisos(
            conn,
            m,
            contexto
        )

        if (autorizado) {
            return false
        }

        // Avisar máximo una vez cada 15 segundos.

        if (puedeAvisar(m.chat)) {
            await conn.sendMessage(
                m.chat,
                {
                    text:
                        `🚫 *MODO ADMIN ACTIVADO*\n\n` +
                        `👑 Solo los administradores y owners pueden utilizar comandos.\n\n` +
                        `⛔ Comando bloqueado: *.${command}*\n\n` +
                        `💡 Pedile a un administrador que desactive el modo admin.`
                },
                { quoted: m }
            ).catch(() => {})
        }

        return true

    } catch (error) {
        return false
    }
}

// ============================================================
// 📌 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['modoadmin']
handler.tags = ['group']
handler.command = /^modoadmin$/i
handler.group = true

export default handler
