// WHATSAPP-BOT — BOTONES V1.1
// Baileys MD / Node.js 24 / ESM
// Plugin único: transforma m.text en handler.all y conserva la clave real.
// No emite messages.upsert, no llama plugins directamente.

import { randomBytes } from 'node:crypto'
import { LRUCache } from 'lru-cache'
import { z } from 'zod'
import * as baileys from '@whiskeysockets/baileys'

const TTL = 3 * 60 * 1000
const MAX_ACTIVE = 500
const ID = /^wb1:[a-f0-9]{36}$/
const GROUP = /^\d+(?:-\d+)?@g\.us$/
const KEY = Symbol.for('whatsapp-bot.botones.v1')

if (!globalThis[KEY] || !(globalThis[KEY].sockets instanceof WeakMap)) {
  globalThis[KEY] = { sockets: new WeakMap(), processed: new WeakMap() }
}
const root = globalThis[KEY]

function state(conn) {
  if (!root.sockets.has(conn)) {
    root.sockets.set(conn, {
      tokens: new LRUCache({ max: MAX_ACTIVE * 3, ttl: TTL }),
      sessions: new LRUCache({ max: MAX_ACTIVE, ttl: TTL }),
      events: new LRUCache({ max: 4000, ttl: TTL * 2 })
    })
  }
  return root.sockets.get(conn)
}

// No convertir un LID a PN ni comparar sufijos del número.
function jid(value, domain = '') {
  const str = String(value ?? '').trim().toLowerCase()
  const m = str.match(/^(\d{1,20})(?::\d+)?@(s\.whatsapp\.net|c\.us|lid)$/)
  if (m) {
    const d = m[2] === 'c.us' ? 's.whatsapp.net' : m[2]
    if (domain && d !== domain) return ''
    return m[1] + '@' + d
  }
  if (domain && /^\d{1,20}$/.test(str)) return str + '@' + domain
  return ''
}

const unique = values => [...new Set(values.filter(Boolean))]
const isLID = value => value.endsWith('@lid')
function coherent(refs) {
  return refs.length > 0 &&
    refs.filter(isLID).length <= 1 &&
    refs.filter(ref => !isLID(ref)).length <= 1
}

function author(m, conn) {
  const k = m?.key || {}
  const chat = String(k.remoteJid || '')
  if (!GROUP.test(chat) || (m.chat && m.chat !== chat)) return []
  if (k.fromMe === true) {
    const user = conn.user || {}
    const refs = unique([
      jid(user.id), jid(user.jid), jid(user.lid, 'lid'),
      jid(user.phoneNumber, 's.whatsapp.net')
    ])
    return coherent(refs) ? refs : []
  }
  const primary = jid(k.participant)
  if (!primary) return []
  const refs = unique([
    primary, jid(k.participantAlt),
    jid(k.participantPn, 's.whatsapp.net'),
    jid(k.participantLid, 'lid')
  ])
  return coherent(refs) ? refs : []
}

function sameAuthor(a, b) {
  return coherent(unique([...a, ...b])) && a.some(id => b.includes(id))
}

// JSON acotado y campos de identificador permitidos.
// No se ejecuta nunca selectedDisplayText/body.text de los clientes.
const nativeSchema = z.object({
  id: z.string().max(128).optional(),
  selected_id: z.string().max(128).optional(),
  selectedRowId: z.string().max(128).optional(),
  row_id: z.string().max(128).optional()
})
const WRAPPERS = [
  'ephemeralMessage', 'viewOnceMessage', 'viewOnceMessageV2',
  'viewOnceMessageV2Extension', 'documentWithCaptionMessage'
]
const TYPES = [
  'interactiveResponseMessage', 'buttonsResponseMessage',
  'templateButtonReplyMessage', 'listResponseMessage'
]

export function extraerRespuesta(message) {
  let node = message
  const visited = new Set()
  for (let depth = 0; depth < 6; depth++) {
    if (!node || typeof node !== 'object' || visited.has(node)) return null
    visited.add(node)
    const types = TYPES.filter(type => node[type] != null)
    if (types.length > 1) return { tipo: 'ambiguous', id: '', stanza: '' }
    if (types.length === 1) {
      const tipo = types[0]
      const response = node[tipo]
      const stanza = typeof response?.contextInfo?.stanzaId === 'string'
        ? response.contextInfo.stanzaId.slice(0, 128) : ''
      let id = ''
      if (tipo === 'interactiveResponseMessage') {
        const native = response?.nativeFlowResponseMessage
        if (!['quick_reply', 'single_select'].includes(native?.name) ||
            typeof native?.paramsJson !== 'string' ||
            Buffer.byteLength(native.paramsJson) > 4096) {
          return { tipo, id, stanza }
        }
        try {
          const parsed = nativeSchema.safeParse(JSON.parse(native.paramsJson))
          if (parsed.success) {
            const found = unique([
              parsed.data.id, parsed.data.selected_id,
              parsed.data.selectedRowId, parsed.data.row_id
            ])
            if (found.length === 1) id = found[0]
          }
        } catch {}
      } else if (tipo === 'buttonsResponseMessage') {
        id = response?.selectedButtonId
      } else if (tipo === 'templateButtonReplyMessage') {
        id = response?.selectedId
      } else {
        id = response?.singleSelectReply?.selectedRowId
      }
      return { tipo, id: typeof id === 'string' && ID.test(id) ? id : '', stanza }
    }

    const wrappers = WRAPPERS.filter(type => node[type]?.message)
    if (wrappers.length !== 1) return null
    node = node[wrappers[0]].message
  }
  return null
}

function clearSession(mem, session) {
  mem.sessions.delete(session.key)
  for (const token of session.tokens) mem.tokens.delete(token)
}
const token = () => 'wb1:' + randomBytes(18).toString('hex')

function validCommand(value, prefix) {
  return typeof value === 'string' && value.length <= 160 &&
    /^[a-z0-9][a-z0-9_-]{0,48}(?: [^\x00-\x1f\x7f]{1,110})?$/i.test(value) &&
    /^[.!/#]{1,4}$/.test(prefix)
}

// Envío nativo: no utiliza replyButtons ni el preparador de archivos.
// Resuelve exports de forks ESM y CommonJS compatibles.
const api = name => baileys[name] ?? baileys.default?.[name]

export async function crearMensajeInteractivo(conn, chat, { body, footer, buttons, mode = 'native' }) {
  const generate = api('generateWAMessageFromContent')
  const proto = api('proto')
  if (typeof generate !== 'function' || !proto?.Message || !conn?.user?.id) {
    throw Error('BOTONES_API_NATIVA_NO_DISPONIBLE')
  }
  if (typeof conn.relayMessage !== 'function') throw Error('BOTONES_RELAY_NO_DISPONIBLE')

  const interactive = {
    body: { text: body },
    ...(footer ? { footer: { text: footer } } : {}),
    nativeFlowMessage: {
      messageVersion: 1,
      buttons: buttons.map(({ id, text }) => ({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({ display_text: text, id })
      }))
    }
  }
  const content = {
    interactiveMessage: interactive,
    messageContextInfo: {
      messageSecret: randomBytes(32),
      ...(mode === 'compat' ? { deviceListMetadata: {}, deviceListMetadataVersion: 2 } : {})
    }
  }
  // Algunos forks antiguos esperan un contenedor viewOnce para mostrar
  // tarjetas interactivas. Solo envía texto y botones, no media efímera.
  const message = mode === 'compat'
    ? { viewOnceMessage: { message: content } }
    : content
  const sent = await generate(chat, proto.Message.fromObject(message), {
    userJid: conn.user.id
  })

  if (!sent?.key?.id || sent.key.remoteJid !== chat || !sent.message) {
    throw Error('BOTONES_GENERACION_INVALIDA')
  }
  const actual = mode === 'compat'
    ? sent.message.viewOnceMessage?.message?.interactiveMessage
    : sent.message.interactiveMessage
  const nativeButtons = actual?.nativeFlowMessage?.buttons
  if (!Array.isArray(nativeButtons) || nativeButtons.length !== buttons.length ||
      !nativeButtons.every((button, i) => {
        try {
          return button.name === 'quick_reply' &&
            JSON.parse(button.buttonParamsJson).id === buttons[i].id
        } catch { return false }
      })) throw Error('BOTONES_PROTO_NO_COMPATIBLE')

  // Es la etiqueta de mensaje interactivo usada por el propio Baileys.
  // Preferir el constructor del fork cuando esté disponible.
  const getBizNode = api('getBizNodeForMessage')
  const biz = (typeof getBizNode === 'function' ? getBizNode(sent.message) : undefined) || {
    tag: 'biz', attrs: {},
    content: [{
      tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
      content: [{ tag: 'native_flow', attrs: { name: 'mixed' } }]
    }]
  }

  return { sent, additionalNodes: [biz] }
}

// Los comandos se registran en código del bot. Nunca pasar aquí texto
// arbitrario aportado por un usuario como nombre de comando.
export async function enviarBotones(conn, m, {
  body, footer = '', prefix = '.', choices, minDelayMs = 0, mode = 'native'
}) {
  const chat = String(m?.key?.remoteJid || '')
  const refs = author(m, conn)
  if (!refs.length || !GROUP.test(chat)) throw Error('REMITENTE_NO_VERIFICADO')
  if (!['native', 'compat'].includes(mode) ||
      !Array.isArray(choices) || choices.length < 1 || choices.length > 3 ||
      typeof body !== 'string' || !body.trim() || body.length > 1200 ||
      typeof footer !== 'string' || footer.length > 100 ||
      !Number.isInteger(minDelayMs) || minDelayMs < 0 || minDelayMs > 10000 ||
      !choices.every(c => c && typeof c.text === 'string' && c.text.trim() &&
        c.text.length <= 40 && validCommand(c.command, prefix))) {
    throw Error('BOTONES_CONFIGURACION_INVALIDA')
  }

  const mem = state(conn)
  // Evita múltiples menús pendientes del mismo remitente en el mismo grupo.
  // Una sesión nueva reemplaza a la anterior.
  for (const session of mem.sessions.values()) {
    if (session.chat === chat && sameAuthor(session.refs, refs)) clearSession(mem, session)
  }
  const now = Date.now()
  const session = {
    key: randomBytes(18).toString('hex'),
    chat, refs, tokens: [], sentId: '', ready: false,
    expires: now + TTL, notBefore: now + minDelayMs
  }
  mem.sessions.set(session.key, session)
  const buttons = choices.map(choice => {
    const id = token()
    session.tokens.push(id)
    mem.tokens.set(id, { session, command: prefix + choice.command })
    return { id, text: choice.text.trim() }
  })

  try {
    const { sent, additionalNodes } = await crearMensajeInteractivo(conn, chat, {
      body, footer, buttons, mode
    })
    if (mem.sessions.get(session.key) !== session) throw Error('BOTONES_REEMPLAZADOS')
    // No vuelve a enviar si falla el transporte: se desconoce si llegó.
    session.sentId = sent.key.id
    await conn.relayMessage(chat, sent.message, {
      messageId: sent.key.id,
      additionalNodes
    })
    if (mem.sessions.get(session.key) !== session) throw Error('BOTONES_REEMPLAZADOS')
    session.ready = true
    return sent
  } catch (error) {
    clearSession(mem, session)
    throw error
  }
}

function remember(m, result) {
  root.processed.set(m, result)
  return result
}

// handler.all procesa la interacción dentro del plugin, sin reinyección.
// false: continuar normalmente. true: interacción no válida (texto vacío).
export async function manejarRespuestasBotones(conn, m) {
  if (!conn || !m || typeof m !== 'object') return false
  const previous = root.processed.get(m)
  if (previous) return previous.stop
  const response = extraerRespuesta(m.message)
  if (!response) return false

  // Un botón desconocido no puede convertirse en comando por el texto visible.
  m.text = ''
  const refuse = (reason = 'NO_VALIDADA') => {
    console.log('[BOTONES V1.1] Respuesta no utilizada | tipo:', response.tipo, '| causa:', reason)
    return remember(m, { stop: true }).stop
  }
  if (!response.id || m.isBaileys || !m.key?.id) return refuse('FORMATO_O_ID_NO_VALIDO')

  const mem = state(conn)
  const action = mem.tokens.get(response.id)
  if (!action) return refuse('NO_REGISTRADA_O_VENCIDA')
  const session = action.session
  const chat = String(m.key.remoteJid || '')
  const refs = author(m, conn)
  if (!refs.length || chat !== session.chat ||
      !sameAuthor(refs, session.refs) ||
      mem.sessions.get(session.key) !== session ||
      !session.ready || Date.now() >= session.expires ||
      (response.stanza && response.stanza !== session.sentId)) return refuse('REMITENTE_CHAT_O_CONTEXTO_NO_COINCIDE')

  const eventKey = chat + ':' + session.key + ':' + m.key.id
  if (mem.events.has(eventKey)) return refuse('DUPLICADA')
  if (Date.now() < session.notBefore) {
    // Se permite volver a presionar. No se consume la sesión en este caso.
    mem.events.set(eventKey, true)
    remember(m, { stop: true })
    try { await conn.sendMessage(chat, { text: '⏳ Esperá un instante y volvé a tocar el botón.' }) } catch {}
    return true
  }

  // Operación atómica síncrona: no hay await entre comprobar y consumir.
  // Un nuevo ID del mismo botón tampoco puede ejecutar una segunda vez.
  mem.events.set(eventKey, true)
  clearSession(mem, session)

  // Mantener el mensaje, su clave PN/LID y su remitente reales.
  // El dispatcher decide permisos, ban, modo admin, cooldown y comando.
  m.text = action.command
  remember(m, { stop: false, command: action.command, tipo: response.tipo })
  console.log('[BOTONES V1.1] Respuesta validada:', response.tipo)
  return false
}

export function accionBoton(m) {
  const result = root.processed.get(m)
  if (!result || result.stop || result.command !== m.text) return null
  return { command: result.command, tipo: result.tipo }
}

// ============================================================
// 🧪 PRUEBA REAL DE BOTONES (solo propietarios)
// ============================================================

const choices = [
  { text: '🟢 Verde', command: 'testbotonresultado verde' },
  { text: '🔵 Azul', command: 'testbotonresultado azul' },
  { text: '🟣 Violeta', command: 'testbotonresultado violeta' }
]
const labels = { verde: '🟢 Verde', azul: '🔵 Azul', violeta: '🟣 Violeta' }

const handler = async (m, { conn, command, usedPrefix = '.', args = [], isROwner }) => {
  if (!m.isGroup || !isROwner) return
  if (command === 'testbotonresultado') {
    const action = accionBoton(m)
    const choice = labels[args[0]]
    if (!action || !choice || action.command !== usedPrefix + 'testbotonresultado ' + args[0]) {
      return // El comando interno no se ejecuta manualmente.
    }
    console.log('[TESTBOTONES V1.1] Éxito | tipo:', action.tipo)
    return conn.sendMessage(m.chat, {
      text: '╭─〔 ✅ *PRUEBA SUPERADA* 〕\n' +
        '│ Elegiste: ' + choice + '\n' +
        '│ Botón recibido correctamente.\n' +
        '╰──────────────────'
    })
  }

  const mode = String(args[0] || '').toLowerCase() === 'compat' ? 'compat' : 'native'
  try {
    await enviarBotones(conn, m, {
      body: '╭─〔 🧪 *PRUEBA DE BOTONES* 〕\n' +
        '│ Elegí uno de los tres colores.\n' +
        '│ Esperá 4 segundos antes de tocarlo.\n' +
        '╰──────────────────',
      footer: 'WHATSAPP-BOT · Prueba interactiva',
      prefix: usedPrefix,
      choices,
      minDelayMs: 3500,
      mode
    })
    console.log('[TESTBOTONES V1.1] Relay completado | modo:', mode, '| esperando respuesta real.')
  } catch (error) {
    const status = Number(error?.output?.statusCode || error?.statusCode) || 0
    const detail = String(error?.message || error?.name || 'Error')
      .replace(/https?:\/\/[^\s]+/gi, '[URL]')
      .replace(/wb1:[a-f0-9]+/gi, '[TOKEN]')
      .replace(/\d{7,}/g, '[NÚMERO]')
      .replace(/[\r\n\x00-\x1f]/g, ' ')
      .replace(/[a-z0-9_+/=-]{40,}/gi, '[VALOR]')
      .slice(0, 140)
    console.warn('[TESTBOTONES V1.1] No se pudo enviar | estado:', status || 'sin código',
      '| error:', detail)
    await conn.sendMessage(m.chat, {
      text: '⚠️ No pude confirmar el envío de los botones. Revisá la consola.'
    }).catch(() => {})
  }
}

// El dispatcher existente llama plugin.all antes de evaluar este comando.
// El procesador y el comando de prueba viven en este mismo archivo.
handler.all = async function (m) {
  await manejarRespuestasBotones(this, m)
}

handler.command = /^(testbotones|testbotonresultado)$/i
handler.help = ['testbotones']
handler.tags = ['owner', 'tools']
handler.group = true
handler.rowner = true

export default handler
