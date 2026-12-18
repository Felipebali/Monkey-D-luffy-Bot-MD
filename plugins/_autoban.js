/**
 * FAKE KICK TEST V3.0
 * Prueba de relayMessage
 * Comando: .testkick
 * Solo owners.
 */

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return
    if (!isOwner && !isROwner) return

    try {

        const metadata =
            await conn.groupMetadata(m.chat)

        if (metadata.subject !== 'TEST FAKE KICK') {
            return m.reply(
                '⚠️ Usá el grupo TEST FAKE KICK.'
            )
        }

        let baileys

        try {
            baileys = await import('@whiskeysockets/baileys')
        } catch {
            baileys = await import('baileys')
        }

        const { proto } = baileys

        const original = {
            conversation: 'Prueba de aviso mediante relayMessage',
            messageStubType: 28
        }

        const bytes =
            proto.Message.encode(original).finish()

        const mensaje =
            proto.Message.decode(bytes)

        // No transmitir campos de expulsión.

        if (Object.hasOwn(mensaje, 'messageStubType')) {
            throw new Error(
                'Campo inesperado. Envío cancelado.'
            )
        }

        console.log('[FAKE KICK V3]', {
            eventoOriginal: 28,
            eventoConservado: false,
            bytes: bytes.length,
            metodo: 'relayMessage'
        })

        const resultado = await conn.relayMessage(
            m.chat,
            mensaje,
            {}
        )

        console.log('[FAKE KICK V3] Enviado:', resultado)

    } catch (error) {

        console.error(
            '[FAKE KICK V3] ERROR:',
            error?.message || error
        )
    }
}

handler.command = ['testkick']
handler.group = true

export default handler
