
/**
 * ============================================================
 * WHATSAPP-BOT — PREGUNTA ULTRA V3.1
 * Sin Filtro Edition
 * ============================================================
 *
 * Sin preguntas predefinidas.
 * Sin categorías.
 * Sin API Key.
 * Menciones aleatorias.
 * Compatible con PN y LID.
 * Sin cooldown de juego.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin privados.
 * Sin registros de consola.
 *
 * ============================================================
 */

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    excluirAutor: true,
    excluirOwners: true,
    maxConcurrent: 3,
    maxGrupos: 1000,
    maxPregunta: 200,
    cooldownAviso: 15000
}

const procesando = new Set()
const historial = new Map()
const historialRespuestas = new Map()
const avisos = new Map()
const identidadesCache = new Map()
let pausaHasta = 0

function timeout(p, ms = 1500) {
    let timer
    return Promise.race([Promise.resolve(p), new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timeout")), ms)
    })]).finally(() => clearTimeout(timer))
}

// ============================================================
// 🎲 RESPUESTAS UNIVERSALES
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

    '🤷 El sorteo decidió: {user}.',
    '🎲 El mate de la suerte eligió a {user}.',
    '🎲 La tómbola del barrio señala a {user}.',
    '🎲 El oráculo del grupo sorteó a {user}.',
    '🎲 La computadora del azar eligió a {user}.',
    '🎲 El comité imaginario sorteó a {user}.',
    '🎲 La ruleta del Uruguay eligió a {user}.',
    '🎲 El dado cayó del lado de {user}.',
    '🎲 El universo tiró los dados y salió {user}.',
    '🎲 La suerte anda de paseo con {user}.',
    '🎲 El algoritmo del mate eligió a {user}.',
    '🎲 El sombrero mágico seleccionó a {user}.',
    '🎲 La máquina de la fortuna eligió a {user}.',
    '🎲 El sorteo del día señala a {user}.',
    '🎲 La moneda imaginaria eligió a {user}.',
    '🎲 El destino de esta ronda eligió a {user}.',
    '🎲 El bolillero señaló a {user}.',
    '🎲 La ruleta intergaláctica eligió a {user}.',
    '🎲 El azar hizo su jugada con {user}.',
    '🎲 La calculadora de la suerte eligió a {user}.',
    '🎲 El sorteo sorpresa eligió a {user}.',
    '🎲 La fortuna del grupo señaló a {user}.',
    '🎲 El radar del azar encontró a {user}.',
    '🎲 El dado mágico eligió a {user}.',
    '🎲 La ruleta del recreo eligió a {user}.',
    '🎲 El sorteo relámpago señala a {user}.',
    '🎲 El mate cósmico eligió a {user}.',
    '🎲 La bolilla ganadora corresponde a {user}.',
    '🎲 El universo hizo un sorteo y salió {user}.',
    '🎲 La suerte de esta vuelta eligió a {user}.',
    '🎲 El veredicto del azar señala a {user}.',
    "😂 La ruleta no tiene la culpa de esta pelotudez, salió {user}.",
    "💀 No me rompan las bolas, el algoritmo eligió a {user}.",
    "🧉 Consulté con el Ministerio de la Boludez y salió {user}.",
    "🎰 La timba decidió, ahora arréglense entre ustedes: {user}.",
    "🗿 No tengo pruebas ni pienso buscarlas. El sorteo eligió a {user}.",
    "🤖 Me programaron para estas boludeces. Hoy salió {user}.",
    "🍿 Se armó el puterío: la ruleta eligió a {user}.",
    "📢 Que se vaya todo al carajo, salió {user}.",
    "🧉 La yerba estaba lavada y el destino señaló a {user}.",
    "⚖️ El juzgado de las pelotudeces sorteó a {user}.",
    "🎲 La puta madre, qué suspenso. Salió {user}.",
    "📺 Interrumpimos esta novela de mierda para anunciar a {user}.",
    "🛸 Hasta los extraterrestres quieren saber por qué salió {user}.",
    "🧯 Traigan un extintor para este quilombo: salió {user}.",
    "🥁 Redoble de tambores, manga de rompebolas: {user}.",
    "🪄 Abracadabra, qué carajo hago acá. Salió {user}.",
    "🐼 El panda tiró los dados y se lavó las manos: {user}.",
    "🍺 La ruleta está de joda y eligió a {user}.",
    "📡 Desde el satélite de las boludeces confirmamos: {user}.",
    "🧉 Ni el mate me salva de este circo. Salió {user}.",
    "🎭 Se abre el telón de este quilombo: {user}.",
    "💸 Gasté electricidad en esta pavada y salió {user}.",
    "🔮 Mi bola de cristal está hecha mierda, pero marca a {user}.",
    "🚽 El algoritmo salió del baño con un resultado: {user}.",
    "📜 Según el decreto nacional de la joda, salió {user}.",
    "🎰 Que nadie venga a llorar al casino: salió {user}.",
    "🦆 Hasta un pato entiende esta ruleta. Hoy toca {user}.",
    "🎤 Se suspende el discurso presidencial para anunciar a {user}.",
    "🧠 Quemé dos neuronas calculando esta boludez: {user}.",
    "🧉 Bo, dejen de hacer tanto quilombo. Salió {user}.",
    "💥 El sorteo explotó como una garrafa de chistes: {user}.",
    "🤡 El circo abrió las puertas y la tómbola eligió a {user}.",
    "🗳️ Con cero votos y mucho chamuyo, el azar eligió a {user}.",
    "🧻 El certificado oficial de esta pavada lleva el nombre de {user}.",
    "📣 No hay devolución ni garantía, salió {user}.",
    "🦴 El perro del algoritmo trajo un papelito: {user}.",
    "🚀 La NASA gastó un presupuesto imaginario para sortear a {user}.",
    "🎬 Netflix no quiso comprar este quilombo. Salió {user}.",
    "🐌 Hasta un caracol llegó antes que mi respuesta: {user}.",
    "⚡ La ruleta hizo cortocircuito de tanto boludeo: {user}.",
    "🧉 El mate dictó sentencia: hoy la joda sigue con {user}.",
    "🪙 Tiré una moneda al aire y cayó en este desastre: {user}.",
    "🧙 El brujo se fue a la mierda y dejó escrito {user}.",
    "📻 Radio Quilombo FM anuncia el resultado: {user}.",
    "🧨 Que empiece el despelote, la suerte eligió a {user}.",
    "🍕 Ni una porción de pizza me pagan por esto. Salió {user}.",
    "🛒 En la caja del supermercado del azar salió {user}.",
    "🎪 La tómbola del barrio se puso las pilas: {user}.",
    "💀 La paciencia del bot murió, pero el sorteo sigue: {user}.",
    "🧊 Pongan hielo al servidor, que salió {user}.",
    "🧉 La República Oriental del Boludeo presenta a {user}.",
    "🧮 Hice cuentas al pedo, el azar eligió a {user}.",
    "🛎️ Servicio de atención al quilombo: salió {user}.",
    "🎮 El joystick del destino eligió a {user}.",
    "🧹 Barrí las excusas y encontré el resultado: {user}.",
    "🐸 El sapo de la suerte croó el nombre de {user}.",
    "🥴 Qué manera de gastar internet al santo pedo: {user}.",
    "🗿 El oráculo se cagó de risa y sorteó a {user}.",
    "🎯 Sin vueltas ni tanta mierda: salió {user}.",
    "🍿 Agarren los pochoclos, que el sorteo eligió a {user}."
]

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
        (chat.games === true || (chat.games === undefined && chat.juegos === true)) &&
        chat.juegos !== false
    )
}

// ============================================================
// ⚠️ AVISO DE JUEGOS DESACTIVADOS
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(
    m,
    conn,
    prefijo = '.'
) {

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
    limitarMapa(avisos)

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
// 👤 NORMALIZAR JID — PN Y LID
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
// 🔧 OBTENER IDENTIDADES PN Y LID
// ============================================================

async function obtenerIdentidades(conn, valor) {

    const ids = new Set()

    const jid = normalizarJid(valor)

    if (!jid) return ids

    ids.add(jid)
    const cached = identidadesCache.get(jid)
    if (cached && cached.vence > Date.now()) return new Set(cached.ids)

    try {

        if (typeof conn.decodeJid === 'function') {

            const decoded = normalizarJid(
                await timeout(conn.decodeJid(jid))
            )

            if (decoded) ids.add(decoded)
        }

        const repository =
            conn.signalRepository

        const mapping = repository

            ? repository.lidMapping

            : null

        if (mapping) {

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn = normalizarJid(
                    await timeout(mapping.getPNForLID(jid))
                )

                if (pn) ids.add(pn)
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const raw = await timeout(mapping.getLIDForPN(jid))
                const lid = normalizarJid(/^\d+$/.test(String(raw)) ? raw + "@lid" : raw)

                if (lid) ids.add(lid)
            }
        }

    } catch (error) {}

    if (ids.size > 1) {
        identidadesCache.delete(jid)
        identidadesCache.set(jid, { ids: [...ids], vence: Date.now() + 300000 })
        while (identidadesCache.size > 5000) identidadesCache.delete(identidadesCache.keys().next().value)
    }
    return ids
}

// ============================================================
// 🛡️ EXCLUIR BOT, OWNERS Y AUTOR
// ============================================================

async function obtenerProtegidos(conn, m) {

    const protegidos = new Set()

    const valores = []

    // Excluir al propio bot.

    if (conn.user) {

        valores.push(
            conn.user.id,
            conn.user.lid,
            conn.user.jid,
            conn.user.phoneNumber
        )
    }

    // Excluir al autor de la pregunta.

    if (CONFIG.excluirAutor) {

        valores.push(m.sender, m.senderPn, m.senderLid, m.key?.participant, m.key?.participantAlt)
    }

    // Excluir owners.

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

    // Obtener todas las identidades conocidas.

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
// 👥 OBTENER PARTICIPANTES DISPONIBLES
// ============================================================

async function obtenerParticipantes(
    conn,
    m,
    participants
) {

    let lista = participants

    if (!Array.isArray(lista) || !lista.length) {

        const metadata = await timeout(conn.groupMetadata(m.chat), 5000)

        lista = metadata.participants || []
    }

    const protegidos = await obtenerProtegidos(
        conn,
        m
    )

    const vistos = new Set()

    const disponibles = []

    const resueltos = []
    for (let i = 0; i < lista.length; i += 16) {
        resueltos.push(...await Promise.all(lista.slice(i, i + 16).map(async p => {
            const jid = normalizarJid(p?.id || p?.jid || p)
            return { participante: p, jid, ids: await obtenerIdentidades(conn, jid) }
        })))
    }
    for (const { participante, jid, ids } of resueltos) {

        if (!participante) continue

        if (!jid) continue

        const pn = normalizarJid(
            participante.phoneNumber
        )

        const lid = normalizarJid(
            /^\d+$/.test(String(participante.lid)) ? participante.lid + "@lid" : participante.lid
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
// 💾 LIMITAR MEMORIA
// ============================================================

function limitarMapa(mapa) {

    while (mapa.size > CONFIG.maxGrupos) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

// ============================================================
// 🎲 SORTEAR PARTICIPANTE SIN REPETIR
// ============================================================

function sortearParticipante(
    chat,
    participantes
) {

    let usados = historial.get(chat) || []

    const anterior =
        usados[usados.length - 1]

    // Eliminar integrantes que ya no están disponibles.

    usados = usados.filter(

        jid => participantes.includes(jid)
    )

    let disponibles = participantes.filter(

        jid => !usados.includes(jid)
    )

    // Cuando todos salieron, iniciar otra ronda.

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
// 💬 RESPUESTAS ALEATORIAS SIN REPETIR
// ============================================================

function obtenerRespuesta(chat) {

    let usadas =
        [...(historialRespuestas.get(chat) || [])]

    const anterior =
        usadas[usadas.length - 1]

    let disponibles = RESPUESTAS.filter(

        respuesta => !usadas.includes(respuesta)
    )

    // Reiniciar cuando se utilizaron todas las frases.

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

    historialRespuestas.set(
        chat,
        usadas
    )

    limitarMapa(historialRespuestas)

    return respuesta
}

// ============================================================
// 🛡️ FILTRO BÁSICO DE PREGUNTAS
// Evitar acusaciones personales.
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
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,

    text,

    args = [],

    participants,

    usedPrefix = '.',

    command = 'pregunta'

}) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !m.isGroup || Date.now() < pausaHasta) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            usedPrefix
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
        // 🔮 OBTENER PREGUNTA
        // ====================================================

        const pregunta = String(
            text || args.join(' ')
        )

            .replace(/[\r\n\t]/g, ' ')

            .replace(/\s+/g, ' ')

            .trim()

            .slice(0, CONFIG.maxPregunta)

        // ====================================================
        // ❌ SIN PREGUNTA
        // ====================================================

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

        // ====================================================
        // 🛡️ FILTRAR PREGUNTAS
        // ====================================================

        if (!preguntaPermitida(pregunta)) {

            return await conn.sendMessage(

                m.chat,

                {
                    text:
                        '🎲 Probá con una pregunta divertida, sin acusaciones personales.'
                },

                {
                    quoted: m
                }
            )
        }

        // ====================================================
        // 👥 OBTENER INTEGRANTES DISPONIBLES
        // ====================================================

        const disponibles = await obtenerParticipantes(

            conn,

            m,

            participants
        )

        // ====================================================
        // 🎮 COMPROBAR NUEVAMENTE LOS JUEGOS
        // Evitar responder si fueron desactivados durante
        // la consulta de participantes.
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(

                m,

                conn,

                usedPrefix
            )
        }

        // ====================================================
        // ❌ SIN PARTICIPANTES DISPONIBLES
        // ====================================================

        if (!disponibles.length) {

            return await conn.sendMessage(

                m.chat,

                {
                    text:
                        '❌ No hay participantes disponibles.'
                },

                {
                    quoted: m
                }
            )
        }

        // ====================================================
        // 🎲 ELEGIR PARTICIPANTE ALEATORIO
        // ====================================================

        const anteriorHistorial = historial.get(m.chat)
        const anteriorRespuestas = historialRespuestas.get(m.chat)
        const elegido = sortearParticipante(

            m.chat,

            disponibles
        )

        // ====================================================
        // 🔔 MENCIÓN REAL — PN Y LID
        // ====================================================

        const mencion =
            '@' + elegido.split('@')[0]

        // ====================================================
        // 💬 ELEGIR RESPUESTA UNIVERSAL
        // ====================================================

        const respuesta = obtenerRespuesta(
            m.chat
        ).replace('{user}', mencion)

        // ====================================================
        // 📤 ENVIAR UN ÚNICO MENSAJE
        // ====================================================

        try {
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
            if (anteriorHistorial) historial.set(m.chat, anteriorHistorial)
            else historial.delete(m.chat)
            if (anteriorRespuestas) historialRespuestas.set(m.chat, anteriorRespuestas)
            else historialRespuestas.delete(m.chat)
            throw error
        }
    } catch (error) {

        if (/\b429\b|rate.?limit|too many requests/i.test([error?.message, error?.output?.statusCode, error?.statusCode].join(" "))) pausaHasta = Date.now() + 900000
        // Silencio total ante errores.
        // Sin registros de consola.
        // Sin spam de errores.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'pregunta <texto>',
    'quien <texto>'
]

handler.tags = ['fun', 'juego']

handler.command =
    /^(pregunta|preguntar|quien|quién)$/i

handler.group = true

export default handler
