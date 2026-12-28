// 📂 plugins/_perfil.js
// 🤖 WHATSAPP-BOT
// 👑 PERFIL ULTRA V4.0 — SOCIAL & GAMING

import fs from 'fs'
import path from 'path'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { z } from 'zod'
import { Mutex } from 'async-mutex'
import pino from 'pino'
import emojiRegex from 'emoji-regex'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const logger = pino({ name: 'PERFIL', level: 'info' })
const logError = (scope, error) => logger.warn({
    scope, code: error?.code, kind: error?.name
}, 'No se pudo completar la operación')
const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxConcurrent: 3,
    maxQueued: 15,
    identityTTL: 60000,
    photoBudget: 8000,
    maxPhoto: 3 * 1024 * 1024
}

// Compartir la cola y los bloqueos entre recargas del plugin.
const runtimeKey = Symbol.for('whatsapp-bot.perfil.v36.runtime')
const runtime = globalThis[runtimeKey] || (globalThis[runtimeKey] = {
    processing: new Set(),
    queue: new PQueue({ concurrency: CONFIG.maxConcurrent }),
    mutationMutex: new Mutex(),
    identityCaches: new WeakMap(),
    pendingWrites: 0
})
const { processing, queue, mutationMutex, identityCaches } = runtime
const snapshots = new WeakMap()
const MUTATIONS = new Set(['setbr','bio','genero','privacidad','otorgar','quitar','clearinsignias'])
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
    owner: ['Owner · Gold', '#17130E', '#302514', '#F4CE72'],
    admin: ['Administración · Blue', '#071B30', '#133D58', '#70D5FA'],
    user: ['Miembro · Emerald', '#0A211B', '#164035', '#75E5B3']
}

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
    'menuperfil',
    'setbr',
    'bio',
    'genero',
    'privacidad',
    'logros',
    'insignias',
    'otorgar',
    'quitar',
    'clearinsignias'
]

const own = (obj, key) =>
    Object.prototype.hasOwnProperty.call(obj, key)

// ============================================================
// 📁 ARCHIVOS
// ============================================================

fs.mkdirSync(DIR, { recursive: true })

// Solo crear nuestra propia base. Parejas y hermanos pertenecen a otros plugins.
if (!fs.existsSync(PERFIL_FILE)) {
    try {
        fs.writeFileSync(PERFIL_FILE, '{}', { encoding: 'utf8', mode: 0o600, flag: 'wx' })
    } catch (error) {
        if (error.code !== 'EEXIST') throw error
    }
}

// ============================================================
// 💾 BASE DE DATOS SEGURA
// ============================================================

function parseDatabase(raw, file) {
    const data = JSON.parse(raw)
    if (!jsonSchema.safeParse(data).success) throw new Error('JSON inválido: ' + file)
    if (file === PERFIL_FILE && !Object.entries(data).every(([key, value]) =>
        !['__proto__', 'constructor', 'prototype'].includes(key) &&
        value && typeof value === 'object' && !Array.isArray(value)
    )) throw new Error('Registros de perfil inválidos: ' + file)
    if (file === PERFIL_FILE) snapshots.set(data, raw)
    return data
}

async function loadJSON(file) {
    return parseDatabase(await fs.promises.readFile(file, 'utf8'), file)
}

function readRelationship(file, read, fallback, conn) {
    try {
        return read(conn.socialData.get(file) || {})
    } catch (error) {
        logError('base externa', error)
        return fallback
    }
}

async function saveJSON(file, data) {
    // El mutex cubre la lectura y la escritura de cada mutación. Si otro
    // proceso alteró la base, abortar antes de sobrescribir sus cambios.
    const previous = await fs.promises.readFile(file, 'utf8')
    parseDatabase(previous, file)
    if (snapshots.get(data) !== previous) {
        const error = new Error('La base cambió durante la operación')
        error.code = 'PROFILE_CONFLICT'
        throw error
    }
    await writeFileAtomic(file + '.bak', previous, { mode: 0o600 })
    const latest = await fs.promises.readFile(file, 'utf8')
    if (latest !== previous) {
        const error = new Error('La base cambió durante la operación')
        error.code = 'PROFILE_CONFLICT'
        throw error
    }
    const content = JSON.stringify(data, null, 2)
    await writeFileAtomic(file, content, { mode: 0o600 })
    snapshots.set(data, content)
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
            value.hermano ||
            value.usuario ||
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
        if (parts.length !== 2 || !/^\d+(?::\d+)?$/.test(parts[0])) return null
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

function targetContexts(m) {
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

    return contexts
}

function mentionedUsers(m, conn) {
    const contexts = targetContexts(m)
    const mentions = [
        ...(Array.isArray(m.mentionedJid) ? m.mentionedJid : []),
        ...(Array.isArray(m.mentions) ? m.mentions : []),
        ...contexts.flatMap(ctx =>
            Array.isArray(ctx.mentionedJid) ? ctx.mentionedJid : [])
    ].map(id => normalizeJid(id, conn)).filter(Boolean)

    return mentions
}

// El serializer puede cambiar el dominio de un LID. Solo vincular
// identificadores alternativos cuando la fuente declara esa relación.
function quotedIds(m, conn) {
    const quoted = targetContexts(m).find(ctx => ctx.quotedMessage || ctx.stanzaId)
    const normalized = v => normalizeJid(v, conn)
    const chat = String(m.chat || m.key?.remoteJid || '')
    const quoteChat = quoted?.remoteJid || m.quoted?.key?.remoteJid || m.quoted?.chat
    if (quoteChat && String(quoteChat) !== chat) return []
    const quotedId = m.quoted?.key?.id || m.quoted?.id
    if (quoted?.stanzaId && quotedId && quoted.stanzaId !== quotedId) return []
    const primary = normalized(quoted?.participant) ||
        normalized(m.quoted?.key?.participant) || normalized(m.quoted?.sender)
    if (!primary) return []
    const refs = [primary]
    if (normalized(quoted?.participant) === primary) refs.push(normalized(quoted?.participantAlt))
    if (normalized(m.quoted?.key?.participant) === primary) refs.push(normalized(m.quoted?.key?.participantAlt))
    if (normalized(m.quoted?.sender) === primary) refs.push(normalized(m.quoted?.senderAlt))
    return [...new Set(refs.filter(Boolean))]
}

function getTarget(m, conn) {
    return mentionedUsers(m, conn)[0] || quotedIds(m, conn)[0] || null
}

function participantIds(p, conn) {
    if (!p) return []
    const lid = /^\d+$/.test(String(p.lid || ''))
        ? String(p.lid) + '@lid'
        : p.lid
    return [...new Set([
        p.id,
        p.jid,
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

// ============================================================
// 🔗 SOCIAL SYNC — ALIASES COMPARTIDOS DE SOLO LECTURA
// Cada plugin conserva su JSON y sólo escribe sus propios datos.
// Jamás se vinculan dos dominios por coincidencia de dígitos.
// ============================================================
async function socialIndex() {
  const graph = new Map()
  const normalize = value => {
    const s = String(value || '').trim().toLowerCase()
      .replace(/@c\.us$/, '@s.whatsapp.net')
    if (/^\+?\d+$/.test(s)) return s.replace(/^\+/, '') + '@s.whatsapp.net'
    if (!/^\d+(?::\d+)?@(lid|s\.whatsapp\.net)$/.test(s)) return ''
    return s.replace(/:\d+@/, '@')
  }
  const unique = values => [...new Set(values.flat(Infinity).map(normalize).filter(Boolean))]
  const dataByFile = new Map()
  for (const [file, field] of [['parejas.json','aliases'],['hermanos.json','aliases'],['perfiles.json','privacyAliases']]) {
    try {
      const location = path.join(DIR, file)
      const data = await loadJSON(location)
      dataByFile.set(location, data)
      for (const [key,row] of Object.entries(data)) {
        if (!row || !Array.isArray(row[field])) continue
        const ids = unique([key,row[field]])
        if (!normalize(key) || ids.length<2) continue
        for (const id of ids) {
          if(!graph.has(id))graph.set(id,new Set())
          for(const alias of ids)graph.get(id).add(alias)
        }
      }
    } catch(e) {
      if (e.code !== 'ENOENT' || file === 'perfiles.json') {
        logError('snapshot social', e)
        throw e // No revelar datos si no podemos verificar su privacidad.
      }
    }
  }
  const expand = refs => {
    const all = new Set(unique([refs]))
    for (const id of all) {
      for (const alias of graph.get(id)||[]) all.add(alias)
      if ([...all].filter(x=>x.endsWith('@lid')).length>1 ||
          [...all].filter(x=>x.endsWith('@s.whatsapp.net')).length>1) {
        throw new Error('Identidades PN/LID contradictorias entre sistemas sociales')
      }
    }
    return [...all]
  }
  return { expand, data: dataByFile }
}

async function identityContext(raw, m, extra) {

    const conn = Object.create(raw)

    for (const method of [
        'decodeJid',
        'sendMessage',
        'profilePictureUrl',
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
    const social = await socialIndex()
    conn.socialExpand = social.expand
    conn.socialData = social.data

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
    const senderRefs = [primary, m.key?.participantAlt]
    if (normalizeJid(m.sender, conn) === primary) senderRefs.push(m.senderAlt)
    if (primary) link(senderRefs)
    if (!mentionedUsers(m, conn).length) link(quotedIds(m, conn))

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
                const domain = id.endsWith('@lid') ? 's.whatsapp.net' : 'lid'
                const value = typeof resolved === 'string' && /^\d+$/.test(resolved)
                    ? resolved + '@' + domain : resolved
                alt = normalizeJid(value, conn)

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
            const refs = participantIds(member, conn)
            try {
                link(refs)
            } catch (error) {
                // Una inconsistencia ajena no debe inutilizar todos los perfiles.
                if (refs.some(v => ids.some(id => sameUser(id, v, conn)))) throw error
                logger.warn('Participante con identidad contradictoria; se omitió')
            }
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
        return '👑 Owner del bot'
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
            return '🛡️ Creador del grupo'
        }

        if (participant && (participant.admin === 'admin' || participant.isAdmin === true || participant.isSuperAdmin === true)) {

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

    if (typeof value === 'string' && /^\d{11,}$/.test(value)) value = Number(value)
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return 'No registrada'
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

    const known = new Set(conn.socialExpand ? conn.socialExpand(aliases(id, conn)) : aliases(id,conn))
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

// No fusionar ni borrar perfiles antiguos: elegir el existente, priorizando PN.
function profileKey(data, id, conn) {
    const linked = privacyKeys(data, id, conn)
    return linked.keys.find(k => normalizeJid(k, conn)?.endsWith('@s.whatsapp.net')) ||
        linked.keys[0] || linked.ids.find(k => k.endsWith('@s.whatsapp.net')) ||
        normalizeJid(id, conn)
}

function rememberProfileAliases(data, key, id, conn) {
    const linked = privacyKeys(data, id, conn)
    data[key].privacyAliases = [...new Set([...linked.ids, normalizeJid(key, conn)].filter(Boolean))]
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

function privacyStillCurrent(id, conn, snapshot, current) {

    const latest = effectivePrivacy(
        current,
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
    const targetIds = brotherRefs([target], conn)
    const related = (ids, ref) => brotherRefs([ref], conn).some(id => ids.includes(id))
    const getRef = row => row && partnerJid(
        row.pareja || row.partner || row.partnerJid || row.parejaJid, conn
    )
    const records = Object.entries(db).filter(([k, row]) =>
        normalizeJid(k, conn) && row && typeof row === 'object' && !Array.isArray(row))
    const find = (ids) => records.filter(([k,row]) => {
        const refs = [k,...(Array.isArray(row.aliases)?row.aliases:[])]
        try { return brotherRefs(refs,conn).some(x=>ids.includes(x)) }
        catch(e) {
            if(refs.map(x=>normalizeJid(x,conn)).some(x=>ids.includes(x)))throw e
            return false
        }
    })
    const rows = find(targetIds)
    const active = rows.filter(([, row]) => getRef(row))
    if (rows.length > 1 || active.length > 1) return { conflict: true }
    if (!active.length) {
        // No presentar como activa una referencia unilateral que pueda estar vencida.
        return records.some(([k,row])=>{
            try{return !related(targetIds,k)&&related(targetIds,getRef(row))}
            catch{return false}
        }) ? {conflict:true}:null
    }
    const [key, row] = active[0]
    const selfIds = brotherRefs([targetIds, key, Array.isArray(row.aliases) ? row.aliases : []], conn)
    const ref = getRef(row)
    if (!compatibleIds(selfIds) || related(selfIds, ref) ||
        String(row.estado || '').toLowerCase() === 'soltero') return { conflict: true }
    const others = find(brotherRefs([ref], conn))
    if (others.length !== 1 || !getRef(others[0][1]) || !related(selfIds, getRef(others[0][1])) ||
        String(others[0][1].estado || '').toLowerCase() === 'soltero') return { conflict: true }
    const otherIds = brotherRefs([ref, others[0][0], Array.isArray(others[0][1].aliases) ? others[0][1].aliases : []], conn)
    if (!compatibleIds(otherIds) || otherIds.some(id => selfIds.includes(id))) return { conflict: true }
    const other = others[0][1]
    const shared = (field, rows = [row, other]) => sharedCounter(rows, field)
    const dates = [row.ultimaActividadDia, other.ultimaActividadDia]
        .filter(v => typeof v === 'string' && getDateParts(v)).sort()
    const last = dates.at(-1)
    const today = todayUY()
    const lastParts = getDateParts(last)
    const diff = lastParts ? (Date.UTC(today.y,today.m-1,today.d)-Date.UTC(lastParts.y,lastParts.m-1,lastParts.d))/86400000 : null
    const member=(conn.profileMetadata?.participants||[]).find(p=>participantIds(p,conn).some(x=>otherIds.includes(x)))
    return Object.assign({}, row, {
        parejaJid: normalizeJid(member?.id||member?.jid,conn) || mentionId(others[0][0],conn) || ref,
        estado: String(row.estado||'').toLowerCase()==='casados'||String(other.estado||'').toLowerCase()==='casados'||
            brotherDate(row.matrimonioFecha)!==null||brotherDate(other.matrimonioFecha)!==null?'casados':row.estado,
        relacionFecha: brotherDate(row.relacionFecha)||brotherDate(other.relacionFecha),
        matrimonioFecha: brotherDate(row.matrimonioFecha)||brotherDate(other.matrimonioFecha),
        amor: shared('amor'),
        interaccionesPareja: shared('interaccionesPareja'),
        rachaPareja: currentStreak([row, other], 'rachaPareja', last, diff),
        mejorRachaPareja: (() => {
            const best = [shared('mejorRachaPareja'), shared('rachaPareja')].filter(v => v !== null)
            return best.length ? Math.max(...best) : null
        })()
    })
}

function loveRank(value) {
    const n=brotherCounter(value)
    if(n===null)return ''
    if(n>=10000)return '🌌 Unión trascendental'
    if(n>=5000)return '♾️ Amor eterno'
    if(n>=2500)return '👑 Pareja legendaria'
    if(n>=1000)return '🔥 Almas gemelas'
    if(n>=500)return '💎 Amor inquebrantable'
    if(n>=250)return '❤️ Amor verdadero'
    if(n>=100)return '💕 Corazones unidos'
    return '💌 Recién enamorados'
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

// Los contadores de hermanos.js son personales, no por cada vínculo.
// Las versiones antiguas también pueden guardar un único "hermano".
// Esta lectura no migra, reinicia ni escribe hermanos.json.

function brotherCounter(value) {
    if (value === null || value === undefined || (typeof value === 'string' && !value.trim()) ||
        (typeof value !== 'number' && typeof value !== 'string')) return null
    const n = Number(value)
    return Number.isSafeInteger(n) && n >= 0 ? n : null
}

function sharedCounter(rows, field) {
    const values = []
    for (const row of rows) {
        if (row[field] === undefined || row[field] === null) continue
        const count = brotherCounter(row[field])
        if (count === null) return null
        values.push(count)
    }
    return values.length ? Math.max(...values) : null
}

function currentStreak(rows, field, last, diff) {
    if (sharedCounter(rows, field) === null) return null
    if (!last || diff === null || diff > 1 || diff < 0) return 0
    return sharedCounter(rows.filter(r => r.ultimaActividadDia === last), field)
}

function brotherDate(value) {
    if (value === null || value === undefined || value === '') return null
    // hermanos.js guarda Date.now() (milisegundos); admitir cadenas numéricas.
    if (typeof value === 'string' && /^\d{11,}$/.test(value)) {
        value = Number(value)
    }
    if (typeof value !== 'number' && typeof value !== 'string') return null
    if (typeof value === 'number' && value <= 0) return null
    const time = new Date(value).getTime()
    return Number.isFinite(time) && time <= Date.now() && time > 0 ? value : null
}

function brotherRefs(values, conn) {
    return [...new Set(values.flat().flatMap(value => {
        const jid = normalizeJid(value, conn)
        return jid ? (conn.socialExpand ? conn.socialExpand(aliases(jid,conn)) : aliases(jid,conn)) : []
    }))]
}

// Resolver solamente relaciones PN/LID respaldadas por metadata o aliases
// guardados por el propio sistema de hermandad. Nunca unir por dígitos.
function brotherRecord(db, target, conn) {
    const ids = new Set(brotherRefs([target], conn))
    if (!ids.size) return { record: null, ids: [], conflict: false }
    const matches = new Set()
    const rows = Object.entries(db).flatMap(([key, value]) => {
        if (!normalizeJid(key, conn) || !value ||
            typeof value !== 'object' || Array.isArray(value)) return []
        const refs = [key, ...(Array.isArray(value.aliases) ? value.aliases : [])]
        const raw = refs.map(x=>normalizeJid(x,conn)).filter(Boolean)
        try { return [{key,value,ids:brotherRefs(refs,conn)}] }
        catch(e) {
            if (raw.some(x=>ids.has(x))) throw e
            return [] // conflicto ajeno: no invalida el perfil consultado.
        }
    })

    let changed = true
    while (changed) {
        changed = false
        for (const row of rows) {
            if (matches.has(row.key) || !row.ids.some(id => ids.has(id))) continue
            const union = [...new Set([...ids, ...row.ids])]
            if (!compatibleIds(union)) {
                return { record: null, ids: [...ids], conflict: true }
            }

            matches.add(row.key)
            if (matches.size > 1) {
                // Igual que hermanos.js: no fusionar registros duplicados.
                return { record: null, ids: [...ids], conflict: true }
            }
            for (const id of union) ids.add(id)
            changed = true
        }
    }

    const key = [...matches][0]
    return {
        record: key ? db[key] : null,
        ids: [...ids],
        conflict: false
    }
}

function getBrotherStats(db, target, conn, isPrivate = () => false) {
    const found = brotherRecord(db, target, conn)
    const result = {
        brothers: [], total: 0, privados: 0, nivel: null, interacciones: null, fecha: null,
        conflict: found.conflict, unverified: 0
    }
    const record = found.record
    if (!record || found.conflict) return result

    result.nivel = brotherCounter(record.nivel)
    result.interacciones = brotherCounter(record.interacciones)
    result.fecha = brotherDate(record.hermandadFecha)

    const entries = Array.isArray(record.hermanos)
        ? record.hermanos
        : record.hermano ? [record.hermano] : []

    const seen = new Set(found.ids)
    for (const entry of entries) {
        const jid = normalizeJid(entry, conn)
        if (!jid) continue

        const link = brotherRecord(db, jid, conn)
        // En conflictos, conservar la referencia original sin inferir aliases.
        const ids = link.conflict ? [jid] : link.ids
        if (ids.some(id => seen.has(id))) continue
        for (const id of ids) seen.add(id)

        // Utilizar el JID real del grupo cuando la correspondencia es verificable.
        const members = conn.profileMetadata?.participants || []
        const member = members.find(p =>
            participantIds(p, conn).some(id => ids.includes(id))
        )
        const visible = normalizeJid(member?.id || member?.jid, conn) ||
            normalizeJid(jid, conn)
        const details = entry && typeof entry === 'object' ? entry : {}
        const reverse=link.record ? (Array.isArray(link.record.hermanos) ? link.record.hermanos :
            link.record.hermano ? [link.record.hermano] : []) : []
        const reciprocal=!link.conflict && reverse.some(ref=>brotherRefs([ref],conn).some(x=>found.ids.includes(x)))
        if (!reciprocal) { result.unverified++; continue }
        result.total++
        if(isPrivate(ids,visible)) { result.privados++; continue }
        const localRows = (owner, otherIds) => {
            const entries=owner?.vinculos && typeof owner.vinculos==='object' && !Array.isArray(owner.vinculos)
                ? Object.entries(owner.vinculos).filter(([id,v])=>v&&typeof v==='object'&&!Array.isArray(v)&&brotherRefs([id],conn).some(x=>otherIds.includes(x)))
                : []
            if(entries.length>1)throw new Error('Estadísticas de vínculo duplicadas')
            return entries.map(([,v])=>v)
        }
        const records=reciprocal?[...localRows(record,ids),...localRows(link.record,found.ids)]:[]
        const maximum = field => sharedCounter(records, field)
        const dates=records.map(v=>brotherDate(v.desde)).filter(v=>v!==null).sort((a,b)=>new Date(a)-new Date(b))
        const last=records.map(v=>v.ultimaActividadDia).filter(v=>typeof v==='string'&&getDateParts(v)).sort().at(-1)
        const dd=getDateParts(last), today=todayUY()
        const diff=dd?(Date.UTC(today.y,today.m-1,today.d)-Date.UTC(dd.y,dd.m-1,dd.d))/86400000:null
        const best = [maximum('mejorRacha'), maximum('racha')].filter(v => v !== null)
        result.brothers.push({
            jid:visible, ids, reciprocal,
            nivel:brotherCounter(details.nivel),
            interacciones:records.length?maximum('interacciones'):brotherCounter(details.interacciones),
            fecha:dates[0]||brotherDate(details.fecha||details.hermandadFecha),
            puntos:maximum('puntos'),
            racha:currentStreak(records, 'racha', last, diff),
            mejorRacha:best.length ? Math.max(...best) : null
        })
    }
    return result
}

function brotherRank(level) {
    if (level === null) return 'Rango no disponible'
    // Mismos rangos que hermanos.js V2 (Supremos a partir de 300).
    if (level >= 300) return '👑 Hermanos Supremos'
    if (level >= 200) return '🔥 Hermanos Legendarios'
    if (level >= 120) return '💪 Hermanos Fuertes'
    if (level >= 60) return '🤝 Hermanos Reales'
    if (level >= 30) return '🙂 Hermanos Cercanos'
    return '👶 Hermanos Nuevos'
}

function brotherText(stats, conn) {
    if (stats.unavailable) return 'No pude consultar los datos de hermandad.'
    if (stats.conflict) return 'No pude verificar todos los vínculos de hermandad.'
    const lines = []
    if (stats.nivel !== null) {
        lines.push('💪 *Nivel personal:* ' + stats.nivel)
        lines.push('🏅 *Rango:* ' + brotherRank(stats.nivel))
    }
    if (stats.interacciones !== null) {
        lines.push('🎮 *Interacciones totales:* ' + stats.interacciones)
    } else if (stats.nivel !== null) {
        lines.push('🎮 *Interacciones totales:* No registradas')
    }
    if (stats.nivel === null && stats.interacciones !== null) {
        lines.unshift('💪 *Nivel personal:* No registrado')
    }
    if (stats.fecha !== null) {
        lines.push('📅 *Hermandad desde:* ' + formatDate(stats.fecha))
        lines.push('🕒 *Tiempo:* ' + daysSince(stats.fecha) + ' días')
    }
    if (lines.length) lines.push('')
    if (!stats.brothers.length) {
        lines.push(stats.privados ? '🔒 Vínculos privados.' : 'No tiene hermanos registrados.')
    } else {
        lines.push('👥 *Hermanos registrados:*')
        stats.brothers.forEach((b, i) => {
            lines.push(`${i + 1}. 🤝 ${tag(mentionId(b.jid, conn))}`)
            if (!b.reciprocal) { lines.push('   Vínculo pendiente de verificar'); return }
            // Compatibilidad con registros antiguos con información por vínculo.
            if (b.nivel !== null) lines.push('   💪 Nivel del vínculo: ' + b.nivel)
            if (b.interacciones !== null) lines.push('   🎮 Interacciones del vínculo: ' + b.interacciones)
            if (b.puntos !== null) lines.push('   ⭐ Puntos del vínculo: ' + b.puntos)
            if (b.fecha !== null) lines.push('   📅 Desde: ' + formatDate(b.fecha))
            if (b.racha !== null) lines.push('   🔥 Racha del vínculo: ' + b.racha + ' días')
            if (b.mejorRacha !== null) lines.push('   🏆 Récord: ' + b.mejorRacha + ' días')
            if (b.interacciones === null && b.nivel === null) lines.push('   Sin historial por vínculo')
        })
        if (stats.nivel === null && stats.interacciones === null &&
            stats.brothers.every(b => b.nivel === null && b.interacciones === null)) {
            lines.push('', '📊 Aún no hay nivel e interacciones registrados.')
        }
    }
    if (stats.privados) lines.push('🔒 ' + stats.privados + ' vínculo(s) privado(s)')
    if (stats.unverified) lines.push('Vínculos sin confirmar: ' + stats.unverified)
    return lines.join('\n')
}

function brotherCardDetail(stats) {
    if (stats.unavailable) return 'Datos no disponibles'
    if (stats.conflict) return 'Identidad pendiente de revisión'
    const parts = []
    if (stats.nivel !== null) parts.push('Nivel: ' + stats.nivel)
    if (stats.interacciones !== null) parts.push(stats.interacciones + ' interacciones')
    if (parts.length) return parts.join(' · ')
    return (stats.total ?? stats.brothers.length) ? 'Nivel no disponible' : 'Sin hermanos registrados'
}

function brotherSummaryLabel(stats) {
    return stats.unavailable ? 'No disponible' : stats.conflict ? 'Sin verificar' : (stats.total ?? stats.brothers.length) + '/3'
}

function brotherCardRank(stats) {
    if (stats.unavailable || stats.conflict || stats.nivel === null) return ''
    return brotherRank(stats.nivel).replace(/^\S+\s+/, '')
}

// ============================================================
// 🎮 ESTADÍSTICAS DE MINIJUEGOS
// ============================================================

// Estadísticas de juegos con esquema personal verificado. Sólo lectura.
const SCORE_GAMES = [
    ['flagWorld','🌍 Banderas','aciertos'],
    ['capitalWorld','🏛️ Capitales','aciertos'],
    ['triviaWorld','🧠 Trivia','aciertos'],
    ['riddleWorld','🧩 Adivinanzas','aciertos'],
    ['mayorMenorWorld','🔢 Mayor o menor','aciertos'],
    ['optionWorld','🎲 Opciones','aciertos'],
    ['truthDareWorld','🎭 Verdad o reto','desafíos']
]
const GAME_ALIASES = [
    ['bandera','Banderas','bandera banderas flag flags mundialbandera'],
    ['capital','Capitales','capital capitales mundialcapital'],
    ['trivia','Trivia','trivia quiz trivias mundialtrivia'],
    ['adivinanza','Adivinanzas','adivinanza adivinanzas riddle enigma enigmas'],
    ['mayormenor','Mayor o menor','mayormenor mm mayor menor higherlower higher lower'],
    ['opcion','Opciones','opcion opción opciones plato varios'],
    ['ppt','Piedra, papel o tijera','ppt'],
    ['vor','Verdad o reto','vor verdad reto verdadoreto'],
    ['aura','Aura','aura aurapro testaura energia energy'],
    ['pensar','Bola mágica','pensar'],
    ['pregunta','Preguntas','pregunta preguntar quien quién'],
    ['fortuna','Fortuna','fortuna galleta galletafortuna fortunacookie'],
    ['numero','Número mágico','numero número num'],
    ['consejo','Consejos','consejo consejos sabiduria sabiduría tip'],
    ['top10','Top 10','top10 top ranking'],
    ['dance','Baile','dance bailar'],
    ['match','Match','match macht'],
    ['enemigos','Rivalidad','enemigos enemigo rival rivales duelo'],
    ['lindo','Belleza','lindo linda belleza'],
    ['feo','Feo o fea','feo fea'],
    ['cornudo','Cornudo o cornuda','cornudo cornuda'],
    ['fiel','Fidelidad','fiel fidelidad testfiel'],
    ['infiel','Infidelidad','infiel'],
    ['zorro','Astucia','zorro zorra astucia'],
    ['rainbow','Rainbow','gay trolo rainbow'],
    ['picardia','Picardía','puto puta picardia picardía'],
    ['brillo','Brillo','brillo']
]
const GAME_COMMANDS = new Map()
const GAME_LABELS = new Map()
for (const [key,name,commands] of GAME_ALIASES) {
    GAME_LABELS.set(key,name)
    for (const command of commands.split(' ')) GAME_COMMANDS.set(command,key)
}
const GAME_TAGS = new Set(['game','games','juego','juegos','minijuegos','casino'])
const GAME_READ_ONLY = /^(?:menu|ayuda|help|ranking|rank|top|perfil|profile|stats|estadisticas|estadísticas|historial|estado|categorias|categorías|jugadores|ronda|puntos|reglas|info|cancelar|salir|pasar|reset|reiniciar)(?:\s|$)/i
const GAME_ACTIVITY_KEY = 'perfilGameActivityV1'
const plainGame = v => v && typeof v === 'object' && !Array.isArray(v)
const gameCount = v => (typeof v === 'number' || typeof v === 'string') &&
    String(v).trim() !== '' && Number.isSafeInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null
const plusCount = (a,b) => Math.min(Number.MAX_SAFE_INTEGER,(a || 0)+(b || 0))
const gameMaximum = (rows,field) => {
    const n = rows.map(v=>gameCount(v[field])).filter(v=>v!==null)
    return n.length ? Math.max(...n) : null
}
function matchingGameRows(users,ids,conn) {
    if(!plainGame(users))return []
    const known=new Set(ids.map(x=>normalizeJid(x,conn)).filter(Boolean))
    if(!known.size||!compatibleIds([...known]))return []
    return Object.entries(users).filter(([key,value])=>
        plainGame(value)&&known.has(normalizeJid(key,conn))).map(([,value])=>value)
}
function gameStats(chat,id,conn,knownIds=aliases(id,conn)) {
    const data=global.db?.data||{}
    const ids=[...new Set([...knownIds,...aliases(id,conn)].map(x=>normalizeJid(x,conn)).filter(Boolean))]
    if(!compatibleIds(ids))throw new Error('Identidades de juego contradictorias')
    const result={points:0,wins:0,challenges:0,streak:0,rows:[],ppt:null,requests:0,activity:[]}
    for(const [key,label,unit] of SCORE_GAMES) {
        const matches=matchingGameRows(data[key]?.[chat]?.usuarios,ids,conn)
        if(!matches.length)continue
        // Máximo por campo: no sumar copias históricas bajo PN y LID.
        const row={label,unit,points:gameMaximum(matches,'puntos'),
            wins:gameMaximum(matches,'victorias'),streak:gameMaximum(matches,'mejorRacha'),
            losses:gameMaximum(matches,key==='mayorMenorWorld'?'derrotas':'errores')}
        if([row.points,row.wins,row.streak,row.losses].every(x=>x===null))continue
        result.rows.push(row)
        result.points=plusCount(result.points,row.points)
        if(unit==='desafíos')result.challenges=plusCount(result.challenges,row.wins)
        else result.wins=plusCount(result.wins,row.wins)
        result.streak=Math.max(result.streak,row.streak||0)
    }
    const ppt=matchingGameRows(data.users,ids,conn).map(x=>x.pptStats).filter(plainGame)
    if(ppt.length){
        const fields=['partidas','victorias','derrotas','empates','mejorRacha']
        const values=Object.fromEntries(fields.map(k=>[k,gameMaximum(ppt,k)]))
        if(Object.values(values).some(v=>v!==null))result.ppt=values
    }
    // Cada nueva solicitud se contabiliza una sola vez. No replicamos alias.
    const counts=new Map()
    for(const row of matchingGameRows(data[GAME_ACTIVITY_KEY]?.[chat],ids,conn)){
        for(const [key,n] of Object.entries(row)){
            if(!/^[a-z0-9_-]{1,64}$/.test(key)||gameCount(n)===null||!Number(n))continue
            counts.set(key,plusCount(counts.get(key),Number(n)))
        }
    }
    for(const [key,count] of counts){
        const label=GAME_LABELS.get(key)||key.replace(/^extra-/,'').replace(/[-_]+/g,' ')
        result.activity.push({label,count})
        result.requests=plusCount(result.requests,count)
    }
    result.activity.sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'es'))
    return result
}
function formatGameNumber(n){
    return n===null?'—':Number(n||0).toLocaleString('es-UY')
}
function gameDetail(stats){
    if(!stats)return 'Sin actividad registrada.'
    const rows=stats.rows.map(r=>'• '+r.label+': '+formatGameNumber(r.points)+' pts · '+formatGameNumber(r.wins)+' '+r.unit+
        (r.streak!==null?' · récord '+formatGameNumber(r.streak):''))
    let body=rows.length?rows.join('\n'):'Todavía no hay resultados competitivos en este grupo.'
    if(stats.ppt){
        const p=stats.ppt
        body+='\n\n✊ *Piedra, papel o tijera · global*\n'+
            'Partidas: '+formatGameNumber(p.partidas)+' · Victorias: '+formatGameNumber(p.victorias)+'\n'+
            'Derrotas: '+formatGameNumber(p.derrotas)+' · Empates: '+formatGameNumber(p.empates)+' · Récord: '+formatGameNumber(p.mejorRacha)
    }
    if(stats.activity.length){
        body+='\n\n🎮 *Actividad de comandos · este grupo*\n'+
            stats.activity.slice(0,40).map(r=>'• '+r.label+': '+formatGameNumber(r.count)).join('\n')
        if(stats.activity.length>40)body+='\n• '+(stats.activity.length-40)+' juegos más'
        body+='\n_Solicitudes registradas desde esta versión; no equivalen a partidas ganadas._'
    }else body+='\n\n🎮 Actividad de comandos: aún sin registros nuevos.'
    return body
}
function gameSummary(stats){
    if(!stats)return 'Consultá desde un grupo'
    if(!stats.rows.length)return stats.requests?'Actividad registrada · sin resultados competitivos':'Sin actividad en este grupo'
    return formatGameNumber(stats.points)+' pts · '+formatGameNumber(stats.wins)+' aciertos · '+formatGameNumber(stats.challenges)+' retos'
}

// OBSERVADOR DE ACTIVIDAD: mensajes reales, sin modificar handler.js.
// No almacena textos, menciones, resultados aleatorios ni respuestas.
if(!runtime.gameSeen)runtime.gameSeen=new LRUCache({max:20000,ttl:30*60000})
const GAME_LISTENER=Symbol.for('whatsapp-bot.perfil.gameActivity.v1')
function matchPrefix(prefix,text){
    for(const p of (Array.isArray(prefix)?prefix:[prefix])){
        if(typeof p==='string'&&p&&text.startsWith(p))return p
        if(p instanceof RegExp){
            const found=new RegExp(p.source,p.flags.replace(/[gy]/g,'')).exec(text)
            if(found?.index===0&&found[0])return found[0]
        }
    }
    return null
}
function matchesGameCommand(pattern,command){
    return (Array.isArray(pattern)?pattern:[pattern]).some(p=>
        typeof p==='string'?p.toLowerCase()===command:
            p instanceof RegExp?new RegExp(p.source,p.flags.replace(/[gy]/g,'')).test(command):false)
}
function classifyGame(conn,text){
    if(typeof text!=='string'||!text||text.length>4096)return null
    const common=matchPrefix(conn?.prefix??global.prefix??'.',text)
    if(!common)return null
    const first=text.slice(common.length).trim().match(/^([\p{L}\p{N}_-]{1,40})(?:\s+([\s\S]*))?$/u)
    if(!first)return null
    const command=first[1].toLowerCase(),args=(first[2]||'').trim()
    if(/^(?:menu|help|admin|clear|reset|ban(?:user)?$|unban|kick|juegos$|mj$)/i.test(command)||
        ['sortear','sorteo','rifar','ultimosorteo','ruletaban'].includes(command)||GAME_READ_ONLY.test(args))return null
    for(const [file,plugin] of Object.entries(global.plugins||{})){
        if(typeof plugin!=='function'||plugin.disabled||!plugin.command||
            plugin.owner||plugin.rowner||plugin.admin||plugin.botAdmin||plugin.mods||
            !matchesGameCommand(plugin.command,command))continue
        const tags=Array.isArray(plugin.tags)?plugin.tags:[]
        if(!tags.some(t=>GAME_TAGS.has(String(t).toLowerCase()))&&
            !(GAME_COMMANDS.has(command)&&tags.includes('fun')))continue
        if(plugin.customPrefix&&!matchPrefix(plugin.customPrefix,text))continue
        const game=GAME_COMMANDS.get(command)
        if(game)return game
        const slug=path.basename(file,'.js').toLowerCase().replace(/^_+/,'')
            .replace(/^(?:juegos?|games?)[-_]/,'').replace(/[^a-z0-9_-]/g,'').slice(0,55)
        return slug?'extra-'+slug:null
    }
    return null
}
function trackGameMessage(conn,raw){
    const k=raw?.key,data=global.db?.data
    if(!k||k.fromMe||typeof k.remoteJid!=='string'||!/^\d+(?:-\d+)?@g\.us$/.test(k.remoteJid)||
        typeof k.id!=='string'||!k.id||k.id.length>120||!data)return
    const chat=data.chats?.[k.remoteJid]
    if(!chat?.games||chat.juegos===false||chat.isBanned||chat.modoadmin)return
    const stamp=Number(raw.messageTimestamp)
    if(!Number.isFinite(stamp)||stamp<=0||Math.abs(Date.now()-stamp*1000)>300000)return
    let node=raw.message
    for(let i=0;i<4&&node?.ephemeralMessage?.message;i++)node=node.ephemeralMessage.message
    const text=node?.conversation||node?.extendedTextMessage?.text
    const game=classifyGame(conn,text)
    if(!game)return
    const sender=normalizeJid(k.participant,conn)
    if(!sender)return
    const alt=normalizeJid(k.participantAlt,conn)
    if(alt&&!compatibleIds([sender,alt]))return
    const refs=[sender,alt].filter(Boolean)
    const userRows=refs.map(j=>data.users?.[j]).filter(Boolean)
    if(userRows.some(u=>u.banned||u.muto||Number(u.antispam)>2))return
    const messageKey=k.remoteJid+'|'+k.id
    if(runtime.gameSeen.has(messageKey))return
    // Alias alternativo explícito del mismo sobre, nunca por dígitos.
    const id=refs.find(j=>j.endsWith('@s.whatsapp.net'))||sender
    if(!plainGame(data[GAME_ACTIVITY_KEY]))data[GAME_ACTIVITY_KEY]={}
    const root=data[GAME_ACTIVITY_KEY]
    if(!plainGame(root[k.remoteJid]))root[k.remoteJid]={}
    const group=root[k.remoteJid]
    if(!plainGame(group[id]))group[id]={}
    const row=group[id]
    if(!own(row,game)&&Object.keys(row).length>=100)return
    row[game]=plusCount(gameCount(row[game]),1)
    runtime.gameSeen.set(messageKey,true)
}
function installGameObserver(conn){
    if(!conn?.ev?.on)return
    const previous=globalThis[GAME_LISTENER]
    if(previous?.conn===conn&&previous?.handler===handler)return
    if(previous){
        const ev=previous.conn?.ev
        if(typeof ev?.off==='function')ev.off('messages.upsert',previous.listener)
        else ev?.removeListener?.('messages.upsert',previous.listener)
    }
    const listener=update=>{
        if(update?.type!=='notify'||!Array.isArray(update.messages))return
        if(globalThis[GAME_LISTENER]?.listener!==listener)return
        try{
            if(global.plugins&&typeof global.plugins==='object'){
                const active=Object.values(global.plugins).includes(handler)
                if(active)state.seen=true
                else if(state.seen){
                    if(typeof conn.ev.off==='function')conn.ev.off('messages.upsert',listener)
                    else conn.ev.removeListener?.('messages.upsert',listener)
                    if(globalThis[GAME_LISTENER]?.listener===listener)delete globalThis[GAME_LISTENER]
                    return
                }
            }
            for(const raw of update.messages)trackGameMessage(conn,raw)
        }catch(e){logError('actividad de juegos',e)}
    }
    const state={conn,handler,listener,seen:false}
    globalThis[GAME_LISTENER]=state
    conn.ev.on('messages.upsert',listener)
}


// ============================================================
// 🎨 CARGAR CANVAS
// ============================================================

let canvasPromise

function canvasLib() {

    if (!canvasPromise) {

        canvasPromise = import('@napi-rs/canvas')
            .then(lib => { registerFonts(lib); return lib })
            .catch(error => { logError('canvas', error); canvasPromise = null; return null })
    }

    return canvasPromise
}

// ============================================================
// 🖼️ DESCARGA SEGURA DE FOTOS
// ============================================================

function allowedPhoto(value) {

    try {

        const u = new URL(value)

        return (

            u.protocol === 'https:' &&

            !u.username &&
            !u.password &&
            !u.port &&

            [
                'whatsapp.net',
                'whatsapp.com',
                'fbcdn.net'
            ].some(domain =>

                u.hostname === domain ||
                u.hostname.endsWith('.' + domain)
            )
        )

    } catch {
        return false
    }
}

async function downloadPhoto(url, ms) {

    if (!allowedPhoto(url) || ms <= 0) {

        return null
    }

    const response = await fetch(url, {

        redirect: 'error',

        signal: AbortSignal.timeout(ms)
    })

    if (
        !response.ok ||
        !response.body ||
        Number(
            response.headers.get('content-length')
        ) > CONFIG.maxPhoto
    ) {

        if (response.body) {

            await response.body.cancel()
                .catch(() => {})
        }

        return null
    }

    const reader = response.body.getReader()

    const chunks = []

    let total = 0

    try {

        while (true) {

            const { done, value } = await reader.read()

            if (done) break

            total += value.byteLength

            if (total > CONFIG.maxPhoto) {

                return null
            }

            chunks.push(Buffer.from(value))
        }

        return total
            ? Buffer.concat(chunks, total)
            : null

    } finally {

        await reader.cancel()
            .catch(() => {})

        reader.releaseLock()
    }
}

if (!runtime.photoBackoff) runtime.photoBackoff = new WeakMap()
async function photoOf(conn, id, lib) {
    const root = Object.getPrototypeOf(conn) || conn
    if ((runtime.photoBackoff.get(root)||0)>Date.now()) return null

    if (typeof conn.profilePictureUrl !== 'function') {
        return null
    }

    const deadline =
        Date.now() + CONFIG.photoBudget

    for (const jid of aliases(id, conn).slice(0, 3)) {

        try {

            if (Date.now() >= deadline) break

            const url = await timed(

                async () => {
                    try { return await conn.profilePictureUrl(jid, 'image') }
                    catch (e) {
                        if (Number(e?.output?.statusCode||e?.statusCode||e?.status)===429 || /429|rate[-_ ]?overlimit|too many requests/i.test(String(e?.message||''))) {
                            runtime.photoBackoff.set(root,Date.now()+120000)
                        }
                        return null
                    }
                },

                Math.min(
                    3500,
                    deadline - Date.now()
                )
            )

            if ((runtime.photoBackoff.get(root)||0)>Date.now()) break
            const buf = await downloadPhoto(

                url,

                Math.min(
                    4000,
                    deadline - Date.now()
                )
            )

            if (!buf) continue

            const { fileTypeFromBuffer } = await import('file-type')
            const detected = await fileTypeFromBuffer(buf)
            if (!detected || !['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(detected.mime)) continue

            const sharp =
                (await import('sharp')).default

            const png = await sharp(buf, {

                limitInputPixels: 16000000

            })
                .rotate()
                .resize(384, 384, {
                    fit: 'cover'
                })
                .png()
                .toBuffer()

            const image = await lib.loadImage(png)

            if (image && image.width && image.height) {

                return image
            }

        } catch {}
    }

    return null
}

// ============================================================
// 🖌️ HERRAMIENTAS CANVAS
// ============================================================

function round(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(x + w, y, x + w, y + h, r)

    ctx.arcTo(x + w, y + h, x, y + h, r)

    ctx.arcTo(x, y + h, x, y, r)

    ctx.arcTo(x, y, x + w, y, r)

    ctx.closePath()
}

function circle(ctx, x, y, r, color) {

    ctx.beginPath()

    ctx.arc(x, y, r, 0, Math.PI * 2)

    ctx.fillStyle = color

    ctx.fill()
}

function poly(ctx, pts, color) {

    ctx.beginPath()

    pts.forEach(([x, y], i) => {

        if (i) {

            ctx.lineTo(x, y)

        } else {

            ctx.moveTo(x, y)
        }
    })

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()
}

// ============================================================
// 🔤 TEXTOS ADAPTATIVOS
// ============================================================

let fontsRegistered = false
let emojiFont = false
function registerFonts(lib) {
    if (fontsRegistered) return
    const dirs = [...new Set([fileURLToPath(new URL('../fonts/', import.meta.url)), path.resolve('fonts')])]
    const register = (file, alias) => {
        try { return !!(fs.existsSync(file) && lib.GlobalFonts?.registerFromPath(file, alias)) }
        catch { return false }
    }
    const faces = [
        ['400','Perfil Roboto',['Roboto-Regular.ttf','Roboto_400Regular.ttf','Roboto.ttf']],
        ['700','Perfil Roboto Bold',['Roboto-Bold.ttf','Roboto_700Bold.ttf','Roboto-Black.ttf','Roboto_900Black.ttf']]
    ]
    const status = {}
    for (const [weight, alias, names] of faces) {
        let ok = dirs.some(dir => names.some(file => register(path.join(dir,file),alias)))
        if (!ok) {
            try { ok = register(require.resolve('@fontsource/roboto/files/roboto-latin-'+weight+'-normal.woff2'),alias) }
            catch {}
        }
        if (!ok) {
            const system = weight==='400' ? 'DejaVuSans.ttf' : 'DejaVuSans-Bold.ttf'
            ok = register('/usr/share/fonts/truetype/dejavu/'+system,alias)
            const libFile = weight==='400'?'LiberationSans-Regular.ttf':'LiberationSans-Bold.ttf'
            if (!ok) ok = register('/usr/share/fonts/truetype/liberation2/'+libFile,alias)
        }
        status[weight]=ok
    }
    if(!status['400']&&!status['700']) throw new Error('No hay una fuente de texto disponible para la tarjeta')
    for(const file of [
        ...dirs.flatMap(dir=>['NotoColorEmoji9.ttf','notocoloremoji9.ttf','NotoColorEmoji.ttf','NotoColorEmoji-Regular.ttf'].map(f=>path.join(dir,f))),
        'NotoColorEmoji.ttf','NotoColorEmoji9.ttf','notocoloremoji9.ttf',
        'src/fonts/NotoColorEmoji.ttf','src/NotoColorEmoji.ttf','lib/NotoColorEmoji.ttf',
        '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
        '/usr/share/fonts/noto/NotoColorEmoji.ttf',
        '/usr/local/share/fonts/NotoColorEmoji.ttf'
    ]) {
        if(register(path.resolve(file),'Perfil Emoji')){emojiFont=true;break}
    }
    if(!emojiFont) {
        try { emojiFont=/Noto Color Emoji|Segoe UI Emoji|Apple Color Emoji/i.test(String(lib.GlobalFonts?.families||'')) }
        catch {}
    }
    fontsRegistered=true
    logger.info({texto:status['400']||status['700'],emoji:emojiFont},'Fuentes de perfil preparadas')
}
function canvasText(value) {
    const text = clean(value)
    return emojiFont ? text : text.replace(emojiRegex(), '').trim()
}
const fontStack = '"Perfil Roboto", "Perfil Roboto Bold", sans-serif'
const boldFontStack = '"Perfil Roboto Bold", "Perfil Roboto", sans-serif'
function emojiRuns(ctx, text, size, bold = false) {
    const textFont = `${size}px ${bold ? boldFontStack : fontStack}`
    const emojiFace = `${size}px "Perfil Emoji", "Noto Color Emoji"`
    const runs = []
    for (const part of chars(text)) {
        const font = emojiFont && emojiRegex().test(part) ? emojiFace : textFont
        const last = runs.at(-1)
        if (last?.font === font) last.text += part
        else runs.push({ font, text: part })
    }
    for (const run of runs) {
        ctx.font = run.font
        run.width = ctx.measureText(run.text).width
    }
    return runs
}
function measureMixed(ctx, text, size, bold = false) {
    return emojiRuns(ctx, text, size, bold).reduce((sum, run) => sum + run.width, 0)
}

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

function txt(
    ctx,
    value,
    x,
    y,
    size,
    color = '#F4F6FC',
    bold = false,
    max = 900,
    align = 'left'
) {

    ctx.font =
        `${size}px ${bold ? boldFontStack : fontStack}`

    ctx.fillStyle = color

    ctx.textAlign = align

    ctx.textBaseline = 'middle'

    const parts = chars(canvasText(value))

    let s = parts.join('')

    while (
        parts.length &&
        measureMixed(ctx, s, size, bold) > max
    ) {

        parts.pop()

        s = parts.join('') + '…'
    }

    const runs = emojiRuns(ctx, s, size, bold)
    const width = runs.reduce((sum, run) => sum + run.width, 0)
    let left = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x
    ctx.textAlign = 'left'
    for (const run of runs) {
        ctx.font = run.font
        ctx.fillText(run.text, left, y)
        left += run.width
    }
}

function wrap(ctx, value, width, maxLines, size) {

    ctx.font = `${size}px ${fontStack}`

    const lines = []

    let line = ''

    for (const c of chars(canvasText(value))) {

        if (
            line &&
            measureMixed(ctx, line + c, size) > width
        ) {

            lines.push(line.trim())

            line = c

        } else {

            line += c
        }
    }

    if (line) lines.push(line.trim())

    if (lines.length > maxLines) {

        lines.length = maxLines

        lines[maxLines - 1] += '…'
    }

    return lines
}

// ============================================================
// 👑 TEMAS AUTOMÁTICOS
// ============================================================

function roleKey(role) {
    if (role.includes('Owner del bot')) return 'owner'
    if (role.includes('Administrador') || role.includes('Creador')) return 'admin'
    return 'user'
}

function themeFor(role) {
    return THEMES[roleKey(role)]
}

// ============================================================
// 🤖 GENERADOR DE AVATARES
// ============================================================

function drawAvatar(
    ctx,
    x,
    y,
    size,
    role,
    name,
    photo
) {

    const [label, dark, mid, accent] = themeFor(role)
    const style = roleKey(role) === 'owner' ? 'robot'
        : roleKey(role) === 'admin' ? 'panda' : 'iniciales'

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(size / 100, size / 100)

    ctx.beginPath()

    ctx.arc(50, 50, 50, 0, Math.PI * 2)

    ctx.clip()

    const bg = ctx.createLinearGradient(
        0, 0, 100, 100
    )

    bg.addColorStop(0, dark)
    bg.addColorStop(1, mid)

    ctx.fillStyle = bg

    ctx.fillRect(0, 0, 100, 100)

    let drawn = false

    // Intentar utilizar la foto real.

    if (photo) {

        try {

            const side = Math.min(
                photo.width,
                photo.height
            )

            ctx.drawImage(
                photo,
                (photo.width - side) / 2,
                (photo.height - side) / 2,
                side,
                side,
                0,
                0,
                100,
                100
            )

            drawn = true

        } catch {}
    }

    // Generar avatar alternativo.

    if (!drawn) {

        // 🤖 ROBOT

        if (style === 'robot') {

            poly(ctx, [
                [47, 17],
                [53, 17],
                [53, 34],
                [47, 34]
            ], accent)

            circle(ctx, 50, 17, 5, accent)

            round(ctx, 21, 31, 58, 49, 13)

            ctx.fillStyle = accent

            ctx.fill()

            round(ctx, 28, 40, 44, 23, 8)

            ctx.fillStyle = dark

            ctx.fill()

            circle(ctx, 39, 51, 5, '#FFFFFF')

            circle(ctx, 61, 51, 5, '#FFFFFF')

            round(ctx, 39, 69, 22, 4, 2)

            ctx.fillStyle = dark

            ctx.fill()

        // 🐱 GATO

        } else if (style === 'gato') {

            poly(ctx, [
                [22, 48],
                [20, 19],
                [43, 34],
                [57, 34],
                [80, 19],
                [78, 48]
            ], accent)

            circle(ctx, 50, 55, 30, accent)

            circle(ctx, 39, 51, 4, dark)

            circle(ctx, 61, 51, 4, dark)

            poly(ctx, [
                [44, 62],
                [56, 62],
                [50, 69]
            ], dark)

        // 🐼 PANDA

        } else if (style === 'panda') {

            circle(ctx, 25, 28, 14, '#161A22')

            circle(ctx, 75, 28, 14, '#161A22')

            circle(ctx, 50, 54, 33, '#FFFFFF')

            circle(ctx, 36, 51, 11, '#161A22')

            circle(ctx, 64, 51, 11, '#161A22')

            circle(ctx, 38, 48, 3, '#FFFFFF')

            circle(ctx, 62, 48, 3, '#FFFFFF')

            circle(ctx, 50, 67, 5, '#161A22')

        // 👑 REAL

        } else if (style === 'real') {

            circle(ctx, 50, 52, 19, accent)

            round(ctx, 23, 73, 54, 40, 20)

            ctx.fillStyle = accent

            ctx.fill()

            poly(ctx, [
                [27, 21],
                [37, 29],
                [50, 16],
                [63, 29],
                [73, 21],
                [66, 39],
                [34, 39]
            ], '#FFE49B')

        // 🔤 INICIALES

        } else {

            const initials = clean(name, 50)
                .split(' ')
                .slice(0, 2)
                .map(v => chars(v)[0] || '')
                .join('')
                .toUpperCase() || 'U'

            txt(
                ctx,
                initials,
                50,
                52,
                38,
                accent,
                true,
                80,
                'center'
            )
        }
    }

    ctx.restore()
}

// ============================================================
// 🎨 TARJETA PREMIUM — 1000 × 1480
// ============================================================

async function renderCard(lib, v, photo) {

    const W = 1000
    const H = 1480

    const canvas = lib.createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const [
        theme,
        dark,
        mid,
        accent
    ] = themeFor(v.role)

    // Fondo.

    const bg = ctx.createLinearGradient(
        0, 0, W, H
    )

    bg.addColorStop(0, dark)
    bg.addColorStop(0.55, mid)
    bg.addColorStop(1, '#090D15')

    ctx.fillStyle = bg

    ctx.fillRect(0, 0, W, H)

    // Partículas.

    for (let i = 0; i < 110; i++) {

        ctx.globalAlpha =
            0.14 + (i % 4) * 0.035

        circle(
            ctx,
            25 + (i * 137) % 950,
            25 + (i * 211) % 1430,
            i % 4 === 0 ? 2.5 : 1.1,
            accent
        )
    }

    ctx.globalAlpha = 1

    // Marco exterior.

    round(ctx, 22, 22, 956, 1436, 38)

    ctx.strokeStyle = accent

    ctx.lineWidth = 2

    ctx.stroke()

    // Paneles internos.

    const panel = (x, y, w, h) => {

        round(ctx, x, y, w, h, 22)

        ctx.fillStyle = '#FFFFFF0C'

        ctx.fill()

        ctx.strokeStyle = '#FFFFFF22'

        ctx.lineWidth = 1.5

        ctx.stroke()
    }

    // Encabezado.

    txt(
        ctx,
        'W H A T S A P P - B O T',
        500, 60, 25,
        accent, true, 880, 'center'
    )

    txt(
        ctx,
        'PERFIL ULTRA / V4.0',
        500, 99, 19,
        '#D4DCE8', false, 880, 'center'
    )

    // Foto o avatar.

    circle(ctx, 500, 230, 105, accent)

    circle(ctx, 500, 230, 99, dark)

    drawAvatar(
        ctx,
        405,
        135,
        190,
        v.role,
        v.name,
        photo
    )

    // Nombre.

    txt(
        ctx,
        v.name,
        500, 361, 51,
        '#FFFFFF', true, 880, 'center'
    )

    // Rol.

    round(ctx, 295, 397, 410, 52, 26)

    ctx.fillStyle = accent

    ctx.fill()

    txt(
        ctx,
        v.role.replace(/^[^\p{L}]+/u, ''),
        500, 423, 24,
        dark, true, 390, 'center'
    )

    // Biografía.

    panel(52, 475, 896, 175)

    txt(
        ctx,
        'BIOGRAFÍA',
        78, 510, 22,
        accent, true
    )

    const bio = wrap(ctx, v.bio, 840, 3, 30)

    bio.forEach((line, i) => {

        txt(
            ctx,
            line,
            78, 552 + i * 31, 30,
            '#FFFFFF', false, 840
        )
    })

    // Datos personales.
    // Estos valores ya respetan la privacidad.

    const fields = [
        ['EDAD', v.age],
        ['SIGNO', v.sign],
        ['CUMPLEAÑOS', v.birthday],
        ['GÉNERO', v.gender]
    ]

    fields.forEach(([label, value], i) => {

        const x = 52 + (i % 2) * 455

        const y =
            675 + Math.floor(i / 2) * 112

        panel(x, y, 441, 100)

        txt(
            ctx,
            label,
            x + 22, y + 26, 18,
            accent, true
        )

        txt(
            ctx,
            value,
            x + 22, y + 66, 28,
            '#FFFFFF', true, 395
        )
    })

    // Relación.

    panel(52, 910, 441, 178)

    txt(
        ctx,
        'RELACIÓN',
        76, 940, 21,
        '#FFA5C9', true
    )

    txt(
        ctx,
        v.relationTitle,
        76, 979, 28,
        '#FFFFFF', true, 390
    )

    txt(
        ctx,
        v.relationDetail,
        76, 1020, 24,
        '#E0DDE6', false, 390
    )

    if (v.relationRank) txt(ctx, v.relationRank, 76, 1054, 22,
        '#FFA5C9', true, 390)

    // Hermandad.

    panel(507, 910, 441, 178)

    txt(
        ctx,
        'HERMANDAD',
        531, 940, 21,
        '#9DC9FF', true
    )

    txt(
        ctx,
        v.brotherTitle,
        531, 979, 28,
        '#FFFFFF', true, 390
    )

    txt(
        ctx,
        v.brotherDetail,
        531, 1020, 24,
        '#E0DDE6', false, 390
    )

    if (v.brotherRank) txt(ctx, v.brotherRank, 531, 1054, 22,
        '#9DC9FF', true, 390)

    // Insignias.

    panel(52, 1111, 896, 120)

    txt(
        ctx,
        'INSIGNIAS',
        78, 1140, 21,
        accent, true
    )

    txt(
        ctx,
        v.badgeText,
        78, 1186, 28,
        '#FFFFFF', true, 840
    )

    // Estadísticas.

    panel(52, 1253, 896, 120)

    txt(
        ctx,
        'JUEGOS · ESTE GRUPO',
        78, 1277, 19,
        accent, true
    )

    txt(
        ctx,
        v.gameText,
        78, 1312, 27,
        '#FFFFFF', true, 840
    )
    if (v.gameSecondary) txt(ctx, v.gameSecondary, 78, 1352, 21,
        '#E1E7E5', false, 840)

    // Registro.

    txt(
        ctx,
        v.registered,
        500, 1400, 20,
        '#D1D5E0', false, 880, 'center'
    )

    // Pie de tarjeta.

    txt(
        ctx,
        theme + ' • ' +
        (
            photo
                ? 'Foto de perfil'
                : 'Avatar generado'
        ),
        500, 1430, 18,
        accent, false, 880, 'center'
    )

    return typeof canvas.encode === 'function' ? await canvas.encode('png') : canvas.toBuffer('image/png')
}

// ============================================================
// 📤 RESPUESTAS Y MENCIONES
// ============================================================

function visibleMentions(conn, text, mentions = []) {
    return [...new Set(mentions.map(id => mentionId(id, conn))
        .filter(id => id && new RegExp('@' + id.split('@')[0] + '(?!\\d)').test(text)))]
}

async function replyMention(conn, m, text, mentions = []) {
    return conn.sendMessage(m.chat, {
        text,
        mentions: visibleMentions(conn, text, mentions)
    }, { quoted: m })
}

// ============================================================
// 📋 MENÚ DE PERFIL
// ============================================================

function menuPerfil(p) {
    return `╭━━〔 👤 *PERFIL ULTRA* 〕━━╮

📌 *Tu perfil*
• ${p}perfil [@usuario]
• ${p}setbr DD/MM/AAAA
• ${p}bio <texto>
• ${p}genero <texto>
• ${p}privacidad

🏅 *Consultar*
• ${p}insignias [@usuario]
• ${p}logros [@usuario]

👑 *Owners*
• ${p}otorgar <insignia> @usuario
• ${p}quitar <número> @usuario
• ${p}clearinsignias confirmar

🎨 La tarjeta se adapta automáticamente:
🟢 Usuario · 🔵 Administrador · 🟡 Owner del bot

🔐 Privacidad: ${p}privacidad ocultar foto
📄 Solo texto: ${p}perfil texto

╰━━━━━━━━━━━━━━━━━━╯`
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

        installGameObserver(raw)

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

        conn = await identityContext(raw, m, extra)
        const perfiles = conn.socialData.get(PERFIL_FILE)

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

        const senderKey = profileKey(
            perfiles,
            sender,
            conn
        )

        const targetKey = profileKey(
            perfiles,
            target,
            conn
        )

        // ====================================================
        // 🔐 PRIVACIDAD
        // ====================================================

        if (cmd === 'privacidad') {
            const profile = perfiles[senderKey] || {}
            const option = text.toLowerCase().normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '').trim()
            const current = effectivePrivacy(
                perfiles,
                sender,
                conn
            )

            const [action, field] = option.split(/\s+/)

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
                        current[k] === true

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
${p}privacidad ocultar foto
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

            await saveJSON(PERFIL_FILE, perfiles)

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
                conn,
                privacyKeys(perfiles, target, conn).ids
            )

            const fresh = await socialIndex()
            conn.socialExpand = fresh.expand
            if (effectivePrivacy(fresh.data.get(PERFIL_FILE), target, conn).juegos) {
                return await replyMention(conn, m, '🔐 Las estadísticas de este usuario son privadas.')
            }
            const detail = gameDetail(stats)
            return await replyMention(
                conn,
                m,
                `╭─〔 🏆 *LOGROS* 〕
│ 👤 ${tag(mentionId(target, conn))}
╰───────────────

🎮 *En este grupo*
⭐ Puntos: ${formatGameNumber(stats.points)}
🎯 Aciertos: ${formatGameNumber(stats.wins)}
🎭 Desafíos: ${formatGameNumber(stats.challenges)}
🔥 Mejor racha: ${formatGameNumber(stats.streak)}
📩 Solicitudes de juego: ${formatGameNumber(stats.requests)}

${detail}`,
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
            rememberProfileAliases(perfiles, senderKey, sender, conn)

            await saveJSON(PERFIL_FILE, perfiles)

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
            rememberProfileAliases(perfiles, senderKey, sender, conn)

            await saveJSON(PERFIL_FILE, perfiles)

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
            rememberProfileAliases(perfiles, senderKey, sender, conn)

            await saveJSON(PERFIL_FILE, perfiles)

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
            cmd === 'clearinsignias'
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

            await saveJSON(PERFIL_FILE, perfiles)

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

            const id = profileKey(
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
                rememberProfileAliases(perfiles, id, selected, conn)

                await saveJSON(PERFIL_FILE, perfiles)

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
            rememberProfileAliases(perfiles, id, selected, conn)

            await saveJSON(PERFIL_FILE, perfiles)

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
            cmd === 'insignias'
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

            const fresh = await socialIndex()
            conn.socialExpand = fresh.expand
            if (effectivePrivacy(fresh.data.get(PERFIL_FILE), target, conn).insignias) {
                return await replyMention(conn, m, '🔐 Las insignias de este usuario son privadas.')
            }
            const list = badgesOf(fresh.data.get(PERFIL_FILE)[profileKey(fresh.data.get(PERFIL_FILE), target, conn)])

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

            let verifiedPartner = null
            let partnerHidden = false
            let checkedBrothers = []
            const hidePair = () => hidden('relaciones') || partnerHidden
            const privacyChanged = async () => {
                // Verificar privacidad y alias frescos justo antes de publicar.
                const fresh = await socialIndex()
                conn.socialExpand = fresh.expand
                const current = fresh.data.get(PERFIL_FILE)
                return Boolean(
                    (verifiedPartner && effectivePrivacy(current, verifiedPartner, conn).relaciones !== partnerHidden) ||
                    checkedBrothers.some(b => effectivePrivacy(current, b.jid, conn).relaciones) ||
                    !privacyStillCurrent(target, conn, privacySnapshot, current)
                )
            }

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

                : readRelationship(PAREJAS_FILE,
                    data => getPartner(data, privacyKeys(perfiles, target, conn).ids, conn),
                    { unavailable: true }, conn)

            verifiedPartner = parejaInfo?.parejaJid || null
            if (verifiedPartner) partnerHidden = effectivePrivacy(perfiles, verifiedPartner, conn).relaciones
            const pareja = hidePair() ? null : verifiedPartner

            // ================================================
            // 🤝 HERMANOS
            // ================================================

            const brotherStats = hidden('relaciones')
                ? null
                : readRelationship(HERMANOS_FILE,
                    data => getBrotherStats(data, privacyKeys(perfiles, target, conn).ids, conn,
                        (ids, visible) => ids.some(id => effectivePrivacy(perfiles, id, conn).relaciones) ||
                            effectivePrivacy(perfiles, visible, conn).relaciones),
                    { brothers: [], nivel: null, interacciones: null, fecha: null, unavailable: true }, conn)

            const brothers = brotherStats?.brothers || []
            checkedBrothers = brothers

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

            const relationTitle = hidePair()

                ? '🔒 Privada'

                : parejaInfo?.unavailable ? 'No disponible'
                : parejaInfo?.conflict ? 'Relación sin verificar'
                : pareja

                    ? relationshipStatus(parejaInfo.estado)

                    : 'Soltero/a'

            let relation = relationTitle

            if (pareja) {

                relation +=

                    '\n💞 Pareja: ' +

                    tag(mentionId(pareja, conn)) +

                    '\n📅 Desde: ' +

                    formatDate(brotherDate(parejaInfo.relacionFecha)) +

                    '\n🕒 Tiempo: ' +

                    (brotherDate(parejaInfo.relacionFecha) !== null
                        ? daysSince(brotherDate(parejaInfo.relacionFecha)) + ' días'
                        : 'No registrado') +

                    '\n💖 Amor: ' +

                    (brotherCounter(parejaInfo.amor) === null
                        ? 'No registrado'
                        : brotherCounter(parejaInfo.amor) + ' puntos')

                const nivelAmor = loveRank(parejaInfo.amor)
                if (nivelAmor) relation += '\n🏅 Rango: ' + nivelAmor
                if (parejaInfo.interaccionesPareja !== null) {
                    relation += '\n💬 Interacciones compartidas: ' + parejaInfo.interaccionesPareja
                }
                if (brotherCounter(parejaInfo.interaccionesPersonales) !== null) {
                    relation += '\n• Detalles iniciados: ' + brotherCounter(parejaInfo.interaccionesPersonales)
                }
                if (parejaInfo.rachaPareja !== null) relation += '\n🔥 Racha: ' + parejaInfo.rachaPareja + ' días'
                if (parejaInfo.mejorRachaPareja !== null) relation += '\n🏆 Récord: ' + parejaInfo.mejorRachaPareja + ' días'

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
                : brotherText(brotherStats, conn)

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

                : brotherSummaryLabel(brotherStats)

            // ================================================
            // 🎮 ESTADÍSTICAS
            // ================================================

            const stats =
                hidden('juegos') || !m.isGroup

                    ? null

                    : gameStats(
                        m.chat,
                        target,
                        conn,
                        privacyKeys(perfiles, target, conn).ids
                    )

            const gameText = hidden('juegos') ? '🔒 Privadas' : gameSummary(stats)
            const gameSecondary = hidden('juegos') || !stats ? '' :
                'Récord: '+formatGameNumber(stats.streak)+' · Solicitudes: '+formatGameNumber(stats.requests)
            const gameBody = gameText + (gameSecondary ? '\n'+gameSecondary : '') +
                (stats && !hidden('juegos') ? '\n📊 '+p+'logros — detalle por juego' : '')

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

            const body = `╭━━〔 👤 *PERFIL ULTRA* 〕━━╮
┃ ${clean(name, 60)}
┃ ${tag(targetMention)}
┃ ${role}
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

${gameBody}

━━━━━━━━━━━━━━━━━━

_📚 ${p}menuperfil · ${p}logros_`

            // Tarjeta original, con diseño automático según el rol.
            // Todos los campos provienen del mismo snapshot de privacidad.
            if (!/^texto(?:\s|$)/i.test(text)) {
                const lib = await canvasLib()
                if (lib) {
                    try {
                        const photo = hidden('foto') ? null : await photoOf(conn, target, lib)
                        const view = {
                            name, role, bio,
                            age: ageText,
                            sign,
                            birthday: birthdayText,
                            gender,
                            relationTitle,
                            relationDetail: hidePair()
                                ? 'Información oculta'
                                : pareja ? brotherDate(parejaInfo.relacionFecha) !== null
                                    ? daysSince(brotherDate(parejaInfo.relacionFecha)) + ' días' +
                                        (parejaInfo.interaccionesPareja !== null ? ' · ' + parejaInfo.interaccionesPareja + ' inter.' : '')
                                    : (parejaInfo.interaccionesPareja !== null ? parejaInfo.interaccionesPareja + ' interacciones' : 'Fecha no registrada')
                                : parejaInfo?.conflict || parejaInfo?.unavailable ? 'Datos no confirmados'
                                    : 'Sin pareja registrada',
                            relationRank: hidePair() || !pareja ? '' :
                                loveRank(parejaInfo.amor).replace(/^\S+\s+/, ''),
                            brotherTitle: hidden('relaciones') ? 'Privados' : brotherSummaryLabel(brotherStats) + (brotherStats.conflict || brotherStats.unavailable ? '' : ' hermanos'),
                            brotherDetail: hidden('relaciones') ? 'Información oculta'
                                : brotherCardDetail(brotherStats),
                            brotherRank: hidden('relaciones') ? '' : brotherCardRank(brotherStats),
                            badgeText: hidden('insignias') ? 'Privadas'
                                : list.length ? list.length + ' • ' + list.slice(0, 2).join(' / ') : 'Sin insignias',
                            gameText,
                            gameSecondary,
                            registered
                        }
                        const image = await renderCard(lib, view, photo)
                        const caption = body.length <= 3000 ? body :
                            '👤 *PERFIL ULTRA*\n' + tag(targetMention) + '\n' + role +
                            '\n\n' + p + 'perfil texto para ver todos los detalles.'
                        if (await privacyChanged()) return await retryPrivacy()
                        return await conn.sendMessage(m.chat, {
                            image,
                            caption,
                            mentions: visibleMentions(conn, caption, mentions)
                        }, { quoted: m })
                    } catch (error) {
                        logError('tarjeta', error)
                    }
                }
            }

            // Fallback de texto cuando Canvas o la tarjeta no están disponibles.
            if (await privacyChanged()) {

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

        logError(cmd, error)

        try {

            return await replyMention(
                conn,
                m,
                `❌ Error al ejecutar *${p}${cmd}*.

Probá nuevamente en un ratito.`
            )

        } catch (sendError) {

            logError('respuesta', sendError)
        }

    }
}

const handler = async (m, extra = {}) => {
    const command = String(extra.command || '').replace(/^[.!#/]/, '').trim().toLowerCase()

    if (MUTATIONS.has(command)) {
        if (runtime.pendingWrites >= CONFIG.maxQueued) {
            return replyMention(extra.conn, m, '⏳ Hay muchas operaciones pendientes. Probá en unos segundos.')
        }
        runtime.pendingWrites++
        try {
            return await mutationMutex.runExclusive(() => runHandler(m, extra))
        } finally {
            runtime.pendingWrites--
        }
    }

    if (!['perfil', 'logros', 'insignias'].includes(command)) {
        return runHandler(m, extra)
    }

    const lock = String(m.chat) + '|' + String(m.key?.participant || m.sender)
    if (processing.has(lock)) return
    if (queue.size >= CONFIG.maxQueued) {
        return replyMention(extra.conn, m, '⏳ Hay muchas consultas pendientes. Probá en unos segundos.')
    }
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

handler.before = function (m, extra = {}) {
    installGameObserver(extra.conn || this)
}

handler.help = COMMANDS

handler.tags = [
    'perfil',
    'owner'
]

handler.command = /^(perfil|menuperfil|setbr|bio|genero|privacidad|logros|insignias|otorgar|quitar|clearinsignias)$/i

logger.info('PERFIL ULTRA V4.0 — SOCIAL & GAMING cargado')

if (global.conn?.ev) installGameObserver(global.conn)

export default handler
