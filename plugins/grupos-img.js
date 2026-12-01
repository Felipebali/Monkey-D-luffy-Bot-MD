/**
 * 📂 plugins/toimg.js
 *
 * RANDOM IMAGE ULTRA V3
 * Infinite Gallery Edition
 *
 * ✓ Imágenes aleatorias
 * ✓ Múltiples categorías
 * ✓ Conversión de stickers PNG/JPEG
 * ✓ 40 frases aleatorias
 * ✓ Fuentes alternativas
 * ✓ Sin cooldown
 * ✓ Sin archivos temporales
 * ✓ Sin mensajes privados
 * ✓ Sin registros de consola
 * ✓ Disponible para todos
 */

import axios from 'axios'
import sharp from 'sharp'
import { randomInt } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxConcurrent: 5,
    timeout: 12000,
    maxDownload: 8 * 1024 * 1024,
    maxPixels: 16000000,
    maxSize: 1280,
    calidad: 90,
    maxGrupos: 1000,
    mostrarFrases: true,
    permitirMemes: true
}

const activos = new Set()
const ultimasFrases = new Map()
const ultimasCategorias = new Map()
const ultimasImagenes = new Map()

// ============================================================
// CATEGORÍAS
// ============================================================

const CATEGORIAS = {

    gato: {
        nombre: 'GATOS',
        emoji: '🐱',
        alias: ['gato', 'gatos', 'cat', 'cats'],
        tags: ['cat', 'kitten']
    },

    perro: {
        nombre: 'PERROS',
        emoji: '🐶',
        alias: ['perro', 'perros', 'dog', 'dogs'],
        tags: ['dog', 'puppy']
    },

    anime: {
        nombre: 'ANIME',
        emoji: '🌸',
        alias: ['anime', 'manga', 'otaku'],
        tags: []
    },

    paisaje: {
        nombre: 'PAISAJES',
        emoji: '🏞️',
        alias: ['paisaje', 'paisajes', 'landscape'],
        tags: ['landscape', 'scenery']
    },

    espacio: {
        nombre: 'UNIVERSO',
        emoji: '🌌',
        alias: [
            'espacio',
            'universo',
            'galaxia',
            'space',
            'cosmos'
        ],
        tags: ['galaxy', 'space', 'nebula']
    },

    auto: {
        nombre: 'AUTOS',
        emoji: '🏎️',
        alias: [
            'auto',
            'autos',
            'coche',
            'coches',
            'car',
            'cars'
        ],
        tags: ['car', 'sportscar']
    },

    moto: {
        nombre: 'MOTOCICLETAS',
        emoji: '🏍️',
        alias: [
            'moto',
            'motos',
            'motocicleta',
            'motorcycle'
        ],
        tags: ['motorcycle', 'motorbike']
    },

    meme: {
        nombre: 'MEMES',
        emoji: '😂',
        alias: ['meme', 'memes', 'humor'],
        tags: []
    },

    naturaleza: {
        nombre: 'NATURALEZA',
        emoji: '🌿',
        alias: [
            'naturaleza',
            'nature',
            'bosque',
            'forest'
        ],
        tags: ['nature', 'forest', 'waterfall']
    },

    ciudad: {
        nombre: 'CIUDADES',
        emoji: '🌆',
        alias: ['ciudad', 'ciudades', 'city'],
        tags: ['city', 'architecture']
    },

    playa: {
        nombre: 'PLAYAS',
        emoji: '🏖️',
        alias: ['playa', 'playas', 'beach', 'mar'],
        tags: ['beach', 'ocean']
    },

    montaña: {
        nombre: 'MONTAÑAS',
        emoji: '🏔️',
        alias: [
            'montaña',
            'montañas',
            'montana',
            'montanas',
            'mountain'
        ],
        tags: ['mountain', 'alps']
    },

    oscuro: {
        nombre: 'DARK AESTHETIC',
        emoji: '🖤',
        alias: [
            'oscuro',
            'dark',
            'aesthetic',
            'estetica',
            'estética'
        ],
        tags: ['dark', 'night', 'moon']
    },

    flores: {
        nombre: 'FLORES',
        emoji: '🌹',
        alias: ['flor', 'flores', 'rosas', 'flowers'],
        tags: ['flower', 'rose']
    },

    lluvia: {
        nombre: 'DÍAS DE LLUVIA',
        emoji: '🌧️',
        alias: ['lluvia', 'rain', 'tormenta'],
        tags: ['rain', 'rainy']
    },

    atardecer: {
        nombre: 'ATARDECERES',
        emoji: '🌅',
        alias: [
            'atardecer',
            'atardeceres',
            'sunset',
            'amanecer'
        ],
        tags: ['sunset', 'sunrise']
    }
}

// ============================================================
// FRASES GRACIOSAS
// ============================================================

const FRASES_TROLL = [

    'No preguntes de dónde salió, disfrutala.',
    'Una imagen vale más que tus mil excusas.',
    'Contenido premium con presupuesto de Temu.',
    'El algoritmo cocinó y salió esto.',
    'No era lo que esperaba, pero sirve.',
    'Mi inteligencia artificial está de vacaciones.',
    'Imagen aprobada por el sindicato de bots.',
    'No tengo sueldo, pero tengo buenas imágenes.',
    'El servidor sobrevivió para enviarte esto.',
    'Más calidad que tus decisiones amorosas.',
    'Arte contemporáneo, según mi humilde procesador.',
    'La NASA todavía está investigando esta maravilla.',
    'No me agradezcas, agradecele al WiFi.',
    'Esta imagen no paga alquiler.',
    'Hasta mi memoria RAM quedó impresionada.',
    'Te traje una imagen porque plata no tengo.',
    'El presupuesto se fue en esta obra maestra.',
    'Una joyita directamente desde Internet.',
    'El bot trabajó cinco segundos y exige vacaciones.',
    'Cine absoluto, señoras y señores.'
]

// ============================================================
// FRASES SERIAS
// ============================================================

const FRASES_SERIAS = [

    'La belleza también está en los pequeños detalles.',
    'Cada imagen cuenta una historia diferente.',
    'Disfrutá el momento, sin mirar el reloj.',
    'A veces una imagen expresa lo que las palabras no pueden.',
    'La creatividad no tiene fronteras.',
    'Siempre hay algo nuevo por descubrir.',
    'Una pequeña pausa en medio del caos.',
    'La imaginación transforma lo cotidiano.',
    'Los detalles hacen la diferencia.',
    'La perspectiva cambia nuestra manera de ver el mundo.',
    'Encontrá inspiración en lo inesperado.',
    'Cada instante tiene su propia belleza.',
    'El mundo está lleno de lugares por conocer.',
    'La tranquilidad también es una forma de felicidad.',
    'No todo necesita una explicación.',
    'Las mejores historias comienzan con curiosidad.',
    'La belleza depende de cómo decidimos mirar.',
    'Un momento para apreciar lo diferente.',
    'Que nunca se pierdan las ganas de descubrir.',
    'Una imagen, infinitas interpretaciones.'
]

// ============================================================
// UTILIDADES
// ============================================================

function normalizar(texto) {

    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

function aleatorio(lista) {

    if (!lista.length) return null

    return lista[randomInt(lista.length)]
}

function guardarMemoria(mapa, clave, valor) {

    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > CONFIG.maxGrupos) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

// ============================================================
// SELECCIONAR FRASE SIN REPETICIÓN CONSECUTIVA
// ============================================================

function obtenerFrase(chat) {

    const frases = randomInt(100) < 60
        ? FRASES_TROLL
        : FRASES_SERIAS

    const anterior = ultimasFrases.get(chat)

    const disponibles = frases.filter(
        frase => frase !== anterior
    )

    const frase = aleatorio(disponibles)

    guardarMemoria(
        ultimasFrases,
        chat,
        frase
    )

    return frase
}

// ============================================================
// BUSCAR CATEGORÍA
// ============================================================

function buscarCategoria(texto) {

    const consulta = normalizar(texto)

    for (const [clave, categoria] of Object.entries(
        CATEGORIAS
    )) {

        if (normalizar(clave) === consulta) {
            return clave
        }

        if (
            categoria.alias.some(
                alias => normalizar(alias) === consulta
            )
        ) {

            return clave
        }
    }

    return null
}

// ============================================================
// CATEGORÍA SORPRESA
// ============================================================

function categoriaAleatoria(chat) {

    const anterior =
        ultimasCategorias.get(chat)

    const disponibles = Object.keys(
        CATEGORIAS
    ).filter(clave => {

        // Los memes se solicitan expresamente.
        if (clave === 'meme') return false

        return clave !== anterior
    })

    return aleatorio(disponibles)
}

// ============================================================
// PETICIONES JSON
// ============================================================

async function obtenerJSON(url) {

    const respuesta = await axios.get(url, {

        timeout: CONFIG.timeout,

        maxContentLength: 1024 * 1024,

        maxRedirects: 0,

        responseType: 'json',

        headers: {
            'User-Agent': 'WhatsApp-Bot/3.0',
            Accept: 'application/json'
        }
    })

    return respuesta.data
}

// ============================================================
// VALIDAR URL DE IMAGEN
// ============================================================

const HOSTS_PERMITIDOS = [

    'cdn2.thecatapi.com',
    'images.dog.ceo',
    'i.waifu.pics',
    'cdn.nekos.best',
    'nekos.best',
    'loremflickr.com',
    'live.staticflickr.com',
    'farm1.staticflickr.com',
    'farm2.staticflickr.com',
    'farm3.staticflickr.com',
    'farm4.staticflickr.com',
    'farm5.staticflickr.com',
    'farm6.staticflickr.com',
    'farm7.staticflickr.com',
    'farm8.staticflickr.com',
    'farm9.staticflickr.com',
    'i.redd.it',
    'preview.redd.it',
    'i.imgur.com'
]

function validarURL(value) {

    try {

        const url = new URL(value)

        if (url.protocol !== 'https:') {
            return false
        }

        if (
            url.username ||
            url.password ||
            url.port
        ) {

            return false
        }

        return HOSTS_PERMITIDOS.includes(
            url.hostname.toLowerCase()
        )

    } catch {

        return false
    }
}

// ============================================================
// DESCARGAR IMAGEN DE FORMA CONTROLADA
// ============================================================

async function descargarImagen(url) {

    let destino = url

    for (let intento = 0; intento < 4; intento++) {

        if (!validarURL(destino)) {

            throw new Error(
                'Fuente no permitida'
            )
        }

        const respuesta = await axios.get(
            destino,
            {
                timeout: CONFIG.timeout,

                responseType: 'arraybuffer',

                maxContentLength: CONFIG.maxDownload,

                maxRedirects: 0,

                validateStatus: status =>
                    status >= 200 && status < 400,

                headers: {
                    'User-Agent': 'WhatsApp-Bot/3.0',
                    Accept: 'image/*'
                }
            }
        )

        // Validar también cada redirección.

        if (
            respuesta.status >= 300 &&
            respuesta.status < 400
        ) {

            const location =
                respuesta.headers.location

            if (!location) {

                throw new Error(
                    'Redirección inválida'
                )
            }

            destino = new URL(
                location,
                destino
            ).href

            continue
        }

        const tipo = String(
            respuesta.headers['content-type'] || ''
        )

        if (!/^image\//i.test(tipo)) {

            throw new Error(
                'Contenido no válido'
            )
        }

        const buffer = Buffer.from(
            respuesta.data
        )

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxDownload
        ) {

            throw new Error(
                'Tamaño no permitido'
            )
        }

        return buffer
    }

    throw new Error(
        'Demasiadas redirecciones'
    )
}

// ============================================================
// PROCESAR IMAGEN CON SHARP
// ============================================================

async function procesarImagen(buffer, formato) {

    const imagen = sharp(buffer, {

        animated: false,

        limitInputPixels: CONFIG.maxPixels,

        failOn: 'error'
    })

    const metadata = await imagen.metadata()

    if (
        !metadata.width ||
        !metadata.height
    ) {

        throw new Error(
            'Imagen inválida'
        )
    }

    imagen.rotate()

    imagen.resize({
        width: CONFIG.maxSize,
        height: CONFIG.maxSize,
        fit: 'inside',
        withoutEnlargement: true
    })

    if (formato === 'png') {

        return imagen.png({
            compressionLevel: 9
        }).toBuffer()
    }

    return imagen
        .flatten({
            background: '#ffffff'
        })
        .jpeg({
            quality: CONFIG.calidad,
            mozjpeg: true
        })
        .toBuffer()
}

// ============================================================
// FUENTE DE GATOS
// ============================================================

async function fuenteGatos() {

    const data = await obtenerJSON(
        'https://api.thecatapi.com/v1/images/search'
    )

    if (
        !Array.isArray(data) ||
        !data[0] ||
        !data[0].url
    ) {

        throw new Error(
            'Sin resultados'
        )
    }

    return data[0].url
}

// ============================================================
// FUENTE DE PERROS
// ============================================================

async function fuentePerros() {

    const data = await obtenerJSON(
        'https://dog.ceo/api/breeds/image/random'
    )

    if (
        data.status !== 'success' ||
        !data.message
    ) {

        throw new Error(
            'Sin resultados'
        )
    }

    return data.message
}

// ============================================================
// FUENTES DE ANIME SFW
// ============================================================

async function fuenteAnime() {

    const tipos = [
        'waifu',
        'neko',
        'shinobu',
        'megumin'
    ]

    const tipo = aleatorio(tipos)

    const data = await obtenerJSON(
        `https://api.waifu.pics/sfw/${tipo}`
    )

    if (!data.url) {

        throw new Error(
            'Sin resultados'
        )
    }

    return data.url
}

async function fuenteAnimeAlternativa() {

    const tipo = aleatorio([
        'neko',
        'kitsune',
        'husbando'
    ])

    const data = await obtenerJSON(
        `https://nekos.best/api/v2/${tipo}`
    )

    if (
        !Array.isArray(data.results) ||
        !data.results[0] ||
        !data.results[0].url
    ) {

        throw new Error(
            'Sin resultados'
        )
    }

    return data.results[0].url
}

// ============================================================
// FUENTE DE MEMES
// ============================================================

async function fuenteMemes() {

    const comunidades = [
        'wholesomememes',
        'memes',
        'me_irl'
    ]

    const comunidad = aleatorio(
        comunidades
    )

    const data = await obtenerJSON(
        `https://meme-api.com/gimme/${comunidad}`
    )

    if (
        !data.url ||
        data.nsfw !== false ||
        data.spoiler
    ) {

        throw new Error(
            'Meme no disponible'
        )
    }

    return data.url
}

// ============================================================
// FUENTE DE FOTOGRAFÍAS
// ============================================================

async function fuenteFotografias(categoria) {

    const tag = aleatorio(
        categoria.tags
    )

    if (!tag) {

        throw new Error(
            'Categoría no disponible'
        )
    }

    const seed = randomInt(
        100000,
        999999999
    )

    return (
        'https://loremflickr.com/1080/1080/' +
        encodeURIComponent(tag) +
        `?lock=${seed}`
    )
}

// ============================================================
// SISTEMA DE FUENTES ALTERNATIVAS
// ============================================================

function obtenerFuentes(clave) {

    const categoria =
        CATEGORIAS[clave]

    switch (clave) {

        case 'gato':

            return [
                fuenteGatos,
                () => fuenteFotografias(categoria)
            ]

        case 'perro':

            return [
                fuentePerros,
                () => fuenteFotografias(categoria)
            ]

        case 'anime':

            return [
                fuenteAnime,
                fuenteAnimeAlternativa
            ]

        case 'meme':

            return [
                fuenteMemes,
                fuenteMemes
            ]

        default:

            return [
                () => fuenteFotografias(categoria),
                () => fuenteFotografias(categoria),
                () => fuenteFotografias(categoria)
            ]
    }
}

// ============================================================
// OBTENER IMAGEN ALEATORIA
// ============================================================

async function obtenerImagen(clave, chat) {

    const fuentes = obtenerFuentes(clave)

    const anterior =
        ultimasImagenes.get(chat)

    for (const fuente of fuentes) {

        try {

            const url = await fuente()

            if (!url || url === anterior) {

                continue
            }

            const buffer =
                await descargarImagen(url)

            const imagen =
                await procesarImagen(
                    buffer,
                    'jpg'
                )

            guardarMemoria(
                ultimasImagenes,
                chat,
                url
            )

            return imagen

        } catch {}
    }

    return null
}

// ============================================================
// NORMALIZAR JID PARA MENCIÓN
// ============================================================

function normalizarJid(value) {

    const jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// OBTENER AUTOR
// ============================================================

function obtenerAutor(m) {

    const key = m.key || {}

    return (
        normalizarJid(key.participant) ||
        normalizarJid(m.sender) ||
        normalizarJid(key.participantAlt)
    )
}

// ============================================================
// MENÚ
// ============================================================

function crearMenu(prefijo) {

    const categorias = Object.entries(
        CATEGORIAS
    )
        .filter(([clave]) =>
            clave !== 'meme' ||
            CONFIG.permitirMemes
        )
        .map(([clave, categoria]) =>

            `${categoria.emoji} ${prefijo}img ${clave}`
        )
        .join('\n')

    return `
╭━━━〔 🖼️ 〕━━━╮
   *RANDOM IMAGE ULTRA*
╰━━━━━━━━━━━━━━╯

🎲 *IMAGEN SORPRESA*

➜ ${prefijo}img
➜ ${prefijo}jpg

━━━━━━━━━━━━━━━━━━

📸 *GALERÍA DE CATEGORÍAS*

${categorias}

━━━━━━━━━━━━━━━━━━

🔄 *CONVERTIR STICKERS*

Respondé a un sticker con:

➜ ${prefijo}img — PNG
➜ ${prefijo}jpg — JPEG

Los stickers animados se convierten
utilizando su primer fotograma.

━━━━━━━━━━━━━━━━━━

⚡ Sin cooldown
🌎 Imágenes aleatorias
🎭 Frases sorpresa

> WHATSAPP-BOT
`.trim()
}

// ============================================================
// CONVERTIR STICKER
// ============================================================

async function convertirSticker(
    m,
    conn,
    command
) {

    try {

        const media =
            await m.quoted.download()

        if (!media) {

            return m.reply(
                '❌ No pude descargar el sticker.'
            )
        }

        const buffer = Buffer.from(media)

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxDownload
        ) {

            return m.reply(
                '⚠️ El sticker supera el tamaño permitido.'
            )
        }

        const formato = command === 'jpg'
            ? 'jpg'
            : 'png'

        const imagen =
            await procesarImagen(
                buffer,
                formato
            )

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                mimetype: formato === 'png'
                    ? 'image/png'
                    : 'image/jpeg',

                fileName: `sticker.${formato}`,

                caption:
                    '🖼️ *STICKER CONVERTIDO*\n\n' +
                    `📁 Formato: ${formato.toUpperCase()}\n` +
                    '✅ Conversión completada.'
            },
            {
                quoted: m
            }
        )

    } catch {

        await m.reply(
            '❌ No pude convertir ese sticker.'
        )
    }
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text,
        command,
        usedPrefix
    }
) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const consulta = normalizar(text)

    const prefijo = usedPrefix || '.'

    // ========================================================
    // MOSTRAR MENÚ
    // ========================================================

    if (
        [
            'menu',
            'lista',
            'categorias',
            'ayuda',
            'help'
        ].includes(consulta) ||

        command === 'menuimg'
    ) {

        return m.reply(
            crearMenu(prefijo)
        )
    }

    // ========================================================
    // DETECTAR STICKER CITADO
    // ========================================================

    const citado = m.quoted || {}

    const mime = String(
        citado.mimetype || ''
    )

    const esSticker = Boolean(

        m.quoted && (

            /image\/webp/i.test(mime) ||

            citado.mtype === 'stickerMessage'
        )
    )

    const convertir =
        esSticker && !consulta

    // ========================================================
    // SELECCIONAR CATEGORÍA
    // ========================================================

    let clave = null

    if (!convertir) {

        if (
            !consulta ||
            [
                'random',
                'azar',
                'sorpresa',
                'aleatoria',
                'aleatorio'
            ].includes(consulta)
        ) {

            clave = categoriaAleatoria(
                m.chat
            )

        } else {

            clave = buscarCategoria(
                consulta
            )
        }

        if (!clave) {

            return m.reply(

                '🔎 No encontré esa categoría.\n\n' +

                `📖 Consultá ${prefijo}img menu`
            )
        }

        if (
            clave === 'meme' &&
            !CONFIG.permitirMemes
        ) {

            return m.reply(
                '⚠️ La categoría de memes está desactivada.'
            )
        }
    }

    // ========================================================
    // PROTECCIÓN CONTRA EJECUCIONES SIMULTÁNEAS
    // NO ES COOLDOWN
    // ========================================================

    if (activos.size >= CONFIG.maxConcurrent) {

        return
    }

    if (activos.has(m.chat)) {

        return
    }

    activos.add(m.chat)

    try {

        // ====================================================
        // CONVERSIÓN DE STICKER
        // ====================================================

        if (convertir) {

            return await convertirSticker(
                m,
                conn,
                command
            )
        }

        // ====================================================
        // OBTENER IMAGEN
        // ====================================================

        const categoria =
            CATEGORIAS[clave]

        const imagen = await obtenerImagen(
            clave,
            m.chat
        )

        if (!imagen) {

            return m.reply(

                '📡 Las fuentes de imágenes no respondieron.\n\n' +

                'Intentá nuevamente o elegí otra categoría.'
            )
        }

        // ====================================================
        // MENCIÓN REAL
        // ====================================================

        const autor = obtenerAutor(m)

        const mencion = autor
            ? '@' + autor.split('@')[0]
            : 'Participante'

        const mentions = autor
            ? [autor]
            : []

        // ====================================================
        // FRASE ALEATORIA
        // ====================================================

        const frase = CONFIG.mostrarFrases
            ? obtenerFrase(m.chat)
            : ''

        // ====================================================
        // CAPTION
        // ====================================================

        const caption = [

            '╭━━━〔 🖼️ 〕━━━╮',

            '   *RANDOM IMAGE ULTRA*',

            '╰━━━━━━━━━━━━━━╯',

            '',

            `${categoria.emoji} *${categoria.nombre}*`,

            '',

            `👤 ${mencion}`,

            '',

            frase
                ? `💬 _${frase}_`
                : '',

            '',

            '> Infinite Gallery Edition'

        ].join('\n').trim()

        // ====================================================
        // ENVIAR IMAGEN
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,
                caption,
                mentions,
                mimetype: 'image/jpeg'
            },
            {
                quoted: m
            }
        )

        guardarMemoria(
            ultimasCategorias,
            m.chat,
            clave
        )

    } catch {

        try {

            await m.reply(
                '❌ No pude generar la imagen. Intentá nuevamente.'
            )

        } catch {}

    } finally {

        activos.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'img',
    'img <categoría>',
    'jpg',
    'menuimg'
]

handler.tags = [
    'tools',
    'internet'
]

handler.command = /^(img|jpg|imagen|imagenes|imágenes|randomimg|menuimg)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
