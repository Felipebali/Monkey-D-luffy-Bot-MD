/**
 * WHATSAPP-BOT | AURA PRO ULTRA V3.0 — ASTRAL CODEX
 * Node.js 24 · Baileys ESM
 * .aura / .aurapro / .testaura / .energia / .energy | autor, respuesta o mención
 * Resultado aleatorio, exclusivamente en grupos.
 * Requiere @napi-rs/canvas, @fontsource/roboto, lru-cache y write-file-atomic.
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { LRUCache } from 'lru-cache'
import { promises as fsp } from 'node:fs'
import writeFileAtomic from 'write-file-atomic'

const require = createRequire(import.meta.url)
const CONFIG = Object.freeze({
    width: 1000, height: 1450, archivo: path.resolve('./database/aura.json'), maxHistorial: 10,
    concurrency: 3, maxPending: 24, maxWait: 30000,
    metadataTTL: 15000, nameTTL: 120000,
    metadataTimeout: 4000, nameTimeout: 2000, mappingTimeout: 1400
})

const KEY = Symbol.for('whatsapp-bot.aura.v3')
if (!globalThis[KEY]) globalThis[KEY] = {
    sockets: new WeakMap(), active: 0, queue: [], fonts: null, writeTail: Promise.resolve()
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
            pending: new Map(),
            errors: cache(32,60000)
        }
        mem.sockets.set(conn, s)
    }
    return s
}

const AURAS = [

    {
        id: 'fuego',
        nombre: 'Aura de Fuego',
        emoji: '🔥',
        color: 'Rojo Carmesí',
        principal: '#FF3D00',
        secundario: '#FFCA65',
        fondo: '#280A06',
        descripcion:
            'Una energía intensa, impulsiva y difícil de detener.'
    },

    {
        id: 'hielo',
        nombre: 'Aura de Hielo',
        emoji: '❄️',
        color: 'Azul Glacial',
        principal: '#38BDF8',
        secundario: '#CFFAFE',
        fondo: '#071E35',
        descripcion:
            'Una presencia fría, calculadora y misteriosamente tranquila.'
    },

    {
        id: 'electrica',
        nombre: 'Aura Eléctrica',
        emoji: '⚡',
        color: 'Amarillo Neón',
        principal: '#FACC15',
        secundario: '#FEF9C3',
        fondo: '#292405',
        descripcion:
            'Energía rápida, impredecible y llena de intensidad.'
    },

    {
        id: 'cosmica',
        nombre: 'Aura Cósmica',
        emoji: '🌌',
        color: 'Violeta Cósmico',
        principal: '#A855F7',
        secundario: '#E9D5FF',
        fondo: '#180A35',
        descripcion:
            'Una energía extraña que parece venir de otro universo.'
    },

    {
        id: 'lunar',
        nombre: 'Aura Lunar',
        emoji: '🌙',
        color: 'Plata Lunar',
        principal: '#CBD5E1',
        secundario: '#F8FAFC',
        fondo: '#101B35',
        descripcion:
            'Una presencia tranquila, misteriosa y difícil de descifrar.'
    },

    {
        id: 'solar',
        nombre: 'Aura Solar',
        emoji: '☀️',
        color: 'Dorado Solar',
        principal: '#FFB000',
        secundario: '#FFF1A6',
        fondo: '#302008',
        descripcion:
            'Una energía brillante que destaca incluso entre los demás.'
    },

    {
        id: 'sombria',
        nombre: 'Aura Sombría',
        emoji: '🌑',
        color: 'Negro Abismal',
        principal: '#64748B',
        secundario: '#CBD5E1',
        fondo: '#08090F',
        descripcion:
            'Una energía silenciosa, profunda y bastante intimidante.'
    },

    {
        id: 'espiritual',
        nombre: 'Aura Espiritual',
        emoji: '🔮',
        color: 'Violeta Místico',
        principal: '#D946EF',
        secundario: '#F5D0FE',
        fondo: '#250B35',
        descripcion:
            'Una energía misteriosa relacionada con la intuición y la percepción.'
    },

    {
        id: 'acuatica',
        nombre: 'Aura Acuática',
        emoji: '🌊',
        color: 'Azul Oceánico',
        principal: '#06B6D4',
        secundario: '#A5F3FC',
        fondo: '#052735',
        descripcion:
            'Una energía adaptable que puede cambiar según la situación.'
    },

    {
        id: 'natural',
        nombre: 'Aura Natural',
        emoji: '🌿',
        color: 'Verde Esmeralda',
        principal: '#10B981',
        secundario: '#BBF7D0',
        fondo: '#05291E',
        descripcion:
            'Una energía equilibrada, estable y conectada con la naturaleza.'
    },
    {id:'aurora',nombre:'Aura Aurora',emoji:'🌈',color:'Verde Boreal',principal:'#52E0C4',secundario:'#B7F7EF',fondo:'#102B39',descripcion:'Luces boreales que recorren un cielo tranquilo.'},
    {id:'cristal',nombre:'Aura Cristal',emoji:'💎',color:'Azul Cristalino',principal:'#88D5FE',secundario:'#E0F4FF',fondo:'#14243E',descripcion:'Una gema astral que refleja cada destello de energía.'},
    {id:'tormenta',nombre:'Aura Tormenta',emoji:'🌩️',color:'Índigo Eléctrico',principal:'#8E87FF',secundario:'#DFD8FF',fondo:'#181E3F',descripcion:'Una nube de energía que ilumina el horizonte.'},
    {id:'rosa',nombre:'Aura Cuarzo Rosa',emoji:'🌸',color:'Rosa Cuarzo',principal:'#F598C6',secundario:'#FFE0EF',fondo:'#3C1B35',descripcion:'Destellos suaves que forman un jardín de luz.'},
    {id:'terrenal',nombre:'Aura Terrenal',emoji:'⛰️',color:'Ámbar Terroso',principal:'#C79467',secundario:'#FFE2AD',fondo:'#33201C',descripcion:'Una energía firme, inspirada en las montañas.'},
    {id:'estelar',nombre:'Aura Estelar',emoji:'⭐',color:'Azul Estelar',principal:'#7AA9FF',secundario:'#E1E9FF',fondo:'#111C43',descripcion:'Pequeñas estrellas que iluminan un universo propio.'}
]

// ============================================================
// 👑 AURAS EXCLUSIVAS PARA OWNERS
// ============================================================

const AURAS_OWNER = [

    {
        id: 'imperial',
        nombre: 'Aura Imperial',
        emoji: '👑',
        color: 'Dorado Imperial',
        principal: '#FFD700',
        secundario: '#FFF3B0',
        fondo: '#302008',
        descripcion:
            'Una energía dominante que parece estar por encima de las demás.'
    },

    {
        id: 'divina',
        nombre: 'Aura Divina',
        emoji: '✨',
        color: 'Blanco Celestial',
        principal: '#F8FAFC',
        secundario: '#DDEBFF',
        fondo: '#17243C',
        descripcion:
            'Una energía extremadamente rara, brillante y poderosa.'
    },

    {
        id: 'absoluta',
        nombre: 'Aura Absoluta',
        emoji: '💠',
        color: 'Cristal Supremo',
        principal: '#67E8F9',
        secundario: '#F0ABFC',
        fondo: '#111B35',
        descripcion:
            'Una energía fuera de los parámetros normales.'
    },

    {
        id: 'vacio',
        nombre: 'Aura del Vacío',
        emoji: '🕳️',
        color: 'Negro Absoluto',
        principal: '#9333EA',
        secundario: '#C4B5FD',
        fondo: '#050309',
        descripcion:
            'Una energía inexplicable que parece absorber todo a su alrededor.'
    },
    {id:'eclipse',nombre:'Aura Eclipse',emoji:'🌘',color:'Oro del Eclipse',principal:'#FFC875',secundario:'#FFE5B5',fondo:'#231522',descripcion:'Un halo dorado que emerge de un eclipse astral.'},
    {id:'infinita',nombre:'Aura Infinita',emoji:'♾️',color:'Aurora Infinita',principal:'#E5C2FF',secundario:'#C9FAFF',fondo:'#1B123D',descripcion:'Dos corrientes de energía recorren el universo sin final.'}
]


const ATRIBUTOS = [
    'Poder',
    'Energía',
    'Velocidad',
    'Control',
    'Presencia'
]

// ============================================================
// 🏆 RANGOS
// ============================================================

const RANGOS = [

    {
        min: 95,
        nombre: 'ABSOLUTA',
        color: '#FFD700'
    },

    {
        min: 90,
        nombre: 'SUPREMA',
        color: '#67E8F9'
    },

    {
        min: 80,
        nombre: 'LEGENDARIA',
        color: '#FFB000'
    },

    {
        min: 70,
        nombre: 'ÉPICA',
        color: '#C084FC'
    },

    {
        min: 60,
        nombre: 'RARA',
        color: '#60A5FA'
    },

    {
        min: 45,
        nombre: 'INUSUAL',
        color: '#34D399'
    },

    {
        min: 0,
        nombre: 'COMÚN',
        color: '#CBD5E1'
    }
]

function clasificar(promedio) {

    return RANGOS.find(
        rango => promedio >= rango.min
    )
}

// ============================================================
// ✨ FRASES PERSONALIZADAS
// ============================================================

const FRASES = [

    'Tu energía no pasa desapercibida.',
    'Hay algo diferente en tu aura.',
    'Tu energía parece venir de otro lugar.',
    'Definitivamente hay algo interesante en vos.',
    'Tu presencia tiene una energía especial.',
    'Misterioso, tranquilo y difícil de leer.',
    'Tu aura está por encima de lo normal.',
    'Mucha energía acumulada. Cuidado.',
    'Tu aura está bastante cargada hoy.',
    'Hay más en vos de lo que parece.',
    'Tu presencia destaca entre los demás.',
    'El universo esconde grandes misterios.',
    'Una nueva energía está despertando.',
    'El equilibrio es la clave del poder.',
    'Tu poder todavía puede evolucionar.',
    'Las estrellas parecen estar de tu lado.',
    'Una energía imposible de ignorar.',
    'El verdadero poder está por despertar.',
    'Tu aura tiene su propia historia.',
    'El misterio forma parte de tu poder.',
    'Un pequeño destello puede iluminar todo un universo.',
    'Las estrellas dibujan un camino inesperado.',
    'El silencio también tiene su propia energía.',
    'Una nueva constelación acaba de aparecer.',
    'Cada destello cuenta una historia.',
    'El horizonte está lleno de posibilidades.',
    'El cosmos se encuentra en constante movimiento.',
    'Hasta la noche más oscura tiene estrellas.',
    'El camino astral acaba de comenzar.',
    'La luz encuentra sus propias formas.',
    'Cada universo guarda un secreto.',
    'Una chispa puede encender una galaxia.',
    'Los colores del cosmos se reúnen.',
    'Hay una constelación esperando ser descubierta.',
    'La aventura astral continúa.',
    'El equilibrio también puede ser extraordinario.',
    'Las órbitas encuentran su ritmo.',
    'El cielo parece estar de celebración.',
    'Un nuevo capítulo se abre entre las estrellas.',
    'El universo siempre tiene espacio para más luz.'
]

// ============================================================
// 📊 GENERAR ESTADÍSTICAS
// ============================================================

function generarEstadisticas() {

    const resultado = {}

    for (const atributo of ATRIBUTOS) {

        resultado[atributo] =
            randomInt(0, 101)
    }

    const total = ATRIBUTOS.reduce(
        (suma, atributo) =>
            suma + resultado[atributo],
        0
    )

    return {
        resultado,
        promedio: Math.floor(
            total / ATRIBUTOS.length
        )
    }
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

function author(m) {
    const k=m.key||{}
    const principal=jid(k.participant||m.sender)
    if(!principal)return {refs:[],name:m.pushName}
    const refs=ids(principal,m.sender,k.participantAlt,m.senderAlt,
        jid(m.senderPn,'s.whatsapp.net'),jid(m.senderLid,'lid'),
        jid(k.participantPn,'s.whatsapp.net'),jid(k.participantLid,'lid'))
    return {refs:compatible(refs)?refs:[principal],name:m.pushName}
}
function target(m) {
    const c=context(m),q=m.quoted||{},k=q.key||{}
    const mention=ids(Array.isArray(m.mentionedJid)?m.mentionedJid:[],Array.isArray(c.mentionedJid)?c.mentionedJid:[])[0]
    if(mention)return {refs:[mention],name:''}
    const quotedChat=q.chat||k.remoteJid||c.remoteJid
    const qrefs=ids(q.sender,q.participant,k.participant,k.participantAlt,q.senderAlt,
        jid(q.senderPn,'s.whatsapp.net'),jid(q.senderLid,'lid'),
        c.stanzaId&&c.quotedMessage&&c.participant)
    if((!quotedChat||quotedChat===m.chat)&&qrefs.length)return {refs:compatible(qrefs)?qrefs:[qrefs[0]],name:q.pushName}
    return author(m)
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
    if (result.all.length === 1) {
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
                if (GlobalFonts.registerFromPath(file, 'Aura V3 Roboto')) {
                    f.family = '"Aura V3 Roboto", "DejaVu Sans", Arial, sans-serif'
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
            if (existsSync(file) && GlobalFonts.registerFromPath(file, 'Aura V3 Emoji')) {
                f.emoji = true
                f.family = f.family.replace('sans-serif', '"Aura V3 Emoji", "Noto Color Emoji", sans-serif')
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

// El owner se comprueba sobre el participante objetivo, nunca sobre quien ejecutó el comando solamente.
function owners() {
    return (Array.isArray(global.owner)?global.owner:[]).map(v=>{
        const raw=String(Array.isArray(v)?v[0]:v||'').trim()
        return raw.includes('@')?jid(raw):jid(raw.replace(/\D/g,''),'s.whatsapp.net')
    }).filter(Boolean)
}
async function ownerTarget(conn,m,meta,person,e) {
    if(person.all.some(x=>owners().includes(x)))return true
    if(e.isOwner!==true&&e.isROwner!==true)return false
    const me=await identity(conn,m,author(m),meta)
    return Boolean(me&&me.all.some(x=>person.all.includes(x)))
}

// El disco sigue siendo la fuente de verdad. Se serializa leer-modificar-guardar
// y se mantienen los últimos diez registros del formato V2.2.
function decodeDB(text) {
    const data=JSON.parse(text)
    if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('INVALID_AURA_DB')
    return data
}
async function readDB() {
    try {
        const raw=await fsp.readFile(CONFIG.archivo,'utf8')
        return {data:decodeDB(raw),raw}
    } catch(err) {
        if(err?.code==='ENOENT'){
            // No sobrescribir un respaldo válido si desapareció el archivo principal.
            try {const raw=await fsp.readFile(CONFIG.archivo+'.bak','utf8');return {data:decodeDB(raw),raw}}
            catch(backup){if(backup?.code==='ENOENT')return {data:{},raw:null};throw backup}
        }
        // Si el JSON principal es inválido, se conserva intacto. No se reinicia el historial.
        throw err
    }
}
function serial(task) {
    const run=mem.writeTail.catch(()=>{}).then(task)
    mem.writeTail=run.catch(()=>{})
    return run
}
function storedId(raw){return jid(raw,'s.whatsapp.net')}
function identityKeys(db,refs){return Object.keys(db).filter(k=>refs.includes(storedId(k)))}
function history(db,refs){
    const entries=identityKeys(db,refs),list=[],seen=new Set()
    for(const key of entries){
        const row=db[key]
        if(!row||typeof row!=='object'||Array.isArray(row))continue
        const records=[...(Array.isArray(row.resultados)?row.resultados:[]),row.ultimoResultado]
        for(const r of records){
            if(!r||typeof r!=='object'||Array.isArray(r))continue
            const key=JSON.stringify([r.fecha,r.aura,r.promedio,r.rango,r.especial,r.atributos])
            if(!seen.has(key)){seen.add(key);list.push(r)}
        }
    }
    return list.sort((a,b)=>(Date.parse(a.fecha)||0)-(Date.parse(b.fecha)||0)).slice(-CONFIG.maxHistorial)
}
async function saveAura(person,record){
    return serial(async()=>{
        const {data,raw}=await readDB()
        const canonical=person.all.find(x=>x.endsWith('@s.whatsapp.net'))||person.all[0]
        if(!canonical)return
        const keys=identityKeys(data,person.all)
        // Evitar pisar una entrada desconocida o dañada.
        for(const k of keys)if(!data[k]||typeof data[k]!=='object'||Array.isArray(data[k]))throw new Error('INVALID_AURA_ENTRY')
        const base=Object.assign({},...keys.filter(k=>k!==canonical).map(k=>data[k]),data[canonical]||{})
        const records=history(data,person.all)
        records.push(record)
        base.ultimoResultado=record
        base.resultados=records.slice(-CONFIG.maxHistorial)
        for(const k of keys)if(k!==canonical)delete data[k]
        data[canonical]=base
        await fsp.mkdir(path.dirname(CONFIG.archivo),{recursive:true})
        if(raw!==null)await writeFileAtomic(CONFIG.archivo+'.bak',raw,{encoding:'utf8',mode:0o600,fsync:true})
        await writeFileAtomic(CONFIG.archivo,JSON.stringify(data,null,2),{encoding:'utf8',mode:0o600,fsync:true})
    })
}
const fmtFecha=new Intl.DateTimeFormat('es-UY',{timeZone:'America/Montevideo',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
async function showHistory(conn,m,person){
    try{
        const items=await serial(async()=>history((await readDB()).data,person.all))
        const lines=items.slice().reverse().map((r,i)=>{
            let fecha='Sin fecha'
            try{fecha=fmtFecha.format(new Date(r.fecha))}catch{}
            const nombre=cleanName(r.aura)||'Aura'
            const score=Math.max(0,Math.min(100,Number(r.promedio)||0))
            return (i+1)+'. '+String(r.emoji||'🔮').slice(0,12)+' *'+nombre+'* · '+score+'%\n    '+fecha
        })
        if(!juegosActivos(m.chat))return
        await withTimeout(()=>conn.sendMessage(m.chat,{
            text:'🔮 *TU HISTORIAL DE AURA*\n\n'+(lines.join('\n')||'Todavía no tenés resultados.')+'\n\n_Últimos '+CONFIG.maxHistorial+' resultados · Hora de Uruguay._'
        },{quoted:m}),30000)
    }catch{
        if(juegosActivos(m.chat))await conn.sendMessage(m.chat,{text:'⚠️ No pude leer tu historial. Los datos no fueron modificados.'},{quoted:m}).catch(()=>{})
    }
}
function circulo(ctx, x, y, radio, color) {

    ctx.beginPath()

    ctx.arc(
        x, y, radio,
        0, Math.PI * 2
    )

    ctx.fillStyle = color
    ctx.fill()
}

function linea(
    ctx,
    x1,
    y1,
    x2,
    y2,
    color,
    ancho = 4
) {

    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)

    ctx.strokeStyle = color
    ctx.lineWidth = ancho
    ctx.lineCap = 'round'
    ctx.stroke()
}

// ============================================================
// 🌌 FONDO MÍSTICO
// ============================================================

function dibujarSimbolo(
    ctx,
    aura,
    x,
    y,
    escala = 1
) {

    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    ctx.fillStyle = aura.principal
    ctx.strokeStyle = aura.secundario
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    ctx.shadowColor = aura.principal
    ctx.shadowBlur = 35

    switch (aura.id) {

        // 🔥 FUEGO

        case 'fuego':

            ctx.beginPath()
            ctx.moveTo(0, -100)

            ctx.bezierCurveTo(
                90, -30,
                10, -10,
                75, 35
            )

            ctx.bezierCurveTo(
                110, 125,
                -100, 125,
                -75, 25
            )

            ctx.bezierCurveTo(
                -60, -15,
                -15, -20,
                0, -100
            )

            ctx.closePath()
            ctx.fill()

            ctx.fillStyle = aura.secundario

            ctx.beginPath()
            ctx.moveTo(0, -5)

            ctx.quadraticCurveTo(
                55, 55,
                0, 85
            )

            ctx.quadraticCurveTo(
                -55, 55,
                0, -5
            )

            ctx.fill()

            break

        // ❄️ HIELO

        case 'hielo':

            for (let i = 0; i < 6; i++) {

                ctx.save()

                ctx.rotate(
                    i * Math.PI / 3
                )

                linea(
                    ctx,
                    0, 0,
                    0, -90,
                    aura.secundario,
                    8
                )

                linea(
                    ctx,
                    0, -55,
                    -25, -75,
                    aura.principal,
                    6
                )

                linea(
                    ctx,
                    0, -55,
                    25, -75,
                    aura.principal,
                    6
                )

                ctx.restore()
            }

            break

        // ⚡ ELÉCTRICA

        case 'electrica':

            ctx.beginPath()

            ctx.moveTo(15, -105)
            ctx.lineTo(-70, 15)
            ctx.lineTo(-5, 15)
            ctx.lineTo(-25, 105)
            ctx.lineTo(75, -20)
            ctx.lineTo(10, -20)

            ctx.closePath()
            ctx.fill()

            break

        // 🌌 CÓSMICA

        case 'cosmica':

            for (let i = 0; i < 3; i++) {

                ctx.save()

                ctx.rotate(
                    i * Math.PI / 3
                )

                ctx.beginPath()

                ctx.ellipse(
                    0, 0,
                    105, 35,
                    0, 0,
                    Math.PI * 2
                )

                ctx.strokeStyle = aura.secundario
                ctx.lineWidth = 5
                ctx.stroke()

                ctx.restore()
            }

            circulo(
                ctx,
                0, 0, 35,
                aura.principal
            )

            break

        // 🌙 LUNAR

        case 'lunar':

            ctx.beginPath()

            ctx.arc(
                0, 0, 85,
                0, Math.PI * 2
            )

            ctx.fill()

            ctx.shadowBlur = 0

            circulo(
                ctx,
                35, -25, 77,
                aura.fondo
            )

            break

        // ☀️ SOLAR

        case 'solar':

            for (let i = 0; i < 12; i++) {

                const angulo =
                    i * Math.PI / 6

                linea(
                    ctx,
                    Math.cos(angulo) * 70,
                    Math.sin(angulo) * 70,
                    Math.cos(angulo) * 105,
                    Math.sin(angulo) * 105,
                    aura.secundario,
                    8
                )
            }

            circulo(
                ctx,
                0, 0, 55,
                aura.principal
            )

            break

        // 🌑 SOMBRÍA Y VACÍO

        case 'sombria':
        case 'vacio':

            for (let i = 0; i < 4; i++) {

                ctx.beginPath()

                ctx.arc(
                    0, 0,
                    55 + i * 13,
                    i * 0.8,
                    Math.PI * 1.7 + i * 0.8
                )

                ctx.strokeStyle =
                    aura.principal

                ctx.lineWidth = 9 - i

                ctx.stroke()
            }

            circulo(
                ctx,
                0, 0, 48,
                '#030307'
            )

            break

        // 🔮 ESPIRITUAL

        case 'espiritual':

            circulo(
                ctx,
                0, -10, 75,
                aura.principal
            )

            circulo(
                ctx,
                -25, -35, 20,
                aura.secundario + '90'
            )

            ctx.beginPath()

            ctx.moveTo(-45, 65)
            ctx.lineTo(45, 65)
            ctx.lineTo(65, 95)
            ctx.lineTo(-65, 95)

            ctx.closePath()

            ctx.fillStyle = aura.secundario
            ctx.fill()

            break

        // 🌊 ACUÁTICA

        case 'acuatica':

            ctx.beginPath()
            ctx.moveTo(0, -100)

            ctx.bezierCurveTo(
                20, -55,
                85, 5,
                75, 45
            )

            ctx.bezierCurveTo(
                65, 120,
                -65, 120,
                -75, 45
            )

            ctx.bezierCurveTo(
                -85, 5,
                -20, -55,
                0, -100
            )

            ctx.closePath()
            ctx.fill()

            ctx.beginPath()

            ctx.arc(
                0, 20, 40,
                0.3, 2.6
            )

            ctx.stroke()

            break

        // 🌿 NATURAL

        case 'natural':

            ctx.beginPath()

            ctx.moveTo(-65, 70)

            ctx.quadraticCurveTo(
                -100, -90,
                90, -90
            )

            ctx.quadraticCurveTo(
                90, 90,
                -65, 70
            )

            ctx.closePath()
            ctx.fill()

            linea(
                ctx,
                -75, 90,
                50, -50,
                aura.secundario,
                7
            )

            break

        // 👑 IMPERIAL

        case 'imperial':

            ctx.beginPath()

            ctx.moveTo(-95, -45)
            ctx.lineTo(-45, -5)
            ctx.lineTo(0, -95)
            ctx.lineTo(45, -5)
            ctx.lineTo(95, -45)
            ctx.lineTo(70, 70)
            ctx.lineTo(-70, 70)

            ctx.closePath()
            ctx.fill()

            for (const px of [-45, 0, 45]) {

                circulo(
                    ctx,
                    px, 40, 10,
                    '#FFFFFF'
                )
            }

            break

        // ✨ DIVINA

        case 'divina':

            for (let i = 0; i < 16; i++) {

                const angulo =
                    i * Math.PI / 8

                linea(
                    ctx,
                    Math.cos(angulo) * 45,
                    Math.sin(angulo) * 45,
                    Math.cos(angulo) * 105,
                    Math.sin(angulo) * 105,
                    aura.principal,
                    5
                )
            }

            circulo(
                ctx,
                0, 0, 45,
                '#FFFFFF'
            )

            break

        // 💠 ABSOLUTA

        case 'absoluta':

            ctx.beginPath()

            ctx.moveTo(0, -105)
            ctx.lineTo(80, -25)
            ctx.lineTo(55, 65)
            ctx.lineTo(0, 105)
            ctx.lineTo(-55, 65)
            ctx.lineTo(-80, -25)

            ctx.closePath()
            ctx.fill()
            ctx.stroke()

            linea(
                ctx,
                0, -105,
                0, 105,
                aura.secundario,
                5
            )

            linea(
                ctx,
                -80, -25,
                80, -25,
                aura.secundario,
                5
            )

            break

        default:

            circulo(
                ctx,
                0, 0, 70,
                aura.principal
            )
    }

    ctx.restore()
}

// ============================================================
// 🌌 CÍRCULO DE ENERGÍA
// ============================================================

// Símbolos nuevos: seis normales y dos exclusivos, sin fuentes externas.
function astralSymbol(ctx,aura,x,y){
    if(!['aurora','cristal','tormenta','rosa','terrenal','estelar','eclipse','infinita'].includes(aura.id)){
        dibujarSimbolo(ctx,aura,x,y,.95);return
    }
    ctx.save();ctx.translate(x,y)
    ctx.strokeStyle=aura.secundario;ctx.fillStyle=aura.principal;ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round'
    ctx.shadowColor=aura.principal;ctx.shadowBlur=14
    const polygon=pts=>{ctx.beginPath();pts.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));ctx.closePath();ctx.fill();ctx.stroke()}
    if(aura.id==='cristal'){
        polygon([[0,-100],[72,-22],[48,67],[0,100],[-48,67],[-72,-22]])
        linea(ctx,0,-100,0,100,'#FFFFFF80',3);linea(ctx,-72,-22,72,-22,'#FFFFFF80',3)
    }else if(aura.id==='estelar'){
        const pts=[];for(let i=0;i<10;i++){const a=i*Math.PI/5-Math.PI/2,r=i%2?39:92;pts.push([Math.cos(a)*r,Math.sin(a)*r])}polygon(pts)
    }else if(aura.id==='terrenal'){
        polygon([[-99,70],[-20,-75],[20,-5],[54,-55],[99,70]])
        linea(ctx,-20,-75,0,-40,aura.secundario,8)
    }else if(aura.id==='rosa'){
        for(let i=0;i<5;i++){ctx.save();ctx.rotate(i*Math.PI*2/5);ctx.beginPath();ctx.ellipse(0,-43,31,43,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore()}circulo(ctx,0,0,23,aura.secundario)
    }else if(aura.id==='eclipse'){
        ctx.beginPath();ctx.arc(0,0,82,0,Math.PI*2);ctx.lineWidth=13;ctx.stroke();circulo(ctx,-10,2,65,aura.fondo)
    }else if(aura.id==='infinita'){
        ctx.beginPath();ctx.moveTo(0,0);ctx.bezierCurveTo(-110,-120,-110,120,0,0);ctx.bezierCurveTo(110,-120,110,120,0,0);ctx.lineWidth=15;ctx.stroke()
    }else if(aura.id==='tormenta'){
        polygon([[-20,-85],[54,-85],[5,-20],[50,-20],[-35,90],[-10,10],[-55,10]])
    }else{
        for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(-90,-34+i*23);ctx.bezierCurveTo(-35,-85+i*23,35,15+i*23,90,-35+i*23);ctx.strokeStyle=i%2?aura.secundario:aura.principal;ctx.lineWidth=9;ctx.stroke()}
    }
    ctx.restore()
}
function leftText(ctx,text,x,y,size,color,weight=700){
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=weight+' '+size+'px '+fonts().family
    ctx.fillStyle=color;ctx.fillText(text,x,y)
}
function sparkle(ctx,x,y,r,color){
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r*.26,y-r*.26);ctx.lineTo(x+r,y);ctx.lineTo(x+r*.26,y+r*.26);ctx.lineTo(x,y+r);ctx.lineTo(x-r*.26,y+r*.26);ctx.lineTo(x-r,y);ctx.lineTo(x-r*.26,y-r*.26);ctx.closePath();ctx.fillStyle=color;ctx.fill()
}
async function render(name,aura,resultado,promedio,rango,frase,especial){
    const f=fonts(),canvas=createCanvas(CONFIG.width,CONFIG.height),ctx=canvas.getContext('2d')
    const bg=ctx.createLinearGradient(0,0,1000,1450)
    bg.addColorStop(0,aura.fondo);bg.addColorStop(.52,'#111426');bg.addColorStop(1,'#080B16')
    ctx.fillStyle=bg;ctx.fillRect(0,0,1000,1450)
    const halo=ctx.createRadialGradient(500,370,25,500,370,480)
    halo.addColorStop(0,aura.principal+'50');halo.addColorStop(1,aura.principal+'00');ctx.fillStyle=halo;ctx.fillRect(0,0,1000,1450)
    for(let i=0;i<85;i++){
        const x=37+(i*193)%926,y=40+(i*137)%1370
        ctx.fillStyle=i%6===0?aura.secundario+'66':'#FFFFFF14';ctx.beginPath();ctx.arc(x,y,i%5===0?2.1:1,0,Math.PI*2);ctx.fill()
    }
    const frame=ctx.createLinearGradient(28,28,972,1422);frame.addColorStop(0,aura.principal);frame.addColorStop(.5,aura.secundario);frame.addColorStop(1,aura.principal)
    rounded(ctx,25,25,950,1400,36,null,frame)
    rounded(ctx,38,38,924,1374,25,'#0B0F1A30','#FFFFFF19')
    label(ctx,'ASTRAL CODEX',500,87,22,aura.secundario,850)
    label(ctx,'AURA PRO ULTRA',500,145,52,'#F7F9FF',880)
    const visibleName=f.emoji?name:name.replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u200d\ufe0e\ufe0f\u20e3]/gu,'').trim()
    label(ctx,visibleName||'Participante',500,207,35,'#D9DFEF',825)
    if(especial){
        rounded(ctx,345,237,310,44,21,aura.principal)
        label(ctx,'OWNER · EXCLUSIVA',500,259,20,aura.fondo,280)
    }else label(ctx,'EDICIÓN MÍSTICA',500,257,20,aura.secundario,750)
    // Sello de energía y órbitas concéntricas.
    const cy=423
    for(const r of [100,121,134]){
        ctx.beginPath();ctx.arc(500,cy,r,0,Math.PI*2);ctx.strokeStyle=aura.principal+'60';ctx.lineWidth=r===121?3:1.4;ctx.stroke()
    }
    for(let i=0;i<24;i++){
        const a=i*Math.PI/12,r=128
        linea(ctx,500+Math.cos(a)*r,cy+Math.sin(a)*r,500+Math.cos(a)*138,cy+Math.sin(a)*138,aura.secundario+'80',2)
    }
    astralSymbol(ctx,aura,500,cy)
    sparkle(ctx,310,385,10,aura.secundario);sparkle(ctx,695,454,8,aura.secundario)
    label(ctx,aura.nombre.toUpperCase(),500,594,47,aura.secundario,860)
    label(ctx,aura.color,500,644,26,'#BFC9DF',850,400)
    rounded(ctx,68,691,864,143,23,'#090E1B99',aura.principal+'80')
    label(ctx,'PODER TOTAL',295,724,20,aura.secundario,360)
    label(ctx,String(promedio)+'%',295,780,76,'#F8FAFF',380)
    linea(ctx,500,712,500,813,'#FFFFFF20',2)
    label(ctx,'RANGO',705,724,20,'#D0D5E2',360)
    label(ctx,rango.nombre,705,781,39,rango.color,370)
    label(ctx,'ATRIBUTOS',500,885,30,aura.secundario,850)
    for(let i=0;i<ATRIBUTOS.length;i++){
        const attr=ATRIBUTOS[i],v=Math.max(0,Math.min(100,Number(resultado[attr])||0)),y=929+i*65
        leftText(ctx,attr,90,y,26,'#DFE6F5')
        rounded(ctx,300,y-8,511,17,8,'#FFFFFF17')
        if(v>0){
            const bar=ctx.createLinearGradient(300,y,811,y);bar.addColorStop(0,aura.principal);bar.addColorStop(1,aura.secundario)
            rounded(ctx,300,y-8,511*v/100,17,Math.min(8,511*v/200),bar)
        }
        label(ctx,v+'%',875,y,25,'#F7F9FF',90)
    }
    rounded(ctx,69,1243,862,92,19,'#FFFFFF0B','#FFFFFF1D')
    label(ctx,aura.descripcion,500,1273,24,'#F2F3FF',815,400,17)
    label(ctx,frase,500,1312,23,aura.secundario,815,400,16)
    label(ctx,'WHATSAPP-BOT',500,1370,22,'#C7D0E1',850)
    label(ctx,'Resultado aleatorio · Solo diversión',500,1400,17,'#A9B4C9',850,400)
    return canvas.encode('jpeg',91)
}

const handler=async(m,e={})=>{
    const conn=e.conn
    if(!conn||!m?.isGroup||!String(m.chat||'').endsWith('@g.us'))return
    if(!/^(aura|aurapro|testaura|energia|energy)$/i.test(String(e.command||'')))return
    const s=state(conn),prefix=e.usedPrefix||'.'
    if(!juegosActivos(m.chat))return aviso(m,conn,s,prefix)
    const messageId=m.key?.id||m.id,duplicate=messageId?m.chat+':'+messageId:''
    if(duplicate&&s.seen.has(duplicate))return
    if(duplicate)s.seen.set(duplicate,true)
    const action=String(e.text||(e.args||[]).join(' ')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().split(/\s+/)[0]
    try {
        return await enqueue(async()=>{
            if(!juegosActivos(m.chat))return aviso(m,conn,s,prefix)
            const meta=await metadata(conn,m.chat,s,e)
            // Historial propio, sin exponer el registro de otros participantes.
            const t=action==='historial'?author(m):target(m)
            const person=await identity(conn,m,t,meta)
            if(!person)return
            if(action==='historial')return showHistory(conn,m,person)
            const name=await displayName(conn,m,s,person,t)
            const owner=await ownerTarget(conn,m,meta,person,e)
            if(!juegosActivos(m.chat))return aviso(m,conn,s,prefix)
            const lista=owner?[...AURAS,...AURAS_OWNER]:AURAS
            const aura=lista[randomInt(lista.length)],especial=AURAS_OWNER.some(a=>a.id===aura.id)
            const {resultado,promedio}=generarEstadisticas(),rango=clasificar(promedio),frase=FRASES[randomInt(FRASES.length)]
            const record={aura:aura.nombre,emoji:aura.emoji,color:aura.color,atributos:resultado,promedio,rango:rango.nombre,especial,fecha:new Date().toISOString()}
            let image
            try{image=await render(name,aura,resultado,promedio,rango,frase,especial)}catch{}
            if(!juegosActivos(m.chat))return aviso(m,conn,s,prefix)
            const caption=aura.emoji+' @'+person.who.split('@')[0],mentions=[person.who]
            const content=image?.length?{image,caption,mentions}:{text:caption+'\n🔮 *'+aura.nombre+'* · '+promedio+'%\n'+rango.nombre+'\n'+ATRIBUTOS.map(v=>v+': '+resultado[v]+'%').join(' · ')+'\n_Resultado aleatorio · Solo diversión_',mentions}
            const sent=await withTimeout(()=>conn.sendMessage(m.chat,content,{quoted:m}),30000)
            if(sent)try{await saveAura(person,record)}catch(error){
                const code=String(error?.code||error?.message||'ERROR').slice(0,180)
                if(!s.errors||!s.errors.has(code)){s.errors?.set(code,true);console.warn('[AURA V3] No se guardó el historial:',code)}
            }
        })
    }catch{}
}
handler.help=['aura','aura @usuario','aura historial','aurapro','testaura','energia','energy']
handler.tags=['fun','juego']
handler.command=/^(aura|aurapro|testaura|energia|energy)$/i
handler.group=true
export default handler
