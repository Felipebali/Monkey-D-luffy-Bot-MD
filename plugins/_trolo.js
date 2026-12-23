/**
 * WHATSAPP-BOT | RAINBOW ULTRA V3.0 — PRISM EDITION
 * Node.js 24 · Baileys ESM
 * .trolo / .brillo | autor, respuesta o mención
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

const KEY = Symbol.for('whatsapp-bot.rainbow.v3')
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
    bg:'#100F26', light:'#F8F7FF', muted:'#C7C2EF',
    rainbow:['#FF597D','#FFA85D','#FDE170','#52E0AF','#5DD6FF','#B28DFF']
})

const NIVELES = [
    [
        100,
        "ARCOÍRIS LEGENDARIO",
        [
            "¡Arcoíris legendario!",
            "La galaxia pidió prestado tu brillo.",
            "Se desbloquearon todos los colores.",
            "El prisma llegó a su nivel máximo.",
            "Una supernova en versión multicolor.",
            "Brillo cósmico desbloqueado."
        ]
    ],
    [
        90,
        "BRILLO SUPREMO",
        [
            "¡Brillo nivel máximo!",
            "La luz del escenario te sigue.",
            "Los colores están en modo turbo.",
            "La paleta pidió una edición especial.",
            "Se prendieron todas las luces.",
            "Modo estrella activado."
        ]
    ],
    [
        80,
        "MODO ESTRELLA",
        [
            "Modo diva activado.",
            "El arcoíris se puso de gala.",
            "El brillo acaba de subir de nivel.",
            "El escenario ya está preparado.",
            "Modo pasarela desbloqueado.",
            "La luz está de fiesta."
        ]
    ],
    [
        65,
        "ESTILO GALÁCTICO",
        [
            "Brillando con estilo.",
            "El prisma está en su mejor momento.",
            "Los colores encontraron su ritmo.",
            "Destellos de otro planeta.",
            "La creatividad está a pleno.",
            "Una buena dosis de color."
        ]
    ],
    [
        50,
        "MITAD DEL ARCOÍRIS",
        [
            "Mitad del arcoíris.",
            "El medidor está en perfecto equilibrio.",
            "La paleta sigue mezclando colores.",
            "Un poquito de magia y otro de misterio.",
            "El siguiente color está cargando.",
            "La mitad del viaje ya está completa."
        ]
    ],
    [
        35,
        "DESTELLOS DE COLORES",
        [
            "Destellos de colores.",
            "El brillo está calentando motores.",
            "El arcoíris se está formando.",
            "Los colores van despertando.",
            "Se viene un festival de luz.",
            "Modo chispa activado."
        ]
    ],
    [
        20,
        "CHISPA INICIAL",
        [
            "Un poquito de brillo.",
            "El prisma empezó a funcionar.",
            "Las primeras luces ya aparecieron.",
            "El color está tomando impulso.",
            "La magia va arrancando.",
            "Todavía queda luz por descubrir."
        ]
    ],
    [
        5,
        "MODO DISCRETO",
        [
            "Modo discreto.",
            "El brillo está en modo ahorro.",
            "La paleta se tomó un descanso.",
            "Destellos minimalistas activados.",
            "Un día de luces suaves.",
            "Luminosidad en modo tranquilo."
        ]
    ],
    [
        0,
        "ARCOÍRIS EN PAUSA",
        [
            "Arcoíris en mantenimiento.",
            "Los colores están de vacaciones.",
            "El prisma se fue a tomar unos mates.",
            "Modo nocturno activado.",
            "Las luces esperan al próximo show.",
            "El arcoíris está recargando energía."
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

function gradient(ctx,x1,y1,x2,y2){
    const g=ctx.createLinearGradient(x1,y1,x2,y2)
    TEMA.rainbow.forEach((color,i)=>g.addColorStop(i/(TEMA.rainbow.length-1),color))
    return g
}
function sparkle(ctx,x,y,r,color){
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.quadraticCurveTo(x+r*.2,y-r*.2,x+r,y)
    ctx.quadraticCurveTo(x+r*.2,y+r*.2,x,y+r)
    ctx.quadraticCurveTo(x-r*.2,y+r*.2,x-r,y)
    ctx.quadraticCurveTo(x-r*.2,y-r*.2,x,y-r);ctx.closePath()
    ctx.fillStyle=color;ctx.fill()
}
function prism(ctx,x,y,s){
    ctx.save();ctx.translate(x,y);ctx.scale(s/100,s/100)
    // Haz luminoso y refracción de colores.
    ctx.strokeStyle='#DADFFF';ctx.lineWidth=4;ctx.lineCap='round'
    ctx.beginPath();ctx.moveTo(-81,21);ctx.lineTo(-31,2);ctx.stroke()
    TEMA.rainbow.forEach((color,i)=>{
        ctx.strokeStyle=color;ctx.lineWidth=4
        ctx.beginPath();ctx.moveTo(24,-4+i*2.3);ctx.lineTo(84,-36+i*14);ctx.stroke()
    })
    const g=gradient(ctx,-46,-42,46,42)
    ctx.beginPath();ctx.moveTo(0,-47);ctx.lineTo(45,38);ctx.lineTo(-45,38);ctx.closePath()
    ctx.fillStyle='#222441';ctx.fill()
    ctx.strokeStyle=g;ctx.lineWidth=3.6;ctx.stroke()
    ctx.beginPath();ctx.moveTo(0,-47);ctx.lineTo(0,38);ctx.strokeStyle='#FFFFFF38';ctx.lineWidth=1.5;ctx.stroke()
    ctx.beginPath();ctx.moveTo(-45,38);ctx.lineTo(17,-15);ctx.lineTo(45,38);ctx.closePath()
    ctx.fillStyle='#B1B8FF20';ctx.fill()
    ctx.restore()
}
async function render(name,percent,result){
    const t=TEMA,f=fonts(),canvas=createCanvas(CONFIG.width,CONFIG.height),ctx=canvas.getContext('2d')
    const bg=ctx.createLinearGradient(0,0,900,1000)
    bg.addColorStop(0,'#2B1841');bg.addColorStop(.48,'#14162E');bg.addColorStop(1,'#101B30')
    ctx.fillStyle=bg;ctx.fillRect(0,0,900,1000)
    for(const [x,y,color] of [[160,300,'#DF51D9'],[720,180,'#476FF0'],[690,785,'#37BFA7']]){
        const halo=ctx.createRadialGradient(x,y,0,x,y,410)
        halo.addColorStop(0,color+'44');halo.addColorStop(1,color+'00')
        ctx.fillStyle=halo;ctx.fillRect(0,0,900,1000)
    }
    ctx.fillStyle='#FFFFFF12'
    for(let i=0;i<55;i++){
        const x=55+(i*173)%789,y=53+(i*107)%891
        ctx.beginPath();ctx.arc(x,y,i%4===0?2:1,0,Math.PI*2);ctx.fill()
    }
    const border=gradient(ctx,25,30,875,970)
    rounded(ctx,25,25,850,950,36,null,border)
    rounded(ctx,36,36,828,928,29,'#12132D33','#FFFFFF20')
    label(ctx,'PRISM EDITION',450,84,23,t.muted,700)
    prism(ctx,450,170,112)
    sparkle(ctx,290,143,8,'#FFBFD8');sparkle(ctx,612,211,12,'#A5E8FF')
    label(ctx,'RAINBOW ULTRA',450,268,51,t.light,760)
    const visibleName=f.emoji?name:name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu,'').trim()
    label(ctx,visibleName||'Participante',450,326,35,t.muted,730)
    // Anillo de color según porcentaje. A 100% se completa, a 0 queda vacío.
    const radius=156,start=-Math.PI/2
    ctx.lineWidth=20;ctx.lineCap='round'
    ctx.beginPath();ctx.arc(450,535,radius,0,Math.PI*2);ctx.strokeStyle='#FFFFFF18';ctx.stroke()
    if(percent>0){
        ctx.beginPath();ctx.arc(450,535,radius,start,start+Math.PI*2*percent/100)
        ctx.strokeStyle=gradient(ctx,294,379,606,691);ctx.shadowColor='#B28DFF';ctx.shadowBlur=13;ctx.stroke();ctx.shadowBlur=0
    }
    label(ctx,String(percent)+'%',450,514,105,t.light,300)
    label(ctx,'NIVEL DE BRILLO',450,577,20,t.muted,280)
    const x0=89,w=722,count=24,filled=Math.round(percent*count/100)
    for(let i=0;i<count;i++){
        const step=w/count
        rounded(ctx,x0+i*step,729,step-5,15,5,i<filled?t.rainbow[Math.floor(i/4)]:'#FFFFFF18')
    }
    label(ctx,result.rango,450,788,31,'#F8E0FF',730)
    rounded(ctx,70,820,760,69,17,'#FFFFFF10','#FFFFFF22')
    label(ctx,result.frase,450,854,27,t.light,710,400)
    label(ctx,'WHATSAPP-BOT',450,921,21,t.muted,600)
    label(ctx,'Resultado aleatorio · Solo diversión',450,948,16,'#C1BED3',700,400)
    return canvas.encode('jpeg',91)
}

const handler = async (m, e = {}) => {
    const { conn, command } = e
    if (!conn || !m?.isGroup || !String(m.chat || '').endsWith('@g.us')) return
    if (!/^(trolo|brillo)$/i.test(String(command || ''))) return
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
            const caption = '🌈 @' + person.who.split('@')[0]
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

handler.help = ['brillo', 'brillo @usuario', 'trolo', 'trolo @usuario']
handler.tags = ['fun', 'juego']
handler.command = /^(trolo|brillo)$/i
handler.group = true

export default handler
