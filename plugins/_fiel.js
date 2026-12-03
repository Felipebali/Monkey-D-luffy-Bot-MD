
/**
 * ============================================================
 * WHATSAPP-BOT — FIDELIDAD ULTRA V2.2
 * Emerald Love Edition
 * ============================================================
 *
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Sin cooldown de juego.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 *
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

    if (GlobalFonts.registerFromPath(font, 'FielRoboto')) {

        FUENTE = 'FielRoboto'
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

const COLORES = [
    '#059669',
    '#10B981',
    '#34D399',
    '#4ADE80',
    '#86EFAC',
    '#FDE68A'
]

// ============================================================
// 💚 CLASIFICACIONES Y FRASES
// ============================================================

const NIVELES = [

    {
        min: 95,
        rango: 'FIDELIDAD LEGENDARIA',

        frases: [
            '¡Cupido desbloqueó un logro legendario!',
            'Corazón de esmeralda, edición limitada.',
            '¡Nivel legendario desbloqueado!'
        ]
    },

    {
        min: 80,
        rango: 'NIVEL DIAMANTE',

        frases: [
            'Cupido está orgulloso de este resultado.',
            '¡El corazón brilla como un diamante!',
            'Modo romántico premium activado.'
        ]
    },

    {
        min: 65,
        rango: 'CORAZÓN ESMERALDA',

        frases: [
            'El corazón tiene buena energía.',
            '¡Cupido repartiendo corazones!',
            'Una buena dosis de magia romántica.'
        ]
    },

    {
        min: 50,
        rango: 'NIVEL EQUILIBRADO',

        frases: [
            'El corazón está encontrando su equilibrio.',
            'Mitad misterio, mitad romanticismo.',
            'Cupido sigue haciendo sus cálculos.'
        ]
    },

    {
        min: 35,
        rango: 'MODO MISTERIOSO',

        frases: [
            'El corazón guarda algunos secretos.',
            'Cupido necesita más información.',
            'Resultado misterioso desbloqueado.'
        ]
    },

    {
        min: 20,
        rango: 'CUPIDO CONFUNDIDO',

        frases: [
            'Cupido perdió el manual de instrucciones.',
            'El corazón está recalculando la ruta.',
            'Sistema romántico en actualización.'
        ]
    },

    {
        min: 5,
        rango: 'CORAZÓN EN PAUSA',

        frases: [
            'Cupido se fue a tomar unos mates.',
            'Modo romántico temporalmente suspendido.',
            'El corazón necesita una recarga.'
        ]
    },

    {
        min: 0,
        rango: 'CUPIDO DE VACACIONES',

        frases: [
            'Cupido acaba de presentar su renuncia.',
            'Error 404: magia romántica no encontrada.',
            'Cupido necesita una actualización.'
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
// 💚 CORAZÓN VECTORIAL
// ============================================================

function corazon(
    ctx,
    x,
    y,
    size,
    color,
    brillo = false
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    ctx.beginPath()

    ctx.moveTo(0, 40)

    ctx.bezierCurveTo(
        -90, -10,
        -45, -75,
        0, -30
    )

    ctx.bezierCurveTo(
        45, -75,
        90, -10,
        0, 40
    )

    ctx.closePath()

    ctx.fillStyle = color

    if (brillo) {

        ctx.shadowColor = '#34D399'

        ctx.shadowBlur = 25
    }

    ctx.fill()

    ctx.restore()
}

// ============================================================
// ✨ ESTRELLAS DECORATIVAS
// ============================================================

function estrella(ctx, x, y, size, color) {

    ctx.beginPath()

    ctx.moveTo(
        x,
        y - size
    )

    ctx.lineTo(
        x + size * 0.25,
        y - size * 0.25
    )

    ctx.lineTo(
        x + size,
        y
    )

    ctx.lineTo(
        x + size * 0.25,
        y + size * 0.25
    )

    ctx.lineTo(
        x,
        y + size
    )

    ctx.lineTo(
        x - size * 0.25,
        y + size * 0.25
    )

    ctx.lineTo(
        x - size,
        y
    )

    ctx.lineTo(
        x - size * 0.25,
        y - size * 0.25
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const nivel = obtenerNivel(porcentaje)

    // ========================================================
    // FONDO ESMERALDA
    // ========================================================

    const fondo = ctx.createRadialGradient(
        500, 420, 0,
        500, 420, 850
    )

    fondo.addColorStop(0, '#174D36')

    fondo.addColorStop(0.5, '#0B291D')

    fondo.addColorStop(1, '#061510')

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // PARTÍCULAS LUMINOSAS
    // ========================================================

    for (let i = 0; i < 150; i++) {

        ctx.globalAlpha =
            randomInt(10, 50) / 100

        ctx.fillStyle =
            COLORES[
                randomInt(COLORES.length)
            ]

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

    ctx.globalAlpha = 1

    // ========================================================
    // ESTRELLAS DORADAS
    // ========================================================

    for (let i = 0; i < 20; i++) {

        ctx.globalAlpha = 0.3

        estrella(
            ctx,
            randomInt(40, W - 40),
            randomInt(40, H - 40),
            randomInt(4, 12),
            '#FDE68A'
        )
    }

    ctx.globalAlpha = 1

    // ========================================================
    // CORAZONES DE FONDO
    // ========================================================

    for (let i = 0; i < 18; i++) {

        ctx.globalAlpha = 0.08

        corazon(
            ctx,
            randomInt(40, W - 40),
            randomInt(40, H - 40),
            randomInt(20, 65),
            '#34D399'
        )
    }

    ctx.globalAlpha = 1

    // ========================================================
    // MARCO PREMIUM
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = '#34D399'

    ctx.lineWidth = 4

    ctx.stroke()

    rectangulo(
        ctx,
        37, 37,
        W - 74,
        H - 74,
        30
    )

    ctx.strokeStyle = '#FDE68A35'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    const verde = ctx.createLinearGradient(
        400, 40,
        600, 150
    )

    verde.addColorStop(0, '#00D68F')

    verde.addColorStop(0.6, '#4ADE80')

    verde.addColorStop(1, '#FDE68A')

    corazon(
        ctx,
        500, 110,
        120,
        verde,
        true
    )

    texto(
        ctx,
        'FIDELIDAD ULTRA',
        500, 210,
        65,
        '#FFFFFF'
    )

    texto(
        ctx,
        'EMERALD LOVE EDITION',
        500, 260,
        25,
        '#86EFAC'
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 325,
        38,
        '#FFFFFF',
        850
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500

    const cy = 560

    const radio = 165

    // Anillos exteriores.

    for (let i = 0; i < 3; i++) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio + 25 + i * 12,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle = '#34D39925'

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

    ctx.fillStyle = '#061510'

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF18'

    ctx.lineWidth = 24

    ctx.stroke()

    // ========================================================
    // PROGRESO LUMINOSO
    // ========================================================

    if (porcentaje > 0) {

        const progreso = ctx.createLinearGradient(
            330, 400,
            670, 730
        )

        progreso.addColorStop(0, '#00D68F')

        progreso.addColorStop(0.5, '#4ADE80')

        progreso.addColorStop(1, '#FDE68A')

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

        ctx.shadowColor = '#34D399'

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
        500, 540,
        110,
        '#FFFFFF',
        300
    )

    texto(
        ctx,
        'NIVEL DE FIDELIDAD',
        500, 625,
        23,
        '#86EFAC',
        280
    )

    // ========================================================
    // BARRA DE CORAZONES
    // ========================================================

    const total = 10

    const llenos = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        corazon(
            ctx,
            122 + i * 84,
            805,
            52,

            i < llenos

                ? COLORES[
                    Math.min(
                        COLORES.length - 1,
                        Math.floor(
                            i * COLORES.length / total
                        )
                    )
                ]

                : '#FFFFFF18',

            i < llenos
        )
    }

    // ========================================================
    // CLASIFICACIÓN
    // ========================================================

    texto(
        ctx,
        nivel.rango,
        500, 880,
        36,
        '#FDE68A'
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

    ctx.fillStyle = '#FFFFFF10'

    ctx.fill()

    ctx.strokeStyle = '#34D39935'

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
        'WHATSAPP-BOT • LOVE EDITION',
        500, 1020,
        21,
        '#86EFAC'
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
    { conn, usedPrefix }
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
        // 🎲 PORCENTAJE ALEATORIO ENTRE 0 Y 100
        // ====================================================

        const porcentaje = randomInt(0, 101)

        // ====================================================
        // 🎨 GENERAR IMAGEN PERSONALIZADA
        // ====================================================

        const imagen = crearImagen(
            nombre,
            porcentaje
        )

        // ====================================================
        // 🔔 MENCIÓN REAL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN EN UN ÚNICO MENSAJE
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `💚 ${mention}`,

                mentions: [who]
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(fiel|fidelidad|testfiel)$/i

handler.help = [
    'fiel',
    'fiel @usuario',
    'fidelidad',
    'testfiel'
]

handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
