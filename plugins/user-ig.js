/**
 * WHATSAPP-BOT
 * INSTAGRAM ULTRA V3.1
 * ROYAL PREMIUM EDITION
 *
 * @comando ig instagram igperfil perfilig setig delig
 * @acceso publico
 * @categoria social
 * @version V3.1 ROYAL PREMIUM EDITION
 * @novedad Diez diseños premium disponibles.
 * @novedad Nuevas decoraciones visuales exclusivas.
 * @novedad Registro personal de perfiles de Instagram.
 * @novedad Eliminación de dependencias innecesarias.
 * @novedad Mejoras de estabilidad y rendimiento.
 *
 * Compatible con Node.js 24.
 * Sin dependencias adicionales.
 * Sin APIs externas.
 * Sin cooldown.
 * Sin privados.
 * Sin reacciones.
 * Sin registros de consola.
 */

import {
    createCanvas,
    GlobalFonts
} from '@napi-rs/canvas'

import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '3.1 ULTRA',
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    calidad: 90,
    pausa429: 15 * 60 * 1000,
    timeoutLid: 1500,
    maxRegistros: 10000,
    maxCache: 5000,
    cacheIdentidad: 5 * 60 * 1000
}

const DB = path.resolve(
    './database/instagram.json'
)

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.instagram.v30'
)

if (!globalThis[KEY]) {

    globalThis[KEY] = {
        procesando: new Set(),
        pausaHasta: 0,
        estilos: new Map(),
        frases: new Map(),
        identidades: new Map()
    }
}

const memoria = globalThis[KEY]

// ============================================================
// 👑 PERFILES EXCLUSIVOS
// ============================================================

const ESPECIALES = new Map([

    ['_diper_01', {

        titulo: 'OWNER DEL BOT',
        subtitulo: 'ROYAL GOLD EDITION',
        frase: 'El dueño de WHATSAPP-BOT.',
        etiqueta: 'OWNER EXCLUSIVO',

        fondo: [
            '#100D08',
            '#352514',
            '#140E09'
        ],

        colores: [
            '#FFF3B0',
            '#D4AF37',
            '#B57B29'
        ],

        claro: '#FFF3B0',

        insignia: '👑 *Owner de WHATSAPP-BOT*',

        tipo: 'owner',

        frases: [

            'El dueño del bot merece una tarjeta exclusiva.',

            'El creador de una comunidad que sigue creciendo.',

            'Una corona reservada para quien lidera.',

            'El verdadero poder está en crear algo único.',

            'Donde otros ven límites, él encuentra posibilidades.',

            'El fundador de una historia que continúa.',

            'El propietario de una comunidad extraordinaria.',

            'La excelencia lleva su propia firma.',

            'El rey de su propio imperio digital.',

            'Una presencia que marca la diferencia.',

            'El cerebro detrás de WHATSAPP-BOT.',

            'La creatividad y el liderazgo tienen nombre.',

            'Un creador que nunca deja de evolucionar.',

            'El responsable de llevar el bot a otro nivel.',

            'Una corona dorada para una edición irrepetible.',

            'Construyendo su propio legado digital.',

            'El origen de todas las grandes actualizaciones.',

            'Una tarjeta digna del propietario.',

            'El fundador de la colección Royal.',

            'El dueño de WHATSAPP-BOT, único e inigualable.'
        ]
    }],

    ['rominitaa.20', {

        titulo: 'LA PATRONA',
        subtitulo: 'ROYAL ROSE EDITION',
        frase: 'Hermosa, única y toda una patrona.',
        etiqueta: 'HERMOSA Y LA PATRONA',

        fondo: [
            '#210C22',
            '#541B3E',
            '#200D29'
        ],

        colores: [
            '#FFE2ED',
            '#F77CB4',
            '#D4AF37'
        ],

        claro: '#FFE2ED',

        insignia: '👑 *La patrona* 💖',

        tipo: 'patrona',

        frases: [

            'Hermosa, única y toda una patrona. 🌹',

            'No necesita una corona para demostrar que es una reina.',

            'Una reina con una sonrisa que ilumina todo.',

            'La patrona merece una edición tan hermosa como ella.',

            'Elegancia, belleza y una personalidad incomparable.',

            'Una rosa entre millones de estrellas.',

            'La verdadera reina de esta colección.',

            'Hermosa por fuera y especial por dentro.',

            'Una presencia imposible de ignorar.',

            'La patrona siempre tendrá su lugar especial.',

            'Una belleza que no necesita filtros.',

            'Su esencia vale más que cualquier diamante.',

            'Una reina que brilla con luz propia.',

            'Una tarjeta exclusiva para alguien irrepetible.',

            'Entre todas las rosas, ella es la más especial.',

            'La elegancia tiene nombre y esta tarjeta lo demuestra.',

            'Una sonrisa capaz de iluminar cualquier día.',

            'Única, hermosa y absolutamente inolvidable.',

            'La reina de los corazones y de esta colección.',

            'Una patrona que merece todas las coronas del mundo.'
        ]
    }]
])

// ============================================================
// 🎨 DIEZ ESTILOS PREMIUM
// ============================================================

const ESTILOS = {

    classic: {

        nombre: 'Instagram Classic',

        fondo: [
            '#190D24',
            '#110B1C',
            '#30152D'
        ],

        colores: [
            '#FEDA75',
            '#FA7E1E',
            '#D62976',
            '#962FBF',
            '#4F5BD5'
        ],

        claro: '#F9A8D4'
    },

    black: {

        nombre: 'Black Diamond',

        fondo: [
            '#080808',
            '#161616',
            '#252525'
        ],

        colores: [
            '#FFFFFF',
            '#777777',
            '#EEEEEE'
        ],

        claro: '#EEEEEE'
    },

    neon: {

        nombre: 'Neon Cyberpunk',

        fondo: [
            '#100B29',
            '#170B35',
            '#260A40'
        ],

        colores: [
            '#6324FF',
            '#00EFFF',
            '#FF00B8'
        ],

        claro: '#B5F9FF'
    },

    gold: {

        nombre: 'Royal Gold',

        fondo: [
            '#100D08',
            '#352514',
            '#140E09'
        ],

        colores: [
            '#FFF3B0',
            '#D4AF37',
            '#B57B29'
        ],

        claro: '#FFF3B0'
    },

    ocean: {

        nombre: 'Ocean Blue',

        fondo: [
            '#031D38',
            '#082F49',
            '#075985'
        ],

        colores: [
            '#BAE6FD',
            '#38BDF8',
            '#0284C7'
        ],

        claro: '#BAE6FD'
    },

    rose: {

        nombre: 'Rose Luxury',

        fondo: [
            '#210C22',
            '#541B3E',
            '#200D29'
        ],

        colores: [
            '#FFE2ED',
            '#F77CB4',
            '#D4AF37'
        ],

        claro: '#FFE2ED'
    },

    emerald: {

        nombre: 'Emerald',

        fondo: [
            '#031A12',
            '#064E3B',
            '#022C22'
        ],

        colores: [
            '#A7F3D0',
            '#10B981',
            '#059669'
        ],

        claro: '#A7F3D0'
    },

    fire: {

        nombre: 'Fire Edition',

        fondo: [
            '#260500',
            '#450A0A',
            '#7F1D1D'
        ],

        colores: [
            '#FDE047',
            '#F97316',
            '#EF4444'
        ],

        claro: '#FDE68A'
    },

    purple: {

        nombre: 'Purple Galaxy',

        fondo: [
            '#100820',
            '#2E1065',
            '#3B0764'
        ],

        colores: [
            '#E9D5FF',
            '#A855F7',
            '#7C3AED'
        ],

        claro: '#E9D5FF'
    },

    silver: {

        nombre: 'Silver Platinum',

        fondo: [
            '#20252E',
            '#334155',
            '#111827'
        ],

        colores: [
            '#F8FAFC',
            '#94A3B8',
            '#CBD5E1'
        ],

        claro: '#F8FAFC'
    }
}

// ============================================================
// 🎨 ALIAS DE ESTILOS
// ============================================================

const ALIAS = {

    clasico: 'classic',
    original: 'classic',

    negro: 'black',
    diamante: 'black',

    cyberpunk: 'neon',

    dorado: 'gold',
    oro: 'gold',

    azul: 'ocean',
    oceano: 'ocean',

    rosa: 'rose',

    verde: 'emerald',
    esmeralda: 'emerald',

    fuego: 'fire',

    morado: 'purple',
    violeta: 'purple',
    galaxia: 'purple',

    plata: 'silver',
    plateado: 'silver'
}

const COLORES_INSTAGRAM = [
    '#FEDA75',
    '#FA7E1E',
    '#D62976',
    '#962FBF',
    '#4F5BD5'
]

// ============================================================
// 🔤 FUENTES LOCALES
// ============================================================

let FUENTE = 'sans-serif'

for (const archivo of [

    '@fontsource/roboto/files/roboto-latin-700-normal.woff2',

    '@fontsource/roboto/files/roboto-latin-700-normal.woff'

]) {

    try {

        const fuente = require.resolve(archivo)

        if (
            GlobalFonts.registerFromPath(
                fuente,
                'InstagramRoboto'
            )
        ) {

            FUENTE = 'InstagramRoboto'

            break
        }

    } catch {}
}

// ============================================================
// 🔒 PROTECCIÓN CONTRA ERRORES 429
// ============================================================

function es429(error) {

    return [

        error,
        error?.message,
        error?.status,
        error?.statusCode,
        error?.data?.statusCode,
        error?.output?.statusCode

    ].some(valor =>

        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor ?? ''))
    )
}

function pausado() {

    return Date.now() < memoria.pausaHasta
}

function activarPausa() {

    memoria.pausaHasta =
        Date.now() + CONFIG.pausa429
}

// ============================================================
// 🧹 UTILIDADES
// ============================================================

function limpiar(texto, max = 100) {

    return String(texto ?? '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .trim()
        .slice(0, max)
}

function conTimeout(promesa, ms) {

    let timer

    return Promise.race([

        Promise.resolve(promesa),

        new Promise(resolve => {

            timer = setTimeout(
                () => resolve(null),
                ms
            )

            timer.unref?.()
        })

    ]).finally(() => clearTimeout(timer))
}

function limitarMapa(
    mapa,
    max = CONFIG.maxCache
) {

    while (mapa.size > max) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

// ============================================================
// 👤 NORMALIZACIÓN PN / LID
// ============================================================

function normalizarJid(
    valor,
    dominio = 's.whatsapp.net'
) {

    if (
        typeof valor !== 'string' &&
        typeof valor !== 'number'
    ) return ''

    let jid = String(valor)

        .trim()

        .toLowerCase()

        .replace(/:\d+(?=@)/g, '')

        .replace(
            /@c\.us$/,
            '@s.whatsapp.net'
        )

    if (/^\+?\d+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@' + dominio
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function ids(...valores) {

    return [...new Set(

        valores

            .flat(Infinity)

            .map(valor =>
                normalizarJid(valor)
            )

            .filter(Boolean)

    )]
}

function identidadesValidas(valores) {

    const pn = valores.filter(

        jid => jid.endsWith(
            '@s.whatsapp.net'
        )
    )

    const lid = valores.filter(

        jid => jid.endsWith('@lid')
    )

    return valores.length > 0 &&
        pn.length <= 1 &&
        lid.length <= 1
}

function obtenerRemitente(m) {

    return ids(

        m.key?.participant,

        m.sender,

        m.key?.participantAlt,

        m.senderAlt,

        m.senderPn,

        normalizarJid(
            m.senderLid,
            'lid'
        ),

        m.key?.participantPn,

        normalizarJid(
            m.key?.participantLid,
            'lid'
        )
    )
}

// ============================================================
// 🔎 RESOLVER IDENTIDADES
// ============================================================

async function resolverIdentidades(
    conn,
    valores
) {

    const resultado = ids(valores)

    if (!identidadesValidas(resultado)) {

        return []
    }

    const mapping =
        conn?.signalRepository?.lidMapping

    for (const jid of [...resultado]) {

        const cache =
            memoria.identidades.get(jid)

        if (
            cache &&
            cache.expira > Date.now()
        ) {

            if (cache.valor) {

                resultado.push(cache.valor)
            }

            continue
        }

        if (!mapping || pausado()) {

            continue
        }

        const esLid = jid.endsWith('@lid')

        const metodo = esLid

            ? 'getPNForLID'

            : 'getLIDForPN'

        if (
            typeof mapping[metodo] !== 'function'
        ) {

            continue
        }

        try {

            const valor = await conTimeout(

                mapping[metodo](jid),

                CONFIG.timeoutLid
            )

            const normalizado = normalizarJid(

                valor,

                esLid
                    ? 's.whatsapp.net'
                    : 'lid'
            )

            if (
                normalizado &&
                normalizado.endsWith(

                    esLid
                        ? '@s.whatsapp.net'
                        : '@lid'
                )
            ) {

                const nuevos = ids(
                    resultado,
                    normalizado
                )

                if (
                    !identidadesValidas(nuevos)
                ) {

                    return []
                }

                resultado.push(normalizado)

                memoria.identidades.set(jid, {

                    valor: normalizado,

                    expira:
                        Date.now() +
                        CONFIG.cacheIdentidad
                })

                memoria.identidades.set(normalizado, {

                    valor: jid,

                    expira:
                        Date.now() +
                        CONFIG.cacheIdentidad
                })
            }

        } catch (error) {

            if (es429(error)) {

                activarPausa()

                break
            }
        }
    }

    limitarMapa(memoria.identidades)

    const unicos = ids(resultado)

    return identidadesValidas(unicos)
        ? unicos
        : []
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function cargarDB() {

    try {

        const db = JSON.parse(

            fs.readFileSync(
                DB,
                'utf8'
            )
        )

        if (
            !db ||
            typeof db !== 'object' ||
            !Array.isArray(db.usuarios)
        ) {

            throw Error(
                'Base de Instagram inválida'
            )
        }

        return db

    } catch (error) {

        if (error.code !== 'ENOENT') {

            throw error
        }

        return {

            version: 3,

            usuarios: []
        }
    }
}

function guardarDB(db) {

    fs.mkdirSync(

        path.dirname(DB),

        { recursive: true }
    )

    fs.writeFileSync(

        DB + '.tmp',

        JSON.stringify(db, null, 2),

        { mode: 0o600 }
    )

    fs.renameSync(
        DB + '.tmp',
        DB
    )
}

function buscarRegistro(
    db,
    chat,
    identidades
) {

    const coincidencias = db.usuarios.filter(

        registro =>

            registro.chat === chat &&

            Array.isArray(registro.ids) &&

            registro.ids.some(

                jid => identidades.includes(jid)
            )
    )

    if (coincidencias.length > 1) {

        throw Error(
            'Identidad ambigua'
        )
    }

    const registro = coincidencias[0]

    if (!registro) return null

    if (
        !identidadesValidas(

            ids(
                registro.ids,
                identidades
            )
        )
    ) {

        throw Error(
            'Identidad incompatible'
        )
    }

    return registro
}

// ============================================================
// 📸 VALIDAR USUARIO DE INSTAGRAM
// ============================================================

function obtenerUsuario(entrada) {

    let usuario = String(
        entrada || ''
    ).trim()

    if (
        !usuario ||
        usuario.length > 2048
    ) {

        return ''
    }

    if (
        /^(https?:\/\/|(?:www\.|m\.)?instagram\.com\/)/i
            .test(usuario)
    ) {

        try {

            if (
                !/^https?:\/\//i.test(usuario)
            ) {

                usuario =
                    'https://' + usuario
            }

            const url = new URL(usuario)

            if (
                ![
                    'instagram.com',
                    'www.instagram.com',
                    'm.instagram.com'

                ].includes(
                    url.hostname.toLowerCase()
                )
            ) return ''

            if (
                url.username ||
                url.password ||
                url.port
            ) return ''

            const partes = url.pathname

                .split('/')

                .filter(Boolean)

            if (partes.length !== 1) {

                return ''
            }

            usuario = decodeURIComponent(
                partes[0]
            )

        } catch {

            return ''
        }
    }

    usuario = usuario

        .replace(/^@/, '')

        .trim()

        .toLowerCase()

    if (
        !/^[a-z0-9._]{1,30}$/.test(usuario)
    ) {

        return ''
    }

    if (
        usuario.startsWith('.') ||
        usuario.endsWith('.') ||
        usuario.includes('..')
    ) return ''

    const reservados = [

        'p',
        'reel',
        'reels',
        'stories',
        'explore',
        'accounts',
        'direct',
        'about',
        'developer',
        'privacy',
        'legal',
        'challenge',
        'web',
        'api',
        'tv',
        'share',
        'oauth',
        'estilos'
    ]

    if (reservados.includes(usuario)) {

        return ''
    }

    return usuario
}

// ============================================================
// 🎲 ALEATORIEDAD SIN REPETICIÓN INMEDIATA
// ============================================================

function elegirAleatorio(
    lista,
    mapa,
    clave
) {

    const anterior = mapa.get(clave)

    const disponibles = lista.filter(

        item => item !== anterior
    )

    const opciones = disponibles.length

        ? disponibles

        : lista

    const elegido = opciones[

        randomInt(opciones.length)
    ]

    mapa.set(
        clave,
        elegido
    )

    limitarMapa(mapa)

    return elegido
}

function seleccionarEstilo(
    chat,
    solicitado
) {

    if (solicitado) {

        const nombre =
            solicitado.toLowerCase()

        const estilo =
            ALIAS[nombre] || nombre

        if (
            Object.prototype.hasOwnProperty.call(

                ESTILOS,

                estilo
            )
        ) {

            return ESTILOS[estilo]
        }

        if (
            !['random', 'aleatorio'].includes(nombre)
        ) {

            return null
        }
    }

    const elegido = elegirAleatorio(

        Object.keys(ESTILOS),

        memoria.estilos,

        chat
    )

    return ESTILOS[elegido]
}

// ============================================================
// 🖌️ RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(
    ctx,
    x,
    y,
    w,
    h,
    r
) {

    r = Math.min(
        r,
        w / 2,
        h / 2
    )

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(
        x + w, y,
        x + w, y + h,
        r
    )

    ctx.arcTo(
        x + w, y + h,
        x, y + h,
        r
    )

    ctx.arcTo(
        x, y + h,
        x, y,
        r
    )

    ctx.arcTo(
        x, y,
        x + w, y,
        r
    )

    ctx.closePath()
}

// ============================================================
// 🔤 TEXTO ADAPTABLE
// ============================================================

function texto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 850
) {

    contenido = String(contenido)

    ctx.font =
        `bold ${size}px ${FUENTE}`

    ctx.textAlign = 'center'

    ctx.textBaseline = 'middle'

    while (

        ctx.measureText(contenido).width > ancho &&

        size > 14
    ) {

        size -= 2

        ctx.font =
            `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(
        contenido,
        x,
        y,
        ancho
    )
}

// ============================================================
// 🌈 DEGRADADOS
// ============================================================

function degradado(
    ctx,
    x,
    y,
    w,
    h,
    colores
) {

    const gradiente = ctx.createLinearGradient(

        x,

        y + h,

        x + w,

        y
    )

    colores.forEach((color, i) => {

        gradiente.addColorStop(

            i / Math.max(
                1,
                colores.length - 1
            ),

            color
        )
    })

    return gradiente
}

// ============================================================
// ✨ DESTELLOS VECTORIALES
// ============================================================

function destello(
    ctx,
    x,
    y,
    size,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.moveTo(0, -size)

    ctx.lineTo(
        size * 0.25,
        -size * 0.25
    )

    ctx.lineTo(size, 0)

    ctx.lineTo(
        size * 0.25,
        size * 0.25
    )

    ctx.lineTo(0, size)

    ctx.lineTo(
        -size * 0.25,
        size * 0.25
    )

    ctx.lineTo(-size, 0)

    ctx.lineTo(
        -size * 0.25,
        -size * 0.25
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 💎 DIAMANTES VECTORIALES
// ============================================================

function diamante(
    ctx,
    x,
    y,
    size,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.moveTo(0, -size)

    ctx.lineTo(size * 0.75, 0)

    ctx.lineTo(0, size)

    ctx.lineTo(-size * 0.75, 0)

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 💡 ILUMINACIÓN
// ============================================================

function iluminar(
    ctx,
    x,
    y,
    radio,
    color,
    W,
    H
) {

    const brillo = ctx.createRadialGradient(

        x, y, 0,

        x, y, radio
    )

    brillo.addColorStop(
        0,
        color + '35'
    )

    brillo.addColorStop(
        1,
        color + '00'
    )

    ctx.fillStyle = brillo

    ctx.fillRect(
        0,
        0,
        W,
        H
    )
}

// ============================================================
// 📸 LOGO VECTORIAL INSTAGRAM
// ============================================================

function dibujarLogo(
    ctx,
    x,
    y,
    size
) {

    ctx.save()

    ctx.translate(x, y)

    const mitad = size / 2

    rectangulo(

        ctx,

        -mitad,

        -mitad,

        size,

        size,

        size * 0.28
    )

    ctx.fillStyle = degradado(

        ctx,

        -mitad,

        -mitad,

        size,

        size,

        COLORES_INSTAGRAM
    )

    ctx.shadowColor = '#D62976'

    ctx.shadowBlur = 35

    ctx.fill()

    ctx.shadowBlur = 0

    const interior = size * 0.62

    rectangulo(

        ctx,

        -interior / 2,

        -interior / 2,

        interior,

        interior,

        size * 0.17
    )

    ctx.strokeStyle = '#FFFFFF'

    ctx.lineWidth = size * 0.055

    ctx.stroke()

    ctx.beginPath()

    ctx.arc(

        0,

        0,

        size * 0.15,

        0,

        Math.PI * 2
    )

    ctx.stroke()

    ctx.beginPath()

    ctx.arc(

        size * 0.20,

        -size * 0.20,

        size * 0.035,

        0,

        Math.PI * 2
    )

    ctx.fillStyle = '#FFFFFF'

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 👤 ICONO DE USUARIO
// ============================================================

function dibujarUsuario(
    ctx,
    x,
    y,
    radio,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.arc(

        0,

        0,

        radio,

        0,

        Math.PI * 2
    )

    ctx.fillStyle = color + '25'

    ctx.fill()

    ctx.strokeStyle = color

    ctx.lineWidth = 3

    ctx.stroke()

    ctx.beginPath()

    ctx.arc(

        0,

        -radio * 0.27,

        radio * 0.25,

        0,

        Math.PI * 2
    )

    ctx.fillStyle = color

    ctx.fill()

    ctx.beginPath()

    ctx.moveTo(

        -radio * 0.55,

        radio * 0.55
    )

    ctx.quadraticCurveTo(

        -radio * 0.55,

        -radio * 0.02,

        0,

        -radio * 0.02
    )

    ctx.quadraticCurveTo(

        radio * 0.55,

        -radio * 0.02,

        radio * 0.55,

        radio * 0.55
    )

    ctx.closePath()

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 👑 CORONA VECTORIAL
// ============================================================

function corona(
    ctx,
    x,
    y,
    escala,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(escala, escala)

    ctx.beginPath()

    ctx.moveTo(-54, -20)

    ctx.lineTo(-27, 0)

    ctx.lineTo(0, -42)

    ctx.lineTo(27, 0)

    ctx.lineTo(54, -20)

    ctx.lineTo(42, 34)

    ctx.lineTo(-42, 34)

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    rectangulo(

        ctx,

        -42, 41,

        84, 9,

        4
    )

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 💖 CORAZÓN VECTORIAL
// ============================================================

function corazon(
    ctx,
    x,
    y,
    size,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(size, size)

    ctx.beginPath()

    ctx.moveTo(0, 0.9)

    ctx.bezierCurveTo(

        -1.8, -0.25,

        -0.65, -1.35,

        0, -0.5
    )

    ctx.bezierCurveTo(

        0.65, -1.35,

        1.8, -0.25,

        0, 0.9
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🌹 ROSA VECTORIAL
// ============================================================

function rosa(
    ctx,
    x,
    y,
    size,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    for (let i = 0; i < 6; i++) {

        ctx.rotate(Math.PI / 3)

        ctx.beginPath()

        ctx.ellipse(

            size * 0.35,

            0,

            size * 0.55,

            size * 0.28,

            0,

            0,

            Math.PI * 2
        )

        ctx.fillStyle = color

        ctx.fill()
    }

    ctx.beginPath()

    ctx.arc(

        0,

        0,

        size * 0.23,

        0,

        Math.PI * 2
    )

    ctx.fillStyle = '#D4AF37'

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🔗 ICONO VECTORIAL DE ENLACE
// ============================================================

function dibujarEnlace(
    ctx,
    x,
    y,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.rotate(-Math.PI / 4)

    ctx.strokeStyle = color

    ctx.lineWidth = 7

    ctx.lineCap = 'round'

    rectangulo(

        ctx,

        -42, -15,

        52, 30,

        15
    )

    ctx.stroke()

    rectangulo(

        ctx,

        -10, -15,

        52, 30,

        15
    )

    ctx.stroke()

    ctx.beginPath()

    ctx.moveTo(-15, 0)

    ctx.lineTo(15, 0)

    ctx.stroke()

    ctx.restore()
}

// ============================================================
// 🎨 FONDOS PREMIUM
// ============================================================

function dibujarFondo(
    ctx,
    W,
    H,
    estilo
) {

    const fondo = ctx.createLinearGradient(

        0, 0,

        W, H
    )

    estilo.fondo.forEach((color, i) => {

        fondo.addColorStop(

            i / (estilo.fondo.length - 1),

            color
        )
    })

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    iluminar(

        ctx,

        100, 250,

        600,

        estilo.colores[1],

        W, H
    )

    iluminar(

        ctx,

        900, 750,

        650,

        estilo.colores[2],

        W, H
    )

    iluminar(

        ctx,

        150, 1050,

        400,

        estilo.colores[0],

        W, H
    )

    // Partículas decorativas aleatorias.

    ctx.save()

    for (let i = 0; i < 180; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        const color = estilo.colores[

            randomInt(
                estilo.colores.length
            )
        ]

        const x = randomInt(
            45,
            W - 45
        )

        const y = randomInt(
            45,
            H - 45
        )

        if (
            estilo.tipo === 'patrona' &&
            i % 7 === 0
        ) {

            corazon(

                ctx,

                x,

                y,

                randomInt(5, 14),

                color
            )

        } else if (
            estilo.tipo === 'owner' &&
            i % 5 === 0
        ) {

            diamante(

                ctx,

                x,

                y,

                randomInt(3, 10),

                color
            )

        } else {

            ctx.fillStyle = color

            ctx.beginPath()

            ctx.arc(

                x,

                y,

                randomInt(1, 6),

                0,

                Math.PI * 2
            )

            ctx.fill()
        }
    }

    ctx.restore()

    // Destellos decorativos.

    ctx.save()

    ctx.globalAlpha = 0.2

    for (let i = 0; i < 25; i++) {

        destello(

            ctx,

            randomInt(40, W - 40),

            randomInt(40, H - 40),

            randomInt(5, 20),

            estilo.colores[

                randomInt(
                    estilo.colores.length
                )
            ]
        )
    }

    ctx.restore()

    // Marco exterior.

    rectangulo(

        ctx,

        25, 25,

        W - 50,

        H - 50,

        40
    )

    ctx.strokeStyle = degradado(

        ctx,

        0, 0,

        W, H,

        estilo.colores
    )

    ctx.lineWidth = 5

    ctx.stroke()

    // Marco interior.

    rectangulo(

        ctx,

        38, 38,

        W - 76,

        H - 76,

        30
    )

    ctx.strokeStyle =
        estilo.claro + '40'

    ctx.lineWidth = 2

    ctx.stroke()
}

// ============================================================
// 💎 DECORACIÓN PREMIUM INFERIOR
// ============================================================

function dibujarDecoracion(
    ctx,
    estilo,
    y = 815
) {

    ctx.save()

    const color = estilo.claro

    const grad = degradado(

        ctx,

        150, y - 50,

        700, 100,

        estilo.colores
    )

    // Líneas ornamentales.

    ctx.strokeStyle = grad

    ctx.lineWidth = 3

    ctx.beginPath()

    ctx.moveTo(140, y)

    ctx.lineTo(365, y)

    ctx.moveTo(635, y)

    ctx.lineTo(860, y)

    ctx.stroke()

    diamante(
        ctx,
        140, y,
        10,
        color
    )

    diamante(
        ctx,
        860, y,
        10,
        color
    )

    destello(
        ctx,
        340, y,
        14,
        color
    )

    destello(
        ctx,
        660, y,
        14,
        color
    )

    // Medallón central.

    ctx.beginPath()

    ctx.arc(

        500,

        y,

        66,

        0,

        Math.PI * 2
    )

    ctx.fillStyle = estilo.fondo[0]

    ctx.fill()

    ctx.strokeStyle = grad

    ctx.lineWidth = 4

    ctx.stroke()

    ctx.beginPath()

    ctx.arc(

        500,

        y,

        55,

        0,

        Math.PI * 2
    )

    ctx.strokeStyle =
        color + '60'

    ctx.lineWidth = 2

    ctx.stroke()

    // Decoración según el perfil.

    if (estilo.tipo === 'owner') {

        corona(

            ctx,

            500,

            y - 5,

            0.65,

            color
        )

        diamante(

            ctx,

            400,

            y + 45,

            12,

            estilo.colores[1]
        )

        diamante(

            ctx,

            600,

            y + 45,

            12,

            estilo.colores[1]
        )

    } else if (
        estilo.tipo === 'patrona'
    ) {

        corazon(

            ctx,

            500,

            y,

            30,

            estilo.colores[1]
        )

        rosa(

            ctx,

            400,

            y + 45,

            20,

            estilo.colores[1]
        )

        rosa(

            ctx,

            600,

            y + 45,

            20,

            estilo.colores[1]
        )

    } else {

        dibujarEnlace(

            ctx,

            500,

            y,

            color
        )
    }

    ctx.restore()
}

// ============================================================
// 📸 TARJETAS PARA USUARIOS COMUNES
// ============================================================

async function crearImagen(
    usuario,
    estilo
) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(
        W,
        H
    )

    const ctx = canvas.getContext('2d')

    dibujarFondo(
        ctx,
        W,
        H,
        estilo
    )

    // Logo principal.

    dibujarLogo(

        ctx,

        500,

        150,

        170
    )

    destello(

        ctx,

        340, 150,

        18,

        estilo.claro
    )

    destello(

        ctx,

        660, 150,

        18,

        estilo.claro
    )

    texto(

        ctx,

        'INSTAGRAM',

        500, 290, 80,

        '#FFFFFF'
    )

    texto(

        ctx,

        'S O C I A L   P R O F I L E',

        500, 350, 25,

        estilo.claro
    )

    // Tarjeta central.

    rectangulo(

        ctx,

        65, 400,

        870, 320,

        30
    )

    ctx.fillStyle = '#FFFFFF0B'

    ctx.fill()

    ctx.strokeStyle = degradado(

        ctx,

        65, 400,

        870, 320,

        estilo.colores
    )

    ctx.lineWidth = 3

    ctx.stroke()

    dibujarUsuario(

        ctx,

        500,

        480,

        48,

        estilo.claro
    )

    texto(

        ctx,

        'USUARIO SOLICITADO',

        500, 555, 24,

        estilo.claro
    )

    texto(

        ctx,

        '@' + usuario,

        500, 615, 65,

        '#FFFFFF',

        790
    )

    texto(

        ctx,

        'instagram.com/' + usuario,

        500, 675, 28,

        estilo.claro,

        790
    )

    // Decoración premium inferior.

    dibujarDecoracion(

        ctx,

        estilo,

        815
    )

    texto(

        ctx,

        'PERFIL DE INSTAGRAM',

        500, 915, 28,

        estilo.claro
    )

    texto(

        ctx,

        'VISITÁ EL ENLACE DEL MENSAJE',

        500, 950, 19,

        '#D4CCD6'
    )

    texto(

        ctx,

        CONFIG.nombre,

        500, 1000, 30,

        estilo.claro
    )

    texto(

        ctx,

        estilo.nombre.toUpperCase(),

        500, 1040, 21,

        '#D4CCD6'
    )

    return canvas.encode(

        'jpeg',

        CONFIG.calidad
    )
}

// ============================================================
// 👑 TARJETAS EXCLUSIVAS
// ============================================================

async function crearEspecial(
    usuario,
    especial
) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(
        W,
        H
    )

    const ctx = canvas.getContext('2d')

    dibujarFondo(

        ctx,

        W,

        H,

        especial
    )

    const grad = (x, y, w, h) =>

        degradado(

            ctx,

            x, y, w, h,

            especial.colores
        )

    // Corona principal.

    corona(

        ctx,

        500,

        115,

        1.65,

        grad(410, 55, 180, 130)
    )

    if (especial.tipo === 'patrona') {

        corazon(

            ctx,

            322, 130,

            25,

            especial.colores[1]
        )

        corazon(

            ctx,

            678, 130,

            25,

            especial.colores[1]
        )

        rosa(

            ctx,

            120, 925,

            25,

            especial.colores[1]
        )

        rosa(

            ctx,

            880, 925,

            25,

            especial.colores[1]
        )

    } else {

        diamante(

            ctx,

            322, 130,

            22,

            especial.claro
        )

        diamante(

            ctx,

            678, 130,

            22,

            especial.claro
        )
    }

    texto(

        ctx,

        especial.titulo,

        500, 235, 79,

        especial.claro
    )

    texto(

        ctx,

        especial.subtitulo,

        500, 305, 28,

        especial.colores[1]
    )

    // Tarjeta central.

    rectangulo(

        ctx,

        65, 355,

        870, 340,

        32
    )

    ctx.fillStyle = '#FFFFFF0D'

    ctx.fill()

    ctx.strokeStyle = grad(

        65, 355,

        870, 340
    )

    ctx.lineWidth = 3

    ctx.stroke()

    dibujarLogo(

        ctx,

        500,

        435,

        108
    )

    texto(

        ctx,

        '@' + usuario,

        500, 535, 70,

        '#FFFFFF',

        790
    )

    texto(

        ctx,

        'instagram.com/' + usuario,

        500, 595, 29,

        especial.claro,

        790
    )

    texto(

        ctx,

        especial.frase,

        500, 655, 29,

        especial.claro,

        790
    )

    // Insignia exclusiva.

    rectangulo(

        ctx,

        125, 720,

        750, 70,

        35
    )

    ctx.fillStyle = grad(

        125, 720,

        750, 70
    )

    ctx.fill()

    texto(

        ctx,

        especial.etiqueta,

        500, 755, 32,

        especial.fondo[0],

        700
    )

    // Medallón Royal exclusivo.

    dibujarDecoracion(

        ctx,

        especial,

        875
    )

    texto(

        ctx,

        especial.tipo === 'patrona'

            ? 'ROYAL ROSE COLLECTION'

            : 'ROYAL GOLD COLLECTION',

        500, 965, 22,

        especial.claro
    )

    texto(

        ctx,

        CONFIG.nombre,

        500, 1005, 30,

        especial.claro
    )

    texto(

        ctx,

        'EXCLUSIVE SOCIAL EDITION',

        500, 1040, 19,

        '#D4CCD6'
    )

    return canvas.encode(

        'jpeg',

        CONFIG.calidad
    )
}

// ============================================================
// 📤 ENVÍOS SEGUROS
// ============================================================

async function enviar(
    conn,
    m,
    contenido
) {

    if (pausado()) return false

    if (
        !m?.isGroup ||
        !String(m.chat || '').endsWith('@g.us')
    ) return false

    try {

        await conn.sendMessage(

            m.chat,

            contenido,

            {
                quoted: m
            }
        )

        return true

    } catch (error) {

        if (es429(error)) {

            activarPausa()
        }

        return false
    }
}

// ============================================================
// 📋 MENÚ DE AYUDA
// ============================================================

async function enviarAyuda(
    conn,
    m,
    prefijo,
    invalido = false
) {

    const mensaje = invalido

        ? '⚠️ *Usuario o enlace inválido.*'

        : '📸 *Ingresá un usuario de Instagram.*'

    const caption = `
╭━━〔 📸 *INSTAGRAM ULTRA* 〕━━╮
┃
┃ ${mensaje}
┃
┃ 📝 *Ejemplos:*
┃
┃ ${prefijo}ig messi
┃ ${prefijo}ig @messi
┃ ${prefijo}ig https://instagram.com/messi/
┃ ${prefijo}ig messi gold
┃
╰━━━━━━━━━━━━━━━━━━╯

🎨 *DISEÑOS*

• ${prefijo}ig estilos

👤 *REGISTRO PERSONAL*

• ${prefijo}setig usuario
• ${prefijo}ig
• ${prefijo}ig @persona
• ${prefijo}delig

📌 Los perfiles registrados son visibles
para los integrantes de este grupo.

✨ _Royal Premium Edition V3.1_
`.trim()

    await enviar(

        conn,

        m,

        {
            text: caption
        }
    )
}

// ============================================================
// 🎨 MENÚ DE ESTILOS
// ============================================================

async function mostrarEstilos(
    conn,
    m,
    prefijo
) {

    const caption = `
╭━━〔 🎨 *INSTAGRAM STYLES* 〕━━╮
┃
┃ 🌈 *10 DISEÑOS PREMIUM*
┃
┃ 01. Classic
┃ 02. Black Diamond
┃ 03. Neon Cyberpunk
┃ 04. Royal Gold
┃ 05. Ocean Blue
┃ 06. Rose Luxury
┃ 07. Emerald
┃ 08. Fire Edition
┃ 09. Purple Galaxy
┃ 10. Silver Platinum
┃
╰━━━━━━━━━━━━━━━━━━╯

📝 *Cómo utilizarlos:*

• ${prefijo}ig messi classic
• ${prefijo}ig messi black
• ${prefijo}ig messi neon
• ${prefijo}ig messi gold
• ${prefijo}ig messi ocean
• ${prefijo}ig messi rose
• ${prefijo}ig messi emerald
• ${prefijo}ig messi fire
• ${prefijo}ig messi purple
• ${prefijo}ig messi silver

🎲 *Diseño aleatorio:*

${prefijo}ig messi

👑 Los perfiles exclusivos conservan
automáticamente su diseño Royal.

✨ _WHATSAPP-BOT V3.1_
`.trim()

    await enviar(

        conn,

        m,

        {
            text: caption
        }
    )
}

// ============================================================
// 💾 REGISTRAR INSTAGRAM PERSONAL
// ============================================================

async function registrarInstagram(
    conn,
    m,
    entrada,
    prefijo
) {

    const usuario =
        obtenerUsuario(entrada)

    if (!usuario) {

        return enviar(

            conn,

            m,

            {

                text: `
📸 *REGISTRO DE INSTAGRAM*

Ingresá tu usuario de Instagram.

📝 Ejemplo:
${prefijo}setig messi

📌 Tu Instagram quedará disponible
para los integrantes de este grupo.
`.trim()
            }
        )
    }

    const identidad = await resolverIdentidades(

        conn,

        obtenerRemitente(m)
    )

    if (
        !identidad.length ||
        pausado()
    ) {

        return
    }

    const db = cargarDB()

    const existente = buscarRegistro(

        db,

        m.chat,

        identidad
    )

    const anteriores = existente

        ? existente.ids

        : []

    const aliases = ids(

        anteriores,

        identidad
    )

    if (
        !identidadesValidas(aliases)
    ) {

        return
    }

    if (
        !existente &&
        db.usuarios.length >= CONFIG.maxRegistros
    ) {

        return enviar(

            conn,

            m,

            {
                text:
                    '⚠️ El registro de Instagram alcanzó su capacidad máxima.'
            }
        )
    }

    const registro = {

        chat: m.chat,

        ids: aliases,

        instagram: usuario,

        creado:

            existente?.creado ||

            new Date().toISOString(),

        actualizado:

            new Date().toISOString()
    }

    if (existente) {

        const index =
            db.usuarios.indexOf(existente)

        db.usuarios[index] = registro

    } else {

        db.usuarios.push(registro)
    }

    guardarDB(db)

    const jid = identidad[0]

    const mencion =
        '@' + jid.split('@')[0]

    await enviar(

        conn,

        m,

        {

            text: `
╭━━〔 📸 *INSTAGRAM REGISTRADO* 〕━━╮
┃
┃ 👤 Usuario: ${mencion}
┃
┃ 📸 Instagram: @${usuario}
┃
┃ ✅ ${existente
    ? 'Perfil actualizado'
    : 'Perfil guardado'}
┃
╰━━━━━━━━━━━━━━━━━━╯

🔗 https://www.instagram.com/${usuario}/

💡 Usá *${prefijo}ig* para ver tu tarjeta.

🗑️ Usá *${prefijo}delig* para eliminar tu registro.

✨ _Royal Social Collection_
`.trim(),

            mentions: [jid]
        }
    )
}

// ============================================================
// 🗑️ ELIMINAR INSTAGRAM PERSONAL
// ============================================================

async function eliminarInstagram(
    conn,
    m
) {

    const identidad = await resolverIdentidades(

        conn,

        obtenerRemitente(m)
    )

    if (
        !identidad.length ||
        pausado()
    ) {

        return
    }

    const db = cargarDB()

    const existente = buscarRegistro(

        db,

        m.chat,

        identidad
    )

    if (!existente) {

        return enviar(

            conn,

            m,

            {

                text:
                    '📸 No tenés ningún Instagram registrado en este grupo.'
            }
        )
    }

    db.usuarios = db.usuarios.filter(

        registro => registro !== existente
    )

    guardarDB(db)

    await enviar(

        conn,

        m,

        {

            text: `
╭━━〔 🗑️ *INSTAGRAM ELIMINADO* 〕━━╮
┃
┃ 📸 @${existente.instagram}
┃
┃ ✅ Registro eliminado correctamente.
┃
╰━━━━━━━━━━━━━━━━━━╯
`.trim()
        }
    )
}

// ============================================================
// 👥 OBTENER MENCIONES REALES
// ============================================================

function obtenerMenciones(m) {

    const contenido =

        m.msg?.contextInfo ||

        m.message?.extendedTextMessage?.contextInfo ||

        {}

    return ids(

        m.mentionedJid || [],

        contenido.mentionedJid || []
    )
}

function obtenerCitado(m) {

    const citado = m.quoted

    if (!citado) return []

    const chat =

        citado.chat ||

        citado.key?.remoteJid ||

        m.chat

    if (chat !== m.chat) {

        return []
    }

    return ids(

        citado.sender,

        citado.senderAlt,

        citado.senderPn,

        normalizarJid(
            citado.senderLid,
            'lid'
        ),

        citado.key?.participant,

        citado.key?.participantAlt
    )
}

// ============================================================
// 🔎 BUSCAR INSTAGRAM REGISTRADO
// ============================================================

async function buscarInstagram(
    conn,
    m,
    referencias
) {

    const identidad = await resolverIdentidades(

        conn,

        referencias
    )

    if (
        !identidad.length ||
        pausado()
    ) {

        return null
    }

    const db = cargarDB()

    const registro = buscarRegistro(

        db,

        m.chat,

        identidad
    )

    if (!registro) return null

    const usuario = obtenerUsuario(

        registro.instagram
    )

    if (!usuario) return null

    return {

        usuario,

        identidad
    }
}

// ============================================================
// 💌 GENERAR MENSAJE PERSONALIZADO
// ============================================================

function crearCaption(
    usuario,
    especial,
    estilo,
    mencion,
    chat
) {

    const instagramUrl =

        `https://www.instagram.com/${usuario}/`

    if (especial) {

        const frase = elegirAleatorio(

            especial.frases,

            memoria.frases,

            `${chat}:${usuario}`
        )

        return `
╭━━━〔 👑 *INSTAGRAM EXCLUSIVO* 〕━━━╮
┃
┃ 👤 *Usuario:* @${usuario}
┃
┃ ${especial.insignia}
┃
┃ 🔎 *Solicitado por:* ${mencion}
┃
╰━━━━━━━━━━━━━━━━━━╯

${especial.tipo === 'patrona' ? '🌹' : '💎'} _${frase}_

🔗 *Perfil de Instagram:*
${instagramUrl}

✨ _Tocá el enlace para visitar el perfil._

👑 _${especial.subtitulo}_

🤖 *WHATSAPP-BOT*
`.trim()
    }

    return `
╭━━━〔 📸 *INSTAGRAM* 〕━━━╮
┃
┃ 👤 *Usuario:* @${usuario}
┃
┃ 🎨 *Diseño:* ${estilo.nombre}
┃
┃ 🔎 *Solicitado por:* ${mencion}
┃
╰━━━━━━━━━━━━━━━━━━╯

🔗 *Perfil de Instagram:*
${instagramUrl}

✨ _Tocá el enlace para visitar el perfil._

📸 _Royal Social Profile Edition_

🤖 *WHATSAPP-BOT*
`.trim()
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (

    m,

    {

        conn,

        text = '',

        args = [],

        usedPrefix = '.',

        command = 'ig'

    } = {}

) => {

    // Exclusivamente grupos.

    if (
        !conn ||
        !m?.isGroup ||
        !String(m.chat || '').endsWith('@g.us')
    ) return

    // Protección silenciosa contra 429.

    if (pausado()) return

    // Evitar solicitudes simultáneas
    // que sobrecarguen Canvas.

    if (
        memoria.procesando.has(m.chat)
    ) return

    if (
        memoria.procesando.size >=
        CONFIG.maxConcurrent
    ) return

    memoria.procesando.add(m.chat)

    try {

        const entrada = String(

            text ||

            args.join(' ') ||

            ''

        ).trim()

        const cmd = String(command)

            .toLowerCase()

        const prefijo =

            limpiar(usedPrefix, 5) || '.'

        // ====================================================
        // 💾 REGISTRAR INSTAGRAM
        // ====================================================

        if (cmd === 'setig') {

            await registrarInstagram(

                conn,

                m,

                entrada,

                prefijo
            )

            return
        }

        // ====================================================
        // 🗑️ ELIMINAR INSTAGRAM
        // ====================================================

        if (cmd === 'delig') {

            await eliminarInstagram(

                conn,

                m
            )

            return
        }

        // ====================================================
        // 🎨 MOSTRAR ESTILOS
        // ====================================================

        if (
            ['estilos', 'styles', 'temas']

                .includes(
                    entrada.toLowerCase()
                )
        ) {

            await mostrarEstilos(

                conn,

                m,

                prefijo
            )

            return
        }

        // ====================================================
        // 📋 MOSTRAR AYUDA
        // ====================================================

        if (
            ['menu', 'help', 'ayuda']

                .includes(
                    entrada.toLowerCase()
                )
        ) {

            await enviarAyuda(

                conn,

                m,

                prefijo
            )

            return
        }

        // ====================================================
        // 📥 INTERPRETAR ARGUMENTOS
        // ====================================================

        const partes = entrada

            .split(/\s+/)

            .filter(Boolean)

        if (partes.length > 2) {

            await enviarAyuda(

                conn,

                m,

                prefijo,

                true
            )

            return
        }

        const solicitado =
            partes[0] || ''

        const estiloSolicitado =
            partes[1] || ''

        const menciones =
            obtenerMenciones(m)

        let usuario = ''

        // ====================================================
        // 👥 CONSULTAR USUARIO MENCIONADO
        // ====================================================

        if (menciones.length) {

            const identidad =
                await resolverIdentidades(

                    conn,

                    menciones
                )

            if (
                !identidad.length ||
                !identidadesValidas(identidad)
            ) {

                await enviar(

                    conn,

                    m,

                    {

                        text:
                            '⚠️ Mencioná solamente a un integrante.'
                    }
                )

                return
            }

            const registro = await buscarInstagram(

                conn,

                m,

                identidad
            )

            if (!registro) {

                await enviar(

                    conn,

                    m,

                    {

                        text:
                            '📸 Este integrante no tiene Instagram registrado en el grupo.'
                    }
                )

                return
            }

            usuario = registro.usuario

        // ====================================================
        // 👤 CONSULTAR PERFIL PROPIO O CITADO
        // ====================================================

        } else if (!solicitado) {

            const citado =
                obtenerCitado(m)

            const referencias = citado.length

                ? citado

                : obtenerRemitente(m)

            const registro = await buscarInstagram(

                conn,

                m,

                referencias
            )

            if (!registro) {

                if (citado.length) {

                    await enviar(

                        conn,

                        m,

                        {

                            text:
                                '📸 Este integrante no tiene Instagram registrado en el grupo.'
                        }
                    )

                } else {

                    await enviarAyuda(

                        conn,

                        m,

                        prefijo
                    )
                }

                return
            }

            usuario = registro.usuario

        // ====================================================
        // 📸 CONSULTAR INSTAGRAM DIRECTAMENTE
        // ====================================================

        } else {

            usuario = obtenerUsuario(

                solicitado
            )
        }

        if (!usuario) {

            await enviarAyuda(

                conn,

                m,

                prefijo,

                true
            )

            return
        }

        // ====================================================
        // 👑 DETECTAR PERFIL EXCLUSIVO
        // ====================================================

        const especial =

            ESPECIALES.get(usuario)

        const estilo = especial

            ? especial

            : seleccionarEstilo(

                m.chat,

                estiloSolicitado
            )

        if (!estilo) {

            await enviar(

                conn,

                m,

                {

                    text: `
⚠️ *Estilo no disponible.*

🎨 Usá *${prefijo}ig estilos* para consultar los diez diseños.
`.trim()
                }
            )

            return
        }

        // ====================================================
        // 👤 IDENTIFICAR SOLICITANTE
        // ====================================================

        const referencias =
            obtenerRemitente(m)

        const identidad =
            await resolverIdentidades(

                conn,

                referencias
            )

        if (pausado()) return

        const jid =

            identidad[0] ||

            normalizarJid(
                m.key?.participant
            ) ||

            normalizarJid(
                m.sender
            )

        const mencion = jid

            ? '@' + jid.split('@')[0]

            : 'Usuario'

        const mentions = jid

            ? [jid]

            : []

        // ====================================================
        // 💌 GENERAR MENSAJE
        // ====================================================

        const caption = crearCaption(

            usuario,

            especial,

            estilo,

            mencion,

            m.chat
        )

        // ====================================================
        // 🎨 GENERAR IMAGEN LOCAL
        // ====================================================

        let imagen = null

        try {

            imagen = especial

                ? await crearEspecial(

                    usuario,

                    especial
                )

                : await crearImagen(

                    usuario,

                    estilo
                )

        } catch {}

        // ====================================================
        // 📄 RESPUESTA ALTERNATIVA
        // ====================================================

        if (
            !Buffer.isBuffer(imagen) ||
            !imagen.length
        ) {

            await enviar(

                conn,

                m,

                {

                    text: caption,

                    mentions
                }
            )

            return
        }

        // ====================================================
        // 📤 ENVIAR TARJETA
        // ====================================================

        await enviar(

            conn,

            m,

            {

                image: imagen,

                caption,

                mentions
            }
        )

    } catch (error) {

        if (es429(error)) {

            activarPausa()
        }

        // Sin registros de consola.
        // Sin reacciones.
        // Sin mensajes innecesarios.

    } finally {

        memoria.procesando.delete(m.chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(ig|instagram|igperfil|perfilig|setig|delig)$/i

handler.help = [

    'ig <usuario>',

    'instagram <usuario>',

    'igperfil <usuario>',

    'perfilig <usuario>',

    'ig <usuario> <estilo>',

    'ig estilos',

    'ig',

    'ig @usuario',

    'setig <usuario>',

    'delig'
]

handler.tags = [

    'tools',

    'internet'
]

handler.group = true

export default handler
