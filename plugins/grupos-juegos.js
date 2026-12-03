
/**
 * plugins/grupos-juegos.js
 * ============================================================
 * WHATSAPP-BOT — GAME CONTROL ULTRA V2.1
 * Neon Canvas Edition
 * ============================================================
 * Imágenes de activación y desactivación.
 * Sincronización games / juegos.
 * Consulta de estado.
 * Protección de permisos.
 * Exclusivamente en grupos.
 * ============================================================
 */

import {
    createCanvas,
    GlobalFonts
} from '@napi-rs/canvas'

import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)
const procesando = new Set()

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'GameControlRoboto')) {
        FUENTE = 'GameControlRoboto'
    }

} catch {}

// ============================================================
// 🎮 COMPROBAR ESTADO REAL
// ============================================================

function juegosActivos(chat) {

    return Boolean(
        chat &&
        chat.games &&
        chat.juegos !== false
    )
}

// ============================================================
// 🔲 RECTÁNGULO REDONDEADO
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

// ============================================================
// 🔤 TEXTO ADAPTABLE
// ============================================================

function texto(
    ctx,
    valor,
    x,
    y,
    size,
    color,
    ancho = 860
) {

    valor = String(valor)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `bold ${size}px ${FUENTE}`

    while (
        ctx.measureText(valor).width > ancho &&
        size > 14
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(valor, x, y, ancho)
}

// ============================================================
// 🎮 MANDO DE VIDEOJUEGOS VECTORIAL
// No necesita imágenes externas.
// ============================================================

function dibujarMando(ctx, color) {

    ctx.save()

    ctx.translate(500, 220)

    // Cuerpo del mando.

    ctx.beginPath()

    ctx.moveTo(-68, -43)

    ctx.bezierCurveTo(
        -112, -55,
        -142, 58,
        -108, 70
    )

    ctx.bezierCurveTo(
        -88, 78,
        -65, 43,
        -48, 43
    )

    ctx.lineTo(48, 43)

    ctx.bezierCurveTo(
        65, 43,
        88, 78,
        108, 70
    )

    ctx.bezierCurveTo(
        142, 58,
        112, -55,
        68, -43
    )

    ctx.closePath()

    ctx.fillStyle = '#101C29'
    ctx.fill()

    // Borde neón.

    ctx.strokeStyle = color
    ctx.lineWidth = 5
    ctx.shadowColor = color
    ctx.shadowBlur = 22

    ctx.stroke()

    ctx.shadowBlur = 0

    // Cruceta.

    ctx.fillStyle = color

    ctx.fillRect(-82, -14, 46, 12)
    ctx.fillRect(-65, -31, 12, 46)

    // Botones.

    for (const [x, y] of [
        [64, -25],
        [84, -5],
        [64, 15],
        [44, -5]
    ]) {

        ctx.beginPath()

        ctx.arc(
            x,
            y,
            7,
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    // Botones centrales.

    ctx.fillRect(-16, 15, 12, 5)
    ctx.fillRect(4, 15, 12, 5)

    ctx.restore()
}

// ============================================================
// 🎨 CREAR IMAGEN DEL ESTADO
// ============================================================

function crearImagen(activado, prefijo) {

    const W = 1000
    const H = 680

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // Colores según el estado.

    const color = activado
        ? '#36F5A0'
        : '#FF5470'

    const oscuro = activado
        ? '#073527'
        : '#3B111D'

    // ========================================================
    // 🎨 FONDO DEGRADADO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#060A13')
    fondo.addColorStop(0.5, oscuro)
    fondo.addColorStop(1, '#060A13')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // Resplandor central.

    const brillo = ctx.createRadialGradient(
        500, 225, 0,
        500, 225, 410
    )

    brillo.addColorStop(0, color + '35')
    brillo.addColorStop(1, color + '00')

    ctx.fillStyle = brillo

    ctx.fillRect(0, 0, W, H)

    // ========================================================
    // 🌐 CUADRÍCULA GAMER
    // ========================================================

    ctx.strokeStyle = color + '0E'
    ctx.lineWidth = 1

    for (let x = 0; x < W; x += 40) {

        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, H)
        ctx.stroke()
    }

    for (let y = 0; y < H; y += 40) {

        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(W, y)
        ctx.stroke()
    }

    // ========================================================
    // ✨ PARTÍCULAS ALEATORIAS
    // ========================================================

    for (let i = 0; i < 90; i++) {

        ctx.globalAlpha =
            randomInt(10, 36) / 100

        ctx.fillStyle = color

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
    // 💎 MARCO NEÓN
    // ========================================================

    rectangulo(
        ctx,
        22, 22,
        W - 44,
        H - 44,
        32
    )

    ctx.strokeStyle = color
    ctx.lineWidth = 3

    ctx.shadowColor = color
    ctx.shadowBlur = 16

    ctx.stroke()

    ctx.shadowBlur = 0

    // ========================================================
    // 📱 ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT',
        500, 69,
        31,
        '#E2E8F0'
    )

    texto(
        ctx,
        'GAME CONTROL ULTRA',
        500, 109,
        22,
        color
    )

    // ========================================================
    // 🎮 MANDO PRINCIPAL
    // ========================================================

    dibujarMando(ctx, color)

    // ========================================================
    // 🟢🔴 ESTADO PRINCIPAL
    // ========================================================

    texto(
        ctx,
        'MINIJUEGOS',
        500, 337,
        43,
        '#FFFFFF'
    )

    texto(
        ctx,
        activado
            ? 'ACTIVADOS'
            : 'DESACTIVADOS',
        500, 405,
        74,
        color
    )

    texto(
        ctx,
        activado
            ? 'Que comience la diversión'
            : 'La diversión queda en pausa',
        500, 465,
        27,
        '#E2E8F0'
    )

    // ========================================================
    // 📚 COMANDO RECOMENDADO
    // ========================================================

    rectangulo(
        ctx,
        155, 510,
        690, 78,
        24
    )

    ctx.fillStyle = color + '18'

    ctx.fill()

    ctx.strokeStyle = color + '90'
    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        activado
            ? `ABRÍ EL MENÚ: ${prefijo}menuj`
            : `VOLVÉ A ACTIVAR: ${prefijo}juegos`,
        500, 549,
        31,
        '#FFFFFF',
        640
    )

    // ========================================================
    // 📌 PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • GAMING EDITION',
        500, 626,
        19,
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
        isAdmin,
        isOwner,
        isROwner,
        args,
        usedPrefix
    } = {}
) => {

    // Exclusivamente grupos.

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const p = usedPrefix || '.'

    const opcion = String(
        (args && args[0]) || ''
    ).trim().toLowerCase()

    const autorizado = Boolean(
        isAdmin || isOwner || isROwner
    )

    try {

        // ====================================================
        // 📂 COMPROBAR BASE DE DATOS
        // ====================================================

        const db = global.db

        if (!db || !db.data) {

            return await conn.sendMessage(
                m.chat,
                {
                    text: '⚠️ La base de datos no está disponible.'
                }
            )
        }

        const actual =
            db.data.chats &&
            db.data.chats[m.chat]

        // ====================================================
        // 📊 CONSULTAR ESTADO
        // Disponible para todos.
        // No modifica la configuración.
        // ====================================================

        if (/^(estado|status|info)$/.test(opcion)) {

            const activo = juegosActivos(actual)

            const text = `🎮 *ESTADO DE LOS MINIJUEGOS*

${activo
    ? '🟢 Activados'
    : '🔴 Desactivados'}

${activo
    ? `📚 Menú: *${p}menuj*`
    : `💡 Un administrador puede activarlos con *${p}juegos*`}`

            return await conn.sendMessage(
                m.chat,
                { text },
                { quoted: m }
            )
        }

        // ====================================================
        // 🔐 VERIFICAR PERMISOS
        // ====================================================

        if (!autorizado) {

            return await conn.sendMessage(
                m.chat,
                {
                    text: `🔒 *ACCESO DENEGADO*

Solo administradores y owners pueden cambiar el estado.

📊 Consultá *${p}juegos estado*`
                }
            )
        }

        // ====================================================
        // 📚 ARGUMENTOS INCORRECTOS
        // ====================================================

        if (opcion) {

            return await conn.sendMessage(
                m.chat,
                {
                    text: `🎮 *CONTROL DE MINIJUEGOS*

⚙️ *${p}juegos* — Activar/desactivar.
📊 *${p}juegos estado* — Consultar estado.
📚 *${p}menuj* — Menú de juegos.`
                },
                { quoted: m }
            )
        }

        // ====================================================
        // 🛡️ PROTEGER EJECUCIONES SIMULTÁNEAS
        // ====================================================

        if (procesando.has(m.chat)) return

        procesando.add(m.chat)

        try {

            // =================================================
            // 📂 INICIALIZAR CONFIGURACIÓN
            // =================================================

            if (!db.data.chats) {
                db.data.chats = {}
            }

            if (!db.data.chats[m.chat]) {
                db.data.chats[m.chat] = {}
            }

            const chat = db.data.chats[m.chat]

            // =================================================
            // 🎮 ALTERNAR ESTADO
            // =================================================

            const nuevoEstado =
                !juegosActivos(chat)

            // Sincronización con todos los juegos.

            chat.games = nuevoEstado
            chat.juegos = nuevoEstado

            // =================================================
            // 📝 TEXTO DE LA IMAGEN
            // =================================================

            const caption = nuevoEstado

                ? `🟢 *¡MINIJUEGOS ACTIVADOS!*

🎉 ¡Que comience la diversión!
📚 Usá *${p}menuj* para ver los juegos.`

                : `🔴 *MINIJUEGOS DESACTIVADOS*

🌙 La diversión queda en pausa.
💡 Un administrador puede reactivarlos con *${p}juegos*.`

            // =================================================
            // 🎨 GENERAR Y ENVIAR IMAGEN
            // Sin citar el comando.
            // =================================================

            try {

                const image = crearImagen(
                    nuevoEstado,
                    p
                )

                await conn.sendMessage(
                    m.chat,
                    {
                        image,
                        caption
                    }
                )

            } catch {

                // Si falla Canvas o el envío de imagen,
                // conservar el estado y avisar mediante texto.

                await conn.sendMessage(
                    m.chat,
                    {
                        text: caption
                    }
                )
            }

        } finally {

            procesando.delete(m.chat)
        }

    } catch {

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text: `⚠️ No se pudo completar la operación.
Consultá *${p}juegos estado* antes de volver a intentar.`
                }
            )

        } catch {}
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^juegos$/i

handler.help = [
    'juegos',
    'juegos estado'
]

handler.tags = ['group']

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
