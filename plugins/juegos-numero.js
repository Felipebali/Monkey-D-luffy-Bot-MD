/**
 * WHATSAPP-BOT — NÚMERO MÁGICO V2
 * Lucky Edition
 *
 * Solo imágenes
 * Sin cooldown
 * Sin registros de consola
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const usados = new Map()
const procesando = new Set()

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
// GENERAR NÚMERO SIN REPETIR
// ============================================================

function generarNumero(chat) {

    let historial = usados.get(chat) || []

    const anterior = historial[historial.length - 1]

    let disponibles = Array.from(
        { length: 100 },
        (_, i) => i + 1
    ).filter(n => !historial.includes(n))

    // Reiniciar después de completar los 100 números.

    if (!disponibles.length) {

        historial = []

        disponibles = Array.from(
            { length: 100 },
            (_, i) => i + 1
        ).filter(n => n !== anterior)
    }

    const numero =
        disponibles[randomInt(disponibles.length)]

    historial.push(numero)

    usados.delete(chat)
    usados.set(chat, historial)

    // Limitar consumo de memoria.

    while (usados.size > 1000) {
        usados.delete(usados.keys().next().value)
    }

    return numero
}

// ============================================================
// TEXTO CENTRADO
// ============================================================

function texto(ctx, contenido, x, y, size, color) {

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = color

    ctx.fillText(String(contenido), x, y, 720)
}

// ============================================================
// GENERAR IMAGEN
// ============================================================

function crearImagen(numero) {

    const W = 800
    const H = 700

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // Fondo negro y dorado.

    const fondo = ctx.createRadialGradient(
        400, 350, 0,
        400, 350, 550
    )

    fondo.addColorStop(0, '#392B12')
    fondo.addColorStop(1, '#101010')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Partículas doradas.

    for (let i = 0; i < 80; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle = '#D4AF37'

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

    // Marco exterior.

    ctx.strokeStyle = '#D4AF37'
    ctx.lineWidth = 3

    ctx.strokeRect(
        20, 20,
        W - 40,
        H - 40
    )

    // Encabezado.

    texto(
        ctx,
        'NÚMERO MÁGICO',
        400, 80, 52,
        '#FFF1A8'
    )

    texto(
        ctx,
        'LUCKY EDITION',
        400, 130, 23,
        '#D4AF37'
    )

    // Círculo decorativo.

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

    // Círculo principal.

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

    // Degradado del número.

    const dorado = ctx.createLinearGradient(
        0, 250,
        0, 450
    )

    dorado.addColorStop(0, '#FFF1A8')
    dorado.addColorStop(0.5, '#D4AF37')
    dorado.addColorStop(1, '#A67C24')

    // Número generado.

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

    // Frase final.

    texto(
        ctx,
        '¡Que la suerte te acompañe!',
        400, 580, 32,
        '#FFF1A8'
    )

    texto(
        ctx,
        'WHATSAPP-BOT • 1 — 100',
        400, 650, 19,
        '#A89568'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn }) => {

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const db = global.db

    if (!db || !db.data || !db.data.chats) {
        return
    }

    const chat = db.data.chats[m.chat] || {}

    // Juegos desactivados: silencio total.

    if (!chat.games) return

    // Evitar ejecuciones simultáneas.

    if (procesando.has(m.chat)) return
    if (procesando.size >= 3) return

    procesando.add(m.chat)

    try {

        const numero = generarNumero(m.chat)

        const imagen = crearImagen(numero)

        // Enviar únicamente la imagen.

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

        procesando.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.command = /^(numero|número|num)$/i

handler.help = ['numero', 'num']
handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.rowner = false
handler.botAdmin = false

export default handler
