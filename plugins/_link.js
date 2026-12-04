
/**
 * 📂 plugins/_link.js
 * 🔗 WHATSAPP-BOT — GROUP LINK V2
 *
 * 👑 Exclusivo para owners
 * 🔗 Solo enlace del grupo actual
 * 📢 Mención oculta a todos los participantes
 * 👥 Invitación para agregar más personas
 * 😂 Descansada a usuarios sin permisos
 * 🚫 Sin citar mensajes
 * 🚫 Sin privados
 *
 * Baileys ES Modules
 */

const handler = async (
    m,
    {
        conn,
        isBotAdmin,
        isOwner,
        isROwner
    } = {}
) => {

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) return

    // ========================================================
    // 👑 OBTENER OWNERS
    // ========================================================

    const owners = (Array.isArray(global.owner)
        ? global.owner
        : []
    ).map(owner => {

        if (Array.isArray(owner)) {

            owner = owner[0]

        } else if (owner && typeof owner === 'object') {

            owner =
                owner.id ||
                owner.number ||
                owner.jid ||
                ''
        }

        return normalizarJid(owner)

    }).filter(Boolean)

    // ========================================================
    // 👤 IDENTIFICAR SOLICITANTE — PN / LID
    // ========================================================

    const sender = normalizarJid(m.sender)

    const key = m.key || {}

    const identidades = new Set([

        sender,

        normalizarJid(m.senderPn),

        normalizarJid(m.senderLid),

        normalizarJid(key.participant),

        normalizarJid(key.participantAlt)

    ].filter(Boolean))

    // Consultar identificadores vinculados en Baileys.

    const mapping =
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    let autorizado = Boolean(

        isOwner ||

        isROwner ||

        m.fromMe ||

        owners.some(owner =>
            identidades.has(owner)
        )
    )

    if (!autorizado && mapping && sender) {

        try {

            const metodo = sender.endsWith('@lid')

                ? 'getPNForLID'

                : 'getLIDForPN'

            if (typeof mapping[metodo] === 'function') {

                let timer

                try {

                    const alternativo = await Promise.race([

                        Promise.resolve()
                            .then(() => mapping[metodo](sender)),

                        new Promise(resolve => {

                            timer = setTimeout(
                                () => resolve(null),
                                1500
                            )
                        })
                    ])

                    const id = normalizarJid(alternativo)

                    if (id) {

                        identidades.add(id)
                    }

                } finally {

                    clearTimeout(timer)
                }
            }

        } catch {}

        autorizado = owners.some(owner =>
            identidades.has(owner)
        )
    }

    // ========================================================
    // 😂 USUARIOS SIN PERMISO
    // ========================================================

    if (!autorizado) {

        if (m.key) {

            await conn.sendMessage(m.chat, {

                react: {
                    text: '☠️',
                    key: m.key
                }

            }).catch(() => {})
        }

        const descansadas = [

            '¿Quién te dio permiso para pedir el link? JAJAJA. 😂',

            'El enlace es exclusivo de los owners. Volvé a tu asiento, campeón. 🪑',

            'Mucha confianza para tan pocos permisos. JAJAJA. 🐾',

            '¿Querés el link? Primero desbloqueá el rango de owner, máquina. 👑',

            'Tranquilo, crack... el enlace no se va a escapar. 🤣'
        ]

        const descanso = descansadas[
            Math.floor(
                Math.random() * descansadas.length
            )
        ]

        const mencion = sender

            ? '@' + sender.split('@')[0]

            : 'Usuario'

        return conn.sendMessage(m.chat, {

            text: `☠️ ${mencion}

💀 *${m.pushName || 'Usuario'}*, ${descanso}`,

            mentions: sender ? [sender] : []
        })
    }

    // ========================================================
    // 🛡️ VERIFICAR ADMINISTRADOR
    // ========================================================

    if (!isBotAdmin) {

        return conn.sendMessage(m.chat, {

            text: '❗ Necesito ser *administrador del grupo* para obtener el enlace actual.'
        })
    }

    try {

        // ====================================================
        // 😼 REACCIÓN DEL OWNER
        // ====================================================

        if (m.key) {

            await conn.sendMessage(m.chat, {

                react: {
                    text: '😼',
                    key: m.key
                }

            }).catch(() => {})
        }

        // ====================================================
        // 📋 OBTENER DATOS DEL GRUPO ACTUAL
        // ====================================================

        const metadata = await conn.groupMetadata(m.chat)

        const code = await conn.groupInviteCode(m.chat)

        if (
            typeof code !== 'string' ||
            !/^[a-zA-Z0-9_-]+$/.test(code)
        ) {

            throw new Error('Código de invitación inválido')
        }

        const participantes = Array.isArray(metadata.participants)

            ? metadata.participants

            : []

        // ====================================================
        // 📢 MENCIONES OCULTAS
        // ====================================================

        const mentions = [

            ...new Set(

                participantes
                    .map(p =>
                        normalizarJid(
                            p.id || p.jid || p.lid
                        )
                    )
                    .filter(Boolean)
            )
        ]

        // ====================================================
        // 🔗 ENLACE EXCLUSIVO DEL GRUPO ACTUAL
        // ====================================================

        const enlace = `https://chat.whatsapp.com/${code}`

        const texto = `╭━━━〔 🌐 *ENLACE DEL GRUPO* 〕━━━╮
┃
┃ 📛 *Grupo:* ${metadata.subject || 'Grupo de WhatsApp'}
┃ 👥 *Miembros:* ${participantes.length}
┃
┃ 🔗 *ENLACE DE INVITACIÓN*
┃
┃ ${enlace}
┃
╰━━━━━━━━━━━━━━━━━━━━━━╯

📢 *¡ATENCIÓN A TODOS!*

👥 *¡AYUDEN A HACER CRECER EL GRUPO!*

🚀 Compartí el enlace e invitá a tus amigos y conocidos a formar parte de nuestra comunidad.

🤝 Recordá invitar solamente a personas que quieran participar y respetar las reglas.

👑 *WHATSAPP-BOT — Conectando personas*`

        // ====================================================
        // 📤 ENVIAR SIN CITAR
        // ====================================================

        return await conn.sendMessage(m.chat, {

            text: texto,

            mentions
        })

    } catch (error) {

        console.error(

            '[LINK] Error obteniendo enlace:',

            error.message
        )

        return conn.sendMessage(m.chat, {

            text: '❗ No pude obtener el enlace. Verificá que el bot sea administrador.'
        })
    }
}

// ============================================================
// 👤 NORMALIZAR IDENTIFICADORES PN / LID
// ============================================================

function normalizarJid(valor) {

    if (!valor) return ''

    let id = String(valor)

        .trim()

        .replace(/:\d+@/, '@')

        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(id)) {

        id = id.replace(/\D/g, '') + '@s.whatsapp.net'
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(id)

        ? id

        : ''
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['link', 'glink']

handler.tags = ['owner']

handler.command = /^(link|glink)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
