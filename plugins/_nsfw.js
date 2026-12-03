
/**
 * 📂 plugins/grupos-nsfw.js
 * ============================================================
 * WHATSAPP-BOT — NSFW CONTROL ULTRA V2
 * Neon Security Edition
 * ============================================================
 * Activación y desactivación con Canvas.
 * Exclusivo para owners.
 * Consulta de estado.
 * Exclusivamente en grupos.
 * Sin reacciones.
 * Sin mensajes citados.
 * Respaldo automático en texto.
 * ============================================================
 */

import { randomInt } from 'node:crypto'

const procesando = new Set()

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '11.0 ULTRA',
    width: 1000,
    height: 680
}

// ============================================================
// 🎨 COLORES SEGÚN EL ESTADO
// ============================================================

const TEMAS = {

    activado: {
        principal: '#36F5A0',
        secundario: '#10B981',
        fondo: '#08281D',
        titulo: 'ACTIVADO',
        descripcion: 'Función habilitada'
    },

    desactivado: {
        principal: '#FF5470',
        secundario: '#EF4444',
        fondo: '#300C18',
        titulo: 'DESACTIVADO',
        descripcion: 'Contenido restringido'
    }
}

// ============================================================
// 🗃️ OBTENER CONFIGURACIÓN DEL GRUPO
// ============================================================

function obtenerChat(chatId) {

    const db = global.db

    if (!db || !db.data) return null

    if (!db.data.chats) {

        db.data.chats = {}
    }

    if (!db.data.chats[chatId]) {

        db.data.chats[chatId] = {}
    }

    const chat = db.data.chats[chatId]

    if (typeof chat.nsfw !== 'boolean') {

        chat.nsfw = false
    }

    return chat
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
// 🔤 TEXTO CENTRADO Y ADAPTABLE
// ============================================================

function dibujarTexto(
    ctx,
    valor,
    x,
    y,
    size,
    color,
    maxWidth = 850
) {

    valor = String(valor)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.font = `bold ${size}px sans-serif`

    while (
        ctx.measureText(valor).width > maxWidth &&
        size > 12
    ) {

        size -= 2

        ctx.font = `bold ${size}px sans-serif`
    }

    ctx.fillStyle = color

    ctx.fillText(
        valor,
        x,
        y,
        maxWidth
    )
}

// ============================================================
// 🔞 DIBUJAR ICONO +18
// ============================================================

function dibujarIcono(ctx, x, y, tema) {

    ctx.save()

    // Círculo exterior.

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        102,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#080B13'

    ctx.fill()

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 7

    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 35

    ctx.stroke()

    ctx.shadowBlur = 0

    // Círculo interior.

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        87,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle =
        tema.principal + '45'

    ctx.lineWidth = 2

    ctx.stroke()

    // Texto central.

    dibujarTexto(
        ctx,
        '18+',
        x,
        y + 3,
        78,
        tema.principal,
        160
    )

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR IMAGEN DE ACTIVACIÓN O DESACTIVACIÓN
// ============================================================

async function crearImagen(estado, p) {

    const { createCanvas } = await import(
        '@napi-rs/canvas'
    )

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const tema = estado

        ? TEMAS.activado

        : TEMAS.desactivado

    // ========================================================
    // 🌌 FONDO DEGRADADO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#080B13')
    fondo.addColorStop(0.5, tema.fondo)
    fondo.addColorStop(1, '#080B13')

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // 💡 RESPLANDOR CENTRAL
    // ========================================================

    const brillo = ctx.createRadialGradient(
        W / 2, 240, 0,
        W / 2, 240, 450
    )

    brillo.addColorStop(
        0,
        tema.principal + '30'
    )

    brillo.addColorStop(
        1,
        tema.principal + '00'
    )

    ctx.fillStyle = brillo

    ctx.fillRect(
        0, 0,
        W, H
    )

    // ========================================================
    // 🕸️ CUADRÍCULA NEÓN
    // ========================================================

    ctx.strokeStyle =
        tema.principal + '0D'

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
            randomInt(10, 40) / 100

        ctx.fillStyle = tema.principal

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
    // 💎 MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        24, 24,
        W - 48,
        H - 48,
        28
    )

    ctx.strokeStyle = tema.principal

    ctx.lineWidth = 3

    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 20

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        40, 40,
        W - 80,
        H - 80,
        22
    )

    ctx.strokeStyle =
        tema.principal + '35'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // 📱 NOMBRE DEL BOT
    // ========================================================

    dibujarTexto(
        ctx,
        CONFIG.nombre,
        500, 75,
        30,
        '#FFFFFF'
    )

    // ========================================================
    // 🔞 ICONO PRINCIPAL
    // ========================================================

    dibujarIcono(
        ctx,
        500,
        237,
        tema
    )

    // ========================================================
    // 📛 TÍTULO
    // ========================================================

    dibujarTexto(
        ctx,
        'NSFW CONTROL',
        500, 380,
        42,
        '#CBD5E1'
    )

    // ========================================================
    // 🟢 / 🔴 ESTADO ACTUAL
    // ========================================================

    dibujarTexto(
        ctx,
        tema.titulo,
        500, 450,
        76,
        tema.principal
    )

    dibujarTexto(
        ctx,
        tema.descripcion,
        500, 508,
        28,
        '#E2E8F0'
    )

    // ========================================================
    // ⚙️ COMANDO DE CONFIGURACIÓN
    // ========================================================

    rectangulo(
        ctx,
        250, 545,
        500, 58,
        20
    )

    ctx.fillStyle =
        tema.principal + '15'

    ctx.fill()

    ctx.strokeStyle =
        tema.principal + '80'

    ctx.lineWidth = 2

    ctx.stroke()

    dibujarTexto(
        ctx,
        `${p}nsfw estado`,
        500, 574,
        25,
        tema.principal
    )

    // ========================================================
    // 📌 PIE DE IMAGEN
    // ========================================================

    dibujarTexto(
        ctx,
        'NEON SECURITY EDITION',
        500, 637,
        18,
        '#94A3B8'
    )

    return canvas.toBuffer(
        'image/png'
    )
}

// ============================================================
// 📋 CREAR MENSAJE DE CONFIRMACIÓN
// ============================================================

function crearMensaje(estado, p) {

    return `╭━━〔 🔞 *NSFW CONTROL* 〕━━╮
┃
┃ ⚙️ Estado: ${estado ? '🟢 Activado' : '🔴 Desactivado'}
┃
┃ ${estado
        ? '✅ La función ha sido habilitada.'
        : '🔒 La función ha sido deshabilitada.'}
┃
┃ 📊 ${p}nsfw estado
┃ └ Consultar estado.
┃
┃ 🔄 ${p}nsfw
┃ └ Cambiar configuración.
┃
┃ 👑 Control exclusivo de owners.
┃
╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Neon Security Edition`
}

// ============================================================
// 📊 CONSULTAR ESTADO
// ============================================================

function crearEstado(estado, p) {

    return `╭━━〔 🔞 *ESTADO NSFW* 〕━━╮
┃
┃ ⚙️ ${estado ? '🟢 Activado' : '🔴 Desactivado'}
┃
┃ 👑 Solo los owners pueden
┃ cambiar esta configuración.
┃
┃ 🔄 Comando: ${p}nsfw
┃
╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        isOwner,
        isROwner,
        usedPrefix,
        args = [],
        text = ''
    } = {}
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    const p = usedPrefix || '.'

    const opcion = String(
        text || args.join(' ') || ''
    ).trim().toLowerCase()

    const reply = text => conn.sendMessage(
        m.chat,
        { text }
    )

    // ========================================================
    // 🗃️ OBTENER CONFIGURACIÓN
    // ========================================================

    const chat = obtenerChat(m.chat)

    if (!chat) {

        return reply(
            '❌ La base de datos no está disponible.'
        )
    }

    // ========================================================
    // 📊 CONSULTAR ESTADO
    // Disponible para todos los integrantes.
    // ========================================================

    if (
        /^(estado|status|info)$/.test(opcion)
    ) {

        return reply(
            crearEstado(
                chat.nsfw === true,
                p
            )
        )
    }

    // ========================================================
    // 👑 PERMISOS EXCLUSIVOS
    // ========================================================

    const autorizado = Boolean(
        isOwner || isROwner
    )

    if (!autorizado) {

        return reply(
            '❌ *Solo los dueños del bot pueden activar o desactivar NSFW.*'
        )
    }

    // ========================================================
    // 📚 VALIDAR ARGUMENTOS
    // No utiliza on ni off.
    // ========================================================

    if (opcion) {

        return reply(
            `🔞 Usá *${p}nsfw* para cambiar el estado.\n\n` +
            `📊 Usá *${p}nsfw estado* para consultarlo.`
        )
    }

    // ========================================================
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (procesando.has(m.chat)) {

        return
    }

    procesando.add(m.chat)

    try {

        // ====================================================
        // 🔄 ALTERNAR ESTADO
        // ====================================================

        const nuevoEstado =
            chat.nsfw !== true

        chat.nsfw = nuevoEstado

        const mensaje = crearMensaje(
            nuevoEstado,
            p
        )

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        let image = null

        try {

            image = await crearImagen(
                nuevoEstado,
                p
            )

        } catch {

            // Si Canvas falla, continuar en texto.
        }

        // ====================================================
        // 📤 ENVIAR IMAGEN Y CONFIRMACIÓN JUNTAS
        // Sin citar y sin reacción.
        // ====================================================

        if (image) {

            try {

                await conn.sendMessage(
                    m.chat,
                    {
                        image,
                        caption: mensaje
                    }
                )

                return

            } catch {

                // Utilizar respaldo en texto.
            }
        }

        // ====================================================
        // 📋 RESPALDO EN TEXTO
        // ====================================================

        await reply(mensaje)

    } catch {

        try {

            await reply(
                `⚠️ No se pudo mostrar la confirmación.\n\n` +
                `📊 Consultá el estado con *${p}nsfw estado*.`
            )

        } catch {}

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'nsfw',
    '+18',
    'nsfw estado'
]

handler.tags = ['owner']

handler.command = /^(nsfw|\+18)$/i

handler.group = true

handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
