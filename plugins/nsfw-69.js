
import fs from 'fs'
import path from 'path'

const avisos = new Map()

const CONFIG = {
    cooldownAviso: 15000
}

function normalizarJid(jid) {

    jid = String(jid || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function nsfwActivo(chatId) {

    const chat = global.db?.data?.chats?.[chatId]

    return Boolean(
        chat && chat.nsfw === true
    )
}

async function avisar(m, conn, mensaje) {

    const ahora = Date.now()

    for (const [chat, tiempo] of avisos) {

        if (ahora - tiempo >= CONFIG.cooldownAviso) {
            avisos.delete(chat)
        }
    }

    if (avisos.has(m.chat)) return

    avisos.set(m.chat, ahora)

    try {

        await conn.sendMessage(
            m.chat,
            { text: mensaje },
            { quoted: m }
        )

    } catch {}
}

const handler = async (
    m,
    { conn, usedPrefix } = {}
) => {

    if (!conn || !m.isGroup || !m.sender) return

    if (!String(m.chat || '').endsWith('@g.us')) return

    const p = usedPrefix || '.'

    // Comprobar configuración NSFW.

    if (!nsfwActivo(m.chat)) {

        return avisar(
            m,
            conn,
            `🔞 *El contenido NSFW está desactivado.*

💡 Solo los owners pueden modificar esta configuración con *${p}nsfw*.`
        )
    }

    // Determinar usuario mencionado o citado.

    let who

    if (m.mentionedJid && m.mentionedJid.length > 0) {

        who = m.mentionedJid[0]

    } else if (m.quoted) {

        who = m.quoted.sender

    } else {

        who = m.sender
    }

    const sender = normalizarJid(m.sender)

    who = normalizarJid(who)

    if (!sender || !who) return

    // Verificación independiente de acceso.
    // Debe comprobar la edad de toda la audiencia
    // y el consentimiento de los participantes.

    let autorizado = false

    if (typeof global.verificarAccesoNSFW === 'function') {

        try {

            autorizado = await global.verificarAccesoNSFW({
                conn,
                chat: m.chat,
                sender,
                target: who
            }) === true

        } catch {

            autorizado = false
        }
    }

    if (!autorizado) {

        return avisar(
            m,
            conn,
            '🔒 *Acceso restringido.*\n\nNo se pudo verificar la autorización de acceso.'
        )
    }

    // Comprobar nuevamente el estado.

    if (!nsfwActivo(m.chat)) return

    // Menciones originales.

    const usernameTarget = `@${who.split('@')[0]}`
    const usernameSender = `@${sender.split('@')[0]}`

    let str

    if (m.mentionedJid && m.mentionedJid.length > 0) {

        str = `${usernameSender} está haciendo un 69 con ${usernameTarget}!`

    } else if (m.quoted) {

        str = `${usernameSender} hizo un 69 con ${usernameTarget}!`

    } else {

        str = `${usernameSender} está haciendo un 69! >.<`
    }

    // Videos originales.

    const videos = [
        'https://telegra.ph/file/bb4341187c893748f912b.mp4',
        'https://telegra.ph/file/c7f154b0ce694449a53cc.mp4',
        'https://telegra.ph/file/1101c595689f638881327.mp4',
        'https://telegra.ph/file/f7f2a23e9c45a5d6bf2a1.mp4',
        'https://telegra.ph/file/a2098292896fb05675250.mp4',
        'https://telegra.ph/file/16f43effd7357e82c94d3.mp4',
        'https://telegra.ph/file/55cb31314b168edd732f8.mp4',
        'https://telegra.ph/file/1083c19087f6997ec8095.mp4'
    ]

    const video = videos[
        Math.floor(Math.random() * videos.length)
    ]

    const mentions = [...new Set([sender, who])]

    try {

        await conn.sendMessage(
            m.chat,
            {
                video: { url: video },
                gifPlayback: true,
                caption: str,
                mentions
            },
            { quoted: m }
        )

    } catch {

        await avisar(
            m,
            conn,
            '❌ No se pudo completar el comando.'
        )
    }
}

handler.help = ['69 @tag']
handler.tags = ['nsfw']
handler.command = ['sixnine', '69']

handler.group = true
handler.register = false
handler.limit = false

export default handler
