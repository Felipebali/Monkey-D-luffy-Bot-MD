
/**
 * 📂 plugins/sticker.js
 * 🤖 WHATSAPP-BOT — STICKER SYSTEM V2.3 LOCAL FONTS
 *
 * 📚 .ss — Menú de stickers
 * ✂️ .s — Sticker normal
 * 📝 .st — Sticker con texto
 * 🎨 Colores personalizados
 * 📐 Posiciones personalizadas
 * 🖼️ Imágenes y stickers existentes
 * 🎞️ Videos, GIF y WebP animados
 * 🏷️ Pack y autor personalizados
 * 👥 Solo grupos
 * 🔇 Sin spam
 * 🌐 Sin APIs externas
 */

import { sticker } from '../lib/sticker.js'
import { downloadMediaMessage } from '@whiskeysockets/baileys'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

import sharp from 'sharp'
import ffmpeg from 'ffmpeg-static'
import ffprobe from 'ffprobe-static'

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const exec = promisify(execFile)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const SIZE = 512
const MAX_TEXT = 150
const MAX_DURATION = 8
const MAX_SIZE = 20 * 1024 * 1024
const MAX_CONCURRENT = 2
const MAX_FRAMES = 240

const processing = new Set()

// ============================================================
// 🎨 COLORES
// ============================================================

const COLORES = {
    blanco: '#FFFFFF',
    negro: '#000000',
    rojo: '#FF3030',
    azul: '#3498FF',
    amarillo: '#FFE600',
    verde: '#00FF66',
    rosa: '#FF69B4',
    morado: '#B026FF',
    naranja: '#FF8C00',
    celeste: '#00D9FF',
    dorado: '#FFD700'
}

const POSICIONES = [
    'arriba',
    'centro',
    'abajo'
]

// ============================================================
// 🔤 CARGAR FUENTE
// ============================================================

// Las fuentes se cargan desde el repositorio, no desde node_modules.
// Anclar al directorio del plugin y permitir el directorio habitual del bot.
const ROOT_FONTS = fileURLToPath(new URL('../fonts/', import.meta.url))
const LOCAL_FONT_CACHE_KEY = Symbol.for('whatsapp-bot.fonts.local.v1')
const localFontCache = globalThis[LOCAL_FONT_CACHE_KEY] ||
    (globalThis[LOCAL_FONT_CACHE_KEY] = new Map())
const fontDirs = [...new Set([ROOT_FONTS, path.resolve(process.cwd(), 'fonts')])]

const textCandidates = [
    ['Roboto-Black.ttf', 900],
    ['Roboto_900Black.ttf', 900],
    ['roboto-latin-900-normal.woff2', 900],
    ['roboto-latin-900-normal.woff', 900],
    ['Roboto-Bold.ttf', 700],
    ['Roboto_700Bold.ttf', 700],
    ['roboto-latin-700-normal.woff2', 700],
    ['Roboto-Regular.ttf', 400],
    ['Roboto_400Regular.ttf', 400],
    ['roboto-latin-400-normal.woff2', 400]
]
function cargarFuenteLocal(ruta, alias) {
    try {
        if (!existsSync(ruta)) return false
        const clave = ruta + '|' + alias
        if (localFontCache.get(clave) && (typeof GlobalFonts.has !== 'function' || GlobalFonts.has(alias))) return true
        if (GlobalFonts.registerFromPath(ruta, alias)) {
            localFontCache.set(clave, true)
            return true
        }
    } catch {}
    return false
}

let FONT = 'sans-serif'
let FONT_WEIGHT = 900
buscarTexto: for (const [archivo, peso] of textCandidates) {
    for (const dir of fontDirs) {
        const alias = 'WBLocalRoboto' + peso
        if (cargarFuenteLocal(path.resolve(dir, archivo), alias)) {
            FONT = alias
            FONT_WEIGHT = peso
            console.log('[STICKER] Fuente local:', archivo)
            break buscarTexto
        }
    }
}
if (FONT === 'sans-serif') console.warn('[STICKER] Sin Roboto local; se utilizará la fuente del sistema.')

let EMOJI_FONT = 'Noto Color Emoji'
const emojisLocales = [
    'NotoColorEmoji9.ttf',
    'notocoloremoji9.ttf',
    'NotoColorEmoji.ttf',
    'notocoloremoji.ttf'
]
const rutasEmoji = [
    ...fontDirs.flatMap(dir => emojisLocales.map(f => path.resolve(dir,f))),
    ...emojisLocales.map(f => path.resolve(process.cwd(),f)),
    ...['assets/fonts', 'media/fonts', 'src/fonts'].flatMap(dir =>
        emojisLocales.map(f => path.resolve(process.cwd(),dir,f))),
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
    '/usr/share/fonts/noto/NotoColorEmoji.ttf',
    '/usr/local/share/fonts/NotoColorEmoji.ttf',
    'C:/Windows/Fonts/seguiemj.ttf'
]
let emojiCargado = false
for (const ruta of [...new Set(rutasEmoji)]) {
    if (cargarFuenteLocal(ruta, 'WBLocalEmoji')) {
        EMOJI_FONT = 'WBLocalEmoji'
        emojiCargado = true
        console.log('[STICKER] Fuente emoji cargada:', ruta.split(/[\\/]/).pop())
        break
    }
}
if (!emojiCargado) console.warn('[STICKER] Sin fuente emoji local; se utilizarán las del sistema.')

// ============================================================
// 📚 MENÚ DE STICKERS — .ss
// ============================================================

const MENU = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃   ✦ 𝑺𝑻𝑰𝑪𝑲𝑬𝑹 𝑺𝒀𝑺𝑻𝑬𝑴 ✦
╰━━━━━━━━━━━━━━━━━━━━━━╯

        ✧ 𝑼𝑳𝑻𝑹𝑨 𝑴𝑶𝑫𝑬 ✧

╭━━━〔 ✂️ 𝑺𝑻𝑰𝑪𝑲𝑬𝑹𝑺 〕━━━╮
┃
┃ 🖼️ *.s*
┃    ↳ Convierte imagen o video
┃
┃ ✂️ *.sticker*
┃    ↳ Genera un sticker normal
┃
┃ 📝 *.st <texto>*
┃    ↳ Agrega texto personalizado
┃
┃ 🐾 También modifica stickers
┃     existentes y animados.
┃
┃ 🎞️ Imágenes, GIF y videos
┃ ⏱️ Recorte automático a 8 segundos
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 📐 𝑷𝑶𝑺𝑰𝑪𝑰𝑶𝑵𝑬𝑺 〕━━━╮
┃
┃ 🔼 .st arriba | Hola
┃ ⏺️ .st centro | Hola
┃ 🔽 .st abajo | Hola
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 🎨 𝑪𝑶𝑳𝑶𝑹𝑬𝑺 〕━━━╮
┃
┃ ⚪ Blanco
┃ ⚫ Negro
┃ 🔴 Rojo
┃ 🔵 Azul
┃ 🟡 Amarillo
┃ 🟢 Verde
┃ 🩷 Rosa
┃ 🟣 Morado
┃ 🟠 Naranja
┃ 🩵 Celeste
┃ 👑 Dorado
┃
┃ 📝 Ejemplo:
┃ .st rojo | No atomices JAJAJA
┃
┃ 📝 Combinar color y posición:
┃ .st arriba amarillo | JAJAJA
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 ⚙️ 𝑰𝑵𝑭𝑶𝑹𝑴𝑨𝑪𝑰Ó𝑵 〕━━━╮
┃
┃ 📝 Máximo: 150 caracteres
┃ ⏱️ Duración final: hasta 8 segundos
┃ 📦 Tamaño máximo: 20 MB
┃ 🏷️ Pack personalizado
┃ 🟢 Sin cooldown
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 🐾 *WHATSAPP-BOT ONLINE*
┃ ⚡ *𝑼𝑳𝑻𝑹𝑨 𝑴𝑶𝑫𝑬*
┃ 🟢 *𝟐𝟒/𝟕 𝑨𝑪𝑻𝑰𝑽𝑶*
╰━━━━━━━━━━━━━━━━━━━━━━╯
`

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
// 🔗 VALIDAR URL
// ============================================================

function isUrl(text = '') {

    try {

        const url = new URL(text)

        return (
            /^https?:$/.test(url.protocol) &&
            /\.(jpe?g|png|gif|webp)$/i.test(url.pathname)
        )

    } catch {

        return false
    }
}

// ============================================================
// 🔍 OBTENER MENSAJE MULTIMEDIA
// ============================================================

function obtenerMedia(q) {

    const tipos = [
        'stickerMessage',
        'imageMessage',
        'videoMessage'
    ]

    const contenedores = [
        q.message,
        q.fakeObj?.message,
        q.msg?.message,
        q.msg
    ]

    for (const contenido of contenedores) {

        if (!contenido) continue

        for (const tipo of tipos) {

            if (contenido[tipo]) {

                return {
                    tipo,
                    msg: contenido[tipo]
                }
            }
        }
    }

    const msg = q.msg || q

    const tipo = String(
        q.mtype ||
        q.type ||
        q.mediaType ||
        ''
    )

    const mime = String(
        msg.mimetype ||
        q.mimetype ||
        ''
    )

    if (/sticker|webp/i.test(tipo + mime)) {

        return {
            tipo: 'stickerMessage',
            msg
        }
    }

    if (/video/i.test(tipo + mime)) {

        return {
            tipo: 'videoMessage',
            msg
        }
    }

    if (/image|gif/i.test(tipo + mime)) {

        return {
            tipo: 'imageMessage',
            msg
        }
    }

    return {
        tipo: '',
        msg
    }
}

// ============================================================
// 🔒 PROTEGER CONTENIDO DE VER UNA VEZ
// ============================================================

function esViewOnce(q, msg) {

    const contenedores = [
        q,
        q.msg,
        q.message,
        q.fakeObj?.message,
        q.msg?.message,
        msg
    ]

    return contenedores.some(contenido => {

        if (!contenido) return false

        return Boolean(
            contenido.viewOnce ||
            contenido.viewOnceMessage ||
            contenido.viewOnceMessageV2 ||
            contenido.viewOnceMessageV2Extension ||
            /viewonce/i.test(contenido.mtype || '') ||
            /viewonce/i.test(contenido.mediaType || '')
        )
    })
}

// ============================================================
// 📥 DESCARGAR IMAGEN, VIDEO O STICKER
// ============================================================

async function descargarMedia(conn, m, q, tipo, msg) {

    // Método habitual del serializador.

    if (typeof q.download === 'function') {

        try {

            const buffer = await q.download()

            if (Buffer.isBuffer(buffer) && buffer.length) {
                return buffer
            }

            if (buffer instanceof Uint8Array && buffer.length) {
                return Buffer.from(buffer)
            }

        } catch (error) {

            console.warn(
                '[STICKER] Descarga habitual:',
                error.message
            )
        }
    }

    // Método alternativo de la conexión.

    if (typeof conn.downloadM === 'function') {

        try {

            const buffer = await conn.downloadM(msg, tipo)

            if (buffer instanceof Uint8Array && buffer.length) {
                return Buffer.from(buffer)
            }

        } catch (error) {

            console.warn(
                '[STICKER] Descarga alternativa:',
                error.message
            )
        }
    }

    // Reconstruir mensaje para Baileys.

    const mensaje = q.fakeObj ||
        (q.key && q.message ? q : null) ||
        {
            key: {
                remoteJid: q.chat || m.chat,
                id: q.id || q.key?.id,
                participant: q.sender || q.key?.participant,
                fromMe: Boolean(q.fromMe)
            },
            message: {
                [tipo]: msg
            }
        }

    const opciones = {}

    if (typeof conn.updateMediaMessage === 'function') {

        opciones.reuploadRequest =
            conn.updateMediaMessage.bind(conn)
    }

    if (conn.logger) {
        opciones.logger = conn.logger
    }

    const buffer = await downloadMediaMessage(
        mensaje,
        'buffer',
        {},
        opciones
    )

    if (!(buffer instanceof Uint8Array) || !buffer.length) {
        throw new Error('INVALID_MEDIA')
    }

    return Buffer.from(buffer)
}

// ============================================================
// ⚙️ INTERPRETAR TEXTO, COLOR Y POSICIÓN
// ============================================================

function obtenerOpciones(input) {

    let texto = input.trim()
    let color = COLORES.blanco
    let posicion = 'abajo'

    const separador = texto.indexOf('|')

    if (separador !== -1) {

        const opciones = texto
            .slice(0, separador)
            .trim()
            .toLowerCase()
            .split(/\s+/)

        const validas = opciones.every(opcion =>
            Object.hasOwn(COLORES, opcion) ||
            POSICIONES.includes(opcion)
        )

        if (validas) {

            texto = texto
                .slice(separador + 1)
                .trim()

            for (const opcion of opciones) {

                if (Object.hasOwn(COLORES, opcion)) {
                    color = COLORES[opcion]
                }

                if (POSICIONES.includes(opcion)) {
                    posicion = opcion
                }
            }
        }
    }

    return {
        texto,
        color,
        posicion
    }
}

// ============================================================
// 📝 DIVIDIR TEXTO EN LÍNEAS
// ============================================================

const segmentadorSticker = new Intl.Segmenter('es', { granularity: 'grapheme' })
const grafemasSticker = texto => Array.from(segmentadorSticker.segment(String(texto)), x => x.segment)
const esEmojiSticker = texto => /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u.test(texto)
function partesSticker(texto) {
    const partes = []
    for (const g of grafemasSticker(texto)) {
        const emoji = esEmojiSticker(g)
        const anterior = partes.at(-1)
        if (!emoji && anterior && !anterior.emoji) anterior.texto += g
        else partes.push({ texto: g, emoji })
    }
    return partes
}
function fuenteSticker(tam, emoji) {
    return emoji
        ? `400 ${tam}px "${EMOJI_FONT}", "Noto Color Emoji", "Segoe UI Emoji", sans-serif`
        : `${FONT_WEIGHT} ${tam}px ${FONT === 'sans-serif' ? FONT : `"${FONT}"`}`
}
function medirSticker(ctx, texto, tam) {
    let width = 0
    for (const parte of partesSticker(texto)) {
        ctx.font = fuenteSticker(tam, parte.emoji)
        width += ctx.measureText(parte.texto).width
    }
    return width
}
function dibujarSticker(ctx, texto, x, y, tam) {
    let left = x - medirSticker(ctx, texto, tam) / 2
    ctx.textAlign = 'left'
    for (const parte of partesSticker(texto)) {
        ctx.font = fuenteSticker(tam, parte.emoji)
        const w = ctx.measureText(parte.texto).width
        // No aplicar contorno a los glifos de color.
        if (!parte.emoji) ctx.strokeText(parte.texto,left,y)
        ctx.fillText(parte.texto,left,y)
        left += w
    }
}

function dividirTexto(ctx, texto, maxWidth, tam) {

    const lineas = []

    for (const parrafo of texto.split('\n')) {

        let linea = ''

        for (const palabra of parrafo.split(/\s+/)) {

            const prueba = linea
                ? `${linea} ${palabra}`
                : palabra

            if (medirSticker(ctx, prueba, tam) <= maxWidth) {

                linea = prueba
                continue
            }

            if (linea) {

                lineas.push(linea)
                linea = ''
            }

            if (medirSticker(ctx, palabra, tam) <= maxWidth) {

                linea = palabra

            } else {

                for (const letra of grafemasSticker(palabra)) {

                    if (
                        medirSticker(ctx, linea + letra, tam) >
                        maxWidth
                    ) {

                        if (linea) lineas.push(linea)

                        linea = letra

                    } else {

                        linea += letra
                    }
                }
            }
        }

        if (linea) lineas.push(linea)
    }

    return lineas
}

// ============================================================
// 🎨 CREAR TEXTO TRANSPARENTE
// ============================================================

function crearTexto({ texto, color, posicion }) {

    const canvas = createCanvas(SIZE, SIZE)
    const ctx = canvas.getContext('2d')

    ctx.clearRect(0, 0, SIZE, SIZE)

    const maxWidth = 460
    const maxHeight = 230

    let fontSize = 76
    let lineas = []
    let lineHeight = 0

    while (fontSize >= 12) {

        ctx.font = fuenteSticker(fontSize, false)

        lineas = dividirTexto(ctx, texto, maxWidth, fontSize)

        lineHeight = fontSize * 1.15

        if (
            lineas.length * lineHeight <= maxHeight &&
            lineas.every(linea =>
                medirSticker(ctx, linea, fontSize) <= maxWidth
            )
        ) {

            break
        }

        fontSize -= 2
    }

    if (fontSize < 12 || !lineas.length) {
        throw new Error('MAX_TEXT')
    }

    ctx.font = fuenteSticker(fontSize, false)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    ctx.fillStyle = color

    ctx.strokeStyle =
        color === '#000000'
            ? '#FFFFFF'
            : '#000000'

    ctx.lineWidth = Math.max(
        3,
        fontSize * 0.12
    )

    const alturaTotal = lineas.length * lineHeight

    let inicioY

    switch (posicion) {

        case 'arriba':

            inicioY = 22 + lineHeight / 2
            break

        case 'centro':

            inicioY =
                (SIZE - alturaTotal) / 2 +
                lineHeight / 2

            break

        default:

            inicioY =
                SIZE - 22 - alturaTotal +
                lineHeight / 2

            break
    }

    for (let i = 0; i < lineas.length; i++) {

        const y = inicioY + i * lineHeight

        dibujarSticker(ctx, lineas[i], SIZE / 2, y, fontSize)
    }

    return canvas.toBuffer('image/png')
}

// ============================================================
// 🖼️ PROCESAR IMAGEN O STICKER ESTÁTICO
// ============================================================

async function procesarImagen(media, textoPNG) {

    // Primero normalizar el sticker a PNG.
    // Esto evita problemas al componer WebP directamente.

    const base = await sharp(media, {
        animated: false,
        limitInputPixels: 25000000
    })

        .rotate()

        .ensureAlpha()

        .resize(SIZE, SIZE, {
            fit: 'contain',
            background: {
                r: 0,
                g: 0,
                b: 0,
                alpha: 0
            }
        })

        .png()

        .toBuffer()

    // Aplicar texto en una segunda operación.

    return sharp(base)

        .composite([
            {
                input: textoPNG,
                top: 0,
                left: 0
            }
        ])

        .png()

        .toBuffer()
}

// ============================================================
// 🎞️ PROCESAR STICKERS WEBP Y GIF ANIMADOS
// ============================================================

async function procesarWebpAnimado(
    media,
    textoPNG,
    metadata
) {

    const paginas = Number(metadata.pages || 1)

    if (paginas > MAX_FRAMES) {
        throw new Error('MAX_FRAMES')
    }

    const delays = Array.from(
        { length: paginas },
        (_, i) => Math.max(
            20,
            Number(metadata.delay?.[i] || 100)
        )
    )

    const duracion = delays.reduce(
        (total, delay) => total + delay,
        0
    )

    if (duracion > MAX_DURATION * 1000) {
        throw new Error('MAX_DURATION')
    }

    // Sharp decodifica todos los fotogramas
    // como una imagen vertical.

    const { data, info } = await sharp(media, {
        animated: true,
        limitInputPixels: 70000000
    })

        .resize(SIZE, SIZE, {
            fit: 'contain',
            background: {
                r: 0,
                g: 0,
                b: 0,
                alpha: 0
            }
        })

        .ensureAlpha()

        .raw()

        .toBuffer({
            resolveWithObject: true
        })

    const ancho = info.width
    const alto = info.pageHeight ||
        Math.floor(info.height / paginas)

    const channels = info.channels

    if (
        ancho !== SIZE ||
        alto !== SIZE ||
        info.height !== alto * paginas ||
        channels !== 4
    ) {
        throw new Error('INVALID_FRAMES')
    }

    const frameSize = ancho * alto * channels

    const resultado = Buffer.alloc(
        frameSize * paginas
    )

    // Incorporar texto en cada fotograma.

    for (let i = 0; i < paginas; i++) {

        const frame = data.subarray(
            i * frameSize,
            (i + 1) * frameSize
        )

        const editado = await sharp(frame, {
            raw: {
                width: ancho,
                height: alto,
                channels
            }
        })

            .composite([
                {
                    input: textoPNG,
                    top: 0,
                    left: 0
                }
            ])

            .raw()

            .toBuffer()

        editado.copy(
            resultado,
            i * frameSize
        )
    }

    // Reconstruir el WebP conservando los tiempos
    // de cada fotograma.

    for (const quality of [85, 70, 55, 40, 25]) {

        const webp = await sharp(resultado, {
            raw: {
                width: ancho,
                height: alto * paginas,
                channels,
                pageHeight: alto
            }
        })

            .webp({
                quality,
                alphaQuality: 80,
                effort: 4,
                loop: metadata.loop ?? 0,
                delay: delays
            })

            .toBuffer()

        const comprobacion = await sharp(webp).metadata()

        if (Number(comprobacion.pages || 1) < 2) {
            throw new Error('ANIMATION_UNSUPPORTED')
        }

        if (webp.length <= 480 * 1024) {
            return webp
        }
    }

    throw new Error('STICKER_TOO_LARGE')
}

// ============================================================
// 🔍 ANALIZAR VIDEO
// ============================================================

async function analizarVideo(input) {

    if (!ffprobe?.path) {
        throw new Error('FFPROBE_MISSING')
    }

    const { stdout } = await exec(
        ffprobe.path,
        [
            '-v', 'error',
            '-show_format',
            '-show_streams',
            '-of', 'json',
            input
        ],
        {
            timeout: 15000,
            maxBuffer: 1024 * 1024
        }
    )

    const info = JSON.parse(stdout)

    const duration = Number(
        info.format?.duration || 0
    )

    const tieneVideo = info.streams?.some(stream =>
        stream.codec_type === 'video' &&
        !stream.disposition?.attached_pic
    )

    if (!tieneVideo) {
        throw new Error('INVALID_VIDEO')
    }

    if (
        !Number.isFinite(duration) ||
        duration <= 0
    ) {
        throw new Error('INVALID_VIDEO')
    }

    if (duration > MAX_DURATION) {
        console.log('[STICKER] Recorte automático a 8 segundos.');
    }

    return info
}

// ============================================================
// 🎞️ PROCESAR VIDEO CON TEXTO
// ============================================================

async function procesarVideo(media, textoPNG, tempDir) {
    if (!ffmpeg || !ffprobe?.path) throw new Error('FFMPEG_MISSING')
    const input = path.join(tempDir, 'entrada.media')
    const overlay = path.join(tempDir, 'texto.png')
    const output = path.join(tempDir, 'salida.webp')
    await fs.writeFile(input, media)
    const info = await analizarVideo(input)
    const stream = info.streams.find(v => v.codec_type === 'video' && !v.disposition?.attached_pic)
    if (textoPNG) await fs.writeFile(overlay, textoPNG)
    const inicio = Date.now()
    const rango = stream.color_range === 'pc' ? 'pc' : 'tv'
    const perfiles = [[15,75],[12,55],[10,40],[8,25]]
    const intentos = [{ bin: ffmpeg, source: input, index: stream.index, rango: null },
        { bin: ffmpeg, source: input, index: stream.index, rango }]
    // Un FFmpeg del sistema puede tener correcciones ausentes en el binario npm.
    intentos.push({ bin: 'ffmpeg', source: input, index: stream.index, rango })
    let ultimoError = null
    let convertido = false
    const ejecutar = (bin, args) => {
        const restante = 120000 - (Date.now() - inicio)
        if (restante <= 0) throw new Error('VIDEO_TIMEOUT')
        return exec(bin, args, {timeout: Math.min(45000, restante), maxBuffer: 1024*1024, killSignal: 'SIGKILL'})
    }
    const codec = stream.codec_name
    const bsf = codec === 'h264' ? 'h264_metadata' : codec === 'hevc' ? 'hevc_metadata' : null
    if (bsf) {
        const reparado = path.join(tempDir, 'color.mp4')
        try {
            await ejecutar(ffmpeg, ['-hide_banner','-loglevel','error','-nostdin','-y','-i',input,
                '-map',`0:${stream.index}`,'-t',String(MAX_DURATION),'-c:v','copy',
                '-bsf:v',`${bsf}=video_full_range_flag=${rango === 'pc' ? 1 : 0}`, '-color_range',rango,reparado])
            intentos.splice(2,0,{bin:ffmpeg,source:reparado,index:0,rango})
        } catch (error) {
            console.warn('[STICKER V2.2] No se pudo normalizar el encabezado de color.')
        }
    }
    for (const intento of intentos) {
        for (const [fps, quality] of perfiles) {
            const base = `[0:${intento.index}]fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,format=yuva420p,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1`
            const filtro = textoPNG ? `${base}[base];[base][1:v]overlay=0:0:format=yuv420:alpha=straight,format=yuva420p[v]` : `${base}[v]`
            try {
                await fs.rm(output,{force:true})
                await ejecutar(intento.bin, ['-hide_banner','-loglevel','error','-nostdin','-y',
                    ...(intento.rango ? ['-color_range',intento.rango] : []), '-i',intento.source,
                    ...(textoPNG ? ['-i',overlay] : []), '-filter_complex_threads','1','-filter_complex',filtro,
                    '-map','[v]','-an','-sn','-dn','-t',String(Math.min(MAX_DURATION,Number(info.format.duration))),
                    '-c:v','libwebp_anim','-quality',String(quality),'-compression_level','4','-loop','0','-threads','2',output])
                const webp = await fs.readFile(output)
                const meta = await sharp(webp).metadata()
                if (meta.format !== 'webp' || meta.width !== 512 || (meta.pageHeight || meta.height) !== 512) throw new Error('INVALID_STICKER')
                convertido = true
                if (webp.length <= 475*1024) return webp
            } catch (error) {
                ultimoError = error
                console.warn('[STICKER V2.2] Conversión alternativa:', String(error.stderr || error.code || error.message).slice(0,500))
                break
            }
        }
    }
    if (!convertido && ultimoError) throw ultimoError

    throw new Error('STICKER_TOO_LARGE')
}

// Agregar EXIF sin volver a codificar los fotogramas.
async function aplicarPack(webp, packname, author) {
    const meta = await sharp(webp).metadata()
    if (meta.format !== 'webp' || webp.toString('ascii',0,4) !== 'RIFF' || webp.toString('ascii',8,12) !== 'WEBP') throw new Error('INVALID_STICKER')
    const chunks = []
    let vp8x = null
    const chunk = (tag, data) => {
        const h = Buffer.alloc(8); h.write(tag,0,'ascii'); h.writeUInt32LE(data.length,4)
        return Buffer.concat([h,data,Buffer.alloc(data.length % 2)])
    }
    for (let i=12; i+8<=webp.length;) {
        const tag=webp.toString('ascii',i,i+4), n=webp.readUInt32LE(i+4), end=i+8+n+(n%2)
        if (end>webp.length) throw new Error('INVALID_STICKER')
        if (tag==='VP8X') vp8x=Buffer.from(webp.subarray(i+8,i+8+n))
        else if (tag!=='EXIF') chunks.push(webp.subarray(i,end))
        i=end
    }
    if (!vp8x) {
        vp8x=Buffer.alloc(10)
        vp8x[0]=(meta.hasAlpha?16:0)|(meta.pages>1?2:0)
        vp8x.writeUIntLE(meta.width-1,4,3)
        vp8x.writeUIntLE((meta.pageHeight || meta.height)-1,7,3)
    }
    if (vp8x.length!==10) throw new Error('INVALID_STICKER')
    vp8x[0] |= 8
    const json=Buffer.from(JSON.stringify({'sticker-pack-id':'whatsapp-bot','sticker-pack-name':String(packname).slice(0,128),'sticker-pack-publisher':String(author).slice(0,128),emojis:['🐾']}))
    const exif=Buffer.from([0x49,0x49,0x2a,0,8,0,0,0,1,0,0x41,0x57,7,0,0,0,0,0,22,0,0,0])
    exif.writeUInt32LE(json.length,14)
    const body=Buffer.concat([Buffer.from('WEBP'),chunk('VP8X',vp8x),...chunks,chunk('EXIF',Buffer.concat([exif,json]))])
    const head=Buffer.alloc(8); head.write('RIFF'); head.writeUInt32LE(body.length,4)
    return Buffer.concat([head,body])
}

async function imagenWebp(media, textoPNG) {
    const base = textoPNG ? await procesarImagen(media,textoPNG) : await sharp(media,{limitInputPixels:25000000}).rotate().resize(512,512,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).ensureAlpha().png().toBuffer()
    for (const quality of [85,65,45,25,10]) {
        const webp=await sharp(base).webp({quality,alphaQuality:70}).toBuffer()
        if(webp.length<=95*1024) return webp
    }
    throw new Error('STICKER_TOO_LARGE')
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    args = [],
    text,
    command = '',
    usedPrefix = '.'
}) => {

    if (!m.isGroup || !String(m.chat || "").endsWith("@g.us")) return

    command = command.toLowerCase()

    // ========================================================
    // 📚 MENÚ INDEPENDIENTE — .ss
    // ========================================================

    if (command === 'ss') {

        await m.reply(MENU.trim())

        return react(conn, m, '🐾')
    }

    // ========================================================
    // 📝 DETECTAR COMANDO
    // ========================================================

    const conTexto =
        /^(st|stickertexto|stickermeme|smeme)$/i.test(command)

    const input = String(
        text || args.join(' ')
    ).trim()

    const opciones = conTexto
        ? obtenerOpciones(input)
        : null

    const q = m.quoted || m

    const { tipo, msg } = obtenerMedia(q)

    // ========================================================
    // 🔒 BLOQUEAR CONTENIDO DE VER UNA VEZ
    // ========================================================

    if (esViewOnce(q, msg)) {

        return m.reply(
            '🔒 No se admite contenido de ver una vez.'
        )
    }

    // ========================================================
    // 📝 VALIDAR TEXTO
    // ========================================================

    if (conTexto && !opciones.texto) {

        return m.reply(

            '📝 Respondé a una imagen, video o sticker con:\n\n' +

            `*${usedPrefix}st No atomices JAJAJA*\n\n` +

            `📚 Menú: *${usedPrefix}ss*`

        )
    }

    if (
        conTexto &&
        Array.from(opciones.texto).length > MAX_TEXT
    ) {

        return m.reply(
            `❌ Máximo ${MAX_TEXT} caracteres.`
        )
    }

    // ========================================================
    // 🖼️ VALIDAR CONTENIDO
    // ========================================================

    const tieneMedia = Boolean(tipo)

    const tieneUrl =
        !conTexto && isUrl(args[0])

    if (!tieneMedia && !tieneUrl) {

        return m.reply(

            '🐉 Respondé a una imagen, video, GIF o sticker.\n\n' +

            `📚 Menú: *${usedPrefix}ss*`

        )
    }



    if (Number(msg.fileLength || 0) > MAX_SIZE) {

        return m.reply(
            '❌ El archivo supera los 20 MB.'
        )
    }

    // ========================================================
    // 🛡️ EVITAR SOBRECARGA
    // ========================================================

    if (processing.has(m.sender)) {
        return react(conn, m, '⏳')
    }

    if (processing.size >= MAX_CONCURRENT) {
        return react(conn, m, '⏳')
    }

    processing.add(m.sender)

    let tempDir = null

    try {

        await react(
            conn,
            m,
            conTexto ? '🎨' : '✂️'
        )

        let stiker

        const packname =
            global.packname || 'WhatsApp-Bot'

        const author =
            global.author || 'Anónimo🐼'

        // ====================================================
        // 🔗 STICKER DESDE URL
        // ====================================================

        if (!tieneMedia && tieneUrl) {

            stiker = await sticker(
                false,
                args[0],
                packname,
                author
            )

        } else {

            // ================================================
            // 📥 DESCARGAR CONTENIDO
            // ================================================

            const media = await descargarMedia(
                conn,
                m,
                q,
                tipo,
                msg
            )

            if (!media.length) {
                throw new Error('INVALID_MEDIA')
            }

            if (media.length > MAX_SIZE) {

                return m.reply(
                    '❌ El archivo supera los 20 MB.'
                )
            }

            console.log(
                '[STICKER] Tipo:', tipo,
                '| Tamaño:', media.length
            )

            // ================================================
            // 🔍 DETECTAR FORMATO REAL
            // ================================================

            const esVideo = tipo === 'videoMessage'

            let metadata = null

            if (!esVideo) {

                metadata = await sharp(media, {
                    limitInputPixels: 70000000
                }).metadata()
            }

            const esAnimado =
                Number(metadata?.pages || 1) > 1

            // Validar duración de imágenes animadas.

            if (esAnimado && metadata.delay) {

                const duracion = metadata.delay.reduce(
                    (total, delay) =>
                        total + Number(delay || 100),
                    0
                )

                if (duracion > MAX_DURATION * 1000) {
                    throw new Error('MAX_DURATION')
                }
            }

            // ================================================
            // ✂️ STICKER NORMAL — .s
            // ================================================

            const textoPNG = conTexto ? crearTexto(opciones) : null
            let resultado
            if (esVideo) {
                tempDir = await fs.mkdtemp(path.join(os.tmpdir(),'whatsapp-sticker-'))
                resultado = await procesarVideo(media,textoPNG,tempDir)
            } else if (esAnimado) {
                const transparente = textoPNG || await sharp({create:{width:512,height:512,channels:4,background:{r:0,g:0,b:0,alpha:0}}}).png().toBuffer()
                resultado = await procesarWebpAnimado(media,transparente,metadata)
            } else {
                resultado = await imagenWebp(media,textoPNG)
            }
            stiker = await aplicarPack(resultado,packname,author)
        }

        // ====================================================
        // 📤 ENVIAR STICKER FINAL
        // ====================================================

        if (
            !(stiker instanceof Uint8Array) ||
            !stiker.length
        ) {

            throw new Error('INVALID_STICKER')
        }

        stiker = Buffer.from(stiker)

        // Enviar directamente como sticker.
        // Evita conversiones adicionales de sendFile.

        await conn.sendMessage(
            m.chat,
            {
                sticker: stiker
            },
            {
                quoted: m
            }
        )

        await react(conn, m, '✅')

        console.log(
            `[STICKER] .${command} enviado correctamente.`
        )

    } catch (error) {

        console.error(
            '[STICKER] ERROR:',
            error.stderr ||
            error.stack ||
            error.message ||
            error
        )

        await react(conn, m, '❌')

        switch (error.message) {

            case 'MAX_DURATION':

                return m.reply(
                    '☁️ Máximo 8 segundos de duración.'
                )

            case 'MAX_TEXT':

                return m.reply(
                    '❌ El texto es demasiado largo.'
                )

            case 'MAX_FRAMES':

                return m.reply(
                    '❌ El sticker tiene demasiados fotogramas.'
                )

            case 'STICKER_TOO_LARGE':

                return m.reply(
                    '❌ El sticker es demasiado pesado.'
                )

            case 'ANIMATION_UNSUPPORTED':

            case 'INVALID_FRAMES':

                return m.reply(
                    '❌ No pude conservar la animación del sticker.'
                )

            case 'FFMPEG_MISSING':

            case 'FFPROBE_MISSING':

                return m.reply(
                    '❌ Faltan dependencias multimedia.'
                )

            case 'INVALID_VIDEO':

            case 'INVALID_MEDIA':

                return m.reply(
                    '❌ No pude descargar o procesar el archivo.'
                )

            default:

                return m.reply(
                    '⚡ Error al generar el sticker.'
                )
        }

    } finally {

        // ====================================================
        // 🗑️ LIMPIEZA AUTOMÁTICA
        // ====================================================

        if (tempDir) {

            await fs.rm(tempDir, {
                recursive: true,
                force: true
            }).catch(() => {})
        }

        processing.delete(m.sender)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [
    'ss',
    's',
    'sticker',
    'stiker',
    'st <texto>',
    'stickertexto <texto>',
    'stickermeme <texto>',
    'smeme <texto>'
]

handler.tags = ['sticker']

handler.command =
    /^(ss|s|sticker|stiker|st|stickertexto|stickermeme|smeme)$/i

handler.group = true

export default handler
