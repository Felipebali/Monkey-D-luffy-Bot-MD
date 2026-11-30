/**
 * WHATSAPP-BOT — OWNERS ULTRA V2.2
 * Royal Troll Edition
 *
 * Exclusivo para owners
 * Imagen premium de propietarios
 * Imagen troll para usuarios sin permisos
 * 20 descansos aleatorios
 * Menciones reales PN / LID
 * Sin cooldown
 * Sin privados
 * Sin reacciones
 * Sin registros de consola
 */

import axios from 'axios'
import sharp from 'sharp'
import { randomInt } from 'node:crypto'
import { createRequire } from 'node:module'

import {
    createCanvas,
    loadImage,
    GlobalFonts
} from '@napi-rs/canvas'

const require = createRequire(import.meta.url)

const procesando = new Set()

const CONFIG = {
    maxConcurrent: 3,
    timeoutFoto: 5000,
    maxFoto: 3 * 1024 * 1024
}

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'OwnerRoboto')) {
        FUENTE = 'OwnerRoboto'
    }
} catch (error) {}

// ============================================================
// PROPIETARIOS
// ============================================================

const PERFILES = {
    angee: {
        nombre: 'Angee',
        titulo: 'OWNER PRINCIPAL',
        cargo: 'Propietaria principal',

        frase: [
            'No necesito ser perfecta para ser única;',
            'mi esencia habla por mí.'
        ],

        principal: '#F472B6',
        secundario: '#FBCFE8',
        fondo: '#491C42',
        oscuro: '#1B1025',
        inicial: 'A',
        simbolo: 'corona'
    },

    pipe: {
        nombre: 'Pipe',
        titulo: 'SEGUNDO OWNER',
        cargo: 'Creador y propietario',

        frase: [
            'En silencio, a mi ritmo y a mi manera;',
            'no necesito demostrar quién soy.'
        ],

        principal: '#38BDF8',
        secundario: '#BAE6FD',
        fondo: '#163A55',
        oscuro: '#101724',
        inicial: 'P',
        simbolo: 'escudo'
    }
}

// ============================================================
// DESCANSOS ALEATORIOS
// ============================================================

const DESCANSOS = [
    {
        titulo: 'OWNER DE IMAGINACIÓN',
        frase: 'La corona no viene con el comando.',
        mensaje: 'JAJAJA, ¿desde cuándo sos owner? La corona no viene con el comando. 😂'
    },
    {
        titulo: 'OWNER DE TEMU',
        frase: 'Pediste permisos y llegó una imitación.',
        mensaje: 'Tu rango de owner todavía está en camino desde Temu. 📦😂'
    },
    {
        titulo: 'ERROR 404',
        frase: 'Permisos de owner no encontrados.',
        mensaje: 'Busqué tus permisos hasta en la papelera y no encontré nada. 🤣'
    },
    {
        titulo: 'OWNER EN PRÁCTICAS',
        frase: 'Solicitud de ascenso rechazada.',
        mensaje: 'Primero terminá el tutorial y después hablamos. 😂'
    },
    {
        titulo: 'CORONA DE CARTÓN',
        frase: 'El reino no reconoce esa corona.',
        mensaje: 'Linda corona, ¿la hiciste con una caja de pizza? 🍕'
    },
    {
        titulo: 'MODO SOÑADOR',
        frase: 'Soñar es gratis.',
        mensaje: 'En tus sueños sos owner, pero acá todavía no. 💤'
    },
    {
        titulo: 'PERMISOS INVISIBLES',
        frase: 'No encontramos tus privilegios.',
        mensaje: 'Tus permisos deben estar en modo invisible. 👻'
    },
    {
        titulo: 'OWNER PIRATA',
        frase: 'Licencia de propietario no válida.',
        mensaje: 'Esa versión pirata de owner no funciona acá. 😂'
    },
    {
        titulo: 'ACCESO REBOTADO',
        frase: 'La puerta del reino está cerrada.',
        mensaje: 'Tocaste la puerta equivocada. Probá con otro comando. 🚪'
    },
    {
        titulo: 'ASCENSO PENDIENTE',
        frase: 'Tiempo estimado: desconocido.',
        mensaje: 'Tu ascenso a owner está cargando... 0%. ⏳'
    },
    {
        titulo: 'ADMIN NO ES OWNER',
        frase: 'Son rangos diferentes, campeón.',
        mensaje: 'Tener permisos de admin no desbloquea el trono. 👑'
    },
    {
        titulo: 'MODO ESPECTADOR',
        frase: 'Podés mirar, pero no ejecutar.',
        mensaje: 'Te tocó mirar el partido desde la tribuna. 😂'
    },
    {
        titulo: 'OWNER DE MENTIRITAS',
        frase: 'La imaginación no tiene límites.',
        mensaje: 'El bot reconoce tu entusiasmo, pero no tus permisos. 🤣'
    },
    {
        titulo: 'CORONA NO DISPONIBLE',
        frase: 'Producto reservado para propietarios.',
        mensaje: 'Se agotaron las coronas justo cuando llegaste. 👑'
    },
    {
        titulo: 'MISIÓN FALLIDA',
        frase: 'No se desbloqueó el rango.',
        mensaje: 'Buen intento, agente secreto. Misión fallida. 🕵️'
    },
    {
        titulo: 'OWNER DE DEMOSTRACIÓN',
        frase: 'Versión de prueba finalizada.',
        mensaje: 'Tu prueba gratuita de owner acaba de vencer. 😂'
    },
    {
        titulo: 'ACCESO PREMIUM',
        frase: 'Tu rango no incluye este comando.',
        mensaje: 'Este comando tiene entrada VIP y no estás en la lista. 🎟️'
    },
    {
        titulo: 'CORONA EN MANTENIMIENTO',
        frase: 'Intentá nuevamente en otra vida.',
        mensaje: 'Tu corona está en mantenimiento indefinido. 🔧'
    },
    {
        titulo: 'RANGO NO DESBLOQUEADO',
        frase: 'Nivel de permisos insuficiente.',
        mensaje: 'Todavía no desbloqueaste ese personaje. 🎮'
    },
    {
        titulo: 'BUEN INTENTO',
        frase: 'El sistema no cayó en la trampa.',
        mensaje: 'Casi me convencés... mentira, ni cerca. 😂'
    }
]

// ============================================================
// TEMAS DE ACCESO DENEGADO
// ============================================================

const TEMAS_TROLL = [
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
// NORMALIZAR PN / LID
// ============================================================

function normalizar(valor) {
    if (!valor) return ''

    if (Array.isArray(valor)) {
        valor = valor[0]
    }

    if (typeof valor === 'object' && valor !== null) {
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
// TIMEOUT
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
// OBTENER TODOS LOS OWNERS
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
// COMPROBAR SI ES OWNER
// ============================================================

async function comprobarOwner(
    conn,
    m,
    isOwner,
    isROwner,
    participantes
) {
    // Permisos reconocidos por el handler general.

    if (
        isOwner === true ||
        isROwner === true
    ) {
        return true
    }

    const owners = obtenerOwners()

    if (!owners.length) return false

    const key = m.key || {}

    const candidatos = [
        m.sender,
        key.participant,
        key.participantAlt
    ]

    const autorIds = new Set()

    const identidades = await Promise.all(
        candidatos.map(
            id => obtenerIdentidades(conn, id)
        )
    )

    for (const conjunto of identidades) {
        for (const id of conjunto) {
            autorIds.add(id)
        }
    }

    // Comprobar equivalencias presentes en metadata.

    for (const p of participantes || []) {
        if (!p) continue

        const ids = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber,
            p.pn,
            p
        ]
            .map(normalizar)
            .filter(Boolean)

        if (!ids.some(id => autorIds.has(id))) {
            continue
        }

        for (const id of ids) {
            autorIds.add(id)
        }
    }

    const ownersIds = await Promise.all(
        owners.map(
            id => obtenerIdentidades(conn, id)
        )
    )

    return ownersIds.some(
        ids => coinciden(ids, autorIds)
    )
}

// ============================================================
// OBTENER PARTICIPANTES
// ============================================================

async function obtenerParticipantes(
    conn,
    m,
    participants,
    groupMetadata
) {
    if (
        groupMetadata &&
        Array.isArray(groupMetadata.participants) &&
        groupMetadata.participants.length
    ) {
        return groupMetadata.participants
    }

    if (
        Array.isArray(participants) &&
        participants.length
    ) {
        return participants
    }

    try {
        const metadata = await conTimeout(
            conn.groupMetadata(m.chat),
            5000
        )

        if (
            metadata &&
            Array.isArray(metadata.participants)
        ) {
            return metadata.participants
        }
    } catch (error) {}

    return []
}

// ============================================================
// OBTENER JID PARA MENCIÓN
// ============================================================

async function obtenerJidMencion(
    conn,
    owner,
    participantes
) {
    const ids = await obtenerIdentidades(
        conn,
        owner
    )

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

        const jid =
            normalizar(p.id) ||
            normalizar(p.jid) ||
            normalizar(p.lid) ||
            normalizar(p)

        if (jid) return jid
    }

    return normalizar(owner)
}

// ============================================================
// OBTENER FOTO
// ============================================================

async function obtenerFoto(conn, jid) {
    if (!jid) return null

    try {
        if (
            typeof conn.profilePictureUrl !== 'function'
        ) {
            return null
        }

        const url = await conTimeout(
            conn.profilePictureUrl(jid, 'image'),
            CONFIG.timeoutFoto
        )

        if (!url) return null

        const parsed = new URL(url)

        const host = parsed.hostname.toLowerCase()

        if (
            parsed.protocol !== 'https:' ||
            parsed.username ||
            parsed.password ||
            parsed.port
        ) {
            return null
        }

        const dominios = [
            'whatsapp.net',
            'whatsapp.com',
            'fbcdn.net'
        ]

        if (!dominios.some(
            dominio =>
                host === dominio ||
                host.endsWith('.' + dominio)
        )) {
            return null
        }

        const respuesta = await axios.get(url, {
            responseType: 'arraybuffer',
            timeout: CONFIG.timeoutFoto,
            maxContentLength: CONFIG.maxFoto,
            maxBodyLength: CONFIG.maxFoto,
            maxRedirects: 0
        })

        const buffer = await sharp(
            Buffer.from(respuesta.data),
            {
                limitInputPixels: 10000000
            }
        )
            .resize(400, 400, {
                fit: 'cover',
                position: 'centre'
            })
            .png()
            .toBuffer()

        return await loadImage(buffer)

    } catch (error) {
        return null
    }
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
    ancho = 850,
    align = 'center'
) {
    contenido = String(contenido)

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = align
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
        -50, -35,
        50, 35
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

    ctx.shadowColor = '#FFD166'
    ctx.shadowBlur = 20
    ctx.fillStyle = dorado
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

    const joyas = [
        [-25, 12],
        [0, 5],
        [25, 12]
    ]

    for (const joya of joyas) {
        ctx.beginPath()

        ctx.arc(
            joya[0],
            joya[1],
            5,
            0,
            Math.PI * 2
        )

        ctx.fillStyle = '#FFF8DC'
        ctx.fill()
    }

    ctx.restore()
}

// ============================================================
// ESCUDO AZUL
// ============================================================

function dibujarEscudo(
    ctx,
    x,
    y,
    escala = 1
) {
    ctx.save()

    ctx.translate(x, y)
    ctx.scale(escala, escala)

    ctx.beginPath()
    ctx.moveTo(0, -45)
    ctx.lineTo(40, -30)
    ctx.lineTo(40, 0)

    ctx.quadraticCurveTo(
        35, 35,
        0, 50
    )

    ctx.quadraticCurveTo(
        -35, 35,
        -40, 0
    )

    ctx.lineTo(-40, -30)
    ctx.closePath()

    const azul = ctx.createLinearGradient(
        -40, -45,
        40, 50
    )

    azul.addColorStop(0, '#E0F2FE')
    azul.addColorStop(0.5, '#7DD3FC')
    azul.addColorStop(1, '#0284C7')

    ctx.fillStyle = azul
    ctx.shadowColor = '#38BDF8'
    ctx.shadowBlur = 20
    ctx.fill()
    ctx.shadowBlur = 0

    ctx.strokeStyle = '#E0F2FE'
    ctx.lineWidth = 3
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(-17, 0)
    ctx.lineTo(-4, 14)
    ctx.lineTo(22, -15)

    ctx.strokeStyle = '#164E63'
    ctx.lineWidth = 8
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.stroke()

    ctx.restore()
}

// ============================================================
// DESTELLOS
// ============================================================

function dibujarDestello(
    ctx,
    x,
    y,
    size,
    color
) {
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
// PARTÍCULAS
// ============================================================

function particulas(
    ctx,
    x,
    y,
    w,
    h,
    color,
    cantidad = 85
) {
    ctx.save()

    for (let i = 0; i < cantidad; i++) {
        ctx.globalAlpha =
            0.1 + Math.random() * 0.3

        ctx.fillStyle = color

        ctx.beginPath()

        ctx.arc(
            x + Math.random() * w,
            y + Math.random() * h,
            1 + Math.random() * 3,
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.restore()
}

// ============================================================
// AVATAR CIRCULAR
// ============================================================

function dibujarAvatar(
    ctx,
    foto,
    perfil,
    x,
    y,
    radio
) {
    ctx.beginPath()

    ctx.arc(
        x, y,
        radio + 15,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = perfil.principal + '35'
    ctx.lineWidth = 7
    ctx.stroke()

    ctx.save()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = perfil.oscuro
    ctx.fill()
    ctx.clip()

    if (foto) {
        ctx.drawImage(
            foto,
            x - radio,
            y - radio,
            radio * 2,
            radio * 2
        )

    } else {
        const fondo = ctx.createLinearGradient(
            x - radio,
            y - radio,
            x + radio,
            y + radio
        )

        fondo.addColorStop(0, perfil.oscuro)
        fondo.addColorStop(1, perfil.fondo)

        ctx.fillStyle = fondo

        ctx.fillRect(
            x - radio,
            y - radio,
            radio * 2,
            radio * 2
        )

        texto(
            ctx,
            perfil.inicial,
            x, y,
            radio * 1.15,
            perfil.principal
        )
    }

    ctx.restore()

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio + 5,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = perfil.principal
    ctx.lineWidth = 5
    ctx.shadowColor = perfil.principal
    ctx.shadowBlur = 20
    ctx.stroke()
    ctx.shadowBlur = 0
}

// ============================================================
// TARJETA INDIVIDUAL OWNER
// ============================================================

function dibujarPerfil(
    ctx,
    perfil,
    foto,
    y
) {
    const x = 45
    const w = 910
    const h = 340

    const fondo = ctx.createLinearGradient(
        x, y,
        x + w, y + h
    )

    fondo.addColorStop(0, perfil.fondo)
    fondo.addColorStop(1, perfil.oscuro)

    rectangulo(
        ctx,
        x, y,
        w, h,
        28
    )

    ctx.fillStyle = fondo
    ctx.fill()

    ctx.strokeStyle = perfil.principal
    ctx.lineWidth = 3
    ctx.stroke()

    ctx.save()

    rectangulo(
        ctx,
        x, y,
        w, h,
        28
    )

    ctx.clip()

    particulas(
        ctx,
        x, y,
        w, h,
        perfil.principal,
        85
    )

    for (let i = 0; i < 12; i++) {
        ctx.globalAlpha = 0.15

        dibujarDestello(
            ctx,
            x + Math.random() * w,
            y + Math.random() * h,
            3 + Math.random() * 8,
            perfil.secundario
        )
    }

    ctx.restore()

    dibujarAvatar(
        ctx,
        foto,
        perfil,
        180,
        y + 140,
        95
    )

    if (perfil.simbolo === 'corona') {
        dibujarCorona(
            ctx,
            180,
            y + 40,
            0.65
        )
    } else {
        dibujarEscudo(
            ctx,
            180,
            y + 40,
            0.55
        )
    }

    texto(
        ctx,
        perfil.titulo,
        320,
        y + 70,
        23,
        perfil.principal,
        590,
        'left'
    )

    texto(
        ctx,
        perfil.nombre,
        320,
        y + 135,
        65,
        '#FFFFFF',
        590,
        'left'
    )

    texto(
        ctx,
        perfil.cargo,
        320,
        y + 190,
        27,
        perfil.secundario,
        590,
        'left'
    )

    const separador = ctx.createLinearGradient(
        85, y + 255,
        915, y + 255
    )

    separador.addColorStop(
        0,
        perfil.principal + '00'
    )

    separador.addColorStop(
        0.5,
        perfil.principal + '90'
    )

    separador.addColorStop(
        1,
        perfil.principal + '00'
    )

    ctx.beginPath()
    ctx.moveTo(85, y + 255)
    ctx.lineTo(915, y + 255)
    ctx.strokeStyle = separador
    ctx.lineWidth = 2
    ctx.stroke()

    perfil.frase.forEach((linea, i) => {
        texto(
            ctx,
            linea,
            500,
            y + 285 + i * 30,
            24,
            perfil.secundario,
            850
        )
    })
}

// ============================================================
// ILUMINACIÓN
// ============================================================

function iluminar(
    ctx,
    x,
    y,
    radio,
    color,
    W,
    H
) {
    const brillo = ctx.createRadialGradient(
        x, y, 0,
        x, y, radio
    )

    brillo.addColorStop(
        0,
        color + '30'
    )

    brillo.addColorStop(
        1,
        color + '00'
    )

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)
}

// ============================================================
// IMAGEN PREMIUM DE OWNERS
// ============================================================

async function crearImagenOwners(
    fotoAngee,
    fotoPipe
) {
    const W = 1000
    const H = 1100

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#170F22')
    fondo.addColorStop(0.5, '#0C0B14')
    fondo.addColorStop(1, '#101B2B')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    iluminar(
        ctx,
        100, 300,
        550,
        '#F472B6',
        W, H
    )

    iluminar(
        ctx,
        900, 800,
        550,
        '#38BDF8',
        W, H
    )

    const dorado = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    dorado.addColorStop(0, '#B8862B')
    dorado.addColorStop(0.25, '#FFF1AC')
    dorado.addColorStop(0.5, '#B69A5A')
    dorado.addColorStop(0.75, '#FFD166')
    dorado.addColorStop(1, '#B8862B')

    rectangulo(
        ctx,
        20, 20,
        W - 40,
        H - 40,
        35
    )

    ctx.strokeStyle = dorado
    ctx.lineWidth = 4
    ctx.stroke()

    rectangulo(
        ctx,
        30, 30,
        W - 60,
        H - 60,
        28
    )

    ctx.strokeStyle = '#D9B86C30'
    ctx.lineWidth = 1
    ctx.stroke()

    dibujarCorona(
        ctx,
        500,
        75,
        0.8
    )

    dibujarDestello(
        ctx,
        380,
        75,
        12,
        '#FFD166'
    )

    dibujarDestello(
        ctx,
        620,
        75,
        12,
        '#FFD166'
    )

    texto(
        ctx,
        'OWNERS ULTRA',
        500, 145, 62,
        '#FFFFFF'
    )

    texto(
        ctx,
        'R O Y A L   E D I T I O N',
        500, 190, 23,
        '#D9B86C'
    )

    dibujarPerfil(
        ctx,
        PERFILES.angee,
        fotoAngee,
        235
    )

    dibujarPerfil(
        ctx,
        PERFILES.pipe,
        fotoPipe,
        600
    )

    ctx.beginPath()

    ctx.arc(
        340, 990,
        7,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = '#4ADE80'
    ctx.shadowColor = '#4ADE80'
    ctx.shadowBlur = 12
    ctx.fill()
    ctx.shadowBlur = 0

    texto(
        ctx,
        '2 PROPIETARIOS OFICIALES',
        360, 990, 21,
        '#D1D5DB',
        500,
        'left'
    )

    texto(
        ctx,
        'WHATSAPP-BOT',
        500, 1040, 27,
        '#D9B86C'
    )

    return sharp(
        canvas.toBuffer('image/png')
    )
        .jpeg({
            quality: 90,
            mozjpeg: true
        })
        .toBuffer()
}

// ============================================================
// CARITA TROLL VECTORIAL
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

    ctx.shadowColor = '#F59E0B'
    ctx.shadowBlur = 20
    ctx.fillStyle = cara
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

    // Boca sonriente.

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
// CANDADO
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
// IMAGEN TROLL
// ============================================================

async function crearImagenTroll(
    descanso,
    tema
) {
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

    // Partículas luminosas.

    particulas(
        ctx,
        0, 0,
        W, H,
        tema.principal,
        180
    )

    // Destellos.

    for (let i = 0; i < 22; i++) {
        ctx.globalAlpha = 0.18

        dibujarDestello(
            ctx,
            randomInt(40, 960),
            randomInt(40, 960),
            randomInt(5, 18),
            tema.secundario
        )
    }

    ctx.globalAlpha = 1

    // Marco premium.

    rectangulo(
        ctx,
        25, 25,
        950, 950,
        35
    )

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 5
    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 18
    ctx.stroke()
    ctx.shadowBlur = 0

    rectangulo(
        ctx,
        38, 38,
        924, 924,
        28
    )

    ctx.strokeStyle = tema.secundario + '30'
    ctx.lineWidth = 2
    ctx.stroke()

    // Encabezado.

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

    // Carita troll con corona torcida.

    dibujarCaraTroll(
        ctx,
        500,
        435,
        180
    )

    // Candado inferior.

    dibujarCandado(
        ctx,
        500,
        655,
        tema.principal
    )

    // Clasificación aleatoria.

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

    // Frase del meme.

    texto(
        ctx,
        descanso.frase,
        500, 855, 31,
        '#FFFFFF',
        850
    )

    // Pie de imagen.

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

    return sharp(
        canvas.toBuffer('image/png')
    )
        .jpeg({
            quality: 90,
            mozjpeg: true
        })
        .toBuffer()
}

// ============================================================
// EVITAR REPETIR DESCANSOS CONSECUTIVOS
// ============================================================

const ultimosDescansos = new Map()

function seleccionarDescanso(chatId) {
    const anterior = ultimosDescansos.get(chatId)

    let indice = randomInt(DESCANSOS.length)

    if (DESCANSOS.length > 1) {
        while (indice === anterior) {
            indice = randomInt(DESCANSOS.length)
        }
    }

    ultimosDescansos.delete(chatId)
    ultimosDescansos.set(chatId, indice)

    // Limitar memoria utilizada.

    if (ultimosDescansos.size > 1000) {
        const primero =
            ultimosDescansos.keys().next().value

        ultimosDescansos.delete(primero)
    }

    return DESCANSOS[indice]
}

// ============================================================
// RESPUESTA PARA USUARIOS SIN PERMISOS
// ============================================================

async function enviarDescanso(
    conn,
    m,
    participantes
) {
    const key = m.key || {}

    const autor =
        normalizar(key.participant) ||
        normalizar(m.sender) ||
        normalizar(key.participantAlt)

    const jid = autor
        ? await obtenerJidMencion(
            conn,
            autor,
            participantes
        )
        : ''

    const mencion = jid
        ? '@' + jid.split('@')[0]
        : 'Usuario'

    const descanso = seleccionarDescanso(
        m.chat
    )

    const tema = TEMAS_TROLL[
        randomInt(TEMAS_TROLL.length)
    ]

    const caption = `
╭━━〔 😂 *ROYAL TROLL* 〕━━╮
┃
┃ 👤 ${mencion}
┃
┃ ${descanso.mensaje}
┃
┃ 🔒 Comando exclusivo de owners.
┃
╰━━━━━━━━━━━━━━━━━━╯
`.trim()

    let imagen

    try {
        imagen = await crearImagenTroll(
            descanso,
            tema
        )
    } catch (error) {
        imagen = null
    }

    const mentions = jid ? [jid] : []

    // Si falla Canvas, enviar únicamente texto.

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

    // Imagen y mención en un solo mensaje.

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
        groupMetadata,
        isOwner,
        isROwner
    }
) => {
    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    // Control de ejecuciones simultáneas.

    if (procesando.has(m.chat)) return

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {
        return
    }

    procesando.add(m.chat)

    try {
        // ====================================================
        // OBTENER PARTICIPANTES
        // ====================================================

        const miembros = await obtenerParticipantes(
            conn,
            m,
            participants,
            groupMetadata
        )

        // ====================================================
        // COMPROBAR PERMISOS DE OWNER
        // ====================================================

        const autorizado = await comprobarOwner(
            conn,
            m,
            isOwner,
            isROwner,
            miembros
        )

        // ====================================================
        // USUARIO O ADMIN SIN PERMISOS
        // ====================================================

        if (!autorizado) {
            await enviarDescanso(
                conn,
                m,
                miembros
            )

            return
        }

        // ====================================================
        // OBTENER PROPIETARIOS
        // ====================================================

        const owners = obtenerOwners()

        if (owners.length < 2) {
            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '⚠️ Faltan propietarios en la configuración del bot.'
                },
                {
                    quoted: m
                }
            )

            return
        }

        // Orden original:
        // Pipe primero, Angee segunda.

        const [pipe, angee] = owners

        // ====================================================
        // RESOLVER MENCIONES PN / LID
        // ====================================================

        const [
            jidAngee,
            jidPipe
        ] = await Promise.all([
            obtenerJidMencion(
                conn,
                angee,
                miembros
            ),

            obtenerJidMencion(
                conn,
                pipe,
                miembros
            )
        ])

        if (!jidAngee || !jidPipe) return

        if (jidAngee === jidPipe) return

        // ====================================================
        // FOTOS DE PERFIL
        // ====================================================

        const [
            fotoAngee,
            fotoPipe
        ] = await Promise.all([
            obtenerFoto(
                conn,
                jidAngee
            ),

            obtenerFoto(
                conn,
                jidPipe
            )
        ])

        // ====================================================
        // CREAR IMAGEN PREMIUM
        // ====================================================

        let imagen

        try {
            imagen = await crearImagenOwners(
                fotoAngee,
                fotoPipe
            )

        } catch (error) {
            imagen = await crearImagenOwners(
                null,
                null
            )
        }

        // ====================================================
        // MENCIONES REALES
        // ====================================================

        const mentionAngee =
            '@' + jidAngee.split('@')[0]

        const mentionPipe =
            '@' + jidPipe.split('@')[0]

        const caption = `
╭━━━〔 👑 *OWNERS* 〕━━━╮
┃
┃ 👑 ${mentionAngee}
┃ └ Propietaria principal
┃
┃ 🛡️ ${mentionPipe}
┃ └ Creador y propietario
┃
╰━━━━━━━━━━━━━━━━━━╯

✨ _Royal Edition_
`.trim()

        // ====================================================
        // ENVIAR IMAGEN DE OWNERS
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                image: imagen,

                caption,

                mentions: [
                    jidAngee,
                    jidPipe
                ]
            },
            {
                quoted: m
            }
        )

    } catch (error) {
        // Sin registros de consola.
        // Sin mensajes adicionales.

    } finally {
        procesando.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(owner|owners|creador|dueños|duenos)$/i

handler.help = [
    'owner',
    'owners'
]

handler.tags = [
    'info'
]

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

// IMPORTANTE:
// Los permisos se comprueban dentro del plugin.
// Así podemos enviar la imagen troll personalizada.

handler.rowner = false
handler.owner = false

export default handler
