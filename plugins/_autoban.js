/**
 * FAKE KICK V4.1 — DETECTION FIX
 * WHATSAPP-BOT | Node.js 24 | ESM
 *
 * Activadores: y / Y / .y / .Y
 * Detección automática mediante handler.before
 * Owners PN/LID.
 * Sin expulsiones reales.
 */

import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const ACTIVADOR = /^\s*\.?y\s*$/i
const NOMBRE_BOT = 'BOT 2.0'

const procesando = new Set()

const cooldown = new LRUCache({
    max: 5000,
    ttl: 5000
})

const procesados = new LRUCache({
    max: 10000,
    ttl: 600000
})

const anteriores = new LRUCache({
    max: 5000,
    ttl: 3600000
})

// ============================================================
// 🪪 IDENTIFICADORES PN / LID
// ============================================================

function normalizar(value, domain = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/^\+/, '') + '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function idsPersona(p) {

    if (typeof p === 'string') {
        return [normalizar(p)].filter(Boolean)
    }

    return [
        normalizar(p?.id),
        normalizar(p?.jid),
        normalizar(p?.phoneNumber),
        normalizar(p?.lid, 'lid'),
        normalizar(p?.pn)
    ].filter(Boolean)
}

function obtenerOwners() {

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    return owners.map(owner => {

        let valor = owner

        if (Array.isArray(owner)) {

            valor = owner[0]

        } else if (
            owner &&
            typeof owner === 'object'
        ) {

            valor =
                owner.id ||
                owner.jid ||
                owner.number ||
                owner.numero
        }

        return normalizar(valor)

    }).filter(Boolean)
}

// ============================================================
// 📝 DETECTAR TEXTO
// ============================================================

function obtenerTexto(m) {

    let contenido = m.message || {}

    for (let i = 0; i < 5; i++) {

        const interno =
            contenido.ephemeralMessage?.message ||
            contenido.viewOnceMessage?.message ||
            contenido.viewOnceMessageV2?.message

        if (!interno) break

        contenido = interno
    }

    return String(
        m.text ||
        contenido.conversation ||
        contenido.extendedTextMessage?.text ||
        m.msg?.text ||
        m.body ||
        ''
    ).trim()
}

// ============================================================
// 🚀 EJECUCIÓN PRINCIPAL
// ============================================================

async function ejecutar(m, context = {}, socket) {

    const conn = context.conn || socket

    if (!conn?.sendMessage) return

    const chat = m.chat || m.key?.remoteJid

    if (!String(chat).endsWith('@g.us')) return

    const texto = obtenerTexto(m)

    if (!ACTIVADOR.test(texto)) return

    console.log('[FAKE KICK] Activador reconocido.')

    const clave = m.key?.id
        ? chat + ':' + m.key.id
        : null

    if (clave && procesados.has(clave)) return
    if (cooldown.has(chat)) return
    if (procesando.has(chat)) return

    try {

        const metadata =
            Array.isArray(context.groupMetadata?.participants)
                ? context.groupMetadata
                : await conn.groupMetadata(chat)

        const participantes = metadata.participants || []

        const owners = obtenerOwners()

        const autorIds = [
            normalizar(m.sender),
            normalizar(m.key?.participant),
            normalizar(m.key?.participantAlt),
            normalizar(m.senderAlt)
        ].filter(Boolean)

        const autor = participantes.find(p =>
            idsPersona(p).some(
                id => autorIds.includes(id)
            )
        )

        autorIds.push(...idsPersona(autor))

        // ====================================================
        // 👑 VERIFICAR OWNER
        // ====================================================

        const autorizado =
            context.isOwner ||
            context.isROwner ||
            m.key?.fromMe ||
            autorIds.some(id => owners.includes(id))

        console.log(
            '[FAKE KICK] Owner reconocido:',
            Boolean(autorizado)
        )

        if (!autorizado) return

        if (procesando.has(chat)) return
        if (cooldown.has(chat)) return

        procesando.add(chat)
        cooldown.set(chat, true)

        if (clave) {
            procesados.set(clave, true)
        }

        // ====================================================
        // 🛡️ PARTICIPANTES PROTEGIDOS
        // ====================================================

        const protegidos = new Set([
            ...owners,
            ...autorIds,
            ...idsPersona(conn.user),
            normalizar(metadata.owner)
        ].filter(Boolean))

        let candidatos = participantes.filter(p => {

            if (!normalizar(p.id)) return false

            if (
                p.admin ||
                p.isAdmin ||
                p.isSuperAdmin
            ) return false

            return !idsPersona(p).some(
                id => protegidos.has(id)
            )
        })

        console.log(
            '[FAKE KICK] Candidatos:',
            candidatos.length
        )

        if (!candidatos.length) {

            await conn.sendMessage(chat, {
                text: '⚠️ No hay participantes disponibles.'
            })

            return
        }

        // ====================================================
        // 🎲 SELECCIÓN ALEATORIA
        // ====================================================

        const anterior = anteriores.get(chat)

        if (candidatos.length > 1 && anterior) {

            const restantes = candidatos.filter(
                p => !idsPersona(p).includes(anterior)
            )

            if (restantes.length) {
                candidatos = restantes
            }
        }

        const elegido =
            candidatos[randomInt(candidatos.length)]

        const jid = normalizar(elegido.id)

        anteriores.set(chat, jid)

        const numero = jid.split('@')[0]

        // ====================================================
        // 📢 AVISO
        // ====================================================

        await conn.sendMessage(chat, {
            text: '_' + NOMBRE_BOT +
                ' quitó a @' + numero + '_',

            mentions: [jid]
        })

        console.log('[FAKE KICK] Aviso enviado.')

    } catch (error) {

        console.error(
            '[FAKE KICK] ERROR:',
            error?.message || error
        )

    } finally {

        procesando.delete(chat)
    }
}

// ============================================================
// 📌 COMANDO CON PREFIJO
// ============================================================

const handler = async function (m, context) {

    await ejecutar(m, context, this)
}

// ============================================================
// 🔎 DETECCIÓN SIN PREFIJO
// ============================================================

handler.before = async function (m, context) {

    await ejecutar(m, context, this)

    return false
}

handler.command = /^y$/i
handler.group = true

export default handler
