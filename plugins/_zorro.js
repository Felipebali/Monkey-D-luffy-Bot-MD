import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'ZorroRoboto')) {
        FUENTE = 'ZorroRoboto'
    }
} catch {}

const procesando = new Set()

// ============================================================
// TEMAS PERSONALIZADOS
// ============================================================

const TEMAS = {

    zorro: {
        titulo: 'TEST DE ZORRO',
        subtitulo: 'FIRE EDITION',
        fondo1: '#100805',
        fondo2: '#381508',
        fondo3: '#170D08',
        principal: '#FF7900',
        secundario: '#FFD166',
        colores: [
            '#FF2400',
            '#FF4500',
            '#FF7900',
            '#FF9500',
            '#FFB700',
            '#FFD166'
        ]
    },

    zorra: {
        titulo: 'TEST DE ZORRA',
        subtitulo: 'PINK EDITION',
        fondo1: '#15091E',
        fondo2: '#40133F',
        fondo3: '#210D35',
        principal: '#FF46A8',
        secundario: '#E0AAFF',
        colores: [
            '#FF1744',
            '#FF4081',
            '#FF46A8',
            '#E040FB',
            '#B537F2',
            '#D8B4FE'
        ]
    }
}

// ============================================================
// FRASES SEGÚN PORCENTAJE
// ============================================================

const FRASES = {

    zorro: [
        {
            min: 95,
            textos: [
                '¡Zorro legendario!',
                'Nivel máximo de astucia',
                'El rey de los zorros'
            ]
        },
        {
            min: 80,
            textos: [
                'Todo un zorro profesional',
                'Astucia de otro planeta',
                'Modo zorro imparable'
            ]
        },
        {
            min: 65,
            textos: [
                'Astuto y con mucho estilo',
                'El zorro anda suelto',
                'Nivel experto en travesuras'
            ]
        },
        {
            min: 50,
            textos: [
                'Mitad inocente, mitad travieso',
                'Modo zorro activado',
                'La astucia va creciendo'
            ]
        },
        {
            min: 35,
            textos: [
                'Un poquito travieso',
                'Todavía está aprendiendo',
                'Zorro en entrenamiento'
            ]
        },
        {
            min: 20,
            textos: [
                'Bastante tranquilo',
                'Astucia en desarrollo',
                'Modo inocente activado'
            ]
        },
        {
            min: 5,
            textos: [
                'Casi un angelito',
                'Zorro principiante',
                'Muy poca travesura'
            ]
        },
        {
            min: 0,
            textos: [
                'Inocencia nivel máximo',
                'Un angelito certificado',
                'Zorro fuera de servicio'
            ]
        }
    ],

    zorra: [
        {
            min: 95,
            textos: [
                '¡Zorra legendaria!',
                'La reina de las zorritas',
                'Nivel máximo de astucia'
            ]
        },
        {
            min: 80,
            textos: [
                'Una diva profesional',
                'Modo reina imparable',
                'Astucia de otro planeta'
            ]
        },
        {
            min: 65,
            textos: [
                'Astuta y con mucho estilo',
                'Brillando como una reina',
                'Experta en travesuras'
            ]
        },
        {
            min: 50,
            textos: [
                'Mitad inocente, mitad traviesa',
                'Modo zorrita activado',
                'La astucia va creciendo'
            ]
        },
        {
            min: 35,
            textos: [
                'Un poquito traviesa',
                'Zorrita en entrenamiento',
                'Todavía está aprendiendo'
            ]
        },
        {
            min: 20,
            textos: [
                'Bastante tranquila',
                'Astucia en desarrollo',
                'Modo inocente activado'
            ]
        },
        {
            min: 5,
            textos: [
                'Casi una angelita',
                'Zorrita principiante',
                'Muy poca travesura'
            ]
        },
        {
            min: 0,
            textos: [
                'Inocencia nivel máximo',
                'Una angelita certificada',
                'Zorrita fuera de servicio'
            ]
        }
    ]
}

function obtenerFrase(tipo, porcentaje) {

    const nivel = FRASES[tipo].find(
        item => porcentaje >= item.min
    )

    return nivel.textos[
        randomInt(nivel.textos.length)
    ]
}

// ============================================================
// UTILIDADES CANVAS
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

function texto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 850
) {

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 16
    ) {
        size -= 2
        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// DIBUJAR ZORRO VECTORIAL
// ============================================================

function dibujarZorro(ctx, x, y, escala, tema) {

    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    // Oreja izquierda

    ctx.beginPath()
    ctx.moveTo(-70, -5)
    ctx.lineTo(-80, -90)
    ctx.lineTo(-15, -45)
    ctx.closePath()

    ctx.fillStyle = tema.principal
    ctx.fill()

    // Oreja derecha

    ctx.beginPath()
    ctx.moveTo(70, -5)
    ctx.lineTo(80, -90)
    ctx.lineTo(15, -45)
    ctx.closePath()

    ctx.fill()

    // Interior de las orejas

    ctx.fillStyle = '#231018'

    ctx.beginPath()
    ctx.moveTo(-62, -30)
    ctx.lineTo(-69, -70)
    ctx.lineTo(-32, -42)
    ctx.closePath()
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(62, -30)
    ctx.lineTo(69, -70)
    ctx.lineTo(32, -42)
    ctx.closePath()
    ctx.fill()

    // Cabeza

    ctx.beginPath()
    ctx.moveTo(-75, -20)
    ctx.quadraticCurveTo(0, -75, 75, -20)
    ctx.quadraticCurveTo(85, 35, 0, 75)
    ctx.quadraticCurveTo(-85, 35, -75, -20)
    ctx.closePath()

    ctx.fillStyle = tema.principal
    ctx.fill()

    // Mejillas

    ctx.beginPath()
    ctx.moveTo(-75, 0)
    ctx.quadraticCurveTo(-25, 5, 0, 50)
    ctx.quadraticCurveTo(25, 5, 75, 0)
    ctx.quadraticCurveTo(60, 50, 0, 75)
    ctx.quadraticCurveTo(-60, 50, -75, 0)
    ctx.closePath()

    ctx.fillStyle = '#FFF1E6'
    ctx.fill()

    // Ojos

    ctx.fillStyle = '#201018'

    ctx.beginPath()
    ctx.ellipse(-32, -5, 8, 13, -0.3, 0, Math.PI * 2)
    ctx.fill()

    ctx.beginPath()
    ctx.ellipse(32, -5, 8, 13, 0.3, 0, Math.PI * 2)
    ctx.fill()

    // Nariz

    ctx.beginPath()
    ctx.moveTo(-12, 42)
    ctx.quadraticCurveTo(0, 35, 12, 42)
    ctx.quadraticCurveTo(0, 60, -12, 42)
    ctx.closePath()
    ctx.fill()

    ctx.restore()
}

// ============================================================
// GENERAR IMAGEN
// ============================================================

function crearImagen(nombre, porcentaje, tipo) {

    const tema = TEMAS[tipo]

    const W = 1000
    const H = 1000

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // Fondo degradado

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, tema.fondo1)
    fondo.addColorStop(0.5, tema.fondo2)
    fondo.addColorStop(1, tema.fondo3)

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Resplandor central

    const brillo = ctx.createRadialGradient(
        500, 500, 0,
        500, 500, 500
    )

    brillo.addColorStop(0, tema.principal + '25')
    brillo.addColorStop(1, tema.principal + '00')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    // Partículas decorativas

    for (let i = 0; i < 130; i++) {

        ctx.globalAlpha = randomInt(10, 50) / 100

        ctx.fillStyle = tema.colores[
            randomInt(tema.colores.length)
        ]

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

    // Degradado principal

    const gradiente = ctx.createLinearGradient(
        0, 0, W, H
    )

    tema.colores.forEach((color, i) => {

        gradiente.addColorStop(
            i / (tema.colores.length - 1),
            color
        )
    })

    // Marco exterior

    rectangulo(ctx, 25, 25, 950, 950, 45)

    ctx.strokeStyle = gradiente
    ctx.lineWidth = 5
    ctx.stroke()

    // Icono vectorial

    dibujarZorro(
        ctx,
        500,
        120,
        0.85,
        tema
    )

    // Encabezado

    texto(
        ctx,
        tema.titulo,
        500, 220, 65,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 275, 28,
        tema.secundario
    )

    // Nombre del participante

    rectangulo(ctx, 100, 310, 800, 65, 20)

    ctx.fillStyle = '#FFFFFF10'
    ctx.fill()

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 342, 40,
        '#FFFFFF',
        740
    )

    // Medidor circular

    const cx = 500
    const cy = 550
    const radio = 145

    ctx.beginPath()

    ctx.arc(
        cx, cy, radio,
        0, Math.PI * 2
    )

    ctx.strokeStyle = '#FFFFFF18'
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

        ctx.strokeStyle = gradiente
        ctx.lineWidth = 24
        ctx.lineCap = 'round'

        ctx.shadowColor = tema.principal
        ctx.shadowBlur = 30

        ctx.stroke()

        ctx.shadowBlur = 0
    }

    // Porcentaje central

    texto(
        ctx,
        `${porcentaje}%`,
        cx, cy - 10, 105,
        '#FFFFFF'
    )

    texto(
        ctx,
        'NIVEL DE ASTUCIA',
        cx, cy + 65, 23,
        tema.secundario
    )

    // Barra de progreso

    const total = 20

    const llenas = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        const x = 100 + i * 40

        rectangulo(
            ctx,
            x, 745,
            32, 40,
            8
        )

        ctx.fillStyle = i < llenas

            ? tema.colores[
                Math.floor(
                    i * tema.colores.length / total
                )
            ]

            : '#FFFFFF18'

        ctx.fill()
    }

    // Frase personalizada

    rectangulo(
        ctx,
        75, 815,
        850, 80,
        20
    )

    ctx.fillStyle = '#FFFFFF12'
    ctx.fill()

    ctx.strokeStyle = tema.principal + '60'
    ctx.lineWidth = 2
    ctx.stroke()

    texto(
        ctx,
        obtenerFrase(tipo, porcentaje),
        500, 855, 35,
        '#FFFFFF',
        800
    )

    // Pie de imagen

    texto(
        ctx,
        'WHATSAPP-BOT • MINI JUEGOS',
        500, 925, 23,
        tema.secundario
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 952, 17,
        '#FFFFFF90'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn, command }) => {

    // Exclusivamente grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const db = global.db

    if (!db || !db.data || !db.data.chats) {
        return
    }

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

        let nombre = 'Participante'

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

        if (!nombre) nombre = 'Participante'

        const tipo = /^zorra$/i.test(command)
            ? 'zorra'
            : 'zorro'

        const porcentaje = randomInt(0, 101)

        const imagen = crearImagen(
            nombre,
            porcentaje,
            tipo
        )

        // Solo imagen, sin texto ni caption.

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

        // Sin mensajes de error ni registros.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.help = [
    'zorra <@usuario>',
    'zorro <@usuario>'
]

handler.tags = ['fun', 'juego']

handler.command = /^(zorra|zorro)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
