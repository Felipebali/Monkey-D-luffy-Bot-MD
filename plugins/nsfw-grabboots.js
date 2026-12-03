
// 📂 plugins/nsfw-grabboobs.js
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

    // Detectamos el usuario mencionado o citado.

    let who = m.mentionedJid?.[0] || m.quoted?.sender || m.sender;

    // Solo usernames.

    const usernameTarget = `@${who.split("@")[0]}`;
    const usernameSender = `@${m.sender.split("@")[0]}`;

    m.react('🔥');

    // Construimos el mensaje según si hay mención o cita.

    let str;

    if (m.mentionedJid?.length || m.quoted) {

        str = `${usernameSender} *le está agarrando las tetas a* ${usernameTarget}.`;

    } else {

        str = `${usernameSender} *está agarrando unas ricas tetas >.<*`;
    }

    if (m.isGroup) {

        const videos = [
            'https://telegra.ph/file/e6bf14b93dfe22c4972d0.mp4',
            'https://telegra.ph/file/075db3ebba7126d2f0d95.mp4',
            'https://telegra.ph/file/37c21753892b5d843b9ce.mp4',
            'https://telegra.ph/file/04bbf490e29158f03e348.mp4',
            'https://telegra.ph/file/82d32821f3b57b62359f2.mp4',
            'https://telegra.ph/file/36149496affe5d02c8965.mp4',
            'https://telegra.ph/file/61d85d10baf2e3b9a4cde.mp4',
            'https://telegra.ph/file/538c95e4f1c481bcc3cce.mp4',
            'https://telegra.ph/file/e999ef6e67a1a75a515d6.mp4',
            'https://telegra.ph/file/05c1bd3a2ec54428ac2fc.mp4'
        ];

        const video = videos[
            Math.floor(Math.random() * videos.length)
        ];

        // Menciones originales.

        const mentions = [m.sender, who];

        conn.sendMessage(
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
};

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['grabboobs/agarrartetas @tag'];
handler.tags = ['nsfw'];
handler.command = ['grabboobs', 'agarrartetas'];
handler.group = true;

export default handler;
