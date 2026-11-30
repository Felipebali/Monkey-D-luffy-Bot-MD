/**
 * WHATSAPP-BOT — APOYO ULTRA V2.1
 * Hope & Life Edition
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)
const ultimasFrases = new Map()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'ApoyoRoboto')) {
        FUENTE = 'ApoyoRoboto'
    }
} catch {}

// ============================================================
// FRASES DE APOYO
// ============================================================

const FRASES = [
    'No tenés que resolverlo todo hoy. Merecés apoyo y compañía.',
    'Tu vida importa. Merecés que te escuchen sin juzgarte.',
    'Lo que estás sintiendo merece ser escuchado.',
    'Pedir ayuda también es una forma de cuidarte.',
    'No necesitás atravesar este momento en soledad.',
    'Tus emociones merecen atención y comprensión.',
    'No necesitás fingir que todo está bien.',
    'Merecés recibir cariño, respeto y apoyo.',
    'Podés pedir ayuda sin tener todas las respuestas.',
    'Tu bienestar merece tiempo y cuidado.',
    'No necesitás encontrar las palabras perfectas para pedir ayuda.',
    'Hablar con alguien de confianza puede ayudarte.',
    'Tus dificultades no definen todo lo que sos.',
    'Merecés un espacio donde puedas expresar lo que sentís.',
    'Está bien necesitar compañía durante un momento difícil.',
    'Podés recibir ayuda sin tener que demostrar nada.',
    'Tu valor no depende de tus logros.',
    'Los momentos difíciles merecen comprensión, no críticas.',
    'No necesitás cargar en silencio con tus preocupaciones.',
    'Buscar ayuda profesional también es cuidarte.',
    'Podés expresar lo que sentís sin justificar tus emociones.',
    'Merecés el mismo cuidado que ofrecerías a alguien querido.',
    'Una conversación puede ser el comienzo de un camino de apoyo.',
    'No necesitás afrontar cada dificultad por tu cuenta.',
    'Permitite recibir compañía y comprensión.',
    'Podés decir que necesitás ayuda.',
    'Tu bienestar físico y emocional importa.',
    'Merecés recibir ayuda cuando la necesitás.',
    'Tus sentimientos merecen respeto.',
    'Tu vida tiene valor. Merecés cuidado y comprensión.'
]

// ============================================================
// TEMAS
// ============================================================

const TEMAS = [
    {
        principal: '#38BDF8',
        secundario: '#BAE6FD',
        fondo: '#123A59',
        oscuro: '#09182B'
    },
    {
        principal: '#34D399',
        secundario: '#A7F3D0',
        fondo: '#154737',
        oscuro: '#081E19'
    },
    {
        principal: '#A78BFA',
        secundario: '#DDD6FE',
        fondo: '#35245D',
        oscuro: '#170F2A'
    }
]

// ============================================================
// FRASE ALEATORIA
// ============================================================

function elegirFrase(chat) {
    const anterior = ultimasFrases.get(chat)

    let indice = randomInt(FRASES.length)

    while (indice === anterior) {
        indice = randomInt(FRASES.length)
    }

    ultimasFrases.delete(chat)
    ultimasFrases.set(chat, indice)

    if (ultimasFrases.size > 1000) {
        ultimasFrases.delete(
            ultimasFrases.keys().next().value
        )
    }

    return FRASES[indice]
}

// ============================================================
// NORMALIZAR JID
// ============================================================

function normalizarJid(valor) {
    const jid = String(valor || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
}

// ============================================================
// TEXTO CENTRADO
// ============================================================

function texto(ctx, contenido, x, y, size, color, ancho = 850) {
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
    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// TEXTO MULTILÍNEA
// ============================================================

function textoMultiple(ctx, contenido, x, y, size, color) {
    ctx.font = `bold ${size}px ${FUENTE}`

    const palabras = contenido.split(/\s+/)
    const lineas = []

    let linea = ''

    for (const palabra of palabras) {
        const prueba = linea
            ? linea + ' ' + palabra
            : palabra

        if (linea && ctx.measureText(prueba).width > 770) {
            lineas.push(linea)
            linea = palabra
        } else {
            linea = prueba
        }
    }

    if (linea) lineas.push(linea)

    const espacio = size * 1.4
    const inicio = y - ((lineas.length - 1) * espacio) / 2

    lineas.forEach((linea, i) => {
        texto(
            ctx,
            linea,
            x,
            inicio + i * espacio,
            size,
            color,
            770
        )
    })
}

// ============================================================
// CORAZÓN
// ============================================================

function corazon(ctx, x, y, escala, tema) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(escala, escala)

    const gradiente = ctx.createLinearGradient(
        -100, -100, 100, 100
    )

    gradiente.addColorStop(0, tema.secundario)
    gradiente.addColorStop(1, tema.principal)

    ctx.beginPath()
    ctx.moveTo(0, 105)

    ctx.bezierCurveTo(
        -25, 80, -110, 25, -110, -35
    )

    ctx.bezierCurveTo(
        -110, -110, -25, -120, 0, -55
    )

    ctx.bezierCurveTo(
        25, -120, 110, -110, 110, -35
    )

    ctx.bezierCurveTo(
        110, 25, 25, 80, 0, 105
    )

    ctx.closePath()

    ctx.fillStyle = gradiente
    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 35
    ctx.fill()

    ctx.restore()
}

// ============================================================
// GENERAR IMAGEN
// ============================================================

function crearImagen(frase, tema) {
    const W = 1000
    const H = 1100

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // Fondo.

    const fondo = ctx.createLinearGradient(0, 0, W, H)

    fondo.addColorStop(0, tema.fondo)
    fondo.addColorStop(0.5, tema.oscuro)
    fondo.addColorStop(1, tema.fondo)

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Iluminación.

    const brillo = ctx.createRadialGradient(
        500, 220, 0,
        500, 220, 600
    )

    brillo.addColorStop(0, tema.principal + '40')
    brillo.addColorStop(1, tema.principal + '00')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    // Partículas.

    ctx.save()

    for (let i = 0; i < 150; i++) {
        ctx.globalAlpha = randomInt(8, 35) / 100
        ctx.fillStyle = tema.secundario

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 5),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.restore()

    // Marco exterior.

    rectangulo(ctx, 25, 25, 950, 1050, 40)

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 4
    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 15
    ctx.stroke()
    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(ctx, 38, 38, 924, 1024, 30)

    ctx.strokeStyle = tema.secundario + '35'
    ctx.lineWidth = 2
    ctx.stroke()

    // Halo.

    for (const radio of [145, 165]) {
        ctx.beginPath()
        ctx.arc(500, 190, radio, 0, Math.PI * 2)
        ctx.strokeStyle = tema.principal + '30'
        ctx.lineWidth = 3
        ctx.stroke()
    }

    // Corazón principal.

    corazon(ctx, 500, 190, 1.1, tema)

    // Encabezado.

    texto(
        ctx,
        'TU VIDA IMPORTA',
        500, 390, 70,
        '#FFFFFF'
    )

    texto(
        ctx,
        'E S P A C I O   D E   A P O Y O',
        500, 450, 25,
        tema.secundario
    )

    // Tarjeta de apoyo.

    rectangulo(ctx, 65, 500, 870, 235, 30)

    ctx.fillStyle = '#FFFFFF0B'
    ctx.fill()

    ctx.strokeStyle = tema.principal + '80'
    ctx.lineWidth = 3
    ctx.stroke()

    texto(
        ctx,
        'UN MENSAJE PARA VOS',
        500, 540, 24,
        tema.secundario
    )

    textoMultiple(
        ctx,
        frase,
        500, 635, 36,
        '#FFFFFF'
    )

    // Información de ayuda.

    rectangulo(ctx, 65, 765, 870, 230, 30)

    ctx.fillStyle = tema.principal + '15'
    ctx.fill()

    ctx.strokeStyle = tema.principal + '65'
    ctx.lineWidth = 3
    ctx.stroke()

    texto(
        ctx,
        'AYUDA EN URUGUAY',
        500, 805, 27,
        tema.secundario
    )

    texto(
        ctx,
        '0800 0767 / *0767',
        500, 865, 55,
        '#FFFFFF'
    )

    texto(
        ctx,
        'Línea Vida - Disponible 24 horas',
        500, 910, 25,
        tema.secundario
    )

    texto(
        ctx,
        'Emergencias: 911',
        500, 955, 28,
        '#FFFFFF'
    )

    // Pie de imagen.

    texto(
        ctx,
        'WHATSAPP-BOT',
        500, 1030, 28,
        tema.secundario
    )

    texto(
        ctx,
        'APOYO Y PREVENCIÓN',
        500, 1058, 17,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    command = 'suicidarse'
}) => {

    if (!m.isGroup) return
    if (!String(m.chat || '').endsWith('@g.us')) return

    const frase = elegirFrase(m.chat)
    const tema = TEMAS[randomInt(TEMAS.length)]

    const key = m.key || {}

    const usuario =
        normalizarJid(key.participant) ||
        normalizarJid(m.sender) ||
        normalizarJid(key.participantAlt)

    const sensible =
        /^(suicidarse|crisis|ayudaurgente)$/i.test(command)

    const mencionar = usuario && !sensible

    const mencion = mencionar
        ? '@' + usuario.split('@')[0]
        : ''

    const mentions = mencionar ? [usuario] : []

    const mensaje = [
        '╭━━〔 💙 *ESPACIO DE APOYO* 〕━━╮',
        '',
        mencionar ? `🫂 ${mencion}` : '🫂 *Tu vida importa.*',
        '',
        frase,
        '',
        '🇺🇾 *Línea Vida:*',
        '📞 0800 0767 / *0767',
        '',
        'Si podrías lastimarte, buscá compañía, alejate de aquello con lo que podrías hacerte daño y acudí a una emergencia médica.',
        '',
        '🚨 Peligro inmediato: 911.',
        '',
        '╰━━━━━━━━━━━━━━━━━━╯',
        '_Este bot no sustituye la ayuda profesional._'
    ].join('\n')

    const opciones = sensible
        ? {}
        : { quoted: m }

    try {
        // Todos los comandos generan imagen.

        const imagen = crearImagen(frase, tema)

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,
                caption: mensaje,
                mentions
            },
            opciones
        )

    } catch (error) {

        // Diagnóstico sin registrar datos del usuario.

        console.error(
            '[APOYO] Falló la imagen:',
            error.name || 'Error'
        )

        // Respuesta alternativa.

        await conn.sendMessage(
            m.chat,
            {
                text: mensaje,
                mentions
            },
            opciones
        ).catch(() => {})
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.command =
    /^(suicidarse|apoyo|ayudaemocional|prevencion|prevención|lineavida|líneavida|contencion|contención|crisis|ayudaurgente)$/i

handler.help = [
    'suicidarse',
    'apoyo',
    'ayudaemocional',
    'prevencion',
    'lineavida',
    'contencion',
    'crisis',
    'ayudaurgente'
]

handler.tags = ['prevencion']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
