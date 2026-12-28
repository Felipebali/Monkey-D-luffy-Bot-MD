
/**
 * 📂 plugins/antilink.js
 * 🛡️ WHATSAPP-BOT
 * ANTILINK V3.2 — ACTIVADO POR DEFECTO
 *
 * • Activado por defecto; respeta desactivaciones guardadas.
 * • Elimina el mensaje.
 * • Advierte al infractor.
 * • Espera 2 segundos.
 * • Expulsa al usuario.
 * • Owners y administradores protegidos.
 * • Compatible con PN y LID.
 * • Sin menciones ocultas.
 * • Sin mensajes privados.
 */

import fs from 'node:fs'
import path from 'node:path'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { parse } from 'tldts'
import writeFileAtomic from 'write-file-atomic'

// Extraer URLs completas antes de validar el dominio real.
function extraerURLs(texto) {
  const regex = /(?:https?:\/\/[^\s<>"'`]+|(?:^|[\s(\[\{])(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d+)?(?:[/?#][^\s<>"'`]*)?)/gi
  return Array.from(texto.matchAll(regex), m => {
    const valor = m[0].trim().replace(/^[([{]+/, '').replace(/[.,;!?)\]}]+$/, '')
    return { url: /^https?:\/\//i.test(valor) ? valor : 'https://' + valor }
  })
}


const DIR = './database'
const FILE = path.join(DIR, 'antilink.json')

const ESPERA_EXPULSION = 2000
const PAUSA_429 = 15 * 60 * 1000

const KEY = Symbol.for('whatsapp-bot.antilink.v3')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    activos: new Set(),
    pausa: 0,
    cola: new PQueue({ concurrency: 1, interval: 1500, intervalCap: 1 }),
    vistos: new LRUCache({ max: 10000, ttl: 600000 }),
    codigos: new LRUCache({ max: 500, ttl: 30000 })
  }
}

const memoria = globalThis[KEY]

if (!fs.existsSync(DIR)) {
  fs.mkdirSync(DIR, { recursive: true })
}

if (!fs.existsSync(FILE)) {
  fs.writeFileSync(
    FILE,
    JSON.stringify({ grupos: {} }, null, 2)
  )
}

// ============================================================
// 📂 CONFIGURACIÓN
// ============================================================

function cargarConfig() {
  const data = JSON.parse(
    fs.readFileSync(FILE, 'utf8')
  )

  if (
    !data.grupos ||
    typeof data.grupos !== 'object'
  ) {
    data.grupos = {}
  }

  return data
}

// Grupo sin configuración: activo. Un false guardado sigue desactivado.
function estaActivo(config, chat) {
  return !Object.hasOwn(config.grupos, chat) || config.grupos[chat] === true
}

function guardarConfig(data) {
  writeFileAtomic.sync(FILE, JSON.stringify(data, null, 2), { mode: 0o600 })
}

// ============================================================
// ⏳ UTILIDADES
// ============================================================

function esperar(ms) {
  return new Promise(resolve =>
    setTimeout(resolve, ms)
  )
}

async function timeout(promesa, ms = 5000) {
  let timer

  try {
    return await Promise.race([
      promesa,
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

function detectar429(error) {
  const status =
    error?.output?.statusCode ||
    error?.statusCode ||
    error?.status

  return Number(status) === 429 ||
    /too many requests|rate.overlimit|\b429\b/i.test(
      String(error?.message || '')
    )
}

function registrarError(error) {
  if (detectar429(error)) {
    memoria.pausa = Date.now() + PAUSA_429

    console.log(
      '[ANTILINK] Pausa temporal por límite de WhatsApp.'
    )
  }
}

// ============================================================
// 🔎 DETECTAR ENLACES
// ============================================================

function limpiarTexto(texto) {
  return String(texto || '')
    .normalize('NFKC')
    .replace(/[\u200B-\u200F\u2060\uFEFF]/g, '')
    .replace(/[：]/g, ':')
    .replace(/[．。]/g, '.')
    .replace(/[\u2215\u2044]/g, '/')
    .replace(/\u2024/g, '.')
}

function obtenerEnlaces(texto) {
  const candidatos = (extraerURLs(texto)).map(x => x.url)
  const codigos = new Set()
  for (const candidato of candidatos) {
    try {
      const url = new URL(/^https?:\/\//i.test(candidato) ? candidato : 'https://' + candidato)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port) continue
      if (parse(url.hostname).domain !== 'whatsapp.com') continue
      const ruta = url.hostname === 'chat.whatsapp.com'
        ? /^\/(?:invite\/)?([a-z0-9]{20,24})\/?$/i
        : url.hostname === 'whatsapp.com' ? /^\/invite\/([a-z0-9]{20,24})\/?$/i : null
      const match = ruta && url.pathname.match(ruta)
      if (match) codigos.add(match[1])
    } catch {}
  }
  return [...codigos]
}

// ============================================================
// 📝 OBTENER TEXTO
// ============================================================

function obtenerTexto(m) {
  let contenido =
    m.message ||
    m.fakeObj?.message ||
    {}

  for (let i = 0; i < 6; i++) {
    const interno =
      contenido.ephemeralMessage?.message ||
      contenido.viewOnceMessage?.message ||
      contenido.viewOnceMessageV2?.message ||
      contenido.viewOnceMessageV2Extension?.message ||
      contenido.documentWithCaptionMessage?.message ||
      contenido.editedMessage?.message ||
      contenido.protocolMessage?.editedMessage

    if (!interno) break

    contenido = interno
  }

  return String(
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
    jid = jid.replace(/\D/g, '') +
      '@s.whatsapp.net'
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function unicos(valores) {
  return [
    ...new Set(
      valores.map(normalizar).filter(Boolean)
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

async function resolver(conn, miembros, ...valores) {
  const ids = new Set(unicos(valores))

  const mapping =
    conn.signalRepository?.lidMapping

  if (mapping) {
    await Promise.all(
      [...ids].map(async jid => {
        try {
          let alias

          if (jid.endsWith('@lid')) {
            if (
              typeof mapping.getPNForLID === 'function'
            ) {
              alias = await timeout(
                mapping.getPNForLID(jid),
                1500
              )
            }
          } else {
            if (
              typeof mapping.getLIDForPN === 'function'
            ) {
              alias = await timeout(
                mapping.getLIDForPN(jid),
                1500
              )
            }
          }

          if (jid.endsWith('@s.whatsapp.net') && /^\d+$/.test(String(alias))) alias = String(alias) + '@lid'
          const id = normalizar(alias)

          if (id) ids.add(id)

        } catch {}
      })
    )
  }

  const encontrados = miembros.filter(p =>
    coincide(idsParticipante(p), [...ids])
  )

  if (encontrados.length > 1) return []

  if (encontrados.length === 1) {
    for (
      const id of idsParticipante(encontrados[0])
    ) {
      ids.add(id)
    }
  }

  const resultado = [...ids]

  const pn = resultado.filter(id =>
    id.endsWith('@s.whatsapp.net')
  )

  const lid = resultado.filter(id =>
    id.endsWith('@lid')
  )

  if (pn.length > 1 || lid.length > 1) {
    return []
  }

  return resultado
}

async function obtenerOwners(conn, miembros) {
  const lista = Array.isArray(global.owner)
    ? global.owner
    : [global.owner]

  const numeros = unicos(
    lista.map(owner =>
      Array.isArray(owner)
        ? owner[0]
        : owner
    )
  )

  const resultado = await Promise.all(
    numeros.map(jid =>
      resolver(conn, miembros, jid)
    )
  )

  return unicos(resultado.flat())
}

// ============================================================
// 🛡️ PARTICIPANTES Y PERMISOS
// ============================================================

async function metadataGrupo(conn, chat) {
  const metadata = await timeout(
    conn.groupMetadata(chat),
    8000
  )

  if (!Array.isArray(metadata?.participants)) {
    throw new Error(
      'No se pudieron verificar los participantes.'
    )
  }

  return metadata
}

function buscarParticipante(miembros, ids) {
  const encontrados = miembros.filter(p =>
    coincide(idsParticipante(p), ids)
  )

  return encontrados.length === 1
    ? encontrados[0]
    : null
}

function esAdmin(p) {
  return (
    p?.admin === 'admin' ||
    p?.admin === 'superadmin' ||
    p?.isAdmin === true ||
    p?.isSuperAdmin === true
  )
}

async function verificar(conn, chat, m) {
  const metadata = await metadataGrupo(
    conn,
    chat
  )

  const miembros = metadata.participants

  const [autorIds, botIds, owners] =
    await Promise.all([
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

      obtenerOwners(conn, miembros)
    ])

  const autor = buscarParticipante(
    miembros,
    autorIds
  )

  const bot = buscarParticipante(
    miembros,
    botIds
  )

  const owner = coincide(autorIds, owners)

  const creador = coincide(
    autorIds,
    unicos([metadata.owner])
  )

  return {
    autor,
    bot,
    autorIds,
    owner,
    protegido:
      owner ||
      creador ||
      esAdmin(autor) ||
      coincide(autorIds, botIds)
  }
}

// ============================================================
// 🔘 COMANDO .ANTILINK
// ============================================================

const handler = async (m, { conn }) => {
  const chat = m.chat || m.key?.remoteJid

  if (!String(chat || '').endsWith('@g.us')) {
    return
  }

  try {
    const permisos = await verificar(
      conn,
      chat,
      m
    )

    if (
      !permisos.owner &&
      !esAdmin(permisos.autor)
    ) {
      return m.reply(
        '⛔ Solo los administradores y owners pueden cambiar el antilink.'
      )
    }

    const config = cargarConfig()

    const nuevoEstado =
      !estaActivo(config, chat)

    if (
      nuevoEstado &&
      !esAdmin(permisos.bot)
    ) {
      return m.reply(
        '⚠️ Necesito ser administrador para activar el antilink.'
      )
    }

    config.grupos[chat] = nuevoEstado

    guardarConfig(config)

    await conn.sendMessage(chat, {
      text: nuevoEstado
        ? '🛡️ *ANTILINK ACTIVADO*\nInvitaciones externas bloqueadas.\nAdmins y owners protegidos.'
        : '🔕 *ANTILINK DESACTIVADO*'
    })

  } catch (error) {
    registrarError(error)

    console.error(
      '[ANTILINK] Error de configuración:',
      error.message
    )
  }
}

// ============================================================
// 🚫 DETECTAR, ADVERTIR Y EXPULSAR
// ============================================================

handler.before = async function (m, contexto = {}) {
  const conn = contexto.conn || this

  const chat = m.chat || m.key?.remoteJid

  if (!String(chat || '').endsWith('@g.us')) {
    return
  }

  if (
    m.fromMe ||
    m.key?.fromMe
  ) {
    return
  }

  if (Date.now() < memoria.pausa) return

  let bloqueo

  try {
    const config = cargarConfig()

    if (!estaActivo(config, chat)) {
      return
    }

    const texto = limpiarTexto(
      obtenerTexto(m)
    )

    const enlaces = obtenerEnlaces(texto)

    if (!enlaces.length || !m.key?.id) {
      return
    }

    // ========================================================
    // 🛡️ VERIFICAR PROTECCIONES
    // ========================================================

    const evento = `${chat}:${m.key.id}:${enlaces.join(',')}`
    if (memoria.vistos.has(evento)) return
    if (memoria.cola.size >= 100) return
    memoria.vistos.set(evento, true)
    await memoria.cola.add(async () => {
    if (Date.now() < memoria.pausa || !estaActivo(cargarConfig(), chat)) return
    if (contexto.isOwner || contexto.isROwner || contexto.isAdmin) return
    const permisos = await verificar(conn, chat, m)

    if (!permisos.autor) return
    if (permisos.protegido) return
    if (!esAdmin(permisos.bot)) return

    const autor = normalizar(
      permisos.autor.id ||
      permisos.autor.jid
    )

    if (!autor) return

    const identidad =
      permisos.autorIds.find(id =>
        id.endsWith('@s.whatsapp.net')
      ) || autor

    const clave = `${chat}:${identidad}`

    if (memoria.activos.has(clave)) {
      return
    }

    memoria.activos.add(clave)
    bloqueo = clave
    try {

    // ========================================================
    // 🔐 PERMITIR EL ENLACE DEL GRUPO ACTUAL
    // ========================================================

    const previo = memoria.codigos.get(chat)
    if (previo && enlaces.every(codigo => codigo === previo)) return
    const codigoActual = await timeout(
      conn.groupInviteCode(chat),
      5000
    )

    // Si no se puede verificar el enlace propio,
    // no expulsar por error.

    if (!codigoActual) return
    memoria.codigos.set(chat, codigoActual)

    const enlacesExternos = enlaces.filter(
      codigo => codigo !== codigoActual
    )

    if (!enlacesExternos.length) return

    if (
      !estaActivo(cargarConfig(), chat)
    ) {
      return
    }

    // ========================================================
    // 🗑️ PASO 1 — ELIMINAR MENSAJE
    // ========================================================

    let borrado = false

    try {
      await conn.sendMessage(chat, {
        delete: {
          ...m.key,
          remoteJid: chat,
          fromMe: false,
          participant:
            m.key.participant || autor
        }
      })

      borrado = true

    } catch (error) {
      registrarError(error)

      if (detectar429(error)) return

      console.error(
        '[ANTILINK] Error eliminando mensaje:',
        error.message
      )
    }

    // ========================================================
    // ⚠️ PASO 2 — ENVIAR ADVERTENCIA
    // ========================================================

    const aviso = '🚫 *ENLACE NO PERMITIDO*\n\n' +
      `👤 @${autor.split('@')[0]}\n` +
      'Invitación externa detectada.\n' +
      (borrado ? '🗑️ Mensaje eliminado.\n' : '⚠️ No pude eliminar el mensaje.\n') +
      '⛔ Expulsión en 2 segundos.'

    await conn.sendMessage(chat, {
      text: aviso,
      mentions: [autor]
    })

    // ========================================================
    // ⏳ PASO 3 — ESPERAR
    // ========================================================

    await esperar(ESPERA_EXPULSION)

    if (Date.now() < memoria.pausa) return

    if (
      !estaActivo(cargarConfig(), chat)
    ) {
      return
    }

    // ========================================================
    // 🛡️ VERIFICACIÓN FINAL
    // ========================================================

    const final = await verificar(
      conn,
      chat,
      m
    )

    if (!final.autor) return
    if (final.protegido) return
    if (!esAdmin(final.bot)) return

    const objetivo = normalizar(
      final.autor.id ||
      final.autor.jid
    )

    if (!objetivo) return
    const codigoFinal = await timeout(conn.groupInviteCode(chat), 5000)
    if (!codigoFinal || enlaces.every(codigo => codigo === codigoFinal)) return
    if (!estaActivo(cargarConfig(), chat) || Date.now() < memoria.pausa) return

    // ========================================================
    // ⛔ PASO 4 — EXPULSAR
    // ========================================================

    const resultado =
      await conn.groupParticipantsUpdate(
        chat,
        [objetivo],
        'remove'
      )

    const respuestas = Array.isArray(resultado)
      ? resultado
      : []

    if (
      respuestas.some(item =>
        Number(item?.status) === 429
      )
    ) {
      memoria.pausa = Date.now() + PAUSA_429
      return
    }

    const confirmado = respuestas.some(
      item => Number(item?.status) === 200
    )

    if (!confirmado) {
      const metadata = await metadataGrupo(
        conn,
        chat
      )

      const presente = metadata.participants.some(
        p => coincide(
          idsParticipante(p),
          final.autorIds
        )
      )

      if (presente) {
        console.error(
          '[ANTILINK] No se confirmó la expulsión.'
        )
      }
    }

    } finally { memoria.activos.delete(clave); bloqueo = null }
    })
  } catch (error) {
    registrarError(error)

    console.error(
      '[ANTILINK] Error de moderación:',
      error.message
    )

  } finally {
    if (bloqueo) {
      memoria.activos.delete(bloqueo)
    }
  }
}

// ============================================================
// 📌 EXPORTACIÓN
// ============================================================

handler.help = ['antilink']
handler.tags = ['group']
handler.command = /^antilink$/i
handler.group = true

export default handler
