
/**
 * 📂 plugins/_play2.js
 * 🤖 WHATSAPP-BOT
 *
 * 🎬 PLAY2 ULTRA V3.0
 * PREMIUM VIDEO EDITION
 *
 * ✅ Descarga optimizada
 * ✅ Consola limpia
 * ✅ Tres registros por envío exitoso
 * ✅ Errores sin spam
 * ✅ Cookies automáticas
 * ✅ Conversión inteligente
 * ✅ Video y documento
 * ✅ Owners y admins sin cooldown
 * ✅ Compatible con PN y LID
 * 🚫 Sin privados
 * 🚫 Sin spam
 */

import { fileTypeFromFile } from 'file-type'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import yts from 'yt-search'
import ffmpeg from 'ffmpeg-static'
import ffprobe from 'ffprobe-static'

import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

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
    maxDuration: 420,
    cooldown: 300000,
    maxConcurrent: 2,

    videoQuality: 720,
    documentQuality: 1080,

    maxVideo: 50 * 1024 * 1024,
    maxDocument: 100 * 1024 * 1024,
    maxDownload: 150 * 1024 * 1024,

    searchTimeout: 60000,
    downloadTimeout: 180000,
    conversionTimeout: 180000,

    concurrentFragments: 4,

    usarCookies: true,
    fallbackSinCookies: true,

    cacheDuration: 900000,
    maxCache: 200,

    reacciones: true,

    // Consola limpia.
    mostrarErrores: true,
    mostrarEnvios: true,
    mostrarProgreso: true,

    // Un error idéntico cada 60 segundos.
    cooldownError: 60000
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.play2.v3'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        grupos: new Set(),
        usuarios: new Set(),
        cooldowns: new Map(),
        avisos: new Map(),
        cache: new LRUCache({ max: CONFIG.maxCache, ttl: CONFIG.cacheDuration }),
        cola: new PQueue({ concurrency: CONFIG.maxConcurrent })
    }
}

const memoria = global[REGISTRO]

if (!(memoria.errores instanceof Map)) {
    memoria.errores = new Map()
}

const DOCUMENTOS = new Set([
    'play4',
    'playdoc2',
    'videodoc'
])

// ============================================================
// 🛠️ UTILIDADES
// ============================================================

function limpiar(value, max = 250) {
    return String(value || '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
}

function duracion(seconds) {
    const total = Math.max(
        0,
        Math.floor(Number(seconds) || 0)
    )

    return `${Math.floor(total / 60)}:${
        String(total % 60).padStart(2, '0')
    }`
}

function mb(bytes) {
    return (bytes / 1024 / 1024).toFixed(2)
}

function limpiarNombre(value) {
    return String(value || 'video')
        .replace(/[\\/:*?"<>|\x00-\x1F]/g, '')
        .trim()
        .slice(0, 100) || 'video'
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
// 🖥️ CONSOLA LIMPIA V2.1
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

// ============================================================
// 📋 REGISTROS ESENCIALES
// ============================================================

function playLog(mensaje, final = false) {

    if (
        final
            ? !CONFIG.mostrarEnvios
            : !CONFIG.mostrarProgreso
    ) return

    const seguro = limpiar(
        String(mensaje || '')

            .replace(
                /[\u202A-\u202E\u2066-\u2069]/g,
                ''
            )

            .replace(
                /https?:\/\/[^\s"'<>]+/gi,
                '[URL]'
            )

            .replace(
                /\b(?:authorization|cookies?|set-cookie|password|token|access_token|refresh_token|api[_-]?key)\s*[:=]\s*[^\r\n]+/gi,
                '[DATO PROTEGIDO]'
            )

            .replace(
                /\bBearer\s+\S+/gi,
                '[DATO PROTEGIDO]'
            ),

        350
    )

    console.log('[PLAY2] ' + seguro)
}

// ============================================================
// ❌ ERRORES SIN SPAM
// ============================================================

function logError(etapa, error) {

    if (!CONFIG.mostrarErrores) return

    const detalle = errorTexto(error)

    let motivo = mensajeError(error, etapa)
        .replace(/^[^\p{L}\p{N}]+/u, '')

    if (etapa === 'Limpieza') {

        motivo = 'No pude eliminar los archivos temporales.'

    } else if (
        /no se encontr[oó].*yt-dlp/i.test(detalle)
    ) {

        motivo = 'No se encontró yt-dlp.'

    } else if (
        /no se gener[oó] el archivo de video/i.test(detalle)
    ) {

        motivo = 'No se generó el archivo de video.'

    } else if (
        /video inv[aá]lido/i.test(detalle)
    ) {

        motivo = 'Archivo de video inválido.'
    }

    const ahora = Date.now()

    const clave = etapa + ':' + motivo

    // Eliminar registros vencidos.

    for (const [id, vence] of memoria.errores) {

        if (vence <= ahora) {

            memoria.errores.delete(id)
        }
    }

    // No repetir el mismo error durante 60 segundos.

    if (
        (memoria.errores.get(clave) || 0) > ahora
    ) return

    memoria.errores.set(
        clave,
        ahora + CONFIG.cooldownError
    )

    console.error(
        `[PLAY2] ❌ ${etapa}: ${motivo}`
    )
}

// ============================================================
// 👤 IDENTIDADES PN / LID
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
// 👑 OWNERS Y ADMINISTRADORES
// ============================================================

function esPrivilegiado(m, contexto, ids) {

    if (
        contexto.isAdmin ||
        contexto.isOwner ||
        contexto.isROwner ||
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
// 🎬 REACCIONES
// ============================================================

async function react(conn, m, emoji) {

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
// 🧹 LIMPIEZA DE MEMORIA
// ============================================================

function limpiarMemoria() {

    const ahora = Date.now()

    for (const [id, vence] of memoria.cooldowns) {

        if (vence <= ahora) {

            memoria.cooldowns.delete(id)
        }
    }

    for (const [id, vence] of memoria.avisos) {

        if (vence <= ahora) {

            memoria.avisos.delete(id)
        }
    }

    for (const [id, dato] of memoria.cache) {

        if (dato.vence <= ahora) {

            memoria.cache.delete(id)
        }
    }
}

// ============================================================
// 🔗 IDENTIFICAR ENLACES DE YOUTUBE
// ============================================================

function obtenerVideoId(value) {

    const texto = String(value || '').trim()

    if (/^[A-Za-z0-9_-]{11}$/.test(texto)) {

        return texto
    }

    try {

        const url = new URL(texto)

        if (
            !['http:', 'https:'].includes(url.protocol) ||
            url.username ||
            url.password
        ) {

            return null
        }

        let id = ''

        if (url.hostname === 'youtu.be') {

            id = url.pathname.split('/')[1]

        } else if (

            [
                'youtube.com',
                'www.youtube.com',
                'm.youtube.com',
                'music.youtube.com'
            ].includes(url.hostname)

        ) {

            id = url.searchParams.get('v') || ''

            if (!id) {

                const partes = url.pathname.split('/')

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
// ⚡ LOCALIZAR YT-DLP
// ============================================================

let ejecutableYTDLP = null
let buscandoEjecutable = null

async function buscarEjecutable() {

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

            return candidato

        } catch {}
    }

    throw new Error(
        'No se encontró el ejecutable yt-dlp.'
    )
}

async function localizarYTDLP() {

    if (ejecutableYTDLP) {

        return ejecutableYTDLP
    }

    if (!buscandoEjecutable) {

        buscandoEjecutable = buscarEjecutable()

            .then(binario => {

                ejecutableYTDLP = binario

                return binario

            }).finally(() => {

                buscandoEjecutable = null
            })
    }

    return buscandoEjecutable
}

// ============================================================
// 🚀 EJECUTAR YT-DLP SIN SPAM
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

    // No imprimir stdout ni stderr.
    // Sin registros técnicos innecesarios.

    return resultado.stdout
}

// ============================================================
// 🍪 DETECTAR COOKIES AUTOMÁTICAMENTE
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

            if (tieneYoutube) {

                return ruta
            }

        } catch {}
    }

    return null
}

async function prepararCookies(folder) {

    const original = await detectarCookies()

    if (!original) return null

    const destino = path.join(
        folder,
        'youtube-cookies.txt'
    )

    const contenido = await fs.readFile(
        original,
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
// ⚙️ ARGUMENTOS BASE
// ============================================================

function opcionesBase(cookies) {

    const argumentos = [

        '--ignore-config',

        '--no-playlist',

        '--no-progress',

        '--no-cache-dir',

        '--socket-timeout', '20',

        '--retries', '1',

        '--fragment-retries', '2',

        '--js-runtimes',
        `node:${process.execPath}`
    ]

    if (cookies) {

        argumentos.push(
            '--cookies',
            cookies
        )
    }

    return argumentos
}

// ============================================================
// 🔍 DETECTAR ERRORES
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
// 📋 INTERPRETAR JSON
// ============================================================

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

    throw new Error(
        'Respuesta JSON inválida.'
    )
}

// ============================================================
// 🎬 NORMALIZAR VIDEO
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
            data.title || 'Video de YouTube',
            180
        ),

        author: limpiar(
            data.channel ||
            data.uploader ||
            'YouTube',
            100
        ),

        seconds: Number(data.duration || 0),

        url:
            'https://www.youtube.com/watch?v=' +
            id,

        isLive: Boolean(
            data.is_live ||
            data.live_status === 'is_live' ||
            data.live_status === 'is_upcoming'
        )
    }
}

function videoPermitido(video) {

    return Boolean(
        video &&
        !video.isLive &&
        Number.isFinite(video.seconds) &&
        video.seconds > 0 &&
        video.seconds <= CONFIG.maxDuration
    )
}

// ============================================================
// 🧠 CACHÉ DE BÚSQUEDAS
// ============================================================

function claveCache(query, cookies) {

    return (

        cookies ? 'cookies:' : 'publico:'

    ) + (

        obtenerVideoId(query) ||

        query.toLowerCase().trim()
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

    return { ...dato.video }
}

function guardarCache(query, cookies, video) {

    if (!videoPermitido(video)) return

    const clave = claveCache(query, cookies)

    memoria.cache.delete(clave)

    memoria.cache.set(clave, {

        video: { ...video },

        vence:
            Date.now() +
            CONFIG.cacheDuration
    })

    while (memoria.cache.size > CONFIG.maxCache) {

        memoria.cache.delete(
            memoria.cache.keys().next().value
        )
    }
}

// ============================================================
// 🔎 OBTENER METADATOS REALES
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

        CONFIG.searchTimeout
    )

    return normalizarVideo(
        interpretarJSON(salida)
    )
}

// ============================================================
// 🔎 BÚSQUEDA DIRECTA SIN YT-SEARCH
// ============================================================

async function buscarVideo(query, cookies) {

    const cache = obtenerCache(query, cookies)

    if (cache) return cache

    const id = obtenerVideoId(query)

    if (
        !id &&
        /https?:\/\/|www\./i.test(query)
    ) {

        throw new Error(
            'Enlace de YouTube inválido.'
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
                'Solo se permiten videos de hasta 7 minutos.'
            )
        }

        guardarCache(
            query,
            cookies,
            video
        )

        return video
    }

    // Búsqueda ligera; yt-dlp sigue validando y descargando.
    let candidatosYT = []
    try {
        const encontrados = await conTimeout(yts(query), 15000)
        candidatosYT = (encontrados.videos || []).filter(v =>
            /^[A-Za-z0-9_-]{11}$/.test(v.videoId || '') &&
            Number(v.seconds) > 0 && Number(v.seconds) <= CONFIG.maxDuration && !v.live
        )
    } catch {}
    if (candidatosYT.length) {
        const v = candidatosYT[0]
        const video = normalizarVideo({ id: v.videoId, title: v.title,
            channel: v.author?.name, duration: v.seconds })
        guardarCache(query, cookies, video)
        return video
    }
    // Buscar hasta cinco resultados.

    const salida = await ejecutarYTDLP(

        [
            ...opcionesBase(cookies),

            '--flat-playlist',

            '--dump-single-json',

            '--skip-download',

            '--',

            'ytsearch5:' + query
        ],

        CONFIG.searchTimeout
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
            'No encontré ningún video.'
        )
    }

    const candidatos = videos.filter(video =>

        !video.isLive &&

        (
            video.seconds === 0 ||
            video.seconds <= CONFIG.maxDuration
        )
    )

    if (!candidatos.length) {

        throw new Error(
            'No encontré videos de hasta 7 minutos.'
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
                cookiesInvalidas(error) ||
                accesoRestringido(error)
            ) {

                throw error
            }
        }
    }

    if (ultimoError) throw ultimoError

    throw new Error(
        'No encontré un video disponible.'
    )
}

// ============================================================
// 🛡️ BÚSQUEDA SEGURA
// ============================================================

async function buscarSeguro(query, cookies) {

    try {

        return {

            video: await buscarVideo(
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

                video: await buscarVideo(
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
// 📥 DESCARGA OPTIMIZADA
// Prioriza H264 y AAC.
// ============================================================

async function descargarVideo(
    video,
    folder,
    documento,
    cookies
) {

    const quality = documento

        ? CONFIG.documentQuality

        : CONFIG.videoQuality

    const maxSize = documento

        ? CONFIG.maxDocument

        : CONFIG.maxVideo

    const maxMB = Math.floor(
        maxSize / 1024 / 1024
    )

    const maxDownloadMB = Math.floor(
        CONFIG.maxDownload / 1024 / 1024
    )

    const format = [

        // MP4 directo.

        `b[height<=${quality}][ext=mp4][vcodec^=avc1][acodec^=mp4a][filesize<=${maxMB}M]`,

        // H264 y AAC separados.

        `bv[height<=${quality}][ext=mp4][vcodec^=avc1]+ba[ext=m4a][acodec^=mp4a]`,

        // MP4 compatible sin tamaño conocido.

        `b[height<=${quality}][ext=mp4][vcodec^=avc1][acodec^=mp4a]`,

        // H264 con otro formato de audio.

        `bv[height<=${quality}][vcodec^=avc1]+ba`,

        // Otros formatos como última opción.

        `bv[height<=${quality}]+ba`,

        `b[height<=${quality}]`

    ].join('/')

    const salida = await ejecutarYTDLP(

        [
            ...opcionesBase(cookies),

            '--format',
            format,

            '--output',
            path.join(
                folder,
                'source.%(ext)s'
            ),

            '--merge-output-format',
            'mp4/mkv',

            '--ffmpeg-location',
            ffmpeg,

            '--concurrent-fragments',
            String(CONFIG.concurrentFragments),

            '--max-filesize',
            `${maxDownloadMB}M`,

            '--match-filter',
            `duration <= ${CONFIG.maxDuration} & !is_live`,

            '--print',
            'after_move:title',

            '--no-simulate',

            '--',

            video.url
        ],

        CONFIG.downloadTimeout
    )

    if (salida.trim()) {

        const lineas = salida.trim().split(/\r?\n/)

        video.title = limpiar(
            lineas[lineas.length - 1],
            180
        ) || video.title
    }

    const archivos = await fs.readdir(folder)

    const source = archivos.find(file =>

        /^source\.(mp4|webm|mkv|mov)$/i.test(file)
    )

    if (!source) {

        throw new Error(
            'No se generó el archivo de video.'
        )
    }

    const file = path.join(
        folder,
        source
    )

    const stats = await fs.stat(file)

    if (
        !stats.isFile() ||
        stats.size < 1024 ||
        stats.size > CONFIG.maxDownload
    ) {

        throw new Error(
            'Tamaño de descarga inválido.'
        )
    }

    return file
}

// ============================================================
// 📥 DESCARGA SEGURA
// ============================================================

async function descargarSeguro(
    video,
    folder,
    documento,
    cookies
) {

    try {

        return await descargarVideo(
            video,
            folder,
            documento,
            cookies
        )

    } catch (error) {

        if (
            cookies &&
            CONFIG.fallbackSinCookies &&
            cookiesInvalidas(error) &&
            !accesoRestringido(error)
        ) {

            const archivos = await fs.readdir(
                folder
            )

            for (const nombre of archivos) {

                if (!nombre.startsWith('source.')) {

                    continue
                }

                await fs.rm(
                    path.join(folder, nombre),
                    {
                        recursive: true,
                        force: true
                    }
                )
            }

            return descargarVideo(
                video,
                folder,
                documento,
                null
            )
        }

        throw error
    }
}

// ============================================================
// 🔍 ANALIZAR VIDEO CON FFPROBE
// ============================================================

function obtenerFFprobe() {

    return typeof ffprobe === 'string'

        ? ffprobe

        : ffprobe && ffprobe.path
}

async function analizarVideo(file) {

    const real = await fileTypeFromFile(file)
    if (!real || !['mp4', 'm4v', 'mov', 'webm', 'mkv'].includes(real.ext)) {
        throw new Error('Video inválido: formato real no compatible.')
    }
    const ejecutable = obtenerFFprobe()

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

            file
        ],

        {
            timeout: 15000,
            maxBuffer: 4 * 1024 * 1024
        }
    )

    const data = JSON.parse(
        resultado.stdout
    )

    const streams = Array.isArray(data.streams)

        ? data.streams

        : []

    const video = streams.find(
        stream =>
            stream.codec_type === 'video' &&
            !(
                stream.disposition &&
                stream.disposition.attached_pic
            )
    )

    const audio = streams.find(
        stream => stream.codec_type === 'audio'
    )

    if (!video) {

        throw new Error('Video inválido.')
    }

    const stats = await fs.stat(file)

    return {

        file,
        realType: real.ext,
        fps: (() => {
            const [a,b] = String(video.avg_frame_rate || '0/1').split('/').map(Number)
            return b > 0 && Number.isFinite(a/b) ? a/b : 0
        })(),
        size: stats.size,

        width: Number(video.width || 0),

        height: Number(video.height || 0),

        videoCodec: video.codec_name,

        audioCodec: audio
            ? audio.codec_name
            : null,

        pixelFormat: video.pix_fmt,

        videoIndex: video.index,

        audioIndex: audio
            ? audio.index
            : null,

        duration: Number(
            data.format &&
            data.format.duration || 0
        ),

        format:
            data.format &&
            data.format.format_name || ''
    }
}

// ============================================================
// 📏 LÍMITES DE VIDEO
// ============================================================

function validarDuracion(info) {

    if (
        !Number.isFinite(info.duration) ||
        info.duration <= 0 ||
        info.duration > CONFIG.maxDuration + 1
    ) {

        throw new Error(
            'Solo se permiten videos de hasta 7 minutos.'
        )
    }
}

function dimensionesPermitidas(info, documento) {

    const maxWidth = documento
        ? 1920
        : 1280

    const maxHeight = documento
        ? CONFIG.documentQuality
        : CONFIG.videoQuality

    return (
        info.width > 0 &&
        info.height > 0 &&
        info.width <= maxWidth &&
        info.height <= maxHeight &&
        info.width % 2 === 0 &&
        info.height % 2 === 0
    )
}

// ============================================================
// ⚡ COMPATIBILIDAD DE VIDEO
// ============================================================

function videoCompatible(info, documento) {

    return (
        info.videoCodec === 'h264' &&
        info.pixelFormat === 'yuv420p' &&
        dimensionesPermitidas(
            info,
            documento
        )
    )
}

function audioCompatible(info) {

    return (
        info.audioCodec === 'aac' ||
        info.audioCodec === null
    )
}

function compatible(info, maxSize, documento) {

    return (

        info.realType === 'mp4' && path.extname(info.file)
            .toLowerCase() === '.mp4' &&

        info.format.split(',')
            .includes('mp4') &&

        videoCompatible(
            info,
            documento
        ) &&

        audioCompatible(info) &&

        info.size >= 1024 &&

        info.size <= maxSize
    )
}

// ============================================================
// 🛠️ EJECUTAR FFMPEG SIN SPAM
// ============================================================

async function ejecutarFFmpeg(args, timeout) {

    await exec(

        ffmpeg,

        [
            '-hide_banner',

            '-loglevel', 'error',

            '-nostdin',

            '-y',

            ...args
        ],

        {
            timeout,
            maxBuffer: 4 * 1024 * 1024,
            killSignal: 'SIGKILL'
        }
    )
}

// ============================================================
// 🎥 MAPEAR PISTAS REALES
// ============================================================

function mapearPistas(info) {

    const args = [

        '-map',

        `0:${info.videoIndex}`
    ]

    if (info.audioIndex !== null) {

        args.push(

            '-map',

            `0:${info.audioIndex}`
        )
    }

    return args
}

// ============================================================
// 🔄 REMUX SIN RECODIFICAR
// ============================================================

async function remuxVideo(original, output) {

    await ejecutarFFmpeg(

        [
            '-i', original.file,

            ...mapearPistas(original),

            '-c', 'copy',

            '-movflags', '+faststart',

            output
        ],

        30000
    )

    return analizarVideo(output)
}

// ============================================================
// 🎵 CONVERTIR SOLAMENTE EL AUDIO
// ============================================================

async function convertirSoloAudio(
    original,
    output
) {

    await ejecutarFFmpeg(

        [
            '-i', original.file,

            ...mapearPistas(original),

            '-c:v', 'copy',

            '-c:a', 'aac',

            '-b:a', '96k',

            '-ar', '44100',

            '-ac', '2',

            '-movflags', '+faststart',

            output
        ],

        60000
    )

    return analizarVideo(output)
}

// ============================================================
// 🎥 CONVERSIÓN COMPLETA
// Únicamente como última opción.
// ============================================================

async function convertirCompleto(
    original,
    output,
    documento,
    maxSize,
    factor = 1
) {

    const quality = documento

        ? CONFIG.documentQuality

        : CONFIG.videoQuality

    const maxWidth = documento
        ? 1920
        : 1280

    const totalBitrate = Math.floor(

        maxSize *
        8 *
        0.82 /
        original.duration /
        1000
    )

    const audioBitrate = original.audioCodec
        ? 96
        : 0

    const bitrate = Math.max(

        150,

        Math.min(
            documento ? 3500 : 2200,
            Math.floor((totalBitrate - audioBitrate) * factor)
        )
    )

    const filtro =

        `scale=w='min(${maxWidth},iw)':` +

        `h='min(${quality},ih)':` +

        'force_original_aspect_ratio=decrease:' +

        'force_divisible_by=2'

    const argumentos = [

        '-i', original.file,

        ...mapearPistas(original),

        '-vf', filtro,

        '-c:v', 'libx264',

        '-preset', 'ultrafast',

        '-pix_fmt', 'yuv420p',

        ...(original.fps > 60 ? ['-r', '60'] : []),

        '-b:v', `${bitrate}k`,

        '-maxrate', `${bitrate}k`,

        '-bufsize', `${bitrate * 2}k`,

        '-threads', '2'
    ]

    if (original.audioCodec) {

        argumentos.push(

            '-c:a', 'aac',

            '-b:a', '96k',

            '-ar', '44100',

            '-ac', '2'
        )
    }

    argumentos.push(

        '-movflags', '+faststart',

        output
    )

    await ejecutarFFmpeg(

        argumentos,

        CONFIG.conversionTimeout
    )

    return analizarVideo(output)
}

// ============================================================
// 🛡️ VALIDAR RESULTADO FINAL
// ============================================================

function resultadoValido(
    original,
    resultado,
    maxSize,
    documento
) {

    if (
        !compatible(
            resultado,
            maxSize,
            documento
        )
    ) {

        return false
    }

    if (
        original.audioCodec &&
        !resultado.audioCodec
    ) {

        return false
    }

    if (
        !Number.isFinite(resultado.duration) ||
        resultado.duration <= 0 ||
        resultado.duration > CONFIG.maxDuration + 1
    ) {

        return false
    }

    const diferencia = Math.abs(

        original.duration -

        resultado.duration
    )

    if (diferencia > 3) {

        return false
    }

    return true
}

// ============================================================
// ⚡ PREPARACIÓN INTELIGENTE
// ============================================================

async function prepararVideo(
    source,
    folder,
    documento,
    conn,
    m
) {

    const original = await analizarVideo(source)

    validarDuracion(original)

    const maxSize = documento

        ? CONFIG.maxDocument

        : CONFIG.maxVideo

    // ========================================================
    // ⚡ MODO 1: ENVÍO DIRECTO
    // ========================================================

    if (
        compatible(
            original,
            maxSize,
            documento
        )
    ) {

        return {

            ...original,

            modo: 'DIRECTO'
        }
    }

    await react(conn, m, '⚙️')

    const output = path.join(
        folder,
        'whatsapp.mp4'
    )

    // ========================================================
    // 🔄 MODO 2: REMUX
    // ========================================================

    if (
        videoCompatible(original, documento) &&
        audioCompatible(original) &&
        original.size <= maxSize
    ) {

        try {

            const resultado = await remuxVideo(
                original,
                output
            )

            if (
                resultadoValido(
                    original,
                    resultado,
                    maxSize,
                    documento
                )
            ) {

                return {

                    ...resultado,

                    modo: 'REMUX'
                }
            }

        } catch {}
    }

    // ========================================================
    // 🎵 MODO 3: CONVERTIR SOLO AUDIO
    // ========================================================

    if (
        videoCompatible(original, documento) &&
        !audioCompatible(original) &&
        original.size <= maxSize
    ) {

        try {

            const resultado =
                await convertirSoloAudio(
                    original,
                    output
                )

            if (
                resultadoValido(
                    original,
                    resultado,
                    maxSize,
                    documento
                )
            ) {

                return {

                    ...resultado,

                    modo: 'SOLO AUDIO'
                }
            }

        } catch {}
    }

    // ========================================================
    // 🎥 MODO 4: CONVERSIÓN COMPLETA
    // ========================================================

    let resultado = await convertirCompleto(
        original,
        output,
        documento,
        maxSize
    )

    if (resultado.size > maxSize) {
        resultado = await convertirCompleto(original, output, documento, maxSize,
            Math.min(0.75, maxSize / resultado.size * 0.85))
    }
    if (
        !resultadoValido(
            original,
            resultado,
            maxSize,
            documento
        )
    ) {

        throw new Error(
            'El video convertido no es compatible o supera el límite.'
        )
    }

    return {

        ...resultado,

        modo: 'CONVERSIÓN COMPLETA'
    }
}

// ============================================================
// 📤 ENVIAR VIDEO O DOCUMENTO
// ============================================================

async function enviarVideo(
    conn,
    m,
    video,
    resultado,
    documento
) {

    const caption = `🎬 *${video.title}*\n` +
        `${video.author}\n` +
        `⏱ ${duracion(resultado.duration)} · ${resultado.width}×${resultado.height} · ${mb(resultado.size)} MB` +
        (resultado.fps > 0 ? ` · ${Math.round(resultado.fps)} FPS` : '')

    // ========================================================
    // 📁 ENVÍO COMO DOCUMENTO
    // ========================================================

    if (documento) {

        await conn.sendMessage(

            m.chat,

            {

                document: {
                    url: resultado.file
                },

                mimetype: 'video/mp4',

                fileName:
                    `${limpiarNombre(video.title)}.mp4`,

                caption
            },

            {

                quoted: m
            }
        )

        return
    }

    // ========================================================
    // 🎥 ENVÍO COMO VIDEO
    // ========================================================

    await conn.sendMessage(

        m.chat,

        {

            video: {
                url: resultado.file
            },

            mimetype: 'video/mp4',

            gifPlayback: false,

            caption
        },

        {

            quoted: m
        }
    )
}

// ============================================================
// ❌ MENSAJES DE ERROR
// ============================================================

function mensajeError(error, etapa) {

    const texto = errorTexto(error)

    if (etapa === 'Envío') {

        return '❌ No pude enviar el video.'
    }

    if (cookiesInvalidas(error)) {

        return '🍪 Las cookies de YouTube parecen inválidas.'
    }

    if (/429|too many requests/i.test(texto)) {

        return '📡 YouTube está limitando las solicitudes.'
    }

    if (accesoRestringido(error)) {

        return '🔒 YouTube restringió la descarga.'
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

    if (/tama[nñ]o|supera el límite/i.test(texto)) {

        return '📦 El video supera el tamaño permitido.'
    }

    if (/enlace.*inválido/i.test(texto)) {

        return '🔗 Solo se permiten enlaces de YouTube.'
    }

    if (
        /no encontr[eé]|no se encontraron/i
            .test(texto)
    ) {

        return '🔎 No encontré ese video.'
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

    if (etapa === 'Conversión') {

        return '❌ No pude preparar el video.'
    }

    return '❌ No pude descargar el video.'
}

// ============================================================
// 📋 MENÚ SIMPLE
// ============================================================

function crearMenu(prefijo) {

    return [

        '🎬 *PLAY2 ULTRA*',

        '',

        `➜ ${prefijo}play2 nombre o enlace`,

        `➜ ${prefijo}play4 nombre o enlace`,

        '',

        '🎥 Video: hasta 720p / 50 MB',

        '📁 Documento: hasta 1080p / 100 MB',

        '⏱️ Máximo: 7 minutos',

        '⌛ Cooldown: 5 minutos',

        '',

        '👑 Owners y admins sin cooldown.'

    ].join('\n')
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, contexto = {}) => {

    const conn = contexto.conn

    if (!conn) return

    // ========================================================
    // 🏢 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (
        !m.isGroup ||
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const inicio = Date.now()

    const args = Array.isArray(contexto.args)

        ? contexto.args

        : []

    const query = limpiar(
        contexto.text || args.join(' '),
        250
    )

    const prefijo =
        contexto.usedPrefix || '.'

    const command = String(
        contexto.command || 'play2'
    ).toLowerCase()

    const documento = DOCUMENTOS.has(command)

    // ========================================================
    // 📋 MOSTRAR MENÚ
    // ========================================================

    if (
        !query ||
        ['menu', 'ayuda', 'help']
            .includes(query.toLowerCase())
    ) {

        return m.reply(
            crearMenu(prefijo)
        )
    }

    limpiarMemoria()

    // ========================================================
    // 👤 IDENTIFICAR USUARIO
    // ========================================================

    const identidades = await obtenerIdentidades(
        m,
        conn
    )

    if (!identidades.length) return

    const clave = identidades.find(
        jid => jid.endsWith('@s.whatsapp.net')
    ) || identidades[0]

    const exento = esPrivilegiado(
        m,
        contexto,
        identidades
    )

    // ========================================================
    // ⏳ COOLDOWN DE USUARIOS
    // Sin registros en consola.
    // ========================================================

    if (!exento) {

        const restante = Math.max(

            0,

            ...identidades.map(jid =>

                (memoria.cooldowns.get(jid) || 0) -

                Date.now()
            )
        )

        if (restante > 0) {

            const aviso =
                memoria.avisos.get(clave) || 0

            if (aviso > Date.now()) return

            memoria.avisos.set(
                clave,
                Date.now() + 30000
            )

            await react(conn, m, '⏳')

            return m.reply(

                `⏳ Esperá *${duracion(
                    Math.ceil(restante / 1000)
                )}*.`
            )
        }
    }

    // ========================================================
    // 🛡️ PROTECCIÓN CONTRA SPAM
    // Cola compartida: múltiples usuarios del mismo grupo.
    // Dos tareas activas; las demás esperan.
    // ========================================================

    if (

        identidades.some(
            jid => memoria.usuarios.has(jid)
        )

    ) {

        await react(conn, m, '⏳')

        return
    }

    if (memoria.cola.size >= 30) {
        await react(conn, m, '⏳')
        return m.reply('⏳ Cola llena. Probá más tarde.')
    }

    for (const jid of identidades) {

        memoria.usuarios.add(jid)
    }

    let folder = null

    let etapa = 'Preparación'

    try {
        if (memoria.cola.pending >= CONFIG.maxConcurrent) await react(conn, m, '⏳')
        await memoria.cola.add(async () => {

        // ====================================================
        // 🎬 REACCIÓN INICIAL
        // ====================================================

        await react(conn, m, '🎬')

        // ====================================================
        // ⚙️ COMPROBAR DEPENDENCIAS SILENCIOSAMENTE
        // ====================================================

        const ejecutableFFprobe =
            obtenerFFprobe()

        if (!ffmpeg || !ejecutableFFprobe) {

            throw new Error(
                'FFmpeg o FFprobe no disponibles.'
            )
        }

        await Promise.all([

            localizarYTDLP(),

            fs.access(ffmpeg),

            fs.access(ejecutableFFprobe)
        ])

        // ====================================================
        // 📁 CARPETA TEMPORAL
        // ====================================================

        folder = await fs.mkdtemp(

            path.join(
                os.tmpdir(),
                'play2-ultra-'
            )
        )

        // ====================================================
        // 🍪 PREPARAR COOKIES
        // Sin mostrar información sensible.
        // ====================================================

        let cookies = await prepararCookies(
            folder
        )

        // ====================================================
        // 🔎 BUSCAR VIDEO
        // PRIMER REGISTRO DE CONSOLA
        // ====================================================

        etapa = 'Búsqueda'

        playLog(
            '🔎 Buscando: ' + query
        )

        const busqueda = await buscarSeguro(
            query,
            cookies
        )

        const video = busqueda.video

        cookies = busqueda.cookies

        if (!videoPermitido(video)) {

            throw new Error(
                'Solo se permiten videos de hasta 7 minutos.'
            )
        }

        // ====================================================
        // 📥 DESCARGAR VIDEO
        // SEGUNDO REGISTRO DE CONSOLA
        // ====================================================

        etapa = 'Descarga'

        playLog(
            '📥 Descargando: ' + video.title
        )

        await react(conn, m, '📥')

        const source = await descargarSeguro(
            video,
            folder,
            documento,
            cookies
        )

        // ====================================================
        // 🎥 VALIDAR Y PREPARAR VIDEO
        // Sin registros innecesarios.
        // ====================================================

        etapa = 'Conversión'

        const resultado = await prepararVideo(
            source,
            folder,
            documento,
            conn,
            m
        )

        // ====================================================
        // 📤 ENVIAR VIDEO O DOCUMENTO
        // ====================================================

        etapa = 'Envío'

        await react(conn, m, '📤')

        await enviarVideo(
            conn,
            m,
            video,
            resultado,
            documento
        )

        // ====================================================
        // ⏳ COOLDOWN DESPUÉS DEL ENVÍO
        // ====================================================

        if (!exento) {

            const vence =

                Date.now() +

                CONFIG.cooldown

            for (const jid of identidades) {

                memoria.cooldowns.set(
                    jid,
                    vence
                )
            }
        }

        // ====================================================
        // ✅ REACCIÓN FINAL
        // ====================================================

        await react(conn, m, '✅')

        // ====================================================
        // ✅ TERCER Y ÚLTIMO REGISTRO DE CONSOLA
        // ====================================================

        playLog(

            `✅ Enviado | ${duracion(resultado.duration)} | ` +

            `${resultado.width}×${resultado.height} | ` +

            `${mb(resultado.size)} MB | ` +

            `${documento ? 'DOCUMENTO' : 'VIDEO'} | ` +

            `${resultado.modo} | ` +

            `${((Date.now() - inicio) / 1000).toFixed(1)}s`,

            true
        )

        })
    } catch (error) {

        // ====================================================
        // ❌ ERROR CONTROLADO SIN SPAM
        // ====================================================

        logError(etapa, error)

        if (etapa === 'Descarga') {

            memoria.cache.delete(
                claveCache(query, true)
            )

            memoria.cache.delete(
                claveCache(query, null)
            )
        }

        await react(conn, m, '❌')

        try {

            await m.reply(
                mensajeError(error, etapa)
            )

        } catch {}

    } finally {

        // ====================================================
        // 🧹 LIMPIEZA AUTOMÁTICA SILENCIOSA
        // ====================================================

        if (folder) {

            try {

                await fs.rm(

                    folder,

                    {

                        recursive: true,

                        force: true
                    }
                )

            } catch (error) {

                logError('Limpieza', error)
            }
        }

        // Liberar recursos.


        for (const jid of identidades) {

            memoria.usuarios.delete(jid)
        }
    }
}

// ============================================================
// ⚙️ REGISTRO DE COMANDOS
// ============================================================

handler.help = [
    'play2 <nombre o enlace>',
    'play4 <nombre o enlace>',
    'video <nombre o enlace>',
    'ytmp4 <nombre o enlace>',
    'playdoc2 <nombre o enlace>',
    'videodoc <nombre o enlace>'
]

handler.tags = ['downloader']

handler.command =
    /^(play2|video|ytmp4|play4|playdoc2|videodoc)$/i

handler.group = true

export default handler
