
/**
 * ============================================================
 * WHATSAPP-BOT — CONSEJO ULTRA V2.1
 * Wisdom Edition
 * ============================================================
 * 100 consejos personalizados.
 * 10 categorías diferentes.
 * Imagen premium con mención real.
 * Compatible con PN y LID.
 * Historial independiente por grupo.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown de juego.
 * Sin reacciones.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 * ============================================================
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '2.1 ULTRA',
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    maxGrupos: 1000,
    cooldownAviso: 15000
}

const procesando = new Set()
const historial = new Map()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'ConsejoRoboto')) {
        FUENTE = 'ConsejoRoboto'
    }
} catch {}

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

💡 Usá *${prefijo || '.'}juegos* para activarlos.`
            },
            {
                quoted: m
            }
        )

    } catch {}
}

// ============================================================
// 📚 CATEGORÍAS Y CONSEJOS
// ============================================================

const CATEGORIAS = {

    motivacion: {
        nombre: 'MOTIVACIÓN',
        emoji: '🔥',
        color: '#F59E0B',
        secundario: '#FDE68A',
        fondo: '#422006',

        consejos: [
            'No necesitás avanzar rápido, necesitás seguir avanzando.',
            'Cada pequeño esfuerzo cuenta, incluso cuando nadie lo nota.',
            'No compares tu comienzo con el resultado de otra persona.',
            'Los errores también forman parte del aprendizaje.',
            'Celebrá tus pequeños logros, también son importantes.',
            'No esperes el momento perfecto para empezar.',
            'La constancia vale más que la motivación de un solo día.',
            'Recordá por qué empezaste cuando tengas ganas de abandonar.',
            'Permitite cambiar de camino sin abandonar tus objetivos.',
            'Creé en tu capacidad de aprender y mejorar.'
        ]
    },

    amor: {
        nombre: 'AMOR',
        emoji: '❤️',
        color: '#F472B6',
        secundario: '#FBCFE8',
        fondo: '#500724',

        consejos: [
            'Amar también significa respetar los espacios del otro.',
            'No confundas atención momentánea con compromiso verdadero.',
            'Las palabras bonitas necesitan acciones que las acompañen.',
            'Una relación sana se construye entre dos personas.',
            'No pierdas tu identidad intentando agradarle a alguien.',
            'Aprendé a escuchar antes de sacar conclusiones.',
            'Expresá lo que sentís sin lastimar a la otra persona.',
            'El cariño también se demuestra respetando los límites.',
            'No todas las historias necesitan una segunda oportunidad.',
            'Elegí vínculos donde puedas ser vos mismo.'
        ]
    },

    amistad: {
        nombre: 'AMISTAD',
        emoji: '🤝',
        color: '#38BDF8',
        secundario: '#BAE6FD',
        fondo: '#082F49',

        consejos: [
            'Una buena amistad también necesita tiempo y cuidado.',
            'Valorá a quienes se alegran sinceramente por tus logros.',
            'Escuchá a tus amigos cuando necesiten hablar.',
            'No hace falta hablar todos los días para mantener una amistad.',
            'Respetá las diferencias entre vos y tus amigos.',
            'Un mensaje inesperado puede alegrarle el día a alguien.',
            'No prometas algo que sabés que no vas a cumplir.',
            'Aprendé a pedir disculpas cuando te equivoques.',
            'La confianza se construye con pequeños actos.',
            'Rodeate de personas con las que exista respeto mutuo.'
        ]
    },

    vida: {
        nombre: 'REFLEXIÓN DE VIDA',
        emoji: '🌿',
        color: '#34D399',
        secundario: '#A7F3D0',
        fondo: '#064E3B',

        consejos: [
            'No todo merece una respuesta inmediata.',
            'Aprendé a disfrutar los momentos sencillos.',
            'No podés controlar todo lo que sucede, pero sí algunas de tus decisiones.',
            'Cambiar de opinión también puede ser una señal de crecimiento.',
            'No tomes decisiones importantes solamente por enojo.',
            'Dedicá tiempo a las cosas que realmente valorás.',
            'No necesitás tener todas las respuestas hoy.',
            'Aprendé del pasado sin vivir permanentemente en él.',
            'Agradecé los buenos momentos sin ignorar los difíciles.',
            'Date tiempo para descubrir qué querés realmente.'
        ]
    },

    bienestar: {
        nombre: 'BIENESTAR',
        emoji: '🍃',
        color: '#2DD4BF',
        secundario: '#99F6E4',
        fondo: '#134E4A',

        consejos: [
            'Recordá tomar agua durante el día.',
            'Descansar también forma parte de una rutina saludable.',
            'Una caminata tranquila puede ayudarte a despejar la mente.',
            'Reservá un momento del día para hacer algo que disfrutes.',
            'Escuchá tu música favorita cuando necesites desconectar.',
            'Intentá mantener horarios de sueño regulares.',
            'Hacé pequeñas pausas durante las jornadas largas.',
            'Dedicá tiempo a cuidar tu cuerpo y tu bienestar.',
            'No ignores el cansancio por querer terminar todo hoy.',
            'Hablar con alguien de confianza puede ayudarte a ordenar tus ideas.'
        ]
    },

    estudio: {
        nombre: 'ESTUDIO',
        emoji: '📚',
        color: '#818CF8',
        secundario: '#C7D2FE',
        fondo: '#312E81',

        consejos: [
            'Estudiá en sesiones cortas con descansos entre ellas.',
            'Explicar un tema con tus propias palabras ayuda a comprenderlo.',
            'Practicá aquello que todavía te cuesta entender.',
            'Organizá tus apuntes antes de empezar a estudiar.',
            'No tengas miedo de preguntar cuando algo no te quede claro.',
            'Repasar durante varios días suele ser mejor que estudiar todo de golpe.',
            'Intentá aprender algo nuevo cada día.',
            'Eliminá las distracciones mientras estudiás.',
            'Dividí los temas grandes en pequeñas partes.',
            'Dormir bien también ayuda a consolidar lo aprendido.'
        ]
    },

    dinero: {
        nombre: 'FINANZAS PERSONALES',
        emoji: '💰',
        color: '#84CC16',
        secundario: '#D9F99D',
        fondo: '#365314',

        consejos: [
            'Anotá tus gastos para saber en qué se va tu dinero.',
            'Antes de comprar algo, preguntate si realmente lo necesitás.',
            'Ahorrar pequeñas cantidades también puede marcar una diferencia.',
            'Evitá gastar dinero que todavía no recibiste.',
            'Compará precios antes de realizar una compra importante.',
            'Revisá el costo total antes de aceptar una financiación.',
            'Intentá construir un fondo para gastos inesperados.',
            'Organizá tus gastos según tus prioridades.',
            'Desconfiá de las promesas de dinero fácil y ganancias garantizadas.',
            'Aprendé sobre finanzas antes de tomar decisiones importantes.'
        ]
    },

    trabajo: {
        nombre: 'TRABAJO',
        emoji: '💼',
        color: '#60A5FA',
        secundario: '#BFDBFE',
        fondo: '#172554',

        consejos: [
            'Organizá tus tareas empezando por las más importantes.',
            'No tengas miedo de pedir ayuda cuando la necesites.',
            'La puntualidad y el respeto ayudan a construir confianza.',
            'Aprendé de quienes tienen más experiencia.',
            'No sacrifiques tu seguridad por terminar una tarea más rápido.',
            'Reconocé tus avances profesionales, aunque sean pequeños.',
            'Comunicá los problemas antes de que se vuelvan más grandes.',
            'Aprovechá las oportunidades para aprender nuevas habilidades.',
            'Respetá tus horarios de descanso.',
            'Trabajar en equipo también significa saber escuchar.'
        ]
    },

    autoestima: {
        nombre: 'AUTOESTIMA',
        emoji: '💜',
        color: '#C084FC',
        secundario: '#E9D5FF',
        fondo: '#3B0764',

        consejos: [
            'Tu valor no depende de la aprobación de los demás.',
            'Reconocé tus cualidades sin negar aquello que podés mejorar.',
            'No te exijas perfección en todo lo que hacés.',
            'Aprendé a decir que no cuando algo supera tus límites.',
            'Compararte constantemente puede impedirte valorar tus avances.',
            'Permitite disfrutar de tus propios logros.',
            'Tratate con el mismo respeto que ofrecés a los demás.',
            'No conviertas un error en una definición de quién sos.',
            'Dedicá tiempo a descubrir tus fortalezas.',
            'No necesitás demostrar tu valor en cada discusión.'
        ]
    },

    humor: {
        nombre: 'HUMOR',
        emoji: '😂',
        color: '#FACC15',
        secundario: '#FEF08A',
        fondo: '#422006',

        consejos: [
            'Si la vida te da limones, buscá a alguien que tenga azúcar.',
            'Nunca discutas con hambre. Primero comé y después evaluá.',
            'Si vas a procrastinar, organizalo para mañana.',
            'No confíes demasiado en alguien que dice que llega en cinco minutos.',
            'Antes de tomar una decisión complicada, preparate unos mates.',
            'Si tu alarma suena cinco veces, quizás el problema no sea la alarma.',
            'No todos los problemas necesitan una solución. Algunos necesitan una siesta.',
            'Si perdés la paciencia, revisá debajo del sillón.',
            'No respondas mensajes importantes mientras estás medio dormido.',
            'La vida es corta. No desperdicies el tiempo buscando el control remoto.'
        ]
    }
}

// ============================================================
// 🔗 ALIAS DE CATEGORÍAS
// ============================================================

const ALIAS = {
    motivacion: 'motivacion',
    motivar: 'motivacion',

    amor: 'amor',
    pareja: 'amor',

    amistad: 'amistad',
    amigos: 'amistad',

    vida: 'vida',
    reflexion: 'vida',

    bienestar: 'bienestar',
    salud: 'bienestar',

    estudio: 'estudio',
    estudiar: 'estudio',

    dinero: 'dinero',
    finanzas: 'dinero',
    ahorro: 'dinero',

    trabajo: 'trabajo',
    laboral: 'trabajo',

    autoestima: 'autoestima',
    confianza: 'autoestima',

    humor: 'humor',
    gracioso: 'humor',
    divertido: 'humor'
}

// ============================================================
// 🔧 NORMALIZAR TEXTO
// ============================================================

function normalizarTexto(texto) {

    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

// ============================================================
// 👤 NORMALIZAR IDENTIDADES PN Y LID
// ============================================================

function normalizarJid(jid) {

    if (!jid) return ''

    return String(jid)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

function jidValido(jid) {

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(
        normalizarJid(jid)
    )
}

// ============================================================
// 💾 OBTENER HISTORIAL DEL GRUPO
// ============================================================

function obtenerHistorial(chatId) {

    let datos = historial.get(chatId)

    if (!datos) {

        datos = {
            usados: new Set(),
            ultimo: null
        }
    }

    historial.delete(chatId)
    historial.set(chatId, datos)

    while (historial.size > CONFIG.maxGrupos) {

        const primero =
            historial.keys().next().value

        historial.delete(primero)
    }

    return datos
}

// ============================================================
// 📋 GENERAR LISTA DE CONSEJOS
// ============================================================

function obtenerConsejos(categoria) {

    const lista = []

    for (const [clave, datos] of Object.entries(CATEGORIAS)) {

        if (categoria && clave !== categoria) continue

        datos.consejos.forEach((consejo, i) => {

            lista.push({
                id: `${clave}:${i}`,
                categoria: clave,
                nombre: datos.nombre,
                emoji: datos.emoji,
                color: datos.color,
                secundario: datos.secundario,
                fondo: datos.fondo,
                consejo
            })
        })
    }

    return lista
}

// ============================================================
// 🎲 SELECCIONAR CONSEJO SIN REPETICIONES
// ============================================================

function seleccionarConsejo(chatId, categoria) {

    const datos = obtenerHistorial(chatId)
    const lista = obtenerConsejos(categoria)

    if (!lista.length) return null

    let disponibles = lista.filter(
        item => !datos.usados.has(item.id)
    )

    // Reiniciar únicamente el ciclo correspondiente.

    if (!disponibles.length) {

        for (const item of lista) {

            datos.usados.delete(item.id)
        }

        disponibles = lista.filter(
            item => item.id !== datos.ultimo
        )
    }

    if (!disponibles.length) {

        disponibles = lista
    }

    return disponibles[
        randomInt(disponibles.length)
    ]
}

// ============================================================
// 💾 REGISTRAR CONSEJO DESPUÉS DE ENVIARLO
// ============================================================

function registrarConsejo(chatId, resultado) {

    const datos = obtenerHistorial(chatId)

    datos.usados.add(resultado.id)
    datos.ultimo = resultado.id
}

// ============================================================
// 👤 OBTENER NOMBRE DEL PARTICIPANTE
// ============================================================

async function obtenerNombre(conn, jid) {

    let nombre = 'Participante'

    try {

        if (typeof conn.getName === 'function') {

            const resultado =
                await conn.getName(jid)

            if (resultado) {

                nombre = String(resultado)
            }
        }

    } catch {}

    nombre = nombre
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/\s+/g, ' ')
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
// 📝 DIVIDIR TEXTO EN LÍNEAS
// ============================================================

function dividirTexto(
    ctx,
    contenido,
    maxWidth,
    size
) {

    ctx.font = `bold ${size}px ${FUENTE}`

    const palabras =
        String(contenido).split(/\s+/)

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

    return lineas
}

// ============================================================
// ✨ ESTRELLAS DECORATIVAS
// ============================================================

function estrella(ctx, x, y, radio, color) {

    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()

    for (let i = 0; i < 8; i++) {

        const angulo =
            i * Math.PI / 4 - Math.PI / 2

        const r = i % 2 === 0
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
// 💡 BOMBILLA VECTORIAL
// ============================================================

function dibujarBombilla(ctx, x, y, size, color) {

    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / 100, size / 100)

    // Resplandor.

    const brillo = ctx.createRadialGradient(
        0, -15, 0,
        0, -15, 100
    )

    brillo.addColorStop(0, color + '55')
    brillo.addColorStop(1, color + '00')

    ctx.fillStyle = brillo

    ctx.fillRect(
        -110, -110,
        220, 220
    )

    // Rayos de luz.

    ctx.strokeStyle = color
    ctx.lineWidth = 5
    ctx.lineCap = 'round'

    for (let i = 0; i < 8; i++) {

        const angulo =
            i * Math.PI / 4

        if (i === 2) continue

        ctx.beginPath()

        ctx.moveTo(
            Math.cos(angulo) * 65,
            Math.sin(angulo) * 65 - 15
        )

        ctx.lineTo(
            Math.cos(angulo) * 85,
            Math.sin(angulo) * 85 - 15
        )

        ctx.stroke()
    }

    // Cuerpo de la bombilla.

    const gradiente = ctx.createLinearGradient(
        -45, -65,
        45, 50
    )

    gradiente.addColorStop(0, '#FFFFFF')
    gradiente.addColorStop(0.35, color)
    gradiente.addColorStop(1, '#B77908')

    ctx.beginPath()
    ctx.moveTo(-25, 45)

    ctx.bezierCurveTo(
        -25, 20,
        -50, 15,
        -50, -20
    )

    ctx.bezierCurveTo(
        -50, -85,
        50, -85,
        50, -20
    )

    ctx.bezierCurveTo(
        50, 15,
        25, 20,
        25, 45
    )

    ctx.closePath()

    ctx.fillStyle = gradiente
    ctx.shadowColor = color
    ctx.shadowBlur = 25

    ctx.fill()

    ctx.shadowBlur = 0

    // Filamento.

    ctx.strokeStyle = '#FFFFFFAA'
    ctx.lineWidth = 4

    ctx.beginPath()
    ctx.moveTo(-13, 35)
    ctx.lineTo(-20, -10)
    ctx.lineTo(0, 5)
    ctx.lineTo(20, -10)
    ctx.lineTo(13, 35)
    ctx.stroke()

    // Base metálica.

    for (let i = 0; i < 3; i++) {

        rectangulo(
            ctx,
            -25,
            50 + i * 9,
            50,
            7,
            3
        )

        ctx.fillStyle = '#CBD5E1'
        ctx.fill()
    }

    rectangulo(
        ctx,
        -15, 79,
        30, 8,
        4
    )

    ctx.fillStyle = '#94A3B8'
    ctx.fill()

    ctx.restore()
}

// ============================================================
// 🎨 FONDO PREMIUM DINÁMICO
// ============================================================

function dibujarFondo(ctx, W, H, resultado) {

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#07111F')
    fondo.addColorStop(0.45, resultado.fondo)
    fondo.addColorStop(1, '#080F1C')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Resplandor central.

    const brillo = ctx.createRadialGradient(
        W / 2, 350, 0,
        W / 2, 350, 650
    )

    brillo.addColorStop(
        0,
        resultado.color + '30'
    )

    brillo.addColorStop(
        1,
        resultado.color + '00'
    )

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    // Partículas decorativas.

    const colores = [
        resultado.color,
        resultado.secundario,
        '#FFD700',
        '#FFFFFF'
    ]

    for (let i = 0; i < 150; i++) {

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

    // Estrellas decorativas.

    for (let i = 0; i < 25; i++) {

        estrella(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(4, 15),
            resultado.color + '45'
        )
    }

    // Marco exterior.

    const marco = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    marco.addColorStop(0, resultado.color)
    marco.addColorStop(0.5, '#FFD700')
    marco.addColorStop(1, resultado.secundario)

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        45
    )

    ctx.strokeStyle = marco
    ctx.lineWidth = 5
    ctx.shadowColor = resultado.color
    ctx.shadowBlur = 15

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        40, 40,
        W - 80,
        H - 80,
        35
    )

    ctx.strokeStyle = '#FFFFFF20'
    ctx.lineWidth = 2
    ctx.stroke()
}

// ============================================================
// 🎨 GENERAR TARJETA DEL CONSEJO
// ============================================================

function crearImagen(nombre, resultado) {

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    dibujarFondo(
        ctx,
        W,
        H,
        resultado
    )

    // ========================================================
    // 💡 BOMBILLA PRINCIPAL
    // ========================================================

    dibujarBombilla(
        ctx,
        500, 140,
        100,
        resultado.secundario
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'CONSEJO ULTRA',
        500, 285, 75,
        '#FFFFFF'
    )

    texto(
        ctx,
        'WISDOM EDITION',
        500, 345, 28,
        resultado.secundario
    )

    // ========================================================
    // CATEGORÍA
    // ========================================================

    rectangulo(
        ctx,
        200, 390,
        600, 65,
        28
    )

    ctx.fillStyle =
        resultado.color + '25'

    ctx.fill()

    ctx.strokeStyle =
        resultado.color

    ctx.lineWidth = 3
    ctx.stroke()

    texto(
        ctx,
        resultado.nombre,
        500, 422, 30,
        resultado.secundario,
        550
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    texto(
        ctx,
        'UN CONSEJO PARA',
        500, 500, 23,
        '#CBD5E1'
    )

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 550, 42,
        '#FFFFFF',
        820
    )

    // ========================================================
    // TARJETA CENTRAL
    // ========================================================

    rectangulo(
        ctx,
        75, 605,
        850, 300,
        30
    )

    ctx.fillStyle = '#080F1CCC'
    ctx.fill()

    ctx.strokeStyle =
        resultado.color + '80'

    ctx.lineWidth = 3
    ctx.stroke()

    // Comillas decorativas.

    texto(
        ctx,
        '“',
        135, 670, 100,
        resultado.color
    )

    texto(
        ctx,
        '”',
        865, 850, 100,
        resultado.color
    )

    // ========================================================
    // TEXTO DEL CONSEJO
    // ========================================================

    let size = 43

    let lineas = dividirTexto(
        ctx,
        resultado.consejo,
        700,
        size
    )

    while (
        lineas.length > 5 &&
        size > 25
    ) {

        size -= 2

        lineas = dividirTexto(
            ctx,
            resultado.consejo,
            700,
            size
        )
    }

    const interlineado = size * 1.25

    const inicio =
        755 -
        (lineas.length - 1) *
        interlineado / 2

    lineas.forEach((linea, i) => {

        texto(
            ctx,
            linea,
            500,
            inicio + i * interlineado,
            size,
            '#FFFFFF',
            700
        )
    })

    // ========================================================
    // FRASE FINAL
    // ========================================================

    estrella(
        ctx,
        180, 955, 15,
        resultado.secundario
    )

    estrella(
        ctx,
        820, 955, 15,
        resultado.secundario
    )

    texto(
        ctx,
        'Cada día es una nueva oportunidad',
        500, 955, 27,
        resultado.secundario,
        600
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • WISDOM EDITION',
        500, 1020, 23,
        resultado.color
    )

    texto(
        ctx,
        'Pequeñas ideas para grandes cambios',
        500, 1050, 18,
        '#94A3B8'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📋 MENÚ DE CATEGORÍAS
// ============================================================

async function enviarMenu(conn, m, prefijo) {

    const mensaje = `
╭━━━〔 💡 *CONSEJO ULTRA* 〕━━━╮
┃
┃ 🎲 *${prefijo}consejo*
┃ └─ Consejo aleatorio.
┃
┣━━〔 CATEGORÍAS 〕━━
┃
┃ 🔥 *${prefijo}consejo motivacion*
┃ ❤️ *${prefijo}consejo amor*
┃ 🤝 *${prefijo}consejo amistad*
┃ 🌿 *${prefijo}consejo vida*
┃ 🍃 *${prefijo}consejo bienestar*
┃ 📚 *${prefijo}consejo estudio*
┃ 💰 *${prefijo}consejo dinero*
┃ 💼 *${prefijo}consejo trabajo*
┃ 💜 *${prefijo}consejo autoestima*
┃ 😂 *${prefijo}consejo humor*
┃
┣━━━━━━━━━━━━━━━━━━
┃ 📖 100 consejos disponibles.
┃ 🔄 Sistema sin repeticiones.
┃
╰━━━━━━━━━━━━━━━━━━╯

✨ *WHATSAPP-BOT*
`.trim()

    await conn.sendMessage(
        m.chat,
        {
            text: mensaje
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        args,
        text,
        command,
        usedPrefix
    }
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

    if (procesando.has(m.chat)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return
    }

    procesando.add(m.chat)

    try {

        // ====================================================
        // 📋 OBTENER CATEGORÍA SOLICITADA
        // ====================================================

        let entrada = String(
            text ||
            (Array.isArray(args)
                ? args.join(' ')
                : '')
        ).trim()

        // Eliminar menciones del argumento.

        entrada = entrada
            .replace(/@\d+/g, '')
            .replace(/\s+/g, ' ')
            .trim()

        const opcion =
            normalizarTexto(entrada)

        const cmd =
            normalizarTexto(command)

        // ====================================================
        // 📋 MENÚ DE CONSEJOS
        // ====================================================

        if (
            cmd === 'menuconsejo' ||
            opcion === 'menu' ||
            opcion === 'lista' ||
            opcion === 'categorias'
        ) {

            return await enviarMenu(
                conn,
                m,
                prefijo
            )
        }

        // ====================================================
        // 🎨 SELECCIONAR CATEGORÍA
        // ====================================================

        let categoria = null

        if (
            opcion &&
            opcion !== 'random' &&
            opcion !== 'azar' &&
            opcion !== 'aleatorio'
        ) {

            if (
                Object.prototype.hasOwnProperty.call(
                    ALIAS,
                    opcion
                )
            ) {

                categoria = ALIAS[opcion]

            } else {

                return await enviarMenu(
                    conn,
                    m,
                    prefijo
                )
            }
        }

        // ====================================================
        // 👤 SELECCIONAR PARTICIPANTE
        // Prioridad: citado > mencionado > autor.
        // ====================================================

        let who =
            (m.quoted && m.quoted.sender) ||
            (m.mentionedJid && m.mentionedJid[0]) ||
            m.sender

        if (!who) return

        // ====================================================
        // 🔧 NORMALIZAR IDENTIDAD — PN Y LID
        // ====================================================

        try {

            if (typeof conn.decodeJid === 'function') {

                const jid =
                    await conn.decodeJid(who)

                if (jid) {

                    who = jid
                }
            }

        } catch {}

        who = normalizarJid(who)

        if (!jidValido(who)) return

        // ====================================================
        // 👤 OBTENER NOMBRE
        // ====================================================

        const nombre =
            await obtenerNombre(conn, who)

        // ====================================================
        // 🎮 COMPROBAR NUEVAMENTE LOS JUEGOS
        // Evitar generar imágenes si los juegos se
        // desactivaron mientras se obtenía el nombre.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎲 SELECCIONAR CONSEJO SIN REPETIR
        // ====================================================

        const resultado = seleccionarConsejo(
            m.chat,
            categoria
        )

        if (!resultado) return

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        const imagen = crearImagen(
            nombre,
            resultado
        )

        // ====================================================
        // 🔔 PREPARAR MENCIÓN REAL
        // ====================================================

        const mention =
            '@' + who.split('@')[0]

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `💡 ${mention}`,

                mentions: [who]
            },
            {
                quoted: m
            }
        )

        // Registrar solamente después de enviar
        // correctamente la imagen.

        registrarConsejo(
            m.chat,
            resultado
        )

    } catch {

        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(consejo|consejos|sabiduria|sabiduría|tip|menuconsejo)$/i

handler.help = [
    'consejo',
    'consejo <categoría>',
    'consejo @usuario',
    'consejo amor @usuario',
    'menuconsejo'
]

handler.tags = [
    'fun',
    'juego'
]

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.rowner = false

export default handler
