/**
 * WHATSAPP-BOT | FEALDAD ULTRA V3.0 — MEME LAB
 * Node.js 24 · Baileys ESM
 * .feo / .fea | autor, respuesta o mención
 * Resultado aleatorio, exclusivamente en grupos.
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

const KEY = Symbol.for('whatsapp-bot.fealdad.v3')
if (!globalThis[KEY]) globalThis[KEY] = {
    sockets: new WeakMap(), active: 0, queue: [], fonts: null
}
const mem = globalThis[KEY]
const cache = (max, ttl) => new LRUCache({ max, ttl })

function state(conn) {
    let s = mem.sockets.get(conn)
    if (!s) {
        s = {
            notices: cache(5000, 15000),
            seen: cache(12000, 120000),
            groups: cache(200, CONFIG.metadataTTL),
            names: cache(3000, CONFIG.nameTTL),
            pending: new Map()
        }
        mem.sockets.set(conn, s)
    }
    return s
}

const TEMAS = {
    feo: {
        title: 'TEST DE FEO', subtitle: 'MEME LAB',
        bg: '#102011', glow: '#314918', primary: '#C7F85C',
        secondary: '#F4E979', muted: '#B3C4A9', ink: '#0E1A10',
        colors: ['#4D7434', '#749D3B', '#A3D749', '#C7F85C', '#F4E979']
    },
    fea: {
        title: 'TEST DE FEA', subtitle: 'PINK MEME LAB',
        bg: '#20102B', glow: '#4F2357', primary: '#F3A1EB',
        secondary: '#F6D6A6', muted: '#D2B6D8', ink: '#220E28',
        colors: ['#8B4EA0', '#AF64BE', '#D77ADD', '#F3A1EB', '#F6D6A6']
    }
}

const NIVELES = [
    [95, 'CAOS LEGENDARIO', [
        'El filtro pidió vacaciones.',
        'Modo meme legendario desbloqueado.',
        'La cámara necesita reiniciarse.',
        'El algoritmo pidió un recreo.',
        'Se desbloqueó el meme secreto.',
        'La selfie se volvió un evento mundial.'
    ]],
    [80, 'MEME SUPREMO', [
        'El filtro de Instagram se rindió.',
        'Demasiado poder para una selfie.',
        'La cámara activó el modo emergencia.',
        'La producción necesita otro capítulo.',
        'El algoritmo encontró oro puro.',
        'Se rompió el medidor de memes.'
    ]],
    [65, 'MODO HALLOWEEN', [
        'Halloween llegó antes de tiempo.',
        'La cámara tiene problemas técnicos.',
        'Una selfie digna de convertirse en meme.',
        'El filtro activó efectos especiales.',
        'Hay presupuesto para una película.',
        'El laboratorio se tomó un descanso.'
    ]],
    [50, 'MEME PROFESIONAL', [
        'Mitad selfie, mitad meme.',
        'La cámara está procesando el resultado.',
        'El filtro necesita una actualización.',
        'El editor encontró su próximo proyecto.',
        'El meme ya tiene representante.',
        'La cámara está improvisando.'
    ]],
    [35, 'MODO SOSPECHOSO', [
        'El espejo está haciendo sus cálculos.',
        'La cámara todavía tiene algunas dudas.',
        'Modo meme en desarrollo.',
        'El científico pidió otra ronda.',
        'Hay un giro en el guion.',
        'El filtro está pensando la respuesta.'
    ]],
    [20, 'MEME PRINCIPIANTE', [
        'Todavía queda mucho por desbloquear.',
        'El filtro funciona perfectamente.',
        'La cámara aprobó el resultado.',
        'Tutorial de memes completado.',
        'El algoritmo sigue bastante tranquilo.',
        'La selfie pasó el control de calidad.'
    ]],
    [5, 'MODO PREMIUM', [
        'La cámara está de celebración.',
        'El filtro no tiene trabajo hoy.',
        'Modo selfie premium desbloqueado.',
        'La cámara pidió un autógrafo.',
        'Filtro de lujo incluido.',
        'El laboratorio dio luz verde.'
    ]],
    [0, 'ERROR DEL SISTEMA', [
        'Error 404: meme no encontrado.',
        'El sistema se quedó sin bromas.',
        'La cámara acaba de dar un aprobado.',
        'No se detectó ningún meme.',
        'El medidor está de vacaciones.',
        'La selfie se salvó del laboratorio.'
    ]]
]

function nivel(porcentaje) {
    const [, rango, frases] = NIVELES.find(item => porcentaje >= item[0])
    return { rango, frase: frases[randomInt(frases.length)] }
}

function juegosActivos(chat) {
    const g = global.db?.data?.chats?.[chat]
    return Boolean(g?.games && g.juegos !== false)
}

async function aviso(m, conn, s, prefix) {
    if (s.notices.has(m.chat)) return
    s.notices.set(m.chat, true)
    try {
        await conn.sendMessage(m.chat, {
            text: '🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *' +
                prefix + 'juegos* para activarlos.'
        }, { quoted: m })
    } catch {}
}

// No hay cooldown del juego: se ordenan las solicitudes concurrentes.
function pump() {
    while (mem.active < CONFIG.concurrency && mem.queue.length) {
        const task = mem.queue.shift()
        clearTimeout(task.timer)
        mem.active += 1
        Promise.resolve().then(task.run).then(task.resolve, task.reject).finally(() => {
            mem.active -= 1
            pump()
        })
    }
}

function enqueue(run) {
    if (mem.queue.length >= CONFIG.maxPending) return Promise.resolve()
    return new Promise((resolve, reject) => {
        const task = { run, resolve, reject, timer: null }
        task.timer = setTimeout(() => {
            const index = mem.queue.indexOf(task)
            if (index !== -1) {
                mem.queue.splice(index, 1)
                resolve()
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
    const refs = ids(m.sender, m.key?.participant, m.key?.participantAlt, m.senderAlt,
        jid(m.senderPn, 's.whatsapp.net'), jid(m.senderLid, 'lid'))
    return { refs: compatible(refs) ? refs : refs.slice(0, 1), name: m.pushName }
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
                if (GlobalFonts.registerFromPath(file, 'Fealdad Roboto')) {
                    f.family = '"Fealdad Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Fealdad Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Fealdad Emoji", "Noto Color Emoji", sans-serif')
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

// Cámara ilustrada por Canvas, sin depender de emojis ni recursos externos.
function camera(ctx, x, y, t) {
    ctx.save()
    ctx.translate(x, y)
    rounded(ctx, -58, -32, 116, 76, 17, t.primary)
    rounded(ctx, -27, -47, 53, 20, 7, t.primary)
    ctx.beginPath()
    ctx.arc(0, 5, 29, 0, Math.PI * 2)
    ctx.fillStyle = t.ink
    ctx.fill()
    ctx.beginPath()
    ctx.arc(0, 5, 22, 0, Math.PI * 2)
    ctx.fillStyle = t.secondary
    ctx.fill()
    ctx.beginPath()
    ctx.arc(-5, 0, 10, 0, Math.PI * 2)
    ctx.fillStyle = t.ink
    ctx.fill()
    rounded(ctx, 34, -21, 12, 9, 3, t.ink)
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

async function render(name, percent, kind, result) {
    const t = TEMAS[kind], f = fonts()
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
    rounded(ctx, 61, 61, 778, 66, 18, t.primary)
    label(ctx, t.subtitle, 450, 94, 28, t.ink, 680)

    camera(ctx, 450, 189, t)
    label(ctx, t.title, 450, 275, 55, '#FAFAF5', 760)
    const visibleName = f.emoji ? name : name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu, '').trim()
    label(ctx, visibleName || 'Participante', 450, 331, 35, t.muted, 715)

    // Visor central, porcentaje grande e indicador segmentado.
    rounded(ctx, 64, 381, 772, 322, 23, '#080B12AA', '#FFFFFF18')
    corner(ctx, 83, 400, 1, 1, t.primary)
    corner(ctx, 817, 400, -1, 1, t.primary)
    corner(ctx, 83, 684, 1, -1, t.primary)
    corner(ctx, 817, 684, -1, -1, t.primary)
    label(ctx, 'ÍNDICE MEME', 450, 435, 24, t.muted, 600)
    label(ctx, String(percent) + '%', 450, 531, 132, t.primary, 680)
    const count = 20, filled = Math.round(percent * count / 100)
    for (let i = 0; i < count; i++) {
        rounded(ctx, 111 + i * 34, 624, 26, 22, 5,
            i < filled ? t.colors[Math.floor(i / 4)] : '#FFFFFF15')
    }
    label(ctx, '0', 124, 670, 19, t.muted, 60, 400)
    label(ctx, '100', 770, 670, 19, t.muted, 60, 400)

    rounded(ctx, 65, 733, 770, 60, 15, t.primary)
    label(ctx, result.rango, 450, 763, 30, t.ink, 720)
    rounded(ctx, 65, 812, 770, 77, 18, '#FFFFFF0E', '#FFFFFF19')
    label(ctx, result.frase, 450, 850, 28, '#FFF9F5', 705, 400)
    label(ctx, 'WHATSAPP-BOT', 450, 922, 21, t.muted, 600)
    label(ctx, 'Resultado aleatorio · Solo diversión', 450, 949, 16, '#BBBDC3', 700, 400)
    return canvas.encode('jpeg', 91)
}

const handler = async (m, e = {}) => {
    const { conn, command } = e
    if (!conn || !m?.isGroup || !String(m.chat || '').endsWith('@g.us')) return
    const kind = String(command || '').toLowerCase()
    if (!Object.prototype.hasOwnProperty.call(TEMAS, kind)) return
    const s = state(conn), prefix = e.usedPrefix || '.'
    if (!juegosActivos(m.chat)) return aviso(m, conn, s, prefix)

    const messageId = m.key?.id || m.id
    const duplicate = messageId ? m.chat + ':' + messageId : ''
    if (duplicate && s.seen.has(duplicate)) return
    if (duplicate) s.seen.set(duplicate, true)
    try {
        return await enqueue(async () => {
            if (!juegosActivos(m.chat)) return aviso(m, conn, s, prefix)
            const t = target(m)
            const meta = await metadata(conn, m.chat, s, e)
            const person = await identity(conn, m, t, meta)
            if (!person) return
            const name = await displayName(conn, m, s, person, t)
            if (!juegosActivos(m.chat)) return aviso(m, conn, s, prefix)
            const percentage = randomInt(0, 101), result = nivel(percentage)
            const caption = (kind === 'fea' ? '🙈' : '😹') + ' @' + person.who.split('@')[0]
            let image
            try { image = await render(name, percentage, kind, result) } catch {}
            if (!juegosActivos(m.chat)) return aviso(m, conn, s, prefix)
            const content = image?.length
                ? { image, caption, mentions: [person.who] }
                : { text: caption + '\n*' + percentage + '% · ' + result.rango + '*\n_' +
                    result.frase + '_\nResultado aleatorio · Solo diversión', mentions: [person.who] }
            await withTimeout(() => conn.sendMessage(m.chat, content, { quoted: m }), 30000)
        })
    } catch {
        // No repetir el envío ante un fallo de transporte ni inundar la consola.
    }
}

handler.help = ['feo', 'fea', 'feo @usuario', 'fea @usuario']
handler.tags = ['fun', 'juego']
handler.command = /^(feo|fea)$/i
handler.group = true

export default handler
