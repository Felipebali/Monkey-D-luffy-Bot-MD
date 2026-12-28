// 📂 plugins/ttp.js
// ============================================================
// 🤖 WHATSAPP-BOT — TTP V2.6 LOCAL FONTS EDITION
// ============================================================
// ✅ 12 estilos personalizados
// ✅ Emojis a color con fuente compatible
// ✅ Emojis compuestos y banderas
// ✅ Texto combinado con emojis
// ✅ Estilo blanco borroso
// ✅ Stickers de 512 × 512
// ✅ Generación local
// ✅ Sin APIs externas
// ✅ Sin cooldown
// ✅ Sin privados
// ✅ Compatible con Node.js 24
// ============================================================

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    size: 512,
    maxTexto: 150,
    maxConcurrent: 3,
    maxSticker: 100 * 1024,

    bajaResolucion: 96,
    bajaCalidadJPEG: 32,
    bajaDesenfoque: 1.2
}

// Mantener las operaciones activas durante las recargas del plugin.
const PROCESS_KEY = Symbol.for('whatsapp-bot.ttp.processing')
const processing = globalThis[PROCESS_KEY] || (globalThis[PROCESS_KEY] = new Set())

// ============================================================
// 🔤 FUENTE PRINCIPAL
// ============================================================

// Las fuentes se cargan desde el repositorio, no desde node_modules.
// Anclar al directorio del plugin y permitir el directorio habitual del bot.
const ROOT_FONTS = fileURLToPath(new URL('../fonts/', import.meta.url))
const LOCAL_FONT_CACHE_KEY = Symbol.for('whatsapp-bot.fonts.local.v1')
const localFontCache = globalThis[LOCAL_FONT_CACHE_KEY] ||
    (globalThis[LOCAL_FONT_CACHE_KEY] = new Map())
const fontDirs = [...new Set([ROOT_FONTS, resolve(process.cwd(), 'fonts')])]

const textCandidates = [
    ['Roboto-Black.ttf', 900],
    ['Roboto_900Black.ttf', 900],
    ['roboto-latin-900-normal.woff2', 900],
    ['roboto-latin-900-normal.woff', 900],
    ['Roboto-Bold.ttf', 700],
    ['Roboto_700Bold.ttf', 700],
    ['roboto-latin-700-normal.woff2', 700],
    ['Roboto-Regular.ttf', 400],
    ['Roboto_400Regular.ttf', 400],
    ['roboto-latin-400-normal.woff2', 400]
]
function cargarFuenteLocal(ruta, alias) {
    try {
        if (!existsSync(ruta)) return false
        const clave = ruta + '|' + alias
        if (localFontCache.get(clave) && (typeof GlobalFonts.has !== 'function' || GlobalFonts.has(alias))) return true
        if (GlobalFonts.registerFromPath(ruta, alias)) {
            localFontCache.set(clave, true)
            return true
        }
    } catch {}
    return false
}

let FONT = 'sans-serif'
let FONT_WEIGHT = 900
buscarTexto: for (const [archivo, peso] of textCandidates) {
    for (const dir of fontDirs) {
        const alias = 'WBLocalRoboto' + peso
        if (cargarFuenteLocal(resolve(dir, archivo), alias)) {
            FONT = alias
            FONT_WEIGHT = peso
            console.log('[TTP] Fuente local:', archivo)
            break buscarTexto
        }
    }
}
if (FONT === 'sans-serif') console.warn('[TTP] Sin Roboto local; se utilizará la fuente del sistema.')

let EMOJI_FONT = 'Noto Color Emoji'
const emojisLocales = [
    'NotoColorEmoji9.ttf',
    'notocoloremoji9.ttf',
    'NotoColorEmoji.ttf',
    'notocoloremoji.ttf'
]
const rutasEmoji = [
    ...fontDirs.flatMap(dir => emojisLocales.map(f => resolve(dir,f))),
    ...emojisLocales.map(f => resolve(process.cwd(),f)),
    ...['assets/fonts', 'media/fonts', 'src/fonts'].flatMap(dir =>
        emojisLocales.map(f => resolve(process.cwd(),dir,f))),
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
    '/usr/share/fonts/noto/NotoColorEmoji.ttf',
    '/usr/local/share/fonts/NotoColorEmoji.ttf',
    'C:/Windows/Fonts/seguiemj.ttf'
]
let emojiCargado = false
for (const ruta of [...new Set(rutasEmoji)]) {
    if (cargarFuenteLocal(ruta, 'WBLocalEmoji')) {
        EMOJI_FONT = 'WBLocalEmoji'
        emojiCargado = true
        console.log('[TTP] Fuente emoji cargada:', ruta.split(/[\\/]/).pop())
        break
    }
}
if (!emojiCargado) console.warn('[TTP] Sin fuente emoji local; se utilizarán las del sistema.')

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
// 🔤 SISTEMA DE FUENTES
// ============================================================

function fuenteTexto(tam, fuente, peso = FONT_WEIGHT) {
    return `${peso} ${tam}px ${fuente}`
}

function fuenteEmoji(tam) {
    return `400 ${tam}px "${EMOJI_FONT}", "Noto Color Emoji", "Segoe UI Emoji", "Apple Color Emoji", sans-serif`
}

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
// 📏 MEDIR TEXTO CON EMOJIS
// ============================================================

function medirTexto(ctx, texto, tam, fuente, peso = FONT_WEIGHT) {
    ctx.save()

    let ancho = 0

    for (const segmento of dividirSegmentos(texto)) {
        ctx.font = segmento.emoji
            ? fuenteEmoji(tam)
            : fuenteTexto(tam, fuente, peso)

        ancho += ctx.measureText(
            segmento.texto
        ).width
    }

    ctx.restore()

    return ancho
}

// ============================================================
// 🎨 DIBUJAR TEXTO Y EMOJIS
// ============================================================

function dibujarTexto(
    ctx,
    texto,
    x,
    y,
    tam,
    fuente,
    opciones = {}
) {
    const {
        peso = FONT_WEIGHT,
        alineacion = 'center',
        contorno = false
    } = opciones

    ctx.save()

    const ancho = medirTexto(
        ctx,
        texto,
        tam,
        fuente,
        peso
    )

    let posicionX = x

    if (alineacion === 'center') {
        posicionX -= ancho / 2
    }

    if (alineacion === 'right') {
        posicionX -= ancho
    }

    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'

    for (const segmento of dividirSegmentos(texto)) {
        ctx.font = segmento.emoji
            ? fuenteEmoji(tam)
            : fuenteTexto(tam, fuente, peso)

        const anchoSegmento =
            ctx.measureText(segmento.texto).width

        // El contorno se aplica solamente al texto.
        // Los emojis conservan sus colores.

        if (contorno && !segmento.emoji) {
            ctx.strokeText(
                segmento.texto,
                posicionX,
                y
            )
        }

        ctx.fillText(
            segmento.texto,
            posicionX,
            y
        )

        posicionX += anchoSegmento
    }

    ctx.restore()
}

// ============================================================
// 🎨 12 ESTILOS PERSONALIZADOS
// ============================================================

const ESTILOS = {

    clasico: {
        fondo: '#FFFFFF',
        texto: '#000000',
        simple: true
    },

    baja: {
        fondo: '#FFFFFF',
        texto: '#000000',
        baja: true
    },

    oscuro: {
        fondo: '#111111',
        texto: '#FFFFFF',
        borde: '#FFFFFF',
        detalle: '#777777',
        etiqueta: 'MESSAGE',
        radio: 30
    },

    alerta: {
        fondo: '#F9D923',
        texto: '#171717',
        borde: '#171717',
        detalle: '#171717',
        etiqueta: 'ATENCIÓN',
        radio: 15
    },

    meme: {
        fondo: '#FFFFFF',
        texto: '#111111',
        borde: '#111111',
        detalle: '#CCCCCC',
        etiqueta: 'MEME',
        radio: 20
    },

    error: {
        fondo: '#A51D2D',
        texto: '#FFFFFF',
        borde: '#FF8290',
        detalle: '#FFB0B8',
        etiqueta: 'SYSTEM ERROR',
        radio: 25
    },

    terminal: {
        fondo: '#101810',
        texto: '#49ED73',
        borde: '#49ED73',
        detalle: '#267B3D',
        etiqueta: 'TERMINAL',
        radio: 12
    },

    amor: {
        fondo: '#F8C6DA',
        texto: '#8E204B',
        borde: '#E478A3',
        detalle: '#E478A3',
        etiqueta: 'LOVE',
        radio: 45
    },

    premium: {
        fondo: '#191919',
        texto: '#E9C66B',
        borde: '#E9C66B',
        detalle: '#9A7731',
        etiqueta: 'PREMIUM',
        radio: 30
    },

    comic: {
        fondo: '#FFDC55',
        texto: '#222222',
        borde: '#222222',
        detalle: '#E5A728',
        etiqueta: 'COMIC',
        radio: 18
    },

    hielo: {
        fondo: '#D8F2FF',
        texto: '#164C82',
        borde: '#68ADD8',
        detalle: '#8CC9EB',
        etiqueta: 'ICE MODE',
        radio: 35
    },

    whatsapp: {
        fondo: '#D9FDD3',
        texto: '#174C37',
        borde: '#91CBB1',
        detalle: '#5A9C7D',
        etiqueta: 'CHAT',
        radio: 35
    }
}

// ============================================================
// 📚 MENÚ TTP
// ============================================================

const MENU = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃   ✦ 𝑻𝑻𝑷 𝑪𝑨𝑹𝑫 𝑺𝒀𝑺𝑻𝑬𝑴 ✦
╰━━━━━━━━━━━━━━━━━━━━━━╯

        ✧ 𝑬𝑴𝑶𝑱𝑰 𝑬𝑫𝑰𝑻𝑰𝑶𝑵 ✧

╭━━━〔 🎨 *ESTILOS* 〕━━━╮
┃
┃ ⚪ Clásico — Blanco y negro
┃ 📉 Baja — Blanco borroso
┃ ⚫ Oscuro — Tarjeta negra
┃ ⚠️ Alerta
┃ 😂 Meme
┃ ❌ Error
┃ 💻 Terminal
┃ 💗 Amor
┃ 👑 Premium
┃ 💥 Comic
┃ ❄️ Hielo
┃ 💬 WhatsApp
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 ⚪ *CLÁSICO* 〕━━━╮
┃
┃ 🤍 Fondo blanco sólido.
┃ 🖤 Letras negras.
┃ ✨ Buena calidad.
┃ 😂 Compatible con emojis.
┃ 🚫 Sin bordes ni firmas.
┃
┃ .ttp Hola mundo
┃ .ttp clasico | Hola
┃ .ttp blanco | Hola
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 📉 *BAJA CALIDAD* 〕━━━╮
┃
┃ 🤍 Fondo blanco.
┃ 🖤 Letras negras normales.
┃ 📝 Texto justificado.
┃ 📉 Resolución reducida.
┃ 🌫️ Efecto borroso.
┃ 🚫 Sin bordes ni firmas.
┃
┃ .ttp baja | Buenas noches
┃ .ttp borroso | Hola
┃ .ttp low | Holaaa
┃ .ttp bajacalidad | Buenas
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 😂 *EMOJIS* 〕━━━╮
┃
┃ .ttp 😂😂😂
┃ .ttp 🩷🧸
┃ .ttp Te quiero ❤️
┃ .ttp 🇺🇾 Uruguay
┃ .ttp amor | Te amo 🥺
┃ .ttp baja | JAJAJA 🤣
┃ .ttp premium | El jefe 👑
┃ .ttp meme | 💀💀💀
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 📝 *EJEMPLOS* 〕━━━╮
┃
┃ .ttp oscuro | Hola
┃ .ttp meme | JAJAJA
┃ .ttp alerta | No atomices
┃ .ttp terminal | Bot online
┃ .ttp amor | Te quiero
┃ .ttp premium | Modo ultra
┃ .ttp error | Error 404
┃ .ttp comic | BOOM
┃ .ttp hielo | Congelado
┃ .ttp whatsapp | Holaaa
┃ .ttp random | Buenas
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━〔 ⚙️ *INFORMACIÓN* 〕━━━╮
┃
┃ 📝 Máximo: 150 caracteres
┃ 🎨 12 estilos diferentes
┃ 😂 Soporte para emojis
┃ 🎲 Estilo aleatorio
┃ 🌐 Sin APIs externas
┃ ⏳ Sin cooldown
┃ ⚡ Generación local
┃ 💎 Versión: 2.4
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 🐾 *WHATSAPP-BOT ONLINE*
┃ ⚡ *𝑼𝑳𝑻𝑹𝑨 𝑴𝑶𝑫𝑬*
┃ 🟢 *𝟐𝟒/𝟕 𝑨𝑪𝑻𝑰𝑽𝑶*
╰━━━━━━━━━━━━━━━━━━━━━━╯
`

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
    } catch {}
}

// ============================================================
// 🎲 ESTILO ALEATORIO
// ============================================================

function estiloAleatorio() {
    const nombres = Object.keys(ESTILOS)

    return nombres[
        Math.floor(Math.random() * nombres.length)
    ]
}

// ============================================================
// 📝 PROCESAR COMANDO
// ============================================================

function obtenerOpciones(input) {
    let texto = input.trim()
    let estilo = 'clasico'

    const separador = texto.indexOf('|')

    if (separador !== -1) {
        let opcion = texto
            .slice(0, separador)
            .trim()
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')

        if (opcion === 'blanco') {
            opcion = 'clasico'
        }

        if ([
            'borroso',
            'low',
            'bajacalidad',
            'baja calidad'
        ].includes(opcion)) {
            opcion = 'baja'
        }

        if (opcion === 'random') {
            estilo = estiloAleatorio()

            texto = texto
                .slice(separador + 1)
                .trim()

        } else if (
            Object.prototype.hasOwnProperty.call(
                ESTILOS,
                opcion
            )
        ) {
            estilo = opcion

            texto = texto
                .slice(separador + 1)
                .trim()
        }
    }

    return { texto, estilo }
}

// ============================================================
// 📐 RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, width, height, radius) {
    radius = Math.min(radius, width / 2, height / 2)

    ctx.beginPath()

    ctx.moveTo(x + radius, y)
    ctx.lineTo(x + width - radius, y)

    ctx.quadraticCurveTo(
        x + width, y,
        x + width, y + radius
    )

    ctx.lineTo(x + width, y + height - radius)

    ctx.quadraticCurveTo(
        x + width, y + height,
        x + width - radius, y + height
    )

    ctx.lineTo(x + radius, y + height)

    ctx.quadraticCurveTo(
        x, y + height,
        x, y + height - radius
    )

    ctx.lineTo(x, y + radius)

    ctx.quadraticCurveTo(
        x, y,
        x + radius, y
    )

    ctx.closePath()
}

// ============================================================
// 📝 DIVIDIR TEXTO SIN ROMPER EMOJIS
// ============================================================

function dividirTexto(
    ctx,
    texto,
    maxWidth,
    tam,
    fuente,
    peso = FONT_WEIGHT
) {
    const lineas = []

    const medir = valor => medirTexto(
        ctx,
        valor,
        tam,
        fuente,
        peso
    )

    for (const parrafo of texto.split('\n')) {
        if (!parrafo.trim()) {
            lineas.push('')
            continue
        }

        const palabras = parrafo.trim().split(/\s+/)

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

            if (medir(palabra) <= maxWidth) {
                linea = palabra
                continue
            }

            // Cada emoji compuesto se conserva completo.

            for (const letra of caracteres(palabra)) {
                const nuevaLinea = linea + letra

                if (medir(nuevaLinea) > maxWidth) {
                    if (linea) {
                        lineas.push(linea)
                    }

                    linea = letra

                } else {
                    linea = nuevaLinea
                }
            }
        }

        if (linea) {
            lineas.push(linea)
        }
    }

    return lineas
}

// ============================================================
// 📏 AJUSTAR TAMAÑO AUTOMÁTICAMENTE
// ============================================================

function ajustarTexto(ctx, texto, estilo) {
    const maxWidth = estilo === 'clasico'
        ? 436
        : 386

    const maxHeight = estilo === 'clasico'
        ? 426
        : 285

    const soloEmojis = caracteres(texto)
        .filter(c => c.trim())
        .every(esEmoji)

    let fontSize = soloEmojis
        ? 320
        : 112

    let lineas = []
    let lineHeight = 0

    const fuente = estilo === 'terminal'
        ? 'monospace'
        : FONT === 'sans-serif'
            ? 'sans-serif'
            : `"${FONT}"`

    while (fontSize >= 12) {
        lineas = dividirTexto(
            ctx,
            texto,
            maxWidth,
            fontSize,
            fuente
        )

        lineHeight = fontSize * 1.15

        const altura =
            lineas.length * lineHeight

        const anchoValido = lineas.every(
            linea => medirTexto(
                ctx,
                linea,
                fontSize,
                fuente
            ) <= maxWidth
        )

        if (altura <= maxHeight && anchoValido) {
            return {
                fontSize,
                lineas,
                lineHeight,
                fuente
            }
        }

        fontSize -= 2
    }

    throw new Error('TEXT_TOO_LONG')
}

// ============================================================
// 📉 ESTILO DE BAJA CALIDAD
// ============================================================

function generarBaja(texto) {
    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    const margen = 30
    const ancho = CONFIG.size - margen * 2
    const alto = CONFIG.size - margen * 2

    ctx.fillStyle = '#FFFFFF'

    ctx.fillRect(
        0,
        0,
        CONFIG.size,
        CONFIG.size
    )

    ctx.fillStyle = '#000000'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'

    let lineas
    let interlineado
    let tam = 120

    const fuente = 'sans-serif'

    for (; tam >= 12; tam -= 2) {
        interlineado = tam * 1.15

        lineas = texto.split('\n').flatMap(parrafo => {
            const partes = dividirTexto(
                ctx,
                parrafo.trim(),
                ancho,
                tam,
                fuente,
                400
            )

            return partes.map((linea, i) => ({
                linea,
                justificar: i < partes.length - 1
            }))
        })

        const alturaValida =
            lineas.length * interlineado <= alto

        const anchoValido = lineas.every(
            ({ linea }) => medirTexto(
                ctx,
                linea,
                tam,
                fuente,
                400
            ) <= ancho
        )

        if (alturaValida && anchoValido) {
            break
        }
    }

    if (tam < 12 || !lineas.length) {
        throw new Error('TEXT_TOO_LONG')
    }

    const inicioY =
        (CONFIG.size - lineas.length * interlineado) / 2 +
        interlineado / 2

    lineas.forEach(({ linea, justificar }, i) => {
        const y = inicioY + i * interlineado

        const palabras = linea
            .trim()
            .split(/\s+/)

        if (!justificar || palabras.length < 2) {
            dibujarTexto(
                ctx,
                linea,
                margen,
                y,
                tam,
                fuente,
                {
                    peso: 400,
                    alineacion: 'left'
                }
            )

            return
        }

        const anchos = palabras.map(
            palabra => medirTexto(
                ctx,
                palabra,
                tam,
                fuente,
                400
            )
        )

        const anchoTexto = anchos.reduce(
            (a, b) => a + b,
            0
        )

        const espacio =
            (ancho - anchoTexto) /
            (palabras.length - 1)

        let x = margen

        palabras.forEach((palabra, j) => {
            dibujarTexto(
                ctx,
                palabra,
                x,
                y,
                tam,
                fuente,
                {
                    peso: 400,
                    alineacion: 'left'
                }
            )

            x += anchos[j] + espacio
        })
    })

    return canvas.toBuffer('image/png')
}

// ============================================================
// 🎨 DECORACIONES ORIGINALES
// ============================================================

function decorar(ctx, nombre, estilo) {
    ctx.save()

    // ⚠️ ALERTA

    if (nombre === 'alerta') {
        ctx.save()

        ctx.beginPath()
        ctx.rect(35, 36, 442, 22)
        ctx.rect(35, 454, 442, 22)
        ctx.clip()

        ctx.fillStyle = '#171717'

        for (let x = 0; x < 560; x += 40) {
            ctx.beginPath()
            ctx.moveTo(x, 20)
            ctx.lineTo(x + 20, 20)
            ctx.lineTo(x - 10, 80)
            ctx.lineTo(x - 30, 80)
            ctx.closePath()
            ctx.fill()

            ctx.beginPath()
            ctx.moveTo(x, 440)
            ctx.lineTo(x + 20, 440)
            ctx.lineTo(x - 10, 500)
            ctx.lineTo(x - 30, 500)
            ctx.closePath()
            ctx.fill()
        }

        ctx.restore()
    }

    // 💻 TERMINAL

    if (nombre === 'terminal') {
        const colores = [
            '#FF5F57',
            '#FFBD2E',
            '#28C840'
        ]

        colores.forEach((color, i) => {
            ctx.fillStyle = color
            ctx.beginPath()

            ctx.arc(
                55 + i * 22,
                57,
                7,
                0,
                Math.PI * 2
            )

            ctx.fill()
        })

        ctx.strokeStyle = estilo.detalle
        ctx.lineWidth = 2

        ctx.beginPath()
        ctx.moveTo(40, 78)
        ctx.lineTo(472, 78)
        ctx.stroke()
    }

    // 💗 AMOR

    if (nombre === 'amor') {
        ctx.fillStyle = estilo.detalle
        ctx.font = '38px sans-serif'
        ctx.textAlign = 'center'

        ctx.fillText('♥', 65, 83)
        ctx.fillText('♥', 447, 83)
        ctx.fillText('♥', 65, 453)
        ctx.fillText('♥', 447, 453)
    }

    // 👑 PREMIUM

    if (nombre === 'premium') {
        ctx.strokeStyle = estilo.detalle
        ctx.lineWidth = 2

        rectangulo(ctx, 39, 39, 434, 434, 22)

        ctx.stroke()

        ctx.fillStyle = estilo.borde

        for (const [x, y] of [
            [52, 52],
            [460, 52],
            [52, 460],
            [460, 460]
        ]) {
            ctx.beginPath()
            ctx.moveTo(x, y - 8)
            ctx.lineTo(x + 8, y)
            ctx.lineTo(x, y + 8)
            ctx.lineTo(x - 8, y)
            ctx.closePath()
            ctx.fill()
        }
    }

    // 💥 COMIC

    if (nombre === 'comic') {
        ctx.fillStyle = estilo.detalle

        for (let x = 45; x <= 465; x += 18) {
            for (let y = 45; y <= 465; y += 18) {
                if (
                    x < 80 ||
                    x > 432 ||
                    y < 80 ||
                    y > 432
                ) {
                    ctx.beginPath()

                    ctx.arc(
                        x,
                        y,
                        3,
                        0,
                        Math.PI * 2
                    )

                    ctx.fill()
                }
            }
        }
    }

    // ❄️ HIELO

    if (nombre === 'hielo') {
        ctx.strokeStyle = estilo.detalle
        ctx.lineWidth = 3

        for (const [x, y] of [
            [65, 65],
            [447, 65],
            [65, 447],
            [447, 447]
        ]) {
            for (let i = 0; i < 6; i++) {
                const angulo = i * Math.PI / 3

                ctx.beginPath()
                ctx.moveTo(x, y)

                ctx.lineTo(
                    x + Math.cos(angulo) * 17,
                    y + Math.sin(angulo) * 17
                )

                ctx.stroke()
            }
        }
    }

    // 💬 WHATSAPP

    if (nombre === 'whatsapp') {
        ctx.strokeStyle = '#34A7DB'
        ctx.lineWidth = 5
        ctx.lineCap = 'round'

        for (let i = 0; i < 2; i++) {
            const x = 420 + i * 13

            ctx.beginPath()
            ctx.moveTo(x - 8, 439)
            ctx.lineTo(x, 447)
            ctx.lineTo(x + 17, 428)
            ctx.stroke()
        }
    }

    ctx.restore()
}

// ============================================================
// 🖼️ GENERAR TARJETA O STICKER
// ============================================================

function generarTarjeta(texto, nombre) {
    if (nombre === 'baja') {
        return generarBaja(texto)
    }

    const estilo = ESTILOS[nombre]

    const canvas = createCanvas(
        CONFIG.size,
        CONFIG.size
    )

    const ctx = canvas.getContext('2d')

    ctx.clearRect(
        0,
        0,
        CONFIG.size,
        CONFIG.size
    )

    // ⚪ CLÁSICO NORMAL

    if (estilo.simple) {
        ctx.fillStyle = '#FFFFFF'

        ctx.fillRect(
            0,
            0,
            CONFIG.size,
            CONFIG.size
        )

        const ajuste = ajustarTexto(
            ctx,
            texto,
            nombre
        )

        ctx.fillStyle = '#000000'

        const inicioY =
            CONFIG.size / 2 -
            (ajuste.lineas.length - 1) *
            ajuste.lineHeight / 2

        for (let i = 0; i < ajuste.lineas.length; i++) {
            dibujarTexto(
                ctx,
                ajuste.lineas[i],
                CONFIG.size / 2,
                inicioY + i * ajuste.lineHeight,
                ajuste.fontSize,
                ajuste.fuente
            )
        }

        return canvas.toBuffer('image/png')
    }

    // 🌑 SOMBRA

    ctx.save()

    ctx.shadowColor = 'rgba(0,0,0,0.45)'
    ctx.shadowBlur = 14
    ctx.shadowOffsetY = 8

    ctx.fillStyle = estilo.fondo

    rectangulo(
        ctx,
        24, 24,
        464, 464,
        estilo.radio
    )

    ctx.fill()
    ctx.restore()

    // 🎨 FONDO

    ctx.fillStyle = estilo.fondo

    rectangulo(
        ctx,
        24, 24,
        464, 464,
        estilo.radio
    )

    ctx.fill()

    // 📐 BORDE

    ctx.strokeStyle = estilo.borde

    ctx.lineWidth =
        nombre === 'comic' ? 9 : 5

    ctx.stroke()

    // ✨ DECORACIONES

    decorar(ctx, nombre, estilo)

    // 🏷️ ETIQUETA SUPERIOR

    ctx.font = `${FONT_WEIGHT} 17px ${FONT === "sans-serif" ? FONT : `"${FONT}"`}`

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = estilo.texto

    ctx.fillText(
        estilo.etiqueta,
        256,
        nombre === 'alerta' ? 90 : 75
    )

    // ➖ LÍNEA DECORATIVA

    ctx.strokeStyle = estilo.detalle
    ctx.lineWidth = 2

    ctx.beginPath()
    ctx.moveTo(100, 110)
    ctx.lineTo(412, 110)
    ctx.stroke()

    // 📝 TEXTO PRINCIPAL Y EMOJIS

    const ajuste = ajustarTexto(
        ctx,
        texto,
        nombre
    )

    ctx.fillStyle = estilo.texto

    const altura =
        ajuste.lineas.length *
        ajuste.lineHeight

    const inicioY =
        256 -
        altura / 2 +
        ajuste.lineHeight / 2

    for (let i = 0; i < ajuste.lineas.length; i++) {
        const linea = ajuste.lineas[i]

        const y =
            inicioY + i * ajuste.lineHeight

        if (nombre === 'comic') {
            ctx.strokeStyle = '#FFFFFF'

            ctx.lineWidth = Math.max(
                2,
                ajuste.fontSize * 0.06
            )

            ctx.lineJoin = 'round'
        }

        dibujarTexto(
            ctx,
            linea,
            256,
            y,
            ajuste.fontSize,
            ajuste.fuente,
            {
                contorno: nombre === 'comic'
            }
        )
    }

    // 🐾 FIRMA INFERIOR

    ctx.font = `${FONT_WEIGHT} 14px ${FONT === "sans-serif" ? FONT : `"${FONT}"`}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = estilo.texto
    ctx.globalAlpha = 0.65

    ctx.fillText(
        'WHATSAPP-BOT',
        256,
        438
    )

    ctx.globalAlpha = 1

    return canvas.toBuffer('image/png')
}

// ============================================================
// 🏷️ METADATOS EXIF
// ============================================================

function agregarExif(webp, texto = '') {
    const emojis = [...new Set(
        caracteres(texto).filter(esEmoji)
    )].slice(0, 10)

    const metadata = {
        'sticker-pack-id':
            'whatsapp-bot-ttp',

        'sticker-pack-name':
            String(
                global.packname ||
                'WhatsApp-Bot'
            ),

        'sticker-pack-publisher':
            String(
                global.author ||
                'Anónimo🐼'
            ),

        emojis: emojis.length
            ? emojis
            : ['🐾']
    }

    const json = Buffer.from(
        JSON.stringify(metadata),
        'utf8'
    )

    const cabecera = Buffer.from([
        0x49, 0x49, 0x2A, 0x00,
        0x08, 0x00, 0x00, 0x00,
        0x01, 0x00, 0x41, 0x57,
        0x07, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x16, 0x00,
        0x00, 0x00
    ])

    cabecera.writeUInt32LE(
        json.length,
        14
    )

    const exif = Buffer.concat([
        cabecera,
        json
    ])

    if (
        webp.toString('ascii', 0, 4) !== 'RIFF' ||
        webp.toString('ascii', 8, 12) !== 'WEBP'
    ) {
        throw new Error('INVALID_WEBP')
    }

    const chunks = []

    let offset = 12
    let tieneVP8X = false
    let tieneAlpha = false

    while (offset + 8 <= webp.length) {
        const tipo = webp.toString(
            'ascii',
            offset,
            offset + 4
        )

        const longitud =
            webp.readUInt32LE(offset + 4)

        const final =
            offset + 8 + longitud +
            (longitud % 2)

        if (final > webp.length) {
            throw new Error('INVALID_WEBP')
        }

        if (tipo === 'ALPH') {
            tieneAlpha = true
        }

        if (tipo === 'VP8L' && longitud >= 5) {
            tieneAlpha =
                tieneAlpha ||
                Boolean(webp[offset + 12] & 0x10)
        }

        if (tipo !== 'EXIF') {
            const chunk = Buffer.from(
                webp.subarray(offset, final)
            )

            if (tipo === 'VP8X') {
                if (longitud < 10) {
                    throw new Error('INVALID_WEBP')
                }

                chunk[8] |= 0x08

                tieneVP8X = true
            }

            chunks.push(chunk)
        }

        offset = final
    }

    if (!tieneVP8X) {
        const vp8x = Buffer.alloc(18)

        vp8x.write('VP8X', 0)
        vp8x.writeUInt32LE(10, 4)

        vp8x[8] =
            0x08 | (tieneAlpha ? 0x10 : 0)

        vp8x.writeUIntLE(
            CONFIG.size - 1,
            12,
            3
        )

        vp8x.writeUIntLE(
            CONFIG.size - 1,
            15,
            3
        )

        chunks.unshift(vp8x)
    }

    const exifChunk = Buffer.alloc(
        8 + exif.length + exif.length % 2
    )

    exifChunk.write('EXIF', 0)

    exifChunk.writeUInt32LE(
        exif.length,
        4
    )

    exif.copy(exifChunk, 8)

    chunks.push(exifChunk)

    const contenido = Buffer.concat(chunks)

    const riff = Buffer.alloc(12)

    riff.write('RIFF', 0)

    riff.writeUInt32LE(
        contenido.length + 4,
        4
    )

    riff.write('WEBP', 8)

    return Buffer.concat([
        riff,
        contenido
    ])
}

// ============================================================
// 🔄 CONVERTIR A WEBP
// ============================================================

async function generarSticker(png, estilo, texto) {
    // 📉 BAJA CALIDAD INTENCIONAL

    if (estilo === 'baja') {
        const reducido = await sharp(png)
            .flatten({
                background: '#FFFFFF'
            })
            .resize(
                CONFIG.bajaResolucion,
                CONFIG.bajaResolucion
            )
            .jpeg({
                quality: CONFIG.bajaCalidadJPEG
            })
            .toBuffer()

        const ampliado = await sharp(reducido)
            .resize(
                CONFIG.size,
                CONFIG.size,
                {
                    kernel: 'cubic'
                }
            )
            .blur(CONFIG.bajaDesenfoque)
            .png()
            .toBuffer()

        for (const quality of [25, 15, 8]) {
            const webp = await sharp(ampliado)
                .webp({
                    quality,
                    effort: 4
                })
                .toBuffer()

            const sticker = agregarExif(
                webp,
                texto
            )

            if (sticker.length <= CONFIG.maxSticker) {
                return sticker
            }
        }

        throw new Error('STICKER_TOO_LARGE')
    }

    // ✨ CALIDAD NORMAL

    const calidades = [
        95,
        85,
        75,
        60,
        45,
        30
    ]

    for (const quality of calidades) {
        const webp = await sharp(png)
            .resize(
                CONFIG.size,
                CONFIG.size
            )
            .webp({
                quality,
                alphaQuality: 85,
                effort: 4
            })
            .toBuffer()

        const sticker = agregarExif(
            webp,
            texto
        )

        if (sticker.length <= CONFIG.maxSticker) {
            return sticker
        }
    }

    throw new Error('STICKER_TOO_LARGE')
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async function (
    m,
    {
        conn,
        text = '',
        usedPrefix = '.'
    }
) {
    // 🔇 Sin mensajes privados.

    if (!m.isGroup) return

    const consulta = String(text).trim()

    // 📚 MOSTRAR MENÚ

    if (
        !consulta ||
        /^(menu|menú|estilos|ayuda)$/i.test(consulta)
    ) {
        return conn.reply(
            m.chat,
            MENU.trim(),
            m
        )
    }

    const opciones = obtenerOpciones(consulta)

    if (!opciones.texto) {
        return m.reply(
            `❌ Usá: ${usedPrefix}ttp Hola mundo 😂`
        )
    }

    // Contar caracteres visibles sin dividir emojis.

    if (
        caracteres(opciones.texto).length >
        CONFIG.maxTexto ||
        opciones.texto.length > 4096
    ) {
        return m.reply(
            `❌ Máximo ${CONFIG.maxTexto} caracteres.`
        )
    }

    // 🛡️ CONTROL DE SOLICITUDES

    if (
        processing.has(m.sender) ||
        processing.size >= CONFIG.maxConcurrent
    ) {
        return react(conn, m, '⏳')
    }

    processing.add(m.sender)

    try {
        await react(conn, m, '🎨')

        // Generar imagen con texto y emojis.

        const png = generarTarjeta(
            opciones.texto,
            opciones.estilo
        )

        // Convertir imagen a sticker.

        const sticker = await generarSticker(
            png,
            opciones.estilo,
            opciones.texto
        )

        // Enviar sticker al grupo.

        await conn.sendMessage(
            m.chat,
            { sticker },
            { quoted: m }
        )

        await react(conn, m, '✅')

        console.log(
            `[TTP] Estilo: ${opciones.estilo} | ` +
            `Emojis: ${contieneEmoji(opciones.texto) ? 'Sí' : 'No'} | ` +
            `Tamaño: ${sticker.length} bytes`
        )

    } catch (error) {
        console.error(
            '[TTP] ERROR:',
            error.stack || error.message || error
        )

        const status = error.output
            ? error.output.statusCode
            : error.statusCode

        if (
            Number(status) === 428 ||
            /connection closed/i.test(
                String(error.message || '')
            )
        ) {
            return
        }

        // Evitar más envíos durante un error 429.

        if (
            [
                error.data,
                error.statusCode,
                error.output?.statusCode,
                error.message
            ].some(valor =>
                /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
                    .test(String(valor))
            )
        ) {
            return
        }

        await react(conn, m, '❌')

        try {
            if (error.message === 'TEXT_TOO_LONG') {
                return await m.reply(
                    '❌ El texto es demasiado largo.'
                )
            }

            if (error.message === 'STICKER_TOO_LARGE') {
                return await m.reply(
                    '❌ El sticker es demasiado pesado.'
                )
            }

            await m.reply(
                '❌ No pude generar el sticker.'
            )

        } catch (sendError) {
            console.warn(
                '[TTP] Error de respuesta:',
                sendError.message
            )
        }

    } finally {
        processing.delete(m.sender)
    }
}

// ============================================================
// 📌 COMANDOS
// ============================================================

handler.command = /^(ttp|textcard|ttcard)$/i

handler.help = [
    'ttp <texto>',
    'ttp <emoji>',
    'ttp <estilo> | <texto>',
    'ttp menu'
]

handler.tags = ['sticker']
handler.group = true

export default handler
