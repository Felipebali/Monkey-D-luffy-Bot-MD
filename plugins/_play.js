/**
 * plugins/play.js
 * WHATSAPP-BOT
 * PLAY MUSIC ULTRA V3.8
 * TURBO EDITION
 */

import ffmpeg from 'ffmpeg-static'
import ffprobe from 'ffprobe-static'
import axios from 'axios'
import sharp from 'sharp'
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { randomInt } from 'node:crypto'

const exec = promisify(execFile)
const require = createRequire(import.meta.url)

const ROOT = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..'
)

// ============================================================
// CONFIGURACIÓN TURBO
// ============================================================

const CONFIG = {
    cooldown: 300000,
    maxDuration: 420,
    maxSize: 25 * 1024 * 1024,
    maxConcurrent: 2,

    timeoutBusqueda: 60000,
    timeoutDescarga: 180000,
    timeoutFoto: 2500,
    timeoutImagen: 10000,

    cacheDuration: 15 * 60 * 1000,
    maxCache: 200,

    usarCookies: true,
    fallbackSinCookies: true,

    enviarImagen: true,
    reacciones: true,

    debug: false,
    mostrarErrores: true,
    mostrarEnvios: false
}

// ============================================================
// MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for('whatsapp-bot.play.v38')

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        usuarios: new Set(),
        cooldowns: new Map(),
        avisos: new Map(),
        cache: new Map()
    }
}

const memoria = global[REGISTRO]

if (!memoria.cache) {
    memoria.cache = new Map()
}

// ============================================================
// FUENTES
// ============================================================

try {
    GlobalFonts.registerFromPath(
        require.resolve(
            '@fontsource/roboto/files/roboto-latin-400-normal.woff2'
        ),
        'Roboto'
    )

    GlobalFonts.registerFromPath(
        require.resolve(
            '@fontsource/roboto/files/roboto-latin-700-normal.woff2'
        ),
        'Roboto'
    )
} catch {}

// ============================================================
// FRASES COOLDOWN
// ============================================================

const FRASES = [
    'Pará, DJ, que no somos Spotify Premium.',
    'El DJ está tomando mate.',
    'Dale un descanso al pobre servidor.',
    'Mi RAM también tiene sentimientos.',
    'La música no se va a escapar.',
    'Una canción a la vez, campeón.',
    'No me explotes, que no tengo sindicato.',
    'Mi procesador pidió licencia médica.',
    'Paciencia, criatura musical.',
    'El concierto tiene un pequeño intervalo.',
    'El servidor no funciona a base de milagros.',
    'Todavía estás pagando la canción anterior.',
    'Hasta los artistas necesitan descansar.',
    'No soy una rockola infinita.',
    'Disfrutá el tema antes de pedir otro.'
]

// ============================================================
// UTILIDADES
// ============================================================

function limpiar(texto, max = 250) {
    return String(texto || '')
        .replace(/[\x00-\x1f\x7f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
}

function duracionTexto(segundos) {
    const total = Math.max(
        0,
        Math.floor(Number(segundos) || 0)
    )

    return Math.floor(total / 60) +
        ':' +
        String(total % 60).padStart(2, '0')
}

function tamañoTexto(bytes) {
    return (bytes / 1024 / 1024).toFixed(2) + ' MB'
}

function conTimeout(promesa, tiempo) {
    let timer

    return Promise.race([
        Promise.resolve(promesa),

        new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(
                    new Error('Tiempo de espera agotado')
                )
            }, tiempo)
        })
    ]).finally(() => clearTimeout(timer))
}

// ============================================================
// CONSOLA LIMPIA
// ============================================================

function errorTexto(error) {
    if (!error) return 'Error desconocido'

    return [
        error.stderr,
        error.shortMessage,
        error.message,
        error.code,
        error.signal
    ]
        .filter(Boolean)
        .map(String)
        .join('\n')
        .replace(/\x1b\[[0-9;]*m/g, '')
        .replace(/https?:\/\/[^\s"'<>]+/gi, '[URL]')
        .replace(
            /(?:authorization|cookie|set-cookie|password|access_token|api_key)\s*[:=]\s*[^\r\n]+/gi,
            '[DATO PROTEGIDO]'
        )
        .slice(-10000)
}

function logError(etapa, error) {
    if (!CONFIG.mostrarErrores) return

    const lineas = errorTexto(error)
        .split(/\r?\n/)
        .map(linea => linea.trim())
        .filter(Boolean)

    const mensaje = lineas.find(
        linea => /^ERROR:/i.test(linea)
    ) || lineas[0] || 'Error desconocido'

    console.error(
        '[PLAY-V3.8] ❌ ' +
        etapa + ': ' +
        limpiar(mensaje, 250)
    )
}

// ============================================================
// IDENTIDADES PN / LID
// ============================================================

function normalizarJid(value) {
    let jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/^\+/, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function obtenerAutor(m) {
    const key = m.key || {}

    return (
        normalizarJid(key.participant) ||
        normalizarJid(m.sender) ||
        normalizarJid(key.participantAlt)
    )
}

async function obtenerIdentidades(m, conn) {
    const key = m.key || {}

    const ids = new Set([
        m.sender,
        key.participant,
        key.participantAlt
    ].map(normalizarJid).filter(Boolean))

    const mapping =
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    if (!mapping) return [...ids]

    await Promise.allSettled(
        [...ids].map(async jid => {
            try {
                let resultado = null

                if (
                    jid.endsWith('@lid') &&
                    typeof mapping.getPNForLID === 'function'
                ) {
                    resultado = await conTimeout(
                        mapping.getPNForLID(jid),
                        1500
                    )

                } else if (
                    jid.endsWith('@s.whatsapp.net') &&
                    typeof mapping.getLIDForPN === 'function'
                ) {
                    resultado = await conTimeout(
                        mapping.getLIDForPN(jid),
                        1500
                    )

                    if (
                        resultado &&
                        /^\d+$/.test(String(resultado))
                    ) {
                        resultado += '@lid'
                    }
                }

                const normalizado =
                    normalizarJid(resultado)

                if (normalizado) {
                    ids.add(normalizado)
                }

            } catch {}
        })
    )

    return [...ids]
}

// ============================================================
// OWNERS Y ADMINISTRADORES
// ============================================================

function esPrivilegiado(m, contexto, ids) {
    if (
        contexto.isOwner ||
        contexto.isROwner ||
        contexto.isAdmin ||
        m.isOwner ||
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) {
        return true
    }

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    return owners.some(owner => {
        const numero = Array.isArray(owner)
            ? owner[0]
            : owner

        return ids.includes(
            normalizarJid(numero)
        )
    })
}

// ============================================================
// REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {
    if (!CONFIG.reacciones || !m.key) return

    try {
        await conTimeout(
            conn.sendMessage(m.chat, {
                react: {
                    text: emoji,
                    key: m.key
                }
            }),
            5000
        )
    } catch {}
}

// ============================================================
// COOLDOWN Y LIMPIEZA DE CACHÉ
// ============================================================

function limpiarMemoria() {
    const ahora = Date.now()

    for (const [clave, vence] of memoria.cooldowns) {
        if (vence <= ahora) {
            memoria.cooldowns.delete(clave)
        }
    }

    for (const [clave, vence] of memoria.avisos) {
        if (vence <= ahora) {
            memoria.avisos.delete(clave)
        }
    }

    for (const [clave, dato] of memoria.cache) {
        if (dato.vence <= ahora) {
            memoria.cache.delete(clave)
        }
    }
}

function cooldownRestante(clave) {
    return Math.max(
        0,
        (memoria.cooldowns.get(clave) || 0) -
        Date.now()
    )
}

// ============================================================
// CACHÉ TURBO
// ============================================================

function claveCache(query, cookies) {
    const id = obtenerVideoId(query)

    return (
        cookies ? 'cookies:' : 'publico:'
    ) + (
        id
            ? 'video:' + id
            : 'busqueda:' + query.toLowerCase().trim()
    )
}

function obtenerCache(query, cookies) {
    const clave = claveCache(query, cookies)
    const dato = memoria.cache.get(clave)

    if (!dato) return null

    if (
        dato.vence <= Date.now() ||
        !videoPermitido(dato.video)
    ) {
        memoria.cache.delete(clave)
        return null
    }

    return dato.video
}

function guardarCache(query, cookies, video) {
    if (!videoPermitido(video)) return

    const clave = claveCache(query, cookies)

    memoria.cache.delete(clave)

    memoria.cache.set(clave, {
        video,
        vence: Date.now() + CONFIG.cacheDuration
    })

    while (memoria.cache.size > CONFIG.maxCache) {
        const primera =
            memoria.cache.keys().next().value

        memoria.cache.delete(primera)
    }
}

// ============================================================
// LOCALIZAR YT-DLP
// ============================================================

let ejecutableYTDLP = null

async function localizarYTDLP() {
    if (ejecutableYTDLP) {
        return ejecutableYTDLP
    }

    const candidatos = []

    if (process.env.YTDLP_PATH) {
        candidatos.push(process.env.YTDLP_PATH)
    }

    try {
        const paquete = require.resolve(
            'youtube-dl-exec'
        )

        candidatos.push(
            path.resolve(
                path.dirname(paquete),
                '../bin/yt-dlp'
            ),

            path.resolve(
                path.dirname(paquete),
                '../bin/yt-dlp.exe'
            )
        )
    } catch {}

    candidatos.push(
        path.join(
            ROOT,
            'node_modules',
            'youtube-dl-exec',
            'bin',
            'yt-dlp'
        ),

        '/home/container/node_modules/youtube-dl-exec/bin/yt-dlp',
        '/usr/local/bin/yt-dlp',
        '/usr/bin/yt-dlp',
        'yt-dlp'
    )

    for (const candidato of new Set(candidatos)) {
        try {
            await exec(
                candidato,
                ['--version'],
                {
                    timeout: 10000,
                    maxBuffer: 1024 * 1024
                }
            )

            ejecutableYTDLP = candidato

            return ejecutableYTDLP

        } catch {}
    }

    throw new Error(
        'No se encontró el ejecutable yt-dlp.'
    )
}

// ============================================================
// EJECUTAR YT-DLP DIRECTAMENTE
// ============================================================

async function ejecutarYTDLP(argumentos, timeout) {
    const binario = await localizarYTDLP()

    const resultado = await exec(
        binario,
        argumentos,
        {
            cwd: ROOT,
            timeout,
            maxBuffer: 24 * 1024 * 1024,
            killSignal: 'SIGKILL',
            encoding: 'utf8',
            windowsHide: true
        }
    )

    if (CONFIG.debug && resultado.stderr) {
        console.log(
            '[PLAY-V3.8]',
            errorTexto({
                stderr: resultado.stderr
            })
        )
    }

    return resultado.stdout
}

// ============================================================
// DETECTAR COOKIES
// ============================================================

async function detectarCookies() {
    if (!CONFIG.usarCookies) return null

    const rutas = [
        path.join(ROOT, 'cookies.txt'),
        path.join(ROOT, 'youtube-cookies.txt'),
        path.join(ROOT, 'cookies', 'cookies.txt'),
        path.join(ROOT, 'cookies', 'youtube.txt'),
        path.join(ROOT, 'database', 'cookies.txt'),
        path.join(process.cwd(), 'cookies.txt'),
        '/home/container/cookies.txt'
    ]

    if (process.env.YOUTUBE_COOKIES_FILE) {
        rutas.unshift(
            process.env.YOUTUBE_COOKIES_FILE
        )
    }

    for (const ruta of new Set(rutas)) {
        try {
            const info = await fs.stat(ruta)

            if (
                !info.isFile() ||
                info.size < 30 ||
                info.size > 5 * 1024 * 1024
            ) continue

            const contenido = await fs.readFile(
                ruta,
                'utf8'
            )

            const lineas = contenido
                .replace(/^\uFEFF/, '')
                .split(/\r?\n/)

            const formatoValido = lineas.some(
                linea =>
                    /^#\s*(Netscape HTTP|HTTP) Cookie File/i
                        .test(linea)
            )

            if (!formatoValido) continue

            const tieneYoutube = lineas.some(linea => {
                const campos = linea
                    .replace(/^#HttpOnly_/, '')
                    .split('\t')

                return (
                    campos.length >= 7 &&
                    /(^|\.)youtube\.com$/i
                        .test(campos[0])
                )
            })

            if (tieneYoutube) return ruta

        } catch {}
    }

    return null
}

// ============================================================
// OPCIONES BASE
// ============================================================

function opcionesBase(cookies) {
    const argumentos = [
        '--ignore-config',
        '--no-playlist',
        '--no-progress',
        '--no-cache-dir',
        '--socket-timeout', '20',
        '--retries', '1',
        '--fragment-retries', '1',
        '--js-runtimes', `node:${process.execPath}`
    ]

    if (CONFIG.debug) {
        argumentos.push('--verbose')
    }

    if (cookies) {
        argumentos.push('--cookies', cookies)
    }

    return argumentos
}

// ============================================================
// IDENTIFICAR VIDEO DE YOUTUBE
// ============================================================

function obtenerVideoId(texto) {
    if (/^[A-Za-z0-9_-]{11}$/.test(texto)) {
        return texto
    }

    try {
        const url = new URL(texto)

        if (
            !['https:', 'http:'].includes(url.protocol) ||
            url.username ||
            url.password
        ) return null

        const host = url.hostname.toLowerCase()

        let id = ''

        if (host === 'youtu.be') {
            id = url.pathname.split('/')[1]

        } else if (
            [
                'youtube.com',
                'www.youtube.com',
                'm.youtube.com',
                'music.youtube.com'
            ].includes(host)
        ) {
            id = url.searchParams.get('v') || ''

            if (!id) {
                const partes =
                    url.pathname.split('/')

                if (
                    ['shorts', 'live', 'embed']
                        .includes(partes[1])
                ) {
                    id = partes[2]
                }
            }
        }

        return /^[A-Za-z0-9_-]{11}$/.test(id || '')
            ? id
            : null

    } catch {
        return null
    }
}

// ============================================================
// NORMALIZAR INFORMACIÓN
// ============================================================

function normalizarVideo(data) {
    if (!data || typeof data !== 'object') {
        return null
    }

    const id = String(data.id || '')

    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) {
        return null
    }

    return {
        videoId: id,

        title: limpiar(
            data.title || 'Sin título',
            180
        ),

        author: limpiar(
            data.channel ||
            data.uploader ||
            data.creator ||
            'Artista desconocido',
            100
        ),

        duration: Number(data.duration || 0),

        url:
            'https://www.youtube.com/watch?v=' +
            id,

        thumbnail:
            'https://i.ytimg.com/vi/' +
            id +
            '/hqdefault.jpg',

        isLive: Boolean(
            data.is_live ||
            data.live_status === 'is_live' ||
            data.live_status === 'is_upcoming'
        )
    }
}

function interpretarJSON(texto) {
    const contenido = String(texto || '').trim()

    if (!contenido) {
        throw new Error(
            'Respuesta vacía de yt-dlp.'
        )
    }

    try {
        return JSON.parse(contenido)

    } catch {
        const lineas = contenido.split(/\r?\n/)

        for (const linea of lineas.reverse()) {
            try {
                return JSON.parse(linea)
            } catch {}
        }
    }

    throw new Error('Respuesta JSON inválida.')
}

// ============================================================
// DETECTAR ERRORES
// ============================================================

function cookiesInvalidas(error) {
    return /cookies.*(?:expired|invalid|no longer valid|rotated|not valid)|does not look like a netscape|failed to load cookies|cookie file.*(?:invalid|not found)/i
        .test(errorTexto(error))
}

function accesoRestringido(error) {
    return /sign in|confirm.*not a bot|login required|authentication required|age.restricted|members.only|private video|429|too many requests|403|forbidden|copyright|not available in your country/i
        .test(errorTexto(error))
}

// ============================================================
// VALIDAR VIDEO
// ============================================================

function videoPermitido(video) {
    return Boolean(
        video &&
        !video.isLive &&
        Number.isFinite(video.duration) &&
        video.duration > 0 &&
        video.duration <= CONFIG.maxDuration
    )
}

// ============================================================
// OBTENER METADATOS
// ============================================================

async function obtenerMetadatos(id, cookies) {
    const salida = await ejecutarYTDLP(
        [
            ...opcionesBase(cookies),

            '--dump-single-json',
            '--skip-download',

            '--',
            'https://www.youtube.com/watch?v=' + id
        ],
        CONFIG.timeoutBusqueda
    )

    return normalizarVideo(
        interpretarJSON(salida)
    )
}

// ============================================================
// BÚSQUEDA TURBO
// ============================================================

async function buscarConYTDLP(query, cookies) {
    const cache = obtenerCache(query, cookies)

    if (cache) {
        return cache
    }

    const id = obtenerVideoId(query)

    if (!id && /https?:\/\/|www\./i.test(query)) {
        throw new Error(
            'Solamente se permiten enlaces de YouTube.'
        )
    }

    // Enlace directo.

    if (id) {
        const video = await obtenerMetadatos(
            id,
            cookies
        )

        if (!videoPermitido(video)) {
            throw new Error(
                'Máximo permitido: 7 minutos.'
            )
        }

        guardarCache(query, cookies, video)

        return video
    }

    // Búsqueda por nombre.

    const salida = await ejecutarYTDLP(
        [
            ...opcionesBase(cookies),

            '--flat-playlist',
            '--dump-single-json',
            '--skip-download',

            '--',
            'ytsearch5:' + query
        ],
        CONFIG.timeoutBusqueda
    )

    const data = interpretarJSON(salida)

    const entradas = Array.isArray(data.entries)
        ? data.entries
        : [data]

    const videos = entradas
        .map(normalizarVideo)
        .filter(Boolean)

    if (!videos.length) {
        throw new Error(
            'No se encontraron resultados.'
        )
    }

    const candidatos = videos.filter(video =>
        !video.isLive &&
        (
            video.duration === 0 ||
            video.duration <= CONFIG.maxDuration
        )
    )

    if (!candidatos.length) {
        throw new Error(
            'No encontré canciones de hasta 7 minutos.'
        )
    }

    let ultimoError = null

    for (const candidato of candidatos.slice(0, 3)) {
        try {
            const video = await obtenerMetadatos(
                candidato.videoId,
                cookies
            )

            if (videoPermitido(video)) {
                guardarCache(
                    query,
                    cookies,
                    video
                )

                guardarCache(
                    video.videoId,
                    cookies,
                    video
                )

                return video
            }

        } catch (error) {
            ultimoError = error

            if (
                accesoRestringido(error) ||
                cookiesInvalidas(error)
            ) {
                throw error
            }
        }
    }

    if (ultimoError) throw ultimoError

    throw new Error(
        'No encontré canciones disponibles.'
    )
}

// ============================================================
// BÚSQUEDA SEGURA
// ============================================================

async function searchVideo(query, cookies) {
    try {
        return {
            video: await buscarConYTDLP(
                query,
                cookies
            ),
            cookies
        }

    } catch (error) {
        if (
            cookies &&
            CONFIG.fallbackSinCookies &&
            cookiesInvalidas(error) &&
            !accesoRestringido(error)
        ) {
            return {
                video: await buscarConYTDLP(
                    query,
                    null
                ),
                cookies: null
            }
        }

        throw error
    }
}

// ============================================================
// DESCARGAR MP3
// ============================================================

async function descargarAudio(video, cookies, carpeta) {
    await ejecutarYTDLP(
        [
            ...opcionesBase(cookies),

            '--format', 'bestaudio/best',
            '--extract-audio',
            '--audio-format', 'mp3',
            '--audio-quality', '192K',

            '--ffmpeg-location', ffmpeg,

            '--match-filter',
            'duration <= 420 & !is_live',

            '--max-filesize', '50M',

            '--output',
            path.join(carpeta, 'audio.%(ext)s'),

            '--',
            video.url
        ],
        CONFIG.timeoutDescarga
    )

    const archivo = path.join(
        carpeta,
        'audio.mp3'
    )

    let info

    try {
        info = await fs.stat(archivo)

    } catch {
        throw new Error(
            'No se generó el archivo MP3.'
        )
    }

    if (
        !info.isFile() ||
        info.size < 1024 ||
        info.size > CONFIG.maxSize
    ) {
        throw new Error(
            'Tamaño de audio no permitido.'
        )
    }

    return archivo
}

// ============================================================
// DESCARGA ALTERNATIVA
// ============================================================

async function descargarSeguro(video, cookies, carpeta) {
    try {
        return await descargarAudio(
            video,
            cookies,
            carpeta
        )

    } catch (error) {
        if (
            cookies &&
            CONFIG.fallbackSinCookies &&
            cookiesInvalidas(error) &&
            !accesoRestringido(error)
        ) {
            const archivos = await fs.readdir(
                carpeta
            )

            for (const nombre of archivos) {
                if (!nombre.startsWith('audio.')) {
                    continue
                }

                await fs.rm(
                    path.join(carpeta, nombre),
                    {
                        recursive: true,
                        force: true
                    }
                )
            }

            return descargarAudio(
                video,
                null,
                carpeta
            )
        }

        throw error
    }
}

// ============================================================
// VALIDAR AUDIO
// ============================================================

async function validarAudio(archivo) {
    const ejecutable =
        typeof ffprobe === 'string'
            ? ffprobe
            : ffprobe && ffprobe.path

    if (!ejecutable) {
        throw new Error(
            'FFprobe no está disponible.'
        )
    }

    const resultado = await exec(
        ejecutable,
        [
            '-v', 'error',
            '-show_format',
            '-show_streams',
            '-of', 'json',
            archivo
        ],
        {
            timeout: 15000,
            maxBuffer: 2 * 1024 * 1024
        }
    )

    const data = JSON.parse(resultado.stdout)

    const streams = Array.isArray(data.streams)
        ? data.streams
        : []

    const audio = streams.find(
        stream => stream.codec_type === 'audio'
    )

    if (!audio || audio.codec_name !== 'mp3') {
        throw new Error('Audio MP3 inválido.')
    }

    const segundos = Number(
        data.format && data.format.duration || 0
    )

    if (
        !Number.isFinite(segundos) ||
        segundos <= 0 ||
        segundos > CONFIG.maxDuration + 2
    ) {
        throw new Error(
            'Duración no permitida.'
        )
    }

    const info = await fs.stat(archivo)

    if (
        info.size < 1024 ||
        info.size > CONFIG.maxSize
    ) {
        throw new Error(
            'Tamaño de audio no permitido.'
        )
    }

    return {
        duration: segundos,
        size: info.size,
        codec: audio.codec_name
    }
}

// ============================================================
// MINIATURA RÁPIDA
// ============================================================

async function obtenerMiniatura(video) {
    const urls = [
        `https://i.ytimg.com/vi/${video.videoId}/hqdefault.jpg`,
        `https://i.ytimg.com/vi/${video.videoId}/mqdefault.jpg`
    ]

    for (const url of urls) {
        try {
            const respuesta = await axios.get(
                url,
                {
                    responseType: 'arraybuffer',
                    timeout: CONFIG.timeoutFoto,
                    maxContentLength: 5 * 1024 * 1024,
                    maxRedirects: 0
                }
            )

            return await sharp(
                Buffer.from(respuesta.data),
                {
                    limitInputPixels: 16000000
                }
            )
                .resize(870, 490, {
                    fit: 'cover'
                })
                .jpeg({
                    quality: 85
                })
                .toBuffer()

        } catch {}
    }

    return null
}

// ============================================================
// UTILIDADES GRÁFICAS
// ============================================================

function rectRedondeado(ctx, x, y, w, h, r) {
    const radio = Math.min(r, w / 2, h / 2)

    ctx.beginPath()
    ctx.moveTo(x + radio, y)
    ctx.lineTo(x + w - radio, y)

    ctx.quadraticCurveTo(
        x + w, y,
        x + w, y + radio
    )

    ctx.lineTo(x + w, y + h - radio)

    ctx.quadraticCurveTo(
        x + w, y + h,
        x + w - radio, y + h
    )

    ctx.lineTo(x + radio, y + h)

    ctx.quadraticCurveTo(
        x, y + h,
        x, y + h - radio
    )

    ctx.lineTo(x, y + radio)

    ctx.quadraticCurveTo(
        x, y,
        x + radio, y
    )

    ctx.closePath()
}

function ajustarTexto(ctx, texto, ancho) {
    let resultado = String(texto || '')

    if (
        ctx.measureText(resultado).width <= ancho
    ) {
        return resultado
    }

    while (
        resultado.length &&
        ctx.measureText(resultado + '…').width > ancho
    ) {
        resultado = resultado.slice(0, -1)
    }

    return resultado + '…'
}

// ============================================================
// TARJETA MUSICAL PREMIUM
// ============================================================

async function crearTarjeta(video, miniatura) {
    const canvas = createCanvas(1000, 1100)
    const ctx = canvas.getContext('2d')

    // Fondo premium.

    const fondo = ctx.createLinearGradient(
        0, 0, 1000, 1100
    )

    fondo.addColorStop(0, '#080808')
    fondo.addColorStop(0.5, '#151515')
    fondo.addColorStop(1, '#073a24')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, 1000, 1100)

    // Resplandor.

    const brillo = ctx.createRadialGradient(
        800, 200, 10,
        800, 200, 650
    )

    brillo.addColorStop(
        0,
        'rgba(30,215,96,0.22)'
    )

    brillo.addColorStop(
        1,
        'rgba(30,215,96,0)'
    )

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, 1000, 1100)

    // Marco.

    rectRedondeado(
        ctx,
        25, 25, 950, 1050, 40
    )

    ctx.strokeStyle = '#1ed760'
    ctx.lineWidth = 3
    ctx.stroke()

    // Encabezado.

    ctx.textAlign = 'left'
    ctx.fillStyle = '#1ed760'
    ctx.font = 'bold 28px Roboto, sans-serif'

    ctx.fillText(
        'WHATSAPP-BOT',
        65, 85
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 54px Roboto, sans-serif'

    ctx.fillText(
        'PLAY MUSIC ULTRA',
        65, 150
    )

    // Portada musical.

    ctx.save()

    rectRedondeado(
        ctx,
        65, 190, 870, 490, 28
    )

    ctx.clip()

    ctx.fillStyle = '#153e2a'
    ctx.fillRect(65, 190, 870, 490)

    let cargada = false

    if (miniatura) {
        try {
            const imagen = await loadImage(
                miniatura
            )

            ctx.drawImage(
                imagen,
                65, 190, 870, 490
            )

            cargada = true

        } catch {}
    }

    // Portada alternativa.

    if (!cargada) {
        ctx.fillStyle = '#1ed760'
        ctx.beginPath()
        ctx.arc(
            500, 435, 160,
            0, Math.PI * 2
        )
        ctx.fill()

        ctx.fillStyle = '#101010'
        ctx.beginPath()
        ctx.arc(
            500, 435, 125,
            0, Math.PI * 2
        )
        ctx.fill()

        ctx.strokeStyle = '#555555'
        ctx.lineWidth = 3

        for (let r = 50; r <= 110; r += 15) {
            ctx.beginPath()
            ctx.arc(
                500, 435, r,
                0, Math.PI * 2
            )
            ctx.stroke()
        }

        ctx.fillStyle = '#1ed760'
        ctx.beginPath()
        ctx.arc(
            500, 435, 30,
            0, Math.PI * 2
        )
        ctx.fill()

        ctx.fillStyle = '#101010'
        ctx.beginPath()
        ctx.arc(
            500, 435, 8,
            0, Math.PI * 2
        )
        ctx.fill()
    }

    ctx.restore()

    // Título.

    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 44px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(ctx, video.title, 870),
        65, 745
    )

    // Artista.

    ctx.fillStyle = '#b6b6b6'
    ctx.font = '30px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(ctx, video.author, 870),
        65, 795
    )

    // Onda musical.

    for (let i = 0; i < 100; i++) {
        const altura =
            8 +
            Math.abs(
                Math.sin(i * 0.65) *
                Math.cos(i * 0.17)
            ) * 35

        ctx.fillStyle =
            i < 5
                ? '#1ed760'
                : '#686868'

        rectRedondeado(
            ctx,
            65 + i * 8.7,
            835 - altura / 2,
            4,
            altura,
            2
        )

        ctx.fill()
    }

    // Duración.

    ctx.fillStyle = '#ffffff'
    ctx.font = '24px Roboto, sans-serif'

    ctx.textAlign = 'left'
    ctx.fillText('0:00', 65, 885)

    ctx.textAlign = 'right'

    ctx.fillText(
        duracionTexto(video.duration),
        935, 885
    )

    // Botón PLAY.

    ctx.beginPath()

    ctx.arc(
        500, 940, 44,
        0, Math.PI * 2
    )

    ctx.fillStyle = '#1ed760'
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(488, 918)
    ctx.lineTo(488, 962)
    ctx.lineTo(522, 940)
    ctx.closePath()

    ctx.fillStyle = '#101010'
    ctx.fill()

    // Botón anterior.

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(345, 923, 5, 34)

    ctx.beginPath()
    ctx.moveTo(350, 940)
    ctx.lineTo(375, 923)
    ctx.lineTo(375, 957)
    ctx.closePath()
    ctx.fill()

    // Botón siguiente.

    ctx.fillRect(650, 923, 5, 34)

    ctx.beginPath()
    ctx.moveTo(650, 940)
    ctx.lineTo(625, 923)
    ctx.lineTo(625, 957)
    ctx.closePath()
    ctx.fill()

    // Información inferior.

    ctx.textAlign = 'left'
    ctx.fillStyle = '#b6b6b6'
    ctx.font = '23px Roboto, sans-serif'

    ctx.fillText(
        'MP3 • 192 KBPS',
        65, 1020
    )

    ctx.textAlign = 'right'
    ctx.fillStyle = '#1ed760'

    ctx.fillText(
        'TURBO EDITION',
        935, 1020
    )

    return canvas.toBuffer(
        'image/jpeg',
        85
    )
}

// ============================================================
// PREPARAR IMAGEN
// ============================================================

async function prepararImagen(video) {
    let miniatura = null

    try {
        miniatura = await obtenerMiniatura(video)
    } catch {}

    try {
        return await crearTarjeta(
            video,
            miniatura
        )

    } catch (error) {
        if (CONFIG.debug) {
            logError('Tarjeta musical', error)
        }

        return miniatura
    }
}

// ============================================================
// ENVIAR IMAGEN ANTICIPADA
// ============================================================

async function enviarImagen(conn, m, video) {
    if (!CONFIG.enviarImagen) return

    try {
        const imagen = await conTimeout(
            prepararImagen(video),
            8000
        )

        if (!imagen) return

        await conTimeout(
            conn.sendMessage(
                m.chat,
                {
                    image: imagen,

                    caption:
                        `🎵 *${video.title}*\n` +
                        `⏱️ ${duracionTexto(video.duration)}`
                },
                {
                    quoted: m
                }
            ),
            CONFIG.timeoutImagen
        )

    } catch (error) {
        logError('Imagen omitida', error)
    }
}

// ============================================================
// ENVIAR AUDIO MP3
// ============================================================

async function enviarAudio(conn, m, archivo) {
    const buffer = await fs.readFile(archivo)

    if (
        !Buffer.isBuffer(buffer) ||
        buffer.length < 1024
    ) {
        throw new Error(
            'El archivo MP3 está vacío.'
        )
    }

    await conn.sendMessage(
        m.chat,
        {
            audio: buffer,
            mimetype: 'audio/mpeg',
            ptt: false
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// MENSAJES DE ERROR
// ============================================================

function mensajeError(error, etapa) {
    const texto = errorTexto(error)

    if (etapa === 'Envío de audio') {
        return '❌ No pude enviar el audio.'
    }

    if (cookiesInvalidas(error)) {
        return '🍪 Las cookies parecen inválidas.'
    }

    if (/429|too many requests/i.test(texto)) {
        return '📡 YouTube está limitando las solicitudes.'
    }

    if (accesoRestringido(error)) {
        return '🔒 Contenido restringido por YouTube.'
    }

    if (
        /timeout|timed out|etimedout|SIGKILL|tiempo de espera/i
            .test(texto)
    ) {
        return '⌛ La operación tardó demasiado.'
    }

    if (/7 minutos|duraci[oó]n/i.test(texto)) {
        return '⏱️ Máximo permitido: 7 minutos.'
    }

    if (/tama[nñ]o/i.test(texto)) {
        return '💾 Tamaño de audio no permitido.'
    }

    if (/enlaces de YouTube/i.test(texto)) {
        return '🔗 Solo se permiten enlaces de YouTube.'
    }

    if (
        /no se encontraron|no encontr[eé]/i
            .test(texto)
    ) {
        return '🔎 No encontré esa canción.'
    }

    if (/ENOSPC/i.test(texto)) {
        return '💾 El servidor no tiene espacio.'
    }

    if (
        /ENOENT|EACCES|ejecutable|ffmpeg|ffprobe/i
            .test(texto)
    ) {
        return '⚙️ Falta una dependencia del servidor.'
    }

    return '❌ No pude descargar la canción.'
}

// ============================================================
// MENÚ
// ============================================================

function crearMenu(prefijo) {
    return [
        '🎧 *PLAY MUSIC ULTRA*',
        '',
        `➜ ${prefijo}play nombre de la canción`,
        `➜ ${prefijo}mp3 enlace de YouTube`,
        '',
        '🎵 MP3 • 192 kbps',
        '⏱️ Máximo: 7 minutos',
        '⌛ Cooldown: 5 minutos',
        '',
        '👑 Owners y admins sin cooldown.'
    ].join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, contexto = {}) => {
    const conn = contexto.conn

    if (!conn) return

    // Exclusivamente grupos.

    if (
        !m.isGroup ||
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const args = Array.isArray(contexto.args)
        ? contexto.args
        : []

    const query = limpiar(
        contexto.text || args.join(' '),
        250
    )

    const prefijo =
        contexto.usedPrefix || '.'

    if (
        !query ||
        ['menu', 'ayuda', 'help']
            .includes(query.toLowerCase())
    ) {
        return m.reply(crearMenu(prefijo))
    }

    if (!ffmpeg) {
        await reaccionar(conn, m, '❌')

        return m.reply(
            '❌ FFmpeg no está disponible.'
        )
    }

    limpiarMemoria()

    const autor = obtenerAutor(m)

    if (!autor) return

    const identidades = await obtenerIdentidades(
        m,
        conn
    )

    const privilegiado = esPrivilegiado(
        m,
        contexto,
        identidades
    )

    const clave = identidades.find(
        jid => jid.endsWith('@s.whatsapp.net')
    ) || autor

    // ========================================================
    // COOLDOWN
    // ========================================================

    if (!privilegiado) {
        const restante = Math.max(
            cooldownRestante(clave),
            ...identidades.map(cooldownRestante)
        )

        if (restante > 0) {
            const aviso =
                memoria.avisos.get(clave) || 0

            if (aviso > Date.now()) return

            memoria.avisos.set(
                clave,
                Date.now() + 30000
            )

            await reaccionar(conn, m, '⏳')

            const frase =
                FRASES[randomInt(FRASES.length)]

            return m.reply(
                `😂 ${frase}\n` +
                `⏱️ Esperá: *${duracionTexto(
                    Math.ceil(restante / 1000)
                )}*`
            )
        }
    }

    // ========================================================
    // PROTECCIÓN DE RECURSOS
    // ========================================================

    if (
        memoria.activos.has(m.chat) ||
        memoria.usuarios.has(clave) ||
        identidades.some(
            jid => memoria.usuarios.has(jid)
        ) ||
        memoria.activos.size >= CONFIG.maxConcurrent
    ) {
        await reaccionar(conn, m, '⏳')
        return
    }

    memoria.activos.add(m.chat)
    memoria.usuarios.add(clave)

    for (const jid of identidades) {
        memoria.usuarios.add(jid)
    }

    let carpeta = null
    let etapa = 'Preparación'
    let reaccionInicial = null

    try {
        // ====================================================
        // REACCIÓN INICIAL SIN BLOQUEAR LA BÚSQUEDA
        // ====================================================

        reaccionInicial = reaccionar(
            conn,
            m,
            '🎧'
        )

        // ====================================================
        // VERIFICAR DEPENDENCIAS EN PARALELO
        // ====================================================

        const ejecutableFFprobe =
            typeof ffprobe === 'string'
                ? ffprobe
                : ffprobe && ffprobe.path

        if (!ejecutableFFprobe) {
            throw new Error(
                'FFprobe no está disponible.'
            )
        }

        await Promise.all([
            localizarYTDLP(),
            fs.access(ffmpeg),
            fs.access(ejecutableFFprobe)
        ])

        // ====================================================
        // CARPETA TEMPORAL
        // ====================================================

        carpeta = await fs.mkdtemp(
            path.join(
                os.tmpdir(),
                'whatsapp-play-'
            )
        )

        // ====================================================
        // COOKIES
        // ====================================================

        const originalCookies =
            await detectarCookies()

        let cookies = null

        if (originalCookies) {
            cookies = path.join(
                carpeta,
                'youtube-cookies.txt'
            )

            const contenido = await fs.readFile(
                originalCookies,
                'utf8'
            )

            await fs.writeFile(
                cookies,

                contenido
                    .replace(/^\uFEFF/, '')
                    .replace(/\r\n/g, '\n'),

                {
                    mode: 0o600
                }
            )
        }

        // ====================================================
        // BUSCAR CANCIÓN
        // ====================================================

        etapa = 'Búsqueda'

        const resultado = await searchVideo(
            query,
            cookies
        )

        const video = resultado.video

        cookies = resultado.cookies

        if (!videoPermitido(video)) {
            throw new Error(
                'Video no disponible o superior a 7 minutos.'
            )
        }

        // ====================================================
        // MODO TURBO
        //
        // La descarga comienza inmediatamente.
        // La imagen se prepara al mismo tiempo.
        // No espera a que termine el MP3.
        // ====================================================

        etapa = 'Descarga'

        const tareaAudio = descargarSeguro(
            video,
            cookies,
            carpeta
        ).then(async archivo => {
            const info = await validarAudio(
                archivo
            )

            return {
                archivo,
                info
            }
        })

        const tareaImagen = enviarImagen(
            conn,
            m,
            video
        )

        // Esperar ambas tareas sin perder errores.

        const resultados = await Promise.allSettled([
            tareaAudio,
            tareaImagen
        ])

        const resultadoAudio = resultados[0]

        if (resultadoAudio.status === 'rejected') {
            throw resultadoAudio.reason
        }

        const archivo =
            resultadoAudio.value.archivo

        const info =
            resultadoAudio.value.info

        // ====================================================
        // ENVIAR AUDIO
        // ====================================================

        etapa = 'Envío de audio'

        await enviarAudio(
            conn,
            m,
            archivo
        )

        // ====================================================
        // COOLDOWN SOLO DESPUÉS DEL ENVÍO
        // ====================================================

        if (!privilegiado) {
            const vence =
                Date.now() + CONFIG.cooldown

            memoria.cooldowns.set(
                clave,
                vence
            )

            for (const jid of identidades) {
                memoria.cooldowns.set(
                    jid,
                    vence
                )
            }
        }

        // ====================================================
        // REACCIÓN FINAL
        // ====================================================

        if (reaccionInicial) {
            await reaccionInicial
        }

        await reaccionar(
            conn,
            m,
            '✅'
        )

        if (CONFIG.mostrarEnvios) {
            console.log(
                '[PLAY-V3.8] 🎵 Enviado:',
                video.title,
                '|',
                duracionTexto(info.duration),
                '|',
                tamañoTexto(info.size)
            )
        }

    } catch (error) {
        logError(etapa, error)

        // Invalidar búsqueda si falló la descarga.

        if (etapa === 'Descarga') {
            memoria.cache.delete(
                claveCache(query, true)
            )

            memoria.cache.delete(
                claveCache(query, null)
            )
        }

        if (reaccionInicial) {
            await reaccionInicial
        }

        await reaccionar(
            conn,
            m,
            '❌'
        )

        try {
            await m.reply(
                mensajeError(error, etapa)
            )
        } catch {}

    } finally {

        // ====================================================
        // LIMPIEZA AUTOMÁTICA
        // ====================================================

        if (carpeta) {
            try {
                await fs.rm(
                    carpeta,
                    {
                        recursive: true,
                        force: true
                    }
                )

            } catch (error) {
                logError(
                    'Limpieza',
                    error
                )
            }
        }

        memoria.activos.delete(m.chat)
        memoria.usuarios.delete(clave)

        for (const jid of identidades) {
            memoria.usuarios.delete(jid)
        }
    }
}

// ============================================================
// COMANDOS
// ============================================================

handler.help = [
    'play <canción>',
    'mp3 <canción>',
    'ytmp3 <enlace>',
    'ytaudio <canción>',
    'playaudio <canción>',
    'audio <canción>',
    'musica <canción>'
]

handler.tags = ['downloader']

handler.command =
    /^(play|mp3|ytmp3|ytaudio|playaudio|audio|musica|música)$/i

handler.group = true
handler.private = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
