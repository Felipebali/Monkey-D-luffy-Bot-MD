// 📂 plugins/_links.js
// 🔗 WHATSAPP-BOT — LINKS V1.3
// Node.js 24 · Baileys ESM

import {
    generateWAMessageFromContent,
    proto
} from '@whiskeysockets/baileys'

const GRUPOS = [
    '120363411879032168@g.us',
    '120363431552029002@g.us',
    '120363414746978056@g.us',
    '120363433317962849@g.us',
    '120363415687056340@g.us',
    '120363415105402232@g.us'
]

const ENLACE =
    'https://chat.whatsapp.com/LIIDtqnNHUWBAHWsByfgI4'

const CONFIG = {
    intervalo: 3000,
    pausa429: 15 * 60 * 1000,
    cooldown: 5 * 60 * 1000
}

const KEY = Symbol.for('whatsapp-bot.links.v12')

const memoria = globalThis[KEY] || (globalThis[KEY] = {
    ejecutando: false,
    ultimoEnvio: 0,
    pausaHasta: 0
})

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🛡️ CONTROL DE ERRORES
// ============================================================

function es429(error) {
    return [
        error?.message,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode
    ].some(value =>
        /\b429\b|rate[-_ ]?overlimit|rate limit|too many requests/i
            .test(String(value || ''))
    )
}

// ============================================================
// 🔗 CREAR INVITACIÓN
// ============================================================

function crearMensaje(conn, chat) {

    return generateWAMessageFromContent(
        chat,
        {
            viewOnceMessage: {
                message: {
                    interactiveMessage:
                        proto.Message.InteractiveMessage.create({

                            body: {
                                text: '✨ *¡Sumate a nuestro grupo!*\n\n' + ENLACE
                            },

                            nativeFlowMessage: {
                                buttons: [
                                    {
                                        name: 'cta_url',

                                        buttonParamsJson: JSON.stringify({
                                            display_text: 'Unirme al grupo',
                                            url: ENLACE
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
}

// ============================================================
// 🚀 COMANDO PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {

    if (!conn || !m.isGroup) return

    if (!isOwner && !isROwner && !m.fromMe) return

    if (memoria.ejecutando) return

    if (Date.now() < memoria.pausaHasta) return

    if (
        Date.now() - memoria.ultimoEnvio <
        CONFIG.cooldown
    ) return

    memoria.ejecutando = true
    memoria.ultimoEnvio = Date.now()

    let enviados = 0
    let fallidos = 0

    try {

        const grupos = [...new Set(GRUPOS)]

        for (let i = 0; i < grupos.length; i++) {

            if (Date.now() < memoria.pausaHasta) break

            const chat = grupos[i]

            try {

                const mensaje = crearMensaje(conn, chat)

                await conn.relayMessage(
                    chat,
                    mensaje.message,
                    {
                        messageId: mensaje.key.id
                    }
                )

                enviados++

            } catch (error) {

                fallidos++

                if (es429(error)) {

                    memoria.pausaHasta =
                        Date.now() + CONFIG.pausa429

                    console.error(
                        '[LINKS] Error 429. Envíos detenidos.'
                    )

                    break
                }

                console.error(
                    '[LINKS] Error en grupo:',
                    chat,
                    error?.message || error
                )
            }

            if (i + 1 < grupos.length) {
                await sleep(CONFIG.intervalo)
            }
        }

    } catch (error) {

        if (es429(error)) {
            memoria.pausaHasta =
                Date.now() + CONFIG.pausa429
        }

        console.error(
            '[LINKS] Error general:',
            error?.message || error
        )

    } finally {

        memoria.ejecutando = false

        console.log(
            `[LINKS] Enviados: ${enviados}/${GRUPOS.length} | Fallidos: ${fallidos}`
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['links']
handler.tags = ['owner']

handler.customPrefix = /^links$/i
handler.command = new RegExp()

handler.group = true

export default handler
