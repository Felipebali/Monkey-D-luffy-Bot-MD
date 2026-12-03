
/**
 * ============================================================
 * WHATSAPP-BOT — CORNUDAJE ULTRA V2.2
 * Broken Heart Edition
 * ============================================================
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Sin cooldown de juego.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 * ============================================================
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const procesando = new Set()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'CornudoRoboto')) {
        FUENTE = 'CornudoRoboto'
    }

} catch (error) {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    cooldownAviso: 15000
}

// ============================================================
// 🎨 TEMAS PERSONALIZADOS
// ============================================================

const TEMAS = {

    cornudo: {
        titulo: 'CORNUDO ULTRA',
        subtitulo: 'BROKEN HEART EDITION',
        principal: '#FF4545',
        secundario: '#FFD166',
        fondo: '#48151B',
        oscuro: '#14090B',

        colores: [
            '#991B1B',
            '#DC2626',
            '#FF4545',
            '#FB923C',
            '#FFD166'
        ]
    },

    cornuda: {
        titulo: 'CORNUDA ULTRA',
        subtitulo: 'PINK HEART EDITION',
        principal: '#F472B6',
        secundario: '#D8B4FE',
        fondo: '#43163F',
        oscuro: '#170B20',

        colores: [
            '#9333EA',
            '#C026D3',
            '#EC4899',
            '#F472B6',
            '#D8B4FE'
        ]
    }
}

// ============================================================
// 💔 CLASIFICACIONES Y FRASES
// ============================================================

const NIVELES = [

    {
        min: 95,
        rango: 'DRAMA LEGENDARIO',

        frases: [
            '¡Cupido acaba de presentar su renuncia!',
            'Netflix quiere comprar los derechos del drama.',
            '¡Se desbloqueó el final secreto de la novela!',
            'Cupido perdió la conexión con el servidor.'
        ]
    },

    {
        min: 80,
        rango: 'DRAMA SUPREMO',

        frases: [
            '¡Tenemos material para cinco temporadas!',
            'Cupido necesita vacaciones urgentes.',
            'El corazón activó el modo avión.',
            'La novela acaba de ponerse interesante.'
        ]
    },

    {
        min: 65,
        rango: 'MODO TELENOVELA',

        frases: [
            'Falta la música dramática de fondo.',
            'Cupido está improvisando el guion.',
            '¡Continuará en el próximo capítulo!',
            'El drama viene con publicidad incluida.'
        ]
    },

    {
        min: 50,
        rango: 'MISTERIO ROMÁNTICO',

        frases: [
            'Cupido sigue haciendo sus cálculos.',
            'Mitad romanticismo, mitad misterio.',
            'El corazón está recalculando la ruta.',
            'Se viene un giro inesperado en la novela.'
        ]
    },

    {
        min: 35,
        rango: 'DRAMA MODERADO',

        frases: [
            'Cupido todavía tiene todo bajo control.',
            'El guion necesita algunos ajustes.',
            'El corazón está instalando actualizaciones.',
            'La novela está en pausa comercial.'
        ]
    },

    {
        min: 20,
        rango: 'MODO TRANQUILO',

        frases: [
            'Cupido se fue a tomar unos mates.',
            'Hoy no hay presupuesto para el drama.',
            'El corazón funciona con normalidad.',
            'La novela fue suspendida por tranquilidad.'
        ]
    },

    {
        min: 5,
        rango: 'ESCUDO ROMÁNTICO',

        frases: [
            '¡Modo protección premium activado!',
            'Cupido desbloqueó el escudo legendario.',
            'El drama no tiene acceso al servidor.',
            'Corazón blindado, edición especial.'
        ]
    },

    {
        min: 0,
        rango: 'ANTIDRAMA LEGENDARIO',

        frases: [
            'Error 404: drama no encontrado.',
            '¡Cupido completó todas las misiones!',
            'El drama quedó fuera de servicio.',
            'Modo tranquilidad absoluta desbloqueado.'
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
// Igual que CAPITAL WORLD.
// Un aviso cada 15 segundos por grupo.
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

    // Evitar spam.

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
// 💔 CORAZÓN ROTO VECTORIAL
// ============================================================

function corazonRoto(
    ctx,
    x,
    y,
    size,
    tema,
    brillo = true
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    const color = ctx.createLinearGradient(
        -60, -60,
        60, 60
    )

    color.addColorStop(
        0,
        tema.secundario
    )

    color.addColorStop(
        1,
        tema.principal
    )

    ctx.fillStyle = color

    if (brillo) {

        ctx.shadowColor = tema.principal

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

function dibujarParticulas(ctx, W, H, tema) {

    for (let i = 0; i < 150; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            tema.colores[
                randomInt(tema.colores.length)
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

    // Corazones rotos de fondo.

    for (let i = 0; i < 18; i++) {

        ctx.globalAlpha = 0.07

        corazonRoto(
            ctx,
            randomInt(50, W - 50),
            randomInt(50, H - 50),
            randomInt(20, 65),
            tema,
            false
        )
    }

    ctx.globalAlpha = 1
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(nombre, porcentaje, command) {

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const tema =
        TEMAS[command] || TEMAS.cornudo

    const nivel = obtenerNivel(porcentaje)

    // ========================================================
    // FONDO DINÁMICO
    // ========================================================

    const fondo = ctx.createRadialGradient(
        500, 430, 0,
        500, 430, 850
    )

    fondo.addColorStop(0, tema.fondo)

    fondo.addColorStop(0.5, tema.oscuro)

    fondo.addColorStop(1, '#090909')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    dibujarParticulas(
        ctx,
        W,
        H,
        tema
    )

    // ========================================================
    // MARCO PREMIUM
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = tema.principal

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
        130,
        tema
    )

    texto(
        ctx,
        tema.titulo,
        500, 225,
        65,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 280,
        25,
        tema.secundario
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

    ctx.fillStyle = tema.oscuro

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
            tema.principal
        )

        progreso.addColorStop(
            1,
            tema.secundario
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

        ctx.shadowColor = tema.principal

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
        'NIVEL DE DRAMA',
        500, 630,
        25,
        tema.secundario,
        280
    )

    // ========================================================
    // BARRA SEGMENTADA
    // ========================================================

    const total = 20

    const llenos = Math.round(
        porcentaje / 100 * total
    )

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
                ? tema.colores[Math.floor(i / 4)]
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
        tema.secundario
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
        'WHATSAPP-BOT • BROKEN HEART',
        500, 1020,
        21,
        tema.secundario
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
    { conn, command, usedPrefix }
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
    // 🎮 JUEGOS DESACTIVADOS — NUEVO AVISO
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

        // Evitar mostrar números o identidades LID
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
        // Evitar generar imágenes si se desactivaron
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
        // 🎲 PORCENTAJE ALEATORIO
        // ====================================================

        const porcentaje = randomInt(0, 101)

        const tipo = String(command).toLowerCase()

        // ====================================================
        // 🎨 GENERAR TARJETA PERSONALIZADA
        // ====================================================

        const imagen = crearImagen(
            nombre,
            porcentaje,
            tipo
        )

        // ====================================================
        // 🔔 MENCIÓN REAL — IGUAL QUE .FIEL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        const emoji =
            tipo === 'cornuda'
                ? '💗'
                : '💔'

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN
        // Todo en un único mensaje.
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `${emoji} ${mention}`,

                mentions: [who]
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        // Silencio total ante errores.
        // Sin registros ni mensajes adicionales.

    } finally {

        procesando.delete(m.sender)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(cornudo|cornuda)$/i

handler.help = [
    'cornudo',
    'cornuda',
    'cornudo @usuario',
    'cornuda @usuario'
]

handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
