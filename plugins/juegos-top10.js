
/**
 * WHATSAPP-BOT — TOP 10 ULTRA V3.0
 * Golden Legends Edition
 *
 * Fotos de perfil para el TOP 3.
 * Avatares aleatorios si no hay fotografía.
 * Menciones reales PN / LID.
 * Protección de owners.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown de juego.
 * Sin reacciones ni registros de consola.
 * Exclusivamente en grupos.
 */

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

const consultas = new PQueue({ concurrency: 4 })
const identidades = new LRUCache({ max: 4000, ttl: 60000 })
const vistos = new LRUCache({ max: 5000, ttl: 120000 })

const require = createRequire(import.meta.url)

const procesando = new Set()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'TopRoboto')) {
        FUENTE = 'TopRoboto'
    }
} catch {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '3.0 ULTRA',
    maxParticipantes: 10,
    maxConcurrent: 3,
    maxCategoria: 120,
    cooldownAviso: 15000,
    timeoutFoto: 5000,
    maxFoto: 3 * 1024 * 1024,
    excluirOwners: true,
    excluirAutor: false
}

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
// 🏆 COLORES Y POSICIONES
// ============================================================

const POSICIONES = [
    { emoji: '🥇', color: '#FFD700' },
    { emoji: '🥈', color: '#CBD5E1' },
    { emoji: '🥉', color: '#CD7F32' },
    { emoji: '🏅', color: '#FBBF24' },
    { emoji: '🎖️', color: '#F59E0B' },
    { emoji: '⭐', color: '#FDE68A' },
    { emoji: '✨', color: '#FDE68A' },
    { emoji: '💫', color: '#FDE68A' },
    { emoji: '🔥', color: '#FDE68A' },
    { emoji: '💎', color: '#FDE68A' }
]

// ============================================================
// 👤 NORMALIZAR IDENTIDADES PN Y LID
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

    if (/^\+?\d+$/.test(jid)) {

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
// 🔧 OBTENER IDENTIDADES PN Y LID
// ============================================================

async function obtenerIdentidades(conn, valores) {

    const ids = new Set()

    for (const valor of valores) {

        const jid = normalizarJid(valor)

        if (!jidValido(jid)) continue

        ids.add(jid)

        try {

            if (typeof conn.decodeJid === 'function') {

                const decoded = normalizarJid(
                    await conn.decodeJid(jid)
                )

                if (jidValido(decoded)) {
                    ids.add(decoded)
                }
            }

        } catch {}
    }

    const repository = conn.signalRepository || {}
    const mapping = repository.lidMapping

    if (!mapping) return ids

    for (const jid of [...ids]) {
        const clave = String(conn.user?.id || "bot") + ":" + jid
        const cache = identidades.get(clave)
        if (cache) { ids.add(cache); continue }

        try {

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn = normalizarJid(
                    await mapping.getPNForLID(jid)
                )

                if (jidValido(pn)) {
                    ids.add(pn)
                    identidades.set(clave, pn)
                }
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const lid = normalizarJid(
                    await mapping.getLIDForPN(jid)
                )

                if (jidValido(lid)) {
                    ids.add(lid)
                    identidades.set(clave, lid)
                }
            }

        } catch {}
    }

    return ids
}

function coinciden(a, b) {

    for (const jid of a) {
        if (b.has(jid)) return true
    }

    return false
}

// ============================================================
// 🛡️ PROTEGER BOT Y OWNERS
// ============================================================

async function obtenerProtegidos(conn, m) {

    const usuarioBot = conn.user || {}

    const valores = [
        usuarioBot.id,
        usuarioBot.lid,
        usuarioBot.jid,
        usuarioBot.phoneNumber
    ]

    if (CONFIG.excluirOwners) {

        const owners = Array.isArray(global.owner)
            ? global.owner
            : []

        for (const owner of owners) {

            const valor = Array.isArray(owner)
                ? owner[0]
                : owner

            if (valor) {
                valores.push(valor)
            }
        }
    }

    if (CONFIG.excluirAutor) {

        const key = m.key || {}

        valores.push(
            m.sender,
            key.participant,
            key.participantAlt
        )
    }

    return obtenerIdentidades(conn, valores)
}

// ============================================================
// 👥 PARTICIPANTES SIN DUPLICADOS
// ============================================================

async function obtenerParticipantes(conn, m, metadata) {

    const protegidos =
        await obtenerProtegidos(conn, m)

    const resultado = []

    for (const p of metadata.participants || []) {

        if (!p) continue

        const valores = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ]

        const jid = valores
            .map(normalizarJid)
            .find(jidValido)

        if (!jid) continue

        const ids = await obtenerIdentidades(
            conn,
            valores
        )

        if (!ids.size) continue

        const participante = {
            jid,
            ids,

            nombre:
                p.notify ||
                p.name ||
                p.verifiedName ||
                ''
        }

        for (let i = resultado.length - 1; i >= 0; i--) {

            const anterior = resultado[i]

            if (!coinciden(anterior.ids, ids)) {
                continue
            }

            for (const id of anterior.ids) {
                ids.add(id)
            }

            if (!participante.nombre) {

                participante.nombre =
                    anterior.nombre
            }

            resultado.splice(i, 1)
        }

        resultado.push(participante)
    }

    return resultado.filter(
        p => !coinciden(p.ids, protegidos)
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
// 🧹 LIMPIAR TEXTO
// ============================================================

function limpiarTexto(texto, maximo = 120) {

    return String(texto || '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maximo)
}

// ============================================================
// 🛡️ FILTRO DE CATEGORÍAS
// ============================================================

function categoriaPermitida(categoria) {

    const texto = categoria
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

    const prohibidas =
        /\b(ladron|ladrona|violador|violadora|pedofilo|pedofila|asesino|asesina|criminal|suicida|drogadicto|drogadicta|gay|lesbiana|homosexual|infiel)\b/i

    return !prohibidas.test(texto)
}

// ============================================================
// 👤 OBTENER NOMBRE
// ============================================================

async function obtenerNombre(conn, participante) {

    let nombre = participante.nombre || ''

    if (!nombre) {

        try {

            if (typeof conn.getName === 'function') {

                const respuesta =
                    await conn.getName(participante.jid)

                if (respuesta) {
                    nombre = String(respuesta)
                }
            }

        } catch {}
    }

    nombre = limpiarTexto(nombre, 35)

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
// Solamente para los tres primeros puestos.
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

        const dominios = [
            'whatsapp.net',
            'whatsapp.com',
            'fbcdn.net'
        ]

        if (
            direccion.protocol !== 'https:' ||
            direccion.username ||
            direccion.password ||
            direccion.port ||
            !dominios.some(
                d =>
                    direccion.hostname === d ||
                    direccion.hostname.endsWith('.' + d)
            )
        ) {

            return null
        }

        const respuesta = await axios.get(
            direccion.href,
            {
                responseType: 'arraybuffer',
                timeout: CONFIG.timeoutFoto,
                maxContentLength: CONFIG.maxFoto,
                maxBodyLength: CONFIG.maxFoto,
                maxRedirects: 0
            }
        )

        const buffer = Buffer.from(respuesta.data)

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxFoto
        ) return null

        const optimizada = await sharp(buffer, { limitInputPixels: 16000000 }).rotate().resize(320, 320, { fit: 'cover' }).png().toBuffer()
        const foto = await loadImage(optimizada)

        return foto && foto.width > 0 && foto.height > 0
            ? foto
            : null

    } catch {

        // Foto privada, ausente o inaccesible.
        // Se utilizará un avatar aleatorio.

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
    ancho = 850,
    align = 'center'
) {

    contenido = String(contenido)

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 15
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// 📝 DIVIDIR CATEGORÍA EN LÍNEAS
// ============================================================

function dividirTexto(ctx, contenido, maxWidth, size) {

    ctx.font = `bold ${size}px ${FUENTE}`

    const palabras = contenido.split(/\s+/)
    const lineas = []

    let linea = ''

    for (const palabra of palabras) {

        const prueba = linea
            ? linea + ' ' + palabra
            : palabra

        if (
            linea &&
            ctx.measureText(prueba).width > maxWidth
        ) {

            lineas.push(linea)
            linea = palabra

        } else {

            linea = prueba
        }
    }

    if (linea) {
        lineas.push(linea)
    }

    if (lineas.length > 3) {

        return [
            lineas[0],
            lineas[1],
            lineas.slice(2).join(' ')
        ]
    }

    return lineas
}

// ============================================================
// ⭐ ESTRELLA VECTORIAL
// ============================================================

function estrella(ctx, x, y, radio, color) {

    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()

    for (let i = 0; i < 10; i++) {

        const angulo =
            i * Math.PI / 5 - Math.PI / 2

        const r = i % 2 === 0
            ? radio
            : radio * 0.40

        const px = Math.cos(angulo) * r
        const py = Math.sin(angulo) * r

        if (i === 0) {
            ctx.moveTo(px, py)
        } else {
            ctx.lineTo(px, py)
        }
    }

    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
}

// ============================================================
// 🏆 TROFEO VECTORIAL
// ============================================================

function dibujarTrofeo(ctx, x, y, size) {

    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / 100, size / 100)

    const oro = ctx.createLinearGradient(
        -60, -60, 60, 60
    )

    oro.addColorStop(0, '#FFF3B0')
    oro.addColorStop(0.35, '#FFD700')
    oro.addColorStop(0.70, '#D97706')
    oro.addColorStop(1, '#FDE68A')

    // Asas del trofeo.

    ctx.strokeStyle = '#FBBF24'
    ctx.lineWidth = 10

    ctx.beginPath()
    ctx.moveTo(-42, -35)

    ctx.bezierCurveTo(
        -105, -55,
        -95, 30,
        -30, 25
    )

    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(42, -35)

    ctx.bezierCurveTo(
        105, -55,
        95, 30,
        30, 25
    )

    ctx.stroke()

    // Copa.

    ctx.beginPath()
    ctx.moveTo(-48, -55)
    ctx.lineTo(48, -55)

    ctx.bezierCurveTo(
        48, 15,
        30, 40,
        0, 40
    )

    ctx.bezierCurveTo(
        -30, 40,
        -48, 15,
        -48, -55
    )

    ctx.closePath()

    ctx.fillStyle = oro
    ctx.shadowColor = '#FFD700'
    ctx.shadowBlur = 20

    ctx.fill()

    ctx.shadowBlur = 0

    // Soporte.

    ctx.fillStyle = '#FBBF24'
    ctx.fillRect(-9, 35, 18, 30)

    // Base.

    rectangulo(ctx, -42, 65, 84, 16, 5)

    ctx.fillStyle = oro
    ctx.fill()

    estrella(ctx, 0, -12, 20, '#FFF8D6')

    ctx.restore()
}

// ============================================================
// 🎨 FONDO PREMIUM
// ============================================================

function dibujarFondo(ctx, W, H) {

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, '#090909')
    fondo.addColorStop(0.5, '#241A08')
    fondo.addColorStop(1, '#0C0C0C')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    const brillo = ctx.createRadialGradient(
        W / 2, 200, 0,
        W / 2, 200, 650
    )

    brillo.addColorStop(0, '#FFD70025')
    brillo.addColorStop(1, '#FFD70000')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    const colores = [
        '#FFD700',
        '#FBBF24',
        '#FDE68A',
        '#FFFFFF',
        '#D97706'
    ]

    // Partículas doradas.

    for (let i = 0; i < 65; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            colores[randomInt(colores.length)]

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 5),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // Estrellas.

    for (let i = 0; i < 12; i++) {

        estrella(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(4, 14),
            '#FFD70035'
        )
    }

    // Marco exterior.

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = '#FFD700'
    ctx.lineWidth = 4
    ctx.shadowColor = '#FFD700'
    ctx.shadowBlur = 12

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        40, 40,
        W - 80,
        H - 80,
        30
    )

    ctx.strokeStyle = '#FFD70030'
    ctx.lineWidth = 2
    ctx.stroke()
}

// ============================================================
// 👤 AVATAR DE INICIALES
// Exclusivamente para los puestos 4 al 10.
// ============================================================

function dibujarIniciales(ctx, nombre, x, y, radio, color) {

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = color + '25'
    ctx.fill()

    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.stroke()

    const iniciales = nombre
        .split(/\s+/)
        .slice(0, 2)
        .map(p => p.charAt(0))
        .join('')
        .toUpperCase()

    texto(
        ctx,
        iniciales || '?',
        x,
        y,
        radio * 0.90,
        color,
        radio * 1.7
    )
}

// ============================================================
// 🤖 GENERAR AVATAR ALEATORIO LOCAL
// 6 paletas y 3 estilos.
// No utiliza imágenes externas.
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

        // Estrellas aleatorias.

        for (let i = 0; i < 12; i++) {

            estrella(
                ctx,
                randomInt(-95, 96),
                randomInt(-95, 96),
                randomInt(3, 11),
                '#FFFFFF55'
            )
        }

        ctx.fillStyle = claro

        // ====================================================
        // ESTILO 1 — ROBOT CON ANTENA
        // ====================================================

        if (estilo === 0) {

            ctx.fillRect(
                -5, -78,
                10, 28
            )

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
        // ESTILO 3 — MASCOTA CON CORONA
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

        estrella(
            ctx,
            0, 73,
            13,
            vivo
        )

    } finally {

        ctx.restore()
    }
}

// ============================================================
// 📸 AVATAR DEL PODIO
// Foto real si está disponible.
// Avatar aleatorio si no se puede obtener.
// ============================================================

function dibujarAvatarPodio(
    ctx,
    foto,
    x,
    y,
    radio,
    color
) {

    ctx.save()

    try {

        ctx.beginPath()

        ctx.arc(
            x, y,
            radio,
            0,
            Math.PI * 2
        )

        ctx.clip()

        let dibujada = false

        // Intentar dibujar fotografía real.

        if (
            foto &&
            foto.width > 0 &&
            foto.height > 0
        ) {

            try {

                const size = Math.min(
                    foto.width,
                    foto.height
                )

                const sx =
                    (foto.width - size) / 2

                const sy =
                    (foto.height - size) / 2

                ctx.drawImage(
                    foto,
                    sx,
                    sy,
                    size,
                    size,
                    x - radio,
                    y - radio,
                    radio * 2,
                    radio * 2
                )

                dibujada = true

            } catch {}
        }

        // Si no tiene foto, generar una mascota.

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

    // Borde según el puesto.

    ctx.save()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = color
    ctx.lineWidth = 4

    ctx.shadowColor = color
    ctx.shadowBlur = 12

    ctx.stroke()

    ctx.restore()
}

// ============================================================
// 🥇 PODIO DE LOS TRES PRIMEROS
// ============================================================

function dibujarPodio(ctx, ranking) {

    const posiciones = [

        {
            indice: 1,
            x: 205,
            y: 485,
            alto: 105
        },

        {
            indice: 0,
            x: 500,
            y: 435,
            alto: 155
        },

        {
            indice: 2,
            x: 795,
            y: 500,
            alto: 85
        }
    ]

    for (const puesto of posiciones) {

        const participante =
            ranking[puesto.indice]

        if (!participante) continue

        const color =
            POSICIONES[puesto.indice].color

        const x = puesto.x
        const y = puesto.y

        // Foto de perfil o avatar aleatorio.

        dibujarAvatarPodio(
            ctx,
            participante.foto,
            x,
            y,
            puesto.indice === 0 ? 62 : 50,
            color
        )

        // Nombre.

        texto(
            ctx,
            participante.nombre,
            x,
            y + 78,
            28,
            '#FFFFFF',
            255
        )

        // Base del podio.

        const baseY = 745 - puesto.alto

        const gradiente = ctx.createLinearGradient(
            x - 115,
            baseY,
            x + 115,
            745
        )

        gradiente.addColorStop(0, color + '65')
        gradiente.addColorStop(1, color + '15')

        rectangulo(
            ctx,
            x - 115,
            baseY,
            230,
            puesto.alto,
            18
        )

        ctx.fillStyle = gradiente
        ctx.fill()

        ctx.strokeStyle = color
        ctx.lineWidth = 3
        ctx.stroke()

        texto(
            ctx,
            `#${puesto.indice + 1}`,
            x,
            baseY + puesto.alto / 2,
            58,
            color,
            200
        )

        // Estrellas del primer puesto.

        if (puesto.indice === 0) {

            estrella(
                ctx,
                x - 90,
                y - 30,
                18,
                '#FFD700'
            )

            estrella(
                ctx,
                x + 90,
                y - 30,
                18,
                '#FFD700'
            )
        }
    }
}

// ============================================================
// 🎨 CREAR IMAGEN DEL RANKING
// ============================================================

function crearImagen(ranking, categoria, grupo) {

    const W = 1000

    const restantes =
        Math.max(0, ranking.length - 3)

    const H =
        940 + restantes * 88

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    // Trofeo principal.

    dibujarTrofeo(
        ctx,
        500, 100,
        85
    )

    // Encabezado.

    texto(
        ctx,
        `TOP ${ranking.length} ULTRA`,
        500, 220, 75,
        '#FFD700'
    )

    texto(
        ctx,
        'GOLDEN LEGENDS EDITION',
        500, 275, 25,
        '#FDE68A'
    )

    texto(
        ctx,
        grupo,
        500, 315, 23,
        '#CBD5E1',
        850
    )

    // Categoría.

    rectangulo(
        ctx,
        75, 340,
        850, 85,
        20
    )

    ctx.fillStyle = '#FFD70012'
    ctx.fill()

    ctx.strokeStyle = '#FFD70045'
    ctx.lineWidth = 2
    ctx.stroke()

    const lineas = dividirTexto(
        ctx,
        categoria,
        790,
        28
    )

    const inicio =
        382 - (lineas.length - 1) * 13

    lineas.forEach((linea, i) => {

        texto(
            ctx,
            linea,
            500,
            inicio + i * 26,
            28,
            '#FFFFFF',
            790
        )
    })

    // Podio con fotos o avatares aleatorios.

    ctx.save()

    ctx.translate(0, 65)

    dibujarPodio(ctx, ranking)

    ctx.restore()

    // Puestos del 4 al 10.

    for (let i = 3; i < ranking.length; i++) {

        const participante = ranking[i]

        const color = POSICIONES[i].color

        const y =
            825 + (i - 3) * 88

        rectangulo(
            ctx,
            65, y,
            870, 76,
            18
        )

        ctx.fillStyle = '#FFFFFF09'
        ctx.fill()

        ctx.strokeStyle = '#FFD70025'
        ctx.lineWidth = 2
        ctx.stroke()

        // Número de posición.

        texto(
            ctx,
            `#${i + 1}`,
            125,
            y + 38,
            34,
            color,
            90
        )

        // Iniciales.

        dibujarIniciales(
            ctx,
            participante.nombre,
            225,
            y + 38,
            26,
            color
        )

        // Nombre.

        texto(
            ctx,
            participante.nombre,
            280,
            y + 38,
            31,
            '#FFFFFF',
            600,
            'left'
        )
    }

    // Pie de imagen.

    texto(
        ctx,
        'WHATSAPP-BOT • GOLDEN LEGENDS',
        500, H - 48, 21,
        '#FDE68A'
    )

    texto(
        ctx,
        'Ranking generado al azar • Solo diversión',
        500, H - 27, 16,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text,
        args,
        groupMetadata,
        usedPrefix,
        command
    } = {}
) => {

    // Exclusivamente grupos.

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const prefijo = usedPrefix || '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    // Evitar ejecuciones simultáneas.

    if (procesando.has(m.chat)) return

    if (procesando.size >= CONFIG.maxConcurrent) {
        return
    }

    const claveMensaje = m.key?.id ? `${m.chat}:${m.key.id}` : null
    if (claveMensaje && vistos.has(claveMensaje)) return
    if (claveMensaje) vistos.set(claveMensaje, true)
    procesando.add(m.chat)

    try {

        // ====================================================
        // 🎯 OBTENER CATEGORÍA
        // ====================================================

        let categoria = limpiarTexto(
            text ||
            (
                Array.isArray(args)
                    ? args.join(' ')
                    : ''
            ),
            CONFIG.maxCategoria
        )

        if (!categoria && m.text) {

            categoria = limpiarTexto(
                String(m.text)
                    .trim()
                    .split(/\s+/)
                    .slice(1)
                    .join(' '),

                CONFIG.maxCategoria
            )
        }

        // Mostrar ejemplos.

        if (!categoria) {

            const cmd = command || 'top10'

            await conn.sendMessage(
                m.chat,
                {
                    text:
`╭━━〔 🏆 *TOP 10 ULTRA* 〕━━╮
┃
┃ Escribí una categoría.
┃
┃ ${prefijo}${cmd} más divertidos
┃ ${prefijo}${cmd} más activos
┃ ${prefijo}${cmd} más dormilones
┃ ${prefijo}${cmd} mejores amigos
┃
╰━━━━━━━━━━━━━━━━━━╯`
                },
                { quoted: m }
            )

            return
        }

        if (!categoriaPermitida(categoria)) {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '🎲 Elegí una categoría divertida, sin acusaciones personales.'
                },
                { quoted: m }
            )

            return
        }

        categoria =
            categoria.charAt(0).toUpperCase() +
            categoria.slice(1)

        // ====================================================
        // 👥 OBTENER GRUPO
        // ====================================================

        let metadata = groupMetadata

        if (
            !metadata ||
            !Array.isArray(metadata.participants)
        ) {

            metadata =
                await conn.groupMetadata(m.chat)
        }

        if (!metadata) return

        const grupo = limpiarTexto(
            metadata.subject || 'Grupo',
            80
        )

        const participantes =
            await obtenerParticipantes(
                conn,
                m,
                metadata
            )

        // Segunda comprobación de juegos.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        if (!participantes.length) return

        // ====================================================
        // 🎲 SORTEAR HASTA 10 PARTICIPANTES
        // ====================================================

        const seleccion = mezclar(
            participantes
        ).slice(
            0,
            CONFIG.maxParticipantes
        )

        // ====================================================
        // 📸 OBTENER NOMBRES Y FOTOS
        // Únicamente consultar las fotos del TOP 3.
        // ====================================================

        const ranking = await Promise.all(

            seleccion.map(
                async (participante, i) => {

                    const [nombre, foto] =
                        await Promise.all([

                            consultas.add(() => obtenerNombre(conn, participante)),

                            i < 3

                                ? consultas.add(() => obtenerFoto(conn, participante))

                                : Promise.resolve(null)
                        ])

                    return {

                        posicion: i + 1,

                        jid: participante.jid,

                        nombre,

                        foto
                    }
                }
            )
        )

        // ====================================================
        // 🎮 COMPROBAR DESPUÉS DE OBTENER LAS FOTOS
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        const imagen = crearImagen(
            ranking,
            categoria,
            grupo
        )

        // ====================================================
        // 🔔 MENCIONES REALES
        // ====================================================

        const mentions = ranking.map(
            participante => participante.jid
        )

        const lista = ranking.map(
            (participante, i) => {

                const mention =
                    '@' +
                    participante.jid.split('@')[0]

                return (
                    `${POSICIONES[i].emoji} ` +
                    `*${i + 1}.* ${mention}`
                )
            }
        ).join('\n')

        // Caption del ranking.

        const caption =

            `🏆 *TOP ${ranking.length} ULTRA*\n\n` +

            `🎯 *Categoría:* ${categoria}\n\n` +

            lista +

            '\n\n🎲 Ranking generado al azar.'

        // Última comprobación.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIONES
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

    } catch {

        // Silencio total ante errores.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'top10 <categoría>',
    'top <categoría>',
    'ranking <categoría>'
]

handler.tags = ['fun', 'juego']

handler.command = /^(top10|top|ranking)$/i

handler.group = true

export default handler
