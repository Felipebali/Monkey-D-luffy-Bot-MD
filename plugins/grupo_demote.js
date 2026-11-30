/**
 * 📂 plugins/grupo-demote.js
 * 🛡️ WHATSAPP-BOT — DEMOTE V2
 *
 * Permisos + Historial + PN/LID
 * Sin duplicación de avisos con evento.js
 */

const REGISTRO = Symbol.for('whatsapp-bot.adminActions')

// ============================================================
// NORMALIZAR IDENTIDADES
// ============================================================

function normalizeJid(value) {
    let jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// OBTENER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(conn, valores) {
    const ids = new Set(
        valores.map(normalizeJid).filter(Boolean)
    )

    const repository = conn.signalRepository || {}
    const mapping = repository.lidMapping

    if (!mapping) return [...ids]

    for (const jid of [...ids]) {
        try {
            let resultado = null

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {
                resultado = await mapping.getPNForLID(jid)
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {
                resultado = await mapping.getLIDForPN(jid)

                if (/^\d+$/.test(String(resultado))) {
                    resultado += '@lid'
                }
            }

            const normalizado = normalizeJid(resultado)

            if (normalizado) {
                ids.add(normalizado)
            }

        } catch (error) {}
    }

    return [...ids]
}

// ============================================================
// REGISTRAR ACCIÓN TEMPORAL
// ============================================================

function registrarAccion(conn, grupo, ids) {
    if (!(global[REGISTRO] instanceof Map)) {
        global[REGISTRO] = new Map()
    }

    const acciones = global[REGISTRO]

    for (const [clave, accion] of acciones) {
        if (accion.vence <= Date.now()) {
            acciones.delete(clave)
        }
    }

    const clave = Symbol('demote')

    acciones.set(clave, {
        conn,
        grupo,
        tipo: 30,
        ids,
        vence: Date.now() + 30000
    })

    const timer = setTimeout(() => {
        acciones.delete(clave)
    }, 30000)

    timer.unref()

    return function cancelar() {
        clearTimeout(timer)
        acciones.delete(clave)
    }
}

// ============================================================
// HISTORIAL
// ============================================================

function registrarHistorial(m, user, isOwner) {
    try {
        if (!global.db || !global.db.data) return

        if (!global.db.data.chats) {
            global.db.data.chats = {}
        }

        if (!global.db.data.chats[m.chat]) {
            global.db.data.chats[m.chat] = {}
        }

        const chat = global.db.data.chats[m.chat]

        if (chat.adminLog === false) return

        if (!Array.isArray(chat.adminHistory)) {
            chat.adminHistory = []
        }

        chat.adminHistory.push({
            fecha: new Date().toLocaleString('es-UY', {
                timeZone: 'America/Montevideo',
                hour12: false
            }),
            actor: m.sender,
            target: user,
            action: 'degradó de administrador (por comando)',
            rango: isOwner ? '👑 DUEÑO' : '🛡️ ADMIN'
        })

        chat.adminHistory = chat.adminHistory.slice(-20)

    } catch (error) {}
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        isAdmin,
        isBotAdmin,
        isOwner,
        isROwner
    }
) => {

    if (!m.isGroup) return

    const owner = Boolean(isOwner || isROwner)

    // Validar permisos.

    if (!isAdmin && !owner) {
        return m.reply(
            '❌ Solo los administradores o propietarios pueden usar este comando.'
        )
    }

    if (!isBotAdmin) {
        return m.reply(
            '❌ Necesito ser administrador para degradar usuarios.'
        )
    }

    // Identificar usuario.

    const user = normalizeJid(
        (m.mentionedJid && m.mentionedJid[0]) ||
        (m.quoted && m.quoted.sender)
    )

    if (!user) {
        return m.reply(
            '⚠️ Mencioná o respondé al usuario que querés degradar.'
        )
    }

    try {
        const metadata = await conn.groupMetadata(m.chat)

        const participants = metadata.participants || []

        const identidades = await obtenerIdentidades(
            conn,
            [user]
        )

        const participant = participants.find(p => {
            const ids = [
                p.id,
                p.jid,
                p.lid,
                p.phoneNumber,
                p.pn
            ].map(normalizeJid).filter(Boolean)

            return ids.some(id =>
                identidades.includes(id)
            )
        })

        if (!participant) {
            return m.reply(
                '❌ No encontré al usuario en el grupo.'
            )
        }

        if (!participant.admin) {
            return m.reply(
                'ℹ️ Este usuario no es administrador.'
            )
        }

        // Proteger al propietario del grupo.

        if (participant.admin === 'superadmin') {
            return m.reply(
                '⛔ No se puede degradar al propietario del grupo.'
            )
        }

        const target =
            normalizeJid(participant.id) ||
            normalizeJid(participant.jid) ||
            normalizeJid(participant.lid) ||
            user

        const ids = await obtenerIdentidades(
            conn,
            [
                user,
                target,
                participant.id,
                participant.jid,
                participant.lid,
                participant.phoneNumber,
                participant.pn
            ]
        )

        // Registrar antes de degradar.
        // evento.js ignorará esta acción.

        const cancelar = registrarAccion(
            conn,
            m.chat,
            ids
        )

        try {
            const resultado = await conn.groupParticipantsUpdate(
                m.chat,
                [target],
                'demote'
            )

            if (
                Array.isArray(resultado) &&
                resultado.some(item =>
                    item &&
                    item.status !== undefined &&
                    String(item.status) !== '200'
                )
            ) {
                throw new Error('Degradación rechazada')
            }

        } catch (error) {
            cancelar()
            throw error
        }

        // Guardar historial.

        registrarHistorial(
            m,
            target,
            owner
        )

        // Obtener nombre.

        let nombre = 'Usuario'

        try {
            nombre = await conn.getName(target) || nombre
        } catch (error) {}

        const mencion = '@' + target.split('@')[0]

        const texto = [
            '╭━━━〔 🛡️ 〕━━━╮',
            '   *ADMINISTRADOR DEGRADADO*',
            '╰━━━━━━━━━━━━━━╯',
            '',
            `👤 *Usuario:* ${nombre}`,
            `📌 *Mención:* ${mencion}`,
            `🛡️ *Acción realizada por:* ${m.pushName || 'Administrador'}`,
            '',
            '✅ El usuario ya no tiene permisos de administrador.'
        ].join('\n')

        return await conn.sendMessage(
            m.chat,
            {
                text: texto,
                mentions: [target]
            },
            {
                quoted: m
            }
        )

    } catch (error) {
        return m.reply(
            '❌ No se pudo completar la degradación. Verificá los permisos y el estado del usuario.'
        )
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.help = ['d']
handler.tags = ['group']
handler.command = ['d']

handler.group = true
handler.admin = false
handler.botAdmin = true
handler.owner = false
handler.rowner = false
handler.limit = false
handler.register = false

export default handler
