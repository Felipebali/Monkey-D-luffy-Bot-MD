
/**
 * 📂 plugins/grupo-demote.js
 * 🛡️ WHATSAPP-BOT — DEMOTE V2.1
 *
 * ✅ Menciones reales PN/LID
 * ✅ Mención del administrador degradado
 * ✅ Mención de quien ejecutó el comando
 * ✅ Historial de administradores
 * ✅ Sin duplicación de avisos con evento.js
 * ✅ Protección del creador del grupo
 * 🚫 Sin privados
 */

const REGISTRO = Symbol.for('whatsapp-bot.adminActions')

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES
// ============================================================

function normalizeJid(value, domain = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid = jid.replace(/\D/g, '') + '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// 👤 IDENTIDADES DEL PARTICIPANTE
// ============================================================

function participantIds(p) {

    return [...new Set([

        normalizeJid(p?.id),
        normalizeJid(p?.jid),
        normalizeJid(p?.lid, 'lid'),
        normalizeJid(p?.phoneNumber),
        normalizeJid(p?.pn)

    ].filter(Boolean))]
}

// ============================================================
// 🔄 OBTENER IDENTIDADES PN / LID
// ============================================================

async function obtenerIdentidades(conn, valores) {

    const ids = new Set(
        valores.map(v => normalizeJid(v)).filter(Boolean)
    )

    const mapping = conn.signalRepository?.lidMapping

    if (!mapping) return [...ids]

    for (const jid of [...ids]) {

        try {

            let resultado = null

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                resultado = normalizeJid(
                    await mapping.getPNForLID(jid)
                )
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                resultado = normalizeJid(
                    await mapping.getLIDForPN(jid),
                    'lid'
                )
            }

            if (resultado) {
                ids.add(resultado)
            }

        } catch {}
    }

    return [...ids]
}

// ============================================================
// 📢 OBTENER MENCIÓN REAL
// ============================================================

function obtenerMencion(participant, fallback, metadata) {

    const ids = participantIds(participant)

    const modo = metadata?.addressingMode

    // Priorizar el identificador utilizado por el grupo.

    if (modo === 'lid') {

        const lid = ids.find(
            j => j.endsWith('@lid')
        )

        if (lid) return lid
    }

    if (modo === 'pn') {

        const pn = ids.find(
            j => j.endsWith('@s.whatsapp.net')
        )

        if (pn) return pn
    }

    return (

        normalizeJid(participant?.id) ||

        normalizeJid(participant?.jid) ||

        normalizeJid(participant?.lid, 'lid') ||

        normalizeJid(fallback)
    )
}

function etiqueta(jid) {

    const id = normalizeJid(jid)

    return id
        ? '@' + id.split('@')[0]
        : 'Usuario'
}

// ============================================================
// 🛡️ REGISTRAR ACCIÓN TEMPORAL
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
// 📜 HISTORIAL DE ADMINISTRADORES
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

            rango: isOwner
                ? '👑 DUEÑO'
                : '🛡️ ADMIN'
        })

        chat.adminHistory = chat.adminHistory.slice(-20)

    } catch {}
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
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

    // ========================================================
    // 👑 VALIDAR PERMISOS
    // ========================================================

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

    // ========================================================
    // 🎯 IDENTIFICAR USUARIO
    // ========================================================

    const user = normalizeJid(

        m.mentionedJid?.[0] ||

        m.msg?.contextInfo?.participant ||

        m.quoted?.key?.participant ||

        m.quoted?.sender
    )

    if (!user) {

        return m.reply(
            '⚠️ Mencioná o respondé al administrador que querés degradar.'
        )
    }

    try {

        const metadata = await conn.groupMetadata(m.chat)

        const participants = metadata.participants || []

        const identidades = await obtenerIdentidades(

            conn,

            [user]
        )

        // ====================================================
        // 🔎 BUSCAR PARTICIPANTE REAL
        // ====================================================

        const encontrados = participants.filter(p =>

            participantIds(p).some(id =>

                identidades.includes(id)
            )
        )

        if (encontrados.length !== 1) {

            return m.reply(
                '❌ No pude identificar correctamente al usuario en el grupo.'
            )
        }

        const participant = encontrados[0]

        // ====================================================
        // 🛡️ COMPROBAR ADMINISTRADOR
        // ====================================================

        if (!participant.admin) {

            return m.reply(
                'ℹ️ Este usuario no es administrador.'
            )
        }

        // ====================================================
        // 👑 PROTEGER AL CREADOR DEL GRUPO
        // ====================================================

        const propietarioIds = [

            normalizeJid(metadata.owner),

            normalizeJid(metadata.ownerPn)

        ].filter(Boolean)

        if (

            participant.admin === 'superadmin' ||

            participant.isSuperAdmin === true ||

            participantIds(participant).some(
                id => propietarioIds.includes(id)
            )

        ) {

            return m.reply(
                '⛔ No se puede degradar al propietario del grupo.'
            )
        }

        // ====================================================
        // 🆔 IDENTIFICADOR REAL DEL ADMINISTRADOR
        // ====================================================

        const target =

            normalizeJid(participant.id) ||

            normalizeJid(participant.jid) ||

            normalizeJid(participant.lid, 'lid') ||

            user

        const ids = await obtenerIdentidades(

            conn,

            [
                user,
                target,
                ...participantIds(participant)
            ]
        )

        // ====================================================
        // 📢 MENCIÓN DEL ADMINISTRADOR DEGRADADO
        // ====================================================

        const mencionado = obtenerMencion(

            participant,

            target,

            metadata
        )

        // ====================================================
        // 👤 MENCIÓN DE QUIEN EJECUTÓ EL COMANDO
        // ====================================================

        const actorIds = [

            m.participant,

            m.key?.participant,

            m.key?.participantAlt,

            m.sender,

            m.senderAlt

        ].map(v => normalizeJid(v)).filter(Boolean)

        const actores = participants.filter(p =>

            participantIds(p).some(id =>

                actorIds.includes(id)
            )
        )

        const actor = actores.length === 1

            ? obtenerMencion(
                actores[0],
                m.sender,
                metadata
            )

            : actores.length === 0

                ? normalizeJid(
                    m.participant ||
                    m.key?.participant ||
                    m.sender
                )

                : ''

        // ====================================================
        // 🛡️ EVITAR DUPLICACIÓN CON EVENTO.JS
        // ====================================================

        const cancelar = registrarAccion(

            conn,

            m.chat,

            ids
        )

        // ====================================================
        // 🔻 QUITAR ADMINISTRADOR
        // ====================================================

        try {

            const resultado = await conn.groupParticipantsUpdate(

                m.chat,

                [target],

                'demote'
            )

            const estados = Array.isArray(resultado)

                ? resultado

                : resultado
                    ? [resultado]
                    : []

            if (

                estados.some(item =>

                    item &&

                    item.status !== undefined &&

                    String(item.status) !== '200'
                )

            ) {

                throw new Error(
                    'Degradación rechazada'
                )
            }

            // Verificar si WhatsApp no devuelve un estado.

            if (!estados.some(item => item?.status != null)) {

                const fresh = await conn.groupMetadata(m.chat)

                const encontrados = (fresh.participants || []).filter(
                    p => participantIds(p).some(id => ids.includes(id))
                )

                if (
                    encontrados.length !== 1 ||
                    encontrados[0].admin
                ) {

                    throw new Error(
                        'No se pudo confirmar la degradación'
                    )
                }
            }

        } catch (error) {

            cancelar()

            throw error
        }

        // ====================================================
        // 📜 GUARDAR HISTORIAL
        // ====================================================

        registrarHistorial(

            m,

            target,

            owner
        )

        // ====================================================
        // 🎨 AVISO ULTRA VISUAL
        // ====================================================

        const texto =

`╭━━〔 🛡️ *ADMINISTRACIÓN* 〕━━╮

🔻 *ADMINISTRADOR DEGRADADO*

👤 *Usuario:* ${etiqueta(mencionado)}
👮 *Degradado por:* ${actor ? etiqueta(actor) : 'Administrador'}

📊 *Rango anterior:* Administrador
👤 *Nuevo rango:* Participante
🔴 *Estado:* Degradado

✅ Se retiraron los permisos de administrador.

📌 El usuario permanece dentro del grupo.

╰━━━━━━━━━━━━━━━━╯
      ⚙️ *WHATSAPP-BOT*`

        // ====================================================
        // 📢 ENVIAR AVISO CON MENCIONES REALES
        // ====================================================

        try {

            await conn.sendMessage(

                m.chat,

                {

                    text: texto,

                    mentions: [...new Set([

                        mencionado,

                        actor

                    ].filter(Boolean))]
                },

                { quoted: m }
            )

        } catch (error) {

            console.warn(
                '[DEMOTE] Usuario degradado, pero no se pudo enviar el aviso.'
            )
        }

    } catch (error) {

        return m.reply(
            '❌ No se pudo confirmar la degradación. Verificá los permisos y el estado del usuario.'
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['d']
handler.tags = ['grupo']
handler.command = ['d']

handler.group = true
handler.botAdmin = true

export default handler
