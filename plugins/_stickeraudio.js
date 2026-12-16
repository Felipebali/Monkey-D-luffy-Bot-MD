/**
 * WHATSAPP-BOT — SOUND STICKER V3.1
 * Sin límite de duración para descarga parcial.
 * Sticker animado con audio integrado.
 * Sin API Key ni paquetes adicionales.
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
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxDuration: 8,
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
// REACCIONES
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
// MENÚ
// ============================================================

function menu(prefix) {
    return `
╭━━〔 🔊 SOUND STICKER V3.1 〕━━╮
┃
┃ 🎬 Sticker animado con sonido
┃
┣━━〔 📋 MODO DE USO 〕━━┫
┃
┃ 📌 Citá un video:
┃ ${prefix}su
┃
┃ 📌 Enviá un video con:
┃ ${prefix}su
┃
┃ 📌 Mediante YouTube:
┃ ${prefix}su enlace
┃
┣━━〔 ⚡ COMPATIBILIDAD 〕━━┫
┃
┃ • YouTube
┃ • YouTube Shorts
┃ • YouTube Music
┃ • Videos de WhatsApp
┃
┣━━〔 ⚙️ INFORMACIÓN 〕━━┫
┃
┃ ⏱️ Sticker: hasta 8 segundos
┃ 🎬 YouTube: descarga parcial
┃ ♾️ Sin límite de duración original
┃ 📦 Archivo máximo: 25 MB
┃ 🎨 Resolución: 512 × 512
┃ 🔊 Audio integrado
┃ 🔑 Sin API Key
┃ ♾️ Sin cooldown
┃
╰━━〔 🐼 WHATSAPP-BOT 〕━━╯
`.trim()
}

// ============================================================
// PROTOBUF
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
// IDENTIFICACIÓN DEL STICKER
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
// PARCHE SOUND STICKER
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
// VALIDAR ENLACES DE YOUTUBE
// ============================================================

function obtenerYouTubeURL(texto) {

    try {

        const entrada = String(texto || '').trim()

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

        return 'https://www.youtube.com/watch?v=' + id

    } catch {
        return null
    }
}

// ============================================================
// COOKIES OPCIONALES
// ============================================================

async function obtenerCookies() {

    try {

        const stat = await fs.stat(COOKIES_PATH)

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
// LIMPIAR DESCARGAS
// ============================================================

async function limpiarDescargas(folder) {

    const archivos = await fs.readdir(folder)

    for (const archivo of archivos) {

        if (archivo.startsWith('source.')) {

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
// SANITIZAR ERRORES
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
// YOUTUBE DOWNLOADER V3
// SIN LÍMITE DE DURACIÓN PARA DESCARGAS PARCIALES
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
            nombre: 'Parcial MP4 sin cookies',
            format: formatoCompleto,
            parcial: true,
            cookies: null
        },

        {
            nombre: 'Parcial ligero sin cookies',
            format: formatoLigero,
            parcial: true,
            cookies: null
        }
    ]

    if (cookies) {

        intentos.push({
            nombre: 'Parcial MP4 con cookies',
            format: formatoCompleto,
            parcial: true,
            cookies
        })
    }

    // Descarga completa como alternativa.
    // Se conserva el límite de tamaño.

    intentos.push({
        nombre: 'Descarga normal sin cookies',
        format: formatoLigero,
        parcial: false,
        cookies: null
    })

    if (cookies) {

        intentos.push({
            nombre: 'Descarga normal con cookies',
            format: formatoLigero,
            parcial: false,
            cookies
        })
    }

    const inicio = Date.now()

    let ultimoError = null
    let requiereAutenticacion = false
    let archivoGrande = false
    let sinAudio = false
    let filtroRechazado = false

    for (let i = 0; i < intentos.length; i++) {

        const restante =
            CONFIG.downloadTimeout -
            (Date.now() - inicio)

        if (restante <= 0) break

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

                // Sin límite de duración.
                // No admitir transmisiones en directo.

                matchFilter: '!is_live'
            }

            if (intento.parcial) {

                opciones.downloadSections =
                    '*00:00:00-00:00:08'

                opciones.forceKeyframesAtCuts =
                    true
            }

            if (intento.cookies) {
                opciones.cookies = intento.cookies
            }

            console.log(
                `[SU-YOUTUBE V3.1] Intento ${i + 1}` +
                `/${intentos.length} | ` +
                intento.nombre
            )

            const resultado = await ytdlp(
                url,
                opciones,
                {
                    timeout: Math.min(
                        restante,
                        45000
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
                throw new Error(
                    'YOUTUBE_FILTER'
                )
            }

            const archivos = await fs.readdir(
                folder
            )

            const candidatos = archivos.filter(
                nombre =>
                    /^source\.(mp4|webm|mkv|mov)$/i
                        .test(nombre)
            )

            if (!candidatos.length) {

                if (
                    /max.filesize|file is larger/i
                        .test(salida)
                ) {
                    throw new Error(
                        'INPUT_TOO_LARGE'
                    )
                }

                throw new Error(
                    'DOWNLOAD_FAILED'
                )
            }

            for (const archivo of candidatos) {

                const source = path.join(
                    folder,
                    archivo
                )

                const stat = await fs.stat(source)

                if (!stat.size) continue

                if (
                    stat.size > CONFIG.maxInput
                ) {
                    archivoGrande = true
                    continue
                }

                try {

                    await analizarVideo(source)

                } catch (error) {

                    ultimoError = error

                    if (
                        error.message === 'NO_AUDIO'
                    ) {
                        sinAudio = true
                    }

                    console.error(
                        '[SU-YOUTUBE V3.1] Archivo inválido:',
                        detalleError(error)
                    )

                    continue
                }

                console.log(
                    '[SU-YOUTUBE V3.1] Descarga correcta | ' +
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

            const detalle = detalleError(error)

            console.error(
                `[SU-YOUTUBE V3.1] Intento ${i + 1}:`,
                detalle
            )

            if (
                /ENOSPC|no space left/i
                    .test(detalle)
            ) {
                throw new Error('ENOSPC')
            }

            if (
                /currently live|live event will begin|live stream is offline/i
                    .test(detalle)
            ) {
                throw new Error('YOUTUBE_LIVE')
            }

            if (
                /sign in|not a bot|login required|authentication/i
                    .test(detalle)
            ) {
                requiereAutenticacion = true
            }

            if (
                /YOUTUBE_FILTER|does not pass filter|does not match filter/i
                    .test(detalle)
            ) {
                filtroRechazado = true
            }

            if (
                /INPUT_TOO_LARGE|max.filesize|file is larger/i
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

    if (ultimoError) {

        console.error(
            '[SU-YOUTUBE V3.1] Error final:',
            detalleError(ultimoError)
        )
    }

    if (requiereAutenticacion) {
        throw new Error('YOUTUBE_AUTH')
    }

    if (archivoGrande) {
        throw new Error('INPUT_TOO_LARGE')
    }

    if (filtroRechazado) {
        throw new Error('YOUTUBE_FILTER')
    }

    if (sinAudio) {
        throw new Error('NO_AUDIO')
    }

    throw new Error(
        'YOUTUBE_DOWNLOAD_FAILED'
    )
}

// ============================================================
// DETECTAR VIDEO CITADO O ENVIADO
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
// DESCARGAR VIDEO DE WHATSAPP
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

    await fs.writeFile(source, buffer)

    return source
}

// ============================================================
// ANALIZAR VIDEO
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

    const data = JSON.parse(resultado.stdout)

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
        videoCodec: video.codec_name,
        colorRange: video.color_range,

        audioIndex: audio.index
    }
}

// ============================================================
// CREAR STICKER ANIMADO WEBP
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

    let entrada = source
    let indice = info.videoIndex
    let rango = info.colorRange === 'pc' ? 'pc' : 'tv'
    let reparado = false
    let ultimoError = null
    let convertido = false
    const inicio = Date.now()

    function restante() {
        const ms = CONFIG.timeout - (Date.now() - inicio)
        if (ms <= 0) throw new Error('VIDEO_TIMEOUT')
        return ms
    }

    for (const perfil of perfiles) {
        const filtro = [
            `fps=${perfil.fps}`,
            'scale=512:512:force_original_aspect_ratio=decrease',
            'setsar=1',
            'format=rgba',
            'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0'
        ].join(',')

        async function convertir() {
            await fs.rm(output, { force: true })
            await exec(ffmpeg, [
                '-hide_banner', '-loglevel', 'error', '-y',
                '-color_range', rango, '-i', entrada,
                '-t', String(info.duration), '-map', `0:${indice}`,
                '-vf', filtro, '-an', '-sn', '-dn',
                '-c:v', 'libwebp_anim', '-lossless', '0',
                '-quality', String(perfil.quality),
                '-compression_level', '4', '-loop', '0',
                '-threads', '2', output
            ], { timeout: restante(), maxBuffer: 2 * 1024 * 1024 })
        }

        try {
            await convertir()
        } catch (error) {
            ultimoError = error
            const detalle = detalleError(error)
            if (/ENOSPC|no space left/i.test(detalle)) throw error
            if (/Invalid color range/i.test(detalle) && !reparado) {
                reparado = true
                const bsf = { h264: 'h264_metadata', hevc: 'hevc_metadata' }[info.videoCodec]
                if (bsf) {
                    try {
                        const limpio = path.join(folder, 'color-fixed.mp4')
                        await exec(ffmpeg, [
                            '-hide_banner', '-loglevel', 'error', '-y',
                            '-i', source, '-map', `0:${info.videoIndex}`,
                            '-t', String(info.duration), '-c:v', 'copy',
                            '-bsf:v', `${bsf}=video_full_range_flag=${rango === 'pc' ? 1 : 0}`,
                            '-color_range', rango, '-an', '-sn', '-dn', limpio
                        ], { timeout: restante(), maxBuffer: 2 * 1024 * 1024 })
                        entrada = limpio
                        indice = 0
                        await convertir()
                        ultimoError = null
                    } catch (fallo) {
                        ultimoError = fallo
                        console.error('[SU V3.1] Reparación de color:', detalleError(fallo))
                        continue
                    }
                } else {
                    continue
                }
            } else {
                console.error('[SU V3.1] Perfil fallido:', detalle)
                continue
            }
        }
        convertido = true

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

    if (!convertido && ultimoError) throw ultimoError
    throw new Error('STICKER_TOO_LARGE')
}

// ============================================================
// CREAR AUDIO OGG OPUS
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
// ENVIAR STICKER CON SONIDO INTEGRADO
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
// ERRORES PERSONALIZADOS
// ============================================================

function obtenerError(error) {

    const mensaje = String(
        error.message || ''
    )

    if (/Invalid color range/i.test(detalleError(error))) {
        return '❌ No pude normalizar el rango de color del video.'
    }

    switch (mensaje) {
        case 'VIDEO_TIMEOUT':
            return '⚠️ Se agotó el tiempo de conversión del video.'


        case 'NO_AUDIO':
            return '❌ El video no tiene sonido.'

        case 'NO_VIDEO':
            return '❌ El archivo no contiene video.'

        case 'VIEW_ONCE':
            return '❌ No se admiten videos de una sola visualización.'

        case 'INPUT_TOO_LARGE':
            return '⚠️ La descarga supera los 25 MB permitidos.'

        case 'INVALID_URL':
            return '⚠️ Ingresá un enlace válido de YouTube.'

        case 'INVALID_DURATION':
            return '❌ No pude determinar la duración del video.'

        case 'STICKER_TOO_LARGE':
            return '❌ No se pudo comprimir el sticker.'

        case 'INVALID_AUDIO':
            return '❌ No se pudo generar el audio.'

        case 'ENOSPC':
            return '❌ El servidor no tiene espacio disponible.'

        case 'FFMPEG_MISSING':
            return '❌ FFmpeg o FFprobe no están disponibles.'

        case 'YOUTUBE_LIVE':
            return '⚠️ No se admiten transmisiones en directo.'

        case 'YOUTUBE_FILTER':
            return '⚠️ YouTube rechazó el filtro de descarga.'

        case 'YOUTUBE_AUTH':
            return '❌ YouTube requiere autenticación para este video.'

        case 'YOUTUBE_UNAVAILABLE':
            return '❌ El video no está disponible.'

        case 'YOUTUBE_DOWNLOAD_FAILED':
            return '❌ No pude descargar el video de YouTube.'

        case 'WRITER_INCOMPATIBLE':
        case 'BAILEYS_INCOMPATIBLE':
        case 'ENCODE_NOT_TRIGGERED':

            return '⚠️ Método incompatible con esta versión de Baileys.'

        case 'DOWNLOAD_FAILED':
            return '❌ No se pudo descargar el video.'

        case 'AUDIO_UPLOAD_FAILED':
            return '❌ No se pudo subir el audio.'

        case 'STICKER_UPLOAD_FAILED':
            return '❌ No se pudo subir el sticker.'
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
// HANDLER PRINCIPAL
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

    if (
        entrada &&
        !obtenerYouTubeURL(entrada)
    ) {

        return conn.reply(
            m.chat,
            '⚠️ Ingresá un enlace de YouTube o citá un video.',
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
                '[SU V3.1] Procesando enlace de YouTube.'
            )

            source = await descargarEnlace(
                entrada,
                folder
            )

        } else {

            console.log(
                '[SU V3.1] Procesando video de WhatsApp.'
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
            `[SU V3.1] Duración: ${info.duration}s`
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
            '[SU V3.1] ERROR:',
            detalleError(error)
        )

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
                    '[SU V3.1] Archivos temporales eliminados.'
                )

            } catch (error) {

                console.error(
                    '[SU V3.1] Error de limpieza:',
                    detalleError(error)
                )
            }
        }
    }
}

// ============================================================
// REGISTRO DEL PLUGIN
// ============================================================

handler.help = [
    'su',
    'su <enlace>'
]

handler.tags = ['sticker']

handler.command =
    /^(su|stickeraudio|soundsticker|suaudio)$/i

handler.group = true

console.log(
    '[SU V3.1] SOUND STICKER cargado correctamente.'
)

export default handler
