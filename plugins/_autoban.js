/**
 * FAKE KICK TEST V3.1
 * Prueba de relayMessage
 * Comando: .testkick
 * Cualquier grupo.
 * Solo owners.
 * Sin expulsiones.
 */

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return
    if (!isOwner && !isROwner) return

    try {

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

        if (Object.hasOwn(mensaje, 'messageStubType')) {
            throw new Error(
                'Campo inesperado. Envío cancelado.'
            )
        }

        console.log('[FAKE KICK V3.1]', {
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

        console.log(
            '[FAKE KICK V3.1] Enviado:',
            resultado
        )

    } catch (error) {

        console.error(
            '[FAKE KICK V3.1] ERROR:',
            error?.message || error
        )
    }
}

handler.command = ['testkick']
handler.group = true

export default handler
