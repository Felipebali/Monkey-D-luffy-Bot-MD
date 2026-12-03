
/**
 * ============================================================
 * WHATSAPP-BOT — INFIEL ULTRA V2.2
 * Dark Love Edition
 * ============================================================
 *
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Sin cooldown de juego.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 * Un único mensaje por resultado.
 *
 * ============================================================
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const procesando = new Set()
const avisos = new Map()

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    cooldownAviso: 15000
}

const COLORES = {
    principal: '#FF1744',
    secundario: '#C026D3',
    acento: '#FDA4AF',
    fondo: '#481026',
    oscuro: '#140910',

    particulas: [
        '#FF1744',
        '#F43F5E',
        '#EC4899',
        '#C026D3',
        '#FDA4AF'
    ]
}

// ============================================================
// 🔤 FUENTE
// ============================================================

let FUENTE = 'sans-serif'

try {

    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'InfielRoboto')) {

        FUENTE = 'InfielRoboto'
    }

} catch (error) {}

// ============================================================
// 💔 CLASIFICACIONES Y FRASES
// ============================================================

const NIVELES = [

    {
        min: 95,
        rango: 'TENTACIÓN LEGENDARIA',

        frases: [
            '¡Cupido acaba de desinstalar WhatsApp!',
            'Netflix quiere los derechos de esta novela.',
            '¡El drama desbloqueó su nivel máximo!',
            'Cupido presentó su renuncia definitiva.',
            '¡Se desbloqueó el final secreto de la novela!'
        ]
    },

    {
        min: 80,
        rango: 'TENTACIÓN SUPREMA',

        frases: [
            '¡Cupido necesita refuerzos!',
            'Tenemos material para cinco temporadas.',
            'El corazón activó el modo incógnito.',
            'Cupido perdió el manual de instrucciones.',
            '¡Que alguien llame al director de la novela!'
        ]
    },

    {
        min: 65,
        rango: 'MODO TELENOVELA',

        frases: [
            'Falta la música dramática de fondo.',
            'Cupido está improvisando el guion.',
            'El corazón necesita una actualización.',
            '¡Continuará en el próximo capítulo!',
            'La novela viene con escenas eliminadas.'
        ]
    },

    {
        min: 50,
        rango: 'CORAZÓN MISTERIOSO',

        frases: [
            'Cupido todavía está haciendo los cálculos.',
            'Mitad romance, mitad misterio.',
            'El corazón está recalculando la ruta.',
            'La historia necesita otro capítulo.',
            'Cupido tiene demasiadas pestañas abiertas.'
        ]
    },

    {
        min: 35,
        rango: 'TENTACIÓN MODERADA',

        frases: [
            'El corazón sigue en mantenimiento.',
            'Cupido mantiene la situación bajo control.',
            'La novela está en pausa comercial.',
            'El romanticismo necesita un reinicio.',
            'Todavía queda batería para el amor.'
        ]
    },

    {
        min: 20,
        rango: 'CORAZÓN TRANQUILO',

        frases: [
            'Cupido se fue a tomar unos mates.',
            'Hoy no hay presupuesto para el drama.',
            'El corazón funciona con normalidad.',
            'Modo tranquilidad activado.',
            'La novela fue suspendida por falta de drama.'
        ]
    },

    {
        min: 5,
        rango: 'ESCUDO DE FIDELIDAD',

        frases: [
            '¡Protección romántica premium activada!',
            'Cupido desbloqueó el escudo legendario.',
            'Corazón blindado, edición especial.',
            'El drama no tiene acceso al servidor.',
            'Sistema romántico funcionando al máximo.'
        ]
    },

    {
        min: 0,
        rango: 'FIDELIDAD LEGENDARIA',

        frases: [
            'Error 404: tentación no encontrada.',
            '¡Cupido completó todas las misiones!',
            'Modo corazón de acero desbloqueado.',
            'El drama quedó fuera de servicio.',
            '¡Cupido te entrega su medalla de oro!'
        ]
    }
]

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
// Igual que Capital World.
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(m, conn, prefijo) {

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
// 🏅 OBTENER NIVEL
// ============================================================

function obtenerNivel(porcentaje) {

    const nivel = NIVELES.find(
        item => porcentaje >= item.min
    )

    return {
        rango: nivel.rango,

        frase: nivel.frases[
            randomInt(nivel.frases.length)
        ]
    }
}

// ============================================================
// 🔲 RECTÁNGULOS REDONDEADOS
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

    contenido = String(contenido || '')

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 16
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
// 💔 CORAZÓN ROTO VECTORIAL
// ============================================================

function corazonRoto(
    ctx,
    x,
    y,
    size,
    brillo = true
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    const gradiente = ctx.createLinearGradient(
        -60, -60,
        60, 60
    )

    gradiente.addColorStop(
        0,
        COLORES.principal
    )

    gradiente.addColorStop(
        1,
        COLORES.secundario
    )

    ctx.fillStyle = gradiente

    if (brillo) {

        ctx.shadowColor = COLORES.principal

        ctx.shadowBlur = 30
    }

    // Mitad izquierda.

    ctx.beginPath()

    ctx.moveTo(-5, 45)

    ctx.bezierCurveTo(
        -100, -10,
        -55, -85,
        -5, -30
    )

    ctx.lineTo(-18, -5)
    ctx.lineTo(-2, 10)
    ctx.lineTo(-15, 25)

    ctx.closePath()

    ctx.fill()

    // Mitad derecha.

    ctx.beginPath()

    ctx.moveTo(7, 45)

    ctx.bezierCurveTo(
        100, -10,
        55, -85,
        7, -30
    )

    ctx.lineTo(-6, -5)
    ctx.lineTo(10, 10)
    ctx.lineTo(-3, 25)

    ctx.closePath()

    ctx.fill()

    ctx.restore()
}

// ============================================================
// ✨ PARTÍCULAS DECORATIVAS
// ============================================================

function dibujarParticulas(ctx, W, H) {

    for (let i = 0; i < 150; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            COLORES.particulas[
                randomInt(COLORES.particulas.length)
            ]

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

    // Corazones decorativos de fondo.

    for (let i = 0; i < 20; i++) {

        ctx.globalAlpha = 0.07

        corazonRoto(
            ctx,
            randomInt(50, W - 50),
            randomInt(50, H - 50),
            randomInt(20, 65),
            false
        )
    }

    ctx.globalAlpha = 1
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje) {

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const nivel = obtenerNivel(porcentaje)

    // ========================================================
    // FONDO DARK LOVE
    // ========================================================

    const fondo = ctx.createRadialGradient(
        500, 430, 0,
        500, 430, 850
    )

    fondo.addColorStop(
        0,
        COLORES.fondo
    )

    fondo.addColorStop(
        0.5,
        COLORES.oscuro
    )

    fondo.addColorStop(
        1,
        '#090609'
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0,
        W, H
    )

    dibujarParticulas(ctx, W, H)

    // ========================================================
    // MARCO PREMIUM
    // ========================================================

    const marco = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    marco.addColorStop(
        0,
        COLORES.principal
    )

    marco.addColorStop(
        1,
        COLORES.secundario
    )

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = marco

    ctx.lineWidth = 4

    ctx.stroke()

    rectangulo(
        ctx,
        37, 37,
        W - 74,
        H - 74,
        30
    )

    ctx.strokeStyle = '#FFFFFF15'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    corazonRoto(
        ctx,
        500, 120,
        130
    )

    texto(
        ctx,
        'INFIEL ULTRA',
        500, 225,
        70,
        '#FFFFFF'
    )

    texto(
        ctx,
        'DARK LOVE EDITION',
        500, 280,
        25,
        COLORES.acento
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 345,
        38,
        '#FFFFFF',
        850
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500

    const cy = 565

    const radio = 155

    // Anillos exteriores.

    for (let i = 0; i < 3; i++) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio + 22 + i * 12,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle = '#FFFFFF15'

        ctx.lineWidth = 2

        ctx.stroke()
    }

    // Fondo del medidor.

    ctx.beginPath()

    ctx.arc(
        cx,
        cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = COLORES.oscuro

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF18'

    ctx.lineWidth = 24

    ctx.stroke()

    // ========================================================
    // PROGRESO LUMINOSO
    // ========================================================

    if (porcentaje > 0) {

        const progreso = ctx.createLinearGradient(
            340, 400,
            660, 730
        )

        progreso.addColorStop(
            0,
            COLORES.principal
        )

        progreso.addColorStop(
            1,
            COLORES.secundario
        )

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio,
            -Math.PI / 2,
            -Math.PI / 2 +
                Math.PI * 2 * porcentaje / 100
        )

        ctx.strokeStyle = progreso

        ctx.lineWidth = 24

        ctx.lineCap = 'round'

        ctx.shadowColor = COLORES.principal

        ctx.shadowBlur = 30

        ctx.stroke()

        ctx.shadowBlur = 0

        ctx.lineCap = 'butt'
    }

    // ========================================================
    // PORCENTAJE PRINCIPAL
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        500, 550,
        105,
        '#FFFFFF',
        280
    )

    texto(
        ctx,
        'NIVEL DE TENTACIÓN',
        500, 630,
        23,
        COLORES.acento,
        280
    )

    // ========================================================
    // BARRA SEGMENTADA
    // ========================================================

    const total = 20

    const llenos = Math.round(
        porcentaje / 100 * total
    )

    const coloresBarra = [
        '#FF1744',
        '#F43F5E',
        '#EC4899',
        '#D946EF',
        '#C026D3'
    ]

    for (let i = 0; i < total; i++) {

        rectangulo(
            ctx,
            100 + i * 40,
            790,
            32,
            28,
            6
        )

        ctx.fillStyle =
            i < llenos
                ? coloresBarra[Math.floor(i / 4)]
                : '#FFFFFF18'

        ctx.fill()
    }

    // ========================================================
    // CLASIFICACIÓN
    // ========================================================

    texto(
        ctx,
        nivel.rango,
        500, 875,
        36,
        COLORES.acento
    )

    // ========================================================
    // FRASE ALEATORIA
    // ========================================================

    rectangulo(
        ctx,
        65, 920,
        870, 65,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    ctx.strokeStyle = '#FFFFFF20'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        nivel.frase,
        500, 952,
        28,
        '#FFFFFF',
        820
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • DARK LOVE',
        500, 1020,
        21,
        COLORES.acento
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 1048,
        17,
        '#94A3B8'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    { conn, usedPrefix }
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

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

    // ========================================================
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (procesando.has(m.sender)) return

    if (procesando.size >= CONFIG.maxConcurrent) {

        return
    }

    procesando.add(m.sender)

    try {

        // ====================================================
        // 👤 OBTENER PARTICIPANTE
        // Prioridad: citado > mencionado > autor.
        // ====================================================

        let who =
            (m.quoted && m.quoted.sender) ||
            (m.mentionedJid && m.mentionedJid[0]) ||
            m.sender

        if (!who) return

        // Decodificar identidad.

        if (typeof conn.decodeJid === 'function') {

            who =
                await conn.decodeJid(who) || who
        }

        // ====================================================
        // 🔧 NORMALIZAR JID — PN Y LID
        // ====================================================

        who = String(who)
            .trim()
            .replace(/:\d+@/, '@')
            .replace(/@c\.us$/, '@s.whatsapp.net')

        if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(who)) {

            return
        }

        // ====================================================
        // 👤 OBTENER NOMBRE DEL PARTICIPANTE
        // ====================================================

        let nombre = 'Participante'

        try {

            if (typeof conn.getName === 'function') {

                const resultado =
                    await conn.getName(who)

                if (resultado) {

                    nombre = String(resultado)
                }
            }

        } catch (error) {}

        nombre = nombre
            .replace(/[\r\n\t]/g, ' ')
            .trim()
            .slice(0, 40)

        // Evitar mostrar números o identificadores LID
        // dentro de la imagen.

        if (
            !nombre ||
            /^\+?[\d\s-]+$/.test(nombre) ||
            nombre.includes('@lid') ||
            nombre.includes('@s.whatsapp.net')
        ) {

            nombre = 'Participante'
        }

        // ====================================================
        // 🎮 COMPROBAR NUEVAMENTE LOS JUEGOS
        // Evitar generar imágenes si fueron desactivados
        // mientras se obtenía el nombre.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎲 PORCENTAJE ALEATORIO ENTRE 0 Y 100
        // ====================================================

        const porcentaje = randomInt(0, 101)

        // ====================================================
        // 🎨 GENERAR IMAGEN PERSONALIZADA
        // ====================================================

        const imagen = crearImagen(
            nombre,
            porcentaje
        )

        // ====================================================
        // 🔔 MENCIÓN REAL — IGUAL QUE .FIEL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN EN UN ÚNICO MENSAJE
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `💔 ${mention}`,

                mentions: [who]
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'infiel',
    'infiel @usuario'
]

handler.tags = ['fun', 'juego']

handler.command = /^infiel$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
