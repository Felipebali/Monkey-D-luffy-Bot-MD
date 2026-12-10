// 📂 plugins/owner-reacciones.js
// 🤖 WHATSAPP-BOT — OWNER REACTIONS V1.3
// 🛡️ ANTI-CONFLICT EDITION
// Node.js 24 — GLOBAL OWNER — PN/LID

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  activo: true,

  intervalo: 1500,

  ignorarComandos: true,

  prefijos: [
    '.', '#', '!', '/', '$',
    '%', '&', '*', '+', '-',
    '?', '~', '=', '>', '<',
    ':', ';'
  ],

  // Protección adicional para comandos de expulsión.

  comandosProtegidos: [
    'k',
    'kick',
    'echar',
    'hechar',
    'sacar'
  ],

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

function identidadValida(refs) {
  return (
    refs.length > 0 &&
    refs.filter(jid =>
      jid.endsWith('@lid')
    ).length <= 1 &&
    refs.filter(jid =>
      jid.endsWith('@s.whatsapp.net')
    ).length <= 1
  )
}

// ============================================================
// 📝 OBTENER TEXTO DEL MENSAJE
// ============================================================

function obtenerTexto(m) {
  const posibles = [
    m.text,
    m.body,
    m.msg?.text,
    m.msg?.caption,
    m.message?.conversation,
    m.message?.extendedTextMessage?.text,
    m.message?.imageMessage?.caption,
    m.message?.videoMessage?.caption,
    m.message?.documentMessage?.caption,
    m.message?.buttonsResponseMessage?.selectedButtonId,
    m.message?.listResponseMessage?.singleSelectReply?.selectedRowId,
    m.message?.templateButtonReplyMessage?.selectedId
  ]

  for (const value of posibles) {
    if (
      typeof value === 'string' &&
      value.trim()
    ) {
      return value.trim()
    }
  }

  return ''
}

// ============================================================
// 🛡️ COMPROBAR REGEX SIN ALTERAR EL PLUGIN
// ============================================================

function probarRegex(regex, texto) {
  try {
    const flags = regex.flags.replace(/[gy]/g, '')

    const copia = new RegExp(
      regex.source,
      flags
    )

    return copia.test(texto)

  } catch {
    return false
  }
}

// ============================================================
// 🔍 DETECTAR COMANDOS REGISTRADOS
// ============================================================

function coincideComando(registro, comando) {
  if (!registro || !comando) return false

  if (registro instanceof RegExp) {
    return probarRegex(registro, comando)
  }

  if (Array.isArray(registro)) {
    return registro.some(item =>
      coincideComando(item, comando)
    )
  }

  if (typeof registro === 'string') {
    return (
      registro.toLowerCase() ===
      comando.toLowerCase()
    )
  }

  return false
}

// ============================================================
// ⚙️ DETECTAR PREFIJOS PERSONALIZADOS
// ============================================================

function quitarPrefijo(texto, prefijo) {
  if (typeof prefijo === 'string') {
    if (
      prefijo.length &&
      texto.startsWith(prefijo)
    ) {
      return texto.slice(prefijo.length).trim()
    }

    return null
  }

  if (prefijo instanceof RegExp) {
    try {
      const flags = prefijo.flags.replace(/[gy]/g, '')

      const regex = new RegExp(
        prefijo.source,
        flags
      )

      const match = regex.exec(texto)

      if (
        match &&
        match.index === 0 &&
        match[0].length
      ) {
        return texto.slice(match[0].length).trim()
      }

    } catch {}

    return null
  }

  if (Array.isArray(prefijo)) {
    for (const item of prefijo) {
      const resultado = quitarPrefijo(
        texto,
        item
      )

      if (resultado !== null) {
        return resultado
      }
    }
  }

  return null
}

// ============================================================
// 🚫 SISTEMA ANTI-CONFLICTO
// ============================================================

function esComando(m, conn) {
  if (!CONFIG.ignorarComandos) {
    return false
  }

  if (
    m.isCommand === true ||
    m.isCmd === true
  ) {
    return true
  }

  // Ignorar respuestas interactivas del bot.

  if (
    m.mtype === 'buttonsResponseMessage' ||
    m.mtype === 'listResponseMessage' ||
    m.mtype === 'templateButtonReplyMessage' ||
    m.mtype === 'interactiveResponseMessage' ||
    m.message?.buttonsResponseMessage ||
    m.message?.listResponseMessage ||
    m.message?.templateButtonReplyMessage ||
    m.message?.interactiveResponseMessage
  ) {
    return true
  }

  const texto = obtenerTexto(m)

  if (!texto) return false

  // Ignorar mensajes con prefijos habituales.
  // Incluye comandos nuevos o no registrados.

  if (
    CONFIG.prefijos.some(prefijo =>
      texto.startsWith(prefijo)
    )
  ) {
    return true
  }

  // Detectar prefijos configurados en el bot.

  const prefijos = [
    global.prefix,
    conn?.prefix
  ]

  for (const prefijo of prefijos) {
    const resultado = quitarPrefijo(
      texto,
      prefijo
    )

    if (resultado !== null) {
      return true
    }
  }

  // Detectar comandos sin prefijo.

  const primeraPalabra = texto
    .split(/\s+/)[0]
    .toLowerCase()

  if (
    CONFIG.comandosProtegidos.includes(
      primeraPalabra
    )
  ) {
    return true
  }

  const plugins = global.plugins || {}

  for (const plugin of Object.values(plugins)) {
    if (!plugin || plugin.disabled) continue

    // Comandos con prefijos propios.

    if (plugin.customPrefix) {
      const resultado = quitarPrefijo(
        texto,
        plugin.customPrefix
      )

      if (resultado !== null) {
        return true
      }

      // Algunos plugins utilizan customPrefix
      // como activador directo.

      if (
        plugin.customPrefix instanceof RegExp &&
        probarRegex(plugin.customPrefix, texto)
      ) {
        return true
      }
    }

    if (!plugin.command) continue

    // Compatible con strings, arrays y RegExp.

    if (
      coincideComando(
        plugin.command,
        primeraPalabra
      )
    ) {
      return true
    }
  }

  return false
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
  }).filter(owner =>
    identidadValida(owner.refs)
  )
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

      if (typeof method !== 'function') {
        continue
      }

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

  const resultado = identidades(encontrados)

  return identidadValida(resultado)
    ? resultado
    : []
}

// ============================================================
// 👤 IDENTIFICAR QUÉ OWNER ES
// ============================================================

async function identificarOwner(conn, autor) {
  if (!identidadValida(autor)) return null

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

  if (!identidadValida(resueltos)) {
    return null
  }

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
  ) {
    return
  }

  try {
    // 🛡️ No interferir con otros comandos.

    if (esComando(m, conn)) {
      return
    }

    const autor = identidades(
      m.sender,
      m.senderPn,
      normalizar(m.senderLid, 'lid'),
      m.senderAlt,
      m.key?.participant,
      m.key?.participantAlt
    )

    if (!identidadValida(autor)) {
      return
    }

    // 👑 Identificar al owner automáticamente.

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

    if (mem.mensajes.has(mensajeID)) {
      return
    }

    if (mem.activos.has(key)) {
      return
    }

    const ultima = mem.ultima.get(key) || 0

    if (
      Date.now() - ultima < CONFIG.intervalo
    ) {
      return
    }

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

      mem.emojis.set(m.chat + ':owner:' + posicion, emoji)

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
