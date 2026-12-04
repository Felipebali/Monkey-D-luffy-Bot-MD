
/**
 * WHATSAPP-BOT — INSTAGRAM ULTRA V2.1
 * Royal Special Edition
 *
 * Tarjetas exclusivas para Owner y Patrona.
 * Imagen premium generada con Canvas.
 * Menciones reales PN / LID.
 * Sin APIs externas.
 * Sin cooldown.
 * Sin reacciones.
 * Sin privados.
 * Sin registros de consola.
 */

import {
    createCanvas,
    GlobalFonts
} from '@napi-rs/canvas'

import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const procesando = new Set()

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '2.1 ULTRA',
    width: 1000,
    height: 1100,
    maxConcurrent: 3
}

// ============================================================
// 👑 PERFILES EXCLUSIVOS
// ============================================================

const ESPECIALES = new Map([

    // 👑 OWNER DEL BOT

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

        dedicatoria:
            'El dueño del bot merece una tarjeta exclusiva.',

        tipo: 'owner'
    }],

    // 💖 LA PATRONA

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

        dedicatoria:
            'Hermosa, única y toda una patrona. 🌹',

        tipo: 'patrona'
    }]
])

// ============================================================
// 🔤 FUENTE
// ============================================================

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (
        GlobalFonts.registerFromPath(
            font,
            'InstagramRoboto'
        )
    ) {

        FUENTE = 'InstagramRoboto'
    }

} catch (error) {}

// ============================================================
// 🎨 COLORES ORIGINALES
// ============================================================

const COLORES = [
    '#FEDA75',
    '#FA7E1E',
    '#D62976',
    '#962FBF',
    '#4F5BD5'
]

// ============================================================
// 👤 NORMALIZAR JID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    if (!/^\d+@(lid|s\.whatsapp\.net)$/.test(jid)) {

        return ''
    }

    return jid
}

// ============================================================
// 📸 OBTENER USUARIO DE INSTAGRAM
// ============================================================

function obtenerUsuario(entrada) {

    let usuario = String(entrada || '').trim()

    if (!usuario) return ''

    if (
        /^(https?:\/\/|(?:www\.)?instagram\.com\/)/i
            .test(usuario)
    ) {

        try {

            if (!/^https?:\/\//i.test(usuario)) {

                usuario = 'https://' + usuario
            }

            const url = new URL(usuario)

            const host = url.hostname.toLowerCase()

            const dominios = [
                'instagram.com',
                'www.instagram.com',
                'm.instagram.com'
            ]

            if (!dominios.includes(host)) {

                return ''
            }

            if (
                url.username ||
                url.password ||
                url.port
            ) {

                return ''
            }

            const partes = url.pathname
                .split('/')
                .filter(Boolean)

            if (partes.length !== 1) {

                return ''
            }

            usuario = decodeURIComponent(partes[0])

        } catch (error) {

            return ''
        }
    }

    usuario = usuario
        .replace(/^@/, '')
        .trim()
        .toLowerCase()

    if (!/^[a-z0-9._]{1,30}$/.test(usuario)) {

        return ''
    }

    if (
        usuario.startsWith('.') ||
        usuario.endsWith('.') ||
        usuario.includes('..')
    ) {

        return ''
    }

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
        'api'
    ]

    if (reservados.includes(usuario)) {

        return ''
    }

    return usuario
}

// ============================================================
// 🖌️ RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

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

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = 'center'

    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 14
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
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
// 🌈 DEGRADADO INSTAGRAM
// ============================================================

function degradadoInstagram(ctx, x, y, w, h) {

    const gradiente = ctx.createLinearGradient(
        x,
        y + h,
        x + w,
        y
    )

    COLORES.forEach((color, i) => {

        gradiente.addColorStop(
            i / (COLORES.length - 1),
            color
        )
    })

    return gradiente
}

// ============================================================
// ✨ DESTELLOS
// ============================================================

function destello(ctx, x, y, size, color) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.moveTo(0, -size)

    ctx.lineTo(size * 0.25, -size * 0.25)

    ctx.lineTo(size, 0)

    ctx.lineTo(size * 0.25, size * 0.25)

    ctx.lineTo(0, size)

    ctx.lineTo(-size * 0.25, size * 0.25)

    ctx.lineTo(-size, 0)

    ctx.lineTo(-size * 0.25, -size * 0.25)

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 💡 ILUMINACIÓN
// ============================================================

function iluminar(ctx, x, y, radio, color, W, H) {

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

    ctx.fillRect(0, 0, W, H)
}

// ============================================================
// 📸 LOGO VECTORIAL DE INSTAGRAM
// ============================================================

function dibujarLogo(ctx, x, y, size) {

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

    ctx.fillStyle = degradadoInstagram(
        ctx,
        -mitad,
        -mitad,
        size,
        size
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

function dibujarUsuario(ctx, x, y, radio) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.arc(
        0, 0,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#D6297625'

    ctx.fill()

    ctx.strokeStyle = '#F472B6'

    ctx.lineWidth = 3

    ctx.stroke()

    // Cabeza.

    ctx.beginPath()

    ctx.arc(
        0,
        -radio * 0.27,
        radio * 0.25,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#F9A8D4'

    ctx.fill()

    // Cuerpo.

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
// 🎨 FONDO PREMIUM ORIGINAL
// ============================================================

function dibujarFondo(ctx, W, H) {

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#190D24')

    fondo.addColorStop(0.5, '#110B1C')

    fondo.addColorStop(1, '#30152D')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    iluminar(
        ctx,
        100, 250,
        600,
        '#D62976',
        W, H
    )

    iluminar(
        ctx,
        900, 750,
        650,
        '#962FBF',
        W, H
    )

    iluminar(
        ctx,
        150, 1050,
        400,
        '#FA7E1E',
        W, H
    )

    // Partículas luminosas.

    ctx.save()

    for (let i = 0; i < 180; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            COLORES[randomInt(COLORES.length)]

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 6),
            0,
            Math.PI * 2
        )

        ctx.fill()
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
            COLORES[randomInt(COLORES.length)]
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

    ctx.strokeStyle = degradadoInstagram(
        ctx,
        0, 0,
        W, H
    )

    ctx.lineWidth = 5

    ctx.stroke()

    // Segundo marco.

    rectangulo(
        ctx,
        38, 38,
        W - 76,
        H - 76,
        30
    )

    ctx.strokeStyle = '#F9A8D430'

    ctx.lineWidth = 2

    ctx.stroke()
}

// ============================================================
// 📸 TARJETA ORIGINAL PARA TODOS LOS DEMÁS USUARIOS
// ============================================================

function crearImagen(usuario) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    // Logo principal.

    dibujarLogo(ctx, 500, 180, 210)

    destello(
        ctx,
        325,
        180,
        18,
        '#FEDA75'
    )

    destello(
        ctx,
        675,
        180,
        18,
        '#F9A8D4'
    )

    // Encabezado.

    texto(
        ctx,
        'INSTAGRAM',
        500, 375, 85,
        '#FFFFFF'
    )

    texto(
        ctx,
        'S O C I A L   P R O F I L E',
        500, 435, 25,
        '#F9A8D4'
    )

    // Tarjeta central.

    rectangulo(
        ctx,
        65, 495,
        870, 340,
        30
    )

    ctx.fillStyle = '#FFFFFF0B'

    ctx.fill()

    ctx.strokeStyle = degradadoInstagram(
        ctx,
        65, 495,
        870, 340
    )

    ctx.lineWidth = 3

    ctx.stroke()

    dibujarUsuario(
        ctx,
        500,
        580,
        48
    )

    texto(
        ctx,
        'USUARIO SOLICITADO',
        500, 655, 24,
        '#F9A8D4'
    )

    texto(
        ctx,
        '@' + usuario,
        500, 725, 70,
        '#FFFFFF',
        790
    )

    texto(
        ctx,
        'instagram.com/' + usuario,
        500, 785, 29,
        '#D8B4FE',
        790
    )

    // Etiqueta decorativa.

    rectangulo(
        ctx,
        185, 880,
        630, 80,
        40
    )

    ctx.fillStyle = degradadoInstagram(
        ctx,
        185, 880,
        630, 80
    )

    ctx.shadowColor = '#D62976'

    ctx.shadowBlur = 20

    ctx.fill()

    ctx.shadowBlur = 0

    texto(
        ctx,
        'PERFIL DE INSTAGRAM',
        500, 920, 32,
        '#FFFFFF',
        580
    )

    // Pie de imagen.

    texto(
        ctx,
        CONFIG.nombre,
        500, 1015, 30,
        '#F9A8D4'
    )

    texto(
        ctx,
        'SOCIAL MEDIA COLLECTION',
        500, 1050, 19,
        '#A1A1AA'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 👑 CORONA VECTORIAL
// ============================================================

function corona(ctx, x, y, escala, color) {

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

function corazon(ctx, x, y, size, color) {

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
// 👑 GENERADOR DE TARJETAS EXCLUSIVAS
// ============================================================

function crearEspecial(usuario, e) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    // Degradado personalizado.

    const grad = (x, y, w, h) => {

        const g = ctx.createLinearGradient(
            x,
            y + h,
            x + w,
            y
        )

        e.colores.forEach((color, i) => {

            g.addColorStop(
                i / 2,
                color
            )
        })

        return g
    }

    // ========================================================
    // 🎨 FONDO EXCLUSIVO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    e.fondo.forEach((color, i) => {

        fondo.addColorStop(
            i / 2,
            color
        )
    })

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    iluminar(
        ctx,
        150, 180,
        600,
        e.colores[1],
        W, H
    )

    iluminar(
        ctx,
        850, 850,
        650,
        e.colores[2],
        W, H
    )

    // ========================================================
    // ✨ PARTÍCULAS Y CORAZONES
    // ========================================================

    ctx.save()

    for (let i = 0; i < 150; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        const x = randomInt(45, W - 45)

        const y = randomInt(45, H - 45)

        const color = e.colores[
            randomInt(e.colores.length)
        ]

        if (
            e.tipo === 'patrona' &&
            i % 7 === 0
        ) {

            corazon(
                ctx,
                x,
                y,
                randomInt(5, 14),
                color
            )

        } else {

            destello(
                ctx,
                x,
                y,
                randomInt(2, 9),
                color
            )
        }
    }

    ctx.restore()

    // ========================================================
    // 🖼️ MARCO PREMIUM
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = grad(
        0, 0, W, H
    )

    ctx.lineWidth = 5

    ctx.stroke()

    rectangulo(
        ctx,
        38, 38,
        W - 76,
        H - 76,
        30
    )

    ctx.strokeStyle =
        e.claro + '40'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // 👑 CORONA PRINCIPAL
    // ========================================================

    corona(
        ctx,
        500,
        117,
        1.65,
        grad(410, 55, 180, 130)
    )

    if (e.tipo === 'patrona') {

        corazon(
            ctx,
            322, 130,
            25,
            e.colores[1]
        )

        corazon(
            ctx,
            678, 130,
            25,
            e.colores[1]
        )

    } else {

        destello(
            ctx,
            322, 130,
            22,
            e.claro
        )

        destello(
            ctx,
            678, 130,
            22,
            e.claro
        )
    }

    // ========================================================
    // 🏆 TÍTULO ESPECIAL
    // ========================================================

    texto(
        ctx,
        e.titulo,
        500, 245, 79,
        e.claro
    )

    texto(
        ctx,
        e.subtitulo,
        500, 320, 28,
        e.colores[1]
    )

    // ========================================================
    // 📸 TARJETA CENTRAL
    // ========================================================

    rectangulo(
        ctx,
        65, 375,
        870, 375,
        32
    )

    ctx.fillStyle = '#FFFFFF0D'

    ctx.fill()

    ctx.strokeStyle = grad(
        65, 375,
        870, 375
    )

    ctx.lineWidth = 3

    ctx.stroke()

    dibujarLogo(
        ctx,
        500,
        465,
        108
    )

    // Instagram.

    texto(
        ctx,
        '@' + usuario,
        500, 575, 70,
        '#FFFFFF',
        790
    )

    // Dirección.

    texto(
        ctx,
        'instagram.com/' + usuario,
        500, 640, 29,
        e.claro,
        790
    )

    // Dedicatoria.

    texto(
        ctx,
        e.frase,
        500, 702, 29,
        e.claro,
        790
    )

    // ========================================================
    // 💎 INSIGNIA EXCLUSIVA
    // ========================================================

    rectangulo(
        ctx,
        125, 800,
        750, 88,
        44
    )

    ctx.fillStyle = grad(
        125, 800,
        750, 88
    )

    ctx.fill()

    texto(
        ctx,
        e.etiqueta,
        500, 844, 34,
        e.fondo[0],
        700
    )

    // ========================================================
    // 🐾 PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'TARJETA EXCLUSIVA',
        500, 953, 25,
        e.claro
    )

    texto(
        ctx,
        CONFIG.nombre,
        500, 1015, 30,
        e.claro
    )

    texto(
        ctx,
        'SOCIAL MEDIA COLLECTION',
        500, 1050, 19,
        '#D4CCD6'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📋 MENSAJE DE AYUDA
// ============================================================

async function enviarAyuda(
    conn,
    m,
    usedPrefix,
    command,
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
┃ ${usedPrefix}${command} messi
┃ ${usedPrefix}${command} @messi
┃ ${usedPrefix}${command} https://instagram.com/messi/
┃
╰━━━━━━━━━━━━━━━━━━╯

✨ _Social Profile Edition_
`.trim()

    await conn.sendMessage(

        m.chat,

        {
            text: caption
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
    {
        conn,
        text = '',
        args = [],
        usedPrefix = '.',
        command = 'ig'
    }
) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    // Control de ejecuciones simultáneas.

    if (procesando.has(m.chat)) return

    if (procesando.size >= CONFIG.maxConcurrent) {

        return
    }

    procesando.add(m.chat)

    try {

        // ====================================================
        // 📥 OBTENER ENTRADA
        // ====================================================

        const entrada = String(
            text || args.join(' ')
        ).trim()

        if (!entrada) {

            await enviarAyuda(
                conn,
                m,
                usedPrefix,
                command
            )

            return
        }

        // ====================================================
        // 🔎 VALIDAR USUARIO
        // ====================================================

        const usuario = obtenerUsuario(
            entrada
        )

        if (!usuario) {

            await enviarAyuda(
                conn,
                m,
                usedPrefix,
                command,
                true
            )

            return
        }

        // ====================================================
        // 🔗 ENLACE DEL PERFIL
        // ====================================================

        const instagramUrl =
            `https://www.instagram.com/${usuario}/`

        // ====================================================
        // 👤 IDENTIFICAR SOLICITANTE
        // ====================================================

        const key = m.key || {}

        const jid =

            normalizarJid(key.participant) ||

            normalizarJid(m.sender) ||

            normalizarJid(key.participantAlt)

        const mencion = jid

            ? '@' + jid.split('@')[0]

            : 'Usuario'

        const mentions = jid ? [jid] : []

        // ====================================================
        // 👑 DETECTAR INSTAGRAM ESPECIAL
        // ====================================================

        const especial = ESPECIALES.get(usuario)

        // ====================================================
        // 💌 MENSAJE PERSONALIZADO
        // ====================================================

        const caption = especial ? `
╭━━━〔 📸 *INSTAGRAM EXCLUSIVO* 〕━━━╮
┃
┃ 👤 *Usuario:* @${usuario}
┃
┃ ${especial.insignia}
┃
┃ 🔎 *Solicitado por:* ${mencion}
┃
╰━━━━━━━━━━━━━━━━━━╯

${especial.dedicatoria}

🔗 *Perfil de Instagram:*
${instagramUrl}

✨ _Tocá el enlace para visitar el perfil._

👑 _${especial.subtitulo}_
`.trim() : `
╭━━━〔 📸 *INSTAGRAM* 〕━━━╮
┃
┃ 👤 *Usuario:* @${usuario}
┃
┃ 🔎 *Solicitado por:* ${mencion}
┃
╰━━━━━━━━━━━━━━━━━━╯

🔗 *Perfil de Instagram:*
${instagramUrl}

✨ _Tocá el enlace para visitar el perfil._

📸 _Social Profile Edition_
`.trim()

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        let imagen = null

        try {

            imagen = especial

                ? crearEspecial(
                    usuario,
                    especial
                )

                : crearImagen(usuario)

        } catch (error) {}

        // ====================================================
        // 📄 RESPUESTA ALTERNATIVA
        // ====================================================

        if (
            !Buffer.isBuffer(imagen) ||
            !imagen.length
        ) {

            await conn.sendMessage(

                m.chat,

                {
                    text: caption,
                    mentions
                },

                {
                    quoted: m
                }
            )

            return
        }

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN REAL
        // ====================================================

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
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(ig|instagram|igperfil|perfilig)$/i

handler.help = [
    'ig <usuario>',
    'instagram <usuario>',
    'igperfil <usuario>',
    'perfilig <usuario>'
]

handler.tags = [
    'tools',
    'internet'
]

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
