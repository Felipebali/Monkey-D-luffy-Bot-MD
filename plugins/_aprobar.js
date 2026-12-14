// 📂 plugins/aprobar.js
// 🤖 WHATSAPP-BOT — V2.0 SMART NOTIFICATION EDITION
// ⚡ Node.js 24 — Baileys ESM

const CONFIG = {
  intervalo: 5 * 60 * 1000,
  antispam: 60 * 1000,
  pausa429: 15 * 60 * 1000,
  intervaloAPI: 4000,
  maxCache: 1000
}

const KEY = Symbol.for('whatsapp-bot.aprobar.v20')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    grupos: new Map(),
    pausa: 0,
    ultimaAPI: 0,
    cola: Promise.resolve()
  }
}

const memoria = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🗃️ BASE DE DATOS
// ============================================================

function getChatData(chat) {
  if (!global.db?.data) {
    throw new Error('Base de datos no disponible')
  }

  global.db.data.chats =
    global.db.data.chats || {}

  global.db.data.chats[chat] =
    global.db.data.chats[chat] || {}

  return global.db.data.chats[chat]
}

// ============================================================
// 🆔 IDENTIDADES
// ============================================================

function normalizar(value) {
  let jid = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') +
      '@s.whatsapp.net'
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function identidades(...values) {
  return [...new Set(
    values.flat(Infinity)
      .map(normalizar)
      .filter(Boolean)
  )]
}

function obtenerOwners() {
  const owners = Array.isArray(global.owner)
    ? global.owner
    : global.owner
      ? [global.owner]
      : []

  return identidades(
    owners.map(owner => {
      const value = Array.isArray(owner)
        ? owner[0]
        : owner

      if (value && typeof value === 'object') {
        return [
          value.id,
          value.jid,
          value.number,
          value.phoneNumber,
          value.lid
            ? String(value.lid).includes('@')
              ? value.lid
              : `${value.lid}@lid`
            : ''
        ]
      }

      return value
    })
  )
}

function obtenerMenciones(participants = []) {
  const owners = obtenerOwners()

  return identidades(
    participants.filter(p => {
      const refs = identidades(
        p.id,
        p.jid,
        p.phoneNumber,
        p.pn,
        p.lid
          ? String(p.lid).includes('@')
            ? p.lid
            : `${p.lid}@lid`
          : ''
      )

      return refs.some(jid =>
        owners.includes(jid)
      )
    }).map(p => p.id || p.jid)
  )
}

// ============================================================
// 🧠 MEMORIA POR GRUPO
// ============================================================

function estadoGrupo(chat) {
  if (!memoria.grupos.has(chat)) {
    if (memoria.grupos.size >= CONFIG.maxCache) {
      for (const [key, value] of memoria.grupos) {
        if (!value.ocupado) {
          memoria.grupos.delete(key)
          break
        }
      }
    }

    memoria.grupos.set(chat, {
      ultimaConsulta: 0,
      ultimoAviso: 0,
      firma: '',
      ocupado: false
    })
  }

  return memoria.grupos.get(chat)
}

// ============================================================
// 🛡️ PROTECCIÓN 429
// ============================================================

function es429(error) {
  return [
    error,
    error?.message,
    error?.status,
    error?.statusCode,
    error?.output?.statusCode,
    error?.data
  ].some(value =>
    /429|rate[-_ ]?overlimit|rate limit|too many requests/i
      .test(String(value || ''))
  )
}

function pausado() {
  return Date.now() < memoria.pausa
}

function activarPausa() {
  memoria.pausa = Math.max(
    memoria.pausa,
    Date.now() + CONFIG.pausa429
  )
}

// ============================================================
// 🌐 COLA DE CONSULTAS
// ============================================================

function consultarAPI(fn) {
  const ejecutar = async () => {
    if (pausado()) {
      throw new Error('PAUSA_429')
    }

    await sleep(Math.max(
      0,
      memoria.ultimaAPI +
        CONFIG.intervaloAPI -
        Date.now()
    ))

    if (pausado()) {
      throw new Error('PAUSA_429')
    }

    try {
      return await fn()
    } catch (error) {
      if (es429(error)) activarPausa()

      throw error
    } finally {
      memoria.ultimaAPI = Date.now()
    }
  }

  const tarea = memoria.cola.then(
    ejecutar,
    ejecutar
  )

  memoria.cola = tarea.catch(() => {})

  return tarea
}

// ============================================================
// 💬 ENVÍO DE MENSAJES
// ============================================================

async function enviar(
  conn,
  chat,
  text,
  mentions = []
) {
  if (!chat?.endsWith('@g.us')) return false

  try {
    await conn.sendMessage(chat, {
      text,
      mentions: identidades(mentions)
    })

    return true
  } catch (error) {
    if (es429(error)) activarPausa()

    return false
  }
}

// ============================================================
// 📋 CONSULTAR SOLICITUDES
// ============================================================

async function revisarSolicitudes(
  conn,
  chat,
  opciones = {}
) {
  const {
    manual = false,
    participants = []
  } = opciones

  if (!chat?.endsWith('@g.us')) return

  if (pausado()) {
    if (manual) {
      const minutos = Math.ceil(
        (memoria.pausa - Date.now()) / 60000
      )

      await enviar(
        conn,
        chat,
        `⚠️ WhatsApp limitó temporalmente las consultas.\n\n⏳ Intentá nuevamente en ${minutos} minutos.`
      )
    }

    return
  }

  const estado = estadoGrupo(chat)

  if (estado.ocupado) {
    if (manual) {
      await enviar(
        conn,
        chat,
        '⏳ Ya hay una consulta en curso.'
      )
    }

    return
  }

  const ahora = Date.now()

  if (
    !manual &&
    ahora - estado.ultimaConsulta <
      CONFIG.intervalo
  ) {
    return
  }

  estado.ocupado = true
  estado.ultimaConsulta = ahora

  try {
    if (
      typeof conn.groupRequestParticipantsList
        !== 'function'
    ) {
      throw new Error(
        'Método de solicitudes no disponible'
      )
    }

    const requests = await consultarAPI(
      () => conn.groupRequestParticipantsList(chat)
    )

    if (!Array.isArray(requests)) {
      throw new Error(
        'Respuesta de solicitudes inválida'
      )
    }

    // No enviar avisos si se desactivó
    // el sistema durante la consulta.

    if (
      !manual &&
      !global.db?.data?.chats?.[chat]?.aprobar
    ) {
      return
    }

    const usuarios = identidades(
      requests.map(request =>
        request.jid ||
        request.participant ||
        request.id
      )
    )

    const cantidad = requests.length

    if (!cantidad) {
      estado.firma = ''

      if (manual) {
        await enviar(
          conn,
          chat,
          '🤖 *SOLICITUDES DE INGRESO*\n\n' +
          '✅ No hay solicitudes pendientes.'
        )
      }

      return
    }

    const firma =
      cantidad + ':' +
      usuarios.slice().sort().join('|')

    if (!manual) {
      if (firma === estado.firma) return

      if (
        Date.now() - estado.ultimoAviso <
          CONFIG.antispam
      ) {
        return
      }
    }

    let miembros = participants

    if (!miembros.length && !pausado()) {
      try {
        const metadata = await consultarAPI(
          () => conn.groupMetadata(chat)
        )

        miembros = metadata?.participants || []
      } catch (error) {
        if (es429(error)) activarPausa()
      }
    }

    if (
      !manual &&
      !global.db?.data?.chats?.[chat]?.aprobar
    ) {
      return
    }

    if (pausado()) return

    const menciones =
      obtenerMenciones(miembros)

    const propietarios = menciones.length
      ? menciones.map(jid =>
          '@' + jid.split('@')[0]
        ).join(' ')
      : 'Administradores del grupo'

    const texto =
`╭━━━〔 🔔 *SOLICITUDES* 〕━━━╮
┃
┃ 👥 *Solicitudes pendientes:* ${cantidad}
┃
┃ 👑 *Atención:*
┃ ${propietarios}
┃
┃ 📩 Hay usuarios esperando
┃ autorización para ingresar.
┃
┃ 📋 Revisá las solicitudes desde
┃ la información del grupo.
┃
┃ 🛡️ Ningún usuario fue aprobado
┃ automáticamente.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

🤖 *WHATSAPP-BOT*`

    const enviado = await enviar(
      conn,
      chat,
      texto,
      menciones
    )

    if (enviado) {
      estado.firma = firma
      estado.ultimoAviso = Date.now()
    }

  } catch (error) {
    if (es429(error)) activarPausa()

    if (manual) {
      await enviar(
        conn,
        chat,
        pausado()
          ? '⚠️ WhatsApp limitó temporalmente las consultas.'
          : '❌ No pude consultar las solicitudes. Verificá que el bot sea administrador.'
      )
    }
  } finally {
    estado.ocupado = false
  }
}

// ============================================================
// ⚙️ COMANDOS PRINCIPALES
// ============================================================

const handler = async (
  m,
  {
    conn,
    command,
    isAdmin,
    isOwner,
    isROwner,
    isBotAdmin,
    participants = []
  }
) => {
  if (!m.isGroup) return

  const owner =
    isOwner ||
    isROwner ||
    identidades(
      m.sender,
      m.senderAlt,
      m.senderPn
    ).some(jid =>
      obtenerOwners().includes(jid)
    )

  if (!isAdmin && !owner) {
    return m.reply(
      '⛔ Solo administradores y owners pueden utilizar este comando.'
    )
  }

  const chat = getChatData(m.chat)

  command = String(command).toLowerCase()

  // ----------------------------------------------------------
  // ❌ DESACTIVAR NOTIFICACIONES
  // ----------------------------------------------------------

  if (command === 'desaprobar') {
    chat.aprobar = false

    return enviar(
      conn,
      m.chat,
      '🤖 *NOTIFICACIONES DESACTIVADAS* ❌\n\n' +
      '🔕 El bot dejará de avisar sobre solicitudes pendientes.\n\n' +
      '🔐 La configuración de ingreso del grupo no fue modificada.'
    )
  }

  if (isBotAdmin === false) {
    return m.reply(
      '⚠️ Necesito ser administrador para consultar las solicitudes.'
    )
  }

  // ----------------------------------------------------------
  // 📋 CONSULTA MANUAL
  // ----------------------------------------------------------

  if (command === 'solicitudes') {
    return revisarSolicitudes(
      conn,
      m.chat,
      {
        manual: true,
        participants
      }
    )
  }

  // ----------------------------------------------------------
  // 🔔 ACTIVAR NOTIFICACIONES
  // ----------------------------------------------------------

  chat.aprobar = true

  const estado = estadoGrupo(m.chat)

  estado.firma = ''
  estado.ultimaConsulta = 0
  estado.ultimoAviso = 0

  await enviar(
    conn,
    m.chat,
    '🤖 *NOTIFICACIONES ACTIVADAS* ✅\n\n' +
    '🔔 Te avisaré cuando existan solicitudes pendientes.\n' +
    '👑 Los owners serán mencionados cuando pueda identificarlos.\n' +
    '🛡️ Ningún usuario será aprobado automáticamente.\n\n' +
    '📋 Consultar: *.solicitudes*\n' +
    '🔕 Desactivar: *.desaprobar*'
  )

  await revisarSolicitudes(
    conn,
    m.chat,
    {
      manual: true,
      participants
    }
  )
}

// ============================================================
// 🔍 DETECCIÓN AUTOMÁTICA
// ============================================================

handler.all = async function (m) {
  if (!m?.isGroup || !m?.chat) return

  if (!m.chat.endsWith('@g.us')) return

  const chat =
    global.db?.data?.chats?.[m.chat]

  if (!chat?.aprobar) return

  if (pausado()) return

  const estado = estadoGrupo(m.chat)

  if (estado.ocupado) return

  if (
    Date.now() - estado.ultimaConsulta <
      CONFIG.intervalo
  ) {
    return
  }

  revisarSolicitudes(
    this,
    m.chat
  ).catch(() => {})
}

// ============================================================
// 📌 CONFIGURACIÓN
// ============================================================

handler.help = [
  'aprobar',
  'desaprobar',
  'solicitudes'
]

handler.tags = ['group']

handler.command =
  /^(aprobar|desaprobar|solicitudes)$/i

handler.group = true

export default handler
