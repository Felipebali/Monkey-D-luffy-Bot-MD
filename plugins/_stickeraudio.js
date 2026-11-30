/**
 * 📂 plugins/sticker-audio.js
 * 🤖 WHATSAPP-BOT — SOUND STICKER V2
 *
 * 🎬 Sticker animado con sonido
 * 🔊 Audio integrado
 * 🔗 YouTube / Shorts / YouTube Music
 * 📱 Videos enviados o citados
 * 👥 Solo grupos
 * ♾️ Sin cooldown
 * 🔑 Sin API Key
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
    maxYoutubeDuration: 420,
    maxInput: 25 * 1024 * 1024,
    maxSticker: 480 * 1024,
    maxAudio: 900 * 1024,
    maxConcurrent: 2,
    timeout: 120000,
    downloadTimeout: 180000,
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
╭━━━〔 🔊 SOUND STICKER V2 〕━━━⬣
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
┃ 📌 Mediante YouTube:
┃ ${prefix}su enlace
┃
┃ 📌 Compatible con:
┃ • YouTube
┃ • YouTube Shorts
┃ • YouTube Music
┃ • Videos de WhatsApp
┃
┣━━━〔 INFORMACIÓN 〕━━━⬣
┃
┃ ⏱️ Sticker: primeros 8 segundos
┃ 🎬 YouTube: hasta 7 minutos
┃ 📦 Video máximo: 25 MB
┃ 🎨 Resolución: 512 × 512
┃ 🔊 Audio integrado
┃ ♾️ Sin cooldown
┃ 🔑 Sin API Key
┃ ⚠️ Función experimental
┃
╰━━━〔 🐼 WHATSAPP-BOT 〕━━━⬣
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

        const stickerOriginal = Buffer.from(
            proto.Message.StickerMessage
                .encode(sticker)
                .finish()
        )

        const audioOriginal = Buffer.from(
            proto.Message.AudioMessage
                .encode(pendiente.audio)
                .finish()
        )

        const stickerConAudio = Buffer.concat([
            stickerOriginal,
            campoNumero(24, 0),
            campoBytes(26, audioOriginal)
        ])

        const mensajeInterno = campoBytes(
            26,
            stickerConAudio
        )

        const wrapper = campoBytes(
            1,
            mensajeInterno
        )

        const soundSticker = campoBytes(
            134,
            wrapper
        )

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

        if (
            typeof resultado._push !== 'function'
        ) {
            throw new Error(
                'WRITER_INCOMPATIBLE'
            )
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
// 🔍 VALIDAR ENLACES DE YOUTUBE
// ============================================================

function obtenerYouTubeURL(texto) {

    try {

        const entrada = String(texto || '')
            .trim()

        const encontrado = entrada.match(
            /https?:\/\/[^\s<>]+/i
        )

        const enlace = encontrado
            ? encontrado[0]
            : entrada

        const url = new URL(
            enlace.replace(/[),.!]+$/, '')
        )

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
// 🍪 COOKIES OPCIONALES
// ============================================================

async function obtenerCookies() {

    try {

        const stat = await fs.stat(
            COOKIES_PATH
        )

        if (
            stat.isFile() &&
            stat.size > 0
        ) {
            await fs.access(COOKIES_PATH)

            return COOKIES_PATH
        }

    } catch {}

    return null
}

// ============================================================
// 🧹 LIMPIAR DESCARGAS INCOMPLETAS
// ============================================================

async function limpiarDescargas(folder) {

    const archivos = await fs.readdir(folder)

    for (const archivo of archivos) {

        if (
            archivo.startsWith('source.')
        ) {
            await fs.rm(
                path.join(folder, archivo),
                {
                    force: true,
                    recursive: true
                }
            )
        }
    }
}

// ============================================================
// 🔒 SANITIZAR ERRORES
// ============================================================

function detalleError(error) {

    return String(
        error.stderr ||
        error.message ||
        error ||
        'Error desconocido'
    )
        .replace(
            /https?:\/\/[^\s]+/gi,
            '[URL OCULTA]'
        )
        .replace(
            /(?:cookie|authorization):[^\r\n]*/gi,
            '[DATO OCULTO]'
        )
        .slice(0, 1800)
}

// ============================================================
// 📥 YOUTUBE DOWNLOADER V2
// ============================================================

async function descargarEnlace(texto, folder) {

    const url = obtenerYouTubeURL(texto)

    if (!url) {
        throw new Error('INVALID_URL')
    }

    const cookies = await obtenerCookies()

    const formatoCompleto =
        'b[height<=480][ext=mp4][acodec!=none]/' +
        'bv[height<=480][ext=mp4]+ba[ext=m4a]/' +
        'bv[height<=480]+ba/' +
        'b[height<=480][acodec!=none]'

    const formatoLigero =
        'b[height<=360][ext=mp4][acodec!=none]/' +
        'bv[height<=360]+ba/' +
        'b[height<=360][acodec!=none]'

    const intentos = [

        {
            nombre: 'Descarga parcial sin cookies',
            format: formatoCompleto,
            parcial: true,
            cookies: null
        },

        {
            nombre: 'Descarga normal sin cookies',
            format: formatoLigero,
            parcial: false,
            cookies: null
        }
    ]

    if (cookies) {

        intentos.push({

            nombre: 'Descarga parcial con cookies',
            format: formatoCompleto,
            parcial: true,
            cookies

        })

        intentos.push({

            nombre: 'Descarga normal con cookies',
            format: formatoLigero,
            parcial: false,
            cookies

        })

    } else {

        intentos.push({

            nombre: 'Formato alternativo sin cookies',
            format: formatoCompleto,
            parcial: false,
            cookies: null

        })
    }

    const inicio = Date.now()

    let ultimoError = null

    let requiereAutenticacion = false

    let limiteDuracion = false

    let archivoGrande = false

    for (
        let i = 0;
        i < intentos.length;
        i++
    ) {

        const restante =
            CONFIG.downloadTimeout -
            (Date.now() - inicio)

        if (restante <= 0) {
            break
        }

        const intento = intentos[i]

        try {

            await limpiarDescargas(folder)

            const opciones = {

                format: intento.format,

                output: path.join(
                    folder,
                    'source.%(ext)s'
                ),

                mergeOutputFormat: 'mp4',

                ffmpegLocation: ffmpeg,

                jsRuntimes:
                    `node:${process.execPath}`,

                noPlaylist: true,

                noProgress: true,

                socketTimeout: 15,

                retries: 1,

                fragmentRetries: 2,

                concurrentFragments: 2,

                maxFilesize: '25M',

                matchFilter:
                    'duration <= ' +
                    CONFIG.maxYoutubeDuration +
                    ' & !is_live'
            }

            // Intentar descargar solamente
            // los primeros ocho segundos.

            if (intento.parcial) {

                opciones.downloadSections =
                    '*00:00:00-00:00:08'

                opciones.forceKeyframesAtCuts =
                    true
            }

            // Cookies únicamente como alternativa.

            if (intento.cookies) {

                opciones.cookies =
                    intento.cookies
            }

            console.log(
                `[SU-YOUTUBE] Intento ${i + 1}` +
                `/${intentos.length} | ` +
                intento.nombre
            )

            const resultado = await ytdlp(
                url,
                opciones,
                {
                    timeout: Math.min(
                        restante,
                        60000
                    ),

                    killSignal: 'SIGKILL'
                }
            )

            const salida = String(
                resultado || ''
            )

            if (
                /does not pass filter|does not match filter/i
                    .test(salida)
            ) {
                limiteDuracion = true

                throw new Error(
                    'YOUTUBE_DURATION'
                )
            }

            const archivos =
                await fs.readdir(folder)

            const candidatos = archivos.filter(
                nombre =>
                    /^source\.(mp4|webm|mkv|mov)$/i
                        .test(nombre)
            )

            if (!candidatos.length) {
                throw new Error(
                    'DOWNLOAD_FAILED'
                )
            }

            for (const archivo of candidatos) {

                const source = path.join(
                    folder,
                    archivo
                )

                const stat =
                    await fs.stat(source)

                if (!stat.size) {
                    continue
                }

                if (
                    stat.size > CONFIG.maxInput
                ) {
                    archivoGrande = true

                    continue
                }

                // Validar que realmente tenga
                // video y audio.

                try {

                    await analizarVideo(source)

                } catch (error) {

                    ultimoError = error

                    console.error(
                        '[SU-YOUTUBE] Archivo inválido:',
                        detalleError(error)
                    )

                    continue
                }

                console.log(
                    '[SU-YOUTUBE] Descarga correcta | ' +
                    (stat.size / 1024 / 1024)
                        .toFixed(2) +
                    ' MB'
                )

                return source
            }

            throw new Error(
                archivoGrande
                    ? 'INPUT_TOO_LARGE'
                    : 'DOWNLOAD_FAILED'
            )

        } catch (error) {

            ultimoError = error

            const detalle =
                detalleError(error)

            console.error(
                `[SU-YOUTUBE] Intento ${i + 1}:`,
                detalle
            )

            if (
                /ENOSPC|no space left/i
                    .test(detalle)
            ) {
                throw new Error('ENOSPC')
            }

            if (
                /sign in|not a bot|login required|authentication/i
                    .test(detalle)
            ) {
                requiereAutenticacion = true
            }

            if (
                /YOUTUBE_DURATION|does not pass filter|does not match filter/i
                    .test(detalle)
            ) {
                limiteDuracion = true
            }

            if (
                /INPUT_TOO_LARGE|larger than max-filesize/i
                    .test(detalle)
            ) {
                archivoGrande = true
            }

            if (
                /video unavailable|private video|copyright claim/i
                    .test(detalle)
            ) {
                throw new Error(
                    'YOUTUBE_UNAVAILABLE'
                )
            }
        }
    }

    await limpiarDescargas(folder)

    if (limiteDuracion) {
        throw new Error(
            'YOUTUBE_DURATION'
        )
    }

    if (requiereAutenticacion) {
        throw new Error(
            'YOUTUBE_AUTH'
        )
    }

    if (archivoGrande) {
        throw new Error(
            'INPUT_TOO_LARGE'
        )
    }

    if (ultimoError) {

        console.error(
            '[SU-YOUTUBE] Error final:',
            detalleError(ultimoError)
        )
    }

    throw new Error(
        'YOUTUBE_DOWNLOAD_FAILED'
    )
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

    if (
        typeof media.download === 'function'
    ) {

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

        const buffer =
            await fs.readFile(output)

        const metadata = await sharp(
            buffer,
            {
                animated: true
            }
        ).metadata()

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

    throw new Error(
        'STICKER_TOO_LARGE'
    )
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

    const buffer =
        await fs.readFile(output)

    if (
        buffer.toString(
            'ascii',
            0,
            4
        ) !== 'OggS'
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
        typeof prepareWAMessageMedia !==
            'function' ||

        typeof conn.waUploadToServer !==
            'function' ||

        typeof conn.relayMessage !==
            'function'
    ) {
        throw new Error(
            'BAILEYS_INCOMPATIBLE'
        )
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
        throw new Error(
            'AUDIO_UPLOAD_FAILED'
        )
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
        throw new Error(
            'STICKER_UPLOAD_FAILED'
        )
    }

    stickerMessage.isAnimated = true
    stickerMessage.width = 512
    stickerMessage.height = 512

    estado.pendientes.forEach(
        (value, key) => {

            if (value.expires < Date.now()) {
                estado.pendientes.delete(key)
            }
        }
    )

    const id = identificarSticker(
        stickerMessage
    )

    if (!id) {
        throw new Error(
            'INVALID_STICKER_ID'
        )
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

        await conn.relayMessage(
            m.chat,
            {
                stickerMessage
            },
            {}
        )

        if (!pendiente.encoded) {
            throw new Error(
                'ENCODE_NOT_TRIGGERED'
            )
        }

        console.log(
            '[SU] Sound Sticker enviado.'
        )

    } finally {

        estado.pendientes.delete(id)
    }
}

// ============================================================
// 🚨 ERRORES PERSONALIZADOS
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

        case 'INVALID_DURATION':
            return '❌ El video tiene una duración inválida.'

        case 'STICKER_TOO_LARGE':
            return '❌ No se pudo comprimir el sticker.'

        case 'INVALID_AUDIO':
            return '❌ No se pudo generar el audio.'

        case 'ENOSPC':
            return '❌ El servidor no tiene espacio disponible.'

        case 'FFMPEG_MISSING':
            return '❌ FFmpeg o FFprobe no están disponibles.'

        case 'YOUTUBE_DURATION':
            return '⚠️ El video supera los 7 minutos o es una transmisión en directo.'

        case 'YOUTUBE_AUTH':
            return '❌ YouTube requiere autenticación para descargar este video.'

        case 'YOUTUBE_UNAVAILABLE':
            return '❌ El video de YouTube no está disponible.'

        case 'YOUTUBE_DOWNLOAD_FAILED':
            return '❌ No pude descargar el video de YouTube. Probá con otro enlace o enviá el video directamente.'

        case 'WRITER_INCOMPATIBLE':

        case 'BAILEYS_INCOMPATIBLE':

        case 'ENCODE_NOT_TRIGGERED':

            return '⚠️ Tu versión de Baileys no es compatible con este método.'

        case 'DOWNLOAD_FAILED':
            return '❌ No se pudo descargar el video.'

        case 'AUDIO_UPLOAD_FAILED':
            return '❌ No se pudo subir el audio a WhatsApp.'

        case 'STICKER_UPLOAD_FAILED':
            return '❌ No se pudo subir el sticker a WhatsApp.'
    }

    if (
        /ENOSPC|no space left/i
            .test(mensaje)
    ) {
        return '❌ El servidor no tiene espacio disponible.'
    }

    if (
        /sign in|not a bot|cookies/i
            .test(mensaje)
    ) {
        return '❌ YouTube requiere autenticación.'
    }

    return '❌ No se pudo crear el sticker con sonido.'
}

// ============================================================
// 🎯 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text = '',
        args = [],
        usedPrefix = '.'
    }
) => {

    if (!m.isGroup) return

    if (
        !String(m.chat || '')
            .endsWith('@g.us')
    ) {
        return
    }

    const sender = m.sender

    const entrada = String(
        text || args.join(' ') || ''
    ).trim()

    let media = null

    try {

        // Detectar el video citado únicamente
        // cuando no se proporcionó un enlace.

        if (!entrada) {
            media = obtenerMedia(m)
        }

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

    // Validar el enlace antes de iniciar
    // el procesamiento.

    if (
        entrada &&
        !obtenerYouTubeURL(entrada)
    ) {

        return conn.reply(
            m.chat,
            '⚠️ Ingresá un enlace válido de YouTube o citá un video.',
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
            throw new Error(
                'FFMPEG_MISSING'
            )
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

            console.log(
                '[SU] Procesando enlace de YouTube.'
            )

            source = await descargarEnlace(
                entrada,
                folder
            )

        } else {

            console.log(
                '[SU] Procesando video de WhatsApp.'
            )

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

        console.error(
            '[SU] ERROR:',
            detalleError(error)
        )

        // Evitar respuestas cuando la
        // conexión de WhatsApp está cerrada.

        if (
            error.output &&
            error.output.statusCode === 428
        ) {
            return
        }

        await react(conn, m, '❌')

        try {

            await conn.reply(
                m.chat,
                obtenerError(error),
                m
            )

        } catch {}

    } finally {

        processing.delete(sender)

        if (folder) {

            try {

                await fs.rm(
                    folder,
                    {
                        recursive: true,
                        force: true
                    }
                )

                console.log(
                    '[SU] Archivos temporales eliminados.'
                )

            } catch (error) {

                console.error(
                    '[SU] Error de limpieza:',
                    detalleError(error)
                )
            }
        }
    }
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.help = [
    'su',
    'su <enlace>'
]

handler.tags = ['sticker']

handler.command =
    /^(su|stickeraudio|soundsticker|suaudio)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

console.log(
    '[SU V2] Sound Sticker cargado correctamente.'
)

export default handler
