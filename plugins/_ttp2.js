/**
 * 📂 plugins/ttp2.js
 * 🤖 WHATSAPP-BOT — TTP2 V2.2 EMOJI ULTRA EDITION
 *
 * 🎨 10 estilos originales
 * 🌈 Colores degradados
 * ✨ Efectos de neón y sombras
 * 😂 Emojis a color
 * 🇺🇾 Banderas y emojis compuestos
 * 🔠 Tamaño automático
 * 🖼️ Fondo transparente
 * 💾 Generación local
 * 🌐 Sin APIs externas
 * 👥 Solo grupos
 * 🔇 Sin spam
 * ⏳ Sin cooldown
 * ⚡ Node.js 24
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    size: 512,
    maxTexto: 150,
    maxConcurrent: 3,
    maxSticker: 100 * 1024,
    pausa429: 15 * 60 * 1000
}

const require = createRequire(import.meta.url)
// Mantener trabajos activos al recargar el plugin.
const PROCESS_KEY = Symbol.for('whatsapp-bot.ttp2.processing')
const processing = globalThis[PROCESS_KEY] || (globalThis[PROCESS_KEY] = new Set())

let pausaHasta = 0

// ============================================================
// 🔠 REGISTRAR FUENTE PRINCIPAL
// ============================================================

let FONT = 'sans-serif'

try {
    const fontPath = path.join(
        path.dirname(
            require.resolve('@fontsource/roboto/package.json')
        ),
        'files',
        'roboto-latin-900-normal.woff'
    )

    const registrada = GlobalFonts.registerFromPath(
        fontPath,
        'TTP2Roboto'
    )

    if (registrada) {
        FONT = 'TTP2Roboto'
    }

    console.log(
        '[TTP2] Fuente:',
        registrada ? 'Roboto OK' : 'Fuente alternativa'
    )

} catch (error) {
    console.log(
        '[TTP2] Error de fuente:',
        error.message
    )
}

// ============================================================
// 😂 REGISTRAR FUENTE DE EMOJIS
// ============================================================

let EMOJI_FONT = 'Noto Color Emoji'
let emojiCargado = false

const rutasEmoji = [
    path.resolve(process.cwd(), 'fonts/NotoColorEmoji.ttf'),
    path.resolve(process.cwd(), 'assets/fonts/NotoColorEmoji.ttf'),
    path.resolve(process.cwd(), 'media/fonts/NotoColorEmoji.ttf'),
    path.resolve(process.cwd(), 'src/fonts/NotoColorEmoji.ttf'),

    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
    '/usr/share/fonts/noto/NotoColorEmoji.ttf',
    '/usr/local/share/fonts/NotoColorEmoji.ttf',

    'C:/Windows/Fonts/seguiemj.ttf'
]

for (const ruta of rutasEmoji) {
    try {
        if (!existsSync(ruta)) continue

        const registrada = GlobalFonts.registerFromPath(
            ruta,
            'TTP2Emoji'
        )

        if (registrada) {
            EMOJI_FONT = 'TTP2Emoji'
            emojiCargado = true
            break
        }

    } catch {}
}

if (emojiCargado) {
    console.log('[TTP2] Fuente de emojis cargada.')
} else {
    console.warn(
        '[TTP2] Usando fuentes de emojis del sistema.'
    )
}

// ============================================================
// 🔗 SEGMENTACIÓN UNICODE
// ============================================================

const segmentador = new Intl.Segmenter('es', {
    granularity: 'grapheme'
})

function caracteres(texto) {
    return Array.from(
        segmentador.segment(String(texto)),
        item => item.segment
    )
}

function esEmoji(texto) {
    return /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u20E3]/u
        .test(texto)
}

function contieneEmoji(texto) {
    return caracteres(texto).some(esEmoji)
}

// ============================================================
// 🔤 FUENTES PARA TEXTO Y EMOJIS
// ============================================================

function fuenteTexto(tam) {
    const familia = FONT === 'sans-serif'
        ? 'sans-serif'
        : `"${FONT}"`

    return `900 ${tam}px ${familia}`
}

function fuenteEmoji(tam) {
    return `400 ${tam}px "${EMOJI_FONT}", "Noto Color Emoji", "Segoe UI Emoji", "Apple Color Emoji", sans-serif`
}

// ============================================================
// 📝 SEPARAR TEXTO Y EMOJIS
// ============================================================

function dividirSegmentos(texto) {
    const segmentos = []

    let acumulado = ''

    for (const caracter of caracteres(texto)) {

        if (esEmoji(caracter)) {

            if (acumulado) {
                segmentos.push({
                    texto: acumulado,
                    emoji: false
                })

                acumulado = ''
            }

            segmentos.push({
                texto: caracter,
                emoji: true
            })

        } else {
            acumulado += caracter
        }
    }

    if (acumulado) {
        segmentos.push({
            texto: acumulado,
            emoji: false
        })
    }

    return segmentos
}

// ============================================================
// 📏 MEDIR TEXTO Y EMOJIS
// ============================================================

function medirSegmentos(ctx, texto, tam) {
    ctx.save()

    const segmentos = dividirSegmentos(texto)

    let ancho = 0
    let ascent = 0
    let descent = 0

    for (const segmento of segmentos) {

        ctx.font = segmento.emoji
            ? fuenteEmoji(tam)
            : fuenteTexto(tam)

        const metrics = ctx.measureText(
            segmento.texto
        )

        segmento.ancho = metrics.width

        segmento.ascent = Math.max(
            0,
            metrics.actualBoundingBoxAscent ||
            tam * 0.8
        )

        segmento.descent = Math.max(
            0,
            metrics.actualBoundingBoxDescent ||
            tam * 0.2
        )

        ancho += segmento.ancho

        ascent = Math.max(
            ascent,
            segmento.ascent
        )

        descent = Math.max(
            descent,
            segmento.descent
        )
    }

    ctx.restore()

    return {
        segmentos,
        ancho,
        ascent,
        descent
    }
}

function medirTexto(ctx, texto, tam) {
    return medirSegmentos(
        ctx,
        texto,
        tam
    ).ancho
}

// ============================================================
// 🎨 10 ESTILOS ORIGINALES
// ============================================================

const ESTILOS = {

    neon: {
        colores: ['#FFFFFF', '#00FFFF', '#008CFF'],
        borde: '#002B55',
        sombra: '#00FFFF',
        brillo: 18
    },

    fuego: {
        colores: ['#FFFF00', '#FF9900', '#FF2200'],
        borde: '#6B0000',
        sombra: '#FF4500',
        brillo: 15
    },

    arcoiris: {
        colores: [
            '#FF3366',
            '#FF9900',
            '#FFFF00',
            '#33FF77',
            '#00CCFF',
            '#CC44FF'
        ],
        borde: '#222222',
        sombra: '#FFFFFF',
        brillo: 5
    },

    clasico: {
        colores: ['#FFFFFF', '#FFFFFF'],
        borde: '#000000',
        sombra: '#000000',
        brillo: 4
    },

    dorado: {
        colores: ['#FFF5B0', '#FFD700', '#B8860B'],
        borde: '#503000',
        sombra: '#FFD700',
        brillo: 10
    },

    rosa: {
        colores: ['#FFE0F5', '#FF69B4', '#FF1493'],
        borde: '#75003D',
        sombra: '#FF69B4',
        brillo: 14
    },

    hielo: {
        colores: ['#FFFFFF', '#A5F3FF', '#369EFF'],
        borde: '#003B70',
        sombra: '#66D9FF',
        brillo: 12
    },

    verde: {
        colores: ['#CCFF99', '#39FF14', '#009900'],
        borde: '#003300',
        sombra: '#39FF14',
        brillo: 14
    },

    morado: {
        colores: ['#F1D5FF', '#B44CFF', '#6500C8'],
        borde: '#25004D',
        sombra: '#C266FF',
        brillo: 15
    },

    rojo: {
        colores: ['#FFAAAA', '#FF3333', '#BB0000'],
        borde: '#400000',
        sombra: '#FF0000',
        brillo: 12
    }
}

// ============================================================
// 🎲 ESTILO ALEATORIO
// ============================================================

function estiloAleatorio() {
    const estilos = Object.keys(ESTILOS)

    return estilos[
        Math.floor(Math.random() * estilos.length)
    ]
}

// ============================================================
// 📋 MENÚ DE ESTILOS
// ============================================================

function menu(prefix = '.') {

    return `╭━━〔 🎨 *TTP2 STICKERS* 〕━━╮
┃
┃ ✨ *EMOJI ULTRA EDITION*
┃ 🖼️ Texto y emojis a sticker
┃
┃ ⚡ neon
┃ 🔥 fuego
┃ 🌈 arcoiris
┃ ⚪ clasico
┃ 👑 dorado
┃ 🩷 rosa
┃ 🧊 hielo
┃ 💚 verde
┃ 💜 morado
┃ ❤️ rojo
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 📝 *EJEMPLOS* 〕━━╮
┃
┃ ${prefix}ttp2 Hola mundo
┃ ${prefix}ttp2 neon | Hola
┃ ${prefix}ttp2 fuego | Buenas
┃ ${prefix}ttp2 dorado | OWNER
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 😂 *EMOJIS* 〕━━╮
┃
┃ ${prefix}ttp2 😂😂😂
┃ ${prefix}ttp2 🩷🧸
┃ ${prefix}ttp2 neon | Hola 😎
┃ ${prefix}ttp2 fuego | Modo bestia 🔥
┃ ${prefix}ttp2 rosa | Te amo ❤️
┃ ${prefix}ttp2 dorado | OWNER 👑
┃ ${prefix}ttp2 🇺🇾
┃ ${prefix}ttp2 👍🏽
┃ ${prefix}ttp2 👨‍👩‍👧‍👦
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 ⚙️ *INFORMACIÓN* 〕━━╮
┃
┃ 🎲 Sin estilo: aleatorio
┃ 📝 Máximo 150 caracteres
┃ 🎨 10 estilos disponibles
┃ 😂 Emojis a color
┃ 🖼️ Fondo transparente
┃ 🌐 Sin APIs externas
┃ ⏳ Sin cooldown
┃ 💎 Versión 2.1
┃
╰━━〔 *WHATSAPP-BOT* 〕━━╯`
}

// ============================================================
// 📝 SEPARAR TEXTO EN LÍNEAS
// ============================================================

function dividirTexto(ctx, texto, maxWidth, tam) {
    const lineas = []

    const medir = valor => medirTexto(
        ctx,
        valor,
        tam
    )

    for (const parrafo of texto.split('\n')) {

        if (!parrafo.trim()) {
            lineas.push('')
            continue
        }

        const palabras = parrafo
            .trim()
            .split(/\s+/)

        let linea = ''

        for (const palabra of palabras) {

            const prueba = linea
                ? `${linea} ${palabra}`
                : palabra

            if (medir(prueba) <= maxWidth) {
                linea = prueba
                continue
            }

            if (linea) {
                lineas.push(linea)
                linea = ''
            }

            if (medir(palabra) > maxWidth) {

                let fragmento = ''

                // No dividir emojis compuestos.

                for (const letra of caracteres(palabra)) {

                    const siguiente =
                        fragmento + letra

                    if (
                        fragmento &&
                        medir(siguiente) > maxWidth
                    ) {
                        lineas.push(fragmento)
                        fragmento = letra

                    } else {
                        fragmento = siguiente
                    }
                }

                linea = fragmento

            } else {
                linea = palabra
            }
        }

        if (linea) {
            lineas.push(linea)
        }
    }

    return lineas
}

// ============================================================
// 📐 AJUSTAR TAMAÑO AUTOMÁTICAMENTE
// ============================================================

function ajustarTexto(ctx, texto) {
    const maxWidth = 420
    const maxHeight = 420

    const visibles = caracteres(texto)
        .filter(c => c.trim())

    const soloEmojis =
        visibles.length > 0 &&
        visibles.every(esEmoji)

    // Los emojis solos pueden ocupar más espacio.

    const tamInicial = soloEmojis
        ? 340
        : 125

    for (
        let fontSize = tamInicial;
        fontSize >= 12;
        fontSize -= 2
    ) {

        const lineas = dividirTexto(
            ctx,
            texto,
            maxWidth,
            fontSize
        )

        const medidas = lineas.map(
            linea => medirSegmentos(
                ctx,
                linea,
                fontSize
            )
        )

        const alturaMaxima = medidas.reduce(
            (max, medida) => Math.max(
                max,
                medida.ascent + medida.descent
            ),
            0
        )

        const lineHeight = Math.max(
            fontSize * 1.18,
            alturaMaxima + fontSize * 0.10
        )

        const altura =
            lineas.length * lineHeight

        const anchoValido = medidas.every(
            medida => medida.ancho <= maxWidth
        )

        if (
            altura <= maxHeight &&
            anchoValido
        ) {
            return {
                fontSize,
                lineHeight,
                lineas,
                medidas
            }
        }
    }

    throw new Error(
        'El texto no entra en el sticker.'
    )
}

// ============================================================
// 🎨 DIBUJAR LÍNEA CON DEGRADADO Y EMOJIS
// ============================================================

function dibujarLinea(
    ctx,
    medida,
    centerX,
    y,
    fontSize,
    config
) {

    const {
        segmentos,
        ancho,
        ascent,
        descent
    } = medida

    if (!segmentos.length) return

    ctx.save()

    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    const borde = Math.max(
        2,
        fontSize * 0.10
    )

    // 🌈 Degradado original.

    const gradient = ctx.createLinearGradient(
        centerX,
        y - ascent,
        centerX,
        y + Math.max(descent, 1)
    )

    config.colores.forEach((color, index) => {
        gradient.addColorStop(
            index / (config.colores.length - 1),
            color
        )
    })

    let x = centerX - ancho / 2

    for (const segmento of segmentos) {

        if (segmento.emoji) {

            // 😂 Los emojis mantienen sus colores.
            // No reciben degradados ni contornos.

            ctx.font = fuenteEmoji(fontSize)

            ctx.shadowColor = 'transparent'
            ctx.shadowBlur = 0
            ctx.shadowOffsetX = 0
            ctx.shadowOffsetY = 0

            ctx.fillStyle = '#FFFFFF'

            ctx.fillText(
                segmento.texto,
                x,
                y
            )

        } else {

            // 🔠 Texto con los efectos originales.

            ctx.font = fuenteTexto(fontSize)

            ctx.shadowColor = config.sombra
            ctx.shadowBlur = config.brillo

            ctx.shadowOffsetX = 0
            ctx.shadowOffsetY = 2

            ctx.strokeStyle = config.borde
            ctx.lineWidth = borde

            ctx.strokeText(
                segmento.texto,
                x,
                y
            )

            ctx.shadowBlur = 0
            ctx.shadowOffsetY = 0

            ctx.fillStyle = gradient

            ctx.fillText(
                segmento.texto,
                x,
                y
            )
        }

        x += segmento.ancho
    }

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR STICKER LOCALMENTE
// ============================================================

async function generarSticker(texto, estilo) {

    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    // 🖼️ Fondo completamente transparente.

    ctx.clearRect(
        0,
        0,
        CONFIG.size,
        CONFIG.size
    )

    const config = ESTILOS[estilo]

    const {
        fontSize,
        lineHeight,
        lineas,
        medidas
    } = ajustarTexto(ctx, texto)

    const centerX = CONFIG.size / 2

    const alturaTotal =
        lineas.length * lineHeight

    const startY =
        (CONFIG.size - alturaTotal) / 2

    for (let i = 0; i < lineas.length; i++) {

        if (!lineas[i]) continue

        const medida = medidas[i]

        const y =
            startY +
            i * lineHeight +
            (
                lineHeight +
                medida.ascent -
                medida.descent
            ) / 2

        dibujarLinea(
            ctx,
            medida,
            centerX,
            y,
            fontSize,
            config
        )
    }

    const png = canvas.toBuffer('image/png')

    // ========================================================
    // 🗜️ CONVERTIR A WEBP OPTIMIZADO
    // ========================================================

    for (const quality of [
        95,
        85,
        75,
        60,
        45,
        30,
        20,
        10
    ]) {

        const webp = await sharp(png)
            .webp({
                quality,
                alphaQuality: 85,
                effort: 4
            })
            .toBuffer()

        if (webp.length <= CONFIG.maxSticker) {
            return webp
        }
    }

    throw new Error(
        'El sticker supera el tamaño permitido.'
    )
}

// ============================================================
// 🛡️ PROTECCIÓN CONTRA ERRORES 429
// ============================================================

function esRateLimit(error) {

    return [
        error?.message,
        error?.data,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode
    ].some(valor =>
        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor))
    )
}

function conexionCerrada(error) {

    return (
        Number(error?.output?.statusCode) === 428 ||
        Number(error?.statusCode) === 428 ||
        Number(error?.data) === 428 ||
        /connection closed/i.test(
            String(error?.message || '')
        )
    )
}

function pausado() {
    return Date.now() < pausaHasta
}

function activarPausa() {

    if (pausado()) return

    pausaHasta =
        Date.now() + CONFIG.pausa429

    console.warn(
        '[TTP2] Operaciones pausadas por 429 durante 15 minutos.'
    )
}

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    if (pausado()) return

    try {

        await conn.sendMessage(m.chat, {
            react: {
                text: emoji,
                key: m.key
            }
        })

    } catch (error) {

        if (esRateLimit(error)) {
            activarPausa()
        }
    }
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text = '',
    usedPrefix = '.'
}) => {

    // 🔇 Sin mensajes privados.

    if (!m.isGroup) return

    // 🛡️ Evitar operaciones durante una restricción.

    if (pausado()) return

    const entrada = String(text).trim()

    // ========================================================
    // 📋 MOSTRAR MENÚ
    // ========================================================

    if (
        !entrada ||
        /^(menu|menú|estilos|ayuda)$/i.test(entrada)
    ) {

        try {

            return await conn.sendMessage(
                m.chat,
                {
                    text: menu(usedPrefix)
                },
                {
                    quoted: m
                }
            )

        } catch (error) {

            if (esRateLimit(error)) {
                activarPausa()
            }

            return
        }
    }

    // ========================================================
    // 🎨 SELECCIONAR ESTILO
    // ========================================================

    let estilo = estiloAleatorio()
    let contenido = entrada

    if (entrada.includes('|')) {

        const posicion = entrada.indexOf('|')

        const seleccionado = entrada
            .slice(0, posicion)
            .trim()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()

        if (
            !Object.hasOwn(ESTILOS, seleccionado) &&
            seleccionado !== 'random' &&
            seleccionado !== 'aleatorio'
        ) {

            try {

                return await m.reply(
                    `❌ Estilo inválido.\n` +
                    `📋 Usá ${usedPrefix}ttp2 para ver los estilos.`
                )

            } catch (error) {

                if (esRateLimit(error)) {
                    activarPausa()
                }

                return
            }
        }

        if (Object.hasOwn(ESTILOS, seleccionado)) {
            estilo = seleccionado
        }

        contenido = entrada
            .slice(posicion + 1)
            .trim()
    }

    // ========================================================
    // 📝 VALIDAR TEXTO Y EMOJIS
    // ========================================================

    if (!contenido) {

        try {

            return await m.reply(
                '❌ Escribí el texto o los emojis del sticker.'
            )

        } catch (error) {

            if (esRateLimit(error)) {
                activarPausa()
            }

            return
        }
    }

    if (
        contenido.length > 4096 ||
        caracteres(contenido).length > CONFIG.maxTexto
    ) {

        try {

            return await m.reply(
                `❌ Máximo ${CONFIG.maxTexto} caracteres.`
            )

        } catch (error) {

            if (esRateLimit(error)) {
                activarPausa()
            }

            return
        }
    }

    // ========================================================
    // 🛡️ EVITAR SOBRECARGA
    // ========================================================

    const sender =
        m.sender ||
        m.key?.participant

    if (!sender) return

    if (processing.has(sender)) return

    if (
        processing.size >= CONFIG.maxConcurrent
    ) {
        return reaccionar(conn, m, '⏳')
    }

    processing.add(sender)

    const inicio = Date.now()

    try {

        await reaccionar(conn, m, '🎨')

        if (pausado()) return

        // ====================================================
        // 🖼️ GENERAR STICKER
        // ====================================================

        const sticker = await generarSticker(
            contenido,
            estilo
        )

        if (pausado()) return

        // ====================================================
        // 📤 ENVIAR STICKER
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                sticker
            },
            {
                quoted: m
            }
        )

        await reaccionar(conn, m, '✅')

        console.log(
            `[TTP2] Estilo: ${estilo} | ` +
            `Emojis: ${contieneEmoji(contenido) ? 'Sí' : 'No'} | ` +
            `Tamaño: ${(sticker.length / 1024).toFixed(1)} KB | ` +
            `Tiempo: ${Date.now() - inicio}ms`
        )

    } catch (error) {

        console.error(
            '[TTP2] ERROR:',
            error.message || error
        )

        // No realizar más envíos ante errores 429.

        if (esRateLimit(error)) {
            activarPausa()
            return
        }

        if (conexionCerrada(error)) {
            return
        }

        await reaccionar(conn, m, '❌')

        if (pausado()) return

        try {

            if (
                error.message ===
                'El texto no entra en el sticker.'
            ) {
                return await m.reply(
                    '❌ El texto es demasiado largo.'
                )
            }

            if (
                error.message ===
                'El sticker supera el tamaño permitido.'
            ) {
                return await m.reply(
                    '❌ El sticker es demasiado pesado.'
                )
            }

            await m.reply(
                '⚠️ No pude generar el sticker.'
            )

        } catch (sendError) {

            if (esRateLimit(sendError)) {
                activarPausa()
            }
        }

    } finally {

        processing.delete(sender)
    }
}

// ============================================================
// ⚙️ REGISTRO DE COMANDOS
// ============================================================

handler.help = [
    'ttp2 <texto>',
    'ttp2 <emoji>',
    'ttp2 <estilo> | <texto>',
    'ttp2 menu'
]

handler.tags = ['sticker']

handler.command = /^(ttp2|textsticker2)$/i

handler.group = true

export default handler
