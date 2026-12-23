
/**
 * WHATSAPP-BOT — NÚMERO MÁGICO V3.0
 * Golden Fortune Edition
 *
 * Solo imágenes cuando los juegos están activos.
 * Aviso de juegos desactivados cada 15 segundos por grupo.
 * Sin cooldown de juego.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const estado = globalThis.numeroMagicoV3 || (globalThis.numeroMagicoV3 = {
    usados: new Map(), procesando: new Set(), avisos: new Map(), vistos: new Map()
})
const { usados, procesando, avisos, vistos } = estado

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cooldownAviso: 15000,
    maxConcurrent: 3,
    maxGrupos: 1000
}

// ============================================================
// 🔤 FUENTE
// ============================================================

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'NumeroRoboto')) {

        FUENTE = 'NumeroRoboto'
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

    } catch {}
}

// ============================================================
// 🎲 GENERAR NÚMERO SIN REPETIR
// ============================================================

function generarNumero(chat) {

    let historial = usados.get(chat) || []

    const anterior =
        historial[historial.length - 1]

    let disponibles = Array.from(
        { length: 100 },
        (_, i) => i + 1
    ).filter(
        n => !historial.includes(n)
    )

    // Reiniciar después de completar los 100 números.

    if (!disponibles.length) {

        historial = []

        disponibles = Array.from(
            { length: 100 },
            (_, i) => i + 1
        ).filter(
            n => n !== anterior
        )
    }

    const numero =
        disponibles[
            randomInt(disponibles.length)
        ]

    return { numero, historial: [...historial, numero] }
}

function confirmarNumero(chat, historial) {

    usados.delete(chat)

    usados.set(chat, historial)

    // Limitar consumo de memoria.

    while (
        usados.size > CONFIG.maxGrupos
    ) {

        usados.delete(
            usados.keys().next().value
        )
    }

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
    color
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = 'center'

    ctx.textBaseline = 'middle'

    ctx.fillStyle = color

    ctx.fillText(
        String(contenido),
        x,
        y,
        720
    )
}

// ============================================================
// 🎨 GENERAR IMAGEN — GOLDEN FORTUNE EDITION
// ============================================================

function crearImagen(numero, turno) {

    const W = 800
    const H = 700

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    // ========================================================
    // FONDO NEGRO Y DORADO
    // ========================================================

    const fondo = ctx.createRadialGradient(
        400, 350, 0,
        400, 350, 550
    )

    fondo.addColorStop(
        0,
        '#392B12'
    )

    fondo.addColorStop(
        1,
        '#101010'
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // ✨ PARTÍCULAS DORADAS
    // ========================================================

    for (let i = 0; i < 42; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle = '#D4AF37'

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 3),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    ctx.strokeStyle = '#D4AF37'

    ctx.lineWidth = 3

    ctx.strokeRect(
        20, 20,
        W - 40,
        H - 40
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'NÚMERO MÁGICO',
        400, 80, 52,
        '#FFF1A8'
    )

    texto(
        ctx,
        'GOLDEN FORTUNE EDITION',
        400, 130, 23,
        '#D4AF37'
    )

    // ========================================================
    // CÍRCULO DECORATIVO
    // ========================================================

    ctx.beginPath()

    ctx.arc(
        400, 350,
        190,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = '#D4AF3730'

    ctx.lineWidth = 3

    ctx.stroke()

    // ========================================================
    // CÍRCULO PRINCIPAL
    // ========================================================

    ctx.beginPath()

    ctx.arc(
        400, 350,
        165,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#15120C'

    ctx.fill()

    ctx.strokeStyle = '#D4AF37'

    ctx.lineWidth = 6

    ctx.shadowColor = '#D4AF37'

    ctx.shadowBlur = 25

    ctx.stroke()

    ctx.shadowBlur = 0

    // ========================================================
    // DEGRADADO DORADO DEL NÚMERO
    // ========================================================

    const dorado = ctx.createLinearGradient(
        0, 250,
        0, 450
    )

    dorado.addColorStop(
        0,
        '#FFF1A8'
    )

    dorado.addColorStop(
        0.5,
        '#D4AF37'
    )

    dorado.addColorStop(
        1,
        '#A67C24'
    )

    // ========================================================
    // 🎲 NÚMERO GENERADO
    // ========================================================

    texto(
        ctx,
        numero,
        400, 340,
        numero === 100 ? 140 : 180,
        dorado
    )

    texto(
        ctx,
        'TU NÚMERO',
        400, 465, 24,
        '#D4AF37'
    )

    // ========================================================
    // 🍀 FRASE FINAL
    // ========================================================

    const frase = numero === 100 ? '¡La cima de la fortuna!' : numero === 1 ? '¡Todo empieza con uno!' : numero % 11 === 0 ? '¡Doble suerte!' : '¡Que la suerte te acompañe!'

    texto(
        ctx,
        frase,
        400, 580, 32,
        '#FFF1A8'
    )

    texto(
        ctx,
        `WHATSAPP-BOT • CICLO ${turno}/100`,
        400, 650, 19,
        '#A89568'
    )

    // Ornamentos y progreso del ciclo.
    ctx.strokeStyle = '#D4AF3760'
    ctx.lineWidth = 1
    ctx.strokeRect(30, 30, W - 60, H - 60)
    ctx.fillStyle = '#D4AF3730'
    ctx.fillRect(250, 615, 300, 4)
    ctx.fillStyle = '#D4AF37'
    ctx.fillRect(250, 615, 300 * turno / 100, 4)
    return canvas.toBuffer('image/png')
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    { conn } = {}
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    const prefijo = '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // No generar números ni imágenes.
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

    if (procesando.has(m.chat)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return
    }

    const id = m.key && m.key.id || m.id
    const clave = id ? `${m.chat}:${id}` : null
    const ahora = Date.now()
    for (const [k, t] of vistos) if (ahora - t > 120000) vistos.delete(k)
    if (clave && vistos.has(clave)) return
    if (clave) vistos.set(clave, ahora)
    while (vistos.size > 5000) vistos.delete(vistos.keys().next().value)
    procesando.add(m.chat)

    try {

        // ====================================================
        // 🎲 GENERAR NÚMERO ALEATORIO
        // ====================================================

        const { numero, historial } = generarNumero(m.chat)

        // ====================================================
        // 🎨 GENERAR IMAGEN PERSONALIZADA
        // ====================================================

        const imagen =
            crearImagen(numero, historial.length)

        // ====================================================
        // 📤 ENVIAR ÚNICAMENTE LA IMAGEN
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

        confirmarNumero(m.chat, historial)

    } catch {

        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(numero|número|num)$/i

handler.help = [
    'numero',
    'num'
]

handler.tags = [
    'fun',
    'juego'
]

handler.group = true

export default handler
