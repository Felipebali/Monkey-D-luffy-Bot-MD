
import fs from 'fs'
import path from 'path'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import writeFileAtomic from 'write-file-atomic'
import { z } from 'zod'

// ============================================================
// ⚠️ WHATSAPP-BOT — SISTEMA DE ADVERTENCIAS V3.0 — SMART MODERATION
// ============================================================

const DATA_PATH = path.join(process.cwd(), 'data')
const WARNS_FILE = path.join(DATA_PATH, 'warns.json')

const WARN_LIMIT = 3
const AUTO_REMOVE = true
const MAX_HISTORY = 50

const schema = z.record(z.string(), z.record(z.string(), z.object({
  count: z.number().int().nonnegative(),
  motivos: z.array(z.object({ motivo: z.string().optional(), fecha: z.string().optional(), admin: z.string().optional() }).passthrough()),
  ids: z.array(z.string()).optional()
}).passthrough()))
const STATE = Symbol.for('whatsapp-bot.warn.v3')
if (!globalThis[STATE]) globalThis[STATE] = {
  queue: new PQueue({ concurrency: 1 }),
  seen: new LRUCache({ max: 10000, ttl: 600000 }),
  aliases: new LRUCache({ max: 5000, ttl: 300000 }),
  pause: 0
}
const state = globalThis[STATE]
function rateLimit(error) {
  const limited = Number(error?.output?.statusCode || error?.statusCode || error?.status) === 429 || /too many requests|rate.overlimit|\b429\b/i.test(String(error?.message || ''))
  if (limited) state.pause = Date.now() + 900000
  return limited
}

// ============================================================
// 📁 BASE DE DATOS
// ============================================================

if (!fs.existsSync(DATA_PATH)) {
  fs.mkdirSync(DATA_PATH, { recursive: true })
}

function loadWarns() {
  if (!fs.existsSync(WARNS_FILE)) return {}

  try {
    const data = fs.readFileSync(WARNS_FILE, 'utf8')
    const parsed = JSON.parse(data)

    if (!schema.safeParse(parsed).success) throw new Error('Base de advertencias inválida; no se modificó.')
    return parsed
  } catch (error) {
    console.error('[WARN] Error leyendo la base:', error)
    throw error
  }
}

function saveWarns(data) {
  try {
    if (!schema.safeParse(data).success) throw new Error('Registro inválido.')
    writeFileAtomic.sync(WARNS_FILE, JSON.stringify(data, null, 2), { mode: 0o600 })
    return true
  } catch (error) {
    console.error('[WARN] Error guardando:', error.message)
    return false
  }
}

// ============================================================
// 🔧 UTILIDADES
// ============================================================

function normalizeJid(jid) {
  if (!jid) return null

  return String(jid)
    .trim()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')
}

function getTag(jid) {
  return `@${String(jid).split('@')[0]}`
}

function getDate() {
  return new Date().toLocaleString('es-UY', {
    timeZone: 'America/Montevideo'
  })
}

function getGroupWarns(db, group) {
  if (!db[group]) db[group] = {}
  return db[group]
}

function getUserWarn(warns, jid) {
  if (!warns[jid]) {
    warns[jid] = {
      count: 0,
      motivos: []
    }
  }

  if (!Array.isArray(warns[jid].motivos)) {
    warns[jid].motivos = []
  }

  return warns[jid]
}

function validJid(value) {
  let id = normalizeJid(value)
  if (!id) return null
  if (/^\+?\d+$/.test(id)) id = id.replace(/^\+/, '') + '@s.whatsapp.net'
  return /^\d+@(lid|s\.whatsapp\.net)$/.test(id) ? id : null
}

function aliases(values) {
  return [...new Set(values.map(validJid).filter(Boolean))]
}

function participantIds(p) {
  return aliases([p.id, p.jid, /^\d+$/.test(String(p.lid)) ? p.lid + '@lid' : p.lid, p.pn, p.phoneNumber])
}

async function resolveIds(conn, participants, values) {
  const ids = new Set(aliases(values))
  const mapping = conn.signalRepository?.lidMapping
  await Promise.all([...ids].map(async id => {
    const cached = state.aliases.get(id)
    if (cached && participants.some(p => cached.every(a => participantIds(p).includes(a)))) { cached.forEach(a => ids.add(a)); return }
    let timer
    try {
      const task = id.endsWith('@lid')
        ? mapping?.getPNForLID?.(id)
        : mapping?.getLIDForPN?.(id)
      const raw = await Promise.race([
        Promise.resolve(task),
        new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500) })
      ])
      const domain = id.endsWith('@lid') ? 's.whatsapp.net' : 'lid'
      const alias = validJid(/^\d+$/.test(String(raw)) ? raw + '@' + domain : raw)
      if (alias?.endsWith('@' + domain)) ids.add(alias)
    } catch (error) { rateLimit(error) } finally { clearTimeout(timer) }
  }))
  const matches = participants.filter(p => participantIds(p).some(id => ids.has(id)))
  if (matches.length > 1) throw new Error('Identidad ambigua.')
  if (matches.length === 1) participantIds(matches[0]).forEach(id => ids.add(id))
  const result = [...ids]
  if (result.filter(id => id.endsWith('@lid')).length > 1 ||
      result.filter(id => id.endsWith('@s.whatsapp.net')).length > 1) {
    throw new Error('Identidad ambigua.')
  }
  if (matches.length === 1 && result.length === 2) for (const id of result) state.aliases.set(id, result)
  return { ids: result, participant: matches[0] }
}

async function getTarget(conn, m, warns) {
  const ctx = m.msg?.contextInfo || m.message?.extendedTextMessage?.contextInfo || {}
  const mentions = aliases([...(m.mentionedJid || []), ...(ctx.mentionedJid || [])])
  if (mentions.length > 1) throw new Error('Mencioná solamente a un usuario.')
  const q = m.quoted
  const values = mentions.length ? mentions : [q?.sender, q?.key?.participant,
    q?.key?.participantAlt, q?.participant, q?.senderPn, q?.senderLid,
    ctx.quotedMessage ? ctx.participant : null]
  if (!aliases(values).length) return null
  const participants = await getParticipants(conn, m.chat)
  if (!participants) throw new Error('No pude verificar los participantes del grupo.')
  const { ids, participant } = await resolveIds(conn, participants, values)
  const keys = Object.keys(warns).filter(key => ids.includes(validJid(key)) ||
    aliases(warns[key]?.ids || []).some(id => ids.includes(id)))
  const all = aliases([...ids, ...keys, ...keys.flatMap(key => warns[key]?.ids || [])])
  if (all.filter(id => id.endsWith('@lid')).length > 1 ||
      all.filter(id => id.endsWith('@s.whatsapp.net')).length > 1) throw new Error('Registros ambiguos.')
  const key = all.find(id => id.endsWith('@s.whatsapp.net')) || all[0]
  if (keys.length) {
    const merged = { count: 0, motivos: [], ids: all }
    for (const old of keys) {
      merged.count += getCount(warns[old])
      merged.motivos.push(...(Array.isArray(warns[old].motivos) ? warns[old].motivos : []))
      delete warns[old]
    }
    merged.motivos = merged.motivos.slice(-MAX_HISTORY)
    warns[key] = merged
  }
  return { key, ids: all, participant, jid: validJid(participant?.id || participant?.jid) || ids[0] }
}

function getReason(text, jid) {
  let reason = String(text || '').trim()

  // Quitar menciones escritas en el texto.
  if (jid) {
    const number = jid.split('@')[0]
    reason = reason.replace(
      new RegExp(`@${number}\\b`, 'g'),
      ''
    )
  }

  return reason.trim() || 'No se especificó un motivo.'
}

function getCount(warn) {
  return Math.max(0, Number(warn?.count) || 0)
}

function getFooter() {
  return '\n\n╰━━━━━━━━━━━━━━━━━━╯\n      ⚙️ *WHATSAPP-BOT*'
}

function getHeader(title) {
  return (
    '╭━━━〔 ⚠️ 〕━━━╮\n' +
    `   *${title}*\n` +
    '╰━━━━━━━━━━━━━━╯\n\n'
  )
}

async function react(conn, m, emoji) {
  try {
    await conn.sendMessage(m.chat, {
      react: { text: emoji, key: m.key }
    })
  } catch {}
}

async function send(conn, m, text, mentions = []) {
  return conn.sendMessage(
    m.chat,
    {
      text: text + getFooter(),
      mentions: [...new Set(mentions.filter(Boolean))]
    },
    { quoted: m }
  )
}

// ============================================================
// 🛡️ COMPROBACIÓN DE PARTICIPANTES
// ============================================================

async function getParticipants(conn, chat) {
  try {
    const metadata = await conn.groupMetadata(chat)
    return metadata?.participants || []
  } catch (error) {
    rateLimit(error)
    console.error('[WARN] No se pudo consultar el grupo:', error)
    return null
  }
}

function findParticipant(participants, jid) {
  const normalized = normalizeJid(jid)

  return participants?.find(p => {
    const ids = [p.id, p.jid, p.lid, p.phoneNumber]
      .filter(Boolean)
      .map(normalizeJid)

    return ids.includes(normalized)
  })
}

// ============================================================
// ⚠️ HANDLER PRINCIPAL
// ============================================================

const ejecutarHandler = async (
  m,
  {
    conn,
    text,
    usedPrefix,
    command,
    isAdmin,
    isBotAdmin,
    isROwner
  }
) => {
  if (!m.isGroup) {
    return m.reply('🚫 Este comando solo está disponible en grupos.')
  }

  const db = loadWarns()
  const warns = getGroupWarns(db, m.chat)

  const cmd = String(command || '').toLowerCase()

  // ==========================================================
  // ⚠️ DAR ADVERTENCIA
  // ==========================================================

  if ([
    'advertencia',
    'ad',
    'daradvertencia',
    'advertir',
    'warn'
  ].includes(cmd)) {
    if (!isAdmin && !isROwner) {
      return m.reply('🛡️ Solo los administradores pueden dar advertencias.')
    }

    const identity = await getTarget(conn, m, warns)
    const user = identity?.key

    if (!user) {
      return m.reply(
        `⚠️ *FALTA EL USUARIO*\n\n` +
        `Mencioná a una persona o respondé a su mensaje.\n\n` +
        `📌 *Ejemplo:*\n${usedPrefix}${cmd} @usuario spam`
      )
    }

    const targetParticipant = identity.participant
    if (!targetParticipant) return m.reply('❌ Ese usuario no figura como participante del grupo.')
    const participants = await getParticipants(conn, m.chat)
    if (!participants) return m.reply('❌ No pude verificar los participantes.')
    const bot = await resolveIds(conn, participants, [conn.user?.id, conn.user?.lid])
    const owners = Array.isArray(global.owner) ? global.owner : [global.owner]
    const protectedIds = await Promise.all(owners.map(o => resolveIds(conn, participants, [Array.isArray(o) ? o[0] : o])))
    if (!protectedIds.length || protectedIds.some(o => !o.ids.length || !o.ids.some(id => identity.ids.some(t => t.split('@')[1] === id.split('@')[1]))) || !bot.participant) return m.reply('⚠️ No pude verificar las identidades protegidas.')
    if ([bot, ...protectedIds].some(o => o.ids.some(id => identity.ids.includes(id)))) {
      return m.reply('🛡️ No se puede advertir al bot ni a un owner.')
    }
    if (['admin', 'superadmin'].includes(targetParticipant.admin)) {
      return m.reply('🛡️ No se puede advertir a un administrador del grupo.')
    }

    if (AUTO_REMOVE && !isBotAdmin) {
      return m.reply(
        '🤖 Necesito ser administrador para poder ejecutar expulsiones automáticas.'
      )
    }

    let motivo = String(text || '')
    for (const id of identity.ids) motivo = motivo.replace(new RegExp('@' + id.split('@')[0] + '\\b', 'g'), '')
    motivo = motivo.trim() || 'No se especificó un motivo.'
    const fecha = getDate()

    const userWarn = getUserWarn(warns, user)
    userWarn.ids = identity.ids

    const oldCount = getCount(userWarn)
    const newCount = oldCount + 1

    userWarn.count = newCount
    userWarn.motivos.push({
      motivo,
      fecha,
      admin: normalizeJid(m.sender) || 'desconocido'
    })

    if (userWarn.motivos.length > MAX_HISTORY) {
      userWarn.motivos = userWarn.motivos.slice(-MAX_HISTORY)
    }

    if (!saveWarns(db)) {
      return m.reply('❌ No se pudo guardar la advertencia. No se aplicó la sanción.')
    }

    await react(conn, m, '⚠️')

    // --------------------------------------------------------
    // 🚫 LÍMITE ALCANZADO
    // --------------------------------------------------------

    if (newCount >= WARN_LIMIT && AUTO_REMOVE) {
      const warningMessage =
        getHeader('LÍMITE DE ADVERTENCIAS') +
        `👤 *Usuario:* ${getTag(identity.jid)}\n` +
        `📋 *Advertencias:* ${newCount}/${WARN_LIMIT}\n` +
        `📝 *Último motivo:* ${motivo}\n\n` +
        '🚫 Se alcanzó el límite establecido.\n' +
        '🧹 Se intentará retirar al usuario del grupo.'

      try {
        // Avisar antes de intentar la expulsión.
        await send(conn, m, warningMessage, [identity.jid])

        if (Date.now() < state.pause) throw new Error('Moderación pausada temporalmente.')
        const current = await getParticipants(conn, m.chat)
        if (!current) throw new Error('Permisos no verificados.')
        const target = await resolveIds(conn, current, identity.ids)
        const currentBot = await resolveIds(conn, current, [conn.user?.id, conn.user?.lid])
        const actor = await resolveIds(conn, current, [m.sender, m.key?.participant, m.key?.participantAlt])
        const currentOwners = await Promise.all(owners.map(o => resolveIds(conn, current, [Array.isArray(o) ? o[0] : o])))
        if (!target.participant || ['admin','superadmin'].includes(target.participant.admin) || !['admin','superadmin'].includes(currentBot.participant?.admin) || (!isROwner && !['admin','superadmin'].includes(actor.participant?.admin)) || !currentOwners.length || currentOwners.some(o => !o.ids.some(id => target.ids.some(t => t.split('@')[1] === id.split('@')[1])) || o.ids.some(id => target.ids.includes(id))) || currentBot.ids.some(id => target.ids.includes(id)) || Date.now() < state.pause) throw new Error('Protecciones o permisos cambiaron.')
        const result = await conn.groupParticipantsUpdate(m.chat, [target.participant.id || target.participant.jid], 'remove')
        if (Array.isArray(result) && result.some(rateLimit)) throw new Error('Límite 429.')
        if (!Array.isArray(result) || !result.some(r => Number(r.status) === 200)) {
          const fresh = await getParticipants(conn, m.chat)
          if (!fresh || fresh.some(p => participantIds(p).some(id => identity.ids.includes(id)))) throw new Error('Expulsión no confirmada.')
        }

        // Borrar el registro solo después de una expulsión exitosa.
        delete warns[user]

        if (!saveWarns(db)) {
          console.error('[WARN] No se pudo guardar el borrado posterior a la expulsión.')
        }

        return
      } catch (error) {
        rateLimit(error)
        console.error('[WARN] Error al expulsar:', error)

        // Se conservan las advertencias si falla la expulsión.
        return send(
          conn,
          m,
          getHeader('EXPULSIÓN NO REALIZADA') +
          `👤 *Usuario:* ${getTag(identity.jid)}\n` +
          `📋 *Advertencias:* ${newCount}/${WARN_LIMIT}\n\n` +
          '❌ No se pudo expulsar al usuario.\n' +
          '⚠️ Las advertencias se conservaron.\n' +
          '🛡️ Revisá los permisos del bot.',
          [identity.jid]
        )
      }
    }

    // --------------------------------------------------------
    // 📣 AVISO NORMAL
    // --------------------------------------------------------

    const restantes = Math.max(0, WARN_LIMIT - newCount)

    const mensaje =
      getHeader('ADVERTENCIA REGISTRADA') +
      `👤 *Usuario:* ${getTag(identity.jid)}\n` +
      `🛡️ *Aplicada por:* ${getTag(m.sender)}\n` +
      `📝 *Motivo:* ${motivo}\n` +
      `📅 *Fecha:* ${fecha}\n\n` +
      `📊 *Advertencias:* ${newCount}/${WARN_LIMIT}\n` +
      `⚠️ *Restantes hasta el límite:* ${restantes}\n\n` +
      (restantes > 0
        ? '📌 Respetá las reglas del grupo para evitar nuevas sanciones.'
        : '⚠️ Se alcanzó el límite, pero la expulsión automática está desactivada.')

    return send(conn, m, mensaje, [identity.jid, m.sender])
  }

  // ==========================================================
  // 🟢 RETIRAR UNA ADVERTENCIA
  // ==========================================================

  else if ([
    'unwarn',
    'quitarwarn',
    'sacarwarn'
  ].includes(cmd)) {
    if (!isAdmin && !isROwner) {
      return m.reply('🛡️ Solo los administradores o el dueño pueden retirar advertencias.')
    }

    const identity = await getTarget(conn, m, warns)
    const target = identity?.key

    if (!target) {
      return m.reply('⚠️ Mencioná al usuario o respondé a uno de sus mensajes.')
    }

    const userWarn = warns[target]

    if (!userWarn || getCount(userWarn) === 0) {
      return send(
        conn,
        m,
        getHeader('SIN ADVERTENCIAS') +
        `✅ ${getTag(identity.jid)} no tiene advertencias registradas.`,
        [identity.jid]
      )
    }

    userWarn.count = Math.max(0, getCount(userWarn) - 1)

    if (Array.isArray(userWarn.motivos) && userWarn.motivos.length) {
      userWarn.motivos.pop()
    }

    const count = userWarn.count

    if (count === 0) {
      delete warns[target]
    }

    if (!saveWarns(db)) {
      return m.reply('❌ No se pudo guardar el cambio en las advertencias.')
    }

    await react(conn, m, '🟢')

    return send(
      conn,
      m,
      getHeader('ADVERTENCIA RETIRADA') +
      `👤 *Usuario:* ${getTag(identity.jid)}\n` +
      `🛡️ *Gestionado por:* ${getTag(m.sender)}\n\n` +
      `📊 *Advertencias actuales:* ${count}/${WARN_LIMIT}\n` +
      '✅ La modificación fue guardada correctamente.',
      [identity.jid, m.sender]
    )
  }

  // ==========================================================
  // 🔎 INFORMACIÓN DE UN USUARIO
  // ==========================================================

  else if (['warninfo', 'infowarn'].includes(cmd)) {
    const identity = await getTarget(conn, m, warns)
    const target = identity?.key

    if (!target) {
      return m.reply('⚠️ Mencioná a un usuario o respondé a su mensaje.')
    }

    const userWarn = warns[target]

    if (!userWarn || getCount(userWarn) === 0) {
      return send(
        conn,
        m,
        getHeader('INFORMACIÓN DE ADVERTENCIAS') +
        `👤 *Usuario:* ${getTag(identity.jid)}\n\n` +
        '✅ No tiene advertencias registradas.',
        [identity.jid]
      )
    }

    if (!saveWarns(db)) return m.reply('❌ No pude guardar la identidad verificada.')

    const history = (userWarn.motivos || [])
      .slice(-10)
      .map((item, index) =>
        `${index + 1}. *Motivo:* ${item.motivo || 'Sin motivo'}\n` +
        `   📅 ${item.fecha || 'Fecha desconocida'}`
      )
      .join('\n\n')

    return send(
      conn,
      m,
      getHeader('INFORMACIÓN DE ADVERTENCIAS') +
      `👤 *Usuario:* ${getTag(identity.jid)}\n` +
      `📊 *Total:* ${getCount(userWarn)}/${WARN_LIMIT}\n\n` +
      `📜 *Últimos registros:*\n${history}`,
      [identity.jid]
    )
  }

  // ==========================================================
  // 📜 LISTA DE ADVERTENCIAS
  // ==========================================================

  else if ([
    'warnlist',
    'advertencias',
    'listaad'
  ].includes(cmd)) {
    const entries = Object.entries(warns)
      .filter(([_, w]) => getCount(w) > 0)
      .sort((a, b) => getCount(b[1]) - getCount(a[1]))

    if (!entries.length) {
      return m.reply('✅ No hay usuarios con advertencias en este grupo.')
    }

    let output = getHeader('LISTA DE ADVERTENCIAS')
    const mentions = []

    for (const [jid, warning] of entries.slice(0, 30)) {
      const last = warning.motivos?.at(-1)

      output +=
        `👤 ${getTag(jid)}\n` +
        `📊 *Advertencias:* ${getCount(warning)}/${WARN_LIMIT}\n` +
        `📝 *Último motivo:* ${last?.motivo || 'Sin motivo'}\n` +
        `📅 *Fecha:* ${last?.fecha || 'Desconocida'}\n` +
        '━━━━━━━━━━━━━━━━━━\n\n'

      mentions.push(jid)
    }

    output += `👥 *Usuarios registrados:* ${entries.length}`

    if (entries.length > 30) {
      output += '\n📌 Se muestran los primeros 30 registros.'
    }

    return send(conn, m, output, mentions)
  }

  // ==========================================================
  // 🧹 LIMPIAR ADVERTENCIAS DE UN USUARIO
  // ==========================================================

  else if (['warnclear', 'limpiarwarnuser'].includes(cmd)) {
    if (!isAdmin && !isROwner) {
      return m.reply('🛡️ Solo los administradores o el dueño pueden realizar esta acción.')
    }

    const identity = await getTarget(conn, m, warns)
    const target = identity?.key

    if (!target) {
      return m.reply('⚠️ Mencioná a un usuario o respondé a su mensaje.')
    }

    if (!warns[target]) {
      return m.reply('✅ Ese usuario no tiene advertencias registradas.')
    }

    delete warns[target]

    if (!saveWarns(db)) {
      return m.reply('❌ No se pudo guardar la modificación.')
    }

    return send(
      conn,
      m,
      getHeader('REGISTRO LIMPIADO') +
      `👤 *Usuario:* ${getTag(identity.jid)}\n` +
      `🛡️ *Gestionado por:* ${getTag(m.sender)}\n\n` +
      '🧹 Se eliminaron todas sus advertencias.',
      [identity.jid, m.sender]
    )
  }

  // ==========================================================
  // 🧹 LIMPIAR ADVERTENCIAS DEL GRUPO
  // ==========================================================

  else if (['clearwarn', 'limpiarwarn'].includes(cmd)) {
    if (!isROwner) {
      return m.reply('🔐 Solo el dueño principal del bot puede limpiar todas las advertencias.')
    }

    const total = Object.keys(warns).length

    db[m.chat] = {}

    if (!saveWarns(db)) {
      return m.reply('❌ No se pudo guardar la limpieza de la base de datos.')
    }

    return send(
      conn,
      m,
      getHeader('ADVERTENCIAS ELIMINADAS') +
      `🧹 *Grupo:* ${m.chat}\n` +
      `📊 *Registros eliminados:* ${total}\n\n` +
      '✅ Se limpió el registro de advertencias de este grupo.'
    )
  }

  // ==========================================================
  // ⚙️ CONFIGURACIÓN
  // ==========================================================

  else if (['warnconfig', 'configwarn'].includes(cmd)) {
    return send(
      conn,
      m,
      getHeader('CONFIGURACIÓN DE ADVERTENCIAS') +
      `📊 *Límite:* ${WARN_LIMIT} advertencias\n` +
      `🚫 *Expulsión automática:* ${AUTO_REMOVE ? 'Activada' : 'Desactivada'}\n` +
      `📜 *Historial máximo por usuario:* ${MAX_HISTORY}\n\n` +
      '⚙️ Para cambiar estos valores, editá las constantes al inicio del plugin.'
    )
  }
}

// ============================================================
// 📌 COMANDOS
// ============================================================

const handler = async (m, context) => {
  const key = m.key?.id ? `${m.chat}:${m.key.id}` : null
  if (key && state.seen.has(key)) return
  if (state.queue.size + state.queue.pending >= 100) return m.reply('⏳ Sistema ocupado. Intentá nuevamente.')
  if (key) state.seen.set(key, true)
  try {
    return await state.queue.add(() => ejecutarHandler(m, context))
  } catch (error) {
    rateLimit(error)
    console.error('[WARN V3]', error.message)
    return m.reply('⚠️ No pude completar la operación.')
  }
}

handler.command = [
  'advertencia',
  'ad',
  'daradvertencia',
  'advertir',
  'warn',
  'unwarn',
  'quitarwarn',
  'sacarwarn',
  'warninfo',
  'infowarn',
  'warnlist',
  'advertencias',
  'listaad',
  'warnclear',
  'limpiarwarnuser',
  'clearwarn',
  'limpiarwarn',
  'warnconfig',
  'configwarn'
]

handler.tags = ['grupo']
handler.group = true

export default handler
