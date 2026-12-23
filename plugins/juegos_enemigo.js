
/**
 * ============================================================
 * WHATSAPP-BOT — ENEMIGOS ULTRA V3.0
 * Ultimate Battle Edition
 * ============================================================
 * Owners incluidos.
 * Administradores incluidos.
 * Autor incluido.
 * Menciones reales PN / LID.
 * Fotos de perfil.
 * Tres diseños aleatorios.
 * 40 frases y 8 niveles de rivalidad.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown de juego.
 * Exclusivamente en grupos.
 * ============================================================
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
import PQueue from 'p-queue'
import { LRUCache } from 'lru-cache'

const consultas = new PQueue({ concurrency: 4 })
const cacheIds = new LRUCache({ max: 4000, ttl: 120000 })
const vistos = new LRUCache({ max: 3000, ttl: 120000 })

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '3.0 ULTRA',
    width: 1000,
    height: 1150,
    maxConcurrent: 3,
    cooldownAviso: 15000,
    timeoutFoto: 5000,
    timeoutDatos: 5000,
    maxFoto: 3 * 1024 * 1024,
    debug: false
}

const procesando = new Set()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'BattleRoboto')) {

        FUENTE = 'BattleRoboto'
    }

} catch (error) {}

// ============================================================
// 🎮 COMPROBAR CONFIGURACIÓN DE JUEGOS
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
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(
    m,
    conn,
    prefijo = '.'
) {

    const ahora = Date.now()

    // Limpiar avisos antiguos.

    for (const [chat, tiempo] of avisos) {

        if (
            ahora - tiempo >= CONFIG.cooldownAviso
        ) {

            avisos.delete(chat)
        }
    }

    // Protección antispam.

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
            {
                quoted: m
            }
        )

    } catch (error) {}
}

// ============================================================
// 🔧 DIAGNÓSTICO
// ============================================================

function debug(mensaje) {

    if (!CONFIG.debug) return

    console.error(
        '[ENEMIGOS]',
        String(mensaje)
            .replace(/[\r\n]/g, ' ')
            .slice(0, 250)
    )
}

// ============================================================
// ⏱️ TIEMPO MÁXIMO DE ESPERA
// ============================================================

async function conTimeout(
    promesa,
    ms = CONFIG.timeoutDatos
) {

    let timer

    try {

        return await Promise.race([

            Promise.resolve(promesa),

            new Promise((resolve, reject) => {

                timer = setTimeout(() => {

                    reject(
                        new Error('Tiempo de espera agotado')
                    )

                }, ms)
            })
        ])

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🎨 TEMAS PERSONALIZADOS
// ============================================================

const TEMAS = [

    {
        titulo: 'ENEMIGOS ULTRA',
        subtitulo: 'FIRE VS ICE',
        izquierda: '#FF3030',
        derecha: '#38BDF8',
        fondo1: '#500C17',
        fondo2: '#0B2850',
        dorado: '#FFD166'
    },

    {
        titulo: 'DUELO ULTRA',
        subtitulo: 'LEGENDARY BATTLE',
        izquierda: '#FF8C00',
        derecha: '#A855F7',
        fondo1: '#451A03',
        fondo2: '#2E1065',
        dorado: '#FACC15'
    },

    {
        titulo: 'RIVALES ULTRA',
        subtitulo: 'NEON BATTLE',
        izquierda: '#FF0080',
        derecha: '#00E5FF',
        fondo1: '#500724',
        fondo2: '#083344',
        dorado: '#FFFFFF'
    }
]

// ============================================================
// ⚔️ FRASES Y NIVELES
// ============================================================

const NIVELES = [

    {
        min: 95,
        rango: 'RIVALIDAD LEGENDARIA',
        color: '#FFD700',

        frases: [
            '¡Dos leyendas, un solo enfrentamiento!',
            'El duelo que todos estaban esperando',
            'Una batalla digna de la historia',
            'Dos titanes en la misma arena',
            'El universo acaba de desbloquear un duelo'
        ]
    },

    {
        min: 80,
        rango: 'DUELO ÉPICO',
        color: '#FF4545',

        frases: [
            'La competencia acaba de subir de nivel',
            '¡Que comience el duelo legendario!',
            'Dos rivales con mucho potencial',
            'La arena está lista para el desafío',
            'Este enfrentamiento promete espectáculo'
        ]
    },

    {
        min: 65,
        rango: 'RIVALES DE ÉLITE',
        color: '#FF8C00',

        frases: [
            'El destino los puso frente a frente',
            'Dos contrincantes, un desafío',
            'La competencia está servida',
            'Una rivalidad de otro nivel',
            'El grupo acaba de desbloquear una batalla'
        ]
    },

    {
        min: 50,
        rango: 'DUELO INTENSO',
        color: '#FACC15',

        frases: [
            'La competencia recién comienza',
            'Ninguno quiere perder esta ronda',
            'Dos jugadores en la misma arena',
            'El resultado todavía es un misterio',
            'El destino decidirá esta partida'
        ]
    },

    {
        min: 35,
        rango: 'RIVALIDAD MODERADA',
        color: '#A78BFA',

        frases: [
            'Una competencia bastante interesante',
            'Los rivales están calentando motores',
            'El duelo sigue en entrenamiento',
            'Todavía quedan muchas rondas',
            'Una batalla con final inesperado'
        ]
    },

    {
        min: 20,
        rango: 'RIVALES PRINCIPIANTES',
        color: '#38BDF8',

        frases: [
            'Modo entrenamiento activado',
            'El duelo necesita una actualización',
            'La competencia se está cargando',
            'Dos principiantes en la arena',
            'El enfrentamiento está en desarrollo'
        ]
    },

    {
        min: 5,
        rango: 'RIVALIDAD EN PAUSA',
        color: '#60A5FA',

        frases: [
            'Se olvidaron de cómo competir',
            'El duelo quedó para mañana',
            'La arena está en mantenimiento',
            'Los rivales necesitan un descanso',
            'Modo batalla en ahorro de energía'
        ]
    },

    {
        min: 0,
        rango: 'TREGUA ACTIVADA',
        color: '#4ADE80',

        frases: [
            'Mejor que se sienten a tomar mate',
            'Error 404: rivalidad no encontrada',
            'La batalla terminó antes de comenzar',
            'Se hicieron amigos antes del duelo',
            'El enfrentamiento se tomó vacaciones'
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
// 👤 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    if (typeof valor === 'object') {

        const candidatos = [
            valor.id,
            valor.jid,
            valor.lid,
            valor.phoneNumber,
            valor.number,
            valor.numero,
            valor.pn
        ]

        for (const candidato of candidatos) {

            if (typeof candidato !== 'string') {
                continue
            }

            const jid = normalizarJid(candidato)

            if (jid) return jid
        }

        return ''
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

    if (!/^\d+@(lid|s\.whatsapp\.net)$/.test(jid)) {

        return ''
    }

    return jid
}

function jidValido(jid) {

    return Boolean(normalizarJid(jid))
}

// ============================================================
// 🔧 OBTENER IDENTIDADES ALTERNATIVAS
// ============================================================

async function obtenerIdentidades(conn, valores) {
    const clave = JSON.stringify([conn.user?.id, ...valores.map(normalizarJid).filter(Boolean).sort()])
    const cache = cacheIds.get(clave)
    if (cache) return new Set(cache)
    const ids = await resolverIdentidades(conn, valores)
    cacheIds.set(clave, [...ids])
    return ids
}

async function resolverIdentidades(conn, valores) {

    const ids = new Set()

    for (const valor of valores) {

        const jid = normalizarJid(valor)

        if (jid) ids.add(jid)
    }

    const repository =
        conn.signalRepository || {}

    const mapping =
        repository.lidMapping

    await Promise.all(

        [...ids].map(jid => consultas.add(async () => {

            // Resolver identidad normalizada.

            try {

                if (
                    typeof conn.decodeJid === 'function'
                ) {

                    const decoded = await conTimeout(
                        conn.decodeJid(jid),
                        1500
                    )

                    const id =
                        normalizarJid(decoded)

                    if (id) ids.add(id)
                }

            } catch (error) {}

            if (!mapping) return

            // Resolver equivalencias PN / LID.

            try {

                let resultado = null

                if (
                    jid.endsWith('@lid') &&
                    typeof mapping.getPNForLID === 'function'
                ) {

                    resultado = await conTimeout(
                        mapping.getPNForLID(jid),
                        1500
                    )

                    if (
                        typeof resultado === 'string' &&
                        /^\d+$/.test(resultado)
                    ) {

                        resultado += '@s.whatsapp.net'
                    }

                } else if (
                    jid.endsWith('@s.whatsapp.net') &&
                    typeof mapping.getLIDForPN === 'function'
                ) {

                    resultado = await conTimeout(
                        mapping.getLIDForPN(jid),
                        1500
                    )

                    if (
                        typeof resultado === 'string' &&
                        /^\d+$/.test(resultado)
                    ) {

                        resultado += '@lid'
                    }
                }

                const id =
                    normalizarJid(resultado)

                if (id) ids.add(id)

            } catch (error) {}
        }))
    )

    return ids
}

function coinciden(a, b) {

    for (const id of a) {

        if (b.has(id)) return true
    }

    return false
}

// ============================================================
// 🤖 IDENTIFICAR ÚNICAMENTE AL BOT
// ============================================================

async function obtenerIdentidadesBot(conn) {

    const bot = conn.user || {}

    return await obtenerIdentidades(conn, [
        bot.id,
        bot.jid,
        bot.lid,
        bot.phoneNumber,
        bot.pn
    ])
}

// ============================================================
// 👥 OBTENER PARTICIPANTES
// Owners, administradores y autor incluidos.
// ============================================================

async function obtenerParticipantes(
    conn,
    participantes
) {

    const botIds =
        await obtenerIdentidadesBot(conn)

    const resultado = []

    const miembros = Array.isArray(participantes)
        ? participantes
        : []

    // Procesar en lotes para evitar sobrecargar el bot.

    for (
        let i = 0;
        i < miembros.length;
        i += 20
    ) {

        const lote =
            miembros.slice(i, i + 20)

        const datos = await Promise.all(

            lote.map(async p => {

                if (!p) return null

                const jid =
                    normalizarJid(p.id) ||
                    normalizarJid(p.jid) ||
                    normalizarJid(p.lid) ||
                    normalizarJid(p.phoneNumber) ||
                    normalizarJid(p.pn) ||
                    normalizarJid(p)

                if (!jid) return null

                const ids =
                    await obtenerIdentidades(conn, [
                        jid,
                        p.id,
                        p.jid,
                        p.lid,
                        p.phoneNumber,
                        p.pn
                    ])

                return {
                    jid,
                    ids,

                    nombre:
                        p.notify ||
                        p.name ||
                        p.verifiedName ||
                        ''
                }
            })
        )

        for (const persona of datos) {

            if (!persona) continue

            // Unificar participantes duplicados.

            for (
                let j = resultado.length - 1;
                j >= 0;
                j--
            ) {

                const anterior = resultado[j]

                if (
                    !coinciden(
                        anterior.ids,
                        persona.ids
                    )
                ) {

                    continue
                }

                for (const id of anterior.ids) {

                    persona.ids.add(id)
                }

                if (!persona.nombre) {

                    persona.nombre =
                        anterior.nombre
                }

                resultado.splice(j, 1)
            }

            resultado.push(persona)
        }
    }

    // Excluir únicamente al bot.
    // No se excluyen owners, administradores ni autor.

    return resultado.filter(

        participante =>
            !coinciden(
                participante.ids,
                botIds
            )
    )
}

// ============================================================
// 👤 OBTENER NOMBRE
// ============================================================

async function obtenerNombre(conn, participante) {

    let nombre = participante.nombre || ''

    if (!nombre) {

        try {

            if (
                typeof conn.getName === 'function'
            ) {

                const resultado = await conTimeout(

                    conn.getName(
                        participante.jid
                    )
                )

                if (resultado) {

                    nombre = String(resultado)
                }
            }

        } catch (error) {}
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
// ============================================================

async function obtenerFoto(conn, participante) {

    try {

        if (
            typeof conn.profilePictureUrl !== 'function'
        ) {

            return null
        }

        const url = await conTimeout(

            conn.profilePictureUrl(
                participante.jid,
                'image'
            ),

            CONFIG.timeoutFoto
        )

        if (!url) return null

        const direccion = new URL(url)

        const host = direccion.hostname

        if (
            direccion.protocol !== 'https:' ||
            direccion.username ||
            direccion.password ||
            direccion.port
        ) {

            return null
        }

        const dominios = [
            'whatsapp.net',
            'fbcdn.net',
            'whatsapp.com'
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

        const buffer =
            Buffer.from(respuesta.data)

        if (
            !buffer.length ||
            buffer.length > CONFIG.maxFoto
        ) {

            return null
        }

        const optimizada = await sharp(buffer, { limitInputPixels: 16000000 }).rotate().resize(320, 320, { fit: 'cover' }).jpeg({ quality: 85 }).toBuffer()
        return await loadImage(optimizada)

    } catch (error) {

        // Utilizar iniciales si no hay foto disponible.

        return null
    }
}

// ============================================================
// 🔲 RECTÁNGULO REDONDEADO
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
// ⚡ RAYOS DECORATIVOS
// ============================================================

function rayo(
    ctx,
    x,
    y,
    size,
    color,
    alpha = 1
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    ctx.globalAlpha = alpha

    ctx.beginPath()

    ctx.moveTo(15, -70)
    ctx.lineTo(-45, 5)
    ctx.lineTo(-5, 5)
    ctx.lineTo(-25, 70)
    ctx.lineTo(45, -15)
    ctx.lineTo(5, -15)

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🎨 FONDO BATTLE EDITION
// ============================================================

function dibujarFondo(ctx, W, H, tema) {

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, tema.fondo1)
    fondo.addColorStop(0.45, '#110B18')
    fondo.addColorStop(0.55, '#080F20')
    fondo.addColorStop(1, tema.fondo2)

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    const luces = [

        {
            x: 150,
            y: 450,
            color: tema.izquierda
        },

        {
            x: 850,
            y: 450,
            color: tema.derecha
        }
    ]

    for (const luz of luces) {

        const brillo =
            ctx.createRadialGradient(
                luz.x, luz.y, 0,
                luz.x, luz.y, 500
            )

        brillo.addColorStop(
            0,
            luz.color + '45'
        )

        brillo.addColorStop(
            1,
            luz.color + '00'
        )

        ctx.fillStyle = brillo

        ctx.fillRect(0, 0, W, H)
    }

    // ========================================================
    // ✨ PARTÍCULAS DE ENERGÍA
    // ========================================================

    for (let i = 0; i < 100; i++) {

        const x = randomInt(W)

        const y = randomInt(H)

        ctx.globalAlpha =
            randomInt(10, 65) / 100

        ctx.fillStyle = x < W / 2

            ? tema.izquierda

            : tema.derecha

        ctx.beginPath()

        ctx.arc(
            x,
            y,
            randomInt(1, 7),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // ========================================================
    // ⚡ RAYOS PEQUEÑOS
    // ========================================================

    for (let i = 0; i < 16; i++) {

        const x = randomInt(W)

        rayo(
            ctx,
            x,
            randomInt(H),
            randomInt(15, 70),

            x < W / 2
                ? tema.izquierda
                : tema.derecha,

            0.12
        )
    }

    rayo(
        ctx,
        500,
        500,
        450,
        '#FFFFFF',
        0.05
    )

    // ========================================================
    // MARCO LUMINOSO
    // ========================================================

    const marco = ctx.createLinearGradient(
        0, 0, W, 0
    )

    marco.addColorStop(
        0,
        tema.izquierda
    )

    marco.addColorStop(
        0.5,
        tema.dorado
    )

    marco.addColorStop(
        1,
        tema.derecha
    )

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = marco

    ctx.lineWidth = 5

    ctx.stroke()
}

// ============================================================
// 👤 AVATAR CIRCULAR
// ============================================================

function dibujarAvatar(
    ctx,
    imagen,
    nombre,
    x,
    y,
    radio,
    color
) {

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio + 18,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = color + '35'

    ctx.lineWidth = 8

    ctx.stroke()

    ctx.save()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.clip()

    if (
        imagen &&
        imagen.width &&
        imagen.height
    ) {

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

    } else {

        const fondo =
            ctx.createLinearGradient(
                x - radio,
                y - radio,
                x + radio,
                y + radio
            )

        fondo.addColorStop(
            0,
            '#111827'
        )

        fondo.addColorStop(
            1,
            color
        )

        ctx.fillStyle = fondo

        ctx.fillRect(
            x - radio,
            y - radio,
            radio * 2,
            radio * 2
        )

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
            radio * 0.85,
            '#FFFFFF',
            radio * 1.6
        )
    }

    ctx.restore()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio + 4,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = color

    ctx.lineWidth = 7

    ctx.shadowColor = color

    ctx.shadowBlur = 30

    ctx.stroke()

    ctx.shadowBlur = 0
}

// ============================================================
// 📊 MEDIDOR DE RIVALIDAD
// ============================================================

function dibujarMedidor(
    ctx,
    porcentaje,
    tema
) {

    const total = 24

    const llenos = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        const x = 80 + i * 35

        rectangulo(
            ctx,
            x,
            855,
            28,
            38,
            6
        )

        let color

        if (i < 8) {

            color = tema.izquierda

        } else if (i < 16) {

            color = tema.dorado

        } else {

            color = tema.derecha
        }

        ctx.fillStyle = i < llenos

            ? color

            : '#FFFFFF18'

        if (i < llenos) {

            ctx.shadowColor = color

            ctx.shadowBlur = 10
        }

        ctx.fill()

        ctx.shadowBlur = 0
    }
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(
    nombre1,
    nombre2,
    foto1,
    foto2,
    porcentaje,
    grupo,
    tema,
    nivel = obtenerNivel(porcentaje)
) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')


    dibujarFondo(
        ctx,
        W,
        H,
        tema
    )

    // ========================================================
    // ⚡ ENCABEZADO
    // ========================================================

    rayo(
        ctx,
        500,
        90,
        65,
        tema.dorado
    )

    texto(
        ctx,
        tema.titulo,
        500, 180, 72,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 235, 28,
        tema.dorado
    )

    texto(
        ctx,
        grupo,
        500, 280, 24,
        '#CBD5E1'
    )

    // ========================================================
    // 👥 AVATARES
    // ========================================================

    dibujarAvatar(
        ctx,
        foto1,
        nombre1,
        250,
        465,
        135,
        tema.izquierda
    )

    dibujarAvatar(
        ctx,
        foto2,
        nombre2,
        750,
        465,
        135,
        tema.derecha
    )

    // ========================================================
    // ⚔️ SÍMBOLO VS
    // ========================================================

    ctx.save()

    ctx.shadowColor = tema.dorado

    ctx.shadowBlur = 30

    ctx.font = `italic bold 120px ${FUENTE}`

    ctx.textAlign = 'center'

    ctx.textBaseline = 'middle'

    ctx.strokeStyle = '#080B14'

    ctx.lineWidth = 10

    ctx.strokeText(
        'VS',
        500,
        465
    )

    ctx.fillStyle = tema.dorado

    ctx.fillText(
        'VS',
        500,
        465
    )

    ctx.restore()

    // ========================================================
    // 🔴 NOMBRE DEL PRIMER RIVAL
    // ========================================================

    rectangulo(
        ctx,
        65,
        625,
        370,
        65,
        18
    )

    ctx.fillStyle =
        tema.izquierda + '25'

    ctx.fill()

    ctx.strokeStyle =
        tema.izquierda

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nombre1,
        250, 657, 32,
        '#FFFFFF',
        340
    )

    // ========================================================
    // 🔵 NOMBRE DEL SEGUNDO RIVAL
    // ========================================================

    rectangulo(
        ctx,
        565,
        625,
        370,
        65,
        18
    )

    ctx.fillStyle =
        tema.derecha + '25'

    ctx.fill()

    ctx.strokeStyle =
        tema.derecha

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nombre2,
        750, 657, 32,
        '#FFFFFF',
        340
    )

    // ========================================================
    // 📊 PORCENTAJE
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        500, 760, 110,
        '#FFFFFF'
    )

    texto(
        ctx,
        'NIVEL DE RIVALIDAD',
        500, 825, 26,
        '#CBD5E1'
    )

    dibujarMedidor(
        ctx,
        porcentaje,
        tema
    )

    // ========================================================
    // 🏆 CLASIFICACIÓN
    // ========================================================

    rectangulo(
        ctx,
        130,
        925,
        740,
        60,
        22
    )

    ctx.fillStyle =
        nivel.color + '25'

    ctx.fill()

    ctx.strokeStyle =
        nivel.color

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nivel.rango,
        500, 955, 30,
        nivel.color,
        690
    )

    // ========================================================
    // 💬 FRASE PERSONALIZADA
    // ========================================================

    rectangulo(
        ctx,
        65,
        1005,
        870,
        60,
        18
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    texto(
        ctx,
        nivel.frase,
        500, 1035, 30,
        '#FFFFFF',
        820
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • ULTIMATE BATTLE',
        500, 1090, 22,
        tema.dorado
    )

    texto(
        ctx,
        'Simulación aleatoria • Solo diversión',
        500, 1117, 17,
        '#94A3B8'
    )

    return canvas.toBuffer('image/jpeg', 85)
}

// ============================================================
// 🎲 SELECCIONAR DOS RIVALES ALEATORIOS
// ============================================================

function seleccionarRivales(lista) {

    if (lista.length < 2) {

        return null
    }

    const indice1 =
        randomInt(lista.length)

    let indice2 =
        randomInt(lista.length - 1)

    if (indice2 >= indice1) {

        indice2++
    }

    return [
        lista[indice1],
        lista[indice2]
    ]
}

// ============================================================
// 🔔 PREPARAR MENCIÓN REAL
// ============================================================

function obtenerJidMencion(participante) {

    if (!participante) return ''

    const jid = normalizarJid(
        participante.jid
    )

    if (jid) return jid

    for (const id of participante.ids || []) {

        const normalizado =
            normalizarJid(id)

        if (normalizado) {

            return normalizado
        }
    }

    return ''
}

// ============================================================
// 👥 OBTENER METADATA Y PARTICIPANTES
// ============================================================

async function obtenerGrupo(
    conn,
    chatId,
    groupMetadata,
    participants
) {

    let metadata = groupMetadata || {}

    let miembros = []

    if (
        Array.isArray(metadata.participants) &&
        metadata.participants.length
    ) {

        miembros = metadata.participants

    } else if (
        Array.isArray(participants) &&
        participants.length
    ) {

        miembros = participants
    }

    // Si no hay suficientes datos,
    // solicitar metadata directamente.

    if (miembros.length < 2) {

        try {

            const actualizada =
                await conTimeout(

                    conn.groupMetadata(chatId),

                    8000
                )

            if (actualizada) {

                metadata = actualizada

                if (
                    Array.isArray(
                        actualizada.participants
                    ) &&
                    actualizada.participants.length
                ) {

                    miembros =
                        actualizada.participants
                }
            }

        } catch (error) {

            debug(
                'No se pudo actualizar la metadata'
            )
        }
    }

    return {
        metadata,
        miembros
    }
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        participants,
        groupMetadata,
        usedPrefix
    } = {}
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !m.isGroup) return

    if (
        !String(m.chat || '').endsWith('@g.us')
    ) {

        return
    }

    const prefijo = usedPrefix || '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // No consultar participantes ni fotografías.
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    // ========================================================
    // 🛡️ CONTROL DE EJECUCIONES
    // ========================================================

    if (procesando.has(m.chat)) {

        return
    }

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return
    }

    const idMensaje = m.key?.id ? `${m.chat}:${m.key.id}` : null
    if (idMensaje && vistos.has(idMensaje)) return
    if (idMensaje) vistos.set(idMensaje, true)
    procesando.add(m.chat)

    let etapa = 'inicio'

    try {

        // ====================================================
        // 👥 OBTENER GRUPO
        // ====================================================

        etapa = 'metadata'

        const datosGrupo = await obtenerGrupo(
            conn,
            m.chat,
            groupMetadata,
            participants
        )

        // Comprobar después de obtener la metadata.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        let metadata =
            datosGrupo.metadata

        let miembros =
            datosGrupo.miembros

        if (!miembros.length) {

            debug(
                'No se encontraron participantes'
            )

            return
        }

        // ====================================================
        // 👤 OBTENER PARTICIPANTES ELEGIBLES
        // ====================================================

        etapa = 'participantes'

        let lista = await obtenerParticipantes(
            conn,
            miembros
        )

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // Segundo intento con metadata actualizada.

        if (lista.length < 2) {

            try {

                const actualizada =
                    await conTimeout(

                        conn.groupMetadata(m.chat),

                        8000
                    )

                if (
                    actualizada &&
                    Array.isArray(
                        actualizada.participants
                    ) &&
                    actualizada.participants.length
                ) {

                    metadata = actualizada

                    miembros =
                        actualizada.participants

                    lista =
                        await obtenerParticipantes(
                            conn,
                            miembros
                        )
                }

            } catch (error) {

                debug(
                    'No se pudo actualizar la lista'
                )
            }
        }

        // Comprobar nuevamente los juegos.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🔧 DIAGNÓSTICO DE PARTICIPANTES
        // ====================================================

        if (lista.length < 2) {

            debug(
                `Recibidos: ${miembros.length} | ` +
                `Elegibles: ${lista.length} | ` +
                'Owners incluidos'
            )

            return
        }

        const grupo = String(
            metadata.subject || 'Grupo'
        ).slice(0, 80)

        // ====================================================
        // 📌 DETECTAR MENCIÓN O MENSAJE CITADO
        // ====================================================

        const mencionado =
            m.mentionedJid &&
            m.mentionedJid[0]

        const citado =
            m.quoted &&
            m.quoted.sender

        const objetivo =
            mencionado || citado

        let rival1

        let rival2

        etapa = 'seleccion'

        // ====================================================
        // ⚔️ DUELO DIRECTO
        // ====================================================

        if (objetivo) {

            const key = m.key || {}

            const autorIds =
                await obtenerIdentidades(conn, [
                    m.sender,
                    key.participant,
                    key.participantAlt
                ])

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

            rival1 = lista.find(

                p => coinciden(
                    p.ids,
                    autorIds
                )
            )

            rival2 = lista.find(

                p => coinciden(
                    p.ids,
                    objetivoIds
                )
            )

            // Todos pueden ser seleccionados.
            // Incluidos owners y administradores.

            if (!rival1) {

                debug(
                    'No se pudo identificar al autor'
                )

                return
            }

            if (!rival2) {

                debug(
                    'Objetivo no encontrado entre los participantes'
                )

                return
            }

            // Evitar enfrentarse consigo mismo.

            if (
                coinciden(
                    rival1.ids,
                    rival2.ids
                )
            ) {

                debug(
                    'No se permite un duelo consigo mismo'
                )

                return
            }

        } else {

            // =================================================
            // 🎲 DUELO ALEATORIO
            // =================================================

            // Todos los integrantes pueden salir.
            // Owners, administradores y autor incluidos.
            // Únicamente se excluye al bot.

            const disponibles = [...lista]

            const rivales =
                seleccionarRivales(disponibles)

            if (!rivales) {

                debug(
                    `Recibidos: ${miembros.length} | ` +
                    `Elegibles: ${disponibles.length}`
                )

                return
            }

            rival1 = rivales[0]

            rival2 = rivales[1]
        }

        // ====================================================
        // 🎮 COMPROBAR ANTES DE OBTENER LAS FOTOS
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🔔 MENCIONES REALES
        // ====================================================

        etapa = 'menciones'

        const jid1 =
            obtenerJidMencion(rival1)

        const jid2 =
            obtenerJidMencion(rival2)

        if (
            !jidValido(jid1) ||
            !jidValido(jid2) ||
            jid1 === jid2
        ) {

            debug(
                'Identidades de mención inválidas'
            )

            return
        }

        const mention1 =
            '@' + jid1.split('@')[0]

        const mention2 =
            '@' + jid2.split('@')[0]

        // ====================================================
        // 📸 OBTENER NOMBRES Y FOTOS
        // ====================================================

        etapa = 'fotos y nombres'

        const [
            nombre1,
            nombre2,
            foto1,
            foto2
        ] = await Promise.all([

            obtenerNombre(
                conn,
                rival1
            ),

            obtenerNombre(
                conn,
                rival2
            ),

            obtenerFoto(
                conn,
                rival1
            ),

            obtenerFoto(
                conn,
                rival2
            )
        ])

        // ====================================================
        // 🎮 COMPROBAR DESPUÉS DE OBTENER LAS FOTOS
        // Evitar generar imágenes si se desactivaron los juegos.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎲 PORCENTAJE Y TEMA ALEATORIO
        // ====================================================

        const porcentaje =
            randomInt(0, 101)

        const tema =
            TEMAS[randomInt(TEMAS.length)]

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        const nivel = obtenerNivel(porcentaje)
        etapa = 'canvas'

        let imagen

        try {

            imagen = crearImagen(
                nombre1,
                nombre2,
                foto1,
                foto2,
                porcentaje,
                grupo,
                tema,
                nivel
            )

        } catch (error) {

            // Reintentar utilizando iniciales.

            debug(
                'Reintentando imagen con iniciales'
            )

            imagen = crearImagen(
                nombre1,
                nombre2,
                null,
                null,
                porcentaje,
                grupo,
                tema,
                nivel
            )
        }

        if (
            !Buffer.isBuffer(imagen) ||
            !imagen.length
        ) {

            throw new Error(
                'Canvas devolvió una imagen vacía'
            )
        }

        // ====================================================
        // 🎮 ÚLTIMA COMPROBACIÓN DE JUEGOS
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 📤 ENVIAR IMAGEN CON DOBLE MENCIÓN
        // ====================================================

        etapa = 'envio'

        await conn.sendMessage(

            m.chat,

            {
                image: imagen,

                caption:
                    `⚔️ *DUELO ULTRA*

${mention1} VS ${mention2}

🔥 Rivalidad: *${porcentaje}%*
🏆 ${nivel.rango}
💬 ${nivel.frase}

> Simulación aleatoria • Solo diversión`,

                mentions: [
                    jid1,
                    jid2
                ]
            },

            {
                quoted: m
            }
        )

    } catch (error) {

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        debug(
            `${etapa}: ${error.message || error}`
        )

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(enemigo|enemigos|rival|rivales|duelo)$/i

handler.help = [
    'enemigo',
    'enemigos',
    'enemigo @usuario',
    'rival',
    'rival @usuario',
    'rivales',
    'duelo',
    'duelo @usuario'
]

handler.tags = [
    'fun',
    'juego'
]

handler.group = true

export default handler
