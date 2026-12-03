
/**
 * ============================================================
 * WHATSAPP-BOT — TEST DE BELLEZA ULTRA V2.2
 * Love Mention Edition
 * ============================================================
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Sin cooldown de juego.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin reacciones.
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

    if (GlobalFonts.registerFromPath(font, 'BellezaRoboto')) {
        FUENTE = 'BellezaRoboto'
    }

} catch (error) {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '2.2 ULTRA',
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    cooldownAviso: 15000
}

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

async function avisarDesactivados(m, conn, prefijo = '.') {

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
// 🎨 DISEÑOS PERSONALIZADOS
// ============================================================

const TEMAS = {

    lindo: {
        titulo: 'TEST DE LINDO',
        subtitulo: 'FACHERO EDITION',

        fondo1: '#050B18',
        fondo2: '#102B50',
        fondo3: '#080F24',

        principal: '#38BDF8',
        secundario: '#FFD166',

        colores: [
            '#2563EB',
            '#0EA5E9',
            '#38BDF8',
            '#67E8F9',
            '#FACC15',
            '#FFD166'
        ]
    },

    linda: {
        titulo: 'TEST DE LINDA',
        subtitulo: 'BEAUTY EDITION',

        fondo1: '#19091E',
        fondo2: '#48143D',
        fondo3: '#260D35',

        principal: '#FF4DA6',
        secundario: '#F5BFFF',

        colores: [
            '#FF1744',
            '#FF4081',
            '#FF69B4',
            '#E879F9',
            '#C084FC',
            '#F5BFFF'
        ]
    }
}

// ============================================================
// 💗 FRASES PERSONALIZADAS
// ============================================================

const FRASES = {

    lindo: [

        {
            min: 95,
            textos: [
                '¡Fachero legendario!',
                'Rompecorazones nivel celestial',
                'La facha tiene nombre y apellido'
            ]
        },

        {
            min: 80,
            textos: [
                'Fachero facherito',
                'Demasiado estilo para este grupo',
                'Rompecorazones profesional'
            ]
        },

        {
            min: 65,
            textos: [
                'La facha nunca se pierde',
                'Irresistible y con estilo propio',
                'Todo un galán certificado'
            ]
        },

        {
            min: 50,
            textos: [
                'La actitud hace la diferencia',
                'Fachero en pleno desarrollo',
                'Mucho encanto y personalidad'
            ]
        },

        {
            min: 35,
            textos: [
                'El estilo viene de fábrica',
                'La facha está despertando',
                'Un encanto muy particular'
            ]
        },

        {
            min: 20,
            textos: [
                'Modo fachero en entrenamiento',
                'La personalidad suma puntos',
                'La facha se está cargando'
            ]
        },

        {
            min: 5,
            textos: [
                'Facha en modo ahorro de energía',
                'El encanto sigue intacto',
                'Actualización de facha pendiente'
            ]
        },

        {
            min: 0,
            textos: [
                'El medidor necesita vacaciones',
                'La facha no se mide en números',
                'Error del universo, sobra estilo'
            ]
        }
    ],

    linda: [

        {
            min: 95,
            textos: [
                '¡Belleza nivel celestial!',
                'Una reina de otro planeta',
                'Demasiado brillo para el universo'
            ]
        },

        {
            min: 80,
            textos: [
                'Una diosa con encanto natural',
                'Tan linda que ilumina el chat',
                'Pura elegancia y belleza'
            ]
        },

        {
            min: 65,
            textos: [
                'Hermosa y con estilo propio',
                'Una sonrisa que ilumina todo',
                'Brillando como una estrella'
            ]
        },

        {
            min: 50,
            textos: [
                'Mucho encanto y personalidad',
                'Una belleza muy especial',
                'Elegancia en cada detalle'
            ]
        },

        {
            min: 35,
            textos: [
                'El encanto nunca desaparece',
                'Una estrella que está despertando',
                'Brillando a su propia manera'
            ]
        },

        {
            min: 20,
            textos: [
                'La belleza está en los detalles',
                'Modo princesa en entrenamiento',
                'El brillo se está cargando'
            ]
        },

        {
            min: 5,
            textos: [
                'Belleza en modo ahorro de energía',
                'El encanto sigue intacto',
                'Actualización de brillo pendiente'
            ]
        },

        {
            min: 0,
            textos: [
                'El medidor no entiende de belleza',
                'La belleza no se mide en números',
                'Error del universo, sobra encanto'
            ]
        }
    ]
}

// ============================================================
// 💬 OBTENER FRASE
// ============================================================

function obtenerFrase(tipo, porcentaje) {

    const nivel = FRASES[tipo].find(
        item => porcentaje >= item.min
    )

    return nivel.textos[
        randomInt(nivel.textos.length)
    ]
}

// ============================================================
// 🏆 OBTENER CLASIFICACIÓN
// ============================================================

function obtenerRango(porcentaje) {

    if (porcentaje >= 95) return 'CELESTIAL'

    if (porcentaje >= 80) return 'LEGENDARIO'

    if (porcentaje >= 65) return 'PREMIUM'

    if (porcentaje >= 50) return 'ESPECIAL'

    if (porcentaje >= 35) return 'ENCANTADOR'

    if (porcentaje >= 20) return 'BRILLANTE'

    return 'ÚNICO'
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

    contenido = String(contenido)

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
// ❤️ DIBUJAR CORAZÓN VECTORIAL
// ============================================================

function corazon(
    ctx,
    x,
    y,
    size,
    color,
    opacidad = 1
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        size / 100,
        size / 100
    )

    ctx.globalAlpha = opacidad

    ctx.beginPath()

    ctx.moveTo(0, 35)

    ctx.bezierCurveTo(
        -110, -35,
        -40, -85,
        0, -35
    )

    ctx.bezierCurveTo(
        40, -85,
        110, -35,
        0, 35
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()

    ctx.restore()
}

// ============================================================
// ✨ DIBUJAR ESTRELLAS
// ============================================================

function estrella(
    ctx,
    x,
    y,
    radio,
    color
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    for (let i = 0; i < 8; i++) {

        const angulo =
            i * Math.PI / 4 - Math.PI / 2

        const r =
            i % 2 === 0
                ? radio
                : radio * 0.25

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
// 👑 DIBUJAR CORONA
// ============================================================

function corona(
    ctx,
    x,
    y,
    escala,
    tema
) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(escala, escala)

    ctx.shadowColor = tema.secundario
    ctx.shadowBlur = 30

    const gradiente =
        ctx.createLinearGradient(
            -100, -70,
            100, 70
        )

    gradiente.addColorStop(
        0,
        tema.principal
    )

    gradiente.addColorStop(
        0.5,
        tema.secundario
    )

    gradiente.addColorStop(
        1,
        tema.principal
    )

    ctx.beginPath()

    ctx.moveTo(-95, -45)
    ctx.lineTo(-45, -5)
    ctx.lineTo(0, -90)
    ctx.lineTo(45, -5)
    ctx.lineTo(95, -45)
    ctx.lineTo(70, 60)
    ctx.lineTo(-70, 60)

    ctx.closePath()

    ctx.fillStyle = gradiente

    ctx.fill()

    ctx.shadowBlur = 0

    // Joyas de la corona.

    for (const px of [-45, 0, 45]) {

        ctx.beginPath()

        ctx.arc(
            px, 35, 9,
            0, Math.PI * 2
        )

        ctx.fillStyle = '#FFFFFF'

        ctx.fill()
    }

    ctx.restore()
}

// ============================================================
// 🎨 FONDO PERSONALIZADO
// ============================================================

function dibujarFondo(ctx, W, H, tema) {

    const fondo =
        ctx.createLinearGradient(
            0, 0, W, H
        )

    fondo.addColorStop(0, tema.fondo1)
    fondo.addColorStop(0.5, tema.fondo2)
    fondo.addColorStop(1, tema.fondo3)

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // Resplandor central.

    const brillo =
        ctx.createRadialGradient(
            500, 500, 0,
            500, 500, 650
        )

    brillo.addColorStop(
        0,
        tema.principal + '35'
    )

    brillo.addColorStop(
        1,
        tema.principal + '00'
    )

    ctx.fillStyle = brillo

    ctx.fillRect(0, 0, W, H)

    // Partículas de colores.

    for (let i = 0; i < 150; i++) {

        ctx.globalAlpha =
            randomInt(10, 50) / 100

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

    // Corazones decorativos.

    for (let i = 0; i < 25; i++) {

        corazon(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(15, 55),
            tema.principal,
            0.12
        )
    }

    // Destellos.

    for (let i = 0; i < 18; i++) {

        estrella(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(4, 15),
            tema.secundario + '65'
        )
    }
}

// ============================================================
// 🎨 GENERAR IMAGEN PREMIUM
// ============================================================

function crearImagen(
    nombre,
    porcentaje,
    tipo
) {

    const tema = TEMAS[tipo]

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
    // DEGRADADO PRINCIPAL
    // ========================================================

    const gradiente =
        ctx.createLinearGradient(
            0, 0, W, H
        )

    tema.colores.forEach((color, i) => {

        gradiente.addColorStop(
            i / (tema.colores.length - 1),
            color
        )
    })

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        45
    )

    ctx.strokeStyle = gradiente
    ctx.lineWidth = 5
    ctx.stroke()

    // ========================================================
    // 👑 CORONA PRINCIPAL
    // ========================================================

    corona(
        ctx,
        500,
        125,
        0.9,
        tema
    )

    // Corazones laterales.

    corazon(
        ctx,
        345, 130, 45,
        tema.principal,
        0.8
    )

    corazon(
        ctx,
        655, 130, 45,
        tema.principal,
        0.8
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        tema.titulo,
        500, 235, 65,
        '#FFFFFF'
    )

    texto(
        ctx,
        tema.subtitulo,
        500, 290, 28,
        tema.secundario
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    rectangulo(
        ctx,
        100, 325,
        800, 65,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 357, 40,
        '#FFFFFF',
        740
    )

    // ========================================================
    // MEDIDOR CIRCULAR
    // ========================================================

    const cx = 500
    const cy = 585
    const radio = 150

    // Círculo decorativo exterior.

    ctx.beginPath()

    ctx.arc(
        cx, cy,
        radio + 25,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle =
        tema.principal + '35'

    ctx.lineWidth = 2

    ctx.stroke()

    // Fondo del medidor.

    ctx.beginPath()

    ctx.arc(
        cx, cy,
        radio,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = '#FFFFFF18'

    ctx.lineWidth = 25

    ctx.stroke()

    // ========================================================
    // PROGRESO LUMINOSO
    // ========================================================

    if (porcentaje > 0) {

        ctx.beginPath()

        ctx.arc(
            cx,
            cy,
            radio,
            -Math.PI / 2,
            -Math.PI / 2 +
                Math.PI * 2 * porcentaje / 100
        )

        ctx.strokeStyle = gradiente
        ctx.lineWidth = 25
        ctx.lineCap = 'round'

        ctx.shadowColor = tema.principal
        ctx.shadowBlur = 35

        ctx.stroke()

        ctx.shadowBlur = 0
        ctx.lineCap = 'butt'
    }

    // ========================================================
    // PORCENTAJE CENTRAL
    // ========================================================

    texto(
        ctx,
        `${porcentaje}%`,
        cx, cy - 10, 105,
        '#FFFFFF'
    )

    texto(
        ctx,
        'NIVEL DE BELLEZA',
        cx, cy + 65, 24,
        tema.secundario
    )

    // ========================================================
    // ❤️ BARRA DE CORAZONES
    // ========================================================

    const total = 15

    const llenos = Math.round(
        porcentaje / 100 * total
    )

    for (let i = 0; i < total; i++) {

        const x = 108 + i * 56

        const color = i < llenos

            ? tema.colores[
                Math.floor(
                    i * tema.colores.length / total
                )
            ]

            : '#FFFFFF20'

        corazon(
            ctx,
            x,
            800,
            45,
            color
        )
    }

    // ========================================================
    // 🏆 CLASIFICACIÓN
    // ========================================================

    rectangulo(
        ctx,
        230, 845,
        540, 55,
        25
    )

    ctx.fillStyle =
        tema.principal + '25'

    ctx.fill()

    ctx.strokeStyle =
        tema.principal + '90'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        obtenerRango(porcentaje),
        500, 872, 28,
        tema.secundario,
        500
    )

    // ========================================================
    // FRASE PERSONALIZADA
    // ========================================================

    rectangulo(
        ctx,
        65, 925,
        870, 75,
        20
    )

    ctx.fillStyle = '#FFFFFF12'

    ctx.fill()

    ctx.strokeStyle =
        tema.principal + '50'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        obtenerFrase(tipo, porcentaje),
        500, 962, 34,
        '#FFFFFF',
        820
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • LOVE EDITION',
        500, 1030, 23,
        tema.secundario
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 1057, 17,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 👤 NORMALIZAR JID — PN Y LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    const jid = String(valor)

        .trim()

        .replace(/:\d+@/, '@')

        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)) {

        return ''
    }

    return jid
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

        // ====================================================
        // DECODIFICAR IDENTIDAD
        // ====================================================

        if (typeof conn.decodeJid === 'function') {

            try {

                const decoded =
                    await conn.decodeJid(who)

                if (normalizarJid(decoded)) {

                    who = decoded
                }

            } catch (error) {}
        }

        // ====================================================
        // 🔧 NORMALIZAR JID — PN Y LID
        // ====================================================

        who = normalizarJid(who)

        if (!who) return

        // ====================================================
        // 👤 OBTENER NOMBRE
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
        // 🎨 SELECCIONAR DISEÑO
        // ====================================================

        const tipo = /^linda$/i.test(command)

            ? 'linda'

            : 'lindo'

        // ====================================================
        // 🎲 PORCENTAJE ALEATORIO ENTRE 0 Y 100
        // ====================================================

        const porcentaje = randomInt(0, 101)

        // ====================================================
        // 🎨 GENERAR IMAGEN PERSONALIZADA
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
            tipo === 'linda'
                ? '💗'
                : '😎'

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN EN UN ÚNICO MENSAJE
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

handler.command = /^(lindo|linda)$/i

handler.help = [
    'lindo',
    'linda',
    'lindo @usuario',
    'linda @usuario'
]

handler.tags = ['fun', 'juego']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
