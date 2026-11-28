
/**
 * 📂 plugins/_play.js
 * 🤖 WHATSAPP-BOT — PLAY MUSIC ULTRA
 *
 * 🎵 Descarga directa de YouTube
 * 🎧 Conversión real a MP3
 * 🔊 Calidad: 192 kbps
 * 🔐 Autenticación opcional con cookies
 * 🖼️ Miniatura e información
 * ⏳ Cooldown: 5 minutos
 * 😂 30 mensajes aleatorios
 * 🔇 Protección antispam
 * ⏱️ Duración máxima: 7 minutos
 * 👑 Owners y admins sin cooldown
 * 👥 Exclusivamente en grupos
 * 🗑️ Limpieza automática
 */

// ============================================================
// 📦 IMPORTACIONES
// ============================================================

import yts from 'yt-search'
import ytdlp from 'youtube-dl-exec'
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

const COOLDOWN = 5 * 60 * 1000
const MAX_DURATION = 7 * 60
const MAX_SIZE = 25 * 1024 * 1024
const MAX_CONCURRENT = 2

const INTERVALO_AVISOS = 30 * 1000

const COOKIES_PATH = path.resolve(
    process.cwd(),
    'cookies.txt'
)

const cooldowns = new Map()
const processing = new Set()
const avisosCooldown = new Map()

// ============================================================
// 😂 MENSAJES ALEATORIOS DE COOLDOWN
// ============================================================

const MENSAJES_COOLDOWN = [

    '¡No atomices, bo! JAJAJA 🐾',

    '¿Qué parte de esperar no entendiste? 😂',

    'Pará un poquito, desesperado. 🤣',

    'Ni que se fuera a escapar la canción. 💀',

    '¡Ansiedad con patas! JAJAJA 😭',

    'No por escribir más rápido va a descargar antes. 🙄',

    'Tomate un mate mientras esperás. 🧉',

    'Tranquilo, que no soy Spotify Premium. 😂',

    '¿Otra vez vos? JAJAJA 👀',

    'Aflojale al dedo, campeón. 🤣',

    '¿Te persigue alguien o qué? 💀',

    'Paciencia, criatura del señor. 🙏',

    '¡Qué manera de romper las pelotas! JAJAJA 😂',

    'Ni cinco minutos me dejás descansar. 😭',

    'Por favor, no me jubiles antes de tiempo. 🤖',

    '¡Pará, gurí! Qué apuro tenés. 😂',

    'No seas pesado, ya falta menos. 🐾',

    'Respirá, la música no se va a escapar. 😎',

    '¿Querés que descargue por telepatía? 🤨',

    'Te voy a regalar un reloj. JAJAJA ⌚',

    '¡Pero qué impaciente que sos! 🙄',

    'Andá preparando el mate, bo. 🧉',

    'El botón de enviar pide auxilio. 💀',

    'No me explotes, que trabajo 24/7. 😭',

    '¡Un poquito de paciencia, por favor! 😂',

    'Ni mi dueño me exige tanto. 🤣',

    '¿Vos naciste apurado o te hiciste? 😏',

    'Tranqui, no estamos en una carrera. 🏎️',

    'Dejá descansar al pobre bot. 🥹',

    '¡Sos más insistente que una alarma! ⏰'

]

// ============================================================
// 🎲 ELEGIR MENSAJE SIN REPETIR
// ============================================================

function mensajeCooldown(sender) {

    const anterior = avisosCooldown.get(sender)

    const disponibles = MENSAJES_COOLDOWN.filter(
        mensaje => !anterior || mensaje !== anterior.mensaje
    )

    const mensaje = disponibles[
        Math.floor(
            Math.random() * disponibles.length
        )
    ]

    const aviso = {

        fecha: Date.now(),

        mensaje

    }

    avisosCooldown.set(sender, aviso)

    const timer = setTimeout(() => {

        if (avisosCooldown.get(sender) === aviso) {

            avisosCooldown.delete(sender)

        }

    }, COOLDOWN)

    if (typeof timer.unref === 'function') {

        timer.unref()

    }

    return mensaje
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

    } catch (error) {}
}

// ============================================================
// 🔗 OBTENER ID DE YOUTUBE
// ============================================================

function getVideoId(input = '') {

    const text = String(input).trim()

    if (/^[\w-]{11}$/.test(text)) {

        return text

    }

    const patterns = [

        /youtu\.be\/([\w-]{11})/,

        /youtube\.com\/watch\?.*?v=([\w-]{11})/,

        /youtube\.com\/shorts\/([\w-]{11})/,

        /youtube\.com\/embed\/([\w-]{11})/,

        /youtube\.com\/live\/([\w-]{11})/

    ]

    for (const pattern of patterns) {

        const match = text.match(pattern)

        if (match && match[1]) {

            return match[1]

        }

    }

    return null
}

// ============================================================
// 🔎 BUSCAR CANCIÓN
// ============================================================

async function searchVideo(query) {

    const id = getVideoId(query)

    if (id) {

        const video = await yts({

            videoId: id

        })

        if (video && video.videoId === id) {

            return video

        }

        throw new Error('Video no encontrado.')

    }

    const results = await yts(query)

    if (
        results &&
        Array.isArray(results.videos) &&
        results.videos.length
    ) {

        return results.videos[0]

    }

    return null
}

// ============================================================
// 🔐 COMPROBAR AUTENTICACIÓN
// ============================================================

async function obtenerCookies() {

    try {

        const stats = await fs.stat(COOKIES_PATH)

        if (!stats.isFile() || stats.size === 0) {

            return null

        }

        await fs.access(COOKIES_PATH)

        return COOKIES_PATH

    } catch (error) {

        return null

    }
}

// ============================================================
// 📥 DESCARGAR AUDIO CON YT-DLP
// ============================================================

async function descargarAudio(url, output) {

    const opciones = {

        format: 'bestaudio/best',

        extractAudio: true,

        audioFormat: 'mp3',

        audioQuality: '192K',

        ffmpegLocation: ffmpeg,

        jsRuntimes: `node:${process.execPath}`,

        output,

        noPlaylist: true,

        noWarnings: true,

        noProgress: true,

        noCacheDir: true,

        socketTimeout: 20,

        retries: 2,

        fragmentRetries: 2,

        maxFilesize: '50M',

        matchFilter: 'duration <= 420 & !is_live'

    }

    // ========================================================
    // 🔐 AUTENTICACIÓN OPCIONAL
    // ========================================================

    const cookies = await obtenerCookies()

    if (cookies) {

        opciones.cookies = cookies

        console.log(
            '[PLAY] Autenticación disponible.'
        )

    } else {

        console.log(
            '[PLAY] Descarga sin autenticación.'
        )

    }

    console.log(
        '[PLAY] Descargando con yt-dlp.'
    )

    await ytdlp(url, opciones, {

        timeout: 120000,

        killSignal: 'SIGKILL'

    })
}

// ============================================================
// 🔊 VALIDAR AUDIO REAL
// ============================================================

async function validarAudio(audioPath) {

    const stats = await fs.stat(audioPath)

    if (

        stats.size < 1024 ||

        stats.size > MAX_SIZE

    ) {

        throw new Error(
            'Audio vacío o demasiado grande.'
        )

    }

    const { stdout } = await exec(

        ffprobe.path,

        [

            '-v', 'error',

            '-show_entries',

            'format=duration:stream=codec_name,codec_type',

            '-of', 'json',

            audioPath

        ],

        {

            timeout: 15000,

            maxBuffer: 1024 * 1024

        }

    )

    const audioInfo = JSON.parse(stdout)

    const streams = Array.isArray(audioInfo.streams)
        ? audioInfo.streams
        : []

    const validAudio = streams.some(

        stream =>

            stream.codec_type === 'audio' &&

            stream.codec_name === 'mp3'

    )

    const audioDuration = Number(

        audioInfo.format
            ? audioInfo.format.duration || 0
            : 0

    )

    if (

        !validAudio ||

        !Number.isFinite(audioDuration) ||

        audioDuration <= 0 ||

        audioDuration > MAX_DURATION + 1

    ) {

        throw new Error(
            'El MP3 generado no es válido.'
        )

    }

    return {

        duration: audioDuration,

        size: stats.size

    }
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,

    args = [],

    text,

    usedPrefix = '.',

    command = 'play',

    isAdmin,

    isOwner,

    isROwner

}) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!m.isGroup) return

    const query = String(

        text || args.join(' ')

    ).trim()

    if (!query) {

        return m.reply(

            '《✧》Ingresá el nombre o enlace de una canción.\n\n' +

            `*Ejemplo:* ${usedPrefix}${command} Juan Gabriel Amor Eterno`

        )

    }

    const sender = m.sender

    // ========================================================
    // 👑 ADMINS Y OWNERS SIN COOLDOWN
    // ========================================================

    const privileged = Boolean(

        isAdmin ||

        isOwner ||

        isROwner ||

        m.fromMe ||

        (m.key && m.key.fromMe)

    )

    // ========================================================
    // ⏳ CONTROL DE COOLDOWN
    // ========================================================

    const remaining =

        (cooldowns.get(sender) || 0) - Date.now()

    if (!privileged && remaining > 0) {

        const ultimoAviso =
            avisosCooldown.get(sender)

        // 🔇 Evitar spam de advertencias.

        if (

            ultimoAviso &&

            Date.now() - ultimoAviso.fecha <
                INTERVALO_AVISOS

        ) {

            return react(conn, m, '⏳')

        }

        const seconds = Math.ceil(
            remaining / 1000
        )

        const minutes = Math.floor(
            seconds / 60
        )

        const secs = seconds % 60

        const mensaje = mensajeCooldown(sender)

        return m.reply(

            `⏳ *${mensaje}*\n\n` +

            `🕐 *Tiempo restante:* ${minutes} min ${secs} seg.`

        )

    }

    // ========================================================
    // 🛡️ EVITAR DESCARGAS DUPLICADAS
    // ========================================================

    if (processing.has(sender)) {

        return react(conn, m, '⏳')

    }

    // ========================================================
    // 🚦 LÍMITE DE DESCARGAS SIMULTÁNEAS
    // ========================================================

    if (processing.size >= MAX_CONCURRENT) {

        return m.reply(

            '⏳ Hay descargas en proceso. Intentá en un momento.'

        )

    }

    processing.add(sender)

    let tempDir = null

    try {

        await react(conn, m, '🎧')

        // ====================================================
        // 🔎 BUSCAR CANCIÓN
        // ====================================================

        const video = await searchVideo(query)

        if (!video || !video.videoId) {

            throw new Error(
                'No se encontró la canción.'
            )

        }

        const url =
            `https://youtu.be/${video.videoId}`

        const title =
            video.title || 'Audio'

        const seconds = Number(

            video.seconds ||

            (
                video.duration
                    ? video.duration.seconds
                    : 0
            ) ||

            0

        )

        // ====================================================
        // ⏱️ COMPROBAR DURACIÓN
        // ====================================================

        if (

            !Number.isFinite(seconds) ||

            seconds <= 0

        ) {

            await react(conn, m, '❌')

            return m.reply(

                '❌ No se pudo comprobar la duración.'

            )

        }

        if (seconds > MAX_DURATION) {

            await react(conn, m, '❌')

            return m.reply(

                '❌ La duración máxima es de 7 minutos.'

            )

        }

        // ====================================================
        // 🔧 COMPROBAR FFMPEG Y FFPROBE
        // ====================================================

        if (!ffmpeg || !ffprobe || !ffprobe.path) {

            throw new Error(

                'FFmpeg o FFprobe no están disponibles.'

            )

        }

        await fs.access(ffmpeg)

        await fs.access(ffprobe.path)

        // ====================================================
        // 📂 CREAR CARPETA TEMPORAL
        // ====================================================

        tempDir = await fs.mkdtemp(

            path.join(

                os.tmpdir(),

                'whatsapp-play-'

            )

        )

        const output = path.join(

            tempDir,

            'audio.%(ext)s'

        )

        const audioPath = path.join(

            tempDir,

            'audio.mp3'

        )

        // ====================================================
        // 📥 DESCARGAR Y CONVERTIR
        // ====================================================

        console.log(

            '[PLAY] Canción:',

            title

        )

        await descargarAudio(url, output)

        // ====================================================
        // 🔍 VALIDAR ARCHIVO
        // ====================================================

        const audioInfo = await validarAudio(
            audioPath
        )

        const audioDuration =
            audioInfo.duration

        const buffer = await fs.readFile(
            audioPath
        )

        console.log(

            '[PLAY] MP3 listo:',

            (buffer.length / 1024 / 1024).toFixed(2),

            'MB'

        )

        // ====================================================
        // 🖼️ MINIATURA E INFORMACIÓN
        // ====================================================

        const thumbnail =

            video.thumbnail ||

            video.image ||

            `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`

        const channel =

            (
                video.author &&
                video.author.name
            ) ||

            (
                typeof video.author === 'string'

                    ? video.author

                    : 'Desconocido'
            )

        const duration =

            video.timestamp ||

            `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

        const views = Number(

            video.views || 0

        ).toLocaleString('es-UY')

        const size = (

            buffer.length / 1024 / 1024

        ).toFixed(2)

        const caption = `╭━━━〔 🎵 *PLAY MUSIC* 〕━━━⬣
┃
┃ 🎶 *Título:* ${title}
┃ 👤 *Canal:* ${channel}
┃ ⏱️ *Duración:* ${duration}
┃ 👁️ *Vistas:* ${views}
┃ 📅 *Publicado:* ${video.ago || 'Desconocido'}
┃ 📦 *Tamaño:* ${size} MB
┃ 🎧 *Formato:* MP3
┃ 🔊 *Calidad:* 192 kbps
┃
╰━━━━━━━━━━━━━━━━⬣

*⇄ㅤ ◁ㅤ ❚❚ㅤ ▷ㅤ ↻*

🔗 ${url}

> 🤖 WHATSAPP-BOT`

        try {

            await conn.sendMessage(m.chat, {

                image: {

                    url: thumbnail

                },

                caption

            }, {

                quoted: m

            })

        } catch (error) {

            await m.reply(caption)

        }

        // ====================================================
        // 🎧 ENVIAR AUDIO A WHATSAPP
        // ====================================================

        const fileName = title

            .replace(/[\\/:*?"<>|]/g, '')

            .slice(0, 100)

        await conn.sendMessage(m.chat, {

            audio: buffer,

            mimetype: 'audio/mpeg',

            fileName: `${fileName || 'audio'}.mp3`,

            ptt: false,

            seconds: Math.round(audioDuration)

        }, {

            quoted: m

        })

        // ====================================================
        // ⏳ GUARDAR COOLDOWN DESPUÉS DEL ENVÍO
        // ====================================================

        if (!privileged) {

            const expires =
                Date.now() + COOLDOWN

            cooldowns.set(sender, expires)

            const timer = setTimeout(() => {

                if (cooldowns.get(sender) === expires) {

                    cooldowns.delete(sender)

                }

            }, COOLDOWN)

            if (typeof timer.unref === 'function') {

                timer.unref()

            }

        }

        // ====================================================
        // ✅ DESCARGA COMPLETADA
        // ====================================================

        await react(conn, m, '✅')

        console.log(

            '[PLAY] Audio enviado correctamente.'

        )

    } catch (error) {

        // ====================================================
        // ❌ MANEJO DE ERRORES
        // ====================================================

        const detail = String(

            error.stderr ||

            error.message ||

            error

        )

        // Evitar imprimir detalles sensibles de autenticación.

        const authError =
            /sign in|not a bot|captcha|cookies|authentication/i.test(detail)

        console.error(

            '❌ PLAY ERROR:',

            authError
                ? 'Error de autenticación de YouTube.'
                : String(error.message || error)
                    .split('\n')[0]
                    .slice(0, 500)

        )

        // ====================================================
        // 🔌 CONEXIÓN CERRADA
        // ====================================================

        const status = error.output

            ? error.output.statusCode

            : error.statusCode

        if (

            Number(status) === 428 ||

            /connection closed/i.test(detail)

        ) {

            console.log(

                '[PLAY] Conexión cerrada. Operación cancelada.'

            )

            return

        }

        await react(conn, m, '❌')

        let message =

            '❌ No se pudo descargar el audio.'

        // ====================================================
        // 🔐 BLOQUEO DE YOUTUBE
        // ====================================================

        if (authError) {

            message =

                '❌ YouTube requiere autenticación. Intentá más tarde.'

        } else if (

            /ENOENT|ffmpeg|ffprobe|python/i.test(detail)

        ) {

            message =

                '❌ Faltan dependencias de descarga en el servidor.'

        } else if (

            /timeout|ETIMEDOUT|timed out/i.test(detail)

        ) {

            message =

                '❌ La descarga tardó demasiado.'

        } else if (

            /403|429|too many requests/i.test(detail)

        ) {

            message =

                '❌ YouTube limitó las solicitudes del servidor.'

        } else if (

            /no se encontró|video no encontrado/i.test(detail)

        ) {

            message =

                '❌ No se encontró la canción solicitada.'

        } else if (

            /private video|video unavailable/i.test(detail)

        ) {

            message =

                '❌ El video no está disponible.'

        } else if (

            /copyright/i.test(detail)

        ) {

            message =

                '❌ El contenido tiene restricciones de descarga.'

        }

        try {

            await m.reply(message)

        } catch (sendError) {}

    } finally {

        // ====================================================
        // 🗑️ LIMPIAR ARCHIVOS TEMPORALES
        // ====================================================

        if (tempDir) {

            await fs.rm(tempDir, {

                recursive: true,

                force: true

            }).catch(() => {})

        }

        processing.delete(sender)

    }

}

// ============================================================
// 📋 CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [

    'play <canción>',

    'mp3 <canción>',

    'ytmp3 <canción>',

    'ytaudio <canción>',

    'playaudio <canción>',

    'audio <canción>',

    'musica <canción>'

]

handler.tags = ['downloader']

handler.command =

    /^(play|mp3|ytmp3|ytaudio|playaudio|audio|musica)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
