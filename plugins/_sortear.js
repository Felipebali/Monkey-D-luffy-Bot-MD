
/**
 * 📂 plugins/sorteos.js
 * 🏆 WHATSAPP-BOT — SORTEOS ULTRA V5.0
 * 👑 Golden Royal Diamond Edition
 * Fusión V4.5 + V5.0
 *
 * .sortear <texto>
 * .sortear <cantidad> | <texto>
 * .ultimosorteo
 *
 * ✅ Menciones reales PN / LID
 * ✅ Hasta 10 ganadores diferentes
 * ✅ Tarjetas doradas personalizadas
 * ✅ Fotografías de perfil
 * ✅ Avatares alternativos
 * ✅ Identificador único
 * ✅ Probabilidad individual
 * ✅ Fecha y hora de Uruguay
 * ✅ Exclusivo para owners
 * ✅ Protección contra duplicados
 * 🚫 Sin privados
 * 🚫 Sin cooldown
 * 🚫 Sin spam
 */

import { randomInt, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

let createCanvas
let loadImage
let axios
let sharp
let FUENTE = 'sans-serif'
let recursos

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxGanadores: 10,
    maxHistorial: 500,
    maxComandos: 3000,
    memoriaComando: 600000,
    metadataTimeout: 8000,
    identityTimeout: 1200,
    identityBudget: 15000,
    identityWorkers: 12,
    renderTimeout: 25000,
    maxConcurrent: 3,
    maxPremio: 150,
    excluirOwners: false,
    excluirAutor: false,
    photoTimeout: 5000,
    maxPhotoSize: 3 * 1024 * 1024
}

const processing = new Set()
const ultimos = new Map()
const comandos = new Map()

const COLORES = {
    oro: '#FFD700',
    oroClaro: '#FFF0A8',
    oroOscuro: '#B8860B',
    blanco: '#FFFFFF',
    fondo: '#100C05',
    secundario: '#E8C76A'
}

// ============================================================
// 📦 CARGAR RECURSOS GRÁFICOS
// ============================================================

async function cargarRecursos() {

    if (!recursos) {

        recursos = (async () => {

            const [canvas, http, img] = await Promise.all([
                import('@napi-rs/canvas'),
                import('axios'),
                import('sharp')
            ])

            createCanvas = canvas.createCanvas
            loadImage = canvas.loadImage
            axios = http.default
            sharp = img.default

            try {

                const font = require.resolve(
                    '@fontsource/roboto/files/roboto-latin-700-normal.woff'
                )

                if (
                    canvas.GlobalFonts.registerFromPath(
                        font,
                        'SorteoRoboto'
                    )
                ) {
                    FUENTE = 'SorteoRoboto'
                }

            } catch {}

            return true

        })().catch(() => {

            recursos = null
            return false

        })
    }

    return recursos
}

// ============================================================
// 💾 MEMORIA CONTROLADA
// ============================================================

function guardar(mapa, clave, valor, max) {

    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > max) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

function limpiarComandos() {

    const ahora = Date.now()

    for (const [k, vence] of comandos) {

        if (vence <= ahora) {
            comandos.delete(k)
        }
    }
}

// ============================================================
// 👤 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    if (typeof valor === 'object') {

        valor =
            valor.id ||
            valor.jid ||
            valor.number ||
            valor.numero ||
            ''
    }

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s-]+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)
        ? jid
        : ''
}

const unicos = a =>
    [...new Set(a.filter(Boolean))]

const coincide = (a, b) =>
    [...a].some(id => b.has(id))

const idsMiembro = p => unicos([
    p.id,
    p.jid,
    p.lid,
    p.phoneNumber,
    p.pn,
    p.participant,
    p.participantAlt
].map(normalizarJid))

// ============================================================
// ⏰ TIMEOUT AUXILIAR
// ============================================================

async function conTimeout(promesa, tiempo) {

    let timer

    try {

        return await Promise.race([

            promesa,

            new Promise((resolve, reject) => {

                timer = setTimeout(() => {

                    reject(
                        new Error('Timeout')
                    )

                }, tiempo)
            })
        ])

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(
    conn,
    valores,
    cache
) {

    const ids = new Set(
        valores.map(normalizarJid).filter(Boolean)
    )

    if (
        !ids.size ||
        (
            [...ids].some(id => id.endsWith('@lid')) &&
            [...ids].some(id => id.endsWith('@s.whatsapp.net'))
        )
    ) return ids

    const jid = [...ids][0]

    const map =
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    const fn = jid.endsWith('@lid')
        ? 'getPNForLID'
        : 'getLIDForPN'

    if (
        !map ||
        typeof map[fn] !== 'function'
    ) return ids

    if (!cache.has(jid)) {

        cache.set(

            jid,

            conTimeout(

                Promise.resolve()
                    .then(() => map[fn](jid)),

                CONFIG.identityTimeout

            ).then(normalizarJid)
                .catch(() => '')
        )
    }

    const alt = await cache.get(jid)

    if (alt) ids.add(alt)

    return ids
}

// ============================================================
// 📢 MENCIONES REALES
// ============================================================

function elegirJid(ids, modo, preferido) {

    const a = [...ids]

    const sufijo = modo === 'lid'

        ? '@lid'

        : '@s.whatsapp.net'

    return a.includes(preferido) &&
        preferido.endsWith(sufijo)

        ? preferido

        : a.find(id => id.endsWith(sufijo)) ||

        (a.includes(preferido)
            ? preferido
            : a[0]) ||

        ''
}

// ============================================================
// 👥 OBTENER PARTICIPANTES REALES
// ============================================================

async function obtenerParticipantes(conn, m) {

    const metadata = await conTimeout(

        Promise.resolve()
            .then(() => conn.groupMetadata(m.chat)),

        CONFIG.metadataTimeout
    )

    if (
        !metadata ||
        !Array.isArray(metadata.participants)
    ) {

        throw Error(
            'No pude obtener la lista del grupo.'
        )
    }

    const cache = new Map()

    const key = m.key || {}

    const modo =

        String(
            metadata.addressingMode ||
            key.addressingMode ||
            ''
        ).toLowerCase() === 'lid' ||

        (
            !metadata.addressingMode &&
            !key.addressingMode &&
            normalizarJid(
                key.participant || m.sender
            ).endsWith('@lid')
        )

            ? 'lid'

            : 'pn'

    // ========================================================
    // 🤖 EXCLUIR AL PROPIO BOT
    // ========================================================

    const bot = conn.user || {}

    const idsBot = await obtenerIdentidades(
        conn,
        [
            bot.id,
            bot.jid,
            bot.lid,
            bot.phoneNumber,
            bot.pn
        ],
        cache
    )

    if (!idsBot.size) {

        throw Error(
            'No pude identificar al bot.'
        )
    }

    const excluidos = new Set(idsBot)

    // ========================================================
    // 👤 EXCLUIR AUTOR OPCIONALMENTE
    // ========================================================

    if (CONFIG.excluirAutor) {

        const ids = await obtenerIdentidades(
            conn,
            [
                m.sender,
                key.participant,
                key.participantAlt,
                m.senderPn,
                m.senderLid
            ],
            cache
        )

        for (const id of ids) {

            excluidos.add(id)
        }
    }

    // ========================================================
    // 👑 EXCLUIR OWNERS OPCIONALMENTE
    // ========================================================

    if (
        CONFIG.excluirOwners &&
        Array.isArray(global.owner)
    ) {

        await conTimeout(

            Promise.all(

                global.owner.map(async owner => {

                    const ids = await obtenerIdentidades(

                        conn,

                        [
                            Array.isArray(owner)

                                ? owner[0]

                                : owner
                        ],

                        cache
                    )

                    for (const id of ids) {

                        excluidos.add(id)
                    }
                })
            ),

            CONFIG.identityBudget
        )
    }

    // ========================================================
    // 👥 REGISTRAR PARTICIPANTES
    // ========================================================

    const registros = metadata.participants

        .filter(Boolean)

        .map(p => ({

            ids: new Set(idsMiembro(p)),

            jid: normalizarJid(
                p.id ||
                p.jid ||
                p.lid ||
                p.phoneNumber
            ),

            nombre:
                p.notify ||
                p.name ||
                p.verifiedName ||
                ''

        })).filter(p => p.ids.size)

    // Detectar grupos con identificadores mezclados.

    const sufijos = new Set([

        ...registros.map(p => p.jid),

        ...excluidos

    ].filter(Boolean).map(id => id.split('@')[1]))

    // ========================================================
    // ⚡ RESOLUCIÓN PARALELA DE IDENTIDADES
    // ========================================================

    if (sufijos.size > 1) {

        let indice = 0
        let detenido = false

        try {

            await conTimeout(

                Promise.all(

                    Array.from({

                        length: Math.min(
                            CONFIG.identityWorkers,
                            registros.length
                        )

                    }, async () => {

                        while (
                            !detenido &&
                            indice < registros.length
                        ) {

                            const p = registros[indice++]

                            p.ids = await obtenerIdentidades(
                                conn,
                                [...p.ids],
                                cache
                            )
                        }
                    })
                ),

                CONFIG.identityBudget
            )

        } finally {

            detenido = true
        }
    }

    // ========================================================
    // 🚫 ELIMINAR PARTICIPANTES DUPLICADOS
    // ========================================================

    const unificados = []

    for (const p of registros) {

        const repetidos = unificados.filter(x =>

            coincide(x.ids, p.ids)
        )

        for (const x of repetidos) {

            for (const id of x.ids) {

                p.ids.add(id)
            }

            if (!p.nombre) {

                p.nombre = x.nombre
            }

            unificados.splice(
                unificados.indexOf(x),
                1
            )
        }

        p.jid = elegirJid(
            p.ids,
            modo,
            p.jid
        )

        unificados.push(p)
    }

    // Comprobar que el bot fue identificado.

    if (
        !unificados.some(p =>
            coincide(p.ids, idsBot)
        )
    ) {

        throw Error(
            'No pude verificar la identidad del bot en el grupo.'
        )
    }

    // Evitar sorteos con PN/LID sin vincular.

    const incompletos = new Set(

        unificados.filter(p =>

            p.ids.size &&

            new Set(

                [...p.ids].map(id =>
                    id.split('@')[1]
                )

            ).size === 1

        ).map(p =>

            [...p.ids][0].split('@')[1]
        )
    )

    if (incompletos.size > 1) {

        throw Error(
            'Hay identidades PN/LID sin vincular.'
        )
    }

    return unificados.filter(p =>

        !coincide(p.ids, excluidos)
    )
}

// ============================================================
// 🎲 SORTEO ALEATORIO SEGURO
// Fisher-Yates parcial + crypto
// ============================================================

function sortearGanadores(
    participantes,
    cantidad
) {

    const lista = [...participantes]

    for (let i = 0; i < cantidad; i++) {

        const j = randomInt(
            i,
            lista.length
        )

        const temporal = lista[i]

        lista[i] = lista[j]

        lista[j] = temporal
    }

    return lista.slice(
        0,
        cantidad
    )
}

// ============================================================
// 📝 LIMPIAR TEXTO
// ============================================================

function limpiarTexto(
    valor,
    max = 150
) {

    return Array.from(

        String(valor || '')

            .replace(/[\x00-\x1F\x7F]/g, ' ')

            .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')

            .replace(/\s+/g, ' ')

            .trim()

    ).slice(0, max).join('')
}

// ============================================================
// 👤 OBTENER NOMBRE DEL GANADOR
// ============================================================

async function obtenerNombre(
    conn,
    participante
) {

    let nombre = participante.nombre

    try {

        if (
            !nombre &&
            typeof conn.getName === 'function'
        ) {

            nombre = await conn.getName(
                participante.jid
            )
        }

    } catch {}

    nombre = limpiarTexto(
        nombre,
        40
    )

    if (
        !nombre ||
        /^[+\d\s-]+$/.test(nombre) ||
        /@(lid|s\.whatsapp\.net)/i.test(nombre)
    ) {

        nombre = 'Participante'
    }

    return nombre
}

// ============================================================
// 🖼️ OBTENER FOTO DE PERFIL
// ============================================================

async function obtenerFoto(conn, jid) {

    const controller = new AbortController()

    const timer = setTimeout(
        () => controller.abort(),
        CONFIG.photoTimeout * 2
    )

    try {

        const url = await conTimeout(

            conn.profilePictureUrl(
                jid,
                'image'
            ),

            CONFIG.photoTimeout
        )

        if (!url) return null

        const parsed = new URL(url)

        if (
            parsed.protocol !== 'https:' ||
            parsed.username ||
            parsed.password ||
            parsed.port
        ) {

            return null
        }

        const host = parsed.hostname.toLowerCase()

        const permitido =

            host === 'whatsapp.net' ||

            host.endsWith('.whatsapp.net') ||

            host === 'fbcdn.net' ||

            host.endsWith('.fbcdn.net') ||

            host === 'whatsapp.com' ||

            host.endsWith('.whatsapp.com')

        if (!permitido) return null

        const response = await axios.get(url, {

            responseType: 'arraybuffer',

            timeout: CONFIG.photoTimeout,

            maxContentLength: CONFIG.maxPhotoSize,

            maxRedirects: 0,

            signal: controller.signal

        })

        const buffer = Buffer.from(
            response.data
        )

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxPhotoSize
        ) {

            return null
        }

        const imagen = await sharp(

            buffer,

            {
                limitInputPixels: 10000000
            }

        ).resize(400, 400, {

            fit: 'cover',

            position: 'centre'

        }).png().toBuffer()

        return await loadImage(imagen)

    } catch {

        return null

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🎨 RECTÁNGULOS REDONDEADOS
// ============================================================

function rectangulo(
    ctx,
    x,
    y,
    w,
    h,
    r
) {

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
// 🔤 TEXTO PREMIUM
// ============================================================

function texto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 900,
    align = 'center'
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = align

    ctx.textBaseline = 'middle'

    ctx.fillStyle = color

    ctx.fillText(
        String(contenido),
        x,
        y,
        ancho
    )
}

// ============================================================
// 📝 DIVIDIR TEXTO
// ============================================================

function dividirTexto(
    ctx,
    contenido,
    ancho
) {

    const palabras = String(contenido)
        .split(/\s+/)

    const lineas = []

    let linea = ''

    for (const palabra of palabras) {

        const prueba = linea

            ? `${linea} ${palabra}`

            : palabra

        if (
            linea &&
            ctx.measureText(prueba).width > ancho
        ) {

            lineas.push(linea)

            linea = palabra

        } else {

            linea = prueba
        }
    }

    if (linea) lineas.push(linea)

    return lineas
}

// ============================================================
// 🔤 TEXTO MULTILÍNEA
// ============================================================

function textoMultiple(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho,
    maxLineas = 3
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    let lineas = dividirTexto(
        ctx,
        contenido,
        ancho
    )

    while (
        lineas.length > maxLineas &&
        size > 22
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`

        lineas = dividirTexto(
            ctx,
            contenido,
            ancho
        )
    }

    if (lineas.length > maxLineas) {

        lineas = lineas.slice(
            0,
            maxLineas
        )

        lineas[maxLineas - 1] += '...'
    }

    const salto = size * 1.3

    const inicio =
        y - (lineas.length - 1) * salto / 2

    lineas.forEach((linea, i) => {

        texto(
            ctx,
            linea,
            x,
            inicio + i * salto,
            size,
            color,
            ancho
        )
    })
}

// ============================================================
// 👑 FONDO GOLDEN ROYAL DIAMOND
// ============================================================

function dibujarFondo(ctx, W, H) {

    const fondo = ctx.createRadialGradient(

        W / 2, 350, 20,

        W / 2, H / 2, H * 0.8
    )

    fondo.addColorStop(0, '#60450D')

    fondo.addColorStop(0.5, '#211705')

    fondo.addColorStop(1, '#080705')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // ✨ Confeti dorado.

    const colores = [

        '#FFD700',

        '#FFF0A8',

        '#D4AF37',

        '#FFFFFF',

        '#FFB347'
    ]

    for (let i = 0; i < 180; i++) {

        const x = randomInt(
            25,
            W - 25
        )

        const y = randomInt(
            25,
            H - 25
        )

        ctx.save()

        ctx.translate(x, y)

        ctx.rotate(
            randomInt(360) * Math.PI / 180
        )

        ctx.globalAlpha =
            randomInt(15, 65) / 100

        ctx.fillStyle = colores[
            randomInt(colores.length)
        ]

        ctx.fillRect(

            -2,

            -4,

            randomInt(2, 7),

            randomInt(4, 13)
        )

        ctx.restore()
    }

    // Marco exterior.

    rectangulo(
        ctx,
        22, 22,
        W - 44,
        H - 44,
        35
    )

    ctx.strokeStyle = '#D4AF37'

    ctx.lineWidth = 3

    ctx.stroke()

    // Marco interior.

    rectangulo(
        ctx,
        34, 34,
        W - 68,
        H - 68,
        28
    )

    ctx.strokeStyle = '#FFD70044'

    ctx.lineWidth = 2

    ctx.stroke()
}

// ============================================================
// 🏆 DIBUJAR TROFEO DORADO
// ============================================================

function dibujarTrofeo(
    ctx,
    x,
    y,
    escala = 1
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(escala, escala)

    const oro = ctx.createLinearGradient(

        -100, -100,

        100, 100
    )

    oro.addColorStop(0, '#FFF4B5')

    oro.addColorStop(0.45, '#FFD700')

    oro.addColorStop(1, '#A66C00')

    // Asas del trofeo.

    ctx.strokeStyle = '#D4AF37'

    ctx.lineWidth = 13

    ctx.lineCap = 'round'

    ctx.beginPath()

    ctx.moveTo(-65, -75)

    ctx.lineTo(-115, -75)

    ctx.quadraticCurveTo(
        -120, 10,
        -48, 15
    )

    ctx.stroke()

    ctx.beginPath()

    ctx.moveTo(65, -75)

    ctx.lineTo(115, -75)

    ctx.quadraticCurveTo(
        120, 10,
        48, 15
    )

    ctx.stroke()

    // Copa principal.

    ctx.beginPath()

    ctx.moveTo(-75, -95)

    ctx.lineTo(75, -95)

    ctx.quadraticCurveTo(
        75, 30,
        0, 45
    )

    ctx.quadraticCurveTo(
        -75, 30,
        -75, -95
    )

    ctx.closePath()

    ctx.shadowColor = '#FFD700'

    ctx.shadowBlur = 25

    ctx.fillStyle = oro

    ctx.fill()

    ctx.shadowBlur = 0

    // Base del trofeo.

    rectangulo(
        ctx,
        -13, 40,
        26, 45,
        5
    )

    ctx.fillStyle = oro

    ctx.fill()

    rectangulo(
        ctx,
        -55, 80,
        110, 25,
        6
    )

    ctx.fill()

    rectangulo(
        ctx,
        -75, 100,
        150, 22,
        6
    )

    ctx.fill()

    texto(
        ctx,
        '1',
        0, -28,
        65,
        '#8A5A00',
        100
    )

    ctx.restore()
}

// ============================================================
// 👤 AVATAR DEL GANADOR
// ============================================================

function dibujarAvatar(
    ctx,
    foto,
    nombre,
    x,
    y,
    radio
) {

    // Resplandor exterior.

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        radio + 13,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#FFD70022'

    ctx.fill()

    ctx.save()

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.clip()

    if (foto) {

        ctx.drawImage(
            foto,
            x - radio,
            y - radio,
            radio * 2,
            radio * 2
        )

    } else {

        // Avatar alternativo dorado.

        const fondo = ctx.createLinearGradient(

            x - radio,

            y - radio,

            x + radio,

            y + radio
        )

        fondo.addColorStop(0, '#654B12')

        fondo.addColorStop(1, '#181207')

        ctx.fillStyle = fondo

        ctx.fillRect(
            x - radio,
            y - radio,
            radio * 2,
            radio * 2
        )

        const iniciales = String(nombre)

            .split(/\s+/)

            .slice(0, 2)

            .map(palabra => palabra.charAt(0))

            .join('')

            .toUpperCase()

        texto(
            ctx,
            iniciales || '?',
            x,
            y,
            radio * 0.85,
            COLORES.oroClaro,
            radio * 1.7
        )
    }

    ctx.restore()

    // Borde dorado.

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        radio + 3,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = COLORES.oro

    ctx.lineWidth = 5

    ctx.stroke()
}

// ============================================================
// 🎁 PANEL DEL PREMIO
// ============================================================

function dibujarPremio(
    ctx,
    premio,
    y
) {

    rectangulo(
        ctx,
        65, y,
        870, 185,
        25
    )

    ctx.fillStyle = '#FFD7000D'

    ctx.fill()

    ctx.strokeStyle = '#FFD70066'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        'PREMIO DEL SORTEO',
        500, y + 32,
        25,
        COLORES.secundario
    )

    textoMultiple(
        ctx,
        premio,
        500,
        y + 110,
        45,
        '#FFFFFF',
        780,
        3
    )
}

// ============================================================
// 👑 ENCABEZADO GOLDEN ROYAL DIAMOND
// ============================================================

function dibujarEncabezado(ctx) {

    texto(
        ctx,
        'GOLDEN ROYAL • DIAMOND V5.0',
        500, 76,
        25,
        COLORES.secundario
    )

    texto(
        ctx,
        'SORTEOS ULTRA',
        500, 137,
        65,
        '#FFFFFF'
    )

    ctx.fillStyle = '#FFD70055'

    ctx.fillRect(
        220, 184,
        560, 2
    )

    // 💎 Diamantes decorativos.

    for (const x of [105, 895]) {

        ctx.beginPath()

        ctx.moveTo(x, 121)

        ctx.lineTo(x + 15, 137)

        ctx.lineTo(x, 153)

        ctx.lineTo(x - 15, 137)

        ctx.closePath()

        ctx.fillStyle = '#FFF0A8'

        ctx.fill()

        ctx.strokeStyle = '#D4AF37'

        ctx.lineWidth = 2

        ctx.stroke()
    }
}

// ============================================================
// 🏆 TARJETA DE GANADOR INDIVIDUAL
// ============================================================

function crearTarjetaIndividual(
    ganador,
    premio,
    participantes,
    referencia,
    fecha,
    prob
) {

    const W = 1000

    const H = 1260

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    dibujarEncabezado(ctx)

    dibujarTrofeo(
        ctx,
        500, 280,
        0.85
    )

    // Foto del ganador.

    dibujarAvatar(
        ctx,
        ganador.foto,
        ganador.nombre,
        500, 500,
        120
    )

    texto(
        ctx,
        'GANADOR OFICIAL',
        500, 660,
        28,
        COLORES.oro
    )

    texto(
        ctx,
        ganador.nombre,
        500, 720,
        60,
        '#FFFFFF',
        850
    )

    dibujarPremio(
        ctx,
        premio,
        775
    )

    texto(
        ctx,
        `${participantes} PARTICIPANTES • 1 GANADOR`,
        500, 1000,
        26,
        COLORES.secundario
    )

    texto(
        ctx,
        '¡FELICIDADES!',
        500, 1050,
        34,
        COLORES.oroClaro
    )

    texto(
        ctx,
        'WHATSAPP-BOT • SORTEOS',
        500, 1100,
        21,
        '#FFFFFF88'
    )

    texto(
        ctx,
        `PROBABILIDAD INDIVIDUAL: ${prob}%`,
        500,
        H - 112,
        22,
        COLORES.oroClaro,
        840
    )

    texto(
        ctx,
        fecha,
        500,
        H - 77,
        20,
        COLORES.secundario,
        840
    )

    texto(
        ctx,
        referencia,
        500,
        H - 42,
        18,
        COLORES.secundario,
        840
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 🏆 TARJETA DE MÚLTIPLES GANADORES
// ============================================================

function crearTarjetaMultiple(
    ganadores,
    premio,
    participantes,
    referencia,
    fecha,
    prob
) {

    const W = 1000

    const filas = Math.ceil(
        ganadores.length / 2
    )

    const H = 755 + filas * 225

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    dibujarEncabezado(ctx)

    dibujarTrofeo(
        ctx,
        500, 260,
        0.55
    )

    texto(
        ctx,
        `${ganadores.length} GANADORES OFICIALES`,
        500, 350,
        35,
        COLORES.oro
    )

    // Paneles individuales de ganadores.

    ganadores.forEach((ganador, i) => {

        const fila = Math.floor(i / 2)

        const columna = i % 2

        const ultimoImpar =

            ganadores.length % 2 !== 0 &&

            i === ganadores.length - 1

        const x = ultimoImpar

            ? 280

            : 55 + columna * 450

        const y = 390 + fila * 225

        rectangulo(
            ctx,
            x, y,
            440, 205,
            20
        )

        ctx.fillStyle = '#FFD7000B'

        ctx.fill()

        ctx.strokeStyle = '#FFD70055'

        ctx.lineWidth = 2

        ctx.stroke()

        texto(
            ctx,
            `GANADOR ${i + 1}`,
            x + 220,
            y + 25,
            20,
            COLORES.oro
        )

        dibujarAvatar(
            ctx,
            ganador.foto,
            ganador.nombre,
            x + 220,
            y + 100,
            49
        )

        texto(
            ctx,
            ganador.nombre,
            x + 220,
            y + 175,
            29,
            '#FFFFFF',
            400
        )
    })

    const premioY = 400 + filas * 225

    rectangulo(
        ctx,
        65, premioY,
        870, 140,
        25
    )

    ctx.fillStyle = '#FFD7000D'

    ctx.fill()

    ctx.strokeStyle = '#FFD70066'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        'PREMIO DEL SORTEO',
        500,
        premioY + 25,
        23,
        COLORES.secundario
    )

    textoMultiple(
        ctx,
        premio,
        500,
        premioY + 88,
        32,
        '#FFFFFF',
        780,
        3
    )

    texto(
        ctx,
        `${participantes} PARTICIPANTES • ${ganadores.length} GANADORES`,
        500,
        H - 150,
        24,
        COLORES.oroClaro
    )

    texto(
        ctx,
        `PROBABILIDAD INDIVIDUAL: ${prob}%`,
        500,
        H - 112,
        22,
        COLORES.oroClaro,
        840
    )

    texto(
        ctx,
        fecha,
        500,
        H - 77,
        20,
        COLORES.secundario,
        840
    )

    texto(
        ctx,
        referencia,
        500,
        H - 42,
        18,
        COLORES.secundario,
        840
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📝 INTERPRETAR COMANDO
// ============================================================

function interpretarComando(input) {

    let premio = String(input || '')

        .replace(/\s+/g, ' ')

        .trim()

    let cantidad = 1

    // .sortear <texto>
    // .sortear 3 | <texto>

    const multiple = premio.match(
        /^([+-]?\d+(?:[.,]\d+)?)\s*\|\s*(.*)$/
    )

    if (multiple) {

        cantidad = /^[0-9]+$/.test(multiple[1])

            ? Number(multiple[1])

            : NaN

        premio = limpiarTexto(
            multiple[2],
            CONFIG.maxPremio
        )

    } else {

        premio = limpiarTexto(
            premio,
            CONFIG.maxPremio
        )
    }

    return {
        cantidad,
        premio
    }
}

// ============================================================
// 📋 MENÚ DE SORTEOS
// ============================================================

function crearMenu(prefix) {

    return [
        '╭━━〔 🎁 *SORTEOS ULTRA V5.0* 〕━━╮',
        '┃',
        '┃ 👑 Exclusivo para owners',
        '┃',
        `┃ 🎁 *${prefix}sortear <texto>*`,
        '┃ └─ Sortea un ganador.',
        '┃',
        `┃ 🎉 *${prefix}sortear 3 | <texto>*`,
        '┃ └─ Sortea tres ganadores.',
        '┃',
        `┃ 🏆 Máximo: ${CONFIG.maxGanadores} ganadores.`,
        '┃',
        `┃ 📋 *${prefix}ultimosorteo*`,
        '┃ └─ Consulta el último resultado.',
        '┃',
        '╰━━━━━━━━━━━━━━━━━━╯'
    ].join('\n')
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, e = {}) => {

    const {
        conn,
        isOwner,
        isROwner
    } = e

    // ========================================================
    // 🏢 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (
        !conn ||
        !m.isGroup ||
        !String(m.chat || '').endsWith('@g.us')
    ) return

    // ========================================================
    // 👑 EXCLUSIVO PARA OWNERS
    // ========================================================

    if (
        !(
            isOwner ||
            isROwner ||
            m.fromMe ||
            (m.key && m.key.fromMe)
        )
    ) return

    const reply = text => conn.sendMessage(

        m.chat,

        { text },

        { quoted: m }
    )

    const p = e.usedPrefix || '.'

    const input = String(

        e.text ||

        (
            Array.isArray(e.args)

                ? e.args.join(' ')

                : ''
        )

    ).trim()

    const consultar =

        String(e.command || '')
            .toLowerCase() === 'ultimosorteo'

    // ========================================================
    // 📋 RECUPERAR ÚLTIMO SORTEO
    // ========================================================

    if (consultar) {

        if (processing.has(m.chat)) return

        const ultimo = ultimos.get(m.chat)

        if (!ultimo) {

            return reply(
                '📋 No hay sorteos registrados desde el último inicio del bot.'
            )
        }

        return conn.sendMessage(

            m.chat,

            {

                text:

                    '📋 *ÚLTIMO SORTEO — RESULTADO ORIGINAL*\n\n' +

                    ultimo.caption +

                    (
                        ultimo.entregado

                            ? ''

                            : '\n\n⚠️ El envío inicial no fue confirmado.'
                    ),

                mentions: [...ultimo.mentions]

            },

            { quoted: m }
        )
    }

    // ========================================================
    // 📋 MOSTRAR MENÚ
    // ========================================================

    if (!input) {

        return reply(crearMenu(p))
    }

    limpiarComandos()

    // ========================================================
    // 🚫 EVITAR COMANDOS DUPLICADOS
    // ========================================================

    const clave =

        m.key && m.key.id

            ? `${m.chat}:${m.key.id}`

            : ''

    if (
        clave &&
        comandos.has(clave)
    ) return

    // ========================================================
    // 🛡️ EVITAR SORTEOS SIMULTÁNEOS
    // ========================================================

    if (
        processing.has(m.chat) ||
        processing.size >= CONFIG.maxConcurrent
    ) return

    const {
        premio,
        cantidad
    } = interpretarComando(input)

    if (!premio) {

        return reply(
            '🎁 Escribí el premio del sorteo.'
        )
    }

    if (
        !Number.isSafeInteger(cantidad) ||
        cantidad < 1 ||
        cantidad > CONFIG.maxGanadores
    ) {

        return reply(

            `❌ Elegí entre 1 y ${CONFIG.maxGanadores} ganadores.`
        )
    }

    processing.add(m.chat)

    let envioIniciado = false

    try {

        // ====================================================
        // 👥 OBTENER PARTICIPANTES
        // ====================================================

        const participantes =

            await obtenerParticipantes(
                conn,
                m
            )

        if (!participantes.length) {

            return await reply(
                '❌ No hay participantes disponibles.'
            )
        }

        if (cantidad > participantes.length) {

            return await reply(

                `❌ Solo hay ${participantes.length} participantes disponibles.`
            )
        }

        // ====================================================
        // 🎲 ELEGIR GANADORES
        // ====================================================

        const elegidos = sortearGanadores(

            participantes,

            cantidad
        )

        // ====================================================
        // 🆔 REFERENCIA ÚNICA
        // ====================================================

        const id =

            'SRT-' +

            randomUUID()

                .replace(/-/g, '')

                .slice(0, 12)

                .toUpperCase()

        // ====================================================
        // 🇺🇾 FECHA Y HORA DE URUGUAY
        // ====================================================

        const fecha = new Date().toLocaleString(

            'es-UY',

            {

                timeZone: 'America/Montevideo',

                dateStyle: 'short',

                timeStyle: 'short'

            }
        )

        // ====================================================
        // 📢 MENCIONES REALES
        // ====================================================

        const mentions = elegidos.map(g => g.jid)

        const nombres = mentions.map(j =>

            '@' + j.split('@')[0]
        )

        // ====================================================
        // 📊 PROBABILIDAD INDIVIDUAL
        // ====================================================

        const prob =

            (
                cantidad /
                participantes.length *
                100
            ).toLocaleString(

                'es-UY',

                {
                    maximumFractionDigits: 4
                }
            )

        // ====================================================
        // 🏆 MENSAJE GOLDEN ROYAL DIAMOND
        // ====================================================

        const caption = `╭━━〔 🏆 *SORTEOS ULTRA V5.0* 〕━━╮
┃ 🎁 Premio: ${premio}
┃ 🆔 ${id}
┃ 🕒 ${fecha}
┃ 👥 Participantes: ${participantes.length}
┃ 🏆 Ganadores: ${cantidad}
┃ 🎲 Probabilidad individual: ${prob}%
╰━━━━━━━━━━━━━━━━━━╯

${nombres.map((n, i) => `🏅 ${i + 1}. ${n}`).join('\n')}

🎉 ¡Felicitaciones!
> WHATSAPP-BOT • Golden Royal Diamond Edition`

        // ====================================================
        // 💾 GUARDAR RESULTADO ANTES DE GENERAR IMAGEN
        // ====================================================

        const resultado = {

            caption,

            mentions: [...mentions],

            entregado: false

        }

        guardar(
            ultimos,
            m.chat,
            resultado,
            CONFIG.maxHistorial
        )

        if (clave) {

            guardar(

                comandos,

                clave,

                Date.now() + CONFIG.memoriaComando,

                CONFIG.maxComandos
            )
        }

        // ====================================================
        // 🎨 GENERAR TARJETA PREMIUM
        // ====================================================

        let imagen = null

        let renderCancelado = false

        try {

            imagen = await conTimeout(

                (async () => {

                    if (
                        !await cargarRecursos() ||
                        renderCancelado
                    ) {

                        return null
                    }

                    const ganadores = []

                    // Procesar fotos en lotes de cinco.

                    for (
                        let i = 0;
                        i < elegidos.length;
                        i += 5
                    ) {

                        const lote = await Promise.all(

                            elegidos.slice(i, i + 5)

                                .map(async g => {

                                    const [nombre, foto] =

                                        await Promise.all([

                                            conTimeout(

                                                obtenerNombre(
                                                    conn,
                                                    g
                                                ),

                                                5000

                                            ).catch(() => 'Participante'),

                                            obtenerFoto(
                                                conn,
                                                g.jid
                                            )

                                        ])

                                    return {

                                        jid: g.jid,

                                        nombre,

                                        foto

                                    }
                                })
                        )

                        if (renderCancelado) {

                            return null
                        }

                        ganadores.push(...lote)
                    }

                    // =================================================
                    // 🖼️ TARJETA INDIVIDUAL O MÚLTIPLE
                    // =================================================

                    const png = cantidad === 1

                        ? crearTarjetaIndividual(

                            ganadores[0],

                            premio,

                            participantes.length,

                            id,

                            fecha,

                            prob

                        )

                        : crearTarjetaMultiple(

                            ganadores,

                            premio,

                            participantes.length,

                            id,

                            fecha,

                            prob
                        )

                    // Optimizar calidad y tamaño.

                    return sharp(png)

                        .jpeg({

                            quality: 90,

                            mozjpeg: true

                        })

                        .toBuffer()

                })(),

                CONFIG.renderTimeout
            )

        } catch {

            renderCancelado = true
        }

        // ====================================================
        // 📤 ENVIAR RESULTADO
        // ====================================================

        envioIniciado = true

        // Si falla Canvas, conservar el mismo sorteo
        // y enviar el resultado únicamente en texto.
        //
        // Nunca volver a elegir los ganadores.
        // Nunca repetir automáticamente un envío incierto.

        await conn.sendMessage(

            m.chat,

            imagen

                ? {

                    image: imagen,

                    caption,

                    mentions

                }

                : {

                    text: caption,

                    mentions

                },

            {

                quoted: m

            }
        )

        resultado.entregado = true

    } catch (error) {

        // ====================================================
        // ⚠️ CONTROL DE ERRORES
        // ====================================================

        if (!envioIniciado) {

            try {

                await reply(

                    '❌ No se pudo realizar el sorteo. ' +

                    (
                        error.message === 'Timeout'

                            ? 'La consulta superó el tiempo límite.'

                            : 'Verificá los participantes e intentá nuevamente.'
                    )
                )

            } catch {}
        }

        // Sin registros innecesarios en consola.
        // Sin reintentos automáticos.
        // Sin duplicar ganadores.

    } finally {

        processing.delete(m.chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [

    'sortear <texto>',

    'sortear <cantidad> | <texto>',

    'ultimosorteo'

]

handler.tags = [

    'game',

    'owner'

]

handler.command =

    /^(sortear|sorteo|rifar|ultimosorteo)$/i

handler.group = true

// Permisos manuales para owners y root owners.

handler.rowner = false
handler.owner = false
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
