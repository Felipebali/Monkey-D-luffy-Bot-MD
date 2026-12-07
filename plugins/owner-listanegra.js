
// 📂 plugins/propietario-listanegra.js
// ============================================================
// 🤖 WHATSAPP-BOT — SECURITY DATABASE V3.0
// 🛡️ GLOBAL SECURITY EDITION
//
// ✅ Bloqueo y expulsión en un mismo aviso
// ✅ Menciones reales PN/LID
// ✅ Fecha y hora de Uruguay
// ✅ Expedientes individuales
// ✅ Expulsión global
// ✅ Autoexpulsión al hablar o ingresar
// ✅ Reacciones originales
// ✅ Exclusivo para owners
// ✅ Protección contra error 429
// 🚫 Sin privados
// ============================================================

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
const SEP = '━━━━━━━━━━━━━━━━━━'

// ============================================================
// 🎨 DISEÑO SECURITY DATABASE
// ============================================================

function panel(icono, titulo, cuerpo) {
  return `╔══════════════════╗
     🤖 *WHATSAPP-BOT*
   *SECURITY DATABASE*
╚══════════════════╝

${icono} *${titulo}*

${SEP}

${cuerpo}

${SEP}

╔══════════════════╗
     🛡️ *GLOBAL SECURITY*
       *WHATSAPP-BOT*
╚══════════════════╝`
}

// ============================================================
// 📅 FECHA Y HORA DE URUGUAY
// ============================================================

function fechaRegistro(valor) {

  const fecha = new Date(Number(valor))

  if (
    !valor ||
    !Number.isFinite(fecha.getTime())
  ) return 'Sin fecha'

  return fecha.toLocaleDateString('es-UY', {
    timeZone: 'America/Montevideo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  })
}

function horaRegistro(valor) {

  const fecha = new Date(Number(valor))

  if (
    !valor ||
    !Number.isFinite(fecha.getTime())
  ) return 'Sin hora'

  return fecha.toLocaleTimeString('es-UY', {
    timeZone: 'America/Montevideo',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })
}

const autorTag = j =>
  normalize(j)
    ? tag(normalize(j))
    : 'No registrado'

const aviso = texto =>
  panel('⚠️', 'SEGURIDAD', texto)

// ============================================================
// 🚨 AVISO DE BLOQUEO Y EXPULSIÓN
// ============================================================

function avisoBloqueo(mention, registro, expulsado) {

  return panel(
    '🚨',
    'ALERTA DE SEGURIDAD',

`👤 *Usuario:* ${tag(mention)}
👑 *Bloqueado por:* ${autorTag(registro.addedBy)}
📝 *Motivo:* ${motivo(registro.reason)}
📅 *Fecha:* ${fechaRegistro(registro.addedAt)}
🕒 *Hora:* ${horaRegistro(registro.addedAt)}

${SEP}

📡 *PROTOCOLO DE SEGURIDAD*

[✓] Usuario identificado
[✓] Registro almacenado
[✓] Bloqueo global aplicado
${expulsado
    ? '[✓] Expulsión confirmada en este grupo'
    : '[!] Expulsión no confirmada en este grupo'}

${SEP}

🔴 *ESTADO: BLACKLISTED*
🌐 Alcance: Global
🔒 Acceso restringido

⚠️ Se intentará expulsarlo de los grupos protegidos donde el bot tenga permisos.`

  )
}

// ============================================================
// 🚫 AVISO DE EXPULSIÓN AUTOMÁTICA
// ============================================================

function avisoAuto(mention, registro) {

  return panel(
    '🚨',
    'ACCESO NO AUTORIZADO',

`👤 *Usuario:* ${tag(mention)}
📝 *Motivo:* ${motivo(registro.reason)}
📅 *Bloqueado desde:* ${fechaRegistro(registro.addedAt)}

${SEP}

[✓] Identidad verificada
[✓] Coincidencia en base de datos
[✓] Expulsión automática confirmada

${SEP}

🚫 *ACCESS DENIED*

🔴 El bloqueo global continúa vigente.`

  )
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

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

if (!mem.auto) mem.auto = new Map()

const sleep = ms =>
  new Promise(r => setTimeout(r, ms))

const grupo = j =>
  typeof j === 'string' &&
  j.endsWith('@g.us')

const obj = x =>
  x &&
  typeof x === 'object' &&
  !Array.isArray(x)

// ============================================================
// 🆔 IDENTIFICADORES PN / LID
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

const tag = j =>
  '@' + j.split('@')[0]

const comparable = (a, b) =>
  a.some(j =>
    b.some(k =>
      j.split('@')[1] === k.split('@')[1]
    )
  )

const rids = (j, d) => ids(
  j,
  normalize(d?.lid, 'lid'),
  d?.phoneNumber,
  Array.isArray(d?.aliases) ? d.aliases : []
)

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
// 👑 PROTEGER OWNERS, BOT Y CREADOR
// ============================================================

function protegido(conn, meta, p, a) {

  const raw = Array.isArray(global.owner)
    ? global.owner
    : global.owner
      ? [global.owner]
      : []

  const owners = raw.map(o => {

    const v = Array.isArray(o)
      ? o[0]
      : o

    return obj(v)
      ? ids(pids(v), v.number, v.numero)
      : ids(v)
  })

  if (
    !owners.length ||
    owners.some(x => !valid(x)) ||
    !valid(pids(conn.user))
  ) {

    return true
  }

  if (
    p.admin === 'superadmin' ||
    p.isSuperAdmin === true
  ) {

    return true
  }

  const refs = [
    pids(conn.user),
    ...owners,
    ids(meta.owner, meta.ownerPn)
  ].filter(x => x.length)

  for (const r of refs) {

    const member = persona(meta, r)

    const linked = ids(
      r,
      pids(member)
    )

    if (
      member === p ||
      same(a, linked)
    ) {

      return true
    }

    if (!member && !comparable(a, linked)) {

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

  fs.renameSync(
    FILE + '.tmp',
    FILE
  )
}

const lista = d =>
  Object.entries(d).filter(
    ([, v]) => v.banned === true
  )

// ============================================================
// 🔎 BUSCAR USUARIO BLOQUEADO
// ============================================================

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

const motivo = t =>
  String(t || '')
    .replace(/[\x00-\x1f]/g, ' ')
    .trim()
    .slice(0, 160) ||
  'No especificado'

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
// 📢 ENVIAR MENSAJES CON MENCIONES REALES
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

// ============================================================
// 🎭 SISTEMA DE REACCIONES
//
// .ln   → 🚫
// .unln → 🕊️
// .vln  → 📋
// .clrn → 🧹
// ============================================================

async function reaccionar(conn, m, emoji) {

  if (!REACCIONES || !emoji || paused()) {

    return false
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

    } else {

      console.warn(
        '[BLACKLIST] No hay clave para reaccionar.'
      )

      return false
    }

    return true

  } catch (e) {

    if (rate(e)) {

      pause()

    } else {

      console.warn(
        '[BLACKLIST] Reacción no enviada:',
        e?.message || 'Error desconocido'
      )
    }

    return false
  }
}

// ============================================================
// 🎯 SELECCIONAR USUARIO
//
// .ln prioriza al citado.
// .unln prioriza al mencionado.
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

  if (cmd === 'unln' && menc.length) {

    return menc
  }

  if (q || ctx) {

    if (
      [
        ctx?.remoteJid,
        q?.chat,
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

    const j = normalize(
      ctx?.participant ||
      q?.key?.participant ||
      q?.sender ||
      q?.participant
    )

    if (!j) {

      throw Error(
        'No pude identificar al autor citado'
      )
    }

    return [j]
  }

  return menc
}

// ============================================================
// 🔪 EXPULSIÓN DIRECTA — IGUAL QUE .K
// ============================================================

async function kickUser(
  conn,
  chat,
  refs,
  meta,
  manual = false
) {

  if (paused()) return false

  try {

    meta = meta || await api(
      () => conn.groupMetadata(chat)
    )

    const p = persona(meta, refs)

    if (!p) return false

    const a = ids(refs, pids(p))

    // 👑 Proteger owners.

    if (protegido(conn, meta, p, a)) {

      throw Error('Usuario protegido')
    }

    // 🤖 Verificar permisos del bot.

    const bot = persona(
      meta,
      pids(conn.user)
    )

    if (
      !['admin', 'superadmin'].includes(bot?.admin)
    ) {

      throw Error('Bot sin administrador')
    }

    // 🆔 Identidad real del participante.

    const user = p.id || p.jid

    const mention = normalize(user)

    if (!mention) {

      throw Error('JID no disponible')
    }

    const record = buscar(
      readDB(),
      a
    ).hits[0]

    if (!record) return false

    // ========================================================
    // 🔪 EXPULSAR USUARIO
    // ========================================================

    const result = await api(() => {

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

    // Confirmar si WhatsApp no devuelve estado.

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

    console.log(
      '[BLACKLIST] Expulsión confirmada.'
    )

    // ========================================================
    // 📢 AVISO SECURITY DATABASE
    //
    // Manual: bloqueo + expulsión.
    // Automático: acceso no autorizado.
    // ========================================================

    if (AVISOS) {

      await enviar(
        conn,
        chat,

        manual
          ? avisoBloqueo(
              mention,
              record[1],
              true
            )
          : avisoAuto(
              mention,
              record[1]
            ),

        manual
          ? [
              mention,
              normalize(record[1].addedBy)
            ]
          : [mention]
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
    text = ''
  } = {}
) => {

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
  ) return

  if (mem.busy) {

    console.warn(
      '[BLACKLIST] Operación en curso.'
    )

    return
  }

  mem.busy = true

  const reply = (s, a) =>
    enviar(conn, m.chat, s, a)

  try {

    // ========================================================
    // 🎭 REACCIÓN INICIAL
    // ========================================================

    const emojis = {
      ln: '🚫',
      unln: '🕊️',
      vln: '📋',
      clrn: '🧹'
    }

    await reaccionar(
      conn,
      m,
      emojis[cmd]
    )

    // ========================================================
    // 💾 LEER BASE DE DATOS
    // ========================================================

    const db = readDB()

    const list = lista(db)

    const input = String(text).trim()

    // ========================================================
    // 📂 VER LISTA NEGRA — SECURITY DATABASE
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

        ? `🔐 *ACCESO:* ROOT OWNER
🚫 *Bloqueos activos:* ${String(entries.length).padStart(3, '0')}
🌐 *Alcance:* Global

[✓] DATABASE LOADED

${SEP}

` +

          entries.map(([j, d], i) =>

`┏━━〔 📂 *REGISTRO #${String(i + 1).padStart(3, '0')}* 〕━━┓

👤 *Usuario:* ${tag(j)}
📝 *Motivo:* ${motivo(d.reason)}
👑 *Bloqueado por:* ${autorTag(d.addedBy)}
📅 *Fecha:* ${fechaRegistro(d.addedAt)}
🕒 *Hora:* ${horaRegistro(d.addedAt)}
🔴 *Estado:* BLACKLISTED

┗━━━━━━━━━━━━━━━━┛`

          ).join('\n\n') +

`\n\n${SEP}

⚙️ *CONTROL ADMINISTRATIVO*

🔓 *.unln número* — Liberar
🚫 *.ln* — Bloquear
🧹 *.clrn* — Limpiar lista
📋 *.vln* — Consultar registros`

        : `🔐 *ACCESO:* ROOT OWNER
👥 *Bloqueos activos:* 000

✅ *DATABASE CLEAN*

No hay usuarios bloqueados actualmente.

💡 Usá *.ln* citando o mencionando al usuario.`

      return await reply(

        panel(
          '📂',
          'LISTA NEGRA',
          cuerpo
        ),

        entries.flatMap(([j, d]) => [
          j,
          normalize(d.addedBy)
        ])
      )
    }

    // ========================================================
    // 🧹 LIMPIEZA GENERAL — .CLRN
    // ========================================================

    if (cmd === 'clrn') {

      for (const [, d] of list) {

        d.banned = false
      }

      saveDB(db)

      const ahora = Date.now()

      const autor = normalize(
        m.key?.participant || m.sender
      )

      return await reply(

        panel(
          '🧹',
          'LIMPIEZA GENERAL COMPLETADA',

`👑 *Ejecutado por:* ${autorTag(autor)}
📅 *Fecha:* ${fechaRegistro(ahora)}
🕒 *Hora:* ${horaRegistro(ahora)}

📊 *RESUMEN DE OPERACIÓN*

🔴 Bloqueos anteriores: ${list.length}
🕊️ Registros liberados: ${list.length}
🟢 Bloqueos actuales: 0

${SEP}

[✓] Registros procesados
[✓] Bloqueos desactivados
[✓] Restricciones retiradas
[✓] Base de datos actualizada

✅ *BLACKLIST CLEARED*

📂 Lista negra vacía.
💾 Se conservan los registros existentes.`

        ),

        [autor]
      )
    }

    // ========================================================
    // 🎯 SELECCIONAR DESTINATARIO
    // ========================================================

    let refs = seleccionar(m, cmd)

    // Liberar mediante posición de la lista.

    if (
      cmd === 'unln' &&
      !refs.length &&
      /^\d+$/.test(input)
    ) {

      const item = list[Number(input) - 1]

      if (!item) {

        return await reply(

          aviso(
            '⚠️ *POSICIÓN INVÁLIDA*\n\n' +
            'Usá *.vln* para consultar la lista.'
          )
        )
      }

      refs = rids(...item)
    }

    if (!valid(refs)) {

      return await reply(

        aviso(
          '⚠️ *FALTA UN USUARIO VÁLIDO*\n\n' +
          'Citá o mencioná a un solo usuario.'
        )
      )
    }

    // ========================================================
    // 🕊️ QUITAR DE LA LISTA NEGRA — .UNLN
    // ========================================================

    if (cmd === 'unln') {

      let f = buscar(db, refs)

      if (!f.hits.length && !paused()) {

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

          aviso(
            'ℹ️ *USUARIO SIN BLOQUEO*\n\n' +
            'El usuario no está en la lista negra.'
          )
        )
      }

      for (const [j, d] of f.hits) {

        db[j] = {
          ...d,
          banned: false,
          removedAt: Date.now()
        }
      }

      saveDB(db)

      const j = refs[0]

      const autor = normalize(
        m.key?.participant || m.sender
      )

      const ahora = Date.now()

      return await reply(

        panel(
          '🕊️',
          'ACCESO RESTABLECIDO',

`👤 *Usuario:* ${tag(j)}
👑 *Liberado por:* ${autorTag(autor)}
📝 *Motivo original:* ${motivo(f.hits[0][1].reason)}
📅 *Fecha:* ${fechaRegistro(ahora)}
🕒 *Hora:* ${horaRegistro(ahora)}

${SEP}

📡 *PROTOCOLO DE LIBERACIÓN*

[✓] Identidad verificada
[✓] Bloqueo desactivado
[✓] Base de datos actualizada
[✓] Restricción global retirada

🟢 *ESTADO: LIBERADO*

🔓 Ya no será expulsado por este bloqueo.`

        ),

        [j, autor]
      )
    }

    // ========================================================
    // 🚫 AGREGAR A LISTA NEGRA — .LN
    // ========================================================

    if (paused()) {

      console.warn(
        '[BLACKLIST] Pausa 429 activa.'
      )

      return
    }

    const meta = await api(
      () => conn.groupMetadata(m.chat)
    )

    const p = persona(meta, refs)

    if (
      !p ||
      !refs.every(j => pids(p).includes(j))
    ) {

      return await reply(

        aviso(
          '⚠️ *USUARIO NO ENCONTRADO*\n\n' +
          'Citá o mencioná a un participante del grupo.'
        )
      )
    }

    const old = buscar(
      db,
      ids(refs, pids(p))
    )

    const a = old.a

    // ========================================================
    // 🛡️ EVITAR AUTOEXPULSIONES
    // ========================================================

    const actor = ids(
      m.sender,
      m.senderAlt,
      m.key?.participant,
      m.key?.participantAlt
    )

    const actorP = persona(meta, actor)

    if (
      !actorP ||
      actorP === p ||
      same(a, ids(actor, pids(actorP))) ||
      protegido(conn, meta, p, a)
    ) {

      return await reply(

        aviso(
          '⛔ *ACCIÓN BLOQUEADA*\n\n' +
          'Usuario protegido o intento de autoexpulsión.'
        )
      )
    }

    // ========================================================
    // 💾 GUARDAR PN Y LID
    // ========================================================

    const j =
      old.hits[0]?.[0] ||
      normalize(p.id || p.jid)

    if (!j) {

      throw Error('JID no disponible')
    }

    db[j] = {

      ...db[j],

      banned: true,

      reason: motivo(
        input.replace(/@\S+/g, '')
      ),

      addedBy: m.sender,

      addedAt: Date.now(),

      aliases: a
    }

    for (const [k] of old.hits) {

      if (k !== j) {

        db[k].banned = false
      }
    }

    saveDB(db)

    // ========================================================
    // 🔪 EXPULSAR DEL GRUPO ACTUAL
    //
    // Un solo aviso con bloqueo y expulsión.
    // ========================================================

    const expulsado = await kickUser(
      conn,
      m.chat,
      a,
      meta,
      true
    )

    // Si falla la expulsión, informar el bloqueo
    // sin afirmar que el usuario fue expulsado.

    if (
      !expulsado &&
      AVISOS &&
      !paused()
    ) {

      const mention = normalize(
        p.id || p.jid
      )

      if (mention) {

        await reply(

          avisoBloqueo(
            mention,
            db[j],
            false
          ),

          [
            mention,
            normalize(db[j].addedBy)
          ]
        )
      }
    }

    if (paused()) return

    // ========================================================
    // 🌎 EXPULSAR DE LOS DEMÁS GRUPOS
    // ========================================================

    const groups = await api(
      () => conn.groupFetchAllParticipating()
    )

    for (
      const [g, info]
      of Object.entries(groups || {})
    ) {

      if (paused()) break

      if (
        !grupo(g) ||
        g === m.chat
      ) continue

      // Ignorar grupos sin coincidencia conocida.

      if (
        Array.isArray(info?.participants) &&
        info.participants.length &&
        !info.participants.some(
          p => same(pids(p), a)
        )
      ) continue

      await kickUser(
        conn,
        g,
        a,
        undefined,
        true
      )
    }

    // No se envía un resumen adicional.
    // Cada expulsión tiene su propio aviso.
    // No se repite la reacción.

  } catch (e) {

    if (rate(e)) pause()

    if (!paused()) {

      console.warn(
        '[BLACKLIST]',
        e.message
      )

      await reply(

        aviso(
          '⚠️ *OPERACIÓN NO COMPLETADA*\n\n' +
          motivo(e.message)
        )
      )
    }

  } finally {

    mem.busy = false
  }
}

// ============================================================
// 🚨 AUTOEXPULSIÓN CONTROLADA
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

    const f = buscar(
      readDB(),
      refs
    )

    if (!f.hits.length) return

    const now = Date.now()

    const key =
      m.chat + ':' + f.hits[0][0]

    // Limpiar memoria vencida.

    for (const [k, v] of mem.auto) {

      if (v <= now) {

        mem.auto.delete(k)
      }
    }

    if (
      mem.auto.has(key) ||
      mem.auto.size >= 2000
    ) return

    mem.auto.set(
      key,
      now + 60000
    )

    const meta = await api(
      () => conn.groupMetadata(m.chat)
    )

    const p = persona(meta, refs)

    if (
      !p ||
      !refs.every(j => pids(p).includes(j))
    ) return

    if (persona(meta, f.a) !== p) return

    await kickUser(
      conn,
      m.chat,
      f.a,
      meta
    )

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
// 🚨 AUTOEXPULSIÓN AL INGRESAR
// ============================================================

handler.before = async function (
  m,
  { conn } = {}
) {

  if (
    !m?.isGroup ||
    ![27, 31].includes(m.messageStubType)
  ) return false

  for (const u of m.messageStubParameters || []) {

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
// ⚙️ CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.command = /^(ln|unln|vln|clrn)$/i

handler.help = [
  'ln @usuario [motivo]',
  'unln @usuario',
  'unln número',
  'vln',
  'clrn'
]

handler.tags = ['owner']
handler.rowner = true
handler.group = true

export default handler
