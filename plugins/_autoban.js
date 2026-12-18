/**
 * FAKE KICK V3.0
 * WHATSAPP-BOT | Node.js 24 | ESM
 *
 * Activadores: y / Y / .y / .Y
 * Solo owners.
 * Sin expulsiones reales.
 */

import { LRUCache } from 'lru-cache'

const ACTIVADOR = /^\s*\.?y\s*$/i

const cooldown = new LRUCache({
    max: 5000,
    ttl: 5000
})

const procesando = new Set()

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return

    if (
        !isOwner &&
        !isROwner &&
        !m.key?.fromMe
    ) return

    const texto = String(m.text || '').trim()

    if (!ACTIVADOR.test(texto)) return

    const chat = m.chat

    if (cooldown.has(chat)) return
    if (procesando.has(chat)) return

    procesando.add(chat)
    cooldown.set(chat, true)

    try {

        await conn.sendMessage(chat, {
            text: '_BOT 2.0 te quitó_'
        })

    } catch (error) {

        console.error(
            '[AUTOBAN]',
            error?.message || error
        )

    } finally {

        procesando.delete(chat)

    }
}

handler.customPrefix = ACTIVADOR
handler.command = new RegExp()
handler.group = true

export default handler
