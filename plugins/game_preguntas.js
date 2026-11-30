/**
 * WHATSAPP-BOT — PREGUNTA ULTRA V2
 * Free Random Edition
 *
 * Sin preguntas predefinidas
 * Sin categorías
 * Sin API Key
 * Menciones aleatorias
 * Sin cooldown
 * Sin privados
 * Sin registros de consola
 */

import { randomInt } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    excluirAutor: true,
    excluirOwners: true,
    maxConcurrent: 3,
    maxGrupos: 1000,
    maxPregunta: 200
}

const procesando = new Set()
const historial = new Map()
const historialRespuestas = new Map()

// ============================================================
// RESPUESTAS UNIVERSALES
// Sirven para cualquier pregunta.
// ============================================================

const RESPUESTAS = [

    '🔮 Según mi bola mágica, salió {user}. JAJAJA.',

    '👀 La ruleta eligió a {user}.',

    '😂 Para esta pregunta salió {user}.',

    '🎲 El azar acaba de elegir a {user}.',

    '🤣 ¡No me culpen a mí! Salió {user}.',

    '🗿 El sorteo señala a {user}.',

    '🐼 Mi respuesta aleatoria es {user}.',

    '💀 JAJAJA, justo salió {user}.',

    '✨ Las estrellas eligieron a {user}.',

    '😎 En esta ronda tenemos a {user}.',

    '🤭 ¡Qué casualidad! Salió {user}.',

    '🔥 El elegido de esta ronda es {user}.',

    '🧉 Después de tomar unos mates, salió {user}.',

    '👑 La corona de esta ronda es para {user}.',

    '🎯 La ruleta terminó en {user}.',

    '🤖 Mis circuitos sortearon a {user}.',

    '😏 El resultado de esta ronda es {user}.',

    '💫 El universo del juego eligió a {user}.',

    '📢 ¡Atención, grupo! Salió {user}.',

    '🐾 No me miren a mí, el azar eligió a {user}.',

    '😂 ¡Qué giro inesperado! Salió {user}.',

    '🎰 La máquina del azar seleccionó a {user}.',

    '⚡ El resultado instantáneo es {user}.',

    '🙈 No esperaba ese resultado: {user}.',

    '🥁 Redoble de tambores... ¡{user}!',

    '😆 JAJAJA, tenemos participante: {user}.',

    '🪄 La magia de esta ronda señala a {user}.',

    '🏆 El nombre sorteado es {user}.',

    '🍀 La suerte eligió a {user}.',

    '🤷 El sorteo decidió: {user}.'

]

// ============================================================
// NORMALIZAR JID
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

    let jid = String(valor).trim()

    jid = jid
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s-]+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)) {

        return ''
    }

    return jid
}

// ============================================================
// IDENTIDADES PN Y LID
// ============================================================

async function obtenerIdentidades(conn, valor) {

    const ids = new Set()

    const jid = normalizarJid(valor)

    if (!jid) return ids

    ids.add(jid)

    try {

        if (typeof conn.decodeJid === 'function') {

            const decoded = normalizarJid(
                await conn.decodeJid(jid)
            )

            if (decoded) ids.add(decoded)
        }

        const repository = conn.signalRepository

        const mapping = repository
            ? repository.lidMapping
            : null

        if (mapping) {

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn = normalizarJid(
                    await mapping.getPNForLID(jid)
                )

                if (pn) ids.add(pn)
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const lid = normalizarJid(
                    await mapping.getLIDForPN(jid)
                )

                if (lid) ids.add(lid)
            }
        }

    } catch (error) {}

    return ids
}

// ============================================================
// EXCLUIR BOT, OWNERS Y AUTOR
// ============================================================

async function obtenerProtegidos(conn, m) {

    const protegidos = new Set()

    const valores = []

    if (conn.user) {

        valores.push(
            conn.user.id,
            conn.user.lid,
            conn.user.jid
        )
    }

    if (CONFIG.excluirAutor) {

        valores.push(m.sender)
    }

    if (
        CONFIG.excluirOwners &&
        Array.isArray(global.owner)
    ) {

        for (const owner of global.owner) {

            valores.push(
                Array.isArray(owner)
                    ? owner[0]
                    : owner
            )
        }
    }

    for (const valor of valores) {

        const ids = await obtenerIdentidades(
            conn,
            valor
        )

        for (const id of ids) {

            protegidos.add(id)
        }
    }

    return protegidos
}

// ============================================================
// OBTENER PARTICIPANTES
// ============================================================

async function obtenerParticipantes(
    conn,
    m,
    participants
) {

    let lista = participants

    if (!Array.isArray(lista) || !lista.length) {

        const metadata = await conn.groupMetadata(
            m.chat
        )

        lista = metadata.participants || []
    }

    const protegidos = await obtenerProtegidos(
        conn,
        m
    )

    const vistos = new Set()

    const disponibles = []

    for (const participante of lista) {

        if (!participante) continue

        const jid = normalizarJid(

            participante.id ||
            participante.jid ||
            participante

        )

        if (!jid) continue

        const ids = await obtenerIdentidades(
            conn,
            jid
        )

        const pn = normalizarJid(
            participante.phoneNumber
        )

        const lid = normalizarJid(
            participante.lid
        )

        if (pn) ids.add(pn)

        if (lid) ids.add(lid)

        let excluir = false

        for (const id of ids) {

            if (
                protegidos.has(id) ||
                vistos.has(id)
            ) {

                excluir = true

                break
            }
        }

        if (excluir) continue

        for (const id of ids) {

            vistos.add(id)
        }

        disponibles.push(jid)
    }

    return disponibles
}

// ============================================================
// LIMITAR MEMORIA
// ============================================================

function limitarMapa(mapa) {

    while (mapa.size > CONFIG.maxGrupos) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

// ============================================================
// SORTEAR PARTICIPANTE SIN REPETIR
// ============================================================

function sortearParticipante(chat, participantes) {

    let usados = historial.get(chat) || []

    const anterior = usados[usados.length - 1]

    usados = usados.filter(
        jid => participantes.includes(jid)
    )

    let disponibles = participantes.filter(
        jid => !usados.includes(jid)
    )

    if (!disponibles.length) {

        usados = []

        disponibles = participantes.filter(
            jid => jid !== anterior
        )

        if (!disponibles.length) {

            disponibles = participantes
        }
    }

    const elegido = disponibles[
        randomInt(disponibles.length)
    ]

    usados.push(elegido)

    historial.delete(chat)
    historial.set(chat, usados)

    limitarMapa(historial)

    return elegido
}

// ============================================================
// RESPUESTAS SIN REPETIR
// ============================================================

function obtenerRespuesta(chat) {

    let usadas = historialRespuestas.get(chat) || []

    const anterior = usadas[usadas.length - 1]

    let disponibles = RESPUESTAS.filter(
        respuesta => !usadas.includes(respuesta)
    )

    if (!disponibles.length) {

        usadas = []

        disponibles = RESPUESTAS.filter(
            respuesta => respuesta !== anterior
        )
    }

    const respuesta = disponibles[
        randomInt(disponibles.length)
    ]

    usadas.push(respuesta)

    historialRespuestas.delete(chat)
    historialRespuestas.set(chat, usadas)

    limitarMapa(historialRespuestas)

    return respuesta
}

// ============================================================
// FILTRO BÁSICO DE PREGUNTAS
// ============================================================

function preguntaPermitida(pregunta) {

    const texto = pregunta
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()

    const restringidas =
        /\b(ladron|ladrona|violador|violadora|pedofilo|pedofila|asesino|asesina|criminal|suicida|gay|lesbiana|homosexual|drogadicto|drogadicta|infiel)\b/

    return !restringidas.test(texto)
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,
    text,
    args = [],
    participants,
    usedPrefix = '.',
    command = 'pregunta'

}) => {

    // Exclusivamente en grupos.

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    // Respetar configuración de juegos.

    const db = global.db

    if (!db || !db.data || !db.data.chats) {

        return
    }

    const chat = db.data.chats[m.chat] || {}

    if (!chat.games) return

    // Evitar ejecuciones simultáneas.

    if (procesando.has(m.chat)) return

    if (procesando.size >= CONFIG.maxConcurrent) {

        return
    }

    procesando.add(m.chat)

    try {

        const pregunta = String(
            text || args.join(' ')
        )

            .replace(/[\r\n\t]/g, ' ')

            .replace(/\s+/g, ' ')

            .trim()

            .slice(0, CONFIG.maxPregunta)

        // Sin pregunta.

        if (!pregunta) {

            return await conn.sendMessage(

                m.chat,

                {

                    text:
                        `🔮 Escribí ${usedPrefix}${command} ` +
                        'seguido de tu pregunta.'

                },

                {
                    quoted: m
                }
            )
        }

        // Evitar acusaciones sobre participantes.

        if (!preguntaPermitida(pregunta)) {

            return await conn.sendMessage(

                m.chat,

                {
                    text: '🎲 Probá con una pregunta divertida, sin acusaciones personales.'
                },

                {
                    quoted: m
                }
            )
        }

        // Obtener integrantes disponibles.

        const disponibles = await obtenerParticipantes(

            conn,

            m,

            participants

        )

        if (!disponibles.length) {

            return await conn.sendMessage(

                m.chat,

                {
                    text: '❌ No hay participantes disponibles.'
                },

                {
                    quoted: m
                }
            )
        }

        // Elegir participante aleatorio.

        const elegido = sortearParticipante(

            m.chat,

            disponibles

        )

        const mencion =
            '@' + elegido.split('@')[0]

        // Elegir respuesta universal.

        const respuesta = obtenerRespuesta(
            m.chat
        ).replace('{user}', mencion)

        // Enviar un único mensaje.

        await conn.sendMessage(

            m.chat,

            {

                text: respuesta,

                mentions: [elegido]

            },

            {
                quoted: m
            }
        )

    } catch (error) {

        // Sin registros ni spam de errores.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'pregunta <texto>',
    'quien <texto>'
]

handler.tags = ['fun', 'juego']

handler.command =
    /^(pregunta|preguntar|quien|quién)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
