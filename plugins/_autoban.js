/**
 * FAKE KICK TEST V2.0
 * Diagnóstico WebMessageInfo
 * Comando: .testkick
 * Solo owners.
 * Prueba local sin expulsiones.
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
            throw new Error(
                'Evento de expulsión no disponible.'
            )
        }

        // Datos de prueba exclusivamente locales.

        const evento = {
            key: {
                remoteJid: '0@g.us',
                fromMe: true,
                id: 'FAKE-KICK-TEST'
            },

            messageTimestamp: Math.floor(Date.now() / 1000),

            messageStubType: tipo,

            messageStubParameters: [
                '0@s.whatsapp.net'
            ]
        }

        const codificado =
            proto.WebMessageInfo.encode(evento).finish()

        const resultado =
            proto.WebMessageInfo.decode(codificado)

        const conservado =
            Object.hasOwn(resultado, 'messageStubType') &&
            resultado.messageStubType === tipo

        const parametros =
            resultado.messageStubParameters || []

        console.log('[FAKE KICK V2 TEST]', {
            eventoDisponible: true,
            tipoOriginal: tipo,
            tipoDecodificado: resultado.messageStubType,
            eventoConservado: conservado,
            parametrosConservados: parametros.length > 0,
            bytes: codificado.length,
            transmision: false,
            expulsion: false
        })

        await conn.sendMessage(m.chat, {
            text: [
                '🧪 *FAKE KICK TEST V2.0*',
                '',
                'Evento: ' + tipo,
                'Codificado: ✅',
                'Evento conservado: ' +
                    (conservado ? '✅' : '❌'),
                'Parámetros conservados: ' +
                    (parametros.length ? '✅' : '❌'),
                'Bytes: ' + codificado.length,
                '',
                '🛡️ Prueba local completada.'
            ].join('\n')
        })

    } catch (error) {

        console.error(
            '[FAKE KICK V2 TEST]',
            error?.message || error
        )

        await m.reply(
            '❌ Error: ' + error.message
        )
    }
}

handler.command = ['testkick']
handler.group = true

export default handler
