
// 📂 plugins/nsfw-penetrar.js
// WHATSAPP-BOT — NSFW

let handler = async (m, { conn, command, text, usedPrefix }) => {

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

    // Obtener usuario mencionado o citado.

    let user = m.mentionedJid?.[0] ||
        (m.quoted ? m.quoted.sender : m.sender);

    // Usernames del emisor y del usuario objetivo.

    const usernameTarget = `@${user.split('@')[0]}`;
    const usernameSender = `@${m.sender.split('@')[0]}`;

    // Mensaje de respuesta.

    const responseMessage = `
🔥 *DESAFÍO +18*

${usernameSender} ha enviado un desafío a ${text || usernameTarget}.

*Solo participá si estás de acuerdo.*`;

    // Enviar respuesta con menciones.

    await conn.reply(
        m.chat,
        responseMessage,
        null,
        {
            mentions: [m.sender, user]
        }
    );
};

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['penetrar @user'];
handler.tags = ['nsfw'];
handler.command = ['penetrar', 'penetrado'];
handler.group = true;
handler.fail = null;

export default handler;
