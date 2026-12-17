/**
 * 📂 plugins/_antilink2.js
 * 🤖 WHATSAPP-BOT
 *
 * 🛡️ ANTILINK2 V2.1 — FIX
 * SMART SOCIAL PROTECTION
 *
 * • Instagram, TikTok y YouTube.
 * • Detección avanzada de dominios.
 * • Identidades PN / LID.
 * • Owners y administradores protegidos.
 * • Cola inteligente de moderación.
 * • Protección contra errores 429.
 * • Base de datos segura.
 * • Sin expulsiones.
 * • Sin menciones ocultas.
 * • Sin privados.
 */

import fs from 'node:fs'
import path from 'node:path'

import { getDomain } from 'tldts'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import writeFileAtomic from 'write-file-atomic'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  avisoCooldown: 10000,
  pausa429: 15 * 60 * 1000,
  metadataTimeout: 8000,
  identidadTimeout: 1500,
  maxCola: 100,
  maxConcurrent: 1,
  intervalo: 1500,
  maxCache: 5000
}

const DIR = './database'
const FILE = path.join(DIR, 'antilink2.json')

// Extraer URLs completas antes de validar el dominio real.
function extraerURLs(texto) {
  const regex = /(?:https?:\/\/[^\s<>"'`]+|(?:^|[\s(\[\{])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>"'`]*)?)/gi
  return Array.from(texto.matchAll(regex), m => {
    const valor = m[0].trim().replace(/^[([{]+/, '').replace(/[.,;!?)\]}]+$/, '')
    return { url: /^https?:\/\//i.test(valor) ? valor : 'https://' + valor }
  })
}



// ============================================================
// 🌐 PLATAFORMAS BLOQUEADAS
// ============================================================

const PLATAFORMAS = new Map([
  ['instagram.com', 'Instagram'],
  ['instagr.am', 'Instagram'],
  ['tiktok.com', 'TikTok'],
  ['youtube.com', 'YouTube'],
  ['youtu.be', 'YouTube']
])

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
  'whatsapp-bot.antilink2.v2'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    pausa: 0,

    pendientes: new Set(),

    procesados: new LRUCache({
      max: CONFIG.maxCache,
      ttl: 10 * 60 * 1000
    }),

    avisos: new LRUCache({
      max: CONFIG.maxCache,
      ttl: CONFIG.avisoCooldown
    }),

    errores: new LRUCache({
      max: 100,
      ttl: 60000
    }),

    cola: new PQueue({
      concurrency: CONFIG.maxConcurrent,
      intervalCap: 1,
      interval: CONFIG.intervalo
    })
  }
}

const memoria = globalThis[KEY]

// ============================================================
// 📂 BASE DE DATOS
// ============================================================

if (!fs.existsSync(DIR)) {
  fs.mkdirSync(DIR, {
    recursive: true
  })
}

if (!fs.existsSync(FILE)) {
  writeFileAtomic.sync(
    FILE,
    JSON.stringify({ grupos: {} }, null, 2),
    { mode: 0o600 }
  )
}

function cargarConfig() {
  const data = JSON.parse(
    fs.readFileSync(FILE, 'utf8')
  )

  if (
    !data ||
    !data.grupos ||
    typeof data.grupos !== 'object' ||
    Array.isArray(data.grupos)
  ) {
    throw new Error(
      'Configuración de AntiLink2 inválida.'
    )
  }

  return data
}

function guardarConfig(data) {
  writeFileAtomic.sync(
    FILE,
    JSON.stringify(data, null, 2),
    { mode: 0o600 }
  )
}

function estaActivo(chat) {
  return cargarConfig().grupos[chat] === true
}

// ============================================================
// ⏳ UTILIDADES
// ============================================================

async function timeout(promesa, ms) {
  let timer

  try {
    return await Promise.race([
      Promise.resolve(promesa),

      new Promise(resolve => {
        timer = setTimeout(
          () => resolve(null),
          ms
        )
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

// ============================================================
// 📡 PROTECCIÓN CONTRA ERRORES 429
// ============================================================

function detectar429(error) {
  const status =
    error?.output?.statusCode ||
    error?.statusCode ||
    error?.status

  return (
    Number(status) === 429 ||
    /too many requests|rate.overlimit|\b429\b/i.test(
      String(error?.message || '')
    )
  )
}

function registrarError(etapa, error) {
  if (detectar429(error)) {
    memoria.pausa =
      Date.now() + CONFIG.pausa429

    if (!memoria.errores.has('429')) {
      memoria.errores.set('429', true)

      console.warn(
        '[ANTILINK2] Pausa temporal por límite de WhatsApp.'
      )
    }

    return
  }

  const mensaje = String(
    error?.message || 'Error desconocido'
  )
    .replace(
      /https?:\/\/[^\s]+/gi,
      '[URL]'
    )
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 180)

  const clave = `${etapa}:${mensaje}`

  if (memoria.errores.has(clave)) {
    return
  }

  memoria.errores.set(clave, true)

  console.error(
    `[ANTILINK2] ${etapa}: ${mensaje}`
  )
}

// ============================================================
// 🧹 NORMALIZAR TEXTO
// ============================================================

function limpiarTexto(texto) {
  return String(texto || '')
    .normalize('NFKC')

    // Caracteres invisibles.
    .replace(
      /[\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,
      ''
    )

    // Separadores alternativos.
    .replace(/[：]/g, ':')
    .replace(/[．。\u2024]/g, '.')
    .replace(/[\u2215\u2044]/g, '/')

    // Espacios en los protocolos.
    .replace(
      /\b(https?)\s*:\s*\/\s*\//gi,
      '$1://'
    )
}

// ============================================================
// 🔎 DETECCIÓN INTELIGENTE DE DOMINIOS
// ============================================================

function detectarPlataformas(texto) {
  const limpio = limpiarTexto(texto)

  if (!limpio) return []

  const enlaces = extraerURLs(limpio)
  const encontrados = new Set()

  for (const enlace of enlaces) {
    try {
      const url = new URL(enlace.url)

      if (
        !['http:', 'https:'].includes(
          url.protocol
        )
      ) {
        continue
      }

      if (url.username || url.password) continue

      const hostname = url.hostname
        .toLowerCase()
        .replace(/\.$/, '')

      const dominio = getDomain(hostname)

      if (!dominio) continue

      const plataforma =
        PLATAFORMAS.get(dominio)

      if (plataforma) {
        encontrados.add(plataforma)
      }

    } catch {}
  }

  return [...encontrados]
}

// ============================================================
// 📝 OBTENER CONTENIDO REAL
// ============================================================

function obtenerContenido(m) {
  let contenido =
    m.message ||
    m.fakeObj?.message ||
    {}

  let editado = false
  let keyEditada = null

  for (let i = 0; i < 8; i++) {
    const protocolo =
      contenido.protocolMessage

    if (
      protocolo?.editedMessage &&
      protocolo?.key
    ) {
      editado = true
      keyEditada = protocolo.key
      contenido = protocolo.editedMessage

      continue
    }

    if (contenido.editedMessage?.message) {
      editado = true

      contenido =
        contenido.editedMessage.message

      continue
    }

    const interno =
      contenido.ephemeralMessage?.message ||
      contenido.viewOnceMessage?.message ||
      contenido.viewOnceMessageV2?.message ||
      contenido.viewOnceMessageV2Extension?.message ||
      contenido.documentWithCaptionMessage?.message

    if (!interno) break

    contenido = interno
  }

  const texto = String(
    contenido.conversation ||
    contenido.extendedTextMessage?.text ||
    contenido.imageMessage?.caption ||
    contenido.videoMessage?.caption ||
    contenido.documentMessage?.caption ||
    m.msg?.text ||
    m.msg?.caption ||
    m.text ||
    ''
  )

  return {
    texto,
    editado,
    keyEditada
  }
}

// ============================================================
// 👤 IDENTIDADES PN / LID
// ============================================================

function normalizar(valor) {
  if (!valor) return ''

  let jid = String(valor)
    .trim()
    .replace(/:\d+@/, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid =
      jid.replace(/^\+/, '') +
      '@s.whatsapp.net'
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function unicos(valores) {
  return [
    ...new Set(
      valores
        .map(normalizar)
        .filter(Boolean)
    )
  ]
}

function coincide(a, b) {
  return a.some(id => b.includes(id))
}

function idsParticipante(p) {
  return unicos([
    p?.id,
    p?.jid,
    p?.lid,
    p?.pn,
    p?.phoneNumber
  ])
}

function identidadValida(ids) {
  const pn = ids.filter(id =>
    id.endsWith('@s.whatsapp.net')
  )

  const lid = ids.filter(id =>
    id.endsWith('@lid')
  )

  return (
    ids.length > 0 &&
    pn.length <= 1 &&
    lid.length <= 1
  )
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES
// ============================================================

async function resolver(
  conn,
  miembros,
  ...valores
) {
  const ids = new Set(
    unicos(valores)
  )

  const mapping =
    conn.signalRepository?.lidMapping

  if (mapping) {
    await Promise.all(
      [...ids].map(async jid => {
        try {
          let alias = null

          if (jid.endsWith('@lid')) {
            if (
              typeof mapping.getPNForLID ===
              'function'
            ) {
              alias = await timeout(
                mapping.getPNForLID(jid),
                CONFIG.identidadTimeout
              )

              if (
                alias &&
                /^\d+$/.test(String(alias))
              ) {
                alias += '@s.whatsapp.net'
              }
            }

          } else {
            if (
              typeof mapping.getLIDForPN ===
              'function'
            ) {
              alias = await timeout(
                mapping.getLIDForPN(jid),
                CONFIG.identidadTimeout
              )

              if (
                alias &&
                /^\d+$/.test(String(alias))
              ) {
                alias += '@lid'
              }
            }
          }

          const id = normalizar(alias)

          if (id) ids.add(id)

        } catch (error) {
          if (detectar429(error)) {
            registrarError(
              'Identidad',
              error
            )
          }
        }
      })
    )
  }

  const encontrados = miembros.filter(p =>
    coincide(
      idsParticipante(p),
      [...ids]
    )
  )

  if (encontrados.length > 1) {
    return []
  }

  if (encontrados.length === 1) {
    for (
      const id of idsParticipante(
        encontrados[0]
      )
    ) {
      ids.add(id)
    }
  }

  const resultado = [...ids]

  return identidadValida(resultado)
    ? resultado
    : []
}

// ============================================================
// 👑 OWNERS
// ============================================================

async function obtenerOwners(
  conn,
  miembros
) {
  const lista = Array.isArray(global.owner)
    ? global.owner
    : [global.owner]

  const originales = unicos(
    lista.map(owner =>
      Array.isArray(owner)
        ? owner[0]
        : owner
    )
  )

  const resueltos = await Promise.all(
    originales.map(id =>
      resolver(conn, miembros, id)
    )
  )

  return originales.map((id, i) => {
    return unicos([
      id,
      ...resueltos[i]
    ])
  })
}

// ============================================================
// 🛡️ VERIFICAR PARTICIPANTES
// ============================================================

function buscarParticipante(
  miembros,
  ids
) {
  const encontrados = miembros.filter(p =>
    coincide(
      idsParticipante(p),
      ids
    )
  )

  return encontrados.length === 1
    ? encontrados[0]
    : null
}

function esAdmin(p) {
  return Boolean(
    p?.admin === 'admin' ||
    p?.admin === 'superadmin' ||
    p?.isAdmin === true ||
    p?.isSuperAdmin === true
  )
}

async function verificar(
  conn,
  chat,
  m
) {
  // Consultar permisos actuales.
  // No confiar en administradores almacenados
  // en una caché antigua.

  const metadata = await timeout(
    conn.groupMetadata(chat),
    CONFIG.metadataTimeout
  )

  if (
    !Array.isArray(
      metadata?.participants
    )
  ) {
    throw new Error(
      'No pude verificar los participantes.'
    )
  }

  const miembros =
    metadata.participants

  const [
    autorIds,
    botIds,
    owners
  ] = await Promise.all([

    resolver(
      conn,
      miembros,
      m.sender,
      m.key?.participant,
      m.key?.participantAlt,
      m.participant
    ),

    resolver(
      conn,
      miembros,
      conn.user?.id,
      conn.user?.lid,
      conn.user?.jid
    ),

    obtenerOwners(
      conn,
      miembros
    )
  ])

  const autor = buscarParticipante(
    miembros,
    autorIds
  )

  const bot = buscarParticipante(
    miembros,
    botIds
  )

  const owner = owners.some(ids =>
    coincide(ids, autorIds)
  )

  const creador = coincide(
    autorIds,
    unicos([
      metadata.owner,
      metadata.ownerPn
    ])
  )

  // Si no es posible comparar una identidad
  // con un owner, evitar moderar por error.

  const ownerIncierto = owners.some(ids => {
    if (coincide(ids, autorIds)) {
      return false
    }

    return !ids.some(id =>
      autorIds.some(autorId =>
        id.split('@')[1] ===
        autorId.split('@')[1]
      )
    )
  })

  return {
    autor,
    bot,
    autorIds,
    owner,

    protegido:
      owner ||
      ownerIncierto ||
      creador ||
      esAdmin(autor) ||
      coincide(autorIds, botIds)
  }
}

// ============================================================
// 🔘 COMANDO .ANTILINK2
// ============================================================

const handler = async (
  m,
  contexto = {}
) => {
  const conn = contexto.conn

  const chat =
    m.chat ||
    m.key?.remoteJid

  if (
    !conn ||
    !String(chat || '').endsWith('@g.us')
  ) {
    return
  }

  try {
    const permisos = await verificar(
      conn,
      chat,
      m
    )

    const autorizado =
      contexto.isOwner ||
      contexto.isROwner ||
      permisos.owner ||
      esAdmin(permisos.autor)

    if (!autorizado) {
      return m.reply(
        '⛔ Solo admins y owners.'
      )
    }

    const config = cargarConfig()

    const nuevoEstado =
      config.grupos[chat] !== true

    if (
      nuevoEstado &&
      !esAdmin(permisos.bot)
    ) {
      return m.reply(
        '⚠️ Necesito ser administrador.'
      )
    }

    config.grupos[chat] =
      nuevoEstado

    guardarConfig(config)

    await conn.sendMessage(chat, {
      text: nuevoEstado

        ? '🛡️ *ANTILINK2 ACTIVADO*\n\n' +
          'Instagram · TikTok · YouTube\n\n' +
          'Admins y owners protegidos.'

        : '🔕 *ANTILINK2 DESACTIVADO*'
    })

  } catch (error) {
    registrarError(
      'Configuración',
      error
    )

    try {
      await conn.sendMessage(chat, {
        text:
          '❌ No pude cambiar el estado de AntiLink2.'
      })
    } catch {}
  }
}

// ============================================================
// 🗑️ MODERAR ENLACE
// ============================================================

async function moderar(
  conn,
  chat,
  m,
  key,
  plataformas,
  clave
) {
  if (Date.now() < memoria.pausa) {
    return
  }

  if (!estaActivo(chat)) {
    return
  }

  // ========================================================
  // 🛡️ VERIFICACIÓN ACTUAL DE PERMISOS
  // ========================================================

  const permisos = await verificar(
    conn,
    chat,
    m
  )

  if (!permisos.autor) return
  if (permisos.protegido) return
  if (!esAdmin(permisos.bot)) return

  if (Date.now() < memoria.pausa) {
    return
  }

  if (!estaActivo(chat)) {
    return
  }

  const autor = normalizar(
    permisos.autor.id ||
    permisos.autor.jid
  )

  if (!autor) return

  const identidad =
    permisos.autorIds.find(id =>
      id.endsWith('@s.whatsapp.net')
    ) || autor

  const claveAviso =
    `${chat}:${identidad}`

  const participante =
    key.participant || autor

  if (
    !permisos.autorIds.includes(
      normalizar(participante)
    )
  ) {
    return
  }

  // ========================================================
  // 🗑️ ELIMINAR MENSAJE
  // ========================================================

  let borrado = false

  try {
    await conn.sendMessage(chat, {
      delete: {
        ...key,
        remoteJid: chat,
        fromMe: false,
        participant
      }
    })

    borrado = true

    memoria.procesados.set(
      clave,
      true
    )

  } catch (error) {
    registrarError(
      'Eliminar mensaje',
      error
    )

    if (detectar429(error)) {
      return
    }
  }

  // ========================================================
  // 🔇 EVITAR AVISOS REPETIDOS
  // ========================================================

  if (
    memoria.avisos.has(claveAviso)
  ) {
    return
  }

  memoria.avisos.set(
    claveAviso,
    true
  )

  // ========================================================
  // 📢 AVISO VISIBLE
  // ========================================================

  const aviso =
    '🚫 *ENLACE BLOQUEADO*\n\n' +

    `👤 @${autor.split('@')[0]}\n` +

    `📱 ${plataformas.join(' · ')}\n\n` +

    (
      borrado
        ? '🗑️ Mensaje eliminado.'
        : '⚠️ No pude eliminar el mensaje.'
    )

  try {
    await conn.sendMessage(chat, {
      text: aviso,
      mentions: [autor]
    })

  } catch (error) {
    registrarError(
      'Enviar aviso',
      error
    )
  }

  if (borrado) {
    console.log(
      `[ANTILINK2] 🗑️ Enlace eliminado | ${plataformas.join(', ')}`
    )
  }
}

// ============================================================
// 🚫 DETECCIÓN AUTOMÁTICA
// ============================================================

handler.before = async function (
  m,
  contexto = {}
) {
  const conn =
    contexto.conn || this

  const chat =
    m.chat ||
    m.key?.remoteJid

  if (
    !conn ||
    !String(chat || '').endsWith('@g.us')
  ) {
    return
  }

  if (
    m.fromMe ||
    m.key?.fromMe ||
    m.isBaileys
  ) {
    return
  }

  if (
    contexto.isOwner ||
    contexto.isROwner ||
    contexto.isAdmin
  ) {
    return
  }

  if (
    Date.now() < memoria.pausa
  ) {
    return
  }

  try {
    // ======================================================
    // 🔎 DETECTAR PLATAFORMAS
    // ======================================================

    const contenido =
      obtenerContenido(m)

    const plataformas =
      detectarPlataformas(
        contenido.texto
      )

    if (!plataformas.length) {
      return
    }

    if (!estaActivo(chat)) {
      return
    }

    // ======================================================
    // ✏️ MENSAJES EDITADOS
    // ======================================================

    if (
      contenido.editado &&
      !contenido.keyEditada
    ) {
      return
    }

    const key =
      contenido.keyEditada ||
      m.key

    if (!key?.id) return

    if (key.fromMe) return

    if (
      key.remoteJid &&
      key.remoteJid !== chat
    ) {
      return
    }

    const clave =
      `${chat}:${key.id}`

    // ======================================================
    // 🔒 PREVENIR MODERACIÓN DUPLICADA
    // ======================================================

    if (
      memoria.procesados.has(clave) ||
      memoria.pendientes.has(clave)
    ) {
      return
    }

    const cantidad =
      memoria.cola.size +
      memoria.cola.pending

    if (
      cantidad >= CONFIG.maxCola
    ) {
      return
    }

    memoria.pendientes.add(clave)

    // ======================================================
    // 📋 COLA INTELIGENTE
    // No bloquear el dispatcher.
    // ======================================================

    memoria.cola.add(async () => {
      try {
        await moderar(
          conn,
          chat,
          m,
          key,
          plataformas,
          clave
        )

      } catch (error) {
        registrarError(
          'Moderación',
          error
        )

      } finally {
        memoria.pendientes.delete(
          clave
        )
      }

    }).catch(error => {
      memoria.pendientes.delete(
        clave
      )

      registrarError(
        'Cola',
        error
      )
    })

  } catch (error) {
    registrarError(
      'Detección',
      error
    )
  }
}

// ============================================================
// 📌 EXPORTACIÓN
// ============================================================

handler.help = ['antilink2']
handler.tags = ['group']
handler.command = /^antilink2$/i
handler.group = true

export default handler
