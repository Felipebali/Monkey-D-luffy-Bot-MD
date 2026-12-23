
// 📂 plugins/juegos-match.js
// ============================================================
// WHATSAPP-BOT — MATCH ULTRA V3.0
// Cupid Galaxy Edition
// ============================================================
// Fotos reales o avatares aleatorios.
// Match individual y grupal.
// Owners y administradores incluidos.
// Compatible con PN / LID.
// Aviso de juegos desactivados cada 15 segundos.
// Sin cooldown de juego.
// Exclusivamente en grupos.
// ============================================================

import {
    createCanvas,
    loadImage,
    GlobalFonts
} from '@napi-rs/canvas'

import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'
import axios from 'axios'
import sharp from 'sharp'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '3.0 ULTRA',
    maxConcurrent: 2,
    parejasPorImagen: 8,
    cooldownAviso: 15000,
    timeoutFoto: 5000,
    maxFoto: 3 * 1024 * 1024
}

const estado = globalThis[Symbol.for('whatsapp.match.v3')] ?? (globalThis[Symbol.for('whatsapp.match.v3')] = {
    procesando: new Set(), avisos: new Map(),
    mensajes: new LRUCache({ max: 5000, ttl: 120000 })
})
const { procesando, avisos, mensajes } = estado
const cola = new PQueue({ concurrency: 4 })
async function conTiempo(fn, ms = 5000) {
    let timer
    try {
        return await Promise.race([Promise.resolve().then(fn), new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Timeout')), ms)
        })])
    } finally { clearTimeout(timer) }
}

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'MatchRoboto')) {
        FUENTE = 'MatchRoboto'
    }

} catch {}

// ============================================================
// 🎮 COMPROBAR JUEGOS
// ============================================================

function juegosActivos(chatId) {

    const db = global.db

    const chat =
        db &&
        db.data &&
        db.data.chats &&
        db.data.chats[chatId]

    return Boolean(
        chat &&
        chat.games &&
        chat.juegos !== false
    )
}

// ============================================================
// ⚠️ AVISO DE JUEGOS DESACTIVADOS
// ============================================================

async function avisarDesactivados(m, conn, prefijo = '.') {

    const ahora = Date.now()

    for (const [chat, tiempo] of avisos) {

        if (ahora - tiempo >= CONFIG.cooldownAviso) {
            avisos.delete(chat)
        }
    }

    if (avisos.has(m.chat)) return

    avisos.set(m.chat, ahora)

    try {

        await conn.sendMessage(
            m.chat,
            {
                text:
`🎮 *Los minijuegos están desactivados.*

💡 Usá *${prefijo}juegos* para activarlos.`
            },
            { quoted: m }
        )

    } catch {}
}

// ============================================================
// 💘 FRASES Y CLASIFICACIONES
// ============================================================

const NIVELES = [

    {
        min: 95,
        rango: 'ALMAS GEMELAS',
        color: '#FFD700',
        frases: [
            '¡Cupido encontró su obra maestra!',
            'Una conexión de otro universo',
            'El destino hizo de las suyas',
            '¡Match nivel legendario!',
            'Una historia digna de película'
        ]
    },

    {
        min: 80,
        rango: 'MATCH PERFECTO',
        color: '#FF69B4',
        frases: [
            '¡Cupido hizo de las suyas!',
            'El amor está en el aire',
            'Una dupla que haría historia',
            'Demasiada química para este grupo',
            'Una combinación espectacular'
        ]
    },

    {
        min: 65,
        rango: 'GRAN CONEXIÓN',
        color: '#F472B6',
        frases: [
            'Hay una conexión interesante',
            'El destino está haciendo pruebas',
            'Una dupla con mucho potencial',
            'Cupido está trabajando horas extras',
            'Una combinación bastante especial'
        ]
    },

    {
        min: 50,
        rango: 'BUENA QUÍMICA',
        color: '#C084FC',
        frases: [
            'Mitad suerte, mitad destino',
            'Una dupla bastante interesante',
            'Cupido sigue haciendo cálculos',
            'La historia recién comienza',
            'Una conexión inesperada'
        ]
    },

    {
        min: 35,
        rango: 'EN DESARROLLO',
        color: '#A78BFA',
        frases: [
            'Cupido necesita practicar',
            'La conexión sigue cargando',
            'Todavía quedan capítulos',
            'El universo está pensando',
            'Match en construcción'
        ]
    },

    {
        min: 20,
        rango: 'CONEXIÓN MISTERIOSA',
        color: '#818CF8',
        frases: [
            'Cupido perdió la puntería',
            'El destino necesita actualizarse',
            'La conexión está en mantenimiento',
            'Una combinación inesperada',
            'El radar necesita calibración'
        ]
    },

    {
        min: 0,
        rango: 'AMISTAD EDITION',
        color: '#94A3B8',
        frases: [
            'Cupido se tomó vacaciones',
            '¡La amistad también vale oro!',
            'El destino tiene otros planes',
            'Error 404: Cupido no encontrado',
            'Mejor una buena amistad'
        ]
    }
]

function obtenerNivel(porcentaje) {

    const nivel = NIVELES.find(
        item => porcentaje >= item.min
    )

    return {
        rango: nivel.rango,
        color: nivel.color,
        frase: nivel.frases[
            randomInt(nivel.frases.length)
        ]
    }
}

// ============================================================
// 👤 NORMALIZACIÓN DE IDENTIDADES
// ============================================================

function normalizarJid(jid) {

    if (!jid) return ''

    if (typeof jid === 'object') {

        jid =
            jid.id ||
            jid.jid ||
            jid.phoneNumber ||
            jid.lid ||
            ''
    }

    jid = String(jid)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s-]+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    return jid
}

function jidValido(jid) {

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(
        normalizarJid(jid)
    )
}

// ============================================================
// 🔧 OBTENER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(conn, valores) {

    const ids = new Set()

    for (const valor of valores) {

        const id = normalizarJid(valor)

        if (jidValido(id)) ids.add(id)
    }

    const repository = conn.signalRepository || {}
    const mapping = repository.lidMapping

    for (const id of [...ids]) {

        try {

            if (typeof conn.decodeJid === 'function') {

                const decoded =
                    await conTiempo(() => conn.decodeJid(id))

                if (jidValido(decoded)) {
                    ids.add(normalizarJid(decoded))
                }
            }

        } catch {}

        if (!mapping) continue

        try {

            if (
                id.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn = await conTiempo(() => mapping.getPNForLID(id))

                if (jidValido(pn)) {
                    ids.add(normalizarJid(pn))
                }
            }

            if (
                id.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const lid = await conTiempo(() => mapping.getLIDForPN(id))

                if (jidValido(lid)) {
                    ids.add(normalizarJid(lid))
                }
            }

        } catch {}
    }

    return ids
}

function coinciden(a, b) {

    for (const id of a) {

        if (b.has(id)) return true
    }

    return false
}

// ============================================================
// 🔔 MENCIONES REALES
// ============================================================

function obtenerJidMencion(participante) {

    if (!participante) return ''

    const jid = normalizarJid(participante.jid)

    if (jidValido(jid)) return jid

    for (const id of participante.ids || []) {

        const normalizado = normalizarJid(id)

        if (jidValido(normalizado)) {
            return normalizado
        }
    }

    return ''
}

function crearMencion(jid) {

    if (!jidValido(jid)) return ''

    return '@' + normalizarJid(jid).split('@')[0]
}

// ============================================================
// 👥 PARTICIPANTES DEL GRUPO
// ============================================================

async function obtenerParticipantes(conn, metadata) {

    const usuarioBot = conn.user || {}

    const botIds = await obtenerIdentidades(conn, [
        usuarioBot.id,
        usuarioBot.jid,
        usuarioBot.lid,
        usuarioBot.phoneNumber
    ])

    const resultado = []

    const miembros = Array.isArray(metadata.participants)
        ? metadata.participants
        : []

    const resueltos = await Promise.all(miembros.map(p => cola.add(async () => {

        if (!p) return null

        const jid = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ]
            .map(normalizarJid)
            .find(jidValido)

        if (!jid) return null

        const ids = await obtenerIdentidades(conn, [
            jid,
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ])

        // Excluir únicamente al bot.

        if (coinciden(ids, botIds)) return null

        const persona = {
            jid,
            ids,
            nombre: p.notify || p.name || ''
        }

        return persona
    })))
    for (const persona of resueltos) {
        if (!persona) continue
        // Unificar participantes duplicados por PN/LID.

        for (
            let i = resultado.length - 1;
            i >= 0;
            i--
        ) {

            const anterior = resultado[i]

            if (!coinciden(anterior.ids, persona.ids)) {
                continue
            }

            for (const id of anterior.ids) {
                persona.ids.add(id)
            }

            if (!persona.nombre) {
                persona.nombre = anterior.nombre
            }

            resultado.splice(i, 1)
        }

        resultado.push(persona)
    }

    return resultado.filter(
        p => !coinciden(p.ids, botIds)
    )
}

// ============================================================
// 🎲 MEZCLAR PARTICIPANTES
// ============================================================

function mezclar(array) {

    const resultado = [...array]

    for (let i = resultado.length - 1; i > 0; i--) {

        const j = randomInt(i + 1)

        const temporal = resultado[i]

        resultado[i] = resultado[j]
        resultado[j] = temporal
    }

    return resultado
}

// ============================================================
// 👤 OBTENER NOMBRE
// ============================================================

async function obtenerNombre(conn, participante) {

    let nombre = participante.nombre || ''

    if (!nombre) {

        try {

            if (typeof conn.getName === 'function') {

                const resultado =
                    await conTiempo(() => conn.getName(participante.jid))

                if (resultado) {
                    nombre = String(resultado)
                }
            }

        } catch {}
    }

    nombre = String(nombre)
        .replace(/[\r\n\t]/g, ' ')
        .trim()
        .slice(0, 40)

    if (
        !nombre ||
        /^\+?[\d\s-]+$/.test(nombre) ||
        nombre.includes('@lid') ||
        nombre.includes('@s.whatsapp.net')
    ) {

        nombre = 'Participante'
    }

    return nombre
}

// ============================================================
// 📸 OBTENER FOTO DE PERFIL
// Si falla, se utilizará un avatar aleatorio.
// ============================================================

async function obtenerFoto(conn, participante) {

    let timer

    try {

        if (
            typeof conn.profilePictureUrl !== 'function'
        ) return null

        const url = await Promise.race([

            conn.profilePictureUrl(
                participante.jid,
                'image'
            ),

            new Promise((_, reject) => {

                timer = setTimeout(
                    () => reject(new Error('Timeout foto')),
                    CONFIG.timeoutFoto
                )
            })
        ])

        clearTimeout(timer)

        if (!url) return null

        const direccion = new URL(url)

        const host = direccion.hostname

        if (
            direccion.protocol !== 'https:' ||
            direccion.username ||
            direccion.password ||
            direccion.port
        ) return null

        const dominios = [
            'whatsapp.net',
            'whatsapp.com',
            'fbcdn.net'
        ]

        const permitido = dominios.some(
            dominio =>
                host === dominio ||
                host.endsWith('.' + dominio)
        )

        if (!permitido) return null

        const respuesta = await axios.get(url, {

            responseType: 'arraybuffer',
            timeout: CONFIG.timeoutFoto,
            maxContentLength: CONFIG.maxFoto,
            maxBodyLength: CONFIG.maxFoto,
            maxRedirects: 0
        })

        const buffer = Buffer.from(respuesta.data)

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxFoto
        ) return null

        const optimizada = await sharp(buffer, { limitInputPixels: 16000000 }).rotate().resize(320, 320, { fit: 'cover' }).jpeg({ quality: 85 }).toBuffer()
        const foto = await loadImage(optimizada)

        return foto && foto.width > 0 && foto.height > 0
            ? foto
            : null

    } catch {

        // Foto privada, ausente o inaccesible.
        // Generar avatar aleatorio.

        return null

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🔲 RECTÁNGULO REDONDEADO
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
        size > 12
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// ❤️ CORAZÓN VECTORIAL
// ============================================================

function corazon(
    ctx,
    x,
    y,
    size,
    color,
    alpha = 1
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(size / 100, size / 100)

    ctx.globalAlpha = alpha

    ctx.beginPath()

    ctx.moveTo(0, 40)

    ctx.bezierCurveTo(
        -100, -25,
        -45, -85,
        0, -35
    )

    ctx.bezierCurveTo(
        45, -85,
        100, -25,
        0, 40
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🎨 FONDO ROMÁNTICO
// ============================================================

function dibujarFondo(ctx, W, H) {

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, '#12081D')
    fondo.addColorStop(0.5, '#45142F')
    fondo.addColorStop(1, '#18091F')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    const brillo = ctx.createRadialGradient(
        W / 2, H / 3, 0,
        W / 2, H / 3, 650
    )

    brillo.addColorStop(0, '#FF408130')
    brillo.addColorStop(1, '#FF408100')

    ctx.fillStyle = brillo

    ctx.fillRect(0, 0, W, H)

    const colores = [
        '#FF4081',
        '#F9A8D4',
        '#C084FC',
        '#FDA4AF'
    ]

    // Partículas decorativas.

    for (let i = 0; i < 75; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            colores[randomInt(colores.length)]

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

    ctx.globalAlpha = 1

    // Corazones decorativos.

    for (let i = 0; i < 18; i++) {

        corazon(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(15, 60),
            colores[randomInt(colores.length)],
            0.10
        )
    }

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = '#F472B6'

    ctx.lineWidth = 4

    ctx.stroke()
}

// ============================================================
// 🤖 AVATAR ALEATORIO LOCAL
// 6 paletas y 3 estilos.
// Sin descargar imágenes de otros servicios.
// ============================================================

function dibujarAvatarAleatorio(ctx, x, y, radio) {

    const paletas = [

        ['#172554', '#38BDF8', '#BAE6FD'],

        ['#3B0764', '#A855F7', '#F5D0FE'],

        ['#064E3B', '#10B981', '#A7F3D0'],

        ['#7C2D12', '#FB923C', '#FFEDD5'],

        ['#831843', '#F472B6', '#FCE7F3'],

        ['#1E293B', '#64748B', '#E2E8F0']
    ]

    const [oscuro, vivo, claro] =
        paletas[randomInt(paletas.length)]

    const estilo = randomInt(3)

    ctx.save()

    try {

        ctx.translate(x, y)

        ctx.scale(
            radio / 100,
            radio / 100
        )

        // Fondo del avatar.

        const fondo = ctx.createLinearGradient(
            -100, -100,
            100, 100
        )

        fondo.addColorStop(0, oscuro)
        fondo.addColorStop(1, vivo)

        ctx.fillStyle = fondo

        ctx.fillRect(
            -100, -100,
            200, 200
        )

        // Corazones decorativos.

        for (let i = 0; i < 12; i++) {

            corazon(
                ctx,
                randomInt(-90, 91),
                randomInt(-90, 91),
                randomInt(5, 17),
                '#FFFFFF',
                0.25
            )
        }

        ctx.fillStyle = claro

        // ====================================================
        // ESTILO 1 — ROBOT CON ANTENA
        // ====================================================

        if (estilo === 0) {

            ctx.fillRect(-5, -78, 10, 28)

            ctx.beginPath()

            ctx.arc(
                0, -80,
                10,
                0,
                Math.PI * 2
            )

            ctx.fill()

        // ====================================================
        // ESTILO 2 — MASCOTA CON OREJAS
        // ====================================================

        } else if (estilo === 1) {

            for (const lado of [-1, 1]) {

                ctx.beginPath()

                ctx.moveTo(lado * 12, -40)
                ctx.lineTo(lado * 55, -83)
                ctx.lineTo(lado * 64, -29)

                ctx.closePath()

                ctx.fill()
            }

        // ====================================================
        // ESTILO 3 — PERSONAJE CON CORONA
        // ====================================================

        } else {

            ctx.beginPath()

            ctx.moveTo(-45, -48)
            ctx.lineTo(-53, -80)
            ctx.lineTo(-20, -65)
            ctx.lineTo(0, -88)
            ctx.lineTo(20, -65)
            ctx.lineTo(53, -80)
            ctx.lineTo(45, -48)

            ctx.closePath()

            ctx.fill()
        }

        // Cabeza.

        rectangulo(
            ctx,
            -55, -51,
            110, 104,
            estilo === 0 ? 20 : 42
        )

        ctx.fillStyle = claro

        ctx.fill()

        // Visor.

        rectangulo(
            ctx,
            -44, -23,
            88, 43,
            17
        )

        ctx.fillStyle = oscuro

        ctx.fill()

        // Ojos.

        for (const lado of [-1, 1]) {

            ctx.beginPath()

            ctx.arc(
                lado * 21,
                -2,
                7,
                0,
                Math.PI * 2
            )

            ctx.fillStyle = '#FFFFFF'

            ctx.fill()
        }

        // Sonrisa.

        ctx.beginPath()

        ctx.arc(
            0, 25,
            12,
            0,
            Math.PI
        )

        ctx.lineWidth = 5

        ctx.strokeStyle = oscuro

        ctx.stroke()

        // Cuerpo.

        rectangulo(
            ctx,
            -48, 55,
            96, 55,
            20
        )

        ctx.fillStyle = claro

        ctx.fill()

        // Corazón del personaje.

        corazon(
            ctx,
            0, 77,
            20,
            vivo
        )

    } finally {

        ctx.restore()
    }
}

// ============================================================
// 👤 AVATAR CIRCULAR
// Foto real o avatar aleatorio.
// ============================================================

function dibujarAvatar(
    ctx,
    imagen,
    nombre,
    x,
    y,
    radio
) {

    ctx.save()

    try {

        ctx.beginPath()

        ctx.arc(
            x,
            y,
            radio,
            0,
            Math.PI * 2
        )

        ctx.clip()

        let dibujada = false

        // Intentar dibujar la fotografía original.

        if (
            imagen &&
            imagen.width > 0 &&
            imagen.height > 0
        ) {

            try {

                const size = Math.min(
                    imagen.width,
                    imagen.height
                )

                const sx =
                    (imagen.width - size) / 2

                const sy =
                    (imagen.height - size) / 2

                ctx.drawImage(
                    imagen,
                    sx, sy,
                    size, size,
                    x - radio,
                    y - radio,
                    radio * 2,
                    radio * 2
                )

                dibujada = true

            } catch {}
        }

        // Si falla, generar avatar ficticio.

        if (!dibujada) {

            dibujarAvatarAleatorio(
                ctx,
                x,
                y,
                radio
            )
        }

    } finally {

        ctx.restore()
    }

    // Borde luminoso.

    ctx.save()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio + 4,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = '#F9A8D4'

    ctx.lineWidth = 5

    ctx.shadowColor = '#FF4081'

    ctx.shadowBlur = 20

    ctx.stroke()

    ctx.restore()
}

// ============================================================
// 📊 BARRA DE COMPATIBILIDAD
// ============================================================

function dibujarBarra(
    ctx,
    x,
    y,
    w,
    h,
    porcentaje
) {

    rectangulo(
        ctx,
        x, y,
        w, h,
        h / 2
    )

    ctx.fillStyle = '#FFFFFF18'

    ctx.fill()

    const ancho = w * porcentaje / 100

    if (ancho <= 0) return

    const gradiente = ctx.createLinearGradient(
        x, y,
        x + w, y
    )

    gradiente.addColorStop(0, '#EC4899')
    gradiente.addColorStop(0.5, '#FF4081')
    gradiente.addColorStop(1, '#F9A8D4')

    rectangulo(
        ctx,
        x, y,
        ancho, h,
        h / 2
    )

    ctx.fillStyle = gradiente

    ctx.fill()
}

// ============================================================
// 💘 TARJETA DE MATCH INDIVIDUAL
// ============================================================

function crearImagenMatch(
    nombre1,
    nombre2,
    foto1,
    foto2,
    porcentaje,
    grupo
) {

    const W = 1000
    const H = 1150

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const nivel = obtenerNivel(porcentaje)

    dibujarFondo(ctx, W, H)

    // Encabezado.

    corazon(
        ctx,
        500, 90,
        90,
        '#FF4081'
    )

    texto(
        ctx,
        'MATCH ULTRA',
        500, 190, 75,
        '#FFFFFF'
    )

    texto(
        ctx,
        'CUPID GALAXY',
        500, 245, 28,
        '#F9A8D4'
    )

    texto(
        ctx,
        grupo,
        500, 290, 24,
        '#E9D5FF',
        800
    )

    // ========================================================
    // 📸 FOTOS O AVATARES ALEATORIOS
    // ========================================================

    dibujarAvatar(
        ctx,
        foto1,
        nombre1,
        255, 475,
        140
    )

    dibujarAvatar(
        ctx,
        foto2,
        nombre2,
        745, 475,
        140
    )

    // Corazón central.

    ctx.shadowColor = '#FF4081'

    ctx.shadowBlur = 30

    corazon(
        ctx,
        500, 475,
        130,
        '#FF4081'
    )

    ctx.shadowBlur = 0

    // Nombres.

    texto(
        ctx,
        nombre1,
        255, 655, 35,
        '#FFFFFF',
        400
    )

    texto(
        ctx,
        nombre2,
        745, 655, 35,
        '#FFFFFF',
        400
    )

    // Porcentaje.

    texto(
        ctx,
        `${porcentaje}%`,
        500, 765, 115,
        '#FFFFFF'
    )

    texto(
        ctx,
        'COMPATIBILIDAD',
        500, 835, 26,
        '#F9A8D4'
    )

    dibujarBarra(
        ctx,
        100, 875,
        800, 32,
        porcentaje
    )

    // Clasificación.

    rectangulo(
        ctx,
        180, 935,
        640, 55,
        25
    )

    ctx.fillStyle = nivel.color + '25'

    ctx.fill()

    ctx.strokeStyle = nivel.color

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nivel.rango,
        500, 962, 30,
        nivel.color,
        600
    )

    // Frase del resultado.

    texto(
        ctx,
        nivel.frase,
        500, 1030, 32,
        '#FFFFFF',
        850
    )

    // Pie de imagen.

    texto(
        ctx,
        'WHATSAPP-BOT • CUPID GALAXY',
        500, 1080, 22,
        '#F9A8D4'
    )

    texto(
        ctx,
        'Compatibilidad aleatoria • Solo diversión',
        500, 1107, 17,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/jpeg', 85)
}

// ============================================================
// 💞 TARJETA DE MATCH GENERAL
// ============================================================

function crearImagenGeneral(
    parejas,
    grupo,
    pagina,
    totalPaginas,
    totalParejas,
    sinPareja
) {

    const W = 1000

    const H =
        390 +
        parejas.length * 155 +
        (sinPareja ? 120 : 0)

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    corazon(
        ctx,
        500, 75,
        70,
        '#FF4081'
    )

    texto(
        ctx,
        'MATCH GENERAL',
        500, 150, 60,
        '#FFFFFF'
    )

    texto(
        ctx,
        grupo,
        500, 205, 30,
        '#F9A8D4',
        850
    )

    texto(
        ctx,
        `${totalParejas} parejas • Página ${pagina}/${totalPaginas}`,
        500, 250, 24,
        '#E9D5FF'
    )

    // Dibujar parejas.

    parejas.forEach((pareja, i) => {

        const y = 290 + i * 155

        const nivel =
            obtenerNivel(pareja.porcentaje)

        rectangulo(
            ctx,
            65, y,
            870, 140,
            20
        )

        ctx.fillStyle = '#FFFFFF12'

        ctx.fill()

        ctx.strokeStyle = '#F472B640'

        ctx.lineWidth = 2

        ctx.stroke()

        texto(
            ctx,
            `PAREJA ${pareja.numero}`,
            500, y + 23, 20,
            '#F9A8D4'
        )

        texto(
            ctx,
            pareja.nombre1,
            265, y + 60, 28,
            '#FFFFFF',
            340
        )

        corazon(
            ctx,
            500, y + 60,
            40,
            '#FF4081'
        )

        texto(
            ctx,
            pareja.nombre2,
            735, y + 60, 28,
            '#FFFFFF',
            340
        )

        dibujarBarra(
            ctx,
            120, y + 100,
            650, 18,
            pareja.porcentaje
        )

        texto(
            ctx,
            `${pareja.porcentaje}%`,
            850, y + 109, 30,
            nivel.color,
            110
        )
    })

    // Participante sin pareja.

    if (sinPareja) {

        const y =
            290 + parejas.length * 155

        rectangulo(
            ctx,
            65, y,
            870, 100,
            20
        )

        ctx.fillStyle = '#FFFFFF12'

        ctx.fill()

        texto(
            ctx,
            'SIN PAREJA ESTA RONDA',
            500, y + 25, 22,
            '#F9A8D4'
        )

        texto(
            ctx,
            sinPareja,
            500, y + 65, 32,
            '#FFFFFF',
            800
        )
    }

    // Pie de imagen.

    texto(
        ctx,
        'WHATSAPP-BOT • CUPID GALAXY',
        500, H - 38, 20,
        '#F9A8D4'
    )

    texto(
        ctx,
        'Resultados aleatorios',
        500, H - 20, 15,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/jpeg', 85)
}

// ============================================================
// 📤 ENVIAR MATCH INDIVIDUAL
// ============================================================

async function enviarMatch(
    conn,
    m,
    p1,
    p2,
    grupo,
    prefijo = '.'
) {

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m, conn, prefijo
        )
    }

    const jid1 = obtenerJidMencion(p1)

    const jid2 = obtenerJidMencion(p2)

    if (!jidValido(jid1)) return
    if (!jidValido(jid2)) return

    if (jid1 === jid2) return

    if (coinciden(p1.ids, p2.ids)) return

    // Obtener nombres y fotos simultáneamente.

    const [
        nombre1,
        nombre2,
        foto1,
        foto2
    ] = await Promise.all([

        obtenerNombre(conn, p1),

        obtenerNombre(conn, p2),

        obtenerFoto(conn, p1),

        obtenerFoto(conn, p2)
    ])

    // Comprobar después de obtener fotografías.

    if (!juegosActivos(m.chat)) {

        return await avisarDesactivados(
            m, conn, prefijo
        )
    }

    const porcentaje = randomInt(0, 101)

    let imagen

    try {

        imagen = crearImagenMatch(
            nombre1,
            nombre2,
            foto1,
            foto2,
            porcentaje,
            grupo
        )

    } catch {

        // Reintentar con avatares aleatorios.

        imagen = crearImagenMatch(
            nombre1,
            nombre2,
            null,
            null,
            porcentaje,
            grupo
        )
    }

    const mention1 = crearMencion(jid1)

    const mention2 = crearMencion(jid2)

    // Última comprobación.

    if (!juegosActivos(m.chat)) {

        return await avisarDesactivados(
            m, conn, prefijo
        )
    }

    // Enviar imagen con menciones reales.

    await conn.sendMessage(
        m.chat,
        {
            image: imagen,

            caption: `💘 ${mention1} ❤️ ${mention2}\n✨ Compatibilidad: *${porcentaje}%*\n🎲 Resultado aleatorio • Solo diversión`,

            mentions: [
                jid1,
                jid2
            ]
        },
        { quoted: m }
    )
}

// ============================================================
// 💞 MATCH ALL
// ============================================================

async function enviarMatchGeneral(
    conn,
    m,
    participantes,
    grupo,
    prefijo = '.'
) {

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m, conn, prefijo
        )
    }

    const lista = mezclar(
        participantes.filter(
            p => jidValido(obtenerJidMencion(p))
        )
    )

    const parejas = []

    let sinPareja = null

    for (let i = 0; i < lista.length; i += 2) {

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        const p1 = lista[i]

        const p2 = lista[i + 1]

        // Participante sin pareja.

        if (!p2) {

            sinPareja = {

                nombre: await obtenerNombre(
                    conn,
                    p1
                ),

                jid: obtenerJidMencion(p1)
            }

            if (!juegosActivos(m.chat)) {

                return await avisarDesactivados(
                    m, conn, prefijo
                )
            }

            continue
        }

        // Obtener nombres.

        const [
            nombre1,
            nombre2
        ] = await Promise.all([

            obtenerNombre(conn, p1),

            obtenerNombre(conn, p2)
        ])

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        const jid1 = obtenerJidMencion(p1)

        const jid2 = obtenerJidMencion(p2)

        if (!jidValido(jid1)) continue
        if (!jidValido(jid2)) continue

        if (jid1 === jid2) continue

        if (coinciden(p1.ids, p2.ids)) continue

        parejas.push({

            numero: parejas.length + 1,

            nombre1,
            nombre2,

            jid1,
            jid2,

            porcentaje: randomInt(0, 101)
        })
    }

    if (!parejas.length) return

    // Paginación.

    const totalPaginas = Math.ceil(
        parejas.length /
        CONFIG.parejasPorImagen
    )

    for (
        let pagina = 0;
        pagina < totalPaginas;
        pagina++
    ) {

        // Detener páginas pendientes si desactivan juegos.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        const inicio =
            pagina * CONFIG.parejasPorImagen

        const bloque = parejas.slice(
            inicio,
            inicio + CONFIG.parejasPorImagen
        )

        const ultima =
            pagina === totalPaginas - 1

        const nombreSinPareja =
            ultima && sinPareja
                ? sinPareja.nombre
                : null

        const imagen = crearImagenGeneral(
            bloque,
            grupo,
            pagina + 1,
            totalPaginas,
            parejas.length,
            nombreSinPareja
        )

        // Mencionar participantes de esta página.

        const menciones = new Set()

        const lineas = []

        for (const pareja of bloque) {

            menciones.add(pareja.jid1)

            menciones.add(pareja.jid2)

            const mention1 =
                crearMencion(pareja.jid1)

            const mention2 =
                crearMencion(pareja.jid2)

            lineas.push(
                `💞 ${mention1} ❤️ ${mention2} — ${pareja.porcentaje}%`
            )
        }

        let caption =
            `💘 *MATCH GENERAL*\n` +
            `📄 Página ${pagina + 1}/${totalPaginas}\n\n` +
            lineas.join('\n')

        // Mencionar al participante sin pareja.

        if (
            ultima &&
            sinPareja &&
            jidValido(sinPareja.jid)
        ) {

            menciones.add(sinPareja.jid)

            caption +=
                `\n\n🥀 Sin pareja esta ronda:\n` +
                crearMencion(sinPareja.jid)
        }

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption,

                mentions: [...menciones]
            },
            { quoted: m }
        )

        // Evitar enviar todas las imágenes juntas.

        if (!ultima) {

            await new Promise(resolve =>
                setTimeout(resolve, 1000)
            )
        }
    }
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        args,
        participants,
        groupMetadata,
        usedPrefix
    } = {}
) => {

    // Exclusivamente grupos.

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const prefijo = usedPrefix || '.'

    // Juegos desactivados.

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    // Protección de ejecuciones simultáneas.

    if (procesando.has(m.chat)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) return

    const idMensaje = m.key?.id || m.id
    const clave = idMensaje ? `${m.chat}:${idMensaje}` : null
    if (clave && mensajes.has(clave)) return
    if (clave) mensajes.set(clave, true)
    procesando.add(m.chat)

    try {

        // Obtener metadata del grupo.

        let metadata = groupMetadata || null

        if (
            !metadata ||
            !Array.isArray(metadata.participants) ||
            !metadata.participants.length
        ) {

            if (
                Array.isArray(participants) &&
                participants.length
            ) {

                metadata = {
                    ...(metadata || {}),
                    participants
                }

            } else {

                metadata =
                    await conTiempo(() => conn.groupMetadata(m.chat), 10000)
            }
        }

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        if (!metadata) return

        const grupo = String(
            metadata.subject || 'Grupo'
        ).slice(0, 80)

        const miembros =
            await obtenerParticipantes(
                conn,
                metadata
            )

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        // Todos pueden participar.
        // Owners y administradores incluidos.
        // Únicamente se excluye al bot.

        const disponibles = [...miembros]

        if (disponibles.length < 2) return

        // ====================================================
        // 💞 MATCH ALL
        // ====================================================

        if (
            args &&
            args[0] &&
            String(args[0]).toLowerCase() === 'all'
        ) {

            await enviarMatchGeneral(
                conn,
                m,
                disponibles,
                grupo,
                prefijo
            )

            return
        }

        // ====================================================
        // 💘 MATCH MENCIONADO O CITADO
        // ====================================================

        const mencionado =
            m.mentionedJid &&
            m.mentionedJid[0]

        const citado =
            m.quoted &&
            m.quoted.sender

        const objetivo = mencionado || citado

        if (objetivo) {

            const key = m.key || {}

            const autorIds =
                await obtenerIdentidades(conn, [
                    m.sender,
                    key.participant,
                    key.participantAlt
                ])

            if (!juegosActivos(m.chat)) {

                return await avisarDesactivados(
                    m, conn, prefijo
                )
            }

            const autor = miembros.find(
                p => coinciden(
                    p.ids,
                    autorIds
                )
            )

            if (!autor) return

            const valoresObjetivo = [
                objetivo
            ]

            if (!mencionado && m.quoted) {

                valoresObjetivo.push(
                    m.quoted.participantAlt
                )

                if (m.quoted.key) {

                    valoresObjetivo.push(
                        m.quoted.key.participant,
                        m.quoted.key.participantAlt
                    )
                }
            }

            const objetivoIds =
                await obtenerIdentidades(
                    conn,
                    valoresObjetivo
                )

            if (!juegosActivos(m.chat)) {

                return await avisarDesactivados(
                    m, conn, prefijo
                )
            }

            const participante =
                miembros.find(
                    p => coinciden(
                        p.ids,
                        objetivoIds
                    )
                )

            if (!participante) return

            // Evitar match consigo mismo.

            if (
                coinciden(
                    autor.ids,
                    participante.ids
                )
            ) return

            await enviarMatch(
                conn,
                m,
                autor,
                participante,
                grupo,
                prefijo
            )

            return
        }

        // ====================================================
        // 🎲 MATCH ALEATORIO
        // ====================================================

        const seleccion = mezclar(disponibles)

        await enviarMatch(
            conn,
            m,
            seleccion[0],
            seleccion[1],
            grupo,
            prefijo
        )

    } catch {

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m, conn, prefijo
            )
        }

        // Silencio total ante errores.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(match|macht)$/i

handler.help = [
    'match',
    'match all',
    'match @usuario',
    'macht',
    'macht all',
    'macht @usuario'
]

handler.tags = [
    'fun',
    'juego'
]

handler.group = true

export default handler
