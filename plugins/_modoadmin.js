/**
 * 📂 plugins/_modoadmin-filter.js
 * 🛡️ WHATSAPP-BOT — MODO ADMINISTRADOR V2
 *
 * • Compatible con Node.js 24
 * • Soporte PN / LID
 * • Solo grupos
 * • Owners y administradores exentos
 * • Aviso máximo cada 15 segundos por grupo
 * • Sin mensajes privados
 * • Sin registros de consola
 * • Comandos permitidos configurables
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
// 🔄 RESOLVER IDENTIDADES
// ============================================================

async function obtenerIdentidades(conn, valor) {
    const ids = new Set()
    const jid = normalizar(valor)

    if (!jid) return ids

    ids.add(jid)

    try {
        const mapping = conn.signalRepository?.lidMapping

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

    } catch {}

    return ids
}

// ============================================================
// 🛡️ COMPROBAR PERMISOS
// ============================================================

async function tienePermisos(
    conn,
    m,
    {
        isAdmin,
        isOwner,
        isROwner,
        participants,
        groupMetadata
    } = {}
) {
    if (
        isAdmin === true ||
        isOwner === true ||
        isROwner === true
    ) {
        return true
    }

    const autor = new Set()

    const candidatos = [
        m.sender,
        m.key?.participant,
        m.key?.participantAlt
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

    // Comprobar owners por identidad directa.

    for (const id of autor) {
        if (owners.has(id)) return true
    }

    // Obtener participantes del grupo.

    let miembros = groupMetadata?.participants

    if (!Array.isArray(miembros) || !miembros.length) {
        miembros = participants
    }

    if (!Array.isArray(miembros) || !miembros.length) {
        try {
            const metadata = await conn.groupMetadata(m.chat)
            miembros = metadata?.participants || []
        } catch {
            miembros = []
        }
    }

    // Comprobar administradores y equivalencias PN / LID.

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

    // Comprobar owners nuevamente con las equivalencias.

    for (const id of autor) {
        if (owners.has(id)) return true
    }

    // Resolver identidades alternativas de los owners.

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
    return [
        m.text,
        m.body,
        m.message?.conversation,
        m.message?.extendedTextMessage?.text,
        m.message?.imageMessage?.caption,
        m.message?.videoMessage?.caption,
        m.msg?.text,
        m.msg?.caption
    ].find(
        texto => typeof texto === 'string' && texto.trim()
    )?.trim() || ''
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

const handler = async (m, contexto) => {
    const { conn } = contexto

    if (!m.isGroup) return

    try {
        const data = global.db?.data

        if (!data) return

        data.chats ||= {}
        data.chats[m.chat] ||= {}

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

        chat.modoadmin = !chat.modoadmin

        // Reiniciar control de avisos al cambiar el estado.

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

    } catch {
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
        if (!m.isGroup) return false
        if (m.key?.fromMe) return false
        if (m.isBaileys) return false

        const chat = global.db?.data?.chats?.[m.chat]

        // Modo admin desactivado.

        if (!chat?.modoadmin) return false

        const body = obtenerTexto(m)

        if (!body) return false

        // Detectar comandos con prefijo punto.

        if (!body.startsWith('.')) return false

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

        // Permitir comandos de la lista blanca.

        if (permitidos.has(command)) {
            return false
        }

        // Administradores y owners exentos.

        const autorizado = await tienePermisos(
            conn,
            m,
            contexto
        )

        if (autorizado) return false

        // Avisar máximo una vez cada 15 segundos por grupo.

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

        // Bloquear aunque el aviso esté en espera.

        return true

    } catch {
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
