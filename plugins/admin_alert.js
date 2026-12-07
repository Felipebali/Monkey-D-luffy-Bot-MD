
// 📂 plugins/admin-warn.js
// ============================================================
// 🤖 WHATSAPP-BOT — ADMIN WARN V3.1
// 💎 OWNER EDITION — COMMAND FIX
//
// ✅ Comandos corregidos
// ✅ Exclusivo para owners
// ✅ Menciones reales PN / LID
// ✅ Advertencias por grupo
// ✅ Despromoción automática 3/3
// ✅ Protección de owners y bot
// 🚫 Sin expulsiones
// 🚫 Sin privados
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve('data/admin_warns.json')
const WARN_LIMIT = 3
const locks = new Set()

const commands = [
  'admad',
  'unadmad',
  'listadmad',
  'veradmad',
  'clearadmad'
]

const obj = x =>
  x && typeof x === 'object' && !Array.isArray(x)

const fail = s => {
  throw new Error(s)
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function loadWarns() {
  try {

    const db = JSON.parse(
      fs.readFileSync(FILE, 'utf8')
    )

    if (
      !obj(db) ||
      Object.values(db).some(g =>
        !obj(g) ||
        Object.values(g).some(r => !obj(r))
      )
    ) {
      fail('Base de advertencias inválida.')
    }

    return db

  } catch (e) {

    if (e.code === 'ENOENT') return {}

    throw e
  }
}

function saveWarns(db) {

  fs.mkdirSync(path.dirname(FILE), {
    recursive: true
  })

  fs.writeFileSync(
    FILE + '.tmp',
    JSON.stringify(db, null, 2),
    { mode: 0o600 }
  )

  fs.renameSync(FILE + '.tmp', FILE)
}

// ============================================================
// 🆔 IDENTIFICACIÓN PN / LID
// ============================================================

function normalize(
  jid,
  domain = 's.whatsapp.net'
) {

  let j = String(jid ?? '')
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

const participantIds = p => ids(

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

  a.filter(
    j => j.endsWith('@lid')
  ).length <= 1 &&

  a.filter(
    j => j.endsWith('@s.whatsapp.net')
  ).length <= 1

const admin = p =>

  ['admin', 'superadmin'].includes(p?.admin) ||

  p?.isAdmin === true ||

  p?.isSuperAdmin === true

const tag = j =>
  '@' + String(j).split('@')[0]

const date = () => new Date().toLocaleString(

  'es-UY',

  { timeZone: 'America/Montevideo' }
)

const count = r =>
  Math.max(0, Math.floor(Number(r?.count) || 0))

const clean = s =>

  String(s || '')
    .replace(/[\x00-\x1f]/g, ' ')
    .trim()
    .slice(0, 300)

// ============================================================
// 👤 BUSCAR PARTICIPANTE
// ============================================================

function findParticipant(meta, refs) {

  if (!Array.isArray(meta?.participants)) {

    fail('No pude consultar los participantes.')
  }

  const found = meta.participants.filter(

    p => same(participantIds(p), refs)
  )

  if (found.length > 1) {

    fail('Identidad ambigua.')
  }

  return found[0] || null
}

// ============================================================
// 🎯 OBTENER DESTINATARIO
//
// .admad: prioridad al mensaje citado.
// .unadmad: prioridad al mencionado.
// ============================================================

function getTarget(m, cmd) {

  const contexts = [

    m.msg?.contextInfo,

    m.message?.extendedTextMessage?.contextInfo,

    m.contextInfo

  ].filter(Boolean)

  const ctx = contexts.find(
    c => c.stanzaId || c.quotedMessage
  )

  const q = m.quoted

  const mentions = ids(

    m.mentionedJid || [],

    contexts.flatMap(c => c.mentionedJid || [])
  )

  // 🟢 Retirar advertencia mencionando.

  if (cmd === 'unadmad' && mentions.length) {

    return {
      refs: mentions,
      quoted: false
    }
  }

  // 💬 Advertir citando.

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

      fail('Citá un mensaje de este grupo.')
    }

    if (

      ctx?.stanzaId &&

      (q?.key?.id || q?.id) &&

      ctx.stanzaId !== (q?.key?.id || q?.id)

    ) {

      fail('Cita contradictoria.')
    }

    return {

      refs: ids(

        q?.sender,

        ctx?.participant,

        q?.key?.participant,

        q?.key?.participantAlt
      ),

      quoted: true
    }
  }

  return {
    refs: mentions,
    quoted: false
  }
}

// ============================================================
// 👑 PROTEGER OWNERS, BOT Y CREADOR
// ============================================================

function protectedTarget(
  conn,
  meta,
  p,
  refs,
  strict = false
) {

  if (

    p?.admin === 'superadmin' ||

    p?.isSuperAdmin === true

  ) {

    return true
  }

  const owners = global.owner || []

  const ownerIds = (

    Array.isArray(owners)
      ? owners
      : [owners]

  ).map(o => {

    const v = Array.isArray(o)
      ? o[0]
      : o

    return obj(v)

      ? ids(
          participantIds(v),
          v.number,
          v.numero
        )

      : ids(v)

  }).filter(a => a.length)

  const bot = participantIds(conn.user)

  if (strict && (!ownerIds.length || !bot.length)) {

    return true
  }

  const groups = [

    bot,

    ids(meta.owner, meta.ownerPn),

    ...ownerIds

  ].filter(a => a.length)

  for (const a of groups) {

    const member = findParticipant(meta, a)

    const linked = ids(

      a,

      participantIds(member)
    )

    if (

      member === p ||

      same(linked, refs)

    ) {

      return true
    }

    // No quitar admin si no se puede
    // descartar una identidad protegida.

    if (

      strict &&

      !member &&

      !linked.some(j =>

        refs.some(k =>

          j.split('@')[1] === k.split('@')[1]
        )
      )

    ) {

      return true
    }
  }

  return false
}

// ============================================================
// 🔎 BUSCAR ADVERTENCIAS PN / LID
// ============================================================

function findRecords(warns, refs) {

  let aliases = ids(refs)

  const hits = []

  let changed = true

  while (changed) {

    changed = false

    for (const [j, r] of Object.entries(warns)) {

      if (hits.some(([k]) => k === j)) {
        continue
      }

      const a = ids(

        j,

        Array.isArray(r.aliases)
          ? r.aliases
          : []
      )

      if (!same(aliases, a)) continue

      aliases = ids(aliases, a)

      hits.push([j, r])

      changed = true
    }
  }

  if (!valid(aliases)) {

    fail('Identidades PN/LID contradictorias.')
  }

  return {
    aliases,
    hits
  }
}

// ============================================================
// 🎨 DISEÑO DE MENSAJES
// ============================================================

const header = title =>

  `╭━━━〔 ⚠️ 〕━━━╮
   *${title}*
╰━━━━━━━━━━━━━━╯

`

const footer =

  '\n\n╰━━━━━━━━━━━━━━━━━━╯\n      ⚙️ *WHATSAPP-BOT*'

// ============================================================
// 🚨 DETECTAR ERROR 429
// ============================================================

const rate = e => [

  e?.message,

  e?.data,

  e?.status,

  e?.statusCode,

  e?.output?.statusCode,

  e

].some(v =>

  /rate[-_ ]?overlimit|too many requests|rate limit|^429$/i

    .test(String(v || ''))
)

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    conn,
    command,
    text = '',
    usedPrefix = '.'
  } = {}
) => {

  // 🚫 Sin privados.

  if (

    !conn ||

    !m.isGroup ||

    !String(m.chat).endsWith('@g.us')

  ) return

  // ✅ Normalizar comando.

  const cmd =
    String(command || '')
      .toLowerCase()
      .replace(/^\./, '')

  if (!commands.includes(cmd)) return

  // ==========================================================
  // 👑 EXCLUSIVO PARA OWNERS PRINCIPALES
  // ==========================================================

  // El handler principal verifica handler.rowner = true.
  // Igual que el plugin de lista negra que funciona.

  // Evitar operaciones simultáneas.

  if (locks.has(m.chat)) return

  locks.add(m.chat)

  const send = (
    title,
    body,
    mentions = []
  ) =>

    conn.sendMessage(

      m.chat,

      {
        text: header(title) + body + footer,
        mentions: ids(mentions)
      },

      { quoted: m }
    )

  try {

    // ========================================================
    // 📋 LISTAR / LIMPIAR ADVERTENCIAS
    // ========================================================

    if (

      cmd === 'listadmad' ||

      cmd === 'clearadmad'

    ) {

      const db = loadWarns()

      const g = db[m.chat] || {}

      const entries = Object.entries(g)

        .filter(([, r]) => count(r) > 0)

      // 🧹 Limpiar todas.

      if (cmd === 'clearadmad') {

        db[m.chat] = {}

        saveWarns(db)

        return await send(

          'ADVERTENCIAS LIMPIADAS',

          `🧹 Registros eliminados: *${entries.length}*`
        )
      }

      // 📋 Lista vacía.

      if (!entries.length) {

        return await send(

          'ADVERTENCIAS DE ADMINS',

          '✅ No hay advertencias activas.'
        )
      }

      // 📋 Mostrar registros.

      return await send(

        'ADVERTENCIAS DE ADMINS',

        entries.slice(0, 30).map(([j, r], i) =>

`*${i + 1}.* 👤 ${tag(j)}
📊 ${count(r)}/${WARN_LIMIT}
📝 ${r.motivos?.at(-1)?.motivo || 'Sin motivo'}`

        ).join('\n\n') +

        `\n\n👥 Total de registros: ${entries.length}`,

        entries.slice(0, 30).map(([j]) => j)
      )
    }

    // ========================================================
    // 🎯 IDENTIFICAR AL ADMINISTRADOR
    // ========================================================

    const selection = getTarget(m, cmd)

    let refs = selection.refs

    if (

      !refs.length ||

      (!selection.quoted && !valid(refs))

    ) {

      fail(
        `Citá o mencioná a un solo administrador. Ejemplo: ${usedPrefix}${cmd} @usuario`
      )
    }

    const meta =
      await conn.groupMetadata(m.chat)

    const p = findParticipant(meta, refs)

    // No vincular identidades de personas distintas.

    if (

      p &&

      (

        !valid(participantIds(p)) ||

        (

          !selection.quoted &&

          !refs.every(
            j => participantIds(p).includes(j)
          )
        )
      )

    ) {

      fail(
        'No pude verificar los identificadores del usuario.'
      )
    }

    if (cmd === 'admad' && !p) {

      fail('El administrador no figura en el grupo.')
    }

    if (p && selection.quoted) {

      refs = participantIds(p)
    }

    if (!valid(refs)) {

      fail('Identidad no verificable.')
    }

    // ========================================================
    // 💾 BUSCAR REGISTROS
    // ========================================================

    const db = loadWarns()

    const g = db[m.chat] ||
      (db[m.chat] = {})

    const f = findRecords(

      g,

      ids(refs, participantIds(p))
    )

    const j =

      normalize(p?.id || p?.jid) ||

      f.hits[0]?.[0] ||

      refs[0]

    const r = {

      count: f.hits.reduce(
        (n, [, v]) => n + count(v),
        0
      ),

      motivos: f.hits.flatMap(

        ([, v]) =>

          Array.isArray(v.motivos)
            ? v.motivos
            : []
      ),

      aliases: f.aliases,

      updatedAt: date()
    }

    const saveRecord = () => {

      // Un solo registro para el PN y LID.

      for (const [k] of f.hits) {

        delete g[k]
      }

      if (r.count > 0) {

        g[j] = r
      }

      saveWarns(db)
    }

    // ========================================================
    // 📜 VER HISTORIAL
    // ========================================================

    if (cmd === 'veradmad') {

      if (!r.count) {

        return await send(

          'SIN ADVERTENCIAS',

          `✅ ${tag(j)} no tiene advertencias.`,

          [j]
        )
      }

      return await send(

        'HISTORIAL DE ADVERTENCIAS',

        `👤 ${tag(j)}
📊 Total: *${r.count}/${WARN_LIMIT}*

` +

        r.motivos.slice(-10).map((v, i) =>

`${i + 1}. 📝 ${v.motivo || 'Sin motivo'}
📅 ${v.fecha || 'Sin fecha'}
👮 Por: ${tag(v.otorgadaPor || v.admin || 'desconocido')}`

        ).join('\n\n'),

        [

          j,

          ...r.motivos.slice(-10).map(
            v => v.otorgadaPor || v.admin
          )
        ]
      )
    }

    // ========================================================
    // 🟢 RETIRAR UNA ADVERTENCIA
    // ========================================================

    if (cmd === 'unadmad') {

      if (!r.count) {

        return await send(

          'SIN ADVERTENCIAS',

          `✅ ${tag(j)} no tiene advertencias.`,

          [j]
        )
      }

      r.count--

      r.motivos.pop()

      saveRecord()

      return await send(

        'ADVERTENCIA RETIRADA',

        `👤 ${tag(j)}
📊 Advertencias actuales: *${r.count}/${WARN_LIMIT}*`,

        [j]
      )
    }

    // ========================================================
    // ⚠️ DAR ADVERTENCIA
    // ========================================================

    if (!admin(p)) {

      fail(
        'Este sistema es exclusivamente para advertir administradores.'
      )
    }

    // ========================================================
    // 🚫 NO ADVERTIRSE A UNO MISMO
    // ========================================================

    const actor = ids(

      m.sender,

      m.senderAlt,

      m.key?.participant,

      m.key?.participantAlt
    )

    const actorP =
      findParticipant(meta, actor)

    if (

      actorP === p ||

      same(
        ids(actor, participantIds(actorP)),
        f.aliases
      )

    ) {

      fail('No podés advertirte a vos mismo.')
    }

    // ========================================================
    // 👑 PROTEGER USUARIOS
    // ========================================================

    if (
      protectedTarget(
        conn,
        meta,
        p,
        f.aliases
      )
    ) {

      fail(
        'Usuario protegido: owner, bot o creador del grupo.'
      )
    }

    // ========================================================
    // 📝 MOTIVO
    // ========================================================

    const reason = clean(

      String(text).replace(/@\S+/g, '')

    ) || 'Sin motivo especificado.'

    // ========================================================
    // 💾 GUARDAR ADVERTENCIA
    // ========================================================

    if (r.count < WARN_LIMIT) {

      r.count++

      r.motivos.push({

        motivo: reason,

        fecha: date(),

        otorgadaPor: normalize(m.sender)
      })

      saveRecord()
    }

    // ========================================================
    // 📢 AVISO DE ADVERTENCIA
    // ========================================================

    if (r.count < WARN_LIMIT) {

      return await send(

        'ADVERTENCIA REGISTRADA',

`👤 *Administrador:* ${tag(j)}
🛡️ *Aplicada por:* ${tag(m.sender)}
📝 *Motivo:* ${reason}
📅 ${date()}

📊 *Advertencias:* ${r.count}/${WARN_LIMIT}
⚠️ *Restantes:* ${WARN_LIMIT - r.count}

` +

        (

          r.count === 2

            ? '🚨 La próxima advertencia provocará la despromoción.'

            : '📌 Al llegar a 3 perderá el administrador.'
        ),

        [j, m.sender]
      )
    }

    // ========================================================
    // 🔥 TRES ADVERTENCIAS
    //
    // Quitar administrador.
    // NO expulsar del grupo.
    // ========================================================

    if (
      protectedTarget(
        conn,
        meta,
        p,
        f.aliases,
        true
      )
    ) {

      fail(
        '3/3 guardadas. No pude descartar una identidad protegida.'
      )
    }

    // 🤖 Comprobar permisos del bot.

    if (

      !admin(
        findParticipant(
          meta,
          participantIds(conn.user)
        )
      )

    ) {

      fail(
        '3/3 guardadas. El bot necesita ser administrador.'
      )
    }

    // Utilizar el identificador original del grupo.

    const removalId = p.id || p.jid

    if (!normalize(removalId)) {

      fail(
        '3/3 guardadas. Identificador no disponible.'
      )
    }

    const result =
      await conn.groupParticipantsUpdate(

        m.chat,

        [removalId],

        'demote'
      )

    const status = Array.isArray(result)

      ? result[0]?.status

      : result?.status

    // ========================================================
    // 🛡️ VERIFICAR DESPROMOCIÓN
    // ========================================================

    if (

      status != null &&

      Number(status) !== 200

    ) {

      fail(
        `WhatsApp rechazó la despromoción (${status}). Advertencias conservadas.`
      )
    }

    // Si no hay estado, comprobar el grupo.

    if (status == null) {

      const fresh =
        await conn.groupMetadata(m.chat)

      const member =
        findParticipant(fresh, f.aliases)

      if (!member || admin(member)) {

        fail(
          'Despromoción sin confirmar. Advertencias conservadas.'
        )
      }
    }

    // ========================================================
    // 🧹 REINICIAR ADVERTENCIAS
    //
    // Solo después de una despromoción exitosa.
    // ========================================================

    const freshDB = loadWarns()

    const group = freshDB[m.chat] || {}

    for (

      const [k]

      of findRecords(group, f.aliases).hits

    ) {

      delete group[k]
    }

    saveWarns(freshDB)

    // ========================================================
    // 📢 AVISO FINAL
    // ========================================================

    return await send(

      'ADMINISTRADOR DESPROMOVIDO',

`👤 ${tag(j)}
📊 *Advertencias:* ${WARN_LIMIT}/${WARN_LIMIT}
📝 *Motivo final:* ${r.motivos.at(-1)?.motivo || reason}

🚫 Se retiró el administrador.
✅ Sigue dentro del grupo.
🧹 Advertencias reiniciadas.`,

      [j]
    )

  } catch (e) {

    console.warn(

      '[ADMIN-WARN]',

      clean(e?.message || 'Error desconocido')
    )

    // No insistir cuando WhatsApp
    // está limitando las solicitudes.

    if (!rate(e)) {

      try {

        await send(

          'AVISO',

          `⚠️ ${clean(
            e?.message ||
            'No se pudo completar la operación.'
          )}`
        )

      } catch {}
    }

  } finally {

    locks.delete(m.chat)
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN — COMMAND FIX
// ============================================================

handler.command =
  /^(admad|unadmad|listadmad|veradmad|clearadmad)$/i

handler.help = [

  'admad @usuario <motivo>',

  'unadmad @usuario',

  'listadmad',

  'veradmad @usuario',

  'clearadmad'
]

handler.tags = ['owner']

handler.group = true

// 🚫 No requiere que el owner sea admin.

handler.admin = false

handler.botAdmin = false

// 👑 SOLO OWNERS PRINCIPALES.

handler.rowner = true

export default handler
