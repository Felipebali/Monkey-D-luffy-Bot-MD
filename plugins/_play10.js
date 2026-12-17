/**
 * 📂 plugins/play10.js
 * 🎧 WHATSAPP-BOT
 * PLAY10 V1.4 — MUSIC METADATA ULTRA
 * SMART DOWNLOAD FIX · SIN PAUSA GLOBAL
 * Node.js 24 · Baileys ESM
 */

import { fileTypeFromFile } from 'file-type'
import { parseFile } from 'music-metadata'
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

    timeoutBusqueda: 60000,
    timeoutAlternativo: 15000,
    timeoutDescarga: 180000,
    timeoutFoto: 5000,

    usarCookies: true,
    fallbackSinCookies: true,

    enviarImagen: true,
    reacciones: true,

    mostrarErrores: true,
    mostrarEnvios: true,
    mostrarProgreso: true,

    cooldownError: 60000,
    cooldownAviso: 15000
}

// ============================================================
// 💾 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for('whatsapp-bot.play10.v11')

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        cooldowns: new Map(),
        avisos: new Map(),
        errores: new Map(),
        usuarios: new Set()
    }
}

const memoria = global[REGISTRO]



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
// 🖥️ CONSOLA SEGURA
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

function detalleYTDLP(error) {
    if (
        error &&
        typeof error.stderr === 'string' &&
        error.stderr.trim()
    ) {
        return errorTexto({
            stderr: error.stderr
        })
    }

    return errorTexto(error)
}

function playLog(mensaje, final = false) {
    if (
        final
            ? !CONFIG.mostrarEnvios
            : !CONFIG.mostrarProgreso
    ) return

    const seguro = limpiar(
        String(mensaje || '')
            .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
            .replace(/https?:\/\/[^\s"'<>]+/gi, '[URL]')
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

    console.log('[PLAY10] ' + seguro)
}

function logError(etapa, error) {
    if (!CONFIG.mostrarErrores) return

    let motivo = mensajeError(error, etapa)
        .replace(/^[^\p{L}\p{N}]+/u, '')

    if (etapa === 'Limpieza') {
        motivo = 'No pude eliminar los archivos temporales.'

    } else if (etapa === 'Imagen omitida') {
        motivo = 'No pude preparar o enviar la tarjeta musical.'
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
        `[PLAY10] ❌ ${etapa}: ${motivo} | código: ${typeof error?.code === 'number' ? error.code : 'no disponible'}`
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

    const autor = obtenerAutor(m)

    const ids = new Set([
        autor,
        m.sender,
        m.senderPn,
        m.senderLid,
        key.participant,
        key.participantAlt
    ].map(normalizarJid).filter(Boolean))

    if (!ids.size) return []

    const mapping =
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    if (!mapping) return [...ids]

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

async function esPrivilegiado(m, contexto, ids) {
    if (
        contexto.isOwner === true ||
        contexto.isROwner === true ||
        contexto.isAdmin === true ||
        m.fromMe === true ||
        (m.key && m.key.fromMe === true)
    ) {
        return true
    }

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    const esOwner = owners.some(owner => {
        let numero = owner

        if (Array.isArray(owner)) {
            numero = owner[0]

        } else if (
            owner &&
            typeof owner === 'object'
        ) {
            numero =
                owner.id ||
                owner.number ||
                owner.jid
        }

        return ids.includes(
            normalizarJid(numero)
        )
    })

    if (esOwner) return true

    try {
        const metadata =
            contexto.groupMetadata ||
            await conTimeout(
                contexto.conn.groupMetadata(m.chat),
                5000
            )

        const participantes =
            Array.isArray(metadata.participants)
                ? metadata.participants
                : []

        return participantes.some(p => {
            const admin =
                p.admin === 'admin' ||
                p.admin === 'superadmin' ||
                p.isAdmin === true ||
                p.isSuperAdmin === true

            if (!admin) return false

            return [
                p.id,
                p.lid,
                p.phoneNumber,
                p.jid
            ].some(id =>
                ids.includes(normalizarJid(id))
            )
        })

    } catch {
        return false
    }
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
// 💬 RESPUESTAS
// ============================================================

async function responder(conn, m, texto) {
    try {
        await conn.sendMessage(
            m.chat,
            {
                text: texto
            },
            {
                quoted: m
            }
        )
    } catch {}
}

// ============================================================
// ⏳ COOLDOWN INDIVIDUAL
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

function puedeAvisar(clave) {
    const ahora = Date.now()

    if (
        (memoria.avisos.get(clave) || 0) > ahora
    ) return false

    memoria.avisos.set(
        clave,
        ahora + CONFIG.cooldownAviso
    )

    return true
}

// ============================================================
// ============================================================
// ⚙️ LOCALIZAR YT-DLP
// ============================================================

let ejecutableYTDLP = null
let buscandoYTDLP = null

async function localizarYTDLP() {
    if (ejecutableYTDLP) {
        return ejecutableYTDLP
    }

    if (buscandoYTDLP) {
        return buscandoYTDLP
    }

    buscandoYTDLP = (async () => {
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

        throw new Error('No se encontró yt-dlp.')
    })()

    try {
        return await buscandoYTDLP
    } finally {
        buscandoYTDLP = null
    }
}

// ============================================================
// 🚀 EJECUTAR YT-DLP
// ============================================================

async function ejecutarYTDLP(argumentos, timeout) {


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

        return resultado.stdout

    } catch (error) {

        throw error
    }
}

// ============================================================
// 🍪 DETECTAR COOKIES
// ============================================================

async function detectarCookies(diagnostico = []) {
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

            if (!formatoValido) { diagnostico.push(ruta + ": encabezado inválido"); continue }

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
                diagnostico.push(ruta + ": formato válido")
                return ruta
            }
            diagnostico.push(ruta + ": sin cookies de YouTube")

        } catch (error) {
            diagnostico.push(ruta + ": " + (error.code || "error de lectura"))
        }
    }

    return null
}

// ============================================================
// ⚙️ ARGUMENTOS BASE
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
// 🔗 IDENTIFICAR ENLACES
// ============================================================

function obtenerVideoId(texto) {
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
// 🎵 NORMALIZAR INFORMACIÓN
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
            'https://www.youtube.com/watch?v=' + id,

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

// ============================================================
// 📋 INTERPRETAR JSON
// ============================================================

function interpretarJSON(texto) {
    const contenido = String(texto || '').trim()

    if (!contenido) {
        throw new Error('Respuesta vacía de yt-dlp.')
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
// 🛡️ CLASIFICACIÓN DE ERRORES
// ============================================================

function cookiesInvalidas(error) {
    return /cookies.*(?:expired|invalid|no longer valid|rotated|not valid)|does not look like a netscape|failed to load cookies|cookie file.*(?:invalid|not found)/i
        .test(detalleYTDLP(error))
}

function limiteYouTube(error) {
    return /(?:HTTP(?: Error)?|status(?: code)?)\s*[:=]?\s*429\b|too many requests/i
        .test(detalleYTDLP(error))
}

function verificacionAntibot(error) {
    return /confirm.*not a bot|confirm.*not a robot|unusual traffic|captcha/i
        .test(detalleYTDLP(error))
}

function accesoServidor(error) {
    return (
        verificacionAntibot(error) ||
        /(?:HTTP(?: Error)?|status(?: code)?)\s*[:=]?\s*403\b|forbidden/i
            .test(detalleYTDLP(error))
    )
}

function accesoRestringido(error) {
    return /sign in|login required|authentication required|age.restricted|members.only|private video|copyright|not available in your country/i
        .test(detalleYTDLP(error))
}


function errorDependencia(error) {
    return /no se encontr[oó] yt-dlp|ENOENT|EACCES|unrecognized arguments|no such option/i
        .test(detalleYTDLP(error))
}

function errorCritico(error) {
    return (
        accesoServidor(error) ||
        limiteYouTube(error) ||
        cookiesInvalidas(error) ||
        errorDependencia(error)
    )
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
// 🔎 BÚSQUEDA PRINCIPAL — YT-DLP
// ============================================================

// Priorizar coincidencias musicales sin exigir artista.
function textoBusqueda(valor) {
    return String(valor || '').normalize('NFD')
        .replace(/\p{M}/gu, '').toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function distancia(a, b) {
    let fila = Array.from({ length: b.length + 1 }, (_, i) => i)
    for (let i = 1; i <= a.length; i++) {
        const nueva = [i]
        for (let j = 1; j <= b.length; j++) {
            nueva[j] = Math.min(nueva[j - 1] + 1, fila[j] + 1,
                fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        }
        fila = nueva
    }
    return fila[b.length]
}

function ordenarMusica(videos, query) {
    const q = textoBusqueda(query)
    const palabras = q.split(' ').filter(Boolean)
    const variantes = /\b(cover|karaoke|remix|sped up|slowed|nightcore|reaction|reaccion|tutorial|live|en vivo|en directo|en el palacio|concierto|concert|instrumental|acoustic|acustico)\b/g
    function puntos(v) {
        const titulo = textoBusqueda(v.title)
        const autor = textoBusqueda(v.author?.name || v.author || v.channel || '')
        const conjunto = titulo + ' ' + autor
        const tokens = conjunto.split(' ')
        let score = titulo.includes(q) ? 45 : conjunto.includes(q) ? 30 : 0
        for (const palabra of palabras) {
            if (tokens.includes(palabra)) score += 12
            else if (palabra.length >= 4 && tokens.some(t => Math.abs(t.length - palabra.length) <= 1 && distancia(t, palabra) <= 1)) score += 5
            else score -= 12
        }
        if (/\b(official|oficial|vevo|topic|audio oficial)\b/.test(conjunto)) score += 12
        for (const variante of titulo.match(variantes) || []) {
            if (!q.includes(variante)) score -= 35
        }
        return score
    }
    return [...videos].sort((a, b) => puntos(b) - puntos(a))
}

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
                'Video no disponible o superior a 7 minutos.'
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

            'ytsearch10:' + query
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

    for (const candidato of ordenarMusica(candidatos, query).slice(0, 3)) {
        try {
            const video = await obtenerMetadatos(
                candidato.videoId,
                cookies
            )

            if (videoPermitido(video)) {
                return { ...video, alternativas: ordenarMusica(candidatos, query).map(v => v.videoId).filter(id => id !== video.videoId).slice(0, 2) }
            }

        } catch (error) {
            ultimoError = error

            if (errorCritico(error)) {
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
// 🔄 BÚSQUEDA SECUNDARIA — YT-SEARCH
// ============================================================

let buscadorAlternativo = null

async function cargarBuscadorAlternativo() {
    if (buscadorAlternativo) {
        return buscadorAlternativo
    }

    try {
        const modulo = await import('yt-search')

        const buscador =
            modulo.default ||
            modulo

        if (typeof buscador !== 'function') {
            return null
        }

        buscadorAlternativo = buscador

        return buscadorAlternativo

    } catch {
        return null
    }
}

async function buscarConYTSearch(query, cookies) {


    const buscador =
        await cargarBuscadorAlternativo()

    if (!buscador) {
        throw new Error(
            'Buscador alternativo no disponible.'
        )
    }

    playLog('🔄 Utilizando búsqueda secundaria.')

    const resultado = await conTimeout(
        buscador(query),
        CONFIG.timeoutAlternativo
    )

    const videos =
        resultado &&
        Array.isArray(resultado.videos)
            ? resultado.videos
            : []

    const candidatos = videos
        .filter(video => {
            const segundos = Number(video.seconds || 0)

            return (
                /^[A-Za-z0-9_-]{11}$/.test(
                    String(video.videoId || '')
                ) &&
                !video.live &&
                Number.isFinite(segundos) &&
                segundos > 0 &&
                segundos <= CONFIG.maxDuration
            )
        })

    if (!candidatos.length) {
        throw new Error(
            'No encontré canciones disponibles.'
        )
    }

    let ultimoError = null

    for (const candidato of ordenarMusica(candidatos, query).slice(0, 3)) {
        try {


            const video = await obtenerMetadatos(
                candidato.videoId,
                cookies
            )

            if (videoPermitido(video)) {
                return { ...video, alternativas: ordenarMusica(candidatos, query).map(v => v.videoId).filter(id => id !== video.videoId).slice(0, 2) }
            }

        } catch (error) {
            ultimoError = error

            if (errorCritico(error)) {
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
// 🧠 SMART SEARCH
// ============================================================

async function searchVideo(query, cookies) {


    let cookiesActuales = cookies
    let errorPrincipal = null

    try {
        return {
            video: await buscarConYTDLP(
                query,
                cookiesActuales
            ),

            cookies: cookiesActuales
        }

    } catch (error) {
        errorPrincipal = error

        if (
            cookiesActuales &&
            CONFIG.fallbackSinCookies &&
            cookiesInvalidas(error) &&
            !accesoServidor(error) &&
            !limiteYouTube(error) &&
            !accesoRestringido(error)
        ) {
            cookiesActuales = null

            playLog(
                '🍪 Cookies inválidas. Probando búsqueda pública.'
            )

            try {
                return {
                    video: await buscarConYTDLP(
                        query,
                        null
                    ),

                    cookies: null
                }

            } catch (segundoError) {
                errorPrincipal = segundoError
            }
        }
    }

    // No insistir ante restricciones del servidor.

    if (errorCritico(errorPrincipal)) {
        throw errorPrincipal
    }

    // No sustituir enlaces directos por otras canciones.

    if (
        obtenerVideoId(query) ||
        /https?:\/\/|www\./i.test(query)
    ) {
        throw errorPrincipal
    }

    if (
        /7 minutos|duraci[oó]n/i.test(
            detalleYTDLP(errorPrincipal)
        )
    ) {
        throw errorPrincipal
    }

    try {
        return {
            video: await buscarConYTSearch(
                query,
                cookiesActuales
            ),

            cookies: cookiesActuales
        }

    } catch (errorAlternativo) {
        if (errorCritico(errorAlternativo)) {
            throw errorAlternativo
        }

        throw errorPrincipal
    }
}

// ============================================================
// 📥 DESCARGAR AUDIO MP3
// ============================================================

async function descargarAudio(video, cookies, carpeta, formato = 'bestaudio/best') {


    await ejecutarYTDLP(
        [
            ...opcionesBase(cookies),

            '--format', formato,

            '--extract-audio',

            '--audio-format', 'mp3',

            '--audio-quality', '192K',

            '--ffmpeg-location', ffmpeg,

            '--match-filter',
            `duration <= ${CONFIG.maxDuration} & !is_live`,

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
// 🔄 DESCARGA SEGURA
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
            !accesoRestringido(error) &&
            !accesoServidor(error) &&
            !limiteYouTube(error)
        ) {
            const archivos = await fs.readdir(carpeta)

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

async function limpiarAudioTemporal(carpeta) {
    for (const nombre of await fs.readdir(carpeta)) {
        if (nombre.startsWith('audio.')) await fs.rm(path.join(carpeta, nombre), { force: true })
    }
}

function formatoNoDisponible(error) {
    return /requested format is not available|no video formats found|no suitable formats/i.test(detalleYTDLP(error))
}

function videoNoDisponible(error) {
    return /video unavailable|video has been removed|video is unavailable/i.test(detalleYTDLP(error))
}

async function descargarConAlternativas(video, cookies, carpeta, query) {
    let actual = video
    for (let intento = 0; intento < 3; intento++) {
        try {
            playLog('📥 Descargando: ' + actual.title)
            let archivo
            try {
                archivo = await descargarSeguro(actual, cookies, carpeta)
            } catch (error) {
                if (errorCritico(error) || accesoRestringido(error) || !formatoNoDisponible(error)) throw error
                await limpiarAudioTemporal(carpeta)
                playLog('🔄 Probando formato alternativo.')
                archivo = await descargarAudio(actual, cookies, carpeta, 'best')
            }
            return { video: actual, archivo }
        } catch (error) {
            if (errorCritico(error) || accesoRestringido(error) || !(formatoNoDisponible(error) || videoNoDisponible(error))) throw error
            const id = video.alternativas?.[intento]
            if (!id || intento >= 2 || obtenerVideoId(query)) throw error
            await limpiarAudioTemporal(carpeta)
            const siguiente = await obtenerMetadatos(id, cookies)
            const titulo = textoBusqueda(siguiente?.title)
            const palabras = textoBusqueda(query).split(' ').filter(Boolean)
            const conjunto = titulo + ' ' + textoBusqueda(siguiente?.author)
            if (!videoPermitido(siguiente) || !palabras.every(p => conjunto.split(' ').includes(p)) || textoBusqueda(siguiente.author).replace(/ topic$/, '') !== textoBusqueda(video.author).replace(/ topic$/, '')) throw error
            actual = siguiente
        }
    }
    throw new Error('No se encontró una versión disponible.')
}

// ============================================================
// 🔍 VALIDAR ARCHIVO MP3
// ============================================================

async function validarAudio(archivo) {
    const stat = await fs.stat(archivo)
    if (!stat.isFile() || stat.size < 1024 || stat.size > CONFIG.maxSize) {
        throw new Error('Tamaño de audio no permitido.')
    }
    const tipo = await fileTypeFromFile(archivo)
    if (tipo?.ext !== 'mp3' || tipo?.mime !== 'audio/mpeg') {
        throw new Error('FILE-TYPE: formato MP3 no reconocido.')
    }
    playLog('🛡️ FILE-TYPE: mp3 | audio/mpeg', true)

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

    let metadata = null
    try {
        metadata = await parseFile(archivo, { duration: true, skipCovers: false })
    } catch {
        playLog('MUSIC-METADATA: análisis no disponible; validación FFprobe conservada.')
    }
    const formato = metadata?.format || {}
    const etiquetas = metadata?.common || {}
    const real = Number(formato.duration)
    if (Number.isFinite(real) && real > CONFIG.maxDuration + 2) {
        throw new Error('Duración no permitida.')
    }
    const positivo = (...valores) => valores.map(Number).find(n => Number.isFinite(n) && n > 0) || null
    const infoAudio = {
        duration: segundos,
        size: info.size,
        codec: audio.codec_name,
        bitrate: positivo(formato.bitrate, audio.bit_rate, data.format?.bit_rate),
        sampleRate: positivo(formato.sampleRate, audio.sample_rate),
        channels: positivo(formato.numberOfChannels, audio.channels),
        title: limpiar(etiquetas.title, 180),
        artist: limpiar(etiquetas.artist, 100),
        album: limpiar(etiquetas.album, 100),
        year: limpiar(etiquetas.year, 10),
        genre: limpiar(etiquetas.genre?.join(', '), 100),
        metadataOK: Boolean(metadata),
        cover: null
    }
    const portada = etiquetas.picture?.find(p => p.data?.length && p.data.length <= 5 * 1024 * 1024)
    if (portada) {
        try {
            infoAudio.cover = await sharp(Buffer.from(portada.data), { limitInputPixels: 16000000 })
                .resize(870, 490, { fit: 'contain', background: '#101820' }).jpeg({ quality: 90 }).toBuffer()
        } catch {}
    }
    playLog(`MUSIC-METADATA: ${infoAudio.metadataOK ? 'OK' : 'FFprobe fallback'} | ${calidadAudio(infoAudio)} | ${duracionTexto(segundos)}`, true)
    return infoAudio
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

function calidadAudio(info) {
    return [ 'MP3', info.bitrate ? `${Math.round(info.bitrate / 1000)} kbps` : null,
        info.sampleRate ? `${(info.sampleRate / 1000).toFixed(1)} kHz` : null,
        info.channels === 2 ? 'Estéreo' : info.channels === 1 ? 'Mono' : info.channels ? `${info.channels} canales` : null
    ].filter(Boolean).join(' · ')
}

async function crearTarjeta(video, info, miniatura) {
    const canvas = createCanvas(1000, 1180)
    const ctx = canvas.getContext('2d')
    const fondo = ctx.createLinearGradient(0, 0, 1000, 1180)
    fondo.addColorStop(0, '#102c30')
    fondo.addColorStop(0.55, '#101820')
    fondo.addColorStop(1, '#07100f')
    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, 1000, 1180)
    const texto = (valor, x, y, size, color = '#ffffff', bold = false, max = 870) => {
        ctx.font = `${bold ? 'bold ' : ''}${size}px Roboto, sans-serif`
        ctx.fillStyle = color
        ctx.fillText(ajustarTexto(ctx, valor, max), x, y)
    }
    const panel = (x,y,w,h,r,color) => { rectRedondeado(ctx,x,y,w,h,r); ctx.fillStyle=color; ctx.fill() }
    texto('WHATSAPP-BOT  /  PLAY10', 65, 78, 25, '#65e6b2', true)
    texto('MUSIC METADATA', 65, 143, 53, '#ffffff', true)
    panel(65,180,870,490,28,'#203b3b')
    ctx.save()
    rectRedondeado(ctx,65,180,870,490,28); ctx.clip()
    let cargada = false
    for (const fuente of [info.cover, miniatura]) {
        if (!fuente) continue
        try { const img = await loadImage(fuente); ctx.drawImage(img,65,180,870,490); cargada = true; break } catch {}
    }
    if (!cargada) {
        ctx.fillStyle='#65e6b2'; ctx.beginPath(); ctx.arc(500,425,155,0,Math.PI*2); ctx.fill()
        ctx.fillStyle='#101820'; ctx.beginPath(); ctx.arc(500,425,125,0,Math.PI*2); ctx.fill()
        ctx.fillStyle='#65e6b2'; ctx.beginPath(); ctx.arc(500,425,30,0,Math.PI*2); ctx.fill()
    }
    ctx.restore()
    texto(info.title || video.title,65,735,43,'#ffffff',true)
    texto(info.artist || video.author,65,785,30,'#a8c6c4')
    texto([info.album,info.year].filter(Boolean).join(' · ') || 'Audio de YouTube',65,827,24,'#a8c6c4')
    panel(65,860,870,7,3,'#35504e')
    panel(65,860,12,7,3,'#65e6b2')
    texto('0:00',65,903,23,'#a8c6c4')
    ctx.textAlign='right'; texto(duracionTexto(info.duration),935,903,23,'#ffffff'); ctx.textAlign='left'
    const datos = [ ['BITRATE',info.bitrate ? `${Math.round(info.bitrate/1000)} kbps` : 'N/D'], ['FRECUENCIA',info.sampleRate ? `${(info.sampleRate/1000).toFixed(1)} kHz` : 'N/D'], ['CANALES',info.channels===2?'Estéreo':info.channels===1?'Mono':String(info.channels || 'N/D')] ]
    datos.forEach(([label,value],i)=>{const x=65+i*295;panel(x,930,280,100,18,'#203333');texto(label,x+18,962,19,'#a8c6c4',true,244);texto(value,x+18,1003,30,'#ffffff',true,244)})
    texto(`MP3  ·  ${tamañoTexto(info.size)}`,65,1085,27,'#65e6b2',true)
    texto(info.metadataOK ? 'FILE-TYPE  /  FFPROBE  /  MUSIC-METADATA' : 'FILE-TYPE  /  FFPROBE',65,1138,22,'#a8c6c4',true)
    return canvas.toBuffer('image/jpeg', 88)
}

// ============================================================
// 🎨 PREPARAR IMAGEN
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
    const buffer = await fs.readFile(archivo)

    if (
        !Buffer.isBuffer(buffer) ||
        buffer.length < 1024
    ) {
        throw new Error(
            'El archivo MP3 está vacío.'
        )
    }

    // 🖼️ PRIMER MENSAJE: TARJETA MUSICAL

    if (CONFIG.enviarImagen) {
        try {
            const imagen = await conTimeout(
                prepararImagen(
                    video,
                    info,
                    miniaturaPendiente
                ),

                15000
            )

            if (imagen) {
                await conTimeout(
                    conn.sendMessage(
                        m.chat,

                        {
                            image: imagen,

                            caption: [
                                '🎧 *PLAY10 MUSIC ULTRA*', '',
                                `🎵 *${info.title || video.title}*`,
                                `🎤 ${info.artist || video.author}`,
                                ...(info.album ? [`💿 ${info.album}${info.year ? ' · ' + info.year : ''}`] : []),
                                ...(info.genre ? [`🎼 ${info.genre}`] : []),
                                `⏱️ ${duracionTexto(info.duration)}  •  ${tamañoTexto(info.size)}`,
                                `🎚️ ${calidadAudio(info)}`, '',
                                info.metadataOK ? '✓ Audio analizado con Music Metadata' : '✓ Audio validado con FFprobe'
                            ].join('\n')
                        },

                        {
                            quoted: m
                        }
                    ),

                    30000
                )
            }

        } catch (error) {
            logError(
                'Imagen omitida',
                error
            )
        }
    }

    // 🎵 SEGUNDO MENSAJE: AUDIO MP3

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
    const texto = detalleYTDLP(error)

    if (/FILE-TYPE/i.test(texto)) return '❌ FILE-TYPE no reconoció un MP3 válido.'

    if (etapa === 'Envío de audio') {
        return '❌ No pude enviar el audio.'
    }

    if (accesoServidor(error) || limiteYouTube(error)) {
        return 'YouTube rechazó o limitó esta solicitud.'
    }

    if (cookiesInvalidas(error)) {
        return '🍪 Las cookies de YouTube están vencidas o son inválidas.'
    }

    if (accesoRestringido(error)) {
        return '🔒 Este video requiere permisos de acceso o tiene restricciones.'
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

    if (/no se encontr[oó] yt-dlp/i.test(texto)) {
        return '⚙️ No se encontró yt-dlp.'
    }

    if (
        /unrecognized arguments|no such option/i.test(texto)
    ) {
        return '⚙️ La versión de yt-dlp necesita actualizarse.'
    }

    if (
        /ENOENT|EACCES|ejecutable|ffmpeg|ffprobe/i
            .test(texto)
    ) {
        return '⚙️ Falta una dependencia del servidor.'
    }

    if (/no se gener[oó] el archivo MP3/i.test(texto)) {
        return '❌ No se generó el archivo MP3.'
    }

    if (
        /audio MP3 inv[aá]lido|archivo MP3 est[aá] vac[ií]o/i
            .test(texto)
    ) {
        return '❌ Audio MP3 inválido o vacío.'
    }

    if (formatoNoDisponible(error)) return '❌ No hay un formato de audio disponible.'
    if (videoNoDisponible(error)) return '❌ El video ya no está disponible.'
    if (/postprocess|conversion failed|error converting|encoder/i.test(texto)) return '⚙️ Falló la conversión a MP3.'
    if (etapa === 'Validación') return '❌ No pude validar el archivo MP3.'
    return etapa === 'Búsqueda' 
        ? '❌ No pude completar la búsqueda.'
        : '❌ No pude descargar la canción.'
}

// ============================================================
// 📋 MENÚ SIMPLE
// ============================================================

function crearMenu(prefijo) {
    return [
        '🎧 *PLAY10 MUSIC ULTRA*',

        '',

        `➜ ${prefijo}play10 nombre de la canción`,

        `➜ ${prefijo}play10 enlace de YouTube`,

        '',

        '🎵 MP3 • Music Metadata',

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
    // 🏢 EXCLUSIVAMENTE GRUPOS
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
        return responder(
            conn,
            m,
            crearMenu(prefijo)
        )
    }

    if (query.toLowerCase() === 'cookies') {
        if (!(contexto.isOwner || contexto.isROwner)) return
        const diagnostico = []
        const ruta = await detectarCookies(diagnostico)
        console.log('[PLAY10 COOKIES]', diagnostico.join(' | '))
        return responder(conn, m, ruta
            ? '🍪 Archivo de cookies detectado. Formato válido; autenticación aún no comprobada.'
            : '⚠️ No encontré cookies válidas. Revisá [PLAY10 COOKIES] en consola.')
    }

    if (query.toLowerCase() === 'test') {
        if (!(contexto.isOwner || contexto.isROwner || contexto.isAdmin)) {
            return responder(conn, m, '⚠️ Prueba local reservada a owners y admins.')
        }
        let dir
        try {
            if (!ffmpeg) throw new Error('FFmpeg no disponible')
            dir = await fs.mkdtemp(path.join(os.tmpdir(), 'play10-test-'))
            const archivo = path.join(dir, 'prueba.mp3')
            await exec(ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2', '-c:a', 'libmp3lame', '-b:a', '192k', archivo], { timeout: 15000 })
            const info = await validarAudio(archivo)
            const falso = path.join(dir, 'falso.mp3')
            await fs.writeFile(falso, 'Esto no es un MP3')
            const detectado = await fileTypeFromFile(falso).catch(error => { if (error.name === 'EndOfStreamError') return undefined; throw error })
            if (!info.metadataOK) throw new Error('MUSIC-METADATA: prueba local fallida')
            if (detectado?.ext === 'mp3') throw new Error('Prueba negativa fallida')
            await responder(conn, m, `🛡️ *PLAY10 TEST*\n\n✅ FILE-TYPE: mp3 / audio/mpeg\n✅ FFprobe: ${info.codec}\n✅ MUSIC-METADATA: ${calidadAudio(info)}\n✅ Archivo falso no reconocido como MP3\n🍪 Sin YouTube ni cookies`)
        } catch (error) {
            logError('Validación', error)
            await responder(conn, m, '❌ Prueba local fallida. Revisá la consola.')
        } finally {
            if (dir) await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
        }
        return
    }

    limpiarCooldowns()

    // ========================================================
    // 🛡️ COMPROBAR PAUSA AUTOMÁTICA
    // ========================================================


    // ========================================================
    // ⚙️ VERIFICAR FFMPEG
    // ========================================================

    if (!ffmpeg) {
        logError(
            'Preparación',
            new Error('FFmpeg no está disponible.')
        )

        await reaccionar(conn, m, '❌')

        return responder(
            conn,
            m,
            '❌ FFmpeg no está disponible.'
        )
    }

    // ========================================================
    // 👤 IDENTIFICAR USUARIO
    // ========================================================

    const autor = obtenerAutor(m)

    if (!autor) {
        return responder(
            conn,
            m,
            '⚠️ No pude identificar tu usuario.'
        )
    }

    const identidades = await obtenerIdentidades(
        m,
        conn
    )

    const privilegiado = await esPrivilegiado(
        m,
        contexto,
        identidades
    )

    const clave = identidades.find(
        jid => jid.endsWith('@s.whatsapp.net')
    ) || autor

    const clavesUsuario = [
        ...new Set([
            clave,
            autor,
            ...identidades
        ])
    ]

    // ========================================================
    // ⏳ COOLDOWN SOLO PARA USUARIOS NORMALES
    // ========================================================

    if (!privilegiado) {
        const restante = Math.max(
            0,
            ...clavesUsuario.map(cooldownRestante)
        )

        if (restante > 0) {
            const aviso =
                'cooldown:' + m.chat + ':' + clave

            if (!puedeAvisar(aviso)) return

            await reaccionar(
                conn,
                m,
                '⏳'
            )

            const frase =
                FRASES[randomInt(FRASES.length)]

            return responder(
                conn,
                m,

                `😂 ${frase}\n` +

                `⏱️ Esperá: *${duracionTexto(
                    Math.ceil(restante / 1000)
                )}*`
            )
        }

        const descargaPropia = clavesUsuario.some(
            jid => memoria.usuarios.has(jid)
        )

        if (descargaPropia) {
            const aviso =
                'propia:' + m.chat + ':' + clave

            if (!puedeAvisar(aviso)) return

            await reaccionar(
                conn,
                m,
                '🎵'
            )

            return responder(
                conn,
                m,

                '🎵 *Tu canción anterior todavía se está descargando.*\n\n' +

                '💡 Esperá a que termine.'
            )
        }

        for (const jid of clavesUsuario) {
            memoria.usuarios.add(jid)
        }
    }

    // ========================================================
    // 🎵 DESCARGAS SIMULTÁNEAS
    // ========================================================

    let carpeta = null

    let etapa = 'Preparación'

    const inicio = Date.now()

    try {

        // ====================================================
        // 🎧 REACCIÓN INICIAL
        // ====================================================

        await reaccionar(
            conn,
            m,
            '🎧'
        )

        // ====================================================
        // ⚙️ VERIFICAR DEPENDENCIAS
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
        // 📂 CARPETA TEMPORAL INDEPENDIENTE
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

        const diagnosticoCookies = []
        const originalCookies = await detectarCookies(diagnosticoCookies)
        console.log('[PLAY10 COOKIES]', diagnosticoCookies.join(' | '))

        let cookies = null

        playLog(originalCookies ? "🍪 Cookies detectadas." : "🍪 Sin archivo de cookies válido.")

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
        // 🔎 SMART SEARCH
        // ====================================================

        etapa = 'Búsqueda'

        playLog(
            '🔎 Buscando: ' + query
        )

        const resultado = await searchVideo(
            query,
            cookies
        )

        let video = resultado.video

        cookies = resultado.cookies

        if (!videoPermitido(video)) {
            throw new Error(
                'Video no disponible o superior a 7 minutos.'
            )
        }

        // ====================================================
        // 🖼️ PREPARAR MINIATURA EN PARALELO
        // ====================================================

        etapa = 'Descarga'
        const descarga = await descargarConAlternativas(video, cookies, carpeta, query)
        video = descarga.video
        const archivo = descarga.archivo
        const miniaturaPendiente = CONFIG.enviarImagen
            ? obtenerMiniatura(video).catch(() => null) : null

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
        // ⏳ APLICAR COOLDOWN INDIVIDUAL
        // ====================================================

        if (!privilegiado) {
            const vence =
                Date.now() + CONFIG.cooldown

            for (const jid of clavesUsuario) {
                memoria.cooldowns.set(
                    jid,
                    vence
                )
            }
        }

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

        await reaccionar(
            conn,
            m,
            '✅'
        )

    } catch (error) {

        // ====================================================
        // 🛡️ PROTEGER EL SERVIDOR
        // ====================================================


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

        const avisoError = 'error:' + m.chat + ':' + etapa

        if (puedeAvisar(avisoError)) {
            await responder(
                conn,
                m,
                mensajeError(error, etapa)
            )
        }

    } finally {

        // ====================================================
        // 🧹 LIBERAR USUARIO
        // ====================================================

        if (!privilegiado) {
            for (const jid of clavesUsuario) {
                memoria.usuarios.delete(jid)
            }
        }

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
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = ['play10 <canción>']
handler.tags = ['downloader']
handler.command = /^play10$/i

handler.group = true

export default handler
