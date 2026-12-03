
// 📂 plugins/nsfw-sexo.js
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

    // Detectamos el usuario objetivo.

    let who = m.mentionedJid?.[0] ||
        m.quoted?.sender ||
        m.sender;

    const name = conn.getName(who);
    const name2 = conn.getName(m.sender);

    m.react('🥵');

    // Construimos el mensaje.

    let str;

    if (m.mentionedJid?.length || m.quoted) {

        str = `@${m.sender.split("@")[0]} tiene sexo fuertemente con @${who.split("@")[0]}.`;

    } else {

        str = `@${m.sender.split("@")[0]} tiene sexo apasionadamente.`;
    }

    // Lista de videos originales.

    const videos = [
        'https://telegra.ph/file/a2ad1dd463a935d5dfd17.mp4',
        'https://telegra.ph/file/e3abb2e79cd1ccf709e91.mp4',
        'https://telegra.ph/file/c5be4a906531c6731cd41.mp4',
        'https://telegra.ph/file/9c4b894e034c290df75e4.mp4',
        'https://telegra.ph/file/3246f62c61a0ebebcb5c8.mp4',
        'https://telegra.ph/file/820460f05d76bb2329bbc.mp4',
        'https://telegra.ph/file/2072f260302c6bb97682a.mp4',
        'https://telegra.ph/file/22d0ef801c93c1b2ac074.mp4',
        'https://telegra.ph/file/6f66fd1974e8df1496768.mp4'
    ];

    const video = videos[
        Math.floor(Math.random() * videos.length)
    ];

    // Menciones originales.

    const mentions = [m.sender, who];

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
};

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['sexo/sex @tag'];
handler.tags = ['nsfw'];
handler.command = ['sexo', 'sex'];
handler.group = true;

export default handler;
