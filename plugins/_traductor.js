/**
 * 📂 plugins/_traductor.js
 * 🤖 WHATSAPP-BOT
 *
 * 🌐 TRADUCTOR ULTRA V2.2
 * MULTI ENGINE EDITION
 *
 * Google Translate
 * Microsoft Translator (API opcional)
 * LibreTranslate
 * MyMemory
 *
 * ⚡ Caché inteligente
 * 🎨 Imágenes premium
 * 🔄 Respaldo automático
 * 🛡️ Protección HTTP 429
 * 👥 Exclusivamente grupos
 */

import fetch from 'node-fetch'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { createHash, randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxTexto: 4000,
    maxConcurrent: 5,

    timeout: 12000,

    cacheDuration: 900000,
    maxCache: 300,

    pausa429: 300000,
    pausaError: 30000,

    enviarImagen: true,
    mostrarOriginal: true,
    reacciones: true,
    mostrarErrores: true,
    mostrarMotor: false,

    google: true,
    microsoft: true,
    libreTranslate: true,
    myMemory: true,

    microsoftKey:
        process.env.MICROSOFT_TRANSLATOR_KEY || '',

    microsoftRegion:
        process.env.MICROSOFT_TRANSLATOR_REGION || '',

    libreURL:
        process.env.LIBRETRANSLATE_URL ||
        'https://translate.argosopentech.com',

    libreKey:
        process.env.LIBRETRANSLATE_KEY || ''
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.traductor.v22'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        cache: new Map(),
        proveedores: new Map(),
        temas: new Map()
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
// 🌍 IDIOMAS
// ============================================================

const idiomas = {
    af: 'Afrikáans',
    sq: 'Albanés',
    am: 'Amárico',
    ar: 'Árabe',
    hy: 'Armenio',
    az: 'Azerbaiyano',
    eu: 'Vasco',
    be: 'Bielorruso',
    bn: 'Bengalí',
    bs: 'Bosnio',
    bg: 'Búlgaro',
    ca: 'Catalán',
    ceb: 'Cebuano',
    zh: 'Chino',
    'zh-cn': 'Chino simplificado',
    'zh-tw': 'Chino tradicional',
    co: 'Corso',
    hr: 'Croata',
    cs: 'Checo',
    da: 'Danés',
    nl: 'Neerlandés',
    en: 'Inglés',
    eo: 'Esperanto',
    et: 'Estonio',
    fi: 'Finlandés',
    fr: 'Francés',
    fy: 'Frisón',
    gl: 'Gallego',
    ka: 'Georgiano',
    de: 'Alemán',
    el: 'Griego',
    gu: 'Guyaratí',
    ht: 'Criollo haitiano',
    ha: 'Hausa',
    haw: 'Hawaiano',
    he: 'Hebreo',
    hi: 'Hindi',
    hmn: 'Hmong',
    hu: 'Húngaro',
    is: 'Islandés',
    ig: 'Igbo',
    id: 'Indonesio',
    ga: 'Irlandés',
    it: 'Italiano',
    ja: 'Japonés',
    jv: 'Javanés',
    kn: 'Canarés',
    kk: 'Kazajo',
    km: 'Jemer',
    rw: 'Kinyarwanda',
    ko: 'Coreano',
    ku: 'Kurdo',
    ky: 'Kirguís',
    lo: 'Lao',
    la: 'Latín',
    lv: 'Letón',
    lt: 'Lituano',
    lb: 'Luxemburgués',
    mk: 'Macedonio',
    mg: 'Malgache',
    ms: 'Malayo',
    ml: 'Malayalam',
    mt: 'Maltés',
    mi: 'Maorí',
    mr: 'Maratí',
    mn: 'Mongol',
    my: 'Birmano',
    ne: 'Nepalí',
    no: 'Noruego',
    ny: 'Chichewa',
    or: 'Odia',
    ps: 'Pastún',
    fa: 'Persa',
    pl: 'Polaco',
    pt: 'Portugués',
    pa: 'Punyabí',
    ro: 'Rumano',
    ru: 'Ruso',
    sm: 'Samoano',
    gd: 'Gaélico escocés',
    sr: 'Serbio',
    st: 'Sesotho',
    sn: 'Shona',
    sd: 'Sindhi',
    si: 'Cingalés',
    sk: 'Eslovaco',
    sl: 'Esloveno',
    so: 'Somalí',
    es: 'Español',
    su: 'Sundanés',
    sw: 'Suajili',
    sv: 'Sueco',
    tl: 'Filipino',
    tg: 'Tayiko',
    ta: 'Tamil',
    tt: 'Tártaro',
    te: 'Telugu',
    th: 'Tailandés',
    tr: 'Turco',
    tk: 'Turcomano',
    uk: 'Ucraniano',
    ur: 'Urdu',
    ug: 'Uigur',
    uz: 'Uzbeko',
    vi: 'Vietnamita',
    cy: 'Galés',
    xh: 'Xhosa',
    yi: 'Yidis',
    yo: 'Yoruba',
    zu: 'Zulú',
    gn: 'Guaraní',
    qu: 'Quechua',
    ay: 'Aimara',
    ln: 'Lingala',
    om: 'Oromo',
    ti: 'Tigriña',
    sa: 'Sánscrito',
    bho: 'Bhojpuri',
    doi: 'Dogri',
    gom: 'Konkaní',
    mai: 'Maithili',
    mni: 'Manipuri',
    lus: 'Mizo',
    nso: 'Sepedi',
    ts: 'Tsonga',
    ak: 'Twi',
    ee: 'Ewe',
    kri: 'Krio',
    dv: 'Divehi'
}

// ============================================================
// 🚩 BANDERAS
// ============================================================

const banderas = {
    es: '🇪🇸',
    en: '🇬🇧',
    pt: '🇧🇷',
    fr: '🇫🇷',
    it: '🇮🇹',
    de: '🇩🇪',
    ja: '🇯🇵',
    ru: '🇷🇺',
    ko: '🇰🇷',
    zh: '🇨🇳',
    'zh-cn': '🇨🇳',
    'zh-tw': '🇹🇼',
    ar: '🇸🇦',
    pl: '🇵🇱',
    uk: '🇺🇦',
    tr: '🇹🇷',
    el: '🇬🇷',
    nl: '🇳🇱',
    sv: '🇸🇪',
    no: '🇳🇴',
    fi: '🇫🇮',
    da: '🇩🇰',
    hi: '🇮🇳',
    th: '🇹🇭',
    vi: '🇻🇳',
    ro: '🇷🇴',
    he: '🇮🇱',
    id: '🇮🇩',
    gn: '🇵🇾',
    qu: '🇵🇪',
    ay: '🇧🇴'
}

// ============================================================
// 🔄 ALIAS
// ============================================================

const alias = {
    castellano: 'es',
    spanish: 'es',
    english: 'en',
    ingles: 'en',
    portugues: 'pt',
    portuguese: 'pt',
    brasil: 'pt',
    brasileno: 'pt',
    'pt-br': 'pt',
    french: 'fr',
    frances: 'fr',
    italian: 'it',
    german: 'de',
    aleman: 'de',
    japanese: 'ja',
    japones: 'ja',
    russian: 'ru',
    korean: 'ko',
    chinese: 'zh',
    mandarin: 'zh-cn',
    arabic: 'ar',
    arabe: 'ar',
    polish: 'pl',
    turkish: 'tr',
    holandes: 'nl',
    dutch: 'nl',
    euskera: 'eu',
    hebrew: 'he',
    iw: 'he',
    tagalo: 'tl',
    'zh-hans': 'zh-cn',
    'zh-hant': 'zh-tw'
}

// ============================================================
// 💬 FRASES
// ============================================================

const FRASES = [
    'Un mundo sin barreras.',
    'Las palabras también viajan.',
    'Conectando culturas.',
    'El idioma no es un límite.',
    'Entendiendo el mundo.',
    'Una traducción, nuevas posibilidades.',
    'Las palabras unen personas.',
    'Comunicarse es conectar.',
    'El mundo habla muchos idiomas.',
    'Tu mensaje, en otro idioma.',
    'Traduciendo fronteras.',
    'Cada idioma cuenta una historia.',
    'La comunicación no tiene fronteras.',
    'Diferentes idiomas, mismas emociones.',
    'Una nueva forma de entendernos.',
    'Conectando palabras y personas.',
    'Explorando nuevos idiomas.',
    'Las ideas no tienen fronteras.',
    'Tu puente hacia el mundo.',
    'El conocimiento habla todos los idiomas.'
]

// ============================================================
// 🎨 TEMAS PREMIUM
// ============================================================

const TEMAS = [
    ['#070e21', '#183b60', '#22d3ee', '#10243a'],
    ['#100820', '#38205d', '#c084fc', '#24143c'],
    ['#041b15', '#12513c', '#34d399', '#10352a'],
    ['#210c0c', '#612626', '#fb7185', '#351719'],
    ['#181204', '#514018', '#fbbf24', '#302610']
]

// ============================================================
// 🧹 UTILIDADES
// ============================================================

function normalizar(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

function limpiarTexto(texto) {
    return String(texto || '')
        .replace(/\r\n?/g, '\n')
        .replace(
            /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g,
            ''
        )
        .trim()
}

function resolverIdioma(texto) {
    const valor = normalizar(texto)

    if (
        Object.prototype.hasOwnProperty.call(
            idiomas, valor
        )
    ) {
        return valor
    }

    if (
        Object.prototype.hasOwnProperty.call(
            alias, valor
        )
    ) {
        return alias[valor]
    }

    for (const [codigo, nombre] of Object.entries(idiomas)) {
        if (normalizar(nombre) === valor) {
            return codigo
        }
    }

    return null
}

function nombreIdioma(codigo) {
    const id = String(codigo || '').toLowerCase()

    if (id === 'auto') return 'Automático'
    if (id === 'unknown') return 'Desconocido'
    if (id === 'iw') return 'Hebreo'

    return idiomas[id] ||
        id.toUpperCase() ||
        'Desconocido'
}

function nombreCompleto(codigo) {
    return `${banderas[codigo] || '🌐'} ${nombreIdioma(codigo)}`
}

function obtenerCitado(m) {
    if (!m.quoted) return ''

    const q = m.quoted

    const msg =
        q.msg && typeof q.msg === 'object'
            ? q.msg
            : {}

    return limpiarTexto(
        q.text ||
        q.caption ||
        msg.text ||
        msg.caption ||
        (
            typeof q.msg === 'string'
                ? q.msg
                : ''
        )
    )
}

function crearError(codigo, status = 0) {
    const error = new Error(codigo)

    error.code = codigo
    error.status = status

    return error
}

// ============================================================
// 🌐 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {
    if (!CONFIG.reacciones || !m.key) return

    let timer

    try {
        await Promise.race([
            conn.sendMessage(m.chat, {
                react: {
                    text: emoji,
                    key: m.key
                }
            }),

            new Promise(resolve => {
                timer = setTimeout(resolve, 3000)
            })
        ])
    } catch {
    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// 🔇 CONSOLA LIMPIA
// ============================================================

function logError(motor, error) {
    if (!CONFIG.mostrarErrores) return

    console.error(
        `[TRADUCTOR-V2.2] ${motor} |`,
        error.status ||
        error.code ||
        error.name ||
        'ERROR'
    )
}

// ============================================================
// 🛡️ CONTROL DE PROVEEDORES
// ============================================================

function disponible(motor) {
    const vence =
        memoria.proveedores.get(motor) || 0

    return Date.now() >= vence
}

function pausarMotor(motor, error) {
    let pausa = 0

    if (error.status === 429) {
        pausa = CONFIG.pausa429

        if (Number.isFinite(error.retryAfter)) {
            pausa = Math.max(
                pausa,
                error.retryAfter
            )
        }

    } else if (
        error.status === 401 ||
        error.status === 403
    ) {
        pausa = CONFIG.pausa429

    } else if (
        error.status >= 500 ||
        error.name === 'AbortError' ||
        !error.status
    ) {
        pausa = CONFIG.pausaError
    }

    if (pausa > 0) {
        memoria.proveedores.set(
            motor,
            Date.now() + pausa
        )
    }
}

// ============================================================
// 🧠 CACHÉ
// ============================================================

function claveCache(texto, origen, destino) {
    return createHash('sha256')
        .update(
            origen + '\0' +
            destino + '\0' +
            texto
        )
        .digest('hex')
}

function obtenerCache(clave) {
    const dato = memoria.cache.get(clave)

    if (!dato) return null

    if (dato.vence <= Date.now()) {
        memoria.cache.delete(clave)
        return null
    }

    return { ...dato.resultado }
}

function guardarCache(clave, resultado) {
    memoria.cache.delete(clave)

    memoria.cache.set(clave, {
        resultado: { ...resultado },
        vence: Date.now() + CONFIG.cacheDuration
    })

    while (memoria.cache.size > CONFIG.maxCache) {
        memoria.cache.delete(
            memoria.cache.keys().next().value
        )
    }
}

function limpiarCache() {
    const ahora = Date.now()

    for (const [clave, dato] of memoria.cache) {
        if (dato.vence <= ahora) {
            memoria.cache.delete(clave)
        }
    }
}

// ============================================================
// 🔎 INTERPRETAR COMANDO
// ============================================================

function interpretarEntrada(entrada, citado) {
    const texto = limpiarTexto(entrada)

    const base = {
        origen: 'auto',
        destino: 'es',
        detectar: false,
        texto: texto || citado
    }

    if (!texto) return base

    // .trad en>es Hello

    const direccion = texto.match(
        /^([a-z-]{2,12})>([a-z-]{2,12})(?:\s+|$)/i
    )

    if (direccion) {
        const origen =
            direccion[1].toLowerCase() === 'auto'
                ? 'auto'
                : resolverIdioma(direccion[1])

        const destino =
            resolverIdioma(direccion[2])

        if (!origen || !destino) {
            throw crearError('IDIOMA_INVALIDO')
        }

        return {
            origen,
            destino,
            detectar: false,
            texto:
                limpiarTexto(
                    texto.slice(direccion[0].length)
                ) || citado
        }
    }

    // .trad detectar Hello

    const deteccion = texto.match(
        /^(detectar|detect|idioma)(?:\s+|$)/i
    )

    if (deteccion) {
        return {
            ...base,
            detectar: true,
            texto:
                limpiarTexto(
                    texto.slice(deteccion[0].length)
                ) || citado
        }
    }

    const palabras = Array.from(
        texto.matchAll(/\S+/g)
    )

    for (
        let cantidad = Math.min(3, palabras.length);
        cantidad >= 1;
        cantidad--
    ) {
        const candidato = palabras
            .slice(0, cantidad)
            .map(p => p[0])
            .join(' ')

        const idioma = resolverIdioma(candidato)

        if (!idioma) continue

        const ultima = palabras[cantidad - 1]

        return {
            ...base,
            destino: idioma,
            texto:
                limpiarTexto(
                    texto.slice(
                        ultima.index + ultima[0].length
                    )
                ) || citado
        }
    }

    return base
}

// ============================================================
// 🌐 SOLICITUD HTTP SEGURA
// ============================================================

async function solicitarJSON(url, opciones = {}) {
    const controller = new AbortController()

    const timer = setTimeout(() => {
        controller.abort()
    }, CONFIG.timeout)

    try {
        const respuesta = await fetch(url, {
            ...opciones,

            signal: controller.signal,
            size: 2 * 1024 * 1024,
            redirect: 'error'
        })

        if (!respuesta.ok) {
            const error = crearError(
                'HTTP_ERROR',
                respuesta.status
            )

            const retry =
                respuesta.headers.get('retry-after')

            if (retry) {
                const segundos = Number(retry)

                if (Number.isFinite(segundos)) {
                    error.retryAfter =
                        Math.max(0, segundos * 1000)

                } else {
                    const fecha = Date.parse(retry)

                    if (Number.isFinite(fecha)) {
                        error.retryAfter =
                            Math.max(0, fecha - Date.now())
                    }
                }
            }

            throw error
        }

        return await respuesta.json()

    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// 🌍 MOTOR 1 — GOOGLE ORIGINAL
// ============================================================

async function traducirGoogle(
    texto,
    origen,
    destino
) {
    const target =
        destino === 'zh'
            ? 'zh-CN'
            : destino

    const url =
        'https://translate.googleapis.com/translate_a/single' +
        '?client=gtx' +
        `&sl=${encodeURIComponent(origen)}` +
        `&tl=${encodeURIComponent(target)}` +
        '&dt=t' +
        `&q=${encodeURIComponent(texto)}`

    const data = await solicitarJSON(url)

    if (
        !Array.isArray(data) ||
        !Array.isArray(data[0])
    ) {
        throw crearError('RESPUESTA_INVALIDA')
    }

    const traduccion = data[0]
        .map(parte =>
            Array.isArray(parte) &&
            typeof parte[0] === 'string'
                ? parte[0]
                : ''
        )
        .join('')
        .trim()

    if (!traduccion) {
        throw crearError('TRADUCCION_VACIA')
    }

    return {
        traduccion,

        origen:
            typeof data[2] === 'string'
                ? data[2].toLowerCase()
                : origen,

        destino,
        servicio: 'Google Translate'
    }
}

// ============================================================
// 🌍 MOTOR 2 — MICROSOFT TRANSLATOR
// API oficial. Solo se activa si existe una clave.
// ============================================================

function codigoMicrosoft(codigo) {
    const equivalencias = {
        zh: 'zh-Hans',
        'zh-cn': 'zh-Hans',
        'zh-tw': 'zh-Hant',
        tl: 'fil',
        no: 'nb'
    }

    return equivalencias[codigo] || codigo
}

async function traducirMicrosoft(
    texto,
    origen,
    destino
) {
    const params = new URLSearchParams({
        'api-version': '3.0',
        to: codigoMicrosoft(destino)
    })

    if (origen !== 'auto') {
        params.set(
            'from',
            codigoMicrosoft(origen)
        )
    }

    const headers = {
        'Content-Type': 'application/json',
        'Ocp-Apim-Subscription-Key':
            CONFIG.microsoftKey
    }

    if (CONFIG.microsoftRegion) {
        headers['Ocp-Apim-Subscription-Region'] =
            CONFIG.microsoftRegion
    }

    const data = await solicitarJSON(
        'https://api.cognitive.microsofttranslator.com/translate?' +
        params.toString(),
        {
            method: 'POST',
            headers,
            body: JSON.stringify([
                { Text: texto }
            ])
        }
    )

    const item =
        Array.isArray(data)
            ? data[0]
            : null

    const resultado =
        item &&
        Array.isArray(item.translations)
            ? item.translations[0]
            : null

    if (
        !resultado ||
        typeof resultado.text !== 'string' ||
        !resultado.text.trim()
    ) {
        throw crearError('RESPUESTA_INVALIDA')
    }

    const detectado =
        item.detectedLanguage &&
        item.detectedLanguage.language

    return {
        traduccion: resultado.text.trim(),

        origen:
            resolverIdioma(detectado) ||
            detectado ||
            origen,

        destino,
        servicio: 'Microsoft Translator'
    }
}

// ============================================================
// 🌍 MOTOR 3 — LIBRETRANSLATE
// ============================================================

function codigoLibre(codigo) {
    const equivalencias = {
        'zh-cn': 'zh',
        'zh-tw': 'zt'
    }

    return equivalencias[codigo] || codigo
}

async function traducirLibre(
    texto,
    origen,
    destino
) {
    const body = {
        q: texto,
        source: codigoLibre(origen),
        target: codigoLibre(destino),
        format: 'text'
    }

    if (CONFIG.libreKey) {
        body.api_key = CONFIG.libreKey
    }

    const data = await solicitarJSON(
        CONFIG.libreURL.replace(/\/+$/, '') +
        '/translate',
        {
            method: 'POST',

            headers: {
                'Content-Type': 'application/json'
            },

            body: JSON.stringify(body)
        }
    )

    if (
        !data ||
        typeof data.translatedText !== 'string' ||
        !data.translatedText.trim()
    ) {
        throw crearError('RESPUESTA_INVALIDA')
    }

    const detectado =
        data.detectedLanguage &&
        data.detectedLanguage.language

    return {
        traduccion: data.translatedText.trim(),
        origen: detectado || origen,
        destino,
        servicio: 'LibreTranslate'
    }
}

// ============================================================
// 🧠 DETECCIÓN LOCAL BÁSICA
//
// Solo reconoce escrituras o palabras características.
// Si no hay suficiente evidencia, devuelve null.
// ============================================================

function detectarLocal(texto) {
    const valor = normalizar(texto)

    if (/[\u3040-\u30ff]/u.test(texto)) {
        return 'ja'
    }

    if (/[\uac00-\ud7af]/u.test(texto)) {
        return 'ko'
    }

    if (/[\u0370-\u03ff]/u.test(texto)) {
        return 'el'
    }

    if (/[\u0590-\u05ff]/u.test(texto)) {
        return 'he'
    }

    if (/[\u0e00-\u0e7f]/u.test(texto)) {
        return 'th'
    }

    if (/[іїєґ]/iu.test(texto)) {
        return 'uk'
    }

    if (/[ыэёъ]/iu.test(texto)) {
        return 'ru'
    }

    const patrones = {
        es: [
            'hola',
            'buenos dias',
            'buenas noches',
            'como estas',
            'muchas gracias',
            'te quiero',
            'hasta manana',
            'por favor'
        ],

        en: [
            'hello',
            'good morning',
            'good night',
            'how are you',
            'thank you',
            'i love you',
            'my friend',
            'see you',
            'please'
        ],

        pt: [
            'ola',
            'bom dia',
            'boa noite',
            'obrigado',
            'obrigada',
            'tudo bem',
            'voce',
            'saudade'
        ],

        it: [
            'ciao',
            'buongiorno',
            'buonanotte',
            'grazie',
            'come stai',
            'ti amo',
            'arrivederci'
        ],

        fr: [
            'bonjour',
            'bonsoir',
            'merci',
            'comment allez',
            'je aime',
            'je t aime',
            'au revoir',
            'beaucoup'
        ],

        de: [
            'hallo',
            'guten morgen',
            'gute nacht',
            'danke',
            'wie geht',
            'ich liebe',
            'auf wiedersehen'
        ],

        pl: [
            'dzien dobry',
            'czesc',
            'dziekuje',
            'dobranoc',
            'kocham cie',
            'jak sie masz'
        ],

        tr: [
            'merhaba',
            'gunaydin',
            'iyi geceler',
            'tesekkur',
            'nasilsin'
        ]
    }

    const limpio = valor
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()

    const contenido = ` ${limpio} `

    const puntuaciones = []

    for (const [idioma, palabras] of Object.entries(patrones)) {
        let puntos = 0

        for (const palabra of palabras) {
            if (
                contenido.includes(
                    ` ${palabra} `
                )
            ) {
                puntos += palabra.includes(' ')
                    ? 3
                    : 1
            }
        }

        if (puntos > 0) {
            puntuaciones.push({
                idioma,
                puntos
            })
        }
    }

    puntuaciones.sort(
        (a, b) => b.puntos - a.puntos
    )

    if (!puntuaciones.length) {
        return null
    }

    const primero = puntuaciones[0]
    const segundo = puntuaciones[1]

    if (
        segundo &&
        primero.puntos === segundo.puntos
    ) {
        return null
    }

    if (
        primero.puntos < 2 &&
        limpio.split(/\s+/).length > 3
    ) {
        return null
    }

    return primero.idioma
}

// ============================================================
// 📝 DECODIFICAR ENTIDADES HTML
// ============================================================

function decodificarHTML(texto) {
    return String(texto || '')
        .replace(
            /&#(x[0-9a-f]+|\d+);/gi,
            (original, codigo) => {
                const numero =
                    codigo[0].toLowerCase() === 'x'
                        ? parseInt(codigo.slice(1), 16)
                        : Number(codigo)

                if (
                    !Number.isInteger(numero) ||
                    numero < 0 ||
                    numero > 0x10ffff ||
                    (
                        numero >= 0xd800 &&
                        numero <= 0xdfff
                    )
                ) {
                    return original
                }

                return String.fromCodePoint(numero)
            }
        )
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
}

// ============================================================
// 🌍 MOTOR 4 — MYMEMORY
// Gratuito para consultas pequeñas.
// ============================================================

async function traducirMyMemory(
    texto,
    origen,
    destino
) {
    const idiomaOrigen =
        origen === 'auto'
            ? detectarLocal(texto)
            : origen

    if (!idiomaOrigen) {
        throw crearError('ORIGEN_DESCONOCIDO')
    }

    if (
        Buffer.byteLength(texto, 'utf8') > 500
    ) {
        throw crearError('TEXTO_DEMASIADO_LARGO')
    }

    if (idiomaOrigen === destino) {
        return {
            traduccion: texto,
            origen: idiomaOrigen,
            destino,
            servicio: 'Local',

            aproximado: origen === 'auto'
        }
    }

    const target =
        destino === 'zh'
            ? 'zh-CN'
            : destino

    const params = new URLSearchParams({
        q: texto,

        langpair:
            idiomaOrigen + '|' + target
    })

    const data = await solicitarJSON(
        'https://api.mymemory.translated.net/get?' +
        params.toString()
    )

    if (!data) {
        throw crearError('RESPUESTA_INVALIDA')
    }

    const status = Number(data.responseStatus)

    if (
        data.quotaFinished === true ||
        status === 429
    ) {
        throw crearError('CUOTA_AGOTADA', 429)
    }

    if (
        status !== 200 ||
        !data.responseData ||
        typeof data.responseData.translatedText !== 'string'
    ) {
        throw crearError(
            'RESPUESTA_INVALIDA',
            status || 0
        )
    }

    const traduccion = decodificarHTML(
        data.responseData.translatedText
    ).trim()

    if (
        !traduccion ||
        /MYMEMORY WARNING|YOU USED ALL AVAILABLE FREE TRANSLATIONS/i
            .test(traduccion)
    ) {
        throw crearError('TRADUCCION_INVALIDA')
    }

    return {
        traduccion,
        origen: idiomaOrigen,
        destino,
        servicio: 'MyMemory',

        aproximado: origen === 'auto'
    }
}

// ============================================================
// ⚡ MOTOR INTELIGENTE
// ============================================================

async function traducirSeguro(
    texto,
    origen,
    destino
) {
    const clave = claveCache(
        texto,
        origen,
        destino
    )

    const cache = obtenerCache(clave)

    if (cache) return cache

    if (
        origen !== 'auto' &&
        origen === destino
    ) {
        return {
            traduccion: texto,
            origen,
            destino,
            servicio: 'Local'
        }
    }

    const motores = [
        {
            nombre: 'Google',
            activo: CONFIG.google,
            ejecutar: traducirGoogle
        },
        {
            nombre: 'Microsoft',

            activo:
                CONFIG.microsoft &&
                Boolean(CONFIG.microsoftKey),

            ejecutar: traducirMicrosoft
        },
        {
            nombre: 'LibreTranslate',
            activo: CONFIG.libreTranslate,
            ejecutar: traducirLibre
        },
        {
            nombre: 'MyMemory',

            activo:
                CONFIG.myMemory &&
                Buffer.byteLength(texto, 'utf8') <= 500 &&
                (
                    origen !== 'auto' ||
                    Boolean(detectarLocal(texto))
                ),

            ejecutar: traducirMyMemory
        }
    ]

    for (const motor of motores) {
        if (!motor.activo) continue

        if (!disponible(motor.nombre)) {
            continue
        }

        try {
            const resultado = await motor.ejecutar(
                texto,
                origen,
                destino
            )

            if (
                !resultado ||
                typeof resultado.traduccion !== 'string' ||
                !resultado.traduccion.trim()
            ) {
                throw crearError(
                    'TRADUCCION_INVALIDA'
                )
            }

            memoria.proveedores.delete(
                motor.nombre
            )

            guardarCache(
                clave,
                resultado
            )

            return resultado

        } catch (error) {
            logError(
                motor.nombre,
                error
            )

            pausarMotor(
                motor.nombre,
                error
            )
        }
    }

    throw crearError('MOTORES_NO_DISPONIBLES')
}

// ============================================================
// 🎨 RECTÁNGULOS REDONDEADOS
// ============================================================

function rectRedondeado(
    ctx, x, y, w, h, radio
) {
    const r = Math.min(
        radio,
        w / 2,
        h / 2
    )

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)

    ctx.quadraticCurveTo(
        x + w, y,
        x + w, y + r
    )

    ctx.lineTo(x + w, y + h - r)

    ctx.quadraticCurveTo(
        x + w, y + h,
        x + w - r, y + h
    )

    ctx.lineTo(x + r, y + h)

    ctx.quadraticCurveTo(
        x, y + h,
        x, y + h - r
    )

    ctx.lineTo(x, y + r)

    ctx.quadraticCurveTo(
        x, y,
        x + r, y
    )

    ctx.closePath()
}

// ============================================================
// 📝 AJUSTAR TEXTO
// ============================================================

function ajustarTexto(ctx, texto, ancho) {
    const caracteres = Array.from(
        String(texto || '')
    )

    if (
        ctx.measureText(
            caracteres.join('')
        ).width <= ancho
    ) {
        return caracteres.join('')
    }

    while (
        caracteres.length &&
        ctx.measureText(
            caracteres.join('') + '…'
        ).width > ancho
    ) {
        caracteres.pop()
    }

    return caracteres.join('') + '…'
}

function dividirLineas(
    ctx,
    texto,
    ancho,
    maxLineas
) {
    const lineas = []

    for (const parrafo of texto.split('\n')) {
        if (!parrafo) {
            lineas.push('')
            continue
        }

        let linea = ''

        for (const palabra of parrafo.split(/\s+/)) {
            const prueba =
                linea
                    ? linea + ' ' + palabra
                    : palabra

            if (
                ctx.measureText(prueba).width <= ancho
            ) {
                linea = prueba
                continue
            }

            if (linea) {
                lineas.push(linea)
                linea = ''
            }

            if (
                ctx.measureText(palabra).width <= ancho
            ) {
                linea = palabra
                continue
            }

            for (const letra of Array.from(palabra)) {
                if (
                    linea &&
                    ctx.measureText(
                        linea + letra
                    ).width > ancho
                ) {
                    lineas.push(linea)
                    linea = letra

                } else {
                    linea += letra
                }
            }
        }

        if (linea) {
            lineas.push(linea)
        }
    }

    if (lineas.length > maxLineas) {
        const resultado = lineas.slice(
            0,
            maxLineas
        )

        resultado[maxLineas - 1] =
            ajustarTexto(
                ctx,
                resultado[maxLineas - 1] + '…',
                ancho
            )

        return resultado
    }

    return lineas.length
        ? lineas
        : ['']
}

// ============================================================
// 🌐 DIBUJAR GLOBO
// ============================================================

function dibujarGlobo(
    ctx,
    x,
    y,
    radio,
    color
) {
    ctx.save()

    ctx.strokeStyle = color
    ctx.lineWidth = 3

    ctx.beginPath()
    ctx.arc(x, y, radio, 0, Math.PI * 2)
    ctx.stroke()

    ctx.beginPath()

    ctx.ellipse(
        x, y,
        radio * 0.45,
        radio,
        0,
        0,
        Math.PI * 2
    )

    ctx.stroke()

    for (const altura of [-0.5, 0, 0.5]) {
        const yy = y + radio * altura

        const ancho =
            radio *
            Math.sqrt(1 - altura * altura)

        ctx.beginPath()
        ctx.moveTo(x - ancho, yy)
        ctx.lineTo(x + ancho, yy)
        ctx.stroke()
    }

    ctx.restore()
}

// ============================================================
// 🎨 SELECCIONAR TEMA SIN REPETICIONES CONSECUTIVAS
// ============================================================

function obtenerTema(grupo) {
    const anterior = memoria.temas.get(grupo)

    const opciones = TEMAS
        .map((_, i) => i)
        .filter(i => i !== anterior)

    const indice =
        opciones[randomInt(opciones.length)]

    memoria.temas.delete(grupo)
    memoria.temas.set(grupo, indice)

    while (memoria.temas.size > 1000) {
        memoria.temas.delete(
            memoria.temas.keys().next().value
        )
    }

    return TEMAS[indice]
}

// ============================================================
// 🎨 TARJETA PREMIUM
// ============================================================

function crearTarjeta(
    original,
    resultado,
    grupo
) {
    const [
        fondo1,
        fondo2,
        acento,
        panel
    ] = obtenerTema(grupo)

    const frase =
        FRASES[randomInt(FRASES.length)]

    const medida = createCanvas(
        1000,
        100
    ).getContext('2d')

    medida.font =
        '32px Roboto, sans-serif'

    const lineasOriginal = dividirLineas(
        medida,
        original,
        810,
        8
    )

    medida.font =
        'bold 34px Roboto, sans-serif'

    const lineasTraduccion = dividirLineas(
        medida,
        resultado.traduccion,
        810,
        10
    )

    const altoOriginal =
        105 + lineasOriginal.length * 43

    const altoTraduccion =
        105 + lineasTraduccion.length * 46

    const ancho = 1000

    const alto =
        590 +
        altoOriginal +
        altoTraduccion

    const canvas = createCanvas(
        ancho,
        alto
    )

    const ctx = canvas.getContext('2d')

    // Fondo degradado.

    const gradiente = ctx.createLinearGradient(
        0, 0,
        ancho, alto
    )

    gradiente.addColorStop(0, fondo1)
    gradiente.addColorStop(1, fondo2)

    ctx.fillStyle = gradiente
    ctx.fillRect(0, 0, ancho, alto)

    // Decoración.

    ctx.globalAlpha = 0.08
    ctx.strokeStyle = acento
    ctx.lineWidth = 2

    for (let r = 100; r <= 500; r += 60) {
        ctx.beginPath()

        ctx.arc(
            900, 100,
            r,
            0, Math.PI * 2
        )

        ctx.stroke()
    }

    ctx.globalAlpha = 1

    // Marco.

    rectRedondeado(
        ctx,
        25, 25,
        ancho - 50,
        alto - 50,
        35
    )

    ctx.strokeStyle = acento
    ctx.lineWidth = 2
    ctx.stroke()

    // Encabezado.

    ctx.textAlign = 'center'
    ctx.fillStyle = acento
    ctx.font = 'bold 25px Roboto, sans-serif'

    ctx.fillText(
        'WHATSAPP-BOT',
        500, 70
    )

    dibujarGlobo(
        ctx,
        500, 135,
        40,
        acento
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 52px Roboto, sans-serif'

    ctx.fillText(
        'TRADUCTOR ULTRA',
        500, 240
    )

    ctx.fillStyle = '#cbd5e1'
    ctx.font = '24px Roboto, sans-serif'

    ctx.fillText(
        'MULTI ENGINE EDITION',
        500, 280
    )

    // Idioma de origen.

    rectRedondeado(
        ctx,
        65, 310,
        390, 90,
        20
    )

    ctx.fillStyle = panel
    ctx.fill()

    ctx.fillStyle = '#cbd5e1'
    ctx.font = '20px Roboto, sans-serif'

    ctx.fillText(
        'ORIGEN',
        260, 340
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 30px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(
            ctx,
            nombreIdioma(resultado.origen),
            350
        ),
        260, 377
    )

    // Flecha.

    ctx.strokeStyle = acento
    ctx.lineWidth = 5

    ctx.beginPath()
    ctx.moveTo(475, 355)
    ctx.lineTo(525, 355)
    ctx.lineTo(510, 340)
    ctx.moveTo(525, 355)
    ctx.lineTo(510, 370)
    ctx.stroke()

    // Idioma de destino.

    rectRedondeado(
        ctx,
        545, 310,
        390, 90,
        20
    )

    ctx.fillStyle = panel
    ctx.fill()

    ctx.fillStyle = '#cbd5e1'
    ctx.font = '20px Roboto, sans-serif'

    ctx.fillText(
        'DESTINO',
        740, 340
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 30px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(
            ctx,
            nombreIdioma(resultado.destino),
            350
        ),
        740, 377
    )

    // Original.

    let y = 425

    rectRedondeado(
        ctx,
        65, y,
        870,
        altoOriginal,
        22
    )

    ctx.fillStyle = panel
    ctx.fill()

    ctx.textAlign = 'left'
    ctx.fillStyle = '#cbd5e1'
    ctx.font = 'bold 22px Roboto, sans-serif'

    ctx.fillText(
        'TEXTO ORIGINAL',
        95, y + 40
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = '32px Roboto, sans-serif'

    lineasOriginal.forEach((linea, i) => {
        ctx.fillText(
            linea,
            95,
            y + 85 + i * 43
        )
    })

    // Traducción.

    y += altoOriginal + 20

    rectRedondeado(
        ctx,
        65, y,
        870,
        altoTraduccion,
        22
    )

    ctx.fillStyle = panel
    ctx.fill()

    ctx.strokeStyle = acento
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = acento
    ctx.font = 'bold 22px Roboto, sans-serif'

    ctx.fillText(
        'TRADUCCIÓN',
        95, y + 40
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 34px Roboto, sans-serif'

    lineasTraduccion.forEach((linea, i) => {
        ctx.fillText(
            linea,
            95,
            y + 85 + i * 46
        )
    })

    // Pie de imagen.

    ctx.textAlign = 'center'
    ctx.fillStyle = acento
    ctx.font = 'bold 25px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(ctx, frase, 850),
        500,
        alto - 80
    )

    ctx.fillStyle = '#cbd5e1'
    ctx.font = '20px Roboto, sans-serif'

    ctx.fillText(
        'TRADUCTOR ULTRA V2.2',
        500,
        alto - 45
    )

    return canvas.toBuffer(
        'image/jpeg',
        90
    )
}

// ============================================================
// 📖 MENÚ
// ============================================================

function crearMenu(prefijo) {
    return [
        '╭━━〔 🌐 *TRADUCTOR ULTRA* 〕━━╮',
        '┃',
        '┃ ⚡ Multi Engine V2.2',
        `┃ 🌍 ${Object.keys(idiomas).length} idiomas`,
        '┃ 🎨 Imágenes premium',
        '┃ 🔄 Respaldo automático',
        '┃',
        '┃ 📌 *COMANDOS*',
        '┃',
        `┃ • ${prefijo}trad en Hola amigo`,
        `┃ • ${prefijo}trad italiano Hola`,
        `┃ • ${prefijo}trad Hello friend`,
        `┃ • ${prefijo}trad en>es Hello`,
        `┃ • ${prefijo}trad detectar Hello`,
        `┃ • ${prefijo}trad idiomas`,
        '┃',
        '┃ 💬 *MENSAJES CITADOS*',
        `┃ • ${prefijo}trad`,
        `┃ • ${prefijo}trad en`,
        `┃ • ${prefijo}trad ruso`,
        '┃',
        `┃ 📏 Máximo: ${CONFIG.maxTexto} caracteres`,
        '┃',
        '╰━━━━━━━━━━━━━━━━━━━━╯'
    ].join('\n')
}

function crearListaIdiomas(prefijo) {
    const lista = Object.entries(idiomas)
        .sort(
            (a, b) =>
                a[1].localeCompare(b[1], 'es')
        )
        .map(
            ([codigo, nombre]) =>
                `${banderas[codigo] || '🌐'} *${codigo}* — ${nombre}`
        )

    return [
        '🌐 *IDIOMAS CONFIGURADOS*',
        '',
        `Total: *${lista.length}*`,
        '',
        ...lista,
        '',
        'La disponibilidad depende del motor.',
        '',
        `📌 Ejemplo: ${prefijo}trad en Hola`
    ].join('\n')
}

// ============================================================
// 📊 ESTADO DE MOTORES
// Exclusivamente owners.
// ============================================================

function estadoMotores() {
    const motores = [
        ['Google', CONFIG.google],

        [
            'Microsoft',
            CONFIG.microsoft &&
            Boolean(CONFIG.microsoftKey)
        ],

        ['LibreTranslate', CONFIG.libreTranslate],
        ['MyMemory', CONFIG.myMemory]
    ]

    const lineas = motores.map(
        ([nombre, activo]) => {
            if (!activo) {
                return `⚫ ${nombre}: Desactivado`
            }

            if (disponible(nombre)) {
                return `🟢 ${nombre}: Habilitado`
            }

            const restante = Math.ceil(
                (
                    memoria.proveedores.get(nombre) -
                    Date.now()
                ) / 1000
            )

            return `🟡 ${nombre}: Pausado (${restante}s)`
        }
    )

    return [
        '🌐 *ESTADO DEL TRADUCTOR*',
        '',
        ...lineas,
        '',
        `🧠 Caché: ${memoria.cache.size}`,
        `⚡ Procesando: ${memoria.activos.size}`,
        '',
        'Habilitado no significa disponibilidad verificada.'
    ].join('\n')
}

// ============================================================
// 📤 ENVIAR RESULTADO
// ============================================================

async function enviarResultado(
    conn,
    m,
    original,
    resultado
) {
    const encabezado =
        `🌐 *${nombreCompleto(resultado.origen)} → ${nombreCompleto(resultado.destino)}*`

    const aviso =
        resultado.aproximado
            ? '\n\n🔎 Idioma de origen estimado.'
            : ''

    const motor =
        CONFIG.mostrarMotor
            ? `\n\n⚡ ${resultado.servicio}`
            : ''

    const caption =
        encabezado +
        '\n\n' +
        resultado.traduccion +
        aviso +
        motor

    const usarImagen =
        CONFIG.enviarImagen &&
        original.length <= 1000 &&
        resultado.traduccion.length <= 850

    if (usarImagen) {
        let imagen = null

        try {
            imagen = crearTarjeta(
                original,
                resultado,
                m.chat
            )
        } catch (error) {
            logError('Canvas', error)
        }

        if (imagen) {
            await conn.sendMessage(
                m.chat,
                {
                    image: imagen,
                    caption
                },
                {
                    quoted: m
                }
            )

            return
        }
    }

    const respuesta = [
        '🌐 *TRADUCTOR ULTRA*',
        '',
        encabezado,
        '',
        CONFIG.mostrarOriginal
            ? `📥 *Original:*\n${original}\n`
            : '',
        `📤 *Traducción:*\n${resultado.traduccion}`
    ].filter(Boolean).join('\n')

    await conn.sendMessage(
        m.chat,
        {
            text:
                respuesta +
                aviso +
                motor
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    contexto = {}
) => {
    const conn = contexto.conn

    if (!conn) return

    // Sin mensajes privados.

    if (
        !m.isGroup ||
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) {
        return
    }

    const prefijo =
        contexto.usedPrefix || '.'

    const args =
        Array.isArray(contexto.args)
            ? contexto.args
            : []

    const entrada = limpiarTexto(
        contexto.text ||
        args.join(' ')
    )

    const citado = obtenerCitado(m)
    const opcion = normalizar(entrada)

    // Menú.

    if (
        (!entrada && !citado) ||
        ['menu', 'ayuda', 'help'].includes(opcion)
    ) {
        return m.reply(
            crearMenu(prefijo)
        )
    }

    // Idiomas.

    if (
        ['idiomas', 'langs', 'languages', 'lista']
            .includes(opcion)
    ) {
        return m.reply(
            crearListaIdiomas(prefijo)
        )
    }

    // Diagnóstico para owners.

    if (
        ['estado', 'motores', 'status']
            .includes(opcion)
    ) {
        if (
            !contexto.isOwner &&
            !contexto.isROwner &&
            !m.fromMe
        ) {
            return
        }

        limpiarCache()

        return m.reply(
            estadoMotores()
        )
    }

    let solicitud

    try {
        solicitud = interpretarEntrada(
            entrada,
            citado
        )
    } catch {
        return m.reply(
            '❌ Idioma inválido.\n' +
            `Usá ${prefijo}trad idiomas.`
        )
    }

    const texto = limpiarTexto(
        solicitud.texto
    )

    if (!texto) {
        return m.reply(
            '❌ No hay texto para traducir.\n\n' +
            `Ejemplo: ${prefijo}trad en Hola`
        )
    }

    if (texto.length > CONFIG.maxTexto) {
        return m.reply(
            `❌ Máximo: ${CONFIG.maxTexto} caracteres.`
        )
    }

    limpiarCache()

    const key = m.key || {}

    const usuario = String(
        key.participantAlt ||
        key.participant ||
        m.sender ||
        ''
    )
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (!usuario) return

    const claveUsuario =
        m.chat + ':' + usuario

    // Protección contra solicitudes simultáneas.
    // No aplica cooldown después de traducir.

    if (
        memoria.activos.has(claveUsuario) ||
        memoria.activos.size >= CONFIG.maxConcurrent
    ) {
        await reaccionar(
            conn,
            m,
            '⏳'
        )

        return
    }

    memoria.activos.add(claveUsuario)

    let etapa = 'Traducción'

    try {
        await reaccionar(
            conn,
            m,
            '🌐'
        )

        const resultado = await traducirSeguro(
            texto,
            solicitud.origen,
            solicitud.destino
        )

        etapa = 'Envío'

        if (solicitud.detectar) {
            if (
                resultado.origen === 'auto' ||
                resultado.origen === 'unknown'
            ) {
                await m.reply(
                    '⚠️ No pude identificar el idioma.'
                )

            } else {
                await m.reply(
                    [
                        resultado.aproximado
                            ? '🔎 *IDIOMA ESTIMADO*'
                            : '🔎 *IDIOMA DETECTADO*',
                        '',
                        nombreCompleto(resultado.origen),
                        '',
                        `🔤 Código: *${resultado.origen}*`
                    ].join('\n')
                )
            }

        } else {
            await enviarResultado(
                conn,
                m,
                texto,
                resultado
            )
        }

        await reaccionar(
            conn,
            m,
            '✅'
        )

    } catch (error) {
        logError(
            etapa,
            error
        )

        await reaccionar(
            conn,
            m,
            '❌'
        )

        let mensaje =
            '⚠️ No pude realizar la traducción.'

        if (etapa === 'Envío') {
            mensaje =
                '⚠️ No pude enviar la traducción.'

        } else if (
            solicitud.origen === 'auto'
        ) {
            mensaje +=
                '\n\nProbá indicando el idioma de origen:' +
                `\n${prefijo}trad es>en Hola amigo`

        } else {
            mensaje +=
                '\n\nLos servicios disponibles no respondieron.'
        }

        try {
            await m.reply(mensaje)
        } catch {}

    } finally {
        memoria.activos.delete(
            claveUsuario
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [
    'trad <idioma> <texto>',
    'traducir <idioma> <texto>',
    'translate <idioma> <texto>',
    'trad idiomas',
    'trad detectar <texto>'
]

handler.tags = ['utilidades']

handler.command =
    /^(trad|traducir|translate|traductor|tr|traduceme|tradúceme)$/i

handler.group = true
handler.private = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
