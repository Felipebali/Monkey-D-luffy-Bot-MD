/**
 * WHATSAPP-BOT — PICARDÍA ULTRA V2
 * Fire & Pink Edition
 *
 * Solo imágenes
 * Sin cooldown
 * Sin registros de consola
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)
const procesando = new Set()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'PicardiaRoboto')) {
        FUENTE = 'PicardiaRoboto'
    }
} catch {}

// ============================================================
// TEMAS
// ============================================================

const TEMAS = {

    puto: {
        subtitulo: 'FIRE EDITION',
        principal: '#FF4500',
        secundario: '#FFD166',
        fondo: '#450D08',
        colores: [
            '#FF3030',
            '#FF4500',
            '#FF7900',
            '#FFA500',
            '#FFD166'
        ]
    },

    puta: {
        subtitulo: 'PINK EDITION',
        principal: '#FF1493',
        secundario: '#E9A8FF',
        fondo: '#450B39',
        colores: [
            '#FF1493',
            '#FF46A8',
            '#F472B6',
            '#C084FC',
            '#E9A8FF'
        ]
    }
}

// ============================================================
// FRASES SEGÚN PORCENTAJE
// ============================================================

const NIVELES = [

    {
        min: 90,
        rango: 'NIVEL LEGENDARIO',
        frases: [
            '¡Leyenda de la picardía!',
            '¡El caos tiene nombre propio!',
            'Nivel de travesuras insuperable.'
        ]
    },

    {
        min: 75,
        rango: 'PICARDÍA EXTREMA',
        frases: [
            '¡Modo travesura activado!',
            'Demasiada picardía para este grupo.',
            'Especialista en hacer de las suyas.'
        ]
    },

    {
        min: 60,
        rango: 'MODO TRAVIESO',
        frases: [
            'La picardía viene de fábrica.',
            'Siempre con alguna ocurrencia.',
            'Un poquito de caos nunca viene mal.'
        ]
    },

    {
        min: 45,
        rango: 'PICARDÍA MODERADA',
        frases: [
            'Mitad tranquilidad, mitad travesura.',
            'Un equilibrio bastante interesante.',
            'La picardía está tomando fuerza.'
        ]
    },

    {
        min: 30,
        rango: 'PICARDÍA BÁSICA',
        frases: [
            'Todavía está practicando.',
            'La travesura sigue en desarrollo.',
            'Un toque de picardía no viene mal.'
        ]
    },

    {
        min: 15,
        rango: 'MODO TRANQUILO',
        frases: [
            'La picardía está de vacaciones.',
            'Modo tranquilidad activado.',
            'Las travesuras pueden esperar.'
        ]
    },

    {
        min: 0,
        rango: 'MODO ANGELICAL',
        frases: [
            'Error 404: picardía no encontrada.',
            'Hoy toca portarse bien.',
            'Modo travesura desactivado.'
        ]
    }
]

function obtenerNivel(porcentaje) {

    const nivel = NIVELES.find(
        item => porcentaje >= item.min
    )

    return {
        rango: nivel.rango,
        frase: nivel.frases[
            randomInt(nivel.frases.length)
        ]
    }
}

// ============================================================
// TEXTO ADAPTABLE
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
        size > 14
    ) {
        size -= 2
        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color
    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
}

// ============================================================
// LLAMA DECORATIVA
// ============================================================

function dibujarLlama(ctx, x, y, color, secundario) {

    ctx.save()
    ctx.translate(x, y)

    ctx.shadowColor = color
    ctx.shadowBlur = 30

    ctx.beginPath()

    ctx.moveTo(0, -65)

    ctx.bezierCurveTo(
        80, 10,
        55, 65,
        0, 65
    )

    ctx.bezierCurveTo(
        -70, 65,
        -65, 5,
        -25, -20
    )

    ctx.quadraticCurveTo(
        -30, 20,
        0, -65
    )

    ctx.closePath()

    ctx.fillStyle = color
    ctx.fill()

    ctx.shadowBlur = 0

    ctx.beginPath()

    ctx.moveTo(0, 5)

    ctx.bezierCurveTo(
        35, 40,
        25, 60,
        0, 60
    )

    ctx.bezierCurveTo(
        -30, 60,
        -30, 30,
        0, 5
    )

    ctx.fillStyle = secundario
    ctx.fill()

    ctx.restore()
}

// ============================================================
// GENERAR IMAGEN
// ============================================================

function crearImagen(nombre, porcentaje, command) {

    const W = 1000
    const H = 1000

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    const tema = TEMAS[command] || TEMAS.puto
    const nivel = obtenerNivel(porcentaje)

    // Fondo.

    const fondo = ctx.createRadialGradient(
        500, 400, 0,
        500, 400, 750
    )

    fondo.addColorStop(0, tema.fondo)
    fondo.addColorStop(1, '#100910')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Partículas decorativas.

    for (let i = 0; i < 120; i++) {

        ctx.globalAlpha =
            randomInt(10, 55) / 100

        ctx.fillStyle =
            tema.colores[randomInt(tema.colores.length)]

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

    // Marco exterior.

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        35
    )

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 4
    ctx.stroke()

    // Encabezado.

    dibujarLlama(
        ctx,
        500, 100,
        tema.principal,
        tema.secundario
    )

    texto(
        ctx,
        'PICARDÍA ULTRA',
        500, 205, 65,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 260, 26,
        tema.secundario
    )

    // Nombre.

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 325, 38,
        '#FFFFFF',
        800
    )

    // Medidor circular.

    const cx = 500
    const cy = 530
    const radio = 145

    ctx.beginPath()
    ctx.arc(cx, cy, radio, 0, Math.PI * 2)

    ctx.fillStyle = '#100910'
    ctx.fill()

    ctx.strokeStyle = '#FFFFFF18'
    ctx.lineWidth = 22
    ctx.stroke()

    // Progreso.

    if (porcentaje > 0) {

        const gradiente = ctx.createLinearGradient(
            350, 350,
            650, 700
        )

        gradiente.addColorStop(0, tema.principal)
        gradiente.addColorStop(1, tema.secundario)

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio,
            -Math.PI / 2,
            -Math.PI / 2 +
            Math.PI * 2 * porcentaje / 100
        )

        ctx.strokeStyle = gradiente
        ctx.lineWidth = 22
        ctx.lineCap = 'round'

        ctx.shadowColor = tema.principal
        ctx.shadowBlur = 25

        ctx.stroke()

        ctx.shadowBlur = 0
        ctx.lineCap = 'butt'
    }

    // Porcentaje.

    texto(
        ctx,
        `${porcentaje}%`,
        500, 530, 100,
        '#FFFFFF',
        260
    )

    texto(
        ctx,
        'NIVEL DE PICARDÍA',
        500, 720, 26,
        tema.secundario
    )

    // Barra segmentada.

    const total = 20
    const llenos = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        rectangulo(
            ctx,
            100 + i * 40,
            755,
            32,
            25,
            5
        )

        ctx.fillStyle =
            i < llenos
                ? tema.colores[
                    Math.floor(i / 4)
                ]
                : '#FFFFFF18'

        ctx.fill()
    }

    // Clasificación.

    texto(
        ctx,
        nivel.rango,
        500, 825, 30,
        tema.secundario
    )

    // Frase.

    rectangulo(
        ctx,
        65, 855,
        870, 60,
        18
    )

    ctx.fillStyle = '#FFFFFF12'
    ctx.fill()

    texto(
        ctx,
        nivel.frase,
        500, 885, 30,
        '#FFFFFF',
        820
    )

    // Pie de imagen.

    texto(
        ctx,
        'WHATSAPP-BOT • MINI JUEGOS',
        500, 940, 20,
        tema.secundario
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 963, 15,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn, command }) => {

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const db = global.db

    if (!db || !db.data || !db.data.chats) {
        return
    }

    const chat = db.data.chats[m.chat] || {}

    // Juegos desactivados: silencio total.

    if (!chat.games) return

    // Evitar ejecuciones simultáneas.

    if (procesando.has(m.sender)) return
    if (procesando.size >= 3) return

    procesando.add(m.sender)

    try {

        // Prioridad: citado > mencionado > autor.

        let who =
            (m.quoted && m.quoted.sender) ||
            (m.mentionedJid && m.mentionedJid[0]) ||
            m.sender

        if (!who) return

        if (typeof conn.decodeJid === 'function') {
            who = conn.decodeJid(who) || who
        }

        // Obtener nombre.

        let nombre = 'Participante'

        try {

            if (typeof conn.getName === 'function') {

                const resultado =
                    await conn.getName(who)

                if (resultado) {
                    nombre = String(resultado)
                }
            }

        } catch {}

        nombre = nombre
            .replace(/[\r\n\t]/g, ' ')
            .trim()
            .slice(0, 40)

        if (
            !nombre ||
            /^\+?[\d\s-]+$/.test(nombre) ||
            nombre.includes('@lid') ||
            nombre.includes('@s.whatsapp.net')
        ) {
            nombre = 'Participante'
        }

        // Resultado aleatorio.

        const porcentaje = randomInt(0, 101)

        // Generar imagen.

        const imagen = crearImagen(
            nombre,
            porcentaje,
            String(command).toLowerCase()
        )

        // Enviar exclusivamente la imagen.

        await conn.sendMessage(
            m.chat,
            {
                image: imagen
            },
            {
                quoted: m
            }
        )

    } catch {

        // Silencio total ante errores.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.command = /^(puto|puta)$/i

handler.help = ['puto', 'puta']
handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
