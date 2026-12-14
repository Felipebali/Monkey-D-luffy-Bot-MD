// 📂 plugins/grupo-ban.js
// ☠️ BAN TROLL V1.1
// Prefix & No Prefix Edition
// WHATSAPP-BOT · Node.js 24 · Baileys ESM

const procesando = new Set()

const handler = async (m, {
    conn,
    isAdmin,
    isBotAdmin,
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return

    if (
        isAdmin ||
        isOwner ||
        isROwner ||
        m.fromMe
    ) return

    if (!isBotAdmin) return

    const texto = String(m.text || '').trim()

    if (!/^\.?ban$/i.test(texto)) return

    const jid = m.sender

    if (
        typeof jid !== 'string' ||
        !/^\d+(:\d+)?@(lid|s\.whatsapp\.net)$/.test(jid)
    ) return

    const clave = `${m.chat}:${jid}`

    if (procesando.has(clave)) return

    procesando.add(clave)

    try {

        const resultado =
            await conn.groupParticipantsUpdate(
                m.chat,
                [jid],
                'remove'
            )

        const expulsado =
            Array.isArray(resultado) &&
            resultado.some(
                usuario =>
                    String(usuario.status) === '200'
            )

        if (!expulsado) return

        await conn.sendMessage(m.chat, {
            text: '☠️ *Expulsado por chistoso.*'
        })

    } catch (error) {

        console.error(
            '[BAN-TROLL]',
            error.message
        )

    } finally {

        procesando.delete(clave)
    }
}

handler.customPrefix = /^\.?ban$/i
handler.command = new RegExp()
handler.group = true

export default handler
