/**
 * 📂 plugins/reglas.js
 * 🤖 WHATSAPP-BOT
 * 📜 REGLAS V2.1 CASUAL EDITION
 */

const handler = async (m, { conn, groupMetadata }) => {

  if (!m.isGroup) return

  try {

    const metadata =
      groupMetadata || await conn.groupMetadata(m.chat)

    const nombreGrupo =
      metadata?.subject?.trim() || 'El grupo'

    const descripcion =
      String(metadata?.desc || '').trim()

    const reglas = descripcion ||
      'Por ahora no hay reglas escritas jajaja. 😂'

    const texto = `
📌 *REGLAS DEL GRUPO*

👥 *${nombreGrupo}*

──────────────────

${reglas}

──────────────────

😎 Llévense bien, no armen quilombo al pedo y disfruten del grupo.

_Pásenla lindo, gente._ 🫶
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
      text: '😅 No pude cargar las reglas, probá en un rato.'
    }).catch(() => {})

  }
}

handler.command = ['reglas']
handler.help = ['reglas']
handler.tags = ['group']
handler.group = true

export default handler
