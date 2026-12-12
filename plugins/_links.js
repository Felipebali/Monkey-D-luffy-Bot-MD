// 📂 plugins/_links.js
// 🔗 WHATSAPP-BOT — LINKS V1
// Node.js 24 · Baileys ESM

import {
    generateWAMessageFromContent,
    proto
} from '@whiskeysockets/baileys'

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {

    if (!conn || !m.isGroup) return

    if (!isOwner && !isROwner && !m.fromMe) {
        return
    }

    try {

        const enlace =
            'https://chat.whatsapp.com/GC6SXjWzT7018ytcQTbVTC?s=cl&p=a&iam=2'

        const mensaje = generateWAMessageFromContent(
            m.chat,
            {
                viewOnceMessage: {
                    message: {
                        interactiveMessage:
                            proto.Message.InteractiveMessage.create({

                                body: {
                                    text: '✨ ¡Formá parte de nuestra comunidad!'
                                },

                                nativeFlowMessage: {
                                    buttons: [
                                        {
                                            name: 'cta_url',
                                            buttonParamsJson:
                                                JSON.stringify({
                                                    display_text: 'Unirme a la comunidad',
                                                    url: enlace
                                                })
                                        }
                                    ]
                                }
                            })
                    }
                }
            },
            {
                userJid: conn.user.id
            }
        )

        await conn.relayMessage(
            m.chat,
            mensaje.message,
            {
                messageId: mensaje.key.id
            }
        )

    } catch (error) {

        console.error(
            '[LINKS]',
            error.message
        )

        await conn.sendMessage(m.chat, {
            text: '⚠️ No pude enviar la invitación.'
        })
    }
}

handler.help = ['links']
handler.tags = ['owner']
handler.command = /^links$/i

handler.group = true

export default handler
