/**
 * WHATSAPP-BOT | BELLEZA ULTRA V3.0 — ROYAL CHARM
 * Node.js 24 · Baileys ESM
 * .lindo / .linda | autor, respuesta o mención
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

const KEY = Symbol.for('whatsapp-bot.belleza.v3')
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
    lindo:{
        title:'TEST DE LINDO',subtitle:'SAPPHIRE EDITION',bg:'#101A31',glow:'#193C62',
        primary:'#7CCAFF',secondary:'#F6DEA0',muted:'#B6CBE3',ink:'#102039',
        colors:['#4068A8','#4D8BCC','#64B8EB','#7CCAFF','#F6DEA0']
    },
    linda:{
        title:'TEST DE LINDA',subtitle:'ROSE EDITION',bg:'#29152F',glow:'#643554',
        primary:'#F6A7D4',secondary:'#FAD8E8',muted:'#DBC1D8',ink:'#311A37',
        colors:['#92539B','#BA6FBD','#DD8BC7','#F6A7D4','#FAD8E8']
    }
}
const FRASES = {
    "lindo": [
        [
            95,
            "CELESTIAL",
            [
                "¡Fachero legendario!",
                "Rompecorazones nivel celestial",
                "La facha tiene nombre y apellido",
                "El universo te puso todas las estrellas.",
                "Se desbloqueó la edición de lujo.",
                "El encanto llegó a otra galaxia."
            ]
        ],
        [
            80,
            "LEGENDARIO",
            [
                "Fachero facherito",
                "Demasiado estilo para este grupo",
                "Rompecorazones profesional",
                "El estilo se robó el espectáculo.",
                "Hasta el brillo pidió un autógrafo.",
                "La elegancia está de celebración."
            ]
        ],
        [
            65,
            "PREMIUM",
            [
                "La facha nunca se pierde",
                "Irresistible y con estilo propio",
                "Todo un galán certificado",
                "La pasarela tiene una estrella nueva.",
                "Estilo con sello propio.",
                "La actitud ilumina cualquier día."
            ]
        ],
        [
            50,
            "ESPECIAL",
            [
                "La actitud hace la diferencia",
                "Fachero en pleno desarrollo",
                "Mucho encanto y personalidad",
                "El encanto nunca necesita un filtro.",
                "La personalidad se lleva el premio.",
                "Cada detalle tiene su magia."
            ]
        ],
        [
            35,
            "ENCANTADOR",
            [
                "El estilo viene de fábrica",
                "La facha está despertando",
                "Un encanto muy particular",
                "La mejor versión siempre es la propia.",
                "El estilo no pasa de moda.",
                "Una chispa que ilumina el día."
            ]
        ],
        [
            20,
            "BRILLANTE",
            [
                "Modo fachero en entrenamiento",
                "La personalidad suma puntos",
                "La facha se está cargando",
                "El medidor solo está jugando.",
                "El encanto va mucho más allá del número.",
                "La actitud hace brillar todo."
            ]
        ],
        [
            5,
            "ÚNICO",
            [
                "Facha en modo ahorro de energía",
                "El encanto sigue intacto",
                "Actualización de facha pendiente",
                "La elegancia tiene días tranquilos.",
                "El estilo no necesita una puntuación.",
                "El medidor está en modo descanso."
            ]
        ],
        [
            0,
            "ÚNICO",
            [
                "El medidor necesita vacaciones",
                "La facha no se mide en números",
                "Error del universo, sobra estilo",
                "Ningún número puede medir tu valor.",
                "El juego no define tu encanto.",
                "El universo se quedó sin medidor."
            ]
        ]
    ],
    "linda": [
        [
            95,
            "CELESTIAL",
            [
                "¡Belleza nivel celestial!",
                "Una reina de otro planeta",
                "Demasiado brillo para el universo",
                "El universo te puso todas las estrellas.",
                "Se desbloqueó la edición de lujo.",
                "El encanto llegó a otra galaxia."
            ]
        ],
        [
            80,
            "LEGENDARIA",
            [
                "Una diosa con encanto natural",
                "Tan linda que ilumina el chat",
                "Pura elegancia y belleza",
                "El estilo se robó el espectáculo.",
                "Hasta el brillo pidió un autógrafo.",
                "La elegancia está de celebración."
            ]
        ],
        [
            65,
            "PREMIUM",
            [
                "Hermosa y con estilo propio",
                "Una sonrisa que ilumina todo",
                "Brillando como una estrella",
                "La pasarela tiene una estrella nueva.",
                "Estilo con sello propio.",
                "La actitud ilumina cualquier día."
            ]
        ],
        [
            50,
            "ESPECIAL",
            [
                "Mucho encanto y personalidad",
                "Una belleza muy especial",
                "Elegancia en cada detalle",
                "El encanto nunca necesita un filtro.",
                "La personalidad se lleva el premio.",
                "Cada detalle tiene su magia."
            ]
        ],
        [
            35,
            "ENCANTADORA",
            [
                "El encanto nunca desaparece",
                "Una estrella que está despertando",
                "Brillando a su propia manera",
                "La mejor versión siempre es la propia.",
                "El estilo no pasa de moda.",
                "Una chispa que ilumina el día."
            ]
        ],
        [
            20,
            "BRILLANTE",
            [
                "La belleza está en los detalles",
                "Modo princesa en entrenamiento",
                "El brillo se está cargando",
                "El medidor solo está jugando.",
                "El encanto va mucho más allá del número.",
                "La actitud hace brillar todo."
            ]
        ],
        [
            5,
            "ÚNICA",
            [
                "Belleza en modo ahorro de energía",
                "El encanto sigue intacto",
                "Actualización de brillo pendiente",
                "La elegancia tiene días tranquilos.",
                "El estilo no necesita una puntuación.",
                "El medidor está en modo descanso."
            ]
        ],
        [
            0,
            "ÚNICA",
            [
                "El medidor no entiende de belleza",
                "La belleza no se mide en números",
                "Error del universo, sobra encanto",
                "Ningún número puede medir tu valor.",
                "El juego no define tu encanto.",
                "El universo se quedó sin medidor."
            ]
        ]
    ]
}
function nivel(porcentaje,tipo){
    const [,rango,frases]=FRASES[tipo].find(item=>porcentaje>=item[0])
    return {rango,frase:frases[randomInt(frases.length)]}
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
                if (GlobalFonts.registerFromPath(file, 'Belleza Roboto')) {
                    f.family = '"Belleza Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Belleza Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Belleza Emoji", "Noto Color Emoji", sans-serif')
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

function spark(ctx,x,y,r,color){
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x+r*.12,y-r*.13,x+r,y)
    ctx.quadraticCurveTo(x+r*.13,y+r*.12,x,y+r)
    ctx.quadraticCurveTo(x-r*.13,y+r*.12,x-r,y)
    ctx.quadraticCurveTo(x-r*.12,y-r*.13,x,y-r);ctx.closePath()
    ctx.fillStyle=color;ctx.fill()
}
function jewel(ctx,x,y,size,t,kind){
    ctx.save();ctx.translate(x,y);ctx.scale(size/100,size/100)
    const g=ctx.createLinearGradient(-48,-45,48,45)
    g.addColorStop(0,t.secondary);g.addColorStop(.48,t.primary);g.addColorStop(1,t.primary)
    ctx.shadowColor=t.primary;ctx.shadowBlur=12;ctx.fillStyle=g;ctx.strokeStyle=t.secondary;ctx.lineWidth=1.2
    if(kind==='lindo'){
        ctx.beginPath();ctx.moveTo(-53,-28);ctx.lineTo(-28,-48);ctx.lineTo(28,-48);ctx.lineTo(53,-28);ctx.lineTo(0,48);ctx.closePath();ctx.fill();ctx.stroke()
        ctx.shadowBlur=0;ctx.strokeStyle='#FFFFFF90';ctx.beginPath();ctx.moveTo(-53,-28);ctx.lineTo(53,-28);ctx.moveTo(-28,-48);ctx.lineTo(-17,-28);ctx.lineTo(0,48);ctx.lineTo(17,-28);ctx.lineTo(28,-48);ctx.stroke()
    }else{
        ctx.beginPath();ctx.moveTo(0,45);ctx.bezierCurveTo(-12,34,-50,11,-50,-17);ctx.bezierCurveTo(-50,-44,-18,-46,0,-24);ctx.bezierCurveTo(18,-46,50,-44,50,-17);ctx.bezierCurveTo(50,11,12,34,0,45);ctx.closePath();ctx.fill();ctx.stroke()
        ctx.shadowBlur=0;ctx.strokeStyle='#FFFFFF70';ctx.beginPath();ctx.moveTo(0,-24);ctx.lineTo(-17,5);ctx.lineTo(0,45);ctx.lineTo(17,5);ctx.lineTo(0,-24);ctx.moveTo(-50,-17);ctx.lineTo(-17,5);ctx.lineTo(17,5);ctx.lineTo(50,-17);ctx.stroke()
    }
    ctx.restore()
}
async function render(name,percent,kind,result){
    const t=TEMAS[kind],f=fonts(),canvas=createCanvas(CONFIG.width,CONFIG.height),ctx=canvas.getContext('2d')
    const bg=ctx.createLinearGradient(0,0,900,1000)
    bg.addColorStop(0,t.glow);bg.addColorStop(.55,t.bg);bg.addColorStop(1,'#0F1324')
    ctx.fillStyle=bg;ctx.fillRect(0,0,900,1000)
    const halo=ctx.createRadialGradient(450,265,20,450,265,450)
    halo.addColorStop(0,t.primary+'35');halo.addColorStop(1,t.primary+'00')
    ctx.fillStyle=halo;ctx.fillRect(0,0,900,1000)
    // Marco elegante y estrellas decorativas.
    const edge=ctx.createLinearGradient(25,25,875,975)
    edge.addColorStop(0,t.secondary);edge.addColorStop(.5,t.primary);edge.addColorStop(1,t.secondary)
    rounded(ctx,26,26,848,948,36,null,edge)
    rounded(ctx,39,39,822,922,27,'#0D0D1A22','#FFFFFF20')
    for(const [x,y,r] of [[78,78,6],[822,78,6],[78,922,6],[822,922,6],[218,193,7],[675,151,8]])spark(ctx,x,y,r,t.secondary)
    label(ctx,'ROYAL CHARM',450,87,23,t.secondary,740)
    label(ctx,t.subtitle,450,119,18,t.muted,740,400)
    // Sello de joya rodeado por anillos finos.
    for(const r of [83,92]){
        ctx.beginPath();ctx.arc(450,226,r,0,Math.PI*2);ctx.strokeStyle=t.primary+(r===83?'70':'35');ctx.lineWidth=1.5;ctx.stroke()
    }
    jewel(ctx,450,230,115,t,kind)
    spark(ctx,335,195,7,t.secondary);spark(ctx,565,253,10,t.primary)
    label(ctx,t.title,450,354,52,'#FFF9FF',740)
    const visibleName=f.emoji?name:name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu,'').trim()
    label(ctx,visibleName||'Participante',450,414,34,t.muted,730)
    // Puntuación de encanto con degradado. El resultado es una broma, no una valoración de apariencia.
    rounded(ctx,76,461,748,237,25,'#0A0D1B88','#FFFFFF22')
    label(ctx,'NIVEL DE ENCANTO',450,500,21,t.secondary,680)
    label(ctx,String(percent)+'%',450,575,115,t.primary,680)
    const x=114,y=655,w=672
    rounded(ctx,x,y,w,13,6,'#FFFFFF1C')
    if(percent>0){
        const progress=ctx.createLinearGradient(x,y,x+w,y)
        progress.addColorStop(0,t.primary);progress.addColorStop(1,t.secondary)
        rounded(ctx,x,y,w*percent/100,13,Math.min(6,w*percent/200),progress)
    }
    spark(ctx,x+w*percent/100,y-11,6,t.secondary)
    // Rango con líneas de joyería, sin badges innecesarios.
    ctx.strokeStyle=t.secondary+'65';ctx.lineWidth=1
    ctx.beginPath();ctx.moveTo(89,749);ctx.lineTo(275,749);ctx.moveTo(625,749);ctx.lineTo(811,749);ctx.stroke()
    label(ctx,result.rango,450,750,33,t.secondary,340)
    rounded(ctx,73,806,754,77,19,'#FFFFFF0E','#FFFFFF20')
    label(ctx,result.frase,450,844,27,'#FFF8FC',705,400)
    label(ctx,'WHATSAPP-BOT',450,920,21,t.muted,600)
    label(ctx,'Resultado aleatorio · Solo diversión',450,946,16,'#C0AFBD',700,400)
    return canvas.encode('jpeg',91)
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
            const percentage = randomInt(0, 101), result = nivel(percentage,kind)
            const caption = (kind === 'linda' ? '💗' : '😎') + ' @' + person.who.split('@')[0]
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

handler.help = ['lindo', 'linda', 'lindo @usuario', 'linda @usuario']
handler.tags = ['fun', 'juego']
handler.command = /^(lindo|linda)$/i
handler.group = true

export default handler
