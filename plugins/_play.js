/**
 * WHATSAPP-BOT — PLAY MUSIC ULTRA V2.1
 * INTEGRATED EDITION
 *
 * Portada y audio en un mensaje
 * Modo original disponible
 * MP3 192 kbps
 * Cookies opcionales
 * Cooldown de 5 minutos
 * Owners y admins sin cooldown
 * Consola compacta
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

import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'

const exec = promisify(execFile)
const require = createRequire(import.meta.url)

// ============================================================
// CONFIGURACIÓN
// ============================================================

const COOLDOWN = 5 * 60 * 1000
const MAX_DURATION = 7 * 60
const MAX_SIZE = 25 * 1024 * 1024
const MAX_CONCURRENT = 2
const INTERVALO_AVISOS = 30 * 1000

const PLAY_DEBUG = true

// true  = portada y audio integrados.
// false = imagen y audio separados.

const PLAY_INTEGRADO = true

const COOKIES_PATH = path.resolve(
    process.cwd(),
    'cookies.txt'
)

const cooldowns = new Map()
const processing = new Set()
const avisosCooldown = new Map()

// ============================================================
// CONSOLA COMPACTA
// ============================================================

function limpiarLog(valor) {

    return String(valor || '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 150)
}

function playLog(mensaje) {

    if (!PLAY_DEBUG) return

    console.log(`[PLAY] ${mensaje}`)
}

function playError(mensaje) {

    if (!PLAY_DEBUG) return

    console.error(`[PLAY] ${mensaje}`)
}

// ============================================================
// FUENTE
// ============================================================

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'PlayMusicRoboto')) {

        FUENTE = 'PlayMusicRoboto'
    }

} catch (error) {}

// ============================================================
// MENSAJES DE COOLDOWN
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

    const anterior = avisosCooldown.get(sender)

    const disponibles = MENSAJES_COOLDOWN.filter(
        mensaje => !anterior || mensaje !== anterior.mensaje
    )

    const mensaje = disponibles[
        Math.floor(Math.random() * disponibles.length)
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

    } catch (error) {}
}

// ============================================================
// OBTENER ID DE YOUTUBE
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
// BUSCAR CANCIÓN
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
// COOKIES OPCIONALES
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
// DESCARGAR AUDIO
// ============================================================

async function descargarAudio(
    url,
    output,
    title,
    seconds
) {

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

    const cookies = await obtenerCookies()

    if (cookies) {

        opciones.cookies = cookies
    }

    playLog(
        `📥 ${limpiarLog(title)} | ` +
        `${formatearDuracion(seconds)} | ` +
        `${cookies ? 'Con cookies' : 'Sin cookies'}`
    )

    await ytdlp(url, opciones, {

        timeout: 120000,
        killSignal: 'SIGKILL'

    })
}

// ============================================================
// VALIDAR AUDIO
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
// RECTÁNGULOS REDONDEADOS
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
}

// ============================================================
// TEXTO ADAPTABLE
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
        size > 22
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    if (ctx.measureText(contenido).width > ancho) {

        const caracteres = Array.from(contenido)

        while (
            caracteres.length > 1 &&
            ctx.measureText(
                caracteres.join('') + '…'
            ).width > ancho
        ) {

            caracteres.pop()
        }

        contenido = caracteres.join('') + '…'
    }

    ctx.fillStyle = color

    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// FORMATEAR DURACIÓN
// ============================================================

function formatearDuracion(seconds) {

    seconds = Math.max(
        0,
        Math.floor(Number(seconds) || 0)
    )

    const minutos = Math.floor(seconds / 60)
    const segundos = seconds % 60

    return `${minutos}:${String(segundos).padStart(2, '0')}`
}

// ============================================================
// MINIATURA DE YOUTUBE
// ============================================================

async function obtenerMiniatura(videoId) {

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {

        return null
    }

    const urls = [

        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,

        `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`

    ]

    for (const url of urls) {

        try {

            const respuesta = await axios.get(url, {

                responseType: 'arraybuffer',
                timeout: 5000,
                maxContentLength: 3 * 1024 * 1024,
                maxRedirects: 0

            })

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

        } catch (error) {}
    }

    return null
}

// ============================================================
// COLORES DINÁMICOS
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

        const limitar = n =>
            Math.max(0, Math.min(255, Math.round(n)))

        const rgb = (r, g, b) =>
            `rgb(${limitar(r)},${limitar(g)},${limitar(b)})`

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

    } catch (error) {

        return defecto
    }
}

// ============================================================
// DISCO DE RESPALDO
// ============================================================

function dibujarDisco(ctx, x, y, size, color) {

    const cx = x + size / 2
    const cy = y + size / 2

    rectangulo(ctx, x, y, size, size, 30)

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
    ctx.arc(cx, cy, 8, 0, Math.PI * 2)
    ctx.fillStyle = '#101010'
    ctx.fill()
}

// ============================================================
// CONTROLES DEL REPRODUCTOR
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
    ctx.lineTo(166, y - 20)
    ctx.moveTo(180, y - 20)
    ctx.lineTo(180, y - 6)
    ctx.stroke()

    // Anterior.

    ctx.fillRect(280, y - 25, 8, 50)

    ctx.beginPath()
    ctx.moveTo(330, y - 25)
    ctx.lineTo(290, y)
    ctx.lineTo(330, y + 25)
    ctx.closePath()
    ctx.fill()

    // Botón principal.

    ctx.beginPath()
    ctx.arc(450, y, 58, 0, Math.PI * 2)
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
    ctx.fillRect(612, y - 25, 8, 50)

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
// TARJETA MUSICAL PREMIUM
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

    fondo.addColorStop(0, colores.fondo)
    fondo.addColorStop(0.55, colores.oscuro)
    fondo.addColorStop(1, '#101010')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Resplandor superior.

    const luz = ctx.createRadialGradient(
        450, 250, 0,
        450, 250, 550
    )

    luz.addColorStop(0, '#FFFFFF15')
    luz.addColorStop(1, '#FFFFFF00')

    ctx.fillStyle = luz
    ctx.fillRect(0, 0, W, H)

    // Encabezado.

    ctx.beginPath()
    ctx.arc(50, 55, 7, 0, Math.PI * 2)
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

    // Portada musical.

    const px = 200
    const py = 105
    const ps = 500

    let portada = null

    if (miniatura) {

        try {

            portada = await loadImage(miniatura)

        } catch (error) {}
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
            px, py,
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

    // Canal o artista.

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

        const altura =
            12 + Math.abs(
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

    // Controles decorativos.

    dibujarControles(
        ctx,
        colores.acento
    )

    // Pie de imagen.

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
        'MP3  •  192 KBPS',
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
// PREPARAR PORTADA INTEGRADA
// ============================================================

async function prepararPortada(tarjeta) {

    if (!tarjeta) return null

    try {

        return await sharp(tarjeta)

            .resize(600, 600, {

                fit: 'contain',
                background: '#101010'

            })

            .jpeg({

                quality: 80,
                mozjpeg: true

            })

            .toBuffer()

    } catch (error) {

        return null
    }
}

// ============================================================
// ENVIAR MÚSICA — INTEGRADO / ORIGINAL
// ============================================================

async function enviarMusica(
    conn,
    m,
    video,
    title,
    channel,
    url,
    buffer,
    audioDuration
) {

    let tarjeta = null

    try {

        tarjeta = await crearTarjetaMusical(
            video,
            title,
            channel,
            audioDuration
        )

    } catch (error) {

        playError('⚠️ Falló la portada musical.')
    }

    const fileName = title
        .replace(/[\\/:*?"<>|\r\n]/g, '')
        .trim()
        .slice(0, 100)

    const mensajeAudio = {

        audio: buffer,
        mimetype: 'audio/mpeg',
        fileName: `${fileName || 'audio'}.mp3`,
        ptt: false,
        seconds: Math.round(audioDuration)

    }

    // ========================================================
    // MODO INTEGRADO
    // ========================================================

    if (PLAY_INTEGRADO) {

        const portada = await prepararPortada(
            tarjeta
        )

        if (portada) {

            mensajeAudio.contextInfo = {

                externalAdReply: {

                    title: title,

                    body:
                        `${channel} • ` +
                        `${formatearDuracion(audioDuration)} • MP3`,

                    mediaType: 1,

                    thumbnail: portada,

                    sourceUrl: url,

                    renderLargerThumbnail: true,

                    showAdAttribution: false

                }
            }

        } else if (tarjeta) {

            playError(
                '⚠️ Portada integrada no disponible.'
            )
        }

        // Un único mensaje con el audio y su portada.

        await conn.sendMessage(
            m.chat,
            mensajeAudio,
            {
                quoted: m
            }
        )

        return
    }

    // ========================================================
    // MODO ORIGINAL
    // ========================================================

    if (tarjeta) {

        try {

            await conn.sendMessage(
                m.chat,
                {
                    image: tarjeta
                },
                {
                    quoted: m
                }
            )

        } catch (error) {

            playError(
                '⚠️ Falló la tarjeta. Enviando MP3.'
            )
        }
    }

    await conn.sendMessage(
        m.chat,
        mensajeAudio,
        {
            quoted: m
        }
    )
}

// ============================================================
// HANDLER PRINCIPAL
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

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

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

    const sender = m.sender

    // Owners y admins sin cooldown.

    const privileged = Boolean(
        isAdmin ||
        isOwner ||
        isROwner ||
        m.fromMe ||
        (m.key && m.key.fromMe)
    )

    // ========================================================
    // COOLDOWN Y ANTISPAM
    // ========================================================

    const remaining =
        (cooldowns.get(sender) || 0) - Date.now()

    if (!privileged && remaining > 0) {

        const ultimoAviso =
            avisosCooldown.get(sender)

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
            `${mensaje}\n\n` +
            `⏳ Esperá ${minutes}m ${secs}s.`
        )
    }

    // Evitar descargas duplicadas.

    if (processing.has(sender)) {

        return react(conn, m, '⏳')
    }

    // Límite de descargas simultáneas.

    if (processing.size >= MAX_CONCURRENT) {

        return m.reply(
            '⏳ Hay descargas en proceso.'
        )
    }

    processing.add(sender)

    let tempDir = null

    const inicio = Date.now()

    try {

        await react(conn, m, '🎧')

        // ====================================================
        // BUSCAR CANCIÓN
        // ====================================================

        playLog(
            `🔎 Buscando: ${limpiarLog(query)}`
        )

        const video = await searchVideo(query)

        if (
            !video ||
            !video.videoId ||
            !/^[a-zA-Z0-9_-]{11}$/.test(video.videoId)
        ) {

            throw new Error(
                'No se encontró la canción.'
            )
        }

        const url =
            `https://youtu.be/${video.videoId}`

        const title =
            String(video.title || 'Audio')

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
        // COMPROBAR DURACIÓN
        // ====================================================

        if (
            !Number.isFinite(seconds) ||
            seconds <= 0
        ) {

            playError(
                '❌ Duración no disponible.'
            )

            await react(conn, m, '❌')

            return m.reply(
                '❌ Duración no disponible.'
            )
        }

        if (seconds > MAX_DURATION) {

            playError(
                '❌ El video supera los 7 minutos.'
            )

            await react(conn, m, '❌')

            return m.reply(
                '❌ Máximo 7 minutos.'
            )
        }

        // ====================================================
        // COMPROBAR DEPENDENCIAS
        // ====================================================

        if (!ffmpeg || !ffprobe || !ffprobe.path) {

            throw new Error(
                'FFmpeg o FFprobe no están disponibles.'
            )
        }

        await fs.access(ffmpeg)
        await fs.access(ffprobe.path)

        // ====================================================
        // ARCHIVOS TEMPORALES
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
        // DESCARGAR Y VALIDAR AUDIO
        // ====================================================

        await descargarAudio(
            url,
            output,
            title,
            seconds
        )

        const audioInfo = await validarAudio(
            audioPath
        )

        const audioDuration =
            audioInfo.duration

        const buffer = await fs.readFile(
            audioPath
        )

        // ====================================================
        // ENVIAR PORTADA Y AUDIO
        // ====================================================

        await enviarMusica(
            conn,
            m,
            video,
            title,
            channel,
            url,
            buffer,
            audioDuration
        )

        // ====================================================
        // GUARDAR COOLDOWN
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
        // RESULTADO COMPACTO EN CONSOLA
        // ====================================================

        const peso = (
            audioInfo.size / 1024 / 1024
        ).toFixed(2)

        const tiempo = (
            (Date.now() - inicio) / 1000
        ).toFixed(1)

        playLog(
            `✅ Enviado | ${peso} MB | ${tiempo}s`
        )

        await react(conn, m, '✅')

    } catch (error) {

        // ====================================================
        // MANEJO DE ERRORES
        // ====================================================

        const detail = String(
            error.stderr ||
            error.message ||
            error
        )

        const authError =
            /sign in|not a bot|captcha|cookies|authentication/i.test(detail)

        const status = error.output
            ? error.output.statusCode
            : error.statusCode

        if (
            Number(status) === 428 ||
            /connection closed/i.test(detail)
        ) {

            playError('⚠️ Conexión cerrada.')

            return
        }

        await react(conn, m, '❌')

        let message =
            '❌ No se pudo descargar o enviar el audio.'

        if (
            /ENOSPC|no space left/i.test(detail)
        ) {

            message =
                '❌ Servidor sin espacio disponible.'

        } else if (authError) {

            message =
                '❌ YouTube requiere autenticación.'

        } else if (
            /timeout|ETIMEDOUT|timed out/i.test(detail)
        ) {

            message =
                '❌ La descarga tardó demasiado.'

        } else if (
            /403|429|too many requests/i.test(detail)
        ) {

            message =
                '❌ YouTube limitó las descargas.'

        } else if (
            /no se encontró|video no encontrado/i.test(detail)
        ) {

            message =
                '❌ Canción no encontrada.'

        } else if (
            /private video|video unavailable/i.test(detail)
        ) {

            message =
                '❌ Video no disponible.'

        } else if (
            /copyright/i.test(detail)
        ) {

            message =
                '❌ Contenido restringido.'

        } else if (
            /ENOENT|ffmpeg|ffprobe|python/i.test(detail)
        ) {

            message =
                '❌ Error de dependencias.'

        } else if (
            /Audio vacío o demasiado grande/i.test(detail)
        ) {

            message =
                '❌ Audio vacío o demasiado grande.'

        } else if (
            /El MP3 generado no es válido/i.test(detail)
        ) {

            message =
                '❌ El MP3 generado no es válido.'

        }

        // Una sola línea de error.

        playError(message)

        try {

            await m.reply(message)

        } catch (replyError) {}

    } finally {

        // ====================================================
        // LIMPIEZA AUTOMÁTICA
        // ====================================================

        if (tempDir) {

            await fs.rm(tempDir, {

                recursive: true,
                force: true

            }).catch(() => {

                playError(
                    '⚠️ No se pudieron eliminar los temporales.'
                )
            })
        }

        processing.delete(sender)
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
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

playLog(
    `🎧 Music Ultra V2.1 | ${PLAY_INTEGRADO ? 'Integrado' : 'Original'}`
)

export default handler
