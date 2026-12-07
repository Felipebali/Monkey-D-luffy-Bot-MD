
/**
 * 📂 plugins/grupo-promote.js
 * 👑 WHATSAPP-BOT — PROMOTE V2.1
 *
 * ✅ Menciones reales PN/LID
 * ✅ Mención del usuario promovido
 * ✅ Mención de quien lo promovió
 * ✅ Historial de administradores
 * ✅ Sin duplicación de avisos con evento.js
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

    const clave = Symbol('promote')

    acciones.set(clave, {
        conn,
        grupo,
        tipo: 29,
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
// 📜 HISTORIAL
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

            action: 'promovió a admin (por comando)',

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
            '❌ Necesito ser administrador para promover usuarios.'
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
            '⚠️ Mencioná o respondé al usuario que querés promover.'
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

        if (participant.admin) {

            return m.reply(
                'ℹ️ Este usuario ya es administrador.'
            )
        }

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
        // 📢 MENCIÓN DEL USUARIO PROMOVIDO
        // ====================================================

        const mencionado = obtenerMencion(

            participant,

            target,

            metadata
        )

        // ====================================================
        // 👑 MENCIÓN DE QUIEN EJECUTÓ EL COMANDO
        // ====================================================

        const actorIds = [

            m.participant,

            m.key?.participant,

            m.key?.participantAlt,

            m.sender,

            m.senderAlt

        ].map(normalizeJid).filter(Boolean)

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
        // 👑 PROMOVER USUARIO
        // ====================================================

        try {

            const resultado = await conn.groupParticipantsUpdate(

                m.chat,

                [target],

                'promote'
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

                throw new Error('Promoción rechazada')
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

`╭━━〔 👑 *ADMINISTRACIÓN* 〕━━╮

✨ *NUEVO ADMINISTRADOR*

👤 *Usuario:* ${etiqueta(mencionado)}
🛡️ *Promovido por:* ${actor ? etiqueta(actor) : 'Administrador'}

📊 *Rango anterior:* Participante
👑 *Nuevo rango:* Administrador
🟢 *Estado:* Promovido

✅ El usuario ahora tiene permisos de administrador.

╰━━━━━━━━━━━━━━━━╯
      ⚙️ *WHATSAPP-BOT*`

        // ====================================================
        // 📢 ENVIAR CON AMBAS MENCIONES REALES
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
                '[PROMOTE] Usuario promovido, pero no se pudo enviar el aviso.'
            )
        }

    } catch (error) {

        return m.reply(
            '❌ No se pudo completar la promoción. Verificá los permisos y el estado del usuario.'
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['p']

handler.tags = ['group']

handler.command = ['p']

handler.group = true

handler.admin = false

handler.botAdmin = true

handler.owner = false

handler.rowner = false

handler.limit = false

handler.register = false

export default handler
