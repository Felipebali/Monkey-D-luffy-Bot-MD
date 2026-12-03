
/**
 * ============================================================
 * WHATSAPP-BOT — ASTUCIA ULTRA V2.2
 * Fire & Pink Mention Edition
 * ============================================================
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Sin cooldown de juego.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 * ============================================================
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const procesando = new Set()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'ZorroRoboto')) {
        FUENTE = 'ZorroRoboto'
    }

} catch (error) {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    width: 1000,
    height: 1000,
    maxConcurrent: 3,
    cooldownAviso: 15000
}

// ============================================================
// 🎨 TEMAS PERSONALIZADOS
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
// 🦊 FRASES SEGÚN PORCENTAJE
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

async function avisarDesactivados(m, conn, prefijo) {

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
// 🏅 OBTENER FRASE
// ============================================================

function obtenerFrase(tipo, porcentaje) {

    const nivel = FRASES[tipo].find(
        item => porcentaje >= item.min
    )

    return nivel.textos[
        randomInt(nivel.textos.length)
    ]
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

    ctx.fillText(
        contenido,
        x,
        y,
        ancho
    )
}

// ============================================================
// 🦊 DIBUJAR ZORRO VECTORIAL
// ============================================================

function dibujarZorro(ctx, x, y, escala, tema) {

    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    // Oreja izquierda.

    ctx.beginPath()
    ctx.moveTo(-70, -5)
    ctx.lineTo(-80, -90)
    ctx.lineTo(-15, -45)
    ctx.closePath()

    ctx.fillStyle = tema.principal
    ctx.fill()

    // Oreja derecha.

    ctx.beginPath()
    ctx.moveTo(70, -5)
    ctx.lineTo(80, -90)
    ctx.lineTo(15, -45)
    ctx.closePath()
    ctx.fill()

    // Interior de las orejas.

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

    // Cabeza.

    ctx.beginPath()
    ctx.moveTo(-75, -20)

    ctx.quadraticCurveTo(
        0, -75,
        75, -20
    )

    ctx.quadraticCurveTo(
        85, 35,
        0, 75
    )

    ctx.quadraticCurveTo(
        -85, 35,
        -75, -20
    )

    ctx.closePath()
    ctx.fillStyle = tema.principal
    ctx.fill()

    // Mejillas.

    ctx.beginPath()
    ctx.moveTo(-75, 0)

    ctx.quadraticCurveTo(
        -25, 5,
        0, 50
    )

    ctx.quadraticCurveTo(
        25, 5,
        75, 0
    )

    ctx.quadraticCurveTo(
        60, 50,
        0, 75
    )

    ctx.quadraticCurveTo(
        -60, 50,
        -75, 0
    )

    ctx.closePath()
    ctx.fillStyle = '#FFF1E6'
    ctx.fill()

    // Ojos.

    ctx.fillStyle = '#201018'

    ctx.beginPath()

    ctx.ellipse(
        -32, -5,
        8, 13,
        -0.3,
        0,
        Math.PI * 2
    )

    ctx.fill()

    ctx.beginPath()

    ctx.ellipse(
        32, -5,
        8, 13,
        0.3,
        0,
        Math.PI * 2
    )

    ctx.fill()

    // Nariz.

    ctx.beginPath()
    ctx.moveTo(-12, 42)

    ctx.quadraticCurveTo(
        0, 35,
        12, 42
    )

    ctx.quadraticCurveTo(
        0, 60,
        -12, 42
    )

    ctx.closePath()
    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje, tipo) {

    const tema = TEMAS[tipo] || TEMAS.zorro

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // ========================================================
    // FONDO DEGRADADO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, tema.fondo1)
    fondo.addColorStop(0.5, tema.fondo2)
    fondo.addColorStop(1, tema.fondo3)

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // ========================================================
    // RESPLANDOR CENTRAL
    // ========================================================

    const brillo = ctx.createRadialGradient(
        500, 500, 0,
        500, 500, 500
    )

    brillo.addColorStop(
        0,
        tema.principal + '25'
    )

    brillo.addColorStop(
        1,
        tema.principal + '00'
    )

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    // ========================================================
    // PARTÍCULAS DECORATIVAS
    // ========================================================

    for (let i = 0; i < 130; i++) {

        ctx.globalAlpha =
            randomInt(10, 50) / 100

        ctx.fillStyle =
            tema.colores[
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

    // ========================================================
    // DEGRADADO PRINCIPAL
    // ========================================================

    const gradiente = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    tema.colores.forEach((color, i) => {

        gradiente.addColorStop(
            i / (tema.colores.length - 1),
            color
        )
    })

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        950, 950,
        45
    )

    ctx.strokeStyle = gradiente
    ctx.lineWidth = 5
    ctx.stroke()

    // ========================================================
    // ICONO VECTORIAL
    // ========================================================

    dibujarZorro(
        ctx,
        500,
        120,
        0.85,
        tema
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        tema.titulo,
        500, 220,
        65,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 275,
        28,
        tema.secundario
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    rectangulo(
        ctx,
        100, 310,
        800, 65,
        20
    )

    ctx.fillStyle = '#FFFFFF10'
    ctx.fill()

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 342,
        40,
        '#FFFFFF',
        740
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500
    const cy = 550
    const radio = 145

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = '#FFFFFF18'
    ctx.lineWidth = 24
    ctx.stroke()

    // ========================================================
    // PROGRESO LUMINOSO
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

        ctx.strokeStyle = gradiente
        ctx.lineWidth = 24
        ctx.lineCap = 'round'

        ctx.shadowColor = tema.principal
        ctx.shadowBlur = 30

        ctx.stroke()

        ctx.shadowBlur = 0
        ctx.lineCap = 'butt'
    }

    // ========================================================
    // PORCENTAJE CENTRAL
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        cx, cy - 10,
        105,
        '#FFFFFF',
        270
    )

    texto(
        ctx,
        'NIVEL DE ASTUCIA',
        cx, cy + 65,
        23,
        tema.secundario,
        270
    )

    // ========================================================
    // BARRA DE PROGRESO
    // ========================================================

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

        ctx.fillStyle =
            i < llenas

                ? tema.colores[
                    Math.floor(
                        i * tema.colores.length / total
                    )
                ]

                : '#FFFFFF18'

        ctx.fill()
    }

    // ========================================================
    // FRASE PERSONALIZADA
    // ========================================================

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
        500, 855,
        35,
        '#FFFFFF',
        800
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • MINI JUEGOS',
        500, 925,
        23,
        tema.secundario
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 952,
        17,
        '#FFFFFF90'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 👤 NORMALIZAR JID — PN Y LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    const jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)) {

        return ''
    }

    return jid
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    { conn, command, usedPrefix }
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    const prefijo = usedPrefix || '.'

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
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (procesando.has(m.sender)) return

    if (procesando.size >= CONFIG.maxConcurrent) {

        return
    }

    procesando.add(m.sender)

    try {

        // ====================================================
        // 👤 OBTENER PARTICIPANTE
        // Prioridad: citado > mencionado > autor.
        // ====================================================

        let who =
            (m.quoted && m.quoted.sender) ||
            (m.mentionedJid && m.mentionedJid[0]) ||
            m.sender

        if (!who) return

        // ====================================================
        // DECODIFICAR IDENTIDAD
        // ====================================================

        if (typeof conn.decodeJid === 'function') {

            try {

                who =
                    await conn.decodeJid(who) || who

            } catch (error) {}
        }

        // ====================================================
        // 🔧 NORMALIZAR JID — PN Y LID
        // ====================================================

        who = normalizarJid(who)

        if (!who) return

        // ====================================================
        // 👤 OBTENER NOMBRE
        // ====================================================

        let nombre = 'Participante'

        try {

            if (typeof conn.getName === 'function') {

                const resultado =
                    await conn.getName(who)

                if (resultado) {

                    nombre = String(resultado)
                }
            }

        } catch (error) {}

        nombre = nombre
            .replace(/[\r\n\t]/g, ' ')
            .trim()
            .slice(0, 40)

        // Evitar mostrar números o identificadores LID
        // dentro de la imagen.

        if (
            !nombre ||
            /^\+?[\d\s-]+$/.test(nombre) ||
            nombre.includes('@lid') ||
            nombre.includes('@s.whatsapp.net')
        ) {

            nombre = 'Participante'
        }

        // ====================================================
        // 🎮 COMPROBAR NUEVAMENTE LOS JUEGOS
        // Evitar generar imágenes si fueron desactivados
        // mientras se obtenía el nombre.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎨 SELECCIONAR TEMA
        // ====================================================

        const tipo = /^zorra$/i.test(command)

            ? 'zorra'

            : 'zorro'

        // ====================================================
        // 🎲 PORCENTAJE ALEATORIO
        // ====================================================

        const porcentaje = randomInt(0, 101)

        // ====================================================
        // 🎨 GENERAR IMAGEN PERSONALIZADA
        // ====================================================

        const imagen = crearImagen(
            nombre,
            porcentaje,
            tipo
        )

        // ====================================================
        // 🔔 MENCIÓN REAL — IGUAL QUE .FIEL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        const emoji =
            tipo === 'zorra'
                ? '🦊💗'
                : '🦊🔥'

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN EN UN ÚNICO MENSAJE
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `${emoji} ${mention}`,

                mentions: [who]
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        // Silencio total ante errores.
        // Sin registros ni mensajes adicionales.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'zorro',
    'zorra',
    'zorro @usuario',
    'zorra @usuario'
]

handler.tags = ['fun', 'juego']

handler.command = /^(zorra|zorro)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
