/**
 * WHATSAPP-BOT — OWNERS ULTRA V2
 * Royal Edition
 *
 * Angee — Owner principal
 * Pipe — Creador y segundo owner
 *
 * Solo imágenes
 * Fotos de perfil automáticas
 * Sin registros de consola
 */

import axios from 'axios'
import sharp from 'sharp'

import {
    createCanvas,
    loadImage,
    GlobalFonts
} from '@napi-rs/canvas'

import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

const procesando = new Set()

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'OwnerRoboto')) {
        FUENTE = 'OwnerRoboto'
    }

} catch {}

// ============================================================
// CONFIGURACIÓN DE PROPIETARIOS
// ============================================================

const PERFILES = {

    angee: {

        nombre: 'Angee',

        titulo: 'OWNER PRINCIPAL',

        cargo: 'Propietaria principal',

        frase: [
            'No necesito ser perfecta para ser única;',
            'mi esencia habla por mí.'
        ],

        principal: '#F472B6',

        secundario: '#FBCFE8',

        fondo: '#491C42',

        oscuro: '#1B1025',

        inicial: 'A',

        simbolo: 'corona'
    },

    pipe: {

        nombre: 'Pipe',

        titulo: 'SEGUNDO OWNER',

        cargo: 'Creador y propietario',

        frase: [
            'En silencio, a mi ritmo y a mi manera;',
            'no necesito demostrar quién soy.'
        ],

        principal: '#38BDF8',

        secundario: '#BAE6FD',

        fondo: '#163A55',

        oscuro: '#101724',

        inicial: 'P',

        simbolo: 'escudo'
    }
}

// ============================================================
// NORMALIZAR IDENTIDADES
// ============================================================

function normalizar(valor) {

    if (!valor) return ''

    if (Array.isArray(valor)) {
        valor = valor[0]
    }

    if (
        typeof valor === 'object' &&
        valor !== null
    ) {

        valor =
            valor.id ||
            valor.jid ||
            valor.number ||
            valor.numero ||
            ''
    }

    const original = String(valor).trim()

    const numero = original
        .split('@')[0]
        .split(':')[0]
        .replace(/\D/g, '')

    if (
        numero.length < 7 ||
        numero.length > 20
    ) {
        return ''
    }

    // Conservar identidades LID.

    if (original.endsWith('@lid')) {
        return `${numero}@lid`
    }

    if (numero.length > 15) return ''

    return `${numero}@s.whatsapp.net`
}

// ============================================================
// OBTENER OWNERS
// ============================================================

function obtenerOwners() {

    const lista = Array.isArray(global.owner)

        ? global.owner

        : global.owner
            ? [global.owner]
            : []

    return [

        ...new Set(

            lista
                .map(normalizar)
                .filter(Boolean)

        )

    ].slice(0, 2)
}

// ============================================================
// OBTENER FOTO DE PERFIL
// ============================================================

async function obtenerFoto(conn, jid) {

    try {

        if (
            typeof conn.profilePictureUrl !== 'function'
        ) {
            return null
        }

        const url = await conn.profilePictureUrl(
            jid,
            'image'
        )

        if (!url) return null

        const parsed = new URL(url)

        const host = parsed.hostname.toLowerCase()

        if (
            parsed.protocol !== 'https:' ||
            parsed.username ||
            parsed.password ||
            parsed.port
        ) {
            return null
        }

        // Aceptar únicamente servidores de WhatsApp
        // y sus CDN de imágenes.

        const permitido =

            host === 'whatsapp.net' ||

            host.endsWith('.whatsapp.net') ||

            host === 'fbcdn.net' ||

            host.endsWith('.fbcdn.net')

        if (!permitido) return null

        const respuesta = await axios.get(url, {

            responseType: 'arraybuffer',

            timeout: 5000,

            maxContentLength: 3 * 1024 * 1024,

            maxRedirects: 0

        })

        const buffer = await sharp(

            Buffer.from(respuesta.data),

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

        return await loadImage(buffer)

    } catch {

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
// TEXTO ADAPTABLE
// ============================================================

function texto(

    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 850,
    align = 'center'

) {

    contenido = String(contenido)

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = align

    ctx.textBaseline = 'middle'

    while (

        ctx.measureText(contenido).width > ancho &&
        size > 16

    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// CORONA DORADA
// ============================================================

function dibujarCorona(ctx, x, y, escala = 1) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(escala, escala)

    const dorado = ctx.createLinearGradient(
        -50, -35,
        50, 35
    )

    dorado.addColorStop(0, '#FFF1AC')

    dorado.addColorStop(0.5, '#FFD166')

    dorado.addColorStop(1, '#B8862B')

    ctx.beginPath()

    ctx.moveTo(-45, 25)

    ctx.lineTo(-55, -30)

    ctx.lineTo(-20, -5)

    ctx.lineTo(0, -45)

    ctx.lineTo(20, -5)

    ctx.lineTo(55, -30)

    ctx.lineTo(45, 25)

    ctx.closePath()

    ctx.shadowColor = '#FFD166'

    ctx.shadowBlur = 20

    ctx.fillStyle = dorado

    ctx.fill()

    ctx.shadowBlur = 0

    rectangulo(ctx, -45, 30, 90, 10, 4)

    ctx.fillStyle = '#FFD166'

    ctx.fill()

    ctx.restore()
}

// ============================================================
// ESCUDO AZUL HIELO
// ============================================================

function dibujarEscudo(ctx, x, y, escala = 1) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(escala, escala)

    ctx.beginPath()

    ctx.moveTo(0, -45)

    ctx.lineTo(40, -30)

    ctx.lineTo(40, 0)

    ctx.quadraticCurveTo(
        35, 35,
        0, 50
    )

    ctx.quadraticCurveTo(
        -35, 35,
        -40, 0
    )

    ctx.lineTo(-40, -30)

    ctx.closePath()

    const azul = ctx.createLinearGradient(
        -40, -45,
        40, 50
    )

    azul.addColorStop(0, '#E0F2FE')

    azul.addColorStop(0.5, '#7DD3FC')

    azul.addColorStop(1, '#0284C7')

    ctx.fillStyle = azul

    ctx.fill()

    ctx.strokeStyle = '#E0F2FE'

    ctx.lineWidth = 3

    ctx.stroke()

    ctx.beginPath()

    ctx.moveTo(-17, 0)

    ctx.lineTo(-4, 14)

    ctx.lineTo(22, -15)

    ctx.strokeStyle = '#164E63'

    ctx.lineWidth = 8

    ctx.lineCap = 'round'

    ctx.lineJoin = 'round'

    ctx.stroke()

    ctx.restore()
}

// ============================================================
// FOTO DE PERFIL CIRCULAR
// ============================================================

function dibujarAvatar(

    ctx,
    foto,
    perfil,
    x,
    y,
    radio

) {

    ctx.save()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = perfil.oscuro

    ctx.fill()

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

        texto(

            ctx,

            perfil.inicial,

            x, y,

            radio * 1.15,

            perfil.principal

        )
    }

    ctx.restore()

    // Marco luminoso.

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio + 5,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = perfil.principal

    ctx.lineWidth = 5

    ctx.shadowColor = perfil.principal

    ctx.shadowBlur = 20

    ctx.stroke()

    ctx.shadowBlur = 0
}

// ============================================================
// TARJETA INDIVIDUAL
// ============================================================

function dibujarPerfil(

    ctx,
    perfil,
    foto,
    y

) {

    const x = 45

    const w = 910

    const h = 340

    // Fondo personalizado.

    const fondo = ctx.createLinearGradient(

        x, y,

        x + w, y + h

    )

    fondo.addColorStop(0, perfil.fondo)

    fondo.addColorStop(1, perfil.oscuro)

    rectangulo(
        ctx,
        x, y,
        w, h,
        28
    )

    ctx.fillStyle = fondo

    ctx.fill()

    ctx.strokeStyle = perfil.principal

    ctx.lineWidth = 3

    ctx.stroke()

    // Partículas decorativas.

    ctx.save()

    rectangulo(
        ctx,
        x, y,
        w, h,
        28
    )

    ctx.clip()

    for (let i = 0; i < 65; i++) {

        ctx.globalAlpha =
            0.1 + Math.random() * 0.3

        ctx.fillStyle = perfil.principal

        ctx.beginPath()

        ctx.arc(

            x + Math.random() * w,

            y + Math.random() * h,

            1 + Math.random() * 3,

            0,

            Math.PI * 2

        )

        ctx.fill()
    }

    ctx.restore()

    // Foto.

    dibujarAvatar(

        ctx,

        foto,

        perfil,

        180,

        y + 140,

        95

    )

    // Corona o escudo.

    if (perfil.simbolo === 'corona') {

        dibujarCorona(
            ctx,
            180,
            y + 40,
            0.65
        )

    } else {

        dibujarEscudo(
            ctx,
            180,
            y + 40,
            0.55
        )
    }

    // Cargo.

    texto(

        ctx,

        perfil.titulo,

        320,

        y + 70,

        23,

        perfil.principal,

        590,

        'left'

    )

    // Nombre.

    texto(

        ctx,

        perfil.nombre,

        320,

        y + 135,

        65,

        '#FFFFFF',

        590,

        'left'

    )

    texto(

        ctx,

        perfil.cargo,

        320,

        y + 190,

        27,

        perfil.secundario,

        590,

        'left'

    )

    // Separador.

    ctx.beginPath()

    ctx.moveTo(85, y + 255)

    ctx.lineTo(915, y + 255)

    ctx.strokeStyle = '#FFFFFF20'

    ctx.lineWidth = 2

    ctx.stroke()

    // Frase personalizada.

    perfil.frase.forEach((linea, i) => {

        texto(

            ctx,

            linea,

            500,

            y + 285 + i * 30,

            24,

            perfil.secundario,

            850

        )
    })
}

// ============================================================
// CREAR IMAGEN PREMIUM
// ============================================================

async function crearImagen(fotoAngee, fotoPipe) {

    const W = 1000

    const H = 1100

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    // Fondo principal.

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, '#170F22')

    fondo.addColorStop(0.5, '#0C0B14')

    fondo.addColorStop(1, '#101B2B')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // Marco dorado.

    rectangulo(

        ctx,

        20, 20,

        W - 40,

        H - 40,

        35

    )

    ctx.strokeStyle = '#B69A5A'

    ctx.lineWidth = 3

    ctx.stroke()

    // Encabezado.

    dibujarCorona(
        ctx,
        500,
        75,
        0.8
    )

    texto(

        ctx,

        'OWNERS ULTRA',

        500, 145, 62,

        '#FFFFFF'

    )

    texto(

        ctx,

        'R O Y A L   E D I T I O N',

        500, 190, 23,

        '#D9B86C'

    )

    // Angee siempre primero.

    dibujarPerfil(

        ctx,

        PERFILES.angee,

        fotoAngee,

        235

    )

    // Pipe segundo.

    dibujarPerfil(

        ctx,

        PERFILES.pipe,

        fotoPipe,

        600

    )

    // Indicador de propietarios.

    ctx.beginPath()

    ctx.arc(
        365, 990,
        7,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#4ADE80'

    ctx.fill()

    texto(

        ctx,

        '2 PROPIETARIOS OFICIALES',

        385, 990, 21,

        '#D1D5DB',

        500,

        'left'

    )

    // Pie.

    texto(

        ctx,

        'WHATSAPP-BOT',

        500, 1040, 27,

        '#D9B86C'

    )

    return sharp(

        canvas.toBuffer('image/png')

    )

        .jpeg({

            quality: 90,

            mozjpeg: true

        })

        .toBuffer()
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn }) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    // Evitar ejecuciones simultáneas.

    if (procesando.has(m.chat)) return

    if (procesando.size >= 3) return

    procesando.add(m.chat)

    try {

        const owners = obtenerOwners()

        if (owners.length < 2) return

        // Orden original de global.owner:
        // Pipe primero y Angee segunda.

        const [pipe, angee] = owners

        // Obtener ambas fotos simultáneamente.

        const [fotoAngee, fotoPipe] =

            await Promise.all([

                obtenerFoto(conn, angee),

                obtenerFoto(conn, pipe)

            ])

        // Generar tarjeta premium.

        const imagen = await crearImagen(

            fotoAngee,

            fotoPipe

        )

        // Enviar únicamente la imagen.

        await conn.sendMessage(

            m.chat,

            {
                image: imagen
            },

            {
                quoted: m
            }

        )

    } catch {

        // Sin registros de consola.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.command = /^(owner|owners|creador|dueños)$/i

handler.help = ['owner', 'owners']

handler.tags = ['info']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
