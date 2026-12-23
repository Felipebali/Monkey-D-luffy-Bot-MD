
/**
 * ============================================================
 * WHATSAPP-BOT — BOLA MÁGICA V3.0
 * Mystic Oracle Edition
 * ============================================================
 * 68 respuestas.
 * 8 categorías.
 * Detección de tonos emocionales.
 * Solo imágenes con juegos activos.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown de juego.
 * Sin caption ni reacciones.
 * Sin registros de consola.
 * Sin API Key.
 * Exclusivamente en grupos.
 * ============================================================
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const claveMemoria = Symbol.for('whatsapp-bot.bola-magica.v3')
if (!globalThis[claveMemoria]) globalThis[claveMemoria] = {
    usados: new Map(), procesando: new Set(), avisos: new Map(), vistos: new Map()
}
const { usados, procesando, avisos, vistos } = globalThis[claveMemoria]
const colores = { amor: '#F472B6', dinero: '#FBBF24', suerte: '#34D399', amistad: '#60A5FA', decision: '#22D3EE', persona: '#C084FC', picante: '#FB7185', general: '#A78BFA' }

const COOLDOWN_AVISO = 15000

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'MysticRoboto')) {

        FUENTE = 'MysticRoboto'
    }

} catch {}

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
// Igual que Capital World.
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
            ahora - tiempo >= COOLDOWN_AVISO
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

    } catch {}
}

// ============================================================
// 🔮 RESPUESTAS POR CATEGORÍA
// ============================================================

const RESPUESTAS = {

    amor: [
        'La magia dice que podría haber una oportunidad.',
        'El amor necesita tiempo y sinceridad.',
        'Una buena conversación puede cambiar todo.',
        'Cupido todavía está haciendo sus cálculos.',
        'La bola recomienda no apresurarse.',
        'Puede ser, pero los sentimientos no se adivinan.',
        'El destino todavía guarda ese secreto.',
        'Dejá que las cosas fluyan naturalmente.'
    ],

    dinero: [
        'La paciencia puede dar buenos frutos.',
        'La bola recomienda cuidar tus ahorros.',
        'Las oportunidades requieren esfuerzo.',
        'Pensalo bien antes de gastar.',
        'La magia no reemplaza una buena planificación.',
        'Un pequeño esfuerzo puede marcar la diferencia.',
        'Organizá tus prioridades.',
        'Las buenas decisiones valen más que la suerte.'
    ],

    suerte: [
        '¡La bola dice que puede ser!',
        'Hoy podría ser un gran día.',
        'El destino está lleno de sorpresas.',
        'La suerte es un misterio.',
        'Las estrellas todavía están pensando.',
        'La bola mágica tiene buenas vibras.',
        'No todo depende del azar.',
        'El universo guarda una sorpresa.'
    ],

    amistad: [
        'Una amistad se construye con confianza.',
        'Una buena charla puede aclarar las dudas.',
        'Los hechos dicen más que las palabras.',
        'La amistad necesita tiempo y respeto.',
        'Compartir un mate nunca viene mal.',
        'La bola recomienda escuchar antes de juzgar.',
        'Las buenas amistades se cuidan.',
        'El tiempo puede aclarar muchas cosas.'
    ],

    decision: [
        'Pensalo un poquito más.',
        'Todavía falta una pieza del rompecabezas.',
        'Considerá las consecuencias primero.',
        'No hace falta decidir todo ahora.',
        'La bola recomienda mirar otras opciones.',
        'Escuchá tu intuición, pero también los hechos.',
        'Podría ser una buena oportunidad.',
        'Tomate tu tiempo para elegir.'
    ],

    persona: [
        'La bola no puede leer pensamientos.',
        'Una charla sincera podría aclararlo.',
        'El misterio todavía continúa.',
        'Solo esa persona conoce la respuesta.',
        'No saques conclusiones apresuradas.',
        'Las palabras y los hechos pueden orientarte.',
        'La magia recomienda paciencia.',
        'El universo guarda ese secreto.'
    ],

    picante: [
        'Cupido anda haciendo travesuras.',
        'La bola se puso colorada.',
        'Eso queda entre ustedes.',
        'Primero tiene que haber ganas de ambas partes.',
        'El misterio continúa.',
        'La magia recomienda respeto y comunicación.',
        'La bola prefiere guardar silencio.',
        'Hay preguntas que necesitan una charla.'
    ],

    general: [
        'Sí, definitivamente.',
        'La bola dice que no.',
        'Puede ser, todavía es incierto.',
        'Todo parece indicar que sí.',
        'Preguntame nuevamente más adelante.',
        'El destino todavía no se decidió.',
        'Las estrellas dicen que quizás.',
        'Respuesta misteriosa.',
        'La bola tiene sus dudas.',
        'Hoy la magia está de vacaciones.',
        'Error 404: destino no encontrado.',
        'El universo sigue cargando...'
    ]
}

// ============================================================
// 💜 TONOS EMOCIONALES
// ============================================================

const TONOS = {

    triste:
        'Un día difícil no define toda tu historia.',

    enojado:
        'Date un momento antes de decidir.',

    ansiedad:
        'No tenés que resolver todo de inmediato.',

    feliz:
        '¡Que siga esa buena energía!',

    duda:
        'Está bien tener dudas.',

    picante:
        'La bola se puso colorada.',

    neutral: ''
}

// ============================================================
// 📚 CATEGORÍAS
// ============================================================

const CATEGORIAS = {
    amor: 'Amor',
    dinero: 'Dinero',
    suerte: 'Suerte',
    amistad: 'Amistad',
    decision: 'Decisiones',
    persona: 'Personas',
    picante: 'Picante',
    general: 'General'
}

// ============================================================
// 🧹 NORMALIZAR PREGUNTA
// ============================================================

function normalizar(texto) {

    return String(texto)

        .normalize('NFD')

        .replace(/[\u0300-\u036f]/g, '')

        .toLowerCase()

        .trim()
}

// ============================================================
// 🔍 DETECTAR CATEGORÍA
// ============================================================

function detectarCategoria(pregunta) {

    const p = normalizar(pregunta)

    if (
        /\b(sexo|coger|beso|besar|picante)\b/.test(p)
    ) {

        return 'picante'
    }

    if (
        /(me quiere|amor|gusta|novi|enamora|pareja)/.test(p)
    ) {

        return 'amor'
    }

    if (
        /(dinero|plata|trabajo|rico|pagar|sueldo|ahorro)/.test(p)
    ) {

        return 'dinero'
    }

    if (
        /(suerte|azar|ganar|loteria|destino)/.test(p)
    ) {

        return 'suerte'
    }

    if (
        /(amigo|amiga|amistad|companero)/.test(p)
    ) {

        return 'amistad'
    }

    if (
        /(deberia|hago|decision|problema|conviene)/.test(p)
    ) {

        return 'decision'
    }

    if (
        /\b(el|ella|esa persona|ese chico|esa chica)\b|@/.test(p)
    ) {

        return 'persona'
    }

    return 'general'
}

// ============================================================
// 💭 DETECTAR EMOCIÓN
// ============================================================

function detectarEmocion(pregunta) {

    const p = normalizar(pregunta)

    if (
        /\b(triste|deprimido|deprimida|solo|sola|abandonado)\b/.test(p)
    ) {

        return 'triste'
    }

    if (
        /(enojado|enojada|bronca|molesto|harto)/.test(p)
    ) {

        return 'enojado'
    }

    if (
        /(miedo|temor|preocupad|ansios)/.test(p)
    ) {

        return 'ansiedad'
    }

    if (
        /(feliz|contento|contenta|alegre)/.test(p)
    ) {

        return 'feliz'
    }

    if (
        /(duda|no se|quizas)/.test(p)
    ) {

        return 'duda'
    }

    if (
        /(caliente|picante)/.test(p)
    ) {

        return 'picante'
    }

    return 'neutral'
}

// ============================================================
// 🎲 RESPUESTAS SIN REPETIR
// ============================================================

function obtenerRespuesta(chat, categoria) {

    const clave =
        `${chat}:${categoria}`

    const lista =
        RESPUESTAS[categoria]

    let historial =
        usados.get(clave) || []

    const anterior =
        historial[historial.length - 1]

    let disponibles = lista.filter(

        respuesta =>
            !historial.includes(respuesta)
    )

    // Reiniciar después de utilizar todas
    // las respuestas de la categoría.

    if (!disponibles.length) {

        historial = []

        disponibles = lista.filter(

            respuesta =>
                respuesta !== anterior
        )

        if (!disponibles.length) {

            disponibles = lista
        }
    }

    const respuesta =
        disponibles[
            randomInt(disponibles.length)
        ]

    return { respuesta, confirmar() {
    historial = [...historial, respuesta]
    usados.delete(clave)

    usados.set(
        clave,
        historial
    )

    // Limitar memoria utilizada.

    while (usados.size > 1000) {

        usados.delete(
            usados.keys().next().value
        )
    }

    } }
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
// 🔤 TEXTO CENTRADO
// ============================================================

function texto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 800
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = 'center'

    ctx.textBaseline = 'middle'

    ctx.fillStyle = color

    ctx.fillText(
        String(contenido),
        x,
        y,
        ancho
    )
}

// ============================================================
// 📝 DIVIDIR TEXTO EN LÍNEAS
// ============================================================

function dividirTexto(
    ctx,
    contenido,
    ancho,
    size
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    const palabras = String(contenido).split(/\s+/).flatMap(p => {
        const partes = []; let trozo = '';
        for (const c of p) {
            if (trozo && ctx.measureText(trozo + c).width > ancho) { partes.push(trozo); trozo = ''; }
            trozo += c;
        }
        if (trozo) partes.push(trozo);
        return partes;
    })

    const lineas = []

    let linea = ''

    for (const palabra of palabras) {

        const prueba = linea

            ? `${linea} ${palabra}`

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
// 🔤 TEXTO MULTILÍNEA ADAPTABLE
// ============================================================

function textoMultiple(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho,
    maxLineas = 4
) {

    let lineas = dividirTexto(
        ctx,
        contenido,
        ancho,
        size
    )

    while (
        lineas.length > maxLineas &&
        size > 18
    ) {

        size -= 2

        lineas = dividirTexto(
            ctx,
            contenido,
            ancho,
            size
        )
    }

    if (lineas.length > maxLineas) {

        lineas = lineas.slice(
            0,
            maxLineas
        )

        lineas[maxLineas - 1] += '...'
    }

    const salto = size * 1.3

    const inicio =
        y -
        (lineas.length - 1) *
        salto / 2

    lineas.forEach((linea, i) => {

        texto(
            ctx,
            linea,
            x,
            inicio + i * salto,
            size,
            color,
            ancho
        )
    })
}

// ============================================================
// 🎨 GENERAR IMAGEN MÁGICA
// ============================================================

function crearImagen(
    pregunta,
    respuesta,
    categoria,
    emocion
) {

    const acento = colores[categoria] || colores.general
    const W = 900

    const H = 1000

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    // ========================================================
    // 🌌 FONDO MÍSTICO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(
        0,
        '#10091F'
    )

    fondo.addColorStop(
        0.5,
        '#241039'
    )

    fondo.addColorStop(
        1,
        '#150B2B'
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // ✨ ESTRELLAS DECORATIVAS
    // ========================================================

    for (let i = 0; i < 64; i++) {

        ctx.globalAlpha =
            randomInt(15, 65) / 100

        ctx.fillStyle = '#D8B4FE'

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 4),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        35
    )

    ctx.strokeStyle = acento

    ctx.lineWidth = 3

    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'BOLA MÁGICA',
        450, 95,
        65,
        '#FFFFFF'
    )

    texto(
        ctx,
        'MYSTIC ORACLE EDITION',
        450, 150,
        24,
        '#C4B5FD'
    )

    // ========================================================
    // 🔮 ESFERA MÁGICA
    // ========================================================

    const cx = 450

    const cy = 315

    const radio = 125

    const esfera = ctx.createRadialGradient(
        cx - 40,
        cy - 45,
        10,
        cx,
        cy,
        radio
    )

    esfera.addColorStop(
        0,
        '#F5D0FE'
    )

    esfera.addColorStop(
        0.3,
        acento
    )

    esfera.addColorStop(
        0.7,
        '#7C3AED'
    )

    esfera.addColorStop(
        1,
        '#251044'
    )

    ctx.shadowColor = acento

    ctx.shadowBlur = 45

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = esfera

    ctx.fill()

    ctx.shadowBlur = 0

    ctx.strokeStyle = '#D8B4FE'

    ctx.lineWidth = 3

    ctx.stroke()

    texto(
        ctx,
        '?',
        cx,
        cy,
        150,
        '#FFFFFF'
    )

    // ========================================================
    // BASE DE LA ESFERA
    // ========================================================

    rectangulo(
        ctx,
        335, 445,
        230, 35,
        12
    )

    ctx.fillStyle = '#604078'

    ctx.fill()

    ctx.strokeStyle = '#C4B5FD'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // ❓ TARJETA DE PREGUNTA
    // ========================================================

    rectangulo(
        ctx,
        55, 510,
        790, 150,
        20
    )

    ctx.fillStyle = '#FFFFFF0D'

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF25'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        'TU PREGUNTA',
        450, 535,
        22,
        '#C4B5FD'
    )

    textoMultiple(
        ctx,
        pregunta,
        450, 598,
        32,
        '#FFFFFF',
        730,
        3
    )

    // ========================================================
    // 🔮 TARJETA DE RESPUESTA
    // ========================================================

    rectangulo(
        ctx,
        55, 680,
        790, 185,
        20
    )

    ctx.fillStyle = '#A855F71A'

    ctx.fill()

    ctx.strokeStyle = acento

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        'RESPUESTA MÁGICA',
        450, 710,
        24,
        '#D8B4FE'
    )

    textoMultiple(
        ctx,
        respuesta,
        450, 780,
        36,
        '#FFFFFF',
        730,
        3
    )

    // ========================================================
    // 📚 CATEGORÍA
    // ========================================================

    texto(
        ctx,
        `Categoría: ${CATEGORIAS[categoria]}`,
        450, 840,
        20,
        '#C4B5FD'
    )

    // ========================================================
    // 💜 TONO EMOCIONAL
    // ========================================================

    if (TONOS[emocion]) {

        textoMultiple(
            ctx,
            TONOS[emocion],
            450, 890,
            20,
            '#E9D5FF',
            760,
            2
        )
    }

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • MYSTIC ORACLE EDITION',
        450, 930,
        20,
        '#C4B5FD'
    )

    texto(
        ctx,
        'Respuestas recreativas • No son predicciones reales',
        450, 952,
        15,
        '#94A3B8'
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
        text,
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

    const prefijo = usedPrefix || '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // No generar respuestas ni imágenes.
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

    const bloqueo = m.chat
    if (procesando.has(bloqueo)) return
    const id = m.key?.id || m.id
    const clave = id ? `${m.chat}:${id}` : null
    const ahora = Date.now()
    for (const [k, t] of vistos) {
        if (ahora - t > 120000) vistos.delete(k)
    }
    if (clave && vistos.has(clave)) return

    if (procesando.size >= 3) return

    procesando.add(bloqueo)
    if (clave) vistos.set(clave, ahora)
    while (vistos.size > 2000) vistos.delete(vistos.keys().next().value)

    try {

        // ====================================================
        // ❓ OBTENER PREGUNTA
        // ====================================================

        const pregunta = String(text || '')

            .replace(/^\.pensar\s*/i, '')

            .replace(/\s+/g, ' ')

            .trim()

            .slice(0, 240)

        let imagen
        let seleccion

        // ====================================================
        // 📋 MENÚ TAMBIÉN EN IMAGEN
        // ====================================================

        if (!pregunta) {

            imagen = crearImagen(
                '¿Cómo funciona la bola mágica?',
                `Escribí ${prefijo}pensar seguido de tu pregunta.`,
                'general',
                'neutral'
            )

        } else {

            // =================================================
            // 📚 DETECTAR CATEGORÍA
            // =================================================

            const categoria =
                detectarCategoria(pregunta)

            // =================================================
            // 💭 DETECTAR EMOCIÓN
            // =================================================

            const emocion =
                detectarEmocion(pregunta)

            // =================================================
            // 🎲 OBTENER RESPUESTA SIN REPETIR
            // =================================================

            seleccion =
                obtenerRespuesta(
                    m.chat,
                    categoria
                )

            // =================================================
            // 🎨 GENERAR IMAGEN MÁGICA
            // =================================================

            imagen = crearImagen(
                pregunta,
                seleccion.respuesta,
                categoria,
                emocion
            )
        }

        // ====================================================
        // 📤 ENVIAR ÚNICAMENTE LA IMAGEN
        // Sin caption ni reacciones.
        // ====================================================

        if (!juegosActivos(m.chat)) return
        await conn.sendMessage(
            m.chat,
            {
                image: imagen
            },
            {
                quoted: m
            }
        )

        if (seleccion) seleccion.confirmar()

    } catch {
        if (clave) vistos.delete(clave)

        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(bloqueo)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^pensar$/i

handler.help = [
    'pensar <pregunta>'
]

handler.tags = [
    'fun',
    'juego'
]

handler.group = true

export default handler
