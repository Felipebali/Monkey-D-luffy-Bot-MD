// 📂 plugins/_perfil.js
// 🤖 WHATSAPP-BOT
// 👑 PERFIL ULTRA V3.0 — TEXT & PRIVACY EDITION

import fs from 'fs'
import path from 'path'
import { randomInt } from 'node:crypto'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { z } from 'zod'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxConcurrent: 3,
    maxQueued: 15,
    identityTTL: 60000
}

const processing = new Set()
const queue = new PQueue({ concurrency: CONFIG.maxConcurrent })
const identityCaches = new WeakMap()
const jsonSchema = z.record(z.string(), z.unknown())

function mappingCache(conn) {
    if (!identityCaches.has(conn)) {
        identityCaches.set(conn, new LRUCache({
            max: 5000,
            ttl: CONFIG.identityTTL
        }))
    }
    return identityCaches.get(conn)
}

const DIR = './database'

const PERFIL_FILE = path.join(DIR, 'perfiles.json')
const PAREJAS_FILE = path.join(DIR, 'parejas.json')
const HERMANOS_FILE = path.join(DIR, 'hermanos.json')

// ============================================================
// 🎨 TEMAS PREMIUM
// ============================================================

const THEMES = {
    gold: ['Royal Gold', '👑'],
    neon: ['Cyber Neon', '⚡'],
    ocean: ['Ocean', '🌊'],
    love: ['Rose', '🌹'],
    bosque: ['Emerald', '🌿'],
    galaxy: ['Galaxy', '🌌'],
    hielo: ['Ice', '❄️'],
    fuego: ['Fire', '🔥']
}

const AVATARS = [
    'auto',
    'robot',
    'gato',
    'panda',
    'real',
    'iniciales'
]

const PRIVATE_FIELDS = [
    'foto',
    'bio',
    'edad',
    'genero',
    'cumple',
    'relaciones',
    'insignias',
    'juegos',
    'registro'
]

const COMMANDS = [
    'perfil',
    'setbr',
    'bio',
    'genero',
    'otorgar',
    'quitar',
    'insignias',
    'verinsignias',
    'clearinsignias',
    'clearins',
    'probarbio',
    'menuperfil',
    'temaperfil',
    'setcolor',
    'avatar',
    'privacidad',
    'logros'
]

const own = (obj, key) =>
    Object.prototype.hasOwnProperty.call(obj, key)

// ============================================================
// 📁 ARCHIVOS
// ============================================================

fs.mkdirSync(DIR, { recursive: true })

for (const file of [
    PERFIL_FILE,
    PAREJAS_FILE,
    HERMANOS_FILE
]) {
    if (!fs.existsSync(file)) {
        fs.writeFileSync(file, '{}', { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    }
}

// ============================================================
// 💾 BASE DE DATOS SEGURA
// ============================================================

function loadJSON(file) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'))

    if (!jsonSchema.safeParse(data).success) {
        throw new Error('JSON inválido: ' + file)
    }

    // Validar registros de perfiles, sin recortar campos de otras bases.
    if (file === PERFIL_FILE) {
        const valid = Object.entries(data).every(([key, value]) =>
            !['__proto__', 'constructor', 'prototype'].includes(key) &&
            value && typeof value === 'object' && !Array.isArray(value)
        )
        if (!valid) throw new Error('Registros de perfil inválidos: ' + file)
    }
    return data
}

function saveJSON(file, data) {
    // No sobrescribir archivos dañados. Conservar copia anterior.
    loadJSON(file)
    const contenido = JSON.stringify(data, null, 2)
    writeFileAtomic.sync(file + '.bak', fs.readFileSync(file), { mode: 0o600 })
    writeFileAtomic.sync(file, contenido, { mode: 0o600 })
}

function stamp(profile) {

    if (!profile.registered && !profile.joinGroup) {

        profile.registered = new Date().toISOString()
    }

    return profile
}

// ============================================================
// ⏳ TIMEOUT
// ============================================================

function timed(fn, ms = 3000) {

    let timer

    if (ms <= 0) {
        return Promise.resolve(null)
    }

    return Promise.race([

        Promise.resolve()
            .then(fn)
            .catch(() => null),

        new Promise(resolve => {

            timer = setTimeout(
                () => resolve(null),
                ms
            )
        })

    ]).finally(() => {
        clearTimeout(timer)
    })
}

// ============================================================
// 👤 IDENTIFICADORES PN / LID
// ============================================================

function normalizeJid(value, conn) {

    if (!value) return null

    if (typeof value === 'object') {

        value =
            value.jid ||
            value.id ||
            value.user ||
            value.numero ||
            value.number ||
            value.phone ||
            value.pareja ||
            value.partner ||
            value.partnerJid
    }

    if (!value) return null

    let result = String(value)
        .trim()
        .replace(/^@/, '')

    if (result.includes('@')) {

        const parts = result.split('@')
        const user = parts[0].split(':')[0]

        const domain = parts[1] === 'c.us'
            ? 's.whatsapp.net'
            : parts[1]

        if (
            !/^\d+$/.test(user) ||
            !['lid', 's.whatsapp.net'].includes(domain)
        ) {
            return null
        }

        return user + '@' + domain
    }

    if (!/^\+?[\d\s-]+$/.test(result)) {
        return null
    }

    const number = result.replace(/\D/g, '')

    return number
        ? number + '@s.whatsapp.net'
        : null
}

function sameUser(a, b, conn) {

    const A = normalizeJid(a, conn)
    const B = normalizeJid(b, conn)

    return Boolean(
        A &&
        B &&
        (
            A === B ||
            (
                conn &&
                conn.profileAliases &&
                conn.profileAliases.get(A) &&
                conn.profileAliases.get(A).has(B)
            )
        )
    )
}

function findJid(data, user, conn) {

    const normalized = normalizeJid(user, conn)

    if (!normalized) return null

    const linked = Object.keys(data).filter(key =>
        sameUser(key, normalized, conn)
    )

    const pn = linked.find(key =>
        normalizeJid(key, conn).endsWith('@s.whatsapp.net')
    )

    if (pn) return pn
    if (linked.length) return linked[0]

    return normalized
}

function tag(user) {

    if (!user) return '@usuario'

    return '@' + String(user)
        .split('@')[0]
        .split(':')[0]
}

function senderId(m, conn) {
    return normalizeJid(m.key?.participant, conn) ||
        normalizeJid(m.sender, conn)
}

function getTarget(m, conn) {
    let contenido = m.message || {}
    for (let i = 0; i < 5; i++) {
        const interno =
            contenido.ephemeralMessage?.message ||
            contenido.viewOnceMessage?.message ||
            contenido.viewOnceMessageV2?.message ||
            contenido.viewOnceMessageV2Extension?.message ||
            contenido.documentWithCaptionMessage?.message
        if (!interno) break
        contenido = interno
    }
    const contexts = [
        m.msg?.contextInfo,
        contenido.extendedTextMessage?.contextInfo,
        contenido.imageMessage?.contextInfo,
        contenido.videoMessage?.contextInfo,
        contenido.documentMessage?.contextInfo,
        m.contextInfo
    ].filter(Boolean)

    const mentions = [
        ...(Array.isArray(m.mentionedJid) ? m.mentionedJid : []),
        ...(Array.isArray(m.mentions) ? m.mentions : []),
        ...contexts.flatMap(ctx =>
            Array.isArray(ctx.mentionedJid) ? ctx.mentionedJid : [])
    ].map(id => normalizeJid(id, conn)).filter(Boolean)

    if (mentions.length) return mentions[0]
    const quoted = contexts.find(ctx => ctx.quotedMessage || ctx.stanzaId)

    return normalizeJid(quoted?.participant, conn) ||
        normalizeJid(m.quoted?.key?.participant, conn) ||
        normalizeJid(m.quoted?.sender, conn)
}

function participantIds(p, conn) {
    if (!p) return []
    const lid = /^\d+$/.test(String(p.lid || ''))
        ? String(p.lid) + '@lid'
        : p.lid
    return [...new Set([
        p.id || p.jid,
        lid,
        p.phoneNumber,
        p.pn
    ].map(v => normalizeJid(v, conn)).filter(Boolean))]
}

function compatibleIds(ids) {
    const list = [...new Set(ids)]
    return list.filter(id => id.endsWith('@lid')).length <= 1 &&
        list.filter(id => id.endsWith('@s.whatsapp.net')).length <= 1
}

// ============================================================
// 🔗 RESOLUCIÓN DE IDENTIDADES
// ============================================================

async function identityContext(raw, m, extra) {

    const conn = Object.create(raw)

    for (const method of [
        'decodeJid',
        'sendMessage',
        'getName'
    ]) {

        if (typeof raw[method] === 'function') {

            Object.defineProperty(conn, method, {
                value: raw[method].bind(raw)
            })
        }
    }

    const groups = new Map()

    conn.profileAliases = groups

    function link(values) {

        const ids = new Set(
            values
                .map(v => normalizeJid(v, conn))
                .filter(Boolean)
        )

        for (const id of ids) {

            for (const other of groups.get(id) || []) {

                ids.add(other)
            }
        }

        if (!compatibleIds([...ids])) {
            throw new Error('Identidades PN/LID contradictorias')
        }

        for (const id of ids) {
            groups.set(id, ids)
        }
    }

    const primary = senderId(m, conn)
    const alternate = normalizeJid(m.key?.participantAlt, conn)
    if (primary && alternate) link([primary, alternate])

    const ids = [...new Set([
        primary,
        getTarget(m, conn)
    ].filter(Boolean))]

    const mapping =
        raw.signalRepository &&
        raw.signalRepository.lidMapping

    const metadataPromise = m.isGroup

        ? extra.groupMetadata &&
          Array.isArray(extra.groupMetadata.participants)

            ? Promise.resolve(extra.groupMetadata)

            : typeof raw.groupMetadata === 'function'

                ? timed(
                    () => raw.groupMetadata(m.chat),
                    3000
                )

                : Promise.resolve(null)

        : Promise.resolve(null)

    const [metadata] = await Promise.all([

        metadataPromise,

        Promise.all(ids.map(async id => {

            const method = id.endsWith('@lid')
                ? 'getPNForLID'
                : 'getLIDForPN'

            const cache = mappingCache(raw)
            let alt = cache.get(id)
            if (!alt && typeof mapping?.[method] === 'function') {
                const resolved = await timed(
                    () => mapping[method](id),
                    1500
                )
                alt = normalizeJid(resolved, conn)

                // Solo almacenar correspondencias entre dominios distintos.
                if (alt && alt.split('@')[1] !== id.split('@')[1]) {
                    cache.set(id, alt)
                    cache.set(alt, id)
                } else {
                    alt = null
                }
            }
            link([id, alt])
        }))
    ])

    for (
        const member of
        metadata && metadata.participants || []
    ) {

        if (member) {
            link(participantIds(member, conn))
        }
    }

    conn.profileMetadata = metadata

    Object.defineProperty(conn, 'groupMetadata', {
        value: async () => metadata || {
            participants: []
        }
    })

    return conn
}

function aliases(id, conn) {

    const normalized = normalizeJid(id, conn)

    if (!normalized) return []

    const linked =
        conn.profileAliases &&
        conn.profileAliases.get(normalized)

    return [...(linked || [normalized])]
        .filter(Boolean)
}

function mentionId(id, conn) {

    if (!id) return null

    const members =
        conn.profileMetadata &&
        conn.profileMetadata.participants || []

    const member = members.find(p =>

        participantIds(p, conn).some(v =>
            sameUser(v, id, conn)
        )
    )

    return member

        ? normalizeJid(
            member.id || member.jid || member.lid,
            conn
        ) || id

        : normalizeJid(id, conn)
}

// ============================================================
// 📝 NOMBRE DEL USUARIO
// ============================================================

function profileName(id, m, conn) {

    const members =
        conn.profileMetadata &&
        conn.profileMetadata.participants || []

    const member = members.find(p =>

        participantIds(p, conn).some(v =>
            sameUser(v, id, conn)
        )
    )

    const contactNames = aliases(id, conn).map(v => {

        const c = conn.contacts && conn.contacts[v]

        return c && (
            c.notify ||
            c.name ||
            c.verifiedName
        )
    })

    const names = [

        sameUser(id, senderId(m, conn), conn)
            ? m.pushName
            : '',

        member && (
            member.notify ||
            member.name
        ),

        ...contactNames
    ]

    const valid = s =>

        typeof s === 'string' &&
        s.trim() &&
        !/^\+?[\d\s-]+$/.test(s) &&
        !/@(?:lid|s\.whatsapp\.net)/i.test(s)

    return timed(async () => {

        const found =
            names.find(valid) ||
            (
                typeof conn.getName === 'function'
                    ? await conn.getName(id)
                    : ''
            )

        return valid(found)
            ? found.trim()
            : 'Usuario'

    }, 1500).then(v => v || 'Usuario')
}

// ============================================================
// 👑 OWNERS Y PERMISOS
// ============================================================

function ownerAllowed(m, conn, extra) {

    if (
        extra.isOwner ||
        extra.isROwner ||
        m.fromMe || m.key?.fromMe
    ) {
        return true
    }

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    return owners.some(owner => {

        const value = Array.isArray(owner)
            ? owner[0]
            : owner

        return sameUser(value, senderId(m, conn), conn)
    })
}

async function roleOf(m, conn, target, extra) {

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    const owner = owners.some(value => {

        const user = Array.isArray(value)
            ? value[0]
            : value

        return sameUser(user, target, conn)
    })

    if (
        owner ||
        (
            sameUser(target, senderId(m, conn), conn) &&
            ownerAllowed(m, conn, extra)
        )
    ) {
        return '👑 Dueño'
    }

    if (!m.isGroup) {
        return '👤 Usuario'
    }

    try {

        const metadata = await conn.groupMetadata(m.chat)

        const participant = metadata.participants.find(p =>

            participantIds(p, conn).some(user =>
                sameUser(user, target, conn)
            )
        )

        if (
            participant &&
            participant.admin === 'superadmin'
        ) {
            return '👑 Creador'
        }

        if (participant && participant.admin) {

            return '🛡️ Administrador'
        }

    } catch {}

    return '👤 Usuario'
}

// ============================================================
// 📅 FECHAS — HORARIO URUGUAY
// ============================================================

function getDateParts(value) {

    if (!value) return null

    const match = String(value).match(
        /^(\d{4})-(\d{2})-(\d{2})$/
    )

    if (!match) return null

    const y = Number(match[1])
    const m = Number(match[2])
    const d = Number(match[3])

    const date = new Date(Date.UTC(y, m - 1, d))

    if (
        date.getUTCFullYear() !== y ||
        date.getUTCMonth() !== m - 1 ||
        date.getUTCDate() !== d
    ) {
        return null
    }

    return { y, m, d }
}

function todayUY() {

    const fields = new Intl.DateTimeFormat(
        'en-US',
        {
            timeZone: 'America/Montevideo',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }
    ).formatToParts(new Date())

    const result = {}

    for (const field of fields) {

        result[field.type] = field.value
    }

    return {
        y: Number(result.year),
        m: Number(result.month),
        d: Number(result.day)
    }
}

function parseBirth(value) {

    const match = String(value || '')
        .trim()
        .match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/)

    if (!match) return null

    const d = Number(match[1])
    const m = Number(match[2])
    const y = Number(match[3])

    const now = todayUY()

    if (y < 1900 || y > now.y) {
        return null
    }

    const iso =
        String(y).padStart(4, '0') + '-' +
        String(m).padStart(2, '0') + '-' +
        String(d).padStart(2, '0')

    const today =
        `${now.y}-` +
        `${String(now.m).padStart(2, '0')}-` +
        `${String(now.d).padStart(2, '0')}`

    return getDateParts(iso) && iso <= today
        ? iso
        : null
}

function formatDate(value) {

    const parts = getDateParts(value)

    if (parts) {

        return (
            String(parts.d).padStart(2, '0') + '/' +
            String(parts.m).padStart(2, '0') + '/' +
            parts.y
        )
    }

    if (!value) return 'No registrada'

    const date = new Date(value)

    if (isNaN(date.getTime())) {
        return 'No registrada'
    }

    return date.toLocaleDateString('es-UY', {
        timeZone: 'America/Montevideo'
    })
}

function ageOf(value) {

    const birth = getDateParts(value)

    if (!birth) return null

    const now = todayUY()

    let age = now.y - birth.y

    if (
        now.m < birth.m ||
        (
            now.m === birth.m &&
            now.d < birth.d
        )
    ) {
        age--
    }

    return age >= 0 ? age : null
}

function birthdayIn(value) {

    const birth = getDateParts(value)

    if (!birth) return null

    const now = todayUY()

    const today = Date.UTC(
        now.y,
        now.m - 1,
        now.d
    )

    for (let year = now.y; year <= now.y + 8; year++) {

        const next = Date.UTC(
            year,
            birth.m - 1,
            birth.d
        )

        const date = new Date(next)

        if (
            date.getUTCMonth() === birth.m - 1 &&
            date.getUTCDate() === birth.d &&
            next >= today
        ) {

            return Math.round(
                (next - today) / 86400000
            )
        }
    }

    return null
}

function daysSince(value) {

    if (!value) return 0

    const date = new Date(value)

    if (isNaN(date.getTime())) return 0

    return Math.max(
        0,
        Math.floor(
            (Date.now() - date.getTime()) / 86400000
        )
    )
}

// ============================================================
// ♑ SIGNOS DEL ZODIACO
// ============================================================

function zodiac(value) {

    const birth = getDateParts(value)

    if (!birth) {
        return '❔ Desconocido'
    }

    const signs = [
        '♑ Capricornio',
        '♒ Acuario',
        '♓ Piscis',
        '♈ Aries',
        '♉ Tauro',
        '♊ Géminis',
        '♋ Cáncer',
        '♌ Leo',
        '♍ Virgo',
        '♎ Libra',
        '♏ Escorpio',
        '♐ Sagitario'
    ]

    const limits = [
        19, 18, 20, 19, 20, 20,
        22, 22, 22, 22, 21, 21
    ]

    return birth.d <= limits[birth.m - 1]
        ? signs[birth.m - 1]
        : signs[birth.m % 12]
}

// ============================================================
// 🔐 PRIVACIDAD ULTRA V2.2
// ============================================================

// IMPORTANTE:
// No existe excepción para el titular,
// administradores ni owners.

function privateField(profile, field) {

    return Boolean(
        profile &&
        profile.privacidad &&
        profile.privacidad[field] === true
    )
}

// Reconocer registros PN y LID vinculados.

function privacyKeys(data, id, conn) {

    const known = new Set(aliases(id, conn))
    const keys = new Set()

    let changed = true

    while (changed) {

        changed = false

        for (const [key, record] of Object.entries(data)) {

            if (
                !record ||
                typeof record !== 'object' ||
                Array.isArray(record)
            ) {
                continue
            }

            const saved = Array.isArray(record.privacyAliases)
                ? record.privacyAliases
                : []

            const ids = [key, ...saved]
                .map(v => normalizeJid(v, conn))
                .filter(Boolean)

            if (!ids.some(v => known.has(v))) {

                continue
            }

            const merged = [...known, ...ids.flatMap(v => aliases(v, conn))]
            if (!compatibleIds(merged)) {
                throw new Error('Privacidad con identidades contradictorias')
            }
            keys.add(key)
            for (const v of ids) {

                for (const alias of aliases(v, conn)) {

                    if (!known.has(alias)) {

                        known.add(alias)
                        changed = true
                    }
                }
            }
        }
    }

    return {
        keys: [...keys],
        ids: [...known]
    }
}

function effectivePrivacy(data, id, conn) {

    const result = {}

    const linked = privacyKeys(data, id, conn)

    for (const field of PRIVATE_FIELDS) {

        result[field] = linked.keys.some(key =>
            privateField(data[key], field)
        )
    }

    return result
}

function privacyProfile(data, id, conn) {

    return {
        privacidad: effectivePrivacy(data, id, conn)
    }
}

// Verificar nuevamente antes de enviar el perfil.

function privacyStillCurrent(id, conn, snapshot) {

    const latest = effectivePrivacy(
        loadJSON(PERFIL_FILE),
        id,
        conn
    )

    return PRIVATE_FIELDS.every(field =>
        latest[field] === snapshot[field]
    )
}

// ============================================================
// 🏅 INSIGNIAS
// ============================================================

function badgesOf(profile) {

    if (
        !profile ||
        !Array.isArray(profile.insignias)
    ) {
        return []
    }

    return profile.insignias
        .map(x => String(x || '').trim())
        .filter(Boolean)
}

function formatBadges(list) {

    if (!list.length) {

        return 'Sin insignias'
    }

    return list.map((value, index) =>
        (index + 1) + '. ' + value
    ).join('\n')
}

// ============================================================
// ❤️ PAREJAS
// ============================================================

function partnerJid(value, conn) {

    if (typeof value === 'string') {

        return normalizeJid(value, conn)
    }

    if (!value || typeof value !== 'object') {
        return null
    }

    return normalizeJid(
        value.jid ||
        value.id ||
        value.user ||
        value.numero ||
        value.number ||
        value.phone ||
        value.pareja ||
        value.partner ||
        value.partnerJid,
        conn
    )
}

function getPartner(db, target, conn) {

    const key = findJid(db, target, conn)
    const direct = db[key]

    if (direct && typeof direct === 'object') {

        const partner = partnerJid(
            direct.pareja ||
            direct.partner ||
            direct.partnerJid ||
            direct.parejaJid,
            conn
        )

        if (
            partner &&
            !sameUser(partner, target, conn)
        ) {

            return Object.assign({}, direct, {
                parejaJid: partner
            })
        }
    }

    for (const [user, data] of Object.entries(db)) {

        if (!data || typeof data !== 'object') {
            continue
        }

        const partner = partnerJid(
            data.pareja ||
            data.partner ||
            data.partnerJid ||
            data.parejaJid,
            conn
        )

        if (
            partner &&
            sameUser(partner, target, conn) &&
            !sameUser(user, target, conn)
        ) {

            return Object.assign({}, data, {
                parejaJid: normalizeJid(user, conn)
            })
        }
    }

    return null
}

function relationshipStatus(value) {

    const states = {
        novios: '❤️ En pareja',
        casados: '💍 Casados',
        prometidos: '💎 Comprometidos',
        comprometidos: '💎 Comprometidos',
        enamorados: '💖 Enamorados',
        pareja: '❤️ En pareja'
    }

    const state = String(value || '')
        .toLowerCase()
        .trim()

    return own(states, state)
        ? states[state]
        : '❤️ En pareja'
}

// ============================================================
// 🤝 HERMANDAD
// ============================================================

function getBrothers(db, target, conn) {

    const key = findJid(db, target, conn)
    const record = db[key]

    if (
        !record ||
        !Array.isArray(record.hermanos)
    ) {
        return []
    }

    return record.hermanos.map(brother => {

        let user = null

        if (typeof brother === 'string') {

            user = brother

        } else if (brother) {

            user = brother.jid || brother.id
        }

        return {
            jid: normalizeJid(user, conn),

            nivel: Number(
                brother && brother.nivel || 0
            ),

            interacciones: Number(
                brother && brother.interacciones || 0
            ),

            fecha:
                brother && brother.fecha || null
        }

    })
        .filter(brother => Boolean(brother.jid))
        .slice(0, 3)
}

function brotherRank(level) {

    level = Number(level || 0)

    if (level >= 500) return '👑 Hermanos Supremos'
    if (level >= 200) return '🔥 Hermanos Legendarios'
    if (level >= 120) return '💪 Hermanos Fuertes'
    if (level >= 60) return '🤝 Hermanos Reales'
    if (level >= 30) return '🙂 Hermanos Cercanos'

    return '👶 Hermanos Nuevos'
}

// ============================================================
// 🎮 ESTADÍSTICAS DE MINIJUEGOS
// ============================================================

function gameStats(chat, id, conn) {

    const data =
        global.db &&
        global.db.data || {}

    const games = [
        ['flagWorld', 'Banderas'],
        ['capitalWorld', 'Capitales'],
        ['triviaWorld', 'Trivia'],
        ['riddleWorld', 'Adivinanzas'],
        ['mayorMenorWorld', 'Mayor o menor']
    ]

    const result = {
        points: 0,
        wins: 0,
        streak: 0,
        rows: []
    }

    const num = v =>

        Number.isFinite(Number(v))

            ? Math.max(0, Number(v))

            : 0

    for (const [key, label] of games) {

        const users =
            data[key] &&
            data[key][chat] &&
            data[key][chat].usuarios

        if (!users || typeof users !== 'object') {
            continue
        }

        const matches = Object.entries(users)
            .filter(([jid]) =>
                sameUser(jid, id, conn)
            )
            .map(([, value]) => value)
            .filter(value =>
                value && typeof value === 'object'
            )

        if (!matches.length) continue

        const row = {

            label,

            points: Math.max(
                ...matches.map(v => num(v.puntos))
            ),

            wins: Math.max(
                ...matches.map(v => num(v.victorias))
            ),

            streak: Math.max(
                ...matches.map(v => num(v.mejorRacha))
            )
        }

        result.rows.push(row)

        result.points += row.points

        result.wins += row.wins

        result.streak = Math.max(
            result.streak,
            row.streak
        )
    }

    return result
}

// ============================================================
// ✨ ESTILO DE TEXTO (sin imágenes ni descargas)
// ============================================================

const segmenter = new Intl.Segmenter('es', {
    granularity: 'grapheme'
})

const chars = s => Array.from(

    segmenter.segment(String(s || '')),

    v => v.segment
)

function clean(value, max = 500) {

    return chars(

        String(value || '')

            .replace(
                /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,
                ' '
            )

            .replace(/\s+/g, ' ')

            .trim()

    )
        .slice(0, max)
        .join('')
}

function themeFor(profile, role) {
    const key = role.includes('Dueño') ? 'gold'
        : role.includes('Creador') ? 'galaxy'
        : role.includes('Administrador') ? 'ocean'
        : 'bosque'
    return own(THEMES, profile.tema) ? THEMES[profile.tema] : THEMES[key]
}

function avatarFor(profile, name) {
    const choices = { robot: '🤖', gato: '🐱', panda: '🐼' }
    if (own(choices, profile.avatar)) return choices[profile.avatar]
    if (profile.avatar === 'real' || profile.avatar === 'iniciales') {
        return '〔' + (clean(name, 60).split(/\s+/).slice(0, 2)
            .map(word => chars(word)[0] || '').join('').toUpperCase() || 'U') + '〕'
    }
    return '👤'
}

// ============================================================
// 📤 RESPUESTAS Y MENCIONES
// ============================================================

async function replyMention(
    conn,
    m,
    text,
    mentions = []
) {

    return conn.sendMessage(

        m.chat,

        {
            text,

            mentions: Array.from(
                new Set(
                    mentions
                        .map(id => mentionId(id, conn))
                        .filter(id => id && new RegExp(
                            '@' + id.split('@')[0] + '(?!\\d)'
                        ).test(text))
                )
            )
        },

        { quoted: m }
    )
}

// ============================================================
// 📋 MENÚ DE PERFIL
// ============================================================

function menuPerfil(p) {

    return `╭━━〔 👤 *PERFIL ULTRA V3.0* 〕━━╮
┃
┃ 🐾 WHATSAPP-BOT
┃ 👑 Text & Privacy Edition
┃
┣━━━━━━━━━━━━━━━━━━╮
┃ ${p}perfil [@tag]
┃ ${p}perfil texto [@tag]
┃ ${p}setbr DD/MM/AAAA
┃ ${p}bio <texto>
┃ ${p}genero <texto>
┃ ${p}temaperfil [tema]
┃ ${p}setcolor [tema]
┃ ${p}avatar [estilo]
┃ ${p}privacidad
┃ ${p}logros [@tag]
┃ ${p}insignias [@tag]
╰━━━━━━━━━━━━━━━━━━╯

🎨 *TEMAS DISPONIBLES*

• auto
${Object.entries(THEMES).map(
    ([key, value]) =>
        '• ' + key + ' — ' + value[0]
).join('\n')}

🤖 *ICONOS DE TEXTO*

• ${AVATARS.join('\n• ')}
• azar

🔐 *PRIVACIDAD*

${p}privacidad ocultar edad
${p}privacidad ocultar bio
${p}privacidad ocultar genero
${p}privacidad ocultar cumple
${p}privacidad ocultar relaciones
${p}privacidad ocultar insignias
${p}privacidad ocultar juegos
${p}privacidad ocultar registro
${p}privacidad ocultar todo

📌 Para volver a mostrar un dato:

${p}privacidad mostrar edad
${p}privacidad mostrar todo

Los datos ocultos tampoco aparecen
cuando consultás tu propio perfil.

👑 *COMANDOS OWNERS*

${p}otorgar 🏆 Insignia @tag
${p}quitar 1 @tag
${p}clearinsignias confirmar

> 🐾 WHATSAPP-BOT
> 👑 Text & Privacy Edition`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const runHandler = async (m, extra = {}) => {

    const raw = extra.conn

    if (!raw || !raw.sendMessage) return

    const cmd = String(extra.command || '')
        .replace(/^[.!#/]/, '')
        .trim()
        .toLowerCase()

    if (!COMMANDS.includes(cmd)) return

    let text = ''

    if (typeof extra.text === 'string') {

        text = extra.text.trim()

    } else if (Array.isArray(extra.args)) {

        text = extra.args.join(' ').trim()
    }

    const p = extra.usedPrefix || '.'

    let conn = raw

    try {

        conn = await identityContext(raw, m, extra)

        // ====================================================
        // 📋 MENÚ
        // ====================================================

        if (
            cmd === 'menuperfil' ||
            (
                cmd === 'perfil' &&
                /^(menu|ayuda)$/i.test(text)
            )
        ) {

            return await replyMention(
                conn,
                m,
                menuPerfil(p)
            )
        }

        // ====================================================
        // 🧪 PRUEBA
        // ====================================================

        if (cmd === 'probarbio') {

            return await replyMention(
                conn,
                m,
                `🧪 *PERFIL ULTRA V3.0 ACTIVO*

✅ Plugin cargado.
✅ Sistema de respuestas disponible.

Probá:

${p}perfil
${p}menuperfil
${p}temaperfil neon
${p}avatar panda
${p}privacidad ocultar edad

> WHATSAPP-BOT`
            )
        }

        const perfiles = loadJSON(PERFIL_FILE)

        const sender = senderId(m, conn)

        if (!sender) {

            return await replyMention(
                conn,
                m,
                '❌ No pude identificar tu usuario.'
            )
        }

        const selected = getTarget(m, conn)

        const target = selected || sender

        const senderKey = findJid(
            perfiles,
            sender,
            conn
        )

        const targetKey = findJid(
            perfiles,
            target,
            conn
        )

        // ====================================================
        // 🎨 PERSONALIZACIÓN Y PRIVACIDAD
        // ====================================================

        if ([
            'temaperfil',
            'setcolor',
            'avatar',
            'privacidad'
        ].includes(cmd)) {

            const profile =
                perfiles[senderKey] || {}

            const option = text
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .trim()

            // ================================================
            // 🔐 PRIVACIDAD CORREGIDA
            // ================================================

            if (cmd === 'privacidad') {

                const current = effectivePrivacy(
                    perfiles,
                    sender,
                    conn
                )

                const [action, field] = option.split(/\s+/)

                if (field === 'foto' && ['ocultar', 'mostrar'].includes(action)) {
                    return await replyMention(conn, m,
                        '🔐 Esta versión no muestra ni consulta fotos de perfil.')
                }

                if (
                    !['ocultar', 'mostrar'].includes(action) ||
                    !(
                        PRIVATE_FIELDS.includes(field) ||
                        field === 'todo'
                    )
                ) {

                    const list = PRIVATE_FIELDS.map(k =>

                        `• ${k}: ` +
                        (
                            k === 'foto'
                                ? 'No se consulta'
                                : current[k] === true

                                ? '🔒 Oculto'

                                : '👁️ Visible'
                        )

                    ).join('\n')

                    return await replyMention(
                        conn,
                        m,
                        `╭━━〔 🔐 *PRIVACIDAD* 〕━━╮

${list}

╰━━━━━━━━━━━━━━━━━━╯

📌 *Ejemplos:*

${p}privacidad ocultar edad
${p}privacidad ocultar todo

${p}privacidad mostrar edad
${p}privacidad mostrar todo

⚠️ Los datos ocultos no aparecen ni siquiera cuando consultás tu propio perfil.

> WHATSAPP-BOT`
                    )
                }

                const fields = field === 'todo'

                    ? PRIVATE_FIELDS

                    : [field]

                for (const k of fields) {

                    current[k] = action === 'ocultar'
                }

                // Sincronizar PN y LID.

                const linked = privacyKeys(
                    perfiles,
                    sender,
                    conn
                )

                for (const key of linked.keys) {

                    perfiles[key].privacidad =
                        Object.assign(
                            {},
                            perfiles[key].privacidad,
                            current
                        )

                    perfiles[key].privacyAliases = linked.ids
                }

                profile.privacidad = Object.assign(
                    {},
                    profile.privacidad,
                    current
                )

                profile.privacyAliases = linked.ids

                perfiles[senderKey] = stamp(profile)

                saveJSON(PERFIL_FILE, perfiles)

                const status = action === 'ocultar'

                    ? '🔒 Oculto'

                    : '👁️ Visible'

                const fieldName = field === 'todo'

                    ? 'Todos los campos'

                    : field

                return await replyMention(
                    conn,
                    m,
                    `🔐 *PRIVACIDAD ACTUALIZADA*

📋 Campo: ${fieldName}
📊 Estado: ${status}

✅ Configuración guardada.

Consultá tu perfil con *${p}perfil*.

> WHATSAPP-BOT`
                )
            }

            // ================================================
            // 🤖 AVATARES
            // ================================================

            if (cmd === 'avatar') {

                if (
                    !AVATARS.includes(option) &&
                    option !== 'azar'
                ) {

                    return await replyMention(
                        conn,
                        m,
                        `🤖 *ICONOS DE TEXTO*

Actual: ${profile.avatar || 'auto'}

${AVATARS.map(v => '• ' + v).join('\n')}
• azar

📌 Ejemplos:

${p}avatar gato
${p}avatar panda
${p}avatar azar

El estilo aparece como emoji o iniciales; no se descargan fotos.
Los modos real e iniciales muestran las iniciales.`
                    )
                }

                if (option === 'azar') {

                    const estilos = ['robot', 'gato', 'panda', 'iniciales']
                    profile.avatar = estilos[randomInt(estilos.length)]

                } else {

                    profile.avatar = option
                }

            // ================================================
            // 🎨 TEMAS
            // ================================================

            } else {

                if (
                    option !== 'auto' &&
                    !own(THEMES, option)
                ) {

                    const list = Object.entries(THEMES)
                        .map(([k, v]) =>
                            '• ' + k + ' — ' + v[0]
                        )
                        .join('\n')

                    return await replyMention(
                        conn,
                        m,
                        `🎨 *TEMAS DE TEXTO*

Actual: ${profile.tema || 'auto'}

• auto — según rol
${list}

📌 Ejemplo:

${p}temaperfil neon`
                    )
                }

                profile.tema = option
            }

            perfiles[senderKey] = stamp(profile)

            saveJSON(PERFIL_FILE, perfiles)

            return await replyMention(
                conn,
                m,
                `✅ *Perfil actualizado.*

Consultalo con *${p}perfil*.`
            )
        }

        // ====================================================
        // 🏆 LOGROS
        // ====================================================

        if (cmd === 'logros') {

            if (
                privateField(
                    privacyProfile(perfiles, target, conn),
                    'juegos'
                )
            ) {

                return await replyMention(
                    conn,
                    m,
                    '🔐 Las estadísticas de este usuario son privadas.'
                )
            }

            if (!m.isGroup) {

                return await replyMention(
                    conn,
                    m,
                    '🎮 Las estadísticas se consultan desde el grupo correspondiente.'
                )
            }

            const stats = gameStats(
                m.chat,
                target,
                conn
            )

            const rows = stats.rows.length

                ? stats.rows.map(v =>
                    `• ${v.label}: ${v.points} pts | ${v.wins} aciertos`
                ).join('\n')

                : 'Sin estadísticas registradas.'

            return await replyMention(
                conn,
                m,
                `╭━━〔 🏆 *LOGROS* 〕━━╮

👤 ${tag(mentionId(target, conn))}

⭐ Puntos acumulados: ${stats.points}
🎯 Victorias/aciertos: ${stats.wins}
🔥 Mejor racha: ${stats.streak}

━━━━━━━━━━━━━━━━━━

${rows}

╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`,
                [target]
            )
        }

        // ====================================================
        // 🎂 REGISTRAR CUMPLEAÑOS
        // ====================================================

        if (cmd === 'setbr') {

            const birth = parseBirth(text)

            if (!birth) {

                return await replyMention(
                    conn,
                    m,
                    `❌ Fecha inválida.

Uso: *${p}setbr 31/12/1998*`
                )
            }

            perfiles[senderKey] = stamp(
                perfiles[senderKey] || {}
            )

            perfiles[senderKey].birth = birth

            saveJSON(PERFIL_FILE, perfiles)

            const privacy = effectivePrivacy(
                perfiles,
                sender,
                conn
            )

            const birthText =
                privacy.edad || privacy.cumple

                    ? '🔒 Privado'

                    : formatDate(birth)

            const ageText = privacy.edad

                ? '🔒 Privada'

                : ageOf(birth) + ' años'

            const signText = privacy.cumple

                ? '🔒 Privado'

                : zodiac(birth)

            return await replyMention(
                conn,
                m,
                `🎂 *CUMPLEAÑOS REGISTRADO*

👤 ${tag(mentionId(sender, conn))}
📅 Nacimiento: ${birthText}
🎉 Edad: ${ageText}
✨ Signo: ${signText}

> WHATSAPP-BOT`,
                [sender]
            )
        }

        // ====================================================
        // 📝 BIOGRAFÍA
        // ====================================================

        if (cmd === 'bio') {

            if (!text || text.length > 300) {

                return await replyMention(
                    conn,
                    m,
                    `❌ Uso: *${p}bio Mi biografía*

Máximo 300 caracteres.`
                )
            }

            perfiles[senderKey] = stamp(
                perfiles[senderKey] || {}
            )

            perfiles[senderKey].bio = text

            saveJSON(PERFIL_FILE, perfiles)

            const hidden = privateField(
                privacyProfile(perfiles, sender, conn),
                'bio'
            )

            return await replyMention(
                conn,
                m,
                `📝 *BIOGRAFÍA ACTUALIZADA*

👤 ${tag(mentionId(sender, conn))}
📖 ${hidden ? '🔒 Privada' : text}

> WHATSAPP-BOT`,
                [sender]
            )
        }

        // ====================================================
        // ⚧️ GÉNERO
        // ====================================================

        if (cmd === 'genero') {

            if (!text || text.length > 40) {

                return await replyMention(
                    conn,
                    m,
                    `❌ Uso: *${p}genero Masculino*

Máximo 40 caracteres.`
                )
            }

            perfiles[senderKey] = stamp(
                perfiles[senderKey] || {}
            )

            perfiles[senderKey].genero = text

            saveJSON(PERFIL_FILE, perfiles)

            const hidden = privateField(
                privacyProfile(perfiles, sender, conn),
                'genero'
            )

            return await replyMention(
                conn,
                m,
                `⚧️ *GÉNERO ACTUALIZADO*

👤 ${tag(mentionId(sender, conn))}
⚧️ Género: ${hidden ? '🔒 Privado' : text}

> WHATSAPP-BOT`,
                [sender]
            )
        }

        // ====================================================
        // 🧹 LIMPIAR INSIGNIAS
        // ====================================================

        if (
            cmd === 'clearinsignias' ||
            cmd === 'clearins'
        ) {

            if (!ownerAllowed(m, conn, extra)) {

                return await replyMention(
                    conn,
                    m,
                    '🚫 Solo los dueños pueden limpiar insignias.'
                )
            }

            if (text.toLowerCase() !== 'confirmar') {

                return await replyMention(
                    conn,
                    m,
                    `⚠️ Esto elimina todas las insignias.

Confirmá con:

*${p}${cmd} confirmar*`
                )
            }

            let total = 0

            for (const profile of Object.values(perfiles)) {

                if (
                    !profile ||
                    typeof profile !== 'object' ||
                    Array.isArray(profile)
                ) {
                    continue
                }

                total += badgesOf(profile).length

                profile.insignias = []
            }

            saveJSON(PERFIL_FILE, perfiles)

            return await replyMention(
                conn,
                m,
                `🧹 *INSIGNIAS LIMPIADAS*

✅ Se eliminaron ${total} insignias.

💾 Copia de seguridad disponible.`
            )
        }

        // ====================================================
        // 👑 OTORGAR Y QUITAR INSIGNIAS
        // ====================================================

        if (cmd === 'otorgar' || cmd === 'quitar') {

            if (!ownerAllowed(m, conn, extra)) {

                return await replyMention(
                    conn,
                    m,
                    '🚫 Solo los dueños pueden administrar insignias.'
                )
            }

            if (!selected) {

                return await replyMention(
                    conn,
                    m,
                    '❌ Mencioná o respondé al usuario.\n\n' +
                    (
                        cmd === 'otorgar'

                            ? `Ejemplo: *${p}otorgar 🏆 Mejor Admin @usuario*`

                            : `Ejemplo: *${p}quitar 1 @usuario*`
                    )
                )
            }

            const id = findJid(
                perfiles,
                selected,
                conn
            )

            perfiles[id] = stamp(
                perfiles[id] || {}
            )

            const list = badgesOf(perfiles[id])

            const content = text
                .replace(
                    /@\d{5,20}(?::\d+)?/g,
                    ''
                )
                .replace(/\s+/g, ' ')
                .trim()

            const hidden = privateField(
                privacyProfile(perfiles, id, conn),
                'insignias'
            )

            // ================================================
            // 🏅 OTORGAR
            // ================================================

            if (cmd === 'otorgar') {

                if (!content || content.length > 100) {

                    return await replyMention(
                        conn,
                        m,
                        '❌ Indicá una insignia de hasta 100 caracteres.'
                    )
                }

                const exists = list.some(value =>

                    value.toLowerCase() ===
                    content.toLowerCase()
                )

                if (exists) {

                    return await replyMention(
                        conn,
                        m,
                        '⚠️ Esa insignia ya existe.'
                    )
                }

                if (list.length >= 30) {

                    return await replyMention(
                        conn,
                        m,
                        '⚠️ Máximo 30 insignias por usuario.'
                    )
                }

                list.push(content)

                perfiles[id].insignias = list

                saveJSON(PERFIL_FILE, perfiles)

                return await replyMention(
                    conn,
                    m,
                    `🏅 *INSIGNIA OTORGADA*

👤 Usuario: ${tag(mentionId(id, conn))}
🏆 Insignia: ${hidden ? '🔒 Privada' : content}

━━━━━━━━━━━━━━━━━━

${hidden ? '🔒 Lista privada' : formatBadges(list)}

> WHATSAPP-BOT`,
                    [id]
                )
            }

            // ================================================
            // 🗑️ QUITAR
            // ================================================

            const number = Number(content)

            if (
                !Number.isInteger(number) ||
                number < 1 ||
                number > list.length
            ) {

                return await replyMention(
                    conn,
                    m,
                    '❌ Indicá un número válido.\n\n' +
                    (
                        hidden

                            ? '🔒 Lista privada'

                            : formatBadges(list)
                    )
                )
            }

            const removed = list.splice(
                number - 1,
                1
            )[0]

            perfiles[id].insignias = list

            saveJSON(PERFIL_FILE, perfiles)

            return await replyMention(
                conn,
                m,
                `🗑️ *INSIGNIA ELIMINADA*

👤 Usuario: ${tag(mentionId(id, conn))}
❌ Insignia: ${hidden ? '🔒 Privada' : removed}

━━━━━━━━━━━━━━━━━━

${hidden ? '🔒 Lista privada' : formatBadges(list)}

> WHATSAPP-BOT`,
                [id]
            )
        }

        // ====================================================
        // 🏅 VER INSIGNIAS
        // ====================================================

        if (
            cmd === 'insignias' ||
            cmd === 'verinsignias'
        ) {

            if (
                privateField(
                    privacyProfile(perfiles, target, conn),
                    'insignias'
                )
            ) {

                return await replyMention(
                    conn,
                    m,
                    '🔐 Las insignias de este usuario son privadas.'
                )
            }

            const list = badgesOf(
                perfiles[targetKey]
            )

            return await replyMention(
                conn,
                m,
                `╭━━━〔 🏅 *INSIGNIAS* 〕━━━╮

👤 Usuario: ${tag(mentionId(targetKey, conn))}

━━━━━━━━━━━━━━━━━━

${formatBadges(list)}

━━━━━━━━━━━━━━━━━━

🏅 Total: ${list.length}

╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`,
                [targetKey]
            )
        }

        // ====================================================
        // 👤 PERFIL COMPLETO
        // ====================================================

        if (cmd === 'perfil') {

            const perfil =
                perfiles[targetKey] || {}

            // Obtener toda la privacidad efectiva.
            // No importa quién ejecuta el comando.

            const privacySnapshot = effectivePrivacy(
                perfiles,
                target,
                conn
            )

            const hidden = field =>
                privacySnapshot[field] === true

            const privacyChanged = () =>
                !privacyStillCurrent(
                    target,
                    conn,
                    privacySnapshot
                )

            const retryPrivacy = () =>
                replyMention(
                    conn,
                    m,
                    `🔐 La privacidad cambió durante la consulta.

Volvé a usar *${p}perfil*.`
                )

            const age = ageOf(perfil.birth)

            const birthday = birthdayIn(perfil.birth)

            const role = await roleOf(
                m,
                conn,
                target,
                extra
            )

            const name = await profileName(
                target,
                m,
                conn
            )

            const targetMention = mentionId(
                target,
                conn
            )

            // ================================================
            // 🏅 INSIGNIAS
            // ================================================

            const list = hidden('insignias')

                ? []

                : badgesOf(perfil)

            // ================================================
            // ❤️ PAREJA
            // ================================================

            const parejaInfo = hidden('relaciones')

                ? null

                : getPartner(
                    loadJSON(PAREJAS_FILE),
                    target,
                    conn
                )

            const pareja =
                parejaInfo &&
                parejaInfo.parejaJid

            // ================================================
            // 🤝 HERMANOS
            // ================================================

            const brothers = hidden('relaciones')

                ? []

                : getBrothers(
                    loadJSON(HERMANOS_FILE),
                    target,
                    conn
                )

            const mentions = [
                targetMention,
                pareja,
                ...brothers.map(b => b.jid)
            ]
                .map(id => mentionId(id, conn))
                .filter(Boolean)

            // ================================================
            // 🔐 INFORMACIÓN PERSONAL
            // ================================================

            const bio = hidden('bio')

                ? '🔒 Privada'

                : perfil.bio || 'Sin biografía'

            const ageText = hidden('edad')

                ? '🔒 Privada'

                : age === null

                    ? 'No registrada'

                    : age + ' años'

            const sign = hidden('cumple')

                ? '🔒 Privado'

                : zodiac(perfil.birth)

            const birthdayText = hidden('cumple')

                ? '🔒 Privado'

                : birthday === null

                    ? 'No registrado'

                    : birthday === 0

                        ? '¡Hoy es su cumpleaños!'

                        : 'Faltan ' + birthday + ' días'

            const gender = hidden('genero')

                ? '🔒 Privado'

                : perfil.genero || 'No especificado'

            // ================================================
            // ❤️ INFORMACIÓN DE RELACIÓN
            // ================================================

            const relationTitle = hidden('relaciones')

                ? '🔒 Privada'

                : pareja

                    ? relationshipStatus(parejaInfo.estado)

                    : 'Soltero/a'

            let relation = relationTitle

            if (pareja) {

                relation +=

                    '\n💞 Pareja: ' +

                    tag(mentionId(pareja, conn)) +

                    '\n📅 Desde: ' +

                    formatDate(parejaInfo.relacionFecha) +

                    '\n🕒 Tiempo: ' +

                    daysSince(parejaInfo.relacionFecha) +

                    ' días' +

                    '\n💖 Amor: ' +

                    (Number(parejaInfo.amor) || 0) +

                    ' puntos'

                if (parejaInfo.matrimonioFecha) {

                    relation +=

                        '\n💍 Matrimonio: ' +

                        formatDate(
                            parejaInfo.matrimonioFecha
                        )
                }
            }

            // ================================================
            // 🤝 INFORMACIÓN DE HERMANOS
            // ================================================

            const brothersText = hidden('relaciones')

                ? '🔒 Privados'

                : brothers.length

                    ? brothers.map((b, i) =>

                        `${i + 1}. 🤝 ${tag(mentionId(b.jid, conn))}
   💪 Nivel: ${b.nivel}
   🏅 ${brotherRank(b.nivel)}
   🎮 Interacciones: ${b.interacciones}
   📅 Desde: ${formatDate(b.fecha)}
   🕒 ${daysSince(b.fecha)} días`

                    ).join('\n\n')

                    : 'No tiene hermanos registrados.'

            // ================================================
            // 🏅 INFORMACIÓN DE INSIGNIAS
            // ================================================

            const allBadges = hidden('insignias')

                ? '🔒 Privadas'

                : formatBadges(list)

            const badgeSummary = hidden('insignias')

                ? 'Privadas'

                : list.length

            const brotherSummary = hidden('relaciones')

                ? 'Privados'

                : brothers.length + '/3'

            // ================================================
            // 🎮 ESTADÍSTICAS
            // ================================================

            const stats =
                hidden('juegos') || !m.isGroup

                    ? null

                    : gameStats(
                        m.chat,
                        target,
                        conn
                    )

            const gameText = hidden('juegos')

                ? '🔒 Privadas'

                : stats

                    ? `${stats.points} pts | ${stats.wins} aciertos | Racha ${stats.streak}`

                    : 'Consultá desde un grupo'

            const registered = hidden('registro')

                ? '🔒 Registro privado'

                : 'Registro: ' +
                  formatDate(
                      perfil.registered ||
                      perfil.joinGroup
                  )

            // ================================================
            // 📋 TEXTO COMPLETO
            // ================================================

            const [themeName, themeIcon] = themeFor(perfil, role)
            const avatar = avatarFor(perfil, name)

            const body = `╭━━〔 ${themeIcon} *PERFIL ULTRA* 〕━━╮
┃ ${avatar} ${clean(name, 60)}
┃ ${tag(targetMention)}
┃ ${role}
┃ Tema: ${themeName}
╰━━━━━━━━━━━━━━━━━━╯

📝 *BIOGRAFÍA*

${bio}

━━━━━━━━━━━━━━━━━━

⚧️ *Género:* ${gender}
🎂 *Edad:* ${ageText}
✨ *Signo:* ${sign}
🎉 *Cumpleaños:* ${birthdayText}
📅 ${registered}

━━━━━━━━━━━━━━━━━━

❤️ *RELACIÓN*

${relation}

━━━━━━━━━━━━━━━━━━

🤝 *HERMANOS — ${brotherSummary}*

${brothersText}

━━━━━━━━━━━━━━━━━━

🏅 *INSIGNIAS — ${badgeSummary}*

${allBadges}

━━━━━━━━━━━━━━━━━━

🎮 *ESTADÍSTICAS DEL GRUPO*

${gameText}

━━━━━━━━━━━━━━━━━━

> 📚 ${p}menuperfil
> 🐾 WHATSAPP-BOT
> 👑 Text & Privacy Edition`

            // Respuesta exclusivamente en texto. Revalidar privacidad.
            if (privacyChanged()) {

                return await retryPrivacy()
            }

            return await replyMention(
                conn,
                m,
                body,
                mentions
            )
        }

    // ========================================================
    // ❌ MANEJO DE ERRORES
    // ========================================================

    } catch (error) {

        console.error(
            '[PERFIL] ERROR:',
            cmd,
            error
        )

        try {

            return await replyMention(
                conn,
                m,
                `❌ Error al ejecutar *${p}${cmd}*.

Revisá la consola del bot.`
            )

        } catch (sendError) {

            console.error(
                '[PERFIL] Error enviando respuesta:',
                sendError
            )
        }

    }
}

const handler = async (m, extra = {}) => {
    const command = String(extra.command || '').replace(/^[.!#/]/, '').trim().toLowerCase()

    if (!['perfil', 'logros'].includes(command)) {
        return runHandler(m, extra)
    }

    const lock = String(m.chat) + '|' + String(m.key?.participant || m.sender)
    if (processing.has(lock) || queue.size >= CONFIG.maxQueued) return
    processing.add(lock)

    try {
        return await queue.add(() => runHandler(m, extra))
    } finally {
        processing.delete(lock)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = COMMANDS

handler.tags = [
    'perfil',
    'owner'
]

handler.command =
    /^(perfil|setbr|bio|genero|otorgar|quitar|insignias|verinsignias|clearinsignias|clearins|probarbio|menuperfil|temaperfil|setcolor|avatar|privacidad|logros)$/i

console.log(
    '✅ [PERFIL] PERFIL ULTRA V3.0 — TEXT & PRIVACY EDITION cargado correctamente'
)

export default handler
