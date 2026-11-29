/**
 * 📂 plugins/sticker-audio.js
 * 🤖 whatsapp-bot — SOUND STICKER
 *
 * 🎬 Video a sticker animado con sonido
 * 🔊 Audio integrado mediante protocolo WhatsApp
 * 🔗 Compatible con enlaces directos de YouTube
 * 👥 Solo grupos
 * ♾️ Sin cooldown
 * 🌐 Sin APIs externas
 *
 * ⚠️ Soporte experimental de stickers con audio.
 */

import {
    proto,
    prepareWAMessageMedia
} from '@whiskeysockets/baileys'

import ffmpeg from 'ffmpeg-static'
import ffprobe from 'ffprobe-static'
import ytdlp from 'youtube-dl-exec'
import sharp from 'sharp'

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'

const exec = promisify(execFile)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxDuration: 8,
    maxInput: 25 * 1024 * 1024,
    maxSticker: 480 * 1024,
    maxAudio: 900 * 1024,
    maxConcurrent: 2,
    timeout: 120000,
    size: 512
}

const processing = new Set()

const COOKIES_PATH = path.resolve(
    process.cwd(),
    'cookies.txt'
)

const PATCH_KEY = Symbol.for(
    'whatsapp-bot.sound-sticker.patch.v1'
)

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
╭━━━〔 🔊 SOUND STICKER 〕━━━⬣
┃
┃ 🎬 Video a sticker con sonido
┃
┣━━━〔 MODO DE USO 〕━━━⬣
┃
┃ 📌 Citá un video con:
┃ ${prefix}su
┃
┃ 📌 Enviá un video con el texto:
┃ ${prefix}su
┃
┃ 📌 También mediante YouTube:
┃ ${prefix}su enlace
┃
┣━━━〔 INFORMACIÓN 〕━━━⬣
┃
┃ ⏱️ Duración: primeros 8 segundos
┃ 📦 Video máximo: 25 MB
┃ 🎨 Resolución: 512 × 512
┃ 🔊 Audio integrado
┃ ♾️ Sin cooldown
┃ ⚠️ Función experimental
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣
`.trim()
}

// ============================================================
// 📦 PROTOBUF — CODIFICACIÓN BINARIA
// ============================================================

function varint(value) {
    let number = BigInt(value)
    const bytes = []

    while (number > 127n) {
        bytes.push(
            Number((number & 127n) | 128n)
        )

        number >>= 7n
    }

    bytes.push(Number(number))

    return Buffer.from(bytes)
}

function campoBytes(numero, contenido) {
    const buffer = Buffer.from(contenido)

    return Buffer.concat([
        varint(numero * 8 + 2),
        varint(buffer.length),
        buffer
    ])
}

function campoNumero(numero, valor) {
    return Buffer.concat([
        varint(numero * 8),
        varint(valor)
    ])
}

// ============================================================
// 🔑 IDENTIFICAR STICKER
// ============================================================

function identificarSticker(sticker) {

    if (
        !sticker ||
        !sticker.fileSha256 ||
        !sticker.mediaKey
    ) {
        return null
    }

    return createHash('sha256')
        .update(Buffer.from(sticker.fileSha256))
        .update(Buffer.from(sticker.mediaKey))
        .digest('hex')
}

// ============================================================
// 🛠️ PARCHE DE PROTOBUF
// ============================================================

function instalarParche() {

    if (proto.Message[PATCH_KEY]) {
        return proto.Message[PATCH_KEY]
    }

    const encodeOriginal = proto.Message.encode

    const pendientes = new Map()

    proto.Message.encode = function (
        mensaje,
        writer
    ) {

        const sticker = mensaje
            ? mensaje.stickerMessage
            : null

        const id = identificarSticker(sticker)

        const pendiente = id
            ? pendientes.get(id)
            : null

        if (!pendiente) {
            return encodeOriginal.call(
                this,
                mensaje,
                writer
            )
        }

        if (Date.now() > pendiente.expires) {

            pendientes.delete(id)

            return encodeOriginal.call(
                this,
                mensaje,
                writer
            )
        }

        // Codificar el sticker original.

        const stickerOriginal = Buffer.from(
            proto.Message.StickerMessage
                .encode(sticker)
                .finish()
        )

        // Codificar el audio original.

        const audioOriginal = Buffer.from(
            proto.Message.AudioMessage
                .encode(pendiente.audio)
                .finish()
        )

        // Agregar los campos nuevos:
        // 24 = 0
        // 26 = AudioMessage

        const stickerConAudio = Buffer.concat([
            stickerOriginal,
            campoNumero(24, 0),
            campoBytes(26, audioOriginal)
        ])

        // Message.stickerMessage = campo 26

        const mensajeInterno = campoBytes(
            26,
            stickerConAudio
        )

        // FutureProofMessage.message = campo 1

        const wrapper = campoBytes(
            1,
            mensajeInterno
        )

        // Message.audioStickerMessage = campo 134

        const soundSticker = campoBytes(
            134,
            wrapper
        )

        // Conservar el resto de metadatos.

        const mensajeBase = Object.assign(
            {},
            mensaje
        )

        delete mensajeBase.stickerMessage
        delete mensajeBase.audioStickerMessage

        const resultado = encodeOriginal.call(
            this,
            mensajeBase,
            writer
        )

        // Añadir protobuf al writer actual.
        // Conserva también las codificaciones anidadas.

        if (
            typeof resultado._push !== 'function'
        ) {
            throw new Error('WRITER_INCOMPATIBLE')
        }

        resultado._push(
            function (value, buffer, offset) {
                buffer.set(value, offset)
            },
            soundSticker.length,
            soundSticker
        )

        pendiente.encoded = true

        if (!pendiente.logged) {

            pendiente.logged = true

            console.log(
                '[SU] Sticker con audio codificado.'
            )
        }

        return resultado
    }

    const estado = {
        pendientes
    }

    Object.defineProperty(
        proto.Message,
        PATCH_KEY,
        {
            value: estado,
            configurable: false
        }
    )

    console.log(
        '[SU] Parche Sound Sticker instalado.'
    )

    return estado
}

// ============================================================
// 🔍 VALIDAR YOUTUBE
// ============================================================

function obtenerYouTubeURL(texto) {

    try {

        const url = new URL(texto)

        if (
            url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            url.port
        ) {
            return null
        }

        const host = url.hostname.toLowerCase()

        let id = null

        if (host === 'youtu.be') {

            id = url.pathname
                .split('/')
                .filter(Boolean)[0]

        } else if (
            [
                'youtube.com',
                'www.youtube.com',
                'm.youtube.com',
                'music.youtube.com'
            ].includes(host)
        ) {

            if (url.pathname === '/watch') {

                id = url.searchParams.get('v')

            } else {

                const partes = url.pathname
                    .split('/')
                    .filter(Boolean)

                if (
                    ['shorts', 'live', 'embed']
                        .includes(partes[0])
                ) {
                    id = partes[1]
                }
            }
        }

        if (
            !id ||
            !/^[a-zA-Z0-9_-]{11}$/.test(id)
        ) {
            return null
        }

        return (
            'https://www.youtube.com/watch?v=' +
            id
        )

    } catch {
        return null
    }
}

// ============================================================
// 🍪 COMPROBAR COOKIES
// ============================================================

async function obtenerCookies() {

    try {

        const stat = await fs.stat(COOKIES_PATH)

        if (
            stat.isFile() &&
            stat.size > 0
        ) {
            return COOKIES_PATH
        }

    } catch {}

    return null
}

// ============================================================
// 📥 DESCARGAR VIDEO DE YOUTUBE
// ============================================================

async function descargarEnlace(texto, folder) {

    const url = obtenerYouTubeURL(texto)

    if (!url) {
        throw new Error('INVALID_URL')
    }

    const opciones = {

        format:
            'b[height<=480][ext=mp4]/' +
            'bv[height<=480]+ba/' +
            'b[height<=480]',

        output: path.join(
            folder,
            'source.%(ext)s'
        ),

        mergeOutputFormat: 'mp4',

        ffmpegLocation: ffmpeg,

        jsRuntimes: `node:${process.execPath}`,

        noPlaylist: true,

        noWarnings: true,

        noProgress: true,

        socketTimeout: 15,

        retries: 1,

        fragmentRetries: 2,

        maxFilesize: '25M',

        matchFilter:
            'duration <= 120 & !is_live'
    }

    const cookies = await obtenerCookies()

    if (cookies) {

        opciones.cookies = cookies

        console.log(
            '[SU] Autenticación disponible.'
        )
    }

    console.log(
        '[SU] Descargando video de YouTube.'
    )

    await ytdlp(url, opciones, {
        timeout: CONFIG.timeout,
        killSignal: 'SIGKILL'
    })

    const archivos = await fs.readdir(folder)

    const archivo = archivos.find(nombre =>
        /^source\.(mp4|webm|mkv|mov)$/i
            .test(nombre)
    )

    if (!archivo) {
        throw new Error('DOWNLOAD_FAILED')
    }

    const source = path.join(folder, archivo)

    const stat = await fs.stat(source)

    if (
        !stat.size ||
        stat.size > CONFIG.maxInput
    ) {
        throw new Error('INPUT_TOO_LARGE')
    }

    return source
}

// ============================================================
// 📱 DETECTAR VIDEO CITADO O ENVIADO
// ============================================================

function obtenerMedia(m) {

    const q = m.quoted || m

    const msg = q.msg || {}

    const message = q.message || {}

    const mime = String(
        msg.mimetype ||
        q.mimetype ||
        (message.videoMessage
            ? message.videoMessage.mimetype
            : '') ||
        ''
    )

    if (
        q.viewOnce ||
        msg.viewOnce ||
        message.viewOnceMessage ||
        message.viewOnceMessageV2
    ) {
        throw new Error('VIEW_ONCE')
    }

    const tipo = String(
        q.mtype ||
        q.mediaType ||
        ''
    )

    if (
        /^video\//i.test(mime) ||
        tipo === 'videoMessage' ||
        message.videoMessage
    ) {
        return q
    }

    return null
}

// ============================================================
// 📥 DESCARGAR VIDEO DE WHATSAPP
// ============================================================

async function descargarMedia(
    conn,
    media,
    folder
) {

    let buffer

    if (typeof media.download === 'function') {

        buffer = await media.download()

    } else if (
        typeof conn.downloadM === 'function' &&
        media.msg
    ) {

        buffer = await conn.downloadM(
            media.msg,
            'video'
        )
    }

    if (!buffer) {
        throw new Error('DOWNLOAD_FAILED')
    }

    buffer = Buffer.from(buffer)

    if (
        !buffer.length ||
        buffer.length > CONFIG.maxInput
    ) {
        throw new Error('INPUT_TOO_LARGE')
    }

    const source = path.join(
        folder,
        'source.mp4'
    )

    await fs.writeFile(
        source,
        buffer
    )

    return source
}

// ============================================================
// 🔎 ANALIZAR VIDEO
// ============================================================

async function analizarVideo(source) {

    const resultado = await exec(
        ffprobe.path,
        [
            '-v', 'error',
            '-show_streams',
            '-show_format',
            '-of', 'json',
            source
        ],
        {
            timeout: 30000,
            maxBuffer: 2 * 1024 * 1024
        }
    )

    const data = JSON.parse(
        resultado.stdout
    )

    const streams = Array.isArray(data.streams)
        ? data.streams
        : []

    const video = streams.find(stream =>
        stream.codec_type === 'video' &&
        !(
            stream.disposition &&
            stream.disposition.attached_pic
        )
    )

    const audio = streams.find(stream =>
        stream.codec_type === 'audio'
    )

    if (!video) {
        throw new Error('NO_VIDEO')
    }

    if (!audio) {
        throw new Error('NO_AUDIO')
    }

    const duration = Number(
        data.format
            ? data.format.duration
            : video.duration
    )

    if (
        !Number.isFinite(duration) ||
        duration <= 0
    ) {
        throw new Error('INVALID_DURATION')
    }

    return {
        duration: Math.min(
            duration,
            CONFIG.maxDuration
        ),

        videoIndex: video.index,

        audioIndex: audio.index
    }
}

// ============================================================
// 🎬 CREAR WEBP ANIMADO
// ============================================================

async function crearSticker(
    source,
    folder,
    info
) {

    const output = path.join(
        folder,
        'sticker.webp'
    )

    const perfiles = [
        { fps: 15, quality: 75 },
        { fps: 12, quality: 65 },
        { fps: 10, quality: 50 },
        { fps: 8, quality: 40 },
        { fps: 6, quality: 25 }
    ]

    for (const perfil of perfiles) {

        await fs.rm(output, {
            force: true
        })

        const filtro = [
            `fps=${perfil.fps}`,

            'scale=512:512:' +
            'force_original_aspect_ratio=decrease',

            'format=rgba',

            'pad=512:512:' +
            '(ow-iw)/2:(oh-ih)/2:' +
            'color=black@0'
        ].join(',')

        await exec(
            ffmpeg,
            [
                '-hide_banner',
                '-loglevel', 'error',

                '-y',
                '-i', source,

                '-t', String(info.duration),

                '-map', `0:${info.videoIndex}`,

                '-vf', filtro,

                '-an',
                '-sn',
                '-dn',

                '-c:v', 'libwebp_anim',

                '-lossless', '0',

                '-quality',
                String(perfil.quality),

                '-compression_level', '4',

                '-loop', '0',

                '-threads', '2',

                output
            ],
            {
                timeout: CONFIG.timeout,
                maxBuffer: 2 * 1024 * 1024
            }
        )

        const stat = await fs.stat(output)

        if (
            !stat.size ||
            stat.size > CONFIG.maxSticker
        ) {

            console.log(
                '[SU] Reduciendo tamaño del WebP.'
            )

            continue
        }

        const buffer = await fs.readFile(output)

        const metadata = await sharp(buffer, {
            animated: true
        }).metadata()

        if (
            metadata.format !== 'webp' ||
            metadata.width !== 512 ||
            !metadata.pages ||
            metadata.pages < 2
        ) {
            continue
        }

        console.log(
            '[SU] WebP: ' +
            `${metadata.pages} fotogramas | ` +
            `${(buffer.length / 1024).toFixed(2)} KB`
        )

        const duracionWebp =
            Array.isArray(metadata.delay)
                ? metadata.delay.reduce(
                    (total, value) =>
                        total + value,
                    0
                ) / 1000
                : info.duration

        return {
            buffer,

            duration:
                duracionWebp > 0
                    ? duracionWebp
                    : info.duration
        }
    }

    throw new Error('STICKER_TOO_LARGE')
}

// ============================================================
// 🔊 EXTRAER AUDIO OGG OPUS
// ============================================================

async function crearAudio(
    source,
    folder,
    info,
    duration
) {

    const output = path.join(
        folder,
        'audio.ogg'
    )

    await exec(
        ffmpeg,
        [
            '-hide_banner',
            '-loglevel', 'error',

            '-y',
            '-i', source,

            '-map', `0:${info.audioIndex}`,

            '-t', String(duration),

            '-vn',
            '-sn',
            '-dn',

            '-af', 'apad',

            '-c:a', 'libopus',

            '-b:a', '64k',

            '-ar', '48000',

            '-ac', '1',

            '-application', 'audio',

            '-threads', '2',

            '-f', 'ogg',

            output
        ],
        {
            timeout: 60000,
            maxBuffer: 2 * 1024 * 1024
        }
    )

    const stat = await fs.stat(output)

    if (
        !stat.size ||
        stat.size > CONFIG.maxAudio
    ) {
        throw new Error('INVALID_AUDIO')
    }

    const buffer = await fs.readFile(output)

    if (
        buffer.toString('ascii', 0, 4) !== 'OggS'
    ) {
        throw new Error('INVALID_AUDIO')
    }

    console.log(
        '[SU] Audio Opus: ' +
        `${(buffer.length / 1024).toFixed(2)} KB`
    )

    return buffer
}

// ============================================================
// 🚀 ENVIAR STICKER CON AUDIO INTEGRADO
// ============================================================

async function enviarSoundSticker(
    conn,
    m,
    sticker,
    audio,
    duration
) {

    if (
        typeof prepareWAMessageMedia !== 'function' ||
        typeof conn.waUploadToServer !== 'function' ||
        typeof conn.relayMessage !== 'function'
    ) {
        throw new Error('BAILEYS_INCOMPATIBLE')
    }

    const estado = instalarParche()

    console.log(
        '[SU] Subiendo audio a WhatsApp.'
    )

    const audioMedia =
        await prepareWAMessageMedia(
            {
                audio,

                mimetype:
                    'audio/ogg; codecs=opus',

                ptt: false,

                seconds: Math.max(
                    1,
                    Math.ceil(duration)
                )
            },
            {
                upload: conn.waUploadToServer
            }
        )

    if (!audioMedia.audioMessage) {
        throw new Error('AUDIO_UPLOAD_FAILED')
    }

    console.log(
        '[SU] Subiendo sticker a WhatsApp.'
    )

    const stickerMedia =
        await prepareWAMessageMedia(
            {
                sticker
            },
            {
                upload: conn.waUploadToServer
            }
        )

    const stickerMessage =
        stickerMedia.stickerMessage

    if (!stickerMessage) {
        throw new Error('STICKER_UPLOAD_FAILED')
    }

    stickerMessage.isAnimated = true
    stickerMessage.width = 512
    stickerMessage.height = 512

    estado.pendientes.forEach((value, key) => {

        if (value.expires < Date.now()) {
            estado.pendientes.delete(key)
        }
    })

    const id = identificarSticker(
        stickerMessage
    )

    if (!id) {
        throw new Error('INVALID_STICKER_ID')
    }

    const pendiente = {

        audio: audioMedia.audioMessage,

        expires: Date.now() + 180000,

        encoded: false,

        logged: false
    }

    estado.pendientes.set(
        id,
        pendiente
    )

    try {

        // Se conserva stickerMessage para que
        // Baileys detecte mediatype="sticker".

        await conn.relayMessage(
            m.chat,
            {
                stickerMessage
            },
            {}
        )

        if (!pendiente.encoded) {
            throw new Error('ENCODE_NOT_TRIGGERED')
        }

        console.log(
            '[SU] Sound Sticker enviado.'
        )

    } finally {

        estado.pendientes.delete(id)
    }
}

// ============================================================
// 🚨 ERRORES
// ============================================================

function obtenerError(error) {

    const mensaje = String(
        error.message || ''
    )

    switch (mensaje) {

        case 'NO_AUDIO':
            return '❌ El video no tiene sonido.'

        case 'NO_VIDEO':
            return '❌ El archivo no contiene video.'

        case 'VIEW_ONCE':
            return '❌ No se admiten videos de una sola visualización.'

        case 'INPUT_TOO_LARGE':
            return '⚠️ El video supera los 25 MB.'

        case 'INVALID_URL':
            return '⚠️ Ingresá un enlace válido de YouTube.'

        case 'STICKER_TOO_LARGE':
            return '❌ No se pudo comprimir el sticker.'

        case 'WRITER_INCOMPATIBLE':

        case 'BAILEYS_INCOMPATIBLE':

        case 'ENCODE_NOT_TRIGGERED':
            return '⚠️ Tu versión de Baileys no es compatible con este método.'

        case 'DOWNLOAD_FAILED':
            return '❌ No se pudo descargar el video.'
    }

    if (
        /sign in|not a bot|cookies/i.test(
            mensaje
        )
    ) {
        return '❌ YouTube requiere autenticación.'
    }

    return '❌ No se pudo crear el sticker con sonido.'
}

// ============================================================
// 🎯 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text = '',
    args = [],
    usedPrefix = '.'
}) => {

    if (!m.isGroup) return

    const sender = m.sender

    const entrada = String(
        text || args.join(' ') || ''
    ).trim()

    let media

    try {

        media = obtenerMedia(m)

    } catch (error) {

        return conn.reply(
            m.chat,
            obtenerError(error),
            m
        )
    }

    if (
        /^(menu|menú|ayuda)$/i.test(entrada) ||
        (!media && !entrada)
    ) {

        return conn.reply(
            m.chat,
            menu(usedPrefix),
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

    let folder = null

    try {

        if (!ffmpeg || !ffprobe.path) {
            throw new Error('FFMPEG_MISSING')
        }

        await react(conn, m, '🔊')

        folder = await fs.mkdtemp(
            path.join(
                os.tmpdir(),
                'whatsapp-su-'
            )
        )

        let source

        if (entrada) {

            source = await descargarEnlace(
                entrada,
                folder
            )

        } else {

            source = await descargarMedia(
                conn,
                media,
                folder
            )
        }

        const info = await analizarVideo(
            source
        )

        console.log(
            `[SU] Duración: ${info.duration}s`
        )

        const sticker = await crearSticker(
            source,
            folder,
            info
        )

        const audio = await crearAudio(
            source,
            folder,
            info,
            sticker.duration
        )

        await enviarSoundSticker(
            conn,
            m,
            sticker.buffer,
            audio,
            sticker.duration
        )

        await react(conn, m, '✅')

    } catch (error) {

        const mensaje = String(
            error.message || ''
        )

        // Evitar imprimir cookies o enlaces
        // privados en la consola.

        const seguro = mensaje
            .replace(
                /https?:\/\/[^\s]+/gi,
                '[URL OCULTA]'
            )
            .slice(0, 1500)

        console.error(
            '[SU] ERROR:',
            seguro
        )

        if (
            error.output &&
            error.output.statusCode === 428
        ) {
            return
        }

        await react(conn, m, '❌')

        await conn.reply(
            m.chat,
            obtenerError(error),
            m
        )

    } finally {

        processing.delete(sender)

        if (folder) {

            try {

                await fs.rm(folder, {
                    recursive: true,
                    force: true
                })

            } catch {}
        }
    }
}

// ============================================================
// ⚙️ REGISTRO
// ============================================================

handler.help = ['su']

handler.tags = ['sticker']

handler.command =
    /^(su|stickeraudio|soundsticker|suaudio)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
