/**
 * BANUSER ULTRA V2.4 — NATIVE EDITION | WhatsApp-Bot | Node 24 | ESM
 * .banuser @usuario [motivo] | .unbanuser #ID | .banlist | .clrban
 * Bloquea comandos reconocidos. No expulsa ni borra mensajes.
 * Usa user.banned del handler existente. No requiere modificar handler.js.
 */
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { LRUCache } from 'lru-cache'
import writeFileAtomic from 'write-file-atomic'

const FILE = path.resolve('database', 'banusers.json')
const GUARD = Symbol.for('whatsapp-bot.banuser.guard.v1')
const NATIVE_MARK = 'banuserUltraNative'
let lastUsers = null
let lastSync = 0
let lastSignature = null
const SYNC_MS = 30_000
const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
const cache = new LRUCache({ max: 5000, ttl: 120_000 })
const seen = new LRUCache({ max: 20000, ttl: 600_000 })
// 0 = un aviso por cada comando distinto. Subí a 2500 si querés limitar avisos rápidos.
const NOTICE_COOLDOWN_MS = 0
const notices = new LRUCache({ max: 5000, ttl: Math.max(1, NOTICE_COOLDOWN_MS) })
const NO_REASON = 'Sin motivo especificado'
const lines = [
  'El bot no está de tu lado hoy. Probá con otro comando… te va a dar lo mismo. 😼',
  'Te cerraron el boliche. Ni con tres puntos más te dejan entrar. 😂',
  'La puerta de comandos está cerrada. El teclado no tiene llave. 🔐',
  'Tremenda insistencia, pero el acceso sigue en cero. 🥱',
  'Podés escribir todos los comandos que quieras: ninguno va a pasar. 😏',
  'El bot leyó tu comando y le puso un gigantesco NO. 🗿',
  'Hoy no hay servicio de comandos para vos. Siguiente. 🚪',
  'Ni reiniciar WhatsApp te arregla este bloqueo. 😹',
  'Comando recibido, permiso rechazado. El sistema no negocia. 🫡',
  'El acceso tiene candado. Guardá los trucos para otro día. 🔒'
]
const uniq = values => [...new Set(values.filter(Boolean))]
const domain = id => id.split('@')[1]
const number = id => id.split('@')[0]
const isPN = id => domain(id) === 's.whatsapp.net'
const group = chat => typeof chat === 'string' && chat.endsWith('@g.us')
const jid = value => {
  const raw = String(value ?? '').trim()
  const match = /^(\d{1,30})(?::\d+)?@(s\.whatsapp\.net|c\.us|lid)$/i.exec(raw)
  if (match) {
    const d = match[2].toLowerCase()
    if (d !== 'lid' && (match[1].length < 5 || match[1].length > 15)) return ''
    return match[1] + '@' + (d === 'c.us' ? 's.whatsapp.net' : d)
  }
  if (/^\+?[1-9]\d{4,14}$/.test(raw)) return raw.replace(/^\+/, '') + '@s.whatsapp.net'
  return ''
}
const idLabel = id => '#' + String(id).padStart(4, '0')
const human = ids => {
  const pn = ids.find(isPN)
  return pn ? '+' + number(pn) : (ids[0] || 'Identidad pendiente')
}
const clean = value => String(value ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/[*_`~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 180)
const date = value => new Intl.DateTimeFormat('es-UY', {
  timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'short'
}).format(new Date(value))
const chatOf = m => m.chat || m.key?.remoteJid
const rawSender = m => jid(m.key?.participant || (group(chatOf(m)) ? '' : m.key?.remoteJid) || m.sender)
const trustedAlt = (primary, alt) => {
  const a = jid(alt)
  return a && primary && domain(a) !== domain(primary) ? a : ''
}
function validTime(x) {
  return typeof x === 'string' && Number.isFinite(Date.parse(x))
}
function read() {
  let d
  try { d = JSON.parse(fs.readFileSync(FILE, 'utf8')) }
  catch (e) {
    if (e.code === 'ENOENT') return { version: 1, nextId: 1, entries: [] }
    throw e
  }
  if (d?.version !== 1 || !Number.isSafeInteger(d.nextId) || d.nextId < 1 || !Array.isArray(d.entries)) {
    throw new Error('Formato de banusers.json inválido')
  }
  const keys = new Set()
  const users = new Set()
  for (const entry of d.entries) {
    if (!Number.isSafeInteger(entry?.id) || entry.id <= 0 || entry.id >= d.nextId ||
      keys.has(entry.id) || !Array.isArray(entry.ids) || entry.ids.length < 1 ||
      entry.ids.length > 2 || new Set(entry.ids.map(domain)).size !== entry.ids.length ||
      entry.ids.some(id => typeof id !== 'string' || jid(id) !== id || users.has(id)) ||
      typeof entry.reason !== 'string' || entry.reason.length > 180 ||
      !validTime(entry.createdAt) || !Number.isSafeInteger(entry.attempts) || entry.attempts < 0 ||
      (entry.lastAttemptAt !== null && !validTime(entry.lastAttemptAt))) {
      throw new Error('Registro de banuser inválido')
    }
    keys.add(entry.id)
    entry.ids.forEach(id => users.add(id))
  }
  return d
}
function save(d) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  writeFileAtomic.sync(FILE, JSON.stringify(d, null, 2) + '\n', { mode: 0o600 })
}
function find(d, ids) {
  const found = d.entries.filter(e => e.ids.some(id => ids.includes(id)))
  if (found.length > 1) throw new Error('Identidades en conflicto; no se modificó la lista')
  return found[0]
}
function memberIds(p) {
  return uniq([p?.id, p?.jid, p?.lid, p?.phoneNumber, p?.pn].map(jid))
}
function ownerGroups(conn) {
  const raw = Array.isArray(global.owner) ? global.owner : []
  const owners = raw.map(e => [jid(Array.isArray(e) ? e[0] : (e?.id || e))])
  owners.push(memberIds(conn?.user))
  return owners.map(ids => uniq(ids)).filter(ids => ids.length)
}
function ownerIds(conn) {
  return uniq(ownerGroups(conn).flat())
}
function timeout(p, ms = 650) {
  let timer
  return Promise.race([
    Promise.resolve(p),
    new Promise(resolve => { timer = setTimeout(() => resolve(null), ms) })
  ]).finally(() => clearTimeout(timer))
}
async function mapId(conn, primary) {
  const key = String(conn?.user?.id || '') + ':' + primary
  if (cache.has(key)) return cache.get(key)
  let alt = ''
  try {
    const mapping = conn?.signalRepository?.lidMapping
    const method = isPN(primary) ? 'getLIDForPN' : 'getPNForLID'
    if (typeof mapping?.[method] === 'function') {
      const value = await timeout(mapping[method](primary))
      alt = trustedAlt(primary, value)
    }
  } catch {}
  cache.set(key, alt, alt ? { ttl: 600_000 } : { ttl: 15_000 })
  return alt
}
function rowsOf(ctx) {
  const lists = [ctx?.rawMetadata?.participants, ctx?.groupMetadata?.participants, ctx?.participants]
  return lists.filter(Array.isArray).flat()
}
async function resolve(primary, alternates, ctx, useMapping = true) {
  if (!primary) return []
  const candidates = uniq(alternates.map(a => trustedAlt(primary, a)))
  for (const p of rowsOf(ctx)) {
    const ids = memberIds(p)
    if (ids.includes(primary)) candidates.push(...ids.map(a => trustedAlt(primary, a)).filter(Boolean))
  }
  const known = uniq(candidates)
  // Una relación contradictoria no se adivina ni se aprende.
  if (known.length > 1) return [primary]
  if (known.length === 1) return [primary, known[0]]
  if (useMapping) {
    const alt = await mapId(ctx.conn, primary)
    if (alt) return [primary, alt]
  }
  return [primary]
}
async function targetContext(ctx, chat) {
  if (rowsOf(ctx).length || !group(chat)) return ctx
  try {
    const metadata = await timeout(ctx.conn.groupMetadata(chat), 1800)
    return { ...ctx, groupMetadata: metadata }
  } catch { return ctx }
}
function senderAlternates(m, primary, ctx) {
  // No se toma m.sender como número alternativo: algunos serializadores
  // convierten un LID en un falso PN cambiando solamente el dominio.
  const key = m.key || {}
  const raw = group(chatOf(m)) ? key.participantAlt : key.remoteJidAlt
  return [trustedAlt(primary, raw), trustedAlt(primary, ctx?.resolvedSender)]
}
function mentionsOf(m) {
  const ctx = m.msg?.contextInfo || m.message?.extendedTextMessage?.contextInfo
  return uniq([...(m.mentionedJid || []), ...(ctx?.mentionedJid || [])].map(jid))
}
function parseTarget(m, text, allowListId) {
  let rest = String(text || '').trim()
  const mention = mentionsOf(m)[0]
  if (mention) {
    const pattern = new RegExp('^@' + number(mention) + '(?:\\s+|$)')
    // Los serializadores pueden mostrar el PN en texto y entregar un LID.
    rest = rest.replace(pattern, '').replace(/^@\d+\s*/, '').trim()
    return { primary: mention, alternates: [], reason: rest }
  }
  // Con una referencia explícita tiene prioridad sobre la cita.
  const first = rest.split(/\s+/)[0] || ''
  if (allowListId && /^#?\d{1,9}$/.test(first)) {
    return { listId: Number(first.replace(/^#/, '')), reason: rest.slice(first.length).trim() }
  }
  if (/^\+?\d{5,15}$/.test(first) || /^\d+(?::\d+)?@(lid|s\.whatsapp\.net|c\.us)$/i.test(first)) {
    // En unbanuser, un número sin + se interpreta como ID (si no es JID).
    if (!allowListId || first.startsWith('+') || first.includes('@')) {
      const explicit = jid(first)
      if (explicit) return { primary: explicit, alternates: [], reason: rest.slice(first.length).trim() }
    }
  }
  if (allowListId && /^\d+$/.test(first)) return null
  const q = m.quoted
  const primary = jid(q?.key?.participant || q?.participant || q?.sender)
  if (primary) {
    return { primary, alternates: [q?.key?.participantAlt, q?.participantAlt], reason: rest }
  }
  return null
}
function mergeIds(entry, ids) {
  const all = uniq([...entry.ids, ...ids])
  if (new Set(all.map(domain)).size !== all.length || all.length > 2) return false
  if (all.length === entry.ids.length) return false
  entry.ids = all
  return true
}
async function protect(ids, ctx) {
  const groups = ownerGroups(ctx.conn)
  if (ctx.actorIds?.length) groups.push(ctx.actorIds)
  // Basta un dominio comparable por cada identidad protegida, no por cada alias.
  for (const protectedIds of groups) {
    if (ids.some(id => protectedIds.includes(id))) return 'protected'
    if (ids.some(id => protectedIds.some(p => domain(id) === domain(p)))) continue
    const known = await resolve(protectedIds[0], protectedIds.slice(1), ctx)
    if (ids.some(id => known.includes(id))) return 'protected'
    if (!ids.some(id => known.some(p => domain(id) === domain(p)))) return 'unknown'
  }
  return 'ok'
}
// ============================================================
// BLOQUEO NATIVO — mismas comprobaciones que ya tiene handler.js
// ============================================================

function nativeUsers() {
  const data = global.db?.data
  if (!data || typeof data !== 'object') return null
  if (!data.users || typeof data.users !== 'object') data.users = {}
  return data.users
}
function snapshot(u, key) {
  return hasOwn(u, key) ? { exists: true, value: u[key] } : { exists: false }
}
function restore(u, key, old) {
  if (old?.exists) u[key] = old.value
  else delete u[key]
}
function nativeKeys(users, ids, includeExisting = false, m = null) {
  const raw = [m?.key?.participant, m?.key?.remoteJid, m?.sender].filter(x =>
    typeof x === 'string' && ids.includes(jid(x))
  )
  const existing = includeExisting
    ? Object.keys(users).filter(key => ids.includes(jid(key)))
    : []
  return uniq([...ids, ...raw, ...existing])
}
// El número visible puede volver a empezar cuando la lista queda vacía.
// La generación interna distingue sanciones antiguas con el mismo número.
function entryGeneration(entry) {
  return entry.generation || entry.createdAt
}
function resetNumbering(d) {
  if (d.entries.length) return false
  d.nextId = 1
  seen.clear()
  notices.clear()
  return true
}
function applyNative(entry, key, users) {
  if (!jid(key)) return
  let u = users[key]
  if (!u || typeof u !== 'object') {
    // El dispatcher completará las demás propiedades en el primer mensaje.
    u = users[key] = {}
  }
  let mark = u[NATIVE_MARK]
  if (mark && (mark.id !== entry.id ||
      (mark.generation && mark.generation !== entryGeneration(entry)))) {
    releaseNativeUser(u, mark)
    mark = u[NATIVE_MARK]
  }
  if (!mark) {
    mark = {
      id: entry.id,
      generation: entryGeneration(entry),
      banned: snapshot(u, 'banned'),
      reason: snapshot(u, 'bannedReason'),
      antispam: snapshot(u, 'antispam'),
      ownsReason: u.banned !== true,
      appliedReason: null,
      appliedAntispam: null
    }
    u[NATIVE_MARK] = mark
  }
  if (!mark.generation) mark.generation = entryGeneration(entry)
  // Si otro sistema cambió el motivo mientras estaba bloqueado, no lo
  // sobrescribimos. Al liberar, conservamos ese bloqueo independiente.
  if (mark.ownsReason && mark.appliedReason !== null &&
      u.bannedReason !== mark.appliedReason && String(u.bannedReason || '').trim()) {
    mark.ownsReason = false
  }
  u.banned = true
  if (mark.ownsReason) {
    mark.appliedReason = 'BANUSER ' + idLabel(entry.id) + ' · ' + entry.reason
    u.bannedReason = mark.appliedReason
  }
  // En el handler del usuario, antispam > 2 detiene el comando antes
  // del viejo mensaje de ban. El aviso propio se envía desde before.
  // Guardamos el valor anterior y solo restauramos el que escribimos.
  if (!(typeof u.antispam === 'number' && u.antispam > 2)) {
    if (mark.appliedAntispam !== null && u.antispam !== mark.appliedAntispam) {
      mark.antispam = snapshot(u, 'antispam')
    }
    u.antispam = 3
    mark.appliedAntispam = 3
  }
}
// Los motivos escritos por BANUSER tienen una firma propia. Permite
// reparar flags antiguos aun si se perdió el objeto banuserUltraNative.
function nativeBanId(u) {
  const match = /^BANUSER #([0-9]{4,}) · /.exec(String(u?.bannedReason || ''))
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}
function releaseNativeUser(u, mark) {
  if (!mark || typeof mark !== 'object') return false
  const brandedId = nativeBanId(u)
  const emptyReason = !String(u.bannedReason || '').trim()
  // No liberar un bloqueo distinto que haya establecido otro plugin.
  if (mark.ownsReason && mark.appliedReason !== null &&
      (u.bannedReason === mark.appliedReason ||
       brandedId === mark.id || emptyReason)) {
    if (u.banned === true) restore(u, 'banned', mark.banned)
    restore(u, 'bannedReason', mark.reason)
  }
  if (mark.appliedAntispam !== null && u.antispam === mark.appliedAntispam) {
    restore(u, 'antispam', mark.antispam)
  }
  delete u[NATIVE_MARK]
  return true
}
function repairLegacyNative(u, active, key = '') {
  if (!u || typeof u !== 'object') return false
  const id = nativeBanId(u)
  if (id === null) return false
  const entry = active.get(id)
  // Una sanción con número reutilizado no protege una marca del usuario
  // anterior. La identidad y el motivo deben coincidir con la activa.
  if (entry && (!key || entry.ids.includes(jid(key))) &&
      u.bannedReason === 'BANUSER ' + idLabel(entry.id) + ' · ' + entry.reason) return false
  u.banned = false
  delete u.bannedReason
  if (u.antispam === 3) u.antispam = 0
  return true
}
function repairOrphanNative(u, active, key) {
  if (!u || typeof u !== 'object') return false
  let repaired = false
  const mark = u[NATIVE_MARK]
  const entry = mark ? active.get(mark.id) : null
  if (mark && (!entry || !entry.ids.includes(jid(key)) ||
      (mark.generation && mark.generation !== entryGeneration(entry)))) {
    repaired = releaseNativeUser(u, mark)
  }
  if (!u[NATIVE_MARK]) repaired = repairLegacyNative(u, active, key) || repaired
  return repaired
}
function listSignature(d) {
  return d.nextId + ':' + d.entries.map(e => e.id + '=' + entryGeneration(e) + '=' + e.ids.join(',')).join('|')
}
function repairCurrentSender(d, m, ids) {
  const users = nativeUsers()
  if (!users) return
  const active = new Map(d.entries.map(e => [e.id, e]))
  for (const key of nativeKeys(users, ids, false, m)) {
    repairOrphanNative(users[key], active, key)
  }
}
function syncEntry(entry, ids = entry.ids, m = null, includeExisting = false) {
  const users = nativeUsers()
  if (!users) return false
  for (const key of nativeKeys(users, ids, includeExisting, m)) applyNative(entry, key, users)
  return true
}
function releaseEntry(entry) {
  const users = nativeUsers()
  if (!users) return 0
  let repaired = 0
  for (const u of Object.values(users)) {
    if (!u || typeof u !== 'object') continue
    let changed = false
    if (u[NATIVE_MARK]?.id === entry.id) {
      changed = releaseNativeUser(u, u[NATIVE_MARK])
    }
    if (!u[NATIVE_MARK] && nativeBanId(u) === entry.id) {
      changed = repairLegacyNative(u, new Map()) || changed
    }
    if (changed) repaired++
  }
  return repaired
}
function reconcileNative(d, force = false, conn = null) {
  const users = nativeUsers()
  if (!users) return 0
  const now = Date.now()
  const signature = listSignature(d)
  // Si cambia la lista, reconciliar inmediatamente; no esperar los 30 s.
  if (!force && lastUsers === users && signature === lastSignature &&
      now - lastSync < SYNC_MS) return 0
  const active = new Map(d.entries.map(e => [e.id, e]))
  let repaired = 0
  for (const [key, u] of Object.entries(users)) {
    if (repairOrphanNative(u, active, key)) repaired++
  }
  const owners = conn ? ownerIds(conn) : []
  for (const entry of d.entries) {
    if (entry.ids.some(id => owners.includes(id))) repaired += releaseEntry(entry)
    else syncEntry(entry, entry.ids, null, true)
  }
  lastUsers = users
  lastSignature = signature
  lastSync = now
  return repaired
}

// Reconoce los comandos igual que el dispatcher habitual, incluyendo
// customPrefix (comandos sin punto) y los prefijos configurados.
function regexExec(re, value) {
  try {
    // La copia evita modificar lastIndex de los RegExp de otros plugins.
    return new RegExp(re.source, re.flags).exec(value)
  } catch { return null }
}
function prefixMatch(prefix, text) {
  const ps = Array.isArray(prefix) ? prefix : [prefix]
  for (const p of ps) {
    const match = p instanceof RegExp
      ? regexExec(p, text)
      : typeof p === 'string' && p && text.includes(p) ? [p] : null
    if (match?.[0]) return match[0]
  }
  return ''
}
function supportedCommand(m, conn) {
  const text = typeof m.text === 'string' ? m.text : ''
  if (!text) return null
  for (const plugin of Object.values(global.plugins || {})) {
    if (typeof plugin !== 'function' || plugin.disabled ||
        (!global.opts?.restrict && plugin.tags?.includes('admin'))) continue
    const usedPrefix = prefixMatch(plugin.customPrefix || conn.prefix || global.prefix, text)
    if (!usedPrefix) continue
    const command = (text.replace(usedPrefix, '').trim().split(/\s+/)[0] || '').toLowerCase()
    const commands = Array.isArray(plugin.command) ? plugin.command : [plugin.command]
    if (commands.some(c => c instanceof RegExp ? Boolean(regexExec(c, command)) : c === command)) {
      return { command: command || usedPrefix.trim(), usedPrefix }
    }
  }
  return null
}

// ============================================================
// AVISOS INDEPENDIENTES DEL ORDEN DE LOS PLUGINS
// ============================================================

// El dispatcher nativo puede retornar por user.antispam antes de llegar
// a handler.before. Escuchar upsert también, sin tocar handler.js ni
// reemplazar su listener. Ambos caminos comparten el mismo guard/seen.
const NOTICE_LINK = Symbol.for('whatsapp-bot.banuser.notice-listener.v1')
const noticeRegistry = globalThis[NOTICE_LINK] || {
  emitters: new WeakMap(),
  dispatch: null,
  attachAll: null,
  timer: null
}
globalThis[NOTICE_LINK] = noticeRegistry

function noticePluginActive() {
  return Object.values(global.plugins || {}).some(p =>
    p === handler && !p.disabled)
}

function incomingText(raw) {
  if (typeof raw?.text === 'string' && raw.text.trim()) return raw.text
  if (typeof raw?.body === 'string' && raw.body.trim()) return raw.body
  let node = raw?.message
  // Solo envoltorios normales. No descargar medios ni abrir view-once.
  for (let i = 0; i < 8 && node && typeof node === 'object'; i++) {
    const items = [
      node.conversation,
      node.extendedTextMessage?.text,
      node.imageMessage?.caption,
      node.videoMessage?.caption,
      node.documentMessage?.caption
    ]
    const text = items.find(v => typeof v === 'string' && v.trim())
    if (text) return text
    node = node.ephemeralMessage?.message || node.documentWithCaptionMessage?.message
  }
  return ''
}

function allowedNoticeConnection(conn, chat) {
  const opts = global.opts || {}
  if (opts.nyimak || opts.self || opts.swonly) return false
  const data = global.db?.data?.chats?.[chat]
  const own = jid(conn?.user?.jid || conn?.user?.id)
  if (data?.primaryBot && jid(data.primaryBot) !== own) return false
  const main = jid(global.conn?.user?.jid || global.conn?.user?.id)
  if (data?.antiLag === true && own !== main) {
    const allowed = Array.isArray(data.per) ? data.per.map(jid) : []
    if (!allowed.includes(own)) return false
  }
  return true
}
function dispatcherBotMessage(m) {
  const id = String(m.key?.id || m.id || '')
  return m.isBaileys || id.startsWith('NJX-') ||
    (id.startsWith('BAE5') && id.length === 16) ||
    (id.startsWith('B24E') && id.length === 20)
}
async function observeUpsert(conn, update) {
  // No repetir avisos por sincronización del historial o plugins retirados.
  if (!noticePluginActive() || (update?.type && update.type !== 'notify') ||
      !Array.isArray(update?.messages) || !nativeUsers()) return
  for (const raw of update.messages) {
    try {
      if (!raw || raw.key?.fromMe || raw.fromMe || dispatcherBotMessage(raw)) continue
      const chat = raw.key?.remoteJid || raw.chat
      if (!group(chat) || !allowedNoticeConnection(conn, chat)) continue
      const text = incomingText(raw)
      if (!text || !raw.key?.id) continue
      // No modificar raw: pertenece también al dispatcher del bot.
      const m = { ...raw, chat, isGroup: true, text }
      const matched = supportedCommand(m, conn)
      if (!matched) continue
      const metadata = conn.chats?.[chat]?.metadata || null
      await banUserGuard(m, {
        ...matched, conn, rawMetadata: metadata,
        groupMetadata: metadata, participants: metadata?.participants || []
      })
    } catch (e) {
      console.error('[BANUSER] Aviso de entrada:', e?.message || String(e))
    }
  }
}
function connectNoticeListener(conn) {
  const ev = conn?.ev
  if (!ev || typeof ev.on !== 'function' || typeof conn.sendMessage !== 'function') return false
  // Un listener por emisor; al recargar el plugin, el listener anterior
  // invoca la función nueva del registro global, sin duplicación.
  const previous = noticeRegistry.emitters.get(ev)
  if (previous) {
    previous.conn = conn
    return true
  }
  const state = { conn }
  const onUpsert = update => {
    Promise.resolve(noticeRegistry.dispatch?.(state.conn, update))
      .catch(e => console.error('[BANUSER] Avisos:', e?.message || String(e)))
  }
  try {
    ev.on('messages.upsert', onUpsert)
    noticeRegistry.emitters.set(ev, state)
    console.log('[BANUSER V2.4] Avisos vinculados a messages.upsert.')
    return true
  } catch (e) {
    console.error('[BANUSER] No pude vincular avisos:', e?.message || String(e))
    return false
  }
}
function startNoticeListener() {
  noticeRegistry.dispatch = observeUpsert
  noticeRegistry.attachAll = () => {
    if (!noticePluginActive()) return
    connectNoticeListener(global.conn)
    if (Array.isArray(global.conns)) {
      for (const conn of global.conns) connectNoticeListener(conn)
    }
  }
  // conn puede haberse creado antes o después de la importación.
  connectNoticeListener(global.conn)
  if (!noticeRegistry.timer) {
    noticeRegistry.timer = setInterval(() => noticeRegistry.attachAll?.(), 2500)
    if (typeof noticeRegistry.timer.unref === 'function') noticeRegistry.timer.unref()
  }
}

function label(ids, ctx) {
  // Mención real únicamente cuando existe una identidad en el grupo actual.
  const p = rowsOf(ctx).find(row => memberIds(row).some(id => ids.includes(id)))
  const visible = jid(p?.id || p?.jid)
  if (visible && ids.includes(visible)) return { text: '@' + number(visible), mentions: [visible] }
  return { text: human(ids), mentions: [] }
}
async function say(conn, chat, text, mentions = []) {
  return conn.sendMessage(chat, { text, ...(mentions.length ? { mentions } : {}) })
}
function header(title) { return '╭──〔 ' + title + ' 〕──╮\n╰━━━━━━━━━━━━━━━━━━╯' }

export async function banUserGuard(m, ctx) {
  if (!m) return false
  const chat = chatOf(m)
  if (!chat || !ctx?.conn) return false
  const primary = rawSender(m)
  if (!primary) return false
  // Si una cuenta pasó a ser owner mientras tenía una sanción, liberar
  // exclusivamente las marcas de BANUSER. No tocar otras sanciones.
  if (m.key?.fromMe || m.fromMe || ctx.isROwner || ctx.isOwner || ownerIds(ctx.conn).includes(primary)) {
    const users = nativeUsers()
    if (users) {
      const ids = await resolve(primary, senderAlternates(m, primary, ctx), ctx, false)
      const marks = new Set(nativeKeys(users, ids, true, m)
        .map(key => users[key]?.[NATIVE_MARK]?.id).filter(Number.isSafeInteger))
      for (const id of marks) releaseEntry({ id })
      try { repairCurrentSender(read(), m, ids) } catch {}
    }
    return false
  }
  try {
    let d = read()
    reconcileNative(d, false, ctx.conn)
    if (!d.entries.length) {
      const ids = await resolve(primary, senderAlternates(m, primary, ctx), ctx, false)
      // Volver a leer, pues pudo haberse agregado un ban durante resolve.
      d = read()
      if (!d.entries.length) {
        repairCurrentSender(d, m, ids)
        return false
      }
    }
    const owners = ownerIds(ctx.conn)
    if (owners.includes(primary)) return false
    const needMapping = d.entries.some(e => e.ids.some(id => domain(id) !== domain(primary))) ||
      owners.some(id => domain(id) !== domain(primary))
    const ids = await resolve(primary, senderAlternates(m, primary, ctx), ctx, needMapping)
    if (ids.some(id => owners.includes(id))) {
      const managed = nativeUsers()
      if (managed) {
        const marks = new Set(nativeKeys(managed, ids, true, m)
          .map(key => managed[key]?.[NATIVE_MARK]?.id).filter(Number.isSafeInteger))
        for (const id of marks) releaseEntry({ id })
      }
      return false
    }
    // No await entre la última lectura, la modificación y escritura atómica.
    d = read()
    let entry
    try { entry = find(d, ids) } catch { entry = find(d, [primary]) }
    if (!entry) {
      repairCurrentSender(d, m, ids)
      return false
    }
    // El bloqueo nativo es el que realmente corta el dispatcher sin
    // modificar handler.js. Aprender y aplicar todos los alias seguros.
    const safeIds = uniq([...entry.ids, ...ids.filter(id => !d.entries.some(e => e.id !== entry.id && e.ids.includes(id)))])
    if (new Set(safeIds.map(domain)).size === safeIds.length) syncEntry(entry, safeIds, m)
    else syncEntry(entry, entry.ids, m)
    const msgId = m.key?.id || m.id
    const key = msgId ? chat + ':' + entryGeneration(entry) + ':' + msgId : ''
    if (key && seen.has(key)) return true
    // El ban ya está confirmado. Una falla al contar o avisar jamás ejecuta el comando.
    if (key) seen.set(key, true)
    console.log('[BANUSER] Comando bloqueado:', idLabel(entry.id), ctx.command || '(comando)')
    try {
      const otherIds = ids.filter(id => !d.entries.some(e => e.id !== entry.id && e.ids.includes(id)))
      if (otherIds.includes(primary)) mergeIds(entry, otherIds)
      entry.attempts = Math.min(Number.MAX_SAFE_INTEGER, entry.attempts + 1)
      entry.lastAttemptAt = new Date().toISOString()
      save(d)
    } catch (e) { console.error('[BANUSER] Registro de intento:', e.message) }
    if (!group(chat)) return true
    const throttle = chat + ':' + entryGeneration(entry)
    if (NOTICE_COOLDOWN_MS > 0) {
      if (notices.has(throttle)) return true
      notices.set(throttle, true)
    }
    const target = jid(m.key?.participant) || primary
    const banNo = idLabel(entry.id)
    const line = lines[(entry.attempts - 1 + lines.length) % lines.length]
    try {
      await say(ctx.conn, chat,
        '🚷 *ACCESO DENEGADO*\n\n@' + number(target) + ', ' + line +
        '\n\n🆔 Bloqueo ' + banNo + ' · 🚫 Comando rechazado.', [target])
    } catch (e) { console.error('[BANUSER] No se pudo enviar el aviso:', e?.message || String(e)) }
    return true
  } catch (e) {
    console.error('[BANUSER] No se pudo consultar la base:', e.message)
    // Sin un registro verificable no se bloquea a una persona por error.
    return false
  }
}

const handler = async (m, extra) => {
  const { conn, isROwner, command, text, usedPrefix = '.' } = extra
  connectNoticeListener(conn)
  const chat = chatOf(m)
  if (!group(chat)) return
  try {
    if (!nativeUsers()) return say(conn, chat, '⚠️ La base del bot no está disponible. Probá nuevamente.')
    const actor = rawSender(m)
    const actorIds = await resolve(actor, senderAlternates(m, actor), extra,
      isROwner !== true && !m.key?.fromMe)
    const root = isROwner === true || m.key?.fromMe ||
      actorIds.some(id => ownerIds(conn).includes(id))
    if (!root) return say(conn, chat, '⛔ No tenés permiso para administrar estos bloqueos.')
    if (command === 'clrban') {
      const d = read()
      const users = nativeUsers()
      if (!users) return say(conn, chat, '⚠️ La base del bot no está disponible.')

      const total = d.entries.length
      // Primero guardar la lista vacía. Si falla el disco, no tocar
      // los permisos. La lista vacía reinicia la numeración visible.
      d.entries = []
      resetNumbering(d)
      save(d)

      // Reparar todos los flags de BANUSER, incluidas marcas sin entrada
      // y razones antiguas cuyo objeto auxiliar se perdió.
      const repaired = reconcileNative(d, true, conn)
      seen.clear()
      notices.clear()

      return say(conn, chat,
        '🧹 *BANLIST LIMPIA*\n\n' +
        '🔓 Bloqueos retirados: *' + total + '*\n' +
        '🛠️ Registros de acceso reparados: *' + repaired + '*\n' +
        '📋 Bloqueos activos: *0*\n\n' +
        '✅ Se eliminaron todas las sanciones de BANUSER.')
    }
    if (command === 'banlist') {
      const d = read()
      const repaired = reconcileNative(d, true, conn)
      if (!d.entries.length && d.nextId !== 1) {
        resetNumbering(d)
        save(d)
      }
      if (!d.entries.length) return say(conn, chat,
        header('📋 *BANLIST*') + '\n\n🟢 No hay usuarios bloqueados.' +
        (repaired ? '\n🛠️ Registros de acceso reparados: *' + repaired + '*.' : ''))
      const rows = d.entries.slice().sort((a, b) => a.id - b.id).map(e =>
        idLabel(e.id) + ' · ' + human(e.ids) + '\n' +
        '📝 ' + e.reason + '\n' +
        '📅 ' + date(e.createdAt) + ' · ⛔ Intentos: ' + e.attempts
      )
      const body = header('📋 *BANLIST*') + '\n\n' +
        '🔒 Bloqueados: *' + d.entries.length + '*\n' +
        '🚫 Intentos acumulados: *' + d.entries.reduce((sum, e) => sum + e.attempts, 0) + '*\n\n' +
        rows.join('\n\n') + '\n\n🔓 Para liberar: ' + usedPrefix + 'unbanuser #ID' + '\n🧹 Limpiar todo: ' + usedPrefix + 'clrban'
      if (body.length <= 3800) return say(conn, chat, body)
      return conn.sendMessage(chat, {
        document: Buffer.from(body.replace(/\*/g, ''), 'utf8'),
        mimetype: 'text/plain', fileName: 'banlist.txt',
        caption: '📋 *BANLIST* · ' + d.entries.length + ' bloqueados. Lista completa en un único archivo.'
      })
    }
    const unban = command === 'unbanuser'
    const parsed = parseTarget(m, text, unban)
    if (!parsed) return say(conn, chat, unban
      ? '🔓 Uso: ' + usedPrefix + 'unbanuser #0001\nTambién podés mencionar, citar o usar +número.'
      : '🔒 Uso: ' + usedPrefix + 'banuser @usuario motivo\nTambién podés citar o usar +número.')
    const ctx = { ...(await targetContext(extra, chat)), actorIds }
    const ids = parsed.listId !== undefined ? [] : await resolve(parsed.primary, parsed.alternates, ctx)
    if (!unban) {
      const protection = await protect(ids, ctx)
      if (protection === 'protected') return say(conn, chat, '🛡️ Esa cuenta está protegida y no puede ser bloqueada.')
      if (protection === 'unknown') return say(conn, chat, '⚠️ No pude verificar la identidad. Probá con el número internacional o citá un mensaje con identidad verificable.')
    }
    const d = read()
    reconcileNative(d, true, conn)
    const existing = parsed.listId !== undefined ? d.entries.find(e => e.id === parsed.listId) : find(d, ids)
    if (unban) {
      if (!existing) return say(conn, chat, '⚠️ No hay un bloqueo activo con esa referencia. Consultá ' + usedPrefix + 'banlist.')
      d.entries = d.entries.filter(e => e.id !== existing.id)
      resetNumbering(d)
      save(d)
      releaseEntry(existing)
      if (!d.entries.length) reconcileNative(d, true, conn)
      const t = label(existing.ids, ctx)
      return say(conn, chat,
        header('🔓 *BANUSER · LIBERADO*') + '\n\n' +
        '👤 Usuario: ' + t.text + '\n🆔 Registro: *' + idLabel(existing.id) +
        '*\n📊 Intentos rechazados: *' + existing.attempts +
        '*\n\n✅ Acceso restablecido. Ya puede usar los comandos del bot.', t.mentions)
    }
    if (existing) {
      syncEntry(existing, existing.ids, null, true)
      return say(conn, chat, '⚠️ Ese usuario ya está bloqueado. Registro: *' + idLabel(existing.id) + '*.')
    }
    // Migra una lista anterior ya vacía cuyo contador quedó en 2, 3, etc.
    resetNumbering(d)
    if (d.nextId >= Number.MAX_SAFE_INTEGER) throw new Error('Límite de registros alcanzado')
    const entry = {
      id: d.nextId++, generation: randomUUID(), ids, reason: clean(parsed.reason) || NO_REASON,
      createdAt: new Date().toISOString(), by: rawSender(m) || null,
      attempts: 0, lastAttemptAt: null
    }
    d.entries.push(entry)
    save(d)
    syncEntry(entry, ids, null, true)
    const t = label(ids, ctx)
    return say(conn, chat,
      header('⛔ *BANUSER · BLOQUEADO*') + '\n\n' +
      '👤 Usuario: ' + t.text + '\n🆔 Registro: *' + idLabel(entry.id) + '*\n' +
      '📝 Motivo: ' + entry.reason + '\n📅 Fecha: ' + date(entry.createdAt) +
      '\n\n🔒 Acceso a los comandos suspendido en todos los grupos.\n' +
      '📌 Puede seguir hablando normalmente.', t.mentions)
  } catch (e) {
    console.error('[BANUSER]', e.message)
    return say(conn, chat, '❌ No pude completar la operación. Revisá la consola y database/banusers.json.').catch(() => {})
  }
}

// Este hook debe cargarse temprano. Retornar true en before solo salta
// ESTE plugin; la propiedad nativa user.banned es la que impide que
// los demás ejecuten sus comandos.
handler.before = async function (m, ctx = {}) {
  const conn = ctx.conn || this
  if (!m || !conn || m.isBaileys) return false
  connectNoticeListener(conn)
  try {
    const users = nativeUsers()
    if (!users) return false
    if (lastUsers !== users || Date.now() - lastSync >= SYNC_MS) reconcileNative(read(), false, conn)
    const matched = supportedCommand(m, conn)
    if (!matched) return false
    return await banUserGuard(m, { ...ctx, ...matched, conn, rawMetadata: conn.chats?.[chatOf(m)]?.metadata })
  } catch (e) {
    console.error('[BANUSER] Filtro nativo:', e.message)
    return false
  }
}

// Conserva compatibilidad si se instaló anteriormente un handler con guard.
// La deduplicación evita un segundo aviso por el mismo mensaje.
globalThis[GUARD] = banUserGuard
console.log('[BANUSER V2.4] Bloqueo nativo preparado. Sin modificar handler.js.')
handler.help = ['banuser', 'unbanuser', 'banlist', 'clrban']
handler.tags = ['owner']
handler.command = /^(banuser|unbanuser|banlist|clrban)$/i
handler.group = true
// Permiso root comprobado internamente para soportar PN/LID.

startNoticeListener()

export default handler
