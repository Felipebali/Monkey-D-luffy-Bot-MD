/**
 * 📂 plugins/welcome.js
 *
 * WELCOME & LEAVE V4.0 — SMART COMMUNITY
 * Diseño limpio · Sin APIs externas
 *
 * ✓ Imágenes generadas automáticamente
 * ✓ Diseños aleatorios de bienvenida
 * ✓ Diseños aleatorios de despedida
 * ✓ 40 frases diferentes
 * ✓ Sin utilizar fotos del grupo
 * ✓ Menciones reales PN/LID
 * ✓ Eventos Baileys + stubs de respaldo
 * ✓ Protección PN/LID contra duplicados y recargas
 * ✓ Cola limitada y agrupación de ingresos
 * ✓ Compatibilidad de lectura con blacklist.json
 * ✓ Roboto y Noto Color Emoji si existen
 * ✓ Sin APIs externas
 * ✓ Sin archivos temporales
 * ✓ Sin mensajes privados
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { LRUCache } from 'lru-cache'
import fs from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    width: 960,
    height: 540,
    calidad: 88,
    maxGrupos: 1000,
    esperaWelcome: 4500,
    esperaLeave: 1400,
    ventanaDuplicado: 12000,
    timeoutMetadata: 8000,
    intervalo: 700,
    concurrencia: 2,
    maxPendientesGrupo: 500,
    maxMenciones: 20,
    debug: false
}

// Un único estado por proceso para sobrevivir a recargas del plugin.
const KEY = Symbol.for('whatsapp-bot.welcome.smart.v40')
if (!globalThis[KEY]) {
    globalThis[KEY] = {
        activos: new Set(),
        pendientes: new Map(),
        enCurso: new Set(),
        vistos: new LRUCache({ max: 10000, ttl: 120000 }),
        senales: new LRUCache({ max: 15000, ttl: 300000 }),
        entregados: new LRUCache({ max: 15000, ttl: 45000 }),
        aliases: new LRUCache({ max: 15000, ttl: 1800000 }),
        nombres: new LRUCache({ max: 1000, ttl: 300000 }),
        ultimosDisenos: new Map(),
        ultimasFrases: new Map(),
        listeners: new WeakMap(),
        timer: null,
        conn: null,
        seq: 0,
        fuentes: null
    }
}
const mem = globalThis[KEY]
if (mem.timer) clearInterval(mem.timer)
const INSTANCIA = Symbol('welcome.v40')
mem.instancia = INSTANCIA
const { activos, ultimosDisenos, ultimasFrases } = mem
const require = createRequire(import.meta.url)

function cargarFuentes() {
    if (mem.fuentes) return mem.fuentes
    const fuentes = { roboto: false, emoji: false }
    try {
        const base = path.dirname(require.resolve('@fontsource/roboto/package.json'))
        const archivos = [
            'roboto-latin-400-normal.woff2',
            'roboto-latin-500-normal.woff2',
            'roboto-latin-600-normal.woff2',
            'roboto-latin-700-normal.woff2'
        ]
        for (const nombre of archivos) {
            const archivo = path.join(base, 'files', nombre)
            if (!fs.existsSync(archivo)) continue
            try {
                if (GlobalFonts.registerFromPath(archivo, 'Welcome Roboto')) fuentes.roboto = true
            } catch {}
        }
    } catch {}
    for (const archivo of [
        path.resolve('fonts/NotoColorEmoji.ttf'),
        path.resolve('assets/fonts/NotoColorEmoji.ttf'),
        path.resolve('media/fonts/NotoColorEmoji.ttf'),
        path.resolve('src/fonts/NotoColorEmoji.ttf'),
        '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
    ]) {
        try {
            if (fs.existsSync(archivo) && GlobalFonts.registerFromPath(archivo, 'Welcome Emoji')) {
                fuentes.emoji = true
                break
            }
        } catch {}
    }
    mem.fuentes = fuentes
    return fuentes
}

function familiaFuente() {
    const fuentes = cargarFuentes()
    return [
        fuentes.roboto ? '"Welcome Roboto"' : '',
        '"DejaVu Sans"', 'Arial',
        fuentes.emoji ? '"Welcome Emoji"' : '',
        'sans-serif'
    ].filter(Boolean).join(', ')
}

// ============================================================
// DISEÑOS DE BIENVENIDA
// ============================================================

// Ocho paletas por evento. El título siempre usa un color de alto contraste.
const WELCOME_THEMES = [
    { fondo: '#101B17', secundario: '#1B2D24', principal: '#A7E4BD', brillo: '#E3F8E7' },
    { fondo: '#171525', secundario: '#29233C', principal: '#C9B7F5', brillo: '#EEE6FF' },
    { fondo: '#0E1B29', secundario: '#1B3043', principal: '#A1D6EF', brillo: '#E4F4FC' },
    { fondo: '#21171D', secundario: '#352631', principal: '#E9B7CD', brillo: '#FFE6EF' },
    { fondo: '#231A13', secundario: '#3B2A20', principal: '#EFC59D', brillo: '#FFF0D8' },
    { fondo: '#10201E', secundario: '#203830', principal: '#9EE0D0', brillo: '#E1FFF5' },
    { fondo: '#1B1A15', secundario: '#322B1B', principal: '#E4D09C', brillo: '#FCF2D8' },
    { fondo: '#171B2A', secundario: '#292E43', principal: '#AAB9F5', brillo: '#E8EDFF' }
]
const LEAVE_THEMES = [
    { fondo: '#151721', secundario: '#252A38', principal: '#BBC3D7', brillo: '#EDF0F8' },
    { fondo: '#24191C', secundario: '#37262B', principal: '#E7B2B2', brillo: '#FCE8E8' },
    { fondo: '#1A1727', secundario: '#2C2540', principal: '#C5B4E9', brillo: '#F0E9FF' },
    { fondo: '#132030', secundario: '#233248', principal: '#ACC8ED', brillo: '#EDF5FF' },
    { fondo: '#222016', secundario: '#342E22', principal: '#D9C89F', brillo: '#F9F0DC' },
    { fondo: '#17191A', secundario: '#292C2D', principal: '#C4CBC8', brillo: '#EEF2EF' },
    { fondo: '#261D27', secundario: '#372A39', principal: '#E0B8CF', brillo: '#FCEBF5' },
    { fondo: '#122322', secundario: '#233633', principal: '#9DD5D3', brillo: '#E6F9F8' }
]

// Frases cortas, naturales y aptas tanto para una persona como para varias.
const FRASES_WELCOME = [
    'Acá nunca faltan las risas, los memes y esas charlas que empiezan con un hola y terminan en cualquier cosa. 😄',
    'Una persona nueva, una historia nueva. Lo lindo del grupo es que cada quien le pone su propia onda. ✨',
    'Ya hay un lugarcito reservado entre las charlas, los memes y alguno que otro chisme. 👀',
    'No hace falta conocerse de antes para pasarla bien. Todo empieza con una buena charla. 🤝',
    'Este grupo tiene un poco de todo: humor, historias, opiniones y gente con ganas de pasarla bien. 🤍',
    'Que la primera charla sea el comienzo de muchas risas y buenos momentos. ¡Qué lindo sumar gente nueva! 🌿',
    'Por acá una conversación tranquila puede convertirse en una tormenta de memes en cuestión de minutos. 😂',
    'Lo mejor del grupo no es la cantidad de mensajes, sino la gente que hace que valga la pena leerlos. ✨',
    'Entre el chisme del día y las conversaciones espontáneas, seguro aparece alguna historia para recordar. 👀',
    'Cada integrante suma algo distinto, y eso es justamente lo que hace divertido compartir este espacio. 🫶',
    'Hay días tranquilos, días de locura y charlas que nadie vio venir. Así es la vida en el grupo. 😄',
    'Una nueva cara siempre trae nuevas historias, nuevas perspectivas y, con suerte, buenos memes. ✨',
    'Acá hay lugar para la gente charlatana, la gente tranquila y quienes aparecen justo cuando empieza el chisme. 😏',
    'El buen humor y las conversaciones inesperadas suelen ser los protagonistas por acá. ¡A disfrutar! 🎉',
    'Que este espacio sea uno de esos rincones donde se pueda charlar, reír y desconectar un rato. 🌙',
    'El grupo acaba de sumar una nueva oportunidad de conocer gente, compartir momentos y crear buenas historias. 🤍',
    'Por acá no hace falta aparentar nada: lo importante es poder ser uno mismo y compartir con respeto. 🌿',
    'Las mejores conversaciones suelen aparecer sin planearlas. Quién sabe qué historia empieza hoy. ✨',
    'Los memes están listos, las charlas no faltan y siempre hay lugar para sumar buena compañía. 😄',
    'Un grupo se vuelve especial cuando su gente puede compartir, reír y sentirse cómoda siendo como es. 🫶'
]
const FRASES_LEAVE = [
    'Gracias por haber formado parte.',
    'Hasta otra oportunidad.',
    'Que todo vaya bien.',
    'Gracias por los momentos compartidos.',
    'Nos cruzaremos en otra ocasión.',
    'Que sigan los buenos momentos.',
    'Cada etapa tiene su final.',
    'Un saludo y mucha suerte.',
    'Gracias por el tiempo compartido.',
    'Que vengan cosas buenas.',
    'Hasta la próxima.',
    'Se cierra una pequeña etapa.',
    'Que todo salga bien de ahora en más.',
    'Gracias por las charlas.',
    'Que la vida traiga buenas sorpresas.',
    'Muchos éxitos en lo que venga.',
    'Nos quedamos con los buenos recuerdos.',
    'Que sigan las risas, donde sea.',
    'Un abrazo y buen camino.',
    'Siempre habrá nuevas oportunidades.'
]

// ============================================================
// UTILIDADES
// ============================================================

function debug(...args) {
    if (CONFIG.debug) {
        console.log('[WELCOME-ULTRA]', ...args)
    }
}

function guardarMemoria(mapa, clave, valor) {
    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > CONFIG.maxGrupos * 2) {
        mapa.delete(mapa.keys().next().value)
    }
}

function elegirAleatorio(lista, mapa, clave) {
    const anterior = mapa.get(clave)

    const disponibles = lista.filter(
        item => item !== anterior
    )

    const opciones = disponibles.length
        ? disponibles
        : lista

    const elegido = opciones[
        randomInt(opciones.length)
    ]

    guardarMemoria(
        mapa,
        clave,
        elegido
    )

    return elegido
}

function obtenerTema(chat, tipo) {
    const temas = tipo === 'welcome'
        ? WELCOME_THEMES
        : LEAVE_THEMES

    return elegirAleatorio(
        temas,
        ultimosDisenos,
        `${chat}:${tipo}`
    )
}

function obtenerFrase(chat, tipo) {
    const frases = tipo === 'welcome'
        ? FRASES_WELCOME
        : FRASES_LEAVE

    return elegirAleatorio(
        frases,
        ultimasFrases,
        `${chat}:${tipo}`
    )
}

// ============================================================
// NORMALIZACIÓN PN / LID
// ============================================================

function normalizarJid(value, dominio = '') {
    let jid = String(value || '').trim().toLowerCase()
        .replace(/:\d+(?=@)/, '').replace(/@c\.us$/, '@s.whatsapp.net')
    if (dominio && /^\+?\d+$/.test(jid)) jid = jid.replace(/^\+/, '') + '@' + dominio
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid) ? jid : ''
}

function ids(...valores) {
    return [...new Set(valores.flat(Infinity).map(x => normalizarJid(x)).filter(Boolean))]
}

const iguales = (a, b) => a.some(jid => b.includes(jid))
const compatibles = refs => refs.length > 0 &&
    refs.filter(jid => jid.endsWith('@lid')).length <= 1 &&
    refs.filter(jid => jid.endsWith('@s.whatsapp.net')).length <= 1
const comparables = (a, b) => a.some(x => b.some(y => x.split('@')[1] === y.split('@')[1]))

function idsParticipante(value) {
    if (typeof value === 'string') {
        const texto = value.trim()
        if (texto.startsWith('{')) {
            try { return idsParticipante(JSON.parse(texto)) } catch { return [] }
        }
        return ids(value)
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) return []
    return ids(
        value.id, value.jid, value.participant, value.participantAlt,
        normalizarJid(value.lid, 'lid'), normalizarJid(value.participantLid, 'lid'),
        normalizarJid(value.phoneNumber, 's.whatsapp.net'),
        normalizarJid(value.pn, 's.whatsapp.net'),
        normalizarJid(value.participantPn, 's.whatsapp.net')
    )
}

function aprender(refs) {
    if (!compatibles(refs) || refs.length !== 2) return
    const conflicto = refs.some(jid => {
        const anterior = mem.aliases.get(jid)
        return anterior && (anterior.conflicto || !refs.includes(anterior.otro))
    })
    if (conflicto) {
        for (const jid of refs) {
            const otro = mem.aliases.get(jid)?.otro
            if (otro) mem.aliases.set(otro, { conflicto: true })
            mem.aliases.set(jid, { conflicto: true })
        }
        return
    }
    mem.aliases.set(refs[0], { otro: refs[1] })
    mem.aliases.set(refs[1], { otro: refs[0] })
}

function ampliar(refs) {
    if (refs.some(jid => mem.aliases.get(jid)?.conflicto)) return refs
    const nuevos = ids(refs, refs.map(jid => mem.aliases.get(jid)?.otro))
    return compatibles(nuevos) ? nuevos : refs
}

function obtenerBotIds(conn) {
    return ampliar(idsParticipante(conn?.user))
}

function conTimeout(fn, ms) {
    let timer
    return Promise.race([
        Promise.resolve().then(fn),
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error('Tiempo de espera agotado')), ms)
        })
    ]).finally(() => clearTimeout(timer))
}

async function resolverAlias(conn, refs) {
    const base = ampliar(refs)
    if (base.length !== 1 || mem.aliases.get(base[0])?.conflicto) return base
    const mapa = conn?.signalRepository?.lidMapping
    const esLid = base[0].endsWith('@lid')
    const metodo = esLid ? mapa?.getPNForLID : mapa?.getLIDForPN
    if (typeof metodo !== 'function') return base
    try {
        const resultado = await conTimeout(() => metodo.call(mapa, base[0]), 1000)
        const par = ids(base, normalizarJid(resultado, esLid ? 's.whatsapp.net' : 'lid'))
        aprender(par)
        return ampliar(base)
    } catch { return base }
}

// ============================================================
// BASE DE DATOS
// ============================================================

function obtenerChat(id) {
    if (!global.db || !global.db.data) {
        return null
    }

    if (!global.db.data.chats) {
        global.db.data.chats = {}
    }

    if (!global.db.data.chats[id]) {
        global.db.data.chats[id] = {}
    }

    return global.db.data.chats[id]
}

// ============================================================
// IMÁGENES MINIMALISTAS (960 x 540)
// ============================================================

function ajustarTexto(ctx, texto, x, y, ancho, tamano, minimo = 20, peso = 600) {
    let size = tamano
    let contenido = String(texto || '')
    const fuente = () => ctx.font = `${peso} ${size}px ${familiaFuente()}`
    fuente()
    while (ctx.measureText(contenido).width > ancho && size > minimo) {
        size--
        fuente()
    }
    if (ctx.measureText(contenido).width > ancho) {
        const grafemas = Array.from(new Intl.Segmenter('es', {
            granularity: 'grapheme'
        }).segment(contenido), x => x.segment)
        while (grafemas.length &&
            ctx.measureText(grafemas.join('') + '…').width > ancho) {
            grafemas.pop()
        }
        contenido = grafemas.join('') + '…'
    }
    ctx.fillText(contenido, x, y)
}

function nombreVisual(grupo) {
    let nombre = String(grupo || 'Grupo').slice(0, 400).normalize('NFKC')
        .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, ' ')
    // Con fuente de color registrada se preservan emojis; sin ella se evita
    // dibujar cuadrados. El nombre real en WhatsApp nunca se modifica.
    if (!cargarFuentes().emoji) {
        nombre = nombre.replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, '')
            .replace(/[^\p{L}\p{M}\p{N} .,_&+!?¡¿'’()–—-]/gu, ' ')
    } else {
        nombre = nombre.replace(/[^\p{L}\p{M}\p{N}\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\uFE0F\u200D\u20E3 .,_&+!?¡¿'’()–—-]/gu, ' ')
    }
    return nombre.replace(/\s+/g, ' ').trim() || 'Nuestro grupo'
}

function dibujarIcono(ctx, x, y, tema, welcome) {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = tema.principal + '13'
    ctx.strokeStyle = tema.principal + '44'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(0, 0, 64, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = tema.principal
    ctx.fillStyle = tema.principal
    ctx.lineWidth = 4.8
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (welcome) {
        // Contorno de persona y signo +; no depende de fuentes emoji.
        ctx.beginPath()
        ctx.arc(-11, -15, 14, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(-34, 30)
        ctx.bezierCurveTo(-34, 3, 12, 3, 12, 30)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(30, -10)
        ctx.lineTo(30, 14)
        ctx.moveTo(18, 2)
        ctx.lineTo(42, 2)
        ctx.stroke()
    } else {
        // Luna creciente trazada directamente, sin efectos llamativos.
        ctx.beginPath()
        ctx.moveTo(10, -30)
        ctx.bezierCurveTo(-40, -27, -40, 33, 10, 30)
        ctx.bezierCurveTo(-10, 16, -10, -16, 10, -30)
        ctx.closePath()
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(27, -27)
        ctx.quadraticCurveTo(28, -19, 36, -18)
        ctx.quadraticCurveTo(28, -17, 27, -9)
        ctx.quadraticCurveTo(26, -17, 18, -18)
        ctx.quadraticCurveTo(26, -19, 27, -27)
        ctx.fill()
    }
    ctx.restore()
}

async function crearImagen(chat, grupo, tipo, cantidad) {
    const tema = obtenerTema(chat, tipo)
    const welcome = tipo === 'welcome'
    const { width: w, height: h } = CONFIG
    const canvas = createCanvas(w, h)
    const ctx = canvas.getContext('2d')

    // Degradado sutil, sin partículas, brillo intenso ni marcos gruesos.
    const fondo = ctx.createLinearGradient(0, 0, w, h)
    fondo.addColorStop(0, tema.fondo)
    fondo.addColorStop(1, tema.secundario)
    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, w, h)

    // Dos líneas decorativas discretas y una pequeña marca central.
    ctx.strokeStyle = tema.principal + '23'
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(40, 90)
    ctx.lineTo(40, 40)
    ctx.lineTo(90, 40)
    ctx.moveTo(w - 90, h - 40)
    ctx.lineTo(w - 40, h - 40)
    ctx.lineTo(w - 40, h - 90)
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    dibujarIcono(ctx, w / 2, 146, tema, welcome)

    const titulo = welcome
        ? cantidad > 1 ? '¡Bienvenidos!' : '¡Bienvenido/a!'
        : 'Hasta pronto.'
    ctx.fillStyle = tema.brillo
    ajustarTexto(ctx, titulo, w / 2, 270, w - 120, 64, 42, 700)

    // El grupo aparece una sola vez; no se incluyen marcas de versión.
    ctx.fillStyle = tema.principal
    ajustarTexto(ctx, nombreVisual(grupo), w / 2, 343, w - 144, 30, 22, 500)

    ctx.strokeStyle = tema.principal + '55'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(w / 2 - 34, 406)
    ctx.lineTo(w / 2 + 34, 406)
    ctx.stroke()

    if (cantidad > 1) {
        ctx.fillStyle = tema.brillo + 'BB'
        const detalle = welcome
            ? `${cantidad} nuevos integrantes`
            : `${cantidad} integrantes menos`
        ajustarTexto(ctx, detalle, w / 2, 452, w - 144, 23, 18, 500)
    }
    return canvas.toBuffer('image/jpeg', CONFIG.calidad)
}

// ============================================================
// MENSAJES LIMPIOS — menciones visibles, sin marcos ni firma.
// ============================================================

function crearMensaje(chat, grupo, usuarios, tipo) {
    const multiple = usuarios.length > 1
    const menciones = usuarios.map(user => '@' + user.split('@')[0]).join(', ')
    const frase = obtenerFrase(chat, tipo)
    if (tipo === 'welcome') {
        const titulos = multiple
            ? ['✨ *¡Qué lindo sumar gente nueva!*', '🫶 *¡Tenemos gente nueva!*', '🌿 *¡Bienvenidos/as al grupo!*']
            : ['✨ *¡Qué lindo tenerte por acá!*', '🫶 *¡Una nueva cara en el grupo!*', '🌿 *¡Bienvenido/a al grupo!*']
        const saludo = titulos[randomInt(titulos.length)]
        return [
            saludo, '', '👋 ' + menciones, '', frase, '',
            multiple ? '💬 Si les pinta, cuenten algo de ustedes o manden un hola.'
                : '💬 Si te pinta, contanos algo de vos o mandá un hola.',
            '*Presentarse no es obligatorio.*', '',
            multiple ? '🤍 _Siéntanse a gusto y disfruten del grupo._' : '🤍 _Sentite a gusto y disfrutá del grupo._'
        ].join('\n')
    }
    return menciones + (multiple ? ' ya no están en el grupo.' : ' ya no está en el grupo.') +
        '\n\n_' + frase + '_ 🤍'
}

async function enviarEvento(conn, chat, grupo, usuarios, tipo, vigente) {
    if (!usuarios.length || obtenerChatConfigurado(chat)?.[tipo] !== true) return false
    const caption = crearMensaje(chat, grupo, usuarios, tipo)
    let imagen
    try { imagen = await crearImagen(chat, grupo, tipo, usuarios.length) }
    catch (error) { console.warn('[WELCOME V4] Canvas:', error?.message || error) }
    if (mem.instancia !== INSTANCIA || obtenerChatConfigurado(chat)?.[tipo] !== true || (vigente && !vigente())) return false
    // No reintentar automáticamente un envío que WhatsApp pudo aceptar:
    // hacerlo podría duplicar mensajes. Si falla la generación, usar texto.
    if (imagen) await conn.sendMessage(chat, { image: imagen, mimetype: 'image/jpeg', caption, mentions: usuarios })
    else await conn.sendMessage(chat, { text: caption, mentions: usuarios })
    return true
}

// ============================================================
// COMANDO WELCOME
// ============================================================

const handler = async (
    m,
    {
        conn,
        isAdmin,
        isOwner,
        isROwner,
        command
    }
) => {
    if (!m.isGroup) return
    activarEventos(conn)

    if (
        !isAdmin &&
        !isOwner &&
        !isROwner
    ) {
        return conn.sendMessage(
            m.chat,
            {
                text:
                    '⚠️ Solo los administradores o propietarios pueden cambiar esta configuración.'
            },
            {
                quoted: m
            }
        )
    }

    const chat = obtenerChat(m.chat)

    if (!chat) return

    if (activos.has(m.chat)) return

    activos.add(m.chat)

    try {
        const clave = /^(leave|despedida)$/i.test(command)
            ? 'leave'
            : 'welcome'
        const activar = chat[clave] !== true


        chat[clave] = activar

        const nombre = clave === 'welcome' ? 'Bienvenida' : 'Despedida'
        const mensaje = activar
            ? `🟢 *${nombre} activada.*`
            : `🔴 *${nombre} desactivada.*`

        await conn.sendMessage(
            m.chat,
            {
                text: mensaje
            },
            {
                quoted: m
            }
        )

    } catch (error) {
        debug(
            'Error de configuración:',
            error.message
        )

        await conn.sendMessage(
            m.chat,
            {
                text:
                    '❌ No pude actualizar la configuración.'
            },
            {
                quoted: m
            }
        )

    } finally {
        activos.delete(m.chat)
    }
}

// ============================================================
// DETECTAR ENTRADAS Y SALIDAS
// ============================================================

// Aceptar únicamente grupos y configuración ya creada.
function obtenerChatConfigurado(chat) {
    return global.db?.data?.chats?.[chat] || null
}

function claveSignal(chat, jid) {
    return chat + ':' + jid
}

function ultimaSenal(chat, refs) {
    let anterior = null
    for (const jid of refs) {
        const dato = mem.senales.get(claveSignal(chat, jid))
        if (dato && (!anterior || dato.seq > anterior.seq)) anterior = dato
    }
    return anterior
}

function marcarSenal(chat, refs, dato) {
    for (const jid of refs) {
        const key = claveSignal(chat, jid)
        const anterior = mem.senales.get(key)
        if (!anterior || anterior.seq <= dato.seq) mem.senales.set(key, dato)
    }
}

function registrarUsuarios(conn, chat, participantes, tipo, idEvento = '', requierePresencia = false) {
    if (!conn || typeof chat !== 'string' || !chat.endsWith('@g.us') || !obtenerChatConfigurado(chat)?.[tipo]) return
    if (!Array.isArray(participantes)) return
    if (idEvento) {
        const key = chat + ':' + tipo + ':' + idEvento
        if (mem.vistos.has(key)) return
        mem.vistos.set(key, true)
    }
    let lote = mem.pendientes.get(chat)
    const ahora = Date.now()
    for (const value of participantes) {
        const base = idsParticipante(value)
        if (!compatibles(base)) continue
        aprender(base)
        const refs = ampliar(base)
        if (iguales(refs, obtenerBotIds(conn))) continue
        const anterior = ultimaSenal(chat, refs)
        if (anterior && anterior.tipo === tipo && ahora - anterior.at < CONFIG.ventanaDuplicado) {
            const pendiente = lote?.items.find(x => x.seq === anterior.seq && !x.done && !x.cancelado)
            if (pendiente) {
                const unidos = ids(pendiente.refs, refs)
                if (compatibles(unidos)) pendiente.refs = unidos
                pendiente.requierePresencia = pendiente.requierePresencia && requierePresencia
            }
            marcarSenal(chat, refs, anterior)
            continue
        }
        if (!lote) {
            if (mem.pendientes.size >= CONFIG.maxGrupos) {
                console.warn('[WELCOME V4] Límite de grupos pendientes.')
                return
            }
            lote = { chat, conn, items: [] }
            mem.pendientes.set(chat, lote)
        }
        lote.conn = conn
        const opuestos = lote.items.filter(x => !x.done && !x.cancelado &&
            x.tipo !== tipo && iguales(ampliar(x.refs), refs))
        for (const viejo of opuestos) viejo.cancelado = true
        if (anterior && anterior.tipo !== tipo) {
            for (const jid of refs) mem.entregados.delete(claveSignal(chat, jid))
        }
        const seq = ++mem.seq
        const dato = { tipo, seq, at: ahora }
        marcarSenal(chat, refs, dato)
        // Si la persona entra y sale antes de recibir la bienvenida,
        // no generar dos avisos por un ingreso que duró unos segundos.
        if (tipo === 'leave' && opuestos.some(x => x.tipo === 'welcome' && !x.enviando)) {
            debug('Ingreso fugaz omitido', chat)
            continue
        }
        lote.items = lote.items.filter(x => !x.done && !x.cancelado)
        if (lote.items.length >= CONFIG.maxPendientesGrupo) {
            console.warn('[WELCOME V4] Límite de participantes pendientes:', chat)
            break
        }
        lote.items.push({
            refs, tipo, seq, at: ahora, intentos: 0, requierePresencia,
            due: ahora + (tipo === 'welcome' ? CONFIG.esperaWelcome : CONFIG.esperaLeave),
            cancelado: false, done: false, enviando: false
        })
    }
    if (lote && !lote.items.length && !mem.enCurso.has(chat)) mem.pendientes.delete(chat)
}

function recibirEvento(conn, dato) {
    if (mem.instancia !== INSTANCIA || !dato || typeof dato !== 'object') return
    const accion = String(dato.action || '').toLowerCase()
    if (!['add', 'remove'].includes(accion)) return
    const chat = dato.id
    if (typeof chat !== 'string' || !chat.endsWith('@g.us')) return
    // author/authorPn es la persona que realizó la acción, no el integrante.
    // Los parámetros ilegibles se descartan; el stub de respaldo puede recuperarlos.
    registrarUsuarios(conn, chat, dato.participants, accion === 'add' ? 'welcome' : 'leave')
}

function activarEventos(conn) {
    if (!conn?.ev || typeof conn.ev.on !== 'function') return
    mem.conn = conn
    const previo = mem.listeners.get(conn.ev)
    if (previo) {
        previo.conn = conn
        return
    }
    // El callback permanece único; dispatch se actualiza al recargar.
    const registro = { conn, listener: null }
    registro.listener = dato => {
        try { mem.dispatch?.(registro.conn, dato) }
        catch (error) { console.warn('[WELCOME V4] Evento:', error?.message || error) }
    }
    conn.ev.on('group-participants.update', registro.listener)
    mem.listeners.set(conn.ev, registro)
    debug('Eventos de grupo vinculados')
}

async function cargarMetadata(conn, chat) {
    try {
        const meta = await conTimeout(() => conn.groupMetadata(chat), CONFIG.timeoutMetadata)
        if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
        if (meta.subject) mem.nombres.set(chat, meta.subject)
        const personas = meta.participants.map(p => {
            const refs = idsParticipante(p)
            aprender(refs)
            return { p, refs }
        }).filter(x => compatibles(x.refs))
        return { meta, personas }
    } catch (error) {
        debug('Metadata:', error?.message || error)
        return { meta: null, personas: [] }
    }
}

async function obtenerBloqueados() {
    try {
        const db = JSON.parse(await readFile(path.resolve('database/blacklist.json'), 'utf8'))
        if (!db || typeof db !== 'object' || Array.isArray(db)) return []
        const lista = []
        for (const [key, r] of Object.entries(db)) {
            if (!r || typeof r !== 'object' || r.banned !== true) continue
            const refs = ids(
                normalizarJid(key, 's.whatsapp.net'),
                normalizarJid(r.lid, 'lid'),
                normalizarJid(r.phoneNumber, 's.whatsapp.net'),
                Array.isArray(r.aliases) ? r.aliases : []
            )
            if (compatibles(refs)) lista.push(refs)
        }
        return lista
    } catch (error) {
        if (error?.code !== 'ENOENT') debug('Lista negra no disponible:', error?.message || error)
        return []
    }
}

function esProtegido(conn, meta, persona, refs) {
    if (iguales(refs, obtenerBotIds(conn))) return true
    if (['admin', 'superadmin'].includes(persona?.admin) ||
        persona?.admin === true || persona?.isAdmin === true || persona?.isSuperAdmin === true) return true
    if (iguales(refs, ampliar(ids(meta?.owner, meta?.ownerPn)))) return true
    const owners = Array.isArray(global.owner) ? global.owner : global.owner ? [global.owner] : []
    return owners.some(entry => {
        const v = Array.isArray(entry) ? entry[0] : entry
        const r = typeof v === 'object' && v ? ids(
            idsParticipante(v), normalizarJid(v.number, 's.whatsapp.net')
        ) : ids(normalizarJid(v, 's.whatsapp.net'))
        return iguales(refs, ampliar(r))
    })
}

function matchPersona(personas, refs) {
    const encontradas = personas.filter(x => iguales(ampliar(x.refs), refs))
    if (encontradas.length > 1) return { conflicto: true }
    if (!encontradas.length) return { persona: null, refs }
    const actual = encontradas[0]
    const unidos = ids(refs, ampliar(actual.refs))
    if (!compatibles(unidos)) return { conflicto: true }
    return { persona: actual.p, refs: unidos }
}

function jidPreferido(persona, refs, meta) {
    const principal = normalizarJid(typeof persona === 'string' ? persona : persona?.id || persona?.jid)
    if (principal && refs.includes(principal)) return principal
    const dominio = meta?.addressingMode === 'lid' ? '@lid' :
        ['pn', 'phone'].includes(meta?.addressingMode) ? '@s.whatsapp.net' : ''
    return refs.find(jid => dominio && jid.endsWith(dominio)) || refs[0]
}

function sigueVigente(chat, item, refs) {
    if (item.cancelado || item.done || obtenerChatConfigurado(chat)?.[item.tipo] !== true) return false
    const ultima = ultimaSenal(chat, refs)
    return !ultima || ultima.tipo === item.tipo || ultima.seq <= item.seq
}

function entregadoReciente(chat, item, refs) {
    const ultimo = ultimaSenal(chat, refs)
    for (const jid of refs) {
        const previo = mem.entregados.get(claveSignal(chat, jid))
        if (previo?.tipo === item.tipo && item.at - previo.at < CONFIG.ventanaDuplicado &&
            // Si el último evento fue contrario al envío previo, se admite reingreso.
            !(ultimo && ultimo.tipo !== item.tipo && ultimo.seq > previo.seq)) return true
    }
    return false
}

function registrarEntrega(chat, candidato) {
    const dato = { tipo: candidato.item.tipo, seq: candidato.item.seq, at: candidato.item.at }
    for (const jid of candidato.refs) mem.entregados.set(claveSignal(chat, jid), dato)
}

function conexionPara(lote) {
    const actual = global.conn || mem.conn
    if (actual && actual !== lote.conn && actual?.groupMetadata && actual?.sendMessage &&
        iguales(obtenerBotIds(actual), obtenerBotIds(lote.conn))) return actual
    return lote.conn
}

async function procesarLote(lote, items) {
    const chat = lote.chat
    const conn = conexionPara(lote)
    if (!conn?.groupMetadata || !conn?.sendMessage || conn.ws?.isOpen === false) {
        // Evitar consumir el mismo lote en cada cambio de conexión.
        for (const item of items) item.due = Date.now() + 3000
        return
    }
    const { meta, personas } = await cargarMetadata(conn, chat)
    if (mem.instancia !== INSTANCIA) return
    const nombre = meta?.subject || mem.nombres.get(chat) || 'Grupo'
    const bloqueados = items.some(x => x.tipo === 'welcome') ? await obtenerBloqueados() : []
    if (mem.instancia !== INSTANCIA) return
    const candidatos = []
    let consultasAlias = 0
    for (const item of items) {
        if (mem.instancia !== INSTANCIA) return
        let refs = ampliar(item.refs)
        if (!sigueVigente(chat, item, refs)) { item.done = true; continue }
        let match = matchPersona(personas, refs)
        if (match.conflicto) { item.done = true; continue }
        // Si la metadata usa otro dominio, intentar el mapeo local de Baileys;
        // se limita el número de consultas por lote.
        if (!match.persona && refs.length === 1 && consultasAlias < 10) {
            consultasAlias++
            refs = await resolverAlias(conn, refs)
            match = matchPersona(personas, refs)
            if (match.conflicto) { item.done = true; continue }
        }
        refs = match.refs
        if (!compatibles(refs) || !sigueVigente(chat, item, refs) ||
            iguales(refs, obtenerBotIds(conn))) { item.done = true; continue }
        aprender(refs)
        item.refs = refs
        marcarSenal(chat, refs, { tipo: item.tipo, seq: item.seq, at: item.at })
        // Para altas, una lista comparable sin coincidencia puede estar
        // desactualizada: comprobar otra vez antes de omitir.
        if (item.tipo === 'welcome' && !match.persona) {
            const ausenteVerificable = meta && personas.length === meta.participants.length &&
                personas.every(p => comparables(refs, ampliar(p.refs)))
            if (ausenteVerificable || item.requierePresencia) {
                if (item.intentos < 2) {
                    item.intentos++
                    item.due = Date.now() + 2500 * item.intentos
                } else item.done = true
                continue
            }
        }
        // No expulsamos ni modificamos la blacklist. Solo evitamos una
        // bienvenida a un bloqueo activo reconocido por identidad exacta.
        if (item.tipo === 'welcome' && bloqueados.some(r => iguales(refs, ampliar(r))) &&
            !esProtegido(conn, meta, match.persona, refs)) {
            item.done = true
            debug('Bienvenida omitida por bloqueo activo:', chat)
            continue
        }
        if (entregadoReciente(chat, item, refs)) { item.done = true; continue }
        const jid = jidPreferido(match.persona, refs, meta)
        if (!jid) { item.done = true; continue }
        const duplicado = candidatos.find(c => c.item.tipo === item.tipo &&
            iguales(c.refs, refs))
        if (duplicado) {
            duplicado.duplicados.push(item)
            continue
        }
        candidatos.push({ item, refs, jid, duplicados: [] })
    }
    for (const tipo of ['welcome', 'leave']) {
        const lista = candidatos.filter(c => c.item.tipo === tipo)
        for (let i = 0; i < lista.length; i += CONFIG.maxMenciones) {
            if (mem.instancia !== INSTANCIA) return
            const porcion = lista.slice(i, i + CONFIG.maxMenciones)
            const enviar = porcion.filter(c => sigueVigente(chat, c.item, c.refs))
            for (const c of porcion) if (!enviar.includes(c)) {
                c.item.done = true
                for (const duplicado of c.duplicados) duplicado.done = true
            }
            if (!enviar.length) continue
            const usuarios = [...new Set(enviar.map(c => c.jid))]
            for (const c of enviar) c.item.enviando = true
            try {
                const ok = await enviarEvento(conn, chat, nombre, usuarios, tipo, () =>
                    enviar.every(c => sigueVigente(chat, c.item, c.refs)))
                if (ok) for (const c of enviar) registrarEntrega(chat, c)
                else for (const c of enviar) {
                    if (sigueVigente(chat, c.item, c.refs)) c.reprogramar = true
                }
            } catch (error) {
                console.warn('[WELCOME V4] Envío no confirmado:', error?.message || error)
                // Resultado incierto: no retransmitir a ciegas.
                for (const c of enviar) registrarEntrega(chat, c)
            } finally {
                for (const c of enviar) {
                    c.item.enviando = false
                    // Si se recargó antes de enviar, conservar tareas no procesadas.
                    if (!c.reprogramar && (mem.instancia === INSTANCIA || mem.entregados.has(claveSignal(chat, c.jid)))) {
                        c.item.done = true
                        for (const duplicado of c.duplicados) duplicado.done = true
                    }
                }
            }
        }
    }
}

function despachar() {
    if (mem.instancia !== INSTANCIA) return
    for (const [chat, lote] of mem.pendientes) {
        if (mem.enCurso.size >= CONFIG.concurrencia) break
        if (mem.enCurso.has(chat)) continue
        lote.items = lote.items.filter(x => !x.done && !x.cancelado &&
            obtenerChatConfigurado(chat)?.[x.tipo] === true &&
            Date.now() - x.at < 120000)
        if (!lote.items.length) { mem.pendientes.delete(chat); continue }
        const listos = lote.items.filter(x => x.due <= Date.now()).slice(0, 60)
        if (!listos.length) continue
        mem.enCurso.add(chat)
        Promise.resolve().then(() => procesarLote(lote, listos))
            .catch(error => {
                console.warn('[WELCOME V4] Cola:', error?.message || error)
                for (const item of listos) {
                    if (item.done || item.cancelado) continue
                    item.intentos++
                    item.due = Date.now() + 5000
                    if (item.intentos > 3) item.done = true
                }
            })
            .finally(() => {
                mem.enCurso.delete(chat)
                const actual = mem.pendientes.get(chat)
                if (actual) {
                    actual.items = actual.items.filter(x => !x.done && !x.cancelado)
                    if (!actual.items.length) mem.pendientes.delete(chat)
                }
            })
    }
}

// Stubs: respaldo para versiones donde no se emite el evento de grupo.
// 27: alta; 31: invitación/alta (se comprueba pertenencia antes de saludar).
// 28 y 32: retirada/salida. No hay operaciones de red dentro del hook.
handler.before = function (m, { conn } = {}) {
    const conexion = conn || this
    activarEventos(conexion)
    const chat = m?.chat || m?.key?.remoteJid
    const tipoStub = Number(m?.messageStubType ?? m?.message?.messageStubType)
    const tipo = [27, 31].includes(tipoStub) ? 'welcome' : [28, 32].includes(tipoStub) ? 'leave' : null
    if (tipo && typeof chat === 'string' && chat.endsWith('@g.us')) {
        registrarUsuarios(conexion, chat, m.messageStubParameters || m.message?.messageStubParameters,
            tipo, m.key?.id || m.id || '', tipoStub === 31)
    }
    return false
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'welcome',
    'welc',
    'wl',
    'leave',
    'despedida'
]

handler.tags = [
    'grupo'
]

handler.command =
    /^(welcome|welc|wl|leave|despedida)$/i

handler.group = true

// Registro temprano y mantenimiento durante conexión, sin llamadas de red
// si no hay eventos pendientes. Un único intervalo por proceso.
mem.dispatch = recibirEvento
if (global.conn?.ev) activarEventos(global.conn)
let vistoEnPlugins = false
mem.timer = setInterval(() => {
    if (mem.instancia !== INSTANCIA) return
    try {
        if (global.plugins && typeof global.plugins === 'object') {
            const activo = Object.values(global.plugins).includes(handler)
            if (activo) vistoEnPlugins = true
            else if (vistoEnPlugins) {
                clearInterval(mem.timer)
                mem.timer = null
                mem.instancia = null
                mem.dispatch = null
                mem.pendientes.clear()
                return
            }
        }
        if (global.conn?.ev) activarEventos(global.conn)
        despachar()
    } catch (error) {
        console.warn('[WELCOME V4] Mantenimiento:', error?.message || error)
    }
}, CONFIG.intervalo)
mem.timer.unref?.()
export default handler
