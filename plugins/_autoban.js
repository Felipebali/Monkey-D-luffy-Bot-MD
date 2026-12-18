/**
 * ☠️ FAKE KICK V2.0 — WHATSAPP EDITION
 * WHATSAPP-BOT | Node.js 24 | Baileys ESM
 *
 * • Activadores: y / Y / .y / .Y
 * • Exclusivo para owners.
 * • Usuario seleccionado aleatoriamente.
 * • Administradores y owners exentos.
 * • Sin menciones ocultas.
 * • Sin expulsiones reales.
 * • Sin necesidad de ser administrador.
 */

import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const ACTIVADOR = /^\s*\.?y\s*$/i

const NOMBRE_BOT = 'BOT 2.0'

const cooldown = new LRUCache({
    max: 5000,
    ttl: 5000
})

const ultimosUsuarios = new LRUCache({
    max: 5000,
    ttl: 3600000
})

const procesando = new Set()

// ============================================================
// 🪪 IDENTIFICADORES PN Y LID
// ============================================================

function normalizar(jid) {

    return String(jid || '')
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

function identificadores(p) {

    return [
        p?.id,
        p?.jid,
        p?.lid,
        p?.phoneNumber
    ]
        .filter(Boolean)
        .map(id => {

            const raw = String(id)

            return normalizar(
                raw.includes('@')
                    ? raw
                    : `${raw.replace(/\D/g, '')}@s.whatsapp.net`
            )
        })
}

// ============================================================
// 👑 PROTECCIÓN DE OWNERS
// ============================================================

function esOwner(ids) {

    return (global.owner || []).some(entry => {

        const raw = String(
            Array.isArray(entry)
                ? entry[0]
                : entry
        )

        const jid = normalizar(
            raw.includes('@')
                ? raw
                : `${raw.replace(/\D/g, '')}@s.whatsapp.net`
        )

        return ids.includes(jid)
    })
}

// ============================================================
// 🤖 COMANDO PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    isOwner,
    isROwner,
    groupMetadata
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

        const metadata =
            groupMetadata ||
            await conn.groupMetadata(chat)

        const excluidos = [
            m.sender,
            m.key?.participant,
            m.key?.participantAlt,
            m.senderAlt,
            conn.user?.id,
            conn.user?.lid
        ]
            .filter(Boolean)
            .map(normalizar)

        // ====================================================
        // 👥 SELECCIONAR PARTICIPANTES
        // ====================================================

        let candidatos = (metadata.participants || [])
            .filter(p => {

                if (!p.id) return false

                // Administradores protegidos
                if (
                    p.admin === 'admin' ||
                    p.admin === 'superadmin'
                ) return false

                const ids = identificadores(p)

                // Owners protegidos
                if (esOwner(ids)) return false

                // Bot y ejecutor excluidos
                if (
                    ids.some(id => excluidos.includes(id))
                ) return false

                return true
            })

        if (!candidatos.length) return

        // ====================================================
        // 🎲 EVITAR REPETIR AL MISMO USUARIO
        // ====================================================

        const anterior = ultimosUsuarios.get(chat)

        if (candidatos.length > 1 && anterior) {

            const restantes = candidatos.filter(p =>
                !identificadores(p).includes(anterior)
            )

            if (restantes.length) {
                candidatos = restantes
            }
        }

        const elegido =
            candidatos[randomInt(candidatos.length)]

        const jid = elegido.id

        const numero = normalizar(jid).split('@')[0]

        ultimosUsuarios.set(chat, normalizar(jid))

        // ====================================================
        // 📢 AVISO TROLL
        // ====================================================

        await conn.sendMessage(chat, {

            text:
                `${NOMBRE_BOT} quitó a @${numero}\n\n` +
                `_Era joda. 😂_`,

            mentions: [jid]

        })

        console.log('[FAKE KICK] Broma enviada correctamente.')

    } catch (error) {

        console.error(
            '[FAKE KICK]',
            error?.message || error
        )

    } finally {

        procesando.delete(chat)

    }
}

// ============================================================
// 📌 EXPORTACIÓN
// ============================================================

handler.customPrefix = ACTIVADOR
handler.command = new RegExp()
handler.group = true

export default handler
