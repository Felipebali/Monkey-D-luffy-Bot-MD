/**
 * WHATSAPP-BOT | PICARDÍA ULTRA V3.1 — FIRE & PINK EVOLUTION
 * Node.js 24 · Baileys ESM
 * .puto / .puta / .picardia / .picardía | autor, cita o mención
 * Resultado aleatorio de picardía. Solo grupos.
 * Requiere @napi-rs/canvas, @fontsource/roboto y lru-cache.
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { LRUCache } from 'lru-cache'

const require = createRequire(import.meta.url)
const CONFIG = Object.freeze({
    width: 1000, height: 1000,
    concurrency: 3, maxPending: 24, maxWait: 30000,
    metadataTTL: 15000, nameTTL: 120000,
    metadataTimeout: 4000, nameTimeout: 2000, mappingTimeout: 1400
})

const KEY = Symbol.for('whatsapp-bot.picardia.v31')
// Reparación de memoria para recargas del plugin sin reiniciar el bot.
const previous = globalThis[KEY]
const mem = previous && typeof previous === 'object' && !Array.isArray(previous)
    ? previous : {}
if (!(mem.sockets instanceof WeakMap)) mem.sockets = new WeakMap()
if (!Number.isInteger(mem.active) || mem.active < 0) mem.active = 0
if (!Array.isArray(mem.queue)) mem.queue = []
if (!mem.fonts || typeof mem.fonts.family !== 'string') mem.fonts = null
globalThis[KEY] = mem

const cache = (max, ttl) => new LRUCache({ max, ttl })

function state(conn) {
    let s = mem.sockets.get(conn)
    if (!s || typeof s !== 'object') s = {}
    // Validar cada campo, incluso si ya existe una memoria parcial.
    if (!(s.notices instanceof LRUCache)) s.notices = cache(5000, 15000)
    if (!(s.seen instanceof LRUCache)) s.seen = cache(12000, 120000)
    if (!(s.groups instanceof LRUCache)) s.groups = cache(200, CONFIG.metadataTTL)
    if (!(s.names instanceof LRUCache)) s.names = cache(3000, CONFIG.nameTTL)
    if (!(s.pending instanceof Map)) s.pending = new Map()
    mem.sockets.set(conn, s)
    return s
}

const TEMAS = {

    puto: {
        subtitulo: 'FIRE EVOLUTION',
        principal: '#FF4500',
        secundario: '#FFD166',
        fondo: '#450D08',

        colores: [
            '#FF3030',
            '#FF4500',
            '#FF7900',
            '#FFA500',
            '#FFD166'
        ]
    },

    puta: {
        subtitulo: 'PINK EVOLUTION',
        principal: '#FF1493',
        secundario: '#E9A8FF',
        fondo: '#450B39',

        colores: [
            '#FF1493',
            '#FF46A8',
            '#F472B6',
            '#C084FC',
            '#E9A8FF'
        ]
    }
}

// ============================================================
// 🔥 FRASES Y CLASIFICACIONES
// ============================================================

const NIVELES = [

    {
        min: 90,
        rango: 'NIVEL LEGENDARIO',

        frases: [
            '¡Leyenda de la picardía!',
            '¡El caos tiene nombre propio!',
            'Nivel de travesuras insuperable.'
        ]
    },

    {
        min: 75,
        rango: 'PICARDÍA EXTREMA',

        frases: [
            '¡Modo travesura activado!',
            'Demasiada picardía para este grupo.',
            'Especialista en hacer de las suyas.'
        ]
    },

    {
        min: 60,
        rango: 'MODO TRAVIESO',

        frases: [
            'La picardía viene de fábrica.',
            'Siempre con alguna ocurrencia.',
            'Un poquito de caos nunca viene mal.'
        ]
    },

    {
        min: 45,
        rango: 'PICARDÍA MODERADA',

        frases: [
            'Mitad tranquilidad, mitad travesura.',
            'Un equilibrio bastante interesante.',
            'La picardía está tomando fuerza.'
        ]
    },

    {
        min: 30,
        rango: 'PICARDÍA BÁSICA',

        frases: [
            'Todavía está practicando.',
            'La travesura sigue en desarrollo.',
            'Un toque de picardía no viene mal.'
        ]
    },

    {
        min: 15,
        rango: 'MODO TRANQUILO',

        frases: [
            'La picardía está de vacaciones.',
            'Modo tranquilidad activado.',
            'Las travesuras pueden esperar.'
        ]
    },

    {
        min: 0,
        rango: 'MODO ANGELICAL',

        frases: [
            'Error 404: picardía no encontrada.',
            'Hoy toca portarse bien.',
            'Modo travesura desactivado.'
        ]
    }
]

function obtenerNivel(porcentaje) {

    const nivel = NIVELES.find(
        item => porcentaje >= item.min
    )

    return {

        rango: nivel.rango,

        frase: nivel.frases[
            randomInt(nivel.frases.length)
        ]
    }
}

function juegosActivos(chat) {
    const g = global.db?.data?.chats?.[chat]
    return Boolean(g?.games && g.juegos !== false)
}

async function aviso(m, conn, s) {
    if (s.notices.has(m.chat)) return
    s.notices.set(m.chat, true)
    try {
        await withTimeout(() => conn.sendMessage(m.chat, {
            text: '🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.'
        }, { quoted: m }), 30000)
    } catch {}
}

// No hay cooldown del juego: se ordenan las solicitudes concurrentes.
function pump() {
    while (mem.active < CONFIG.concurrency && mem.queue.length) {
        const task = mem.queue.shift()
        clearTimeout(task.timer)
        mem.active += 1
        Promise.resolve().then(task.run).then(() => task.resolve(true), task.reject).finally(() => {
            mem.active -= 1
            pump()
        })
    }
}

function enqueue(run) {
    if (mem.queue.length >= CONFIG.maxPending) return Promise.resolve(false)
    return new Promise((resolve, reject) => {
        const task = { run, resolve, reject, timer: null }
        task.timer = setTimeout(() => {
            const index = mem.queue.indexOf(task)
            if (index !== -1) {
                mem.queue.splice(index, 1)
                resolve(false)
            }
        }, CONFIG.maxWait)
        task.timer.unref?.()
        mem.queue.push(task)
        pump()
    })
}

function withTimeout(fn, ms) {
    let timer
    return Promise.race([
        Promise.resolve().then(fn),
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Tiempo de espera agotado')), ms)
        })
    ]).finally(() => clearTimeout(timer))
}

// PN y LID son dominios diferentes. Nunca se comparan solamente sus dígitos.
function jid(value, domain) {
    let raw = String(value || '').trim().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    if (domain && /^\+?\d+$/.test(raw)) raw = raw.replace(/^\+/, '') + '@' + domain
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(raw) ? raw : ''
}

const ids = (...values) => [...new Set(values.flat(Infinity).map(v => jid(v)).filter(Boolean))]
const compatible = values => values.length > 0 && values.length <= 2 &&
    values.filter(v => v.endsWith('@lid')).length <= 1 &&
    values.filter(v => v.endsWith('@s.whatsapp.net')).length <= 1

function aliases(p) {
    if (typeof p === 'string') return ids(p)
    return ids(p?.id, p?.jid, jid(p?.lid, 'lid'), jid(p?.phoneNumber, 's.whatsapp.net'),
        jid(p?.pn, 's.whatsapp.net'), p?.participant, p?.participantAlt)
}

function context(m) {
    if (m.msg?.contextInfo || m.contextInfo) return m.msg?.contextInfo || m.contextInfo
    let raw = m.message || {}
    for (let n = 0; n < 6; n++) {
        const child = raw.ephemeralMessage?.message || raw.viewOnceMessage?.message ||
            raw.viewOnceMessageV2?.message || raw.viewOnceMessageV2Extension?.message ||
            raw.documentWithCaptionMessage?.message
        if (!child) break
        raw = child
    }
    return Object.values(raw).find(v => v && typeof v === 'object' && v.contextInfo)?.contextInfo || {}
}

function author(m) {
    const refs = ids(m.key?.participant, m.sender, m.key?.participantAlt, m.senderAlt,
        jid(m.senderPn, 's.whatsapp.net'), jid(m.senderLid, 'lid'))
    return { refs: compatible(refs) ? refs : refs.slice(0, 1), name: m.pushName }
}

function target(m) {
    const c = context(m), q = m.quoted || {}, k = q.key || {}
    const quotedChat = q.chat || k.remoteJid || c.remoteJid
    const qrefs = ids(k.participant, q.sender, q.participant, k.participantAlt, q.senderAlt,
        jid(q.senderPn, 's.whatsapp.net'), jid(q.senderLid, 'lid'),
        c.stanzaId && c.quotedMessage && c.participant)
    if ((!quotedChat || quotedChat === m.chat) && qrefs.length) {
        return { refs: compatible(qrefs) ? qrefs : [qrefs[0]], name: q.pushName }
    }
    const mention = ids(Array.isArray(m.mentionedJid) ? m.mentionedJid : [],
        Array.isArray(c.mentionedJid) ? c.mentionedJid : [])[0]
    if (mention) return { refs: [mention], name: '' }
    return null
}

async function metadata(conn, chat, s, e) {
    if (Array.isArray(e.groupMetadata?.participants) && e.groupMetadata.participants.length) return e.groupMetadata
    if (Array.isArray(e.participants) && e.participants.length) return { participants: e.participants }
    const hit = s.groups.get(chat)
    if (hit) return hit
    if (s.pending.has(chat)) return s.pending.get(chat)
    if (typeof conn.groupMetadata !== 'function') return {}
    const p = withTimeout(() => conn.groupMetadata(chat), CONFIG.metadataTimeout)
        .then(result => {
            if (Array.isArray(result?.participants)) s.groups.set(chat, result)
            return result || {}
        }).catch(() => ({}))
    s.pending.set(chat, p)
    try { return await p } finally { s.pending.delete(chat) }
}

function locate(refs, members) {
    const matches = members.filter(p => aliases(p).some(v => refs.includes(v)))
    if (matches.length > 1) return { conflict: true }
    const member = matches[0]
    const all = ids(refs, aliases(member))
    if (!compatible(all)) return { conflict: true }
    return { member, all }
}

async function identity(conn, m, targetInfo, meta) {
    if (!targetInfo.refs.length) return null
    const members = Array.isArray(meta.participants) ? meta.participants : []
    let result = locate(targetInfo.refs, members)
    if (result.conflict) return null

    // Si la metadata no une las identidades, consultar el mapeo real de Baileys.
    if (result.all.length === 1 && !result.member) {
        const ref = result.all[0], isLid = ref.endsWith('@lid')
        const repository = conn.signalRepository?.lidMapping
        const fn = isLid ? repository?.getPNForLID : repository?.getLIDForPN
        if (typeof fn === 'function') {
            try {
                const other = jid(await withTimeout(() => fn.call(repository, ref), CONFIG.mappingTimeout),
                    isLid ? 's.whatsapp.net' : 'lid')
                if (other && other.endsWith('@lid') !== isLid) {
                    result = locate(ids(result.all, other), members)
                    if (result.conflict) return null
                }
            } catch {}
        }
    }
    const preferred = meta.addressingMode === 'lid' ? '@lid' :
        meta.addressingMode === 'pn' ? '@s.whatsapp.net' : ''
    const memberIds = aliases(result.member)
    const who = (preferred && memberIds.find(v => v.endsWith(preferred))) ||
        jid(typeof result.member === 'string' ? result.member : result.member?.id) ||
        (preferred && result.all.find(v => v.endsWith(preferred))) ||
        targetInfo.refs[0]
    return { who, member: result.member, all: result.all }
}

const segments = new Intl.Segmenter('es', { granularity: 'grapheme' })
function graphemes(s) { return [...segments.segment(s)].map(x => x.segment) }

function cleanName(raw) {
    if (typeof raw !== 'string') return ''
    let val = raw.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
        .replace(/\s+/g, ' ').trim()
    if (!val || /^\+?[\d\s()-]+$/.test(val) || /@(lid|s\.whatsapp\.net|c\.us)/i.test(val)) return ''
    const parts = graphemes(val)
    return parts.length > 36 ? parts.slice(0, 35).join('') + '…' : val
}

async function displayName(conn, m, s, person, targetInfo) {
    const key = m.chat + ':' + person.who
    const immediate = [targetInfo.name, person.member?.notify, person.member?.name, person.member?.verifiedName]
        .map(cleanName).find(Boolean)
    if (immediate) { s.names.set(key, immediate); return immediate }
    const stored = s.names.get(key)
    if (stored) return stored
    if (typeof conn.getName === 'function') {
        try {
            const value = cleanName(await withTimeout(() => conn.getName(person.who), CONFIG.nameTimeout))
            if (value) { s.names.set(key, value); return value }
        } catch {}
    }
    return 'Participante'
}

// Fuentes de proyecto y de sistema; los dibujos no dependen de una fuente emoji.
function fonts() {
    if (mem.fonts) return mem.fonts
    const f = { family: '"DejaVu Sans", Arial, sans-serif', emoji: false }
    for (const weight of ['700', '400']) {
        for (const ext of ['woff2', 'woff', 'ttf']) {
            try {
                const file = require.resolve('@fontsource/roboto/files/roboto-latin-' + weight + '-normal.' + ext)
                if (GlobalFonts.registerFromPath(file, 'Picardia Roboto')) {
                    f.family = '"Picardia Roboto", "DejaVu Sans", Arial, sans-serif'
                    break
                }
            } catch {}
        }
    }
    const locations = [
        path.resolve('NotoColorEmoji.ttf'), path.resolve('NotoColorEmoji9.ttf'),
        path.resolve('fonts/NotoColorEmoji.ttf'), path.resolve('fonts/NotoColorEmoji9.ttf'),
        path.resolve('assets/fonts/NotoColorEmoji.ttf'), path.resolve('media/fonts/NotoColorEmoji.ttf'),
        path.resolve('src/fonts/NotoColorEmoji.ttf'), '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
    ]
    for (const file of locations) {
        try {
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Picardia Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Picardia Emoji", "Noto Color Emoji", sans-serif')
                break
            }
        } catch {}
    }
    mem.fonts = f
    return f
}

function label(ctx, text, x, y, size, color, maxWidth = 780, weight = 700, min = 16) {
    const f = fonts()
    text = String(text)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = weight + ' ' + size + 'px ' + f.family
    while (size > min && ctx.measureText(text).width > maxWidth) {
        size -= 1
        ctx.font = weight + ' ' + size + 'px ' + f.family
    }
    if (ctx.measureText(text).width > maxWidth) {
        const chars = graphemes(text)
        while (chars.length && ctx.measureText(chars.join('') + '…').width > maxWidth) chars.pop()
        text = chars.join('') + '…'
    }
    ctx.fillStyle = color
    ctx.fillText(text, x, y)
}

function texto(ctx, contenido, x, y, size, color, ancho = 850) {
    label(ctx, contenido, x, y, size, color, ancho)
}

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(
        x + w, y,
        x + w, y + h,
        r
    )

    ctx.arcTo(
        x + w, y + h,
        x, y + h,
        r
    )

    ctx.arcTo(
        x, y + h,
        x, y,
        r
    )

    ctx.arcTo(
        x, y,
        x + w, y,
        r
    )

    ctx.closePath()
}

// ============================================================
// 🔥 LLAMA DECORATIVA
// ============================================================

function dibujarLlama(
    ctx,
    x,
    y,
    color,
    secundario
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.shadowColor = color

    ctx.shadowBlur = 30

    ctx.beginPath()

    ctx.moveTo(0, -65)

    ctx.bezierCurveTo(
        80, 10,
        55, 65,
        0, 65
    )

    ctx.bezierCurveTo(
        -70, 65,
        -65, 5,
        -25, -20
    )

    ctx.quadraticCurveTo(
        -30, 20,
        0, -65
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.shadowBlur = 0

    // Llama interior.

    ctx.beginPath()

    ctx.moveTo(0, 5)

    ctx.bezierCurveTo(
        35, 40,
        25, 60,
        0, 60
    )

    ctx.bezierCurveTo(
        -30, 60,
        -30, 30,
        0, 5
    )

    ctx.fillStyle = secundario

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

async function crearImagen(nombre, porcentaje, command, nivel) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')
    if (!fonts().emoji) {
        nombre = nombre.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[‍︎️⃣]/gu, '').trim() || 'Participante'
    }

    const tema =
        TEMAS[command] || TEMAS.puto


    // ========================================================
    // FONDO DINÁMICO
    // ========================================================

    const fondo = ctx.createRadialGradient(
        500, 400, 0,
        500, 400, 750
    )

    fondo.addColorStop(
        0,
        tema.fondo
    )

    fondo.addColorStop(
        1,
        '#100910'
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // PARTÍCULAS DECORATIVAS
    // ========================================================

    for (let i = 0; i < 65; i++) {

        ctx.globalAlpha =
            randomInt(10, 55) / 100

        ctx.fillStyle =
            tema.colores[
                randomInt(tema.colores.length)
            ]

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 6),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        35
    )

    ctx.strokeStyle = tema.principal

    ctx.lineWidth = 4

    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    dibujarLlama(
        ctx,
        500, 89,
        tema.principal,
        tema.secundario
    )

    texto(
        ctx,
        'PICARDÍA ULTRA',
        500, 205,
        65,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 260,
        26,
        tema.secundario
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 325,
        38,
        '#FFFFFF',
        800
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500

    const cy = 530

    const radio = 145

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#100910'

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF18'

    ctx.lineWidth = 22

    ctx.stroke()

    // ========================================================
    // PROGRESO LUMINOSO
    // ========================================================

    if (porcentaje > 0) {

        const gradiente = ctx.createLinearGradient(
            350, 350,
            650, 700
        )

        gradiente.addColorStop(
            0,
            tema.principal
        )

        gradiente.addColorStop(
            1,
            tema.secundario
        )

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio,
            -Math.PI / 2,
            -Math.PI / 2 +
                Math.PI * 2 * porcentaje / 100
        )

        ctx.strokeStyle = gradiente

        ctx.lineWidth = 22

        ctx.lineCap = 'round'

        ctx.shadowColor = tema.principal

        ctx.shadowBlur = 25

        ctx.stroke()

        ctx.shadowBlur = 0

        ctx.lineCap = 'butt'
    }

    // ========================================================
    // PORCENTAJE PRINCIPAL
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        500, 530,
        100,
        '#FFFFFF',
        260
    )

    texto(
        ctx,
        'NIVEL DE PICARDÍA',
        500, 720,
        26,
        tema.secundario
    )

    // ========================================================
    // BARRA SEGMENTADA
    // ========================================================

    const total = 20

    const llenos = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        rectangulo(
            ctx,
            100 + i * 40,
            755,
            32,
            25,
            5
        )

        ctx.fillStyle =
            i < llenos
                ? tema.colores[
                    Math.floor(i / 4)
                ]
                : '#FFFFFF18'

        ctx.fill()
    }

    // ========================================================
    // CLASIFICACIÓN
    // ========================================================

    texto(
        ctx,
        nivel.rango,
        500, 825,
        30,
        tema.secundario
    )

    // ========================================================
    // FRASE PERSONALIZADA
    // ========================================================

    rectangulo(
        ctx,
        65, 855,
        870, 60,
        18
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    texto(
        ctx,
        nivel.frase,
        500, 885,
        30,
        '#FFFFFF',
        820
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • MINI JUEGOS',
        500, 935,
        20,
        tema.secundario
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 957,
        15,
        '#CBD5E1'
    )

    return canvas.encode('jpeg', 91)
}

const handler = async (m, e = {}) => {
    const { conn, command } = e
    if (!conn || typeof conn.sendMessage !== 'function' || !m?.isGroup ||
        !String(m.chat || '').endsWith('@g.us')) return
    const cmd = String(command || 'picardia').toLowerCase()
    if (!/^(puto|puta|picardia|picardía)$/.test(cmd)) return
    const tipo = cmd === 'puta' ? 'puta' : 'puto'
    const s = state(conn)
    if (!juegosActivos(m.chat)) return aviso(m, conn, s)

    const messageId = m.key?.id || m.id
    const duplicate = messageId ? m.chat + ':' + messageId : ''
    if (duplicate && s.seen.has(duplicate)) return
    if (duplicate) s.seen.set(duplicate, true)

    try {
        const accepted = await enqueue(async () => {
            if (!juegosActivos(m.chat)) return aviso(m, conn, s)
            // Igual que Fealdad Ultra: citado > mencionado > autor.
            // El marcador es una puntuación de picardía aleatoria, no un dato real.
            const requested = target(m)
            const t = requested || author(m)
            const meta = await metadata(conn, m.chat, s, e)
            const person = await identity(conn, m, t, meta)
            if (!person) return
            if (requested && Array.isArray(meta.participants) &&
                meta.participants.length && !person.member) {
                if (!juegosActivos(m.chat)) return aviso(m, conn, s)
                return withTimeout(() => conn.sendMessage(m.chat, {
                    text: '🎲 No pude verificar a esa persona en el grupo. Probá citando su mensaje.'
                }, { quoted: m }), 30000)
            }

            const name = await displayName(conn, m, s, person, t)
            if (!juegosActivos(m.chat)) return aviso(m, conn, s)
            const percentage = randomInt(0, 101), result = obtenerNivel(percentage)
            const caption = (tipo === 'puta' ? '💗' : '🔥') + ' @' + person.who.split('@')[0] +
                '\n✨ Picardía: *' + percentage + '%*' +
                '\n> Resultado aleatorio • Solo diversión'
            let image
            try { image = await crearImagen(name, percentage, tipo, result) } catch {}
            if (!juegosActivos(m.chat)) return aviso(m, conn, s)
            const content = image?.length
                ? { image, caption, mentions: [person.who] }
                : { text: caption + '\n*' + result.rango + '*\n_' +
                    result.frase + '_', mentions: [person.who] }
            await withTimeout(() => conn.sendMessage(m.chat, content, { quoted: m }), 30000)
        })
        if (!accepted) {
            if (duplicate) s.seen.delete(duplicate)
            // Aviso de saturación limitado por grupo, independiente de juegos off.
            const key = 'busy:' + m.chat
            if (!s.notices.has(key)) {
                s.notices.set(key, true)
                if (!juegosActivos(m.chat)) return aviso(m, conn, s)
                await withTimeout(() => conn.sendMessage(m.chat, {
                    text: '🎲 Hay muchas solicitudes en espera. Probá de nuevo en unos segundos.'
                }, { quoted: m }), 30000)
            }
        }
    } catch {
        // No repetir el envío ante un fallo de transporte ni llenar la consola.
    }
}

handler.help = ['puto', 'puta', 'picardia', 'picardía']
handler.tags = ['fun', 'juego']
handler.command = /^(puto|puta|picardia|picardía)$/i
handler.group = true

export default handler
