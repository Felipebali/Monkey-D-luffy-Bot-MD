/**
 * 📂 plugins/toimg.js
 *
 * RANDOM IMAGE ULTRA V4
 * Unlimited Search Edition
 *
 * ✓ Búsqueda libre de imágenes
 * ✓ Sin categorías obligatorias
 * ✓ Múltiples fuentes
 * ✓ Imágenes sorpresa
 * ✓ Repetir última búsqueda
 * ✓ Conversión PNG/JPEG
 * ✓ 40 frases aleatorias
 * ✓ Menciones PN/LID
 * ✓ Sin cooldown
 * ✓ Sin archivos temporales
 * ✓ Sin mensajes privados
 * ✓ Disponible para todos
 */

import axios from 'axios'
import sharp from 'sharp'
import { randomInt, createHash } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxConcurrent: 5,
    timeout: 10000,
    maxDownload: 8 * 1024 * 1024,
    maxPixels: 16000000,
    maxSize: 1280,
    calidad: 90,
    maxGrupos: 1000,
    maxConsulta: 150,
    maxIntentos: 8,
    historialImagenes: 30,
    mostrarFrases: true,
    permitirMemes: true,
    debug: false
}

const activos = new Set()

const ultimasFrases = new Map()
const ultimasBusquedas = new Map()
const historialImagenes = new Map()

// ============================================================
// TEMÁTICAS SORPRESA
// No limitan las búsquedas personalizadas.
// ============================================================

const SORPRESAS = [
    'gatos',
    'perros',
    'zorros',
    'lobos',
    'leones',
    'tigres',
    'panteras',
    'águilas',
    'búhos',
    'mariposas',
    'delfines',
    'ballenas',
    'tiburones',
    'animales salvajes',
    'paisajes',
    'montañas',
    'bosques',
    'cascadas',
    'playas',
    'océanos',
    'islas tropicales',
    'desiertos',
    'volcanes',
    'auroras boreales',
    'atardeceres',
    'cielos estrellados',
    'galaxias',
    'nebulosas',
    'planetas',
    'luna',
    'astronomía',
    'autos deportivos',
    'Ferrari',
    'Lamborghini',
    'Porsche',
    'BMW',
    'Mercedes Benz',
    'Mustang',
    'Formula 1',
    'motocicletas',
    'aviones',
    'trenes',
    'barcos',
    'castillos medievales',
    'arquitectura',
    'ciudades nocturnas',
    'Tokio',
    'París',
    'Roma',
    'Montevideo',
    'Uruguay',
    'Egipto antiguo',
    'Anubis',
    'Horus',
    'pirámides',
    'mitología griega',
    'esculturas',
    'pinturas',
    'arte abstracto',
    'arte digital',
    'anime',
    'flores',
    'rosas',
    'jardines',
    'comida italiana',
    'pizza',
    'hamburguesas',
    'chocolate',
    'café',
    'guitarras',
    'instrumentos musicales',
    'rock',
    'fútbol',
    'estadios',
    'videojuegos',
    'tecnología',
    'robots',
    'dinosaurios',
    'fantasía',
    'dragones',
    'invierno',
    'primavera',
    'verano',
    'otoño',
    'fotografía nocturna',
    'fotografía urbana',
    'fotografía macro',
    'cristales',
    'minerales',
    'arrecifes de coral',
    'naturaleza'
]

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
// TRADUCCIONES DE BÚSQUEDAS FRECUENTES
// ============================================================

const TRADUCCIONES = {
    gato: 'cat',
    gatos: 'cats',
    perro: 'dog',
    perros: 'dogs',
    paisaje: 'landscape',
    paisajes: 'landscapes',
    montaña: 'mountain',
    montañas: 'mountains',
    playa: 'beach',
    playas: 'beaches',
    bosque: 'forest',
    bosques: 'forests',
    naturaleza: 'nature',
    espacio: 'outer space',
    universo: 'universe',
    galaxia: 'galaxy',
    galaxias: 'galaxies',
    luna: 'moon',
    flores: 'flowers',
    rosas: 'roses',
    lluvia: 'rain',
    atardecer: 'sunset',
    atardeceres: 'sunsets',
    auto: 'car',
    autos: 'cars',
    moto: 'motorcycle',
    motos: 'motorcycles',
    ciudad: 'city',
    ciudades: 'cities',
    oscuro: 'dark aesthetic',
    dragones: 'dragons',
    lobos: 'wolves',
    zorros: 'foxes',
    leones: 'lions',
    tatuajes: 'tattoos',
    castillos: 'castles',
    aviones: 'airplanes',
    barcos: 'ships',
    futbol: 'football',
    comida: 'food',
    videojuegos: 'video games'
}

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

function limpiarConsulta(texto) {
    return String(texto || '')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, CONFIG.maxConsulta)
}

function aleatorio(lista) {
    if (!lista.length) return null
    return lista[randomInt(lista.length)]
}

function mezclar(lista) {

    const resultado = [...lista]

    for (let i = resultado.length - 1; i > 0; i--) {

        const j = randomInt(i + 1)

        const temporal = resultado[i]

        resultado[i] = resultado[j]
        resultado[j] = temporal
    }

    return resultado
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

function debug(...args) {

    if (CONFIG.debug) {
        console.log('[RANDOM-IMAGE]', ...args)
    }
}

// ============================================================
// FILTRO BÁSICO DE BÚSQUEDAS
// ============================================================

function consultaPermitida(consulta) {

    const texto = normalizar(consulta)

    if (!texto) return false

    if (/https?:\/\/|www\./i.test(texto)) {
        return false
    }

    const bloqueadas =
        /\b(pornografia|porno|porn|hentai|nsfw|xxx|nudes|desnudos|gore|zoofilia|pedofilia|rule34|r34)\b/i

    return !bloqueadas.test(texto)
}

// ============================================================
// FRASES SIN REPETICIÓN CONSECUTIVA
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
// BÚSQUEDA SORPRESA
// ============================================================

function obtenerSorpresa(chat) {

    const anterior = ultimasBusquedas.get(chat)

    return aleatorio(
        SORPRESAS.filter(
            tema => tema !== anterior
        )
    )
}

// ============================================================
// VARIANTES DE BÚSQUEDA
// ============================================================

function obtenerVariantes(consulta) {

    const normalizada = normalizar(consulta)

    const traduccion =
        TRADUCCIONES[normalizada] ||
        TRADUCCIONES[consulta.toLowerCase()]

    const variantes = [consulta]

    if (traduccion) {
        variantes.push(traduccion)
    }

    return [...new Set(variantes)]
}

// ============================================================
// PETICIONES HTTP
// ============================================================

const HTTP = axios.create({

    timeout: CONFIG.timeout,

    maxRedirects: 0,

    headers: {
        'User-Agent':
            'WhatsAppBot-ImageSearch/4.0',
        Accept: 'application/json'
    }
})

async function obtenerJSON(url, params = {}) {

    const respuesta = await HTTP.get(url, {

        params,

        responseType: 'json',

        maxContentLength: 2 * 1024 * 1024
    })

    return respuesta.data
}

// ============================================================
// FUENTES PERMITIDAS
// ============================================================

const HOSTS = new Set([
    'upload.wikimedia.org',
    'cdn2.thecatapi.com',
    'images.dog.ceo',
    'i.waifu.pics',
    'cdn.nekos.best',
    'nekos.best',
    'i.redd.it',
    'preview.redd.it',
    'i.imgur.com'
])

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

        return HOSTS.has(
            url.hostname.toLowerCase()
        )

    } catch {

        return false
    }
}

// ============================================================
// DESCARGA SEGURA
// ============================================================

async function descargarImagen(url) {

    let destino = url

    for (let i = 0; i < 4; i++) {

        if (!validarURL(destino)) {
            throw new Error('Fuente no permitida')
        }

        const respuesta = await HTTP.get(
            destino,
            {
                responseType: 'arraybuffer',

                maxContentLength:
                    CONFIG.maxDownload,

                validateStatus: status =>
                    status >= 200 && status < 400,

                headers: {
                    Accept: 'image/*'
                }
            }
        )

        if (
            respuesta.status >= 300 &&
            respuesta.status < 400
        ) {

            const location =
                respuesta.headers.location

            if (!location) {
                throw new Error('Redirección inválida')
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
            throw new Error('Contenido inválido')
        }

        const buffer = Buffer.from(
            respuesta.data
        )

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxDownload
        ) {
            throw new Error('Tamaño inválido')
        }

        return buffer
    }

    throw new Error('Demasiadas redirecciones')
}

// ============================================================
// PROCESAR IMAGEN
// ============================================================

async function procesarImagen(buffer, formato) {

    const imagen = sharp(buffer, {

        animated: false,

        limitInputPixels: CONFIG.maxPixels,

        failOn: 'error'
    })

    const metadata = await imagen.metadata()

    if (!metadata.width || !metadata.height) {
        throw new Error('Imagen inválida')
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
// LIMPIAR METADATOS DE FUENTES
// ============================================================

function limpiarHTML(texto) {

    return String(texto || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 150)
}

function valorMetadata(metadata, clave) {

    const campo = metadata[clave]

    return campo
        ? limpiarHTML(campo.value)
        : ''
}

// ============================================================
// BUSCADOR WIKIMEDIA COMMONS
// ============================================================

async function buscarWikimedia(consulta) {

    const data = await obtenerJSON(

        'https://commons.wikimedia.org/w/api.php',

        {
            action: 'query',

            generator: 'search',

            gsrsearch: consulta + ' filetype:bitmap',

            gsrnamespace: 6,

            gsrlimit: 30,

            prop: 'imageinfo',

            iiprop: 'url|mime|size|extmetadata',

            iiurlwidth: 1280,

            iiextmetadatafilter:
                'Artist|LicenseShortName|LicenseUrl',

            format: 'json',

            formatversion: 2
        }
    )

    const paginas =
        data.query &&
        Array.isArray(data.query.pages)
            ? data.query.pages
            : []

    const resultados = []

    for (const pagina of paginas) {

        const info =
            Array.isArray(pagina.imageinfo)
                ? pagina.imageinfo[0]
                : null

        if (!info) continue

        const url =
            info.thumburl || info.url

        if (!validarURL(url)) continue

        if (
            !/^image\/(jpeg|png|webp|gif)$/i.test(
                info.mime || ''
            )
        ) {
            continue
        }

        if (
            info.width < 200 ||
            info.height < 200
        ) {
            continue
        }

        const titulo = String(
            pagina.title || ''
        ).replace(/^File:/i, '')

        if (!consultaPermitida(titulo)) {
            continue
        }

        const metadata =
            info.extmetadata || {}

        resultados.push({

            url,

            titulo,

            fuente: 'Wikimedia Commons',

            autor: valorMetadata(
                metadata,
                'Artist'
            ),

            licencia: valorMetadata(
                metadata,
                'LicenseShortName'
            ),

            licenciaURL: valorMetadata(
                metadata,
                'LicenseUrl'
            ),

            referencia:
                info.descriptionurl ||
                'https://commons.wikimedia.org/wiki/' +
                encodeURIComponent(pagina.title)
        })
    }

    return resultados
}

// ============================================================
// BUSCADOR WIKIPEDIA
// ============================================================

async function buscarWikipedia(
    consulta,
    idioma = 'es'
) {

    const dominio = idioma === 'en'
        ? 'en.wikipedia.org'
        : 'es.wikipedia.org'

    const data = await obtenerJSON(

        `https://${dominio}/w/api.php`,

        {
            action: 'query',

            generator: 'search',

            gsrsearch: consulta,

            gsrnamespace: 0,

            gsrlimit: 15,

            prop: 'pageimages|info',

            piprop: 'thumbnail|name',

            pithumbsize: 1280,

            pilicense: 'free',

            inprop: 'url',

            format: 'json',

            formatversion: 2
        }
    )

    const paginas =
        data.query &&
        Array.isArray(data.query.pages)
            ? data.query.pages
            : []

    return paginas
        .filter(pagina => {

            return pagina.thumbnail &&
                pagina.thumbnail.source &&
                validarURL(
                    pagina.thumbnail.source
                ) &&
                consultaPermitida(
                    pagina.title
                )
        })
        .map(pagina => ({

            url: pagina.thumbnail.source,

            titulo: pagina.title,

            fuente: 'Wikipedia',

            autor: '',

            licencia: '',

            referencia: pagina.pageimage
                ? `https://${dominio}/wiki/File:` +
                    encodeURIComponent(
                        pagina.pageimage
                    )
                : pagina.fullurl || ''
        }))
}

// ============================================================
// FUENTE DE GATOS
// ============================================================

async function buscarGatos() {

    const data = await obtenerJSON(

        'https://api.thecatapi.com/v1/images/search',

        {
            limit: 10
        }
    )

    if (!Array.isArray(data)) return []

    return data
        .filter(item =>
            item.url && validarURL(item.url)
        )
        .map(item => ({

            url: item.url,

            titulo: 'Gatos',

            fuente: 'The Cat API',

            referencia: item.url
        }))
}

// ============================================================
// FUENTE DE PERROS
// ============================================================

async function buscarPerros() {

    const data = await obtenerJSON(
        'https://dog.ceo/api/breeds/image/random/10'
    )

    if (!Array.isArray(data.message)) {
        return []
    }

    return data.message
        .filter(validarURL)
        .map(url => ({

            url,

            titulo: 'Perros',

            fuente: 'Dog CEO',

            referencia: url
        }))
}

// ============================================================
// FUENTES DE ANIME SFW
// ============================================================

async function buscarAnime() {

    const tipo = aleatorio([
        'waifu',
        'neko',
        'shinobu',
        'megumin'
    ])

    const data = await obtenerJSON(
        `https://api.waifu.pics/sfw/${tipo}`
    )

    if (!data.url || !validarURL(data.url)) {
        return []
    }

    return [{
        url: data.url,
        titulo: 'Anime',
        fuente: 'Waifu Pics',
        referencia: data.url
    }]
}

async function buscarAnimeAlternativo() {

    const tipo = aleatorio([
        'neko',
        'kitsune',
        'husbando'
    ])

    const data = await obtenerJSON(
        `https://nekos.best/api/v2/${tipo}`
    )

    if (!Array.isArray(data.results)) {
        return []
    }

    return data.results
        .filter(item =>
            item.url && validarURL(item.url)
        )
        .map(item => ({

            url: item.url,

            titulo: 'Anime',

            fuente: 'Nekos Best',

            autor: item.artist_name || '',

            referencia:
                item.source_url || item.url
        }))
}

// ============================================================
// FUENTE DE MEMES
// ============================================================

async function buscarMemes() {

    if (!CONFIG.permitirMemes) {
        return []
    }

    const data = await obtenerJSON(
        'https://meme-api.com/gimme/wholesomememes/10'
    )

    const memes = Array.isArray(data.memes)
        ? data.memes
        : []

    return memes
        .filter(item =>

            item.url &&

            item.nsfw === false &&

            !item.spoiler &&

            validarURL(item.url) &&

            consultaPermitida(item.title)
        )
        .map(item => ({

            url: item.url,

            titulo: item.title,

            fuente: 'Reddit',

            autor: item.author || '',

            referencia: item.postLink || ''
        }))
}

// ============================================================
// SELECCIONAR FUENTES
// ============================================================

function obtenerFuentes(consulta) {

    const texto = normalizar(consulta)

    const fuentes = []

    // Fuentes especializadas para búsquedas generales.

    if (
        ['gato', 'gatos', 'cat', 'cats']
            .includes(texto)
    ) {

        fuentes.push(buscarGatos)
    }

    if (
        ['perro', 'perros', 'dog', 'dogs']
            .includes(texto)
    ) {

        fuentes.push(buscarPerros)
    }

    if (
        ['anime', 'manga', 'otaku']
            .includes(texto)
    ) {

        fuentes.push(
            buscarAnime,
            buscarAnimeAlternativo
        )
    }

    if (
        ['meme', 'memes', 'humor']
            .includes(texto)
    ) {

        fuentes.push(buscarMemes)
    }

    // Buscadores de texto libre.

    const variantes =
        obtenerVariantes(consulta)

    for (const variante of variantes) {

        fuentes.push(
            () => buscarWikimedia(variante)
        )
    }

    fuentes.push(

        () => buscarWikipedia(
            consulta,
            'es'
        ),

        () => buscarWikipedia(
            variantes[variantes.length - 1],
            'en'
        )
    )

    return fuentes
}

// ============================================================
// HISTORIAL DE IMÁGENES
// ============================================================

function obtenerHistorial(chat) {

    return historialImagenes.get(chat) || []
}

function registrarImagen(chat, imagen) {

    const historial = obtenerHistorial(chat)

    historial.unshift(imagen)

    if (
        historial.length >
        CONFIG.historialImagenes
    ) {

        historial.length =
            CONFIG.historialImagenes
    }

    guardarMemoria(
        historialImagenes,
        chat,
        historial
    )
}

function calcularHash(buffer) {

    return createHash('sha256')
        .update(buffer)
        .digest('hex')
}

// ============================================================
// BUSCAR Y DESCARGAR IMAGEN
// ============================================================

async function obtenerImagen(consulta, chat) {

    const fuentes = obtenerFuentes(consulta)

    const historial = obtenerHistorial(chat)

    const urlsProbadas = new Set()

    let intentos = 0

    for (const fuente of fuentes) {

        let resultados

        try {

            resultados = await fuente()

        } catch (error) {

            debug(
                'Fuente no disponible:',
                error.message
            )

            continue
        }

        if (
            !Array.isArray(resultados) ||
            !resultados.length
        ) {

            continue
        }

        const candidatos = mezclar(
            resultados
        )

        for (const item of candidatos) {

            if (
                intentos >= CONFIG.maxIntentos
            ) {

                return null
            }

            if (!validarURL(item.url)) {
                continue
            }

            if (urlsProbadas.has(item.url)) {
                continue
            }

            if (
                historial.some(
                    anterior =>
                        anterior.url === item.url
                )
            ) {

                continue
            }

            urlsProbadas.add(item.url)

            intentos++

            try {

                const buffer =
                    await descargarImagen(
                        item.url
                    )

                const imagen =
                    await procesarImagen(
                        buffer,
                        'jpg'
                    )

                const hash =
                    calcularHash(imagen)

                const repetida =
                    historial.some(
                        anterior =>
                            anterior.hash === hash
                    )

                if (repetida) continue

                return {

                    ...item,

                    imagen,

                    hash
                }

            } catch (error) {

                debug(
                    'Imagen descartada:',
                    error.message
                )
            }
        }
    }

    return null
}

// ============================================================
// NORMALIZAR JID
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

function obtenerAutor(m) {

    const key = m.key || {}

    return (

        normalizarJid(key.participant) ||

        normalizarJid(m.sender) ||

        normalizarJid(key.participantAlt)
    )
}

// ============================================================
// MENÚ PRINCIPAL
// ============================================================

function crearMenu(prefijo) {

    return `
╭━━━〔 🖼️ 〕━━━╮
   *RANDOM IMAGE ULTRA*
╰━━━━━━━━━━━━━━╯

🌎 *BUSCADOR DE IMÁGENES*

Escribí cualquier temática.

━━━━━━━━━━━━━━━━━━

🔎 *EJEMPLOS*

🐱 ${prefijo}img gatos
🌸 ${prefijo}img anime
🏎️ ${prefijo}img Lamborghini
🐉 ${prefijo}img dragones
🌌 ${prefijo}img galaxias
🏛️ ${prefijo}img Anubis
⚽ ${prefijo}img fútbol
🎸 ${prefijo}img Rammstein
🌆 ${prefijo}img Tokio
🏞️ ${prefijo}img paisajes
😂 ${prefijo}img memes
🇺🇾 ${prefijo}img Uruguay

━━━━━━━━━━━━━━━━━━

🎲 *MODO SORPRESA*

➜ ${prefijo}img
➜ ${prefijo}img random

🔄 *OTRA IMAGEN*

➜ ${prefijo}img otra

Repite la última búsqueda.

━━━━━━━━━━━━━━━━━━

🖼️ *CONVERTIR STICKERS*

Respondé a un sticker con:

➜ ${prefijo}img — PNG
➜ ${prefijo}jpg — JPEG

━━━━━━━━━━━━━━━━━━

⚡ Sin cooldown
🔎 Búsqueda libre
🎭 Frases aleatorias

> Unlimited Search Edition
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
                '⚠️ Tamaño de sticker no permitido.'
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
// CREAR CAPTION
// ============================================================

function crearCaption(
    consulta,
    resultado,
    autor,
    chat
) {

    const mencion = autor
        ? '@' + autor.split('@')[0]
        : 'Participante'

    const frase = CONFIG.mostrarFrases
        ? obtenerFrase(chat)
        : ''

    const lineas = [

        '╭━━━〔 🖼️ 〕━━━╮',

        '   *RANDOM IMAGE ULTRA*',

        '╰━━━━━━━━━━━━━━╯',

        '',

        `🔎 *Búsqueda:* ${consulta}`,

        `👤 ${mencion}`,

        `🌐 *Fuente:* ${resultado.fuente}`
    ]

    if (resultado.autor) {

        lineas.push(
            `✍️ Autor: ${limpiarHTML(resultado.autor)}`
        )
    }

    if (resultado.licencia) {

        lineas.push(
            `📄 Licencia: ${resultado.licencia}`
        )
    }

    if (resultado.licenciaURL) {

        lineas.push(
            resultado.licenciaURL
        )
    }

    if (resultado.referencia) {

        lineas.push(
            `🔗 ${resultado.referencia}`
        )
    }

    if (frase) {

        lineas.push(
            '',
            `💬 _${frase}_`
        )
    }

    lineas.push(
        '',
        '> Unlimited Search Edition'
    )

    return lineas.join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text,
        args,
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

    const prefijo = usedPrefix || '.'

    const entrada = limpiarConsulta(
        text ||
        (Array.isArray(args)
            ? args.join(' ')
            : '')
    )

    const opcion = normalizar(entrada)

    // ========================================================
    // MENÚ
    // ========================================================

    if (

        [
            'menu',
            'lista',
            'categorias',
            'ayuda',
            'help'
        ].includes(opcion) ||

        command === 'menuimg'

    ) {

        return m.reply(
            crearMenu(prefijo)
        )
    }

    // ========================================================
    // DETECTAR STICKER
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
        esSticker && !entrada

    // ========================================================
    // DETERMINAR BÚSQUEDA
    // ========================================================

    let consulta = entrada

    if (!convertir) {

        if (

            !entrada ||

            [
                'random',
                'azar',
                'sorpresa',
                'aleatorio',
                'aleatoria'
            ].includes(opcion)

        ) {

            consulta = obtenerSorpresa(
                m.chat
            )

        } else if (

            [
                'otra',
                'otro',
                'mas',
                'siguiente',
                'next',
                'repetir'
            ].includes(opcion)

        ) {

            consulta =
                ultimasBusquedas.get(m.chat) ||

                obtenerSorpresa(m.chat)
        }

        // Validar contenido.

        if (!consultaPermitida(consulta)) {

            return m.reply(
                '⚠️ Esa búsqueda no está permitida.'
            )
        }

        if (
            !CONFIG.permitirMemes &&
            ['meme', 'memes', 'humor']
                .includes(normalizar(consulta))
        ) {

            return m.reply(
                '⚠️ Los memes están desactivados.'
            )
        }
    }

    // ========================================================
    // PROTECCIÓN DE RECURSOS
    // No es cooldown.
    // ========================================================

    if (
        activos.size >= CONFIG.maxConcurrent ||
        activos.has(m.chat)
    ) {

        return
    }

    activos.add(m.chat)

    try {

        // ====================================================
        // CONVERTIR STICKER
        // ====================================================

        if (convertir) {

            return await convertirSticker(
                m,
                conn,
                command
            )
        }

        // ====================================================
        // GUARDAR BÚSQUEDA
        // ====================================================

        guardarMemoria(
            ultimasBusquedas,
            m.chat,
            consulta
        )

        // ====================================================
        // BUSCAR IMAGEN
        // ====================================================

        const resultado =
            await obtenerImagen(
                consulta,
                m.chat
            )

        if (!resultado) {

            const respuestas = [

                `🔎 No encontré una imagen nueva de *${consulta}*. Probá con otras palabras.`,

                `📡 No conseguí resultados disponibles para *${consulta}*.`,

                `😂 Revolví Internet y no encontré una imagen disponible de *${consulta}*.`
            ]

            return m.reply(
                aleatorio(respuestas)
            )
        }

        // ====================================================
        // MENCIÓN REAL
        // ====================================================

        const autor = obtenerAutor(m)

        const mentions = autor
            ? [autor]
            : []

        const caption = crearCaption(
            consulta,
            resultado,
            autor,
            m.chat
        )

        // ====================================================
        // ENVIAR IMAGEN
        // ====================================================

        await conn.sendMessage(

            m.chat,

            {
                image: resultado.imagen,

                caption,

                mentions,

                mimetype: 'image/jpeg'
            },

            {
                quoted: m
            }
        )

        // Guardar solamente después del envío.

        registrarImagen(
            m.chat,
            {
                url: resultado.url,
                hash: resultado.hash
            }
        )

    } catch (error) {

        debug(
            'Error:',
            error.message
        )

        try {

            await m.reply(
                '❌ No pude obtener la imagen. Intentá nuevamente.'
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
    'img <búsqueda>',
    'img otra',
    'jpg',
    'menuimg'
]

handler.tags = [
    'tools',
    'internet'
]

handler.command =
    /^(img|jpg|imagen|imagenes|imágenes|randomimg|menuimg)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
