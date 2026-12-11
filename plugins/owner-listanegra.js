// 📂 plugins/propietario-listanegra.js
// 🤖 WHATSAPP-BOT — BLACKLIST V4.4
// 🛡️ AUTO KICK FIX — Node.js 24 — PN/LID

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ GRUPOS AUTORIZADOS
// ============================================================

const GRUPOS_AUTORIZADOS = new Set([
  '120363416936369807@g.us',
  '120363407332966093@g.us',
  '120363411879032168@g.us',
  '120363412111933069@g.us',
  '120363413008834967@g.us',
  '120363412762075984@g.us',
  '120363432410973678@g.us'
])

const FILE = path.resolve('./database/blacklist.json')
const INTERVALO = 1800
const ANTISPAM = 15000
const PAUSA_429 = 15 * 60 * 1000

const KEY = Symbol.for('whatsapp-bot.blacklist.v44')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    busy: false,
    pausa: 0,
    ultima: 0,
    avisos: new Map(),
    intentos: new Map(),
    cola: new Map(),
    timer: null,
    negativos: new Map()
  }
}

const mem = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

const grupo = jid =>
  typeof jid === 'string' && jid.endsWith('@g.us')

function autorizado(chat) {
  return grupo(chat) && (
    GRUPOS_AUTORIZADOS.has(chat) ||
    global.db?.data?.chats?.[chat]?.blacklistGlobal === true
  )
}

// ============================================================
// 🆔 IDENTIFICACIÓN PN/LID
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
  return [...new Set(
    values.flat(Infinity)
      .map(value => normalize(value))
      .filter(Boolean)
  )]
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
  a.some(j => b.some(k =>
    j.split('@')[1] === k.split('@')[1]
  ))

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

    return value && typeof value === 'object'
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
  ) return true

  if (
    p?.admin === 'superadmin' ||
    p?.isSuperAdmin === true
  ) return true

  const protegidos = [
    bot,
    ...propietarios,
    ids(meta?.owner, meta?.ownerPn)
  ].filter(a => a.length)

  for (const entry of protegidos) {
    let linked = await resolver(conn, entry)

    const member = persona(meta, linked)

    if (member) {
      linked = ids(linked, pids(member))

      if (!valid(linked)) return true
      if (member === p) return true
    }

    if (same(refs, linked)) return true

    if (!comparable(refs, linked)) {
      throw Error('Identidad protegida sin resolver')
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
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data) ||
      Object.values(data).some(v =>
        !v || typeof v !== 'object' || Array.isArray(v)
      )
    ) {
      throw Error('Base de datos inválida')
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

  mem.negativos.clear()
}

const lista = db =>
  Object.entries(db).filter(
    ([, value]) => value.banned === true
  )

function rids(jid, data) {
  return ids(
    jid,
    normalize(data?.lid, 'lid'),
    data?.phoneNumber,
    Array.isArray(data?.aliases) ? data.aliases : []
  )
}

function buscar(db, refs) {
  let a = ids(refs)

  const hits = []

  for (let changed = true; changed;) {
    changed = false

    for (const [jid, data] of lista(db)) {
      if (
        hits.some(([key]) => key === jid) ||
        !same(a, rids(jid, data))
      ) continue

      a = ids(a, rids(jid, data))

      hits.push([jid, data])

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
// 🚨 PROTECCIÓN 429
// ============================================================

const rate = error => [
  error,
  error?.message,
  error?.status,
  error?.statusCode,
  error?.output?.statusCode
].some(value =>
  /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
    .test(String(value ?? ''))
)

const paused = () => Date.now() < mem.pausa

function pause() {
  mem.pausa = Math.max(
    mem.pausa,
    Date.now() + PAUSA_429
  )

  console.warn(
    '[BLACKLIST] Operaciones pausadas por 429'
  )
}

async function api(fn) {
  if (paused()) throw Error('PAUSA_429')

  await sleep(Math.max(
    0,
    mem.ultima + INTERVALO - Date.now()
  ))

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
// 🎨 MENSAJES
// ============================================================

const tag = jid =>
  '@' + String(jid).split('@')[0]

const motivo = text =>
  String(text || '')
    .replace(/[\x00-\x1f]/g, ' ')
    .trim()
    .slice(0, 160) || 'No especificado'

const panel = (titulo, cuerpo) =>
  `🤖 *WHATSAPP-BOT*\n${titulo}\n\n${cuerpo}`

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

async function enviar(conn, chat, text, mentions = []) {
  if (!grupo(chat) || paused()) return

  try {
    await api(() =>
      conn.sendMessage(chat, {
        text,
        mentions: ids(mentions)
      })
    )

  } catch (error) {
    if (rate(error)) pause()
  }
}

function fecha(value) {
  const date = new Date(Number(value))

  if (!value || !Number.isFinite(date.getTime())) {
    return 'Sin fecha'
  }

  return date.toLocaleString('es-UY', {
    timeZone: 'America/Montevideo'
  })
}

// ============================================================
// 🎯 SELECCIONAR USUARIO
// ============================================================

function seleccionar(m, cmd, input, list) {
  if (cmd === 'unln' && /^\d{1,6}$/.test(input)) {
    const item = list[Number(input) - 1]

    if (!item) throw Error('Consultá .vln')

    return {
      refs: rids(...item),
      reason: '',
      tipo: 'indice'
    }
  }

  const first = input.split(/\s+/)[0] || ''

  const contexts = [
    m.msg?.contextInfo,
    m.contextInfo,
    m.message?.extendedTextMessage?.contextInfo
  ].filter(Boolean)

  const menc = ids(
    m.mentionedJid || [],
    contexts.flatMap(c => c.mentionedJid || [])
  )

  const ctx = contexts.find(c =>
    c.stanzaId || c.quotedMessage
  )

  const q = m.quoted

  // Número o JID directo: informe completo.

  if (
    /^\+?[1-9]\d{6,14}$/.test(first) ||
    /^\d+@(lid|s\.whatsapp\.net|c\.us)$/i.test(first)
  ) {
    if (menc.length || q || ctx) {
      throw Error('Usá el número sin citar ni mencionar')
    }

    return {
      refs: ids(first),
      reason: input.slice(first.length).trim(),
      tipo: 'numero'
    }
  }

  // Mención: informe simplificado.

  if (menc.length) {
    return {
      refs: menc,
      reason: input.replace(/@\S+/g, '').trim(),
      tipo: 'mencion'
    }
  }

  // Mensaje citado: informe simplificado.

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
        q?.sender,
        q?.senderAlt,
        q?.senderPn,
        normalize(q?.senderLid, 'lid'),
        q?.key?.participant,
        q?.key?.participantAlt
      ),

      reason: input,
      tipo: 'cita'
    }
  }

  return {
    refs: [],
    reason: input,
    tipo: 'desconocido'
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
  avisar = true
) {
  if (!autorizado(chat) || paused()) {
    return 'omitido'
  }

  try {
    meta = meta || await api(
      () => conn.groupMetadata(chat)
    )

    const resolved = await resolver(conn, refs)

    const p = persona(meta, resolved)

    if (!p) return 'ausente'

    const a = await resolver(
      conn,
      ids(resolved, pids(p))
    )

    if (await protegido(conn, meta, p, a)) {
      return 'protegido'
    }

    const botRefs = await resolver(
      conn,
      pids(conn.user)
    )

    const bot = persona(meta, botRefs)

    const botAdmin =
      bot?.admin === 'admin' ||
      bot?.admin === 'superadmin' ||
      bot?.admin === true ||
      bot?.isAdmin === true ||
      bot?.isSuperAdmin === true

    if (!botAdmin) {
      return 'sin_admin'
    }

    const registro = buscar(readDB(), a).hits[0]

    if (!registro) return 'liberado'

    const user = p.id || p.jid

    if (!normalize(user)) return 'fallo'

    guardarAliases(a)

    const result = await api(() => {
      if (
        !autorizado(chat) ||
        !buscar(readDB(), a).hits.length
      ) {
        throw Error('Operación no autorizada')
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

      return 'fallo'
    }

    if (status != null && Number(status) !== 200) {
      console.warn(
        '[BLACKLIST] WhatsApp rechazó la expulsión:',
        status
      )

      return 'fallo'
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
        return 'fallo'
      }
    }

    // Evitar mensajes duplicados.

    if (
      avisar &&
      !paused() &&
      permitir(mem.avisos, chat, ANTISPAM)
    ) {
      await enviar(
        conn,
        chat,
        panel(
          '🚫 *LISTA NEGRA*',

          `👤 Usuario: ${tag(user)}
📝 Motivo: ${motivo(registro[1].reason)}

🔒 Expulsado por bloqueo global.`
        ),
        [user]
      )
    }

    return 'expulsado'

  } catch (error) {
    if (rate(error)) pause()

    console.warn('[BLACKLIST]', error.message)

    return 'fallo'
  }
}

// ============================================================
// 🌐 REVISIÓN DE GRUPOS AUTORIZADOS
// ============================================================

async function revisarGrupos(conn, refs, origen) {
  const resultado = {
    revisados: 0,
    encontrados: 0,
    expulsados: 0,
    sinAdmin: 0,
    fallos: 0,
    protegidos: 0,
    incompleto: false,
    estadoOrigen: 'ausente'
  }

  let identidad = await resolver(conn, refs)

  const chats = new Set(
    [...GRUPOS_AUTORIZADOS].filter(grupo)
  )

  for (const chat of Object.keys(
    global.db?.data?.chats || {}
  )) {
    if (autorizado(chat)) chats.add(chat)
  }

  const metadatos = new Map()

  // Primera revisión: identificar PN/LID.

  for (const chat of chats) {
    if (paused()) {
      resultado.incompleto = true

      break
    }

    if (!autorizado(chat)) continue

    try {
      const meta = await api(
        () => conn.groupMetadata(chat)
      )

      metadatos.set(chat, meta)

      resultado.revisados++

      const p = persona(meta, identidad)

      if (p) {
        identidad = await resolver(
          conn,
          ids(identidad, pids(p))
        )
      }

    } catch (error) {
      if (rate(error)) pause()

      resultado.fallos++
      resultado.incompleto = true

      if (chat === origen) {
        resultado.estadoOrigen = 'fallo'
      }
    }
  }

  guardarAliases(identidad)

  // Segunda revisión: aplicar el bloqueo.

  for (const [chat, meta] of metadatos) {
    if (paused()) {
      resultado.incompleto = true

      break
    }

    try {
      const p = persona(meta, identidad)

      if (!p) continue

      resultado.encontrados++

      const estado = await kickUser(
        conn,
        chat,
        identidad,
        meta,
        chat !== origen
      )

      if (chat === origen) {
        resultado.estadoOrigen = estado
      }

      if (estado === 'expulsado') {
        resultado.expulsados++

      } else if (estado === 'sin_admin') {
        resultado.sinAdmin++

      } else if (estado === 'protegido') {
        resultado.protegidos++

      } else {
        resultado.fallos++
      }

    } catch (error) {
      if (rate(error)) pause()

      resultado.fallos++

      if (chat === origen) {
        resultado.estadoOrigen = 'fallo'
      }
    }
  }

  return resultado
}

// ============================================================
// 👑 COMANDOS PRINCIPALES
// ============================================================

const handler = async (
  m,
  { conn, command, isROwner, text = '' } = {}
) => {
  if (!conn || !m.isGroup || !grupo(m.chat)) return

  const cmd = String(command || '')
    .toLowerCase()
    .replace(/^\./, '')

  if (!['ln', 'unln', 'vln', 'clrn'].includes(cmd)) {
    return
  }

  if (mem.busy || paused()) return

  mem.busy = true

  const reply = (text, mentions = []) =>
    enviar(conn, m.chat, text, mentions)

  try {
    if (isROwner !== true) {
      if (permitir(mem.avisos, m.chat, ANTISPAM)) {
        await reply('🔒 *Comando exclusivo de owners.*')
      }

      return
    }

    const db = readDB()
    const list = lista(db)
    const input = String(text).trim()

    if (typeof m.react === 'function') {
      try {
        await api(() => m.react({
          ln: '🚫',
          unln: '🕊️',
          vln: '📋',
          clrn: '🧹'
        }[cmd]))

      } catch (error) {
        if (rate(error)) pause()
      }
    }

    if (paused()) return

    // ========================================================
    // 📋 .VLN — VER LISTA NEGRA
    // ========================================================

    if (cmd === 'vln') {
      const cuerpo = list.length
        ? `👥 *Bloqueados:* ${list.length}\n\n` +
          list.map(([jid, data], i) =>

`*${i + 1}.* ${tag(jid)}
📝 ${motivo(data.reason)}
📅 ${fecha(data.addedAt)}`

          ).join('\n\n') +
          '\n\n💡 Liberar: *.unln número*'

        : '✅ No hay usuarios bloqueados.'

      return await reply(
        panel('📋 *LISTA NEGRA*', cuerpo),
        list.map(([jid]) => jid)
      )
    }

    // ========================================================
    // 🧹 .CLRN — LIMPIAR LISTA NEGRA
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

    const selected = seleccionar(
      m,
      cmd,
      input,
      list
    )

    if (!valid(selected.refs)) {
      return await reply(
        '⚠️ Escribí un número, mencioná o citá a un usuario.'
      )
    }

    let refs = await resolver(
      conn,
      selected.refs
    )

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

    const found = buscar(db, refs)

    // ========================================================
    // 🕊️ .UNLN — RETIRAR BLOQUEO
    // ========================================================

    if (cmd === 'unln') {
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

✅ Bloqueo global retirado.`
        ),
        [refs[0]]
      )
    }

    // ========================================================
    // 🚫 .LN — AGREGAR A LISTA NEGRA
    // ========================================================

    const actor = await resolver(
      conn,
      ids(
        m.sender,
        m.senderAlt,
        m.senderPn,
        normalize(m.senderLid, 'lid'),
        m.key?.participant,
        m.key?.participantAlt
      )
    )

    const actorP = persona(meta, actor)

    if (
      !actorP ||
      same(found.a, ids(actor, pids(actorP))) ||
      await protegido(conn, meta, p, found.a)
    ) {
      return await reply(
        '⛔ Usuario protegido.'
      )
    }

    const jid =
      found.hits[0]?.[0] ||
      found.a.find(j => j.endsWith('@s.whatsapp.net')) ||
      found.a[0]

    db[jid] = {
      ...db[jid],

      banned: true,

      reason: found.hits.length
        ? motivo(found.hits[0][1].reason)
        : motivo(selected.reason),

      addedBy:
        found.hits[0]?.[1]?.addedBy || m.sender,

      addedAt:
        found.hits[0]?.[1]?.addedAt || Date.now(),

      aliases: found.a
    }

    for (const [key] of found.hits) {
      if (key !== jid) {
        db[key].banned = false
      }
    }

    saveDB(db)

    const resultado = await revisarGrupos(
      conn,
      found.a,
      m.chat
    )

    if (paused()) return

    // ========================================================
    // 📊 INFORME COMPLETO POR NÚMERO O JID
    // ========================================================

    if (selected.tipo === 'numero') {
      return await reply(
        panel(
          '🚫 *LISTA NEGRA*',

`👤 Usuario: ${tag(jid)}
📝 Motivo: ${motivo(db[jid].reason)}

🔒 Bloqueo registrado correctamente.

👥 Grupos revisados: ${resultado.revisados}
🔎 Coincidencias: ${resultado.encontrados}
🚫 Expulsiones: ${resultado.expulsados}
⚠️ Sin administrador: ${resultado.sinAdmin}
🛡️ Protegidos: ${resultado.protegidos}
❌ Fallos: ${resultado.fallos}

${resultado.revisados === 0
  ? '⚠️ No se pudo revisar ningún grupo.'
  : resultado.incompleto
    ? '⚠️ Revisión incompleta.'
    : '✅ Revisión finalizada.'}`
        ),
        [jid]
      )
    }

    // ========================================================
    // 💬 AVISO CORTO POR MENCIÓN O CITA
    // ========================================================

    let estado = '🔒 Bloqueo registrado correctamente.'

    if (resultado.estadoOrigen === 'expulsado') {
      estado = '🔒 Expulsado por bloqueo global.'

    } else if (resultado.estadoOrigen === 'sin_admin') {
      estado = '⚠️ Bloqueo registrado. El bot no es administrador.'

    } else if (resultado.estadoOrigen === 'protegido') {
      estado = '🛡️ Bloqueo registrado. Usuario protegido en este grupo.'

    } else if (
      resultado.estadoOrigen === 'fallo' ||
      resultado.incompleto
    ) {
      estado = '⚠️ Bloqueo registrado. Expulsión sin confirmar.'

    } else if (resultado.expulsados > 0) {
      estado = '🔒 Bloqueado y expulsado de otros grupos autorizados.'
    }

    const mencionado = p?.id || p?.jid || jid

    return await reply(
      panel(
        '🚫 *LISTA NEGRA*',

`👤 Usuario: ${tag(mencionado)}
📝 Motivo: ${motivo(db[jid].reason)}

${estado}`
      ),
      [mencionado]
    )

  } catch (error) {
    if (rate(error)) pause()

    console.warn('[BLACKLIST]', error.message)

    if (!paused()) {
      await reply(
        '⚠️ Operación no completada: ' +
        motivo(error.message)
      )
    }

  } finally {
    mem.busy = false

    activarCola()
  }
}

// ============================================================
// 🚨 AUTOEXPULSIÓN V4.4
// ============================================================

function activarCola(ms = 0) {
  if (mem.timer || !mem.cola.size) return

  mem.timer = setTimeout(() => {
    mem.timer = null

    procesarCola().catch(error => {
      console.warn(
        '[BLACKLIST AUTO]',
        error.message
      )

      activarCola(2000)
    })

  }, Math.max(
    ms,
    mem.pausa - Date.now(),
    0
  ))

  mem.timer.unref?.()
}

// ============================================================
// 📋 PROCESAR EXPULSIONES PENDIENTES
// ============================================================

async function procesarCola() {
  if (mem.busy || paused()) {
    activarCola(1000)

    return
  }

  const now = Date.now()

  const ready = [...mem.cola.entries()].filter(
    ([, job]) => job.next <= now
  )

  // Priorizar usuarios reconocidos directamente.

  const item =
    ready.find(([, job]) => job.direct) ||
    ready[0]

  if (!item) {
    if (mem.cola.size) {
      activarCola(
        Math.max(
          100,
          Math.min(
            ...[...mem.cola.values()].map(
              j => j.next - now
            )
          )
        )
      )
    }

    return
  }

  const [key, job] = item

  mem.busy = true

  let retry = false

  try {
    const { conn, chat, refs } = job

    if (!autorizado(chat)) return

    const db = readDB()

    if (!lista(db).length) return

    let resolved = await resolver(
      conn,
      refs
    )

    let found = buscar(
      db,
      resolved
    )

    // No descartar identidades PN/LID sin verificar
    // si existe una posible coincidencia.

    if (
      !found.hits.length &&
      !lista(db).some(
        ([jid, data]) =>
          !comparable(
            resolved,
            rids(jid, data)
          )
      )
    ) {
      return
    }

    // Consultar participantes del grupo.

    const meta = await api(
      () => conn.groupMetadata(chat)
    )

    const p = persona(
      meta,
      resolved
    )

    if (!p) return

    // Recuperar identidades adicionales del participante.

    resolved = await resolver(
      conn,
      ids(
        resolved,
        pids(p)
      )
    )

    // Consultar nuevamente la base de datos.

    found = buscar(
      readDB(),
      resolved
    )

    if (!found.hits.length) {
      if (
        lista(db).some(
          ([jid, data]) =>
            !comparable(
              resolved,
              rids(jid, data)
            )
        )
      ) {
        console.warn(
          '[BLACKLIST AUTO] Identidad PN/LID sin equivalencia confirmada'
        )
      }

      if (mem.negativos.size >= 2000) {
        mem.negativos.clear()
      }

      mem.negativos.set(
        key,
        Date.now() + 15000
      )

      return
    }

    // Ejecutar expulsión verificada.

    const estado = await kickUser(
      conn,
      chat,
      found.a,
      meta,
      true
    )

    if (
      estado !== 'expulsado' &&
      estado !== 'ausente' &&
      estado !== 'liberado'
    ) {
      console.warn(
        '[BLACKLIST AUTO] Resultado:',
        estado
      )
    }

    // Reintentar únicamente fallos operativos.

    retry =
      estado === 'fallo' ||
      estado === 'omitido'

  } catch (error) {
    if (rate(error)) pause()

    console.warn(
      '[BLACKLIST AUTO]',
      error.message
    )

    retry = true

  } finally {
    // Hasta dos reintentos adicionales.

    if (retry && job.attempts < 2) {
      job.attempts++

      job.next = Math.max(
        Date.now() + 10000 * job.attempts,
        mem.pausa
      )

    } else {
      mem.cola.delete(key)
    }

    mem.busy = false

    activarCola()
  }
}

// ============================================================
// 📥 AGREGAR COMPROBACIÓN A LA COLA
// ============================================================

async function auto(conn, m, refs) {
  if (!conn || !autorizado(m?.chat)) return

  if (!valid(refs)) {
    console.warn(
      '[BLACKLIST AUTO] Identidad del remitente inválida o ambigua'
    )

    return
  }

  try {
    const db = readDB()

    if (!lista(db).length) return

    const direct =
      buscar(db, refs).hits.length > 0

    const key =
      m.chat + ':' +
      refs.slice().sort().join('|')

    // Evitar comprobaciones repetidas de usuarios
    // que no pertenecen a la lista negra.

    if (
      !direct &&
      (mem.negativos.get(key) || 0) > Date.now()
    ) {
      return
    }

    // No duplicar trabajos pendientes.

    if (mem.cola.has(key)) return

    // Protección contra saturación de memoria.

    if (mem.cola.size >= 500) {
      console.warn(
        '[BLACKLIST AUTO] Cola llena; se omitió una comprobación'
      )

      return
    }

    mem.cola.set(key, {
      conn,
      chat: m.chat,
      refs,
      direct,
      attempts: 0,
      next: Date.now()
    })

    activarCola()

  } catch (error) {
    console.warn(
      '[BLACKLIST AUTO]',
      error.message
    )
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
      m.senderPn,
      normalize(m.senderLid, 'lid'),
      m.key?.participantPn,
      normalize(
        m.key?.participantLid,
        'lid'
      ),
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
  ) {
    return false
  }

  for (const user of m.messageStubParameters || []) {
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
// ⚙️ HANDLER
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
