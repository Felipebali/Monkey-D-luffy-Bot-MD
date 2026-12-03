
import fetch from 'node-fetch'

let handler = async (m, { conn, usedPrefix }) => {

    // 🔞 Validación NSFW solo para grupos.

    if (!conn || !m.isGroup) return

    const p = usedPrefix || '.'

    const chat = global.db?.data?.chats?.[m.chat]

    if (!chat || chat.nsfw !== true) {

        return conn.sendMessage(
            m.chat,
            {
                text: `🔞 *El contenido NSFW está desactivado.*

💡 Solo los owners pueden activarlo con *${p}nsfw*.`
            },
            { quoted: m }
        )
    }

    try {

        // Obtener username del emisor.

        const usernameSender = `@${m.sender.split("@")[0]}`

        // Obtener imagen aleatoria.

        const res = await fetch(
            'https://nekobot.xyz/api/image?type=ass'
        )

        const json = await res.json()

        if (!json || !json.message) {

            throw new Error('No se pudo obtener la imagen')
        }

        const img = json.message

        const text = `🍑 ${usernameSender}, disfruta tu ración de... arte digital 🙈`

        // Enviar imagen con botón.

        await conn.sendMessage(
            m.chat,
            {
                image: { url: img },

                caption: text,

                buttons: [
                    {
                        buttonId: `${p}culo`,

                        buttonText: {
                            displayText: '😏 Siguiente'
                        },

                        type: 1
                    }
                ],

                headerType: 4,

                mentions: [m.sender]
            },
            { quoted: m }
        )

        // Reacción al mensaje.

        await m.react('🍑')

    } catch (e) {

        console.error(e)

        await m.reply(
            '❌ Error al obtener la imagen, revisa tu conexión o la API.'
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['culo']
handler.tags = ['nsfw']
handler.command = ['culo']

handler.group = true

export default handler
