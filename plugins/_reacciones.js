// 📂 plugins/owner-reacciones.js
// 🤖 WHATSAPP-BOT — OWNER REACTIONS V1.2
// 👑 PERSONAL EDITION — Node.js 24 — PN/LID

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  activo: true,

  intervalo: 1500,

  // 👑 OWNER 1 — EMOJIS MASCULINOS

  masculino: [
    '👑', '🔥', '😎', '🗿',
    '⚡', '🐺', '🦁', '🐉',
    '🐲', '💪', '😈', '☠️',
    '💀', '⚔️', '🛡️', '🖤',
    '🏴‍☠️', '💎', '🚀', '🏆',
    '🥇', '🦅', '🐍', '🐅',
    '🤝', '🫡', '😏', '😼',
    '👊', '🤙', '🦾', '🎮',
    '🎧', '🏍️', '🏎️', '💯',
    '🕶️', '🌑', '🔱', '🐼',
    '🦂', '🥷', '🦇', '🌪️',
    '💥', '🧊', '😮‍💨', '🫂'
  ],

  // 🩷 OWNER 2 — EMOJIS FEMENINOS

  femenino: [
    '🩷', '❤️', '💗', '💖',
    '💘', '💕', '💞', '💓',
    '💝', '💟', '🤍', '💜',
    '🩵', '🫶', '🥰', '😍',
    '😘', '😻', '🤭', '🥹',
    '🧸', '🎀', '🌸', '🌷',
    '🌹', '🌺', '🌻', '💐',
    '🪷', '🦋', '✨', '🌙',
    '⭐', '💫', '🌈', '👸',
    '👑', '💅', '💋', '🦄',
    '🐱', '🐰', '🐻', '🐼',
    '🍓', '🍒', '🍭', '🧁',
    '🍬', '🎂', '🪄', '🪽',
    '🫧', '🌼', '🪻', '🤗',
    '😚', '😽', '🫂', '💌',
    '🪞', '💎', '🌟', '🩰',
    '🛍️', '💄', '🧚‍♀️', '🌷',
    '🐣', '🐥', '🦢', '🐈',
    '🧿', '🍑', '🎐', '🪭'
  ],

  // ✨ OWNER 3 EN ADELANTE

  neutral: [
    '✨', '🔥', '👑', '💎',
    '😎', '🫶', '🐼', '🧸',
    '⚡', '🤝', '💯', '🎉',
    '⭐', '🌟', '🫡', '😼',
    '💜', '🤍', '🖤', '❤️',
    '🎮', '🎧', '🦋', '🌙',
    '🤭', '🫂', '🥳', '🙌'
  ]
}

// ============================================================
// 💾 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
  'whatsapp-bot.owner-reacciones.v12'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    ultima: new Map(),
    emojis: new Map(),
    mensajes: new Map(),
    activos: new Set()
  }
}

const mem = globalThis[KEY]

// ============================================================
// 🆔 NORMALIZACIÓN PN/LID
// ============================================================

function normalizar(value, domain = 's.whatsapp.net') {
  let jid = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') + '@' + domain
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function identidades(...values) {
  return [...new Set(
    values
      .flat(Infinity)
      .map(value => normalizar(value))
      .filter(Boolean)
  )]
}

// ============================================================
// 👑 OBTENER OWNERS Y SUS POSICIONES
// ============================================================

function obtenerOwners() {
  const owners = Array.isArray(global.owner)
    ? global.owner
    : global.owner
      ? [global.owner]
      : []

  return owners.map((owner, index) => {
    const value = Array.isArray(owner)
      ? owner[0]
      : owner

    let refs = []

    if (value && typeof value === 'object') {
      refs = identidades(
        value.id,
        value.jid,
        value.number,
        value.numero,
        value.phoneNumber,
        value.pn,
        normalizar(value.lid, 'lid')
      )
    } else {
      refs = identidades(value)
    }

    return {
      posicion: index + 1,
      refs
    }
  }).filter(owner => owner.refs.length)
}

// ============================================================
// 🔍 RESOLVER IDENTIDADES PN/LID
// ============================================================

async function resolver(conn, refs) {
  const encontrados = [...refs]

  const mapping = conn.signalRepository?.lidMapping

  if (!mapping) {
    return identidades(encontrados)
  }

  for (const jid of refs) {
    let timer

    try {
      const esLid = jid.endsWith('@lid')

      const domain = esLid
        ? 's.whatsapp.net'
        : 'lid'

      const method = esLid
        ? mapping.getPNForLID
        : mapping.getLIDForPN

      if (typeof method !== 'function') continue

      const result = await Promise.race([
        Promise.resolve(
          method.call(mapping, jid)
        ),

        new Promise(resolve => {
          timer = setTimeout(
            () => resolve(null),
            1500
          )
        })
      ])

      const convertido = normalizar(
        result,
        domain
      )

      if (
        convertido &&
        convertido.endsWith('@' + domain)
      ) {
        encontrados.push(convertido)
      }

    } catch {
      // Funcionamiento silencioso.
    } finally {
      clearTimeout(timer)
    }
  }

  return identidades(encontrados)
}

// ============================================================
// 👤 IDENTIFICAR QUÉ OWNER ES
// ============================================================

async function identificarOwner(conn, autor) {
  const owners = obtenerOwners()

  if (!owners.length) return null

  const directo = owners.filter(owner =>
    owner.refs.some(jid => autor.includes(jid))
  )

  if (directo.length === 1) {
    return directo[0]
  }

  if (directo.length > 1) return null

  const resueltos = await resolver(
    conn,
    autor
  )

  const encontrados = owners.filter(owner =>
    owner.refs.some(jid =>
      resueltos.includes(jid)
    )
  )

  if (encontrados.length === 1) {
    return encontrados[0]
  }

  if (encontrados.length > 1) return null

  const coincidencias = []

  for (const owner of owners) {
    const refs = await resolver(
      conn,
      owner.refs
    )

    if (refs.some(jid =>
      resueltos.includes(jid)
    )) {
      coincidencias.push(owner)
    }
  }

  return coincidencias.length === 1
    ? coincidencias[0]
    : null
}

// ============================================================
// 🎨 SELECCIONAR CATEGORÍA DE EMOJIS
// ============================================================

function obtenerEmojis(posicion) {
  if (posicion === 1) {
    return CONFIG.masculino
  }

  if (posicion === 2) {
    return CONFIG.femenino
  }

  return CONFIG.neutral
}

// ============================================================
// 🎲 EMOJI ALEATORIO SIN REPETIR
// ============================================================

function elegirEmoji(key, posicion) {
  const anterior = mem.emojis.get(key)

  const emojis = [
    ...new Set(obtenerEmojis(posicion))
  ]

  const disponibles = emojis.filter(
    emoji => emoji !== anterior
  )

  const lista = disponibles.length
    ? disponibles
    : emojis

  if (!lista.length) return ''

  return lista[randomInt(lista.length)]
}

// ============================================================
// 🧹 LIMPIEZA DE MEMORIA
// ============================================================

function limpiar() {
  const ahora = Date.now()

  for (const [key, time] of mem.mensajes) {
    if (ahora - time > 300000) {
      mem.mensajes.delete(key)
    }
  }

  for (const [key, time] of mem.ultima) {
    if (ahora - time > 3600000) {
      mem.ultima.delete(key)
      mem.emojis.delete(key)
    }
  }
}

// ============================================================
// ❤️ REACCIONES AUTOMÁTICAS
// ============================================================

const handler = async () => {}

handler.all = async function (m) {
  const conn = this

  if (!CONFIG.activo || !conn || !m) return

  if (!m.isGroup) return

  if (!m.chat?.endsWith('@g.us')) return

  if (m.fromMe || m.key?.fromMe) return

  if (m.messageStubType) return

  if (!m.key?.id) return

  // Ignorar mensajes del sistema y reacciones.

  if (
    m.mtype === 'reactionMessage' ||
    m.message?.reactionMessage ||
    m.mtype === 'protocolMessage' ||
    m.message?.protocolMessage
  ) return

  const autor = identidades(
    m.sender,
    m.senderPn,
    normalizar(m.senderLid, 'lid'),
    m.senderAlt,
    m.key?.participant,
    m.key?.participantAlt
  )

  if (!autor.length) return

  try {
    // Identificar al owner automáticamente.

    const owner = await identificarOwner(
      conn,
      autor
    )

    if (!owner) return

    limpiar()

    const posicion = owner.posicion

    const mensajeID =
      m.chat + ':' + m.key.id

    // Intervalo independiente para cada owner.

    const key =
      m.chat + ':owner:' + posicion

    if (mem.mensajes.has(mensajeID)) return

    if (mem.activos.has(key)) return

    const ultima = mem.ultima.get(key) || 0

    if (
      Date.now() - ultima < CONFIG.intervalo
    ) return

    mem.activos.add(key)

    try {
      const emoji = elegirEmoji(
        key,
        posicion
      )

      if (!emoji) return

      mem.mensajes.set(
        mensajeID,
        Date.now()
      )

      mem.ultima.set(
        key,
        Date.now()
      )

      await conn.sendMessage(m.chat, {
        react: {
          text: emoji,
          key: m.key
        }
      })

      mem.emojis.set(key, emoji)

    } finally {
      mem.activos.delete(key)
    }

  } catch {
    // Sin mensajes privados.
    // Sin avisos en grupos.
    // Sin registros innecesarios en consola.
  }
}

export default handler
