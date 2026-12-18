/**
 * FAKE KICK — PRUEBA DE PROTOCOLO
 * Comando: .testkick
 * Solo owners.
 * Sin expulsiones ni alteraciones del grupo.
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

        const tipo =
            proto.WebMessageInfo?.StubType
                ?.GROUP_PARTICIPANT_REMOVE ??
            baileys.WAMessageStubType
                ?.GROUP_PARTICIPANT_REMOVE

        if (typeof tipo !== 'number') {
            throw new Error('Evento no disponible')
        }

        // Prueba local, sin transmitir datos.

        const mensaje = {
            conversation: 'Prueba',
            messageStubType: tipo
        }

        const codificado =
            proto.Message.encode(mensaje).finish()

        const resultado =
            proto.Message.decode(codificado)

        const conservado = Object.hasOwn(
            resultado,
            'messageStubType'
        )

        console.log('[FAKE KICK TEST]', {
            eventoDisponible: true,
            tipoEvento: tipo,
            eventoConservado: conservado
        })

        await conn.sendMessage(m.chat, {
            text:
                '🧪 *PRUEBA FAKE KICK*\n\n' +
                'Evento disponible: ✅\n' +
                'Código: ' + tipo + '\n' +
                'Conservado en mensaje: ' +
                (conservado ? '✅' : '❌') +
                '\n\nNingún usuario fue expulsado.'
        })

    } catch (error) {

        console.error('[FAKE KICK TEST]', error)

        await m.reply(
            '❌ Error: ' + error.message
        )
    }
}

handler.command = ['testkick']
handler.group = true

export default handler
