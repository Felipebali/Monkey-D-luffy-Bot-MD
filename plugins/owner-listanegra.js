// 📂 plugins/propietario-listanegra.js
// 🤖 WHATSAPP-BOT — BLACKLIST V3.6 MINIMAL
// ✅ Bloqueo aunque el usuario haya salido del grupo
// ✅ Expulsión global
// ✅ Motivo en todas las expulsiones
// ✅ Diseño unificado
// ✅ Avisos sin mostrar al owner
// ✅ Lista numerada
// ✅ Compatible con PN/LID
// ✅ Protección antispam y error 429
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

const KEY = Symbol.for('whatsapp-bot.blacklist.aviso')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    busy: false,
    pausa: 0,
    ultima: 0,
    auto: new Map()
  }
}

const mem = globalThis[KEY]

for (const k of ['auto', 'denegados', 'avisosAuto']) {
  if (!(mem[k] instanceof Map)) {
    mem[k] = new Map()
  }
}

const sleep = ms =>
  new Promise(r => setTimeout(r, ms))

const grupo = j =>
  typeof j === 'string' && j.endsWith('@g.us')

const obj = x =>
  x && typeof x === 'object' && !Array.isArray(x)

// ============================================================
// 🆔 IDENTIDADES PN/LID
// ============================================================

function normalize(v, domain = 's.whatsapp.net') {
  let j = String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(j)) {
    j = j.replace(/^\+/, '') + '@' + domain
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(j)
    ? j
    : ''
}

const ids = (...v) => [
  ...new Set(
    v.flat(Infinity)
      .map(x => normalize(x))
      .filter(Boolean)
  )
]

const pids = p => ids(
  p?.id,
  p?.jid,
  normalize(p?.lid, 'lid'),
  p?.phoneNumber,
  p?.pn
)

const same = (a, b) =>
  a.some(j => b.includes(j))

const valid = a =>
  a.length > 0 &&
  a.filter(j => j.endsWith('@lid')).length <= 1 &&
  a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1

const comparable = (a, b) =>
  a.some(j =>
    b.some(k => j.split('@')[1] === k.split('@')[1])
  )

// ============================================================
// 🔄 RESOLVER PN/LID AUNQUE EL USUARIO HAYA SALIDO
// ============================================================

async function ampliarIds(conn, refs) {
  let a = ids(refs)

  if (!valid(a)) {
    throw Error('Identidad ambigua')
  }

  if (a.length > 1) return a

  const lid = a[0].endsWith('@lid')

  const dominio = lid
    ? 's.whatsapp.net'
    : 'lid'

  const metodo = lid
    ? 'getPNForLID'
    : 'getLIDForPN'

  const mapa = conn.signalRepository?.lidMapping

  if (typeof mapa?.[metodo] !== 'function') {
    return a
  }

  let timer, alt

  try {
    alt = await Promise.race([
      Promise.resolve().then(
        () => mapa[metodo](a[0])
      ),

      new Promise(r => {
        timer = setTimeout(() => r(null), 1500)
      })
    ])

  } catch (e) {
    if (rate(e)) {
      pause()
      throw e
    }

  } finally {
    clearTimeout(timer)
  }

  const j = normalize(alt, dominio)

  if (j.endsWith('@' + dominio)) {
    a = ids(a, j)
  }

  if (!valid(a)) {
    throw Error('Identidad ambigua')
  }

  return a
}

const rids = (j, d) => ids(
  j,
  normalize(d?.lid, 'lid'),
  d?.phoneNumber,
  Array.isArray(d?.aliases) ? d.aliases : []
)

const tag = j =>
  normalize(j)
    ? '@' + normalize(j).split('@')[0]
    : 'No registrado'

const motivo = t =>
  String(t || '')
    .replace(/[\x00-\x1f]/g, ' ')
    .trim()
    .slice(0, 160) || 'No especificado'

// ============================================================
// 🎨 DISEÑO MINIMALISTA UNIFICADO
// ============================================================

const panel = (titulo, cuerpo) =>
  `🤖 *WHATSAPP-BOT*\n${titulo}\n\n${cuerpo}`

function avisoExpulsion(
  jid,
  registro,
  confirmado = true
) {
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
// 📅 FECHA Y HORA DE URUGUAY
// ============================================================

function fecha(v) {
  const d = new Date(Number(v))

  if (!v || !Number.isFinite(d.getTime())) {
    return 'Sin fecha'
  }

  const opt = {
    timeZone: 'America/Montevideo'
  }

  return d.toLocaleDateString('es-UY', {
    ...opt,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }) + ' · ' + d.toLocaleTimeString('es-UY', {
    ...opt,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

// ============================================================
// 👤 BUSCAR PARTICIPANTE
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
// 🛡️ PROTEGER OWNERS, BOT Y CREADOR
// ============================================================

async function protegido(conn, meta, p, a) {

  const raw = Array.isArray(global.owner)
    ? global.owner
    : global.owner
      ? [global.owner]
      : []

  const owners = raw.map(o => {
    const v = Array.isArray(o) ? o[0] : o

    return obj(v)
      ? ids(pids(v), v.number, v.numero)
      : ids(v)
  })

  // Si no se pueden verificar los propietarios,
  // cancelar la operación por seguridad.

  if (
    !owners.length ||
    owners.some(x => !valid(x)) ||
    !valid(pids(conn.user))
  ) return true

  // Proteger al creador del grupo.

  if (
    p?.admin === 'superadmin' ||
    p?.isSuperAdmin === true
  ) return true

  const refs = [
    pids(conn.user),
    ...owners,
    ids(meta.owner, meta.ownerPn)
  ].filter(x => x.length)

  for (const r of refs) {

    const member = persona(meta, r)

    let linked = ids(r, pids(member))

    if (!valid(linked)) {
      throw Error('Identidad protegida ambigua')
    }

    // Resolver PN/LID cuando sea necesario,
    // incluso si el propietario no está en el grupo.

    if (!comparable(a, linked)) {
      linked = await ampliarIds(conn, linked)
    }

    if (
      (p && member === p) ||
      same(a, linked)
    ) {
      return true
    }

    if (!comparable(a, linked)) {
      throw Error(
        'No pude descartar un owner protegido por PN/LID'
      )
    }
  }

  return false
}

// ============================================================
// 💾 BASE DE DATOS ORIGINAL
// ============================================================

function readDB() {
  try {
    const d = JSON.parse(
      fs.readFileSync(FILE, 'utf8')
    )

    if (
      !obj(d) ||
      Object.values(d).some(x => !obj(x))
    ) {
      throw Error('Base inválida')
    }

    return d

  } catch (e) {
    if (e.code === 'ENOENT') return {}
    throw e
  }
}

function saveDB(d) {
  fs.mkdirSync(path.dirname(FILE), {
    recursive: true
  })

  fs.writeFileSync(
    FILE + '.tmp',
    JSON.stringify(d, null, 2),
    { mode: 0o600 }
  )

  fs.renameSync(FILE + '.tmp', FILE)
}

const lista = d =>
  Object.entries(d).filter(
    ([, v]) => v.banned === true
  )

function buscar(d, refs) {
  let a = ids(refs)

  const hits = []

  for (let changed = true; changed;) {
    changed = false

    for (const [j, v] of lista(d)) {

      if (
        hits.some(([k]) => k === j) ||
        !same(a, rids(j, v))
      ) continue

      a = ids(a, rids(j, v))

      hits.push([j, v])

      changed = true
    }
  }

  if (!valid(a)) {
    throw Error('Identidad ambigua')
  }

  return { a, hits }
}

// ============================================================
// 🚨 PROTECCIÓN CONTRA ERROR 429
// ============================================================

const rate = e => [
  e,
  e?.message,
  e?.data,
  e?.status,
  e?.statusCode,
  e?.output?.statusCode
].some(x =>
  /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
    .test(String(x || ''))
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
  if (paused()) {
    throw Error('PAUSA_429')
  }

  await sleep(
    Math.max(
      0,
      mem.ultima + INTERVALO - Date.now()
    )
  )

  if (paused()) {
    throw Error('PAUSA_429')
  }

  try {
    return await fn()

  } catch (e) {
    if (rate(e)) pause()
    throw e

  } finally {
    mem.ultima = Date.now()
  }
}

// ============================================================
// 📢 MENSAJES Y REACCIONES
// ============================================================

async function enviar(
  conn,
  chat,
  text,
  mentions = []
) {
  if (paused()) return false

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

  } catch (e) {
    if (!paused()) {
      console.warn(
        '[BLACKLIST] Aviso no enviado:',
        e.message
      )
    }

    return false
  }
}

async function reaccionar(conn, m, emoji) {
  if (!REACCIONES || !emoji || paused()) {
    return
  }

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

  } catch (e) {
    if (rate(e)) {
      pause()

    } else {
      console.warn(
        '[BLACKLIST] Reacción:',
        e?.message
      )
    }
  }
}

// ============================================================
// 🔕 CONTROL ANTISPAM
// ============================================================

function permitir(map, key, ms) {
  const now = Date.now()

  for (const [k, v] of map) {
    if (v <= now) {
      map.delete(k)
    }
  }

  if (
    map.has(key) ||
    map.size >= 2000
  ) {
    return false
  }

  map.set(key, now + ms)

  return true
}

// ============================================================
// 🔒 ACCESO DENEGADO
// ============================================================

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
// 🎯 SELECCIONAR USUARIO — PRESENTE O AUSENTE
// ============================================================

function seleccionar(m, cmd) {

  const contexts = [
    m.msg?.contextInfo,
    m.contextInfo,
    m.message?.extendedTextMessage?.contextInfo
  ].filter(Boolean)

  const ctx = contexts.find(
    c => c.stanzaId || c.quotedMessage
  )

  const q = m.quoted

  const menc = ids(
    m.mentionedJid || [],
    contexts.flatMap(c => c.mentionedJid || [])
  )

  // Para liberar, la mención tiene prioridad.

  if (
    cmd === 'unln' &&
    menc.length
  ) {
    return menc
  }

  // Para bloquear, la cita tiene prioridad.
  // Funciona aunque el autor haya salido del grupo.

  if (q || ctx) {

    if (
      [
        ctx?.remoteJid,

        grupo(q?.chat)
          ? q.chat
          : null,

        q?.key?.remoteJid
      ]
        .filter(Boolean)
        .some(j => j !== m.chat)
    ) {
      throw Error('Citá un mensaje de este grupo')
    }

    const qid = q?.key?.id || q?.id

    if (
      ctx?.stanzaId &&
      qid &&
      ctx.stanzaId !== qid
    ) {
      throw Error('Cita contradictoria')
    }

    // Recuperar los identificadores del mensaje antiguo.

    const a = ids(
      ctx?.participant,
      ctx?.participantAlt,
      q?.key?.participant,
      q?.key?.participantAlt,
      q?.sender,
      q?.senderAlt,
      q?.participant,
      q?.participantAlt
    )

    if (!valid(a)) {
      throw Error(
        'No pude identificar al autor citado con seguridad'
      )
    }

    return a
  }

  return menc
}

// ============================================================
// 🚫 EXPULSIÓN CON MOTIVO EN TODOS LOS GRUPOS
// ============================================================

async function kickUser(
  conn,
  chat,
  refs,
  meta,
  avisar = false
) {
  if (paused()) return false

  try {

    meta = meta || await api(
      () => conn.groupMetadata(chat)
    )

    const ampliados = await ampliarIds(
      conn,
      refs
    )

    const p = persona(meta, ampliados)

    // Si no está en este grupo, continuar sin expulsar.

    if (!p) return false

    const a = ids(ampliados, pids(p))

    // ========================================================
    // 🛡️ PROTEGER PROPIETARIOS
    // ========================================================

    if (await protegido(conn, meta, p, a)) {
      throw Error('Usuario protegido')
    }

    // Verificar que el bot sea administrador.

    const bot = persona(
      meta,
      pids(conn.user)
    )

    if (
      !['admin', 'superadmin'].includes(bot?.admin)
    ) {
      throw Error('Bot sin administrador')
    }

    const user = p.id || p.jid

    if (!normalize(user)) {
      throw Error('JID no disponible')
    }

    // Recuperar el registro y motivo originales.

    const registro = buscar(
      readDB(),
      a
    ).hits[0]

    if (!registro) return false

    // ========================================================
    // 🚫 EXPULSAR
    // ========================================================

    const result = await api(() => {

      // Comprobar nuevamente que sigue bloqueado.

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

    if (
      status != null &&
      Number(status) !== 200
    ) {
      throw Error(
        'Expulsión rechazada: ' + status
      )
    }

    // Confirmar la expulsión si WhatsApp
    // no devuelve un estado.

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

    // ========================================================
    // 📢 AVISO UNIFICADO CON MOTIVO
    // ========================================================

    if (
      avisar &&
      AVISOS &&
      !paused()
    ) {

      await enviar(
        conn,
        chat,

        avisoExpulsion(
          user,
          registro[1]
        ),

        [user]
      )
    }

    return true

  } catch (e) {

    if (rate(e)) pause()

    if (!paused()) {
      console.warn(
        '[BLACKLIST]',
        e.message
      )
    }

    return false
  }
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

  // Exclusivamente grupos.

  if (
    !conn ||
    !m.isGroup ||
    !grupo(m.chat)
  ) return

  const cmd = String(command || '')
    .toLowerCase()
    .replace(/^\./, '')

  if (
    !['ln', 'unln', 'vln', 'clrn'].includes(cmd)
  ) {
    return
  }

  // Exclusivo para root owners.

  if (isROwner !== true) {
    return await denegar(conn, m)
  }

  if (mem.busy || paused()) return

  mem.busy = true

  const reply = (s, a) =>
    enviar(conn, m.chat, s, a)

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
    // 📋 .VLN — LISTA NUMERADA SIN OWNER
    // ========================================================

    if (cmd === 'vln') {

      const entries = list.map(([j, d]) => [
        normalize(j) || rids(j, d)[0],
        d
      ])

      if (entries.some(([j]) => !j)) {
        throw Error(
          'Registro inválido en blacklist.json'
        )
      }

      const cuerpo = entries.length

        ? `👥 *Bloqueados:* ${entries.length}\n\n` +

          entries.map(([j, d], i) =>

`*${i + 1}.* ${tag(j)}
📝 ${motivo(d.reason)}
📅 ${fecha(d.addedAt)}`

          ).join('\n\n') +

          '\n\n💡 Liberar: *.unln número*'

        : '✅ No hay usuarios bloqueados.'

      return await reply(
        panel(
          '📋 *LISTA NEGRA*',
          cuerpo
        ),

        entries.map(([j]) => j)
      )
    }

    // ========================================================
    // 🧹 .CLRN — LIMPIAR LISTA NEGRA
    // ========================================================

    if (cmd === 'clrn') {

      for (const [, d] of list) {
        d.banned = false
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
    // 🎯 SELECCIÓN POR NÚMERO, CITA O MENCIÓN
    // ========================================================

    let refs

    // .unln 1, .unln 2, .unln 3...

    if (
      cmd === 'unln' &&
      /^\d+$/.test(input)
    ) {

      const n = Number(input)

      const item =
        Number.isSafeInteger(n) && n >= 1
          ? list[n - 1]
          : null

      if (!item) {
        return await reply(
          '⚠️ Número inválido. Consultá *.vln*.'
        )
      }

      refs = rids(...item)

    } else {

      refs = seleccionar(m, cmd)
    }

    if (!valid(refs)) {
      return await reply(
        '⚠️ Citá o mencioná a un solo usuario.'
      )
    }

    // ========================================================
    // 🕊️ .UNLN — LIBERAR USUARIO
    // ========================================================

    if (cmd === 'unln') {

      let f = buscar(db, refs)

      // Resolver PN/LID incluso si ya salió del grupo.

      if (
        !f.hits.length &&
        !paused()
      ) {

        refs = await ampliarIds(
          conn,
          refs
        )

        f = buscar(db, refs)
      }

      if (
        !f.hits.length &&
        !paused()
      ) {

        const meta = await api(
          () => conn.groupMetadata(m.chat)
        )

        const p = persona(meta, refs)

        if (p) {

          f = buscar(
            db,
            ids(refs, pids(p))
          )
        }
      }

      if (!f.hits.length) {

        return await reply(
          'ℹ️ El usuario no está en la lista negra.'
        )
      }

      const now = Date.now()

      for (const [j, d] of f.hits) {

        db[j] = {
          ...d,
          banned: false,
          removedAt: now
        }
      }

      saveDB(db)

      const j = refs[0]

      return await reply(
        panel(
          '🕊️ *USUARIO LIBERADO*',

`👤 Usuario: ${tag(j)}
📝 Motivo original: ${motivo(f.hits[0][1].reason)}

✅ Bloqueo global retirado.`

        ),

        [j]
      )
    }

    // ========================================================
    // 🚫 .LN — BLOQUEAR PRESENTES O AUSENTES
    // ========================================================

    const meta = await api(
      () => conn.groupMetadata(m.chat)
    )

    // Recuperar el PN/LID del mensaje citado.
    // Ya no es obligatorio que esté en el grupo.

    let a = await ampliarIds(
      conn,
      refs
    )

    let p = persona(meta, a)

    const old = buscar(
      db,
      ids(a, pids(p))
    )

    a = await ampliarIds(
      conn,
      old.a
    )

    p = persona(meta, a)

    a = ids(a, pids(p))

    if (!valid(a)) {
      throw Error('Identidad contradictoria')
    }

    // Recuperar registros relacionados.

    const f = buscar(db, a)

    a = f.a

    p = persona(meta, a)

    a = ids(a, pids(p))

    if (!valid(a)) {
      throw Error('Identidad contradictoria')
    }

    // ========================================================
    // 👑 IDENTIFICAR AL OWNER
    // ========================================================

    const actor = await ampliarIds(
      conn,

      ids(
        m.sender,
        m.senderAlt,
        m.key?.participant,
        m.key?.participantAlt
      )
    )

    const actorP = persona(meta, actor)

    const actorIds = ids(
      actor,
      pids(actorP)
    )

    // ========================================================
    // 🛡️ PROTECCIONES
    // ========================================================

    if (
      !actorP ||
      (p && actorP === p) ||
      !comparable(a, actorIds) ||
      same(a, actorIds) ||

      await protegido(
        conn,
        meta,
        p,
        a
      )
    ) {

      return await reply(
        '⛔ Usuario protegido, identidad sin verificar o intento de autoexpulsión.'
      )
    }

    // Usar el identificador existente cuando sea posible.
    // Si ya salió, utilizar el identificador de la cita.

    const j =
      f.hits[0]?.[0] ||
      normalize(p?.id || p?.jid) ||
      a[0]

    if (!j) {
      throw Error('JID no disponible')
    }

    // ========================================================
    // 💾 GUARDAR BLOQUEO ANTES DE EXPULSAR
    // ========================================================

    db[j] = {
      ...db[j],

      banned: true,

      reason: motivo(
        input.replace(/@\S+/g, '')
      ),

      // Owner guardado internamente.
      // Nunca aparece en los avisos.

      addedBy: m.sender,

      addedAt: Date.now(),

      aliases: a
    }

    // Evitar registros duplicados PN/LID.

    for (const [k] of f.hits) {

      if (k !== j) {
        db[k].banned = false
      }
    }

    if (paused()) return

    saveDB(db)

    // ========================================================
    // 🚫 EXPULSAR DEL GRUPO ACTUAL SI ESTÁ PRESENTE
    // ========================================================

    const expulsado = p

      ? await kickUser(
          conn,
          m.chat,
          a,
          meta,
          false
        )

      : false

    const mention =
      normalize(p?.id || p?.jid) ||
      j

    // ========================================================
    // 📢 AVISO DEL GRUPO ORIGINAL
    // ========================================================

    if (
      AVISOS &&
      !paused()
    ) {

      await reply(

        p

          ? avisoExpulsion(
              mention,
              db[j],
              expulsado
            )

          : panel(
              '🚫 *LISTA NEGRA*',

`👤 Usuario: ${tag(mention)}
📝 Motivo: ${motivo(db[j].reason)}

ℹ️ Usuario no localizado en este grupo.
🔒 Bloqueo global registrado.`

            ),

        [mention]
      )
    }

    // ========================================================
    // 🌎 EXPULSAR DE TODOS LOS DEMÁS GRUPOS
    // ========================================================

    if (paused()) return

    try {

      const groups = await api(
        () => conn.groupFetchAllParticipating()
      )

      for (
        const g
        of Object.keys(groups || {})
      ) {

        if (paused()) break

        if (
          !grupo(g) ||
          g === m.chat
        ) continue

        // Consultar información actualizada.
        // No depender de participantes almacenados en caché.
        // Funciona aunque el usuario haya salido
        // del grupo donde se ejecutó .ln.

        await kickUser(
          conn,
          g,
          a,
          undefined,
          true
        )
      }

    } catch (e) {

      if (rate(e)) pause()

      console.warn(
        '[BLACKLIST] Expulsión global incompleta:',
        e.message
      )
    }

  } catch (e) {

    if (rate(e)) pause()

    if (!paused()) {

      console.warn(
        '[BLACKLIST]',
        e.message
      )

      await reply(
        '⚠️ Operación no completada: ' +
        motivo(e.message)
      )
    }

  } finally {

    mem.busy = false
  }
}

// ============================================================
// 🚨 AUTOEXPULSIÓN CON MOTIVO
// ============================================================

async function auto(conn, m, refs) {

  if (
    !conn ||
    !grupo(m?.chat) ||
    mem.busy ||
    paused() ||
    !valid(refs)
  ) return

  mem.busy = true

  try {

    const db = readDB()

    let f = buscar(db, refs)

    // ========================================================
    // 🔄 RESOLVER PN/LID DEL USUARIO BLOQUEADO
    // ========================================================

    if (
      !f.hits.length &&

      lista(db).some(([j, d]) =>
        !comparable(refs, rids(j, d))
      )
    ) {

      refs = await ampliarIds(
        conn,
        refs
      )

      f = buscar(db, refs)
    }

    // Si no está en la lista negra, no hacer nada.

    if (!f.hits.length) return

    // ========================================================
    // 🔕 EVITAR REPETIR EXPULSIONES
    // ========================================================

    if (
      !permitir(
        mem.auto,

        m.chat + ':' + f.hits[0][0],

        60000
      )
    ) return

    const meta = await api(
      () => conn.groupMetadata(m.chat)
    )

    const p = persona(meta, f.a)

    if (
      !p ||
      !valid(ids(refs, f.a, pids(p)))
    ) return

    // ========================================================
    // 🚫 EXPULSIÓN AUTOMÁTICA
    // ========================================================

    const ok = await kickUser(
      conn,
      m.chat,
      f.a,
      meta,
      false
    )

    // ========================================================
    // 📢 AVISO AUTOMÁTICO UNIFICADO
    // ========================================================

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

      const j = normalize(
        p.id || p.jid
      )

      await enviar(
        conn,
        m.chat,

        avisoExpulsion(
          j,
          f.hits[0][1]
        ),

        [j]
      )
    }

  } catch (e) {

    if (rate(e)) pause()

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

  for (
    const u
    of m.messageStubParameters || []
  ) {

    if (paused()) break

    await auto(
      conn || this,
      m,

      typeof u === 'string'

        ? ids(u)

        : pids(u)
    )
  }

  return false
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.command =
  /^(ln|unln|vln|clrn)$/i

handler.help = [
  'ln @usuario [motivo]',
  'unln @usuario',
  'unln número',
  'vln',
  'clrn'
]

handler.tags = ['owner']
handler.group = true

export default handler
