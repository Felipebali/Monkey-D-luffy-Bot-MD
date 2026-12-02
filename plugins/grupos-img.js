
/**
 * 📂 plugins/toimg.js
 *
 * RANDOM IMAGE ULTRA V6
 * Independent Edition
 *
 * WHATSAPP-BOT
 *
 * ✓ Motor independiente
 * ✓ Más de 100 temáticas
 * ✓ Búsqueda libre
 * ✓ Conversión PNG / JPEG
 * ✓ Google Imágenes
 * ✓ Wikimedia Commons
 * ✓ Wikipedia
 * ✓ The Cat API
 * ✓ Dog CEO
 * ✓ Waifu Pics SFW
 * ✓ Nekos Best
 * ✓ Memes
 * ✓ 40 frases aleatorias
 * ✓ Historial compartido
 * ✓ Menciones reales
 * ✓ Sin cooldown
 * ✓ Sin mensajes privados
 * ✓ Sin archivos temporales
 */

import axios from 'axios'
import sharp from 'sharp'
import { randomInt, createHash } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxConcurrent: 5,
    timeout: 8000,
    maxDownload: 8 * 1024 * 1024,
    maxPixels: 16000000,
    maxSize: 1280,
    calidad: 90,
    maxGrupos: 1000,
    maxConsulta: 150,
    maxIntentos: 12,
    maxHistorial: 30,
    mostrarFrases: true,
    permitirMemes: true,
    debug: false
}

// ============================================================
// MEMORIA COMPARTIDA
//
// No necesita importar ningún otro plugin.
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.images.v6'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        frases: new Map(),
        busquedas: new Map(),
        historial: new Map()
    }
}

const memoria = global[REGISTRO]

// ============================================================
// TEMÁTICAS SORPRESA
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
    'Mercedes Uruguay',
    'Egipto antiguo',
    'Anubis',
    'Horus',
    'pirámides',
    'mitología griega',
    'mitología nórdica',
    'esculturas',
    'pinturas',
    'arte abstracto',
    'arte digital',
    'anime',
    'Naruto',
    'Dragon Ball',
    'One Piece',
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
    'Rammstein',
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
    'naturaleza',
    'memes',
    'ciudades futuristas',
    'tatuajes egipcios',
    'samuráis',
    'vikingos',
    'armaduras medievales',
    'arte gótico',
    'paisajes de fantasía',
    'animales adorables',
    'arte egipcio',
    'luces de neón',
    'tormentas',
    'nieve',
    'relojes antiguos',
    'fotografía vintage',
    'arte surrealista',
    'océanos profundos',
    'palacios antiguos',
    'templos japoneses',
    'flores de cerezo',
    'paisajes de Uruguay',
    'cielos nocturnos',
    'motocicletas clásicas'
]

// ============================================================
// FRASES TROLL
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
// TRADUCCIONES
// ============================================================

const TRADUCCIONES = {
    gato: 'cat',
    gatos: 'cats',
    perro: 'dog',
    perros: 'dogs',
    paisaje: 'landscape',
    paisajes: 'landscapes',
    montana: 'mountain',
    montanas: 'mountains',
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
    videojuegos: 'video games',
    piramides: 'pyramids',
    cascadas: 'waterfalls',
    dinosaurios: 'dinosaurs',
    egipto: 'Egypt',
    'egipto antiguo': 'Ancient Egypt',
    'tatuajes egipcios': 'Egyptian tattoos',
    'auroras boreales': 'Northern lights',
    'autos deportivos': 'sports cars',
    'flores de cerezo': 'cherry blossoms',
    'luces de neon': 'neon lights',
    'arte egipcio': 'Egyptian art',
    'templos japoneses': 'Japanese temples'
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

function limpiar(texto, max = 150) {
    return String(texto || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/[\x00-\x1f\x7f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
}

function aleatorio(lista) {
    return lista.length
        ? lista[randomInt(lista.length)]
        : null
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

function guardar(mapa, clave, valor) {
    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > CONFIG.maxGrupos) {
        mapa.delete(mapa.keys().next().value)
    }
}

function debug(...args) {
    if (CONFIG.debug) {
        console.log('[RANDOM-IMAGE-V6]', ...args)
    }
}

// ============================================================
// FILTRO DE CONTENIDO
// ============================================================

function consultaPermitida(consulta) {
    const texto = normalizar(consulta)

    if (!texto) return false

    if (/https?:\/\/|www\./i.test(texto)) {
        return false
    }

    if (/\+\s*18/.test(texto)) {
        return false
    }

    const restringidas =
        /\b(porno|porn|pornografia|hentai|nsfw|xxx|nude|nudes|desnudo|desnuda|desnudos|desnudas|gore|zoofilia|pedofilia|necrofilia|rule34|r34|pornhub|xnxx|xvideos|fisting|blowjob|bdsm|ahegao|futanari|femdom|semen|pussy|pene|vagina|sexo|sex)\b/i

    if (restringidas.test(texto)) {
        return false
    }

    const compacto = texto.replace(
        /[^a-z0-9]/g,
        ''
    )

    return ![
        'pornografia',
        'pornhub',
        'pedofilia',
        'zoofilia',
        'necrofilia',
        'rule34',
        'hentai',
        'childporn'
    ].some(palabra => compacto.includes(palabra))
}

// ============================================================
// FRASES Y TEMÁTICAS
// ============================================================

function obtenerFrase(chat) {
    const lista = randomInt(100) < 60
        ? FRASES_TROLL
        : FRASES_SERIAS

    const anterior = memoria.frases.get(chat)

    const frase = aleatorio(
        lista.filter(item => item !== anterior)
    )

    guardar(memoria.frases, chat, frase)

    return frase
}

function obtenerSorpresa(chat) {
    const anterior = memoria.busquedas.get(chat)

    const temas = SORPRESAS.filter(tema => {
        if (tema === anterior) return false

        if (
            !CONFIG.permitirMemes &&
            tema === 'memes'
        ) return false

        return true
    })

    return aleatorio(temas)
}

// ============================================================
// CLIENTE HTTP
// ============================================================

const HTTP = axios.create({
    timeout: CONFIG.timeout,
    maxRedirects: 0,

    headers: {
        'User-Agent':
            'WhatsAppBot-RandomImage/6.0',

        'Accept-Language':
            'es-UY,es;q=0.9,en;q=0.8'
    }
})

async function obtenerJSON(url, params = {}) {
    const respuesta = await HTTP.get(url, {
        params,
        responseType: 'text',
        maxContentLength: 4 * 1024 * 1024,

        headers: {
            Accept: 'application/json'
        }
    })

    const body = String(
        respuesta.data || ''
    ).trim()

    if (
        !body.startsWith('{') &&
        !body.startsWith('[')
    ) {
        throw new Error('Respuesta JSON inválida')
    }

    return JSON.parse(body)
}

// ============================================================
// HOSTS PERMITIDOS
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

        if (
            url.protocol !== 'https:' ||
            url.username ||
            url.password ||
            url.port
        ) return false

        return (
            HOSTS.has(url.hostname) ||
            /^encrypted-tbn\d+\.gstatic\.com$/
                .test(url.hostname)
        )

    } catch {
        return false
    }
}

function enlaceSeguro(value) {
    try {
        const url = new URL(value)

        if (
            url.protocol !== 'https:' ||
            url.username ||
            url.password
        ) return ''

        return url.href

    } catch {
        return ''
    }
}

// ============================================================
// DESCARGAR IMAGEN
// ============================================================

async function descargarImagen(url) {
    let destino = url

    for (let i = 0; i < 3; i++) {

        if (!validarURL(destino)) {
            throw new Error('Fuente no permitida')
        }

        const respuesta = await HTTP.get(destino, {
            responseType: 'arraybuffer',
            maxContentLength: CONFIG.maxDownload,

            validateStatus: status =>
                status >= 200 && status < 400,

            headers: {
                Accept: 'image/*'
            }
        })

        if (respuesta.status >= 300) {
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

        if (
            !/^image\/(jpeg|png|webp|gif)(;|$)/i
                .test(tipo)
        ) {
            throw new Error('Formato no permitido')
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

async function procesarImagen(
    buffer,
    formato = 'jpg'
) {
    const imagen = sharp(buffer, {
        animated: false,
        limitInputPixels: CONFIG.maxPixels,
        failOn: 'error'
    })

    const metadata = await imagen.metadata()

    if (
        !metadata.width ||
        !metadata.height ||
        !['jpeg', 'png', 'webp', 'gif']
            .includes(metadata.format)
    ) {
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
// GOOGLE IMÁGENES
// ============================================================

async function buscarGoogle(consulta) {
    const respuesta = await HTTP.get(
        'https://www.google.com/search',
        {
            params: {
                q: consulta,
                tbm: 'isch',
                hl: 'es',
                gl: 'uy',
                safe: 'active'
            },

            responseType: 'text',
            maxContentLength: 4 * 1024 * 1024,

            headers: {
                'User-Agent':
                    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',

                Accept: 'text/html'
            }
        }
    )

    const html = String(respuesta.data || '')
        .replace(/\\u003d/gi, '=')
        .replace(/\\u0026/gi, '&')
        .replace(/\\u002f/gi, '/')
        .replace(/\\\//g, '/')
        .replace(/&amp;/g, '&')

    const patron =
        /https:\/\/encrypted-tbn\d+\.gstatic\.com\/images\?[^"'<>\\\s]+/gi

    const urls = [
        ...new Set(html.match(patron) || [])
    ]

    return urls
        .filter(validarURL)
        .slice(0, 40)
        .map(url => ({
            url,
            titulo: consulta,
            fuente: 'Google Imágenes',

            referencia:
                'https://www.google.com/search?tbm=isch&safe=active&q=' +
                encodeURIComponent(consulta)
        }))
}

// ============================================================
// WIKIMEDIA COMMONS
// ============================================================

function metadataValor(metadata, clave) {
    const campo = metadata[clave]

    return campo
        ? limpiar(campo.value)
        : ''
}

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
        data &&
        data.query &&
        Array.isArray(data.query.pages)
            ? data.query.pages
            : []

    const resultados = []

    for (const pagina of paginas) {
        const info = Array.isArray(pagina.imageinfo)
            ? pagina.imageinfo[0]
            : null

        if (!info) continue

        const url = info.thumburl || info.url

        if (!validarURL(url)) continue

        if (
            !/^image\/(jpeg|png|webp|gif)$/i
                .test(info.mime || '')
        ) continue

        if (
            info.width < 200 ||
            info.height < 200
        ) continue

        const titulo = limpiar(
            String(pagina.title || '')
                .replace(/^File:/i, '')
        )

        if (!consultaPermitida(titulo)) {
            continue
        }

        const metadata = info.extmetadata || {}

        resultados.push({
            url,
            titulo,
            fuente: 'Wikimedia Commons',

            autor: metadataValor(
                metadata,
                'Artist'
            ),

            licencia: metadataValor(
                metadata,
                'LicenseShortName'
            ),

            licenciaURL: metadataValor(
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
// WIKIPEDIA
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
            gsrlimit: 20,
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
        data &&
        data.query &&
        Array.isArray(data.query.pages)
            ? data.query.pages
            : []

    return paginas
        .filter(pagina =>
            pagina.thumbnail &&
            validarURL(pagina.thumbnail.source) &&
            consultaPermitida(pagina.title)
        )
        .map(pagina => ({
            url: pagina.thumbnail.source,
            titulo: pagina.title,
            fuente: `Wikipedia ${idioma.toUpperCase()}`,

            referencia: pagina.pageimage
                ? `https://${dominio}/wiki/File:` +
                    encodeURIComponent(pagina.pageimage)
                : pagina.fullurl || ''
        }))
}

// ============================================================
// GATOS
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
            item && validarURL(item.url)
        )
        .map(item => ({
            url: item.url,
            titulo: 'Gatos',
            fuente: 'The Cat API',
            referencia: item.url
        }))
}

// ============================================================
// PERROS
// ============================================================

async function buscarPerros() {
    const data = await obtenerJSON(
        'https://dog.ceo/api/breeds/image/random/10'
    )

    if (
        !data ||
        !Array.isArray(data.message)
    ) return []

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
// ANIME SFW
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

    if (
        !data ||
        !validarURL(data.url)
    ) return []

    return [{
        url: data.url,
        titulo: 'Anime',
        fuente: 'Waifu Pics',
        referencia: data.url
    }]
}

// ============================================================
// ANIME ALTERNATIVO
// ============================================================

async function buscarAnimeAlternativo() {
    const tipo = aleatorio([
        'neko',
        'kitsune',
        'husbando'
    ])

    const data = await obtenerJSON(
        `https://nekos.best/api/v2/${tipo}`
    )

    if (
        !data ||
        !Array.isArray(data.results)
    ) return []

    return data.results
        .filter(item =>
            item && validarURL(item.url)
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
// MEMES
// ============================================================

async function buscarMemes() {
    if (!CONFIG.permitirMemes) return []

    const data = await obtenerJSON(
        'https://meme-api.com/gimme/wholesomememes/10'
    )

    const memes =
        data && Array.isArray(data.memes)
            ? data.memes
            : []

    return memes
        .filter(item =>
            item &&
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

    const traduccion = TRADUCCIONES[texto]

    fuentes.push(
        () => buscarWikimedia(consulta)
    )

    if (
        traduccion &&
        traduccion !== consulta
    ) {
        fuentes.push(
            () => buscarWikimedia(traduccion)
        )
    }

    fuentes.push(
        () => buscarGoogle(consulta),
        () => buscarWikipedia(consulta, 'es'),

        () => buscarWikipedia(
            traduccion || consulta,
            'en'
        )
    )

    return fuentes
}

// ============================================================
// MOTOR PRINCIPAL
// ============================================================

async function obtenerImagen(consulta, chat) {
    const fuentes = obtenerFuentes(consulta)

    const historial =
        memoria.historial.get(chat) || []

    const probadas = new Set()

    const vence = Date.now() + 60000

    let intentos = 0

    for (const fuente of fuentes) {
        if (Date.now() >= vence) break

        let resultados

        try {
            resultados = await fuente()

        } catch (error) {
            debug('Fuente:', error.message)
            continue
        }

        if (
            !Array.isArray(resultados) ||
            !resultados.length
        ) continue

        let intentosFuente = 0

        for (const item of mezclar(resultados)) {

            if (
                Date.now() >= vence ||
                intentos >= CONFIG.maxIntentos
            ) return null

            if (intentosFuente >= 3) break

            if (!item || !validarURL(item.url)) {
                continue
            }

            if (probadas.has(item.url)) continue

            if (
                historial.some(
                    anterior =>
                        anterior.url === item.url
                )
            ) continue

            probadas.add(item.url)

            intentos++
            intentosFuente++

            try {
                const buffer =
                    await descargarImagen(item.url)

                const imagen =
                    await procesarImagen(
                        buffer,
                        'jpg'
                    )

                const hash = createHash('sha256')
                    .update(imagen)
                    .digest('hex')

                if (
                    historial.some(
                        anterior =>
                            anterior.hash === hash
                    )
                ) continue

                return {
                    ...item,
                    imagen,
                    hash
                }

            } catch (error) {
                debug('Imagen:', error.message)
            }
        }
    }

    return null
}

// ============================================================
// HISTORIAL
// ============================================================

function registrarImagen(chat, resultado) {
    const historial =
        memoria.historial.get(chat) || []

    historial.unshift({
        url: resultado.url,
        hash: resultado.hash
    })

    historial.length = Math.min(
        historial.length,
        CONFIG.maxHistorial
    )

    guardar(
        memoria.historial,
        chat,
        historial
    )
}

// ============================================================
// MENCIONES PN / LID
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
// MENÚ
// ============================================================

function crearMenu(prefijo) {
    return `
╭━━━〔 🖼️ 〕━━━╮
   *RANDOM IMAGE ULTRA*
╰━━━━━━━━━━━━━━╯

🎲 *IMÁGENES ALEATORIAS*

➜ ${prefijo}img
➜ ${prefijo}img random
➜ ${prefijo}randomimg

━━━━━━━━━━━━━━━━━━

🔎 *BUSCAR IMÁGENES*

🐱 ${prefijo}img gatos
🐶 ${prefijo}img perros
🌸 ${prefijo}img anime
🏎️ ${prefijo}img Lamborghini
🐉 ${prefijo}img dragones
🌌 ${prefijo}img galaxias
🏛️ ${prefijo}img Anubis
⚽ ${prefijo}img fútbol
🎸 ${prefijo}img Rammstein
🌆 ${prefijo}img Tokio
😂 ${prefijo}img memes
🇺🇾 ${prefijo}img Uruguay

━━━━━━━━━━━━━━━━━━

🔄 *Otra imagen*
➜ ${prefijo}img otra

🖼️ *Convertir stickers*

➜ ${prefijo}img — PNG
➜ ${prefijo}jpg — JPEG

Respondé directamente al sticker.

━━━━━━━━━━━━━━━━━━

⚡ Sin cooldown
🌎 Múltiples fuentes
🎭 Frases aleatorias

> WHATSAPP-BOT • V6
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
        if (
            !m.quoted ||
            typeof m.quoted.download !== 'function'
        ) {
            return m.reply(
                '🖼️ Respondé a un sticker.'
            )
        }

        const media = await m.quoted.download()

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

        const imagen = await procesarImagen(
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
                    '╭━━━〔 🖼️ 〕━━━╮\n' +
                    '   *STICKER CONVERTIDO*\n' +
                    '╰━━━━━━━━━━━━━━╯\n\n' +
                    `📁 Formato: ${formato.toUpperCase()}\n` +
                    '✅ Conversión completada.\n\n' +
                    '> WHATSAPP-BOT'
            },
            {
                quoted: m
            }
        )

    } catch (error) {
        debug('Conversión:', error.message)

        await m.reply(
            '❌ No pude convertir ese sticker.'
        )
    }
}

// ============================================================
// CAPTION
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
            `✍️ Autor: ${limpiar(resultado.autor)}`
        )
    }

    if (resultado.licencia) {
        lineas.push(
            `📄 Licencia: ${limpiar(resultado.licencia)}`
        )
    }

    const licenciaURL = enlaceSeguro(
        resultado.licenciaURL
    )

    if (licenciaURL) {
        lineas.push(licenciaURL)
    }

    const referencia = enlaceSeguro(
        resultado.referencia
    )

    if (referencia) {
        lineas.push(`🔗 ${referencia}`)
    }

    if (CONFIG.mostrarFrases) {
        lineas.push(
            '',
            `💬 _${obtenerFrase(chat)}_`
        )
    }

    lineas.push(
        '',
        '> WHATSAPP-BOT • Independent Edition'
    )

    return lineas.join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text,
    args = [],
    command = 'img',
    usedPrefix = '.'
}) => {

    // Exclusivamente grupos.

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const comando = normalizar(command)

    const entrada = limpiar(
        text || args.join(' '),
        CONFIG.maxConsulta
    )

    const opcion = normalizar(entrada)

    // Menú.

    if (
        comando === 'menuimg' ||
        [
            'menu',
            'lista',
            'categorias',
            'ayuda',
            'help'
        ].includes(opcion)
    ) {
        return m.reply(
            crearMenu(usedPrefix)
        )
    }

    // Detectar sticker citado.

    const citado = m.quoted || {}

    const esSticker = Boolean(
        m.quoted &&
        (
            /image\/webp/i.test(
                citado.mimetype || ''
            ) ||
            citado.mtype === 'stickerMessage'
        )
    )

    const convertir =
        ['img', 'jpg'].includes(comando) &&
        esSticker &&
        !entrada

    // JPG sin sticker.

    if (
        comando === 'jpg' &&
        !convertir
    ) {
        return m.reply(
            '🖼️ Respondé a un sticker con .jpg'
        )
    }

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
            consulta = obtenerSorpresa(m.chat)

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
                memoria.busquedas.get(m.chat) ||
                obtenerSorpresa(m.chat)
        }

        if (!consultaPermitida(consulta)) {
            return m.reply(
                '🛡️ *BÚSQUEDA RESTRINGIDA*\n\n' +
                'Elegí otra temática.'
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

    // Protección de recursos.
    // No es cooldown.

    if (
        memoria.activos.size >= CONFIG.maxConcurrent ||
        memoria.activos.has(m.chat)
    ) return

    memoria.activos.add(m.chat)

    try {
        // Convertir sticker.

        if (convertir) {
            return await convertirSticker(
                m,
                conn,
                comando
            )
        }

        // Guardar última búsqueda.

        guardar(
            memoria.busquedas,
            m.chat,
            consulta
        )

        const resultado = await obtenerImagen(
            consulta,
            m.chat
        )

        if (!resultado) {
            const frases = [
                '🔎 No encontré una imagen nueva.',
                '📡 No conseguí resultados disponibles.',
                '😂 Revolví Internet y volví con las manos vacías.',
                '🖼️ Las fuentes no respondieron.'
            ]

            const enlace =
                'https://www.google.com/search?tbm=isch&safe=active&q=' +
                encodeURIComponent(consulta)

            return m.reply(
                `${aleatorio(frases)}\n\n` +
                `📌 Búsqueda: *${consulta}*\n\n` +
                `🔗 ${enlace}`
            )
        }

        const autor = obtenerAutor(m)

        await conn.sendMessage(
            m.chat,
            {
                image: resultado.imagen,
                mimetype: 'image/jpeg',

                caption: crearCaption(
                    consulta,
                    resultado,
                    autor,
                    m.chat
                ),

                mentions: autor ? [autor] : []
            },
            {
                quoted: m
            }
        )

        registrarImagen(
            m.chat,
            resultado
        )

    } catch (error) {
        debug('Handler:', error.message)

        try {
            await m.reply(
                '❌ No pude obtener la imagen.'
            )
        } catch {}

    } finally {
        memoria.activos.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [
    'img',
    'img <búsqueda>',
    'img otra',
    'img random',
    'jpg',
    'randomimg',
    'menuimg'
]

handler.tags = [
    'tools',
    'internet'
]

handler.command =
    /^(img|jpg|randomimg|menuimg)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
