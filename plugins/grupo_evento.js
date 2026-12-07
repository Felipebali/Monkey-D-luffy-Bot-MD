
// 📂 plugins/evento.js
// ============================================================
// ✨ WHATSAPP-BOT — EVENTOS V2.2
// 🛡️ ADMIN ALERT — SMART INTEGRATION EDITION
//
// ✅ Cambio de nombre, foto, enlace y descripción
// ✅ Cambio de permisos
// ✅ Apertura y cierre manual
// ✅ Promociones y degradaciones manuales
// ✅ Menciones ocultas a los demás administradores
// ✅ Compatible con PN/LID
// ✅ Sin cooldown
// ✅ Sin mensajes privados
// ✅ Sin registros de consola
//
// IGNORA:
// • Acciones propias del bot
// • Promociones mediante .p
// • Degradaciones mediante .d
// • Apertura y cierre mediante .g
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.adminActions'
)

const lidCache = new Map()

const CONFIG = {
    maxCache: 5000,
    timeout: 5000,
    cacheDuration: 300000
}

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES
// ============================================================

function normalizeJid(value) {
    let jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// ⏱️ TIMEOUT
// ============================================================

async function conTimeout(
    promesa,
    tiempo = CONFIG.timeout
) {
    let timer

    try {
        return await Promise.race([
            promesa,

            new Promise((resolve, reject) => {
                timer = setTimeout(() => {
                    reject(new Error('Timeout'))
                }, tiempo)
            })
        ])

    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// 👤 MENCIONES
// ============================================================

function getTag(jid) {
    const id = normalizeJid(jid)

    if (!id) return null

    return '@' + id.split('@')[0]
}

function getMentions(ids = []) {
    return [...new Set(
        ids.map(normalizeJid)
            .filter(Boolean)
    )]
}

// ============================================================
// 📝 TEXTO SEGURO
// ============================================================

function getText(
    value,
    fallback = 'No disponible'
) {
    if (Array.isArray(value)) {
        value = value[0]
    }

    if (
        value === undefined ||
        value === null ||
        value === ''
    ) {
        return fallback
    }

    return String(value)
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function getGroupData(m) {
    if (!global.db || !global.db.data) {
        return null
    }

    if (!global.db.data.chats) {
        global.db.data.chats = {}
    }

    if (!global.db.data.chats[m.chat]) {
        global.db.data.chats[m.chat] = {}
    }

    return global.db.data.chats[m.chat]
}

// ============================================================
// 🧠 CACHÉ DE IDENTIDADES
// ============================================================

function guardarCache(jid, ids) {
    lidCache.delete(jid)

    lidCache.set(jid, {
        ids,
        vence: Date.now() + CONFIG.cacheDuration
    })

    if (lidCache.size > CONFIG.maxCache) {
        lidCache.delete(
            lidCache.keys().next().value
        )
    }
}

// ============================================================
// 🔎 RESOLVER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(
    conn,
    valores
) {
    const ids = new Set(
        valores.map(normalizeJid)
            .filter(Boolean)
    )

    const repository =
        conn.signalRepository || {}

    const mapping = repository.lidMapping

    for (const jid of [...ids]) {
        const cache = lidCache.get(jid)

        if (
            cache &&
            cache.vence > Date.now()
        ) {
            cache.ids.forEach(id => {
                ids.add(id)
            })

            continue
        }

        const encontrados = new Set([jid])

        // Resolver mediante decodeJid.

        if (typeof conn.decodeJid === 'function') {
            try {
                const decoded = await conTimeout(
                    Promise.resolve(
                        conn.decodeJid(jid)
                    ),
                    1500
                )

                const normalizado =
                    normalizeJid(decoded)

                if (normalizado) {
                    encontrados.add(normalizado)
                    ids.add(normalizado)
                }

            } catch {}
        }

        // Resolver mediante LID Mapping.

        if (mapping) {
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
                }

                if (
                    jid.endsWith('@s.whatsapp.net') &&
                    typeof mapping.getLIDForPN === 'function'
                ) {
                    resultado = await conTimeout(
                        mapping.getLIDForPN(jid),
                        1500
                    )

                    if (
                        /^\d+$/.test(
                            String(resultado)
                        )
                    ) {
                        resultado += '@lid'
                    }
                }

                const normalizado =
                    normalizeJid(resultado)

                if (normalizado) {
                    encontrados.add(normalizado)
                    ids.add(normalizado)
                }

            } catch {}
        }

        if (encontrados.size > 1) {
            guardarCache(
                jid,
                [...encontrados]
            )
        }
    }

    return [...ids]
}

// ============================================================
// 🤖 IDENTIDADES DEL BOT
// ============================================================

async function obtenerBotIds(conn) {
    const bot = conn.user || {}

    return obtenerIdentidades(
        conn,
        [
            bot.id,
            bot.jid,
            bot.lid,
            bot.phoneNumber,
            bot.pn
        ]
    )
}

// ============================================================
// 🔍 COMPARAR IDENTIDADES
// ============================================================

function coinciden(ids1, ids2) {
    return ids1.some(id =>
        ids2.includes(id)
    )
}

// ============================================================
// 👤 IDENTIFICADORES DEL PARTICIPANTE
// ============================================================

function idsParticipante(p) {
    const lid = /^\d+$/.test(String(p?.lid || ''))
        ? String(p.lid) + '@lid'
        : p?.lid

    return getMentions([
        p?.id,
        p?.jid,
        lid,
        p?.phoneNumber,
        p?.pn
    ])
}

// ============================================================
// 🌐 METADATA COMPARTIDA DEL EVENTO
// ============================================================

function metadataEvento(conn, chat, cache) {
    if (!cache.promise) {
        cache.promise = conTimeout(
            Promise.resolve().then(
                () => conn.groupMetadata(chat)
            )
        )
    }

    return cache.promise
}

// ============================================================
// 🔔 MENCIONES OCULTAS A ADMINISTRADORES
//
// Únicamente para promociones y degradaciones.
// No aparecen etiquetados en el mensaje.
// Excluye al bot y a los usuarios ya mencionados.
// ============================================================

async function obtenerAdminsOcultos(
    conn,
    chat,
    cache,
    excluir
) {
    try {
        const metadata = await metadataEvento(
            conn,
            chat,
            cache
        )

        if (!Array.isArray(metadata?.participants)) {
            return []
        }

        const vistos = new Set(
            getMentions(excluir)
        )

        const ocultos = []

        for (const p of metadata.participants) {
            const admin =
                p?.admin === 'admin' ||
                p?.admin === 'superadmin' ||
                p?.isAdmin === true ||
                p?.isSuperAdmin === true

            if (!admin) continue

            const ids = idsParticipante(p)

            if (
                !ids.length ||
                ids.some(id => vistos.has(id))
            ) continue

            // Usar el identificador real PN/LID.

            const jid =
                normalizeJid(p.id) ||
                normalizeJid(p.jid) ||
                ids[0]

            ocultos.push(jid)

            ids.forEach(id => vistos.add(id))
        }

        return ocultos

    } catch {

        // Si falla la metadata, enviar el aviso normal.

        return []
    }
}

// ============================================================
// 👤 RESOLVER USUARIO PARA MENCIÓN
// ============================================================

async function resolveUserId(
    id,
    conn,
    chat,
    cache
) {
    const input = normalizeJid(id)

    if (!input) return null

    const ids = await obtenerIdentidades(
        conn,
        [input]
    )

    try {
        const metadata = await metadataEvento(
            conn,
            chat,
            cache
        )

        const participants =
            metadata.participants || []

        const participant = participants.find(p => {
            const pids = idsParticipante(p)

            return coinciden(ids, pids)
        })

        if (participant) {
            return (
                normalizeJid(participant.id) ||
                normalizeJid(participant.jid) ||
                idsParticipante(participant)[0] ||
                input
            )
        }

    } catch {}

    return input
}

// ============================================================
// 🎯 EXTRAER OBJETIVOS DEL EVENTO
// ============================================================

function obtenerObjetivos(params) {
    const ids = []

    for (const value of params) {
        if (typeof value === 'string') {
            const jid = normalizeJid(value)

            if (jid) {
                ids.push(jid)
            }
        }

        if (
            value &&
            typeof value === 'object'
        ) {
            const valores = [
                value.id,
                value.jid,
                value.lid,
                value.phoneNumber,
                value.pn
            ]

            valores.forEach(valor => {
                const jid =
                    normalizeJid(valor)

                if (jid) {
                    ids.push(jid)
                }
            })
        }
    }

    return [...new Set(ids)]
}

// ============================================================
// 🔓 DETECTAR APERTURA Y CIERRE DEL GRUPO
// ============================================================

function obtenerEstadoGrupo(params) {
    const valores = params.map(value =>
        String(
            value === null ||
            value === undefined
                ? ''
                : value
        )
            .trim()
            .toLowerCase()
    )

    const cerrado = valores.some(value =>
        [
            'on',
            'true',
            'announcement',
            'locked'
        ].includes(value)
    )

    const abierto = valores.some(value =>
        [
            'off',
            'false',
            'not_announcement',
            'unlocked'
        ].includes(value)
    )

    if (cerrado && !abierto) {
        return 'announcement'
    }

    if (abierto && !cerrado) {
        return 'not_announcement'
    }

    return null
}

// ============================================================
// 🛡️ IGNORAR ACCIONES DE .P, .D Y .G
// ============================================================

async function ignorarAccionComando(
    conn,
    grupo,
    tipo,
    objetivos,
    actorIds,
    botIds,
    params,
    fromMe = false
) {
    if (
        tipo !== 26 &&
        tipo !== 29 &&
        tipo !== 30
    ) {
        return false
    }

    const acciones = global[REGISTRO]

    if (!(acciones instanceof Map)) {
        return false
    }

    // Conservar los eventos manuales de otros admins.

    if (
        !fromMe &&
        actorIds.length &&
        !coinciden(actorIds, botIds)
    ) {
        return false
    }

    const candidatos = []

    for (const [clave, accion] of acciones) {
        if (accion.vence <= Date.now()) {
            acciones.delete(clave)
            continue
        }

        if (accion.conn !== conn) continue

        if (accion.grupo !== grupo) continue

        if (accion.tipo !== tipo) continue

        candidatos.push([
            clave,
            accion
        ])
    }

    if (!candidatos.length) {
        return false
    }

    // ========================================================
    // IGNORAR APERTURA Y CIERRE MEDIANTE .G
    // ========================================================

    if (tipo === 26) {
        const estado =
            obtenerEstadoGrupo(params)

        if (!estado) return false

        for (const [clave, accion] of candidatos) {
            if (accion.vence <= Date.now()) {
                acciones.delete(clave)
                continue
            }

            if (!acciones.has(clave)) continue

            if (accion.estado !== estado) continue

            acciones.delete(clave)

            return true
        }

        return false
    }

    // ========================================================
    // IGNORAR PROMOCIONES Y DEGRADACIONES
    // ========================================================

    const ids = await obtenerIdentidades(
        conn,
        objetivos
    )

    for (const [clave, accion] of candidatos) {
        if (accion.vence <= Date.now()) {
            acciones.delete(clave)
            continue
        }

        if (!acciones.has(clave)) continue

        if (!Array.isArray(accion.ids)) continue

        if (coinciden(ids, accion.ids)) {
            acciones.delete(clave)

            return true
        }
    }

    return false
}

// ============================================================
// ⚙️ COMANDO .EVENTO
// ============================================================

const handler = async function (
    m,
    {
        conn,
        isAdmin,
        isOwner,
        isROwner
    }
) {
    if (!m.isGroup) return

    if (
        !isAdmin &&
        !isOwner &&
        !isROwner &&
        !m.isOwner
    ) {
        return m.reply(
            '🛡️ Solo los administradores o propietarios pueden cambiar esta configuración.'
        )
    }

    const chat = getGroupData(m)

    if (!chat) {
        return m.reply(
            '❌ No se pudo acceder a la base de datos.'
        )
    }

    chat.detect = chat.detect !== true

    const estado = chat.detect
        ? '🟢 ACTIVADO'
        : '🔴 DESACTIVADO'

    const mensaje = [
        '╭━━━〔 ⚙️ 〕━━━╮',
        '   *SISTEMA DE EVENTOS*',
        '╰━━━━━━━━━━━━━━╯',
        '',
        `📡 *Estado:* ${estado}`,
        '',
        chat.detect
            ? '✅ Se notificarán los cambios manuales del grupo.'
            : '🔕 Notificaciones desactivadas.',
        '',
        chat.detect
            ? '🛡️ Las acciones propias del bot y los comandos .g, .p y .d serán ignorados.'
            : '',
        '',
        `👤 *Configurado por:* ${m.pushName || 'Administrador'}`
    ].join('\n').trim()

    return conn.sendMessage(
        m.chat,
        {
            text: mensaje
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL COMANDO
// ============================================================

handler.command = ['evento']
handler.help = ['evento']
handler.tags = ['group']

handler.group = true
handler.admin = false
handler.owner = false
handler.rowner = false
handler.botAdmin = false
handler.register = false
handler.limit = false

// ============================================================
// 🚨 DETECTOR PRINCIPAL DE EVENTOS
// ============================================================

handler.before = async function (
    m,
    { conn }
) {
    if (!m || !conn) return

    if (
        !m.isGroup ||
        !m.messageStubType
    ) {
        return
    }

    const type = Number(
        m.messageStubType
    )

    const permitidos = [
        21, // Nombre
        22, // Foto
        23, // Enlace
        24, // Descripción
        25, // Permisos
        26, // Apertura y cierre
        29, // Promoción
        30  // Degradación
    ]

    if (!permitidos.includes(type)) {
        return
    }

    if (!global.db || !global.db.data) {
        return
    }

    const chats =
        global.db.data.chats || {}

    const chat = chats[m.chat]

    if (!chat || chat.detect !== true) {
        return
    }

    try {

        // ====================================================
        // 🤖 BOT PRINCIPAL
        // ====================================================

        const botIds =
            await obtenerBotIds(conn)

        if (chat.primaryBot) {
            const primaryIds =
                await obtenerIdentidades(
                    conn,
                    [chat.primaryBot]
                )

            if (!coinciden(botIds, primaryIds)) {
                return
            }
        }

        // ====================================================
        // 📋 DATOS DEL EVENTO
        // ====================================================

        const key = m.key || {}

        const params = Array.isArray(
            m.messageStubParameters
        )
            ? m.messageStubParameters
            : []

        const actorRaw =
            m.participant ||
            key.participant ||
            m.sender ||
            null

        const actorIds =
            await obtenerIdentidades(
                conn,
                [
                    actorRaw,
                    key.participant,
                    key.participantAlt
                ]
            )

        const objetivos =
            type === 29 || type === 30
                ? obtenerObjetivos(params)
                : []

        const fromMe = Boolean(
            m.fromMe || key.fromMe
        )

        // ====================================================
        // 🛡️ IGNORAR ACCIONES DE COMANDOS
        // ====================================================

        const ignorar =
            await ignorarAccionComando(
                conn,
                m.chat,
                type,
                objetivos,
                actorIds,
                botIds,
                params,
                fromMe
            )

        if (ignorar) {
            return
        }

        // ====================================================
        // 🤖 IGNORAR ACCIONES PROPIAS DEL BOT
        // ====================================================

        if (fromMe) {
            return
        }

        if (coinciden(actorIds, botIds)) {
            return
        }

        // ====================================================
        // 👤 RESOLVER MENCIONES
        // ====================================================

        const cacheEvento = {}

        const actor = actorRaw
            ? await resolveUserId(
                actorRaw,
                conn,
                m.chat,
                cacheEvento
            )
            : null

        const targets = []

        for (const objetivo of objetivos) {
            const target =
                await resolveUserId(
                    objetivo,
                    conn,
                    m.chat,
                    cacheEvento
                )

            if (
                target &&
                !targets.includes(target)
            ) {
                targets.push(target)
            }
        }

        const actorTag =
            getTag(actor) ||
            'Un administrador'

        const targetTag =
            targets.map(getTag)
                .filter(Boolean)
                .join(', ') ||
            'Un participante'

        const mentions = getMentions([
            actor,
            ...targets
        ])

        const subject = params[0]

        const safeSubject = getText(
            subject,
            'Sin información'
        )

        const header =
            '╭━━━〔 ✨ 〕━━━╮\n' +
            '   *EVENTO DEL GRUPO*\n' +
            '╰━━━━━━━━━━━━━━╯\n\n'

        let message = null

        let sendOptions = null

        // ====================================================
        // 📝 21 — CAMBIO DE NOMBRE
        // ====================================================

        if (type === 21) {
            message =
                header +

                '📝 *NOMBRE DEL GRUPO ACTUALIZADO*\n\n' +

                `👤 *Realizado por:* ${actorTag}\n` +

                `🏷️ *Nuevo nombre:* ${safeSubject}`
        }

        // ====================================================
        // 🖼️ 22 — CAMBIO DE FOTO
        // ====================================================

        else if (type === 22) {
            message =
                header +

                '🖼️ *FOTO DEL GRUPO ACTUALIZADA*\n\n' +

                `📸 *Realizado por:* ${actorTag}`

            try {
                const pp = await conTimeout(
                    conn.profilePictureUrl(
                        m.chat,
                        'image'
                    )
                )

                if (pp) {
                    sendOptions = {
                        image: {
                            url: pp
                        },

                        caption: message,

                        mentions
                    }
                }

            } catch {}
        }

        // ====================================================
        // 🔗 23 — CAMBIO DE ENLACE
        // ====================================================

        else if (type === 23) {
            message =
                header +

                '🔗 *ENLACE DEL GRUPO ACTUALIZADO*\n\n' +

                `👤 *Realizado por:* ${actorTag}\n\n` +

                'ℹ️ El enlace de invitación fue renovado.'
        }

        // ====================================================
        // 📄 24 — CAMBIO DE DESCRIPCIÓN
        // ====================================================

        else if (type === 24) {
            message =
                header +

                '📄 *DESCRIPCIÓN ACTUALIZADA*\n\n' +

                `✏️ *Realizado por:* ${actorTag}\n` +

                `📝 *Información:* ${safeSubject}`
        }

        // ====================================================
        // ⚙️ 25 — PERMISOS DE INFORMACIÓN
        // ====================================================

        else if (type === 25) {
            const setting = String(subject || '')
                .trim()
                .toLowerCase()

            let permission =
                'Se modificó la configuración del grupo.'

            if (setting === 'on') {
                permission =
                    'Solo los administradores pueden editar la información.'

            } else if (setting === 'off') {
                permission =
                    'Todos los participantes pueden editar la información.'
            }

            message =
                header +

                '⚙️ *CONFIGURACIÓN MODIFICADA*\n\n' +

                `👤 *Realizado por:* ${actorTag}\n\n` +

                `🛡️ *Detalle:* ${permission}`
        }

        // ====================================================
        // 🔐 26 — APERTURA Y CIERRE MANUAL
        // ====================================================

        else if (type === 26) {
            const estado =
                obtenerEstadoGrupo(params)

            if (estado === 'announcement') {
                message =
                    header +

                    '🔒 *GRUPO CERRADO PARA MENSAJES*\n\n' +

                    `👤 *Realizado por:* ${actorTag}\n\n` +

                    '🛡️ Solo los administradores pueden enviar mensajes.'

            } else if (
                estado === 'not_announcement'
            ) {
                message =
                    header +

                    '🔓 *GRUPO ABIERTO PARA MENSAJES*\n\n' +

                    `👤 *Realizado por:* ${actorTag}\n\n` +

                    '💬 Todos los participantes pueden enviar mensajes.'

            } else {
                return
            }
        }

        // ====================================================
        // 👑 29 — PROMOCIÓN MANUAL
        // ====================================================

        else if (type === 29) {
            message =
                header +

                '👑 *NUEVO ADMINISTRADOR*\n\n' +

                `🎖️ *Usuario:* ${targetTag}\n` +

                `🛡️ *Promovido por:* ${actorTag}\n\n` +

                '✅ Se otorgaron permisos de administrador.'
        }

        // ====================================================
        // ⚠️ 30 — DEGRADACIÓN MANUAL
        // ====================================================

        else if (type === 30) {
            message =
                header +

                '⚠️ *ADMINISTRADOR DEGRADADO*\n\n' +

                `👤 *Usuario:* ${targetTag}\n` +

                `🛡️ *Degradado por:* ${actorTag}\n\n` +

                'ℹ️ Se retiraron los permisos de administrador.'
        }

        // ====================================================
        // 🚫 IGNORAR EVENTOS DESCONOCIDOS
        // ====================================================

        if (!message) return

        // ====================================================
        // 🔔 NOTIFICAR A LOS DEMÁS ADMINISTRADORES
        //
        // Solo en ascensos y degradaciones manuales.
        // Los demás admins reciben una mención oculta.
        // No aparecen etiquetados en el texto.
        // ====================================================

        if (type === 29 || type === 30) {
            const ocultos = await obtenerAdminsOcultos(
                conn,
                m.chat,
                cacheEvento,
                [
                    ...botIds,
                    ...idsParticipante(conn.user),
                    ...actorIds,
                    ...objetivos,
                    ...mentions
                ]
            )

            mentions.push(...ocultos)
        }

        // ====================================================
        // 🖼️ ENVIAR NOTIFICACIÓN CON IMAGEN
        // ====================================================

        if (sendOptions) {
            try {
                await conn.sendMessage(
                    m.chat,
                    sendOptions,
                    {
                        quoted: m
                    }
                )

                return

            } catch {}
        }

        // ====================================================
        // 📢 ENVIAR NOTIFICACIÓN DE TEXTO
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                text: message,
                mentions
            },
            {
                quoted: m
            }
        )

    } catch {}
}

// ============================================================
// 📦 EXPORTACIÓN
// ============================================================

export default handler
