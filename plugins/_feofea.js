
/**
 * ============================================================
 * WHATSAPP-BOT — FEALDAD ULTRA V2.2
 * Meme Edition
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

    if (GlobalFonts.registerFromPath(font, 'FealdadRoboto')) {
        FUENTE = 'FealdadRoboto'
    }

} catch (error) {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    cooldownAviso: 15000
}

// ============================================================
// 🎨 TEMAS PERSONALIZADOS
// ============================================================

const TEMAS = {

    feo: {
        titulo: 'TEST DE FEO',
        subtitulo: 'TOXIC MEME EDITION',
        principal: '#A3E635',
        secundario: '#FDE047',
        fondo: '#263B0C',
        oscuro: '#0D1208',

        colores: [
            '#65A30D',
            '#84CC16',
            '#A3E635',
            '#BEF264',
            '#FDE047'
        ]
    },

    fea: {
        titulo: 'TEST DE FEA',
        subtitulo: 'PINK MEME EDITION',
        principal: '#E879F9',
        secundario: '#F9A8D4',
        fondo: '#42174E',
        oscuro: '#160C1D',

        colores: [
            '#A855F7',
            '#D946EF',
            '#E879F9',
            '#F472B6',
            '#F9A8D4'
        ]
    }
}

// ============================================================
// 😂 FRASES Y CLASIFICACIONES
// ============================================================

const NIVELES = [

    {
        min: 95,
        rango: 'CAOS LEGENDARIO',

        frases: [
            '¡El filtro pidió vacaciones!',
            '¡Modo meme legendario desbloqueado!',
            'La cámara necesita reiniciarse.'
        ]
    },

    {
        min: 80,
        rango: 'MEME SUPREMO',

        frases: [
            'El filtro de Instagram se rindió.',
            '¡Demasiado poder para una selfie!',
            'La cámara activó el modo emergencia.'
        ]
    },

    {
        min: 65,
        rango: 'MODO HALLOWEEN',

        frases: [
            'Halloween llegó antes de tiempo.',
            'La cámara tiene problemas técnicos.',
            '¡Una selfie digna de convertirse en meme!'
        ]
    },

    {
        min: 50,
        rango: 'MEME PROFESIONAL',

        frases: [
            'Mitad selfie, mitad meme.',
            'La cámara está procesando el resultado.',
            'El filtro necesita una actualización.'
        ]
    },

    {
        min: 35,
        rango: 'MODO SOSPECHOSO',

        frases: [
            'El espejo está haciendo sus cálculos.',
            'La cámara todavía tiene algunas dudas.',
            'Modo meme en desarrollo.'
        ]
    },

    {
        min: 20,
        rango: 'MEME PRINCIPIANTE',

        frases: [
            'Todavía queda mucho por desbloquear.',
            'El filtro funciona perfectamente.',
            'La cámara aprobó el resultado.'
        ]
    },

    {
        min: 5,
        rango: 'MODO PREMIUM',

        frases: [
            '¡La cámara está de celebración!',
            'El filtro no tiene trabajo hoy.',
            'Modo selfie premium desbloqueado.'
        ]
    },

    {
        min: 0,
        rango: 'ERROR DEL SISTEMA',

        frases: [
            'Error 404: meme no encontrado.',
            '¡El sistema se quedó sin bromas!',
            'La cámara acaba de dar un aprobado.'
        ]
    }
]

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
// 🏅 OBTENER NIVEL
// ============================================================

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
        size > 14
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
// 😹 CARITA MEME VECTORIAL
// ============================================================

function dibujarCara(ctx, x, y, tema) {

    ctx.save()

    ctx.translate(x, y)

    const color = ctx.createLinearGradient(
        -60, -60,
        60, 60
    )

    color.addColorStop(
        0,
        tema.secundario
    )

    color.addColorStop(
        1,
        tema.principal
    )

    // Cara.

    ctx.beginPath()

    ctx.arc(
        0, 0,
        65,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = color

    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 30

    ctx.fill()

    ctx.shadowBlur = 0

    // Ojos.

    ctx.fillStyle = '#171717'

    ctx.beginPath()

    ctx.arc(
        -23, -16,
        9,
        0,
        Math.PI * 2
    )

    ctx.arc(
        23, -16,
        9,
        0,
        Math.PI * 2
    )

    ctx.fill()

    // Boca.

    rectangulo(
        ctx,
        -40, 8,
        80, 33,
        10
    )

    ctx.fillStyle = '#FFFFFF'

    ctx.fill()

    ctx.strokeStyle = '#171717'
    ctx.lineWidth = 4

    ctx.stroke()

    // Dientes.

    ctx.beginPath()

    ctx.moveTo(-40, 24)
    ctx.lineTo(40, 24)

    for (let i = -20; i <= 20; i += 20) {

        ctx.moveTo(i, 9)
        ctx.lineTo(i, 40)
    }

    ctx.lineWidth = 2

    ctx.stroke()

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje, command) {

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const tema =
        TEMAS[command] || TEMAS.feo

    const nivel = obtenerNivel(porcentaje)

    // ========================================================
    // FONDO DINÁMICO
    // ========================================================

    const fondo = ctx.createRadialGradient(
        500, 420, 0,
        500, 420, 850
    )

    fondo.addColorStop(
        0,
        tema.fondo
    )

    fondo.addColorStop(
        1,
        tema.oscuro
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // PARTÍCULAS DECORATIVAS
    // ========================================================

    for (let i = 0; i < 150; i++) {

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
            randomInt(1, 6),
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

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 4

    ctx.stroke()

    rectangulo(
        ctx,
        37, 37,
        W - 74,
        H - 74,
        28
    )

    ctx.strokeStyle = '#FFFFFF15'
    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    dibujarCara(
        ctx,
        500, 120,
        tema
    )

    texto(
        ctx,
        tema.titulo,
        500, 225,
        70,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 280,
        26,
        tema.secundario
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 345,
        38,
        '#FFFFFF',
        850
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500
    const cy = 565
    const radio = 155

    // Anillos decorativos.

    for (let i = 0; i < 3; i++) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio + 22 + i * 12,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle = '#FFFFFF12'
        ctx.lineWidth = 2

        ctx.stroke()
    }

    // Fondo circular.

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = tema.oscuro

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF18'
    ctx.lineWidth = 24

    ctx.stroke()

    // ========================================================
    // PROGRESO LUMINOSO
    // ========================================================

    if (porcentaje > 0) {

        const progreso = ctx.createLinearGradient(
            340, 400,
            660, 730
        )

        progreso.addColorStop(
            0,
            tema.principal
        )

        progreso.addColorStop(
            1,
            tema.secundario
        )

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio,
            -Math.PI / 2,
            -Math.PI / 2 +
                Math.PI * 2 * porcentaje / 100
        )

        ctx.strokeStyle = progreso
        ctx.lineWidth = 24
        ctx.lineCap = 'round'

        ctx.shadowColor = tema.principal
        ctx.shadowBlur = 30

        ctx.stroke()

        ctx.shadowBlur = 0
        ctx.lineCap = 'butt'
    }

    // ========================================================
    // PORCENTAJE PRINCIPAL
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        500, 550,
        105,
        '#FFFFFF',
        280
    )

    texto(
        ctx,
        'NIVEL DE MEME',
        500, 630,
        25,
        tema.secundario,
        280
    )

    // ========================================================
    // BARRA SEGMENTADA
    // ========================================================

    const total = 20

    const llenos = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        rectangulo(
            ctx,
            100 + i * 40,
            790,
            32,
            28,
            6
        )

        ctx.fillStyle =
            i < llenos
                ? tema.colores[Math.floor(i / 4)]
                : '#FFFFFF18'

        ctx.fill()
    }

    // ========================================================
    // CLASIFICACIÓN
    // ========================================================

    texto(
        ctx,
        nivel.rango,
        500, 875,
        36,
        tema.secundario
    )

    // ========================================================
    // FRASE PERSONALIZADA
    // ========================================================

    rectangulo(
        ctx,
        65, 920,
        870, 65,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF20'
    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nivel.frase,
        500, 952,
        28,
        '#FFFFFF',
        820
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • MEME EDITION',
        500, 1020,
        21,
        tema.secundario
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 1048,
        17,
        '#94A3B8'
    )

    return canvas.toBuffer('image/png')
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

        // Decodificar identidad.

        if (typeof conn.decodeJid === 'function') {

            who =
                await conn.decodeJid(who) || who
        }

        // ====================================================
        // 🔧 NORMALIZAR JID — PN Y LID
        // ====================================================

        who = String(who)
            .trim()
            .replace(/:\d+@/, '@')
            .replace(/@c\.us$/, '@s.whatsapp.net')

        if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(who)) {
            return
        }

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

        // Evitar números o identificadores LID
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
        // 🎲 PORCENTAJE ALEATORIO
        // ====================================================

        const porcentaje = randomInt(0, 101)

        const tipo = String(command).toLowerCase()

        // ====================================================
        // 🎨 GENERAR IMAGEN PERSONALIZADA
        // ====================================================

        const imagen = crearImagen(
            nombre,
            porcentaje,
            tipo
        )

        // ====================================================
        // 🔔 MENCIÓN REAL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        const emoji =
            tipo === 'fea'
                ? '🙈'
                : '😹'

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

        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(feo|fea)$/i

handler.help = [
    'feo',
    'fea',
    'feo @usuario',
    'fea @usuario'
]

handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
