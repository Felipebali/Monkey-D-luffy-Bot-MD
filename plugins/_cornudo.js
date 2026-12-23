/**
 * WHATSAPP-BOT | CORNUDAJE ULTRA V3.0 — HEART METER
 * Node.js 24 · Baileys ESM
 * .cornudo / .cornuda | autor, respuesta o mención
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

const KEY = Symbol.for('whatsapp-bot.cornudaje.v3')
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
    cornudo: {
        title: 'CORNUDO ULTRA', subtitle: 'BROKEN HEART',
        bg: '#170D16', glow: '#5A1928', primary: '#FF6272',
        secondary: '#FFC188', muted: '#CCA6AD',
        colors: ['#702C41', '#A83A51', '#E04B5E', '#FF816E', '#FFC188']
    },
    cornuda: {
        title: 'CORNUDA ULTRA', subtitle: 'PINK HEART',
        bg: '#180D27', glow: '#54234F', primary: '#F58DCC',
        secondary: '#D9BAFF', muted: '#C0ACD3',
        colors: ['#7839A4', '#A54FBC', '#CE64CC', '#EE7FBF', '#D9BAFF']
    }
}

const NIVELES = [
    [95, 'DRAMA LEGENDARIO', [
        'Cupido acaba de presentar su renuncia.',
        'Netflix quiere los derechos de esta novela.',
        'Se desbloqueó el final secreto.',
        'Cupido perdió la conexión con el servidor.',
        'Esto merece una temporada y un especial.',
        'Hasta el narrador pidió vacaciones.'
    ]],
    [80, 'DRAMA SUPREMO', [
        'Hay material para cinco temporadas.',
        'Cupido necesita vacaciones urgentes.',
        'El corazón activó el modo avión.',
        'La novela acaba de ponerse interesante.',
        'El guionista está trabajando horas extra.',
        'Que alguien traiga los pochoclos.'
    ]],
    [65, 'MODO TELENOVELA', [
        'Falta la música dramática de fondo.',
        'Cupido está improvisando el guion.',
        'Continuará en el próximo capítulo.',
        'El drama viene con publicidad incluida.',
        'Se viene un salto en el rating.',
        'La novela tiene renovación asegurada.'
    ]],
    [50, 'MISTERIO ROMÁNTICO', [
        'Cupido sigue haciendo sus cálculos.',
        'Mitad romanticismo, mitad misterio.',
        'El corazón está recalculando la ruta.',
        'Se viene un giro inesperado.',
        'El suspenso está mejor que el final.',
        'Ni el guionista sabe cómo termina.'
    ]],
    [35, 'DRAMA MODERADO', [
        'Cupido todavía tiene todo bajo control.',
        'El guion necesita algunos ajustes.',
        'El corazón está instalando actualizaciones.',
        'La novela está en pausa comercial.',
        'Por ahora se salva el protagonista.',
        'Un poquito de suspenso no hace mal.'
    ]],
    [20, 'MODO TRANQUILO', [
        'Cupido se fue a tomar unos mates.',
        'Hoy no hay presupuesto para el drama.',
        'El corazón funciona con normalidad.',
        'La novela se tomó el día libre.',
        'Hasta el rating está de descanso.',
        'Todo tranqui por este capítulo.'
    ]],
    [5, 'ESCUDO ROMÁNTICO', [
        'Protección premium activada.',
        'Cupido desbloqueó el escudo legendario.',
        'El drama no tiene acceso al servidor.',
        'Corazón blindado, edición especial.',
        'Activaste el modo antifantasmas.',
        'El drama sigue esperando en la puerta.'
    ]],
    [0, 'ANTIDRAMA LEGENDARIO', [
        'Error 404: drama no encontrado.',
        'Cupido completó todas las misiones.',
        'El drama quedó fuera de servicio.',
        'Modo tranquilidad absoluta desbloqueado.',
        'El corazón tiene protección de fábrica.',
        'Hoy gana la paz mental.'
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
                if (GlobalFonts.registerFromPath(file, 'Cornudaje Roboto')) {
                    f.family = '"Cornudaje Roboto", "DejaVu Sans", Arial, sans-serif'
                    break
                }
            } catch {}
        }
    }
    const locations = [
        path.resolve('NotoColorEmoji.ttf'), path.resolve('fonts/NotoColorEmoji.ttf'),
        path.resolve('assets/fonts/NotoColorEmoji.ttf'), path.resolve('media/fonts/NotoColorEmoji.ttf'),
        path.resolve('src/fonts/NotoColorEmoji.ttf'), '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
    ]
    for (const file of locations) {
        try {
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Cornudaje Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Cornudaje Emoji", "Noto Color Emoji", sans-serif')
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

function heart(ctx, x, y, size, theme, broken) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / 100, size / 100)
    const grad = ctx.createLinearGradient(-45, -45, 42, 45)
    grad.addColorStop(0, theme.secondary)
    grad.addColorStop(1, theme.primary)
    ctx.shadowColor = theme.primary
    ctx.shadowBlur = 18
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.moveTo(0, 42)
    ctx.bezierCurveTo(-9, 33, -49, 10, -49, -16)
    ctx.bezierCurveTo(-49, -43, -17, -49, 0, -27)
    ctx.bezierCurveTo(17, -49, 49, -43, 49, -16)
    ctx.bezierCurveTo(49, 10, 9, 33, 0, 42)
    ctx.closePath()
    ctx.fill()
    ctx.shadowBlur = 0
    if (broken) {
        ctx.beginPath()
        ctx.moveTo(6, -35)
        ctx.lineTo(-11, -9)
        ctx.lineTo(8, 1)
        ctx.lineTo(-7, 17)
        ctx.lineTo(1, 42)
        ctx.strokeStyle = theme.bg
        ctx.lineWidth = 6
        ctx.lineCap = 'round'
        ctx.lineJoin = 'round'
        ctx.stroke()
    }
    ctx.restore()
}

async function render(name, percent, kind, result) {
    const t = TEMAS[kind], f = fonts()
    const canvas = createCanvas(CONFIG.width, CONFIG.height)
    const ctx = canvas.getContext('2d')
    const bg = ctx.createLinearGradient(0, 0, 850, 1000)
    bg.addColorStop(0, t.glow)
    bg.addColorStop(0.48, t.bg)
    bg.addColorStop(1, '#0C0B13')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height)
    const spot = ctx.createRadialGradient(450, 440, 30, 450, 440, 420)
    spot.addColorStop(0, t.glow + '88')
    spot.addColorStop(1, t.bg + '00')
    ctx.fillStyle = spot
    ctx.fillRect(0, 0, 900, 1000)

    // Textura geométrica discreta: no tapa el texto.
    ctx.strokeStyle = '#FFFFFF08'
    ctx.lineWidth = 1
    for (let i = -1000; i < 950; i += 75) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 1000, 1000); ctx.stroke()
    }
    rounded(ctx, 30, 30, 840, 940, 38, '#09081144', '#FFFFFF18')
    label(ctx, t.subtitle, 450, 79, 22, t.secondary, 700, 700)
    heart(ctx, 450, 144, 68, t, kind === 'cornudo')
    label(ctx, t.title, 450, 222, 54, '#FFF7FC')

    const visibleName = f.emoji ? name : name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu, '').trim()
    label(ctx, visibleName || 'Participante', 450, 287, 35, t.muted, 710)
    // Reloj de porcentaje: arco animado visualmente por su degradado.
    const radius = 175, start = Math.PI * 0.78, sweep = Math.PI * 1.44
    ctx.lineCap = 'round'
    ctx.lineWidth = 18
    ctx.strokeStyle = '#FFFFFF15'
    ctx.beginPath(); ctx.arc(450, 511, radius, start, start + sweep); ctx.stroke()
    if (percent > 0) {
        const arc = ctx.createLinearGradient(275, 0, 625, 0)
        arc.addColorStop(0, t.primary); arc.addColorStop(1, t.secondary)
        ctx.strokeStyle = arc
        ctx.beginPath(); ctx.arc(450, 511, radius, start, start + sweep * percent / 100); ctx.stroke()
    }
    label(ctx, String(percent) + '%', 450, 498, 119, '#FFF7FC', 330)
    label(ctx, 'NIVEL DE DRAMA', 450, 571, 20, t.muted, 320)
    label(ctx, '0', 295, 672, 20, t.muted, 70, 400)
    label(ctx, '100', 605, 672, 20, t.muted, 70, 400)

    const count = 20, filled = Math.round(percent * count / 100)
    for (let i = 0; i < count; i++) {
        rounded(ctx, 90 + i * 36, 713, 29, 13, 5,
            i < filled ? t.colors[Math.floor(i / 4)] : '#FFFFFF18')
    }
    label(ctx, result.rango, 450, 780, 34, t.secondary, 730)
    rounded(ctx, 70, 817, 760, 72, 18, '#FFFFFF0E', '#FFFFFF19')
    label(ctx, result.frase, 450, 852, 28, '#FFF5FA', 707, 400)
    label(ctx, 'WHATSAPP-BOT', 450, 923, 21, t.muted, 600)
    label(ctx, 'Resultado aleatorio · Solo diversión', 450, 949, 16, '#B7ACBD', 700, 400)

    // El encoder asíncrono evita comprimir JPEG en el hilo principal.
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
            const caption = (kind === 'cornuda' ? '💗' : '💔') + ' @' + person.who.split('@')[0]
            let image
            try { image = await render(name, percentage, kind, result) } catch {}
            if (!juegosActivos(m.chat)) return aviso(m, conn, s, prefix)
            const content = image?.length
                ? { image, caption, mentions: [person.who] }
                : { text: caption + '\n*' + percentage + '% · ' + result.rango + '*\n_' +
                    result.frase + '_\nResultado aleatorio · Solo diversión', mentions: [person.who] }
            await conn.sendMessage(m.chat, content, { quoted: m })
        })
    } catch {
        // No repetir el envío ante un fallo de transporte ni inundar la consola.
    }
}

handler.help = ['cornudo', 'cornuda', 'cornudo @usuario', 'cornuda @usuario']
handler.tags = ['fun', 'juego']
handler.command = /^(cornudo|cornuda)$/i
handler.group = true

export default handler
