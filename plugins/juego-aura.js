
/**
 * ============================================================
 * WHATSAPP-BOT — AURA PRO ULTRA V2.2
 * Mystic Mention Edition
 * ============================================================
 * 10 auras normales.
 * 4 auras exclusivas para owners.
 * 5 atributos de poder.
 * 7 rangos de clasificación.
 * Historial permanente.
 * Imagen con mención real.
 * Compatible con PN y LID.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown de juego.
 * Sin registros de consola.
 * Exclusivamente en grupos.
 * ============================================================
 */

import fs from 'node:fs'
import path from 'node:path'
import { randomInt } from 'node:crypto'
import { createRequire } from 'node:module'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '2.2 ULTRA',
    archivo: './database/aura.json',
    maxHistorial: 10,
    maxConcurrent: 3,
    cooldownAviso: 15000,
    width: 1000,
    height: 1450
}

const require = createRequire(import.meta.url)
const procesando = new Set()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'AuraRoboto')) {
        FUENTE = 'AuraRoboto'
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

async function avisarDesactivados(m, conn, prefijo = '.') {

    const ahora = Date.now()

    // Limpiar avisos antiguos.

    for (const [chat, tiempo] of avisos) {
        if (ahora - tiempo >= CONFIG.cooldownAviso) {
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
    } catch (error) {}
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function cargarBase() {

    if (!fs.existsSync(CONFIG.archivo)) {
        return {}
    }

    const contenido = fs.readFileSync(
        CONFIG.archivo,
        'utf8'
    )

    if (!contenido.trim()) return {}

    const datos = JSON.parse(contenido)

    if (
        !datos ||
        typeof datos !== 'object' ||
        Array.isArray(datos)
    ) {
        throw new Error('INVALID_DATABASE')
    }

    return datos
}

function guardarBase(datos) {

    fs.mkdirSync(
        path.dirname(CONFIG.archivo),
        { recursive: true }
    )

    const temporal = CONFIG.archivo + '.tmp'

    fs.writeFileSync(
        temporal,
        JSON.stringify(datos, null, 2),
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

function guardarResultado(who, registro) {

    const db = cargarBase()

    if (
        !db[who] ||
        typeof db[who] !== 'object'
    ) {
        db[who] = {
            resultados: []
        }
    }

    if (!Array.isArray(db[who].resultados)) {
        db[who].resultados = []
    }

    db[who].ultimoResultado = registro

    db[who].resultados.push(registro)

    db[who].resultados =
        db[who].resultados.slice(
            -CONFIG.maxHistorial
        )

    guardarBase(db)
}

// ============================================================
// 👤 IDENTIDAD PN Y LID
// ============================================================

function normalizarJid(jid = '') {

    return String(jid)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')
}

async function resolverIdentidad(conn, jid) {

    const id = normalizarJid(jid)

    if (!id.endsWith('@lid')) {
        return id
    }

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
                return normalizarJid(pn)
            }
        }
    } catch (error) {}

    return id
}

// ============================================================
// 👑 OWNERS
// ============================================================

function obtenerOwners() {

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    return owners.map(owner => {

        const valor = Array.isArray(owner)
            ? owner[0]
            : owner

        if (!valor) return ''

        const id = normalizarJid(valor)

        if (id.includes('@')) {
            return id
        }

        const numero = id.replace(/[^0-9]/g, '')

        return numero
            ? numero + '@s.whatsapp.net'
            : ''

    }).filter(Boolean)
}

async function comprobarOwner(
    conn,
    m,
    who,
    isOwner,
    isROwner
) {

    const objetivo =
        await resolverIdentidad(conn, who)

    const autor =
        await resolverIdentidad(conn, m.sender)

    if (
        objetivo === autor &&
        (isOwner === true || isROwner === true)
    ) {
        return true
    }

    const owners = obtenerOwners()

    for (const owner of owners) {

        if (
            owner === normalizarJid(who) ||
            owner === objetivo
        ) {
            return true
        }

        const resuelto =
            await resolverIdentidad(conn, owner)

        if (resuelto === objetivo) {
            return true
        }
    }

    return false
}

// ============================================================
// 🔮 AURAS NORMALES
// ============================================================

const AURAS = [

    {
        id: 'fuego',
        nombre: 'Aura de Fuego',
        emoji: '🔥',
        color: 'Rojo Carmesí',
        principal: '#FF3D00',
        secundario: '#FFCA65',
        fondo: '#280A06',
        descripcion:
            'Una energía intensa, impulsiva y difícil de detener.'
    },

    {
        id: 'hielo',
        nombre: 'Aura de Hielo',
        emoji: '❄️',
        color: 'Azul Glacial',
        principal: '#38BDF8',
        secundario: '#CFFAFE',
        fondo: '#071E35',
        descripcion:
            'Una presencia fría, calculadora y misteriosamente tranquila.'
    },

    {
        id: 'electrica',
        nombre: 'Aura Eléctrica',
        emoji: '⚡',
        color: 'Amarillo Neón',
        principal: '#FACC15',
        secundario: '#FEF9C3',
        fondo: '#292405',
        descripcion:
            'Energía rápida, impredecible y llena de intensidad.'
    },

    {
        id: 'cosmica',
        nombre: 'Aura Cósmica',
        emoji: '🌌',
        color: 'Violeta Cósmico',
        principal: '#A855F7',
        secundario: '#E9D5FF',
        fondo: '#180A35',
        descripcion:
            'Una energía extraña que parece venir de otro universo.'
    },

    {
        id: 'lunar',
        nombre: 'Aura Lunar',
        emoji: '🌙',
        color: 'Plata Lunar',
        principal: '#CBD5E1',
        secundario: '#F8FAFC',
        fondo: '#101B35',
        descripcion:
            'Una presencia tranquila, misteriosa y difícil de descifrar.'
    },

    {
        id: 'solar',
        nombre: 'Aura Solar',
        emoji: '☀️',
        color: 'Dorado Solar',
        principal: '#FFB000',
        secundario: '#FFF1A6',
        fondo: '#302008',
        descripcion:
            'Una energía brillante que destaca incluso entre los demás.'
    },

    {
        id: 'sombria',
        nombre: 'Aura Sombría',
        emoji: '🌑',
        color: 'Negro Abismal',
        principal: '#64748B',
        secundario: '#CBD5E1',
        fondo: '#08090F',
        descripcion:
            'Una energía silenciosa, profunda y bastante intimidante.'
    },

    {
        id: 'espiritual',
        nombre: 'Aura Espiritual',
        emoji: '🔮',
        color: 'Violeta Místico',
        principal: '#D946EF',
        secundario: '#F5D0FE',
        fondo: '#250B35',
        descripcion:
            'Una energía misteriosa relacionada con la intuición y la percepción.'
    },

    {
        id: 'acuatica',
        nombre: 'Aura Acuática',
        emoji: '🌊',
        color: 'Azul Oceánico',
        principal: '#06B6D4',
        secundario: '#A5F3FC',
        fondo: '#052735',
        descripcion:
            'Una energía adaptable que puede cambiar según la situación.'
    },

    {
        id: 'natural',
        nombre: 'Aura Natural',
        emoji: '🌿',
        color: 'Verde Esmeralda',
        principal: '#10B981',
        secundario: '#BBF7D0',
        fondo: '#05291E',
        descripcion:
            'Una energía equilibrada, estable y conectada con la naturaleza.'
    }
]

// ============================================================
// 👑 AURAS EXCLUSIVAS PARA OWNERS
// ============================================================

const AURAS_OWNER = [

    {
        id: 'imperial',
        nombre: 'Aura Imperial',
        emoji: '👑',
        color: 'Dorado Imperial',
        principal: '#FFD700',
        secundario: '#FFF3B0',
        fondo: '#302008',
        descripcion:
            'Una energía dominante que parece estar por encima de las demás.'
    },

    {
        id: 'divina',
        nombre: 'Aura Divina',
        emoji: '✨',
        color: 'Blanco Celestial',
        principal: '#F8FAFC',
        secundario: '#DDEBFF',
        fondo: '#17243C',
        descripcion:
            'Una energía extremadamente rara, brillante y poderosa.'
    },

    {
        id: 'absoluta',
        nombre: 'Aura Absoluta',
        emoji: '💠',
        color: 'Cristal Supremo',
        principal: '#67E8F9',
        secundario: '#F0ABFC',
        fondo: '#111B35',
        descripcion:
            'Una energía fuera de los parámetros normales.'
    },

    {
        id: 'vacio',
        nombre: 'Aura del Vacío',
        emoji: '🕳️',
        color: 'Negro Absoluto',
        principal: '#9333EA',
        secundario: '#C4B5FD',
        fondo: '#050309',
        descripcion:
            'Una energía inexplicable que parece absorber todo a su alrededor.'
    }
]

// ============================================================
// ⚡ ATRIBUTOS
// ============================================================

const ATRIBUTOS = [
    'Poder',
    'Energía',
    'Velocidad',
    'Control',
    'Presencia'
]

// ============================================================
// 🏆 RANGOS
// ============================================================

const RANGOS = [

    {
        min: 95,
        nombre: 'ABSOLUTA',
        color: '#FFD700'
    },

    {
        min: 90,
        nombre: 'SUPREMA',
        color: '#67E8F9'
    },

    {
        min: 80,
        nombre: 'LEGENDARIA',
        color: '#FFB000'
    },

    {
        min: 70,
        nombre: 'ÉPICA',
        color: '#C084FC'
    },

    {
        min: 60,
        nombre: 'RARA',
        color: '#60A5FA'
    },

    {
        min: 45,
        nombre: 'INUSUAL',
        color: '#34D399'
    },

    {
        min: 0,
        nombre: 'COMÚN',
        color: '#CBD5E1'
    }
]

function clasificar(promedio) {

    return RANGOS.find(
        rango => promedio >= rango.min
    )
}

// ============================================================
// ✨ FRASES PERSONALIZADAS
// ============================================================

const FRASES = [

    'Tu energía no pasa desapercibida.',
    'Hay algo diferente en tu aura.',
    'Tu energía parece venir de otro lugar.',
    'Definitivamente hay algo interesante en vos.',
    'Tu presencia tiene una energía especial.',
    'Misterioso, tranquilo y difícil de leer.',
    'Tu aura está por encima de lo normal.',
    'Mucha energía acumulada. Cuidado.',
    'Tu aura está bastante cargada hoy.',
    'Hay más en vos de lo que parece.',
    'Tu presencia destaca entre los demás.',
    'El universo esconde grandes misterios.',
    'Una nueva energía está despertando.',
    'El equilibrio es la clave del poder.',
    'Tu poder todavía puede evolucionar.',
    'Las estrellas parecen estar de tu lado.',
    'Una energía imposible de ignorar.',
    'El verdadero poder está por despertar.',
    'Tu aura tiene su propia historia.',
    'El misterio forma parte de tu poder.'
]

// ============================================================
// 📊 GENERAR ESTADÍSTICAS
// ============================================================

function generarEstadisticas() {

    const resultado = {}

    for (const atributo of ATRIBUTOS) {

        resultado[atributo] =
            randomInt(0, 101)
    }

    const total = ATRIBUTOS.reduce(
        (suma, atributo) =>
            suma + resultado[atributo],
        0
    )

    return {
        resultado,
        promedio: Math.floor(
            total / ATRIBUTOS.length
        )
    }
}

// ============================================================
// 🎨 UTILIDADES CANVAS
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()
    ctx.moveTo(x + r, y)

    ctx.arcTo(
        x + w, y,
        x + w, y + h, r
    )

    ctx.arcTo(
        x + w, y + h,
        x, y + h, r
    )

    ctx.arcTo(
        x, y + h,
        x, y, r
    )

    ctx.arcTo(
        x, y,
        x + w, y, r
    )

    ctx.closePath()
}

function texto(
    ctx,
    contenido,
    x,
    y,
    size,
    color,
    ancho = 850,
    alineacion = 'center'
) {

    contenido = String(contenido)

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = alineacion
    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 14
    ) {
        size -= 2
        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color
    ctx.fillText(contenido, x, y, ancho)
}

function textoMultilinea(
    ctx,
    contenido,
    x,
    y,
    ancho,
    size,
    color,
    interlineado
) {

    ctx.font = `${size}px ${FUENTE}`
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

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
            ctx.measureText(prueba).width > ancho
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

    lineas.forEach((item, i) => {

        ctx.fillText(
            item,
            x,
            y + i * interlineado,
            ancho
        )
    })
}

function circulo(ctx, x, y, radio, color) {

    ctx.beginPath()

    ctx.arc(
        x, y, radio,
        0, Math.PI * 2
    )

    ctx.fillStyle = color
    ctx.fill()
}

function linea(
    ctx,
    x1,
    y1,
    x2,
    y2,
    color,
    ancho = 4
) {

    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)

    ctx.strokeStyle = color
    ctx.lineWidth = ancho
    ctx.lineCap = 'round'
    ctx.stroke()
}

// ============================================================
// 🌌 FONDO MÍSTICO
// ============================================================

function dibujarFondo(ctx, W, H, aura) {

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, '#05060C')
    fondo.addColorStop(0.5, aura.fondo)
    fondo.addColorStop(1, '#070810')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    const brillo = ctx.createRadialGradient(
        W / 2, 390, 0,
        W / 2, 390, 650
    )

    brillo.addColorStop(
        0,
        aura.principal + '40'
    )

    brillo.addColorStop(
        0.5,
        aura.principal + '15'
    )

    brillo.addColorStop(
        1,
        aura.principal + '00'
    )

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    // Partículas de energía.

    for (let i = 0; i < 220; i++) {

        ctx.globalAlpha =
            randomInt(10, 65) / 100

        circulo(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(1, 6),
            i % 3 === 0
                ? aura.secundario
                : aura.principal
        )
    }

    ctx.globalAlpha = 1

    // Líneas decorativas.

    for (let i = 0; i < 12; i++) {

        ctx.beginPath()

        ctx.moveTo(
            0,
            100 + i * 130
        )

        ctx.lineTo(
            W,
            500 + i * 130
        )

        ctx.strokeStyle =
            aura.principal + '08'

        ctx.lineWidth = 2
        ctx.stroke()
    }
}

// ============================================================
// 🔮 SÍMBOLOS VECTORIALES
// ============================================================

function dibujarSimbolo(
    ctx,
    aura,
    x,
    y,
    escala = 1
) {

    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    ctx.fillStyle = aura.principal
    ctx.strokeStyle = aura.secundario
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'

    ctx.shadowColor = aura.principal
    ctx.shadowBlur = 35

    switch (aura.id) {

        // 🔥 FUEGO

        case 'fuego':

            ctx.beginPath()
            ctx.moveTo(0, -100)

            ctx.bezierCurveTo(
                90, -30,
                10, -10,
                75, 35
            )

            ctx.bezierCurveTo(
                110, 125,
                -100, 125,
                -75, 25
            )

            ctx.bezierCurveTo(
                -60, -15,
                -15, -20,
                0, -100
            )

            ctx.closePath()
            ctx.fill()

            ctx.fillStyle = aura.secundario

            ctx.beginPath()
            ctx.moveTo(0, -5)

            ctx.quadraticCurveTo(
                55, 55,
                0, 85
            )

            ctx.quadraticCurveTo(
                -55, 55,
                0, -5
            )

            ctx.fill()

            break

        // ❄️ HIELO

        case 'hielo':

            for (let i = 0; i < 6; i++) {

                ctx.save()

                ctx.rotate(
                    i * Math.PI / 3
                )

                linea(
                    ctx,
                    0, 0,
                    0, -90,
                    aura.secundario,
                    8
                )

                linea(
                    ctx,
                    0, -55,
                    -25, -75,
                    aura.principal,
                    6
                )

                linea(
                    ctx,
                    0, -55,
                    25, -75,
                    aura.principal,
                    6
                )

                ctx.restore()
            }

            break

        // ⚡ ELÉCTRICA

        case 'electrica':

            ctx.beginPath()

            ctx.moveTo(15, -105)
            ctx.lineTo(-70, 15)
            ctx.lineTo(-5, 15)
            ctx.lineTo(-25, 105)
            ctx.lineTo(75, -20)
            ctx.lineTo(10, -20)

            ctx.closePath()
            ctx.fill()

            break

        // 🌌 CÓSMICA

        case 'cosmica':

            for (let i = 0; i < 3; i++) {

                ctx.save()

                ctx.rotate(
                    i * Math.PI / 3
                )

                ctx.beginPath()

                ctx.ellipse(
                    0, 0,
                    105, 35,
                    0, 0,
                    Math.PI * 2
                )

                ctx.strokeStyle = aura.secundario
                ctx.lineWidth = 5
                ctx.stroke()

                ctx.restore()
            }

            circulo(
                ctx,
                0, 0, 35,
                aura.principal
            )

            break

        // 🌙 LUNAR

        case 'lunar':

            ctx.beginPath()

            ctx.arc(
                0, 0, 85,
                0, Math.PI * 2
            )

            ctx.fill()

            ctx.shadowBlur = 0

            circulo(
                ctx,
                35, -25, 77,
                aura.fondo
            )

            break

        // ☀️ SOLAR

        case 'solar':

            for (let i = 0; i < 12; i++) {

                const angulo =
                    i * Math.PI / 6

                linea(
                    ctx,
                    Math.cos(angulo) * 70,
                    Math.sin(angulo) * 70,
                    Math.cos(angulo) * 105,
                    Math.sin(angulo) * 105,
                    aura.secundario,
                    8
                )
            }

            circulo(
                ctx,
                0, 0, 55,
                aura.principal
            )

            break

        // 🌑 SOMBRÍA Y VACÍO

        case 'sombria':
        case 'vacio':

            for (let i = 0; i < 4; i++) {

                ctx.beginPath()

                ctx.arc(
                    0, 0,
                    55 + i * 13,
                    i * 0.8,
                    Math.PI * 1.7 + i * 0.8
                )

                ctx.strokeStyle =
                    aura.principal

                ctx.lineWidth = 9 - i

                ctx.stroke()
            }

            circulo(
                ctx,
                0, 0, 48,
                '#030307'
            )

            break

        // 🔮 ESPIRITUAL

        case 'espiritual':

            circulo(
                ctx,
                0, -10, 75,
                aura.principal
            )

            circulo(
                ctx,
                -25, -35, 20,
                aura.secundario + '90'
            )

            ctx.beginPath()

            ctx.moveTo(-45, 65)
            ctx.lineTo(45, 65)
            ctx.lineTo(65, 95)
            ctx.lineTo(-65, 95)

            ctx.closePath()

            ctx.fillStyle = aura.secundario
            ctx.fill()

            break

        // 🌊 ACUÁTICA

        case 'acuatica':

            ctx.beginPath()
            ctx.moveTo(0, -100)

            ctx.bezierCurveTo(
                20, -55,
                85, 5,
                75, 45
            )

            ctx.bezierCurveTo(
                65, 120,
                -65, 120,
                -75, 45
            )

            ctx.bezierCurveTo(
                -85, 5,
                -20, -55,
                0, -100
            )

            ctx.closePath()
            ctx.fill()

            ctx.beginPath()

            ctx.arc(
                0, 20, 40,
                0.3, 2.6
            )

            ctx.stroke()

            break

        // 🌿 NATURAL

        case 'natural':

            ctx.beginPath()

            ctx.moveTo(-65, 70)

            ctx.quadraticCurveTo(
                -100, -90,
                90, -90
            )

            ctx.quadraticCurveTo(
                90, 90,
                -65, 70
            )

            ctx.closePath()
            ctx.fill()

            linea(
                ctx,
                -75, 90,
                50, -50,
                aura.secundario,
                7
            )

            break

        // 👑 IMPERIAL

        case 'imperial':

            ctx.beginPath()

            ctx.moveTo(-95, -45)
            ctx.lineTo(-45, -5)
            ctx.lineTo(0, -95)
            ctx.lineTo(45, -5)
            ctx.lineTo(95, -45)
            ctx.lineTo(70, 70)
            ctx.lineTo(-70, 70)

            ctx.closePath()
            ctx.fill()

            for (const px of [-45, 0, 45]) {

                circulo(
                    ctx,
                    px, 40, 10,
                    '#FFFFFF'
                )
            }

            break

        // ✨ DIVINA

        case 'divina':

            for (let i = 0; i < 16; i++) {

                const angulo =
                    i * Math.PI / 8

                linea(
                    ctx,
                    Math.cos(angulo) * 45,
                    Math.sin(angulo) * 45,
                    Math.cos(angulo) * 105,
                    Math.sin(angulo) * 105,
                    aura.principal,
                    5
                )
            }

            circulo(
                ctx,
                0, 0, 45,
                '#FFFFFF'
            )

            break

        // 💠 ABSOLUTA

        case 'absoluta':

            ctx.beginPath()

            ctx.moveTo(0, -105)
            ctx.lineTo(80, -25)
            ctx.lineTo(55, 65)
            ctx.lineTo(0, 105)
            ctx.lineTo(-55, 65)
            ctx.lineTo(-80, -25)

            ctx.closePath()
            ctx.fill()
            ctx.stroke()

            linea(
                ctx,
                0, -105,
                0, 105,
                aura.secundario,
                5
            )

            linea(
                ctx,
                -80, -25,
                80, -25,
                aura.secundario,
                5
            )

            break

        default:

            circulo(
                ctx,
                0, 0, 70,
                aura.principal
            )
    }

    ctx.restore()
}

// ============================================================
// 🌌 CÍRCULO DE ENERGÍA
// ============================================================

function dibujarAura(ctx, aura, x, y) {

    ctx.save()

    const resplandor =
        ctx.createRadialGradient(
            x, y, 10,
            x, y, 220
        )

    resplandor.addColorStop(
        0,
        aura.principal + '65'
    )

    resplandor.addColorStop(
        1,
        aura.principal + '00'
    )

    ctx.fillStyle = resplandor

    ctx.fillRect(
        x - 220,
        y - 220,
        440,
        440
    )

    for (let i = 0; i < 4; i++) {

        ctx.beginPath()

        ctx.arc(
            x, y,
            115 + i * 15,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle =
            aura.principal + '45'

        ctx.lineWidth =
            i === 0 ? 4 : 2

        ctx.stroke()
    }

    // Marcas del círculo exterior.

    for (let i = 0; i < 36; i++) {

        const angulo =
            i * Math.PI / 18

        const interior =
            i % 3 === 0 ? 155 : 165

        linea(
            ctx,
            x + Math.cos(angulo) * interior,
            y + Math.sin(angulo) * interior,
            x + Math.cos(angulo) * 175,
            y + Math.sin(angulo) * 175,
            aura.secundario + '80',
            3
        )
    }

    dibujarSimbolo(
        ctx,
        aura,
        x,
        y,
        0.95
    )

    ctx.restore()
}

// ============================================================
// 📊 BARRAS DE ATRIBUTOS
// ============================================================

function dibujarAtributo(
    ctx,
    nombre,
    valor,
    y,
    aura
) {

    texto(
        ctx,
        nombre.toUpperCase(),
        85, y, 25,
        '#FFFFFF',
        400,
        'left'
    )

    texto(
        ctx,
        `${valor}%`,
        915, y, 27,
        aura.secundario,
        130,
        'right'
    )

    const total = 25

    const llenas = Math.round(
        valor / 100 * total
    )

    const gradiente =
        ctx.createLinearGradient(
            85, 0, 915, 0
        )

    gradiente.addColorStop(
        0,
        aura.principal
    )

    gradiente.addColorStop(
        1,
        aura.secundario
    )

    for (let i = 0; i < total; i++) {

        const x = 85 + i * 33.2

        rectangulo(
            ctx,
            x,
            y + 22,
            27,
            22,
            5
        )

        ctx.fillStyle = i < llenas
            ? gradiente
            : '#FFFFFF12'

        ctx.fill()
    }
}

// ============================================================
// 🎨 GENERAR TARJETA COMPLETA
// ============================================================

function crearImagen(
    nombre,
    aura,
    resultado,
    promedio,
    rango,
    frase,
    especial
) {

    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    dibujarFondo(
        ctx,
        W,
        H,
        aura
    )

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    const marco =
        ctx.createLinearGradient(
            0, 0, W, H
        )

    marco.addColorStop(0, aura.principal)
    marco.addColorStop(0.5, aura.secundario)
    marco.addColorStop(1, aura.principal)

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        45
    )

    ctx.strokeStyle = marco
    ctx.lineWidth = 5
    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        'AURA PRO ULTRA',
        500, 80, 56,
        '#FFFFFF'
    )

    texto(
        ctx,
        especial
            ? 'OWNER • EXCLUSIVE EDITION'
            : 'MYSTIC EDITION',
        500, 132, 25,
        aura.secundario
    )

    // ========================================================
    // NOMBRE DEL PARTICIPANTE
    // ========================================================

    rectangulo(
        ctx,
        100, 160,
        800, 65,
        20
    )

    ctx.fillStyle = '#FFFFFF10'
    ctx.fill()

    texto(
        ctx,
        nombre.toUpperCase(),
        500, 192, 38,
        '#FFFFFF',
        740
    )

    // ========================================================
    // SÍMBOLO DEL AURA
    // ========================================================

    dibujarAura(
        ctx,
        aura,
        500,
        420
    )

    // ========================================================
    // NOMBRE Y COLOR DEL AURA
    // ========================================================

    texto(
        ctx,
        aura.nombre.toUpperCase(),
        500, 630, 53,
        aura.secundario
    )

    texto(
        ctx,
        aura.color.toUpperCase(),
        500, 680, 24,
        '#D5D5E5'
    )

    // ========================================================
    // RANGO Y PORCENTAJE
    // ========================================================

    rectangulo(
        ctx,
        65, 720,
        870, 110,
        25
    )

    ctx.fillStyle = '#FFFFFF10'
    ctx.fill()

    ctx.strokeStyle =
        rango.color + '70'

    ctx.lineWidth = 2
    ctx.stroke()

    texto(
        ctx,
        `${promedio}%`,
        275, 775, 76,
        '#FFFFFF',
        350
    )

    linea(
        ctx,
        500, 740,
        500, 810,
        '#FFFFFF25',
        2
    )

    texto(
        ctx,
        'RANGO',
        715, 750, 20,
        '#D5D5E5'
    )

    texto(
        ctx,
        rango.nombre,
        715, 790, 40,
        rango.color,
        350
    )

    // ========================================================
    // ESTADÍSTICAS DE ENERGÍA
    // ========================================================

    texto(
        ctx,
        'ESTADÍSTICAS DE ENERGÍA',
        500, 875, 30,
        aura.secundario
    )

    ATRIBUTOS.forEach(
        (atributo, i) => {

            dibujarAtributo(
                ctx,
                atributo,
                resultado[atributo],
                925 + i * 70,
                aura
            )
        }
    )

    // ========================================================
    // DESCRIPCIÓN DEL AURA
    // ========================================================

    rectangulo(
        ctx,
        65, 1265,
        870, 90,
        20
    )

    ctx.fillStyle = '#FFFFFF10'
    ctx.fill()

    textoMultilinea(
        ctx,
        aura.descripcion,
        500,
        1290,
        800,
        24,
        '#FFFFFF',
        30
    )

    // ========================================================
    // FRASE FINAL
    // ========================================================

    texto(
        ctx,
        frase,
        500, 1380, 25,
        aura.secundario,
        850
    )

    texto(
        ctx,
        'WHATSAPP-BOT • RESULTADO ALEATORIO',
        500, 1410, 17,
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
        isOwner,
        isROwner,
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
    // 🛡️ CONTROL DE EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (procesando.has(m.sender)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {
        return
    }

    procesando.add(m.sender)

    try {

        // ====================================================
        // 👤 OBTENER PARTICIPANTE
        // Prioridad: mencionado > citado > autor.
        // ====================================================

        const who =
            (m.mentionedJid && m.mentionedJid[0]) ||
            (m.quoted && m.quoted.sender) ||
            m.sender

        if (!who) return

        // ====================================================
        // 🔧 NORMALIZAR MENCIÓN PN Y LID
        // ====================================================

        let jidMencion = normalizarJid(who)

        if (typeof conn.decodeJid === 'function') {

            try {

                const decoded =
                    await conn.decodeJid(who)

                if (decoded) {

                    const candidato =
                        normalizarJid(decoded)

                    if (
                        /^\d+@(s\.whatsapp\.net|lid)$/
                            .test(candidato)
                    ) {
                        jidMencion = candidato
                    }
                }

            } catch (error) {}
        }

        if (
            !/^\d+@(s\.whatsapp\.net|lid)$/
                .test(jidMencion)
        ) {
            return
        }

        // ====================================================
        // 👤 OBTENER NOMBRE
        // ====================================================

        let nombre = 'Participante'

        try {

            if (
                typeof conn.getName === 'function'
            ) {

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

        // Evitar números o LID dentro de la imagen.

        if (
            !nombre ||
            /^\+?[\d\s-]+$/.test(nombre) ||
            nombre.includes('@lid') ||
            nombre.includes('@s.whatsapp.net')
        ) {
            nombre = 'Participante'
        }

        // ====================================================
        // 👑 COMPROBAR SI EL PARTICIPANTE ES OWNER
        // ====================================================

        const owner =
            await comprobarOwner(
                conn,
                m,
                who,
                isOwner,
                isROwner
            )

        // ====================================================
        // 🎮 SEGUNDA COMPROBACIÓN DE JUEGOS
        // Evitar generar imágenes si fueron desactivados
        // mientras se consultaba la identidad.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🔮 SELECCIONAR AURA ALEATORIA
        // ====================================================

        const lista = owner
            ? [
                ...AURAS,
                ...AURAS_OWNER
            ]
            : AURAS

        const aura =
            lista[randomInt(lista.length)]

        const especial =
            AURAS_OWNER.some(
                item => item.id === aura.id
            )

        // ====================================================
        // 📊 GENERAR ESTADÍSTICAS
        // ====================================================

        const {
            resultado,
            promedio
        } = generarEstadisticas()

        const rango =
            clasificar(promedio)

        const frase =
            FRASES[randomInt(FRASES.length)]

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        const imagen = crearImagen(
            nombre,
            aura,
            resultado,
            promedio,
            rango,
            frase,
            especial
        )

        // ====================================================
        // 💾 REGISTRO COMPATIBLE CON LA BASE ORIGINAL
        // ====================================================

        const registro = {

            aura: aura.nombre,

            emoji: aura.emoji,

            color: aura.color,

            atributos: resultado,

            promedio,

            rango: rango.nombre,

            especial,

            fecha: new Date().toISOString()
        }

        // ====================================================
        // 🔔 MENCIÓN REAL — PN Y LID
        // ====================================================

        const mention =
            '@' + jidMencion.split('@')[0]

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIÓN
        // Un único mensaje.
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption: `${aura.emoji} ${mention}`,

                mentions: [jidMencion]
            },
            {
                quoted: m
            }
        )

        // ====================================================
        // 💾 GUARDAR HISTORIAL DESPUÉS DEL ENVÍO
        // ====================================================

        try {

            guardarResultado(
                who,
                registro
            )

        } catch (error) {}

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

handler.command =
    /^(aura|aurapro|testaura|energia|energy)$/i

handler.help = [
    'aura',
    'aura @usuario',
    'aurapro',
    'testaura',
    'energia',
    'energy'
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

export default handler
