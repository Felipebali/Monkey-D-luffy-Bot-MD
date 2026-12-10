// 📂 plugins/propietario-listanegra.js
// 🤖 WHATSAPP-BOT — BLACKLIST V4.1 GLOBAL PN/LID
// ✅ Número, mención, cita y LID
// ✅ Bloqueo sin presencia en el grupo actual
// ✅ Moderación global en grupos autorizados
// ✅ Protección de owners, bot y creadores
// ✅ Base de datos permanente
// ✅ Antispam y protección 429
// 🚫 Sin privados

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const FILE = path.resolve('./database/blacklist.json')
const INTERVALO = 1800
const AVISOS = true
const REACCIONES = true
const PAUSA_429 = 15 * 60 * 1000
const ANTISPAM = 15000

const KEY = Symbol.for('whatsapp-bot.blacklist.v41')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    busy: false,
    pausa: 0,
    ultima: 0,
    auto: new Map(),
    denegados: new Map(),
    avisosAuto: new Map()
  }
}

const mem = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

const grupo = jid =>
  typeof jid === 'string' && jid.endsWith('@g.us')

const obj = value =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value)

function autorizado(chat) {
  return grupo(chat) &&
    global.db?.data?.chats?.[chat]?.blacklistGlobal === true
}

// ============================================================
// 🆔 IDENTIDADES PN/LID
// ============================================================

function normalize(value, domain = 's.whatsapp.net') {
  let jid = String(value ?? '')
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

function ids(...values) {
  return [
    ...new Set(
      values
        .flat(Infinity)
        .map(value => normalize(value))
        .filter(Boolean)
    )
  ]
}

function pids(p) {
  if (!p) return []

  return ids(
    p.id,
    p.jid,
    normalize(p.lid, 'lid'),
    p.phoneNumber,
    p.pn
  )
}

const same = (a, b) =>
  a.some(jid => b.includes(jid))

const valid = a =>
  a.length > 0 &&
  a.filter(j => j.endsWith('@lid')).length <= 1 &&
  a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1

const comparable = (a, b) =>
  a.some(j =>
    b.some(k => j.split('@')[1] === k.split('@')[1])
  )

function rids(jid, data) {
  return ids(
    jid,
    normalize(data?.lid, 'lid'),
    data?.phoneNumber,
    Array.isArray(data?.aliases) ? data.aliases : []
  )
}

// ============================================================
// 🔗 RESOLUCIÓN PN/LID
// ============================================================

async function resolver(conn, refs) {
  const base = ids(refs)

  if (!valid(base)) {
    throw Error('Identidad ambigua')
  }

  const mapping = conn.signalRepository?.lidMapping

  if (!mapping) return base

  const encontrados = []

  for (const jid of base) {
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
        Promise.resolve(method.call(mapping, jid)),
        new Promise(resolve => {
          timer = setTimeout(() => resolve(null), 1500)
        })
      ])

      const normalized = normalize(result, domain)

      if (normalized.endsWith('@' + domain)) {
        encontrados.push(normalized)
      }

    } catch (error) {
      if (rate(error)) {
        pause()
        throw error
      }

    } finally {
      clearTimeout(timer)
    }
  }

  const result = ids(base, encontrados)

  if (!valid(result)) {
    throw Error('Identidad PN/LID contradictoria')
  }

  return result
}

// ============================================================
// 🎨 DISEÑO ORIGINAL
// ============================================================

const tag = jid =>
  normalize(jid)
    ? '@' + normalize(jid).split('@')[0]
    : 'No registrado'

const motivo = text =>
  String(text || '')
    .replace(/[\x00-\x1f]/g, ' ')
    .trim()
    .slice(0, 160) || 'No especificado'

const panel = (titulo, cuerpo) =>
  `🤖 *WHATSAPP-BOT*\n${titulo}\n\n${cuerpo}`

function avisoExpulsion(jid, registro, confirmado = true) {
  return panel(
    '🚫 *LISTA NEGRA*',

`👤 Usuario: ${tag(jid)}
📝 Motivo: ${motivo(registro?.reason)}

${confirmado
  ? '🔒 Expulsado por bloqueo global.'
  : '⚠️ Bloqueo registrado. Expulsión sin confirmar.'}`
  )
}

// ============================================================
// 📅 FECHA DE URUGUAY
// ============================================================

function fecha(value) {
  const date = new Date(Number(value))

  if (!value || !Number.isFinite(date.getTime())) {
    return 'Sin fecha'
  }

  const opt = {
    timeZone: 'America/Montevideo'
  }

  return date.toLocaleDateString('es-UY', {
    ...opt,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }) + ' · ' + date.toLocaleTimeString('es-UY', {
    ...opt,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

// ============================================================
// 👤 PARTICIPANTES
// ============================================================

function persona(meta, refs) {
  if (!Array.isArray(meta?.participants)) {
    throw Error('Participantes no disponibles')
  }

  const found = meta.participants.filter(
    p => same(pids(p), refs)
  )

  if (
    found.length > 1 ||
    (
      found.length &&
      !valid(ids(refs, pids(found[0])))
    )
  ) {
    throw Error('Identidad contradictoria')
  }

  return found[0] || null
}

// ============================================================
// 👑 PROTECCIÓN DE OWNERS
// ============================================================

function owners() {
  const raw = Array.isArray(global.owner)
    ? global.owner
    : global.owner
      ? [global.owner]
      : []

  return raw.map(entry => {
    const value = Array.isArray(entry)
      ? entry[0]
      : entry

    return obj(value)
      ? ids(pids(value), value.number, value.numero)
      : ids(value)
  })
}

async function protegido(conn, meta, p, refs) {
  const propietarios = owners()
  const bot = pids(conn.user)

  if (
    !propietarios.length ||
    propietarios.some(a => !valid(a)) ||
    !valid(bot)
  ) {
    return true
  }

  if (
    p?.admin === 'superadmin' ||
    p?.isSuperAdmin === true
  ) {
    return true
  }

  const protegidos = [
    bot,
    ...propietarios,
    ids(meta?.owner, meta?.ownerPn)
  ].filter(a => a.length)

  for (const entry of protegidos) {
    let linked = await resolver(conn, entry)

    if (meta) {
      const member = persona(meta, linked)

      if (member) {
        linked = ids(linked, pids(member))

        if (!valid(linked)) return true

        if (member === p) return true
      }
    }

    if (same(refs, linked)) return true

    if (!comparable(refs, linked)) {
      throw Error('No pude descartar una identidad protegida')
    }
  }

  return false
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function readDB() {
  try {
    const data = JSON.parse(
      fs.readFileSync(FILE, 'utf8')
    )

    if (
      !obj(data) ||
      Object.values(data).some(v => !obj(v))
    ) {
      throw Error('Base inválida')
    }

    return data

  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
}

function saveDB(data) {
  fs.mkdirSync(path.dirname(FILE), {
    recursive: true
  })

  fs.writeFileSync(
    FILE + '.tmp',
    JSON.stringify(data, null, 2),
    { mode: 0o600 }
  )

  fs.renameSync(FILE + '.tmp', FILE)
}

const lista = data =>
  Object.entries(data).filter(
    ([, value]) => value.banned === true
  )

function buscar(data, refs) {
  let a = ids(refs)
  const hits = []

  for (let changed = true; changed;) {
    changed = false

    for (const [jid, value] of lista(data)) {
      if (
        hits.some(([key]) => key === jid) ||
        !same(a, rids(jid, value))
      ) continue

      a = ids(a, rids(jid, value))
      hits.push([jid, value])
      changed = true
    }
  }

  if (!valid(a)) {
    throw Error('Identidad ambigua')
  }

  return { a, hits }
}

function guardarAliases(refs) {
  const db = readDB()
  const found = buscar(db, refs)

  if (!found.hits.length) return

  const [key, registro] = found.hits[0]

  db[key] = {
    ...registro,
    aliases: found.a
  }

  for (const [other] of found.hits) {
    if (other !== key) {
      db[other].banned = false
    }
  }

  saveDB(db)
}

// ============================================================
// 🚨 PROTECCIÓN ERROR 429
// ============================================================

const rate = error => [
  error,
  error?.message,
  error?.data,
  error?.status,
  error?.statusCode,
  error?.output?.statusCode
].some(value =>
  /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
    .test(String(value || ''))
)

const paused = () =>
  Date.now() < mem.pausa

function pause() {
  if (!paused()) {
    console.warn(
      '[BLACKLIST] Error 429: operaciones pausadas.'
    )
  }

  mem.pausa = Math.max(
    mem.pausa,
    Date.now() + PAUSA_429
  )
}

async function api(fn) {
  if (paused()) throw Error('PAUSA_429')

  await sleep(
    Math.max(
      0,
      mem.ultima + INTERVALO - Date.now()
    )
  )

  if (paused()) throw Error('PAUSA_429')

  try {
    return await fn()

  } catch (error) {
    if (rate(error)) pause()
    throw error

  } finally {
    mem.ultima = Date.now()
  }
}

// ============================================================
// 📢 MENSAJES Y REACCIONES
// ============================================================

async function enviar(conn, chat, text, mentions = []) {
  if (!grupo(chat) || paused()) return false

  try {
    const a = ids(mentions)

    await api(() =>
      conn.sendMessage(
        chat,
        a.length
          ? { text, mentions: a }
          : { text }
      )
    )

    return true

  } catch (error) {
    if (!paused()) {
      console.warn('[BLACKLIST] Aviso:', error.message)
    }

    return false
  }
}

async function reaccionar(conn, m, emoji) {
  if (!REACCIONES || !emoji || paused()) return

  try {
    if (typeof m.react === 'function') {
      await api(() => m.react(emoji))

    } else if (m.key?.id) {
      await api(() =>
        conn.sendMessage(m.chat, {
          react: {
            text: emoji,
            key: m.key
          }
        })
      )
    }

  } catch (error) {
    if (rate(error)) pause()
  }
}

// ============================================================
// 🔕 ANTISPAM
// ============================================================

function permitir(map, key, ms) {
  const now = Date.now()

  for (const [k, value] of map) {
    if (value <= now) map.delete(k)
  }

  if (map.has(key) || map.size >= 2000) {
    return false
  }

  map.set(key, now + ms)

  return true
}

async function denegar(conn, m) {
  if (
    mem.busy ||
    paused() ||
    !permitir(mem.denegados, m.chat, ANTISPAM)
  ) return

  mem.busy = true

  try {
    await enviar(
      conn,
      m.chat,
      '🔒 *Comando exclusivo de los owners de WHATSAPP-BOT.*'
    )

  } finally {
    mem.busy = false
  }
}

// ============================================================
// 🎯 SELECCIONAR USUARIO
// ============================================================

function seleccionar(m, cmd, input, list) {
  const first = input.split(/\s+/)[0] || ''

  if (cmd === 'unln' && /^\d{1,6}$/.test(input)) {
    const item = list[Number(input) - 1]

    if (!item) {
      throw Error('Número inválido. Consultá .vln')
    }

    return {
      refs: rids(...item),
      reason: ''
    }
  }

  const contexts = [
    m.msg?.contextInfo,
    m.contextInfo,
    m.message?.extendedTextMessage?.contextInfo
  ].filter(Boolean)

  const menc = ids(
    m.mentionedJid || [],
    contexts.flatMap(c => c.mentionedJid || [])
  )

  const ctx = contexts.find(
    c => c.stanzaId || c.quotedMessage
  )

  const q = m.quoted

  const numeroDirecto =
    /^\+?[1-9]\d{6,14}$/.test(first) ||
    /^\d+@(lid|s\.whatsapp\.net|c\.us)$/i.test(first)

  if (numeroDirecto) {
    if (menc.length || q || ctx) {
      throw Error('Usá el número sin citar ni mencionar otro usuario')
    }

    return {
      refs: ids(first),
      reason: input.slice(first.length).trim()
    }
  }

  if (menc.length) {
    return {
      refs: menc,
      reason: input.replace(/@\S+/g, '').trim()
    }
  }

  if (q || ctx) {
    const chats = [
      ctx?.remoteJid,
      q?.chat,
      q?.key?.remoteJid
    ].filter(Boolean)

    if (chats.some(jid => jid !== m.chat)) {
      throw Error('Citá un mensaje de este grupo')
    }

    const qid = q?.key?.id || q?.id

    if (ctx?.stanzaId && qid && ctx.stanzaId !== qid) {
      throw Error('Cita contradictoria')
    }

    return {
      refs: ids(
        ctx?.participant,
        q?.key?.participant,
        q?.key?.participantAlt,
        q?.sender,
        q?.senderAlt
      ),
      reason: input
    }
  }

  return {
    refs: [],
    reason: input
  }
}

// ============================================================
// 🚫 EXPULSIÓN VERIFICADA
// ============================================================

async function kickUser(
  conn,
  chat,
  refs,
  meta,
  avisar = false
) {
  if (paused() || !autorizado(chat)) return false

  try {
    meta = meta || await api(
      () => conn.groupMetadata(chat)
    )

    const resolved = await resolver(conn, refs)
    const p = persona(meta, resolved)

    if (!p) return false

    const a = await resolver(
      conn,
      ids(resolved, pids(p))
    )

    if (await protegido(conn, meta, p, a)) {
      throw Error('Usuario protegido')
    }

    const botRefs = await resolver(
      conn,
      pids(conn.user)
    )

    const bot = persona(meta, botRefs)

    if (!['admin', 'superadmin'].includes(bot?.admin)) {
      throw Error('Bot sin administrador')
    }

    const user = p.id || p.jid

    if (!normalize(user)) {
      throw Error('JID no disponible')
    }

    const registro = buscar(readDB(), a).hits[0]

    if (!registro) return false

    guardarAliases(a)

    const result = await api(() => {
      if (!autorizado(chat)) {
        throw Error('Grupo no autorizado')
      }

      if (!buscar(readDB(), a).hits.length) {
        throw Error('Usuario liberado')
      }

      return conn.groupParticipantsUpdate(
        chat,
        [user],
        'remove'
      )
    })

    const status = Array.isArray(result)
      ? result[0]?.status
      : result?.status

    if (rate(status)) {
      pause()
      return false
    }

    if (status != null && Number(status) !== 200) {
      throw Error('Expulsión rechazada: ' + status)
    }

    if (status == null) {
      const fresh = await api(
        () => conn.groupMetadata(chat)
      )

      if (
        persona(fresh, a) ||
        fresh.participants.some(
          p => !comparable(a, pids(p))
        )
      ) {
        throw Error('Expulsión sin confirmar')
      }
    }

    if (
      avisar &&
      AVISOS &&
      !paused() &&
      permitir(mem.avisosAuto, chat, ANTISPAM)
    ) {
      await enviar(
        conn,
        chat,
        avisoExpulsion(user, registro[1]),
        [user]
      )
    }

    return true

  } catch (error) {
    if (rate(error)) pause()

    if (!paused()) {
      console.warn('[BLACKLIST]', error.message)
    }

    return false
  }
}

// ============================================================
// 🌐 MODERACIÓN EN GRUPOS AUTORIZADOS
// ============================================================

async function gruposAutorizados(conn, origen, refs) {
  const resultado = {
    revisados: 0,
    expulsados: 0,
    incompleto: false
  }

  if (paused()) {
    resultado.incompleto = true
    return resultado
  }

  try {
    const groups = await api(
      () => conn.groupFetchAllParticipating()
    )

    let identidad = await resolver(conn, refs)

    for (const chat of Object.keys(groups || {})) {
      if (paused()) {
        resultado.incompleto = true
        break
      }

      if (
        !grupo(chat) ||
        chat === origen ||
        !autorizado(chat)
      ) continue

      try {
        const meta = await api(
          () => conn.groupMetadata(chat)
        )

        resultado.revisados++

        const p = persona(meta, identidad)

        if (!p) continue

        identidad = await resolver(
          conn,
          ids(identidad, pids(p))
        )

        if (await protegido(conn, meta, p, identidad)) {
          continue
        }

        guardarAliases(identidad)

        const ok = await kickUser(
          conn,
          chat,
          identidad,
          meta,
          true
        )

        if (ok) {
          resultado.expulsados++
        }

      } catch (error) {
        if (rate(error)) pause()

        resultado.incompleto = true

        console.warn(
          '[BLACKLIST] Grupo no completado:',
          error.message
        )
      }
    }

  } catch (error) {
    if (rate(error)) pause()

    resultado.incompleto = true

    console.warn(
      '[BLACKLIST] Revisión incompleta:',
      error.message
    )
  }

  return resultado
}

// ============================================================
// 👑 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    conn,
    command,
    isROwner,
    text = ''
  } = {}
) => {
  if (!conn || !m.isGroup || !grupo(m.chat)) return

  const cmd = String(command || '')
    .toLowerCase()
    .replace(/^\./, '')

  if (!['ln', 'unln', 'vln', 'clrn'].includes(cmd)) {
    return
  }

  if (isROwner !== true) {
    return await denegar(conn, m)
  }

  if (mem.busy || paused()) return

  mem.busy = true

  const reply = (text, mentions) =>
    enviar(conn, m.chat, text, mentions)

  try {
    await reaccionar(conn, m, {
      ln: '🚫',
      unln: '🕊️',
      vln: '📋',
      clrn: '🧹'
    }[cmd])

    if (paused()) return

    const db = readDB()
    const list = lista(db)
    const input = String(text).trim()

    // ========================================================
    // 📋 .VLN
    // ========================================================

    if (cmd === 'vln') {
      const entries = list.map(([jid, data]) => [
        normalize(jid) || rids(jid, data)[0],
        data
      ])

      if (entries.some(([jid]) => !jid)) {
        throw Error('Registro inválido en blacklist.json')
      }

      const cuerpo = entries.length

        ? `👥 *Bloqueados:* ${entries.length}\n\n` +

          entries.map(([jid, data], i) =>

`*${i + 1}.* ${tag(jid)}
📝 ${motivo(data.reason)}
📅 ${fecha(data.addedAt)}`

          ).join('\n\n') +

          '\n\n💡 Liberar: *.unln número*'

        : '✅ No hay usuarios bloqueados.'

      return await reply(
        panel('📋 *LISTA NEGRA*', cuerpo),
        entries.map(([jid]) => jid)
      )
    }

    // ========================================================
    // 🧹 .CLRN
    // ========================================================

    if (cmd === 'clrn') {
      for (const [, data] of list) {
        data.banned = false
        data.removedAt = Date.now()
      }

      saveDB(db)

      return await reply(
        panel(
          '🧹 *LISTA VACIADA*',

`🕊️ Registros liberados: ${list.length}
✅ Bloqueos activos: 0`
        )
      )
    }

    // ========================================================
    // 🎯 IDENTIFICAR USUARIO
    // ========================================================

    const selected = seleccionar(m, cmd, input, list)

    if (!valid(selected.refs)) {
      return await reply(
        '⚠️ Escribí un número internacional, mencioná o citá a un solo usuario.'
      )
    }

    let refs = await resolver(conn, selected.refs)

    // ========================================================
    // 🕊️ .UNLN
    // ========================================================

    if (cmd === 'unln') {
      let found = buscar(db, refs)

      if (!found.hits.length && !paused()) {
        const meta = await api(
          () => conn.groupMetadata(m.chat)
        )

        const p = persona(meta, refs)

        if (p) {
          refs = await resolver(
            conn,
            ids(refs, pids(p))
          )

          found = buscar(db, refs)
        }
      }

      if (!found.hits.length) {
        return await reply(
          'ℹ️ El usuario no está en la lista negra.'
        )
      }

      for (const [jid, data] of found.hits) {
        db[jid] = {
          ...data,
          banned: false,
          removedAt: Date.now()
        }
      }

      saveDB(db)

      return await reply(
        panel(
          '🕊️ *USUARIO LIBERADO*',

`👤 Usuario: ${tag(refs[0])}
📝 Motivo original: ${motivo(found.hits[0][1].reason)}

✅ Bloqueo global retirado.`
        ),
        [refs[0]]
      )
    }

    // ========================================================
    // 🚫 .LN
    // ========================================================

    const meta = await api(
      () => conn.groupMetadata(m.chat)
    )

    const p = persona(meta, refs)

    if (p) {
      refs = await resolver(
        conn,
        ids(refs, pids(p))
      )
    }

    const old = buscar(db, refs)
    const a = old.a

    const actor = await resolver(
      conn,
      ids(
        m.sender,
        m.senderAlt,
        m.key?.participant,
        m.key?.participantAlt
      )
    )

    const actorP = persona(meta, actor)

    if (
      !actorP ||
      same(a, ids(actor, pids(actorP))) ||
      await protegido(conn, meta, p, a)
    ) {
      return await reply(
        '⛔ Usuario protegido o intento de autoexpulsión.'
      )
    }

    const jid =
      old.hits[0]?.[0] ||
      a.find(j => j.endsWith('@s.whatsapp.net')) ||
      a[0]

    if (!normalize(jid)) {
      throw Error('JID no disponible')
    }

    // ========================================================
    // 💾 GUARDAR BLOQUEO
    // ========================================================

    db[jid] = {
      ...db[jid],
      banned: true,

      reason: old.hits.length
        ? motivo(old.hits[0][1].reason)
        : motivo(selected.reason),

      addedBy: old.hits[0]?.[1]?.addedBy || m.sender,

      addedAt: old.hits[0]?.[1]?.addedAt || Date.now(),

      aliases: a
    }

    for (const [key] of old.hits) {
      if (key !== jid) {
        db[key].banned = false
      }
    }

    saveDB(db)

    // ========================================================
    // 🚫 GRUPO ACTUAL
    // ========================================================

    let expulsado = false

    if (p && autorizado(m.chat)) {
      expulsado = await kickUser(
        conn,
        m.chat,
        a,
        meta,
        false
      )
    }

    // ========================================================
    // 🌐 REVISAR LOS DEMÁS GRUPOS AUTORIZADOS
    // ========================================================

    const resultado = await gruposAutorizados(
      conn,
      m.chat,
      a
    )

    const total =
      resultado.expulsados + (expulsado ? 1 : 0)

    // ========================================================
    // 📢 RESULTADO FINAL
    // ========================================================

    if (AVISOS && !paused()) {
      await reply(
        panel(
          '🚫 *LISTA NEGRA*',

`👤 Usuario: ${tag(jid)}
📝 Motivo: ${motivo(db[jid].reason)}

🔒 Bloqueo registrado correctamente.
👥 Grupos revisados: ${resultado.revisados}
🚫 Expulsiones confirmadas: ${total}

${resultado.incompleto
  ? '⚠️ Revisión parcialmente completada.'
  : '✅ Revisión de grupos autorizados finalizada.'}`
        ),
        [jid]
      )
    }

  } catch (error) {
    if (rate(error)) pause()

    if (!paused()) {
      console.warn('[BLACKLIST]', error.message)

      await reply(
        '⚠️ Operación no completada: ' +
        motivo(error.message)
      )
    }

  } finally {
    mem.busy = false
  }
}

// ============================================================
// 🚨 AUTOEXPULSIÓN
// ============================================================

async function auto(conn, m, refs) {
  if (
    !conn ||
    !grupo(m?.chat) ||
    !autorizado(m.chat) ||
    mem.busy ||
    paused() ||
    !valid(refs)
  ) return

  mem.busy = true

  try {
    const db = readDB()

    if (!lista(db).length) return

    let resolved = await resolver(conn, refs)
    let found = buscar(db, resolved)

    if (!found.hits.length) return

    if (
      !permitir(
        mem.auto,
        m.chat + ':' + found.hits[0][0],
        60000
      )
    ) return

    const meta = await api(
      () => conn.groupMetadata(m.chat)
    )

    const p = persona(meta, resolved)

    if (!p) return

    resolved = await resolver(
      conn,
      ids(resolved, pids(p))
    )

    found = buscar(db, resolved)

    if (!found.hits.length) return

    if (persona(meta, found.a) !== p) return

    const ok = await kickUser(
      conn,
      m.chat,
      found.a,
      meta,
      false
    )

    if (
      ok &&
      AVISOS &&
      !paused() &&
      permitir(
        mem.avisosAuto,
        m.chat,
        ANTISPAM
      )
    ) {
      const jid = normalize(p.id || p.jid)

      await enviar(
        conn,
        m.chat,
        avisoExpulsion(jid, found.hits[0][1]),
        [jid]
      )
    }

  } catch (error) {
    if (rate(error)) pause()

  } finally {
    mem.busy = false
  }
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL HABLAR
// ============================================================

handler.all = async function (m) {
  if (
    !m?.isGroup ||
    m.fromMe ||
    m.key?.fromMe ||
    m.messageStubType
  ) return

  await auto(
    this,
    m,
    ids(
      m.sender,
      m.senderAlt,
      m.key?.participant,
      m.key?.participantAlt
    )
  )
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL INGRESAR
// ============================================================

handler.before = async function (
  m,
  { conn } = {}
) {
  if (
    !m?.isGroup ||
    ![27, 31].includes(m.messageStubType)
  ) return false

  for (const user of m.messageStubParameters || []) {
    if (paused()) break

    await auto(
      conn || this,
      m,
      typeof user === 'string'
        ? ids(user)
        : pids(user)
    )
  }

  return false
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.command = /^(ln|unln|vln|clrn)$/i

handler.help = [
  'ln @usuario [motivo]',
  'ln +número [motivo]',
  'unln @usuario',
  'unln +número',
  'unln número',
  'vln',
  'clrn'
]

handler.tags = ['owner']
handler.group = true

export default handler
