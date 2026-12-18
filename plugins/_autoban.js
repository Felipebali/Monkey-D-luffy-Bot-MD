/**
 * FAKE KICK V4.0 — VIRTUAL EVENT
 * WHATSAPP-BOT | Node.js 24 | ESM
 *
 * Activadores: y / Y / .y / .Y
 * Exclusivo para owners.
 * Evento virtual de expulsión.
 * Sin expulsiones reales.
 */

import { randomInt, randomUUID } from 'node:crypto'
import { LRUCache } from 'lru-cache'

const ACTIVADOR = /^\s*\.?y\s*$/i
const NOMBRE_BOT = 'BOT 2.0'

const cooldown = new LRUCache({
    max: 5000,
    ttl: 5000
})

const anteriores = new LRUCache({
    max: 5000,
    ttl: 3600000
})

const procesando = new Set()

// ============================================================
// IDENTIFICADORES PN / LID
// ============================================================

function normalizar(value, domain = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function identificadores(p) {

    return [...new Set([
        normalizar(p?.id),
        normalizar(p?.jid),
        normalizar(p?.lid, 'lid'),
        normalizar(p?.phoneNumber),
        normalizar(p?.pn)
    ].filter(Boolean))]
}

function obtenerOwners() {

    return (global.owner || [])
        .map(entry => {

            const value = Array.isArray(entry)
                ? entry[0]
                : typeof entry === 'object' && entry
                    ? entry.id || entry.jid || entry.number
                    : entry

            return normalizar(value)
        })
        .filter(Boolean)
}

// ============================================================
// CREAR EVENTO VIRTUAL
// ============================================================

async function crearEvento(chat, bot, usuario) {

    let baileys

    try {
        baileys = await import('@whiskeysockets/baileys')
    } catch {
        baileys = await import
