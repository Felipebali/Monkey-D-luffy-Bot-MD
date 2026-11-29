/**
 * 📂 plugins/emojimix.js
 * 🤖 whatsapp-bot — EMOJI MIX LOCAL
 *
 * 🧩 Combinación gráfica de emojis
 * 🌐 Sin API
 * 🔑 Sin claves
 * 👥 Solo grupos
 * ♾️ Sin cooldown
 * 🔇 Sin spam
 */

import { createCanvas } from '@napi-rs/canvas'
import sharp from 'sharp'
import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    size: 512,
    maxConcurrent: 2,
    maxSticker: 100 * 1024
}

const processing = new Set()

const ESTILOS = [
    'fusion',
    'doble',
    'burbuja',
    'corazon',
    'explosion'
]

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function react(conn, m, emoji) {
    try {
        await conn.sendMessage(m.chat, {
            react: {
                text: emoji,
                key: m.key
            }
        })
    } catch {}
}

// ============================================================
// 📋 MENÚ
// ============================================================

function menu(prefix) {
    return `
╭━━━〔 🧩 EMOJI MIX 〕━━━⬣
┃
┃ 🎨 Combina dos emojis
┃ ⚡ Generación local
┃ 🌐 Sin API externa
┃
┣━━━〔 EJEMPLOS 〕━━━⬣
┃
┃ ${prefix}emojimix 👻+👀
┃ ${prefix}emojimix 😂+😭
┃ ${prefix}emojimix 😈+💀
┃ ${prefix}emojimix 😍+🔥
┃
┣━━━〔 ESTILOS 〕━━━⬣
┃
┃ 🧩 fusion
┃ 👥 doble
┃ 🫧 burbuja
┃ ❤️ corazon
┃ 💥 explosion
┃ 🎲 random
┃
┣━━━〔 PERSONALIZAR 〕━━━⬣
┃
┃ ${prefix}emojimix fusion | 😂+😭
┃ ${prefix}emojimix corazon | 😍+🔥
┃ ${prefix}emojimix random | 😈+💀
┃
┃ ♾️ Sin cooldown
┃ 📌 También citando mensajes
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣
`.trim()
}

// ============================================================
// 🔍 EXTRAER EMOJIS
// ============================================================

function obtenerEmojis(texto) {

    const segmenter = new Intl.Segmenter('es', {
        granularity: 'grapheme'
    })

    const partes = Array.from(
        segmenter.segment(texto),
        item => item.segment
    )

    const emojis = partes.filter(parte =>
        /\p{Extended_Pictographic}/u.test(parte) ||
        /\p{Regional_Indicator}/u.test(parte) ||
        /\u20E3/u.test(parte)
    )

    if (emojis.length !== 2) {
        throw new Error('INVALID_EMOJIS')
    }

    return emojis
}

// ============================================================
// 🎨 PROCESAR ESTILO
// ============================================================

function obtenerOpciones(input) {

    let texto = String(input || '').trim()

    let estilo = ESTILOS[
        randomInt(ESTILOS.length)
    ]

    const separador = texto.indexOf('|')

    if (separador !== -1) {

        const opcion = texto
            .slice(0, separador)
            .trim()
            .toLowerCase()

        if (ESTILOS.includes(opcion)) {

            estilo = opcion

            texto = texto
                .slice(separador + 1)
                .trim()

        } else if (opcion === 'random') {

            texto = texto
                .slice(separador + 1)
                .trim()
        }
    }

    return {
        emojis: obtenerEmojis(texto),
        estilo
    }
}

// ============================================================
// 😀 DIBUJAR EMOJI
// ============================================================

function dibujarEmoji(
    ctx,
    emoji,
    x,
    y,
    size,
    rotacion = 0
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.rotate(
        rotacion * Math.PI / 180
    )

    ctx.font =
        `${size}px "Noto Color Emoji", ` +
        `"Apple Color Emoji", ` +
        `"Segoe UI Emoji", sans-serif`

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.fillStyle = '#FFFFFF'

    ctx.fillText(emoji, 0, 0)

    ctx.restore()
}

// ============================================================
// ✨ PARTÍCULAS DECORATIVAS
// ============================================================

function particulas(ctx, color) {

    ctx.save()

    ctx.fillStyle = color

    for (let i = 0; i < 12; i++) {

        const angulo =
            (Math.PI * 2 / 12) * i

        const radio = 215

        const x =
            256 + Math.cos(angulo) * radio

        const y =
            256 + Math.sin(angulo) * radio

        ctx.beginPath()

        ctx.arc(
            x,
            y,
            randomInt(4, 11),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.restore()
}

// ============================================================
// 🧩 ESTILO FUSIÓN
// ============================================================

function fusion(ctx, emoji1, emoji2) {

    dibujarEmoji(
        ctx,
        emoji1,
        240,
        235,
        350,
        -10
    )

    dibujarEmoji(
        ctx,
        emoji2,
        340,
        330,
        215,
        15
    )
}

// ============================================================
// 👥 ESTILO DOBLE
// ============================================================

function doble(ctx, emoji1, emoji2) {

    dibujarEmoji(
        ctx,
        emoji1,
        165,
        250,
        270,
        -15
    )

    dibujarEmoji(
        ctx,
        emoji2,
        345,
        250,
        270,
        15
    )

    dibujarEmoji(
        ctx,
        '✨',
        256,
        410,
        85
    )
}

// ============================================================
// 🫧 ESTILO BURBUJA
// ============================================================

function burbuja(ctx, emoji1, emoji2) {

    const gradient =
        ctx.createRadialGradient(
            200, 170, 20,
            256, 256, 230
        )

    gradient.addColorStop(
        0,
        '#FFFFFF'
    )

    gradient.addColorStop(
        0.5,
        '#B5E7FF'
    )

    gradient.addColorStop(
        1,
        '#6A72FF'
    )

    ctx.beginPath()

    ctx.arc(
        256,
        256,
        225,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = gradient
    ctx.fill()

    dibujarEmoji(
        ctx,
        emoji1,
        205,
        215,
        260,
        -12
    )

    dibujarEmoji(
        ctx,
        emoji2,
        325,
        325,
        210,
        12
    )
}

// ============================================================
// ❤️ ESTILO CORAZÓN
// ============================================================

function corazon(ctx, emoji1, emoji2) {

    dibujarEmoji(
        ctx,
        '❤️',
        256,
        265,
        440
    )

    dibujarEmoji(
        ctx,
        emoji1,
        170,
        220,
        235,
        -15
    )

    dibujarEmoji(
        ctx,
        emoji2,
        340,
        220,
        235,
        15
    )

    dibujarEmoji(
        ctx,
        '💕',
        256,
        365,
        110
    )
}

// ============================================================
// 💥 ESTILO EXPLOSIÓN
// ============================================================

function explosion(ctx, emoji1, emoji2) {

    ctx.save()

    ctx.beginPath()

    for (let i = 0; i < 32; i++) {

        const angulo =
            (Math.PI * 2 / 32) * i

        const radio =
            i % 2 === 0 ? 245 : 180

        const x =
            256 + Math.cos(angulo) * radio

        const y =
            256 + Math.sin(angulo) * radio

        if (i === 0) {
            ctx.moveTo(x, y)
        } else {
            ctx.lineTo(x, y)
        }
    }

    ctx.closePath()

    const gradient =
        ctx.createLinearGradient(
            0, 0, 512, 512
        )

    gradient.addColorStop(
        0,
        '#FFFF00'
    )

    gradient.addColorStop(
        0.5,
        '#FF9500'
    )

    gradient.addColorStop(
        1,
        '#FF3030'
    )

    ctx.fillStyle = gradient
    ctx.fill()

    ctx.restore()

    dibujarEmoji(
        ctx,
        emoji1,
        185,
        215,
        270,
        -15
    )

    dibujarEmoji(
        ctx,
        emoji2,
        330,
        315,
        245,
        15
    )

    particulas(
        ctx,
        '#FFD700'
    )
}

// ============================================================
// 🏷️ METADATOS
// ============================================================

function crearExif(emojis) {

    const metadata = {
        'sticker-pack-id':
            'whatsapp-bot-emojimix',

        'sticker-pack-name':
            String(
                global.packname ||
                'WhatsApp-Bot'
            ).slice(0, 100),

        'sticker-pack-publisher':
            String(
                global.author ||
                'Anónimo🐼'
            ).slice(0, 100),

        emojis
    }

    const json = Buffer.from(
        JSON.stringify(metadata),
        'utf8'
    )

    const exif = Buffer.from([
        0x49, 0x49, 0x2A, 0x00,
        0x08, 0x00, 0x00, 0x00,
        0x01, 0x00, 0x41, 0x57,
        0x07, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x16, 0x00,
        0x00, 0x00
    ])

    exif.writeUInt32LE(
        json.length,
        14
    )

    return Buffer.concat([
        exif,
        json
    ])
}

// ============================================================
// 📦 CHUNKS WEBP
// ============================================================

function chunk(tipo, contenido) {

    const header = Buffer.alloc(8)

    header.write(
        tipo,
        0,
        4,
        'ascii'
    )

    header.writeUInt32LE(
        contenido.length,
        4
    )

    return Buffer.concat([
        header,
        contenido,
        contenido.length % 2
            ? Buffer.alloc(1)
            : Buffer.alloc(0)
    ])
}

// ============================================================
// 🏷️ INSERTAR METADATOS
// ============================================================

function agregarExif(buffer, emojis) {

    if (
        buffer.toString('ascii', 0, 4) !== 'RIFF' ||
        buffer.toString('ascii', 8, 12) !== 'WEBP'
    ) {
        throw new Error('INVALID_WEBP')
    }

    const partes = []

    let offset = 12
    let tieneVP8X = false

    while (offset + 8 <= buffer.length) {

        const tipo = buffer.toString(
            'ascii',
            offset,
            offset + 4
        )

        const size =
            buffer.readUInt32LE(offset + 4)

        const end =
            offset + 8 + size + size % 2

        if (end > buffer.length) {
            throw new Error('INVALID_WEBP')
        }

        if (tipo === 'VP8X') {

            const contenido = Buffer.from(
                buffer.subarray(
                    offset + 8,
                    offset + 8 + size
                )
            )

            if (contenido.length !== 10) {
                throw new Error('INVALID_WEBP')
            }

            contenido[0] |= 0x08

            partes.push(
                chunk('VP8X', contenido)
            )

            tieneVP8X = true

        } else if (tipo !== 'EXIF') {

            partes.push(
                buffer.subarray(offset, end)
            )
        }

        offset = end
    }

    if (!tieneVP8X) {

        const vp8x = Buffer.alloc(10)

        vp8x[0] = 0x18

        vp8x.writeUIntLE(
            CONFIG.size - 1,
            4,
            3
        )

        vp8x.writeUIntLE(
            CONFIG.size - 1,
            7,
            3
        )

        partes.unshift(
            chunk('VP8X', vp8x)
        )
    }

    partes.push(
        chunk('EXIF', crearExif(emojis))
    )

    const contenido = Buffer.concat([
        Buffer.from('WEBP'),
        ...partes
    ])

    const header = Buffer.alloc(8)

    header.write(
        'RIFF',
        0,
        4,
        'ascii'
    )

    header.writeUInt32LE(
        contenido.length,
        4
    )

    return Buffer.concat([
        header,
        contenido
    ])
}

// ============================================================
// 🎨 GENERAR STICKER
// ============================================================

async function generarSticker(emojis, estilo) {

    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    ctx.clearRect(
        0,
        0,
        CONFIG.size,
        CONFIG.size
    )

    const emoji1 = emojis[0]
    const emoji2 = emojis[1]

    switch (estilo) {

        case 'fusion':
            fusion(ctx, emoji1, emoji2)
            break

        case 'doble':
            doble(ctx, emoji1, emoji2)
            break

        case 'burbuja':
            burbuja(ctx, emoji1, emoji2)
            break

        case 'corazon':
            corazon(ctx, emoji1, emoji2)
            break

        case 'explosion':
            explosion(ctx, emoji1, emoji2)
            break

        default:
            fusion(ctx, emoji1, emoji2)
    }

    const png = canvas.toBuffer(
        'image/png'
    )

    for (const quality of [
        95, 85, 75, 60, 45, 30, 15
    ]) {

        const webp = await sharp(png)
            .webp({
                quality,
                alphaQuality: 90,
                effort: 4
            })
            .toBuffer()

        const sticker = agregarExif(
            webp,
            emojis
        )

        if (
            sticker.length >
            CONFIG.maxSticker
        ) {
            continue
        }

        const metadata = await sharp(
            sticker
        ).metadata()

        if (
            metadata.format === 'webp' &&
            metadata.width === CONFIG.size &&
            metadata.height === CONFIG.size
        ) {

            console.log(
                `[EMOJIMIX] Estilo: ${estilo} | ` +
                `${(sticker.length / 1024).toFixed(2)} KB`
            )

            return sticker
        }
    }

    throw new Error('STICKER_TOO_LARGE')
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text = '',
    args = [],
    usedPrefix = '.'
}) => {

    if (!m.isGroup) return

    const sender = m.sender

    let entrada = String(
        text || args.join(' ') || ''
    ).trim()

    if (
        !entrada &&
        m.quoted &&
        m.quoted.text
    ) {

        entrada = String(
            m.quoted.text
        ).trim()
    }

    if (
        !entrada ||
        /^(menu|menú|ayuda|estilos)$/i.test(entrada)
    ) {

        return conn.reply(
            m.chat,
            menu(usedPrefix),
            m
        )
    }

    if (entrada.length > 200) {

        return conn.reply(
            m.chat,
            '⚠️ Ingresá solamente dos emojis.',
            m
        )
    }

    let opciones

    try {

        opciones = obtenerOpciones(
            entrada
        )

    } catch {

        return conn.reply(
            m.chat,
            '⚠️ Ingresá dos emojis.\n' +
            'Ejemplo: .emojimix 👻+👀',
            m
        )
    }

    if (processing.has(sender)) {
        return
    }

    if (
        processing.size >= CONFIG.maxConcurrent
    ) {
        return react(conn, m, '⏳')
    }

    processing.add(sender)

    try {

        await react(conn, m, '🧩')

        const sticker = await generarSticker(
            opciones.emojis,
            opciones.estilo
        )

        await conn.sendMessage(
            m.chat,
            {
                sticker
            },
            {
                quoted: m
            }
        )

        await react(conn, m, '✅')

    } catch (error) {

        console.error(
            '[EMOJIMIX] ERROR:',
            error.message
        )

        if (
            error.output &&
            error.output.statusCode === 428
        ) {
            return
        }

        await react(conn, m, '❌')

        return conn.reply(
            m.chat,
            '❌ No se pudieron combinar los emojis.',
            m
        )

    } finally {

        processing.delete(sender)
    }
}

// ============================================================
// ⚙️ REGISTRO
// ============================================================

handler.help = ['emojimix']
handler.tags = ['sticker']

handler.command =
    /^(emojimix|emix|mixemoji)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
