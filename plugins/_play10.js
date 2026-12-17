// ============================================================
// 🎵 WHATSAPP-BOT — PLAY10 V1.0
// 🛡️ FILE-TYPE TEST EDITION
// ⚡ Node.js 24 — ESM
// ============================================================

import yts from 'yt-search'
import youtubeDl from 'youtube-dl-exec'
import ffmpeg from 'ffmpeg-static'
import { fileTypeFromFile } from 'file-type'
import fs from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxDuracion: 420,
    maxPeso: 25 * 1024 * 1024,
    cooldown: 5 * 60 * 1000,
    timeout: 180000,
    calidad: '192K'
}

const KEY = Symbol.for(
    'whatsapp-bot.play10.v1'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        cooldowns: new Map(),
        activos: new Set()
    }
}

const memoria = globalThis[KEY]

// ============================================================
// 🆔 IDENTIDAD PN/LID
// ============================================================

function normalizar(value) {
    return String(value || '')
        .trim()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

async function identidad(conn, m) {
    const refs = [
        m.senderPn,
        m.key?.participantPn,
        m.sender,
        m.key?.participantAlt,
        m.key?.participant
    ].map(normalizar).filter(Boolean)

    const pn = refs.find(
        jid => jid.endsWith('@s.whatsapp.net')
    )

    if (pn) return pn

    const lid = refs.find(
        jid => jid.endsWith('@lid')
    )

    if (lid) {
        let timer

        try {
            const mapping =
                conn.signalRepository?.lidMapping

            if (
                typeof mapping?.getPNForLID === 'function'
            ) {
                const numero = await Promise.race([
                    mapping.getPNForLID(lid),

                    new Promise(resolve => {
                        timer = setTimeout(
                            () => resolve(null),
                            1500
                        )
                    })
                ])

                if (numero) {
                    const jid = normalizar(numero)

                    if (/^\d+@s\.whatsapp\.net$/.test(jid)) {
                        return jid
                    }

                    if (/^\d+$/.test(jid)) {
                        return jid + '@s.whatsapp.net'
                    }
                }
            }
        } catch {
            // Mantener LID como alternativa.
        } finally {
            clearTimeout(timer)
        }

        return lid
    }

    return normalizar(m.sender)
}

// ============================================================
// 🧹 LIMPIEZA DE COOLDOWNS
// ============================================================

function limpiarCooldowns() {
    const ahora = Date.now()

    for (const [id, tiempo] of memoria.cooldowns) {
        if (tiempo <= ahora) {
            memoria.cooldowns.delete(id)
        }
    }
}

// ============================================================
// ⏱️ FORMATO DE TIEMPO
// ============================================================

function tiempoRestante(ms) {
    const segundos = Math.ceil(ms / 1000)
    const minutos = Math.floor(segundos / 60)
    const resto = segundos % 60

    return `${minutos}m ${resto}s`
}

// ============================================================
// 😀 REACCIONES
// ============================================================

async function reaccionar(m, emoji) {
    try {
        await m.react(emoji)
    } catch {}
}

// ============================================================
// 🛡️ VALIDACIÓN FILE-TYPE
// ============================================================

async function validarAudio(archivo) {
    const stat = await fs.stat(archivo)

    if (!stat.isFile() || stat.size === 0) {
        throw new Error('Archivo vacío o inexistente')
    }

    if (stat.size > CONFIG.maxPeso) {
        throw new Error('El audio supera los 25 MB')
    }

    const tipo = await fileTypeFromFile(archivo)

    if (!tipo) {
        throw new Error(
            'FILE-TYPE no reconoció el archivo'
        )
    }

    console.log(
        '[PLAY10] 🛡️ FILE-TYPE:',
        {
            extension: tipo.ext,
            mime: tipo.mime,
            peso: stat.size
        }
    )

    if (
        tipo.ext !== 'mp3' ||
        tipo.mime !== 'audio/mpeg'
    ) {
        throw new Error(
            `Formato incompatible: ${tipo.mime}`
        )
    }

    return {
        ext: tipo.ext,
        mime: tipo.mime,
        peso: stat.size,
        megabytes: (
            stat.size / 1024 / 1024
        ).toFixed(2)
    }
}

// ============================================================
// 🔎 BUSCADOR
// ============================================================

async function buscarMusica(texto) {
    let resultado
    let timer

    try {
        resultado = await Promise.race([
            yts(texto),

            new Promise((resolve, reject) => {
                timer = setTimeout(() => {
                    reject(
                        new Error('Tiempo de búsqueda agotado')
                    )
                }, 30000)
            })
        ])
    } finally {
        clearTimeout(timer)
    }

    const video = resultado?.videos?.find(v =>
        v.url &&
        Number.isFinite(v.seconds) &&
        v.seconds > 0 &&
        v.seconds <= CONFIG.maxDuracion &&
        !v.live
    )

    if (!video) {
        throw new Error(
            'No encontré resultados de hasta 7 minutos'
        )
    }

    return video
}

// ============================================================
// 📥 DESCARGAR AUDIO
// ============================================================

async function descargarAudio(video, carpeta) {
    if (!ffmpeg) {
        throw new Error('FFmpeg no está disponible')
    }

    const salida = path.join(
        carpeta,
        'audio.%(ext)s'
    )

    await youtubeDl(
        video.url,
        {
            ignoreConfig: true,
            noPlaylist: true,
            noWarnings: true,
            noProgress: true,

            extractAudio: true,
            audioFormat: 'mp3',
            audioQuality: CONFIG.calidad,

            ffmpegLocation: ffmpeg,

            format: 'bestaudio/best',

            output: salida,

            socketTimeout: 20,
            retries: 1,
            fragmentRetries: 1,

            maxFilesize: '50M',

            matchFilter:
                'duration <= 420 & !is_live'
        },
        {
            timeout: CONFIG.timeout,
            killSignal: 'SIGKILL'
        }
    )

    const archivo = path.join(
        carpeta,
        'audio.mp3'
    )

    await fs.access(archivo)

    return archivo
}

// ============================================================
// 🎵 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text,
        isAdmin,
        isOwner,
        isROwner
    }
) => {
    if (!m.isGroup) return

    if (!text?.trim()) {
        return conn.reply(
            m.chat,
            `🎵 *PLAY10 — FILE-TYPE*

🛡️ Descarga con validación multimedia.

💡 Ejemplo:
*.play10 Rammstein Sonne*

⏱️ Máximo: 7 minutos
🎧 Calidad: 192 kbps`,
            m
        )
    }

    const consulta = text.trim()

    if (consulta.length > 200) {
        return conn.reply(
            m.chat,
            '⚠️ La búsqueda es demasiado larga.',
            m
        )
    }

    const usuario = await identidad(conn, m)

    if (!usuario) return

    const privilegiado = Boolean(
        isAdmin ||
        isOwner ||
        isROwner
    )

    limpiarCooldowns()

    const ahora = Date.now()

    const vence =
        memoria.cooldowns.get(usuario) || 0

    if (!privilegiado && vence > ahora) {
        return conn.reply(
            m.chat,
            `⏳ Esperá *${tiempoRestante(
                vence - ahora
            )}* para descargar nuevamente.`,
            m
        )
    }

    if (memoria.activos.has(usuario)) {
        return conn.reply(
            m.chat,
            '⏳ Ya tenés una descarga en proceso.',
            m
        )
    }

    memoria.activos.add(usuario)

    let carpeta

    try {
        await reaccionar(m, '🔎')

        const video = await buscarMusica(
            consulta
        )

        carpeta = await fs.mkdtemp(
            path.join(os.tmpdir(), 'play10-')
        )

        await reaccionar(m, '⬇️')

        console.log(
            '[PLAY10] Descargando:',
            video.title
        )

        const archivo = await descargarAudio(
            video,
            carpeta
        )

        // ============================================
        // 🛡️ PRUEBA REAL DE FILE-TYPE
        // ============================================

        await reaccionar(m, '🛡️')

        const info = await validarAudio(
            archivo
        )

        const audio = await fs.readFile(
            archivo
        )

        const mensaje = `
╭━━〔 🎵 *PLAY10* 〕━━⬣
┃
┃ 🎶 *Título:*
┃ ${video.title}
┃
┃ 👤 *Artista / Canal:*
┃ ${video.author?.name || 'Desconocido'}
┃
┃ ⏱️ Duración: ${video.timestamp}
┃ 💾 Peso: ${info.megabytes} MB
┃ 🎧 Calidad: 192 kbps solicitados
┃
┣━━〔 🛡️ *FILE-TYPE* 〕
┃
┃ 📂 Extensión: ${info.ext}
┃ 📄 MIME: ${info.mime}
┃ ✅ Formato verificado
┃
╰━━━━━━━━━━━━━━⬣

🔗 ${video.url}
`.trim()

        await conn.sendMessage(
            m.chat,
            {
                text: mensaje
            },
            {
                quoted: m
            }
        )

        await conn.sendMessage(
            m.chat,
            {
                audio,
                mimetype: info.mime,
                ptt: false,
                fileName: 'audio.mp3'
            },
            {
                quoted: m
            }
        )

        if (!privilegiado) {
            memoria.cooldowns.set(
                usuario,
                Date.now() + CONFIG.cooldown
            )
        }

        await reaccionar(m, '✅')

        console.log(
            '[PLAY10] ✅ Audio enviado correctamente'
        )

    } catch (error) {
        console.error(
            '[PLAY10] ❌',
            error.message
        )

        await reaccionar(m, '❌')

        const detalle = String(
            error.shortMessage ||
            error.message ||
            'Error desconocido'
        ).slice(0, 250)

        await conn.reply(
            m.chat,
            `❌ *PLAY10 — ERROR*

⚠️ No se pudo completar la descarga.

📝 ${detalle}`,
            m
        ).catch(() => {})

    } finally {
        memoria.activos.delete(usuario)

        if (carpeta) {
            await fs.rm(carpeta, {
                recursive: true,
                force: true
            }).catch(() => {})
        }
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL COMANDO
// ============================================================

handler.help = ['play10']
handler.tags = ['descargas']
handler.command = /^play10$/i
handler.group = true

export default handler
