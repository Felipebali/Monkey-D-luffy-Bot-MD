
// 📂 plugins/menuhot.js
// WHATSAPP-BOT — NSFW ULTRA V2.1
// Menú simplificado

let handler = async (m, { conn, usedPrefix } = {}) => {

    if (!conn || !m.isGroup) return;

    const p = usedPrefix || '.';

    // 🔞 Verificar estado NSFW.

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

    // 📋 Menú principal.

    const menuText = `╭━━━〔 🔞 *MENU HOT* 〕━━━⬣
┃
┃ 🐾 *WHATSAPP-BOT*
┃ 🟢 Estado: *ACTIVADO*
┃ 🔞 Contenido: *+18*
┃
┣━━━━━━━━━━━━━━━━━━⬣
┃
┃ 🐾 ${p}sixnine/69 @tag
┃ 🐾 ${p}anal/culiar @tag
┃ 🐾 ${p}blowjob/mamada @tag
┃ 🐾 ${p}follar @tag
┃ 🐾 ${p}grabboobs/agarrartetas @tag
┃ 🐾 ${p}searchhentai
┃ 🐾 ${p}hentaisearch
┃ 🐾 ${p}penetrar/penetrado @tag
┃ 🐾 ${p}sexo/sex @tag
┃ 🐾 ${p}tetas
┃ 🐾 ${p}culo
┃ 🐾 ${p}cum/leche
┃ 🐾 ${p}pies/footjob @tag
┃ 🐾 ${p}nalgada/spank @tag
┃ 🐾 ${p}coño/lickpussy @tag
┃ 🐾 ${p}violar/perra @tag
┃ 🐾 ${p}chupartetas/suckboobs @tag
┃ 🐾 ${p}lesbianas/yuri/tijeras @tag
┃ 🐾 ${p}kiss18 @tag
┃
┣━━━〔 ⚙️ *CONTROL* 〕━━━⬣
┃
┃ 👑 ${p}nsfw
┃ 📊 ${p}nsfw estado
┃ 🏠 ${p}menu
┃ 💡 ${p}sug <sugerencia>
┃
╰━━━━━━━━━━━━━━━━━━⬣

⚠️ _Solo para mayores de 18 años._
_Respetá el consentimiento de los demás._

> 🐾 Powered by WHATSAPP-BOT
> 👑 Creado por Anónimo 🐼`;

    // 📤 Enviar menú.

    await conn.sendMessage(
        m.chat,
        { text: menuText },
        { quoted: m }
    );
};

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['menuhot'];
handler.tags = ['nsfw'];

handler.command = [
    'menuhot',
    'menunsfw',
    'menu18',
    'hot'
];

handler.group = true;

export default handler;
