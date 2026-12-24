/**
 * WHATSAPP-BOT — SOUND STICKER V3.3
 * Conversión de videos enviados o citados en WhatsApp.
 * Sticker animado con audio integrado.
 * Execa · FFmpeg · archivos locales.
 */

import {
    proto,
    prepareWAMessageMedia
} from '@whiskeysockets/baileys'

import ffmpeg from 'ffmpeg-static'
import ffprobe from 'ffprobe-static'
import sharp from 'sharp'

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

// Ejecución compartida de FFmpeg / FFprobe. Node 24 · ESM.
// Compatible con execa 5 (default) y las versiones modernas (named export).
import * as execaModule from 'execa'
import PQueue from 'p-queue'
import { constants } from 'node:fs'

const execaRunner = execaModule.execa || execaModule.default
const MEDIA_QUEUE_KEY = Symbol.for('whatsapp-bot.execa.media.v1')
const mediaQueue = globalThis[MEDIA_QUEUE_KEY] || (globalThis[MEDIA_QUEUE_KEY] = new PQueue({concurrency:2}))

function falloMedia(code) {
    const error = new Error(code)
    error.code = code
    return error
}

// Resolver sólo ejecutables existentes. Evita reintentos ENOENT por rutas fijas.
async function motoresDisponibles(...candidates) {
    const found = new Set()
    for (const candidate of candidates.filter(Boolean)) {
        const value = String(candidate)
        const list = value.includes('/') || value.includes('\\') || path.isAbsolute(value)
            ? [path.resolve(value)]
            : String(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(dir=>path.join(dir,value))
        for (const file of list) {
            try {
                await fs.access(file, constants.X_OK)
                if ((await fs.stat(file)).isFile()) { found.add(file); break }
            } catch {}
        }
    }
    return [...found]
}

async function exec(bin, args, options = {}) {
    if (typeof execaRunner !== 'function') throw falloMedia('EXECA_MISSING')
    if (!bin || !Array.isArray(args)) throw falloMedia('FFMPEG_MISSING')
    if (mediaQueue.size >= 8) throw falloMedia('MEDIA_BUSY')
    const timeout = Number(options.timeout) || 30000
    const deadline = Date.now() + timeout
    return mediaQueue.add(async () => {
        const left = deadline - Date.now()
        if (left <= 0) throw falloMedia('VIDEO_TIMEOUT')
        return execaRunner(bin, args, {
            shell:false,
            stdin:'ignore',
            timeout:left,
            killSignal:'SIGKILL',
            maxBuffer:options.maxBuffer || 2*1024*1024,
            stripFinalNewline:false,
            reject:true
        })
    })
}
import { createHash } from 'node:crypto'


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
    size: 512
}

// Mantener las operaciones activas durante las recargas del plugin.
const PROCESS_KEY = Symbol.for('whatsapp-bot.sound-sticker.processing')
const processing = globalThis[PROCESS_KEY] || (globalThis[PROCESS_KEY] = new Set())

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
╭━━〔 🔊 SOUND STICKER V3.3 〕━━╮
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
┣━━〔 ⚡ COMPATIBILIDAD 〕━━┫
┃
┃ • Videos de WhatsApp
┃
┣━━〔 ⚙️ INFORMACIÓN 〕━━┫
┃
┃ ⏱️ Sticker: hasta 8 segundos
┃ ♾️ Sin límite de duración original
┃ 📦 Archivo máximo: 25 MB
┃ 🎨 Resolución: 512 × 512
┃ 🔊 Audio integrado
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
    const [probe] = await motoresDisponibles(process.env.FFPROBE_PATH, ffprobe?.path, 'ffprobe')
    if (!probe) throw new Error('FFMPEG_MISSING')
    const resultado = await exec(
        probe,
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

    let ultimoError = null
    let convertido = false
    const inicio = Date.now()
    const disponibles = await motoresDisponibles(process.env.SU_FFMPEG_PATH, process.env.FFMPEG_PATH, ffmpeg, 'ffmpeg')
    if (!disponibles.length) throw new Error('FFMPEG_MISSING')
    let motor = null
    let modo = null
    let reparado = null
    function restante() {
        const ms = CONFIG.timeout - (Date.now() - inicio)
        if (ms <= 0) throw new Error('VIDEO_TIMEOUT')
        return ms
    }
    // Corregir el encabezado de H.264/HEVC sin recodificar ni tocar el audio.
    const bsf = info.videoCodec === 'h264' ? 'h264_metadata' :
        info.videoCodec === 'hevc' ? 'hevc_metadata' : null
    if (bsf && disponibles.length) {
        const destino = path.join(folder, 'color.mp4')
        const rango = info.colorRange === 'pc' ? 'pc' : 'tv'
        try {
            await exec(disponibles[0], ['-hide_banner','-loglevel','error','-nostdin','-y',
                '-i',source,'-map',`0:${info.videoIndex}`,'-t',String(info.duration),
                '-c:v','copy','-bsf:v',`${bsf}=video_full_range_flag=${rango === 'pc' ? 1 : 0}`,
                '-color_range',rango,destino], {timeout:Math.min(15000,restante()),maxBuffer:1024*1024})
            reparado = {source:destino,index:0,rango:rango === 'pc' ? 'full' : 'limited'}
        } catch (error) {
            if ((['MEDIA_BUSY','VIDEO_TIMEOUT'].includes(error?.code) || error?.message === 'VIDEO_TIMEOUT') || error?.timedOut || /ENOSPC/.test(detalleError(error))) throw error
        }
    }
    let fuenteElegida = source, indiceElegido = info.videoIndex
    for (const perfil of perfiles) {
        const intentos = motor ? [[motor, modo, fuenteElegida, indiceElegido]] :
            disponibles.flatMap(bin => [[bin, 'auto', source, info.videoIndex],
                ...(reparado ? [[bin, reparado.rango, reparado.source, reparado.index]] : []),
                [bin, 'full', source, info.videoIndex], [bin, 'limited', source, info.videoIndex]])
        let correcto = false
        for (const [bin, rango, entradaVideo, indiceVideo] of intentos) {
            try {
                await fs.rm(output, { force: true })
                const filtro = [
                    `fps=${perfil.fps}`,
                    'scale=512:512:force_original_aspect_ratio=decrease:out_range=tv',
                    'setsar=1', 'format=yuva420p',
                    'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=black@0'
                ].join(',')
                await exec(bin, [
                    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
                    ...(rango === 'auto' ? [] : ['-color_range', rango === 'full' ? 'pc' : 'tv']),
                    '-i', entradaVideo, '-t', String(info.duration), '-map', `0:${indiceVideo}`,
                    '-vf', filtro, '-an', '-sn', '-dn', '-c:v', 'libwebp_anim',
                    '-pix_fmt', 'yuva420p', '-lossless', '0', '-quality', String(perfil.quality),
                    '-compression_level', '4', '-loop', '0', '-threads', '2', output
                ], { timeout: Math.min(45000,restante()), maxBuffer: 2 * 1024 * 1024 })
                motor = bin; modo = rango; fuenteElegida = entradaVideo; indiceElegido = indiceVideo; correcto = true
                console.log(`[SU V3.3] Conversión: ${path.basename(bin)} | rango ${rango}`)
                break
            } catch (error) {
                ultimoError = error
                if (error?.timedOut || (['VIDEO_TIMEOUT','MEDIA_BUSY'].includes(error?.code) || error?.message === 'VIDEO_TIMEOUT') || /ENOSPC|no space left/i.test(detalleError(error))) throw error
                console.warn(`[SU V3.3] Conversión ${rango}:`, detalleError(error).split('\n')[0])
            }
        }
        if (!correcto) throw ultimoError || new Error('VIDEO_CONVERSION_FAILED')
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

    const [motor] = await motoresDisponibles(process.env.SU_FFMPEG_PATH, process.env.FFMPEG_PATH, ffmpeg, 'ffmpeg')
    if (!motor) throw new Error('FFMPEG_MISSING')
    await exec(
        motor,
        [
            '-hide_banner',
            '-loglevel', 'error',

            '-nostdin', '-y',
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

    if (error?.timedOut) return '⚠️ Se agotó el tiempo de conversión del video.'

    if (/Invalid color range/i.test(detalleError(error))) {
        return '❌ No pude normalizar el rango de color del video.'
    }

    switch (mensaje) {
        case 'MEDIA_BUSY':
            return '⏳ El servidor está procesando otros archivos. Probá nuevamente.'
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
        entrada
    ) {

        return conn.reply(
            m.chat,
            '⚠️ Enviá o citá el archivo de video que querés convertir con .su.',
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

        await react(conn, m, '🔊')

        folder = await fs.mkdtemp(
            path.join(
                os.tmpdir(),
                'whatsapp-su-'
            )
        )

        console.log('[SU V3.3] Procesando video de WhatsApp.')
        const source = await descargarMedia(conn, media, folder)

        const info = await analizarVideo(
            source
        )

        console.log(
            `[SU V3.3] Duración: ${info.duration}s`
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
            '[SU V3.3] ERROR:',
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
                    '[SU V3.3] Archivos temporales eliminados.'
                )

            } catch (error) {

                console.error(
                    '[SU V3.3] Error de limpieza:',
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
    'su'
]

handler.tags = ['sticker']

handler.command =
    /^(su|stickeraudio|soundsticker|suaudio)$/i

handler.group = true

console.log(
    '[SU V3.3] SOUND STICKER cargado correctamente.'
)

export default handler
