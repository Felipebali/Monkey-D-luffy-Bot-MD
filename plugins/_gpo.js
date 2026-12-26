// 📂 plugins/gpo.js
// GPO V2.0 — SECURE GROUP PROFILE
// Node.js 24 · Baileys ESM
// .gpo — solo owners configurados, foto del grupo actual.

import sharp from 'sharp'
import { fileTypeFromBuffer } from 'file-type'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'

const MAX_BYTES = 8 * 1024 * 1024
const MAX_PIXELS = 24_000_000
const MAX_SIDE = 1600
const TIMEOUT = 10000
const RATE_PAUSE = 60000

const STATE = Symbol.for('whatsapp-bot.gpo.v2')
if (!(globalThis[STATE] instanceof WeakMap)) {
  globalThis[STATE] = new WeakMap()
}

function state(conn) {
  const map = globalThis[STATE]
  if (!map.has(conn)) {
    map.set(conn, {
      queue: new PQueue({ concurrency: 2 }),
      authQueue: new PQueue({ concurrency: 1 }),
      running: new Set(),
      seen: new LRUCache({ max: 2000, ttl: 120000 }),
      pause: 0
    })
  }
  return map.get(conn)
}

// Conserva separados PN, LID y JID del grupo.
function identity(value, type = '') {
  const raw = String(value ?? '').trim().toLowerCase()
  const match = raw.match(/^(\d{1,20})(?::\d+)?@(s\.whatsapp\.net|c\.us|lid)$/)
  if (match) {
    const domain = match[2] === 'c.us' ? 's.whatsapp.net' : match[2]
    if (type && domain !== type) return ''
    return match[1] + '@' + domain
  }
  if (type === 's.whatsapp.net' && /^\+?[\d ()-]+$/.test(raw)) {
    const n = raw.replace(/\D/g, '')
    if (/^[1-9]\d{6,14}$/.test(n)) return n + '@s.whatsapp.net'
  }
  if (type === 'lid' && /^\d{1,20}$/.test(raw)) return raw + '@lid'
  return ''
}

const unique = values => [...new Set(values.filter(Boolean))]
const isLid = id => id.endsWith('@lid')
function coherent(refs) {
  return refs.length > 0 &&
    refs.filter(isLid).length <= 1 &&
    refs.filter(id => !isLid(id)).length <= 1
}

function person(p) {
  return unique([
    identity(p?.id), identity(p?.jid),
    identity(p?.phoneNumber, 's.whatsapp.net'),
    identity(p?.pn, 's.whatsapp.net'),
    identity(p?.lid, 'lid')
  ])
}

function owners() {
  const configured = Array.isArray(global.owner) ? global.owner : []
  return new Set(configured.map(entry => {
    const raw = Array.isArray(entry) ? entry[0] : entry
    return identity(raw) || identity(raw, 's.whatsapp.net')
  }).filter(Boolean))
}

function author(m, conn) {
  const k = m.key || {}
  if (k.fromMe === true) return person(conn.user)
  return unique([
    identity(k.participant || m.sender),
    identity(k.participantAlt),
    identity(k.participantPn, 's.whatsapp.net'),
    identity(k.participantLid, 'lid')
  ])
}

function addMetadata(refs, meta) {
  const matches = (Array.isArray(meta?.participants) ? meta.participants : [])
    .filter(p => person(p).some(id => refs.includes(id)))
  if (matches.length > 1) return []
  const combined = unique([...refs, ...person(matches[0])])
  return coherent(combined) ? combined : []
}

function status(error) {
  return Number(error?.output?.statusCode || error?.response?.status ||
    error?.statusCode || error?.status) || 0
}

function limited(error) {
  return status(error) === 429 ||
    /rate[-_ ]?overlimit|rate limit|too many requests|\b429\b/i.test(String(error?.message || ''))
}

function absent(error) {
  const code = status(error)
  if (code && code !== 404) return false
  return code === 404 ||
    /item[-_ ]not[-_ ]found|not[-_ ]found/i.test(String(error?.message || ''))
}

async function deadline(fn, ms = TIMEOUT) {
  let timer
  try {
    return await Promise.race([
      Promise.resolve().then(fn),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('TIEMPO_AGOTADO')), ms)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

// No compara sufijos ni transforma un LID en número.
async function authorized(m, conn, meta) {
  const allowed = owners()
  let refs = addMetadata(author(m, conn), meta)
  if (!allowed.size || !coherent(refs)) return false
  if (refs.some(id => allowed.has(id))) return true
  if (refs.length !== 1) return false

  const current = refs[0]
  const mapping = conn.signalRepository?.lidMapping
  const method = isLid(current) ? mapping?.getPNForLID : mapping?.getLIDForPN
  if (typeof method !== 'function') return false

  try {
    const result = await deadline(() => method.call(mapping, current), 3500)
    const alias = identity(result, isLid(current) ? 's.whatsapp.net' : 'lid')
    refs = addMetadata(unique([current, alias]), meta)
    return coherent(refs) && refs.some(id => allowed.has(id))
  } catch (error) {
    if (limited(error)) throw error
    return false
  }
}

function safeSubject(value) {
  return String(value || 'Grupo')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069*_~`]/g, ' ')
    .trim().slice(0, 100) || 'Grupo'
}

// Solo URL HTTPS de servidores conocidos de WhatsApp/Meta.
// Cada redirección se valida; nunca acepta una URL escrita por el usuario.
function mediaUrl(value) {
  let url
  try { url = new URL(value) } catch { throw Error('URL_NO_VALIDA') }
  const host = url.hostname.toLowerCase()
  const trusted = ['whatsapp.net', 'whatsapp.com', 'fbcdn.net']
    .some(domain => host === domain || host.endsWith('.' + domain))
  if (!trusted || url.protocol !== 'https:' || url.username || url.password ||
      (url.port && url.port !== '443')) throw Error('URL_NO_AUTORIZADA')
  return url
}

async function download(value, fetcher = fetch) {
  let url = mediaUrl(value)
  const signal = AbortSignal.timeout(TIMEOUT)
  for (let redirects = 0; redirects <= 2; redirects++) {
    const response = await fetcher(url, { redirect: 'manual', signal })
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel().catch(() => {})
      const next = response.headers.get('location')
      if (!next || redirects === 2) throw Error('REDIRECCION_NO_VALIDA')
      url = mediaUrl(new URL(next, url))
      continue
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      const error = Error('DESCARGA_HTTP_' + response.status)
      error.statusCode = response.status
      throw error
    }
    const size = Number(response.headers.get('content-length') || 0)
    if (size > MAX_BYTES || !response.body) {
      await response.body?.cancel().catch(() => {})
      throw Error('IMAGEN_DEMASIADO_GRANDE_O_VACIA')
    }
    const chunks = []
    let total = 0
    try {
      for await (const chunk of response.body) {
        total += chunk.length
        if (total > MAX_BYTES) throw Error('IMAGEN_DEMASIADO_GRANDE')
        chunks.push(Buffer.from(chunk))
      }
    } finally {
      if (total > MAX_BYTES) await response.body?.cancel().catch(() => {})
    }
    if (!total) throw Error('IMAGEN_VACIA')
    return Buffer.concat(chunks, total)
  }
  throw Error('REDIRECCION_NO_VALIDA')
}

async function prepareImage(input) {
  const type = await fileTypeFromBuffer(input)
  if (!type || !['image/jpeg', 'image/png', 'image/webp'].includes(type.mime)) {
    throw Error('FORMATO_NO_ADMITIDO')
  }
  const image = sharp(input, { limitInputPixels: MAX_PIXELS, failOn: 'error', animated: false })
  const meta = await image.metadata()
  if (!meta.width || !meta.height ||
      meta.width * meta.height > MAX_PIXELS || (meta.pages || 1) > 1) {
    throw Error('DIMENSIONES_NO_VALIDAS')
  }
  // Corrige orientación, no aumenta tamaño ni conserva EXIF.
  return image.rotate().resize(MAX_SIDE, MAX_SIDE, {
    fit: 'inside', withoutEnlargement: true
  }).flatten({ background: '#ffffff' }).jpeg({ quality: 92, mozjpeg: true }).toBuffer()
}

async function getImage(conn, chat) {
  for (const variant of ['image', 'preview']) {
    try {
      const url = await deadline(() => conn.profilePictureUrl(chat, variant))
      if (!url) continue
      const image = await prepareImage(await download(url))
      return { image, preview: variant === 'preview' }
    } catch (error) {
      // El preview solo se prueba si el recurso no está disponible.
      // No se insiste ante bloqueo, límite, error de red o URL inválida.
      if (variant === 'image' && absent(error) && !limited(error) &&
          !/privacy|forbidden|not.authorized|permission|blocked/i.test(String(error?.message || ''))) continue
      throw error
    }
  }
  return null
}

async function react(m, emoji) {
  try { await m.react?.(emoji) } catch {}
}

function notice(conn, chat, text) {
  return conn.sendMessage(chat, { text })
}

const handler = async (m, { conn, groupMetadata } = {}) => {
  if (!conn) return
  const chat = String(m.chat || m.key?.remoteJid || '')
  if (!/^\d+(?:-\d+)?@g\.us$/.test(chat)) {
    return m.reply('⚠️ Este comando solo funciona en grupos.')
  }
  if (m.key?.remoteJid && m.key.remoteJid !== chat) return

  const mem = state(conn)
  const key = m.key?.id ? chat + ':' + m.key.id : ''
  if (key && mem.seen.has(key)) return
  if (key) mem.seen.set(key, true)

  let meta = groupMetadata?.id && groupMetadata.id !== chat ? null : groupMetadata
  try {
    if (!coherent(author(m, conn))) {
      return notice(conn, chat, '🔒 Acceso denegado.')
    }

    // Si faltan metadatos y el remitente usa LID, intentamos corroborarlo
    // solamente en el grupo actual. No consultamos otros grupos.
    if (!Array.isArray(meta?.participants) && !author(m, conn).some(id => owners().has(id))) {
      if (mem.pause > Date.now()) return notice(conn, chat, '⏳ Probá más tarde.')
      const raw = author(m, conn)
      if (!raw.some(isLid) && ![...owners()].some(isLid)) {
        return notice(conn, chat, '🔒 Acceso denegado.')
      }
      if (mem.authQueue.size + mem.authQueue.pending >= 3) {
        return notice(conn, chat, '⏳ Probá más tarde.')
      }
      meta = await mem.authQueue.add(() => deadline(() => conn.groupMetadata(chat)))
      if (meta?.id && meta.id !== chat) return notice(conn, chat, '🔒 Acceso denegado.')
    }

    if (!(await authorized(m, conn, meta))) {
      return notice(conn, chat, '🔒 Acceso denegado.')
    }
    if (mem.pause > Date.now()) return notice(conn, chat, '⏳ WhatsApp limitó las consultas. Probá más tarde.')
    if (mem.running.has(chat)) return notice(conn, chat, '⏳ Ya estoy buscando la foto del grupo.')
    if (mem.queue.size + mem.queue.pending >= 6) {
      return notice(conn, chat, '⏳ Hay varias consultas en curso. Probá en un momento.')
    }

    mem.running.add(chat)
    try {
      await mem.queue.add(async () => {
        if (mem.pause > Date.now()) return notice(conn, chat, '⏳ Probá más tarde.')
        if (!(await authorized(m, conn, meta))) return notice(conn, chat, '🔒 Acceso denegado.')
        await react(m, '🖼️')
        const result = await getImage(conn, chat)
        if (!result) {
          await react(m, '❌')
          return notice(conn, chat, '📷 No hay una foto de perfil disponible.')
        }

        if (!meta?.subject) {
          try {
            const data = await deadline(() => conn.groupMetadata(chat), 4500)
            if (!data?.id || data.id === chat) meta = data
          } catch (error) {
            if (limited(error)) mem.pause = Date.now() + RATE_PAUSE
          }
        }
        await conn.sendMessage(chat, {
          image: result.image,
          caption: '╭─〔 🖼️ *FOTO DEL GRUPO* 〕\n' +
            '│ *' + safeSubject(meta?.subject) + '*\n' +
            '│ 📷 ' + (result.preview ? 'Vista previa disponible' : 'Foto de perfil actual') + '\n' +
            '╰──────────────────'
        })
        await react(m, '✅')
      })
    } finally {
      mem.running.delete(chat)
    }
  } catch (error) {
    if (limited(error)) mem.pause = Date.now() + RATE_PAUSE
    const code = status(error)
    // No registra URL firmada, claves ni identificadores personales.
    console.warn('[GPO V2.0] Consulta fallida | estado:', code || 'sin código',
      '| tipo:', /^(?:URL_|IMAGEN_|FORMATO_|DIMENSIONES_|REDIRECCION_|DESCARGA_|TIEMPO_)[A-Z_0-9]+$/.test(String(error?.message))
        ? error.message : String(error?.name || 'Error').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 50))
    await react(m, '❌')
    const text = limited(error)
      ? '⏳ WhatsApp limitó las consultas. Probá más tarde.'
      : [401, 403].includes(code)
        ? '🔒 WhatsApp no permitió acceder a la foto.'
        : absent(error)
          ? '📷 No hay una foto de perfil disponible.'
          : '⚠️ No pude obtener la foto del grupo. Probá más tarde.'
    await notice(conn, chat, text).catch(() => {})
  }
}

handler.command = ['gpo']
handler.help = ['gpo']
handler.tags = ['owner', 'tools']
handler.group = true

export default handler
