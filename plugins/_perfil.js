
// 📂 plugins/_perfil.js
// 🤖 WHATSAPP-BOT
// 👑 PERFIL ULTRA V2 — PREMIUM IDENTITY EDITION

import fs from 'fs'
import path from 'path'
import { createHash, randomUUID } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN GENERAL
// ============================================================

const CONFIG = {
    maxConcurrent: 3,
    photoBudget: 8000,
    maxPhoto: 3 * 1024 * 1024
}

const processing = new Set()

const DIR = './database'

const PERFIL_FILE = path.join(DIR, 'perfiles.json')
const PAREJAS_FILE = path.join(DIR, 'parejas.json')
const HERMANOS_FILE = path.join(DIR, 'hermanos.json')

// ============================================================
// 🎨 TEMAS PREMIUM
// ============================================================

const THEMES = {
    gold: [
        'Royal Gold',
        '#17130E',
        '#302514',
        '#F4CE72'
    ],

    neon: [
        'Cyber Neon',
        '#111229',
        '#26154C',
        '#C4A5FF'
    ],

    ocean: [
        'Ocean',
        '#071B30',
        '#133D58',
        '#70D5FA'
    ],

    love: [
        'Rose',
        '#261122',
        '#4C2139',
        '#FFA5C9'
    ],

    bosque: [
        'Emerald',
        '#0A211B',
        '#164035',
        '#75E5B3'
    ],

    galaxy: [
        'Galaxy',
        '#120E26',
        '#322344',
        '#B8A2F8'
    ],

    hielo: [
        'Ice',
        '#132330',
        '#284353',
        '#D2EAF9'
    ],

    fuego: [
        'Fire',
        '#271712',
        '#4B271B',
        '#FFAD72'
    ]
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
// 📁 CREAR ARCHIVOS
// ============================================================

fs.mkdirSync(DIR, {
    recursive: true
})

for (const file of [
    PERFIL_FILE,
    PAREJAS_FILE,
    HERMANOS_FILE
]) {

    if (!fs.existsSync(file)) {

        fs.writeFileSync(
            file,
            '{}',
            'utf8'
        )
    }
}

// ============================================================
// 💾 BASE DE DATOS SEGURA
// ============================================================

function loadJSON(file) {

    const data = JSON.parse(
        fs.readFileSync(file, 'utf8')
    )

    if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data)
    ) {
        throw new Error(
            'JSON inválido: ' + file
        )
    }

    return data
}

function saveJSON(file, data) {

    // Verificar el archivo original antes de escribir.

    loadJSON(file)

    const temp =
        file + '.' + randomUUID() + '.tmp'

    const backup = temp + '.bak'

    try {

        fs.copyFileSync(file, backup)

        fs.renameSync(
            backup,
            file + '.bak'
        )

        fs.writeFileSync(
            temp,
            JSON.stringify(data, null, 2),
            'utf8'
        )

        fs.renameSync(temp, file)

    } finally {

        for (const f of [temp, backup]) {

            try {
                fs.unlinkSync(f)
            } catch {}
        }
    }
}

function stamp(profile) {

    if (
        !profile.registered &&
        !profile.joinGroup
    ) {
        profile.registered =
            new Date().toISOString()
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

    try {

        if (
            result.includes('@') &&
            conn &&
            typeof conn.decodeJid === 'function'
        ) {

            result =
                conn.decodeJid(result) ||
                result
        }

    } catch {}

    if (result.includes('@')) {

        const parts = result.split('@')

        const user = parts[0].split(':')[0]

        const domain =
            parts[1] === 'c.us'
                ? 's.whatsapp.net'
                : parts[1]

        if (
            !/^\d+$/.test(user) ||
            ![
                'lid',
                's.whatsapp.net'
            ].includes(domain)
        ) {
            return null
        }

        return user + '@' + domain
    }

    if (!/^\+?[\d\s-]+$/.test(result)) {
        return null
    }

    const number = result.replace(/\D/g, '')

    if (!number) return null

    return number + '@s.whatsapp.net'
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

    const normalized =
        normalizeJid(user, conn)

    if (!normalized) return null

    const keys = Object.keys(data)

    const linked = keys.filter(key =>
        sameUser(key, normalized, conn)
    )

    const pn = linked.find(key =>
        normalizeJid(key, conn)
            .endsWith('@s.whatsapp.net')
    )

    if (pn) return pn

    if (linked.length) {
        return linked[0]
    }

    return normalized
}

function tag(user) {

    if (!user) return '@usuario'

    return '@' + String(user)
        .split('@')[0]
        .split(':')[0]
}

function getTarget(m, conn) {

    let mentions = []

    if (Array.isArray(m.mentionedJid)) {

        mentions = m.mentionedJid

    } else if (Array.isArray(m.mentions)) {

        mentions = m.mentions

    } else if (

        m.message &&
        m.message.extendedTextMessage &&
        m.message.extendedTextMessage.contextInfo

    ) {

        mentions =
            m.message.extendedTextMessage
                .contextInfo.mentionedJid || []
    }

    const selected =
        mentions[0] ||
        (m.quoted && m.quoted.sender)

    return normalizeJid(selected, conn)
}

function participantIds(p, conn) {

    return [
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber
    ]

        .map(v => normalizeJid(v, conn))

        .filter(Boolean)
}

// ============================================================
// 🔗 RESOLUCIÓN DE IDENTIDADES
// ============================================================

async function identityContext(raw, m, extra) {

    const conn = Object.create(raw)

    for (const method of [
        'decodeJid',
        'sendMessage',
        'profilePictureUrl',
        'getName'
    ]) {

        if (typeof raw[method] === 'function') {

            Object.defineProperty(
                conn,
                method,
                {
                    value: raw[method].bind(raw)
                }
            )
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

        for (const id of ids) {

            groups.set(id, ids)
        }
    }

    const ids = [
        normalizeJid(m.sender, conn),
        getTarget(m, conn)
    ].filter(Boolean)

    const mapping =
        raw.signalRepository &&
        raw.signalRepository.lidMapping

    const metadataPromise = m.isGroup

        ? extra.groupMetadata &&
          Array.isArray(
              extra.groupMetadata.participants
          )

            ? Promise.resolve(
                extra.groupMetadata
            )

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

            const method =
                id.endsWith('@lid')

                    ? 'getPNForLID'

                    : 'getLIDForPN'

            const alt =
                mapping &&
                typeof mapping[method] === 'function'

                    ? await timed(
                        () => mapping[method](id),
                        1500
                    )

                    : null

            link([id, alt])
        }))
    ])

    for (
        const p of
        metadata && metadata.participants || []
    ) {

        if (p) {

            link(
                participantIds(p, conn)
            )
        }
    }

    conn.profileMetadata = metadata

    Object.defineProperty(
        conn,
        'groupMetadata',
        {
            value: async () =>
                metadata || {
                    participants: []
                }
        }
    )

    return conn
}

function aliases(id, conn) {

    const normalized =
        normalizeJid(id, conn)

    return [

        ...(
            conn.profileAliases.get(normalized) ||
            [normalized]
        )

    ].filter(Boolean)
}

function mentionId(id, conn) {

    if (!id) return null

    const members =
        conn.profileMetadata &&
        conn.profileMetadata.participants || []

    const p = members.find(p =>

        participantIds(p, conn).some(v =>
            sameUser(v, id, conn)
        )
    )

    return p

        ? normalizeJid(
            p.id || p.jid || p.lid,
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

    const contactNames = aliases(id, conn)
        .map(v => {

            const c =
                conn.contacts &&
                conn.contacts[v]

            return c && (
                c.notify ||
                c.name ||
                c.verifiedName
            )
        })

    const names = [

        sameUser(id, m.sender, conn)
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
// 👑 SISTEMA DE OWNERS
// ============================================================

function ownerAllowed(m, conn, extra) {

    if (
        extra.isOwner ||
        extra.isROwner ||
        m.fromMe
    ) {
        return true
    }

    const owners =
        Array.isArray(global.owner)

            ? global.owner

            : []

    return owners.some(owner => {

        const value =
            Array.isArray(owner)

                ? owner[0]

                : owner

        return sameUser(
            value,
            m.sender,
            conn
        )
    })
}

// ============================================================
// 👮 ROLES
// ============================================================

async function roleOf(
    m,
    conn,
    target,
    extra
) {

    const owners =
        Array.isArray(global.owner)

            ? global.owner

            : []

    const owner = owners.some(value => {

        const user =
            Array.isArray(value)

                ? value[0]

                : value

        return sameUser(
            user,
            target,
            conn
        )
    })

    if (

        owner ||

        (
            sameUser(
                target,
                m.sender,
                conn
            ) &&

            ownerAllowed(m, conn, extra)
        )

    ) {
        return '👑 Dueño'
    }

    if (!m.isGroup) {
        return '👤 Usuario'
    }

    try {

        const metadata =
            await conn.groupMetadata(m.chat)

        const participant =
            metadata.participants.find(p =>

                participantIds(p, conn).some(user =>
                    sameUser(
                        user,
                        target,
                        conn
                    )
                )
            )

        if (

            participant &&
            participant.admin === 'superadmin'

        ) {
            return '👑 Creador'
        }

        if (
            participant &&
            participant.admin
        ) {
            return '🛡️ Administrador'
        }

    } catch (error) {

        console.log(
            '[PERFIL] No se pudo consultar rol:',
            error.message
        )
    }

    return '👤 Usuario'
}

// ============================================================
// 📅 FECHAS Y HORARIO URUGUAY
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

    const date = new Date(
        Date.UTC(y, m - 1, d)
    )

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
        .match(
            /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/
        )

    if (!match) return null

    const d = Number(match[1])
    const m = Number(match[2])
    const y = Number(match[3])

    if (

        y < 1900 ||
        y > todayUY().y

    ) {
        return null
    }

    const iso =

        String(y).padStart(4, '0') + '-' +

        String(m).padStart(2, '0') + '-' +

        String(d).padStart(2, '0')

    const now = todayUY()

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

            String(parts.d).padStart(2, '0') +

            '/' +

            String(parts.m).padStart(2, '0') +

            '/' +

            parts.y
        )
    }

    if (!value) return 'No registrada'

    const date = new Date(value)

    if (isNaN(date.getTime())) {

        return 'No registrada'
    }

    return date.toLocaleDateString(
        'es-UY',
        {
            timeZone: 'America/Montevideo'
        }
    )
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

    for (

        let year = now.y;

        year <= now.y + 8;

        year++

    ) {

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

            (Date.now() - date.getTime()) /

            86400000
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
// 🔐 PRIVACIDAD
// ============================================================

function privateField(
    profile,
    field,
    self
) {

    return (

        !self &&

        profile.privacidad &&

        profile.privacidad[field] === true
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
// ❤️ SISTEMA DE PAREJAS
// ============================================================

function partnerJid(value, conn) {

    if (typeof value === 'string') {

        return normalizeJid(value, conn)
    }

    if (

        !value ||

        typeof value !== 'object'

    ) {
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

    const key = findJid(
        db,
        target,
        conn
    )

    const direct = db[key]

    if (

        direct &&

        typeof direct === 'object'

    ) {

        const partner = partnerJid(

            direct.pareja ||
            direct.partner ||
            direct.partnerJid ||
            direct.parejaJid,

            conn
        )

        if (

            partner &&

            !sameUser(
                partner,
                target,
                conn
            )

        ) {

            return Object.assign(

                {},

                direct,

                {
                    parejaJid: partner
                }
            )
        }
    }

    for (const entry of Object.entries(db)) {

        const user = entry[0]

        const data = entry[1]

        if (

            !data ||

            typeof data !== 'object'

        ) {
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

            sameUser(
                partner,
                target,
                conn
            ) &&

            !sameUser(
                user,
                target,
                conn
            )

        ) {

            return Object.assign(

                {},

                data,

                {
                    parejaJid:
                        normalizeJid(user, conn)
                }
            )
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

    return states[state] || '❤️ En pareja'
}

// ============================================================
// 🤝 SISTEMA DE HERMANDAD
// ============================================================

function getBrothers(db, target, conn) {

    const key = findJid(
        db,
        target,
        conn
    )

    const record = db[key]

    if (

        !record ||

        !Array.isArray(record.hermanos)

    ) {
        return []
    }

    return record.hermanos

        .map(brother => {

            let user = null

            if (typeof brother === 'string') {

                user = brother

            } else if (brother) {

                user =
                    brother.jid ||
                    brother.id
            }

            return {

                jid: normalizeJid(user, conn),

                nivel: Number(
                    brother && brother.nivel || 0
                ),

                interacciones: Number(
                    brother &&
                    brother.interacciones || 0
                ),

                fecha:
                    brother &&
                    brother.fecha || null
            }
        })

        .filter(brother =>
            Boolean(brother.jid)
        )

        .slice(0, 3)
}

function brotherRank(level) {

    level = Number(level || 0)

    if (level >= 500) {

        return '👑 Hermanos Supremos'
    }

    if (level >= 200) {

        return '🔥 Hermanos Legendarios'
    }

    if (level >= 120) {

        return '💪 Hermanos Fuertes'
    }

    if (level >= 60) {

        return '🤝 Hermanos Reales'
    }

    if (level >= 30) {

        return '🙂 Hermanos Cercanos'
    }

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

        if (

            !users ||

            typeof users !== 'object'

        ) {
            continue
        }

        const matches = Object.entries(users)

            .filter(([jid]) =>
                sameUser(jid, id, conn)
            )

            .map(([, value]) => value)

            .filter(value =>
                value &&
                typeof value === 'object'
            )

        if (!matches.length) continue

        // Evitar sumar posibles registros duplicados
        // entre identificadores PN y LID.

        const row = {

            label,

            points: Math.max(

                ...matches.map(v =>
                    num(v.puntos)
                )
            ),

            wins: Math.max(

                ...matches.map(v =>
                    num(v.victorias)
                )
            ),

            streak: Math.max(

                ...matches.map(v =>
                    num(v.mejorRacha)
                )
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
// 🎨 CANVAS
// ============================================================

let canvasPromise

function canvasLib() {

    if (!canvasPromise) {

        canvasPromise = import('@napi-rs/canvas')

            .catch(() => null)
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

    if (

        !allowedPhoto(url) ||

        ms <= 0

    ) {
        return null
    }

    const response = await fetch(
        url,
        {
            redirect: 'error',

            signal: AbortSignal.timeout(ms)
        }
    )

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

            const {
                done,
                value
            } = await reader.read()

            if (done) break

            total += value.byteLength

            if (total > CONFIG.maxPhoto) {

                return null
            }

            chunks.push(
                Buffer.from(value)
            )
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

async function photoOf(conn, id, lib) {

    if (

        typeof conn.profilePictureUrl !== 'function'

    ) {
        return null
    }

    const deadline =
        Date.now() + CONFIG.photoBudget

    for (const jid of aliases(id, conn).slice(0, 3)) {

        try {

            const url = await timed(

                () => conn.profilePictureUrl(
                    jid,
                    'image'
                ),

                Math.min(
                    3500,
                    deadline - Date.now()
                )
            )

            const buf = await downloadPhoto(

                url,

                Math.min(
                    4000,
                    deadline - Date.now()
                )
            )

            if (!buf) continue

            const sharp =
                (await import('sharp')).default

            const png = await sharp(

                buf,

                {
                    limitInputPixels: 16000000
                }

            )

                .rotate()

                .resize(
                    384,
                    384,
                    {
                        fit: 'cover'
                    }
                )

                .png()

                .toBuffer()

            const image = await lib.loadImage(png)

            if (

                image &&

                image.width &&

                image.height

            ) {
                return image
            }

        } catch {}
    }

    return null
}

// ============================================================
// 🖌️ HERRAMIENTAS DE DIBUJO
// ============================================================

function round(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(
        x + w,
        y,
        x + w,
        y + h,
        r
    )

    ctx.arcTo(
        x + w,
        y + h,
        x,
        y + h,
        r
    )

    ctx.arcTo(
        x,
        y + h,
        x,
        y,
        r
    )

    ctx.arcTo(
        x,
        y,
        x + w,
        y,
        r
    )

    ctx.closePath()
}

function circle(ctx, x, y, r, color) {

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        r,
        0,
        Math.PI * 2
    )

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

const segmenter = new Intl.Segmenter(
    'es',
    {
        granularity: 'grapheme'
    }
)

const chars = s => Array.from(

    segmenter.segment(
        String(s || '')
    ),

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
        `${bold ? 'bold ' : ''}${size}px sans-serif`

    ctx.fillStyle = color

    ctx.textAlign = align

    ctx.textBaseline = 'middle'

    const parts = chars(clean(value))

    let s = parts.join('')

    while (

        parts.length &&

        ctx.measureText(s).width > max

    ) {

        parts.pop()

        s = parts.join('') + '…'
    }

    ctx.fillText(s, x, y)
}

function wrap(
    ctx,
    value,
    width,
    maxLines,
    size
) {

    ctx.font = `${size}px sans-serif`

    const lines = []

    let line = ''

    for (const c of chars(clean(value))) {

        if (

            line &&

            ctx.measureText(line + c).width > width

        ) {

            lines.push(line.trim())

            line = c

        } else {

            line += c
        }
    }

    if (line) {

        lines.push(line.trim())
    }

    if (lines.length > maxLines) {

        lines.length = maxLines

        lines[maxLines - 1] += '…'
    }

    return lines
}

// ============================================================
// 👑 TEMAS AUTOMÁTICOS
// ============================================================

function themeFor(profile, role) {

    if (own(THEMES, profile.tema)) {

        return THEMES[profile.tema]
    }

    return THEMES[

        role.includes('Dueño')

            ? 'gold'

            : role.includes('Creador')

                ? 'galaxy'

                : role.includes('Administrador')

                    ? 'ocean'

                    : 'bosque'
    ]
}

// ============================================================
// 🤖 GENERADOR DE AVATARES
// ============================================================

function drawAvatar(
    ctx,
    x,
    y,
    size,
    profile,
    id,
    name,
    photo
) {

    const seed = createHash('sha256')

        .update(
            id + '|' +
            String(profile.avatarSeed || '')
        )

        .digest()

    const palette = Object.values(THEMES)[

        seed[0] % Object.keys(THEMES).length
    ]

    const [
        label,
        dark,
        mid,
        accent
    ] = palette

    const style =

        AVATARS.includes(profile.avatar) &&

        profile.avatar !== 'auto'

            ? profile.avatar

            : AVATARS[

                1 + seed[1] %

                (AVATARS.length - 1)
            ]

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    ctx.beginPath()

    ctx.arc(
        50,
        50,
        50,
        0,
        Math.PI * 2
    )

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

    // Generar avatar cuando la foto no está disponible.

    if (!drawn) {

        // 🤖 ROBOT

        if (style === 'robot') {

            poly(
                ctx,
                [
                    [47, 17],
                    [53, 17],
                    [53, 34],
                    [47, 34]
                ],
                accent
            )

            circle(
                ctx, 50, 17, 5, accent
            )

            round(
                ctx, 21, 31, 58, 49, 13
            )

            ctx.fillStyle = accent

            ctx.fill()

            round(
                ctx, 28, 40, 44, 23, 8
            )

            ctx.fillStyle = dark

            ctx.fill()

            circle(
                ctx, 39, 51, 5, '#FFFFFF'
            )

            circle(
                ctx, 61, 51, 5, '#FFFFFF'
            )

            round(
                ctx, 39, 69, 22, 4, 2
            )

            ctx.fillStyle = dark

            ctx.fill()

        // 🐱 GATO

        } else if (style === 'gato') {

            poly(
                ctx,
                [
                    [22, 48],
                    [20, 19],
                    [43, 34],
                    [57, 34],
                    [80, 19],
                    [78, 48]
                ],
                accent
            )

            circle(
                ctx, 50, 55, 30, accent
            )

            circle(
                ctx, 39, 51, 4, dark
            )

            circle(
                ctx, 61, 51, 4, dark
            )

            poly(
                ctx,
                [
                    [44, 62],
                    [56, 62],
                    [50, 69]
                ],
                dark
            )

        // 🐼 PANDA

        } else if (style === 'panda') {

            circle(
                ctx, 25, 28, 14, '#161A22'
            )

            circle(
                ctx, 75, 28, 14, '#161A22'
            )

            circle(
                ctx, 50, 54, 33, '#FFFFFF'
            )

            circle(
                ctx, 36, 51, 11, '#161A22'
            )

            circle(
                ctx, 64, 51, 11, '#161A22'
            )

            circle(
                ctx, 38, 48, 3, '#FFFFFF'
            )

            circle(
                ctx, 62, 48, 3, '#FFFFFF'
            )

            circle(
                ctx, 50, 67, 5, '#161A22'
            )

        // 👑 AVATAR REAL

        } else if (style === 'real') {

            circle(
                ctx, 50, 52, 19, accent
            )

            round(
                ctx, 23, 73, 54, 40, 20
            )

            ctx.fillStyle = accent

            ctx.fill()

            poly(
                ctx,
                [
                    [27, 21],
                    [37, 29],
                    [50, 16],
                    [63, 29],
                    [73, 21],
                    [66, 39],
                    [34, 39]
                ],
                '#FFE49B'
            )

        // 🔤 INICIALES

        } else {

            const initials = clean(name, 50)

                .split(' ')

                .slice(0, 2)

                .map(v =>
                    chars(v)[0] || ''
                )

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
// 🖼️ TARJETA PREMIUM — 1000 × 1480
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
    ] = themeFor(v.profile, v.role)

    // Fondo degradado.

    const bg = ctx.createLinearGradient(
        0, 0, W, H
    )

    bg.addColorStop(0, dark)

    bg.addColorStop(0.55, mid)

    bg.addColorStop(1, '#090D15')

    ctx.fillStyle = bg

    ctx.fillRect(0, 0, W, H)

    // Partículas decorativas.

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

    round(
        ctx,
        22,
        22,
        956,
        1436,
        38
    )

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
        500,
        60,
        25,
        accent,
        true,
        880,
        'center'
    )

    txt(
        ctx,
        'PREMIUM IDENTITY / V2',
        500,
        99,
        19,
        '#D4DCE8',
        false,
        880,
        'center'
    )

    // Foto o avatar.

    circle(
        ctx,
        500,
        230,
        105,
        accent
    )

    circle(
        ctx,
        500,
        230,
        99,
        dark
    )

    drawAvatar(
        ctx,
        405,
        135,
        190,
        v.profile,
        v.id,
        v.name,
        photo
    )

    // Nombre.

    txt(
        ctx,
        v.name,
        500,
        361,
        51,
        '#FFFFFF',
        true,
        880,
        'center'
    )

    // Rango.

    round(
        ctx,
        295,
        397,
        410,
        52,
        26
    )

    ctx.fillStyle = accent

    ctx.fill()

    txt(

        ctx,

        v.role.replace(/^[^\p{L}]+/u, ''),

        500,

        423,

        24,

        dark,

        true,

        390,

        'center'
    )

    // Biografía.

    panel(
        52,
        475,
        896,
        175
    )

    txt(
        ctx,
        'BIOGRAFÍA',
        78,
        510,
        22,
        accent,
        true
    )

    const bio = wrap(
        ctx,
        v.bio,
        840,
        3,
        30
    )

    bio.forEach((line, i) => {

        txt(
            ctx,
            line,
            78,
            552 + i * 31,
            30,
            '#FFFFFF',
            false,
            840
        )
    })

    // Información personal.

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

        panel(
            x,
            y,
            441,
            100
        )

        txt(
            ctx,
            label,
            x + 22,
            y + 26,
            18,
            accent,
            true
        )

        txt(
            ctx,
            value,
            x + 22,
            y + 66,
            28,
            '#FFFFFF',
            true,
            395
        )
    })

    // Relación.

    panel(
        52,
        910,
        441,
        178
    )

    txt(
        ctx,
        'RELACIÓN',
        76,
        940,
        21,
        '#FFA5C9',
        true
    )

    txt(
        ctx,
        v.relationTitle,
        76,
        979,
        28,
        '#FFFFFF',
        true,
        390
    )

    txt(
        ctx,
        v.relationDetail,
        76,
        1020,
        24,
        '#E0DDE6',
        false,
        390
    )

    // Hermandad.

    panel(
        507,
        910,
        441,
        178
    )

    txt(
        ctx,
        'HERMANDAD',
        531,
        940,
        21,
        '#9DC9FF',
        true
    )

    txt(
        ctx,
        v.brotherTitle,
        531,
        979,
        28,
        '#FFFFFF',
        true,
        390
    )

    txt(
        ctx,
        v.brotherDetail,
        531,
        1020,
        24,
        '#E0DDE6',
        false,
        390
    )

    // Insignias.

    panel(
        52,
        1111,
        896,
        120
    )

    txt(
        ctx,
        'INSIGNIAS',
        78,
        1140,
        21,
        accent,
        true
    )

    txt(
        ctx,
        v.badgeText,
        78,
        1186,
        28,
        '#FFFFFF',
        true,
        840
    )

    // Estadísticas.

    panel(
        52,
        1253,
        896,
        120
    )

    txt(
        ctx,
        'ESTADÍSTICAS DEL GRUPO',
        78,
        1283,
        21,
        accent,
        true
    )

    txt(
        ctx,
        v.gameText,
        78,
        1329,
        27,
        '#FFFFFF',
        true,
        840
    )

    // Registro.

    txt(
        ctx,
        v.registered,
        500,
        1400,
        20,
        '#D1D5E0',
        false,
        880,
        'center'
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

        500,

        1430,

        18,

        accent,

        false,

        880,

        'center'
    )

    return canvas.toBuffer('image/png')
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

                        .map(id =>
                            mentionId(id, conn)
                        )

                        .filter(Boolean)
                )
            )
        },

        {
            quoted: m
        }
    )
}

// ============================================================
// 📋 MENÚ DE PERFIL
// ============================================================

function menuPerfil(p) {

    return `╭━━〔 👤 *PERFIL ULTRA V2* 〕━━╮
┃
┃ 🐾 WHATSAPP-BOT
┃ 👑 Premium Identity Edition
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

🤖 *AVATARES*

• ${AVATARS.join('\n• ')}
• azar

🔐 *PRIVACIDAD*

${p}privacidad ocultar edad
${p}privacidad ocultar foto
${p}privacidad ocultar todo
${p}privacidad mostrar todo

👑 *COMANDOS OWNERS*

${p}otorgar 🏆 Insignia @tag
${p}quitar 1 @tag
${p}clearinsignias confirmar

> WHATSAPP-BOT
> 👑 Premium Identity Edition`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, extra = {}) => {

    const raw = extra.conn

    if (!raw || !raw.sendMessage) {

        console.error(
            '[PERFIL] Conexión no disponible'
        )

        return
    }

    const cmd = String(extra.command || '')

        .replace(/^[.!#/]/, '')

        .trim()

        .toLowerCase()

    if (!COMMANDS.includes(cmd)) {

        return
    }

    let text = ''

    if (typeof extra.text === 'string') {

        text = extra.text.trim()

    } else if (Array.isArray(extra.args)) {

        text = extra.args.join(' ').trim()
    }

    const p = extra.usedPrefix || '.'

    const lock =

        String(m.chat) + '|' +

        String(m.sender)

    const heavy =

        cmd === 'perfil' ||

        cmd === 'logros'

    if (

        heavy &&

        (
            processing.has(lock) ||

            processing.size >= CONFIG.maxConcurrent
        )

    ) {
        return
    }

    if (heavy) {

        processing.add(lock)
    }

    let conn = raw

    try {

        conn = await identityContext(
            raw,
            m,
            extra
        )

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
        // 🧪 PRUEBA DEL PLUGIN
        // ====================================================

        if (cmd === 'probarbio') {

            return replyMention(

                conn,

                m,

                `🧪 *PERFIL ULTRA V2 ACTIVO*

✅ Plugin funcionando.
✅ Sistema de respuestas disponible.

Probá:

${p}perfil
${p}bio Mi biografía
${p}setbr 31/12/1998
${p}genero Masculino
${p}temaperfil neon
${p}avatar panda

> WHATSAPP-BOT`
            )
        }

        const perfiles = loadJSON(PERFIL_FILE)

        const sender =
            normalizeJid(m.sender, conn)

        if (!sender) {

            return replyMention(

                conn,

                m,

                '❌ No pude identificar tu usuario.'
            )
        }

        const selected =
            getTarget(m, conn)

        const target =
            selected || sender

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

            const option =
                text.toLowerCase().trim()

            // ================================================
            // 🔐 PRIVACIDAD
            // ================================================

            if (cmd === 'privacidad') {

                const current =

                    profile.privacidad &&

                    typeof profile.privacidad === 'object'

                        ? profile.privacidad

                        : {}

                const [
                    action,
                    field
                ] = option.split(/\s+/)

                if (

                    ![
                        'ocultar',
                        'mostrar'
                    ].includes(action) ||

                    !(
                        PRIVATE_FIELDS.includes(field) ||

                        field === 'todo'
                    )

                ) {

                    const list =
                        PRIVATE_FIELDS.map(k =>

                            `• ${k}: ` +

                            (
                                current[k] === true

                                    ? 'Oculto'

                                    : 'Visible'
                            )

                        ).join('\n')

                    return replyMention(

                        conn,

                        m,

                        `🔐 *PRIVACIDAD DEL PERFIL*

${list}

${p}privacidad ocultar edad
${p}privacidad mostrar edad
${p}privacidad ocultar todo

Los cambios se aplican al perfil consultado por otros usuarios, no a mensajes anteriores ni a otros plugins.`
                    )
                }

                for (

                    const k of field === 'todo'

                        ? PRIVATE_FIELDS

                        : [field]

                ) {

                    current[k] =
                        action === 'ocultar'
                }

                profile.privacidad = current

            // ================================================
            // 🤖 AVATARES
            // ================================================

            } else if (cmd === 'avatar') {

                if (

                    !AVATARS.includes(option) &&

                    option !== 'azar'

                ) {

                    return replyMention(

                        conn,

                        m,

                        `🤖 *AVATARES PREMIUM*

Actual: ${profile.avatar || 'auto'}

Opciones:

${AVATARS.map(v =>
    '• ' + v
).join('\n')}
• azar

Ejemplos:

${p}avatar gato
${p}avatar panda
${p}avatar azar

El avatar se utiliza cuando tu foto real no está disponible o está oculta.`
                    )
                }

                if (option === 'azar') {

                    profile.avatar = 'auto'

                    profile.avatarSeed = randomUUID()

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

                    const list =
                        Object.entries(THEMES)

                            .map(([k, v]) =>

                                '• ' + k + ' — ' + v[0]
                            )

                            .join('\n')

                    return replyMention(

                        conn,

                        m,

                        `🎨 *TEMAS PREMIUM*

Actual: ${profile.tema || 'auto'}

• auto — según rol
${list}

Ejemplo:

${p}temaperfil neon`
                    )
                }

                profile.tema = option
            }

            perfiles[senderKey] =
                stamp(profile)

            saveJSON(
                PERFIL_FILE,
                perfiles
            )

            return replyMention(

                conn,

                m,

                `✅ *Perfil actualizado.*

Consultalo con ${p}perfil`
            )
        }

        // ====================================================
        // 🏆 LOGROS
        // ====================================================

        if (cmd === 'logros') {

            const profile =
                perfiles[targetKey] || {}

            if (

                privateField(

                    profile,

                    'juegos',

                    sameUser(sender, target, conn)
                )

            ) {

                return replyMention(

                    conn,

                    m,

                    '🔐 Las estadísticas de este usuario son privadas.'
                )
            }

            if (!m.isGroup) {

                return replyMention(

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

            return replyMention(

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

                return replyMention(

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

            saveJSON(
                PERFIL_FILE,
                perfiles
            )

            return replyMention(

                conn,

                m,

                `🎂 *CUMPLEAÑOS REGISTRADO*

👤 ${tag(mentionId(sender, conn))}
📅 Nacimiento: ${formatDate(birth)}
🎉 Edad: ${ageOf(birth)} años
✨ Signo: ${zodiac(birth)}

> WHATSAPP-BOT`,

                [sender]
            )
        }

        // ====================================================
        // 📝 BIOGRAFÍA
        // ====================================================

        if (cmd === 'bio') {

            if (

                !text ||

                text.length > 300

            ) {

                return replyMention(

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

            saveJSON(
                PERFIL_FILE,
                perfiles
            )

            return replyMention(

                conn,

                m,

                `📝 *BIOGRAFÍA ACTUALIZADA*

👤 ${tag(mentionId(sender, conn))}
📖 ${text}

> WHATSAPP-BOT`,

                [sender]
            )
        }

        // ====================================================
        // ⚧️ GÉNERO
        // ====================================================

        if (cmd === 'genero') {

            if (

                !text ||

                text.length > 40

            ) {

                return replyMention(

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

            saveJSON(
                PERFIL_FILE,
                perfiles
            )

            return replyMention(

                conn,

                m,

                `⚧️ *GÉNERO ACTUALIZADO*

👤 ${tag(mentionId(sender, conn))}
⚧️ Género: ${text}

> WHATSAPP-BOT`,

                [sender]
            )
        }

        // ====================================================
        // 🧹 LIMPIAR TODAS LAS INSIGNIAS
        // ====================================================

        if (

            cmd === 'clearinsignias' ||

            cmd === 'clearins'

        ) {

            if (!ownerAllowed(m, conn, extra)) {

                return replyMention(

                    conn,

                    m,

                    '🚫 Solo los dueños pueden limpiar insignias.'
                )
            }

            if (

                text.toLowerCase() !== 'confirmar'

            ) {

                return replyMention(

                    conn,

                    m,

                    `⚠️ Esto elimina todas las insignias.

Confirmá con:

*${p}${cmd} confirmar*`
                )
            }

            let total = 0

            for (

                const profile of Object.values(perfiles)

            ) {

                if (

                    !profile ||

                    typeof profile !== 'object'

                ) {
                    continue
                }

                total += badgesOf(profile).length

                profile.insignias = []
            }

            saveJSON(
                PERFIL_FILE,
                perfiles
            )

            return replyMention(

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

        if (

            cmd === 'otorgar' ||

            cmd === 'quitar'

        ) {

            if (!ownerAllowed(m, conn, extra)) {

                return replyMention(

                    conn,

                    m,

                    '🚫 Solo los dueños pueden administrar insignias.'
                )
            }

            if (!selected) {

                return replyMention(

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

            const list =
                badgesOf(perfiles[id])

            const content = text

                .replace(
                    /@\d{5,20}(?::\d+)?/g,
                    ''
                )

                .replace(/\s+/g, ' ')

                .trim()

            // ================================================
            // 🏅 OTORGAR
            // ================================================

            if (cmd === 'otorgar') {

                if (

                    !content ||

                    content.length > 100

                ) {

                    return replyMention(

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

                    return replyMention(

                        conn,

                        m,

                        '⚠️ Esa insignia ya existe.'
                    )
                }

                if (list.length >= 30) {

                    return replyMention(

                        conn,

                        m,

                        '⚠️ Máximo 30 insignias nuevas por usuario.'
                    )
                }

                list.push(content)

                perfiles[id].insignias = list

                saveJSON(
                    PERFIL_FILE,
                    perfiles
                )

                const visibleList = privateField(

                    perfiles[id],

                    'insignias',

                    false

                )

                    ? 'Lista privada'

                    : formatBadges(list)

                return replyMention(

                    conn,

                    m,

                    `🏅 *INSIGNIA OTORGADA*

👤 Usuario: ${tag(mentionId(id, conn))}
🏆 Insignia: ${content}

━━━━━━━━━━━━━━━━━━

${visibleList}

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

                return replyMention(

                    conn,

                    m,

                    '❌ Indicá un número válido.\n\n' +

                    (
                        privateField(
                            perfiles[id],
                            'insignias',
                            false
                        )

                            ? 'Total: ' + list.length

                            : formatBadges(list)
                    )
                )
            }

            const removed = list.splice(

                number - 1,

                1

            )[0]

            perfiles[id].insignias = list

            saveJSON(
                PERFIL_FILE,
                perfiles
            )

            return replyMention(

                conn,

                m,

                `🗑️ *INSIGNIA ELIMINADA*

👤 Usuario: ${tag(mentionId(id, conn))}
❌ Insignia: ${removed}

━━━━━━━━━━━━━━━━━━

${privateField(
    perfiles[id],
    'insignias',
    false
)
    ? 'Lista privada'
    : formatBadges(list)}

> WHATSAPP-BOT`,

                [id]
            )
        }

        // ====================================================
        // 🏆 VER INSIGNIAS
        // ====================================================

        if (

            cmd === 'insignias' ||

            cmd === 'verinsignias'

        ) {

            if (

                privateField(

                    perfiles[targetKey] || {},

                    'insignias',

                    sameUser(sender, target, conn)
                )

            ) {

                return replyMention(

                    conn,

                    m,

                    '🔐 Las insignias de este usuario son privadas.'
                )
            }

            const list = badgesOf(

                perfiles[targetKey]
            )

            return replyMention(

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

            const self =
                sameUser(sender, target, conn)

            const hidden = field =>

                privateField(perfil, field, self)

            const age =
                ageOf(perfil.birth)

            const birthday =
                birthdayIn(perfil.birth)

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

            const targetMention =
                mentionId(target, conn)

            // Insignias visibles.

            const list = hidden('insignias')

                ? []

                : badgesOf(perfil)

            // Información de pareja.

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

            // Información de hermanos.

            const brothers = hidden('relaciones')

                ? []

                : getBrothers(

                    loadJSON(HERMANOS_FILE),

                    target,

                    conn
                )

            // Menciones.

            const mentions = [

                targetMention,

                pareja,

                ...brothers.map(b => b.jid)

            ]

                .map(id =>
                    mentionId(id, conn)
                )

                .filter(Boolean)

            // ================================================
            // 📝 DATOS PERSONALES
            // ================================================

            const bio = hidden('bio')

                ? 'Privada'

                : perfil.bio || 'Sin biografía'

            const ageText = hidden('edad')

                ? 'Privada'

                : age === null

                    ? 'No registrada'

                    : age + ' años'

            const sign = hidden('cumple')

                ? 'Privado'

                : zodiac(perfil.birth)

            const birthdayText = hidden('cumple')

                ? 'Privado'

                : birthday === null

                    ? 'No registrado'

                    : birthday === 0

                        ? '¡Hoy es su cumpleaños!'

                        : 'Faltan ' + birthday + ' días'

            const gender = hidden('genero')

                ? 'Privado'

                : perfil.genero || 'No especificado'

            // ================================================
            // ❤️ RELACIÓN
            // ================================================

            const relationTitle = hidden('relaciones')

                ? 'Privada'

                : pareja

                    ? relationshipStatus(
                        parejaInfo.estado
                    )

                    : 'Soltero/a'

            const relationDetail = hidden('relaciones')

                ? 'Información oculta'

                : pareja

                    ? daysSince(
                        parejaInfo.relacionFecha
                    ) + ' días juntos'

                    : 'Sin pareja registrada'

            let relation = relationTitle

            if (pareja) {

                relation +=

                    '\n💞 Pareja: ' +

                    tag(mentionId(pareja, conn)) +

                    '\n📅 Desde: ' +

                    formatDate(
                        parejaInfo.relacionFecha
                    ) +

                    '\n🕒 Tiempo: ' +

                    daysSince(
                        parejaInfo.relacionFecha
                    ) +

                    ' días' +

                    '\n💖 Amor: ' +

                    (
                        Number(parejaInfo.amor) || 0
                    ) +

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
            // 🤝 HERMANOS
            // ================================================

            const brothersText = hidden('relaciones')

                ? 'Privados'

                : brothers.length

                    ? brothers.map((b, i) =>

                        `${i + 1}. ${tag(mentionId(b.jid, conn))}
   💪 Nivel: ${b.nivel}
   🏅 ${brotherRank(b.nivel)}
   🎮 Interacciones: ${b.interacciones}
   📅 Desde: ${formatDate(b.fecha)}
   🕒 ${daysSince(b.fecha)} días`

                    ).join('\n\n')

                    : 'No tiene hermanos registrados.'

            // ================================================
            // 🏅 INSIGNIAS
            // ================================================

            const badgeText = hidden('insignias')

                ? 'Privadas'

                : list.length

                    ? list.length +

                      ' • ' +

                      list.slice(0, 2).join(' / ')

                    : 'Sin insignias'

            const allBadges = hidden('insignias')

                ? 'Privadas'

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

                hidden('juegos') ||

                !m.isGroup

                    ? null

                    : gameStats(
                        m.chat,
                        target,
                        conn
                    )

            const gameText = hidden('juegos')

                ? 'Privadas'

                : stats

                    ? `${stats.points} pts | ${stats.wins} aciertos | Racha ${stats.streak}`

                    : 'Consultá desde un grupo'

            const registered = hidden('registro')

                ? 'Registro privado'

                : 'Registro: ' +

                  formatDate(

                      perfil.registered ||

                      perfil.joinGroup
                  )

            // ================================================
            // 📋 INFORMACIÓN COMPLETA
            // ================================================

            const body = `╭━━〔 👤 *PERFIL ULTRA V2* 〕━━╮
┃
┃ ${tag(targetMention)}
┃ ${clean(name, 60)}
┃ ${role}
┃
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

> ${p}menuperfil
> 🐾 WHATSAPP-BOT
> 👑 Premium Identity Edition`

            // ================================================
            // 🎨 DATOS DE CANVAS
            // ================================================

            const view = {

                profile: perfil,

                id: aliases(target, conn).find(v =>

                    v.endsWith('@s.whatsapp.net')

                ) || targetKey,

                name,

                role,

                bio,

                age: ageText,

                sign,

                birthday: birthdayText,

                gender,

                relationTitle,

                relationDetail,

                brotherTitle: hidden('relaciones')

                    ? 'Privados'

                    : brothers.length + '/3 hermanos',

                brotherDetail: hidden('relaciones')

                    ? 'Información oculta'

                    : brothers.length

                        ? 'Nivel máximo: ' +

                          Math.max(

                              ...brothers.map(b =>
                                  b.nivel
                              )
                          )

                        : 'Sin hermanos registrados',

                badgeText,

                gameText,

                registered
            }

            // ================================================
            // 🖼️ GENERAR TARJETA
            // ================================================

            if (!/^texto(?:\s|$)/i.test(text)) {

                const lib = await canvasLib()

                if (lib) {

                    try {

                        const photo = hidden('foto')

                            ? null

                            : await photoOf(

                                conn,

                                target,

                                lib
                            )

                        const image = await renderCard(

                            lib,

                            view,

                            photo
                        )

                        const caption = body.length <= 3000

                            ? body

                            : `👤 *PERFIL ULTRA V2*

${tag(targetMention)}
${role}

${p}perfil texto para ver todos los detalles.`

                        return await conn.sendMessage(

                            m.chat,

                            {

                                image,

                                caption,

                                mentions: [

                                    ...new Set(mentions)
                                ]
                            },

                            {
                                quoted: m
                            }
                        )

                    } catch (error) {

                        console.error(

                            '[PERFIL] Canvas no disponible:',

                            error.message
                        )
                    }
                }
            }

            // ================================================
            // 📋 FALLBACK EN TEXTO
            // ================================================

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

                '❌ Error al ejecutar *' +

                p +

                cmd +

                '*.\nRevisá la consola del bot.'
            )

        } catch (sendError) {

            console.error(

                '[PERFIL] Error enviando respuesta:',

                sendError
            )
        }

    } finally {

        if (heavy) {

            processing.delete(lock)
        }
    }
}

// ============================================================
// ⚙️ REGISTRO DE COMANDOS
// ============================================================

handler.help = COMMANDS

handler.tags = [
    'perfil',
    'owner'
]

handler.command =
    /^(perfil|setbr|bio|genero|otorgar|quitar|insignias|verinsignias|clearinsignias|clearins|probarbio|menuperfil|temaperfil|setcolor|avatar|privacidad|logros)$/i

console.log(
    '✅ [PERFIL] PERFIL ULTRA V2 cargado correctamente'
)

export default handler
