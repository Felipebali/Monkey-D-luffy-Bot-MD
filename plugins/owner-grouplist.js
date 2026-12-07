
// 📂 plugins/propietario-listgroup.js
// 🤖 WHATSAPP-BOT — LISTGROUP V3.1
// 💎 COMPATIBILITY FIX

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🆔 NORMALIZAR PN / LID
// ============================================================

function normalizeJid(value, domain = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/^\+/, '') + '@' + domain
    }

    return jid
}

// ============================================================
// 👤 OBTENER IDENTIDADES
// ============================================================

function obtenerIds(p) {

    return [...new Set([

        normalizeJid(p?.id),
        normalizeJid(p?.jid),
        normalizeJid(p?.lid, 'lid'),
        normalizeJid(p?.phoneNumber),
        normalizeJid(p?.pn)

    ].filter(Boolean))]
}

// ============================================================
// 🛡️ DETECTAR ADMINISTRADORES
// ============================================================

function esAdmin(p) {

    return Boolean(

        p?.admin === 'admin' ||
        p?.admin === 'superadmin' ||
        p?.isAdmin ||
        p?.isSuperAdmin
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn }) => {

    try {

        // 🎭 Reacción inicial.

        try {
            await m.react('📋')
        } catch {}

        // ====================================================
        // 🌐 OBTENER GRUPOS
        // ====================================================

        const groups = Object.entries(conn.chats || {})
            .filter(([jid, chat]) =>

                jid.endsWith('@g.us') &&
                chat?.isChats
            )

        const totalGroups = groups.length

        if (!totalGroups) {

            return m.reply(
                '📭 No se encontraron grupos registrados.'
            )
        }

        // ====================================================
        // 🤖 IDENTIDAD DEL BOT
        // ====================================================

        const botIds = obtenerIds(conn.user)

        let txt = ''

        let totalAdmin = 0
        let totalNoAdmin = 0
        let totalDesconocido = 0
        let totalParticipantes = 0

        // ====================================================
        // 🔎 CONSULTAR GRUPOS
        // ====================================================

        for (let i = 0; i < groups.length; i++) {

            const [jid, chat] = groups[i]

            let metadata

            try {

                metadata = await conn.groupMetadata(jid)

            } catch (error) {

                if (
                    Number(error?.output?.statusCode) === 429 ||
                    /rate[-_ ]?overlimit|\b429\b/i.test(
                        String(error?.message || '')
                    )
                ) throw error

                metadata = chat?.metadata || {}
            }

            const participants =
                metadata?.participants || []

            // =================================================
            // 👤 BUSCAR AL BOT MEDIANTE PN / LID
            // =================================================

            const bot = participants.find(p =>

                obtenerIds(p).some(
                    id => botIds.includes(id)
                )
            )

            const isBotAdmin = bot
                ? esAdmin(bot)
                : null

            const isParticipant = Boolean(bot)

            if (isBotAdmin === true) {

                totalAdmin++

            } else if (isBotAdmin === false) {

                totalNoAdmin++

            } else {

                totalDesconocido++
            }

            totalParticipantes += participants.length

            // =================================================
            // 🔗 OBTENER ENLACE
            // =================================================

            let inviteLink = '🔒 No disponible'

            if (isBotAdmin === true) {

                try {

                    const code =
                        await conn.groupInviteCode(jid)

                    if (code) {
                        inviteLink =
                            `https://chat.whatsapp.com/${code}`
                    }

                } catch (error) {

                    if (
                        Number(error?.output?.statusCode) === 429 ||
                        /rate[-_ ]?overlimit|\b429\b/i.test(
                            String(error?.message || '')
                        )
                    ) throw error

                    inviteLink =
                        '⚠️ Error obteniendo enlace'
                }

            } else if (isBotAdmin === false) {

                inviteLink =
                    '🔒 Bot sin administrador'

            } else {

                inviteLink =
                    '❔ Permisos sin verificar'
            }

            // =================================================
            // 🎨 DISEÑO DEL GRUPO
            // =================================================

            const nombre =

                metadata?.subject ||
                chat?.subject ||
                chat?.name ||
                'Sin nombre'

            txt +=

`╭━━〔 🌐 *GRUPO ${i + 1}* 〕━━╮

🏷️ *Nombre:* ${nombre}

🆔 *ID:* ${jid}

🛡️ *Administrador:* ${
    isBotAdmin === true
        ? '✅ Sí'
        : isBotAdmin === false
            ? '❌ No'
            : '❔ Sin verificar'
}

📡 *Estado:* ${
    isParticipant
        ? '🟢 Participando'
        : '❔ Sin verificar'
}

👥 *Participantes:* ${
    Array.isArray(metadata?.participants)
        ? participants.length
        : 'Sin datos'
}

🔗 *Enlace:*
${inviteLink}

╰━━━━━━━━━━━━━━━━╯

`

            await sleep(1200)
        }

        // ====================================================
        // 📊 RESUMEN GENERAL
        // ====================================================

        const resumen =

`╭━━〔 🤖 *WHATSAPP-BOT* 〕━━╮

📋 *LISTA GENERAL DE GRUPOS*

🌐 *Grupos totales:* ${totalGroups}
👑 *Bot administrador:* ${totalAdmin}
👤 *Bot participante:* ${totalNoAdmin}
❔ *Sin verificar:* ${totalDesconocido}
👥 *Participaciones registradas:* ${totalParticipantes}

━━━━━━━━━━━━━━━━━━

`

        // ====================================================
        // 📢 ENVIAR LISTA
        // ====================================================

        return await m.reply(

            resumen +
            txt +
            '      ⚙️ *WHATSAPP-BOT*'
        )

    } catch (error) {

        console.error(
            '[LISTGROUP]',
            error
        )

        if (
            Number(error?.output?.statusCode) === 429 ||
            /rate[-_ ]?overlimit|\b429\b/i.test(
                String(error?.message || '')
            )
        ) return

        return m.reply(
            '❌ Error al obtener la lista de grupos.'
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['listgroup']
handler.tags = ['owner']

handler.command =
    /^(listgroup|gruposlista|grouplist|listagrupos|groups)$/i

handler.rowner = true

export default handler
