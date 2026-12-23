/**
 * WHATSAPP-BOT | RAINBOW ULTRA V4.0 — PRISM LAB
 * Node.js 24 · Baileys ESM
 * .gay | resultado de brillo personal, PN y LID
 * Resultado aleatorio de brillo; no mide orientación sexual. Solo grupos.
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
    width: 900, height: 1000,
    concurrency: 3, maxPending: 24, maxWait: 30000,
    metadataTTL: 15000, nameTTL: 120000,
    metadataTimeout: 4000, nameTimeout: 2000, mappingTimeout: 1400
})

const KEY = Symbol.for('whatsapp-bot.rainbow.v4')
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

const TEMA = Object.freeze({
    title: 'RAINBOW ULTRA', subtitle: 'PRISM LAB',
    bg: '#15102D', glow: '#38205B', primary: '#E6CDFF',
    secondary: '#88DFFF', muted: '#C9C3E2', ink: '#211338',
    colors: ['#FF668F', '#FFAB64', '#F9DF74', '#65DEA9', '#68BDFF', '#BB8CFF']
})

const FRASES = [

    {
        min: 95,
        rango: 'DIVINO',
        textos: [
            '¡Arcoíris legendario!',
            'Brillás más que todo el universo',
            'Nivel máximo de glamour'
        ]
    },

    {
        min: 80,
        rango: 'LEGENDARIO',
        textos: [
            'Modo diva internacional activado',
            'Demasiado glamour para este grupo',
            'El arcoíris tiene una nueva estrella'
        ]
    },

    {
        min: 65,
        rango: 'FABULOSO',
        textos: [
            'Brillando con orgullo y estilo',
            'El glamour viene de fábrica',
            'Pura energía multicolor'
        ]
    },

    {
        min: 50,
        rango: 'PREMIUM',
        textos: [
            'Mitad del arcoíris desbloqueado',
            'Modo brillante activado',
            'El glitter está haciendo efecto'
        ]
    },

    {
        min: 35,
        rango: 'ESPECIAL',
        textos: [
            'Un poquito de glamour',
            'Los colores están despertando',
            'El brillo va aumentando'
        ]
    },

    {
        min: 20,
        rango: 'BRILLANTE',
        textos: [
            'Arcoíris en entrenamiento',
            'Cargando poderes multicolor',
            'Modo glitter principiante'
        ]
    },

    {
        min: 5,
        rango: 'INICIAL',
        textos: [
            'El brillo está en modo ahorro',
            'Actualización de glamour pendiente',
            'Un pequeño destello de color'
        ]
    },

    {
        min: 0,
        rango: 'MISTERIOSO',
        textos: [
            'Arcoíris fuera de servicio',
            'El glitter se tomó vacaciones',
            'El medidor necesita reiniciarse'
        ]
    }
]

function obtenerResultado(porcentaje) {

    const nivel = FRASES.find(
        item => porcentaje >= item.min
    )

    return {
        rango: nivel.rango,

        frase: nivel.textos[
            randomInt(nivel.textos.length)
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
    const qrefs = ids(q.sender, q.participant, k.participant, k.participantAlt, q.senderAlt,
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
                if (GlobalFonts.registerFromPath(file, 'Rainbow Roboto')) {
                    f.family = '"Rainbow Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Rainbow Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Rainbow Emoji", "Noto Color Emoji", sans-serif')
                break
            }
        } catch {}
    }
    mem.fonts = f
    return f
}

function rounded(ctx, x, y, w, h, r, fill, stroke) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
    if (fill) { ctx.fillStyle = fill; ctx.fill() }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.4; ctx.stroke() }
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

// Arcos de colores vectoriales: no necesita fuentes emoji ni imágenes externas.
function rainbow(ctx, x, y, t) {
    ctx.save()
    ctx.translate(x, y)
    ctx.lineCap = 'round'
    t.colors.forEach((color, i) => {
        ctx.beginPath()
        ctx.arc(0, 20, 56 - i * 8.1, Math.PI, 2 * Math.PI)
        ctx.lineWidth = 6.5
        ctx.strokeStyle = color
        ctx.stroke()
    })
    ctx.restore()
}

function corner(ctx, x, y, dx, dy, color) {
    ctx.beginPath()
    ctx.moveTo(x, y + dy * 27)
    ctx.lineTo(x, y)
    ctx.lineTo(x + dx * 27, y)
    ctx.strokeStyle = color
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.stroke()
}

async function render(name, percent, result) {
    const t = TEMA, f = fonts()
    const canvas = createCanvas(CONFIG.width, CONFIG.height)
    const ctx = canvas.getContext('2d')
    const bg = ctx.createLinearGradient(0, 0, 900, 1000)
    bg.addColorStop(0, t.glow)
    bg.addColorStop(0.48, t.bg)
    bg.addColorStop(1, '#0B1013')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 900, 1000)
    // Patrón de visor, muy tenue.
    ctx.fillStyle = '#FFFFFF0A'
    for (let x = 35; x < 900; x += 35) {
        for (let y = 35; y < 1000; y += 35) {
            ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill()
        }
    }
    rounded(ctx, 29, 29, 842, 942, 34, '#090C1366', '#FFFFFF25')
    const band = ctx.createLinearGradient(61, 0, 839, 0)
    t.colors.forEach((color, i) => band.addColorStop(i / (t.colors.length - 1), color))
    rounded(ctx, 61, 61, 778, 66, 18, band)
    label(ctx, t.subtitle, 450, 94, 28, t.ink, 680)

    rainbow(ctx, 450, 189, t)
    label(ctx, t.title, 450, 275, 55, '#FAFAF5', 760)
    const visibleName = f.emoji ? name : name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu, '').trim()
    label(ctx, visibleName || 'Participante', 450, 331, 35, t.muted, 715)

    // Visor central, porcentaje grande e indicador segmentado.
    rounded(ctx, 64, 381, 772, 322, 23, '#080B12AA', '#FFFFFF18')
    corner(ctx, 83, 400, 1, 1, t.primary)
    corner(ctx, 817, 400, -1, 1, t.primary)
    corner(ctx, 83, 684, 1, -1, t.primary)
    corner(ctx, 817, 684, -1, -1, t.primary)
    label(ctx, 'NIVEL DE BRILLO', 450, 435, 24, t.muted, 600)
    label(ctx, String(percent) + '%', 450, 531, 132, t.primary, 680)
    const count = 20, filled = Math.round(percent * count / 100)
    for (let i = 0; i < count; i++) {
        rounded(ctx, 111 + i * 34, 624, 26, 22, 5,
            i < filled ? t.colors[Math.floor(i * t.colors.length / count)] : '#FFFFFF15')
    }
    label(ctx, '0', 124, 670, 19, t.muted, 60, 400)
    label(ctx, '100', 770, 670, 19, t.muted, 60, 400)

    rounded(ctx, 65, 733, 770, 60, 15, band)
    label(ctx, result.rango, 450, 763, 30, t.ink, 720)
    rounded(ctx, 65, 812, 770, 77, 18, '#FFFFFF0E', '#FFFFFF19')
    label(ctx, result.frase, 450, 850, 28, '#FFF9F5', 705, 400)
    label(ctx, 'WHATSAPP-BOT', 450, 922, 21, t.muted, 600)
    label(ctx, 'Al azar · No mide orientación sexual', 450, 949, 16, '#BBBDC3', 700, 400)
    return canvas.encode('jpeg', 91)
}

const handler = async (m, e = {}) => {
    const { conn, command } = e
    if (!conn || typeof conn.sendMessage !== 'function' || !m?.isGroup ||
        !String(m.chat || '').endsWith('@g.us')) return
    if (command && String(command).toLowerCase() !== 'gay') return
    const s = state(conn)
    if (!juegosActivos(m.chat)) return aviso(m, conn, s)

    const messageId = m.key?.id || m.id
    const duplicate = messageId ? m.chat + ':' + messageId : ''
    if (duplicate && s.seen.has(duplicate)) return
    if (duplicate) s.seen.set(duplicate, true)

    try {
        const accepted = await enqueue(async () => {
            if (!juegosActivos(m.chat)) return aviso(m, conn, s)
            const t = author(m)
            const meta = await metadata(conn, m.chat, s, e)
            const person = await identity(conn, m, t, meta)
            if (!person) return

            // Se admite una cita/mención propia (también por su alias PN/LID).
            // No se atribuye un resultado de orientación a otra persona.
            const requested = target(m)
            if (requested) {
                const other = await identity(conn, m, requested, meta)
                if (!other || !other.all.some(id => person.all.includes(id))) {
                    if (!juegosActivos(m.chat)) return aviso(m, conn, s)
                    return withTimeout(() => conn.sendMessage(m.chat, {
                        text: '🌈 Cada participante puede usar *.gay* para sortear su propio nivel de brillo. No es un test de orientación sexual.'
                    }, { quoted: m }), 30000)
                }
            }

            const name = await displayName(conn, m, s, person, t)
            if (!juegosActivos(m.chat)) return aviso(m, conn, s)
            const percentage = randomInt(0, 101), result = obtenerResultado(percentage)
            const caption = '🌈 @' + person.who.split('@')[0] +
                '\n✨ Nivel de brillo: *' + percentage + '%*' +
                '\nResultado aleatorio; no mide orientación sexual.'
            let image
            try { image = await render(name, percentage, result) } catch {}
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
                    text: '🌈 Hay muchas solicitudes en espera. Probá de nuevo en unos segundos.'
                }, { quoted: m }), 30000)
            }
        }
    } catch {
        // No repetir el envío ante un fallo de transporte ni llenar la consola.
    }
}

handler.help = ['gay']
handler.tags = ['fun', 'juegos']
handler.command = /^gay$/i
handler.group = true

export default handler
