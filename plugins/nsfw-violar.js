
// 📂 plugins/nsfw-roleplay.js
// WHATSAPP-BOT — NSFW

import fs from 'fs';
import path from 'path';

let handler = async (m, { conn, usedPrefix }) => {

    if (!conn || !m.isGroup) return;

    const p = usedPrefix || '.';

    // 🔞 Comprobar estado NSFW.

    const chat = global.db?.data?.chats?.[m.chat];

    if (!chat || chat.nsfw !== true) {

        return conn.sendMessage(
            m.chat,
            {
                text: `🔞 *El contenido NSFW está desactivado.*

💡 Solo los owners pueden activarlo con *${p}nsfw*.`
            },
            { quoted: m }
        );
    }

    // Detectar usuario objetivo.

    let who = m.mentionedJid?.[0] ||
        m.quoted?.sender ||
        m.sender;

    // Solo usernames.

    const usernameTarget = `@${who.split("@")[0]}`;
    const usernameSender = `@${m.sender.split("@")[0]}`;

    // Mensaje roleplay.

    let str;

    if (m.mentionedJid?.length || m.quoted) {

        str = `${usernameSender} *está haciendo travesuras con* ${usernameTarget} *😏💦*`;

    } else {

        str = `${usernameSender} *está haciendo travesuras por aquí solo/a* 😏`;
    }

    // Archivos originales.

    const videos = [
        'https://files.catbox.moe/cnmn0x.jpg',
        'https://files.catbox.moe/xph5x5.mp4',
        'https://files.catbox.moe/4ffxj8.mp4',
        'https://files.catbox.moe/f6ovgb.mp4',
        'https://qu.ax/XmLe.mp4',
        'https://qu.ax/yiMt.mp4',
        'https://qu.ax/cdKQ.mp4'
    ];

    const video = videos[
        Math.floor(Math.random() * videos.length)
    ];

    // Menciones originales.

    const mentions = [m.sender, who];

    try {

        // Detectar si el archivo es una imagen.

        if (/\.(jpg|jpeg|png|webp)$/i.test(video)) {

            await conn.sendMessage(
                m.chat,
                {
                    image: { url: video },
                    caption: str,
                    mentions
                },
                { quoted: m }
            );

        } else {

            await conn.sendMessage(
                m.chat,
                {
                    video: { url: video },
                    gifPlayback: true,
                    caption: str,
                    mentions
                },
                { quoted: m }
            );
        }

    } catch (e) {

        console.error(e);

        await conn.sendMessage(
            m.chat,
            {
                text: '❌ No se pudo enviar el contenido.'
            },
            { quoted: m }
        );
    }
};

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['violar @tag'];
handler.tags = ['nsfw'];
handler.command = ['violar', 'perra'];
handler.group = true;

export default handler;
