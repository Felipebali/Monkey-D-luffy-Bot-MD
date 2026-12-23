/**
 * WHATSAPP-BOT | FIDELIDAD ULTRA V3.0 — EMERALD HEART
 * Node.js 24 · Baileys ESM
 * .fiel / .fidelidad / .testfiel | autor, respuesta o mención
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

const KEY = Symbol.for('whatsapp-bot.fidelidad.v3')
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

const TEMA = Object.freeze({
    bg: '#071E1B', glow: '#104C38', emerald: '#66E8AD',
    gold: '#F4D996', muted: '#9ACBB5', ink: '#05221B',
    colors: ['#176D58', '#228E6A', '#33BA89', '#66E8AD', '#F4D996']
})

const NIVELES = [
    [95, 'FIDELIDAD LEGENDARIA', [
        'Cupido desbloqueó un logro legendario.',
        'Corazón de esmeralda, edición limitada.',
        'Nivel legendario desbloqueado.',
        'La joya más rara del reino de Cupido.',
        'El corazón se ganó una estrella dorada.',
        'Se desbloqueó el mejor final de la novela.'
    ]],
    [80, 'NIVEL DIAMANTE', [
        'Cupido está orgulloso de este resultado.',
        'El corazón brilla como un diamante.',
        'Modo romántico premium activado.',
        'La suerte de Cupido está de tu lado.',
        'Se desbloqueó una joya especial.',
        'El corazón está en su mejor temporada.'
    ]],
    [65, 'CORAZÓN ESMERALDA', [
        'El corazón tiene buena energía.',
        'Cupido repartiendo corazones.',
        'Una buena dosis de magia romántica.',
        'El reino de Cupido está de fiesta.',
        'Buena energía para esta aventura.',
        'El corazón encontró su piedra preciosa.'
    ]],
    [50, 'NIVEL EQUILIBRADO', [
        'El corazón está encontrando su equilibrio.',
        'Mitad misterio, mitad romanticismo.',
        'Cupido sigue haciendo sus cálculos.',
        'La balanza romántica está en equilibrio.',
        'El próximo capítulo tiene buena pinta.',
        'Todavía falta una parte de la historia.'
    ]],
    [35, 'MODO MISTERIOSO', [
        'El corazón guarda algunos secretos.',
        'Cupido necesita más información.',
        'Resultado misterioso desbloqueado.',
        'El guion tiene un pequeño misterio.',
        'La brújula romántica está recalculando.',
        'Cupido está buscando el mapa del tesoro.'
    ]],
    [20, 'CUPIDO CONFUNDIDO', [
        'Cupido perdió el manual de instrucciones.',
        'El corazón está recalculando la ruta.',
        'Sistema romántico en actualización.',
        'Cupido está improvisando el capítulo.',
        'La brújula anda dando vueltas.',
        'Hay que esperar al próximo episodio.'
    ]],
    [5, 'CORAZÓN EN PAUSA', [
        'Cupido se fue a tomar unos mates.',
        'Modo romántico temporalmente suspendido.',
        'El corazón necesita una recarga.',
        'La novela se tomó un descanso.',
        'Cupido dejó el arco en modo ahorro.',
        'Hoy toca un capítulo de tranquilidad.'
    ]],
    [0, 'CUPIDO DE VACACIONES', [
        'Cupido acaba de presentar su renuncia.',
        'Error 404: magia romántica no encontrada.',
        'Cupido necesita una actualización.',
        'El arco y las flechas están de descanso.',
        'El laboratorio romántico cerró por hoy.',
        'Cupido se quedó sin batería.'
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
                if (GlobalFonts.registerFromPath(file, 'Fidelidad Roboto')) {
                    f.family = '"Fidelidad Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Fidelidad Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Fidelidad Emoji", "Noto Color Emoji", sans-serif')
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

// Gema facetada original, dibujada directamente en Canvas.
function gem(ctx, x, y, size, t) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / 100, size / 100)
    const outline = [[0,-30],[-22,-49],[-46,-35],[-52,-9],[-36,15],[0,48],[36,15],[52,-9],[46,-35],[22,-49]]
    ctx.beginPath()
    outline.forEach(([px,py], i) => i ? ctx.lineTo(px,py) : ctx.moveTo(px,py))
    ctx.closePath()
    const g = ctx.createLinearGradient(-50,-45,50,48)
    g.addColorStop(0,'#C0FFD8'); g.addColorStop(.45,'#39D39A'); g.addColorStop(1,'#0B8561')
    ctx.fillStyle = g
    ctx.shadowColor = '#63F0BA'
    ctx.shadowBlur = 18
    ctx.fill()
    ctx.shadowBlur = 0
    ctx.lineWidth = 1.3
    ctx.strokeStyle = '#C6FFE1'
    ctx.stroke()
    const facets = [
        [[-46,-35],[-22,-49],[0,-12],'#C2FFE2'],
        [[-52,-9],[-46,-35],[0,-12],'#69F0B4'],
        [[0,-30],[22,-49],[0,-12],'#A4F5CA'],
        [[22,-49],[46,-35],[0,-12],'#50D7A2'],
        [[46,-35],[52,-9],[0,-12],'#1BB58A'],
        [[-52,-9],[-36,15],[0,-12],'#30BD91'],
        [[-36,15],[0,48],[0,-12],'#13966E'],
        [[0,-12],[0,48],[36,15],'#38D1A0'],
        [[0,-12],[36,15],[52,-9],'#17886C']
    ]
    for (const [a,b,c,color] of facets) {
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.closePath()
        ctx.fillStyle = color; ctx.fill()
        ctx.strokeStyle = '#DBFFE34D'; ctx.lineWidth = .7; ctx.stroke()
    }
    ctx.restore()
}

function diamond(ctx,x,y,r,color) {
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
    ctx.fillStyle=color;ctx.fill()
}

async function render(name, percent, result) {
    const t = TEMA, f = fonts()
    const canvas = createCanvas(CONFIG.width, CONFIG.height)
    const ctx = canvas.getContext('2d')
    const bg = ctx.createLinearGradient(0,0,900,1000)
    bg.addColorStop(0,'#174637');bg.addColorStop(.45,t.bg);bg.addColorStop(1,'#081411')
    ctx.fillStyle = bg;ctx.fillRect(0,0,900,1000)
    const halo = ctx.createRadialGradient(450,270,30,450,270,510)
    halo.addColorStop(0,'#28785855');halo.addColorStop(1,'#28785800')
    ctx.fillStyle=halo;ctx.fillRect(0,0,900,1000)
    // Marco doble con detalles geométricos de joyería.
    rounded(ctx,25,25,850,950,33,null,'#D9BA7166')
    rounded(ctx,38,38,824,924,26,'#05171033','#B3DCC527')
    for(const [x,y] of [[51,51],[849,51],[51,949],[849,949]]) diamond(ctx,x,y,5,t.gold)
    for (let i=0;i<8;i++) {
        const y=114+i*103
        diamond(ctx,51,y,2,'#F4D9964D');diamond(ctx,849,y,2,'#F4D9964D')
    }
    label(ctx,'EMERALD HEART',450,93,23,t.gold,700,700)
    ctx.strokeStyle='#F4D99673';ctx.lineWidth=1
    ctx.beginPath();ctx.moveTo(240,113);ctx.lineTo(660,113);ctx.stroke()
    gem(ctx,450,184,106,t)
    diamond(ctx,368,166,5,t.gold);diamond(ctx,538,197,7,t.gold)
    label(ctx,'TEST DE FIDELIDAD',450,285,48,'#F4FFF5',730)
    const visibleName=f.emoji?name:name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu,'').trim()
    label(ctx,visibleName||'Participante',450,345,35,t.muted,730)

    // Medidor de precisión: segmentos horizontales y marcador de posición.
    rounded(ctx,75,389,750,275,24,'#05120F88','#F4D99630')
    label(ctx,'NIVEL DE FIDELIDAD',450,435,23,t.gold,670)
    label(ctx,String(percent)+'%',450,521,120,t.emerald,680)
    const x0=116, y=610, w=668, count=20, filled=Math.round(percent*count/100)
    for(let i=0;i<count;i++){
        const step=w/count
        rounded(ctx,x0+i*step,y,step-5,20,5,i<filled?t.colors[Math.floor(i/4)]:'#FFFFFF15')
    }
    diamond(ctx,x0+percent*(w-5)/100,y-12,5,t.gold)

    // Rango y frase del resultado, sin texto competitivo ni acusaciones reales.
    rounded(ctx,75,699,750,75,19,'#143B2D','#F4D9967A')
    label(ctx,result.rango,450,737,31,t.gold,700)
    rounded(ctx,75,797,750,86,18,'#FFFFFF0A','#FFFFFF19')
    label(ctx,result.frase,450,840,28,'#F6FFF8',705,400)
    label(ctx,'WHATSAPP-BOT',450,920,21,t.muted,600)
    label(ctx,'Resultado aleatorio · Solo diversión',450,946,16,'#A4BAAD',700,400)
    return canvas.encode('jpeg',91)
}

const handler = async (m, e = {}) => {
    const { conn, command } = e
    if (!conn || !m?.isGroup || !String(m.chat || '').endsWith('@g.us')) return
    if (!/^(fiel|fidelidad|testfiel)$/i.test(String(command || ''))) return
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
            const caption = '💚 @' + person.who.split('@')[0]
            let image
            try { image = await render(name, percentage, result) } catch {}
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

handler.help = ['fiel', 'fiel @usuario', 'fidelidad', 'testfiel']
handler.tags = ['fun', 'juego']
handler.command = /^(fiel|fidelidad|testfiel)$/i
handler.group = true

export default handler
