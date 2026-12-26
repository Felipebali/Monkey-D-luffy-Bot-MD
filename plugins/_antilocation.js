// 📂 plugins/antilocation.js
// 📍 ANTILOCATION V2.0 — DEFAULT ACTIVE
// WHATSAPP-BOT | Node.js 24 | ESM

function getChatData(chatId) {
  global.db.data.chats = global.db.data.chats || {}

  const chats = global.db.data.chats

  chats[chatId] = chats[chatId] || {}

  return chats[chatId]
}

// ============================================================
// 🟢 ACTIVADO POR DEFECTO
// ============================================================

function isEnabled(chatId) {
  return global.db?.data?.chats?.[chatId]?.antilocation !== false
}

// ============================================================
// 🔎 DETECTAR UBICACIONES
// ============================================================

function containsLocation(message, depth = 0) {
  if (
    !message ||
    typeof message !== 'object' ||
    depth > 10 ||
    Buffer.isBuffer(message) ||
    ArrayBuffer.isView(message)
  ) return false

  for (const [key, value] of Object.entries(message)) {
    const type = key.toLowerCase()

    // No detectar ubicaciones de mensajes citados.
    if (
      type === 'contextinfo' ||
      type === 'quotedmessage'
    ) continue

    if (
      type === 'locationmessage' ||
      type === 'livelocationmessage'
    ) return true

    if (
      value &&
      typeof value === 'object' &&
      containsLocation(value, depth + 1)
    ) return true
  }

  return false
}

function isLocationMessage(m) {
  const type = String(m.mtype || '').toLowerCase()

  return (
    [
      'location',
      'livelocation',
      'locationmessage',
      'livelocationmessage'
    ].includes(type) ||
    containsLocation(m.message) ||
    containsLocation(m.msg)
  )
}

// ============================================================
// ⚙️ ACTIVAR / DESACTIVAR
// ============================================================

const handler = async (m, { conn }) => {
  if (!m.isGroup) return

  if (!global.db?.data) {
    return m.reply('⚠️ Base de datos no disponible.')
  }

  const chat = getChatData(m.chat)

  chat.antilocation = !isEnabled(m.chat)

  return conn.sendMessage(m.chat, {
    text: chat.antilocation
      ? '🟢 *ANTILOCATION ACTIVADO*\n\n📍 No se permiten ubicaciones en el grupo.'
      : '🔴 *ANTILOCATION DESACTIVADO*\n\n📍 Las ubicaciones están permitidas.'
  })
}

// ============================================================
// 🗑️ MODERACIÓN AUTOMÁTICA
// ============================================================

handler.all = async function (m) {
  try {
    if (!m?.isGroup || !m.chat) return
    if (m.fromMe || m.key?.fromMe) return
    if (!global.db?.data) return
    if (!isEnabled(m.chat)) return
    if (!isLocationMessage(m)) return

    const sender =
      m.key?.participant ||
      m.sender ||
      m.participant

    if (!sender || !m.key?.id) return

    const number = sender
      .split('@')[0]
      .split(':')[0]

    let deleted = false

    try {
      await this.sendMessage(m.chat, {
        delete: {
          remoteJid: m.chat,
          id: m.key.id,
          participant: m.key.participant || sender,
          fromMe: false
        }
      })

      deleted = true

    } catch (error) {
      console.error(
        '[ANTILOCATION] Error al borrar:',
        error?.message
      )
    }

    await this.sendMessage(m.chat, {
      text: deleted
        ? `📍 *ANTILOCATION*\n\n@${number}, no se permiten ubicaciones en este grupo.\n\n🗑️ Eliminación solicitada.`
        : `📍 *ANTILOCATION*\n\n@${number}, no se permiten ubicaciones en este grupo.\n\n⚠️ No pude eliminar el mensaje.`,
      mentions: [sender]
    })

  } catch (error) {
    console.error(
      '[ANTILOCATION]',
      error?.message || error
    )
  }
}

// ============================================================
// 📌 CONFIGURACIÓN
// ============================================================

handler.help = ['antilocation']
handler.tags = ['grupo']
handler.command = ['antilocation']
handler.group = true
handler.admin = true

export default handler
