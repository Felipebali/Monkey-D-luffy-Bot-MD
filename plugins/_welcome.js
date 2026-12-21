/**
 * 📂 plugins/welcome.js
 *
 * WELCOME & LEAVE V3.1 — BUENA ONDA
 * Diseño limpio · Sin APIs externas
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
    width: 960,
    height: 540,
    calidad: 88,
    maxGrupos: 1000,
    debug: false
}

const activos = new Set()
const colas = new Map()
const vistos = new Map()
const ultimosDisenos = new Map()
const ultimasFrases = new Map()

// ============================================================
// DISEÑOS DE BIENVENIDA
// ============================================================

// Ocho paletas por evento. El título siempre usa un color de alto contraste.
const WELCOME_THEMES = [
    { fondo: '#101B17', secundario: '#1B2D24', principal: '#A7E4BD', brillo: '#E3F8E7' },
    { fondo: '#171525', secundario: '#29233C', principal: '#C9B7F5', brillo: '#EEE6FF' },
    { fondo: '#0E1B29', secundario: '#1B3043', principal: '#A1D6EF', brillo: '#E4F4FC' },
    { fondo: '#21171D', secundario: '#352631', principal: '#E9B7CD', brillo: '#FFE6EF' },
    { fondo: '#231A13', secundario: '#3B2A20', principal: '#EFC59D', brillo: '#FFF0D8' },
    { fondo: '#10201E', secundario: '#203830', principal: '#9EE0D0', brillo: '#E1FFF5' },
    { fondo: '#1B1A15', secundario: '#322B1B', principal: '#E4D09C', brillo: '#FCF2D8' },
    { fondo: '#171B2A', secundario: '#292E43', principal: '#AAB9F5', brillo: '#E8EDFF' }
]
const LEAVE_THEMES = [
    { fondo: '#151721', secundario: '#252A38', principal: '#BBC3D7', brillo: '#EDF0F8' },
    { fondo: '#24191C', secundario: '#37262B', principal: '#E7B2B2', brillo: '#FCE8E8' },
    { fondo: '#1A1727', secundario: '#2C2540', principal: '#C5B4E9', brillo: '#F0E9FF' },
    { fondo: '#132030', secundario: '#233248', principal: '#ACC8ED', brillo: '#EDF5FF' },
    { fondo: '#222016', secundario: '#342E22', principal: '#D9C89F', brillo: '#F9F0DC' },
    { fondo: '#17191A', secundario: '#292C2D', principal: '#C4CBC8', brillo: '#EEF2EF' },
    { fondo: '#261D27', secundario: '#372A39', principal: '#E0B8CF', brillo: '#FCEBF5' },
    { fondo: '#122322', secundario: '#233633', principal: '#9DD5D3', brillo: '#E6F9F8' }
]

// Frases cortas, naturales y aptas tanto para una persona como para varias.
const FRASES_WELCOME = [
    'Acá nunca faltan las risas, los memes y esas charlas que empiezan con un hola y terminan en cualquier cosa. 😄',
    'Una persona nueva, una historia nueva. Lo lindo del grupo es que cada quien le pone su propia onda. ✨',
    'Ya hay un lugarcito reservado entre las charlas, los memes y alguno que otro chisme. 👀',
    'No hace falta conocerse de antes para pasarla bien. Todo empieza con una buena charla. 🤝',
    'Este grupo tiene un poco de todo: humor, historias, opiniones y gente con ganas de pasarla bien. 🤍',
    'Que la primera charla sea el comienzo de muchas risas y buenos momentos. ¡Qué lindo sumar gente nueva! 🌿',
    'Por acá una conversación tranquila puede convertirse en una tormenta de memes en cuestión de minutos. 😂',
    'Lo mejor del grupo no es la cantidad de mensajes, sino la gente que hace que valga la pena leerlos. ✨',
    'Entre el chisme del día y las conversaciones espontáneas, seguro aparece alguna historia para recordar. 👀',
    'Cada integrante suma algo distinto, y eso es justamente lo que hace divertido compartir este espacio. 🫶',
    'Hay días tranquilos, días de locura y charlas que nadie vio venir. Así es la vida en el grupo. 😄',
    'Una nueva cara siempre trae nuevas historias, nuevas perspectivas y, con suerte, buenos memes. ✨',
    'Acá hay lugar para la gente charlatana, la gente tranquila y quienes aparecen justo cuando empieza el chisme. 😏',
    'El buen humor y las conversaciones inesperadas suelen ser los protagonistas por acá. ¡A disfrutar! 🎉',
    'Que este espacio sea uno de esos rincones donde se pueda charlar, reír y desconectar un rato. 🌙',
    'El grupo acaba de sumar una nueva oportunidad de conocer gente, compartir momentos y crear buenas historias. 🤍',
    'Por acá no hace falta aparentar nada: lo importante es poder ser uno mismo y compartir con respeto. 🌿',
    'Las mejores conversaciones suelen aparecer sin planearlas. Quién sabe qué historia empieza hoy. ✨',
    'Los memes están listos, las charlas no faltan y siempre hay lugar para sumar buena compañía. 😄',
    'Un grupo se vuelve especial cuando su gente puede compartir, reír y sentirse cómoda siendo como es. 🫶'
]
const FRASES_LEAVE = [
    'Gracias por haber formado parte.',
    'Hasta otra oportunidad.',
    'Que todo vaya bien.',
    'Gracias por los momentos compartidos.',
    'Nos cruzaremos en otra ocasión.',
    'Que sigan los buenos momentos.',
    'Cada etapa tiene su final.',
    'Un saludo y mucha suerte.',
    'Gracias por el tiempo compartido.',
    'Que vengan cosas buenas.',
    'Hasta la próxima.',
    'Se cierra una pequeña etapa.',
    'Que todo salga bien de ahora en más.',
    'Gracias por las charlas.',
    'Que la vida traiga buenas sorpresas.',
    'Muchos éxitos en lo que venga.',
    'Nos quedamos con los buenos recuerdos.',
    'Que sigan las risas, donde sea.',
    'Un abrazo y buen camino.',
    'Siempre habrá nuevas oportunidades.'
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
// IMÁGENES MINIMALISTAS (960 x 540)
// ============================================================

function ajustarTexto(ctx, texto, x, y, ancho, tamano, minimo = 20, peso = 600) {
    let size = tamano
    let contenido = String(texto || '')
    const fuente = () => ctx.font = `${peso} ${size}px "DejaVu Sans", Arial, sans-serif`
    fuente()
    while (ctx.measureText(contenido).width > ancho && size > minimo) {
        size--
        fuente()
    }
    if (ctx.measureText(contenido).width > ancho) {
        const grafemas = Array.from(new Intl.Segmenter('es', {
            granularity: 'grapheme'
        }).segment(contenido), x => x.segment)
        while (grafemas.length &&
            ctx.measureText(grafemas.join('') + '…').width > ancho) {
            grafemas.pop()
        }
        contenido = grafemas.join('') + '…'
    }
    ctx.fillText(contenido, x, y)
}

function nombreVisual(grupo) {
    // Las letras ornamentales se vuelven legibles en Canvas.
    // No altera el nombre real del grupo en WhatsApp.
    return String(grupo || 'Grupo')
        .normalize('NFKC')
        .replace(/[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, ' ')
        // Quita marcos Unicode y emojis del nombre dibujado: en servidores
        // sin fuentes de color pueden aparecer como cuadrados. Conserva letras,
        // acentos, números y puntuación habitual.
        .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, '')
        .replace(/[^\p{L}\p{M}\p{N} .,_&+!?¡¿'’()–—-]/gu, ' ')
        .replace(/\s+/g, ' ').trim() || 'Nuestro grupo'
}

function dibujarIcono(ctx, x, y, tema, welcome) {
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = tema.principal + '13'
    ctx.strokeStyle = tema.principal + '44'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(0, 0, 64, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = tema.principal
    ctx.fillStyle = tema.principal
    ctx.lineWidth = 4.8
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (welcome) {
        // Contorno de persona y signo +; no depende de fuentes emoji.
        ctx.beginPath()
        ctx.arc(-11, -15, 14, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(-34, 30)
        ctx.bezierCurveTo(-34, 3, 12, 3, 12, 30)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(30, -10)
        ctx.lineTo(30, 14)
        ctx.moveTo(18, 2)
        ctx.lineTo(42, 2)
        ctx.stroke()
    } else {
        // Luna creciente trazada directamente, sin efectos llamativos.
        ctx.beginPath()
        ctx.moveTo(10, -30)
        ctx.bezierCurveTo(-40, -27, -40, 33, 10, 30)
        ctx.bezierCurveTo(-10, 16, -10, -16, 10, -30)
        ctx.closePath()
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(27, -27)
        ctx.quadraticCurveTo(28, -19, 36, -18)
        ctx.quadraticCurveTo(28, -17, 27, -9)
        ctx.quadraticCurveTo(26, -17, 18, -18)
        ctx.quadraticCurveTo(26, -19, 27, -27)
        ctx.fill()
    }
    ctx.restore()
}

async function crearImagen(chat, grupo, tipo, cantidad) {
    const tema = obtenerTema(chat, tipo)
    const welcome = tipo === 'welcome'
    const { width: w, height: h } = CONFIG
    const canvas = createCanvas(w, h)
    const ctx = canvas.getContext('2d')

    // Degradado sutil, sin partículas, brillo intenso ni marcos gruesos.
    const fondo = ctx.createLinearGradient(0, 0, w, h)
    fondo.addColorStop(0, tema.fondo)
    fondo.addColorStop(1, tema.secundario)
    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, w, h)

    // Dos líneas decorativas discretas y una pequeña marca central.
    ctx.strokeStyle = tema.principal + '23'
    ctx.lineWidth = 1.5
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(40, 90)
    ctx.lineTo(40, 40)
    ctx.lineTo(90, 40)
    ctx.moveTo(w - 90, h - 40)
    ctx.lineTo(w - 40, h - 40)
    ctx.lineTo(w - 40, h - 90)
    ctx.stroke()

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    dibujarIcono(ctx, w / 2, 146, tema, welcome)

    const titulo = welcome
        ? cantidad > 1 ? '¡Bienvenidos!' : '¡Bienvenido/a!'
        : 'Hasta pronto.'
    ctx.fillStyle = tema.brillo
    ajustarTexto(ctx, titulo, w / 2, 270, w - 120, 64, 42, 700)

    // El grupo aparece una sola vez; no se incluyen marcas de versión.
    ctx.fillStyle = tema.principal
    ajustarTexto(ctx, nombreVisual(grupo), w / 2, 343, w - 144, 30, 22, 500)

    ctx.strokeStyle = tema.principal + '55'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(w / 2 - 34, 406)
    ctx.lineTo(w / 2 + 34, 406)
    ctx.stroke()

    if (cantidad > 1) {
        ctx.fillStyle = tema.brillo + 'BB'
        const detalle = welcome
            ? `${cantidad} nuevos integrantes`
            : `${cantidad} integrantes menos`
        ajustarTexto(ctx, detalle, w / 2, 452, w - 144, 23, 18, 500)
    }
    return canvas.toBuffer('image/jpeg', CONFIG.calidad)
}

// ============================================================
// MENSAJES LIMPIOS — menciones visibles, sin marcos ni firma.
// ============================================================

function crearMensaje(chat, grupo, usuarios, tipo) {
    const welcome = tipo === 'welcome'
    const multiple = usuarios.length > 1
    const menciones = usuarios.map(user => `@${user.split('@')[0]}`).join(', ')
    const frase = obtenerFrase(chat, tipo)
    if (welcome) {
        const saludo = multiple
            ? '✨ *¡Bienvenidos/as al grupo!*'
            : '✨ *¡Bienvenido/a al grupo!*'

        const invitacion = multiple
            ? 'Si les pinta, cuenten algo de ustedes o manden un hola.'
            : 'Si te pinta, contanos algo de vos o mandá un hola.'

        return [
            saludo,
            '',
            `👋 ${menciones}`,
            '',
            frase,
            '',
            '💬 *¿Nos conocemos?*',
            invitacion,
            '_Presentarse es opcional._',
            '',
            '🤍 _Buena onda, respeto y muchas risas._'
        ].join('\n')
    }
    return `${menciones} ${multiple ? 'ya no están' : 'ya no está'} en el grupo.\n\n${frase} 👋`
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
        console.error(
            '[WELCOME-ULTRA] Error generando imagen:',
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

    // Una notificación por evento, con lotes de hasta 25 menciones
    // para no exceder el límite de los captions de imagen.
    for (let i = 0; i < usuarios.length; i += 25) {
        await enviarEvento(conn, chat, grupo, usuarios.slice(i, i + 25), tipo)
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
                    '⚠️ Solo los administradores o propietarios pueden cambiar esta configuración.'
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


        chat[clave] = activar

        const nombre = clave === 'welcome' ? 'Bienvenida' : 'Despedida'
        const mensaje = activar
            ? `🟢 *${nombre} activada.*`
            : `🔴 *${nombre} desactivada.*`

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

handler.before = async function (m, { conn }) {
    const jid = m.chat || m.key?.remoteJid
    if (!conn || typeof jid !== 'string' || !jid.endsWith('@g.us')) return
    const stub = Number(m.messageStubType !== undefined ? m.messageStubType : m.message?.messageStubType)
    const tipo = stub === 27 ? 'welcome' : [28, 32].includes(stub) ? 'leave' : null
    if (!tipo || obtenerChat(jid)?.[tipo] !== true) return
    const params = m.messageStubParameters || m.message?.messageStubParameters
    const botIds = obtenerBotIds(conn)
    const usuarios = [...new Set((Array.isArray(params) ? params : [])
        .map(normalizarJid).filter(id => id && !botIds.includes(id))) ]
    if (!usuarios.length) {
        console.warn('[WELCOME-ULTRA] Evento sin participantes válidos:', stub)
        return
    }
    const id = m.key?.id || m.id
    const clave = id ? `${jid}:${stub}:${id}` : null
    if (clave && vistos.has(clave)) return
    if (clave) {
        vistos.set(clave, Date.now())
        while (vistos.size > 5000) vistos.delete(vistos.keys().next().value)
    }
    const anterior = colas.get(jid) || Promise.resolve()
    const tarea = anterior.catch(() => {}).then(async () => {
        if (obtenerChat(jid)?.[tipo] !== true) return
        let grupo = 'Grupo'
        let timer
        try {
            const meta = await Promise.race([
                conn.groupMetadata(jid),
                new Promise((_, reject) => {
                    timer = setTimeout(() => reject(new Error('Metadata timeout')), 8000)
                })
            ])
            grupo = meta?.subject || grupo
        } catch (error) {
            console.warn('[WELCOME-ULTRA] Metadata:', error.message)
        } finally { clearTimeout(timer) }
        if (obtenerChat(jid)?.[tipo] !== true) return
        await procesarUsuarios(conn, jid, grupo, usuarios, tipo)
    }).catch(error => console.error('[WELCOME-ULTRA] Evento:', error.message))
    colas.set(jid, tarea)
    try { await tarea } finally {
        if (colas.get(jid) === tarea) colas.delete(jid)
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
