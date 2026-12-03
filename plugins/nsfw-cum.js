
// Código creado por Destroy
// Adaptado para WHATSAPP-BOT

import fs from 'fs'
import path from 'path'

let handler = async (
    m,
    { conn, usedPrefix, isOwner, isROwner }
) => {

    // 🔞 Validación NSFW solo para grupos.

    if (!conn || !m.isGroup) return

    const p = usedPrefix || '.'

    const chat = global.db?.data?.chats?.[m.chat]

    if (!chat || chat.nsfw !== true) {

        const aviso = isOwner || isROwner

            ? `🔞 *El contenido NSFW está desactivado.*

💡 Usá *${p}nsfw* para activarlo.`

            : `🔞 *El contenido NSFW está desactivado.*

💡 Solo los owners pueden activarlo con *${p}nsfw*.`

        return conn.sendMessage(
            m.chat,
            {
                text: aviso
            },
            { quoted: m }
        )
    }

    // Determina a quién se menciona o cita.

    let who

    if (m.mentionedJid && m.mentionedJid.length > 0) {

        who = m.mentionedJid[0]

    } else if (m.quoted) {

        who = m.quoted.sender

    } else {

        who = m.sender
    }

    // Solo usernames.

    const usernameTarget = `@${who.split("@")[0]}`
    const usernameSender = `@${m.sender.split("@")[0]}`

    // Texto del caption.

    let str

    if (
        m.mentionedJid &&
        m.mentionedJid.length > 0 ||
        m.quoted
    ) {

        str = `${usernameSender} *se vino dentro de* ${usernameTarget}. 💦`

    } else {

        str = `${usernameSender} *se vino dentro de... mejor no lo decimos 🥛*`
    }

    // Lista de videos originales.

    const videos = [
        'https://telegra.ph/file/9243544e7ab350ce747d7.mp4',
        'https://telegra.ph/file/fadc180ae9c212e2bd3e1.mp4',
        'https://telegra.ph/file/79a5a0042dd8c44754942.mp4',
        'https://telegra.ph/file/035e84b8767a9f1ac070b.mp4',
        'https://telegra.ph/file/0103144b636efcbdc069b.mp4',
        'https://telegra.ph/file/4d97457142dff96a3f382.mp4',
        'https://telegra.ph/file/b1b4c9f48eaae4a79ae0e.mp4',
        'https://telegra.ph/file/5094ac53709aa11683a54.mp4',
        'https://telegra.ph/file/dc279553e1ccfec6783f3.mp4',
        'https://telegra.ph/file/acdb5c2703ee8390aaf33.mp4'
    ]

    const video = videos[
        Math.floor(Math.random() * videos.length)
    ]

    try {

        // Menciones originales.

        const mentions = [m.sender, who]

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

        await m.react('🥛')

    } catch (e) {

        console.error(e)

        await m.reply(
            '❌ No se pudo enviar el contenido NSFW. Intenta más tarde.'
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['cum', 'leche']
handler.tags = ['nsfw']
handler.command = ['cum', 'leche']
handler.group = true

export default handler
