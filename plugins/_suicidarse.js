/**
 * WHATSAPP-BOT — APOYO ULTRA V2
 * Hope & Life Edition
 *
 * Sistema de apoyo y prevención
 * 30 mensajes de acompañamiento
 * 3 diseños personalizados
 * Información de ayuda en Uruguay
 * Compatible con PN / LID
 * Sin cooldown
 * Sin privados
 * Sin reacciones
 * Sin almacenamiento de datos personales
 * Independiente de los juegos
 */

import {
    createCanvas,
    GlobalFonts
} from '@napi-rs/canvas'

import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const ultimasFrases = new Map()

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '2.0 ULTRA',
    width: 1000,
    height: 1150,
    mencionar: true,
    maxGrupos: 1000
}

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'ApoyoRoboto')) {
        FUENTE = 'ApoyoRoboto'
    }
} catch (error) {}

// ============================================================
// MENSAJES DE APOYO
// ============================================================

const MENSAJES = [
    'No tenés que resolverlo todo en este momento. Merecés apoyo y compañía.',

    'No tenés que atravesar un momento difícil en soledad. Hablar con alguien de confianza puede ayudar.',

    'Lo que estás sintiendo merece ser escuchado. Podés pedir ayuda.',

    'Tu vida importa. Merecés que te escuchen sin juzgarte.',

    'Está bien no sentirse bien todo el tiempo. Podés contarle a alguien cómo te encontrás.',

    'No necesitás tener todas las respuestas hoy. Permití que alguien te acompañe.',

    'Pedir ayuda también es una forma de cuidarte.',

    'Tus emociones son importantes y merecen atención.',

    'No necesitás fingir que todo está bien para recibir cariño y apoyo.',

    'Merecés recibir el mismo cuidado que ofrecerías a una persona querida.',

    'Podés hablar de lo que te preocupa sin tener que justificar tus sentimientos.',

    'Buscar acompañamiento profesional puede ayudarte a encontrar nuevas alternativas.',

    'No hay vergüenza en necesitar ayuda durante un momento difícil.',

    'Tu valor no depende de tus logros ni de las expectativas de los demás.',

    'No necesitás encontrar las palabras perfectas para pedir apoyo.',

    'Una conversación sincera puede ser el comienzo de un camino de apoyo.',

    'Si hoy todo parece complicado, podés concentrarte en recibir compañía y cuidado.',

    'Merecés un espacio donde puedas expresar lo que sentís con tranquilidad.',

    'Tus dificultades no definen todo lo que sos.',

    'Podés decir que necesitás ayuda, incluso cuando no sabés explicar por qué.',

    'No es necesario atravesar cada dificultad por tu cuenta.',

    'Permitite recibir apoyo sin sentir que tenés que demostrar nada.',

    'Tu bienestar merece tiempo, atención y cuidado.',

    'Los momentos difíciles merecen comprensión, no críticas.',

    'Hablar con una persona de confianza puede ayudarte a sentirte acompañado.',

    'No tenés que minimizar lo que sentís para que los demás estén cómodos.',

    'Contarle a alguien que estás sufriendo puede ayudarte a encontrar apoyo.',

    'Merecés ayuda profesional cuando la necesitás.',

    'No necesitás cargar en silencio con todo lo que te preocupa.',

    'Tu vida tiene valor y merecés recibir ayuda, respeto y comprensión.'
]

// ============================================================
// TEMAS VISUALES
// ============================================================

const TEMAS = [
    {
        nombre: 'ESPERANZA',
        principal: '#38BDF8',
        secundario: '#BAE6FD',
        fondo: '#123A59',
        oscuro: '#09182B',
        claro: '#E0F2FE'
    },
    {
        nombre: 'TRANQUILIDAD',
        principal: '#34D399',
        secundario: '#A7F3D0',
        fondo: '#154737',
        oscuro: '#081E19',
        claro: '#D1FAE5'
    },
    {
        nombre: 'SERENIDAD',
        principal: '#A78BFA',
        secundario: '#DDD6FE',
        fondo: '#35245D',
        oscuro: '#170F2A',
        claro: '#EDE9FE'
    }
]

// ============================================================
// NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizarJid(valor) {
    if (!valor) return ''

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    if (!/^\d+@(lid|s\.whatsapp\.net)$/.test(jid)) {
        return ''
    }

    return jid
}

// ============================================================
// IDENTIFICAR SOLICITANTE
// ============================================================

function obtenerUsuario(m) {
    const key = m.key || {}

    return (
        normalizarJid(key.participant) ||
        normalizarJid(m.sender) ||
        normalizarJid(key.participantAlt) ||
        normalizarJid(m.participant)
    )
}

// ============================================================
// SELECCIONAR FRASE SIN REPETICIÓN CONSECUTIVA
// ============================================================

function seleccionarFrase(chatId) {
    const anterior = ultimasFrases.get(chatId)

    let indice = randomInt(MENSAJES.length)

    while (
        MENSAJES.length > 1 &&
        indice === anterior
    ) {
        indice = randomInt(MENSAJES.length)
    }

    ultimasFrases.delete(chatId)

    ultimasFrases.set(
        chatId,
        indice
    )

    // Limitar memoria utilizada.

    if (ultimasFrases.size > CONFIG.maxGrupos) {
        const primero =
            ultimasFrases.keys().next().value

        ultimasFrases.delete(primero)
    }

    return MENSAJES[indice]
}

// ============================================================
// RECTÁNGULO REDONDEADO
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
// DIVIDIR TEXTO EN LÍNEAS
// ============================================================

function dividirTexto(
    ctx,
    contenido,
    ancho
) {
    const palabras = String(contenido)
        .split(/\s+/)

    const lineas = []

    let linea = ''

    for (const palabra of palabras) {
        const prueba = linea

            ? linea + ' ' + palabra

            : palabra

        if (
            linea &&
            ctx.measureText(prueba).width > ancho
        ) {
            lineas.push(linea)

            linea = palabra

        } else {
            linea = prueba
        }
    }

    if (linea) {
        lineas.push(linea)
    }

    return lineas
}

// ============================================================
// TEXTO MULTILÍNEA CENTRADO
// ============================================================

function textoMultiple(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 800,
    alto = 180
) {
    let lineas = []

    let espacio = size * 1.45

    while (size >= 18) {
        ctx.font = `bold ${size}px ${FUENTE}`

        lineas = dividirTexto(
            ctx,
            contenido,
            ancho
        )

        espacio = size * 1.45

        if (
            lineas.length * espacio <= alto
        ) {
            break
        }

        size -= 2
    }

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color

    const inicio =
        y - ((lineas.length - 1) * espacio) / 2

    lineas.forEach((linea, i) => {
        ctx.fillText(
            linea,
            x,
            inicio + i * espacio,
            ancho
        )
    })
}

// ============================================================
// CORAZÓN VECTORIAL
// ============================================================

function dibujarCorazon(
    ctx,
    x,
    y,
    escala,
    color,
    secundario
) {
    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    const gradiente = ctx.createLinearGradient(
        -100, -100,
        100, 100
    )

    gradiente.addColorStop(
        0,
        secundario
    )

    gradiente.addColorStop(
        1,
        color
    )

    ctx.beginPath()

    ctx.moveTo(0, 105)

    ctx.bezierCurveTo(
        -25, 80,
        -110, 25,
        -110, -35
    )

    ctx.bezierCurveTo(
        -110, -110,
        -25, -120,
        0, -55
    )

    ctx.bezierCurveTo(
        25, -120,
        110, -110,
        110, -35
    )

    ctx.bezierCurveTo(
        110, 25,
        25, 80,
        0, 105
    )

    ctx.closePath()

    ctx.fillStyle = gradiente

    ctx.shadowColor = color
    ctx.shadowBlur = 30

    ctx.fill()

    ctx.shadowBlur = 0

    ctx.restore()
}

// ============================================================
// CÍRCULOS DE LUZ
// ============================================================

function iluminar(
    ctx,
    x,
    y,
    radio,
    color,
    W,
    H
) {
    const brillo = ctx.createRadialGradient(
        x, y, 0,
        x, y, radio
    )

    brillo.addColorStop(
        0,
        color + '30'
    )

    brillo.addColorStop(
        1,
        color + '00'
    )

    ctx.fillStyle = brillo

    ctx.fillRect(
        0, 0,
        W, H
    )
}

// ============================================================
// DESTELLOS SUAVES
// ============================================================

function dibujarDestello(
    ctx,
    x,
    y,
    size,
    color
) {
    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.moveTo(0, -size)

    ctx.lineTo(
        size * 0.20,
        -size * 0.20
    )

    ctx.lineTo(size, 0)

    ctx.lineTo(
        size * 0.20,
        size * 0.20
    )

    ctx.lineTo(0, size)

    ctx.lineTo(
        -size * 0.20,
        size * 0.20
    )

    ctx.lineTo(-size, 0)

    ctx.lineTo(
        -size * 0.20,
        -size * 0.20
    )

    ctx.closePath()

    ctx.fillStyle = color
    ctx.fill()

    ctx.restore()
}

// ============================================================
// FONDO DE LA IMAGEN
// ============================================================

function dibujarFondo(
    ctx,
    tema,
    W,
    H
) {
    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(
        0,
        tema.fondo
    )

    fondo.addColorStop(
        0.55,
        tema.oscuro
    )

    fondo.addColorStop(
        1,
        tema.fondo
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    iluminar(
        ctx,
        500, 220,
        550,
        tema.principal,
        W, H
    )

    iluminar(
        ctx,
        850, 900,
        500,
        tema.secundario,
        W, H
    )

    // Partículas suaves.

    ctx.save()

    for (let i = 0; i < 130; i++) {
        ctx.globalAlpha =
            randomInt(8, 28) / 100

        ctx.fillStyle =
            tema.secundario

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

    // Destellos decorativos.

    ctx.save()

    ctx.globalAlpha = 0.15

    for (let i = 0; i < 18; i++) {
        dibujarDestello(
            ctx,
            randomInt(50, W - 50),
            randomInt(50, H - 50),
            randomInt(5, 16),
            tema.secundario
        )
    }

    ctx.restore()

    // Marco exterior.

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle =
        tema.principal

    ctx.lineWidth = 4

    ctx.shadowColor =
        tema.principal

    ctx.shadowBlur = 12

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        38, 38,
        W - 76,
        H - 76,
        32
    )

    ctx.strokeStyle =
        tema.secundario + '30'

    ctx.lineWidth = 2

    ctx.stroke()
}

// ============================================================
// CREAR IMAGEN DE APOYO
// ============================================================

function crearImagenApoyo(
    frase,
    tema
) {
    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(
        ctx,
        tema,
        W, H
    )

    // ========================================================
    // HALO DEL CORAZÓN
    // ========================================================

    ctx.beginPath()

    ctx.arc(
        500, 190,
        145,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle =
        tema.principal + '25'

    ctx.lineWidth = 3

    ctx.stroke()

    ctx.beginPath()

    ctx.arc(
        500, 190,
        165,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle =
        tema.principal + '15'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // CORAZÓN PRINCIPAL
    // ========================================================

    dibujarCorazon(
        ctx,
        500, 185,
        1.05,
        tema.principal,
        tema.secundario
    )

    dibujarDestello(
        ctx,
        315, 155,
        17,
        tema.secundario
    )

    dibujarDestello(
        ctx,
        685, 220,
        17,
        tema.secundario
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'TU VIDA IMPORTA',
        500, 390, 66,
        '#FFFFFF'
    )

    texto(
        ctx,
        'E S P A C I O   D E   A P O Y O',
        500, 450, 24,
        tema.secundario
    )

    // ========================================================
    // TARJETA DE ACOMPAÑAMIENTO
    // ========================================================

    rectangulo(
        ctx,
        65, 500,
        870, 245,
        32
    )

    ctx.fillStyle =
        '#FFFFFF0B'

    ctx.fill()

    ctx.strokeStyle =
        tema.principal + '80'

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
        500, 640,
        37,
        tema.claro,
        775,
        155
    )

    // ========================================================
    // INFORMACIÓN DE AYUDA
    // ========================================================

    rectangulo(
        ctx,
        65, 775,
        870, 255,
        30
    )

    ctx.fillStyle =
        tema.principal + '12'

    ctx.fill()

    ctx.strokeStyle =
        tema.principal + '65'

    ctx.lineWidth = 3

    ctx.stroke()

    texto(
        ctx,
        'AYUDA EN URUGUAY',
        500, 810, 28,
        tema.secundario
    )

    texto(
        ctx,
        '0800 0767  /  *0767',
        500, 862, 55,
        '#FFFFFF'
    )

    texto(
        ctx,
        'Prevención del suicidio - 24 horas',
        500, 907, 24,
        tema.claro
    )

    texto(
        ctx,
        'Apoyo emocional: 0800 1920',
        500, 947, 26,
        tema.secundario
    )

    texto(
        ctx,
        'Emergencia inmediata: 911',
        500, 988, 26,
        '#FFFFFF'
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        CONFIG.nombre,
        500, 1075, 28,
        tema.secundario
    )

    texto(
        ctx,
        'APOYO Y PREVENCIÓN',
        500, 1108, 19,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// CREAR MENSAJE DE APOYO
// ============================================================

function crearMensaje(
    frase,
    mencion,
    urgente
) {
    const saludo = mencion

        ? `💙 ${mencion}, queremos compartir este mensaje de apoyo.`

        : '💙 Compartimos este mensaje de apoyo.'

    const encabezado = urgente

        ? '🫂 *BUSCÁ APOYO AHORA*'

        : '💙 *ESPACIO DE APOYO*'

    const orientacion = urgente

        ? [
            'Si sentís que podrías hacerte daño, buscá ayuda humana ahora.',
            '',
            '• Pedile a alguien de confianza que se quede contigo.',
            '• Alejate de cualquier cosa con la que podrías lastimarte.',
            '• Contactá a una emergencia médica.',
            '• Si existe peligro inmediato, llamá al 911 o acudí a una emergencia.'
        ].join('\n')

        : [
            'Si estás atravesando un momento difícil, podés hablar con una persona de confianza o con un profesional de la salud.',
            '',
            'Si sentís que podrías hacerte daño, buscá compañía, alejate de aquello con lo que podrías lastimarte y contactá a una emergencia médica.',
            '',
            'Ante un peligro inmediato, llamá al 911.'
        ].join('\n')

    return [
        '╭━━━〔 ' + encabezado + ' 〕━━━╮',
        '',
        saludo,
        '',
        frase,
        '',
        '━━━━━━━━━━━━━━━━━━',
        '',
        '🤍 *CUIDARTE TAMBIÉN ES IMPORTANTE*',
        '',
        orientacion,
        '',
        '━━━━━━━━━━━━━━━━━━',
        '',
        '🇺🇾 *AYUDA EN URUGUAY*',
        '',
        '📞 Prevención del suicidio:',
        '0800 0767',
        'Desde celular: *0767',
        '',
        '🫂 Apoyo emocional:',
        '0800 1920',
        '',
        '🕐 Líneas gratuitas, disponibles 24/7.',
        '',
        '🚨 Emergencia inmediata: 911',
        '',
        '━━━━━━━━━━━━━━━━━━',
        '',
        'Si estás acompañando a alguien que corre peligro, escuchalo sin juzgar, procurá que no se quede solo y buscá ayuda profesional.',
        '',
        'No es necesario contar detalles personales en el grupo.',
        '',
        'ℹ️ _Este bot ofrece información y no sustituye la atención profesional ni puede contactar emergencias por vos._',
        '',
        '╰━━━━━━━━━━━━━━━━━━╯',
        '',
        '💙 _WHATSAPP-BOT | Apoyo y prevención_'
    ].join('\n')
}

// ============================================================
// ENVIAR RESPUESTA DE TEXTO
// ============================================================

async function enviarTexto(
    conn,
    m,
    mensaje,
    mentions
) {
    await conn.sendMessage(
        m.chat,
        {
            text: mensaje,
            mentions
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        command = 'apoyo'
    }
) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    // Identificar solicitante.
    // No se utilizan usuarios mencionados
    // ni mensajes citados como objetivo.

    const usuario = obtenerUsuario(m)

    const urgente =
        /^(suicidarse|ayudaurgente|crisis)$/i
            .test(String(command))

    // Por privacidad, los comandos sensibles
    // no mencionan públicamente al solicitante.

    const puedeMencionar =
        CONFIG.mencionar &&
        usuario &&
        !urgente

    const mencion = puedeMencionar

        ? '@' + usuario.split('@')[0]

        : ''

    const mentions = puedeMencionar

        ? [usuario]

        : []

    // Seleccionar frase de apoyo.

    const frase =
        seleccionarFrase(m.chat)

    // Seleccionar diseño.

    const tema =
        TEMAS[randomInt(TEMAS.length)]

    // Preparar contenido.

    const mensaje = crearMensaje(
        frase,
        mencion,
        urgente
    )

    // ========================================================
    // RESPUESTA URGENTE
    // ========================================================

    // Priorizar información inmediata.
    // No depender de Canvas para situaciones urgentes.

    if (urgente) {
        try {
            await conn.sendMessage(
                m.chat,
                {
                    text: mensaje
                }
            )
        } catch (error) {}

        return
    }

    // ========================================================
    // GENERAR IMAGEN
    // ========================================================

    let imagen = null

    try {
        imagen = crearImagenApoyo(
            frase,
            tema
        )
    } catch (error) {}

    // ========================================================
    // RESPONDER CON TEXTO SI FALLA CANVAS
    // ========================================================

    if (
        !Buffer.isBuffer(imagen) ||
        !imagen.length
    ) {
        try {
            await enviarTexto(
                conn,
                m,
                mensaje,
                mentions
            )
        } catch (error) {}

        return
    }

    // ========================================================
    // ENVIAR IMAGEN Y MENSAJE
    // ========================================================

    try {
        await conn.sendMessage(
            m.chat,
            {
                image: imagen,
                caption: mensaje,
                mentions
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        // Si falla el envío de la imagen,
        // intentar enviar la información en texto.

        try {
            await enviarTexto(
                conn,
                m,
                mensaje,
                mentions
            )
        } catch (error) {}
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(suicidarse|apoyo|ayudaemocional|prevencion|prevención|lineavida|líneavida|contencion|contención|ayudaurgente|crisis)$/i

handler.help = [
    'apoyo',
    'ayudaemocional',
    'prevencion',
    'lineavida',
    'contencion',
    'ayudaurgente',
    'crisis',
    'suicidarse'
]

handler.tags = [
    'prevencion'
]

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
