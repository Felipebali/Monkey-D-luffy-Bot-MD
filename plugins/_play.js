
/**
 * 📂 plugins/play.js
 *
 * WHATSAPP-BOT
 * PLAY MUSIC ULTRA V3
 * Smart Download Edition
 *
 * ✓ Cookies inteligentes
 * ✓ Descarga alternativa
 * ✓ Búsqueda alternativa
 * ✓ MP3 192 kbps
 * ✓ Tarjeta musical premium
 * ✓ Diagnóstico avanzado
 * ✓ Cooldown de 5 minutos
 * ✓ Owners y admins sin cooldown
 * ✓ Máximo 7 minutos
 * ✓ Limpieza automática
 */

import yts from 'yt-search'
import ytdlp from 'youtube-dl-exec'
import ffmpeg from 'ffmpeg-static'
import ffprobe from 'ffprobe-static'
import axios from 'axios'
import sharp from 'sharp'

import {
    createCanvas,
    loadImage,
    GlobalFonts
} from '@napi-rs/canvas'

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

import {
    execFile
} from 'node:child_process'

import {
    promisify
} from 'node:util'

import {
    createRequire
} from 'node:module'

import {
    fileURLToPath
} from 'node:url'

const exec = promisify(execFile)
const require = createRequire(import.meta.url)

const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..'
)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cooldown: 5 * 60 * 1000,

    maxDuration: 7 * 60,

    maxSize: 25 * 1024 * 1024,

    maxConcurrent: 2,

    intervaloAvisos: 30 * 1000,

    timeoutDescarga: 150000,

    timeoutBusqueda: 25000,

    timeoutTotal: 240000,

    maxConsulta: 300,

    usarCookies: true,

    fallbackSinCookies: true,

    tarjetaMusical: true,

    audioIntegrado: false,

    debug: true
}

// ============================================================
// 🍪 UBICACIONES DE COOKIES
// ============================================================

const COOKIES_PATHS = [
    path.resolve(process.cwd(), 'cookies.txt'),

    path.resolve(ROOT, 'cookies.txt'),

    '/home/container/cookies.txt',

    path.resolve(ROOT, 'cookies', 'cookies.txt')
]

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.play.v3'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        cooldowns: new Map(),
        processing: new Set(),
        avisosCooldown: new Map()
    }
}

const {
    cooldowns,
    processing,
    avisosCooldown
} = global[REGISTRO]

// ============================================================
// 🖥️ CONSOLA
// ============================================================

function limpiarLog(valor, max = 150) {

    return String(valor || '')
        .replace(/https?:\/\/[^\s]+/gi, '[URL]')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
}

function playLog(mensaje) {

    if (!CONFIG.debug) return

    console.log(
        `[PLAY-V3] ${mensaje}`
    )
}

function playError(mensaje) {

    if (!CONFIG.debug) return

    console.error(
        `[PLAY-V3] ${mensaje}`
    )
}

function obtenerError(error) {

    return limpiarLog(
        error.stderr ||
        error.message ||
        error,
        1800
    )
}

// ============================================================
// 🔤 FUENTE
// ============================================================

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (
        GlobalFonts.registerFromPath(
            font,
            'PlayMusicRoboto'
        )
    ) {
        FUENTE = 'PlayMusicRoboto'
    }

} catch {}

// ============================================================
// 😂 FRASES DE COOLDOWN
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

function mensajeCooldown(sender) {

    const anterior =
        avisosCooldown.get(sender)

    const disponibles =
        MENSAJES_COOLDOWN.filter(
            mensaje =>
                !anterior ||
                mensaje !== anterior.mensaje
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

        if (
            avisosCooldown.get(sender) === aviso
        ) {
            avisosCooldown.delete(sender)
        }

    }, CONFIG.cooldown)

    if (typeof timer.unref === 'function') {
        timer.unref()
    }

    return mensaje
}

// ============================================================
// ⏳ TIMEOUT
// ============================================================

async function conTimeout(
    promesa,
    tiempo,
    mensaje
) {

    let timer

    try {

        return await Promise.race([

            promesa,

            new Promise((resolve, reject) => {

                timer = setTimeout(() => {

                    reject(
                        new Error(mensaje)
                    )

                }, tiempo)
            })
        ])

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🎧 REACCIONES
// ============================================================

async function react(conn, m, emoji) {

    try {

        await conn.sendMessage(
            m.chat,
            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )

    } catch {}
}

// ============================================================
// 👤 IDENTIDAD PN / LID
// ============================================================

function normalizarJid(value) {

    return String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

function obtenerSender(m) {

    const key = m.key || {}

    return normalizarJid(
        m.sender ||
        key.participant ||
        key.participantAlt
    )
}

// ============================================================
// 🍪 VALIDAR COOKIES
// ============================================================

async function obtenerCookies() {

    if (!CONFIG.usarCookies) {

        playLog(
            '🍪 Cookies deshabilitadas.'
        )

        return null
    }

    for (const ruta of new Set(COOKIES_PATHS)) {

        try {

            const stats = await fs.stat(ruta)

            if (
                !stats.isFile() ||
                stats.size === 0 ||
                stats.size > 5 * 1024 * 1024
            ) {
                continue
            }

            const contenido = await fs.readFile(
                ruta,
                'utf8'
            )

            const limpio = contenido.replace(
                /^\uFEFF/,
                ''
            )

            if (
                !/^# (Netscape )?HTTP Cookie File/i.test(
                    limpio
                )
            ) {

                playError(
                    '⚠️ Cookies con formato incorrecto.'
                )

                continue
            }

            const lineas = limpio
                .split(/\r?\n/)
                .filter(linea => {

                    if (!linea.trim()) {
                        return false
                    }

                    if (
                        linea.startsWith('#') &&
                        !linea.startsWith('#HttpOnly_')
                    ) {
                        return false
                    }

                    return linea.split('\t').length >= 7
                })

            if (!lineas.length) {

                playError(
                    '⚠️ El archivo no contiene cookies válidas.'
                )

                continue
            }

            const cookiesYouTube = lineas.filter(
                linea => {

                    const dominio = linea
                        .split('\t')[0]
                        .replace(/^#HttpOnly_/, '')
                        .replace(/^\./, '')
                        .toLowerCase()

                    return (
                        dominio === 'youtube.com' ||
                        dominio.endsWith('.youtube.com')
                    )
                }
            )

            if (!cookiesYouTube.length) {

                playError(
                    '⚠️ No se encontraron cookies de YouTube.'
                )

                continue
            }

            playLog(
                '🍪 Cookies de YouTube encontradas.'
            )

            return ruta

        } catch {}
    }

    playLog(
        '🍪 Sin cookies utilizables.'
    )

    return null
}

// ============================================================
// 🔐 COPIA TEMPORAL DE COOKIES
//
// Evita que yt-dlp modifique el archivo original.
// ============================================================

async function prepararCookies(
    ruta,
    tempDir
) {

    if (!ruta) return null

    const destino = path.join(
        tempDir,
        'cookies-temporales.txt'
    )

    const contenido = await fs.readFile(
        ruta,
        'utf8'
    )

    await fs.writeFile(
        destino,
        contenido
            .replace(/^\uFEFF/, '')
            .replace(/\r\n/g, '\n'),
        {
            mode: 0o600
        }
    )

    return destino
}

// ============================================================
// 🔎 OBTENER ID DE YOUTUBE
// ============================================================

function getVideoId(input = '') {

    const texto = String(input).trim()

    if (/^[\w-]{11}$/.test(texto)) {
        return texto
    }

    try {

        const url = new URL(texto)

        if (
            url.protocol !== 'https:' &&
            url.protocol !== 'http:'
        ) {
            return null
        }

        const host = url.hostname.toLowerCase()

        let id = null

        if (host === 'youtu.be') {

            id = url.pathname.split('/')[1]

        } else if (

            host === 'youtube.com' ||
            host === 'www.youtube.com' ||
            host === 'm.youtube.com' ||
            host === 'music.youtube.com'

        ) {

            id = url.searchParams.get('v')

            if (!id) {

                const match = url.pathname.match(
                    /^\/(?:shorts|embed|live)\/([\w-]{11})/
                )

                if (match) {
                    id = match[1]
                }
            }
        }

        return /^[\w-]{11}$/.test(id || '')
            ? id
            : null

    } catch {

        return null
    }
}

// ============================================================
// 🕐 DURACIÓN
// ============================================================

function formatearDuracion(seconds) {

    seconds = Math.max(
        0,
        Math.floor(Number(seconds) || 0)
    )

    const minutos = Math.floor(seconds / 60)
    const segundos = seconds % 60

    return (
        `${minutos}:` +
        String(segundos).padStart(2, '0')
    )
}

function obtenerDuracion(video) {

    return Number(
        video.seconds ||
        (
            video.duration &&
            video.duration.seconds
        ) ||
        video.duration ||
        0
    )
}

// ============================================================
// ⚙️ OPCIONES BASE DE YT-DLP
// ============================================================

function opcionesBase(cookies) {

    const opciones = {

        noPlaylist: true,

        noWarnings: false,

        noProgress: true,

        noCacheDir: true,

        socketTimeout: 20,

        retries: 1,

        fragmentRetries: 1,

        jsRuntimes: `node:${process.execPath}`
    }

    if (cookies) {
        opciones.cookies = cookies
    }

    return opciones
}

// ============================================================
// 🔎 BÚSQUEDA PRINCIPAL
// ============================================================

async function buscarConYTS(query) {

    const id = getVideoId(query)

    if (id) {

        const video = await conTimeout(

            yts({
                videoId: id
            }),

            CONFIG.timeoutBusqueda,

            'Timeout buscando video.'
        )

        if (
            video &&
            video.videoId === id
        ) {
            return video
        }

        return null
    }

    const resultados = await conTimeout(

        yts(query),

        CONFIG.timeoutBusqueda,

        'Timeout buscando canción.'
    )

    if (
        !resultados ||
        !Array.isArray(resultados.videos)
    ) {
        return null
    }

    return resultados.videos.find(
        video => {

            const duracion =
                obtenerDuracion(video)

            return (
                duracion > 0 &&
                duracion <= CONFIG.maxDuration &&
                !video.live
            )
        }
    ) || resultados.videos[0] || null
}

// ============================================================
// 🔎 BÚSQUEDA ALTERNATIVA CON YT-DLP
// ============================================================

async function buscarConYTDLP(
    query,
    cookies
) {

    const id = getVideoId(query)

    const objetivo = id

        ? `https://www.youtube.com/watch?v=${id}`

        : `ytsearch1:${query}`

    const opciones = {

        ...opcionesBase(cookies),

        dumpSingleJson: true,

        skipDownload: true,

        quiet: true
    }

    let data = await ytdlp(
        objetivo,
        opciones,
        {
            timeout: 35000,
            killSignal: 'SIGKILL'
        }
    )

    if (typeof data === 'string') {
        data = JSON.parse(data)
    }

    if (
        data &&
        Array.isArray(data.entries)
    ) {

        data = data.entries.find(
            item => item && item.id
        )
    }

    if (
        !data ||
        !/^[\w-]{11}$/.test(data.id || '')
    ) {

        throw new Error(
            'Video no encontrado.'
        )
    }

    if (
        data.is_live ||
        data.live_status === 'is_live' ||
        data.live_status === 'is_upcoming'
    ) {

        throw new Error(
            'No se permiten transmisiones en vivo.'
        )
    }

    return {

        videoId: data.id,

        title: data.title || 'Audio',

        seconds: Number(data.duration || 0),

        author: {
            name:
                data.channel ||
                data.uploader ||
                'Desconocido'
        }
    }
}

// ============================================================
// 🔎 MOTOR DE BÚSQUEDA
// ============================================================

async function searchVideo(
    query,
    cookies
) {

    try {

        const video =
            await buscarConYTS(query)

        if (
            video &&
            /^[\w-]{11}$/.test(video.videoId || '') &&
            obtenerDuracion(video) > 0
        ) {

            playLog(
                '🔎 Búsqueda: yt-search.'
            )

            return video
        }

    } catch (error) {

        playError(
            '⚠️ yt-search: ' +
            obtenerError(error)
        )
    }

    playLog(
        '🔄 Búsqueda alternativa: yt-dlp.'
    )

    return buscarConYTDLP(
        query,
        cookies
    )
}

// ============================================================
// 🛡️ COMPROBAR DEPENDENCIAS
// ============================================================

async function comprobarDependencias() {

    if (
        !ffmpeg ||
        !ffprobe ||
        !ffprobe.path
    ) {

        throw new Error(
            'FFmpeg o FFprobe no disponibles.'
        )
    }

    await fs.access(ffmpeg)
    await fs.access(ffprobe.path)
}

// ============================================================
// 🧹 LIMPIAR INTENTO ANTERIOR
// ============================================================

async function limpiarAudioTemporal(
    tempDir
) {

    const archivos = await fs.readdir(
        tempDir
    )

    for (const archivo of archivos) {

        if (!archivo.startsWith('audio.')) {
            continue
        }

        await fs.rm(

            path.join(tempDir, archivo),

            {
                recursive: true,
                force: true
            }
        )
    }
}

// ============================================================
// 🔎 CLASIFICAR ERRORES
// ============================================================

function errorCookies(error) {

    const detalle = String(
        error.stderr ||
        error.message ||
        error
    )

    return (
        /cookie file|cookies.*expired|invalid cookies|failed to load cookies|does not look like a netscape|cookie.*permission denied|cookie.*not found/i
    ).test(detalle)
}

function errorRestringido(error) {

    const detalle = String(
        error.stderr ||
        error.message ||
        error
    )

    return (
        /private video|members.only|copyright|not available in your country|age.restricted|sign in|not a bot|captcha|429|403|too many requests/i
    ).test(detalle)
}

// ============================================================
// 📥 INTENTO DE DESCARGA
// ============================================================

async function intentarDescarga(
    url,
    output,
    cookies,
    timeout
) {

    const opciones = {

        ...opcionesBase(cookies),

        format: 'bestaudio/best',

        extractAudio: true,

        audioFormat: 'mp3',

        audioQuality: '192K',

        ffmpegLocation: ffmpeg,

        output,

        maxFilesize: '50M',

        matchFilter: 'duration <= 420 & !is_live'
    }

    playLog(
        `📥 Descargando ${cookies ? 'con cookies' : 'sin cookies'}`
    )

    await ytdlp(
        url,
        opciones,
        {
            timeout,
            killSignal: 'SIGKILL'
        }
    )
}

// ============================================================
// 📥 MOTOR INTELIGENTE DE DESCARGA
// ============================================================

async function descargarAudio(
    url,
    tempDir,
    title,
    seconds,
    cookies,
    deadline
) {

    const output = path.join(
        tempDir,
        'audio.%(ext)s'
    )

    const audioPath = path.join(
        tempDir,
        'audio.mp3'
    )

    playLog(
        `🎵 ${limpiarLog(title)} | ` +
        formatearDuracion(seconds)
    )

    try {

        const restante = deadline - Date.now()

        if (restante < 1000) {
            throw new Error('Timeout de descarga.')
        }

        await intentarDescarga(

            url,

            output,

            cookies,

            Math.min(
                restante,
                CONFIG.timeoutDescarga
            )
        )

        const info = await validarAudio(
            audioPath
        )

        playLog(
            '✅ Descarga y validación correctas.'
        )

        return {
            audioPath,
            info
        }

    } catch (error) {

        playError(
            '❌ Primer intento: ' +
            obtenerError(error)
        )

        // No insistir ante restricciones de acceso
        // ni bloqueos de YouTube.

        if (errorRestringido(error)) {
            throw error
        }

        // Solo intentar sin cookies si el problema
        // corresponde al archivo de cookies.

        if (
            !cookies ||
            !CONFIG.fallbackSinCookies ||
            !errorCookies(error)
        ) {
            throw error
        }

        const restante = deadline - Date.now()

        if (restante < 1000) {
            throw error
        }

        playLog(
            '🔄 Archivo de cookies rechazado. Probando descarga pública.'
        )

        await limpiarAudioTemporal(tempDir)

        try {

            await intentarDescarga(

                url,

                output,

                null,

                Math.min(
                    restante,
                    CONFIG.timeoutDescarga
                )
            )

            const info = await validarAudio(
                audioPath
            )

            return {
                audioPath,
                info
            }

        } catch (segundoError) {

            playError(
                '❌ Segundo intento: ' +
                obtenerError(segundoError)
            )

            throw segundoError
        }
    }
}

// ============================================================
// 🔍 VALIDAR MP3
// ============================================================

async function validarAudio(audioPath) {

    let stats

    try {

        stats = await fs.stat(audioPath)

    } catch {

        throw new Error(
            'yt-dlp no generó el archivo MP3.'
        )
    }

    if (
        !stats.isFile() ||
        stats.size < 1024 ||
        stats.size > CONFIG.maxSize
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

    const data = JSON.parse(stdout)

    const streams = Array.isArray(data.streams)
        ? data.streams
        : []

    const validAudio = streams.some(
        stream =>
            stream.codec_type === 'audio' &&
            stream.codec_name === 'mp3'
    )

    const duration = Number(
        data.format
            ? data.format.duration
            : 0
    )

    if (
        !validAudio ||
        !Number.isFinite(duration) ||
        duration <= 0 ||
        duration > CONFIG.maxDuration + 1
    ) {

        throw new Error(
            'El MP3 generado no es válido.'
        )
    }

    return {
        duration,
        size: stats.size
    }
}

// ============================================================
// 🎨 RECTÁNGULOS REDONDEADOS
// ============================================================

function rectangulo(
    ctx,
    x,
    y,
    w,
    h,
    r
) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(
        x + w, y,
        x + w, y + h,
        r
    )

    ctx.arcTo(
        x + w, y + h,
        x, y + h,
        r
    )

    ctx.arcTo(
        x, y + h,
        x, y,
        r
    )

    ctx.arcTo(
        x, y,
        x + w, y,
        r
    )

    ctx.closePath()
}

// ============================================================
// 🔤 TEXTO ADAPTABLE
// ============================================================

function dibujarTexto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 800,
    align = 'left'
) {

    contenido = String(contenido || '')
        .replace(/\s+/g, ' ')
        .trim()

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = align

    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 20
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    if (
        ctx.measureText(contenido).width > ancho
    ) {

        const caracteres =
            Array.from(contenido)

        while (

            caracteres.length > 1 &&

            ctx.measureText(
                caracteres.join('') + '…'
            ).width > ancho

        ) {

            caracteres.pop()
        }

        contenido =
            caracteres.join('') + '…'
    }

    ctx.fillStyle = color

    ctx.fillText(
        contenido,
        x,
        y,
        ancho
    )
}

// ============================================================
// 🖼️ MINIATURA
// ============================================================

async function obtenerMiniatura(videoId) {

    if (
        !/^[\w-]{11}$/.test(videoId || '')
    ) {
        return null
    }

    const urls = [

        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,

        `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
    ]

    for (const url of urls) {

        try {

            const respuesta = await axios.get(
                url,
                {
                    responseType: 'arraybuffer',

                    timeout: 5000,

                    maxContentLength:
                        3 * 1024 * 1024,

                    maxRedirects: 0
                }
            )

            return await sharp(

                Buffer.from(respuesta.data),

                {
                    limitInputPixels: 10000000
                }
            )

                .resize(600, 600, {

                    fit: 'cover',

                    position: 'centre'
                })

                .jpeg({
                    quality: 90
                })

                .toBuffer()

        } catch {}
    }

    return null
}

// ============================================================
// 🌈 COLORES DINÁMICOS
// ============================================================

async function obtenerColores(buffer) {

    const defecto = {

        fondo: '#254E36',

        oscuro: '#101512',

        acento: '#39E981'
    }

    if (!buffer) return defecto

    try {

        const stats = await sharp(buffer).stats()

        const color = stats.dominant

        if (!color) return defecto

        const { r, g, b } = color

        const limitar = n => Math.max(
            0,
            Math.min(255, Math.round(n))
        )

        const rgb = (r, g, b) => (
            `rgb(${limitar(r)},${limitar(g)},${limitar(b)})`
        )

        return {

            fondo: rgb(
                r * 0.55 + 15,
                g * 0.55 + 15,
                b * 0.55 + 15
            ),

            oscuro: rgb(
                r * 0.12 + 8,
                g * 0.12 + 8,
                b * 0.12 + 8
            ),

            acento: rgb(
                r * 0.45 + 140,
                g * 0.45 + 140,
                b * 0.45 + 140
            )
        }

    } catch {

        return defecto
    }
}

// ============================================================
// 💿 DISCO DE RESPALDO
// ============================================================

function dibujarDisco(
    ctx,
    x,
    y,
    size,
    color
) {

    const cx = x + size / 2

    const cy = y + size / 2

    rectangulo(
        ctx,
        x, y,
        size, size,
        30
    )

    ctx.fillStyle = '#252525'

    ctx.fill()

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        size * 0.43,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#101010'

    ctx.fill()

    for (let i = 1; i <= 8; i++) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            size * 0.12 + i * size * 0.035,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle = '#FFFFFF18'

        ctx.lineWidth = 2

        ctx.stroke()
    }

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        size * 0.12,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = color

    ctx.fill()

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        8,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#101010'

    ctx.fill()
}

// ============================================================
// ▶️ CONTROLES DEL REPRODUCTOR
// ============================================================

function dibujarControles(ctx, color) {

    const y = 955

    ctx.fillStyle = '#FFFFFF'

    ctx.strokeStyle = '#FFFFFF'

    ctx.lineWidth = 5

    ctx.lineCap = 'round'

    ctx.lineJoin = 'round'

    // Aleatorio.

    ctx.beginPath()

    ctx.moveTo(135, y - 20)
    ctx.lineTo(180, y + 20)

    ctx.moveTo(135, y + 20)
    ctx.lineTo(180, y - 20)

    ctx.moveTo(166, y - 20)
    ctx.lineTo(180, y - 20)
    ctx.lineTo(180, y - 6)

    ctx.stroke()

    // Anterior.

    ctx.fillRect(
        280,
        y - 25,
        8,
        50
    )

    ctx.beginPath()

    ctx.moveTo(330, y - 25)
    ctx.lineTo(290, y)
    ctx.lineTo(330, y + 25)

    ctx.closePath()

    ctx.fill()

    // Botón principal.

    ctx.beginPath()

    ctx.arc(
        450,
        y,
        58,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = color

    ctx.fill()

    ctx.beginPath()

    ctx.moveTo(433, y - 28)
    ctx.lineTo(478, y)
    ctx.lineTo(433, y + 28)

    ctx.closePath()

    ctx.fillStyle = '#101010'

    ctx.fill()

    // Siguiente.

    ctx.fillStyle = '#FFFFFF'

    ctx.fillRect(
        612,
        y - 25,
        8,
        50
    )

    ctx.beginPath()

    ctx.moveTo(570, y - 25)
    ctx.lineTo(610, y)
    ctx.lineTo(570, y + 25)

    ctx.closePath()

    ctx.fill()

    // Repetición.

    ctx.beginPath()

    ctx.moveTo(720, y - 15)
    ctx.lineTo(765, y - 15)
    ctx.lineTo(753, y - 27)

    ctx.moveTo(765, y - 15)
    ctx.lineTo(753, y - 3)

    ctx.moveTo(765, y + 15)
    ctx.lineTo(720, y + 15)
    ctx.lineTo(732, y + 3)

    ctx.moveTo(720, y + 15)
    ctx.lineTo(732, y + 27)

    ctx.stroke()
}

// ============================================================
// 🎨 TARJETA MUSICAL PREMIUM
// ============================================================

async function crearTarjetaMusical(
    video,
    title,
    channel,
    audioDuration
) {

    const W = 900
    const H = 1100

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const miniatura = await obtenerMiniatura(
        video.videoId
    )

    const colores = await obtenerColores(
        miniatura
    )

    // Fondo dinámico.

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(
        0,
        colores.fondo
    )

    fondo.addColorStop(
        0.55,
        colores.oscuro
    )

    fondo.addColorStop(
        1,
        '#101010'
    )

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // Resplandor.

    const luz = ctx.createRadialGradient(
        450, 250, 0,
        450, 250, 550
    )

    luz.addColorStop(
        0,
        '#FFFFFF15'
    )

    luz.addColorStop(
        1,
        '#FFFFFF00'
    )

    ctx.fillStyle = luz

    ctx.fillRect(0, 0, W, H)

    // Encabezado.

    ctx.beginPath()

    ctx.arc(
        50,
        55,
        7,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = colores.acento

    ctx.fill()

    dibujarTexto(
        ctx,
        'PLAY MUSIC ULTRA',
        70, 55, 25,
        '#FFFFFF',
        600
    )

    dibujarTexto(
        ctx,
        'MP3 AUDIO',
        850, 55, 21,
        colores.acento,
        180,
        'right'
    )

    // Portada.

    const px = 200

    const py = 105

    const ps = 500

    let portada = null

    if (miniatura) {

        try {

            portada = await loadImage(
                miniatura
            )

        } catch {}
    }

    if (portada) {

        ctx.save()

        rectangulo(
            ctx,
            px, py,
            ps, ps,
            30
        )

        ctx.shadowColor = '#000000'

        ctx.shadowBlur = 35

        ctx.fillStyle = '#101010'

        ctx.fill()

        ctx.shadowBlur = 0

        ctx.clip()

        ctx.drawImage(
            portada,
            px, py,
            ps, ps
        )

        ctx.restore()

    } else {

        dibujarDisco(
            ctx,
            px,
            py,
            ps,
            colores.acento
        )
    }

    // Título.

    dibujarTexto(
        ctx,
        title,
        50, 665, 48,
        '#FFFFFF',
        800
    )

    // Artista.

    dibujarTexto(
        ctx,
        channel,
        50, 720, 29,
        '#FFFFFFAA',
        800
    )

    // Onda musical decorativa.

    const barras = 100

    for (let i = 0; i < barras; i++) {

        const altura = 12 + Math.abs(

            Math.sin(i * 1.78) *

            Math.cos(i * 0.19)

        ) * 70

        rectangulo(
            ctx,
            50 + i * 8,
            800 - altura / 2,
            4.5,
            altura,
            2
        )

        ctx.fillStyle = colores.acento

        ctx.fill()
    }

    // Duración.

    dibujarTexto(
        ctx,
        '0:00',
        50, 860, 23,
        '#FFFFFF99'
    )

    dibujarTexto(
        ctx,
        formatearDuracion(audioDuration),
        850, 860, 23,
        '#FFFFFF99',
        200,
        'right'
    )

    // Controles.

    dibujarControles(
        ctx,
        colores.acento
    )

    // Pie.

    dibujarTexto(
        ctx,
        'WHATSAPP-BOT',
        450, 1045, 22,
        '#FFFFFFAA',
        800,
        'center'
    )

    dibujarTexto(
        ctx,
        'MP3 • 192 KBPS',
        450, 1075, 18,
        colores.acento,
        800,
        'center'
    )

    return sharp(
        canvas.toBuffer('image/png')
    )

        .jpeg({
            quality: 88,
            mozjpeg: true
        })

        .toBuffer()
}

// ============================================================
// 📤 ENVIAR AUDIO
// ============================================================

async function enviarAudio(
    conn,
    m,
    video,
    title,
    channel,
    audioDuration,
    buffer
) {

    const fileName = title

        .replace(/[\\/:*?"<>|\r\n]/g, '')

        .trim()

        .slice(0, 100)

    const contenido = {

        audio: buffer,

        mimetype: 'audio/mpeg',

        fileName: `${fileName || 'audio'}.mp3`,

        ptt: false,

        seconds: Math.round(audioDuration)
    }

    if (CONFIG.tarjetaMusical) {

        try {

            const tarjeta = await crearTarjetaMusical(
                video,
                title,
                channel,
                audioDuration
            )

            if (CONFIG.audioIntegrado) {

                const thumbnail = await sharp(tarjeta)

                    .resize(600, 600, {
                        fit: 'contain',
                        background: '#101010'
                    })

                    .jpeg({
                        quality: 80
                    })

                    .toBuffer()

                contenido.contextInfo = {

                    externalAdReply: {

                        title: title.slice(0, 100),

                        body:
                            `${channel} • ` +
                            `${formatearDuracion(audioDuration)} • MP3`,

                        mediaType: 1,

                        thumbnail,

                        sourceUrl:
                            `https://www.youtube.com/watch?v=${video.videoId}`,

                        renderLargerThumbnail: true,

                        showAdAttribution: false
                    }
                }

            } else {

                await conn.sendMessage(
                    m.chat,
                    {
                        image: tarjeta
                    },
                    {
                        quoted: m
                    }
                )
            }

        } catch (error) {

            playError(
                '⚠️ Tarjeta musical: ' +
                obtenerError(error)
            )
        }
    }

    await conn.sendMessage(
        m.chat,
        contenido,
        {
            quoted: m
        }
    )
}

// ============================================================
// 🚨 MENSAJES DE ERROR
// ============================================================

function mensajeError(error) {

    const detalle = String(
        error.stderr ||
        error.message ||
        error
    )

    if (
        /ENOSPC|no space left/i.test(detalle)
    ) {

        return '❌ Servidor sin espacio disponible.'
    }

    if (
        /sign in|not a bot|captcha/i.test(detalle)
    ) {

        return (
            '❌ YouTube rechazó la autenticación.\n' +
            '🍪 Revisá las cookies y la conexión del servidor.'
        )
    }

    if (
        /cookie file|invalid cookies|failed to load cookies|cookies.*expired/i.test(detalle)
    ) {

        return '❌ El archivo de cookies no es válido.'
    }

    if (
        /429|too many requests/i.test(detalle)
    ) {

        return '❌ YouTube limitó temporalmente las solicitudes.'
    }

    if (
        /403|forbidden/i.test(detalle)
    ) {

        return '❌ YouTube rechazó el acceso al contenido.'
    }

    if (
        /signature|nsig|javascript runtime|js-runtimes|challenge solver/i.test(detalle)
    ) {

        return '❌ Revisá la versión de yt-dlp y el motor JavaScript.'
    }

    if (
        /requested format is not available/i.test(detalle)
    ) {

        return '❌ No hay un formato de audio disponible.'
    }

    if (
        /timeout|ETIMEDOUT|timed out|SIGKILL/i.test(detalle) ||
        error.timedOut
    ) {

        return '❌ La descarga tardó demasiado.'
    }

    if (
        /video no encontrado|no se encontr/i.test(detalle)
    ) {

        return '❌ Canción no encontrada.'
    }

    if (
        /private video|video unavailable|members.only/i.test(detalle)
    ) {

        return '❌ Video no disponible.'
    }

    if (
        /copyright|age.restricted|not available in your country/i.test(detalle)
    ) {

        return '❌ Contenido restringido.'
    }

    if (
        /transmisiones en vivo/i.test(detalle)
    ) {

        return '❌ No se permiten transmisiones en vivo.'
    }

    if (
        /no generó el archivo MP3/i.test(detalle)
    ) {

        return '❌ No se generó el MP3. Revisá la consola.'
    }

    if (
        /ENOENT|EACCES|ffmpeg|ffprobe|python/i.test(detalle)
    ) {

        return '❌ Error de dependencias del servidor.'
    }

    if (
        /Audio vacío o demasiado grande/i.test(detalle)
    ) {

        return '❌ Audio vacío o demasiado grande.'
    }

    if (
        /MP3 generado no es válido/i.test(detalle)
    ) {

        return '❌ El MP3 generado no es válido.'
    }

    return '❌ No se pudo descargar el audio. Revisá la consola.'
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

    // Exclusivamente grupos.

    if (!m.isGroup) return

    if (
        !String(m.chat || '').endsWith('@g.us')
    ) {
        return
    }

    const query = String(
        text || args.join(' ')
    ).trim()

    if (!query) {

        return m.reply(
            `🎧 Usá ${usedPrefix}${command} <canción o enlace>`
        )
    }

    if (
        query.length > CONFIG.maxConsulta
    ) {

        return m.reply(
            '❌ La búsqueda es demasiado larga.'
        )
    }

    // Solo búsquedas y enlaces de YouTube.

    if (
        /https?:\/\//i.test(query) &&
        !getVideoId(query)
    ) {

        return m.reply(
            '❌ Ingresá un enlace válido de YouTube.'
        )
    }

    const sender = obtenerSender(m)

    if (!sender) return

    // Owners y administradores sin cooldown.

    const privileged = Boolean(

        isAdmin ||

        isOwner ||

        isROwner ||

        m.fromMe ||

        (m.key && m.key.fromMe)
    )

    // ========================================================
    // ⏳ COOLDOWN
    // ========================================================

    const remaining =

        (cooldowns.get(sender) || 0) -

        Date.now()

    if (
        !privileged &&
        remaining > 0
    ) {

        const ultimoAviso =
            avisosCooldown.get(sender)

        if (

            ultimoAviso &&

            Date.now() - ultimoAviso.fecha <
                CONFIG.intervaloAvisos

        ) {

            return react(
                conn,
                m,
                '⏳'
            )
        }

        const seconds = Math.ceil(
            remaining / 1000
        )

        const minutes = Math.floor(
            seconds / 60
        )

        const secs = seconds % 60

        return m.reply(

            `${mensajeCooldown(sender)}\n\n` +

            `⏳ Esperá ${minutes}m ${secs}s.`
        )
    }

    // ========================================================
    // 🛡️ DESCARGAS SIMULTÁNEAS
    // ========================================================

    if (processing.has(sender)) {

        return react(
            conn,
            m,
            '⏳'
        )
    }

    if (
        processing.size >= CONFIG.maxConcurrent
    ) {

        return m.reply(
            '⏳ Hay descargas en proceso.'
        )
    }

    processing.add(sender)

    let tempDir = null

    const inicio = Date.now()

    const deadline =
        inicio + CONFIG.timeoutTotal

    try {

        await react(
            conn,
            m,
            '🎧'
        )

        // Comprobar dependencias.

        await comprobarDependencias()

        // Crear directorio temporal.

        tempDir = await fs.mkdtemp(

            path.join(
                os.tmpdir(),
                'whatsapp-play-v3-'
            )
        )

        // Detectar y preparar cookies.

        const cookiesOriginales =
            await obtenerCookies()

        let cookies = null

        if (cookiesOriginales) {

            try {

                cookies = await prepararCookies(
                    cookiesOriginales,
                    tempDir
                )

            } catch (error) {

                playError(
                    '⚠️ No se pudieron preparar las cookies.'
                )
            }
        }

        // Buscar canción.

        playLog(
            `🔎 Buscando: ${limpiarLog(query)}`
        )

        const video = await searchVideo(
            query,
            cookies
        )

        if (

            !video ||

            !/^[\w-]{11}$/.test(
                video.videoId || ''
            )

        ) {

            throw new Error(
                'No se encontró la canción.'
            )
        }

        const url =

            `https://www.youtube.com/watch?v=${video.videoId}`

        const title = String(
            video.title || 'Audio'
        )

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

        const seconds =
            obtenerDuracion(video)

        // Comprobar duración.

        if (

            !Number.isFinite(seconds) ||

            seconds <= 0

        ) {

            await react(conn, m, '❌')

            return m.reply(
                '❌ Duración no disponible.'
            )
        }

        if (
            seconds > CONFIG.maxDuration
        ) {

            await react(conn, m, '❌')

            return m.reply(
                '❌ Máximo 7 minutos.'
            )
        }

        // Descargar y validar MP3.

        const resultado = await descargarAudio(

            url,

            tempDir,

            title,

            seconds,

            cookies,

            deadline
        )

        const audioInfo =
            resultado.info

        const buffer = await fs.readFile(
            resultado.audioPath
        )

        // Enviar tarjeta y audio.

        await enviarAudio(

            conn,

            m,

            video,

            title,

            channel,

            audioInfo.duration,

            buffer
        )

        // Guardar cooldown solamente
        // cuando se envió correctamente.

        if (!privileged) {

            const expires =

                Date.now() +

                CONFIG.cooldown

            cooldowns.set(
                sender,
                expires
            )

            const timer = setTimeout(() => {

                if (
                    cooldowns.get(sender) === expires
                ) {

                    cooldowns.delete(sender)
                }

            }, CONFIG.cooldown)

            if (
                typeof timer.unref === 'function'
            ) {

                timer.unref()
            }
        }

        // Resultado.

        const peso = (

            audioInfo.size /

            1024 /

            1024

        ).toFixed(2)

        const tiempo = (

            (Date.now() - inicio) /

            1000

        ).toFixed(1)

        playLog(
            `✅ Enviado | ${peso} MB | ${tiempo}s`
        )

        await react(
            conn,
            m,
            '✅'
        )

    } catch (error) {

        const detail = String(
            error.stderr ||
            error.message ||
            error
        )

        const status = error.output

            ? error.output.statusCode

            : error.statusCode

        // Conexión cerrada de WhatsApp.

        if (

            Number(status) === 428 ||

            /connection closed/i.test(detail)

        ) {

            playError(
                '⚠️ Conexión de WhatsApp cerrada.'
            )

            return
        }

        // Mostrar error real.

        playError(
            obtenerError(error)
        )

        await react(
            conn,
            m,
            '❌'
        )

        try {

            await m.reply(
                mensajeError(error)
            )

        } catch {}

    } finally {

        // Limpieza automática.

        if (tempDir) {

            await fs.rm(

                tempDir,

                {
                    recursive: true,
                    force: true
                }

            ).catch(() => {

                playError(
                    '⚠️ No se pudieron limpiar los temporales.'
                )
            })
        }

        processing.delete(sender)
    }
}

// ============================================================
// ⚙️ COMANDOS Y PERMISOS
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

handler.owner = false

handler.rowner = false

playLog(
    '🎧 Music Ultra V3 — Smart Download activo'
)

export default handler
