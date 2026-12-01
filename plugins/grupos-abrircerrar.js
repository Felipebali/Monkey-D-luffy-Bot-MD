/**
 * 📂 plugins/grupo-toggle.js
 * 🔒 GRUPO TOGGLE V2
 * Smart Event Integration
 *
 * ✓ Admins y Owners
 * ✓ Compatible con evento.js
 * ✓ Sin notificaciones duplicadas
 * ✓ Sin cooldown
 * ✓ Sin mensajes privados
 * ✓ Sin registros de consola
 */

const REGISTRO = Symbol.for(
    'whatsapp-bot.adminActions'
)

const activeGroups = new Set()
const history = new Map()

const CONFIG = {
    maxHistory: 50,
    maxGroups: 1000,
    eventTimeout: 30000
}

// ============================================================
// HISTORIAL DE ACTIVIDAD
// ============================================================

function saveHistory(chat, entry) {

    const records = history.get(chat) || []

    records.unshift({
        ...entry,
        timestamp: new Date().toISOString()
    })

    if (records.length > CONFIG.maxHistory) {
        records.length = CONFIG.maxHistory
    }

    history.delete(chat)
    history.set(chat, records)

    if (history.size > CONFIG.maxGroups) {

        history.delete(
            history.keys().next().value
        )
    }
}

// ============================================================
// REGISTRO COMPARTIDO CON EVENTO.JS
// ============================================================

function registrarAccion(conn, grupo, estado) {

    if (!(global[REGISTRO] instanceof Map)) {

        global[REGISTRO] = new Map()
    }

    const acciones = global[REGISTRO]

    for (const [clave, accion] of acciones) {

        if (accion.vence <= Date.now()) {
            acciones.delete(clave)
        }
    }

    const clave = Symbol('grupo-toggle')

    acciones.set(clave, {
        conn,
        grupo,
        tipo: 26,
        estado,
        ids: [],
        comando: 'g',
        vence: Date.now() + CONFIG.eventTimeout
    })

    const timer = setTimeout(() => {

        acciones.delete(clave)

    }, CONFIG.eventTimeout)

    timer.unref()

    return {
        clave,
        acciones,
        timer
    }
}

// ============================================================
// CANCELAR REGISTRO SI FALLA LA OPERACIÓN
// ============================================================

function cancelarAccion(registro) {

    if (!registro) return

    clearTimeout(registro.timer)

    registro.acciones.delete(
        registro.clave
    )
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        isAdmin,
        isOwner,
        isROwner,
        isBotAdmin
    }
) => {

    // ========================================================
    // VALIDAR GRUPO
    // ========================================================

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    // ========================================================
    // VALIDAR PERMISOS
    // ========================================================

    if (
        !isAdmin &&
        !isOwner &&
        !isROwner
    ) {

        return conn.sendMessage(
            m.chat,
            {
                text:
                    '╭━━━〔 🛡️ 〕━━━╮\n' +
                    '   *ACCESO DENEGADO*\n' +
                    '╰━━━━━━━━━━━━━━╯\n\n' +
                    '❌ Solo los administradores o propietarios del bot pueden usar este comando.'
            },
            {
                quoted: m
            }
        )
    }

    // ========================================================
    // VALIDAR PERMISOS DEL BOT
    // ========================================================

    if (!isBotAdmin) {

        return conn.sendMessage(
            m.chat,
            {
                text:
                    '╭━━━〔 🤖 〕━━━╮\n' +
                    '   *PERMISOS INSUFICIENTES*\n' +
                    '╰━━━━━━━━━━━━━━╯\n\n' +
                    'Necesito ser administrador del grupo para cambiar su configuración.'
            },
            {
                quoted: m
            }
        )
    }

    // ========================================================
    // EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (activeGroups.has(m.chat)) {

        return conn.sendMessage(
            m.chat,
            {
                text:
                    '⏳ Ya hay un cambio de configuración en curso. Esperá un momento.'
            },
            {
                quoted: m
            }
        )
    }

    activeGroups.add(m.chat)

    let registro = null
    let cambioRealizado = false

    try {

        // ====================================================
        // OBTENER ESTADO ACTUAL
        // ====================================================

        const metadata = await conn.groupMetadata(
            m.chat
        )

        if (!metadata) {

            throw new Error(
                'No se pudo obtener la información del grupo.'
            )
        }

        const wasClosed =
            metadata.announce === true

        const newSetting = wasClosed
            ? 'not_announcement'
            : 'announcement'

        // ====================================================
        // REGISTRAR ANTES DE CAMBIAR EL GRUPO
        // ====================================================

        registro = registrarAccion(
            conn,
            m.chat,
            newSetting
        )

        // ====================================================
        // CAMBIAR CONFIGURACIÓN
        // ====================================================

        await conn.groupSettingUpdate(
            m.chat,
            newSetting
        )

        cambioRealizado = true

        const isNowClosed = !wasClosed

        // ====================================================
        // REGISTRAR ACTIVIDAD
        // ====================================================

        const actor =
            m.pushName ||
            m.sender ||
            'Desconocido'

        saveHistory(m.chat, {
            actor,
            action: isNowClosed
                ? 'CERRADO'
                : 'ABIERTO',
            group: metadata.subject || 'Grupo',
            sender: m.sender || null
        })

        // ====================================================
        // PREPARAR CONFIRMACIÓN
        // ====================================================

        const title = isNowClosed
            ? '🔒 GRUPO CERRADO'
            : '🔓 GRUPO ABIERTO'

        const previous = wasClosed
            ? '🔒 Cerrado'
            : '🔓 Abierto'

        const current = isNowClosed
            ? '🔒 Cerrado'
            : '🔓 Abierto'

        const permissions = isNowClosed
            ? 'Solo los administradores pueden enviar mensajes.'
            : 'Todos los participantes pueden enviar mensajes.'

        const message = `
╭━━━〔 ⚙️ 〕━━━╮
   *CONFIGURACIÓN DEL GRUPO*
╰━━━━━━━━━━━━━━╯

📌 *Grupo:* ${metadata.subject || 'Grupo'}

${title}

━━━━━━━━━━━━━━━━━━
📊 *Estado anterior:* ${previous}
📊 *Estado actual:* ${current}

🛡️ *Permisos*
${permissions}

👤 *Ejecutado por:* ${actor}

━━━━━━━━━━━━━━━━━━
✅ Configuración actualizada correctamente.
`.trim()

        // ====================================================
        // ENVIAR UNA ÚNICA CONFIRMACIÓN
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                text: message
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        // Si el cambio ya se realizó, conservar
        // el registro para que evento.js lo ignore.

        if (cambioRealizado) return

        cancelarAccion(registro)

        const err = String(
            error && error.message
                ? error.message
                : error
        ).toLowerCase()

        let detail =
            'No se pudo cambiar la configuración. Intentá nuevamente.'

        if (
            err.includes('not-authorized') ||
            err.includes('forbidden') ||
            err.includes('not admin') ||
            err.includes('not an admin')
        ) {

            detail =
                'WhatsApp rechazó la operación. Verificá que el bot siga siendo administrador.'
        }

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '╭━━━〔 ❌ 〕━━━╮\n' +
                        '   *ERROR DE CONFIGURACIÓN*\n' +
                        '╰━━━━━━━━━━━━━━╯\n\n' +
                        detail
                },
                {
                    quoted: m
                }
            )

        } catch {}

    } finally {

        activeGroups.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.help = ['g']
handler.tags = ['grupo']
handler.command = ['g']

handler.group = true
handler.admin = false
handler.botAdmin = true
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
