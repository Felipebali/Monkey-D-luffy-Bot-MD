
/**
 * ============================================================
 * WHATSAPP-BOT — RAINBOW ULTRA V2.2
 * Mention Edition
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

    if (GlobalFonts.registerFromPath(font, 'TroloRoboto')) {

        FUENTE = 'TroloRoboto'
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
// 🌈 COLORES
// ============================================================

const COLORES = [
    '#FF375F',
    '#FF9500',
    '#FFD60A',
    '#30D158',
    '#0A84FF',
    '#BF5AF2'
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
// 🌈 FRASES SEGÚN PORCENTAJE
// ============================================================

function obtenerFrase(porcentaje) {

    if (porcentaje === 100) {

        return '¡Arcoíris legendario!'
    }

    if (porcentaje >= 90) {

        return '¡Brillo nivel máximo!'
    }

    if (porcentaje >= 80) {

        return 'Modo diva activado'
    }

    if (porcentaje >= 65) {

        return 'Brillando con estilo'
    }

    if (porcentaje >= 50) {

        return 'Mitad del arcoíris'
    }

    if (porcentaje >= 35) {

        return 'Destellos de colores'
    }

    if (porcentaje >= 20) {

        return 'Un poquito de brillo'
    }

    if (porcentaje >= 5) {

        return 'Modo discreto'
    }

    return 'Arcoíris en mantenimiento'
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje) {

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

    fondo.addColorStop(
        0,
        '#100B24'
    )

    fondo.addColorStop(
        0.5,
        '#29143D'
    )

    fondo.addColorStop(
        1,
        '#10172D'
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // PARTÍCULAS DECORATIVAS
    // ========================================================

    for (let i = 0; i < 120; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            COLORES[
                randomInt(COLORES.length)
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
    // MARCO MULTICOLOR
    // ========================================================

    const arcoiris = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    COLORES.forEach((color, i) => {

        arcoiris.addColorStop(
            i / (COLORES.length - 1),
            color
        )
    })

    rectangulo(
        ctx,
        25, 25,
        950, 950,
        45
    )

    ctx.strokeStyle = arcoiris

    ctx.lineWidth = 5

    ctx.stroke()

    // ========================================================
    // BANDERA ARCOÍRIS
    // ========================================================

    ctx.save()

    rectangulo(
        ctx,
        420, 65,
        160, 95,
        12
    )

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

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'TEST DE TROLO',
        500, 220,
        65,
        '#FFFFFF'
    )

    texto(
        ctx,
        'RAINBOW EDITION',
        500, 280,
        28,
        '#D8B4FE'
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 340,
        42,
        '#FFFFFF',
        850
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500

    const cy = 540

    const radio = 150

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = '#FFFFFF20'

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

        ctx.strokeStyle = arcoiris

        ctx.lineWidth = 24

        ctx.lineCap = 'round'

        ctx.shadowColor = '#BF5AF2'

        ctx.shadowBlur = 25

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
        cx, cy,
        105,
        '#FFFFFF',
        280
    )

    texto(
        ctx,
        'NIVEL DE BRILLO',
        cx, cy + 65,
        23,
        '#D8B4FE',
        280
    )

    // ========================================================
    // BARRA DE PROGRESO
    // ========================================================

    const barras = 20

    const llenas = Math.round(
        porcentaje / 100 * barras
    )

    for (let i = 0; i < barras; i++) {

        const x = 100 + i * 40

        rectangulo(
            ctx,
            x, 745,
            32, 40,
            8
        )

        ctx.fillStyle =
            i < llenas

                ? COLORES[
                    Math.floor(i * 6 / barras)
                ]

                : '#FFFFFF18'

        ctx.fill()
    }

    // ========================================================
    // FRASE DEL RESULTADO
    // ========================================================

    rectangulo(
        ctx,
        75, 815,
        850, 80,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    texto(
        ctx,
        obtenerFrase(porcentaje),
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
        '#D8B4FE'
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 952,
        17,
        '#B8A8CC'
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
        // Evitar generar imágenes si se desactivaron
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
        // 🔔 MENCIÓN REAL — IGUAL QUE .FIEL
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

                caption: `🌈 ${mention}`,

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

handler.command = /^trolo$/i

handler.help = [
    'trolo',
    'trolo @usuario'
]

handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
