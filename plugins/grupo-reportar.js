
/**
 * 📂 plugins/avisar.js
 * 🚨 WHATSAPP-BOT — REPORTES ULTRA V2.0
 * 🛡️ Guardian Edition
 *
 * ✅ Menciones reales PN / LID
 * ✅ Compatible con mensajes multimedia
 * ✅ Protección contra reportes duplicados
 * ✅ Antispam inteligente
 * ✅ Administradores y owners sin cooldown
 * ✅ Fecha y hora de Uruguay
 * 🚫 Sin privados
 * 🚫 Sin dependencias adicionales
 */

const CONFIG = {
    cooldown: 60000,
    cooldownGrupo: 8000,
    duplicados: 300000,
    cooldownAviso: 15000,
    maxRegistros: 5000
}

const cooldowns = new Map()
const duplicados = new Map()
const avisos = new Map()
const enviando = new Set()

// ============================================================
// 👤 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    let id = String(valor)
        .trim()
        .replace(/:\d+@/g, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(id)) {

        id = id.replace(/^\+/, '') + '@s.whatsapp.net'
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(id)
        ? id
        : ''
}

const unicos = valores => [
    ...new Set(valores.filter(Boolean))
]

const coincide = (a, b) =>
    a.some(id => b.includes(id))

function getTag(id) {

    id = normalizarJid(id)

    return id
        ? '@' + id.split('@')[0]
        : 'Usuario desconocido'
}

function identidadesMiembro(p) {

    if (!p) return []

    return unicos([
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber,
        p.pn,
        p.participant,
        p.participantAlt
    ].map(normalizarJid))
}

// ============================================================
// 🔄 RELACIONAR PN Y LID
// ============================================================

function ampliarIdentidades(ids, miembros) {

    const resultado = new Set(
        ids.map(normalizarJid).filter(Boolean)
    )

    let anterior

    do {

        anterior = resultado.size

        for (const miembro of miembros) {

            const valores = identidadesMiembro(miembro)

            if (valores.some(id => resultado.has(id))) {

                for (const id of valores) {

                    resultado.add(id)
                }
            }
        }

    } while (anterior !== resultado.size)

    return [...resultado]
}

async function resolverIdentidades(ids, miembros, conn) {

    ids = ampliarIdentidades(ids, miembros)

    if (!ids.length) return ids

    const tienePN = ids.some(id =>
        id.endsWith('@s.whatsapp.net')
    )

    const tieneLID = ids.some(id =>
        id.endsWith('@lid')
    )

    if (tienePN && tieneLID) return ids

    const mapping =
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    const metodo = tieneLID
        ? 'getPNForLID'
        : 'getLIDForPN'

    if (
        !mapping ||
        typeof mapping[metodo] !== 'function'
    ) return ids

    let timer

    try {

        const alternativo = await Promise.race([

            Promise.resolve()
                .then(() => mapping[metodo](ids[0])),

            new Promise(resolve => {

                timer = setTimeout(
                    () => resolve(null),
                    1500
                )
            })
        ])

        return ampliarIdentidades(
            [...ids, normalizarJid(alternativo)],
            miembros
        )

    } catch {

        return ids

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 📢 ELEGIR MENCIÓN REAL DEL GRUPO
// ============================================================

function elegirMencion(ids, miembros, modo, fallback) {

    const relacionados = ampliarIdentidades(
        ids,
        miembros
    )

    const miembro = miembros.find(p =>

        coincide(
            identidadesMiembro(p),
            relacionados
        )
    )

    const candidatos = unicos([

        miembro && normalizarJid(miembro.id),

        normalizarJid(fallback),

        ...relacionados

    ]).filter(id => relacionados.includes(id))

    const sufijo = modo === 'lid'
        ? '@lid'
        : '@s.whatsapp.net'

    return candidatos.find(id =>
        id.endsWith(sufijo)
    ) || candidatos[0] || ''
}

// ============================================================
// 📝 LIMPIAR TEXTO
// ============================================================

function cleanText(value, max = 3500) {

    if (typeof value !== 'string') return ''

    const text = value
        .replace(/\u0000/g, '')
        .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
        .trim()

    if (!text) return ''

    return text.length > max

        ? `${text.slice(0, max)}\n… [contenido recortado]`

        : text
}

// ============================================================
// 🧩 TIPOS DE CONTENIDO
// ============================================================

const TIPOS = {

    conversation: '💬 Texto',

    extendedTextMessage: '💬 Texto',

    imageMessage: '🖼️ Imagen',

    videoMessage: '🎥 Video',

    audioMessage: '🎵 Audio',

    documentMessage: '📄 Documento',

    stickerMessage: '🎭 Sticker',

    contactMessage: '👤 Contacto',

    contactsArrayMessage: '👥 Contactos',

    locationMessage: '📍 Ubicación',

    liveLocationMessage: '📍 Ubicación en tiempo real',

    pollCreationMessage: '📊 Encuesta',

    pollCreationMessageV2: '📊 Encuesta',

    pollCreationMessageV3: '📊 Encuesta',

    pollCreationMessageV4: '📊 Encuesta',

    pollCreationMessageV5: '📊 Encuesta',

    groupInviteMessage: '🔗 Invitación de grupo',

    eventMessage: '📅 Evento',

    ptvMessage: '🎥 Videomensaje',

    reactionMessage: '💬 Reacción',

    protocolMessage: '⚙️ Mensaje de sistema',

    viewOnceMessage: '🔒 Visualización única'
}

// ============================================================
// 📨 DETECTAR MENSAJE CITADO
// ============================================================

function obtenerCitado(m) {

    if (m.quoted) return m.quoted

    const base = m.message || {}

    const contenido =

        m.msg ||

        base.extendedTextMessage ||

        base.imageMessage ||

        base.videoMessage ||

        base.documentMessage ||

        {}

    const ctx = contenido.contextInfo

    if (
        !ctx ||
        !ctx.stanzaId ||
        !ctx.quotedMessage
    ) return null

    return {
        id: ctx.stanzaId,
        sender: ctx.participant,
        chat: ctx.remoteJid || m.chat,
        message: ctx.quotedMessage
    }
}

// ============================================================
// 🔎 ANALIZAR MENSAJE REPORTADO
// ============================================================

function analizarMensaje(quoted) {

    if (!quoted) {

        return {
            tipo: '',
            contenido: ''
        }
    }

    let mensaje = quoted.message || {}

    let tipo = quoted.mtype || ''

    let contenido = quoted.msg || {}

    let visualizacionUnica = Boolean(
        quoted.isViewOnce ||
        quoted.viewOnce ||
        contenido.viewOnce
    )

    // Desenvolver mensajes temporales y documentos
    // con descripción, sin abrir contenido de una vez.

    for (let i = 0; i < 8; i++) {

        if (
            mensaje.viewOnceMessage ||
            mensaje.viewOnceMessageV2 ||
            mensaje.viewOnceMessageV2Extension
        ) {

            visualizacionUnica = true

            break
        }

        const wrapper =

            mensaje.ephemeralMessage ||

            mensaje.documentWithCaptionMessage ||

            mensaje.deviceSentMessage

        if (!wrapper || !wrapper.message) break

        mensaje = wrapper.message
    }

    if (

        visualizacionUnica ||

        /^viewOnceMessage/.test(tipo)

    ) {

        return {
            tipo: 'viewOnceMessage',
            contenido: 'Contenido de visualización única. No se reproduce ni se reenvía.'
        }
    }

    const tipoDetectado = Object.keys(mensaje).find(k =>

        k === 'conversation' ||

        (
            /Message(?:V\d+)?$/.test(k) &&

            ![
                'senderKeyDistributionMessage',
                'messageContextInfo'
            ].includes(k)
        )
    )

    if (tipoDetectado) {

        tipo = tipoDetectado

        contenido = mensaje[tipo]
    }

    if (contenido && contenido.viewOnce) {

        return {
            tipo: 'viewOnceMessage',
            contenido: 'Contenido de visualización única protegido.'
        }
    }

    const texto = [

        typeof contenido === 'string'
            ? contenido
            : '',

        contenido && contenido.text,

        contenido && contenido.caption,

        quoted.text,

        quoted.caption,

        quoted.body

    ].find(v =>

        typeof v === 'string' &&
        v.trim()
    )

    return {

        tipo: tipo || 'extendedTextMessage',

        contenido: cleanText(texto, 2500) ||

            TIPOS[tipo] ||

            '[Mensaje sin texto visible]'
    }
}

// ============================================================
// 🛡️ LIMPIEZA DEL ANTISPAM
// ============================================================

function limpiarMapa(mapa, ahora) {

    for (const [clave, vence] of mapa) {

        if (vence <= ahora) {

            mapa.delete(clave)
        }
    }

    while (mapa.size > CONFIG.maxRegistros) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

// ============================================================
// ⚠️ AVISOS CON PROTECCIÓN ANTISPAM
// ============================================================

async function avisarLimite(conn, chat, texto) {

    const ahora = Date.now()

    if (
        (avisos.get(chat) || 0) > ahora
    ) return

    avisos.set(
        chat,
        ahora + CONFIG.cooldownAviso
    )

    try {

        await conn.sendMessage(chat, {
            text: texto
        })

    } catch {}
}

// ============================================================
// 📋 MENÚ DE AYUDA ORIGINAL
// ============================================================

function menu(p) {

    return `╭━━━〔 🚨 *SISTEMA DE REPORTES* 〕━━━⬣

Para reportar un mensaje, respondé a ese mensaje con:

📌 *${p}reportar*
📌 *${p}avisar*

También podés indicar un motivo:

📌 *${p}reportar Insultos o spam*

⚠️ Si no citás un mensaje, el reporte incluirá únicamente el motivo.

👮 Los administradores serán notificados directamente en el grupo.

🛡️ Evitá los reportes falsos o innecesarios.

╰━━━━━━━━━━━━━━━━━━━━━━━━━━━━⬣

> 🔰 WHATSAPP-BOT
> 🚨 REPORTES ULTRA V2.0`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, extra = {}) => {

    const {
        conn,
        participants,
        groupMetadata,
        args,
        text,
        usedPrefix,
        isAdmin,
        isOwner,
        isROwner
    } = extra

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) return

    const chat = m.chat

    const p = usedPrefix || '.'

    const quoted = obtenerCitado(m)

    const motivo = cleanText(

        typeof text === 'string'

            ? text

            : Array.isArray(args)

                ? args.join(' ')

                : '',

        1000
    )

    // ========================================================
    // 📋 MOSTRAR AYUDA
    // ========================================================

    if (!quoted && !motivo) {

        return conn.sendMessage(chat, {

            text: menu(p)

        }).catch(() => {})
    }

    // ========================================================
    // 🔒 IMPEDIR REPORTES DE OTROS CHATS
    // ========================================================

    const chatCitado = quoted && (

        quoted.chat ||

        (
            quoted.key &&
            quoted.key.remoteJid
        )
    )

    if (chatCitado && chatCitado !== chat) {

        return conn.sendMessage(chat, {

            text: '⚠️ Solo podés reportar mensajes pertenecientes a este grupo.'

        }).catch(() => {})
    }

    // Evitar varios reportes simultáneos.

    if (enviando.has(chat)) return

    enviando.add(chat)

    try {

        // ====================================================
        // 👥 OBTENER METADATA UNA SOLA VEZ
        // ====================================================

        let metadata = groupMetadata || {}

        let miembros = Array.isArray(metadata.participants) &&
            metadata.participants.length

            ? metadata.participants

            : Array.isArray(participants)

                ? participants

                : []

        if (
            !miembros.length ||
            !metadata.subject
        ) {

            let timer

            try {

                const actual = await Promise.race([

                    Promise.resolve()
                        .then(() => conn.groupMetadata(chat)),

                    new Promise(resolve => {

                        timer = setTimeout(
                            () => resolve(null),
                            8000
                        )
                    })
                ])

                if (actual) {

                    metadata = actual

                    if (
                        Array.isArray(actual.participants) &&
                        actual.participants.length
                    ) {

                        miembros = actual.participants
                    }
                }

            } catch {

                // Usar los datos disponibles.

            } finally {

                clearTimeout(timer)
            }
        }

        miembros = miembros.filter(Boolean)

        // ====================================================
        // 🔄 MODO DE IDENTIFICACIÓN PN / LID
        // ====================================================

        const key = m.key || {}

        const modoOriginal = String(

            metadata.addressingMode ||

            key.addressingMode ||

            ''

        ).toLowerCase()

        const modo =

            modoOriginal === 'lid' ||
            modoOriginal === 'pn'

                ? modoOriginal

                : normalizarJid(
                    key.participant || m.sender
                ).endsWith('@lid')

                    ? 'lid'

                    : 'pn'

        // ====================================================
        // 👤 IDENTIFICAR QUIÉN REPORTA
        // ====================================================

        const idsReporter = await resolverIdentidades([

            m.sender,

            key.participant,

            key.participantAlt,

            m.senderPn,

            m.senderLid

        ], miembros, conn)

        const reporter = elegirMencion(

            idsReporter,

            miembros,

            modo,

            key.participant || m.sender
        )

        if (!reporter) {

            return await conn.sendMessage(chat, {

                text: '⚠️ No pude identificar al participante que realiza el reporte.'
            })
        }

        // ====================================================
        // 👤 IDENTIFICAR USUARIO REPORTADO
        // ====================================================

        let idsReportado = []

        let reportado = ''

        if (quoted) {

            const qKey = quoted.key || {}

            idsReportado = await resolverIdentidades([

                quoted.sender,

                quoted.participant,

                quoted.participantPn,

                quoted.senderPn,

                quoted.senderLid,

                qKey.participant,

                qKey.participantAlt

            ], miembros, conn)

            reportado = elegirMencion(

                idsReportado,

                miembros,

                modo,

                qKey.participant || quoted.sender
            )
        }

        // ====================================================
        // 👮 OBTENER ADMINISTRADORES REALES
        // ====================================================

        const administradores = miembros.filter(p =>

            p.admin === 'admin' ||

            p.admin === 'superadmin' ||

            p.admin === true ||

            p.isAdmin === true ||

            p.isSuperAdmin === true
        )

        // Identificar al bot para no notificarlo
        // como si fuera un administrador humano.

        const bot = conn.user || {}

        const idsBot = await resolverIdentidades([

            bot.id,

            bot.jid,

            bot.lid,

            bot.phoneNumber

        ], miembros, conn)

        const adminJids = []

        const vistos = new Set()

        for (const admin of administradores) {

            const ids = ampliarIdentidades(

                identidadesMiembro(admin),

                miembros
            )

            if (!ids.length) continue

            if (coincide(ids, idsBot)) continue

            if (ids.some(id => vistos.has(id))) {

                continue
            }

            const id = elegirMencion(

                ids,

                miembros,

                modo,

                admin.id || admin.jid || admin.lid
            )

            if (!id) continue

            for (const valor of ids) {

                vistos.add(valor)
            }

            adminJids.push(id)
        }

        if (!adminJids.length) {

            return await conn.sendMessage(chat, {

                text: '⚠️ No se encontraron administradores humanos para notificar.'
            })
        }

        // ====================================================
        // 🛡️ ADMINS Y OWNERS SIN COOLDOWN
        // ====================================================

        const adminReal = administradores.some(admin =>

            coincide(

                identidadesMiembro(admin),

                idsReporter
            )
        )

        const privilegiado = Boolean(

            isAdmin ||

            isOwner ||

            isROwner ||

            adminReal ||

            m.fromMe
        )

        const ahora = Date.now()

        limpiarMapa(cooldowns, ahora)

        limpiarMapa(duplicados, ahora)

        limpiarMapa(avisos, ahora)

        // ====================================================
        // 🚫 EVITAR REPORTES DUPLICADOS
        // ====================================================

        const mensajeId = quoted && (

            (
                quoted.key &&
                quoted.key.id
            ) ||

            quoted.id ||

            quoted.stanzaId
        )

        const claveReporte = mensajeId

            ? `${chat}:${mensajeId}`

            : ''

        if (

            claveReporte &&

            (duplicados.get(claveReporte) || 0) > ahora

        ) {

            return await avisarLimite(

                conn,

                chat,

                '⚠️ Este mensaje ya fue reportado recientemente. La administración ya fue notificada.'
            )
        }

        // ====================================================
        // ⏳ COOLDOWN POR USUARIO Y GRUPO
        // ====================================================

        const clavesUsuario = idsReporter.map(id =>

            `${chat}:${id}`
        )

        const claveGrupo = `${chat}:grupo`

        if (!privilegiado) {

            const vence = Math.max(

                0,

                ...clavesUsuario.map(id =>

                    cooldowns.get(id) || 0
                )
            )

            if (vence > ahora) {

                const segundos = Math.ceil(
                    (vence - ahora) / 1000
                )

                return await avisarLimite(

                    conn,

                    chat,

                    `⏳ Esperá ${segundos} segundos antes de realizar otro reporte.`
                )
            }

            if (
                (cooldowns.get(claveGrupo) || 0) > ahora
            ) {

                return await avisarLimite(

                    conn,

                    chat,

                    '⚠️ Se acaba de enviar un reporte. Esperá unos segundos.'
                )
            }
        }

        // ====================================================
        // 📨 ANALIZAR CONTENIDO REPORTADO
        // ====================================================

        const datos = analizarMensaje(quoted)

        const contenido = cleanText(

            datos.contenido,

            2500

        ).replace(/```/g, 'ʼʼʼ')

        const tipoContenido =

            TIPOS[datos.tipo] ||

            '📨 Contenido de WhatsApp'

        // ====================================================
        // 🏷️ INFORMACIÓN DEL GRUPO
        // ====================================================

        const groupName =

            cleanText(metadata.subject, 150) ||

            'Grupo sin nombre'

        const reporterName =

            cleanText(m.pushName, 100) ||

            'Participante'

        const fecha = new Date().toLocaleString(

            'es-UY',

            {
                timeZone: 'America/Montevideo',
                dateStyle: 'short',
                timeStyle: 'medium',
                hour12: false
            }
        )

        // ====================================================
        // 📝 CONSTRUIR SECCIÓN DEL MENSAJE
        // ====================================================

        const seccionMensaje = quoted

            ? [

                '┌─〔 📨 *MENSAJE REPORTADO* 〕',

                '',

                `👤 *Autor:* ${reportado ? getTag(reportado) : 'No identificado'}`,

                `🧩 *Tipo:* ${tipoContenido}`,

                '',

                '```',

                contenido || '[Sin texto visible]',

                '```',

                '└────────────────────'

            ].join('\n')

            : [

                '┌─〔 📝 *MOTIVO DEL REPORTE* 〕',

                '',

                motivo,

                '└────────────────────'

            ].join('\n')

        const seccionMotivo = quoted && motivo

            ? `\n\n📝 *Motivo indicado:*\n${motivo}`

            : ''

        // ====================================================
        // 🚨 DISEÑO ORIGINAL MEJORADO
        // ====================================================

        const aviso = [

            '╭━━━〔 🚨 *REPORTE A ADMINISTRACIÓN* 〕━━━⬣',

            '',

            `📍 *Grupo:* ${groupName}`,

            `🕒 *Fecha:* ${fecha}`,

            `📋 *Estado:* Pendiente de revisión`,

            '',

            '┌─〔 👤 *PERSONA QUE REPORTA* 〕',

            '',

            `${getTag(reporter)} (${reporterName})`,

            '└────────────────────',

            '',

            seccionMensaje + seccionMotivo,

            '',

            '━━━━━━━━━━━━━━━━━━━━',

            `👮 *ADMINISTRADORES NOTIFICADOS (${adminJids.length})*`,

            '',

            adminJids.map(getTag).join('\n'),

            '',

            '📣 Se solicita a la administración revisar el reporte y evaluar la situación.',

            '',

            '⚖️ Un reporte no implica automáticamente una sanción.',

            '',

            '🔰 _WHATSAPP-BOT | Reportes ULTRA V2.0_',

            '╰━━━━━━━━━━━━━━━━━━━━━━━━⬣'

        ].join('\n')

        // ====================================================
        // 📢 MENCIONES REALES SIN DUPLICADOS
        // ====================================================

        const mentions = unicos([

            reporter,

            reportado,

            ...adminJids

        ].map(normalizarJid))

        // ====================================================
        // 📤 ENVIAR REPORTE AL GRUPO
        // ====================================================

        const resultado = await conn.sendMessage(

            chat,

            {
                text: aviso,
                mentions
            }
        )

        // ====================================================
        // 💾 REGISTRAR ANTISPAM TRAS EL ENVÍO
        // ====================================================

        const enviadoEn = Date.now()

        for (const clave of clavesUsuario) {

            cooldowns.set(

                clave,

                enviadoEn + CONFIG.cooldown
            )
        }

        cooldowns.set(

            claveGrupo,

            enviadoEn + CONFIG.cooldownGrupo
        )

        if (claveReporte) {

            duplicados.set(

                claveReporte,

                enviadoEn + CONFIG.duplicados
            )
        }

        limpiarMapa(cooldowns, enviadoEn)

        limpiarMapa(duplicados, enviadoEn)

        // ====================================================
        // ✅ REACCIÓN DE REPORTE ENVIADO
        // ====================================================

        if (m.key) {

            try {

                await conn.sendMessage(chat, {

                    react: {
                        text: '🚨',
                        key: m.key
                    }
                })

            } catch {}
        }

        return resultado

    } catch (err) {

        console.error(

            '[WHATSAPP-BOT | REPORTES ULTRA]',

            err.message
        )

        try {

            await conn.sendMessage(chat, {

                text: '❌ No pude enviar el reporte. Intentá nuevamente.'
            })

        } catch {}

    } finally {

        enviando.delete(chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'avisar',
    'reportar'
]

handler.tags = ['group']

handler.command = /^(avisar|reportar)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
