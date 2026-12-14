
/**
 * 📂 plugins/welcome.js
 *
 * WELCOME & LEAVE ULTRA V2.1
 * Independent Edition
 *
 * ✓ Imágenes generadas automáticamente
 * ✓ Diseños aleatorios de bienvenida
 * ✓ Diseños aleatorios de despedida
 * ✓ 40 frases diferentes
 * ✓ Sin utilizar fotos del grupo
 * ✓ Menciones reales PN/LID
 * ✓ Protección contra duplicados
 * ✓ Sin APIs externas
 * ✓ Sin archivos temporales
 * ✓ Sin mensajes privados
 */

import { createCanvas } from '@napi-rs/canvas'
import { randomInt } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    width: 1000,
    height: 750,
    calidad: 90,
    maxGrupos: 1000,
    debug: false
}

const activos = new Set()
const ultimosDisenos = new Map()
const ultimasFrases = new Map()

// ============================================================
// DISEÑOS DE BIENVENIDA
// ============================================================

const WELCOME_THEMES = [
    {
        nombre: 'Golden Welcome',
        fondo: '#071b13',
        secundario: '#14532d',
        principal: '#4ade80',
        brillo: '#facc15'
    },
    {
        nombre: 'Royal Welcome',
        fondo: '#100b29',
        secundario: '#581c87',
        principal: '#c084fc',
        brillo: '#f5d76e'
    },
    {
        nombre: 'Ocean Welcome',
        fondo: '#031526',
        secundario: '#075985',
        principal: '#38bdf8',
        brillo: '#67e8f9'
    },
    {
        nombre: 'Pink Welcome',
        fondo: '#28091d',
        secundario: '#831843',
        principal: '#f472b6',
        brillo: '#fbcfe8'
    },
    {
        nombre: 'Fire Welcome',
        fondo: '#250c05',
        secundario: '#9a3412',
        principal: '#fb923c',
        brillo: '#fde047'
    },
    {
        nombre: 'Neon Welcome',
        fondo: '#071c20',
        secundario: '#115e59',
        principal: '#2dd4bf',
        brillo: '#a3e635'
    },
    {
        nombre: 'Luxury Welcome',
        fondo: '#080808',
        secundario: '#302510',
        principal: '#d4af37',
        brillo: '#fff0ad'
    },
    {
        nombre: 'Galaxy Welcome',
        fondo: '#080b24',
        secundario: '#3730a3',
        principal: '#818cf8',
        brillo: '#e879f9'
    }
]

// ============================================================
// DISEÑOS DE DESPEDIDA
// ============================================================

const LEAVE_THEMES = [
    {
        nombre: 'Midnight Goodbye',
        fondo: '#030712',
        secundario: '#1e293b',
        principal: '#94a3b8',
        brillo: '#e2e8f0'
    },
    {
        nombre: 'Red Goodbye',
        fondo: '#180509',
        secundario: '#450a0a',
        principal: '#f87171',
        brillo: '#fecaca'
    },
    {
        nombre: 'Purple Goodbye',
        fondo: '#10091d',
        secundario: '#3b0764',
        principal: '#a78bfa',
        brillo: '#ddd6fe'
    },
    {
        nombre: 'Blue Goodbye',
        fondo: '#030c1d',
        secundario: '#172554',
        principal: '#60a5fa',
        brillo: '#bfdbfe'
    },
    {
        nombre: 'Golden Goodbye',
        fondo: '#111008',
        secundario: '#332710',
        principal: '#ca8a04',
        brillo: '#fde68a'
    },
    {
        nombre: 'Shadow Goodbye',
        fondo: '#050505',
        secundario: '#27272a',
        principal: '#a1a1aa',
        brillo: '#fafafa'
    },
    {
        nombre: 'Rose Goodbye',
        fondo: '#190b13',
        secundario: '#500724',
        principal: '#fb7185',
        brillo: '#fecdd3'
    },
    {
        nombre: 'Mystic Goodbye',
        fondo: '#071619',
        secundario: '#164e63',
        principal: '#22d3ee',
        brillo: '#cffafe'
    }
]

// ============================================================
// FRASES DE BIENVENIDA
// ============================================================

const FRASES_WELCOME = [
    '¡Bienvenido/a! Esperamos que disfrutes tu estadía.',
    'Una nueva historia comienza en este grupo.',
    'Llegaste al lugar indicado, disfrutá el viaje.',
    '¡Un nuevo integrante se suma a la familia!',
    'Que nunca falten las risas y los buenos momentos.',
    'Prepará los memes, comienza una nueva aventura.',
    'Bienvenido/a al maravilloso mundo del caos.',
    'Llegaste sin saber en lo que te metías.',
    'El grupo acaba de desbloquear un nuevo personaje.',
    'Otro integrante para nuestras aventuras.',
    'Esperamos que tengas una excelente experiencia.',
    'Las puertas están abiertas para vos.',
    'Una nueva amistad puede comenzar hoy.',
    'Bienvenido/a, acá nadie es completamente normal.',
    'Entrar fue fácil, sobrevivir a los memes es otra cosa.',
    'El servidor celebra tu llegada.',
    'Nuevo integrante detectado correctamente.',
    'Que tu estadía esté llena de buenos recuerdos.',
    '¡La comunidad sigue creciendo!',
    'Llegaste justo a tiempo para el próximo chisme.'
]

// ============================================================
// FRASES DE DESPEDIDA
// ============================================================

const FRASES_LEAVE = [
    'Gracias por haber formado parte del grupo.',
    'Hasta pronto, que tengas un excelente camino.',
    'Toda historia tiene un nuevo comienzo.',
    'Que la suerte te acompañe donde vayas.',
    'Un integrante menos, muchos recuerdos más.',
    'El grupo perdió un personaje de su historia.',
    'Nos vemos en otra aventura.',
    'Hasta la próxima, cuidate mucho.',
    'El integrante abandonó la partida.',
    'Un capítulo termina y otro comienza.',
    'Gracias por los momentos compartidos.',
    'El servidor registra una despedida.',
    'Que encuentres grandes cosas en tu camino.',
    'Una silla vacía en nuestra comunidad.',
    'La aventura continúa por otros caminos.',
    'Hasta siempre, viajero digital.',
    'El grupo continúa su historia.',
    'Que nunca te falten motivos para sonreír.',
    'Desconexión completada. Buena suerte.',
    'Las despedidas también forman parte del viaje.'
]

// ============================================================
// UTILIDADES
// ============================================================

function debug(...args) {
    if (CONFIG.debug) {
        console.log('[WELCOME-ULTRA]', ...args)
    }
}

function guardarMemoria(mapa, clave, valor) {
    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > CONFIG.maxGrupos * 2) {
        mapa.delete(mapa.keys().next().value)
    }
}

function elegirAleatorio(lista, mapa, clave) {
    const anterior = mapa.get(clave)

    const disponibles = lista.filter(
        item => item !== anterior
    )

    const opciones = disponibles.length
        ? disponibles
        : lista

    const elegido = opciones[
        randomInt(opciones.length)
    ]

    guardarMemoria(
        mapa,
        clave,
        elegido
    )

    return elegido
}

function obtenerTema(chat, tipo) {
    const temas = tipo === 'welcome'
        ? WELCOME_THEMES
        : LEAVE_THEMES

    return elegirAleatorio(
        temas,
        ultimosDisenos,
        `${chat}:${tipo}`
    )
}

function obtenerFrase(chat, tipo) {
    const frases = tipo === 'welcome'
        ? FRASES_WELCOME
        : FRASES_LEAVE

    return elegirAleatorio(
        frases,
        ultimasFrases,
        `${chat}:${tipo}`
    )
}

// ============================================================
// NORMALIZACIÓN PN / LID
// ============================================================

function normalizarJid(value) {
    const jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function obtenerParticipantes(meta) {
    if (!Array.isArray(meta.participants)) {
        throw new Error('Participantes no disponibles')
    }

    return [...new Set(
        meta.participants
            .map(p => normalizarJid(
                p.id || p.jid || p.lid
            ))
            .filter(Boolean)
    )]
}

function obtenerBotIds(conn) {
    const user = conn.user || {}

    return [
        user.id,
        user.jid,
        user.lid,
        user.phoneNumber
    ].map(normalizarJid).filter(Boolean)
}

// ============================================================
// BASE DE DATOS
// ============================================================

function obtenerChat(id) {
    if (!global.db || !global.db.data) {
        return null
    }

    if (!global.db.data.chats) {
        global.db.data.chats = {}
    }

    if (!global.db.data.chats[id]) {
        global.db.data.chats[id] = {}
    }

    return global.db.data.chats[id]
}

// ============================================================
// DIBUJAR RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {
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

// ============================================================
// TEXTO AJUSTABLE
// ============================================================

function ajustarTexto(
    ctx,
    texto,
    x,
    y,
    ancho,
    tamano,
    minimo = 20
) {
    let size = tamano

    let contenido = String(texto || '')

    ctx.font = `bold ${size}px sans-serif`

    while (
        ctx.measureText(contenido).width > ancho &&
        size > minimo
    ) {
        size--
        ctx.font = `bold ${size}px sans-serif`
    }

    if (ctx.measureText(contenido).width > ancho) {
        while (
            contenido.length &&
            ctx.measureText(contenido + '…').width > ancho
        ) {
            contenido = contenido.slice(0, -1)
        }

        contenido += '…'
    }

    ctx.fillText(contenido, x, y)
}

// ============================================================
// DIBUJAR ESTRELLA
// ============================================================

function dibujarEstrella(
    ctx,
    x,
    y,
    radio,
    color
) {
    ctx.beginPath()

    for (let i = 0; i < 10; i++) {
        const angulo =
            i * Math.PI / 5 - Math.PI / 2

        const distancia = i % 2 === 0
            ? radio
            : radio * 0.42

        const px =
            x + Math.cos(angulo) * distancia

        const py =
            y + Math.sin(angulo) * distancia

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
// PARTÍCULAS ALEATORIAS
// ============================================================

function dibujarParticulas(ctx, tema, tipo) {
    const cantidad = tipo === 'welcome'
        ? 150
        : 100

    for (let i = 0; i < cantidad; i++) {
        const x = randomInt(CONFIG.width)
        const y = randomInt(CONFIG.height)

        const radio = randomInt(2, 7)

        ctx.globalAlpha =
            randomInt(15, 85) / 100

        ctx.fillStyle = i % 2
            ? tema.principal
            : tema.brillo

        if (tipo === 'welcome' && i % 3 === 0) {
            ctx.save()

            ctx.translate(x, y)

            ctx.rotate(
                randomInt(360) * Math.PI / 180
            )

            ctx.fillRect(
                -radio,
                -radio,
                radio * 2,
                radio * 4
            )

            ctx.restore()

        } else {
            ctx.beginPath()

            ctx.arc(
                x,
                y,
                radio,
                0,
                Math.PI * 2
            )

            ctx.fill()
        }
    }

    ctx.globalAlpha = 1
}

// ============================================================
// ICONO DE BIENVENIDA
// ============================================================

function dibujarBienvenida(ctx, tema) {
    ctx.save()
    ctx.translate(500, 245)

    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 35

    ctx.beginPath()
    ctx.arc(0, 0, 108, 0, Math.PI * 2)

    ctx.fillStyle = tema.fondo
    ctx.fill()

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 5
    ctx.stroke()

    ctx.shadowBlur = 0

    // Cabeza.

    ctx.beginPath()
    ctx.arc(-18, -35, 28, 0, Math.PI * 2)

    ctx.fillStyle = tema.principal
    ctx.fill()

    // Silueta.

    ctx.beginPath()
    ctx.ellipse(
        -18,
        35,
        53,
        37,
        0,
        Math.PI,
        Math.PI * 2
    )

    ctx.lineTo(35, 54)
    ctx.lineTo(-71, 54)
    ctx.closePath()
    ctx.fill()

    // Símbolo de nuevo miembro.

    ctx.strokeStyle = tema.brillo
    ctx.lineWidth = 12
    ctx.lineCap = 'round'

    ctx.beginPath()
    ctx.moveTo(65, -24)
    ctx.lineTo(65, 24)

    ctx.moveTo(41, 0)
    ctx.lineTo(89, 0)

    ctx.stroke()

    ctx.restore()

    dibujarEstrella(
        ctx, 340, 175, 20, tema.brillo
    )

    dibujarEstrella(
        ctx, 660, 175, 20, tema.brillo
    )

    dibujarEstrella(
        ctx, 320, 290, 13, tema.principal
    )

    dibujarEstrella(
        ctx, 680, 290, 13, tema.principal
    )
}

// ============================================================
// ICONO DE DESPEDIDA
// ============================================================

function dibujarDespedida(ctx, tema) {
    ctx.save()
    ctx.translate(500, 245)

    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 35

    ctx.beginPath()
    ctx.arc(0, 0, 108, 0, Math.PI * 2)

    ctx.fillStyle = tema.fondo
    ctx.fill()

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 4
    ctx.stroke()

    ctx.shadowBlur = 0

    // Luna.

    ctx.beginPath()
    ctx.arc(-12, -8, 65, 0, Math.PI * 2)

    ctx.fillStyle = tema.brillo
    ctx.fill()

    ctx.beginPath()
    ctx.arc(19, -32, 59, 0, Math.PI * 2)

    ctx.fillStyle = tema.fondo
    ctx.fill()

    dibujarEstrella(
        ctx, 49, -24, 14, tema.principal
    )

    dibujarEstrella(
        ctx, 35, 26, 8, tema.brillo
    )

    ctx.restore()

    dibujarEstrella(
        ctx, 330, 185, 13, tema.brillo
    )

    dibujarEstrella(
        ctx, 670, 220, 15, tema.brillo
    )
}

// ============================================================
// GENERAR IMAGEN ALEATORIA
// ============================================================

async function crearImagen(
    chat,
    grupo,
    tipo,
    cantidad
) {
    const tema = obtenerTema(chat, tipo)

    const welcome = tipo === 'welcome'

    const canvas = createCanvas(
        CONFIG.width,
        CONFIG.height
    )

    const ctx = canvas.getContext('2d')

    const w = CONFIG.width
    const h = CONFIG.height

    // ========================================================
    // FONDO DEGRADADO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0, w, h
    )

    fondo.addColorStop(0, tema.fondo)
    fondo.addColorStop(0.5, tema.secundario)
    fondo.addColorStop(1, tema.fondo)

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, w, h)

    // Iluminación central.

    const luz = ctx.createRadialGradient(
        500, 260, 10,
        500, 260, 420
    )

    luz.addColorStop(
        0,
        tema.principal + '55'
    )

    luz.addColorStop(
        1,
        tema.principal + '00'
    )

    ctx.fillStyle = luz
    ctx.fillRect(0, 0, w, h)

    dibujarParticulas(
        ctx,
        tema,
        tipo
    )

    // ========================================================
    // MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        25, 25,
        w - 50,
        h - 50,
        35
    )

    ctx.strokeStyle = tema.principal
    ctx.lineWidth = 3
    ctx.stroke()

    rectangulo(
        ctx,
        39, 39,
        w - 78,
        h - 78,
        27
    )

    ctx.strokeStyle = tema.brillo + '55'
    ctx.lineWidth = 1
    ctx.stroke()

    // ========================================================
    // ENCABEZADO
    // ========================================================

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    ctx.fillStyle = tema.brillo
    ctx.font = 'bold 26px sans-serif'

    ctx.fillText(
        'W H A T S A P P - B O T',
        500,
        85
    )

    // ========================================================
    // ICONO PRINCIPAL
    // ========================================================

    if (welcome) {
        dibujarBienvenida(ctx, tema)
    } else {
        dibujarDespedida(ctx, tema)
    }

    // ========================================================
    // TÍTULO PRINCIPAL
    // ========================================================

    const titulo = welcome
        ? cantidad > 1
            ? '¡BIENVENIDOS!'
            : '¡BIENVENIDO/A!'
        : '¡HASTA PRONTO!'

    ctx.shadowColor = tema.principal
    ctx.shadowBlur = 20

    ctx.fillStyle = '#ffffff'

    ajustarTexto(
        ctx,
        titulo,
        500,
        420,
        850,
        65
    )

    ctx.shadowBlur = 0

    ctx.fillStyle = tema.brillo

    ajustarTexto(
        ctx,
        welcome
            ? 'UNA NUEVA AVENTURA COMIENZA'
            : 'GRACIAS POR FORMAR PARTE',
        500,
        478,
        850,
        24
    )

    // ========================================================
    // TARJETA DEL GRUPO
    // ========================================================

    rectangulo(
        ctx,
        100, 525,
        800, 110,
        22
    )

    ctx.fillStyle = '#00000066'
    ctx.fill()

    ctx.strokeStyle = tema.principal + '88'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.fillStyle = tema.principal
    ctx.font = 'bold 20px sans-serif'

    ctx.fillText(
        'COMUNIDAD',
        500,
        552
    )

    ctx.fillStyle = '#ffffff'

    ajustarTexto(
        ctx,
        grupo,
        500,
        598,
        730,
        36
    )

    // ========================================================
    // PIE DE IMAGEN
    // ========================================================

    ctx.fillStyle = tema.brillo

    ajustarTexto(
        ctx,
        welcome
            ? cantidad === 1
                ? 'NUEVO INTEGRANTE'
                : `${cantidad} NUEVOS INTEGRANTES`
            : cantidad === 1
                ? 'UN INTEGRANTE SE DESPIDE'
                : `${cantidad} INTEGRANTES SE DESPIDEN`,
        500,
        672,
        850,
        21
    )

    ctx.fillStyle = '#ffffff88'
    ctx.font = '16px sans-serif'

    ctx.fillText(
        'WELCOME & LEAVE ULTRA • V2.1',
        500,
        704
    )

    return canvas.toBuffer(
        'image/jpeg',
        CONFIG.calidad
    )
}

// ============================================================
// CREAR MENSAJE
// ============================================================

function crearMensaje(
    chat,
    grupo,
    usuarios,
    tipo
) {
    const welcome = tipo === 'welcome'

    const multiple = usuarios.length > 1

    const titulo = welcome
        ? multiple
            ? '🎉 NUEVOS MIEMBROS'
            : '🎉 NUEVO MIEMBRO'
        : multiple
            ? '👋 MIEMBROS SALIERON'
            : '👋 MIEMBRO SALIÓ'

    const menciones = usuarios
        .map(user =>
            `👤 @${user.split('@')[0]}`
        )
        .join('\n')

    const frase = obtenerFrase(
        chat,
        tipo
    )

    return `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 🤖 *WHATSAPP-BOT*
┃ *${titulo}*
╰━━━━━━━━━━━━━━━━━━━━━━╯

🏠 *Grupo:* ${grupo}

${welcome
    ? '🎊 *¡Bienvenidos a nuestra comunidad!*'
    : '👋 *Gracias por compartir con nosotros.*'}

${menciones}

💬 _${frase}_

━━━━━━━━━━━━━━━━━━━━━━
${welcome
    ? '✨ Disfrutá tu estadía.'
    : '🌙 Que tengas un buen camino.'}
━━━━━━━━━━━━━━━━━━━━━━

> Welcome & Leave Ultra V2.1
`.trim()
}

// ============================================================
// ENVIAR NOTIFICACIÓN
// ============================================================

async function enviarEvento(
    conn,
    chat,
    grupo,
    usuarios,
    tipo
) {
    if (!usuarios.length) return

    const caption = crearMensaje(
        chat,
        grupo,
        usuarios,
        tipo
    )

    let imagen = null

    try {
        imagen = await crearImagen(
            chat,
            grupo,
            tipo,
            usuarios.length
        )

    } catch (error) {
        debug(
            'Error generando imagen:',
            error.message
        )
    }

    if (imagen) {
        await conn.sendMessage(
            chat,
            {
                image: imagen,
                mimetype: 'image/jpeg',
                caption,
                mentions: usuarios
            }
        )

    } else {
        // Respaldo si falla Canvas.

        await conn.sendMessage(
            chat,
            {
                text: caption,
                mentions: usuarios
            }
        )
    }
}

// ============================================================
// PROCESAR ENTRADAS Y SALIDAS
// ============================================================

async function procesarUsuarios(
    conn,
    chat,
    grupo,
    usuarios,
    tipo
) {
    if (!usuarios.length) return

    // Tres o más usuarios:
    // una sola imagen para evitar spam.

    if (usuarios.length >= 3) {
        return enviarEvento(
            conn,
            chat,
            grupo,
            usuarios,
            tipo
        )
    }

    // Uno o dos usuarios:
    // imágenes individuales.

    for (const usuario of usuarios) {
        await enviarEvento(
            conn,
            chat,
            grupo,
            [usuario],
            tipo
        )
    }
}

// ============================================================
// COMANDO WELCOME
// ============================================================

const handler = async (
    m,
    {
        conn,
        isAdmin,
        isOwner,
        isROwner,
        command
    }
) => {
    if (!m.isGroup) return

    if (
        !isAdmin &&
        !isOwner &&
        !isROwner
    ) {
        return conn.sendMessage(
            m.chat,
            {
                text:
                    '⚠️ Solo los administradores y propietarios pueden usar este comando.'
            },
            {
                quoted: m
            }
        )
    }

    const chat = obtenerChat(m.chat)

    if (!chat) return

    if (activos.has(m.chat)) return

    activos.add(m.chat)

    try {
        const clave = /^(leave|despedida)$/i.test(command)
            ? 'leave'
            : 'welcome'
        const activar = chat[clave] !== true

        if (activar) {
            // Crear lista inicial actualizada.
            // Evita anunciar miembros antiguos.

            const meta =
                await conn.groupMetadata(m.chat)

            chat.participants =
                obtenerParticipantes(meta)
        }

        chat[clave] = activar

        const mensaje = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ 🤖 *WHATSAPP-BOT*
┃ 👋 *WELCOME & LEAVE*
╰━━━━━━━━━━━━━━━━━━━━━━╯

${clave === 'welcome' ? '🎉 *Bienvenida*' : '👋 *Despedida*'}
${activar ? '🟢 *ACTIVADA*' : '🔴 *DESACTIVADA*'}

🎉 *Bienvenida:* ${chat.welcome === true ? '🟢 Activada' : '🔴 Desactivada'}
👋 *Despedida:* ${chat.leave === true ? '🟢 Activada' : '🔴 Desactivada'}

━━━━━━━━━━━━━━━━━━━━━━

🖼️ *Imágenes:* Aleatorias
🎨 *Diseños:* 16 temáticas
💬 *Frases:* 40 disponibles
📸 *Foto del grupo:* No utilizada

━━━━━━━━━━━━━━━━━━━━━━

> Independent Edition V2.1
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

    } catch (error) {
        debug(
            'Error de configuración:',
            error.message
        )

        await conn.sendMessage(
            m.chat,
            {
                text:
                    '❌ No pude actualizar la configuración.'
            },
            {
                quoted: m
            }
        )

    } finally {
        activos.delete(m.chat)
    }
}

// ============================================================
// DETECTAR ENTRADAS Y SALIDAS
// ============================================================

handler.before = async function (
    m,
    { conn }
) {
    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const chat = obtenerChat(m.chat)

    if (!chat || (chat.welcome !== true && chat.leave !== true)) return

    // Evita consultar los participantes
    // con cada mensaje normal del grupo.

    const tipo = Number(m.messageStubType)

    const eventos = [
        27, // Participante agregado
        28, // Participante eliminado
        31, // Participante invitado
        32, // Participante salió
        33  // Solicitud de ingreso
    ]

    if (!eventos.includes(tipo)) return

    if (activos.has(m.chat)) return

    activos.add(m.chat)

    try {
        const meta =
            await conn.groupMetadata(m.chat)

        const actuales =
            obtenerParticipantes(meta)

        if (!actuales.length) return

        if (!Array.isArray(chat.participants)) {
            chat.participants = actuales
            return
        }

        const anteriores = [
            ...new Set(
                chat.participants
                    .map(normalizarJid)
                    .filter(Boolean)
            )
        ]

        const actualesSet =
            new Set(actuales)

        const anterioresSet =
            new Set(anteriores)

        const botIds = obtenerBotIds(conn)

        const agregados = actuales.filter(
            id =>
                !anterioresSet.has(id) &&
                !botIds.includes(id)
        )

        const eliminados = anteriores.filter(
            id =>
                !actualesSet.has(id) &&
                !botIds.includes(id)
        )

        // Actualizar antes de enviar.
        // Evita repetir eventos ya procesados.

        chat.participants = actuales

        const grupo =
            meta.subject || 'Grupo'

        if (chat.welcome === true && agregados.length) {
            await procesarUsuarios(
                conn,
                m.chat,
                grupo,
                agregados,
                'welcome'
            )
        }

        if (chat.leave === true && eliminados.length) {
            await procesarUsuarios(
                conn,
                m.chat,
                grupo,
                eliminados,
                'leave'
            )
        }

    } catch (error) {
        debug(
            'Error procesando evento:',
            error.message
        )

    } finally {
        activos.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'welcome',
    'welc',
    'wl',
    'leave',
    'despedida'
]

handler.tags = [
    'grupo'
]

handler.command =
    /^(welcome|welc|wl|leave|despedida)$/i

handler.group = true

export default handler
