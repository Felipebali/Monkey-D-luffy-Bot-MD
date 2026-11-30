import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'TroloRoboto')) {
        FUENTE = 'TroloRoboto'
    }
} catch {}

const procesando = new Set()

const COLORES = [
    '#FF375F',
    '#FF9500',
    '#FFD60A',
    '#30D158',
    '#0A84FF',
    '#BF5AF2'
]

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

function texto(ctx, contenido, x, y, size, color, ancho = 850) {
    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(contenido, x, y, ancho)
}

function obtenerFrase(porcentaje) {
    if (porcentaje === 100) return '¡Arcoíris legendario!'
    if (porcentaje >= 90) return '¡Brillo nivel máximo!'
    if (porcentaje >= 80) return 'Modo diva activado'
    if (porcentaje >= 65) return 'Brillando con estilo'
    if (porcentaje >= 50) return 'Mitad del arcoíris'
    if (porcentaje >= 35) return 'Destellos de colores'
    if (porcentaje >= 20) return 'Un poquito de brillo'
    if (porcentaje >= 5) return 'Modo discreto'
    return 'Arcoíris en mantenimiento'
}

function crearImagen(nombre, porcentaje) {

    const W = 1000
    const H = 1000

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // Fondo degradado

    const fondo = ctx.createLinearGradient(0, 0, W, H)

    fondo.addColorStop(0, '#100B24')
    fondo.addColorStop(0.5, '#29143D')
    fondo.addColorStop(1, '#10172D')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Partículas decorativas

    for (let i = 0; i < 120; i++) {

        ctx.globalAlpha = randomInt(10, 45) / 100
        ctx.fillStyle = COLORES[randomInt(COLORES.length)]

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(2, 7),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // Marco multicolor

    const arcoiris = ctx.createLinearGradient(0, 0, W, H)

    COLORES.forEach((color, i) => {
        arcoiris.addColorStop(
            i / (COLORES.length - 1),
            color
        )
    })

    rectangulo(ctx, 25, 25, 950, 950, 45)

    ctx.strokeStyle = arcoiris
    ctx.lineWidth = 5
    ctx.stroke()

    // Bandera arcoíris

    ctx.save()

    rectangulo(ctx, 420, 65, 160, 95, 12)
    ctx.clip()

    COLORES.forEach((color, i) => {

        ctx.fillStyle = color

        ctx.fillRect(
            420,
            65 + i * (95 / 6),
            160,
            95 / 6 + 1
        )
    })

    ctx.restore()

    // Encabezado

    texto(
        ctx,
        'TEST DE TROLO',
        500, 220, 65,
        '#FFFFFF'
    )

    texto(
        ctx,
        'RAINBOW EDITION',
        500, 280, 28,
        '#D8B4FE'
    )

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 340, 42,
        '#FFFFFF'
    )

    // Medidor circular

    const cx = 500
    const cy = 540
    const radio = 150

    ctx.beginPath()

    ctx.arc(cx, cy, radio, 0, Math.PI * 2)

    ctx.strokeStyle = '#FFFFFF20'
    ctx.lineWidth = 24
    ctx.stroke()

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
        ctx.lineWidth = 24
        ctx.lineCap = 'round'
        ctx.shadowColor = '#BF5AF2'
        ctx.shadowBlur = 25
        ctx.stroke()

        ctx.shadowBlur = 0
    }

    texto(
        ctx,
        `${porcentaje}%`,
        cx, cy, 105,
        '#FFFFFF'
    )

    texto(
        ctx,
        'NIVEL DE BRILLO',
        cx, cy + 65, 23,
        '#D8B4FE'
    )

    // Barra de progreso

    const barras = 20

    const llenas = Math.round(
        porcentaje / 100 * barras
    )

    for (let i = 0; i < barras; i++) {

        const x = 100 + i * 40

        rectangulo(ctx, x, 745, 32, 40, 8)

        ctx.fillStyle = i < llenas
            ? COLORES[Math.floor(i * 6 / barras)]
            : '#FFFFFF18'

        ctx.fill()
    }

    // Frase del resultado

    rectangulo(ctx, 75, 815, 850, 80, 20)

    ctx.fillStyle = '#FFFFFF12'
    ctx.fill()

    texto(
        ctx,
        obtenerFrase(porcentaje),
        500, 855, 35,
        '#FFFFFF',
        800
    )

    // Pie de imagen

    texto(
        ctx,
        'WHATSAPP-BOT • MINI JUEGOS',
        500, 925, 23,
        '#D8B4FE'
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 952, 17,
        '#B8A8CC'
    )

    return canvas.toBuffer('image/png')
}

let handler = async (m, { conn }) => {

    if (!m.isGroup) return

    const db = global.db

    if (!db || !db.data || !db.data.chats) return

    const chatData = db.data.chats[m.chat] || {}

    // Juegos desactivados: silencio total.

    if (!chatData.games) return

    if (procesando.has(m.sender)) return

    if (procesando.size >= 3) return

    procesando.add(m.sender)

    try {

        // Prioridad: citado > mencionado > autor.

        const who =
            (m.quoted && m.quoted.sender) ||
            (m.mentionedJid && m.mentionedJid[0]) ||
            m.sender

        if (!who) return

        let nombre = who.split('@')[0]

        try {

            if (typeof conn.getName === 'function') {

                const resultado = await conn.getName(who)

                if (resultado) {
                    nombre = String(resultado)
                }
            }

        } catch {}

        nombre = nombre
            .replace(/[\r\n\t]/g, ' ')
            .trim()
            .slice(0, 40)

        const porcentaje = randomInt(0, 101)

        const imagen = crearImagen(
            nombre,
            porcentaje
        )

        // Únicamente imagen, sin caption.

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

handler.help = ['trolo']
handler.tags = ['fun']
handler.command = /^trolo$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
