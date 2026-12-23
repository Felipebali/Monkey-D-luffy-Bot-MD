/**
 * WHATSAPP-BOT | ASTUCIA ULTRA V3.0 — FOX LEGENDS
 * Node.js 24 · Baileys ESM
 * .zorro / .zorra | autor, respuesta o mención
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

const KEY = Symbol.for('whatsapp-bot.astucia.v3')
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
    zorro: {
        title:'TEST DE ZORRO',subtitle:'FIRE FOX',bg:'#20100C',glow:'#66320E',
        primary:'#FF9F43',secondary:'#FFE0A0',muted:'#D8B99E',ink:'#28150C',
        dark:'#A34622',colors:['#964022','#C25C22','#E9782E','#FF9F43','#FFD096']
    },
    zorra: {
        title:'TEST DE ZORRA',subtitle:'PINK FOX',bg:'#21112D',glow:'#63304E',
        primary:'#F49ACD',secondary:'#E8C8FF',muted:'#D9B7D7',ink:'#2C1432',
        dark:'#A8529A',colors:['#894391','#AA56A5','#CE71BC','#F49ACD','#E8C8FF']
    }
}
const FRASES = {
    "zorro": [
        [
            95,
            "ASTUCIA LEGENDARIA",
            [
                "¡Zorro legendario!",
                "Nivel máximo de astucia",
                "El rey de los zorros",
                "Se desbloqueó el nivel secreto del bosque.",
                "El bosque coronó a su guardián.",
                "La astucia se llevó la medalla de oro."
            ]
        ],
        [
            80,
            "ZORRO IMPARABLE",
            [
                "Todo un zorro profesional",
                "Astucia de otro planeta",
                "Modo zorro imparable",
                "Modo leyenda del bosque desbloqueado.",
                "La aventura está en modo turbo.",
                "El bosque tiene una historia nueva."
            ]
        ],
        [
            65,
            "EXPERTO EN TRAVESURAS",
            [
                "Astuto y con mucho estilo",
                "El zorro anda suelto",
                "Nivel experto en travesuras",
                "Las travesuras llegaron al siguiente nivel.",
                "El bosque está lleno de aventuras.",
                "La misión lleva muy buen ritmo."
            ]
        ],
        [
            50,
            "MODO ZORRO",
            [
                "Mitad inocente, mitad travieso",
                "Modo zorro activado",
                "La astucia va creciendo",
                "La aventura apenas se pone interesante.",
                "La brújula apunta a una travesura.",
                "El bosque guarda algunos misterios."
            ]
        ],
        [
            35,
            "EN ENTRENAMIENTO",
            [
                "Un poquito travieso",
                "Todavía está aprendiendo",
                "Zorro en entrenamiento",
                "La próxima misión está en camino.",
                "Se están preparando las habilidades.",
                "El tutorial sigue funcionando."
            ]
        ],
        [
            20,
            "ASTUCIA EN DESARROLLO",
            [
                "Bastante tranquilo",
                "Astucia en desarrollo",
                "Modo inocente activado",
                "El bosque está de lo más tranquilo.",
                "El día está para una caminata.",
                "La aventura va tomando forma."
            ]
        ],
        [
            5,
            "ZORRO PRINCIPIANTE",
            [
                "Casi un angelito",
                "Zorro principiante",
                "Muy poca travesura",
                "La misión de práctica está abierta.",
                "La astucia está calentando motores.",
                "El bosque está sin novedades."
            ]
        ],
        [
            0,
            "INOCENCIA LEGENDARIA",
            [
                "Inocencia nivel máximo",
                "Un angelito certificado",
                "Zorro fuera de servicio",
                "Los zorros se fueron a tomar unos mates.",
                "Modo tranquilidad absoluta activado.",
                "El bosque cerró por descanso."
            ]
        ]
    ],
    "zorra": [
        [
            95,
            "ASTUCIA LEGENDARIA",
            [
                "¡Zorra legendaria!",
                "La reina de las zorritas",
                "Nivel máximo de astucia",
                "Se desbloqueó el nivel secreto del bosque.",
                "El bosque coronó a su guardián.",
                "La astucia se llevó la medalla de oro."
            ]
        ],
        [
            80,
            "ZORRA IMPARABLE",
            [
                "Una diva profesional",
                "Modo reina imparable",
                "Astucia de otro planeta",
                "Modo leyenda del bosque desbloqueado.",
                "La aventura está en modo turbo.",
                "El bosque tiene una historia nueva."
            ]
        ],
        [
            65,
            "EXPERTA EN TRAVESURAS",
            [
                "Astuta y con mucho estilo",
                "Brillando como una reina",
                "Experta en travesuras",
                "Las travesuras llegaron al siguiente nivel.",
                "El bosque está lleno de aventuras.",
                "La misión lleva muy buen ritmo."
            ]
        ],
        [
            50,
            "MODO ZORRITA",
            [
                "Mitad inocente, mitad traviesa",
                "Modo zorrita activado",
                "La astucia va creciendo",
                "La aventura apenas se pone interesante.",
                "La brújula apunta a una travesura.",
                "El bosque guarda algunos misterios."
            ]
        ],
        [
            35,
            "EN ENTRENAMIENTO",
            [
                "Un poquito traviesa",
                "Zorrita en entrenamiento",
                "Todavía está aprendiendo",
                "La próxima misión está en camino.",
                "Se están preparando las habilidades.",
                "El tutorial sigue funcionando."
            ]
        ],
        [
            20,
            "ASTUCIA EN DESARROLLO",
            [
                "Bastante tranquila",
                "Astucia en desarrollo",
                "Modo inocente activado",
                "El bosque está de lo más tranquilo.",
                "El día está para una caminata.",
                "La aventura va tomando forma."
            ]
        ],
        [
            5,
            "ZORRITA PRINCIPIANTE",
            [
                "Casi una angelita",
                "Zorrita principiante",
                "Muy poca travesura",
                "La misión de práctica está abierta.",
                "La astucia está calentando motores.",
                "El bosque está sin novedades."
            ]
        ],
        [
            0,
            "INOCENCIA LEGENDARIA",
            [
                "Inocencia nivel máximo",
                "Una angelita certificada",
                "Zorrita fuera de servicio",
                "Los zorros se fueron a tomar unos mates.",
                "Modo tranquilidad absoluta activado.",
                "El bosque cerró por descanso."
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
                if (GlobalFonts.registerFromPath(file, 'Astucia Roboto')) {
                    f.family = '"Astucia Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Astucia Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Astucia Emoji", "Noto Color Emoji", sans-serif')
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

// Ilustración original de un zorro, trazada en el lienzo.
function fox(ctx,x,y,size,t){
    ctx.save();ctx.translate(x,y);ctx.scale(size/100,size/100)
    function poly(pts,fill,stroke=null){
        ctx.beginPath();pts.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath()
        ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.2;ctx.stroke()}
    }
    const fur=ctx.createLinearGradient(-40,-55,40,40)
    fur.addColorStop(0,t.secondary);fur.addColorStop(.36,t.primary);fur.addColorStop(1,t.dark)
    poly([[-49,-55],[-10,-28],[10,-28],[49,-55],[49,-2],[38,17],[0,51],[-38,17],[-49,-2]],fur,t.secondary)
    poly([[-43,-46],[-18,-26],[-39,-13]],t.dark)
    poly([[43,-46],[18,-26],[39,-13]],t.dark)
    poly([[-47,-2],[-18,13],[0,51],[-38,17]],'#FFF1DD')
    poly([[47,-2],[18,13],[0,51],[38,17]],'#FFF1DD')
    poly([[-38,3],[-15,12],[-9,19],[-26,13]],t.ink)
    poly([[38,3],[15,12],[9,19],[26,13]],t.ink)
    poly([[-8,28],[8,28],[0,37]],t.ink)
    ctx.restore()
}
function spark(ctx,x,y,r,t){
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.24,y-r*.24);ctx.lineTo(x+r,y);ctx.lineTo(x+r*.24,y+r*.24);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.24,y+r*.24);ctx.lineTo(x-r,y);ctx.lineTo(x-r*.24,y-r*.24);ctx.closePath()
    ctx.fillStyle=t;ctx.fill()
}
async function render(name,percent,kind,result){
    const t=TEMAS[kind],f=fonts(),canvas=createCanvas(CONFIG.width,CONFIG.height),ctx=canvas.getContext('2d')
    const bg=ctx.createLinearGradient(0,0,900,1000)
    bg.addColorStop(0,t.glow);bg.addColorStop(.45,t.bg);bg.addColorStop(1,'#100D18')
    ctx.fillStyle=bg;ctx.fillRect(0,0,900,1000)
    const halo=ctx.createRadialGradient(450,195,10,450,195,420)
    halo.addColorStop(0,t.primary+'36');halo.addColorStop(1,t.primary+'00')
    ctx.fillStyle=halo;ctx.fillRect(0,0,900,1000)
    // Relieve diagonal y detalles luminosos.
    ctx.strokeStyle='#FFFFFF07';ctx.lineWidth=1.5
    for(let i=-1000;i<1100;i+=85){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i+1000,1000);ctx.stroke()}
    rounded(ctx,26,26,848,948,37,'#180E1944',t.primary+'77')
    rounded(ctx,38,38,824,924,27,null,'#FFFFFF18')
    label(ctx,'FOX LEGENDS · '+t.subtitle,450,85,22,t.secondary,740)
    // Medallón hexagonal.
    ctx.beginPath()
    for(let i=0;i<6;i++){const a=Math.PI/3*i-Math.PI/2,x=450+91*Math.cos(a),y=190+91*Math.sin(a);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
    ctx.closePath();ctx.fillStyle='#00000028';ctx.fill();ctx.strokeStyle=t.primary+'90';ctx.lineWidth=2;ctx.stroke()
    fox(ctx,450,192,125,t)
    spark(ctx,334,154,7,t.secondary);spark(ctx,571,221,10,t.primary)
    label(ctx,t.title,450,311,52,'#FFF6EF',740)
    const visibleName=f.emoji?name:name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu,'').trim()
    label(ctx,visibleName||'Participante',450,371,34,t.muted,730)
    rounded(ctx,73,420,754,258,25,'#09081288','#FFFFFF28')
    label(ctx,'NIVEL DE ASTUCIA',450,465,23,t.secondary,680)
    label(ctx,String(percent)+'%',450,548,119,t.primary,680)
    const x0=112,w=675,count=20,filled=Math.round(percent*count/100)
    for(let i=0;i<count;i++){
        const step=w/count
        rounded(ctx,x0+i*step,625,step-5,19,5,i<filled?t.colors[Math.floor(i/4)]:'#FFFFFF15')
    }
    spark(ctx,x0+(w-5)*percent/100,610,5,t.secondary)
    rounded(ctx,73,715,754,68,17,t.primary)
    label(ctx,result.rango,450,748,30,t.ink,710)
    rounded(ctx,73,806,754,77,19,'#FFFFFF0E','#FFFFFF20')
    label(ctx,result.frase,450,844,27,'#FFF8F5',705,400)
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
            const caption = (kind === 'zorra' ? '🦊💗' : '🦊🔥') + ' @' + person.who.split('@')[0]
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

handler.help = ['zorro', 'zorra', 'zorro @usuario', 'zorra @usuario']
handler.tags = ['fun', 'juego']
handler.command = /^(zorro|zorra)$/i
handler.group = true

export default handler
