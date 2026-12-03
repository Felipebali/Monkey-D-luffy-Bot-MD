
// Código creado por Destroy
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

    // Detectar usuario mencionado o citado.

    let who = m.mentionedJid?.[0] ||
        m.quoted?.sender ||
        m.sender;

    // Sistema de menciones.

    const usernameTarget = `@${who.split("@")[0]}`;
    const usernameSender = `@${m.sender.split("@")[0]}`;

    await m.react('🥵');

    // Construir mensaje.

    let str;

    if (m.mentionedJid?.length > 0) {

        str = `${usernameSender} *hizo tijeras con* ${usernameTarget}.`;

    } else if (m.quoted) {

        str = `${usernameSender} *está haciendo tijeras con* ${usernameTarget}.`;

    } else {

        str = `${usernameSender} *está haciendo tijeras! >.<*`;
    }

    // Lista de videos originales.

    const videos = [
        'https://telegra.ph/file/d11af77009e15383a5f3e.mp4',
        'https://telegra.ph/file/b24f36949398986232952.mp4',
        'https://telegra.ph/file/aae61f727baf48c0a25f8.mp4',
        'https://telegra.ph/file/8baea377988065dd28520.mp4',
        'https://telegra.ph/file/553649d8f95f7ff86b9f2.mp4',
        'https://telegra.ph/file/c3b386d99c84e7c914a6e.mp4',
        'https://telegra.ph/file/0c5a22faacbc91d4e93a5.mp4',
        'https://telegra.ph/file/d999becfa325549d1c976.mp4'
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

handler.help = ['lesbianas/tijeras @tag'];
handler.tags = ['nsfw'];
handler.command = ['yuri', 'lesbianas', 'tijeras'];
handler.group = true;

export default handler;
