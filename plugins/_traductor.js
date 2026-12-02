/**
 * 📂 plugins/_traductor.js
 * 🤖 WHATSAPP-BOT
 *
 * 🌐 TRADUCTOR ULTRA V2.1
 * ORIGINAL ENGINE EDITION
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
    timeout: 15000,

    cacheDuration: 900000,
    maxCache: 300,

    cooldown: 0,

    enviarImagen: true,
    reacciones: true,
    mostrarOriginal: true,
    mostrarErrores: true,
    debug: false
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.traductor.v21'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        cache: new Map(),
        cooldowns: new Map()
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
// 🌍 IDIOMAS DISPONIBLES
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
    italiano: 'it',
    german: 'de',
    aleman: 'de',
    japanese: 'ja',
    japones: 'ja',
    russian: 'ru',
    ruso: 'ru',
    korean: 'ko',
    coreano: 'ko',
    chinese: 'zh',
    chino: 'zh',
    mandarin: 'zh-cn',
    arabic: 'ar',
    arabe: 'ar',
    polish: 'pl',
    polaco: 'pl',
    turkish: 'tr',
    turco: 'tr',
    holandes: 'nl',
    dutch: 'nl',
    euskera: 'eu',
    hebrew: 'he',
    iw: 'he',
    filipino: 'tl',
    tagalo: 'tl',
    'zh-hans': 'zh-cn',
    'zh-hant': 'zh-tw',
    'chino simplificado': 'zh-cn',
    'chino tradicional': 'zh-tw'
}

// ============================================================
// 🧹 NORMALIZACIÓN
// ============================================================

function normalizar(value) {
    return String(value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

function limpiarTexto(value) {
    return String(value || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
        .trim()
}

function resolverIdioma(value) {
    const nombre = normalizar(value)

    if (
        Object.prototype.hasOwnProperty.call(
            idiomas, nombre
        )
    ) {
        return nombre
    }

    if (
        Object.prototype.hasOwnProperty.call(
            alias, nombre
        )
    ) {
        return alias[nombre]
    }

    for (const [codigo, idioma] of Object.entries(idiomas)) {
        if (normalizar(idioma) === nombre) {
            return codigo
        }
    }

    return null
}

function nombreIdioma(codigo) {
    const id = String(codigo || '').toLowerCase()

    if (id === 'auto') return 'Automático'
    if (id === 'iw') return 'Hebreo'

    return idiomas[id] ||
        id.toUpperCase() ||
        'Desconocido'
}

function nombreCompleto(codigo) {
    return `${banderas[codigo] || '🌐'} ${nombreIdioma(codigo)}`
}

// ============================================================
// 💬 FRASES ALEATORIAS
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
    {
        fondo1: '#070e21',
        fondo2: '#183b60',
        acento: '#22d3ee',
        panel: '#10243a',
        secundario: '#94a3b8'
    },
    {
        fondo1: '#100820',
        fondo2: '#38205d',
        acento: '#c084fc',
        panel: '#24143c',
        secundario: '#c4b5fd'
    },
    {
        fondo1: '#041b15',
        fondo2: '#12513c',
        acento: '#34d399',
        panel: '#10352a',
        secundario: '#a7f3d0'
    },
    {
        fondo1: '#210c0c',
        fondo2: '#612626',
        acento: '#fb7185',
        panel: '#351719',
        secundario: '#fecdd3'
    },
    {
        fondo1: '#181204',
        fondo2: '#514018',
        acento: '#fbbf24',
        panel: '#302610',
        secundario: '#fde68a'
    }
]

// ============================================================
// ⏳ TIMEOUT
// ============================================================

function conTimeout(promesa, tiempo) {
    let timer

    return Promise.race([
        Promise.resolve(promesa),

        new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new Error('TIMEOUT'))
            }, tiempo)
        })

    ]).finally(() => clearTimeout(timer))
}

// ============================================================
// 🌐 REACCIONES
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
            4000
        )
    } catch {}
}

// ============================================================
// 🔇 CONSOLA LIMPIA
// ============================================================

function logError(etapa, error) {
    if (!CONFIG.mostrarErrores) return

    const codigo =
        error &&
        (error.status || error.code || error.name)

    console.error(
        '[TRADUCTOR-V2.1]',
        etapa,
        '|',
        codigo || 'Error desconocido'
    )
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

function limpiarMemoria() {
    const ahora = Date.now()

    for (const [clave, dato] of memoria.cache) {
        if (dato.vence <= ahora) {
            memoria.cache.delete(clave)
        }
    }

    for (const [clave, vence] of memoria.cooldowns) {
        if (vence <= ahora) {
            memoria.cooldowns.delete(clave)
        }
    }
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

// ============================================================
// 👤 IDENTIFICAR USUARIO
// ============================================================

function obtenerUsuario(m) {
    const key = m.key || {}

    return String(
        key.participantAlt ||
        key.participant ||
        m.sender ||
        ''
    )
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

// ============================================================
// 👑 OWNERS Y ADMINISTRADORES
// ============================================================

function esPrivilegiado(m, contexto) {
    return Boolean(
        contexto.isAdmin ||
        contexto.isOwner ||
        contexto.isROwner ||
        m.fromMe ||
        (m.key && m.key.fromMe)
    )
}

// ============================================================
// 📌 MENSAJES CITADOS
// ============================================================

function obtenerCitado(m) {
    if (!m.quoted) return ''

    const citado = m.quoted

    const mensaje =
        citado.msg &&
        typeof citado.msg === 'object'
            ? citado.msg
            : {}

    return limpiarTexto(
        citado.text ||
        citado.caption ||
        mensaje.text ||
        mensaje.caption ||
        (
            typeof citado.msg === 'string'
                ? citado.msg
                : ''
        )
    )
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
        /^([a-z-]{2,10})>([a-z-]{2,10})(?:\s+|$)/i
    )

    if (direccion) {
        const origen =
            direccion[1].toLowerCase() === 'auto'
                ? 'auto'
                : resolverIdioma(direccion[1])

        const destino =
            resolverIdioma(direccion[2])

        if (!origen || !destino) {
            throw new Error('IDIOMA_INVALIDO')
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

    // Reconocer idiomas por nombre o código.

    const palabras = Array.from(
        texto.matchAll(/\S+/g)
    )

    for (
        let cantidad = Math.min(2, palabras.length);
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

        const posicion =
            ultima.index + ultima[0].length

        return {
            ...base,
            destino: idioma,
            texto:
                limpiarTexto(
                    texto.slice(posicion)
                ) || citado
        }
    }

    return base
}

// ============================================================
// 🌐 MOTOR ORIGINAL DE GOOGLE TRANSLATE
//
// Utiliza node-fetch como la primera versión.
// Sin Axios.
// Sin MyMemory.
// Sin User-Agent personalizado.
// Sin servicios alternativos.
// ============================================================

async function traducirGoogle(
    texto,
    origen = 'auto',
    destino = 'es'
) {
    const apiUrl =
        `https://translate.googleapis.com/translate_a/single` +
        `?client=gtx` +
        `&sl=${encodeURIComponent(origen)}` +
        `&tl=${encodeURIComponent(destino)}` +
        `&dt=t` +
        `&q=${encodeURIComponent(texto)}`

    const controller = new AbortController()

    const timer = setTimeout(() => {
        controller.abort()
    }, CONFIG.timeout)

    try {
        const res = await fetch(apiUrl, {
            signal: controller.signal,
            size: 2 * 1024 * 1024
        })

        if (!res.ok) {
            const error = new Error(
                `HTTP ${res.status}`
            )

            error.status = res.status

            throw error
        }

        const data = await res.json()

        if (
            !Array.isArray(data) ||
            !Array.isArray(data[0])
        ) {
            throw new Error('RESPUESTA_INVALIDA')
        }

        const traduccion = data[0]
            .map(parte => {
                if (
                    Array.isArray(parte) &&
                    typeof parte[0] === 'string'
                ) {
                    return parte[0]
                }

                return ''
            })
            .join('')
            .trim()

        if (!traduccion) {
            throw new Error('TRADUCCION_VACIA')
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

    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// ⚡ TRADUCCIÓN CON CACHÉ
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

    const resultado = await traducirGoogle(
        texto,
        origen,
        destino
    )

    guardarCache(clave, resultado)

    return resultado
}

// ============================================================
// 🎨 UTILIDADES GRÁFICAS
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

// ============================================================
// 📝 DIVIDIR TEXTO
// ============================================================

function dividirLineas(
    ctx,
    texto,
    ancho,
    maxLineas = 10
) {
    const lineas = []

    for (
        const parrafo of String(texto || '')
            .split('\n')
    ) {
        if (!parrafo) {
            lineas.push('')
            continue
        }

        const palabras = parrafo.split(/\s+/)

        let linea = ''

        for (const palabra of palabras) {
            const prueba = linea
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
    ctx, x, y, radio, color
) {
    ctx.save()

    ctx.strokeStyle = color
    ctx.lineWidth = 3

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0, Math.PI * 2
    )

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

    ctx.beginPath()
    ctx.moveTo(x - radio, y)
    ctx.lineTo(x + radio, y)
    ctx.stroke()

    for (const altura of [-0.5, 0.5]) {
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
// 🎨 CREAR TARJETA PREMIUM
// ============================================================

async function crearTarjeta(
    original,
    resultado
) {
    const tema = TEMAS[
        randomInt(TEMAS.length)
    ]

    const frase = FRASES[
        randomInt(FRASES.length)
    ]

    const temporal = createCanvas(1000, 100)

    const medida = temporal.getContext('2d')

    medida.font = '32px Roboto, sans-serif'

    const lineasOriginal = dividirLineas(
        medida,
        original,
        810,
        8
    )

    medida.font = 'bold 34px Roboto, sans-serif'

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
        570 +
        altoOriginal +
        altoTraduccion

    const canvas = createCanvas(ancho, alto)

    const ctx = canvas.getContext('2d')

    // ========================================================
    // FONDO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0,
        ancho, alto
    )

    fondo.addColorStop(0, tema.fondo1)
    fondo.addColorStop(1, tema.fondo2)

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, ancho, alto)

    ctx.globalAlpha = 0.08
    ctx.strokeStyle = tema.acento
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

    rectRedondeado(
        ctx,
        25, 25,
        ancho - 50,
        alto - 50,
        35
    )

    ctx.strokeStyle = tema.acento
    ctx.lineWidth = 2
    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    ctx.textAlign = 'center'

    ctx.fillStyle = tema.acento
    ctx.font = 'bold 25px Roboto, sans-serif'

    ctx.fillText(
        'WHATSAPP-BOT',
        500, 70
    )

    dibujarGlobo(
        ctx,
        500, 135,
        40,
        tema.acento
    )

    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 52px Roboto, sans-serif'

    ctx.fillText(
        'TRADUCTOR ULTRA',
        500, 240
    )

    ctx.fillStyle = tema.secundario
    ctx.font = '24px Roboto, sans-serif'

    ctx.fillText(
        'UNIVERSAL EDITION',
        500, 280
    )

    // ========================================================
    // IDIOMA DE ORIGEN
    // ========================================================

    rectRedondeado(
        ctx,
        65, 310,
        390, 90,
        20
    )

    ctx.fillStyle = tema.panel
    ctx.fill()

    ctx.fillStyle = tema.secundario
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

    // Flecha central.

    ctx.strokeStyle = tema.acento
    ctx.lineWidth = 5

    ctx.beginPath()
    ctx.moveTo(475, 355)
    ctx.lineTo(525, 355)
    ctx.lineTo(510, 340)

    ctx.moveTo(525, 355)
    ctx.lineTo(510, 370)

    ctx.stroke()

    // ========================================================
    // IDIOMA DE DESTINO
    // ========================================================

    rectRedondeado(
        ctx,
        545, 310,
        390, 90,
        20
    )

    ctx.fillStyle = tema.panel
    ctx.fill()

    ctx.fillStyle = tema.secundario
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

    // ========================================================
    // TEXTO ORIGINAL
    // ========================================================

    let y = 425

    rectRedondeado(
        ctx,
        65, y,
        870,
        altoOriginal,
        22
    )

    ctx.fillStyle = tema.panel
    ctx.fill()

    ctx.textAlign = 'left'

    ctx.fillStyle = tema.secundario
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

    // ========================================================
    // TRADUCCIÓN
    // ========================================================

    y += altoOriginal + 20

    rectRedondeado(
        ctx,
        65, y,
        870,
        altoTraduccion,
        22
    )

    ctx.fillStyle = tema.panel
    ctx.fill()

    ctx.strokeStyle = tema.acento
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = tema.acento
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

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    ctx.textAlign = 'center'

    ctx.fillStyle = tema.acento
    ctx.font = 'bold 25px Roboto, sans-serif'

    ctx.fillText(
        ajustarTexto(ctx, frase, 850),
        500,
        alto - 80
    )

    ctx.fillStyle = tema.secundario
    ctx.font = '20px Roboto, sans-serif'

    ctx.fillText(
        'TRADUCTOR ULTRA V2.1',
        500,
        alto - 45
    )

    return canvas.toBuffer(
        'image/jpeg',
        90
    )
}

// ============================================================
// 📖 MENÚ PRINCIPAL
// ============================================================

function crearMenu(prefijo) {
    return [
        '╭━━〔 🌐 *TRADUCTOR ULTRA* 〕━━╮',
        '┃',
        '┃ 🌍 Original Engine V2.1',
        `┃ 🔤 ${Object.keys(idiomas).length} idiomas`,
        '┃ ⚡ Detección automática',
        '┃ 🎨 Tarjetas premium',
        '┃',
        '┃ 📌 *COMANDOS*',
        '┃',
        `┃ • ${prefijo}trad en Hola amigo`,
        `┃ • ${prefijo}trad inglés Hola`,
        `┃ • ${prefijo}trad italiano Hola`,
        `┃ • ${prefijo}trad Hello friend`,
        `┃ • ${prefijo}trad en>es Hello`,
        `┃ • ${prefijo}trad detectar Hello`,
        `┃ • ${prefijo}trad idiomas`,
        '┃',
        '┃ 💬 *MENSAJES CITADOS*',
        '┃ Respondé un mensaje con:',
        `┃ • ${prefijo}trad`,
        `┃ • ${prefijo}trad en`,
        `┃ • ${prefijo}trad italiano`,
        '┃',
        `┃ 📏 Máximo: ${CONFIG.maxTexto} caracteres`,
        '┃',
        '╰━━━━━━━━━━━━━━━━━━━━╯'
    ].join('\n')
}

// ============================================================
// 🌍 LISTA DE IDIOMAS
// ============================================================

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
        '🌐 *IDIOMAS DISPONIBLES*',
        '',
        `Total: *${lista.length} idiomas*`,
        '',
        ...lista,
        '',
        `📌 Ejemplo: ${prefijo}trad en Hola`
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

    const caption = [
        encabezado,
        '',
        resultado.traduccion
    ].join('\n')

    const respuestaTexto = [
        '🌐 *TRADUCTOR ULTRA*',
        '',
        encabezado,
        '',
        CONFIG.mostrarOriginal
            ? `📥 *Original:*\n${original}\n`
            : '',
        `📤 *Traducción:*\n${resultado.traduccion}`
    ].filter(Boolean).join('\n')

    const usarImagen =
        CONFIG.enviarImagen &&
        original.length <= 1000 &&
        resultado.traduccion.length <= 850

    if (usarImagen) {
        let imagen = null

        try {
            imagen = await crearTarjeta(
                original,
                resultado
            )

        } catch (error) {
            if (CONFIG.debug) {
                logError('Tarjeta', error)
            }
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

    // Si Canvas falla o el texto es largo,
    // enviar traducción normal.

    await conn.sendMessage(
        m.chat,
        {
            text: respuestaTexto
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

    // Exclusivamente grupos.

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

    // ========================================================
    // MENÚ
    // ========================================================

    if (
        (!entrada && !citado) ||
        ['menu', 'ayuda', 'help'].includes(opcion)
    ) {
        return m.reply(
            crearMenu(prefijo)
        )
    }

    // ========================================================
    // IDIOMAS
    // ========================================================

    if (
        ['idiomas', 'languages', 'langs', 'lista']
            .includes(opcion)
    ) {
        return m.reply(
            crearListaIdiomas(prefijo)
        )
    }

    // ========================================================
    // INTERPRETAR SOLICITUD
    // ========================================================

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
            `Ejemplo: ${prefijo}trad en Hola amigo`
        )
    }

    if (texto.length > CONFIG.maxTexto) {
        return m.reply(
            `❌ Máximo: ${CONFIG.maxTexto} caracteres.`
        )
    }

    limpiarMemoria()

    const usuario = obtenerUsuario(m)

    if (!usuario) return

    const claveUsuario =
        m.chat + ':' + usuario

    const exento = esPrivilegiado(
        m,
        contexto
    )

    // ========================================================
    // COOLDOWN OPCIONAL
    // ========================================================

    if (
        CONFIG.cooldown > 0 &&
        !exento
    ) {
        const restante =
            (
                memoria.cooldowns.get(
                    claveUsuario
                ) || 0
            ) - Date.now()

        if (restante > 0) {
            await reaccionar(
                conn,
                m,
                '⏳'
            )

            return
        }
    }

    // ========================================================
    // PROTECCIÓN DE RECURSOS
    // ========================================================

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
        // Reacción inicial.

        await reaccionar(
            conn,
            m,
            '🌐'
        )

        // Motor original.

        const resultado = await traducirSeguro(
            texto,
            solicitud.origen,
            solicitud.destino
        )

        etapa = 'Envío'

        // ====================================================
        // DETECTAR IDIOMA
        // ====================================================

        if (solicitud.detectar) {
            await m.reply(
                [
                    '🔎 *IDIOMA DETECTADO*',
                    '',
                    nombreCompleto(resultado.origen),
                    '',
                    `🔤 Código: *${resultado.origen}*`
                ].join('\n')
            )

        } else {
            await enviarResultado(
                conn,
                m,
                texto,
                resultado
            )
        }

        // Cooldown opcional.

        if (
            CONFIG.cooldown > 0 &&
            !exento
        ) {
            memoria.cooldowns.set(
                claveUsuario,
                Date.now() + CONFIG.cooldown
            )
        }

        // Reacción final.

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
            '⚠️'
        )

        let mensaje =
            '⚠️ *No se pudo realizar la traducción.*\n\n' +
            '🔄 Intentá nuevamente en unos segundos.'

        if (etapa === 'Envío') {
            mensaje =
                '⚠️ No pude enviar la traducción.'

        } else if (
            error &&
            error.name === 'AbortError'
        ) {
            mensaje =
                '⌛ El traductor tardó demasiado.\n' +
                'Intentá nuevamente.'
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
