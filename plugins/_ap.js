// 📂 plugins/_ap.js
// ✅ APROBAR ULTRA V2.1 — FIX
// 🤖 WHATSAPP-BOT
// Node.js 24 · PN/LID

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    batchSize: 10,
    pausaLotes: 1500,
    pausaReintento: 2000,
    maxReintentos: 2,
    debug: false
}

// ============================================================
// 🛡️ PROTECCIÓN CONTRA EJECUCIONES SIMULTÁNEAS
// ============================================================

const KEY = Symbol.for('whatsapp-bot.aprobar.activos')

if (!globalThis[KEY]) {
    globalThis[KEY] = new Set()
}

const activos = globalThis[KEY]

// ============================================================
// ⏳ PAUSA
// ============================================================

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🆔 NORMALIZAR IDENTIFICADORES PN/LID
// ============================================================

function normalizeJid(value, dominio = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/:\d+@/g, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d\s()-]+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@' + dominio
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)
        ? jid
        : ''
}

function uniqueIds(...values) {

    return [...new Set(
        values
            .flat(Infinity)
            .map(value => normalizeJid(value))
            .filter(Boolean)
    )]
}

// ============================================================
// 👑 SISTEMA UNIVERSAL DE OWNERS
// ============================================================

function getOwners() {

    const owners = Array.isArray(global.owner)
        ? global.owner
        : [global.owner]

    return uniqueIds(
        owners.map(owner =>
            Array.isArray(owner)
                ? owner[0]
                : owner
        )
    )
}

// ============================================================
// 👤 IDENTIFICAR REMITENTE
// ============================================================

async function getSenderIds(conn, m, participants = []) {

    let ids = uniqueIds(
        m.sender,
        m.senderAlt,
        m.key?.participant,
        m.key?.participantAlt
    )

    const miembros = Array.isArray(participants)
        ? participants
        : []

    const participante = miembros.find(user => {

        const userIds = uniqueIds(
            typeof user === 'string' ? user : null,
            user?.id,
            user?.jid,
            user?.phoneNumber,
            user?.pn,
            normalizeJid(user?.lid, 'lid')
        )

        return userIds.some(id => ids.includes(id))
    })

    if (participante) {

        ids = uniqueIds(
            ids,
            participante.id,
            participante.jid,
            participante.phoneNumber,
            participante.pn,
            normalizeJid(participante.lid, 'lid')
        )
    }

    const mapping = conn.signalRepository?.lidMapping

    for (const jid of [...ids]) {

        try {

            if (
                jid.endsWith('@lid') &&
                typeof mapping?.getPNForLID === 'function'
            ) {

                const pn = await mapping.getPNForLID(jid)

                ids = uniqueIds(
                    ids,
                    normalizeJid(pn)
                )
            }

            if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping?.getLIDForPN === 'function'
            ) {

                const lid = await mapping.getLIDForPN(jid)

                ids = uniqueIds(
                    ids,
                    normalizeJid(lid, 'lid')
                )
            }

        } catch {
            // Continuar con los identificadores disponibles.
        }
    }

    return ids
}

// ============================================================
// 🔐 COMPROBAR OWNER
// ============================================================

async function comprobarOwner(conn, m, participants) {

    const owners = getOwners()

    if (!owners.length) return false

    const senderIds = await getSenderIds(
        conn,
        m,
        participants
    )

    return senderIds.some(id => owners.includes(id))
}

// ============================================================
// 📋 OBTENER SOLICITUDES PENDIENTES
// ============================================================

async function obtenerPendientes(conn, chat) {

    const lista = await conn.groupRequestParticipantsList(chat)

    if (!Array.isArray(lista)) {
        throw new Error('Respuesta de solicitudes inválida')
    }

    return uniqueIds(
        lista.map(user => {

            if (typeof user === 'string') {
                return user
            }

            return (
                user?.jid ||
                user?.id ||
                user?.participant ||
                normalizeJid(user?.lid, 'lid') ||
                user?.phoneNumber
            )
        })
    )
}

// ============================================================
// 🔎 INTERPRETAR ESTADOS DE WHATSAPP
// ============================================================

function obtenerEstado(result) {

    let status = result?.status

    if (status === undefined || status === null) {
        status = result?.content?.attrs?.error
    }

    if (status === undefined || status === null) {
        status = result?.error?.statusCode
    }

    if (status === undefined || status === null) {
        return null
    }

    const numero = Number(status)

    return Number.isFinite(numero)
        ? numero
        : null
}

function estadoExitoso(status) {

    return (
        status !== null &&
        status >= 200 &&
        status < 300
    )
}

function estadoReintentable(status) {

    return (
        status === null ||
        status === 408 ||
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504
    )
}

// ============================================================
// ⚡ PROCESAR LOTE
// ============================================================

async function aprobarLote(conn, chat, usuarios) {

    const resultado = new Map()

    try {

        const respuesta =
            await conn.groupRequestParticipantsUpdate(
                chat,
                usuarios,
                'approve'
            )

        if (Array.isArray(respuesta)) {

            for (const item of respuesta) {

                const jid = normalizeJid(
                    item?.jid ||
                    item?.id ||
                    item?.participant
                )

                if (!jid) continue

                resultado.set(
                    jid,
                    obtenerEstado(item)
                )
            }
        }

    } catch (error) {

        const status = Number(
            error?.output?.statusCode ||
            error?.statusCode ||
            error?.data?.statusCode
        )

        for (const jid of usuarios) {

            resultado.set(
                jid,
                Number.isFinite(status)
                    ? status
                    : null
            )
        }

        if (CONFIG.debug) {

            console.warn(
                '[APROBAR]',
                error?.message || error
            )
        }
    }

    return resultado
}

// ============================================================
// 🔄 REINTENTOS CONTROLADOS
// ============================================================

async function aprobarIndividual(conn, chat, jid) {

    for (
        let intento = 0;
        intento < CONFIG.maxReintentos;
        intento++
    ) {

        await sleep(
            CONFIG.pausaReintento * (intento + 1)
        )

        try {

            const pendientes = await obtenerPendientes(
                conn,
                chat
            )

            if (!pendientes.includes(jid)) {
                return 'resuelto'
            }

        } catch {
            // Continuar con el reintento.
        }

        const resultado = await aprobarLote(
            conn,
            chat,
            [jid]
        )

        const status = resultado.has(jid)
            ? resultado.get(jid)
            : null

        if (estadoExitoso(status)) {
            return 'aprobado'
        }

        if (!estadoReintentable(status)) {
            return 'fallido'
        }
    }

    return 'sinConfirmar'
}

// ============================================================
// ⏱️ FORMATEAR TIEMPO
// ============================================================

function formatearTiempo(ms) {

    const segundos = ms / 1000

    if (segundos < 60) {
        return `${segundos.toFixed(1)} segundos`
    }

    const minutos = Math.floor(segundos / 60)
    const resto = Math.floor(segundos % 60)

    return `${minutos}m ${resto}s`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,
    isAdmin,
    isOwner,
    isROwner,
    participants,
    groupMetadata

} = {}) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE GRUPOS
    // ========================================================

    if (
        !conn ||
        !String(m.chat || '').endsWith('@g.us')
    ) return

    const responder = text =>
        conn.sendMessage(
            m.chat,
            { text },
            { quoted: m }
        )

    const reaccionar = async emoji => {

        try {

            if (typeof m.react === 'function') {

                await m.react(emoji)

            } else if (m.key) {

                await conn.sendMessage(m.chat, {
                    react: {
                        text: emoji,
                        key: m.key
                    }
                })
            }

        } catch {
            // Un fallo de reacción no detiene el comando.
        }
    }

    // ========================================================
    // 🔐 ADMIN U OWNER
    // ========================================================

    let autorizado = Boolean(
        isAdmin ||
        isOwner ||
        isROwner
    )

    if (!autorizado) {

        autorizado = await comprobarOwner(
            conn,
            m,
            participants ||
            groupMetadata?.participants ||
            []
        )
    }

    if (!autorizado) {

        return responder(
            '⛔ Solo admins u owners pueden usar este comando.'
        )
    }

    // ========================================================
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (activos.has(m.chat)) {

        return reaccionar('⏳')
    }

    activos.add(m.chat)

    const inicio = Date.now()

    try {

        // ====================================================
        // 📋 OBTENER SOLICITUDES
        // ====================================================

        const usuarios = await obtenerPendientes(
            conn,
            m.chat
        )

        if (!usuarios.length) {

            await reaccionar('📋')

            return responder(
                '📋 No hay solicitudes pendientes.'
            )
        }

        await reaccionar('⏳')

        // ====================================================
        // 📊 CONTADORES
        // ====================================================

        const aprobados = new Set()
        const resueltos = new Set()
        const fallidos = new Set()
        const sinConfirmar = new Set()

        // ====================================================
        // ⚡ APROBAR POR LOTES
        // ====================================================

        for (
            let i = 0;
            i < usuarios.length;
            i += CONFIG.batchSize
        ) {

            const lote = usuarios.slice(
                i,
                i + CONFIG.batchSize
            )

            const resultados = await aprobarLote(
                conn,
                m.chat,
                lote
            )

            for (const jid of lote) {

                const status = resultados.has(jid)
                    ? resultados.get(jid)
                    : null

                // ============================================
                // ✅ APROBACIÓN CONFIRMADA
                // ============================================

                if (estadoExitoso(status)) {

                    aprobados.add(jid)

                    continue
                }

                // ============================================
                // ❌ ERROR NO REINTENTABLE
                // ============================================

                if (!estadoReintentable(status)) {

                    fallidos.add(jid)

                    continue
                }

                // ============================================
                // 🔄 REINTENTAR INDIVIDUALMENTE
                // ============================================

                const resultado =
                    await aprobarIndividual(
                        conn,
                        m.chat,
                        jid
                    )

                switch (resultado) {

                    case 'aprobado':

                        aprobados.add(jid)
                        break

                    case 'resuelto':

                        resueltos.add(jid)
                        break

                    case 'fallido':

                        fallidos.add(jid)
                        break

                    default:

                        sinConfirmar.add(jid)
                        break
                }
            }

            // ================================================
            // ⏳ PAUSA ENTRE LOTES
            // ================================================

            if (
                i + CONFIG.batchSize <
                usuarios.length
            ) {

                await sleep(CONFIG.pausaLotes)
            }
        }

        // ====================================================
        // 🔎 VERIFICACIÓN FINAL
        // ====================================================

        let pendientesFinales = null

        try {

            const pendientes =
                await obtenerPendientes(
                    conn,
                    m.chat
                )

            const pendientesSet = new Set(pendientes)

            pendientesFinales = pendientes.length

            for (const jid of usuarios) {

                if (aprobados.has(jid)) continue

                if (!pendientesSet.has(jid)) {

                    fallidos.delete(jid)
                    sinConfirmar.delete(jid)

                    resueltos.add(jid)

                } else {

                    resueltos.delete(jid)
                    sinConfirmar.delete(jid)

                    fallidos.add(jid)
                }
            }

        } catch (error) {

            if (CONFIG.debug) {

                console.warn(
                    '[APROBAR] Verificación final:',
                    error?.message || error
                )
            }
        }

        // ====================================================
        // 📊 RESULTADO FINAL
        // ====================================================

        const duracion = formatearTiempo(
            Date.now() - inicio
        )

        let resultado = `
╭━━━〔 ✅ SOLICITUDES 〕━━━╮

📋 *Solicitudes:* ${usuarios.length}
✅ *Aprobadas:* ${aprobados.size}`

        if (resueltos.size > 0) {

            resultado +=
                `\n🔄 *Ya no pendientes:* ${resueltos.size}`
        }

        if (fallidos.size > 0) {

            resultado +=
                `\n❌ *Fallidas:* ${fallidos.size}`
        }

        if (sinConfirmar.size > 0) {

            resultado +=
                `\n⚠️ *Sin confirmar:* ${sinConfirmar.size}`
        }

        resultado +=
            `\n⏳ *Pendientes:* ${
                pendientesFinales === null
                    ? 'Sin verificar'
                    : pendientesFinales
            }`

        resultado +=
            `\n⚡ *Tiempo:* ${duracion}`

        resultado += `

╰━━━━━━━━━━━━━━━━━━╯

🤖 *WHATSAPP-BOT*`

        // ====================================================
        // 💬 ENVIAR RESULTADO
        // ====================================================

        await reaccionar(
            fallidos.size || sinConfirmar.size
                ? '⚠️'
                : aprobados.size || resueltos.size
                    ? '✅'
                    : '❌'
        )

        return await responder(resultado.trim())

    } catch (error) {

        if (CONFIG.debug) {

            console.error(
                '[APROBAR]',
                error?.message || error
            )
        }

        await reaccionar('❌')

        return responder(
            '⚠️ No se pudieron completar las aprobaciones. Revisá los permisos del bot e intentá nuevamente.'
        )

    } finally {

        activos.delete(m.chat)
    }
}

// ============================================================
// 📌 CONFIGURACIÓN DEL COMANDO
// ============================================================

handler.help = ['ap']
handler.tags = ['group']
handler.command = ['ap']

handler.group = true
handler.botAdmin = true

export default handler
