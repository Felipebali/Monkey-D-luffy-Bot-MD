/**
 * WHATSAPP-BOT — FORTUNA ULTRA V2
 * Golden Destiny Edition
 *
 * 90 fortunas diferentes
 * 40% rara
 * 40% normal
 * 20% mala
 * Imagen dinámica mediante Canvas
 * Historial persistente
 * Sin imágenes externas
 * Sin cooldown
 * Sin privados
 * Sin spam
 */

import fs from 'node:fs'
import path from 'node:path'

import {
    randomInt
} from 'node:crypto'

import {
    createRequire
} from 'node:module'

import {
    createCanvas,
    GlobalFonts
} from '@napi-rs/canvas'

const require = createRequire(import.meta.url)

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {

    width: 1000,

    height: 1100,

    maxConcurrent: 3

}

const DIR = path.resolve(
    process.cwd(),
    'database'
)

const FILE = path.join(
    DIR,
    'fortunas.json'
)

const procesando = new Set()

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
            'FortunaRoboto'
        )
    ) {

        FUENTE = 'FortunaRoboto'
    }

} catch (error) {}

// ============================================================
// FORTUNAS NORMALES — 30
// ============================================================

const normales = [

    'Algo bueno puede llegar cuando menos lo esperes.',

    'Hoy es un gran día para intentar algo nuevo.',

    'Las pequeñas sorpresas también alegran la vida.',

    'Escuchá tu intuición, pero no olvides pensar.',

    'Cada esfuerzo es un paso hacia tus objetivos.',

    'La suerte favorece a quienes se animan.',

    'Siempre hay motivos para esperar buenas noticias.',

    'La paciencia será tu mejor aliada.',

    'Un pequeño gesto puede alegrarle el día a alguien.',

    'Los cambios también traen oportunidades.',

    'Disfrutá las pequeñas cosas de la vida.',

    'No necesitás tener todo resuelto hoy.',

    'Una buena conversación puede cambiar tu día.',

    'Los grandes caminos comienzan con pequeños pasos.',

    'Date tiempo para disfrutar lo que conseguiste.',

    'Una sonrisa puede mejorar cualquier momento.',

    'Tu próximo intento puede ser mejor que el anterior.',

    'A veces descansar también es avanzar.',

    'La creatividad aparece donde menos la esperás.',

    'Hoy puede ser un buen día para aprender algo.',

    'Cada experiencia tiene algo para enseñarte.',

    'Un mate y una buena charla nunca vienen mal.',

    'No subestimes el valor de los pequeños logros.',

    'Una pausa puede ayudarte a encontrar nuevas ideas.',

    'Los mejores recuerdos suelen ser inesperados.',

    'Compartir una alegría puede multiplicarla.',

    'Tu ritmo también es válido.',

    'Siempre podés comenzar un nuevo capítulo.',

    'Una decisión pequeña puede abrir nuevos caminos.',

    'Disfrutá el presente sin apurar el futuro.'

]

// ============================================================
// FORTUNAS RARAS — 30
// ============================================================

const raras = [

    'Una oportunidad inesperada puede convertirse en una gran aventura.',

    'Tu próxima gran idea podría estar más cerca de lo que imaginás.',

    'Los sueños grandes comienzan con decisiones valientes.',

    'Hoy desbloqueaste una dosis legendaria de buena suerte imaginaria.',

    'La fortuna dorada acompaña a quienes se animan a crecer.',

    'Una puerta inesperada puede llevarte a nuevos horizontes.',

    'Tu creatividad podría sorprender hasta al universo.',

    'El éxito comienza cuando decidís intentarlo.',

    'Las grandes historias nacen de pequeños momentos.',

    'Tu esfuerzo merece una celebración legendaria.',

    'El universo del juego te otorgó una fortuna de oro.',

    'Una aventura extraordinaria comienza con curiosidad.',

    'Hoy recibiste el nivel premium de optimismo.',

    'Los obstáculos también pueden convertirse en oportunidades.',

    'La imaginación es una llave que abre infinitas puertas.',

    'Tu próxima meta merece toda tu dedicación.',

    'La galleta imperial reconoce tu espíritu aventurero.',

    'Un momento sencillo puede convertirse en un recuerdo inolvidable.',

    'Las mejores oportunidades también se construyen.',

    'Hoy la ruleta cósmica te entregó una fortuna especial.',

    'La constancia puede transformar lo difícil en posible.',

    'Un nuevo comienzo puede ser tu mejor aventura.',

    'La suerte dorada te invita a intentar algo diferente.',

    'Las ideas valientes merecen una oportunidad.',

    'Hoy el destino ficticio te regaló una corona de buena suerte.',

    'No hay mapa para todas las aventuras. Animate a explorar.',

    'Tu historia todavía tiene capítulos extraordinarios por escribir.',

    'La verdadera fortuna está en disfrutar el camino.',

    'Una pequeña chispa puede encender una gran idea.',

    'Fortuna legendaria desbloqueada. Celebrá este momento.'

]

// ============================================================
// FORTUNAS MALAS — 30
// Humor, sin predicciones negativas reales.
// ============================================================

const malas = [

    'Hoy hasta la galleta necesita vacaciones. JAJAJA.',

    'La suerte salió a comprar pan y todavía no volvió.',

    'El universo está en mantenimiento. Intentá mañana.',

    'Tu fortuna llegó sin saldo. Recargá con unos mates.',

    'La galleta recomienda una siesta urgente.',

    'Error 404: buena suerte no encontrada.',

    'El destino se quedó dormido y perdió el ómnibus.',

    'La suerte está usando Internet Explorer.',

    'Hoy tu fortuna funciona con batería al uno por ciento.',

    'La galleta se rompió antes de terminar el mensaje.',

    'El universo te dejó en visto. JAJAJA.',

    'Tu suerte pidió licencia por estrés laboral.',

    'La fortuna de hoy viene sin garantía.',

    'El destino está esperando cobrar el aguinaldo.',

    'La galleta recomienda apagar y volver a encender el día.',

    'Tu fortuna está cargando desde ayer.',

    'El universo olvidó pagar el internet.',

    'La suerte se tomó el último mate y desapareció.',

    'Hoy desbloqueaste el modo paciencia extrema.',

    'La galleta tenía un mensaje, pero se lo comió el bot.',

    'Tu fortuna viene en versión de prueba.',

    'El destino se fue de vacaciones sin avisar.',

    'La buena suerte está atrapada en el tránsito.',

    'El universo dice que hoy improvises.',

    'La fortuna llegó tarde porque perdió la alarma.',

    'Tu suerte necesita una actualización de software.',

    'La galleta recomienda no discutir con el despertador.',

    'El destino está ocupado mirando memes.',

    'Hoy la fortuna viene con publicidad incluida.',

    'La suerte está fuera de servicio. Probá con una sonrisa.'

]

// ============================================================
// TEMAS VISUALES
// ============================================================

const TEMAS = {

    rara: {

        titulo: 'FORTUNA RARA',

        subtitulo: 'GOLDEN DESTINY',

        probabilidad: '40%',

        principal: '#FFD700',

        secundario: '#FFB347',

        fondo: '#493008',

        oscuro: '#100C04',

        particulas: [
            '#FFD700',
            '#FFE9A3',
            '#FFFFFF',
            '#FFB347'
        ],

        lista: raras,

        clave: 'usadasRaras'

    },

    normal: {

        titulo: 'FORTUNA NORMAL',

        subtitulo: 'EMERALD DESTINY',

        probabilidad: '40%',

        principal: '#6EE7B7',

        secundario: '#34D399',

        fondo: '#164E3A',

        oscuro: '#071710',

        particulas: [
            '#6EE7B7',
            '#34D399',
            '#FFFFFF',
            '#A7F3D0'
        ],

        lista: normales,

        clave: 'usadas'

    },

    mala: {

        titulo: 'FORTUNA MALA',

        subtitulo: 'CHAOS DESTINY',

        probabilidad: '20%',

        principal: '#FB7185',

        secundario: '#EF4444',

        fondo: '#501827',

        oscuro: '#17090D',

        particulas: [
            '#FB7185',
            '#EF4444',
            '#FFFFFF',
            '#FDA4AF'
        ],

        lista: malas,

        clave: 'usadasMalas'

    }

}

// ============================================================
// BASE DE DATOS
// Compatible con el JSON anterior.
// ============================================================

function loadDB() {

    const inicial = {

        usadas: [],

        usadasRaras: [],

        usadasMalas: []

    }

    try {

        if (!fs.existsSync(FILE)) {

            return inicial
        }

        const data = JSON.parse(
            fs.readFileSync(FILE, 'utf8')
        )

        if (!data || typeof data !== 'object') {

            return inicial
        }

        for (const clave of Object.keys(inicial)) {

            if (Array.isArray(data[clave])) {

                inicial[clave] = data[clave].filter(
                    frase => typeof frase === 'string'
                )
            }
        }

        return inicial

    } catch (error) {

        return inicial
    }
}

// ============================================================
// GUARDADO ATÓMICO
// ============================================================

function saveDB(db) {

    const temporal = `${FILE}.tmp`

    try {

        fs.mkdirSync(DIR, {

            recursive: true

        })

        fs.writeFileSync(

            temporal,

            JSON.stringify(db, null, 2),

            {
                encoding: 'utf8',
                mode: 0o600
            }

        )

        fs.renameSync(
            temporal,
            FILE
        )

        return true

    } catch (error) {

        try {

            fs.rmSync(temporal, {
                force: true
            })

        } catch (error) {}

        return false
    }
}

// ============================================================
// ELEGIR RAREZA
// ============================================================

function obtenerRareza() {

    const numero = randomInt(100)

    if (numero < 40) {

        return TEMAS.rara
    }

    if (numero < 80) {

        return TEMAS.normal
    }

    return TEMAS.mala
}

// ============================================================
// ELEGIR FRASE SIN REPETIR
// ============================================================

function obtenerFrase(tema) {

    const db = loadDB()

    const lista = tema.lista

    const clave = tema.clave

    let usadas = db[clave].filter(
        frase => lista.includes(frase)
    )

    const anterior =
        usadas[usadas.length - 1]

    let disponibles = lista.filter(
        frase => !usadas.includes(frase)
    )

    if (!disponibles.length) {

        usadas = []

        disponibles = lista.filter(
            frase => frase !== anterior
        )

        if (!disponibles.length) {

            disponibles = [...lista]
        }
    }

    const frase = disponibles[
        randomInt(disponibles.length)
    ]

    usadas.push(frase)

    db[clave] = usadas

    saveDB(db)

    return frase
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
    ancho = 900
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    ctx.textAlign = 'center'

    ctx.textBaseline = 'middle'

    ctx.fillStyle = color

    ctx.fillText(
        contenido,
        x,
        y,
        ancho
    )
}

// ============================================================
// DIVIDIR FRASE EN LÍNEAS
// ============================================================

function dividirTexto(ctx, frase, maxWidth) {

    const palabras = frase.split(/\s+/)

    const lineas = []

    let linea = ''

    for (const palabra of palabras) {

        const prueba = linea
            ? `${linea} ${palabra}`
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

    return lineas
}

// ============================================================
// DIBUJAR ESTRELLA
// ============================================================

function estrella(ctx, x, y, radio, color) {

    ctx.beginPath()

    for (let i = 0; i < 8; i++) {

        const angulo =
            i * Math.PI / 4 - Math.PI / 2

        const r = i % 2 === 0
            ? radio
            : radio * 0.28

        const px = x + Math.cos(angulo) * r

        const py = y + Math.sin(angulo) * r

        if (i === 0) {

            ctx.moveTo(px, py)

        } else {

            ctx.lineTo(px, py)
        }
    }

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()
}

// ============================================================
// DIBUJAR GALLETA DE LA FORTUNA
// ============================================================

function dibujarGalleta(ctx, x, y, escala) {

    ctx.save()

    ctx.translate(x, y)

    ctx.scale(escala, escala)

    // Sombra inferior.

    ctx.beginPath()

    ctx.ellipse(
        0, 110,
        220, 35,
        0, 0,
        Math.PI * 2
    )

    ctx.fillStyle = '#00000055'

    ctx.fill()

    // Degradado dorado.

    const dorado = ctx.createLinearGradient(
        -180, -140,
        180, 140
    )

    dorado.addColorStop(0, '#FFF0BD')

    dorado.addColorStop(0.25, '#F7C66A')

    dorado.addColorStop(0.60, '#D99838')

    dorado.addColorStop(1, '#96501B')

    // Forma principal.

    ctx.beginPath()

    ctx.moveTo(-205, -65)

    ctx.bezierCurveTo(
        -170, -180,
        -50, -170,
        0, -90
    )

    ctx.bezierCurveTo(
        70, -175,
        180, -160,
        205, -65
    )

    ctx.bezierCurveTo(
        255, 35,
        165, 125,
        105, 115
    )

    ctx.bezierCurveTo(
        45, 110,
        20, 70,
        0, 35
    )

    ctx.bezierCurveTo(
        -20, 70,
        -45, 110,
        -105, 115
    )

    ctx.bezierCurveTo(
        -165, 125,
        -255, 35,
        -205, -65
    )

    ctx.closePath()

    ctx.shadowColor = '#00000088'

    ctx.shadowBlur = 30

    ctx.fillStyle = dorado

    ctx.fill()

    ctx.shadowBlur = 0

    ctx.strokeStyle = '#F6D28A'

    ctx.lineWidth = 5

    ctx.stroke()

    // Textura de la galleta.

    ctx.save()

    ctx.clip()

    for (let i = 0; i < 180; i++) {

        const px = randomInt(-220, 221)

        const py = randomInt(-160, 121)

        ctx.beginPath()

        ctx.arc(
            px,
            py,
            randomInt(1, 4),
            0,
            Math.PI * 2
        )

        ctx.fillStyle = i % 2 === 0
            ? '#FFFFFF22'
            : '#71380F22'

        ctx.fill()
    }

    ctx.restore()

    // Pliegue central.

    ctx.beginPath()

    ctx.moveTo(-200, -60)

    ctx.quadraticCurveTo(
        -70, -100,
        0, 35
    )

    ctx.quadraticCurveTo(
        70, -100,
        200, -60
    )

    ctx.strokeStyle = '#8A451B'

    ctx.lineWidth = 12

    ctx.lineCap = 'round'

    ctx.stroke()

    // Brillo superior.

    ctx.beginPath()

    ctx.moveTo(-180, -80)

    ctx.quadraticCurveTo(
        -120, -150,
        -45, -110
    )

    ctx.strokeStyle = '#FFF4CB88'

    ctx.lineWidth = 7

    ctx.stroke()

    // Papel de la fortuna.

    ctx.save()

    ctx.translate(0, 25)

    ctx.rotate(-0.19)

    const papel = ctx.createLinearGradient(
        0, -30,
        0, 40
    )

    papel.addColorStop(0, '#FFFDF4')

    papel.addColorStop(1, '#E8D5A9')

    rectangulo(
        ctx,
        -15, -28,
        255, 65,
        5
    )

    ctx.shadowColor = '#00000055'

    ctx.shadowBlur = 10

    ctx.fillStyle = papel

    ctx.fill()

    ctx.shadowBlur = 0

    texto(
        ctx,
        'FORTUNE',
        112, -6,
        19,
        '#9C7139',
        220
    )

    ctx.fillStyle = '#C1A574'

    ctx.fillRect(30, 12, 165, 3)

    ctx.fillRect(50, 21, 125, 3)

    ctx.restore()

    ctx.restore()
}

// ============================================================
// CREAR TARJETA PREMIUM
// ============================================================

function crearTarjeta(tema, frase) {

    const W = CONFIG.width

    const H = CONFIG.height

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    // ========================================================
    // FONDO DINÁMICO
    // ========================================================

    const fondo = ctx.createRadialGradient(
        W / 2, 350, 20,
        W / 2, 400, 750
    )

    fondo.addColorStop(0, tema.fondo)

    fondo.addColorStop(0.60, tema.oscuro)

    fondo.addColorStop(1, '#070707')

    ctx.fillStyle = fondo

    ctx.fillRect(0, 0, W, H)

    // ========================================================
    // PARTÍCULAS
    // ========================================================

    for (let i = 0; i < 150; i++) {

        const x = randomInt(20, W - 20)

        const y = randomInt(20, H - 20)

        const radio = randomInt(1, 5)

        const color = tema.particulas[
            randomInt(tema.particulas.length)
        ]

        ctx.globalAlpha =
            randomInt(10, 60) / 100

        ctx.beginPath()

        ctx.arc(
            x,
            y,
            radio,
            0,
            Math.PI * 2
        )

        ctx.fillStyle = color

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // Estrellas decorativas.

    for (let i = 0; i < 18; i++) {

        estrella(

            ctx,

            randomInt(65, W - 65),

            randomInt(150, 590),

            randomInt(5, 15),

            tema.principal + '88'

        )
    }

    // ========================================================
    // MARCO DOBLE
    // ========================================================

    rectangulo(
        ctx,
        22, 22,
        W - 44,
        H - 44,
        35
    )

    ctx.strokeStyle = tema.principal

    ctx.lineWidth = 3

    ctx.stroke()

    rectangulo(
        ctx,
        34, 34,
        W - 68,
        H - 68,
        28
    )

    ctx.strokeStyle =
        tema.principal + '44'

    ctx.lineWidth = 2

    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        tema.subtitulo + ' EDITION',
        500, 78,
        25,
        tema.principal
    )

    texto(
        ctx,
        'FORTUNA ULTRA',
        500, 137,
        64,
        '#FFFFFF'
    )

    // Separador.

    ctx.fillStyle =
        tema.principal + '55'

    ctx.fillRect(
        250, 184,
        500, 2
    )

    // ========================================================
    // RESPLANDOR DE LA GALLETA
    // ========================================================

    const luz = ctx.createRadialGradient(
        500, 365, 0,
        500, 365, 290
    )

    luz.addColorStop(
        0,
        tema.principal + '33'
    )

    luz.addColorStop(
        1,
        tema.principal + '00'
    )

    ctx.fillStyle = luz

    ctx.fillRect(
        150, 100,
        700, 550
    )

    // Galleta principal.

    dibujarGalleta(
        ctx,
        500,
        365,
        1.05
    )

    // ========================================================
    // RAREZA
    // ========================================================

    ctx.shadowColor = tema.principal

    ctx.shadowBlur = 20

    texto(
        ctx,
        tema.titulo,
        500, 585,
        53,
        tema.principal
    )

    ctx.shadowBlur = 0

    // ========================================================
    // PANEL DEL MENSAJE
    // ========================================================

    rectangulo(
        ctx,
        70, 640,
        860, 280,
        25
    )

    ctx.fillStyle = '#FFFFFF09'

    ctx.fill()

    ctx.strokeStyle =
        tema.principal + '55'

    ctx.lineWidth = 2

    ctx.stroke()

    texto(
        ctx,
        'MENSAJE DEL DESTINO',
        500, 680,
        25,
        tema.principal
    )

    // Adaptar tamaño de la frase.

    let fontSize = 40

    ctx.font =
        `bold ${fontSize}px ${FUENTE}`

    let lineas = dividirTexto(
        ctx,
        frase,
        750
    )

    while (
        lineas.length > 4 &&
        fontSize > 24
    ) {

        fontSize -= 2

        ctx.font =
            `bold ${fontSize}px ${FUENTE}`

        lineas = dividirTexto(
            ctx,
            frase,
            750
        )
    }

    const interlineado =
        fontSize * 1.35

    const inicioY =
        798 -
        ((lineas.length - 1) * interlineado) / 2

    lineas.forEach((linea, i) => {

        texto(

            ctx,

            linea,

            500,

            inicioY + i * interlineado,

            fontSize,

            '#FFFFFF',

            750

        )
    })

    // ========================================================
    // PROBABILIDAD
    // ========================================================

    texto(
        ctx,
        `PROBABILIDAD DE RAREZA: ${tema.probabilidad}`,
        500, 963,
        25,
        tema.principal
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • MINI-JUEGOS',
        500, 1020,
        24,
        '#FFFFFFAA'
    )

    texto(
        ctx,
        'Resultado aleatorio • Solo diversión',
        500, 1054,
        20,
        '#FFFFFF66'
    )

    return canvas.toBuffer(
        'image/png'
    )
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn }) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (
        !String(m.chat || '').endsWith('@g.us')
    ) {

        return
    }

    // Respetar configuración de juegos.

    const db = global.db

    if (
        !db ||
        !db.data ||
        !db.data.chats
    ) {

        return
    }

    const chat =
        db.data.chats[m.chat] || {}

    if (chat.games === false) return

    // Evitar solicitudes simultáneas del mismo usuario.

    const sender =
        m.sender || m.chat

    if (procesando.has(sender)) {

        return
    }

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return
    }

    procesando.add(sender)

    try {

        // Elegir categoría.

        const tema = obtenerRareza()

        // Obtener fortuna sin repetir.

        const frase = obtenerFrase(
            tema
        )

        // Generar tarjeta.

        const imagen = crearTarjeta(
            tema,
            frase
        )

        // Enviar una única imagen.

        await conn.sendMessage(

            m.chat,

            {
                image: imagen
            },

            {
                quoted: m
            }
        )

    } catch (error) {

        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(sender)
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = [

    'fortuna',

    'galleta',

    'galletafortuna'

]

handler.tags = [

    'fun',

    'juego'

]

handler.command =
    /^(fortuna|galleta|galletafortuna|fortunacookie)$/i

handler.group = true

handler.register = false

handler.limit = false

handler.admin = false

handler.botAdmin = false

export default handler
