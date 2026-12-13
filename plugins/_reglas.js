/**
 * 📂 plugins/reglas.js
 * 🤖 WHATSAPP-BOT
 * 📜 REGLAS V2.0 FRIENDLY EDITION
 */

// @comando reglas
// @acceso publico
// @version V2.0 FRIENDLY EDITION
// @categoria general
// @novedad Reglamento disponible para todos los integrantes.
// @novedad Nueva presentación más amigable y sencilla.
// @novedad Eliminadas las restricciones de administrador.

const handler = async (m, { conn, groupMetadata }) => {

  if (!m.isGroup) return

  try {

    const metadata =
      groupMetadata || await conn.groupMetadata(m.chat)

    const nombreGrupo =
      metadata?.subject?.trim() || 'Nuestra comunidad'

    const descripcion =
      String(metadata?.desc || '').trim()

    const reglas = descripcion ||
      'Todavía no tenemos reglas establecidas. 😅'

    const texto = `
╭━━━〔 📜 *REGLAS DEL GRUPO* 〕━━━⬣
┃ 🤖 *WHATSAPP-BOT*
╰━━━━━━━━━━━━━━━━━━━━⬣

👥 *Grupo:* ${nombreGrupo}

╭─〔 📋 *REGLAMENTO* 〕
│
${reglas}
│
╰━━━━━━━━━━━━━━━━━━━━

💡 *Recordá:*

• Respetá a los demás.
• Evitá el spam y las peleas.
• Disfrutá del grupo y pasala bien.

🫶 Estamos acá para compartir, divertirnos
y pasar buenos momentos.

_¡Gracias por formar parte del grupo!_ ❤️
`.trim()

    await conn.sendMessage(m.chat, {
      text: texto
    })

  } catch (error) {

    const rateLimit = [
      error?.message,
      error?.status,
      error?.statusCode,
      error?.output?.statusCode
    ].some(value =>
      /429|rate[-_ ]?overlimit|rate limit|too many requests/i
        .test(String(value ?? ''))
    )

    if (rateLimit) return

    await conn.sendMessage(m.chat, {
      text: '😅 No pude obtener las reglas. Probá más tarde.'
    }).catch(() => {})

  }
}

handler.command = ['reglas']
handler.help = ['reglas']
handler.tags = ['group']
handler.group = true

export default handler
