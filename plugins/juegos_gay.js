
/**
 * ============================================================
 * WHATSAPP-BOT — TEST GAY ULTRA V3.1
 * Rainbow Galaxy Hotfix
 * ============================================================
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown de juego.
 * Sin reacciones.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 * ============================================================
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

const require = createRequire(import.meta.url)

const KEY = Symbol.for('whatsapp-bot.rainbow.v3')
// Migración segura: una recarga de Baileys puede dejar la memoria de otra versión.
const anterior = globalThis[KEY] && typeof globalThis[KEY] === 'object'
    ? globalThis[KEY] : {}
const estado = {
    procesando: anterior.procesando instanceof Set ? anterior.procesando : new Set(),
    avisos: anterior.avisos instanceof Map ? anterior.avisos : new Map(),
    mensajes: anterior.mensajes instanceof LRUCache
        ? anterior.mensajes
        : new LRUCache({ max: 5000, ttl: 120000 })
}
globalThis[KEY] = estado
const { procesando, avisos, mensajes } = estado
async function conTimeout(fn, ms = 2500) {
    let timer
    try {
        return await Promise.race([
            Promise.resolve().then(fn),
            new Promise(resolve => { timer = setTimeout(() => resolve(null), ms) })
        ])
    } finally { clearTimeout(timer) }
}

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'GayRoboto')) {
        FUENTE = 'GayRoboto'
    }

} catch {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '3.1 ULTRA',
    width: 1000,
    height: 1150,
    maxConcurrent: 3,
    cooldownAviso: 15000
}

// ============================================================
// 🎮 COMPROBAR CONFIGURACIÓN DE JUEGOS
// ============================================================

function juegosActivos(chatId) {

    const db = global.db

    const chat =
        db &&
        db.data &&
        db.data.chats &&
        db.data.chats[chatId]

    return Boolean(
        chat &&
        chat.games &&
        chat.juegos !== false
    )
}

// ============================================================
// ⚠️ AVISO DE JUEGOS DESACTIVADOS
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(
    m,
    conn,
    prefijo = '.'
) {

    const ahora = Date.now()

    // Limpiar avisos antiguos.

    for (const [chat, tiempo] of avisos) {

        if (
            ahora - tiempo >= CONFIG.cooldownAviso
        ) {

            avisos.delete(chat)
        }
    }

    // Protección antispam.

    if (avisos.has(m.chat)) return

    avisos.set(m.chat, ahora)

    try {

        await conn.sendMessage(
            m.chat,
            {
                text:
`🎮 *Los minijuegos están desactivados.*

💡 Usá *${prefijo}juegos* para activarlos.`
            },
            {
                quoted: m
            }
        )

    } catch (error) {}
}

// ============================================================
// 🌈 COLORES
// ============================================================

const COLORES = [
    '#FF1744',
    '#FF9100',
    '#FFEA00',
    '#00E676',
    '#2979FF',
    '#D500F9'
]

// ============================================================
// 💬 FRASES SEGÚN PORCENTAJE
// ============================================================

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

// ============================================================
// 👤 NORMALIZAR JID — PN Y LID
// ============================================================

function normalizarJid(jid) {

    if (!jid) return ''

    return String(jid)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

function jidValido(jid) {

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(
        normalizarJid(jid)
    )
}

// ============================================================
// 🔲 RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(
        x + w, y,
        x + w, y + h,
        r
    )

    ctx.arcTo(
        x + w, y + h,
        x, y + h,
        r
    )

    ctx.arcTo(
        x, y + h,
        x, y,
        r
    )

    ctx.arcTo(
        x, y,
        x + w, y,
        r
    )

    ctx.closePath()
}

// ============================================================
// 🔤 TEXTO ADAPTABLE
// ============================================================

function texto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 850
) {

    contenido = String(contenido)

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 16
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(
        contenido,
        x,
        y,
        ancho
    )
}

// ============================================================
// 🌈 DEGRADADO ARCOÍRIS
// ============================================================

function crearArcoiris(
    ctx,
    x1,
    y1,
    x2,
    y2
) {

    const gradiente =
        ctx.createLinearGradient(
            x1, y1,
            x2, y2
        )

    COLORES.forEach((color, i) => {

        gradiente.addColorStop(
            i / (COLORES.length - 1),
            color
        )
    })

    return gradiente
}

// ============================================================
// ✨ ESTRELLAS VECTORIALES
// ============================================================

function estrella(ctx, x, y, radio, color) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    for (let i = 0; i < 8; i++) {

        const angulo =
            i * Math.PI / 4 - Math.PI / 2

        const r =
            i % 2 === 0
                ? radio
                : radio * 0.25

        const px = Math.cos(angulo) * r

        const py = Math.sin(angulo) * r

        if (i === 0) {

            ctx.moveTo(px, py)

        } else {

            ctx.lineTo(px, py)
        }
    }

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// ❤️ CORAZONES VECTORIALES
// ============================================================

function corazon(ctx, x, y, size, color) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    ctx.beginPath()

    ctx.moveTo(0, 40)

    ctx.bezierCurveTo(
        -100, -25,
        -45, -85,
        0, -35
    )

    ctx.bezierCurveTo(
        45, -85,
        100, -25,
        0, 40
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🏳️‍🌈 BANDERA ARCOÍRIS
// ============================================================

function dibujarBandera(ctx, x, y, w, h) {

    ctx.save()

    ctx.shadowColor = '#D500F9'

    ctx.shadowBlur = 30

    rectangulo(
        ctx,
        x, y,
        w, h,
        15
    )

    ctx.fillStyle = '#FFFFFF'

    ctx.fill()

    ctx.shadowBlur = 0

    ctx.clip()

    const alto = h / COLORES.length

    COLORES.forEach((color, i) => {

        ctx.fillStyle = color

        ctx.fillRect(
            x,
            y + i * alto,
            w,
            alto + 1
        )
    })

    ctx.restore()
}

// ============================================================
// 🎨 FONDO NEÓN MULTICOLOR
// ============================================================

function dibujarFondo(ctx, W, H) {

    const fondo =
        ctx.createLinearGradient(
            0, 0, W, H
        )

    fondo.addColorStop(0, '#080511')
    fondo.addColorStop(0.5, '#221035')
    fondo.addColorStop(1, '#071325')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // Luces de neón.

    const luces = [
        {
            x: 0,
            y: 200,
            color: '#FF1744'
        },

        {
            x: W,
            y: 350,
            color: '#2979FF'
        },

        {
            x: 100,
            y: 900,
            color: '#00E676'
        },

        {
            x: W,
            y: H,
            color: '#D500F9'
        }
    ]

    for (const luz of luces) {

        const brillo =
            ctx.createRadialGradient(
                luz.x, luz.y, 0,
                luz.x, luz.y, 450
            )

        brillo.addColorStop(
            0,
            luz.color + '35'
        )

        brillo.addColorStop(
            1,
            luz.color + '00'
        )

        ctx.fillStyle = brillo

        ctx.fillRect(0, 0, W, H)
    }

    // ========================================================
    // ✨ PARTÍCULAS MULTICOLOR
    // ========================================================

    for (let i = 0; i < 85; i++) {

        ctx.globalAlpha =
            randomInt(10, 55) / 100

        ctx.fillStyle =
            COLORES[randomInt(COLORES.length)]

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 6),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // Estrellas decorativas.

    for (let i = 0; i < 14; i++) {

        estrella(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(4, 15),
            COLORES[
                randomInt(COLORES.length)
            ] + '65'
        )
    }

    // Corazones de fondo.

    ctx.save()

    ctx.globalAlpha = 0.10

    for (let i = 0; i < 10; i++) {

        corazon(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(20, 65),
            COLORES[
                randomInt(COLORES.length)
            ]
        )
    }

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR TARJETA PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const resultado =
        obtenerResultado(porcentaje)

    dibujarFondo(
        ctx,
        W,
        H
    )

    const arcoiris =
        crearArcoiris(
            ctx,
            0, 0,
            W, H
        )

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        45
    )

    ctx.strokeStyle = arcoiris

    ctx.lineWidth = 6

    ctx.shadowColor = '#D500F9'

    ctx.shadowBlur = 15

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        40, 40,
        W - 80,
        H - 80,
        35
    )

    ctx.strokeStyle = '#FFFFFF15'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // 🏳️‍🌈 BANDERA PRINCIPAL
    // ========================================================

    dibujarBandera(
        ctx,
        395, 70,
        210, 120
    )

    estrella(
        ctx,
        330, 130, 30,
        '#FFEA00'
    )

    estrella(
        ctx,
        670, 130, 30,
        '#D500F9'
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'RAINBOW ULTRA',
        500, 250, 65,
        '#FFFFFF'
    )

    texto(
        ctx,
        'RAINBOW GALAXY EDITION',
        500, 305, 25,
        '#E9B8FF'
    )

    // ========================================================
    // 👤 PARTICIPANTE
    // ========================================================

    rectangulo(
        ctx,
        100, 345,
        800, 65,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF25'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 377, 40,
        '#FFFFFF',
        740
    )

    // ========================================================
    // 📊 MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500

    const cy = 610

    const radio = 150

    // Círculos decorativos.

    for (let i = 0; i < 3; i++) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio + 15 + i * 10,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle =
            COLORES[i * 2] + '30'

        ctx.lineWidth = 2

        ctx.stroke()
    }

    // Fondo del medidor.

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = '#FFFFFF20'

    ctx.lineWidth = 26

    ctx.stroke()

    // ========================================================
    // 🌈 PROGRESO MULTICOLOR
    // ========================================================

    if (porcentaje > 0) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio,
            -Math.PI / 2,
            -Math.PI / 2 +
                Math.PI * 2 * porcentaje / 100
        )

        ctx.strokeStyle = arcoiris

        ctx.lineWidth = 26

        ctx.lineCap = 'round'

        ctx.shadowColor = '#D500F9'

        ctx.shadowBlur = 35

        ctx.stroke()

        ctx.shadowBlur = 0
    }

    // ========================================================
    // PORCENTAJE CENTRAL
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        cx, cy - 12, 105,
        '#FFFFFF'
    )

    texto(
        ctx,
        'NIVEL DE BRILLO',
        cx, cy + 65, 24,
        '#E9B8FF'
    )

    // ========================================================
    // 🌈 BARRA MULTICOLOR
    // ========================================================

    const total = 24

    const llenas = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        const x = 80 + i * 35

        rectangulo(
            ctx,
            x, 825,
            28, 35,
            7
        )

        ctx.fillStyle = i < llenas

            ? COLORES[
                Math.floor(
                    i * COLORES.length / total
                )
            ]

            : '#FFFFFF18'

        ctx.fill()
    }

    // ========================================================
    // 🏆 CLASIFICACIÓN
    // ========================================================

    rectangulo(
        ctx,
        230, 895,
        540, 55,
        25
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    ctx.strokeStyle = arcoiris

    ctx.lineWidth = 3

    ctx.stroke()

    texto(
        ctx,
        resultado.rango,
        500, 922, 30,
        '#FFFFFF',
        500
    )

    // ========================================================
    // 💬 FRASE PERSONALIZADA
    // ========================================================

    rectangulo(
        ctx,
        65, 975,
        870, 75,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    ctx.strokeStyle = '#D500F960'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        resultado.frase,
        500, 1012, 34,
        '#FFFFFF',
        820
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • RAINBOW GALAXY',
        500, 1080, 23,
        '#E9B8FF'
    )

    texto(
        ctx,
        'Brillo aleatorio • No mide orientación sexual',
        500, 1107, 17,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        usedPrefix
    } = {}
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    const prefijo = '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    // ========================================================
    // 🛡️ EVITAR SOLICITUDES SIMULTÁNEAS
    // ========================================================

    const clave = m.key?.id || m.id
    const id = clave ? `${m.chat}:${clave}` : null
    if (id && mensajes.has(id)) return
    if (procesando.has(m.chat)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return
    }

    procesando.add(m.chat)
    if (id) mensajes.set(id, true)

    try {

        // ====================================================
        // 👤 SELECCIONAR PARTICIPANTE
        // Prioridad: citado > mencionado > autor.
        // ====================================================

        // El resultado es personal; no atribuir orientación a terceros.
        let who = m.sender
        const objetivo = m.quoted?.sender || m.mentionedJid?.[0]
        if (objetivo && normalizarJid(objetivo) !== normalizarJid(who)) {
            return await conn.sendMessage(m.chat, {
                text: '🌈 Cada participante puede usar *.gay* para sortear su propio nivel de brillo. No es un test de orientación sexual.'
            }, { quoted: m })
        }

        if (!who) return

        // ====================================================
        // 🔧 NORMALIZAR IDENTIDAD PN Y LID
        // ====================================================

        try {

            if (
                typeof conn.decodeJid === 'function'
            ) {

                const jid =
                    await conTimeout(() => conn.decodeJid(who))

                if (jid) {

                    who = jid
                }
            }

        } catch {}

        // Comprobar después de resolver la identidad.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        who = normalizarJid(who)

        if (!jidValido(who)) return

        // ====================================================
        // 👤 OBTENER NOMBRE
        // ====================================================

        let nombre = 'Participante'

        try {

            if (
                typeof conn.getName === 'function'
            ) {

                const resultado =
                    await conTimeout(() => conn.getName(who))

                if (resultado) {

                    nombre = String(resultado)
                }
            }

        } catch {}

        nombre = nombre
            .replace(/[\r\n\t]/g, ' ')
            .trim()
            .slice(0, 40)

        // Evitar mostrar números o LID en la imagen.

        if (
            !nombre ||
            /^\+?[\d\s-]+$/.test(nombre) ||
            nombre.includes('@lid') ||
            nombre.includes('@s.whatsapp.net')
        ) {

            nombre = 'Participante'
        }

        // ====================================================
        // 🎮 COMPROBAR ANTES DE GENERAR LA IMAGEN
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎲 PORCENTAJE COMPLETAMENTE ALEATORIO
        // ====================================================

        const porcentaje =
            randomInt(0, 101)

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        const imagen = crearImagen(
            nombre,
            porcentaje
        )

        // ====================================================
        // 🔔 PREPARAR MENCIÓN REAL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        // ====================================================
        // 🎮 ÚLTIMA COMPROBACIÓN DE JUEGOS
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 📤 ENVIAR IMAGEN CON MENCIÓN REAL
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `🌈 ${mention}\n✨ Nivel de brillo: *${porcentaje}%*\nResultado aleatorio; no mide orientación sexual.`,

                mentions: [
                    who
                ]
            },
            {
                quoted: m
            }
        )

    } catch {

        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^gay$/i

handler.help = [
    'gay'
]

handler.tags = [
    'fun',
    'juego'
]

handler.group = true

export default handler
