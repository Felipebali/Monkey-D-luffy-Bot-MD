/**
 * WHATSAPP-BOT — SORTEOS ULTRA V2
 * Golden Winner Edition
 *
 * Imagen personalizada
 * Foto de perfil del ganador
 * Premio personalizado
 * Hasta 10 ganadores diferentes
 * Menciones clickeables
 * Exclusivo para owners
 * Compatible con PN y LID
 * Sin privados
 * Sin cooldown
 * Sin spam
 */

import { randomInt } from 'node:crypto'
import { createRequire } from 'node:module'

import {
    createCanvas,
    loadImage,
    GlobalFonts
} from '@napi-rs/canvas'

import axios from 'axios'
import sharp from 'sharp'

const require = createRequire(import.meta.url)

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {

    maxGanadores: 10,

    maxConcurrent: 3,

    maxPremio: 150,

    excluirOwners: false,

    excluirAutor: false,

    photoTimeout: 5000,

    maxPhotoSize: 3 * 1024 * 1024

}

const processing = new Set()

// ============================================================
// COLORES
// ============================================================

const COLORES = {

    oro: '#FFD700',

    oroClaro: '#FFF0A8',

    oroOscuro: '#B8860B',

    blanco: '#FFFFFF',

    fondo: '#100C05',

    secundario: '#E8C76A'

}

// ============================================================
// FUENTE
// ============================================================

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (
        GlobalFonts.registerFromPath(
            font,
            'SorteoRoboto'
        )
    ) {

        FUENTE = 'SorteoRoboto'
    }

} catch (error) {}

// ============================================================
// NORMALIZAR JID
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

    let jid = String(valor).trim()

    jid = jid
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s-]+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    if (
        !/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)
    ) {

        return ''
    }

    return jid
}

// ============================================================
// IDENTIDADES PN Y LID
// ============================================================

async function obtenerIdentidades(conn, valor) {

    const ids = new Set()

    const jid = normalizarJid(valor)

    if (!jid) return ids

    ids.add(jid)

    try {

        if (typeof conn.decodeJid === 'function') {

            const decoded = normalizarJid(
                await conn.decodeJid(jid)
            )

            if (decoded) ids.add(decoded)
        }

        const repository = conn.signalRepository

        const mapping = repository
            ? repository.lidMapping
            : null

        if (mapping) {

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn = normalizarJid(
                    await mapping.getPNForLID(jid)
                )

                if (pn) ids.add(pn)
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const lid = normalizarJid(
                    await mapping.getLIDForPN(jid)
                )

                if (lid) ids.add(lid)
            }
        }

    } catch (error) {}

    return ids
}

// ============================================================
// IDENTIDADES EXCLUIDAS
// ============================================================

async function obtenerExcluidos(conn, m) {

    const excluidos = new Set()

    const valores = []

    // Excluir siempre al propio bot.

    if (conn.user) {

        valores.push(
            conn.user.id,
            conn.user.lid,
            conn.user.jid,
            conn.user.phoneNumber
        )
    }

    // Excluir al autor si está configurado.

    if (CONFIG.excluirAutor) {

        valores.push(m.sender)
    }

    // Excluir owners opcionalmente.

    if (
        CONFIG.excluirOwners &&
        Array.isArray(global.owner)
    ) {

        for (const owner of global.owner) {

            valores.push(
                Array.isArray(owner)
                    ? owner[0]
                    : owner
            )
        }
    }

    for (const valor of valores) {

        const ids = await obtenerIdentidades(
            conn,
            valor
        )

        for (const id of ids) {

            excluidos.add(id)
        }
    }

    return excluidos
}

// ============================================================
// OBTENER PARTICIPANTES
// ============================================================

async function obtenerParticipantes(conn, m) {

    const metadata = await conn.groupMetadata(
        m.chat
    )

    const lista = Array.isArray(metadata.participants)
        ? metadata.participants
        : []

    const excluidos = await obtenerExcluidos(
        conn,
        m
    )

    const registros = []

    for (const p of lista) {

        if (!p) continue

        const jid = normalizarJid(
            p.id || p.jid
        )

        if (!jid) continue

        const ids = await obtenerIdentidades(
            conn,
            jid
        )

        const adicionales = [

            p.id,

            p.jid,

            p.lid,

            p.phoneNumber

        ]

        for (const valor of adicionales) {

            const id = normalizarJid(valor)

            if (id) ids.add(id)
        }

        registros.push({

            jid,

            ids,

            nombre:
                p.notify ||
                p.name ||
                p.verifiedName ||
                ''

        })
    }

    // Unificar registros que comparten identidad.

    const unificados = []

    for (const registro of registros) {

        const coincidencias = unificados.filter(
            item => [...registro.ids].some(
                id => item.ids.has(id)
            )
        )

        if (!coincidencias.length) {

            unificados.push(registro)

            continue
        }

        const principal = coincidencias[0]

        for (const id of registro.ids) {

            principal.ids.add(id)
        }

        if (!principal.nombre) {

            principal.nombre = registro.nombre
        }

        for (const duplicado of coincidencias.slice(1)) {

            for (const id of duplicado.ids) {

                principal.ids.add(id)
            }

            const index = unificados.indexOf(
                duplicado
            )

            if (index >= 0) {

                unificados.splice(index, 1)
            }
        }
    }

    return unificados.filter(

        participante =>

            ![...participante.ids].some(
                id => excluidos.has(id)
            )

    )
}

// ============================================================
// SORTEAR GANADORES DIFERENTES
// Fisher-Yates parcial.
// ============================================================

function sortearGanadores(participantes, cantidad) {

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

    return lista.slice(0, cantidad)
}

// ============================================================
// LIMPIAR TEXTO
// ============================================================

function limpiarTexto(valor, max = 150) {

    return String(valor || '')

        .replace(/[\x00-\x1F\x7F]/g, ' ')

        .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')

        .replace(/\s+/g, ' ')

        .trim()

        .slice(0, max)
}

// ============================================================
// OBTENER NOMBRE
// ============================================================

async function obtenerNombre(conn, participante) {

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

    } catch (error) {}

    nombre = limpiarTexto(nombre, 40)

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
// TIMEOUT AUXILIAR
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
// OBTENER FOTO DE PERFIL
// ============================================================

async function obtenerFoto(conn, jid) {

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

            maxRedirects: 0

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

        )

            .resize(400, 400, {

                fit: 'cover',

                position: 'centre'

            })

            .png()

            .toBuffer()

        return await loadImage(imagen)

    } catch (error) {

        return null
    }
}

// ============================================================
// RECTÁNGULOS REDONDEADOS
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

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
// TEXTO CENTRADO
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
// DIVIDIR TEXTO
// ============================================================

function dividirTexto(ctx, contenido, ancho) {

    const palabras = String(contenido).split(/\s+/)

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
// TEXTO MULTILÍNEA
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

        lineas = lineas.slice(0, maxLineas)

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
// FONDO PREMIUM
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

    // Confeti dorado.

    const colores = [

        '#FFD700',

        '#FFF0A8',

        '#D4AF37',

        '#FFFFFF',

        '#FFB347'

    ]

    for (let i = 0; i < 180; i++) {

        const x = randomInt(25, W - 25)

        const y = randomInt(25, H - 25)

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
// DIBUJAR TROFEO
// ============================================================

function dibujarTrofeo(ctx, x, y, escala = 1) {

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

    // Asas.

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

    // Copa.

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

    // Base.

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

    // Número decorativo.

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
// DIBUJAR AVATAR
// ============================================================

function dibujarAvatar(
    ctx,
    foto,
    nombre,
    x,
    y,
    radio
) {

    // Resplandor.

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

    // Contenido circular.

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
// PANEL DEL PREMIO
// ============================================================

function dibujarPremio(ctx, premio, y) {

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
// ENCABEZADO
// ============================================================

function dibujarEncabezado(ctx) {

    texto(

        ctx,

        'GOLDEN WINNER EDITION',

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
}

// ============================================================
// TARJETA INDIVIDUAL
// ============================================================

function crearTarjetaIndividual(
    ganador,
    premio,
    participantes
) {

    const W = 1000

    const H = 1150

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    dibujarEncabezado(ctx)

    // Trofeo.

    dibujarTrofeo(
        ctx,
        500, 280,
        0.85
    )

    // Foto de perfil.

    dibujarAvatar(

        ctx,

        ganador.foto,

        ganador.nombre,

        500, 500,

        120

    )

    // Ganador.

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

    // Premio.

    dibujarPremio(
        ctx,
        premio,
        775
    )

    // Participantes.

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

    return canvas.toBuffer(
        'image/png'
    )
}

// ============================================================
// TARJETA DE MÚLTIPLES GANADORES
// ============================================================

function crearTarjetaMultiple(
    ganadores,
    premio,
    participantes
) {

    const W = 1000

    const filas = Math.ceil(
        ganadores.length / 2
    )

    const H = 620 + filas * 225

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

    // Paneles de ganadores.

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

        // Posición.

        texto(

            ctx,

            `GANADOR ${i + 1}`,

            x + 220,

            y + 25,

            20,

            COLORES.oro

        )

        // Avatar.

        dibujarAvatar(

            ctx,

            ganador.foto,

            ganador.nombre,

            x + 220,

            y + 100,

            49

        )

        // Nombre.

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

    // Premio compartido como descripción.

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

        500, premioY + 25,

        23,

        COLORES.secundario

    )

    textoMultiple(

        ctx,

        premio,

        500, premioY + 88,

        32,

        '#FFFFFF',

        780,

        3

    )

    texto(

        ctx,

        `${participantes} PARTICIPANTES • ${ganadores.length} GANADORES`,

        500, H - 55,

        24,

        COLORES.oroClaro

    )

    return canvas.toBuffer(
        'image/png'
    )
}

// ============================================================
// INTERPRETAR COMANDO
// ============================================================

function interpretarComando(input) {

    let premio = limpiarTexto(
        input,
        CONFIG.maxPremio + 30
    )

    let cantidad = 1

    // Ejemplo:
    // .sortear 3 | Premio sorpresa

    const multiple = premio.match(
        /^(\d+)\s*\|\s*(.*)$/
    )

    if (multiple) {

        cantidad = Number(multiple[1])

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
// MENÚ DE AYUDA
// ============================================================

function crearMenu(prefix) {

    return [

        '╭━━〔 🎁 *SORTEOS ULTRA* 〕━━╮',

        '┃',

        '┃ 👑 Exclusivo para owners',

        '┃',

        `┃ 🎁 *${prefix}sortear <premio>*`,

        '┃ └─ Sortea un ganador.',

        '┃',

        `┃ 🎉 *${prefix}sortear 3 | <premio>*`,

        '┃ └─ Sortea tres ganadores.',

        '┃',

        `┃ 🏆 Máximo: ${CONFIG.maxGanadores} ganadores.`,

        '┃',

        '╰━━━━━━━━━━━━━━━━━━╯'

    ].join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,

    text = '',

    args = [],

    usedPrefix = '.',

    isOwner,

    isROwner

}) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (
        !String(m.chat || '').endsWith('@g.us')
    ) {

        return
    }

    // Exclusivo para owners.

    if (
        !(
            isOwner ||
            isROwner ||
            m.fromMe ||
            (m.key && m.key.fromMe)
        )
    ) {

        return
    }

    // Evitar sorteos simultáneos.

    if (processing.has(m.chat)) return

    if (
        processing.size >= CONFIG.maxConcurrent
    ) {

        return
    }

    const input = String(

        text || args.join(' ') || ''

    ).trim()

    // Mostrar ayuda.

    if (!input) {

        return m.reply(
            crearMenu(usedPrefix)
        )
    }

    const datos = interpretarComando(
        input
    )

    const premio = datos.premio

    const cantidad = datos.cantidad

    if (!premio) {

        return m.reply(
            '🎁 Escribí el premio del sorteo.'
        )
    }

    if (

        !Number.isInteger(cantidad) ||

        cantidad < 1 ||

        cantidad > CONFIG.maxGanadores

    ) {

        return m.reply(

            `❌ Elegí entre 1 y ${CONFIG.maxGanadores} ganadores.`

        )
    }

    processing.add(m.chat)

    try {

        // Obtener participantes disponibles.

        const participantes =
            await obtenerParticipantes(
                conn,
                m
            )

        if (!participantes.length) {

            return m.reply(
                '❌ No hay participantes disponibles.'
            )
        }

        if (cantidad > participantes.length) {

            return m.reply(

                `❌ Solo hay ${participantes.length} participantes disponibles.`

            )
        }

        // Elegir ganadores.

        const elegidos = sortearGanadores(

            participantes,

            cantidad

        )

        // Obtener nombres y fotos.

        const ganadores = []

        for (let i = 0; i < elegidos.length; i += 3) {

            const lote = elegidos.slice(
                i,
                i + 3
            )

            const resultados = await Promise.all(

                lote.map(async participante => {

                    const [nombre, foto] =
                        await Promise.all([

                            conTimeout(

                                obtenerNombre(
                                    conn,
                                    participante
                                ),

                                5000

                            ).catch(() => 'Participante'),

                            obtenerFoto(

                                conn,

                                participante.jid

                            )

                        ])

                    return {

                        jid: participante.jid,

                        nombre,

                        foto

                    }
                })

            )

            ganadores.push(...resultados)
        }

        // Crear imagen.

        let imagen

        if (ganadores.length === 1) {

            imagen = crearTarjetaIndividual(

                ganadores[0],

                premio,

                participantes.length

            )

        } else {

            imagen = crearTarjetaMultiple(

                ganadores,

                premio,

                participantes.length

            )
        }

        // Optimizar imagen.

        imagen = await sharp(imagen)

            .jpeg({

                quality: 90,

                mozjpeg: true

            })

            .toBuffer()

        // Preparar menciones.

        const mentions = ganadores.map(
            ganador => ganador.jid
        )

        const nombres = ganadores.map(

            ganador =>

                '@' + ganador.jid.split('@')[0]

        )

        // Caption corto.

        const caption = ganadores.length === 1

            ? `🏆 ¡Felicidades, ${nombres[0]}! 🎉`

            : `🏆 ¡Felicidades a los ganadores!\n\n${nombres.join('\n')}`

        // Enviar únicamente el resultado.

        await conn.sendMessage(

            m.chat,

            {

                image: imagen,

                caption,

                mentions

            },

            {

                quoted: m

            }
        )

    } catch (error) {

        // Sin registros de consola.
        // Sin reintentos automáticos.
        // Evita duplicar sorteos.

    } finally {

        processing.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [

    'sortear <premio>',

    'sortear <cantidad> | <premio>'

]

handler.tags = [

    'game',

    'owner'

]

handler.command =
    /^(sortear|sorteo|rifar)$/i

handler.group = true

handler.rowner = true

handler.register = false

handler.limit = false

handler.admin = false

handler.botAdmin = false

export default handler
