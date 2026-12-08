
// 📂 plugins/grupos-juegos.js
// 🤖 WHATSAPP-BOT — GAME CONTROL V2.2
// 🎮 Text Edition — Sin imágenes

const procesando = new Set()

function juegosActivos(chat) {
    return Boolean(
        chat &&
        chat.games &&
        chat.juegos !== false
    )
}

const panel = (titulo, cuerpo) =>
    `🤖 *WHATSAPP-BOT*\n🎮 *${titulo}*\n\n${cuerpo}`

const handler = async (m, {
    conn,
    isAdmin,
    isOwner,
    isROwner,
    args,
    usedPrefix
} = {}) => {

    // 👥 Exclusivamente grupos.

    if (
        !conn ||
        !m.isGroup ||
        !String(m.chat || '').endsWith('@g.us')
    ) return

    const p = usedPrefix || '.'

    const opcion = String(
        args?.[0] || ''
    ).trim().toLowerCase()

    const autorizado = Boolean(
        isAdmin || isOwner || isROwner
    )

    try {

        // 📂 Comprobar base de datos.

        const db = global.db

        if (!db || !db.data) {
            return await conn.sendMessage(m.chat, {
                text: '⚠️ La base de datos no está disponible.'
            })
        }

        const actual = db.data.chats?.[m.chat]

        // ====================================================
        // 📊 CONSULTAR ESTADO
        // Disponible para todos los usuarios.
        // ====================================================

        if (/^(estado|status|info)$/.test(opcion)) {

            const activo = juegosActivos(actual)

            const text = panel(
                'ESTADO DE LOS MINIJUEGOS',

                activo
                    ? `🟢 Estado: *Activados*

📚 Menú: *${p}menuj*`

                    : `🔴 Estado: *Desactivados*

💡 Un admin puede activarlos con *${p}juegos*.`
            )

            return await conn.sendMessage(
                m.chat,
                { text },
                { quoted: m }
            )
        }

        // ====================================================
        // 🔐 VERIFICAR PERMISOS
        // ====================================================

        if (!autorizado) {
            return await conn.sendMessage(m.chat, {
                text: `🔒 Solo administradores y owners pueden cambiar el estado.

📊 Consultá *${p}juegos estado*.`
            })
        }

        // ====================================================
        // 📚 ARGUMENTOS INCORRECTOS
        // ====================================================

        if (opcion) {
            return await conn.sendMessage(
                m.chat,
                {
                    text: panel(
                        'CONTROL DE MINIJUEGOS',

`⚙️ *${p}juegos* — Activar/desactivar.
📊 *${p}juegos estado* — Consultar estado.
📚 *${p}menuj* — Menú de juegos.`
                    )
                },
                { quoted: m }
            )
        }

        // ====================================================
        // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
        // ====================================================

        if (procesando.has(m.chat)) return

        procesando.add(m.chat)

        try {

            // 📂 Inicializar configuración.

            if (!db.data.chats) {
                db.data.chats = {}
            }

            if (!db.data.chats[m.chat]) {
                db.data.chats[m.chat] = {}
            }

            const chat = db.data.chats[m.chat]

            // 🎮 Alternar estado.

            const nuevoEstado = !juegosActivos(chat)

            // Sincronización con todos los minijuegos.

            chat.games = nuevoEstado
            chat.juegos = nuevoEstado

            // =================================================
            // 📝 AVISOS MINIMALISTAS
            // =================================================

            const text = nuevoEstado

                ? panel(
                    'MINIJUEGOS ACTIVADOS',

`🟢 ¡Que comience la diversión!
Ya podés jugar en este grupo.

📚 Usá *${p}menuj* para elegir un juego.`

                )

                : panel(
                    'MINIJUEGOS DESACTIVADOS',

`🔴 La diversión queda en pausa.
Los minijuegos están deshabilitados.

💡 Un admin puede reactivarlos con *${p}juegos*.`

                )

            // Único mensaje de texto.
            // Sin imágenes, citas ni reacciones.

            await conn.sendMessage(
                m.chat,
                { text }
            )

        } finally {

            procesando.delete(m.chat)

        }

    } catch {

        try {

            await conn.sendMessage(m.chat, {
                text: `⚠️ No se pudo completar la operación.
Consultá *${p}juegos estado* antes de volver a intentar.`
            })

        } catch {}
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.command = /^juegos$/i

handler.help = [
    'juegos',
    'juegos estado'
]

handler.tags = ['group']

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
