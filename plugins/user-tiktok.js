/**
 * TIKTOK ULTRA V3.2
 * CLEAN SELFIE EDITION
 * WHATSAPP-BOT
 */

import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'

const require = createRequire(import.meta.url)

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '3.2 ULTRA',
    width: 1000,
    height: 1100,
    maxConcurrent: 3,
    pausa429: 15 * 60 * 1000,
    timeoutLid: 1500,
    maxRegistros: 10000,
    maxCache: 5000,
    cacheIdentidad: 5 * 60 * 1000
}

const DB = path.resolve('./database/tiktok.json')
const KEY = Symbol.for('whatsapp-bot.tiktok.v30')

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        procesando: new Set(),
        pausaHasta: 0,
        estilos: new Map(),
        identidades: new Map()
    }
}

const memoria = globalThis[KEY]

// 🎨 Estilos premium

const ESTILOS = {
    classic: {
        nombre: 'TikTok Classic',
        fondo: ['#08090D', '#181923', '#08090D'],
        colores: ['#25F4EE', '#FFFFFF', '#FE2C55'],
        claro: '#FFFFFF'
    },
    black: {
        nombre: 'Black Diamond',
        fondo: ['#080808', '#161616', '#252525'],
        colores: ['#FFFFFF', '#777777', '#EEEEEE'],
        claro: '#EEEEEE'
    },
    neon: {
        nombre: 'Neon Cyberpunk',
        fondo: ['#100B29', '#170B35', '#260A40'],
        colores: ['#6324FF', '#00EFFF', '#FF00B8'],
        claro: '#B5F9FF'
    },
    gold: {
        nombre: 'Royal Gold',
        fondo: ['#100D08', '#352514', '#140E09'],
        colores: ['#FFF3B0', '#D4AF37', '#B57B29'],
        claro: '#FFF3B0'
    },
    ocean: {
        nombre: 'Ocean Blue',
        fondo: ['#031D38', '#082F49', '#075985'],
        colores: ['#BAE6FD', '#38BDF8', '#0284C7'],
        claro: '#BAE6FD'
    },
    rose: {
        nombre: 'Rose Luxury',
        fondo: ['#210C22', '#541B3E', '#200D29'],
        colores: ['#FFE2ED', '#F77CB4', '#D4AF37'],
        claro: '#FFE2ED'
    },
    emerald: {
        nombre: 'Emerald',
        fondo: ['#031A12', '#064E3B', '#022C22'],
        colores: ['#A7F3D0', '#10B981', '#059669'],
        claro: '#A7F3D0'
    },
    fire: {
        nombre: 'Fire Edition',
        fondo: ['#260500', '#450A0A', '#7F1D1D'],
        colores: ['#FDE047', '#F97316', '#EF4444'],
        claro: '#FDE68A'
    },
    purple: {
        nombre: 'Purple Galaxy',
        fondo: ['#100820', '#2E1065', '#3B0764'],
        colores: ['#E9D5FF', '#A855F7', '#7C3AED'],
        claro: '#E9D5FF'
    },
    silver: {
        nombre: 'Silver Platinum',
        fondo: ['#20252E', '#334155', '#111827'],
        colores: ['#F8FAFC', '#94A3B8', '#CBD5E1'],
        claro: '#F8FAFC'
    }
}

const ALIAS = {
    clasico: 'classic',
    original: 'classic',
    negro: 'black',
    diamante: 'black',
    cyberpunk: 'neon',
    dorado: 'gold',
    oro: 'gold',
    azul: 'ocean',
    oceano: 'ocean',
    rosa: 'rose',
    verde: 'emerald',
    esmeralda: 'emerald',
    fuego: 'fire',
    morado: 'purple',
    violeta: 'purple',
    galaxia: 'purple',
    plata: 'silver',
    plateado: 'silver'
}

// 🔤 Fuente

let FUENTE = 'sans-serif'

for (const archivo of [
    '@fontsource/roboto/files/roboto-latin-700-normal.woff2',
    '@fontsource/roboto/files/roboto-latin-700-normal.woff'
]) {
    try {
        if (GlobalFonts.registerFromPath(
            require.resolve(archivo),
            'TikTokRoboto'
        )) {
            FUENTE = 'TikTokRoboto'
            break
        }
    } catch {}
}

// 🛡️ Protección 429

function es429(error) {
    return [
        error,
        error?.message,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode,
        error?.data?.statusCode
    ].some(valor =>
        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor ?? ''))
    )
}

function pausado() {
    return Date.now() < memoria.pausaHasta
}

function activarPausa() {
    memoria.pausaHasta = Date.now() + CONFIG.pausa429
}

function limitarMapa(mapa) {
    while (mapa.size > CONFIG.maxCache) {
        mapa.delete(mapa.keys().next().value)
    }
}

function conTimeout(promesa, ms) {
    let timer

    return Promise.race([
        Promise.resolve(promesa),
        new Promise(resolve => {
            timer = setTimeout(() => resolve(null), ms)
        })
    ]).finally(() => clearTimeout(timer))
}

// 🆔 Identidades PN / LID

function normalizarJid(valor, dominio = 's.whatsapp.net') {
    if (
        typeof valor !== 'string' &&
        typeof valor !== 'number'
    ) return ''

    let jid = String(valor)
        .trim()
        .toLowerCase()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@' + dominio
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function ids(...valores) {
    return [...new Set(
        valores
            .flat(Infinity)
            .map(valor => normalizarJid(valor))
            .filter(Boolean)
    )]
}

function identidadesValidas(valores) {
    return valores.length > 0 &&
        valores.filter(jid =>
            jid.endsWith('@s.whatsapp.net')
        ).length <= 1 &&
        valores.filter(jid =>
            jid.endsWith('@lid')
        ).length <= 1
}

function obtenerRemitente(m) {
    return ids(
        m.sender,
        m.senderAlt,
        m.senderPn,
        normalizarJid(m.senderLid, 'lid'),
        m.key?.participant,
        m.key?.participantAlt,
        m.key?.participantPn,
        normalizarJid(m.key?.participantLid, 'lid')
    )
}

async function resolverIdentidades(conn, valores) {
    const resultado = ids(valores)

    if (!identidadesValidas(resultado)) return []

    const mapping = conn?.signalRepository?.lidMapping

    for (const jid of [...resultado]) {
        const cache = memoria.identidades.get(jid)

        if (cache && cache.expira > Date.now()) {
            resultado.push(cache.valor)
            continue
        }

        if (!mapping || pausado()) continue

        const esLid = jid.endsWith('@lid')

        const metodo = esLid
            ? 'getPNForLID'
            : 'getLIDForPN'

        if (typeof mapping[metodo] !== 'function') {
            continue
        }

        try {
            const valor = await conTimeout(
                mapping[metodo](jid),
                CONFIG.timeoutLid
            )

            const normalizado = normalizarJid(
                valor,
                esLid ? 's.whatsapp.net' : 'lid'
            )

            if (!normalizado) continue

            if (!normalizado.endsWith(
                esLid ? '@s.whatsapp.net' : '@lid'
            )) continue

            if (!identidadesValidas(
                ids(resultado, normalizado)
            )) return []

            resultado.push(normalizado)

            const expira = Date.now() + CONFIG.cacheIdentidad

            memoria.identidades.set(jid, {
                valor: normalizado,
                expira
            })

            memoria.identidades.set(normalizado, {
                valor: jid,
                expira
            })

        } catch (error) {
            if (es429(error)) {
                activarPausa()
                break
            }
        }
    }

    limitarMapa(memoria.identidades)

    const unicos = ids(resultado)

    return identidadesValidas(unicos) ? unicos : []
}

// 💾 Base de datos

function cargarDB() {
    try {
        const db = JSON.parse(fs.readFileSync(DB, 'utf8'))

        if (!db || !Array.isArray(db.usuarios)) {
            throw new Error('Base de TikTok inválida.')
        }

        return db

    } catch (error) {
        if (error.code !== 'ENOENT') throw error

        return {
            version: 3,
            usuarios: []
        }
    }
}

function guardarDB(db) {
    fs.mkdirSync(path.dirname(DB), {
        recursive: true
    })

    fs.writeFileSync(
        DB + '.tmp',
        JSON.stringify(db, null, 2),
        { mode: 0o600 }
    )

    fs.renameSync(DB + '.tmp', DB)
}

function buscarRegistro(db, chat, identidades) {
    const coincidencias = db.usuarios.filter(registro =>
        registro.chat === chat &&
        Array.isArray(registro.ids) &&
        registro.ids.some(jid => identidades.includes(jid))
    )

    if (coincidencias.length > 1) {
        throw new Error('Identidad ambigua.')
    }

    const registro = coincidencias[0]

    if (!registro) return null

    if (!identidadesValidas(
        ids(registro.ids, identidades)
    )) {
        throw new Error('Identidad incompatible.')
    }

    return registro
}

// 🎵 Validar usuario

function obtenerUsuario(entrada) {
    let usuario = String(entrada || '').trim()

    if (!usuario || usuario.length > 2048) return ''

    if (
        /^(https?:\/\/|(?:www\.|m\.)?tiktok\.com\/)/i
            .test(usuario)
    ) {
        try {
            if (!/^https?:\/\//i.test(usuario)) {
                usuario = 'https://' + usuario
            }

            const url = new URL(usuario)

            if (![
                'tiktok.com',
                'www.tiktok.com',
                'm.tiktok.com'
            ].includes(url.hostname.toLowerCase())) {
                return ''
            }

            if (
                url.username ||
                url.password ||
                url.port
            ) return ''

            const partes = url.pathname
                .split('/')
                .filter(Boolean)

            if (partes.length !== 1) return ''

            usuario = decodeURIComponent(partes[0])

            if (!usuario.startsWith('@')) return ''

        } catch {
            return ''
        }
    }

    usuario = usuario
        .replace(/^@/, '')
        .trim()
        .toLowerCase()

    if (!/^[a-z0-9._]{1,24}$/.test(usuario)) {
        return ''
    }

    if (usuario.endsWith('.')) return ''

    return usuario
}

function enlacePerfil(usuario) {
    return `https://www.tiktok.com/@${usuario}`
}

function seleccionarEstilo(chat, solicitado) {
    if (solicitado) {
        const nombre = solicitado.toLowerCase()
        const estilo = ALIAS[nombre] || nombre

        if (Object.prototype.hasOwnProperty.call(
            ESTILOS,
            estilo
        )) {
            return ESTILOS[estilo]
        }

        if (!['random', 'aleatorio'].includes(nombre)) {
            return null
        }
    }

    const anterior = memoria.estilos.get(chat)

    const opciones = Object.keys(ESTILOS)
        .filter(estilo => estilo !== anterior)

    const elegido = opciones[randomInt(opciones.length)]

    memoria.estilos.set(chat, elegido)

    limitarMapa(memoria.estilos)

    return ESTILOS[elegido]
}

// 🖌️ Herramientas gráficas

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

function degradado(ctx, x, y, w, h, colores) {
    const gradiente = ctx.createLinearGradient(
        x, y + h, x + w, y
    )

    colores.forEach((color, i) => {
        gradiente.addColorStop(
            i / Math.max(1, colores.length - 1),
            color
        )
    })

    return gradiente
}

function texto(ctx, contenido, x, y, size, color, ancho = 850) {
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
    ctx.fillText(contenido, x, y, ancho)
}

function destello(ctx, x, y, size, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()

    ctx.moveTo(0, -size)
    ctx.lineTo(size * 0.23, -size * 0.23)
    ctx.lineTo(size, 0)
    ctx.lineTo(size * 0.23, size * 0.23)
    ctx.lineTo(0, size)
    ctx.lineTo(-size * 0.23, size * 0.23)
    ctx.lineTo(-size, 0)
    ctx.lineTo(-size * 0.23, -size * 0.23)
    ctx.closePath()

    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
}

function diamante(ctx, x, y, size, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()

    ctx.moveTo(0, -size)
    ctx.lineTo(size * 0.75, 0)
    ctx.lineTo(0, size)
    ctx.lineTo(-size * 0.75, 0)
    ctx.closePath()

    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
}

function iluminar(ctx, x, y, radio, color) {
    const brillo = ctx.createRadialGradient(
        x, y, 0,
        x, y, radio
    )

    brillo.addColorStop(0, color + '45')
    brillo.addColorStop(1, color + '00')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, CONFIG.width, CONFIG.height)
}

// 🎵 Logo TikTok

function notaMusical(ctx, x, y, size, color) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(size / 200, size / 200)
    ctx.beginPath()

    ctx.moveTo(12, -90)
    ctx.lineTo(43, -90)

    ctx.bezierCurveTo(
        45, -61,
        67, -43,
        91, -42
    )

    ctx.lineTo(91, -10)

    ctx.bezierCurveTo(
        72, -10,
        55, -17,
        43, -27
    )

    ctx.lineTo(43, 48)

    ctx.bezierCurveTo(
        43, 83,
        15, 102,
        -15, 102
    )

    ctx.bezierCurveTo(
        -49, 102,
        -72, 78,
        -72, 48
    )

    ctx.bezierCurveTo(
        -72, 13,
        -43, -9,
        -10, -4
    )

    ctx.lineTo(-10, 29)

    ctx.bezierCurveTo(
        -26, 24,
        -40, 34,
        -40, 48
    )

    ctx.bezierCurveTo(
        -40, 62,
        -30, 70,
        -15, 70
    )

    ctx.bezierCurveTo(
        3, 70,
        12, 60,
        12, 45
    )

    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()
    ctx.restore()
}

function dibujarLogo(ctx, x, y, size) {
    ctx.save()

    ctx.shadowColor = '#25F4EE'
    ctx.shadowBlur = 35

    rectangulo(
        ctx,
        x - size / 2,
        y - size / 2,
        size,
        size,
        size * 0.25
    )

    ctx.fillStyle = '#08090D'
    ctx.fill()
    ctx.shadowBlur = 0

    ctx.strokeStyle = '#FFFFFF35'
    ctx.lineWidth = 3
    ctx.stroke()

    notaMusical(
        ctx, x - 9, y - 6,
        size * 0.65, '#25F4EE'
    )

    notaMusical(
        ctx, x + 9, y + 6,
        size * 0.65, '#FE2C55'
    )

    notaMusical(
        ctx, x, y,
        size * 0.65, '#FFFFFF'
    )

    ctx.restore()
}

// 🌌 Fondo premium

function dibujarFondo(ctx, estilo) {
    const W = CONFIG.width
    const H = CONFIG.height

    ctx.fillStyle = degradado(
        ctx, 0, 0, W, H,
        estilo.fondo
    )

    ctx.fillRect(0, 0, W, H)

    iluminar(ctx, 150, 180, 430, estilo.colores[0])

    iluminar(
        ctx, 850, 850, 450,
        estilo.colores[estilo.colores.length - 1]
    )

    ctx.save()
    ctx.globalAlpha = 0.09
    ctx.strokeStyle = estilo.claro
    ctx.lineWidth = 1

    for (let i = -H; i < W + H; i += 65) {
        ctx.beginPath()
        ctx.moveTo(i, 0)
        ctx.lineTo(i + H, H)
        ctx.stroke()
    }

    ctx.restore()

    rectangulo(ctx, 35, 35, W - 70, H - 70, 50)

    ctx.strokeStyle = degradado(
        ctx, 0, 0, W, H,
        estilo.colores
    )

    ctx.lineWidth = 5
    ctx.stroke()

    rectangulo(ctx, 53, 53, W - 106, H - 106, 42)

    ctx.strokeStyle = estilo.claro + '35'
    ctx.lineWidth = 2
    ctx.stroke()

    for (let i = 0; i < 45; i++) {
        const x = randomInt(65, W - 65)
        const y = randomInt(65, H - 65)
        const size = randomInt(2, 7)

        ctx.globalAlpha = 0.35
        destello(ctx, x, y, size, estilo.claro)
    }

    ctx.globalAlpha = 1

    for (const [x, y] of [
        [90, 90],
        [910, 90],
        [90, 1010],
        [910, 1010]
    ]) {
        diamante(ctx, x, y, 14, estilo.claro)
    }
}

// 💎 Tarjeta premium

async function crearImagen(usuario, estilo) {
    const W = CONFIG.width
    const H = CONFIG.height

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    dibujarFondo(ctx, estilo)

    texto(ctx, CONFIG.nombre, W / 2, 110, 30, estilo.claro)

    texto(ctx, 'TIKTOK ULTRA', W / 2, 180, 68, '#FFFFFF')

    texto(
        ctx,
        'PREMIUM PROFILE EDITION',
        W / 2, 235,
        25, estilo.claro
    )

    for (let i = 0; i < 3; i++) {
        ctx.beginPath()

        ctx.arc(
            W / 2,
            410,
            145 + i * 18,
            0,
            Math.PI * 2
        )

        ctx.strokeStyle = estilo.colores[
            i % estilo.colores.length
        ]

        ctx.globalAlpha = 0.25
        ctx.lineWidth = 3
        ctx.stroke()
    }

    ctx.globalAlpha = 1

    dibujarLogo(ctx, W / 2, 410, 245)

    destello(ctx, 275, 310, 25, estilo.claro)
    destello(ctx, 725, 310, 25, estilo.claro)
    destello(ctx, 260, 490, 16, estilo.claro)
    destello(ctx, 740, 490, 16, estilo.claro)

    rectangulo(ctx, 105, 610, 790, 155, 30)

    ctx.fillStyle = '#00000065'
    ctx.fill()

    ctx.strokeStyle = degradado(
        ctx, 105, 610, 790, 155,
        estilo.colores
    )

    ctx.lineWidth = 3
    ctx.stroke()

    texto(
        ctx,
        'PERFIL DE TIKTOK',
        W / 2, 650,
        25, estilo.claro
    )

    texto(
        ctx,
        usuario,
        W / 2, 710,
        58, '#FFFFFF', 720
    )

    rectangulo(ctx, 105, 805, 790, 115, 28)

    ctx.fillStyle = '#FFFFFF10'
    ctx.fill()

    ctx.strokeStyle = estilo.claro + '65'
    ctx.lineWidth = 2
    ctx.stroke()

    texto(
        ctx,
        'ENLACE DEL PERFIL',
        W / 2, 838,
        23, estilo.claro
    )

    texto(
        ctx,
        enlacePerfil(usuario),
        W / 2, 880,
        30, '#FFFFFF', 730
    )

    texto(
        ctx,
        estilo.nombre.toUpperCase(),
        W / 2, 970,
        26, estilo.claro
    )

    texto(
        ctx,
        `WHATSAPP-BOT • ${CONFIG.version}`,
        W / 2, 1020,
        22, '#FFFFFF'
    )

    return canvas.toBuffer('image/jpeg', 90)
}

// 📤 Enviar mensaje

async function enviar(conn, m, contenido) {
    if (pausado()) return

    if (!m.isGroup || !m.chat.endsWith('@g.us')) {
        return
    }

    await conn.sendMessage(
        m.chat,
        typeof contenido === 'string'
            ? { text: contenido }
            : contenido,
        { quoted: m }
    )
}

// 📋 Menú

async function enviarAyuda(conn, m, prefix) {
    await enviar(conn, m,
`╭━━〔 🎵 *TIKTOK ULTRA* 〕━━╮
┃
┃ 👤 *CONSULTAR PERFIL*
┃ ${prefix}tt usuario
┃
┃ 💾 *REGISTRAR PERFIL*
┃ ${prefix}settt usuario
┃
┃ 🗑️ *ELIMINAR REGISTRO*
┃ ${prefix}deltt
┃
┃ 💎 *TU PERFIL*
┃ ${prefix}tt
┃
┃ 👥 *OTRO PARTICIPANTE*
┃ Citá su mensaje y usá ${prefix}tt
┃
┃ 🎨 *ESTILOS PREMIUM*
┃ ${prefix}tt estilos
┃ ${prefix}tt usuario gold
┃
┃ ⚡ Sin cooldown
┃ 🔗 Enlace directo al perfil
┃
╰━━〔 *WHATSAPP-BOT* 〕━━╯`)
}

async function mostrarEstilos(conn, m, prefix) {
    const lista = Object.entries(ESTILOS)
        .map(([id, estilo], i) =>
            `┃ ${i + 1}. *${id}* — ${estilo.nombre}`
        )
        .join('\n')

    await enviar(conn, m,
`╭━━〔 🎨 *TIKTOK STYLES* 〕━━╮
┃
${lista}
┃
┃ 🎲 random — Aleatorio
┃
┃ 📌 Ejemplo:
┃ ${prefix}tt usuario gold
┃
╰━━〔 *WHATSAPP-BOT* 〕━━╯`)
}

// 💾 Registrar perfil

async function registrarTikTok(conn, m, entrada, prefix) {
    const usuario = obtenerUsuario(entrada)

    if (!usuario) {
        return enviar(conn, m,
            `🎵 Escribí un usuario válido.\n\n` +
            `Ejemplo: *${prefix}settt usuario*`
        )
    }

    const identidades = await resolverIdentidades(
        conn,
        obtenerRemitente(m)
    )

    if (!identidades.length || pausado()) return

    const db = cargarDB()

    const registro = buscarRegistro(
        db,
        m.chat,
        identidades
    )

    if (registro) {
        registro.usuario = usuario

        registro.ids = ids(
            registro.ids,
            identidades
        )

        registro.actualizado = Date.now()

    } else {
        if (db.usuarios.length >= CONFIG.maxRegistros) {
            return enviar(
                conn, m,
                '⚠️ Se alcanzó el límite de registros.'
            )
        }

        db.usuarios.push({
            chat: m.chat,
            ids: identidades,
            usuario,
            creado: Date.now(),
            actualizado: Date.now()
        })
    }

    guardarDB(db)

    await enviar(conn, m,
`╭━━〔 🎵 *TIKTOK REGISTRADO* 〕━━╮
┃
┃ 👤 Usuario: *${usuario}*
┃
┃ 🔗 ${enlacePerfil(usuario)}
┃
┃ 💎 Consultalo con ${prefix}tt
┃
╰━━〔 *WHATSAPP-BOT* 〕━━╯`)
}

// 🗑️ Eliminar perfil

async function eliminarTikTok(conn, m) {
    const identidades = await resolverIdentidades(
        conn,
        obtenerRemitente(m)
    )

    if (!identidades.length || pausado()) return

    const db = cargarDB()

    const registro = buscarRegistro(
        db,
        m.chat,
        identidades
    )

    if (!registro) {
        return enviar(
            conn, m,
            '🎵 No tenés un TikTok registrado.'
        )
    }

    db.usuarios = db.usuarios.filter(
        item => item !== registro
    )

    guardarDB(db)

    await enviar(conn, m,
        '🗑️ Tu perfil de TikTok fue eliminado correctamente.'
    )
}

// 👥 Participantes

function obtenerMenciones(m) {
    return ids(
        m.mentionedJid || [],
        m.msg?.contextInfo?.mentionedJid || [],
        m.message?.extendedTextMessage
            ?.contextInfo?.mentionedJid || []
    )
}

function obtenerCitado(m) {
    const citado = m.quoted

    if (!citado) return []

    const chat = citado.chat || citado.key?.remoteJid

    if (chat && chat !== m.chat) return []

    return ids(
        citado.sender,
        citado.senderAlt,
        citado.senderPn,
        normalizarJid(citado.senderLid, 'lid'),
        citado.participant,
        citado.key?.participant,
        citado.key?.participantAlt
    )
}

async function buscarTikTok(conn, m, referencias) {
    const identidades = await resolverIdentidades(
        conn,
        referencias
    )

    if (!identidades.length || pausado()) {
        return null
    }

    const db = cargarDB()

    const registro = buscarRegistro(
        db,
        m.chat,
        identidades
    )

    if (!registro) return null

    return obtenerUsuario(registro.usuario)
}

function crearCaption(usuario, estilo) {
    return `╭━━〔 🎵 *TIKTOK ULTRA* 〕━━╮
┃
┃ 👤 Usuario: *${usuario}*
┃
┃ 🔗 *Perfil de TikTok:*
┃ ${enlacePerfil(usuario)}
┃
┃ 💎 Diseño: ${estilo.nombre}
┃
╰━━〔 *WHATSAPP-BOT* 〕━━╯`
}

// 🚀 Handler

const handler = async (m, {
    conn,
    text = '',
    args = [],
    command,
    usedPrefix = '.'
}) => {
    if (!m.isGroup) return
    if (!m.chat?.endsWith('@g.us')) return
    if (pausado()) return

    const cmd = String(command || '').toLowerCase()

    if (cmd === 't' && usedPrefix !== '.') return

    const entrada = String(
        text || args.join(' ')
    ).trim()

    if (memoria.procesando.has(m.chat)) return

    if (
        memoria.procesando.size >= CONFIG.maxConcurrent
    ) return

    memoria.procesando.add(m.chat)

    try {
        if (m.key?.id) {
            try {
                await conn.sendMessage(m.chat, {
                    react: {
                        text: '🤳',
                        key: m.key
                    }
                })
            } catch (error) {
                if (es429(error)) {
                    activarPausa()
                    return
                }
            }
        }

        if (cmd === 't') {
            return await enviarAyuda(
                conn, m, usedPrefix
            )
        }

        if (cmd === 'settt') {
            return await registrarTikTok(
                conn, m, entrada, usedPrefix
            )
        }

        if (cmd === 'deltt') {
            return await eliminarTikTok(conn, m)
        }

        if (
            ['estilos', 'styles'].includes(
                entrada.toLowerCase()
            )
        ) {
            return await mostrarEstilos(
                conn, m, usedPrefix
            )
        }

        let usuario = ''
        let estiloSolicitado = ''

        const partes = entrada
            ? entrada.split(/\s+/)
            : []

        const menciones = obtenerMenciones(m)
        const citado = obtenerCitado(m)

        if (menciones.length) {
            if (!identidadesValidas(menciones)) {
                return enviar(
                    conn, m,
                    '🎵 Seleccioná un solo participante.'
                )
            }

            const restantes = partes.filter(
                parte => !/^@\d+$/.test(parte)
            )

            if (restantes.length > 1) {
                return enviarAyuda(
                    conn, m, usedPrefix
                )
            }

            estiloSolicitado = restantes[0] || ''

            usuario = await buscarTikTok(
                conn, m, menciones
            )

        } else if (
            !partes.length ||
            (
                citado.length &&
                partes.length === 1 &&
                (
                    Object.prototype.hasOwnProperty.call(
                        ESTILOS,
                        ALIAS[partes[0].toLowerCase()] ||
                        partes[0].toLowerCase()
                    ) ||
                    ['random', 'aleatorio'].includes(
                        partes[0].toLowerCase()
                    )
                )
            )
        ) {
            estiloSolicitado = partes[0] || ''

            usuario = await buscarTikTok(
                conn,
                m,
                citado.length
                    ? citado
                    : obtenerRemitente(m)
            )

        } else {
            if (partes.length > 2) {
                return enviarAyuda(
                    conn, m, usedPrefix
                )
            }

            usuario = obtenerUsuario(partes[0])
            estiloSolicitado = partes[1] || ''

            if (!usuario) {
                return enviar(conn, m,
                    `🎵 Usuario o enlace de perfil inválido.\n\n` +
                    `Ejemplo: *${usedPrefix}tt usuario*`
                )
            }
        }

        if (pausado()) return

        if (!usuario) {
            return enviar(conn, m,
                `🎵 No se encontró un perfil registrado.\n\n` +
                `💡 Registrá el tuyo con *${usedPrefix}settt usuario*`
            )
        }

        const estilo = seleccionarEstilo(
            m.chat,
            estiloSolicitado
        )

        if (!estilo) {
            return enviar(conn, m,
                `🎨 Estilo inválido.\n\n` +
                `Usá *${usedPrefix}tt estilos* para ver los disponibles.`
            )
        }

        const imagen = await crearImagen(
            usuario,
            estilo
        )

        if (pausado()) return

        await enviar(conn, m, {
            image: imagen,
            caption: crearCaption(usuario, estilo)
        })

    } catch (error) {
        if (es429(error)) {
            activarPausa()
            return
        }

        try {
            await enviar(
                conn, m,
                '⚠️ No se pudo procesar el perfil de TikTok.'
            )
        } catch (errorEnvio) {
            if (es429(errorEnvio)) {
                activarPausa()
            }
        }

    } finally {
        memoria.procesando.delete(m.chat)
    }
}

handler.command = /^(t|tt|tiktok|ttperfil|perfiltiktok|settt|deltt)$/i

handler.help = [
    'tt <usuario>',
    'tt <usuario> <estilo>',
    'tt estilos',
    'tt',
    'settt <usuario>',
    'deltt',
    't'
]

handler.tags = ['social']
handler.group = true

export default handler
