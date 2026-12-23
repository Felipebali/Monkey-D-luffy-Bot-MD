/**
 * WHATSAPP-BOT | INFIEL ULTRA V3.0 — DARK RUBY
 * Node.js 24 · Baileys ESM
 * .infiel | autor, respuesta o mención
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

const KEY = Symbol.for('whatsapp-bot.infiel.v3')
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
    bg: '#1B0A16', glow: '#571C3A', ruby: '#FF7C92',
    violet: '#E7B2FF', muted: '#D5A6BA', ink: '#210C1C',
    colors: ['#703165', '#AC478C', '#E15B9E', '#FF7C92', '#FFD0C0']
})

const NIVELES = [
    [
        95,
        "TENTACIÓN LEGENDARIA",
        [
            "¡Cupido acaba de desinstalar WhatsApp!",
            "Netflix quiere los derechos de esta novela.",
            "¡El drama desbloqueó su nivel máximo!",
            "Cupido presentó su renuncia definitiva.",
            "¡Se desbloqueó el final secreto de la novela!",
            "El guionista pidió vacaciones indefinidas.",
            "La novela agotó su presupuesto de drama.",
            "Hasta el narrador pidió un descanso."
        ]
    ],
    [
        80,
        "TENTACIÓN SUPREMA",
        [
            "¡Cupido necesita refuerzos!",
            "Tenemos material para cinco temporadas.",
            "El corazón activó el modo incógnito.",
            "Cupido perdió el manual de instrucciones.",
            "¡Que alguien llame al director de la novela!",
            "La serie acaba de renovar contrato.",
            "El guion necesita un especial de dos horas.",
            "El drama está batiendo récords."
        ]
    ],
    [
        65,
        "MODO TELENOVELA",
        [
            "Falta la música dramática de fondo.",
            "Cupido está improvisando el guion.",
            "El corazón necesita una actualización.",
            "¡Continuará en el próximo capítulo!",
            "La novela viene con escenas eliminadas.",
            "El capítulo terminó con suspenso.",
            "Que alguien traiga los pochoclos.",
            "El director pidió una segunda toma."
        ]
    ],
    [
        50,
        "CORAZÓN MISTERIOSO",
        [
            "Cupido todavía está haciendo los cálculos.",
            "Mitad romance, mitad misterio.",
            "El corazón está recalculando la ruta.",
            "La historia necesita otro capítulo.",
            "Cupido tiene demasiadas pestañas abiertas.",
            "Todavía falta una pieza del rompecabezas.",
            "El misterio sigue en producción.",
            "El próximo episodio trae novedades."
        ]
    ],
    [
        35,
        "TENTACIÓN MODERADA",
        [
            "El corazón sigue en mantenimiento.",
            "Cupido mantiene la situación bajo control.",
            "La novela está en pausa comercial.",
            "El romanticismo necesita un reinicio.",
            "Todavía queda batería para el amor.",
            "La novela volvió de la publicidad.",
            "El corazón pidió un reinicio suave.",
            "El guion sigue siendo un misterio."
        ]
    ],
    [
        20,
        "CORAZÓN TRANQUILO",
        [
            "Cupido se fue a tomar unos mates.",
            "Hoy no hay presupuesto para el drama.",
            "El corazón funciona con normalidad.",
            "Modo tranquilidad activado.",
            "La novela fue suspendida por falta de drama.",
            "La banda sonora está en modo tranquilo.",
            "Cupido apagó las notificaciones.",
            "El drama se tomó el día libre."
        ]
    ],
    [
        5,
        "ESCUDO DE FIDELIDAD",
        [
            "¡Protección romántica premium activada!",
            "Cupido desbloqueó el escudo legendario.",
            "Corazón blindado, edición especial.",
            "El drama no tiene acceso al servidor.",
            "Sistema romántico funcionando al máximo.",
            "El escudo está funcionando de lujo.",
            "Cupido desbloqueó protección especial.",
            "El drama sigue esperando afuera."
        ]
    ],
    [
        0,
        "FIDELIDAD LEGENDARIA",
        [
            "Error 404: tentación no encontrada.",
            "¡Cupido completó todas las misiones!",
            "Modo corazón de acero desbloqueado.",
            "El drama quedó fuera de servicio.",
            "¡Cupido te entrega su medalla de oro!",
            "La paz mental se llevó el trofeo.",
            "Cupido tiene el día libre.",
            "La novela terminó con un final tranquilo."
        ]
    ]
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
                if (GlobalFonts.registerFromPath(file, 'Infiel Roboto')) {
                    f.family = '"Infiel Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Infiel Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Infiel Emoji", "Noto Color Emoji", sans-serif')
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

// Rubí partido, construido con facetas y un espacio central.
function ruby(ctx,x,y,size,t) {
    ctx.save();ctx.translate(x,y);ctx.scale(size/100,size/100)
    const left=[[-5,-26],[-22,-48],[-44,-35],[-53,-10],[-37,16],[-2,48],[-13,15],[0,1],[-14,-11]]
    const right=[[4,-29],[22,-48],[45,-35],[53,-10],[37,16],[6,48],[-3,17],[11,-1],[-2,-13]]
    function polygon(points,fill,edge){
        ctx.beginPath();points.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath()
        ctx.fillStyle=fill;ctx.fill()
        if(edge){ctx.strokeStyle=edge;ctx.lineWidth=.8;ctx.stroke()}
    }
    const g=ctx.createLinearGradient(-58,-30,50,45)
    g.addColorStop(0,'#FFE0E3');g.addColorStop(.45,'#FF6280');g.addColorStop(1,'#A93CE0')
    ctx.shadowColor='#FF4B86';ctx.shadowBlur=15
    polygon(left,g,'#FFE2E8');polygon(right,g,'#FFD0F4')
    ctx.shadowBlur=0
    const facets=[
        [[-22,-48],[-44,-35],[-14,-11],'#FFC2C6'],
        [[-44,-35],[-53,-10],[-14,-11],'#FF8397'],
        [[-53,-10],[-37,16],[-14,-11],'#E74E76'],
        [[-37,16],[-2,48],[-13,15],'#C03D75'],
        [[22,-48],[45,-35],[-2,-13],'#FDC5F6'],
        [[45,-35],[53,-10],[11,-1],'#E893F4'],
        [[53,-10],[37,16],[11,-1],'#C667EA'],
        [[37,16],[6,48],[-3,17],'#9A42C9']
    ]
    for(const [a,b,c,color] of facets)polygon([a,b,c],color,'#FFFFFF30')
    ctx.restore()
}
function diamond(ctx,x,y,r,color) {
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath()
    ctx.fillStyle=color;ctx.fill()
}
async function render(name, percent, result) {
    const t=TEMA,f=fonts(),canvas=createCanvas(CONFIG.width,CONFIG.height),ctx=canvas.getContext('2d')
    const bg=ctx.createLinearGradient(0,0,900,1000)
    bg.addColorStop(0,'#491A34');bg.addColorStop(.52,t.bg);bg.addColorStop(1,'#100D1B')
    ctx.fillStyle=bg;ctx.fillRect(0,0,900,1000)
    const halo=ctx.createRadialGradient(450,240,25,450,240,490)
    halo.addColorStop(0,'#B4447955');halo.addColorStop(1,'#B4447900')
    ctx.fillStyle=halo;ctx.fillRect(0,0,900,1000)
    rounded(ctx,25,25,850,950,33,null,'#FF9BBB66')
    rounded(ctx,38,38,824,924,26,'#170A1A33','#F2B6FF28')
    for(const [x,y] of [[51,51],[849,51],[51,949],[849,949]])diamond(ctx,x,y,5,t.violet)
    label(ctx,'DARK RUBY',450,91,23,t.violet,700)
    ctx.strokeStyle='#F4B2D64D';ctx.lineWidth=1
    ctx.beginPath();ctx.moveTo(290,113);ctx.lineTo(610,113);ctx.stroke()
    ruby(ctx,450,184,112,t)
    diamond(ctx,366,165,5,t.ruby);diamond(ctx,537,195,7,t.violet)
    label(ctx,'TEST DE INFIDELIDAD',450,285,48,'#FFF4F8',730)
    const visibleName=f.emoji?name:name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu,'').trim()
    label(ctx,visibleName||'Participante',450,345,35,t.muted,730)
    // Zona central distinta: gradiente ascendente y escala de puntuación.
    rounded(ctx,75,389,750,275,24,'#140B1DAA','#FFB5D530')
    label(ctx,'NIVEL DE TENTACIÓN',450,435,23,t.violet,680)
    label(ctx,String(percent)+'%',450,521,120,t.ruby,680)
    const x0=115,w=670,y=609
    rounded(ctx,x0,y,w,22,11,'#FFFFFF13')
    if(percent>0){
        const fill=ctx.createLinearGradient(x0,y,x0+w,y)
        fill.addColorStop(0,'#9E52D3');fill.addColorStop(.55,'#DB65AC');fill.addColorStop(1,'#FF947F')
        rounded(ctx,x0,y,w*percent/100,22,Math.min(11,w*percent/200),fill)
    }
    for(let i=1;i<5;i++){
        const x=x0+i*w/5
        ctx.strokeStyle='#21101D66';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y+3);ctx.lineTo(x,y+19);ctx.stroke()
    }
    diamond(ctx,x0+w*percent/100,y-11,5,t.violet)
    rounded(ctx,75,699,750,75,19,'#422035','#FFB2CE73')
    label(ctx,result.rango,450,737,31,t.violet,700)
    rounded(ctx,75,797,750,86,18,'#FFFFFF0A','#FFFFFF19')
    label(ctx,result.frase,450,840,28,'#FFF3FA',705,400)
    label(ctx,'WHATSAPP-BOT',450,920,21,t.muted,600)
    label(ctx,'Resultado aleatorio · Solo diversión',450,946,16,'#CBADBF',700,400)
    return canvas.encode('jpeg',91)
}

const handler = async (m, e = {}) => {
    const { conn, command } = e
    if (!conn || !m?.isGroup || !String(m.chat || '').endsWith('@g.us')) return
    if (!/^infiel$/i.test(String(command || ''))) return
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
            const caption = '💔 @' + person.who.split('@')[0]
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

handler.help = ['infiel', 'infiel @usuario']
handler.tags = ['fun', 'juego']
handler.command = /^infiel$/i
handler.group = true

export default handler
