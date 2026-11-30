/**
 * WHATSAPP-BOT — ASTRO ULTRA V2
 * 🔮 Sistema zodiacal
 * 🎨 Tarjetas Canvas
 * 💾 Memoria permanente
 * 🌐 Online + Offline
 * 👑 Owners y admins sin cooldown
 */

import axios from 'axios'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WhatsApp-Bot',
    creador: 'Anónimo🐼',
    version: 'ASTRO ULTRA V2',
    zona: 'America/Montevideo',
    archivo: './database/astro-usuarios.json',
    cooldown: 30000,
    timeout: 10000,
    maxConcurrent: 3,
    imagenes: true
}

const cooldowns = new Map()
const avisos = new Map()
const procesando = new Set()
const cache = new Map()
const consultas = new Map()

// ============================================================
// FUENTES CANVAS
// ============================================================

let FUENTE = 'sans-serif'

try {
    const regular = require.resolve(
        '@fontsource/roboto/files/roboto-latin-400-normal.woff'
    )

    const bold = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    const registrada = GlobalFonts.registerFromPath(
        regular,
        'AstroRoboto'
    )

    GlobalFonts.registerFromPath(
        bold,
        'AstroRoboto'
    )

    if (registrada) FUENTE = 'AstroRoboto'

} catch {}

// ============================================================
// LOS 12 SIGNOS
// ============================================================

const SIGNOS = {

    aries: {
        nombre: 'Aries',
        emoji: '♈',
        fechas: '21 marzo - 19 abril',
        elemento: 'Fuego',
        planeta: 'Marte',
        modalidad: 'Cardinal',
        color: '#FF5252',
        cualidades: 'Valiente, apasionado, decidido y espontáneo.',
        debilidades: 'Impaciencia, impulsividad y competitividad.',
        compatibles: ['leo', 'sagitario', 'geminis'],
        slug: 'aries'
    },

    tauro: {
        nombre: 'Tauro',
        emoji: '♉',
        fechas: '20 abril - 20 mayo',
        elemento: 'Tierra',
        planeta: 'Venus',
        modalidad: 'Fijo',
        color: '#66BB6A',
        cualidades: 'Leal, paciente, constante y protector.',
        debilidades: 'Terquedad, posesividad y resistencia al cambio.',
        compatibles: ['virgo', 'capricornio', 'cancer'],
        slug: 'tauro'
    },

    geminis: {
        nombre: 'Géminis',
        emoji: '♊',
        fechas: '21 mayo - 20 junio',
        elemento: 'Aire',
        planeta: 'Mercurio',
        modalidad: 'Mutable',
        color: '#FFD54F',
        cualidades: 'Curioso, comunicativo, creativo y adaptable.',
        debilidades: 'Indecisión, inquietud y dispersión.',
        compatibles: ['libra', 'acuario', 'aries'],
        slug: 'geminis'
    },

    cancer: {
        nombre: 'Cáncer',
        emoji: '♋',
        fechas: '21 junio - 22 julio',
        elemento: 'Agua',
        planeta: 'Luna',
        modalidad: 'Cardinal',
        color: '#90CAF9',
        cualidades: 'Sensible, cariñoso, intuitivo y protector.',
        debilidades: 'Susceptibilidad y cambios emocionales.',
        compatibles: ['escorpio', 'piscis', 'tauro'],
        slug: 'cancer'
    },

    leo: {
        nombre: 'Leo',
        emoji: '♌',
        fechas: '23 julio - 22 agosto',
        elemento: 'Fuego',
        planeta: 'Sol',
        modalidad: 'Fijo',
        color: '#FFAB40',
        cualidades: 'Generoso, carismático, creativo y seguro.',
        debilidades: 'Orgullo y necesidad de reconocimiento.',
        compatibles: ['aries', 'sagitario', 'libra'],
        slug: 'leo'
    },

    virgo: {
        nombre: 'Virgo',
        emoji: '♍',
        fechas: '23 agosto - 22 septiembre',
        elemento: 'Tierra',
        planeta: 'Mercurio',
        modalidad: 'Mutable',
        color: '#A5D6A7',
        cualidades: 'Organizado, responsable, atento y analítico.',
        debilidades: 'Perfeccionismo y exceso de preocupación.',
        compatibles: ['tauro', 'capricornio', 'escorpio'],
        slug: 'virgo'
    },

    libra: {
        nombre: 'Libra',
        emoji: '♎',
        fechas: '23 septiembre - 22 octubre',
        elemento: 'Aire',
        planeta: 'Venus',
        modalidad: 'Cardinal',
        color: '#F48FB1',
        cualidades: 'Diplomático, romántico, sociable y equilibrado.',
        debilidades: 'Indecisión y dificultad para afrontar conflictos.',
        compatibles: ['geminis', 'acuario', 'leo'],
        slug: 'libra'
    },

    escorpio: {
        nombre: 'Escorpio',
        emoji: '♏',
        fechas: '23 octubre - 21 noviembre',
        elemento: 'Agua',
        planeta: 'Marte / Plutón',
        modalidad: 'Fijo',
        color: '#CE93D8',
        cualidades: 'Intenso, leal, intuitivo y apasionado.',
        debilidades: 'Celos, desconfianza y resentimiento.',
        compatibles: ['cancer', 'piscis', 'virgo'],
        slug: 'escorpion'
    },

    sagitario: {
        nombre: 'Sagitario',
        emoji: '♐',
        fechas: '22 noviembre - 21 diciembre',
        elemento: 'Fuego',
        planeta: 'Júpiter',
        modalidad: 'Mutable',
        color: '#B39DDB',
        cualidades: 'Optimista, aventurero, independiente y sincero.',
        debilidades: 'Impaciencia y falta de compromiso.',
        compatibles: ['aries', 'leo', 'acuario'],
        slug: 'sagitario'
    },

    capricornio: {
        nombre: 'Capricornio',
        emoji: '♑',
        fechas: '22 diciembre - 19 enero',
        elemento: 'Tierra',
        planeta: 'Saturno',
        modalidad: 'Cardinal',
        color: '#D4AF37',
        cualidades: 'Disciplinado, trabajador, leal y perseverante.',
        debilidades: 'Rigidez, pesimismo y exceso de exigencia.',
        compatibles: ['tauro', 'virgo', 'piscis'],
        slug: 'capricornio'
    },

    acuario: {
        nombre: 'Acuario',
        emoji: '♒',
        fechas: '20 enero - 18 febrero',
        elemento: 'Aire',
        planeta: 'Saturno / Urano',
        modalidad: 'Fijo',
        color: '#40C4FF',
        cualidades: 'Original, independiente, creativo y humanitario.',
        debilidades: 'Distanciamiento emocional e imprevisibilidad.',
        compatibles: ['geminis', 'libra', 'sagitario'],
        slug: 'acuario'
    },

    piscis: {
        nombre: 'Piscis',
        emoji: '♓',
        fechas: '19 febrero - 20 marzo',
        elemento: 'Agua',
        planeta: 'Júpiter / Neptuno',
        modalidad: 'Mutable',
        color: '#80CBC4',
        cualidades: 'Empático, soñador, romántico y sensible.',
        debilidades: 'Idealización y dificultad para poner límites.',
        compatibles: ['cancer', 'escorpio', 'capricornio'],
        slug: 'piscis'
    }
}

const CLAVES = Object.keys(SIGNOS)

// ============================================================
// PREDICCIONES OFFLINE
// Contenido recreativo, no predicciones científicas.
// ============================================================

const PREDICCIONES = {

    general: [
        'Confiá en tus decisiones y no permitas que las dudas ajenas te alejen de tus objetivos.',
        'Una nueva oportunidad puede ayudarte a cambiar tu perspectiva.',
        'Prestá atención a los pequeños detalles que normalmente pasan desapercibidos.',
        'Es un buen momento para ordenar tus prioridades y recuperar la tranquilidad.',
        'No te apresures. Algunas decisiones necesitan tiempo y reflexión.',
        'Dejá atrás aquello que ya no aporta nada positivo a tu vida.',
        'Tu perseverancia puede ayudarte a superar una dificultad.',
        'Permitite disfrutar de las pequeñas cosas sin pensar tanto en el futuro.',
        'Escuchá tus emociones antes de tomar decisiones importantes.',
        'Una conversación inesperada podría darte una perspectiva diferente.',
        'No cargues con responsabilidades que no te corresponden.',
        'Concentrate en aquello que podés controlar y soltá el resto.',
        'Un cambio de rutina podría ayudarte a recuperar la motivación.',
        'Recordá que avanzar lentamente también es avanzar.',
        'Buscá el equilibrio entre tus responsabilidades y tu bienestar.'
    ],

    amor: [
        'Una conversación sincera puede fortalecer tus vínculos.',
        'Demostrá lo que sentís sin esperar que los demás lo adivinen.',
        'No confundas intensidad con una conexión saludable.',
        'Es un buen momento para compartir tiempo con alguien especial.',
        'El cariño también se demuestra con pequeños detalles.',
        'Evitá sacar conclusiones sin escuchar a la otra persona.',
        'Respetá tus sentimientos y los límites de los demás.',
        'La confianza se construye con paciencia y sinceridad.',
        'No idealices a las personas. Valorá quienes realmente son.',
        'Permitite expresar tus emociones con tranquilidad.',
        'Una amistad podría regalarte un momento muy especial.',
        'Dale espacio a los vínculos que te transmiten paz.'
    ],

    dinero: [
        'Revisá tus gastos antes de realizar una compra importante.',
        'Organizar tus cuentas puede darte mayor tranquilidad.',
        'Evitá gastar por impulso y priorizá tus necesidades.',
        'Un pequeño ahorro puede ayudarte a cumplir una meta.',
        'Compará opciones antes de comprometer tu dinero.',
        'Pensá en tus objetivos económicos a largo plazo.',
        'No tomes decisiones financieras por presión de otras personas.',
        'Es un buen momento para revisar tu presupuesto.',
        'Separá tus necesidades de tus deseos momentáneos.',
        'La constancia puede ser una buena aliada para ahorrar.'
    ],

    trabajo: [
        'Tu constancia puede ayudarte a conseguir buenos resultados.',
        'Organizá tus tareas y avanzá una por una.',
        'No dudes en pedir ayuda si la necesitás.',
        'Una idea creativa puede facilitar tus responsabilidades.',
        'Prestá atención a los detalles antes de finalizar una tarea.',
        'Mantené una comunicación clara con tus compañeros.',
        'Reconocé tus avances, incluso los más pequeños.',
        'Aprender algo nuevo puede abrirte otras posibilidades.',
        'Evitá sobrecargarte con tareas innecesarias.',
        'La paciencia puede ayudarte a resolver un inconveniente.'
    ],

    bienestar: [
        'Regalate un momento de tranquilidad y descanso.',
        'Recordá hidratarte y respetar tus horarios de descanso.',
        'Una caminata tranquila puede ser una buena pausa.',
        'No te exijas más de lo necesario.',
        'Buscá tiempo para hacer algo que disfrutes.',
        'Descansar también forma parte de avanzar.',
        'Escuchá las necesidades de tu cuerpo.',
        'Intentá mantener un equilibrio entre actividad y descanso.',
        'Compartir una charla agradable puede mejorar tu día.',
        'Permitite desconectar un rato de las preocupaciones.'
    ],

    consejo: [
        'No persigas lo que te quita la paz.',
        'Elegí personas que también te elijan.',
        'No compares tu proceso con el de los demás.',
        'Tu tiempo también merece respeto.',
        'No tengas miedo de empezar nuevamente.',
        'La paciencia y la constancia pueden hacer grandes cosas.',
        'Aprendé a disfrutar del presente.',
        'No todo necesita una respuesta inmediata.',
        'Valorá lo que tenés mientras trabajás por lo que querés.',
        'Sé amable con vos y con quienes te rodean.'
    ]
}

const COLORES = [
    'Dorado',
    'Rojo',
    'Azul',
    'Verde',
    'Violeta',
    'Blanco',
    'Negro',
    'Rosa',
    'Plateado',
    'Celeste',
    'Naranja',
    'Turquesa'
]

// ============================================================
// BASE DE DATOS
// ============================================================

fs.mkdirSync(
    path.dirname(CONFIG.archivo),
    { recursive: true }
)

function cargarBase() {

    if (!fs.existsSync(CONFIG.archivo)) {
        return {
            version: 2,
            usuarios: {}
        }
    }

    const datos = JSON.parse(
        fs.readFileSync(CONFIG.archivo, 'utf8')
    )

    if (
        !datos ||
        !datos.usuarios ||
        typeof datos.usuarios !== 'object' ||
        Array.isArray(datos.usuarios)
    ) {
        throw new Error(
            'Base de datos ASTRO inválida.'
        )
    }

    return datos
}

const database = cargarBase()

function guardarBase() {

    const temporal = CONFIG.archivo + '.tmp'

    fs.writeFileSync(
        temporal,
        JSON.stringify(database, null, 2),
        {
            encoding: 'utf8',
            mode: 0o600
        }
    )

    fs.renameSync(
        temporal,
        CONFIG.archivo
    )
}

// ============================================================
// UTILIDADES
// ============================================================

function normalizar(texto = '') {

    return String(texto)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
}

function obtenerSigno(texto) {

    let clave = normalizar(texto)

    if (clave === 'escorpion') {
        clave = 'escorpio'
    }

    for (const id of CLAVES) {

        if (SIGNOS[id].emoji === clave) {
            clave = id
            break
        }
    }

    if (!CLAVES.includes(clave)) {
        return null
    }

    return {
        clave,
        ...SIGNOS[clave]
    }
}

function fechaUY(dias = 0) {

    const fecha = new Date(
        Date.now() + dias * 86400000
    )

    const partes = new Intl.DateTimeFormat(
        'en-GB',
        {
            timeZone: CONFIG.zona,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }
    ).formatToParts(fecha)

    const valores = {}

    for (const parte of partes) {
        valores[parte.type] = parte.value
    }

    return (
        valores.year + '-' +
        valores.month + '-' +
        valores.day
    )
}

function fechaBonita(dias = 0) {

    return new Intl.DateTimeFormat(
        'es-UY',
        {
            timeZone: CONFIG.zona,
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }
    ).format(
        new Date(Date.now() + dias * 86400000)
    )
}

function numeroSemilla(texto) {

    return createHash('sha256')
        .update(String(texto))
        .digest()
        .readUInt32BE(0)
}

function aleatorioEstable(semilla, min, max) {

    return min + (
        numeroSemilla(semilla) %
        (max - min + 1)
    )
}

function elegir(lista, semilla) {

    return lista[
        aleatorioEstable(
            semilla,
            0,
            lista.length - 1
        )
    ]
}

// ============================================================
// IDENTIDAD PN / LID
// ============================================================

async function obtenerUsuario(conn, m) {

    let id = String(m.sender || '')
        .replace(/:\d+@/, '@')

    const key = m.key || {}

    const alternativo = String(
        key.participantAlt || ''
    ).replace(/:\d+@/, '@')

    if (
        alternativo.endsWith('@s.whatsapp.net')
    ) {
        return alternativo
    }

    if (id.endsWith('@lid')) {

        try {

            const repository =
                conn.signalRepository || {}

            const mapping =
                repository.lidMapping

            if (
                mapping &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn =
                    await mapping.getPNForLID(id)

                if (pn) {

                    id = String(pn)
                        .replace(/:\d+@/, '@')
                }
            }

        } catch {}
    }

    return id
}

// ============================================================
// CALCULAR SIGNO POR NACIMIENTO
// ============================================================

function signoPorFecha(texto) {

    const match = String(texto || '')
        .trim()
        .match(
            /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/
        )

    if (!match) return null

    const dia = Number(match[1])
    const mes = Number(match[2])
    const anio = Number(match[3])

    if (
        anio < 1900 ||
        mes < 1 ||
        mes > 12 ||
        dia < 1 ||
        dia > 31
    ) {
        return null
    }

    const fecha = new Date(
        Date.UTC(anio, mes - 1, dia)
    )

    if (
        fecha.getUTCFullYear() !== anio ||
        fecha.getUTCMonth() !== mes - 1 ||
        fecha.getUTCDate() !== dia
    ) {
        return null
    }

    const fechaISO = fecha
        .toISOString()
        .slice(0, 10)

    if (fechaISO > fechaUY()) {
        return null
    }

    const limites = [
        20, 19, 21, 20, 21, 21,
        23, 23, 23, 23, 22, 22
    ]

    const anteriores = [
        'capricornio', 'acuario',
        'piscis', 'aries', 'tauro',
        'geminis', 'cancer', 'leo',
        'virgo', 'libra', 'escorpio',
        'sagitario'
    ]

    const siguientes = [
        'acuario', 'piscis',
        'aries', 'tauro', 'geminis',
        'cancer', 'leo', 'virgo',
        'libra', 'escorpio',
        'sagitario', 'capricornio'
    ]

    const clave = dia < limites[mes - 1]
        ? anteriores[mes - 1]
        : siguientes[mes - 1]

    return obtenerSigno(clave)
}

// ============================================================
// PERÍODOS Y SEMILLAS
// ============================================================

function obtenerPeriodo(texto) {

    const valor = normalizar(texto)

    const alias = {
        hoy: 'hoy',
        diario: 'hoy',
        manana: 'manana',
        semanal: 'semanal',
        semana: 'semanal',
        mensual: 'mensual',
        mes: 'mensual'
    }

    return alias[valor] || null
}

function datosPeriodo(periodo) {

    if (periodo === 'manana') {
        return {
            clave: fechaUY(1),
            titulo: 'Mañana',
            fecha: fechaBonita(1)
        }
    }

    if (periodo === 'mensual') {
        return {
            clave: fechaUY().slice(0, 7),
            titulo: 'Mensual',
            fecha: new Intl.DateTimeFormat(
                'es-UY',
                {
                    timeZone: CONFIG.zona,
                    month: 'long',
                    year: 'numeric'
                }
            ).format(new Date())
        }
    }

    if (periodo === 'semanal') {

        const hoy = new Date(
            fechaUY() + 'T12:00:00Z'
        )

        const dia = hoy.getUTCDay()

        const diferencia = (dia + 6) % 7

        hoy.setUTCDate(
            hoy.getUTCDate() - diferencia
        )

        const lunes = hoy
            .toISOString()
            .slice(0, 10)

        const domingo = new Date(hoy)

        domingo.setUTCDate(
            domingo.getUTCDate() + 6
        )

        return {
            clave: lunes,
            titulo: 'Semanal',
            fecha:
                lunes.split('-').reverse().join('/') +
                ' al ' +
                domingo.toISOString()
                    .slice(0, 10)
                    .split('-')
                    .reverse()
                    .join('/')
        }
    }

    return {
        clave: fechaUY(),
        titulo: 'Diario',
        fecha: fechaBonita()
    }
}

// ============================================================
// GENERADOR RECREATIVO OFFLINE
// ============================================================

function generarPrediccion(signo, periodo) {

    const datos = datosPeriodo(periodo)

    const semilla =
        signo.clave + '|' +
        periodo + '|' +
        datos.clave

    return {

        titulo: datos.titulo,
        fecha: datos.fecha,

        general: elegir(
            PREDICCIONES.general,
            semilla + 'general'
        ),

        amor: elegir(
            PREDICCIONES.amor,
            semilla + 'amor'
        ),

        dinero: elegir(
            PREDICCIONES.dinero,
            semilla + 'dinero'
        ),

        trabajo: elegir(
            PREDICCIONES.trabajo,
            semilla + 'trabajo'
        ),

        bienestar: elegir(
            PREDICCIONES.bienestar,
            semilla + 'bienestar'
        ),

        consejo: elegir(
            PREDICCIONES.consejo,
            semilla + 'consejo'
        ),

        numero: aleatorioEstable(
            semilla + 'numero',
            1,
            99
        ),

        color: elegir(
            COLORES,
            semilla + 'color'
        ),

        niveles: {

            amor: aleatorioEstable(
                semilla + 'nivel-amor',
                45, 99
            ),

            dinero: aleatorioEstable(
                semilla + 'nivel-dinero',
                45, 99
            ),

            trabajo: aleatorioEstable(
                semilla + 'nivel-trabajo',
                45, 99
            ),

            suerte: aleatorioEstable(
                semilla + 'nivel-suerte',
                45, 99
            )
        },

        fuente: 'Contenido recreativo local'
    }
}

// ============================================================
// LIMPIAR HTML
// ============================================================

function limpiarHTML(texto) {

    return String(texto || '')
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/&aacute;/gi, 'á')
        .replace(/&eacute;/gi, 'é')
        .replace(/&iacute;/gi, 'í')
        .replace(/&oacute;/gi, 'ó')
        .replace(/&uacute;/gi, 'ú')
        .replace(/&ntilde;/gi, 'ñ')
        .replace(/&#(\d+);/g, (original, valor) => {

            const codigo = Number(valor)

            return codigo >= 32 && codigo <= 0x10FFFF
                ? String.fromCodePoint(codigo)
                : original
        })
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// EXTRAER CONTENIDO WEB
// ============================================================

function extraerHoroscopo(html) {

    if (typeof html !== 'string') {
        return null
    }

    const bloques = []

    const main = html.match(
        /<main\b[^>]*>([\s\S]*?)<\/main>/i
    )

    const article = html.match(
        /<article\b[^>]*>([\s\S]*?)<\/article>/i
    )

    if (article) bloques.push(article[1])
    if (main) bloques.push(main[1])

    for (const bloque of bloques) {

        const parrafos = [
            ...bloque.matchAll(
                /<p\b[^>]*>([\s\S]*?)<\/p>/gi
            )
        ]

        for (const parrafo of parrafos) {

            const contenido = limpiarHTML(
                parrafo[1]
            )

            if (
                contenido.length < 100 ||
                contenido.length > 2000
            ) {
                continue
            }

            if (
                /cookies|privacidad|suscrib|publicidad|derechos reservados|iniciar sesi[oó]n/i
                    .test(contenido)
            ) {
                continue
            }

            // Exigir una fecha al comienzo.
            // Evita aceptar cualquier párrafo genérico.

            const fechado = contenido.match(
                /^(.{4,80}?\d{4})\s*[-–—:]\s*(.+)$/s
            )

            if (
                fechado &&
                fechado[2].length >= 100
            ) {

                return {
                    fecha: fechado[1],
                    mensaje: fechado[2]
                }
            }
        }
    }

    return null
}

// ============================================================
// VALIDAR FECHA DE LA FUENTE
// ============================================================

function fechaFuenteValida(texto, periodo) {

    const meses = [
        'enero', 'febrero', 'marzo',
        'abril', 'mayo', 'junio',
        'julio', 'agosto', 'septiembre',
        'octubre', 'noviembre', 'diciembre'
    ]

    const valor = normalizar(texto)

    const match = valor.match(
        /(\d{1,2})\s+de\s+([a-z]+)\s+(?:de\s+)?(\d{4})/
    )

    if (!match) return false

    const mes = meses.indexOf(match[2]) + 1

    if (!mes) return false

    const fecha =
        match[3] + '-' +
        String(mes).padStart(2, '0') + '-' +
        String(match[1]).padStart(2, '0')

    return fecha === fechaUY(
        periodo === 'manana' ? 1 : 0
    )
}

// ============================================================
// CONSULTA ONLINE CON CACHÉ
// ============================================================

async function consultarWeb(signo, periodo) {

    // La fuente original solo está confirmada
    // en el código para horóscopo diario.
    // Otros períodos utilizan contenido local.

    if (periodo !== 'hoy') {
        return null
    }

    const clave =
        signo.clave + '|' + fechaUY()

    const guardado = cache.get(clave)

    if (
        guardado &&
        guardado.expira > Date.now()
    ) {
        return guardado.resultado
    }

    if (consultas.has(clave)) {
        return consultas.get(clave)
    }

    const consulta = (async () => {

        let resultado = null

        try {

            const url =
                'https://www.horoscopo.com/' +
                'horoscopos/general-diaria-' +
                signo.slug

            const res = await axios.get(
                url,
                {
                    timeout: CONFIG.timeout,
                    maxRedirects: 3,
                    maxContentLength: 2 * 1024 * 1024,
                    responseType: 'text',
                    headers: {
                        'User-Agent': 'Mozilla/5.0',
                        'Accept-Language': 'es-UY,es;q=0.9'
                    }
                }
            )

            const datos = extraerHoroscopo(
                res.data
            )

            if (
                datos &&
                fechaFuenteValida(
                    datos.fecha,
                    periodo
                )
            ) {

                resultado = {
                    mensaje: datos.mensaje,
                    fuente: 'horoscopo.com'
                }
            }

        } catch (error) {

            console.log(
                '[ASTRO] Fuente web no disponible:',
                error.message
            )
        }

        cache.set(clave, {
            resultado,
            expira: Date.now() + (
                resultado
                    ? 3600000
                    : 300000
            )
        })

        return resultado

    })()

    consultas.set(clave, consulta)

    try {

        return await consulta

    } finally {

        consultas.delete(clave)

        for (const [id, valor] of cache) {

            if (valor.expira < Date.now()) {
                cache.delete(id)
            }
        }
    }
}

// ============================================================
// OBTENER HORÓSCOPO
// ============================================================

async function obtenerHoroscopo(
    signo,
    periodo = 'hoy'
) {

    const datos = generarPrediccion(
        signo,
        periodo
    )

    const online = await consultarWeb(
        signo,
        periodo
    )

    if (online) {

        datos.general = online.mensaje
        datos.fuente = online.fuente
    }

    return datos
}

// ============================================================
// COMPATIBILIDAD ZODIACAL
// ============================================================

function compatibilidad(a, b) {

    const pareja = [
        a.clave,
        b.clave
    ].sort().join('|')

    const mismoElemento =
        a.elemento === b.elemento

    const elementos = [
        a.elemento,
        b.elemento
    ].sort().join('|')

    const complementarios = [
        'Aire|Fuego',
        'Agua|Tierra'
    ].includes(elementos)

    const afinidad =
        a.compatibles.includes(b.clave) ||
        b.compatibles.includes(a.clave)

    let base = 65

    if (mismoElemento) base = 84
    if (complementarios) base = 82
    if (afinidad) base = 87
    if (a.clave === b.clave) base = 79

    const amor = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'amor', -8, 8
        )
    )

    const amistad = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'amistad', -7, 10
        )
    )

    const confianza = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'confianza', -10, 8
        )
    )

    const comunicacion = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'comunicacion', -9, 9
        )
    )

    const quimica = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'quimica', -6, 10
        )
    )

    const total = Math.round(
        (
            amor +
            amistad +
            confianza +
            comunicacion +
            quimica
        ) / 5
    )

    let descripcion =
        'Sus diferencias pueden complementarse si existe respeto, paciencia y comunicación.'

    if (mismoElemento) {

        descripcion =
            'Comparten un elemento zodiacal, lo que tradicionalmente se interpreta como una afinidad natural.'

    } else if (complementarios) {

        descripcion =
            'Sus elementos se consideran complementarios dentro de la astrología tradicional.'

    } else if (afinidad) {

        descripcion =
            'La astrología tradicional les atribuye una afinidad favorable.'
    }

    return {
        amor,
        amistad,
        confianza,
        comunicacion,
        quimica,
        total,
        descripcion
    }
}

function barra(valor) {

    const llenos = Math.round(valor / 10)

    return (
        '▰'.repeat(llenos) +
        '▱'.repeat(10 - llenos)
    )
}

// ============================================================
// CANVAS — UTILIDADES GRÁFICAS
// ============================================================

function fuente(ctx, size, bold = false) {

    ctx.font =
        `${bold ? 'bold ' : ''}${size}px ${FUENTE}`
}

function rectangulo(
    ctx, x, y, w, h, radio
) {

    const r = Math.min(
        radio,
        w / 2,
        h / 2
    )

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(
        x + w, y,
        x + w, y + r
    )
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(
        x + w, y + h,
        x + w - r, y + h
    )
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(
        x, y + h,
        x, y + h - r
    )
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(
        x, y,
        x + r, y
    )
    ctx.closePath()
}

function textoAjustado(
    ctx,
    texto,
    x,
    y,
    ancho,
    interlineado,
    maxLineas = 4
) {

    const palabras = String(texto)
        .split(/\s+/)

    const lineas = []

    let linea = ''

    for (const palabra of palabras) {

        const prueba = linea
            ? linea + ' ' + palabra
            : palabra

        if (
            ctx.measureText(prueba).width > ancho &&
            linea
        ) {

            lineas.push(linea)
            linea = palabra

        } else {

            linea = prueba
        }
    }

    if (linea) lineas.push(linea)

    const visibles = lineas.slice(
        0,
        maxLineas
    )

    if (lineas.length > maxLineas) {

        let ultima =
            visibles[visibles.length - 1]

        while (
            ctx.measureText(ultima + '…').width >
            ancho &&
            ultima.length
        ) {
            ultima = ultima.slice(0, -1)
        }

        visibles[visibles.length - 1] =
            ultima + '…'
    }

    for (let i = 0; i < visibles.length; i++) {

        ctx.fillText(
            visibles[i],
            x,
            y + i * interlineado
        )
    }

    return y + visibles.length * interlineado
}

// ============================================================
// FONDO GALÁCTICO
// ============================================================

function fondoGalactico(
    ctx,
    ancho,
    alto,
    color,
    semilla
) {

    const fondo = ctx.createLinearGradient(
        0, 0, ancho, alto
    )

    fondo.addColorStop(0, '#070B20')
    fondo.addColorStop(0.5, '#191333')
    fondo.addColorStop(1, '#090D1D')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, ancho, alto)

    const brillo = ctx.createRadialGradient(
        ancho / 2, 140, 10,
        ancho / 2, 140, 480
    )

    brillo.addColorStop(0, color + '40')
    brillo.addColorStop(1, color + '00')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, ancho, alto)

    for (let i = 0; i < 130; i++) {

        const x = aleatorioEstable(
            semilla + 'x' + i,
            0, ancho
        )

        const y = aleatorioEstable(
            semilla + 'y' + i,
            0, alto
        )

        const radio = aleatorioEstable(
            semilla + 'r' + i,
            1, 3
        )

        ctx.globalAlpha = 0.35
        ctx.fillStyle = '#FFFFFF'

        ctx.beginPath()
        ctx.arc(x, y, radio, 0, Math.PI * 2)
        ctx.fill()
    }

    ctx.globalAlpha = 1
}

// ============================================================
// BARRA GRÁFICA
// ============================================================

function dibujarBarra(
    ctx,
    nombre,
    valor,
    x,
    y,
    ancho,
    color
) {

    fuente(ctx, 25, true)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#EDEAF7'

    ctx.fillText(nombre, x, y)

    ctx.textAlign = 'right'

    ctx.fillStyle = color

    ctx.fillText(
        valor + '%',
        x + ancho,
        y
    )

    ctx.textAlign = 'left'

    rectangulo(
        ctx,
        x,
        y + 13,
        ancho,
        13,
        7
    )

    ctx.fillStyle = '#35334C'
    ctx.fill()

    rectangulo(
        ctx,
        x,
        y + 13,
        ancho * valor / 100,
        13,
        7
    )

    ctx.fillStyle = color
    ctx.fill()
}

// ============================================================
// TARJETA DE HORÓSCOPO
// ============================================================

async function tarjetaHoroscopo(
    signo,
    datos
) {

    const W = 1000
    const H = 1420

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    fondoGalactico(
        ctx, W, H,
        signo.color,
        signo.clave + datos.fecha
    )

    ctx.strokeStyle = signo.color
    ctx.lineWidth = 2

    rectangulo(
        ctx, 24, 24,
        W - 48, H - 48, 36
    )

    ctx.stroke()

    // Encabezado

    ctx.textAlign = 'center'

    fuente(ctx, 24, true)

    ctx.fillStyle = signo.color

    ctx.fillText(
        'ASTRO ULTRA',
        W / 2,
        75
    )

    ctx.beginPath()
    ctx.arc(
        W / 2, 160,
        65, 0, Math.PI * 2
    )

    ctx.fillStyle = signo.color + '25'
    ctx.fill()

    ctx.strokeStyle = signo.color
    ctx.stroke()

    // Nombre abreviado: no depende
    // de una fuente de emojis.

    fuente(ctx, 48, true)

    ctx.fillStyle = signo.color

    ctx.fillText(
        signo.nombre.slice(0, 3).toUpperCase(),
        W / 2,
        177
    )

    fuente(ctx, 64, true)

    ctx.fillStyle = '#FFFFFF'

    ctx.fillText(
        signo.nombre.toUpperCase(),
        W / 2,
        300
    )

    fuente(ctx, 25)

    ctx.fillStyle = '#D0CDE0'

    ctx.fillText(
        signo.elemento +
        '  |  ' +
        signo.planeta,
        W / 2,
        345
    )

    fuente(ctx, 23)

    ctx.fillText(
        datos.fecha,
        W / 2,
        385
    )

    // Predicción general

    rectangulo(
        ctx,
        55, 420,
        890, 250, 25
    )

    ctx.fillStyle = '#FFFFFF0D'
    ctx.fill()

    ctx.textAlign = 'left'

    fuente(ctx, 30, true)

    ctx.fillStyle = signo.color

    ctx.fillText(
        'HORÓSCOPO ' +
        datos.titulo.toUpperCase(),
        85,
        465
    )

    fuente(ctx, 27)

    ctx.fillStyle = '#FFFFFF'

    textoAjustado(
        ctx,
        datos.general,
        85, 515,
        830, 35, 4
    )

    // Niveles recreativos

    const niveles = [
        ['Amor', datos.niveles.amor],
        ['Dinero', datos.niveles.dinero],
        ['Trabajo', datos.niveles.trabajo],
        ['Suerte', datos.niveles.suerte]
    ]

    let y = 725

    for (const [nombre, valor] of niveles) {

        dibujarBarra(
            ctx,
            nombre,
            valor,
            85, y,
            830,
            signo.color
        )

        y += 75
    }

    // Número y color

    const tarjetas = [
        {
            x: 55,
            titulo: 'NÚMERO DE LA SUERTE',
            valor: String(datos.numero)
        },
        {
            x: 510,
            titulo: 'COLOR DE LA SUERTE',
            valor: datos.color
        }
    ]

    for (const item of tarjetas) {

        rectangulo(
            ctx,
            item.x, 1030,
            435, 145, 25
        )

        ctx.fillStyle = '#FFFFFF10'
        ctx.fill()

        ctx.textAlign = 'center'

        fuente(ctx, 20, true)

        ctx.fillStyle = '#D0CDE0'

        ctx.fillText(
            item.titulo,
            item.x + 217,
            1070
        )

        fuente(ctx, 48, true)

        ctx.fillStyle = signo.color

        ctx.fillText(
            item.valor,
            item.x + 217,
            1135
        )
    }

    // Consejo

    ctx.textAlign = 'center'

    fuente(ctx, 23, true)

    ctx.fillStyle = signo.color

    ctx.fillText(
        'CONSEJO ASTRO',
        W / 2,
        1220
    )

    fuente(ctx, 24)

    ctx.fillStyle = '#FFFFFF'

    textoAjustado(
        ctx,
        datos.consejo,
        W / 2,
        1260,
        850, 30, 2
    )

    fuente(ctx, 20)

    ctx.fillStyle = '#A7A4BC'

    ctx.fillText(
        'Contenido recreativo',
        W / 2,
        1340
    )

    fuente(ctx, 24, true)

    ctx.fillStyle = signo.color

    ctx.fillText(
        'WHATSAPP-BOT',
        W / 2,
        1380
    )

    return sharp(
        canvas.toBuffer('image/png')
    )
        .jpeg({ quality: 88 })
        .toBuffer()
}

// ============================================================
// TARJETA DE COMPATIBILIDAD
// ============================================================

async function tarjetaCompatibilidad(
    a, b, datos
) {

    const W = 1000
    const H = 1150

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    fondoGalactico(
        ctx, W, H,
        '#FF6B9D',
        a.clave + b.clave
    )

    ctx.textAlign = 'center'

    fuente(ctx, 32, true)

    ctx.fillStyle = '#FF91B8'

    ctx.fillText(
        'COMPATIBILIDAD ZODIACAL',
        W / 2,
        90
    )

    fuente(ctx, 48, true)

    ctx.fillStyle = a.color

    ctx.fillText(
        a.nombre.toUpperCase(),
        W / 2,
        175
    )

    ctx.fillStyle = '#FFFFFF'

    fuente(ctx, 30, true)

    ctx.fillText(
        '+',
        W / 2,
        220
    )

    fuente(ctx, 48, true)

    ctx.fillStyle = b.color

    ctx.fillText(
        b.nombre.toUpperCase(),
        W / 2,
        280
    )

    // Círculo de compatibilidad

    ctx.lineWidth = 18

    ctx.beginPath()

    ctx.arc(
        500, 435, 110,
        0, Math.PI * 2
    )

    ctx.strokeStyle = '#35334C'
    ctx.stroke()

    ctx.beginPath()

    ctx.arc(
        500, 435, 110,
        -Math.PI / 2,
        -Math.PI / 2 +
        Math.PI * 2 * datos.total / 100
    )

    ctx.strokeStyle = '#FF6B9D'
    ctx.lineCap = 'round'
    ctx.stroke()

    fuente(ctx, 75, true)

    ctx.fillStyle = '#FFFFFF'

    ctx.fillText(
        datos.total + '%',
        500,
        450
    )

    fuente(ctx, 21)

    ctx.fillStyle = '#E0B8CC'

    ctx.fillText(
        'AFINIDAD RECREATIVA',
        500,
        490
    )

    const niveles = [
        ['Amor', datos.amor],
        ['Amistad', datos.amistad],
        ['Confianza', datos.confianza],
        ['Comunicación', datos.comunicacion],
        ['Química', datos.quimica]
    ]

    let y = 615

    for (const [nombre, valor] of niveles) {

        dibujarBarra(
            ctx,
            nombre,
            valor,
            85, y,
            830,
            '#FF6B9D'
        )

        y += 75
    }

    ctx.textAlign = 'center'

    fuente(ctx, 23)

    ctx.fillStyle = '#D0CDE0'

    ctx.fillText(
        'La compatibilidad real depende de las personas.',
        500,
        1030
    )

    fuente(ctx, 26, true)

    ctx.fillStyle = '#FF91B8'

    ctx.fillText(
        'WHATSAPP-BOT — ASTRO ULTRA',
        500,
        1100
    )

    return sharp(
        canvas.toBuffer('image/png')
    )
        .jpeg({ quality: 88 })
        .toBuffer()
}

// ============================================================
// MENÚ PRINCIPAL
// ============================================================

function menu(prefix) {

    return `
╭━━━〔 🔮 *ASTRO ULTRA V2* 〕━━━⬣
┃
┃ 🤖 WhatsApp-Bot
┃ 👑 Anónimo🐼
┃ 🌌 Sistema zodiacal
┃
┣━━〔 🔮 HORÓSCOPOS 〕━━┫
┃
┃ ${prefix}horoscopo aries
┃ ${prefix}horoscopo mañana leo
┃ ${prefix}horoscopo semanal libra
┃ ${prefix}horoscopo mensual tauro
┃ ${prefix}horoscopo todos
┃
┣━━〔 💘 COMPATIBILIDAD 〕━━┫
┃
┃ ${prefix}compatibilidad aries leo
┃ ${prefix}compatibilidad tauro virgo
┃
┣━━〔 🌠 INFORMACIÓN 〕━━┫
┃
┃ ${prefix}signo 31/12/1998
┃ ${prefix}zodiaco capricornio
┃ ${prefix}suerte piscis
┃
┣━━〔 💾 PERFIL PERSONAL 〕━━┫
┃
┃ ${prefix}misigno capricornio
┃ ${prefix}misigno 31/12/1998
┃ ${prefix}mihoroscopo
┃ ${prefix}mihoroscopo mañana
┃ ${prefix}misigno borrar
┃
┣━━〔 ♈ LOS 12 SIGNOS 〕━━┫
┃
${CLAVES.map(id =>
    '┃ ' +
    SIGNOS[id].emoji + ' ' +
    SIGNOS[id].nombre
).join('\n')}
┃
┣━━〔 ⚙️ SISTEMA 〕━━┫
┃
┃ 🎨 Tarjetas personalizadas
┃ 🌐 Consulta online diaria
┃ 🧠 Alternativa offline
┃ 💾 Memoria permanente
┃ 👑 Admins sin cooldown
┃ 🔑 Sin API Key
┃
╰━━━〔 🐼 WHATSAPP-BOT 〕━━━⬣

_Contenido astrológico recreativo._
`.trim()
}

// ============================================================
// FORMATO HORÓSCOPO
// ============================================================

function formatoHoroscopo(signo, datos) {

    return `
╭━━〔 ${signo.emoji} *${signo.nombre.toUpperCase()}* 〕━━╮
┃
┃ 📅 ${datos.fecha}
┃ 🌌 ${datos.titulo}
┃ 🌍 Elemento: ${signo.elemento}
┃ 🪐 Planeta: ${signo.planeta}
┃
┣━━〔 🔮 GENERAL 〕━━┫

${datos.general}

┣━━〔 ❤️ AMOR 〕━━┫

${datos.amor}

┣━━〔 💰 DINERO 〕━━┫

${datos.dinero}

┣━━〔 💼 TRABAJO 〕━━┫

${datos.trabajo}

┣━━〔 🌿 BIENESTAR 〕━━┫

${datos.bienestar}

┣━━〔 📊 ENERGÍAS 〕━━┫
┃
┃ ❤️ Amor: ${datos.niveles.amor}%
┃ ${barra(datos.niveles.amor)}
┃
┃ 💰 Dinero: ${datos.niveles.dinero}%
┃ ${barra(datos.niveles.dinero)}
┃
┃ 💼 Trabajo: ${datos.niveles.trabajo}%
┃ ${barra(datos.niveles.trabajo)}
┃
┃ 🍀 Suerte: ${datos.niveles.suerte}%
┃ ${barra(datos.niveles.suerte)}
┃
┣━━〔 🍀 TU SUERTE 〕━━┫
┃
┃ 🔢 Número: ${datos.numero}
┃ 🎨 Color: ${datos.color}
┃
┣━━〔 💌 CONSEJO 〕━━┫

${datos.consejo}

╰━━〔 🐼 WHATSAPP-BOT 〕━━╯

🌐 General: ${datos.fuente}
✨ Otras secciones y porcentajes recreativos.
`.trim()
}

// ============================================================
// ENVIAR HORÓSCOPO
// ============================================================

async function enviarHoroscopo(
    conn, m, signo, periodo
) {

    const datos = await obtenerHoroscopo(
        signo,
        periodo
    )

    const caption = formatoHoroscopo(
        signo,
        datos
    )

    let imagen = null

    if (CONFIG.imagenes) {

        try {

            imagen = await tarjetaHoroscopo(
                signo,
                datos
            )

        } catch (error) {

            console.error(
                '[ASTRO] Canvas:',
                error.message
            )
        }
    }

    if (imagen) {

        return conn.sendMessage(
            m.chat,
            {
                image: imagen,
                caption
            },
            {
                quoted: m
            }
        )
    }

    return conn.sendMessage(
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
// REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    try {

        await conn.sendMessage(
            m.chat,
            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )

    } catch {}
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text = '',
        command = '',
        usedPrefix = '.',
        isAdmin,
        isOwner,
        isROwner
    }
) => {

    if (!m.isGroup) return

    if (
        !String(m.chat || '')
            .endsWith('@g.us')
    ) {
        return
    }

    const comando = normalizar(command)
    const entrada = String(text || '').trim()

    const responder = contenido =>
        conn.sendMessage(
            m.chat,
            { text: contenido },
            { quoted: m }
        )

    const usuario = await obtenerUsuario(
        conn,
        m
    )

    if (!usuario) return

    const exento =
        isAdmin === true ||
        isOwner === true ||
        isROwner === true ||
        m.fromMe === true

    // ========================================================
    // MENÚ
    // ========================================================

    if (
        comando === 'astro' ||
        comando === 'menuastro' ||
        (
            comando === 'horoscopo' &&
            !entrada
        )
    ) {

        return responder(
            menu(usedPrefix)
        )
    }

    // ========================================================
    // GUARDAR SIGNO PERSONAL
    // ========================================================

    if (comando === 'misigno') {

        if (!entrada) {

            const guardado =
                database.usuarios[usuario]

            const signo = guardado
                ? obtenerSigno(guardado.signo)
                : null

            if (signo) {

                return responder(
                    `${signo.emoji} Tu signo guardado es *${signo.nombre}*.`
                )
            }

            return responder(
                '🔮 Guardá tu signo con:\n\n' +
                `${usedPrefix}misigno capricornio\n` +
                `${usedPrefix}misigno 31/12/1998`
            )
        }

        if (
            ['borrar', 'eliminar']
                .includes(normalizar(entrada))
        ) {

            delete database.usuarios[usuario]

            guardarBase()

            return responder(
                '🗑️ Tu signo guardado fue eliminado.'
            )
        }

        const signo =
            obtenerSigno(entrada) ||
            signoPorFecha(entrada)

        if (!signo) {

            return responder(
                '⚠️ Ingresá un signo o una fecha válida.'
            )
        }

        // Solo se guarda el signo.
        // No se almacena la fecha de nacimiento.

        database.usuarios[usuario] = {
            signo: signo.clave,
            actualizado: new Date().toISOString()
        }

        guardarBase()

        return responder(
            `💾 Signo guardado: ${signo.emoji} *${signo.nombre}*\n\n` +
            `Consultalo con ${usedPrefix}mihoroscopo`
        )
    }

    // ========================================================
    // VALIDAR CONSULTA
    // ========================================================

    let signo = null
    let segundoSigno = null
    let periodo = 'hoy'
    let todos = false

    if (comando === 'signo') {

        signo = signoPorFecha(entrada)

        if (!signo) {

            return responder(
                `⚠️ Ejemplo: ${usedPrefix}signo 31/12/1998`
            )
        }

    } else if (
        comando === 'compatibilidad' ||
        comando === 'compatibles'
    ) {

        const partes = normalizar(entrada)
            .replace(/[+|,]/g, ' ')
            .split(/\s+/)
            .filter(Boolean)

        if (partes.length !== 2) {

            return responder(
                `💘 Ejemplo: ${usedPrefix}compatibilidad aries capricornio`
            )
        }

        signo = obtenerSigno(partes[0])

        segundoSigno = obtenerSigno(
            partes[1]
        )

        if (!signo || !segundoSigno) {

            return responder(
                '⚠️ Ingresá dos signos zodiacales válidos.'
            )
        }

    } else if (comando === 'mihoroscopo') {

        const guardado =
            database.usuarios[usuario]

        signo = guardado
            ? obtenerSigno(guardado.signo)
            : null

        if (!signo) {

            return responder(
                `⚠️ Primero guardá tu signo con ${usedPrefix}misigno`
            )
        }

        if (entrada) {

            periodo = obtenerPeriodo(entrada)

            if (!periodo) {

                return responder(
                    '⚠️ Usá hoy, mañana, semanal o mensual.'
                )
            }
        }

    } else if (comando === 'horoscopo') {

        const partes = normalizar(entrada)
            .split(/\s+/)
            .filter(Boolean)

        if (
            partes.length === 1 &&
            partes[0] === 'todos'
        ) {

            todos = true

        } else if (partes.length === 1) {

            signo = obtenerSigno(partes[0])

        } else if (partes.length === 2) {

            const primero = obtenerPeriodo(
                partes[0]
            )

            const segundo = obtenerPeriodo(
                partes[1]
            )

            if (primero) {

                periodo = primero
                signo = obtenerSigno(partes[1])

            } else if (segundo) {

                periodo = segundo
                signo = obtenerSigno(partes[0])
            }
        }

    } else {

        signo = obtenerSigno(entrada)
    }

    if (!signo && !todos) {

        return responder(
            '⚠️ Signo no reconocido.\n\n' +
            `Usá ${usedPrefix}astro para ver el menú.`
        )
    }

    // ========================================================
    // COOLDOWN — ADMINS Y OWNERS EXENTOS
    // ========================================================

    const ahora = Date.now()

    for (const [id, tiempo] of cooldowns) {

        if (ahora - tiempo >= CONFIG.cooldown) {
            cooldowns.delete(id)
        }
    }

    for (const [id, tiempo] of avisos) {

        if (ahora - tiempo >= 15000) {
            avisos.delete(id)
        }
    }

    if (!exento) {

        const ultimo =
            cooldowns.get(usuario) || 0

        const restante =
            CONFIG.cooldown - (ahora - ultimo)

        if (restante > 0) {

            const claveAviso =
                m.chat + '|' + usuario

            if (!avisos.has(claveAviso)) {

                avisos.set(
                    claveAviso,
                    ahora
                )

                return responder(
                    '⏳ Los astros también descansan. ' +
                    `Esperá ${Math.ceil(restante / 1000)} segundos.`
                )
            }

            return reaccionar(
                conn,
                m,
                '⏳'
            )
        }
    }

    // ========================================================
    // PROTECCIÓN CONTRA PROCESOS SIMULTÁNEOS
    // ========================================================

    if (procesando.has(usuario)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return reaccionar(
            conn,
            m,
            '⏳'
        )
    }

    procesando.add(usuario)

    try {

        await reaccionar(
            conn,
            m,
            signo ? signo.emoji : '🔮'
        )

        // ====================================================
        // CALCULAR SIGNO / INFORMACIÓN ZODIACAL
        // ====================================================

        if (
            comando === 'signo' ||
            comando === 'zodiaco'
        ) {

            await responder(`
╭━━〔 ${signo.emoji} *${signo.nombre.toUpperCase()}* 〕━━╮
┃
┃ 📅 ${signo.fechas}
┃ 🌍 Elemento: ${signo.elemento}
┃ 🪐 Planeta: ${signo.planeta}
┃ 🌌 Modalidad: ${signo.modalidad}
┃
┣━━〔 💎 CUALIDADES 〕━━┫

${signo.cualidades}

┣━━〔 🌑 DEBILIDADES 〕━━┫

${signo.debilidades}

┣━━〔 💘 AFINIDADES 〕━━┫
┃
${signo.compatibles.map(id =>
    '┃ ' +
    SIGNOS[id].emoji + ' ' +
    SIGNOS[id].nombre
).join('\n')}
┃
╰━━〔 🐼 WHATSAPP-BOT 〕━━╯

_Interpretación astrológica tradicional._
`.trim())

        // ====================================================
        // COMPATIBILIDAD
        // ====================================================

        } else if (segundoSigno) {

            const datos = compatibilidad(
                signo,
                segundoSigno
            )

            const caption = `
╭━━〔 💘 *COMPATIBILIDAD* 〕━━╮
┃
┃ ${signo.emoji} ${signo.nombre}
┃ ❤️
┃ ${segundoSigno.emoji} ${segundoSigno.nombre}
┃
┃ 💞 Afinidad: *${datos.total}%*
┃
┣━━〔 📊 RESULTADOS 〕━━┫
┃
┃ ❤️ Amor: ${datos.amor}%
┃ ${barra(datos.amor)}
┃
┃ 🤝 Amistad: ${datos.amistad}%
┃ ${barra(datos.amistad)}
┃
┃ 🔐 Confianza: ${datos.confianza}%
┃ ${barra(datos.confianza)}
┃
┃ 💬 Comunicación: ${datos.comunicacion}%
┃ ${barra(datos.comunicacion)}
┃
┃ 🔥 Química: ${datos.quimica}%
┃ ${barra(datos.quimica)}
┃
┣━━〔 🔮 INTERPRETACIÓN 〕━━┫

${datos.descripcion}

╰━━〔 🐼 WHATSAPP-BOT 〕━━╯

_Porcentajes recreativos, no mediciones reales._
`.trim()

            let imagen = null

            if (CONFIG.imagenes) {

                try {

                    imagen =
                        await tarjetaCompatibilidad(
                            signo,
                            segundoSigno,
                            datos
                        )

                } catch (error) {

                    console.error(
                        '[ASTRO] Canvas:',
                        error.message
                    )
                }
            }

            if (imagen) {

                await conn.sendMessage(
                    m.chat,
                    {
                        image: imagen,
                        caption
                    },
                    {
                        quoted: m
                    }
                )

            } else {

                await responder(caption)
            }

        // ====================================================
        // SUERTE
        // ====================================================

        } else if (comando === 'suerte') {

            const datos = generarPrediccion(
                signo,
                'hoy'
            )

            await responder(`
╭━━〔 🍀 *SUERTE ZODIACAL* 〕━━╮
┃
┃ ${signo.emoji} ${signo.nombre}
┃ 📅 ${datos.fecha}
┃
┃ 🔢 Número: *${datos.numero}*
┃ 🎨 Color: *${datos.color}*
┃ 🍀 Suerte: *${datos.niveles.suerte}%*
┃
┃ ${barra(datos.niveles.suerte)}
┃
┣━━〔 💌 CONSEJO 〕━━┫

${datos.consejo}

╰━━〔 🐼 WHATSAPP-BOT 〕━━╯

_Resultado recreativo._
`.trim())

        // ====================================================
        // LOS 12 SIGNOS
        // Un solo mensaje, sin spam.
        // ====================================================

        } else if (todos) {

            const resultados = []

            for (const clave of CLAVES) {

                const actual =
                    obtenerSigno(clave)

                const datos =
                    generarPrediccion(
                        actual,
                        'hoy'
                    )

                resultados.push(
                    `${actual.emoji} *${actual.nombre}*\n` +
                    `${datos.general}\n` +
                    `🍀 Suerte: ${datos.niveles.suerte}%`
                )
            }

            await responder(`
╭━━〔 🌌 *LOS 12 SIGNOS* 〕━━╮

📅 ${fechaBonita()}

${resultados.join('\n\n')}

╰━━〔 🐼 WHATSAPP-BOT 〕━━╯

_Resumen recreativo generado localmente._
`.trim())

        // ====================================================
        // HORÓSCOPO COMPLETO
        // ====================================================

        } else {

            await enviarHoroscopo(
                conn,
                m,
                signo,
                periodo
            )
        }

        if (!exento) {

            cooldowns.set(
                usuario,
                Date.now()
            )
        }

        await reaccionar(
            conn,
            m,
            '🌠'
        )

    } catch (error) {

        console.error(
            '[ASTRO ULTRA] ERROR:',
            error.message
        )

        if (
            error.output &&
            error.output.statusCode === 428
        ) {
            return
        }

        await reaccionar(
            conn,
            m,
            '❌'
        )

        try {

            await responder(
                '⚠️ No pude completar la consulta zodiacal. Intentá nuevamente.'
            )

        } catch {}

    } finally {

        procesando.delete(usuario)
    }
}

// ============================================================
// REGISTRO DEL PLUGIN
// ============================================================

handler.help = [
    'astro',
    'horoscopo <signo>',
    'horoscopo mañana <signo>',
    'horoscopo semanal <signo>',
    'horoscopo mensual <signo>',
    'horoscopo todos',
    'signo <fecha>',
    'zodiaco <signo>',
    'compatibilidad <signo> <signo>',
    'suerte <signo>',
    'misigno <signo>',
    'mihoroscopo'
]

handler.tags = ['entretenimiento']

handler.command =
    /^(astro|menuastro|horoscopo|horóscopo|signo|zodiaco|compatibilidad|compatibles|suerte|misigno|mihoroscopo)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

console.log(
    '[ASTRO ULTRA V2] Sistema zodiacal cargado.'
)

export default handler
