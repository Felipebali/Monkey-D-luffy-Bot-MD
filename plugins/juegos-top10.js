
/**
 * ============================================================
 * WHATSAPP-BOT — TOP 10 ULTRA V2.1
 * Golden Ranking Edition
 * ============================================================
 * Imagen personalizada.
 * Menciones reales.
 * Categorías libres.
 * Protección PN / LID.
 * Protección de owners.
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

const procesando = new Set()
const avisos = new Map()

let FUENTE = 'sans-serif'

try {
    const font = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    if (GlobalFonts.registerFromPath(font, 'TopRoboto')) {
        FUENTE = 'TopRoboto'
    }
} catch {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '2.1 ULTRA',
    maxParticipantes: 10,
    maxConcurrent: 3,
    maxCategoria: 120,
    cooldownAviso: 15000,
    excluirOwners: true,
    excluirAutor: false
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

💡 Usá *${prefijo}juegos* para activarlos.`
            },
            {
                quoted: m
            }
        )

    } catch {}
}

// ============================================================
// 🏆 COLORES Y POSICIONES
// ============================================================

const POSICIONES = [
    { emoji: '🥇', color: '#FFD700' },
    { emoji: '🥈', color: '#CBD5E1' },
    { emoji: '🥉', color: '#CD7F32' },
    { emoji: '🏅', color: '#FBBF24' },
    { emoji: '🎖️', color: '#F59E0B' },
    { emoji: '⭐', color: '#FDE68A' },
    { emoji: '✨', color: '#FDE68A' },
    { emoji: '💫', color: '#FDE68A' },
    { emoji: '🔥', color: '#FDE68A' },
    { emoji: '💎', color: '#FDE68A' }
]

// ============================================================
// 👤 NORMALIZAR IDENTIDADES PN Y LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    if (typeof valor === 'object') {

        valor =
            valor.id ||
            valor.jid ||
            valor.number ||
            valor.numero ||
            ''
    }

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    return jid
}

function jidValido(jid) {

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(
        normalizarJid(jid)
    )
}

// ============================================================
// 🔧 OBTENER IDENTIDADES PN Y LID
// ============================================================

async function obtenerIdentidades(conn, valores) {

    const ids = new Set()

    for (const valor of valores) {

        const jid = normalizarJid(valor)

        if (!jidValido(jid)) continue

        ids.add(jid)

        try {

            if (typeof conn.decodeJid === 'function') {

                const decoded = normalizarJid(
                    await conn.decodeJid(jid)
                )

                if (jidValido(decoded)) {
                    ids.add(decoded)
                }
            }

        } catch {}
    }

    const repository = conn.signalRepository || {}
    const mapping = repository.lidMapping

    if (!mapping) return ids

    for (const jid of [...ids]) {

        try {

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn = normalizarJid(
                    await mapping.getPNForLID(jid)
                )

                if (jidValido(pn)) {
                    ids.add(pn)
                }
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const lid = normalizarJid(
                    await mapping.getLIDForPN(jid)
                )

                if (jidValido(lid)) {
                    ids.add(lid)
                }
            }

        } catch {}
    }

    return ids
}

function coinciden(a, b) {

    for (const jid of a) {

        if (b.has(jid)) return true
    }

    return false
}

// ============================================================
// 🛡️ PROTEGER BOT Y OWNERS
// ============================================================

async function obtenerProtegidos(conn, m) {

    const usuarioBot = conn.user || {}

    const valores = [
        usuarioBot.id,
        usuarioBot.lid,
        usuarioBot.jid,
        usuarioBot.phoneNumber
    ]

    // Excluir owners.

    if (CONFIG.excluirOwners) {

        const owners = Array.isArray(global.owner)
            ? global.owner
            : []

        for (const owner of owners) {

            const valor = Array.isArray(owner)
                ? owner[0]
                : owner

            if (valor) {
                valores.push(valor)
            }
        }
    }

    // Excluir autor si está configurado.

    if (CONFIG.excluirAutor) {

        const key = m.key || {}

        valores.push(
            m.sender,
            key.participant,
            key.participantAlt
        )
    }

    return obtenerIdentidades(conn, valores)
}

// ============================================================
// 👥 OBTENER PARTICIPANTES SIN DUPLICADOS
// ============================================================

async function obtenerParticipantes(conn, m, metadata) {

    const protegidos =
        await obtenerProtegidos(conn, m)

    const resultado = []

    for (const p of metadata.participants || []) {

        if (!p) continue

        const valores = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ]

        const jid = valores
            .map(normalizarJid)
            .find(jidValido)

        if (!jid) continue

        const ids = await obtenerIdentidades(
            conn,
            valores
        )

        if (!ids.size) continue

        const participante = {
            jid,
            ids,

            nombre:
                p.notify ||
                p.name ||
                p.verifiedName ||
                ''
        }

        // Unificar identidades PN y LID.

        for (let i = resultado.length - 1; i >= 0; i--) {

            const anterior = resultado[i]

            if (!coinciden(anterior.ids, ids)) {
                continue
            }

            for (const id of anterior.ids) {
                ids.add(id)
            }

            if (!participante.nombre) {

                participante.nombre =
                    anterior.nombre
            }

            resultado.splice(i, 1)
        }

        resultado.push(participante)
    }

    // Excluir protegidos después de unificar identidades.

    return resultado.filter(
        p => !coinciden(p.ids, protegidos)
    )
}

// ============================================================
// 🎲 MEZCLAR PARTICIPANTES
// ============================================================

function mezclar(array) {

    const resultado = [...array]

    for (let i = resultado.length - 1; i > 0; i--) {

        const j = randomInt(i + 1)

        const temporal = resultado[i]

        resultado[i] = resultado[j]
        resultado[j] = temporal
    }

    return resultado
}

// ============================================================
// 🧹 LIMPIAR TEXTO
// ============================================================

function limpiarTexto(texto, maximo = 120) {

    return String(texto || '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, maximo)
}

// ============================================================
// 🛡️ FILTRO BÁSICO DE CATEGORÍAS
// ============================================================

function categoriaPermitida(categoria) {

    const texto = categoria
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

    const prohibidas =
        /\b(ladron|ladrona|violador|violadora|pedofilo|pedofila|asesino|asesina|criminal|suicida|drogadicto|drogadicta|gay|lesbiana|homosexual|infiel)\b/i

    return !prohibidas.test(texto)
}

// ============================================================
// 👤 OBTENER NOMBRE
// ============================================================

async function obtenerNombre(conn, participante) {

    let nombre = participante.nombre || ''

    if (!nombre) {

        try {

            if (typeof conn.getName === 'function') {

                const respuesta =
                    await conn.getName(participante.jid)

                if (respuesta) {
                    nombre = String(respuesta)
                }
            }

        } catch {}
    }

    nombre = limpiarTexto(nombre, 35)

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

    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)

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
    ancho = 850,
    align = 'center'
) {

    contenido = String(contenido)

    ctx.font = `bold ${size}px ${FUENTE}`
    ctx.textAlign = align
    ctx.textBaseline = 'middle'

    while (
        ctx.measureText(contenido).width > ancho &&
        size > 15
    ) {

        size -= 2

        ctx.font = `bold ${size}px ${FUENTE}`
    }

    ctx.fillStyle = color

    ctx.fillText(contenido, x, y, ancho)
}

// ============================================================
// 📝 DIVIDIR CATEGORÍA EN LÍNEAS
// ============================================================

function dividirTexto(ctx, contenido, maxWidth, size) {

    ctx.font = `bold ${size}px ${FUENTE}`

    const palabras = contenido.split(/\s+/)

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

    if (lineas.length > 3) {

        return [
            lineas[0],
            lineas[1],
            lineas.slice(2).join(' ')
        ]
    }

    return lineas
}

// ============================================================
// ⭐ ESTRELLA VECTORIAL
// ============================================================

function estrella(ctx, x, y, radio, color) {

    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()

    for (let i = 0; i < 10; i++) {

        const angulo =
            i * Math.PI / 5 - Math.PI / 2

        const r = i % 2 === 0
            ? radio
            : radio * 0.40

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
// 🏆 TROFEO VECTORIAL
// ============================================================

function dibujarTrofeo(ctx, x, y, size) {

    ctx.save()
    ctx.translate(x, y)

    ctx.scale(size / 100, size / 100)

    const oro = ctx.createLinearGradient(
        -60, -60, 60, 60
    )

    oro.addColorStop(0, '#FFF3B0')
    oro.addColorStop(0.35, '#FFD700')
    oro.addColorStop(0.70, '#D97706')
    oro.addColorStop(1, '#FDE68A')

    // Asas.

    ctx.strokeStyle = '#FBBF24'
    ctx.lineWidth = 10

    ctx.beginPath()
    ctx.moveTo(-42, -35)

    ctx.bezierCurveTo(
        -105, -55,
        -95, 30,
        -30, 25
    )

    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(42, -35)

    ctx.bezierCurveTo(
        105, -55,
        95, 30,
        30, 25
    )

    ctx.stroke()

    // Copa.

    ctx.beginPath()
    ctx.moveTo(-48, -55)
    ctx.lineTo(48, -55)

    ctx.bezierCurveTo(
        48, 15,
        30, 40,
        0, 40
    )

    ctx.bezierCurveTo(
        -30, 40,
        -48, 15,
        -48, -55
    )

    ctx.closePath()

    ctx.fillStyle = oro
    ctx.shadowColor = '#FFD700'
    ctx.shadowBlur = 20

    ctx.fill()

    ctx.shadowBlur = 0

    // Soporte.

    ctx.fillStyle = '#FBBF24'

    ctx.fillRect(
        -9, 35,
        18, 30
    )

    // Base.

    rectangulo(
        ctx,
        -42, 65,
        84, 16,
        5
    )

    ctx.fillStyle = oro
    ctx.fill()

    estrella(
        ctx,
        0, -12,
        20,
        '#FFF8D6'
    )

    ctx.restore()
}

// ============================================================
// 🎨 FONDO PREMIUM
// ============================================================

function dibujarFondo(ctx, W, H) {

    const fondo = ctx.createLinearGradient(
        0, 0, W, H
    )

    fondo.addColorStop(0, '#090909')
    fondo.addColorStop(0.5, '#241A08')
    fondo.addColorStop(1, '#0C0C0C')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Resplandor dorado.

    const brillo = ctx.createRadialGradient(
        W / 2, 200, 0,
        W / 2, 200, 650
    )

    brillo.addColorStop(0, '#FFD70025')
    brillo.addColorStop(1, '#FFD70000')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    const colores = [
        '#FFD700',
        '#FBBF24',
        '#FDE68A',
        '#FFFFFF',
        '#D97706'
    ]

    // Partículas.

    for (let i = 0; i < 180; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            colores[randomInt(colores.length)]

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

    ctx.globalAlpha = 1

    // Estrellas decorativas.

    for (let i = 0; i < 25; i++) {

        estrella(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(4, 14),
            '#FFD70035'
        )
    }

    // Marco exterior.

    rectangulo(
        ctx,
        25, 25,
        W - 50,
        H - 50,
        40
    )

    ctx.strokeStyle = '#FFD700'
    ctx.lineWidth = 4
    ctx.shadowColor = '#FFD700'
    ctx.shadowBlur = 12

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        40, 40,
        W - 80,
        H - 80,
        30
    )

    ctx.strokeStyle = '#FFD70030'
    ctx.lineWidth = 2
    ctx.stroke()
}

// ============================================================
// 👤 AVATAR DE INICIALES
// ============================================================

function dibujarIniciales(ctx, nombre, x, y, radio, color) {

    ctx.beginPath()

    ctx.arc(
        x, y,
        radio,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = color + '25'
    ctx.fill()

    ctx.strokeStyle = color
    ctx.lineWidth = 3
    ctx.stroke()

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
        radio * 0.90,
        color,
        radio * 1.7
    )
}

// ============================================================
// 🥇 PODIO DE LOS TRES PRIMEROS
// ============================================================

function dibujarPodio(ctx, ranking) {

    const posiciones = [
        {
            indice: 1,
            x: 205,
            y: 480,
            alto: 105
        },
        {
            indice: 0,
            x: 500,
            y: 430,
            alto: 155
        },
        {
            indice: 2,
            x: 795,
            y: 500,
            alto: 85
        }
    ]

    for (const puesto of posiciones) {

        const participante =
            ranking[puesto.indice]

        if (!participante) continue

        const color =
            POSICIONES[puesto.indice].color

        const x = puesto.x
        const y = puesto.y

        // Avatar.

        dibujarIniciales(
            ctx,
            participante.nombre,
            x,
            y,
            puesto.indice === 0 ? 62 : 50,
            color
        )

        // Nombre.

        texto(
            ctx,
            participante.nombre,
            x,
            y + 78,
            28,
            '#FFFFFF',
            255
        )

        // Base del podio.

        const baseY = 745 - puesto.alto

        const gradiente = ctx.createLinearGradient(
            x - 115,
            baseY,
            x + 115,
            745
        )

        gradiente.addColorStop(0, color + '65')
        gradiente.addColorStop(1, color + '15')

        rectangulo(
            ctx,
            x - 115,
            baseY,
            230,
            puesto.alto,
            18
        )

        ctx.fillStyle = gradiente
        ctx.fill()

        ctx.strokeStyle = color
        ctx.lineWidth = 3
        ctx.stroke()

        texto(
            ctx,
            `#${puesto.indice + 1}`,
            x,
            baseY + puesto.alto / 2,
            58,
            color,
            200
        )

        // Estrellas para el primer puesto.

        if (puesto.indice === 0) {

            estrella(
                ctx,
                x - 90,
                y - 30,
                18,
                '#FFD700'
            )

            estrella(
                ctx,
                x + 90,
                y - 30,
                18,
                '#FFD700'
            )
        }
    }
}

// ============================================================
// 🎨 CREAR IMAGEN DEL RANKING
// ============================================================

function crearImagen(ranking, categoria, grupo) {

    const W = 1000

    const restantes =
        Math.max(0, ranking.length - 3)

    const H =
        900 + restantes * 88

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, W, H)

    // ========================================================
    // 🏆 TROFEO PRINCIPAL
    // ========================================================

    dibujarTrofeo(
        ctx,
        500, 100,
        85
    )

    // ========================================================
    // ENCABEZADO
    // ========================================================

    texto(
        ctx,
        `TOP ${ranking.length} ULTRA`,
        500, 220, 75,
        '#FFD700'
    )

    texto(
        ctx,
        'GOLDEN RANKING EDITION',
        500, 275, 25,
        '#FDE68A'
    )

    texto(
        ctx,
        grupo,
        500, 315, 23,
        '#CBD5E1',
        850
    )

    // ========================================================
    // 🎯 CATEGORÍA
    // ========================================================

    rectangulo(
        ctx,
        75, 340,
        850, 85,
        20
    )

    ctx.fillStyle = '#FFD70012'
    ctx.fill()

    ctx.strokeStyle = '#FFD70045'
    ctx.lineWidth = 2
    ctx.stroke()

    const lineas = dividirTexto(
        ctx,
        categoria,
        790,
        28
    )

    const inicio =
        382 - (lineas.length - 1) * 13

    lineas.forEach((linea, i) => {

        texto(
            ctx,
            linea,
            500,
            inicio + i * 26,
            28,
            '#FFFFFF',
            790
        )
    })

    // ========================================================
    // 🥇 PODIO PRINCIPAL
    // ========================================================

    ctx.save()

    ctx.translate(0, 65)

    dibujarPodio(ctx, ranking)

    ctx.restore()

    // ========================================================
    // 📊 RESTO DEL RANKING
    // ========================================================

    for (let i = 3; i < ranking.length; i++) {

        const participante = ranking[i]

        const color = POSICIONES[i].color

        const y =
            825 + (i - 3) * 88

        rectangulo(
            ctx,
            65, y,
            870, 76,
            18
        )

        ctx.fillStyle = '#FFFFFF09'
        ctx.fill()

        ctx.strokeStyle = '#FFD70025'
        ctx.lineWidth = 2
        ctx.stroke()

        // Posición.

        texto(
            ctx,
            `#${i + 1}`,
            125,
            y + 38,
            34,
            color,
            90
        )

        // Iniciales.

        dibujarIniciales(
            ctx,
            participante.nombre,
            225,
            y + 38,
            26,
            color
        )

        // Nombre.

        texto(
            ctx,
            participante.nombre,
            280,
            y + 38,
            31,
            '#FFFFFF',
            600,
            'left'
        )
    }

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    texto(
        ctx,
        'WHATSAPP-BOT • GOLDEN EDITION',
        500, H - 48, 21,
        '#FDE68A'
    )

    texto(
        ctx,
        'Ranking generado al azar • Solo diversión',
        500, H - 27, 16,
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
        text,
        args,
        groupMetadata,
        usedPrefix,
        command
    } = {}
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

    if (procesando.size >= CONFIG.maxConcurrent) {
        return
    }

    procesando.add(m.chat)

    try {

        // ====================================================
        // 🎯 OBTENER CATEGORÍA PERSONALIZADA
        // ====================================================

        let categoria = limpiarTexto(
            text ||
            (
                Array.isArray(args)
                    ? args.join(' ')
                    : ''
            ),
            CONFIG.maxCategoria
        )

        // Compatibilidad con handlers que no pasan text.

        if (!categoria && m.text) {

            categoria = limpiarTexto(
                String(m.text)
                    .trim()
                    .split(/\s+/)
                    .slice(1)
                    .join(' '),

                CONFIG.maxCategoria
            )
        }

        // ====================================================
        // 📋 MOSTRAR EJEMPLOS
        // ====================================================

        if (!categoria) {

            const cmd = command || 'top10'

            await conn.sendMessage(
                m.chat,
                {
                    text:
`╭━━〔 🏆 *TOP 10 ULTRA* 〕━━╮
┃
┃ Escribí una categoría.
┃
┃ ${prefijo}${cmd} más divertidos
┃ ${prefijo}${cmd} más activos
┃ ${prefijo}${cmd} más dormilones
┃ ${prefijo}${cmd} mejores amigos
┃
╰━━━━━━━━━━━━━━━━━━╯`
                },
                {
                    quoted: m
                }
            )

            return
        }

        // ====================================================
        // 🛡️ EVITAR CATEGORÍAS ACUSATORIAS
        // ====================================================

        if (!categoriaPermitida(categoria)) {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '🎲 Elegí una categoría divertida, sin acusaciones personales.'
                },
                {
                    quoted: m
                }
            )

            return
        }

        categoria =
            categoria.charAt(0).toUpperCase() +
            categoria.slice(1)

        // ====================================================
        // 👥 OBTENER METADATA DEL GRUPO
        // ====================================================

        let metadata = groupMetadata

        if (
            !metadata ||
            !Array.isArray(metadata.participants)
        ) {

            metadata =
                await conn.groupMetadata(m.chat)
        }

        if (!metadata) return

        const grupo = limpiarTexto(
            metadata.subject || 'Grupo',
            80
        )

        // ====================================================
        // 👤 OBTENER PARTICIPANTES
        // ====================================================

        const participantes =
            await obtenerParticipantes(
                conn,
                m,
                metadata
            )

        // ====================================================
        // 🎮 SEGUNDA COMPROBACIÓN DE JUEGOS
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        if (!participantes.length) {
            return
        }

        // ====================================================
        // 🎲 SORTEAR HASTA 10 PARTICIPANTES
        // ====================================================

        const seleccion = mezclar(
            participantes
        ).slice(
            0,
            CONFIG.maxParticipantes
        )

        // ====================================================
        // 👤 OBTENER NOMBRES
        // ====================================================

        const ranking = await Promise.all(

            seleccion.map(
                async (participante, i) => {

                    return {
                        posicion: i + 1,

                        jid: participante.jid,

                        nombre: await obtenerNombre(
                            conn,
                            participante
                        )
                    }
                }
            )
        )

        // ====================================================
        // 🎮 ÚLTIMA COMPROBACIÓN DE JUEGOS
        // Evita generar imágenes si fueron desactivados
        // mientras se obtenían los nombres.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        const imagen = crearImagen(
            ranking,
            categoria,
            grupo
        )

        // ====================================================
        // 🔔 PREPARAR MENCIONES REALES
        // ====================================================

        const mentions = ranking.map(
            participante => participante.jid
        )

        const lista = ranking.map(
            (participante, i) => {

                const mention =
                    '@' +
                    participante.jid.split('@')[0]

                return (
                    `${POSICIONES[i].emoji} ` +
                    `*${i + 1}.* ${mention}`
                )
            }
        ).join('\n')

        // ====================================================
        // 📝 CAPTION
        // ====================================================

        const caption =

            `🏆 *TOP ${ranking.length} ULTRA*\n\n` +

            `🎯 *Categoría:* ${categoria}\n\n` +

            lista +

            '\n\n🎲 Ranking generado al azar.'

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENCIONES JUNTAS
        // ====================================================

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

handler.help = [
    'top10 <categoría>',
    'top <categoría>',
    'ranking <categoría>'
]

handler.tags = ['fun', 'juego']

handler.command = /^(top10|top|ranking)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
