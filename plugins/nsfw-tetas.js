
// 📂 plugins/nsfw-boobs.js
// WHATSAPP-BOT — NSFW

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

    // Username del sender.

    const usernameSender = `@${m.sender.split("@")[0]}`;

    // Imagen y caption originales.

    let img = 'https://delirius-apiofc.vercel.app/nsfw/boobs';

    let text = `*🫨 TETAS de ${usernameSender}*`;

    // Enviar imagen con mención.

    await conn.sendMessage(
        m.chat,
        {
            image: { url: img },
            caption: text,
            mentions: [m.sender]
        },
        { quoted: m }
    );

    m.react('✅');
};

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['tetas'];
handler.command = ['tetas'];
handler.tags = ['nsfw'];
handler.group = true;

export default handler;
