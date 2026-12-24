/**
 * 📂 plugins/ttp3.js
 * 🤖 WHATSAPP-BOT — TTP3 V2.1 ANIMATED EMOJI EDITION
 *
 * 🎨 Stickers animados estilo BRAT
 * 😂 Emojis a color
 * 🇺🇾 Banderas y emojis compuestos
 * 🎬 Animación progresiva
 * 🌈 10 colores disponibles
 * 🔠 Tamaño automático
 * ⚡ Generación local
 * 🌐 Sin APIs externas
 * 👥 Solo grupos
 * 🔇 Sin spam
 * ♾️ Sin cooldown
 * 🛡️ Protección contra errores 429
 * 💎 Node.js 24
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import path from 'node:path'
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
    maxSize: 480 * 1024,
    pausa429: 15 * 60 * 1000
}

// Mantener las operaciones activas durante las recargas del plugin.
const PROCESS_KEY = Symbol.for('whatsapp-bot.ttp3.processing')
const processing = globalThis[PROCESS_KEY] || (globalThis[PROCESS_KEY] = new Set())

let pausaHasta = 0

// ============================================================
// 🔤 FUENTE PRINCIPAL
// ============================================================

let FONT = 'sans-serif'

try {
    const fontPath = require.resolve(
        '@fontsource/roboto/files/roboto-latin-900-normal.woff'
    )

    if (
        GlobalFonts.registerFromPath(
            fontPath,
            'TTP3Roboto'
        )
    ) {
        FONT = 'TTP3Roboto'
    }

} catch {}

// ============================================================
// 😂 FUENTE DE EMOJIS
// ============================================================

let EMOJI_FONT = 'Noto Color Emoji'
let emojiCargado = false

const rutasEmoji = [
    path.resolve(
        process.cwd(),
        'fonts/NotoColorEmoji.ttf'
    ),

    path.resolve(
        process.cwd(),
        'assets/fonts/NotoColorEmoji.ttf'
    ),

    path.resolve(
        process.cwd(),
        'media/fonts/NotoColorEmoji.ttf'
    ),

    path.resolve(
        process.cwd(),
        'src/fonts/NotoColorEmoji.ttf'
    ),

    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
    '/usr/share/fonts/noto/NotoColorEmoji.ttf',
    '/usr/local/share/fonts/NotoColorEmoji.ttf',

    'C:/Windows/Fonts/seguiemj.ttf'
]

for (const ruta of rutasEmoji) {
    try {

        if (!existsSync(ruta)) continue

        const registrada = GlobalFonts.registerFromPath(
            ruta,
            'TTP3Emoji'
        )

        if (registrada) {
            EMOJI_FONT = 'TTP3Emoji'
            emojiCargado = true
            break
        }

    } catch {}
}

if (emojiCargado) {
    console.log(
        '[TTP3] Fuente de emojis cargada.'
    )
} else {
    console.warn(
        '[TTP3] Usando fuentes de emojis del sistema.'
    )
}

// ============================================================
// 🔗 SEGMENTACIÓN UNICODE
// ============================================================

const segmentador = new Intl.Segmenter('es', {
    granularity: 'grapheme'
})

function caracteres(texto) {
    return Array.from(
        segmentador.segment(String(texto)),
        item => item.segment
    )
}

function esEmoji(texto) {
    return /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u
        .test(texto)
}

function contieneEmoji(texto) {
    return caracteres(texto).some(esEmoji)
}

// ============================================================
// 🔠 FUENTES
// ============================================================

function fuenteTexto(size) {

    const familia = FONT === 'sans-serif'
        ? 'sans-serif'
        : `"${FONT}"`

    return `900 ${size}px ${familia}`
}

function fuenteEmoji(size) {

    return `400 ${size}px "${EMOJI_FONT}", "Noto Color Emoji", "Segoe UI Emoji", "Apple Color Emoji", sans-serif`
}

// ============================================================
// 📝 SEPARAR TEXTO Y EMOJIS
// ============================================================

function dividirSegmentos(texto) {

    const segmentos = []

    let acumulado = ''

    for (const caracter of caracteres(texto)) {

        if (esEmoji(caracter)) {

            if (acumulado) {

                segmentos.push({
                    texto: acumulado,
                    emoji: false
                })

                acumulado = ''
            }

            segmentos.push({
                texto: caracter,
                emoji: true
            })

        } else {

            acumulado += caracter
        }
    }

    if (acumulado) {

        segmentos.push({
            texto: acumulado,
            emoji: false
        })
    }

    return segmentos
}

// ============================================================
// 📏 MEDIR TEXTO Y EMOJIS
// ============================================================

function medirSegmentos(ctx, texto, size) {

    ctx.save()

    const segmentos = dividirSegmentos(texto)

    let ancho = 0
    let ascent = 0
    let descent = 0

    for (const segmento of segmentos) {

        ctx.font = segmento.emoji
            ? fuenteEmoji(size)
            : fuenteTexto(size)

        const metrics = ctx.measureText(
            segmento.texto
        )

        segmento.ancho = metrics.width

        segmento.ascent = Math.max(
            0,
            metrics.actualBoundingBoxAscent ??
            size * 0.8
        )

        segmento.descent = Math.max(
            0,
            metrics.actualBoundingBoxDescent ??
            size * 0.2
        )

        ancho += segmento.ancho

        ascent = Math.max(
            ascent,
            segmento.ascent
        )

        descent = Math.max(
            descent,
            segmento.descent
        )
    }

    ctx.restore()

    return {
        segmentos,
        ancho,
        ascent,
        descent
    }
}

function medirTexto(ctx, texto, size) {

    return medirSegmentos(
        ctx,
        texto,
        size
    ).ancho
}

// ============================================================
// 🎨 COLORES ORIGINALES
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
// 🛡️ PROTECCIÓN CONTRA ERRORES 429
// ============================================================

function esRateLimit(error) {

    return [
        error?.message,
        error?.data,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode
    ].some(valor =>
        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor))
    )
}

function conexionCerrada(error) {

    return (
        Number(error?.output?.statusCode) === 428 ||
        Number(error?.statusCode) === 428 ||
        Number(error?.data) === 428 ||
        /connection closed/i.test(
            String(error?.message || '')
        )
    )
}

function pausado() {

    return Date.now() < pausaHasta
}

function activarPausa() {

    if (pausado()) return

    pausaHasta =
        Date.now() + CONFIG.pausa429

    console.warn(
        '[TTP3] Operaciones pausadas por 429 durante 15 minutos.'
    )
}

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function react(conn, m, emoji) {

    if (pausado()) return

    try {

        await conn.sendMessage(m.chat, {
            react: {
                text: emoji,
                key: m.key
            }
        })

    } catch (error) {

        if (esRateLimit(error)) {
            activarPausa()
        }
    }
}

// ============================================================
// 💬 RESPUESTAS SEGURAS
// ============================================================

async function responder(conn, m, texto) {

    if (pausado()) return

    try {

        return await conn.reply(
            m.chat,
            texto,
            m
        )

    } catch (error) {

        if (esRateLimit(error)) {
            activarPausa()
        }
    }
}

// ============================================================
// 📋 MENÚ
// ============================================================

function menu(prefix = '.') {

    return `
╭━━━〔 🎨 TTP3 〕━━━⬣
┃
┃ 💎 ANIMATED EMOJI EDITION
┃ 🎬 Stickers animados
┃ 😂 Emojis a color
┃ ⚡ Generación local
┃
┃ 📝 ${prefix}ttp3 texto
┃ 🎨 ${prefix}ttp3 color | texto
┃ 🎲 ${prefix}ttp3 random | texto
┃
┣━━━〔 COLORES 〕━━━⬣
┃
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
┃
┃ ${prefix}ttp3 No me atomices
┃ ${prefix}ttp3 rojo | Te amo
┃ ${prefix}ttp3 negro | JAJAJA
┃
┣━━━〔 😂 EMOJIS 〕━━━⬣
┃
┃ ${prefix}ttp3 😂😂😂
┃ ${prefix}ttp3 🩷🧸
┃ ${prefix}ttp3 rojo | Te amo ❤️
┃ ${prefix}ttp3 negro | JAJAJA 🤣
┃ ${prefix}ttp3 azul | Hola 😎
┃ ${prefix}ttp3 rosa | 🥺❤️
┃ ${prefix}ttp3 blanco | 🇺🇾
┃ ${prefix}ttp3 👍🏽
┃ ${prefix}ttp3 👨‍👩‍👧‍👦
┃
┣━━━〔 INFORMACIÓN 〕━━━⬣
┃
┃ 📌 También citando mensajes.
┃ 📝 Máximo 150 caracteres
┃ 🎬 Animación progresiva
┃ 🌈 10 colores disponibles
┃ 🌐 Sin APIs externas
┃ ♾️ Sin cooldown
┃ 💎 Versión 2.0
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
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()

        if (
            opcion === 'random' ||
            opcion === 'aleatorio'
        ) {

            const keys = Object.keys(COLORES)

            color = keys[
                Math.floor(
                    Math.random() * keys.length
                )
            ]

            texto = texto
                .slice(separador + 1)
                .trim()

        } else if (
            Object.prototype.hasOwnProperty.call(
                COLORES,
                opcion
            )
        ) {

            color = opcion

            texto = texto
                .slice(separador + 1)
                .trim()
        }
    }

    return {
        texto,
        color: COLORES[color],
        nombreColor: color
    }
}

// ============================================================
// 📝 AJUSTAR TEXTO
// ============================================================

function dividirTexto(
    ctx,
    texto,
    maxWidth,
    size
) {

    const lineas = []

    const medir = valor =>
        medirTexto(ctx, valor, size)

    for (const parrafo of texto.split('\n')) {

        if (!parrafo.trim()) {

            lineas.push('')

            continue
        }

        const palabras = parrafo
            .trim()
            .split(/\s+/)

        let linea = ''

        for (const palabra of palabras) {

            const prueba = linea
                ? `${linea} ${palabra}`
                : palabra

            if (medir(prueba) <= maxWidth) {

                linea = prueba

                continue
            }

            if (linea) {

                lineas.push(linea)

                linea = ''
            }

            if (medir(palabra) <= maxWidth) {

                linea = palabra

                continue
            }

            let parte = ''

            // Mantener los emojis compuestos unidos.

            for (const letra of caracteres(palabra)) {

                if (
                    parte &&
                    medir(parte + letra) > maxWidth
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
    }

    return lineas
}

// ============================================================
// 📐 TAMAÑO AUTOMÁTICO
// ============================================================

function ajustarFuente(ctx, texto) {

    const visibles = caracteres(texto)
        .filter(c => c.trim())

    const soloEmojis =
        visibles.length > 0 &&
        visibles.every(esEmoji)

    // Los emojis solos pueden ser más grandes.

    const inicial = soloEmojis
        ? 340
        : 110

    for (
        let size = inicial;
        size >= 12;
        size -= 2
    ) {

        const lineas = dividirTexto(
            ctx,
            texto,
            440,
            size
        )

        const medidas = lineas.map(
            linea => medirSegmentos(
                ctx,
                linea,
                size
            )
        )

        const alturaMaxima = medidas.reduce(
            (max, medida) =>
                Math.max(
                    max,
                    medida.ascent + medida.descent
                ),
            0
        )

        const lineHeight = Math.max(
            size * 1.12,
            alturaMaxima + size * 0.08
        )

        const anchoValido = medidas.every(
            medida => medida.ancho <= 440
        )

        if (
            lineas.length * lineHeight <= 440 &&
            anchoValido
        ) {

            return {
                size,
                lineHeight
            }
        }
    }

    throw new Error(
        'El texto no entra en el sticker.'
    )
}

// ============================================================
// 🎬 CREAR FOTOGRAMAS
// ============================================================

function obtenerFotogramas(texto) {

    const palabras = texto
        .split(/\s+/)
        .filter(Boolean)

    const frames = []

    // Reservar un fotograma para el fondo inicial.

    const maxContenido = Math.max(
        1,
        CONFIG.maxFrames - 1
    )

    if (palabras.length === 1) {

        // Segmentar por caracteres visuales.
        // No separar banderas, familias ni tonos de piel.

        const letras = caracteres(texto)

        const paso = Math.max(
            1,
            Math.ceil(
                letras.length / maxContenido
            )
        )

        for (
            let i = paso;
            i < letras.length;
            i += paso
        ) {

            frames.push(
                letras.slice(0, i).join('')
            )
        }

    } else {

        // Animación progresiva por palabras.

        const paso = Math.max(
            1,
            Math.ceil(
                palabras.length / maxContenido
            )
        )

        for (
            let i = paso;
            i < palabras.length;
            i += paso
        ) {

            frames.push(
                palabras.slice(0, i).join(' ')
            )
        }
    }

    frames.push(texto)

    return frames
}

// ============================================================
// 🎨 DIBUJAR TEXTO Y EMOJIS
// ============================================================

function dibujarLinea(
    ctx,
    linea,
    centerX,
    centerY,
    size,
    color
) {

    const medida = medirSegmentos(
        ctx,
        linea,
        size
    )

    if (!medida.segmentos.length) return

    ctx.save()

    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'

    const y =
        centerY +
        (medida.ascent - medida.descent) / 2

    let x =
        centerX - medida.ancho / 2

    for (const segmento of medida.segmentos) {

        if (segmento.emoji) {

            // Los emojis mantienen sus colores.

            ctx.font = fuenteEmoji(size)

            ctx.fillStyle = '#FFFFFF'

        } else {

            ctx.font = fuenteTexto(size)

            ctx.fillStyle = color
        }

        ctx.fillText(
            segmento.texto,
            x,
            y
        )

        x += segmento.ancho
    }

    ctx.restore()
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

    // Fondo original estilo BRAT.

    ctx.fillStyle = color.fondo

    ctx.fillRect(
        0,
        0,
        CONFIG.size,
        CONFIG.size
    )

    if (!texto) {

        return canvas.toBuffer('image/png')
    }

    const lineas = dividirTexto(
        ctx,
        texto,
        440,
        fuente.size
    )

    const altura =
        lineas.length * fuente.lineHeight

    const inicio =
        (CONFIG.size - altura) / 2 +
        fuente.lineHeight / 2

    lineas.forEach((linea, index) => {

        if (!linea) return

        dibujarLinea(
            ctx,
            linea,
            CONFIG.size / 2,
            inicio + index * fuente.lineHeight,
            fuente.size,
            color.texto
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

function extraerImagenWebp(buffer) {

    if (
        buffer.length < 12 ||
        buffer.toString('ascii', 0, 4) !== 'RIFF' ||
        buffer.toString('ascii', 8, 12) !== 'WEBP'
    ) {

        throw new Error(
            'WebP inválido.'
        )
    }

    const chunks = []

    let offset = 12

    let tieneImagen = false

    while (offset + 8 <= buffer.length) {

        const tipo = buffer.toString(
            'ascii',
            offset,
            offset + 4
        )

        const size = buffer.readUInt32LE(
            offset + 4
        )

        const end =
            offset + 8 + size + (size % 2)

        if (end > buffer.length) {

            throw new Error(
                'WebP inválido.'
            )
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

        if (
            tipo === 'VP8 ' ||
            tipo === 'VP8L'
        ) {

            tieneImagen = true
        }

        offset = end
    }

    if (!tieneImagen) {

        throw new Error(
            'Fotograma WebP inválido.'
        )
    }

    return Buffer.concat(chunks)
}

// ============================================================
// 🏷️ METADATOS DEL STICKER
// ============================================================

function crearExif(texto = '') {

    const emojis = [
        ...new Set(
            caracteres(texto).filter(esEmoji)
        )
    ].slice(0, 10)

    const metadata = {

        'sticker-pack-id':
            'whatsapp-bot-ttp3',

        'sticker-pack-name': String(
            global.packname || 'WhatsApp-Bot'
        ).slice(0, 100),

        'sticker-pack-publisher': String(
            global.author || 'Anónimo🐼'
        ).slice(0, 100),

        emojis: emojis.length
            ? emojis
            : ['🎨', '🎬']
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
// 🎞️ CONSTRUIR WEBP ANIMADO
// ============================================================

function construirAnimacion(
    frames,
    delays,
    texto
) {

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
        chunk(
            'EXIF',
            crearExif(texto)
        )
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
// ⚡ GENERAR STICKER ANIMADO
// ============================================================

async function generarSticker(texto, color) {

    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    const fuente = ajustarFuente(
        ctx,
        texto
    )

    const textos = obtenerFotogramas(texto)

    const imagenes = textos.map(frame =>
        dibujarFrame(
            frame,
            color,
            fuente
        )
    )

    // Fotograma inicial vacío.
    // Garantiza una animación incluso con un solo emoji.

    imagenes.unshift(
        dibujarFrame(
            '',
            color,
            fuente
        )
    )

    const delays = imagenes.map((_, index) =>

        index === imagenes.length - 1
            ? CONFIG.finalDelay
            : CONFIG.frameDelay
    )

    // Compresión progresiva.

    for (const quality of [
        85,
        70,
        55,
        40,
        25,
        15,
        10,
        5
    ]) {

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
            delays,
            texto
        )

        if (sticker.length > CONFIG.maxSize) {

            continue
        }

        const metadata = await sharp(
            sticker,
            {
                animated: true
            }
        ).metadata()

        if (
            metadata.format === 'webp' &&
            metadata.pages > 1 &&
            metadata.width === CONFIG.size &&
            metadata.pageHeight === CONFIG.size
        ) {

            console.log(
                `[TTP3] ${metadata.pages} fotogramas | ` +
                `Emojis: ${contieneEmoji(texto) ? 'Sí' : 'No'} | ` +
                `${(sticker.length / 1024).toFixed(2)} KB`
            )

            return sticker
        }
    }

    throw new Error(
        'El sticker supera el tamaño permitido o no es válido.'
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

    // 👥 Solo grupos.

    if (!m.isGroup) return

    // 🛡️ No enviar durante restricciones.

    if (pausado()) return

    const sender =
        m.sender ||
        m.key?.participant

    if (!sender) return

    let entrada = String(
        text || ''
    ).trim()

    // ========================================================
    // 💬 SOPORTE PARA MENSAJES CITADOS
    // ========================================================

    if (
        !entrada &&
        m.quoted &&
        m.quoted.text
    ) {

        entrada = String(
            m.quoted.text
        ).trim()
    }

    // ========================================================
    // 📋 MENÚ
    // ========================================================

    if (
        !entrada ||
        /^(menu|menú|ayuda|colores)$/i.test(entrada)
    ) {

        return responder(
            conn,
            m,
            menu(usedPrefix)
        )
    }

    // ========================================================
    // 🎨 OPCIONES
    // ========================================================

    const opciones = obtenerOpciones(
        entrada
    )

    const texto = opciones.texto

    const color = opciones.color

    // ========================================================
    // 📝 VALIDAR TEXTO Y EMOJIS
    // ========================================================

    if (!texto) {

        return responder(
            conn,
            m,
            '❌ Escribí un texto o emojis para crear el sticker.'
        )
    }

    if (
        texto.length > 4096 ||
        caracteres(texto).length > CONFIG.maxText
    ) {

        return responder(
            conn,
            m,
            `⚠️ Máximo ${CONFIG.maxText} caracteres.`
        )
    }

    // ========================================================
    // 🛡️ EVITAR SOBRECARGA
    // ========================================================

    if (processing.has(sender)) return

    if (
        processing.size >= CONFIG.maxConcurrent
    ) {

        return react(
            conn,
            m,
            '⏳'
        )
    }

    processing.add(sender)

    const inicio = Date.now()

    try {

        await react(
            conn,
            m,
            '🎨'
        )

        if (pausado()) return

        // ====================================================
        // 🎬 GENERAR STICKER ANIMADO
        // ====================================================

        const sticker = await generarSticker(
            texto,
            color
        )

        if (pausado()) return

        // ====================================================
        // 📤 ENVIAR STICKER
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                sticker
            },
            {
                quoted: m
            }
        )

        await react(
            conn,
            m,
            '✅'
        )

        console.log(
            `[TTP3] Color: ${opciones.nombreColor} | ` +
            `Tiempo: ${Date.now() - inicio}ms`
        )

    } catch (error) {

        console.error(
            '[TTP3] ERROR:',
            error.message || error
        )

        // Evitar nuevos envíos ante errores 429.

        if (esRateLimit(error)) {

            activarPausa()

            return
        }

        if (conexionCerrada(error)) {

            return
        }

        await react(
            conn,
            m,
            '❌'
        )

        if (pausado()) return

        if (
            error.message ===
            'El texto no entra en el sticker.'
        ) {

            return responder(
                conn,
                m,
                '❌ El texto es demasiado largo.'
            )
        }

        if (
            error.message ===
            'El sticker supera el tamaño permitido o no es válido.'
        ) {

            return responder(
                conn,
                m,
                '❌ El sticker animado es demasiado pesado o no es válido.'
            )
        }

        return responder(
            conn,
            m,
            '❌ No se pudo generar el sticker animado.'
        )

    } finally {

        processing.delete(sender)
    }
}

// ============================================================
// ⚙️ REGISTRO DEL COMANDO
// ============================================================

handler.help = [
    'ttp3 <texto>',
    'ttp3 <emoji>',
    'ttp3 <color> | <texto>',
    'ttp3 menu'
]

handler.tags = ['sticker']

handler.command = /^(ttp3|brat|bratv)$/i

handler.group = true

export default handler
