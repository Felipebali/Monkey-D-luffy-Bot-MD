
// 📂 plugins/grupos-nsfw.js
// 🤖 WHATSAPP-BOT — NSFW CONTROL V2.1
// 🔞 TEXT EDITION
// ✅ Sin imágenes ni Canvas
// ✅ Exclusivo para owners
// ✅ Consulta de estado para todos
// 🚫 Sin reacciones ni privados

const procesando = new Set()

// ============================================================
// 🎨 DISEÑO MINIMALISTA
// ============================================================

const panel = (titulo, cuerpo) =>
    `🤖 *WHATSAPP-BOT*\n${titulo}\n\n${cuerpo}`

// ============================================================
// 📂 OBTENER CONFIGURACIÓN DEL GRUPO
// ============================================================

function obtenerChat(chatId) {

    const db = global.db

    if (!db || !db.data) return null

    if (!db.data.chats) {
        db.data.chats = {}
    }

    if (!db.data.chats[chatId]) {
        db.data.chats[chatId] = {}
    }

    const chat = db.data.chats[chatId]

    if (typeof chat.nsfw !== 'boolean') {
        chat.nsfw = false
    }

    return chat
}

// ============================================================
// 📝 MENSAJE DE ACTIVACIÓN Y DESACTIVACIÓN
// ============================================================

function crearMensaje(estado, p) {

    return panel(
        '🔞 *NSFW CONTROL*',

        estado

            ? `🟢 Estado: *Activado*

La función NSFW está habilitada en este grupo.

📊 Consultar: *${p}nsfw estado*`

            : `🔴 Estado: *Desactivado*

La función NSFW está deshabilitada en este grupo.

🔒 Solo los owners pueden reactivarla.`
    )
}

// ============================================================
// 📊 CONSULTAR ESTADO
// ============================================================

function crearEstado(estado, p) {

    return panel(
        '🔞 *ESTADO NSFW*',

`${estado
    ? '🟢 Estado: *Activado*'
    : '🔴 Estado: *Desactivado*'}

👑 Control exclusivo de owners.
🔄 Cambiar estado: *${p}nsfw*`

    )
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    isOwner,
    isROwner,
    usedPrefix,
    args = [],
    text = ''
} = {}) => {

    // 👥 Exclusivamente grupos.

    if (
        !conn ||
        !m.isGroup ||
        !String(m.chat || '').endsWith('@g.us')
    ) return

    const p = usedPrefix || '.'

    const opcion = String(
        text || args.join(' ') || ''
    ).trim().toLowerCase()

    // Únicamente mensajes de texto.
    // Sin citar ni reaccionar.

    const reply = text =>
        conn.sendMessage(m.chat, { text })

    // ========================================================
    // 📂 COMPROBAR BASE DE DATOS
    // ========================================================

    const chat = obtenerChat(m.chat)

    if (!chat) {
        return reply(
            '⚠️ La base de datos no está disponible.'
        )
    }

    // ========================================================
    // 📊 CONSULTA DISPONIBLE PARA TODOS
    // ========================================================

    if (/^(estado|status|info)$/.test(opcion)) {

        return reply(
            crearEstado(
                chat.nsfw === true,
                p
            )
        )
    }

    // ========================================================
    // 🔐 VERIFICAR PERMISOS
    // ========================================================

    if (!isOwner && !isROwner) {

        return reply(
            panel(
                '🔒 *ACCESO DENEGADO*',

                'Solo los propietarios del bot pueden modificar esta configuración.'
            )
        )
    }

    // ========================================================
    // 📚 VALIDAR ARGUMENTOS
    // ========================================================

    if (opcion) {

        return reply(
            panel(
                '🔞 *NSFW CONTROL*',

`⚙️ *${p}nsfw* — Activar/desactivar.
📊 *${p}nsfw estado* — Consultar estado.`

            )
        )
    }

    // ========================================================
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (procesando.has(m.chat)) return

    procesando.add(m.chat)

    try {

        // 🔄 Alternar estado.

        const nuevoEstado = chat.nsfw !== true

        chat.nsfw = nuevoEstado

        // 📝 Enviar un único mensaje de texto.

        await reply(
            crearMensaje(
                nuevoEstado,
                p
            )
        )

    } catch {

        try {

            await reply(
                `⚠️ No se pudo mostrar la confirmación.

📊 Consultá *${p}nsfw estado*.`
            )

        } catch {}

    } finally {

        procesando.delete(m.chat)

    }
}

// ============================================================
// 📚 CONFIGURACIÓN FINAL
// ============================================================

handler.help = [
    'nsfw',
    '+18',
    'nsfw estado'
]

handler.tags = ['owner']

handler.command = /^(nsfw|\+18)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
