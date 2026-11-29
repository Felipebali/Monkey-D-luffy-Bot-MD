/**
 * 📂 plugins/ttp3.js
 * 🤖 whatsapp-bot — TTP3 ANIMATED
 *
 * 🎨 Stickers animados estilo BRAT
 * ⚡ Generación local
 * 🌐 Sin APIs externas
 * 👥 Solo grupos
 * 🔇 Sin spam
 * ♾️ Sin cooldown
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import sharp from 'sharp'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    size: 512,
    maxText: 150,
    maxFrames: 30,
    maxConcurrent: 2,
    frameDelay: 350,
    finalDelay: 1400,
    maxSize: 480 * 1024
}

const processing = new Set()

// ============================================================
// 🔤 FUENTE
// ============================================================

let FONT = 'sans-serif'

try {
    const fontPath = require.resolve(
        '@fontsource/roboto/files/roboto-latin-900-normal.woff'
    )

    if (GlobalFonts.registerFromPath(fontPath, 'TTP3Roboto')) {
        FONT = 'TTP3Roboto'
    }
} catch {}

// ============================================================
// 🎨 COLORES
// ============================================================

const COLORES = {
    verde: {
        fondo: '#8ACE00',
        texto: '#111111'
    },
    rojo: {
        fondo: '#FF3030',
        texto: '#FFFFFF'
    },
    azul: {
        fondo: '#1264FF',
        texto: '#FFFFFF'
    },
    rosa: {
        fondo: '#FF80C8',
        texto: '#111111'
    },
    negro: {
        fondo: '#111111',
        texto: '#FFFFFF'
    },
    blanco: {
        fondo: '#FFFFFF',
        texto: '#111111'
    },
    amarillo: {
        fondo: '#FFDD00',
        texto: '#111111'
    },
    morado: {
        fondo: '#803CFF',
        texto: '#FFFFFF'
    },
    celeste: {
        fondo: '#75DFFF',
        texto: '#111111'
    },
    naranja: {
        fondo: '#FF8800',
        texto: '#111111'
    }
}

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
╭━━━〔 🎨 TTP3 〕━━━⬣
┃
┃ 🎬 STICKERS ANIMADOS
┃ ⚡ Generación local
┃
┃ 📝 ${prefix}ttp3 texto
┃ 🎨 ${prefix}ttp3 color | texto
┃ 🎲 ${prefix}ttp3 random | texto
┃
┣━━━〔 COLORES 〕━━━⬣
┃ 🟢 verde
┃ 🔴 rojo
┃ 🔵 azul
┃ 🩷 rosa
┃ ⚫ negro
┃ ⚪ blanco
┃ 🟡 amarillo
┃ 🟣 morado
┃ 🩵 celeste
┃ 🟠 naranja
┃
┣━━━〔 EJEMPLOS 〕━━━⬣
┃ ${prefix}ttp3 No me atomices
┃ ${prefix}ttp3 rojo | Te amo
┃ ${prefix}ttp3 negro | JAJAJA
┃
┃ 📌 También citando mensajes.
┃ ♾️ Sin cooldown
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣
`.trim()
}

// ============================================================
// 🎨 PROCESAR OPCIONES
// ============================================================

function obtenerOpciones(input) {
    let texto = String(input || '').trim()
    let color = 'verde'

    const separador = texto.indexOf('|')

    if (separador !== -1) {
        const opcion = texto
            .slice(0, separador)
            .trim()
            .toLowerCase()

        if (opcion === 'random') {
            const keys = Object.keys(COLORES)

            color = keys[
                Math.floor(Math.random() * keys.length)
            ]

            texto = texto.slice(separador + 1).trim()

        } else if (
            Object.prototype.hasOwnProperty.call(
                COLORES,
                opcion
            )
        ) {
            color = opcion
            texto = texto.slice(separador + 1).trim()
        }
    }

    return {
        texto,
        color: COLORES[color]
    }
}

// ============================================================
// 📝 AJUSTAR TEXTO
// ============================================================

function dividirTexto(ctx, texto, maxWidth) {
    const palabras = texto.split(/\s+/)
    const lineas = []

    let linea = ''

    for (const palabra of palabras) {
        const prueba = linea
            ? `${linea} ${palabra}`
            : palabra

        if (ctx.measureText(prueba).width <= maxWidth) {
            linea = prueba
            continue
        }

        if (linea) {
            lineas.push(linea)
            linea = ''
        }

        if (ctx.measureText(palabra).width <= maxWidth) {
            linea = palabra
            continue
        }

        let parte = ''

        for (const letra of Array.from(palabra)) {
            if (
                parte &&
                ctx.measureText(parte + letra).width > maxWidth
            ) {
                lineas.push(parte)
                parte = letra
            } else {
                parte += letra
            }
        }

        linea = parte
    }

    if (linea) {
        lineas.push(linea)
    }

    return lineas
}

function ajustarFuente(ctx, texto) {
    for (let size = 110; size >= 12; size -= 2) {
        ctx.font = `900 ${size}px "${FONT}"`

        const lineas = dividirTexto(ctx, texto, 440)
        const lineHeight = size * 1.12

        if (lineas.length * lineHeight <= 440) {
            return {
                size,
                lineHeight
            }
        }
    }

    return {
        size: 12,
        lineHeight: 14
    }
}

// ============================================================
// 🎬 CREAR FOTOGRAMAS
// ============================================================

function obtenerFotogramas(texto) {
    const palabras = texto.split(/\s+/).filter(Boolean)
    const frames = []

    if (palabras.length === 1) {
        const letras = Array.from(texto)

        const paso = Math.max(
            1,
            Math.ceil(letras.length / CONFIG.maxFrames)
        )

        for (let i = paso; i < letras.length; i += paso) {
            frames.push(
                letras.slice(0, i).join('')
            )
        }

    } else {
        const paso = Math.max(
            1,
            Math.ceil(palabras.length / CONFIG.maxFrames)
        )

        for (let i = paso; i < palabras.length; i += paso) {
            frames.push(
                palabras.slice(0, i).join(' ')
            )
        }
    }

    frames.push(texto)

    return frames
}

// ============================================================
// 🖼️ DIBUJAR FOTOGRAMA
// ============================================================

function dibujarFrame(texto, color, fuente) {
    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    ctx.fillStyle = color.fondo

    ctx.fillRect(
        0,
        0,
        CONFIG.size,
        CONFIG.size
    )

    ctx.font = `900 ${fuente.size}px "${FONT}"`
    ctx.fillStyle = color.texto
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    const lineas = dividirTexto(ctx, texto, 440)

    const altura = lineas.length * fuente.lineHeight

    const inicio =
        (CONFIG.size - altura) / 2 +
        fuente.lineHeight / 2

    lineas.forEach((linea, index) => {
        ctx.fillText(
            linea,
            CONFIG.size / 2,
            inicio + index * fuente.lineHeight
        )
    })

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📦 UTILIDADES WEBP
// ============================================================

function uint24(value) {
    const buffer = Buffer.alloc(3)

    buffer.writeUIntLE(value, 0, 3)

    return buffer
}

function chunk(tipo, contenido) {
    const header = Buffer.alloc(8)

    header.write(tipo, 0, 4, 'ascii')
    header.writeUInt32LE(contenido.length, 4)

    return Buffer.concat([
        header,
        contenido,
        contenido.length % 2
            ? Buffer.alloc(1)
            : Buffer.alloc(0)
    ])
}

function extraerImagenWebp(buffer) {
    const chunks = []

    let offset = 12

    while (offset + 8 <= buffer.length) {
        const tipo = buffer.toString(
            'ascii',
            offset,
            offset + 4
        )

        const size = buffer.readUInt32LE(offset + 4)
        const end = offset + 8 + size + (size % 2)

        if (end > buffer.length) {
            throw new Error('WebP inválido.')
        }

        if (
            tipo === 'VP8 ' ||
            tipo === 'VP8L' ||
            tipo === 'ALPH'
        ) {
            chunks.push(
                buffer.subarray(offset, end)
            )
        }

        offset = end
    }

    if (!chunks.length) {
        throw new Error('Fotograma WebP inválido.')
    }

    return Buffer.concat(chunks)
}

// ============================================================
// 🏷️ METADATOS DEL STICKER
// ============================================================

function crearExif() {
    const metadata = {
        'sticker-pack-id': 'whatsapp-bot-ttp3',

        'sticker-pack-name': String(
            global.packname || 'WhatsApp-Bot'
        ).slice(0, 100),

        'sticker-pack-publisher': String(
            global.author || 'Anónimo🐼'
        ).slice(0, 100),

        emojis: ['🎨', '🎬']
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

    exif.writeUInt32LE(json.length, 14)

    return Buffer.concat([
        exif,
        json
    ])
}

// ============================================================
// 🎞️ CONSTRUIR WEBP ANIMADO
// ============================================================

function construirAnimacion(frames, delays) {
    const vp8x = Buffer.concat([
        Buffer.from([0x0A, 0, 0, 0]),
        uint24(CONFIG.size - 1),
        uint24(CONFIG.size - 1)
    ])

    const anim = Buffer.alloc(6)

    // Repetición infinita.
    anim.writeUInt16LE(0, 4)

    const partes = [
        chunk('VP8X', vp8x),
        chunk('ANIM', anim)
    ]

    for (let i = 0; i < frames.length; i++) {
        const frameHeader = Buffer.concat([
            uint24(0),
            uint24(0),
            uint24(CONFIG.size - 1),
            uint24(CONFIG.size - 1),
            uint24(delays[i]),
            Buffer.from([0x02])
        ])

        partes.push(
            chunk(
                'ANMF',
                Buffer.concat([
                    frameHeader,
                    extraerImagenWebp(frames[i])
                ])
            )
        )
    }

    partes.push(
        chunk('EXIF', crearExif())
    )

    const contenido = Buffer.concat([
        Buffer.from('WEBP'),
        ...partes
    ])

    const header = Buffer.alloc(8)

    header.write('RIFF', 0, 4, 'ascii')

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
// ⚡ GENERAR STICKER ANIMADO
// ============================================================

async function generarSticker(texto, color) {
    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    const fuente = ajustarFuente(ctx, texto)

    const textos = obtenerFotogramas(texto)

    const imagenes = textos.map(frame =>
        dibujarFrame(frame, color, fuente)
    )

    // Agregar un fotograma inicial vacío
    // para garantizar la animación.

    imagenes.unshift(
        dibujarFrame('', color, fuente)
    )

    const delays = imagenes.map((_, index) =>
        index === imagenes.length - 1
            ? CONFIG.finalDelay
            : CONFIG.frameDelay
    )

    for (const quality of [85, 70, 55, 40, 25, 15]) {
        const frames = []

        for (const imagen of imagenes) {
            const webp = await sharp(imagen)
                .flatten({
                    background: color.fondo
                })
                .webp({
                    quality,
                    effort: 4
                })
                .toBuffer()

            frames.push(webp)
        }

        const sticker = construirAnimacion(
            frames,
            delays
        )

        if (sticker.length > CONFIG.maxSize) {
            continue
        }

        const metadata = await sharp(sticker, {
            animated: true
        }).metadata()

        if (
            metadata.format === 'webp' &&
            metadata.pages > 1
        ) {
            console.log(
                `[TTP3] ${metadata.pages} fotogramas | ` +
                `${(sticker.length / 1024).toFixed(2)} KB`
            )

            return sticker
        }
    }

    throw new Error(
        'El sticker supera el tamaño permitido.'
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text = '',
    usedPrefix = '.'
}) => {

    if (!m.isGroup) return

    const sender = m.sender

    let entrada = String(text || '').trim()

    if (!entrada && m.quoted && m.quoted.text) {
        entrada = String(m.quoted.text).trim()
    }

    if (
        !entrada ||
        /^(menu|menú|ayuda|colores)$/i.test(entrada)
    ) {
        return conn.reply(
            m.chat,
            menu(usedPrefix),
            m
        )
    }

    const opciones = obtenerOpciones(entrada)

    const texto = opciones.texto
    const color = opciones.color

    if (!texto) {
        return conn.reply(
            m.chat,
            '❌ Escribí un texto para crear el sticker.',
            m
        )
    }

    if (Array.from(texto).length > CONFIG.maxText) {
        return conn.reply(
            m.chat,
            `⚠️ Máximo ${CONFIG.maxText} caracteres.`,
            m
        )
    }

    if (processing.has(sender)) return

    if (processing.size >= CONFIG.maxConcurrent) {
        return react(conn, m, '⏳')
    }

    processing.add(sender)

    try {
        await react(conn, m, '🎨')

        const sticker = await generarSticker(
            texto,
            color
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
            '[TTP3] ERROR:',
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
            '❌ No se pudo generar el sticker animado.',
            m
        )

    } finally {
        processing.delete(sender)
    }
}

// ============================================================
// ⚙️ REGISTRO DEL COMANDO
// ============================================================

handler.help = ['ttp3']
handler.tags = ['sticker']

handler.command = /^(ttp3|brat|bratv)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
