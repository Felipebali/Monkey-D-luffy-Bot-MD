
/**
 * 📂 plugins/juegos-dance.js
 * ============================================================
 * WHATSAPP-BOT — DANCE ULTRA V2
 * Party Edition
 * ============================================================
 * Videos aleatorios.
 * Menciones reales PN / LID.
 * Participantes aleatorios.
 * Owners y administradores incluidos.
 * Aviso de juegos desactivados cada 15 segundos.
 * Sin cooldown.
 * Exclusivamente en grupos.
 * ============================================================
 */

import { randomInt } from 'node:crypto'

const CONFIG = {
    cooldownAviso: 15000,
    maxConcurrent: 3
}

const avisos = new Map()
const procesando = new Set()

// ============================================================
// 🎬 VIDEOS DISPONIBLES
// ============================================================

const VIDEOS = [
    'https://tinyurl.com/26djysdo',
    'https://tinyurl.com/294oahv9'
]

// ============================================================
// 💃 FRASES ALEATORIAS
// ============================================================

const FRASES = [

    '¡Que nadie pare la música! 🎶',

    '¡La pista de baile está que arde! 🔥',

    '¡Qué tremenda dupla! 💃',

    '¡Esos pasos merecen un premio! 🏆',

    '¡El grupo entero quiere bailar! 🎉',

    '¡Se activó el modo fiesta! 🪩',

    '¡Que ritmo, por favor! 🎵',

    '¡Los reyes de la pista! 👑',

    '¡Una coreografía legendaria! ✨',

    '¡Hasta Cupido quiere bailar! 💘',

    '¡Esto parece una discoteca! 🕺',

    '¡Nadie puede competir con esos pasos! ⚡',

    '¡La dupla del momento! 🌟',

    '¡Que siga la fiesta! 🎊',

    '¡Se robaron todas las miradas! 😎',

    '¡Nivel de baile: ULTRA! 💎',

    '¡Tremendo espectáculo! 🎭',

    '¡El ritmo está en sus venas! 🎧',

    '¡La pista tiene nuevos protagonistas! 🪩',

    '¡Bailando hasta el amanecer! 🌙'
]

// ============================================================
// 🎮 COMPROBAR JUEGOS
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
// ============================================================

async function avisarDesactivados(m, conn, p) {

    const ahora = Date.now()

    for (const [chat, tiempo] of avisos) {

        if (ahora - tiempo >= CONFIG.cooldownAviso) {

            avisos.delete(chat)
        }
    }

    if (avisos.has(m.chat)) return

    avisos.set(m.chat, ahora)

    try {

        await conn.sendMessage(
            m.chat,
            {
                text:
`🎮 *Los minijuegos están desactivados.*

💡 Usá *${p}juegos* para activarlos.`
            },
            { quoted: m }
        )

    } catch {}
}

// ============================================================
// 👤 NORMALIZAR IDENTIDADES
// ============================================================

function normalizarJid(jid) {

    if (!jid) return ''

    if (typeof jid === 'object') {

        jid =
            jid.id ||
            jid.jid ||
            jid.phoneNumber ||
            jid.lid ||
            ''
    }

    jid = String(jid)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s-]+$/.test(jid)) {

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
// 🔧 RESOLVER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(conn, valores) {

    const ids = new Set()

    for (const valor of valores) {

        const jid = normalizarJid(valor)

        if (jidValido(jid)) {

            ids.add(jid)
        }
    }

    const repository =
        conn.signalRepository || {}

    const mapping = repository.lidMapping

    for (const jid of [...ids]) {

        try {

            if (typeof conn.decodeJid === 'function') {

                const decoded =
                    await conn.decodeJid(jid)

                if (jidValido(decoded)) {

                    ids.add(
                        normalizarJid(decoded)
                    )
                }
            }

        } catch {}

        if (!mapping) continue

        try {

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn =
                    await mapping.getPNForLID(jid)

                if (jidValido(pn)) {

                    ids.add(normalizarJid(pn))
                }
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                const lid =
                    await mapping.getLIDForPN(jid)

                if (jidValido(lid)) {

                    ids.add(normalizarJid(lid))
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
// 🔔 CREAR MENCIÓN REAL
// ============================================================

function crearMencion(jid) {

    jid = normalizarJid(jid)

    if (!jidValido(jid)) return ''

    return '@' + jid.split('@')[0]
}

// ============================================================
// 👥 OBTENER PARTICIPANTES
// ============================================================

async function obtenerParticipantes(conn, metadata) {

    const resultado = []

    const usuarioBot = conn.user || {}

    const botIds = await obtenerIdentidades(conn, [
        usuarioBot.id,
        usuarioBot.jid,
        usuarioBot.lid,
        usuarioBot.phoneNumber
    ])

    const miembros = Array.isArray(
        metadata.participants
    )
        ? metadata.participants
        : []

    for (const participante of miembros) {

        if (!participante) continue

        const jid = [
            participante.id,
            participante.jid,
            participante.lid,
            participante.phoneNumber
        ]
            .map(normalizarJid)
            .find(jidValido)

        if (!jid) continue

        const ids = await obtenerIdentidades(conn, [
            jid,
            participante.id,
            participante.jid,
            participante.lid,
            participante.phoneNumber
        ])

        // Excluir únicamente al bot.

        if (coinciden(ids, botIds)) continue

        const persona = {
            jid,
            ids
        }

        // Unificar identidades duplicadas.

        for (
            let i = resultado.length - 1;
            i >= 0;
            i--
        ) {

            const anterior = resultado[i]

            if (!coinciden(anterior.ids, ids)) {

                continue
            }

            for (const id of anterior.ids) {

                persona.ids.add(id)
            }

            resultado.splice(i, 1)
        }

        resultado.push(persona)
    }

    return resultado.filter(
        persona => !coinciden(persona.ids, botIds)
    )
}

// ============================================================
// 🎲 MEZCLAR VIDEOS
// ============================================================

function mezclar(array) {

    const resultado = [...array]

    for (
        let i = resultado.length - 1;
        i > 0;
        i--
    ) {

        const j = randomInt(i + 1)

        const temporal = resultado[i]

        resultado[i] = resultado[j]
        resultado[j] = temporal
    }

    return resultado
}

// ============================================================
// 📚 MENÚ DE DANCE
// ============================================================

function crearMenu(p) {

    return `╭━━〔 💃 *DANCE ULTRA* 〕━━╮
┃
┃ 🎲 *${p}dance*
┃ └ Bailá con alguien al azar.
┃
┃ 🕺 *${p}dance @usuario*
┃ └ Elegí con quién bailar.
┃
┃ 💬 Citá un mensaje y usá
┃ *${p}dance*
┃
┃ 🔔 Alias: *${p}bailar*
┃
╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Party Edition`
}

// ============================================================
// 🎬 ENVIAR VIDEO CON MENCIONES
// ============================================================

async function enviarBaile(
    conn,
    m,
    autor,
    objetivo,
    prefijo
) {

    const jid1 = normalizarJid(autor.jid)

    const jid2 = normalizarJid(objetivo.jid)

    if (!jidValido(jid1)) return

    if (!jidValido(jid2)) return

    if (coinciden(autor.ids, objetivo.ids)) return

    const mention1 = crearMencion(jid1)

    const mention2 = crearMencion(jid2)

    const frase = FRASES[
        randomInt(FRASES.length)
    ]

    const caption = `╭━━〔 💃 *DANCE ULTRA* 〕━━╮
┃
┃ 🎶 ${mention1}
┃ 💞 Está bailando con
┃ 🕺 ${mention2}
┃
┃ 🪩 ${frase}
┃
╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Party Edition`

    // Elegir videos sin repetir intentos.

    const videos = mezclar(VIDEOS)

    for (const url of videos) {

        // Comprobar antes de cada intento.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        try {

            await conn.sendMessage(
                m.chat,
                {
                    video: {
                        url
                    },

                    gifPlayback: true,

                    caption,

                    // Menciones reales.

                    mentions: [
                        jid1,
                        jid2
                    ]
                },
                {
                    quoted: m
                }
            )

            // Video enviado correctamente.

            return

        } catch {

            // Si falla, intentar el siguiente video.
        }
    }

    // ========================================================
    // 📝 RESPALDO SI FALLAN TODOS LOS VIDEOS
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return await avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    await conn.sendMessage(
        m.chat,
        {
            text: caption,

            mentions: [
                jid1,
                jid2
            ]
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        args,
        participants,
        groupMetadata,
        usedPrefix
    } = {}
) => {

    // Exclusivamente en grupos.

    if (!conn || !m.isGroup || !m.sender) return

    if (!String(m.chat || '').endsWith('@g.us')) {

        return
    }

    const p = usedPrefix || '.'

    // ========================================================
    // 🎮 COMPROBAR ESTADO DE JUEGOS
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            p
        )
    }

    // ========================================================
    // 📚 MENÚ DEL JUEGO
    // ========================================================

    const opcion = String(
        (args && args[0]) || ''
    ).toLowerCase()

    if (/^(menu|menú|ayuda|help)$/.test(opcion)) {

        return conn.sendMessage(
            m.chat,
            {
                text: crearMenu(p)
            },
            {
                quoted: m
            }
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
        // 👥 OBTENER INFORMACIÓN DEL GRUPO
        // ====================================================

        let metadata = groupMetadata || null

        if (
            !metadata ||
            !Array.isArray(metadata.participants) ||
            !metadata.participants.length
        ) {

            if (
                Array.isArray(participants) &&
                participants.length
            ) {

                metadata = {
                    ...(metadata || {}),
                    participants
                }

            } else {

                metadata =
                    await conn.groupMetadata(m.chat)
            }
        }

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                p
            )
        }

        if (!metadata) return

        const miembros = await obtenerParticipantes(
            conn,
            metadata
        )

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                p
            )
        }

        // ====================================================
        // 👤 IDENTIFICAR AL AUTOR
        // ====================================================

        const key = m.key || {}

        const autorIds = await obtenerIdentidades(conn, [
            m.sender,
            key.participant,
            key.participantAlt
        ])

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                p
            )
        }

        const autor = miembros.find(
            persona => coinciden(
                persona.ids,
                autorIds
            )
        )

        if (!autor) return

        // ====================================================
        // 💃 PRIORIDAD DE SELECCIÓN
        // 1. Mencionado.
        // 2. Mensaje citado.
        // 3. Participante aleatorio.
        // ====================================================

        const mencionado =
            m.mentionedJid &&
            m.mentionedJid[0]

        const citado =
            m.quoted &&
            m.quoted.sender

        const seleccionado = mencionado || citado

        let objetivo

        // ====================================================
        // 👥 USUARIO MENCIONADO O CITADO
        // ====================================================

        if (seleccionado) {

            const valores = [
                seleccionado
            ]

            if (!mencionado && m.quoted) {

                valores.push(
                    m.quoted.participantAlt
                )

                if (m.quoted.key) {

                    valores.push(
                        m.quoted.key.participant,
                        m.quoted.key.participantAlt
                    )
                }
            }

            const objetivoIds =
                await obtenerIdentidades(
                    conn,
                    valores
                )

            if (!juegosActivos(m.chat)) {

                return await avisarDesactivados(
                    m,
                    conn,
                    p
                )
            }

            // Evitar bailar consigo mismo.

            if (coinciden(autorIds, objetivoIds)) {

                return await conn.sendMessage(
                    m.chat,
                    {
                        text:
                            '😂 No podés bailar contigo mismo. ¡Elegí a otra persona!'
                    },
                    {
                        quoted: m
                    }
                )
            }

            objetivo = miembros.find(
                persona => coinciden(
                    persona.ids,
                    objetivoIds
                )
            )

            if (!objetivo) {

                return await conn.sendMessage(
                    m.chat,
                    {
                        text:
                            '⚠️ Elegí a un integrante del grupo que no sea el bot.'
                    },
                    {
                        quoted: m
                    }
                )
            }

        // ====================================================
        // 🎲 PARTICIPANTE ALEATORIO
        // ====================================================

        } else {

            const disponibles = miembros.filter(
                persona => !coinciden(
                    persona.ids,
                    autor.ids
                )
            )

            if (!disponibles.length) {

                return await conn.sendMessage(
                    m.chat,
                    {
                        text:
                            '😅 No hay otros participantes disponibles para bailar.'
                    },
                    {
                        quoted: m
                    }
                )
            }

            objetivo = disponibles[
                randomInt(disponibles.length)
            ]
        }

        // ====================================================
        // 🎮 ÚLTIMA COMPROBACIÓN
        // ====================================================

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                p
            )
        }

        // ====================================================
        // 💃 ENVIAR BAILE
        // ====================================================

        await enviarBaile(
            conn,
            m,
            autor,
            objetivo,
            p
        )

    } catch {

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                p
            )
        }

        // Sin registros de consola.

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(dance|bailar|menudance)$/i

handler.help = [
    'dance',
    'dance @usuario',
    'dance menu',
    'bailar',
    'bailar @usuario',
    'menudance'
]

handler.tags = ['game']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
