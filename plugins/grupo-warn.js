
import fs from 'fs'
import path from 'path'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import writeFileAtomic from 'write-file-atomic'
import { z } from 'zod'

// ============================================================
// ⚠️ WHATSAPP-BOT — SISTEMA DE ADVERTENCIAS V3.1 — MINIMALIST EDITION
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
  const id = validJid(jid)
  return id ? '@' + id.split('@')[0] : 'Usuario'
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

// Un LID recibido en un campo explícito nunca se convierte a PN.
function asLid(value) {
  return /^\d+$/.test(String(value)) ? value + '@lid' : value
}

function participantIds(p) {
  return aliases([p?.id, p?.jid, asLid(p?.lid), p?.pn, p?.phoneNumber])
}

function adminParticipant(p) {
  return Boolean(p && (['admin', 'superadmin', 'creator'].includes(p.admin) ||
    p.admin === true || p.isAdmin === true || p.isSuperAdmin === true))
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
    q?.key?.participantAlt, q?.participant, q?.senderPn, asLid(q?.senderLid),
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

// Diseño compacto de WhatsApp, sin marcos ni marca repetida.
function getHeader(title) {
  return '*' + title + '*\n\n'
}

function contador(count) {
  const n = Math.max(0, Math.min(WARN_LIMIT, getCount({ count })))
  const lleno = count >= WARN_LIMIT ? '🟥' : '🟨'
  return lleno.repeat(n) + '⬜'.repeat(WARN_LIMIT - n) + '  *' + count + '/' + WARN_LIMIT + '*'
}

function listaJid(jid, warning, participants) {
  const refs = aliases([jid, ...(warning.ids || [])])
  const matches = (participants || []).filter(p => participantIds(p).some(id => refs.includes(id)))
  if (matches.length === 1) {
    const all = aliases([...refs, ...participantIds(matches[0])])
    if (all.filter(id => id.endsWith('@lid')).length <= 1 &&
        all.filter(id => id.endsWith('@s.whatsapp.net')).length <= 1) {
      const member = validJid(matches[0].id || matches[0].jid)
      if (member) return member
    }
  }
  return validJid(jid)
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
      text,
      mentions: [...new Set(mentions.filter(Boolean))]
    },
    { quoted: m }
  )
}

// Un fallo al avisar no significa que la expulsión haya fallado.
// No reenviar a ciegas: el resultado del envío puede ser ambiguo.
async function avisarResultado(conn, m, text, mentions = []) {
  try {
    return await send(conn, m, text, mentions)
  } catch (error) {
    rateLimit(error)
    console.warn('[WARN V3.1] No se pudo confirmar el aviso:', error?.message || error)
    return null
  }
}

// ============================================================
// 🛡️ COMPROBACIÓN DE PARTICIPANTES
// ============================================================

async function getParticipants(conn, chat) {
  try {
    const metadata = await conn.groupMetadata(chat)
    return Array.isArray(metadata?.participants) ? metadata.participants : null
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
    return m.reply('⚠️ Solo disponible en grupos.')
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
      return m.reply('🔒 Solo la administración puede dar advertencias.')
    }

    const identity = await getTarget(conn, m, warns)
    const user = identity?.key

    if (!user) {
      return m.reply(
        `⚠️ Mencioná a una persona o citá su mensaje.\n\n💡 *${usedPrefix || '.'}${cmd} @usuario spam*`
      )
    }

    const targetParticipant = identity.participant
    if (!targetParticipant) return m.reply('⚠️ Esa persona no está en el grupo.')
    const participants = await getParticipants(conn, m.chat)
    if (!participants) return m.reply('⚠️ No pude verificar los participantes.')
    const bot = await resolveIds(conn, participants, [conn.user?.id, asLid(conn.user?.lid)])
    const owners = Array.isArray(global.owner) ? global.owner : [global.owner]
    const protectedIds = await Promise.all(owners.map(o => resolveIds(conn, participants, [Array.isArray(o) ? o[0] : o])))
    if (!protectedIds.length || protectedIds.some(o => !o.ids.length || !o.ids.some(id => identity.ids.some(t => t.split('@')[1] === id.split('@')[1]))) || !bot.participant) return m.reply('⚠️ No pude comprobar las protecciones.')
    if ([bot, ...protectedIds].some(o => o.ids.some(id => identity.ids.includes(id)))) {
      return m.reply('🛡️ Esa cuenta está protegida.')
    }
    if (adminParticipant(targetParticipant)) {
      return m.reply('🛡️ Los administradores están protegidos.')
    }

    if (AUTO_REMOVE && !isBotAdmin) {
      return m.reply(
        '⚠️ Necesito permisos de administrador para aplicar advertencias.'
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
      return m.reply('⚠️ No se pudo registrar la advertencia. No se aplicó la sanción.')
    }

    await react(conn, m, '⚠️')

    // --------------------------------------------------------
    // 🚫 LÍMITE ALCANZADO
    // --------------------------------------------------------

    if (newCount >= WARN_LIMIT && AUTO_REMOVE) {
      // No anunciar una expulsión antes de confirmarla.
      let eliminado = false
      let ausenciaConfirmada = false
      let avisoJid = identity.jid

      try {
        if (Date.now() < state.pause) throw new Error('Moderación pausada temporalmente.')
        const current = await getParticipants(conn, m.chat)
        if (!current) throw new Error('Permisos no verificados.')
        const target = await resolveIds(conn, current, identity.ids)
        const currentBot = await resolveIds(conn, current, [conn.user?.id, asLid(conn.user?.lid)])
        const actor = await resolveIds(conn, current, [m.sender, m.key?.participant, m.key?.participantAlt])
        const currentOwners = await Promise.all(owners.map(o => resolveIds(conn, current, [Array.isArray(o) ? o[0] : o])))
        if (!target.participant || adminParticipant(target.participant) || !adminParticipant(currentBot.participant) || (!isROwner && !adminParticipant(actor.participant)) || !currentOwners.length || currentOwners.some(o => !o.ids.some(id => target.ids.some(t => t.split('@')[1] === id.split('@')[1])) || o.ids.some(id => target.ids.includes(id))) || currentBot.ids.some(id => target.ids.includes(id)) || Date.now() < state.pause) throw new Error('Protecciones o permisos cambiaron.')
        const realJid = validJid(target.participant.id || target.participant.jid)
        if (!realJid) throw new Error('Identidad de expulsión no verificada.')
        avisoJid = realJid
        const result = await conn.groupParticipantsUpdate(m.chat, [target.participant.id || target.participant.jid], 'remove')
        const respuestas = Array.isArray(result) ? result : result && typeof result === 'object' ? [result] : []
        if (respuestas.some(rateLimit)) throw new Error('Límite 429.')
        const estados = respuestas.map(r => r?.status).filter(status => status != null)
        // Un rechazo explícito nunca equivale a una expulsión confirmada.
        const idsRespuesta = aliases(respuestas.flatMap(r => [r?.jid, r?.participant]))
        if (estados.some(status => Number(status) !== 200) || respuestas.length > 1 ||
            idsRespuesta.some(id => !target.ids.includes(id) && id !== realJid)) {
          throw new Error('Expulsión rechazada o resultado ambiguo.')
        }
        eliminado = estados.length === 1 && Number(estados[0]) === 200
        if (!eliminado) {
          const fresh = await getParticipants(conn, m.chat)
          const refs = aliases([...target.ids, ...identity.ids])
          if (!fresh?.length ||
              !fresh.some(p => participantIds(p).some(id => currentBot.ids.includes(id))) ||
              fresh.some(p => {
                const ids = participantIds(p)
                return !ids.length || ids.some(id => refs.includes(id)) ||
                  ids.filter(id => id.endsWith('@lid')).length > 1 ||
                  ids.filter(id => id.endsWith('@s.whatsapp.net')).length > 1 ||
                  !ids.some(id => refs.some(ref => id.split('@')[1] === ref.split('@')[1]))
              })) throw new Error('Expulsión no confirmada.')
          // Ausencia probada, pero sin un 200 no atribuir la salida al bot.
          ausenciaConfirmada = true
        }
      } catch (error) {
        rateLimit(error)
        console.error('[WARN] Error al expulsar:', error)

        // Se conservan las advertencias si falla o no se confirma la expulsión.
        return avisarResultado(conn, m,
          getHeader('⚠️ Expulsión sin confirmar') +
          getTag(avisoJid) + '\n' + contador(newCount) + '\n' +
          '📝 Motivo: ' + motivo + '\n\n' +
          'Las advertencias siguen activas. Revisá los permisos o probá más tarde.',
          [avisoJid])
      }

      // Guardar el borrado después de verificar que salió del grupo.
      // El aviso se envía fuera del try de expulsión, para no confundir fallos.
      delete warns[user]
      const guardado = saveWarns(db)
      if (!guardado) console.error('[WARN] No se pudo guardar el borrado posterior a la expulsión.')
      return avisarResultado(conn, m,
        getHeader(eliminado ? '🚫 Usuario eliminado' : '🚪 Usuario fuera del grupo') +
        getTag(avisoJid) + '\n' + contador(newCount) + '\n' +
        '📝 Motivo: ' + motivo + '\n\n' +
        (eliminado ? 'Expulsado por alcanzar el límite de advertencias.' :
          ausenciaConfirmada ? 'Ya no figura en el grupo.' : 'Salida sin confirmar.') +
        (guardado ? '' : '\n⚠️ No se pudieron reiniciar sus advertencias.'),
        [avisoJid])
    }

    // --------------------------------------------------------
    // 📣 AVISO NORMAL
    // --------------------------------------------------------

    const restantes = Math.max(0, WARN_LIMIT - newCount)

    const mensaje =
      getHeader('⚠️ Advertencia') +
      getTag(identity.jid) + '\n' +
      contador(newCount) + '\n' +
      '📝 Motivo: ' + motivo + '\n' +
      '🛡️ Por: ' + getTag(m.sender) + '\n\n' +
      (restantes > 0
        ? (AUTO_REMOVE
          ? restantes === 1 ? 'Una advertencia más y serás expulsado.' : 'Te quedan ' + restantes + ' advertencias antes de la expulsión.'
          : 'Te quedan ' + restantes + ' advertencias hasta el límite.')
        : 'Límite alcanzado. La expulsión automática está desactivada.')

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
      return m.reply('🔒 Solo la administración puede retirar advertencias.')
    }

    const identity = await getTarget(conn, m, warns)
    const target = identity?.key

    if (!target) {
      return m.reply('💡 Mencioná al usuario o citá un mensaje.')
    }

    const userWarn = warns[target]

    if (!userWarn || getCount(userWarn) === 0) {
      return send(
        conn,
        m,
        getHeader('✅ Sin advertencias') +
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
      return m.reply('⚠️ No se pudo retirar la advertencia.')
    }

    await react(conn, m, '🟢')

    return send(
      conn,
      m,
      getHeader('🟢 Advertencia retirada') +
      getTag(identity.jid) + '\n' + contador(count) +
      '\n🛡️ Por: ' + getTag(m.sender) +
      (count === 0 ? '\n\n✅ Ya no tiene advertencias.' : ''),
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
      return m.reply('💡 Mencioná al usuario o citá un mensaje.')
    }

    const userWarn = warns[target]

    if (!userWarn || getCount(userWarn) === 0) {
      return send(
        conn,
        m,
        getHeader('📋 Advertencias') +
        getTag(identity.jid) + '\n' + contador(0) + '\n\n' +
        '✅ No tiene advertencias.',
        [identity.jid]
      )
    }

    if (!saveWarns(db)) return m.reply('⚠️ No pude completar la consulta.')

    const history = (userWarn.motivos || [])
      .slice(-10)
      .map((item, index) =>
        `*${Math.max(0, userWarn.motivos.length - 10) + index + 1}.* ${item.motivo || 'Sin motivo'}\n` +
        `📅 ${item.fecha || 'Fecha desconocida'}`
      )
      .join('\n\n')

    return send(
      conn,
      m,
      getHeader('📋 Advertencias') +
      getTag(identity.jid) + '\n' + contador(getCount(userWarn)) +
      '\n\n*Historial*\n' + (history || 'Sin motivos registrados.'),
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
      return m.reply('✅ No hay advertencias activas en este grupo.')
    }

    // Una sola consulta para usar las menciones actuales cuando sea posible.
    // Si no hay metadatos se conserva el JID registrado, sin deducir un PN.
    const participants = Date.now() < state.pause ? null : await getParticipants(conn, m.chat)
    const mentions = []
    const rows = entries.slice(0, 30).map(([jid, warning], i) => {
      const actual = listaJid(jid, warning, participants)
      const last = warning.motivos?.at(-1)
      if (actual) mentions.push(actual)
      return `*${i + 1}.* ${getTag(actual)}\n` +
        contador(getCount(warning)) + '\n' +
        '📝 ' + (last?.motivo || 'Sin motivo') + '\n' +
        '📅 ' + (last?.fecha || 'Sin fecha')
    })
    const output = getHeader('📋 Lista de advertencias') +
      '👥 Usuarios: ' + entries.length + '\n\n' +
      rows.join('\n\n') + (entries.length > 30 ? '\n\nSe muestran los primeros 30 de ' + entries.length + '.' : '')

    return send(conn, m, output, mentions)
  }

  // ==========================================================
  // 🧹 LIMPIAR ADVERTENCIAS DE UN USUARIO
  // ==========================================================

  else if (['warnclear', 'limpiarwarnuser'].includes(cmd)) {
    if (!isAdmin && !isROwner) {
      return m.reply('🔒 No tenés permiso para retirar advertencias.')
    }

    const identity = await getTarget(conn, m, warns)
    const target = identity?.key

    if (!target) {
      return m.reply('💡 Mencioná al usuario o citá un mensaje.')
    }

    if (!warns[target]) {
      return m.reply('✅ Ese usuario no tiene advertencias registradas.')
    }

    delete warns[target]

    if (!saveWarns(db)) {
      return m.reply('⚠️ No se pudieron retirar las advertencias.')
    }

    return send(
      conn,
      m,
      getHeader('🧹 Advertencias retiradas') +
      getTag(identity.jid) + '\n' + contador(0) +
      '\n🛡️ Por: ' + getTag(m.sender) + '\n\n✅ Se retiraron todas sus advertencias.',
      [identity.jid, m.sender]
    )
  }

  // ==========================================================
  // 🧹 LIMPIAR ADVERTENCIAS DEL GRUPO
  // ==========================================================

  else if (['clearwarn', 'limpiarwarn'].includes(cmd)) {
    if (!isROwner) {
      return m.reply('🔒 No tenés permiso para limpiar todas las advertencias.')
    }

    const total = Object.keys(warns).length

    db[m.chat] = {}

    if (!saveWarns(db)) {
      return m.reply('⚠️ No se pudieron retirar las advertencias del grupo.')
    }

    return send(
      conn,
      m,
      getHeader('🧹 Advertencias del grupo') +
      'Registros retirados: ' + total + '\n✅ Advertencias eliminadas.'
    )
  }

  // ==========================================================
  // ⚙️ CONFIGURACIÓN
  // ==========================================================

  else if (['warnconfig', 'configwarn'].includes(cmd)) {
    return send(
      conn,
      m,
      getHeader('⚙️ Advertencias') +
      '⚠️ Límite: ' + WARN_LIMIT + '\n' +
      '🚫 Expulsión automática: ' + (AUTO_REMOVE ? 'Activada' : 'Desactivada') + '\n' +
      '📜 Historial máximo: ' + MAX_HISTORY + ' por usuario'
    )
  }
}

// ============================================================
// 📌 COMANDOS
// ============================================================

const handler = async (m, context) => {
  const key = m.key?.id ? `${m.chat}:${m.key.id}` : null
  if (key && state.seen.has(key)) return
  if (state.queue.size + state.queue.pending >= 100) return m.reply('⏳ Hay solicitudes en curso. Probá nuevamente.')
  if (key) state.seen.set(key, true)
  try {
    return await state.queue.add(() => ejecutarHandler(m, context))
  } catch (error) {
    rateLimit(error)
    console.error('[WARN V3.1]', error.message)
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
