/**
 * WHATSAPP-BOT — SALIR ULTRA V2
 * Royal Security Edition
 *
 * Exclusivo para global.owner
 * Compatible con PN / LID
 * Despedida premium
 * 20 descansos aleatorios
 * Imagen troll con menciones reales
 * Sin privados
 * Sin cooldown
 * Sin reacciones
 */

import {
    createCanvas,
    GlobalFonts
} from '@napi-rs/canvas'

import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const procesando = new Set()
const ultimosDescansos = new Map()

const CONFIG = {
    maxConcurrent: 3,
    timeoutDatos: 5000,
    debug: false
}

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'SalirRoboto')) {
        FUENTE = 'SalirRoboto'
    }
} catch (error) {}

// ============================================================
// DESCANSOS ALEATORIOS
// ============================================================

const DESCANSOS = [
    {
        titulo: '¿ME QUERÉS ECHAR?',
        frase: 'Buen intento, pero de acá no me voy.',
        mensaje: 'JAJAJA, ¿vos me querés echar a mí? Seguí participando. 😂'
    },
    {
        titulo: 'OWNER DE TEMU',
        frase: 'Tus permisos todavía están en camino.',
        mensaje: 'Compraste el rango de owner en Temu y todavía no te llegó. 📦'
    },
    {
        titulo: 'ERROR 404',
        frase: 'Permisos de propietario no encontrados.',
        mensaje: 'Busqué tus permisos hasta en la papelera. No hay nada. 🤣'
    },
    {
        titulo: 'MISIÓN FALLIDA',
        frase: 'El bot sigue dentro del grupo.',
        mensaje: 'Buen intento, agente secreto. Misión fallida. 🕵️'
    },
    {
        titulo: 'CORONA DE CARTÓN',
        frase: 'Esa corona no tiene autoridad.',
        mensaje: 'Linda corona, ¿la sacaste de una caja de pizza? 🍕'
    },
    {
        titulo: 'ADMIN NO ES OWNER',
        frase: 'Son permisos completamente diferentes.',
        mensaje: 'Ni con el rango de admin me podés echar con este comando. 😂'
    },
    {
        titulo: 'MODO SOÑADOR',
        frase: 'En tus sueños funciona.',
        mensaje: 'Soñá tranquilo, capaz que ahí conseguís los permisos. 💤'
    },
    {
        titulo: 'OWNER PIRATA',
        frase: 'Licencia de propietario inválida.',
        mensaje: 'Tu versión pirata de owner no es compatible. 🤣'
    },
    {
        titulo: 'ACCESO REBOTADO',
        frase: 'La salida no está disponible.',
        mensaje: 'La puerta está cerrada y vos no tenés la llave. 🔑'
    },
    {
        titulo: 'SEGUIR PARTICIPANDO',
        frase: 'No ganaste esta ronda.',
        mensaje: 'Gracias por participar. No desbloqueaste ningún permiso. 😂'
    },
    {
        titulo: 'PERMISOS EN PAUSA',
        frase: 'Tu autorización nunca llegó.',
        mensaje: 'Tus permisos están cargando... 0%. ⏳'
    },
    {
        titulo: 'BOT INDESTRUCTIBLE',
        frase: 'Todavía sigo acá.',
        mensaje: '¿Me querías hacer desaparecer? Sorpresa, sigo acá. 😎'
    },
    {
        titulo: 'RANGO NO DESBLOQUEADO',
        frase: 'Primero completá el tutorial.',
        mensaje: 'Todavía no desbloqueaste ese nivel del juego. 🎮'
    },
    {
        titulo: 'OWNER DE PRUEBA',
        frase: 'Tu versión gratuita terminó.',
        mensaje: 'Se venció tu prueba gratuita de propietario. 😂'
    },
    {
        titulo: 'SALIDA CANCELADA',
        frase: 'Solicitud rechazada automáticamente.',
        mensaje: 'Tu solicitud fue enviada directamente a la papelera. 🗑️'
    },
    {
        titulo: 'MODO ESPECTADOR',
        frase: 'Mirar no significa tener permisos.',
        mensaje: 'Te tocó mirar desde la tribuna, campeón. 🤣'
    },
    {
        titulo: 'CORONA EN MANTENIMIENTO',
        frase: 'Permisos temporalmente inexistentes.',
        mensaje: 'Tu corona está en mantenimiento indefinido. 🔧'
    },
    {
        titulo: 'ACCESO VIP',
        frase: 'No estás en la lista.',
        mensaje: 'Este comando tiene entrada VIP y no estás invitado. 🎟️'
    },
    {
        titulo: 'BUEN INTENTO',
        frase: 'El sistema no cayó en la trampa.',
        mensaje: 'Casi me convencés... mentira, ni cerca. 😂'
    },
    {
        titulo: 'DE ACÁ NO ME MUEVO',
        frase: 'Solo mis owners deciden mi salida.',
        mensaje: 'Estoy demasiado cómodo en este grupo para irme porque vos lo digas. 😎'
    }
]

// ============================================================
// TEMAS TROLL
// ============================================================

const TEMAS = [
    {
        principal: '#FF4545',
        secundario: '#FCA5A5',
        fondo: '#601A24',
        oscuro: '#10090E'
    },
    {
        principal: '#A855F7',
        secundario: '#E9D5FF',
        fondo: '#42166B',
        oscuro: '#10091C'
    },
    {
        principal: '#F59E0B',
        secundario: '#FDE68A',
        fondo: '#653608',
        oscuro: '#180F06'
    }
]

// ============================================================
// DIAGNÓSTICO OPCIONAL
// ============================================================

function debug(error) {
    if (!CONFIG.debug) return

    console.error(
        '[SALIR]',
        String(error.message || error)
            .replace(/[\r\n]/g, ' ')
            .slice(0, 200)
    )
}

// ============================================================
// NORMALIZAR IDENTIDADES
// ============================================================

function normalizar(valor) {
    if (!valor) return ''

    if (Array.isArray(valor)) {
        valor = valor[0]
    }

    if (typeof valor === 'object') {
        const candidatos = [
            valor.id,
            valor.jid,
            valor.number,
            valor.numero,
            valor.phoneNumber,
            valor.lid,
            valor.pn
        ]

        for (const candidato of candidatos) {
            if (typeof candidato !== 'string') continue

            const jid = normalizar(candidato)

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

// ============================================================
// TIEMPO MÁXIMO DE ESPERA
// ============================================================

async function conTimeout(promesa, ms = 5000) {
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
// OBTENER OWNERS CONFIGURADOS
// ============================================================

function obtenerOwners() {
    const lista = Array.isArray(global.owner)
        ? global.owner
        : global.owner
            ? [global.owner]
            : []

    return [
        ...new Set(
            lista
                .map(normalizar)
                .filter(Boolean)
        )
    ]
}

// ============================================================
// RESOLVER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(conn, valor) {
    const ids = new Set()

    const jid = normalizar(valor)

    if (!jid) return ids

    ids.add(jid)

    try {
        if (typeof conn.decodeJid === 'function') {
            const decoded = await conTimeout(
                conn.decodeJid(jid),
                1500
            )

            const id = normalizar(decoded)

            if (id) ids.add(id)
        }
    } catch (error) {}

    const repository = conn.signalRepository || {}
    const mapping = repository.lidMapping

    if (!mapping) return ids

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

        const id = normalizar(resultado)

        if (id) ids.add(id)

    } catch (error) {}

    return ids
}

function coinciden(a, b) {
    for (const id of a) {
        if (b.has(id)) return true
    }

    return false
}

// ============================================================
// OBTENER METADATA DEL GRUPO
// ============================================================

async function obtenerGrupo(
    conn,
    m,
    participants,
    groupMetadata
) {
    let metadata = groupMetadata || {}

    let miembros = Array.isArray(metadata.participants)
        ? metadata.participants
        : []

    if (
        !miembros.length &&
        Array.isArray(participants)
    ) {
        miembros = participants
    }

    if (!miembros.length || !metadata.subject) {
        try {
            const actualizada = await conTimeout(
                conn.groupMetadata(m.chat),
                CONFIG.timeoutDatos
            )

            if (actualizada) {
                metadata = actualizada

                if (
                    Array.isArray(actualizada.participants) &&
                    actualizada.participants.length
                ) {
                    miembros = actualizada.participants
                }
            }

        } catch (error) {}
    }

    return {
        metadata,
        miembros
    }
}

// ============================================================
// IDENTIFICAR AUTOR
// ============================================================

async function obtenerAutor(
    conn,
    m,
    participantes
) {
    const key = m.key || {}

    const candidatos = [
        key.participant,
        m.sender,
        key.participantAlt,
        m.participant
    ]

    const ids = new Set()

    const resultados = await Promise.all(
        candidatos.map(
            valor => obtenerIdentidades(conn, valor)
        )
    )

    for (const conjunto of resultados) {
        for (const id of conjunto) {
            ids.add(id)
        }
    }

    let jid =
        normalizar(key.participant) ||
        normalizar(m.sender) ||
        normalizar(m.participant) ||
        normalizar(key.participantAlt)

    for (const p of participantes || []) {
        if (!p) continue

        const identidades = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber,
            p.pn,
            p
        ]
            .map(normalizar)
            .filter(Boolean)

        if (!identidades.some(id => ids.has(id))) {
            continue
        }

        for (const id of identidades) {
            ids.add(id)
        }

        jid =
            normalizar(p.id) ||
            normalizar(p.jid) ||
            normalizar(p.lid) ||
            jid
    }

    return {
        jid,
        ids
    }
}

// ============================================================
// VERIFICAR EXCLUSIVAMENTE global.owner
// ============================================================

async function comprobarOwner(conn, autor) {
    const owners = obtenerOwners()

    if (!owners.length) return false

    if (!autor.ids.size) return false

    const identidadesOwners = await Promise.all(
        owners.map(
            owner => obtenerIdentidades(conn, owner)
        )
    )

    return identidadesOwners.some(
        ids => coinciden(ids, autor.ids)
    )
}

// ============================================================
// RECTÁNGULO REDONDEADO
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
// TEXTO ADAPTABLE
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
// PARTÍCULAS
// ============================================================

function particulas(
    ctx,
    W,
    H,
    color,
    cantidad = 180
) {
    ctx.save()

    for (let i = 0; i < cantidad; i++) {
        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle = color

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

    ctx.restore()
}

// ============================================================
// DESTELLOS
// ============================================================

function destello(ctx, x, y, size, color) {
    ctx.save()
    ctx.translate(x, y)

    ctx.beginPath()
    ctx.moveTo(0, -size)
    ctx.lineTo(size * 0.25, -size * 0.25)
    ctx.lineTo(size, 0)
    ctx.lineTo(size * 0.25, size * 0.25)
    ctx.lineTo(0, size)
    ctx.lineTo(-size * 0.25, size * 0.25)
    ctx.lineTo(-size, 0)
    ctx.lineTo(-size * 0.25, -size * 0.25)
    ctx.closePath()

    ctx.fillStyle = color
    ctx.fill()

    ctx.restore()
}

// ============================================================
// MARCO PREMIUM
// ============================================================

function dibujarMarco(ctx, W, H, color) {
    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        35
    )

    ctx.strokeStyle = color
    ctx.lineWidth = 5
    ctx.shadowColor = color
    ctx.shadowBlur = 18
    ctx.stroke()
    ctx.shadowBlur = 0

    rectangulo(
        ctx,
        38, 38,
        W - 76,
        H - 76,
        28
    )

    ctx.strokeStyle = color + '35'
    ctx.lineWidth = 2
    ctx.stroke()
}

// ============================================================
// CORONA DORADA
// ============================================================

function dibujarCorona(
    ctx,
    x,
    y,
    escala = 1
) {
    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    const dorado = ctx.createLinearGradient(
        -55, -45,
        55, 40
    )

    dorado.addColorStop(0, '#FFF1AC')
    dorado.addColorStop(0.5, '#FFD166')
    dorado.addColorStop(1, '#B8862B')

    ctx.beginPath()
    ctx.moveTo(-45, 25)
    ctx.lineTo(-55, -30)
    ctx.lineTo(-20, -5)
    ctx.lineTo(0, -45)
    ctx.lineTo(20, -5)
    ctx.lineTo(55, -30)
    ctx.lineTo(45, 25)
    ctx.closePath()

    ctx.fillStyle = dorado
    ctx.shadowColor = '#FFD166'
    ctx.shadowBlur = 18
    ctx.fill()
    ctx.shadowBlur = 0

    rectangulo(
        ctx,
        -45, 30,
        90, 10,
        4
    )

    ctx.fillStyle = '#FFD166'
    ctx.fill()

    ctx.restore()
}

// ============================================================
// CARITA TROLL
// ============================================================

function dibujarCaraTroll(
    ctx,
    x,
    y,
    radio
) {
    ctx.save()

    ctx.translate(x, y)

    ctx.scale(
        radio / 100,
        radio / 100
    )

    const cara = ctx.createRadialGradient(
        -35, -40, 5,
        0, 0, 110
    )

    cara.addColorStop(0, '#FFF1A8')
    cara.addColorStop(0.55, '#FFD166')
    cara.addColorStop(1, '#F59E0B')

    ctx.beginPath()

    ctx.arc(
        0, 0,
        100,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = cara
    ctx.shadowColor = '#F59E0B'
    ctx.shadowBlur = 20
    ctx.fill()
    ctx.shadowBlur = 0

    ctx.strokeStyle = '#D97706'
    ctx.lineWidth = 4
    ctx.stroke()

    // Ojos riéndose.

    ctx.beginPath()

    ctx.moveTo(-70, -25)

    ctx.quadraticCurveTo(
        -45, -50,
        -20, -25
    )

    ctx.moveTo(20, -25)

    ctx.quadraticCurveTo(
        45, -50,
        70, -25
    )

    ctx.strokeStyle = '#472A14'
    ctx.lineWidth = 8
    ctx.lineCap = 'round'
    ctx.stroke()

    // Boca.

    ctx.beginPath()
    ctx.moveTo(-65, 10)

    ctx.quadraticCurveTo(
        0, 110,
        65, 10
    )

    ctx.closePath()

    ctx.fillStyle = '#472A14'
    ctx.fill()

    // Dientes.

    ctx.beginPath()
    ctx.moveTo(-57, 12)
    ctx.lineTo(57, 12)
    ctx.lineTo(40, 30)
    ctx.lineTo(-40, 30)
    ctx.closePath()

    ctx.fillStyle = '#FFFFFF'
    ctx.fill()

    // Lágrimas de risa.

    for (const lado of [-1, 1]) {
        ctx.beginPath()

        ctx.moveTo(
            lado * 77,
            -12
        )

        ctx.quadraticCurveTo(
            lado * 115, 15,
            lado * 92, 34
        )

        ctx.quadraticCurveTo(
            lado * 65, 20,
            lado * 77, -12
        )

        ctx.fillStyle = '#38BDF8'
        ctx.fill()
    }

    // Corona torcida.

    ctx.save()

    ctx.translate(20, -100)
    ctx.rotate(0.25)

    dibujarCorona(
        ctx,
        0,
        0,
        0.85
    )

    ctx.restore()
    ctx.restore()
}

// ============================================================
// CANDADO VECTORIAL
// ============================================================

function dibujarCandado(
    ctx,
    x,
    y,
    color
) {
    ctx.save()

    ctx.translate(x, y)

    ctx.beginPath()

    ctx.arc(
        0, -15,
        28,
        Math.PI,
        0
    )

    ctx.strokeStyle = color
    ctx.lineWidth = 12
    ctx.stroke()

    rectangulo(
        ctx,
        -43, -15,
        86, 65,
        12
    )

    ctx.fillStyle = color
    ctx.fill()

    ctx.beginPath()

    ctx.arc(
        0, 7,
        8,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#160B12'
    ctx.fill()

    ctx.fillRect(
        -4, 7,
        8, 22
    )

    ctx.restore()
}

// ============================================================
// PUERTA DE SALIDA VECTORIAL
// ============================================================

function dibujarPuerta(ctx, x, y) {
    ctx.save()

    ctx.translate(x, y)

    // Marco de la puerta.

    rectangulo(
        ctx,
        -140, -190,
        280, 380,
        12
    )

    ctx.fillStyle = '#111827'
    ctx.fill()

    ctx.strokeStyle = '#FFD166'
    ctx.lineWidth = 8
    ctx.shadowColor = '#FFD166'
    ctx.shadowBlur = 25
    ctx.stroke()
    ctx.shadowBlur = 0

    // Puerta abierta.

    const dorado = ctx.createLinearGradient(
        -140, -190,
        50, 230
    )

    dorado.addColorStop(0, '#FFD166')
    dorado.addColorStop(0.5, '#B8862B')
    dorado.addColorStop(1, '#604514')

    ctx.beginPath()
    ctx.moveTo(-140, -190)
    ctx.lineTo(50, -135)
    ctx.lineTo(50, 235)
    ctx.lineTo(-140, 190)
    ctx.closePath()

    ctx.fillStyle = dorado
    ctx.fill()

    ctx.strokeStyle = '#FFD166'
    ctx.lineWidth = 5
    ctx.stroke()

    // Picaporte.

    ctx.beginPath()

    ctx.arc(
        12,
        40,
        10,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#FFF1AC'
    ctx.fill()

    // Flecha de salida.

    ctx.beginPath()
    ctx.moveTo(85, 0)
    ctx.lineTo(260, 0)

    ctx.moveTo(210, -45)
    ctx.lineTo(260, 0)
    ctx.lineTo(210, 45)

    ctx.strokeStyle = '#FFD166'
    ctx.lineWidth = 16
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.shadowColor = '#FFD166'
    ctx.shadowBlur = 25
    ctx.stroke()

    ctx.restore()
}

// ============================================================
// CREAR IMAGEN DE DESPEDIDA
// ============================================================

function crearImagenSalida(grupo) {
    const W = 1000
    const H = 1100

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#211A0C')
    fondo.addColorStop(0.5, '#11100E')
    fondo.addColorStop(1, '#080B12')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    const brillo = ctx.createRadialGradient(
        500, 480, 0,
        500, 480, 650
    )

    brillo.addColorStop(0, '#FFD16625')
    brillo.addColorStop(1, '#FFD16600')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    particulas(
        ctx,
        W, H,
        '#FFD166',
        200
    )

    dibujarMarco(
        ctx,
        W, H,
        '#FFD166'
    )

    dibujarCorona(
        ctx,
        500,
        90,
        0.9
    )

    destello(
        ctx,
        380, 90,
        14,
        '#FFD166'
    )

    destello(
        ctx,
        620, 90,
        14,
        '#FFD166'
    )

    texto(
        ctx,
        'HASTA PRONTO',
        500, 180, 75,
        '#FFFFFF'
    )

    texto(
        ctx,
        'R O Y A L   D E P A R T U R E',
        500, 245, 25,
        '#FFD166'
    )

    dibujarPuerta(
        ctx,
        440,
        500
    )

    rectangulo(
        ctx,
        80, 780,
        840, 75,
        20
    )

    ctx.fillStyle = '#FFD16620'
    ctx.fill()

    ctx.strokeStyle = '#FFD166'
    ctx.lineWidth = 3
    ctx.stroke()

    texto(
        ctx,
        'SALIDA AUTORIZADA',
        500, 817, 40,
        '#FFD166'
    )

    texto(
        ctx,
        grupo,
        500, 900, 32,
        '#FFFFFF'
    )

    texto(
        ctx,
        'Gracias por compartir este tiempo.',
        500, 950, 28,
        '#CBD5E1'
    )

    texto(
        ctx,
        'WHATSAPP-BOT',
        500, 1030, 27,
        '#FFD166'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// CREAR IMAGEN TROLL
// ============================================================

function crearImagenTroll(descanso, tema) {
    const W = 1000
    const H = 1000

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    const fondo = ctx.createRadialGradient(
        500, 400, 20,
        500, 500, 720
    )

    fondo.addColorStop(0, tema.fondo)
    fondo.addColorStop(1, tema.oscuro)

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    particulas(
        ctx,
        W, H,
        tema.principal,
        180
    )

    for (let i = 0; i < 25; i++) {
        ctx.globalAlpha = 0.18

        destello(
            ctx,
            randomInt(40, 960),
            randomInt(40, 960),
            randomInt(5, 18),
            tema.secundario
        )
    }

    ctx.globalAlpha = 1

    dibujarMarco(
        ctx,
        W, H,
        tema.principal
    )

    texto(
        ctx,
        'R O Y A L   S E C U R I T Y',
        500, 85, 25,
        tema.secundario
    )

    texto(
        ctx,
        'ACCESO DENEGADO',
        500, 160, 65,
        '#FFFFFF'
    )

    dibujarCaraTroll(
        ctx,
        500,
        435,
        180
    )

    dibujarCandado(
        ctx,
        500,
        655,
        tema.principal
    )

    rectangulo(
        ctx,
        65, 735,
        870, 75,
        20
    )

    ctx.fillStyle = tema.principal + '25'
    ctx.fill()

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 3
    ctx.stroke()

    texto(
        ctx,
        descanso.titulo,
        500, 772, 37,
        tema.secundario,
        810
    )

    texto(
        ctx,
        descanso.frase,
        500, 855, 31,
        '#FFFFFF',
        850
    )

    texto(
        ctx,
        'WHATSAPP-BOT',
        500, 915, 25,
        tema.secundario
    )

    texto(
        ctx,
        'ROYAL TROLL EDITION',
        500, 945, 18,
        '#CBD5E1'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// SELECCIONAR DESCANSO SIN REPETICIÓN CONSECUTIVA
// ============================================================

function seleccionarDescanso(chatId) {
    const anterior =
        ultimosDescansos.get(chatId)

    let indice =
        randomInt(DESCANSOS.length)

    while (
        DESCANSOS.length > 1 &&
        indice === anterior
    ) {
        indice =
            randomInt(DESCANSOS.length)
    }

    ultimosDescansos.delete(chatId)

    ultimosDescansos.set(
        chatId,
        indice
    )

    if (ultimosDescansos.size > 1000) {
        const primero =
            ultimosDescansos.keys().next().value

        ultimosDescansos.delete(primero)
    }

    return DESCANSOS[indice]
}

// ============================================================
// ENVIAR DESCANSO AL USUARIO
// ============================================================

async function enviarDescanso(
    conn,
    m,
    autor
) {
    const jid = autor.jid

    const mencion = jid
        ? '@' + jid.split('@')[0]
        : 'Usuario'

    const descanso =
        seleccionarDescanso(m.chat)

    const tema =
        TEMAS[randomInt(TEMAS.length)]

    const mentions = jid ? [jid] : []

    const caption = `
╭━━〔 😂 *ROYAL TROLL* 〕━━╮
┃
┃ 👤 ${mencion}
┃
┃ ${descanso.mensaje}
┃
┃ 🔒 Solo mis owners pueden
┃ ordenarme salir del grupo.
┃
╰━━━━━━━━━━━━━━━━━━╯
`.trim()

    let imagen = null

    try {
        imagen = crearImagenTroll(
            descanso,
            tema
        )
    } catch (error) {
        debug(error)
    }

    // Si Canvas falla, responder con texto.

    if (!imagen) {
        await conn.sendMessage(
            m.chat,
            {
                text: caption,
                mentions
            },
            {
                quoted: m
            }
        )

        return
    }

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
}

// ============================================================
// ENVIAR DESPEDIDA PREMIUM
// ============================================================

async function enviarDespedida(
    conn,
    m,
    autor,
    grupo
) {
    const jid = autor.jid

    const mencion = jid
        ? '@' + jid.split('@')[0]
        : 'Owner'

    const mentions = jid ? [jid] : []

    const caption = `
╭━━〔 👑 *ROYAL DEPARTURE* 〕━━╮
┃
┃ 👋 ¡Hasta pronto!
┃
┃ 🏠 Grupo: ${grupo}
┃ 👑 Autorizado por: ${mencion}
┃
┃ Gracias por compartir
┃ este tiempo conmigo.
┃
┃ 🚪 Abandonando el grupo...
┃
╰━━━━━━━━━━━━━━━━━━╯

✨ _WHATSAPP-BOT_
`.trim()

    let imagen = null

    try {
        imagen = crearImagenSalida(grupo)
    } catch (error) {
        debug(error)
    }

    if (!imagen) {
        await conn.sendMessage(
            m.chat,
            {
                text: caption,
                mentions
            },
            {
                quoted: m
            }
        )

        return
    }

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
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        participants,
        groupMetadata
    }
) => {

    // ========================================================
    // EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    // ========================================================
    // EVITAR EJECUCIONES SIMULTÁNEAS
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
        // OBTENER INFORMACIÓN DEL GRUPO
        // ====================================================

        const {
            metadata,
            miembros
        } = await obtenerGrupo(
            conn,
            m,
            participants,
            groupMetadata
        )

        // ====================================================
        // IDENTIFICAR AUTOR
        // ====================================================

        const autor = await obtenerAutor(
            conn,
            m,
            miembros
        )

        // ====================================================
        // VERIFICAR PERMISOS
        // ====================================================

        const autorizado = await comprobarOwner(
            conn,
            autor
        )

        // ====================================================
        // ADMINISTRADOR O USUARIO SIN PERMISOS
        // ====================================================

        if (!autorizado) {

            await enviarDescanso(
                conn,
                m,
                autor
            )

            return
        }

        // ====================================================
        // NOMBRE DEL GRUPO
        // ====================================================

        const grupo = String(
            metadata.subject || 'Grupo'
        )
            .replace(/[\r\n\t]/g, ' ')
            .trim()
            .slice(0, 80)

        // ====================================================
        // DESPEDIDA PREMIUM
        // ====================================================

        try {
            await enviarDespedida(
                conn,
                m,
                autor,
                grupo
            )
        } catch (error) {

            // Si falla la despedida,
            // la salida autorizada puede continuar.

            debug(error)
        }

        // ====================================================
        // SALIR DEL GRUPO
        // ====================================================

        try {

            await conn.groupLeave(m.chat)

            // Limpiar historial del grupo.

            ultimosDescansos.delete(m.chat)

        } catch (error) {

            debug(error)

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '❌ *SALIDA FALLIDA*\n\n' +
                        'No pude abandonar el grupo. ' +
                        'Intentá nuevamente.'
                },
                {
                    quoted: m
                }
            )
        }

    } catch (error) {

        debug(error)

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(salir|leave|abandonar)$/i

handler.help = [
    'salir'
]

handler.tags = [
    'owner'
]

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

// Los permisos se verifican dentro del plugin.
// Esto permite responder con una imagen troll
// antes de que el handler general bloquee el comando.

handler.owner = false
handler.rowner = false

export default handler
