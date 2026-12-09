/**
 * 📂 plugins/play.js
 * 🎧 WHATSAPP-BOT — PLAY MUSIC ULTRA V4.0
 * TURBO EDITION
 *
 * ✅ Búsqueda rápida con yt-search
 * ✅ Respaldo mediante yt-dlp
 * ✅ Descarga de portada en paralelo
 * ✅ MP3 de 192 kbps
 * ✅ Tarjeta musical premium
 * ✅ Owners y admins sin cooldown
 * ✅ Compatible con PN / LID
 * ✅ Node.js 24
 * ✅ Limpieza automática
 * 🚫 Sin privados
 * 🚫 Sin spam de consola
 */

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
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cooldown: 300000,
    maxDuration: 420,
    maxSize: 25 * 1024 * 1024,
    maxConcurrent: 2,

    timeoutBusqueda: 60000,
    timeoutBusquedaRapida: 8000,
    timeoutDescarga: 180000,
    timeoutFoto: 5000,

    usarCookies: true,
    fallbackSinCookies: true,

    enviarImagen: true,
    reacciones: true,

    mostrarErrores: true,
    mostrarEnvios: true,
    mostrarProgreso: true,

    cooldownError: 60000
}

// ============================================================
// 🔎 BUSCADOR RÁPIDO OPCIONAL
// ============================================================

let ytSearch = null

try {
    const modulo = require('yt-search')
    ytSearch = modulo.default || modulo
} catch {}

// ============================================================
// 💾 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for('whatsapp-bot.play.v37')

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        usuarios: new Set(),
        cooldowns: new Map(),
        avisos: new Map()
    }
}

const memoria = global[REGISTRO]

if (!(memoria.errores instanceof Map)) {
    memoria.errores = new Map()
}

// ============================================================
// 🔤 FUENTES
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
// 😂 FRASES DE COOLDOWN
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
// 🛠️ UTILIDADES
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
// 🖥️ CONSOLA LIMPIA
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
                /\b(?:authorization|cookie|cookies|set-cookie|password|token|access_token|refresh_token|api[_-]?key)\s*[:=]\s*[^\r\n]+/gi,
                '[DATO PROTEGIDO]'
            )
            .replace(
                /\bBearer\s+\S+/gi,
                '[DATO PROTEGIDO]'
            ),
        350
    )

    console.log('[PLAY] ' + seguro)
}

// ============================================================
// ❌ ERRORES SIN SPAM
// ============================================================

function logError(etapa, error) {
    if (!CONFIG.mostrarErrores) return

    let motivo = mensajeError(error, etapa)
        .replace(/^[^\p{L}\p{N}]+/u, '')

    if (etapa === 'Limpieza') {
        motivo = 'No pude eliminar los archivos temporales.'

    } else if (etapa === 'Imagen omitida') {
        motivo = 'No pude preparar o enviar la tarjeta musical.'

    } else if (
        /no se encontr[oó] yt-dlp/i.test(errorTexto(error))
    ) {
        motivo = 'No se encontró yt-dlp.'

    } else if (
        /no se gener[oó] el archivo MP3/i.test(errorTexto(error))
    ) {
        motivo = 'No se generó el archivo MP3.'

    } else if (
        /audio MP3 inv[aá]lido|archivo MP3 est[aá] vac[ií]o/i
            .test(errorTexto(error))
    ) {
        motivo = 'Audio MP3 inválido o vacío.'
    }

    const ahora = Date.now()
    const clave = etapa + ':' + motivo

    for (const [k, vence] of memoria.errores) {
        if (vence <= ahora) {
            memoria.errores.delete(k)
        }
    }

    if (
        (memoria.errores.get(clave) || 0) > ahora
    ) return

    memoria.errores.set(
        clave,
        ahora + CONFIG.cooldownError
    )

    console.error(
        `[PLAY] ❌ ${etapa}: ${motivo}`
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

    // Resolver identidades simultáneamente.

    await Promise.all(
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

                    if (
                        resultado &&
                        /^\d+$/.test(String(resultado))
                    ) {
                        resultado += '@s.whatsapp.net'
                    }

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
// 🎧 REACCIONES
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
// ⏳ CONTROL DE COOLDOWN
// ============================================================

function limpiarCooldowns() {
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
}

function cooldownRestante(clave) {
    return Math.max(
        0,
        (memoria.cooldowns.get(clave) || 0) -
        Date.now()
    )
}

// ============================================================
// ⚙️ LOCALIZAR YT-DLP
// ============================================================

let ejecutableYTDLP = null
let localizacionPendiente = null

async function localizarYTDLP() {
    if (ejecutableYTDLP) {
        return ejecutableYTDLP
    }

    if (localizacionPendiente) {
        return localizacionPendiente
    }

    localizacionPendiente = (async () => {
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
            'No se encontró yt-dlp.'
        )
    })()

    try {
        return await localizacionPendiente
    } finally {
        localizacionPendiente = null
    }
}

// ============================================================
// 🚀 EJECUTAR YT-DLP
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

    return resultado.stdout
}

// ============================================================
// 🍪 DETECTAR COOKIES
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
// ⚙️ ARGUMENTOS BASE DE YT-DLP
// ============================================================

function opcionesBase(cookies) {
    const argumentos = [
        '--ignore-config',
        '--no-playlist',
        '--no-progress',

        '--socket-timeout', '20',
        '--retries', '1',
        '--fragment-retries', '1',

        '--js-runtimes', `node:${process.execPath}`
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
// 🔗 IDENTIFICAR ENLACES DE YOUTUBE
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
// 🎵 NORMALIZAR INFORMACIÓN DEL VIDEO
// ============================================================

function normalizarVideo(data) {
    if (!data || typeof data !== 'object') {
        return null
    }

    const id = String(data.id || data.videoId || '')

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
            (data.author && data.author.name) ||
            'Artista desconocido',
            100
        ),

        duration: Number(
            data.duration ||
            data.seconds ||
            0
        ),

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
            data.live_status === 'is_upcoming' ||
            data.live === true
        )
    }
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
// 🛡️ DETECTAR ERRORES DE YOUTUBE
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
// 🔎 OBTENER METADATOS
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
// ⏱️ VALIDAR DURACIÓN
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
// ⚡ BÚSQUEDA RÁPIDA CON YT-SEARCH
// ============================================================

async function buscarRapido(query) {
    if (typeof ytSearch !== 'function') {
        return null
    }

    try {
        const resultado = await conTimeout(
            ytSearch(query),
            CONFIG.timeoutBusquedaRapida
        )

        const videos = resultado &&
            Array.isArray(resultado.videos)
                ? resultado.videos
                : []

        for (const entrada of videos) {
            const video = normalizarVideo({
                id: entrada.videoId,
                title: entrada.title,
                author: entrada.author,
                duration: entrada.seconds,
                live: entrada.live
            })

            if (videoPermitido(video)) {
                return video
            }
        }

    } catch {}

    return null
}

// ============================================================
// 🔎 BÚSQUEDA DE RESPALDO CON YT-DLP
// ============================================================

async function buscarConYTDLP(query, cookies) {
    const id = obtenerVideoId(query)

    if (!id && /https?:\/\/|www\./i.test(query)) {
        throw new Error(
            'Solamente se permiten enlaces de YouTube.'
        )
    }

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

        return video
    }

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

    // Utilizar directamente los resultados que ya tienen
    // una duración válida, evitando consultas adicionales.

    const directo = videos.find(videoPermitido)

    if (directo) {
        return directo
    }

    const candidatos = videos.filter(video =>
        !video.isLive &&
        video.duration === 0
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
// 🛡️ BÚSQUEDA SEGURA
// ============================================================

async function searchVideo(query, cookies) {
    const id = obtenerVideoId(query)

    if (!id && /https?:\/\/|www\./i.test(query)) {
        throw new Error(
            'Solamente se permiten enlaces de YouTube.'
        )
    }

    // Para nombres de canciones, intentar el buscador rápido.

    if (!id) {
        const rapido = await buscarRapido(query)

        if (rapido) {
            return {
                video: rapido,
                cookies
            }
        }
    }

    // Para enlaces directos o búsquedas fallidas,
    // utilizar yt-dlp.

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
// 📥 DESCARGAR AUDIO MP3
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
// 🔄 DESCARGA ALTERNATIVA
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
// 🔍 VALIDAR ARCHIVO MP3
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
        throw new Error(
            'Audio MP3 inválido.'
        )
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
// 🖼️ MINIATURA DE YOUTUBE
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

            ).resize(900, 520, {
                fit: 'cover'

            }).jpeg({
                quality: 90

            }).toBuffer()

        } catch {}
    }

    return null
}

// ============================================================
// 🎨 RECTÁNGULOS REDONDEADOS
// ============================================================

function rectRedondeado(ctx, x, y, w, h, r) {
    const radio = Math.min(
        r,
        w / 2,
        h / 2
    )

    ctx.beginPath()

    ctx.moveTo(x + radio, y)

    ctx.lineTo(x + w - radio, y)

    ctx.quadraticCurveTo(
        x + w, y,
        x + w, y + radio
    )

    ctx.lineTo(
        x + w, y + h - radio
    )

    ctx.quadraticCurveTo(
        x + w, y + h,
        x + w - radio, y + h
    )

    ctx.lineTo(
        x + radio, y + h
    )

    ctx.quadraticCurveTo(
        x, y + h,
        x, y + h - radio
    )

    ctx.lineTo(
        x, y + radio
    )

    ctx.quadraticCurveTo(
        x, y,
        x + radio, y
    )

    ctx.closePath()
}

// ============================================================
// 🔤 AJUSTAR TEXTO
// ============================================================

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
// 🎧 TARJETA MUSICAL PREMIUM
// ============================================================

async function crearTarjeta(video, info, miniatura) {
    const canvas = createCanvas(1000, 1100)
    const ctx = canvas.getContext('2d')

    // ========================================================
    // 🌌 FONDO PREMIUM
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0, 1000, 1100
    )

    fondo.addColorStop(0, '#080808')
    fondo.addColorStop(0.5, '#151515')
    fondo.addColorStop(1, '#073a24')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, 1000, 1100)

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

    // Marco verde.

    rectRedondeado(
        ctx,
        25, 25, 950, 1050, 40
    )

    ctx.strokeStyle = '#1ed760'
    ctx.lineWidth = 3
    ctx.stroke()

    // ========================================================
    // 🎵 ENCABEZADO
    // ========================================================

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

    // ========================================================
    // 🖼️ PORTADA
    // ========================================================

    ctx.save()

    rectRedondeado(
        ctx,
        65, 190, 870, 490, 28
    )

    ctx.clip()

    ctx.fillStyle = '#153e2a'

    ctx.fillRect(
        65, 190, 870, 490
    )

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

    // ========================================================
    // 💿 PORTADA ALTERNATIVA
    // ========================================================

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

    // ========================================================
    // 🎵 TÍTULO DE LA CANCIÓN
    // ========================================================

    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 44px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(ctx, video.title, 870),
        65, 745
    )

    // ========================================================
    // 🎤 ARTISTA
    // ========================================================

    ctx.fillStyle = '#b6b6b6'
    ctx.font = '30px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(ctx, video.author, 870),
        65, 795
    )

    // ========================================================
    // 🎚️ ONDA MUSICAL
    // ========================================================

    for (let i = 0; i < 100; i++) {
        const altura =
            8 +
            Math.abs(
                Math.sin(i * 0.65) *
                Math.cos(i * 0.17)
            ) * 35

        ctx.fillStyle = i < 5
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

    // ========================================================
    // ⏱️ DURACIÓN
    // ========================================================

    ctx.fillStyle = '#ffffff'
    ctx.font = '24px Roboto, sans-serif'
    ctx.textAlign = 'left'

    ctx.fillText(
        '0:00',
        65, 885
    )

    ctx.textAlign = 'right'

    ctx.fillText(
        duracionTexto(info.duration),
        935, 885
    )

    // ========================================================
    // ▶️ BOTÓN PLAY
    // ========================================================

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

    // ========================================================
    // ⏮️ BOTÓN ANTERIOR
    // ========================================================

    ctx.fillStyle = '#ffffff'

    ctx.fillRect(
        345, 923, 5, 34
    )

    ctx.beginPath()

    ctx.moveTo(350, 940)
    ctx.lineTo(375, 923)
    ctx.lineTo(375, 957)

    ctx.closePath()
    ctx.fill()

    // ========================================================
    // ⏭️ BOTÓN SIGUIENTE
    // ========================================================

    ctx.fillRect(
        650, 923, 5, 34
    )

    ctx.beginPath()

    ctx.moveTo(650, 940)
    ctx.lineTo(625, 923)
    ctx.lineTo(625, 957)

    ctx.closePath()
    ctx.fill()

    // ========================================================
    // 📊 INFORMACIÓN INFERIOR
    // ========================================================

    ctx.textAlign = 'left'
    ctx.fillStyle = '#b6b6b6'
    ctx.font = '23px Roboto, sans-serif'

    ctx.fillText(
        'MP3 • 192 KBPS',
        65, 1020
    )

    ctx.textAlign = 'right'

    ctx.fillText(
        tamañoTexto(info.size),
        935, 1020
    )

    return canvas.toBuffer(
        'image/jpeg',
        88
    )
}

// ============================================================
// 🎨 PREPARAR IMAGEN OPTIMIZADA
// ============================================================

async function prepararImagen(
    video,
    info,
    miniaturaPendiente
) {
    let miniatura = null

    try {
        miniatura = miniaturaPendiente
            ? await miniaturaPendiente
            : await obtenerMiniatura(video)

    } catch {}

    try {
        // No volver a convertir con Sharp una imagen
        // que Canvas ya generó en formato JPEG.

        return await crearTarjeta(
            video,
            info,
            miniatura
        )

    } catch {
        return miniatura
    }
}

// ============================================================
// 📤 ENVIAR IMAGEN Y AUDIO
// ============================================================

async function enviarAudio(
    conn,
    m,
    video,
    info,
    archivo,
    miniaturaPendiente
) {
    // Leer el audio y preparar la tarjeta en paralelo.

    const imagenPendiente = CONFIG.enviarImagen
        ? conTimeout(
            prepararImagen(
                video,
                info,
                miniaturaPendiente
            ),
            15000
        ).catch(() => null)
        : Promise.resolve(null)

    const [buffer, imagen] = await Promise.all([
        fs.readFile(archivo),
        imagenPendiente
    ])

    if (
        !Buffer.isBuffer(buffer) ||
        buffer.length < 1024
    ) {
        throw new Error(
            'El archivo MP3 está vacío.'
        )
    }

    // ========================================================
    // 🖼️ PRIMER MENSAJE: TARJETA MUSICAL
    // ========================================================

    if (imagen) {
        try {
            await conTimeout(
                conn.sendMessage(
                    m.chat,
                    {
                        image: imagen,

                        caption:
                            `🎵 *${video.title}*\n` +
                            `⏱️ ${duracionTexto(info.duration)}`
                    },
                    {
                        quoted: m
                    }
                ),

                30000
            )

        } catch (error) {
            logError(
                'Imagen omitida',
                error
            )
        }
    }

    // ========================================================
    // 🎵 SEGUNDO MENSAJE: AUDIO MP3
    // ========================================================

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
// ❌ MENSAJES DE ERROR
// ============================================================

function mensajeError(error, etapa) {
    const texto = errorTexto(error)

    if (etapa === 'Envío de audio') {
        return '❌ No pude enviar el audio.'
    }

    if (cookiesInvalidas(error)) {
        return '🍪 Las cookies de YouTube parecen inválidas.'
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
        return '💾 El audio supera el tamaño permitido.'
    }

    if (/enlaces de YouTube/i.test(texto)) {
        return '🔗 Solo se permiten enlaces de YouTube.'
    }

    if (
        /no se encontraron|no encontr[eé]/i.test(texto)
    ) {
        return '🔎 No encontré esa canción.'
    }

    if (/ENOSPC/i.test(texto)) {
        return '💾 El servidor no tiene espacio disponible.'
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
// 📋 MENÚ SIMPLE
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

    const args = Array.isArray(contexto.args)
        ? contexto.args
        : []

    const query = limpiar(
        contexto.text || args.join(' '),
        250
    )

    const prefijo =
        contexto.usedPrefix || '.'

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

    if (!ffmpeg) {
        logError(
            'Preparación',
            new Error('FFmpeg no está disponible.')
        )

        await reaccionar(conn, m, '❌')

        return m.reply(
            '❌ FFmpeg no está disponible.'
        )
    }

    limpiarCooldowns()

    // ========================================================
    // 👤 IDENTIFICAR USUARIO
    // ========================================================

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
    // ⏳ COOLDOWN DE USUARIOS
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

            await reaccionar(
                conn,
                m,
                '⏳'
            )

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
    // 🛡️ PROTEGER RECURSOS DEL SERVIDOR
    // ========================================================

    if (
        memoria.activos.has(m.chat) ||
        memoria.usuarios.has(clave) ||
        memoria.activos.size >= CONFIG.maxConcurrent
    ) {
        await reaccionar(
            conn,
            m,
            '⏳'
        )

        return
    }

    memoria.activos.add(m.chat)
    memoria.usuarios.add(clave)

    let carpeta = null
    let etapa = 'Preparación'

    const inicio = Date.now()

    try {
        // ====================================================
        // 🎧 REACCIÓN INICIAL SIN FRENAR LA DESCARGA
        // ====================================================

        const reaccionInicial = reaccionar(
            conn,
            m,
            '🎧'
        ).catch(() => {})

        // ====================================================
        // ⚙️ VERIFICAR DEPENDENCIAS EN PARALELO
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
        // 📂 CREAR CARPETA TEMPORAL
        // ====================================================

        carpeta = await fs.mkdtemp(
            path.join(
                os.tmpdir(),
                'whatsapp-play-'
            )
        )

        // ====================================================
        // 🍪 PREPARAR COOKIES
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
        // 🔎 BUSCAR CANCIÓN
        // ====================================================

        etapa = 'Búsqueda'

        playLog(
            '🔎 Buscando: ' + query
        )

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
        // 🖼️ DESCARGAR PORTADA EN SEGUNDO PLANO
        // ====================================================

        const miniaturaPendiente = CONFIG.enviarImagen
            ? obtenerMiniatura(video).catch(() => null)
            : null

        // ====================================================
        // 📥 DESCARGAR MP3
        // ====================================================

        etapa = 'Descarga'

        playLog(
            '📥 Descargando: ' + video.title
        )

        const archivo = await descargarSeguro(
            video,
            cookies,
            carpeta
        )

        // ====================================================
        // 🔍 VALIDAR MP3
        // ====================================================

        etapa = 'Validación'

        const info = await validarAudio(
            archivo
        )

        // ====================================================
        // 📤 ENVIAR TARJETA Y AUDIO
        // ====================================================

        etapa = 'Envío de audio'

        await enviarAudio(
            conn,
            m,
            video,
            info,
            archivo,
            miniaturaPendiente
        )

        // ====================================================
        // ✅ ENVÍO COMPLETADO
        // ====================================================

        playLog(
            '✅ Enviado | ' +

            duracionTexto(info.duration) +

            ' | ' +

            tamañoTexto(info.size) +

            ' | ' +

            ((Date.now() - inicio) / 1000).toFixed(1) +

            's',

            true
        )

        // ====================================================
        // ⏳ COOLDOWN DESPUÉS DEL ENVÍO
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
        // ✅ REACCIÓN FINAL
        // ====================================================

        await reaccionInicial

        await reaccionar(
            conn,
            m,
            '✅'
        )

    } catch (error) {
        // ====================================================
        // ❌ ERROR CONTROLADO
        // ====================================================

        logError(
            etapa,
            error
        )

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
        // 🧹 LIMPIEZA AUTOMÁTICA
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
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL HANDLER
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

export default handler
