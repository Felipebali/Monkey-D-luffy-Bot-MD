
/**
 * 📂 plugins/play.js
 *
 * WHATSAPP-BOT
 * PLAY MUSIC ULTRA V3.3
 * Diagnostic Edition
 *
 * ✓ Node.js 22 / 24
 * ✓ Ejecución directa de yt-dlp
 * ✓ Sin yt-search
 * ✓ Cookies automáticas
 * ✓ Diagnóstico detallado
 * ✓ MP3 192 kbps
 * ✓ Tarjeta musical integrada
 * ✓ Cooldown de 5 minutos
 * ✓ Owners y admins sin cooldown
 * ✓ Máximo 7 minutos
 * ✓ Sin mensajes privados
 * ✓ Limpieza automática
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
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cooldown: 5 * 60 * 1000,
    maxDuration: 420,
    maxSize: 25 * 1024 * 1024,
    maxConcurrent: 2,

    timeoutBusqueda: 60000,
    timeoutDescarga: 180000,
    timeoutFoto: 8000,

    maxFoto: 5 * 1024 * 1024,
    calidadAudio: 192,

    usarCookies: true,
    permitirSinCookies: true,

    tarjetaIntegrada: true,
    reacciones: true,

    verbose: true,
    debug: true
}

// ============================================================
// MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.play.v33'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        usuariosActivos: new Set(),
        cooldowns: new Map(),
        avisos: new Map(),
        frases: new Map()
    }
}

const memoria = global[REGISTRO]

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
// FRASES MUSICALES
// ============================================================

const FRASES = [
    'El DJ oficial del grupo llegó.',
    'Subí el volumen, bajá los problemas.',
    'Spotify está temblando.',
    'Una canción para olvidar a tu ex.',
    'El servidor trabaja y vos disfrutás.',
    'DJ sin sueldo, pero con talento.',
    'No tengo plata, pero tengo música.',
    'Contenido premium con presupuesto de Temu.',
    'El algoritmo aprobó tus gustos musicales.',
    'Que suene fuerte y que sufran los vecinos.',
    'Hoy se llora con estilo.',
    'La música nunca te deja en visto.',
    'Una joyita para tus oídos.',
    'Tu playlist acaba de mejorar.',
    'El bot no canta porque respeta tus oídos.',
    'Música para tomar malas decisiones.',
    'La NASA confirmó que este tema es un temazo.',
    'Hasta mi procesador está bailando.',
    'El volumen no se negocia.',
    'Hoy tenemos concierto gratis.',
    'No hay presupuesto para contratar un DJ.',
    'Que viva la música y muera el aburrimiento.',
    'Tu ex no vuelve, pero la canción sí.',
    'El servidor sobrevivió a esta descarga.',
    'Los sentimientos vienen incluidos.',
    'Esta canción no paga alquiler.',
    'El grupo tiene mejor música que estabilidad emocional.',
    'Servicio musical patrocinado por mi pobre RAM.',
    'Disfrutá el tema antes de pedir otro.',
    'Cine musical absoluto.'
]

const FRASES_COOLDOWN = [
    'Pará, DJ, que no somos Spotify Premium.',
    'Dale un descanso al pobre servidor.',
    'Respirá, la música no se va a escapar.',
    'Todavía estás pagando la canción anterior.',
    'Mi procesador pidió licencia médica.',
    'El DJ está tomando mate.',
    'No me explotes, que no tengo sindicato.',
    'Hasta los artistas necesitan descansar.',
    'Una canción a la vez, campeón.',
    'Mi RAM también tiene sentimientos.',
    'Esperá un poquito, criatura musical.',
    'El concierto tiene un pequeño intervalo.',
    'El servidor no funciona a base de milagros.',
    'Paciencia, que no soy una rockola infinita.',
    'La próxima canción está esperando su turno.'
]

// ============================================================
// UTILIDADES
// ============================================================

function log(...args) {
    if (CONFIG.debug) {
        console.log('[PLAY-V3.3]', ...args)
    }
}

function limpiar(texto, max = 250) {
    return String(texto || '')
        .replace(/[\x00-\x1f\x7f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
}

function ocultarSecretos(texto) {
    return String(texto || '')
        .replace(/\x1b\[[0-9;]*m/g, '')
        .replace(
            /https?:\/\/[^\s"'<>]+/gi,
            '[URL]'
        )
        .replace(
            /(?:authorization|cookie|set-cookie|password|access_token|api_key)\s*[:=]\s*[^\r\n]+/gi,
            '[DATO PROTEGIDO]'
        )
}

function errorTexto(error) {
    if (!error) return 'Error desconocido'

    const detalles = [
        error.stderr,
        error.shortMessage,
        error.message,
        error.code !== undefined
            ? `Código: ${error.code}`
            : '',
        error.exitCode !== undefined
            ? `Exit code: ${error.exitCode}`
            : '',
        error.signal
            ? `Señal: ${error.signal}`
            : '',
        error.killed
            ? 'Proceso terminado por límite de tiempo.'
            : ''
    ]
        .filter(valor =>
            valor !== undefined &&
            valor !== null &&
            valor !== ''
        )
        .map(valor => String(valor))

    return ocultarSecretos(
        [...new Set(detalles)].join('\n')
    )
        .trim()
        .slice(-10000) || 'Error desconocido'
}

function aleatorio(lista) {
    return lista[randomInt(lista.length)]
}

function fraseMusical(chat) {
    const anterior = memoria.frases.get(chat)

    const opciones = FRASES.filter(
        frase => frase !== anterior
    )

    const frase = aleatorio(opciones)

    memoria.frases.delete(chat)
    memoria.frases.set(chat, frase)

    while (memoria.frases.size > 1000) {
        memoria.frases.delete(
            memoria.frases.keys().next().value
        )
    }

    return frase
}

function duracionTexto(segundos) {
    const total = Math.max(
        0,
        Math.floor(Number(segundos) || 0)
    )

    const horas = Math.floor(total / 3600)
    const minutos = Math.floor((total % 3600) / 60)
    const resto = total % 60

    if (horas) {
        return [
            horas,
            String(minutos).padStart(2, '0'),
            String(resto).padStart(2, '0')
        ].join(':')
    }

    return minutos + ':' +
        String(resto).padStart(2, '0')
}

function tamañoTexto(bytes) {
    return (
        Number(bytes) / 1024 / 1024
    ).toFixed(2) + ' MB'
}

// ============================================================
// MENCIONES PN / LID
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

async function reaccionar(conn, m, emoji) {
    if (!CONFIG.reacciones) return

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
// OWNERS Y ADMINISTRADORES
// ============================================================

function esPrivilegiado(m, contexto) {
    if (
        contexto.isOwner ||
        contexto.isROwner ||
        contexto.isAdmin ||
        m.isOwner
    ) return true

    const key = m.key || {}

    const identidades = [
        m.sender,
        key.participant,
        key.participantAlt
    ]
        .map(normalizarJid)
        .filter(Boolean)

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    return owners.some(owner => {
        const numero = Array.isArray(owner)
            ? owner[0]
            : owner

        return identidades.includes(
            normalizarJid(numero)
        )
    })
}

// ============================================================
// COOLDOWN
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
// LOCALIZAR YT-DLP
// ============================================================

let ejecutableYTDLP = null

async function localizarYTDLP() {
    if (ejecutableYTDLP) {
        return ejecutableYTDLP
    }

    const candidatos = []

    if (process.env.YTDLP_PATH) {
        candidatos.push(
            process.env.YTDLP_PATH
        )
    }

    try {
        const paquete = require.resolve(
            'youtube-dl-exec'
        )

        candidatos.push(
            path.resolve(
                path.dirname(paquete),
                '../bin/yt-dlp'
            )
        )

        candidatos.push(
            path.resolve(
                path.dirname(paquete),
                '../bin/yt-dlp.exe'
            )
        )

    } catch (error) {
        log(
            '⚠️ youtube-dl-exec:',
            errorTexto(error)
        )
    }

    candidatos.push(
        path.join(
            ROOT,
            'node_modules',
            'youtube-dl-exec',
            'bin',
            'yt-dlp'
        ),

        '/usr/local/bin/yt-dlp',
        '/usr/bin/yt-dlp',
        'yt-dlp'
    )

    const errores = []

    for (const candidato of new Set(candidatos)) {
        try {
            const resultado = await exec(
                candidato,
                ['--version'],
                {
                    timeout: 10000,
                    maxBuffer: 1024 * 1024
                }
            )

            ejecutableYTDLP = candidato

            log('✅ Ejecutable yt-dlp:', candidato)

            log(
                '📦 Versión:',
                resultado.stdout.trim()
            )

            return ejecutableYTDLP

        } catch (error) {
            errores.push(
                candidato + ': ' +
                errorTexto(error)
            )
        }
    }

    log(
        '❌ Diagnóstico de ejecutables:\n' +
        errores.join('\n')
    )

    throw new Error(
        'No se encontró un ejecutable funcional de yt-dlp.'
    )
}

// ============================================================
// EJECUCIÓN DIRECTA DE YT-DLP
//
// Sin transformación automática de argumentos.
// Sin --no-no-warnings.
// ============================================================

async function ejecutarYTDLP(
    argumentos,
    timeout
) {
    const binario = await localizarYTDLP()

    try {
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

        if (
            CONFIG.debug &&
            resultado.stderr
        ) {
            log(
                '📋 Diagnóstico yt-dlp:\n' +
                ocultarSecretos(
                    resultado.stderr
                ).slice(-6000)
            )
        }

        return resultado.stdout

    } catch (error) {
        log(
            '❌ ERROR REAL DE YT-DLP:\n' +
            errorTexto(error)
        )

        throw error
    }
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

            if (!formatoValido) {
                log(
                    '⚠️ Formato de cookies inválido.'
                )

                continue
            }

            const cookiesYoutube = lineas
                .map(linea =>
                    linea
                        .replace(/^#HttpOnly_/, '')
                        .split('\t')
                )
                .filter(campos =>
                    campos.length >= 7 &&
                    /(^|\.)youtube\.com$/i
                        .test(campos[0])
                )

            if (!cookiesYoutube.length) {
                log(
                    '⚠️ El archivo no contiene cookies de YouTube.'
                )

                continue
            }

            const ahora = Math.floor(
                Date.now() / 1000
            )

            const vigentes = cookiesYoutube.filter(
                campos => {
                    const vence = Number(campos[4])

                    return (
                        vence === 0 ||
                        vence > ahora
                    )
                }
            )

            log('🍪 Cookies encontradas:', ruta)

            log(
                '🍪 Entradas de YouTube:',
                cookiesYoutube.length
            )

            log(
                '🍪 Entradas sin vencimiento local:',
                vigentes.length
            )

            if (!vigentes.length) {
                log(
                    '⚠️ Todas las entradas parecen vencidas.'
                )
            }

            return ruta

        } catch {}
    }

    log(
        '⚠️ No se encontraron cookies con formato válido.'
    )

    return null
}

// ============================================================
// ARGUMENTOS BASE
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

        '--js-runtimes',
        `node:${process.execPath}`
    ]

    if (CONFIG.verbose) {
        argumentos.push('--verbose')
    }

    if (cookies) {
        argumentos.push(
            '--cookies',
            cookies
        )
    }

    return argumentos
}

// ============================================================
// IDENTIFICAR VIDEO DE YOUTUBE
// ============================================================

function obtenerVideoId(texto) {
    try {
        const url = new URL(texto)

        if (
            !['https:', 'http:']
                .includes(url.protocol) ||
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

        return /^[A-Za-z0-9_-]{11}$/
            .test(id || '')
            ? id
            : null

    } catch {
        return null
    }
}

// ============================================================
// NORMALIZAR RESULTADOS
// ============================================================

function normalizarVideo(data) {
    if (!data || typeof data !== 'object') {
        return null
    }

    const id = String(data.id || '')

    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) {
        return null
    }

    const duracion = Number(
        data.duration || 0
    )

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

        duration: duracion,

        timestamp: duracionTexto(
            duracion
        ),

        url:
            'https://www.youtube.com/watch?v=' + id,

        thumbnail:
            'https://i.ytimg.com/vi/' +
            id + '/hqdefault.jpg',

        views: Number(
            data.view_count || 0
        ),

        isLive: Boolean(
            data.is_live ||
            data.live_status === 'is_live' ||
            data.live_status === 'is_upcoming'
        )
    }
}

// ============================================================
// INTERPRETAR JSON
// ============================================================

function interpretarJSON(texto) {
    const contenido = String(
        texto || ''
    ).trim()

    if (!contenido) {
        throw new Error(
            'yt-dlp devolvió una respuesta vacía.'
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
        'yt-dlp no devolvió información JSON válida.'
    )
}

// ============================================================
// BUSCAR METADATOS
// ============================================================

async function obtenerMetadatos(id, cookies) {
    const url =
        'https://www.youtube.com/watch?v=' + id

    const salida = await ejecutarYTDLP(
        [
            ...opcionesBase(cookies),
            '--dump-single-json',
            '--skip-download',
            '--',
            url
        ],
        CONFIG.timeoutBusqueda
    )

    return normalizarVideo(
        interpretarJSON(salida)
    )
}

// ============================================================
// BÚSQUEDA DIRECTA
// ============================================================

async function buscarConYTDLP(query, cookies) {
    const id = obtenerVideoId(query)

    if (
        !id &&
        /https?:\/\/|www\./i.test(query)
    ) {
        throw new Error(
            'Solamente se permiten enlaces de YouTube.'
        )
    }

    log(
        '🔎 Buscando directamente con yt-dlp.'
    )

    if (id) {
        const video = await obtenerMetadatos(
            id,
            cookies
        )

        if (!video) {
            throw new Error(
                'Video no encontrado.'
            )
        }

        if (
            video.isLive ||
            video.duration <= 0 ||
            video.duration > CONFIG.maxDuration
        ) {
            throw new Error(
                'Solamente se permiten videos de hasta 7 minutos.'
            )
        }

        return video
    }

    // Búsqueda ligera.
    // No extrae todos los formatos de cinco videos.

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

    log(
        '📋 Resultados encontrados:',
        videos.length
    )

    const candidatos = videos.filter(
        video =>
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

            if (
                video &&
                !video.isLive &&
                video.duration > 0 &&
                video.duration <= CONFIG.maxDuration
            ) {
                log(
                    '✅ Canción encontrada:',
                    video.title
                )

                log(
                    '⏱️ Duración:',
                    video.timestamp
                )

                return video
            }

        } catch (error) {
            ultimoError = error

            if (
                requiereAutenticacion(error) ||
                cookiesInvalidas(error) ||
                /429|too many requests/i
                    .test(errorTexto(error))
            ) {
                throw error
            }
        }
    }

    if (ultimoError) {
        throw ultimoError
    }

    throw new Error(
        'No encontré canciones disponibles de hasta 7 minutos.'
    )
}

// ============================================================
// CLASIFICAR ERRORES
// ============================================================

function cookiesInvalidas(error) {
    return /cookies.*(?:expired|invalid|no longer valid|rotated|not valid)|does not look like a netscape|failed to load cookies|cookie file.*(?:invalid|not found)/i
        .test(errorTexto(error))
}

function requiereAutenticacion(error) {
    return /sign in|confirm.*not a bot|login required|authentication required|age.restricted|members.only|private video/i
        .test(errorTexto(error))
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
        log(
            '⚠️ Búsqueda:',
            errorTexto(error)
        )

        if (
            cookies &&
            CONFIG.permitirSinCookies &&
            cookiesInvalidas(error) &&
            !requiereAutenticacion(error)
        ) {
            log(
                '🔄 Cookies inválidas. Probando búsqueda pública.'
            )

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

async function descargarAudio(
    video,
    cookies,
    carpeta
) {
    const salida = path.join(
        carpeta,
        'audio.%(ext)s'
    )

    log(
        cookies
            ? '📥 Descargando con cookies.'
            : '📥 Descargando sin cookies.'
    )

    await ejecutarYTDLP(
        [
            ...opcionesBase(cookies),

            '--format',
            'bestaudio/best',

            '--extract-audio',

            '--audio-format',
            'mp3',

            '--audio-quality',
            String(CONFIG.calidadAudio) + 'K',

            '--ffmpeg-location',
            ffmpeg,

            '--match-filter',
            'duration <= ' +
                CONFIG.maxDuration +
                ' & !is_live',

            '--max-filesize',
            '50M',

            '--output',
            salida,

            '--',
            video.url
        ],
        CONFIG.timeoutDescarga
    )

    const archivos = await fs.readdir(
        carpeta
    )

    const nombre = archivos.find(
        archivo =>
            archivo.startsWith('audio.') &&
            archivo.endsWith('.mp3')
    )

    if (!nombre) {
        throw new Error(
            'yt-dlp no generó el archivo MP3.'
        )
    }

    const archivo = path.join(
        carpeta,
        nombre
    )

    const info = await fs.stat(archivo)

    if (
        !info.size ||
        info.size > CONFIG.maxSize
    ) {
        throw new Error(
            'El audio supera el tamaño permitido.'
        )
    }

    return archivo
}

// ============================================================
// DESCARGA ALTERNATIVA
// ============================================================

async function descargarSeguro(
    video,
    cookies,
    carpeta
) {
    try {
        return await descargarAudio(
            video,
            cookies,
            carpeta
        )

    } catch (error) {
        if (
            cookies &&
            CONFIG.permitirSinCookies &&
            cookiesInvalidas(error) &&
            !requiereAutenticacion(error)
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

            log(
                '🔄 Probando descarga pública sin cookies.'
            )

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
// VALIDAR MP3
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

    const data = JSON.parse(
        resultado.stdout
    )

    const streams = Array.isArray(data.streams)
        ? data.streams
        : []

    const audio = streams.find(
        stream =>
            stream.codec_type === 'audio'
    )

    if (
        !audio ||
        audio.codec_name !== 'mp3'
    ) {
        throw new Error(
            'El audio MP3 es inválido.'
        )
    }

    const segundos = Number(
        data.format &&
        data.format.duration || 0
    )

    if (
        !Number.isFinite(segundos) ||
        segundos <= 0 ||
        segundos > CONFIG.maxDuration + 2
    ) {
        throw new Error(
            'Duración del audio no permitida.'
        )
    }

    const info = await fs.stat(archivo)

    if (
        info.size <= 0 ||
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
// MINIATURA
// ============================================================

async function obtenerMiniatura(video) {
    const urls = [
        `https://i.ytimg.com/vi/${video.videoId}/maxresdefault.jpg`,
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
                    maxContentLength: CONFIG.maxFoto,
                    maxRedirects: 0
                }
            )

            return await sharp(
                Buffer.from(respuesta.data),
                {
                    limitInputPixels: 16000000
                }
            )
                .resize(1000, 600, {
                    fit: 'cover'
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
// DISEÑO GRÁFICO
// ============================================================

function rectRedondeado(
    ctx, x, y, w, h, r
) {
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
    ) return resultado

    while (
        resultado.length &&
        ctx.measureText(
            resultado + '…'
        ).width > ancho
    ) {
        resultado = resultado.slice(0, -1)
    }

    return resultado + '…'
}

// ============================================================
// TARJETA MUSICAL PREMIUM
// ============================================================

async function crearTarjeta(
    video,
    info,
    miniatura,
    frase
) {
    const canvas = createCanvas(
        1000,
        1100
    )

    const ctx = canvas.getContext('2d')

    const fondo = ctx.createLinearGradient(
        0, 0, 1000, 1100
    )

    fondo.addColorStop(0, '#090909')
    fondo.addColorStop(0.5, '#181818')
    fondo.addColorStop(1, '#06251a')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, 1000, 1100)

    const brillo = ctx.createRadialGradient(
        850, 100, 10,
        850, 100, 650
    )

    brillo.addColorStop(
        0,
        'rgba(30,215,96,0.20)'
    )

    brillo.addColorStop(
        1,
        'rgba(30,215,96,0)'
    )

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, 1000, 1100)

    // Marco.

    rectRedondeado(
        ctx, 25, 25, 950, 1050, 45
    )

    ctx.strokeStyle = '#1ed760'
    ctx.lineWidth = 3
    ctx.stroke()

    // Encabezado.

    ctx.fillStyle = '#1ed760'
    ctx.font = 'bold 30px Roboto, sans-serif'
    ctx.textAlign = 'left'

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

    // Miniatura.

    ctx.save()

    rectRedondeado(
        ctx, 65, 190, 870, 490, 30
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

    if (!cargada) {
        ctx.fillStyle = '#1ed760'
        ctx.font = 'bold 180px sans-serif'
        ctx.textAlign = 'center'

        ctx.fillText(
            '♫',
            500, 500
        )
    }

    ctx.restore()

    // Título.

    ctx.textAlign = 'left'
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 44px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(
            ctx,
            video.title,
            870
        ),
        65, 745
    )

    // Artista.

    ctx.fillStyle = '#b6b6b6'
    ctx.font = '30px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(
            ctx,
            video.author,
            870
        ),
        65, 795
    )

    // Barra decorativa.

    rectRedondeado(
        ctx, 65, 830, 870, 10, 5
    )

    ctx.fillStyle = '#444444'
    ctx.fill()

    ctx.beginPath()
    ctx.arc(70, 835, 8, 0, Math.PI * 2)
    ctx.fillStyle = '#1ed760'
    ctx.fill()

    ctx.fillStyle = '#ffffff'
    ctx.font = '24px Roboto, sans-serif'

    ctx.fillText(
        '0:00',
        65, 875
    )

    ctx.textAlign = 'right'

    ctx.fillText(
        duracionTexto(info.duration),
        935, 875
    )

    // Botón de reproducción.

    ctx.beginPath()
    ctx.arc(
        500, 935, 43,
        0, Math.PI * 2
    )

    ctx.fillStyle = '#1ed760'
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(488, 913)
    ctx.lineTo(488, 957)
    ctx.lineTo(522, 935)
    ctx.closePath()

    ctx.fillStyle = '#101010'
    ctx.fill()

    // Información.

    ctx.textAlign = 'left'
    ctx.fillStyle = '#b6b6b6'
    ctx.font = '23px Roboto, sans-serif'

    ctx.fillText(
        'MP3 • 192 KBPS',
        65, 1005
    )

    ctx.textAlign = 'right'

    ctx.fillText(
        tamañoTexto(info.size),
        935, 1005
    )

    // Frase musical.

    ctx.textAlign = 'center'
    ctx.fillStyle = '#1ed760'
    ctx.font = '22px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(
            ctx,
            frase,
            870
        ),
        500, 1045
    )

    return canvas.toBuffer(
        'image/png'
    )
}

// ============================================================
// CAPTION
// ============================================================

function crearCaption(
    video,
    info,
    autor,
    frase
) {
    const mencion = autor
        ? '@' + autor.split('@')[0]
        : 'Participante'

    return [
        '╭━━━〔 🎧 〕━━━╮',
        '   *PLAY MUSIC ULTRA*',
        '╰━━━━━━━━━━━━━━╯',
        '',
        `🎵 *Título:* ${video.title}`,
        `🎤 *Artista:* ${video.author}`,
        `⏱️ *Duración:* ${duracionTexto(info.duration)}`,
        `💾 *Tamaño:* ${tamañoTexto(info.size)}`,
        '🎼 *Formato:* MP3',
        '🔊 *Calidad:* 192 kbps',
        `👤 *Solicitado por:* ${mencion}`,
        '',
        `🔗 ${video.url}`,
        '',
        `💬 _${frase}_`,
        '',
        '> WHATSAPP-BOT • PLAY V3.3'
    ].join('\n')
}

// ============================================================
// ENVIAR AUDIO
// ============================================================

async function enviarAudio(
    conn,
    m,
    video,
    info,
    archivo,
    autor
) {
    const buffer = await fs.readFile(
        archivo
    )

    const frase = fraseMusical(
        m.chat
    )

    const miniatura = await obtenerMiniatura(
        video
    )

    let tarjeta = null

    try {
        tarjeta = await crearTarjeta(
            video,
            info,
            miniatura,
            frase
        )

    } catch (error) {
        log(
            '⚠️ Tarjeta:',
            errorTexto(error)
        )
    }

    const imagen = tarjeta || miniatura

    let thumbnail = null

    if (imagen) {
        try {
            thumbnail = await sharp(imagen)
                .resize(600, 600, {
                    fit: 'contain',
                    background: '#101010'
                })
                .jpeg({
                    quality: 80
                })
                .toBuffer()

        } catch {}
    }

    const menciones = autor
        ? [autor]
        : []

    if (
        !CONFIG.tarjetaIntegrada &&
        imagen
    ) {
        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: crearCaption(
                    video,
                    info,
                    autor,
                    frase
                ),

                mentions: menciones
            },
            {
                quoted: m
            }
        )
    }

    const contextInfo = {
        mentionedJid: menciones
    }

    if (CONFIG.tarjetaIntegrada) {
        contextInfo.externalAdReply = {
            title: video.title,

            body:
                video.author +
                ' • ' +
                duracionTexto(info.duration) +
                ' • MP3',

            mediaType: 1,
            sourceUrl: video.url,
            renderLargerThumbnail: true,
            showAdAttribution: false
        }

        if (thumbnail) {
            contextInfo.externalAdReply.thumbnail =
                thumbnail
        }
    }

    await conn.sendMessage(
        m.chat,
        {
            audio: buffer,
            mimetype: 'audio/mpeg',
            ptt: false,

            fileName:
                video.title
                    .replace(/[\\/:*?"<>|]/g, '_')
                    .slice(0, 120) +
                '.mp3',

            contextInfo
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// MENSAJES DE ERROR
// ============================================================

function mensajeError(error) {
    const texto = errorTexto(error)

    if (
        /no such option|unrecognized arguments/i
            .test(texto)
    ) {
        return (
            '⚙️ La versión instalada de yt-dlp no admite una opción.\n' +
            'El administrador debe revisar la consola.'
        )
    }

    if (
        /no se encontró un ejecutable|ENOENT|EACCES|exec format error/i
            .test(texto)
    ) {
        return (
            '⚙️ El ejecutable de yt-dlp no está disponible o no funciona.'
        )
    }

    if (cookiesInvalidas(error)) {
        return (
            '🍪 Las cookies de YouTube parecen inválidas.\n' +
            'El administrador debe revisarlas.'
        )
    }

    if (requiereAutenticacion(error)) {
        return (
            '🔒 YouTube requiere autenticación o restringió el acceso.\n' +
            'El administrador debe revisar las cookies.'
        )
    }

    if (
        /429|too many requests/i.test(texto)
    ) {
        return (
            '📡 YouTube está limitando las solicitudes.\n' +
            'Intentá nuevamente más tarde.'
        )
    }

    if (
        /403|forbidden/i.test(texto)
    ) {
        return (
            '📡 YouTube rechazó la descarga.\n' +
            'El administrador debe revisar la consola.'
        )
    }

    if (
        /python|bad interpreter/i.test(texto)
    ) {
        return (
            '⚙️ yt-dlp tiene un problema con su entorno de ejecución.'
        )
    }

    if (
        /javascript runtime|js runtime|challenge solver/i
            .test(texto)
    ) {
        return (
            '⚙️ yt-dlp tiene un problema con el entorno JavaScript.'
        )
    }

    if (
        /timeout|timed out|etimedout|SIGKILL|límite de tiempo/i
            .test(texto)
    ) {
        return (
            '⌛ La operación tardó demasiado.\n' +
            'Probá nuevamente más tarde.'
        )
    }

    if (
        /7 minutos|duraci[oó]n/i.test(texto)
    ) {
        return (
            '⏱️ Solamente se permiten canciones de hasta 7 minutos.'
        )
    }

    if (
        /tama[nñ]o/i.test(texto)
    ) {
        return (
            '💾 El audio supera el tamaño permitido.'
        )
    }

    if (
        /enlaces de YouTube/i.test(texto)
    ) {
        return (
            '🔗 Solamente se permiten enlaces de YouTube.'
        )
    }

    if (
        /no se encontraron|no encontr[eé]/i
            .test(texto)
    ) {
        return (
            '🔎 No encontré esa canción.\n' +
            'Probá escribiendo el nombre y el artista.'
        )
    }

    return (
        '❌ No pude descargar la canción.\n' +
        'El error detallado quedó registrado en la consola.'
    )
}

// ============================================================
// MENÚ
// ============================================================

function crearMenu(prefijo) {
    return [
        '╭━━━〔 🎧 〕━━━╮',
        '   *PLAY MUSIC ULTRA*',
        '╰━━━━━━━━━━━━━━╯',
        '',
        '🎵 Tu música favorita.',
        '',
        `➜ ${prefijo}play amor eterno juan gabriel`,
        `➜ ${prefijo}play Rammstein Sonne`,
        `➜ ${prefijo}mp3 nombre de la canción`,
        `➜ ${prefijo}play enlace de YouTube`,
        '',
        '🎼 Formato: MP3',
        '🔊 Calidad: 192 kbps',
        '⏱️ Máximo: 7 minutos',
        '⌛ Cooldown: 5 minutos',
        '',
        '👑 Owners y administradores sin cooldown.',
        '',
        '> WHATSAPP-BOT • V3.3'
    ].join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    contexto = {}
) => {
    const conn = contexto.conn

    if (!conn) return

    // Exclusivamente grupos.

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const args = Array.isArray(contexto.args)
        ? contexto.args
        : []

    const query = limpiar(
        contexto.text ||
        args.join(' '),
        250
    )

    const prefijo =
        contexto.usedPrefix || '.'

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
        return m.reply(
            '❌ FFmpeg no está disponible.'
        )
    }

    limpiarCooldowns()

    const autor = obtenerAutor(m)

    if (!autor) {
        log(
            '⚠️ No se pudo identificar al usuario.'
        )

        return
    }

    const privilegiado = esPrivilegiado(
        m,
        contexto
    )

    const clave = autor

    // Cooldown.

    if (!privilegiado) {
        const restante = cooldownRestante(
            clave
        )

        if (restante > 0) {
            const aviso =
                memoria.avisos.get(clave) || 0

            if (aviso > Date.now()) return

            memoria.avisos.set(
                clave,
                Date.now() + 30000
            )

            return m.reply(
                '╭━━━〔 ⏳ 〕━━━╮\n' +
                '   *DJ EN DESCANSO*\n' +
                '╰━━━━━━━━━━━━━━╯\n\n' +
                `😂 ${aleatorio(FRASES_COOLDOWN)}\n\n` +
                '⏱️ Esperá: *' +
                duracionTexto(
                    Math.ceil(restante / 1000)
                ) +
                '*\n\n' +
                '> WHATSAPP-BOT'
            )
        }
    }

    // Protección de recursos.

    if (
        memoria.activos.has(m.chat) ||
        memoria.usuariosActivos.has(clave) ||
        memoria.activos.size >= CONFIG.maxConcurrent
    ) return

    memoria.activos.add(m.chat)
    memoria.usuariosActivos.add(clave)

    let carpeta = null

    try {
        log('━━━━━━━━━━━━━━━━━━━━━━━━━━')

        log(
            '🎵 Solicitud:',
            ocultarSecretos(query)
        )

        log(
            '📦 Node.js:',
            process.version
        )

        log(
            '👑 Privilegiado:',
            privilegiado
        )

        await reaccionar(
            conn,
            m,
            '🔎'
        )

        // Verificar yt-dlp.

        await localizarYTDLP()

        // Carpeta temporal.

        carpeta = await fs.mkdtemp(
            path.join(
                os.tmpdir(),
                'whatsapp-play-'
            )
        )

        // Detectar cookies.

        const originalCookies =
            await detectarCookies()

        let cookies = null

        if (originalCookies) {
            cookies = path.join(
                carpeta,
                'youtube-cookies.txt'
            )

            await fs.copyFile(
                originalCookies,
                cookies
            )

            await fs.chmod(
                cookies,
                0o600
            ).catch(() => {})
        }

        // Buscar canción.

        const resultado = await searchVideo(
            query,
            cookies
        )

        const video = resultado.video

        cookies = resultado.cookies

        if (
            !video ||
            !video.videoId ||
            video.isLive
        ) {
            throw new Error(
                'Video no disponible.'
            )
        }

        if (
            video.duration <= 0 ||
            video.duration > CONFIG.maxDuration
        ) {
            throw new Error(
                'Duración superior a 7 minutos.'
            )
        }

        await reaccionar(
            conn,
            m,
            '📥'
        )

        // Descargar MP3.

        const archivo = await descargarSeguro(
            video,
            cookies,
            carpeta
        )

        // Validar archivo.

        const info = await validarAudio(
            archivo
        )

        log('✅ MP3 validado.')

        log(
            '💾 Tamaño:',
            tamañoTexto(info.size)
        )

        log(
            '⏱️ Duración:',
            duracionTexto(info.duration)
        )

        await reaccionar(
            conn,
            m,
            '🎧'
        )

        // Enviar audio.

        await enviarAudio(
            conn,
            m,
            video,
            info,
            archivo,
            autor
        )

        // Aplicar cooldown únicamente
        // después del envío correcto.

        if (!privilegiado) {
            memoria.cooldowns.set(
                clave,
                Date.now() + CONFIG.cooldown
            )
        }

        await reaccionar(
            conn,
            m,
            '✅'
        )

        log(
            '✅ Audio enviado correctamente.'
        )

    } catch (error) {
        log(
            '❌ ERROR FINAL:\n' +
            errorTexto(error)
        )

        await reaccionar(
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

        if (carpeta) {
            try {
                await fs.rm(
                    carpeta,
                    {
                        recursive: true,
                        force: true
                    }
                )

                log(
                    '🧹 Archivos temporales eliminados.'
                )

            } catch (error) {
                log(
                    '⚠️ Limpieza:',
                    errorTexto(error)
                )
            }
        }

        memoria.activos.delete(
            m.chat
        )

        memoria.usuariosActivos.delete(
            clave
        )

        log('━━━━━━━━━━━━━━━━━━━━━━━━━━')
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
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

handler.tags = [
    'downloader'
]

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
