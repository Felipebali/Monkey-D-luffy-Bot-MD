/**
 * KICKALL GLOBAL V2.1 | WHATSAPP-BOT | Node.js 24 / ESM
 * .kickall <ID@g.us> / .k5 <ID@g.us>
 *
 * Actúa únicamente en los grupos autorizados.
 * No se requiere confirmación adicional.
 * Conserva a los owners, al bot y al creador del grupo.
 * No abandona el grupo ni envía avisos al grupo destino.
 */

import { Mutex } from 'async-mutex'
import pino from 'pino'
import { setTimeout as sleep } from 'node:timers/promises'

const GROUPS = new Set([
  '120363416936369807@g.us',
  '120363411879032168@g.us',
  '120363431552029002@g.us',
  '120363414746978056@g.us',
  '120363433317962849@g.us',
  '120363415358827674@g.us',
  '120363415687056340@g.us'
])

const BATCH_SIZE = 10
const BATCH_DELAY = 10000
const MAX_CONSECUTIVE_ERRORS = 3

const log = pino({ name: 'KICKALL GLOBAL V2.1' })

// Un único proceso de limpieza, incluso tras recargar el plugin.
const STATE = Symbol.for('whatsapp-bot.kickall.global.v2')
if (!globalThis[STATE]) globalThis[STATE] = new Mutex()
const mutex = globalThis[STATE]

// Identidad: PN y LID son espacios distintos.
function normalize(value, bareDomain = '') {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  let jid = String(value).trim().toLowerCase()
  if (/^\+?\d+$/.test(jid) && bareDomain) {
    jid = jid.replace(/^\+/, '') + '@' + bareDomain
  }
  jid = jid.replace(/:\d+(?=@)/g, '').replace(/@c\.us$/, '@s.whatsapp.net')
  return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid) ? jid : ''
}

function idsOf(p) {
  if (!p) return new Set()
  return new Set([
    normalize(p.id),
    normalize(p.jid),
    normalize(p.lid, 'lid'),
    normalize(p.phoneNumber, 's.whatsapp.net'),
    normalize(p.pn, 's.whatsapp.net')
  ].filter(Boolean))
}

function ownerIds() {
  const raw = Array.isArray(global.owner) ? global.owner : [global.owner]
  const result = new Set()
  for (const entry of raw) {
    const value = Array.isArray(entry) ? entry[0] : entry
    const label = Array.isArray(entry) ? String(entry[1] || '') : ''
    // Compatibilidad con tu config: ['123...', 'NombreLId', true].
    const domain = /lid$/i.test(label) ? 'lid' : 's.whatsapp.net'
    const jid = normalize(value, domain)
    if (jid) result.add(jid)
  }
  return result
}

function intersects(a, b) {
  for (const id of a) if (b.has(id)) return true
  return false
}

function botIds(conn) {
  return new Set([
    normalize(conn.user?.id),
    normalize(conn.user?.jid),
    normalize(conn.user?.lid, 'lid'),
    normalize(conn.user?.phoneNumber, 's.whatsapp.net')
  ].filter(Boolean))
}

function senderIds(m) {
  return new Set([
    normalize(m.key?.participant),
    normalize(m.key?.participantAlt),
    normalize(m.sender),
    normalize(m.senderAlt)
  ].filter(Boolean))
}

function isAdmin(p) {
  return ['admin', 'superadmin', 'creator'].includes(p?.admin)
}

function isCreator(p, metadata) {
  if (['superadmin', 'creator'].includes(p?.admin)) return true
  const ids = idsOf(p)
  return [
    normalize(metadata?.owner),
    normalize(metadata?.ownerPn, 's.whatsapp.net'),
    normalize(metadata?.ownerLid, 'lid')
  ].some(id => id && ids.has(id))
}

function uniqueMatch(participants, aliases) {
  const matches = participants.filter(p => intersects(idsOf(p), aliases))
  return matches.length === 1 ? matches[0] : null
}

// Si hay owners ausentes o no resueltos en otro dominio, no
// asumir que un LID desconocido corresponde a una persona distinta.
function unsafeIdentity(p, participants, owners) {
  const ids = idsOf(p)
  if (!ids.size) return true
  const domains = new Set([...ids].map(id => id.split('@')[1]))
  for (const owner of owners) {
    if (domains.has(owner.split('@')[1])) continue
    const known = uniqueMatch(participants, new Set([owner]))
    // Si el owner fue identificado inequívocamente en otra fila,
    // no corresponde al participante actual.
    if (!known || known === p) return true
  }
  return false
}

function protectionReason(p, metadata, owners, bot) {
  const ids = idsOf(p)
  if (!normalize(p?.id)) return 'invalid'
  if (intersects(ids, owners)) return 'owner'
  if (intersects(ids, bot)) return 'bot'
  if (isCreator(p, metadata)) return 'creator'
  if (unsafeIdentity(p, metadata.participants, owners)) return 'unresolved'
  return ''
}

function protectedParticipant(p, metadata, owners, bot) {
  return Boolean(protectionReason(p, metadata, owners, bot))
}

// Sólo asociar PN y LID que WhatsApp entrega en la misma fila,
// y no incorporar alias duplicados o contradictorios.
async function resolveSender(conn, m, sender) {
  const candidate = new Set(sender)
  const configured = ownerIds()
  if (intersects(candidate, configured) &&
      new Set([...candidate].map(id => id.split('@')[1])).size > 1) {
    return candidate
  }
  try {
    const meta = await conn.groupMetadata(m.chat)
    if (!Array.isArray(meta?.participants) || (meta.id && meta.id !== m.chat)) {
      return candidate
    }
    const row = uniqueMatch(meta.participants, candidate)
    if (!row) return candidate
    const rowIds = idsOf(row)
    if (!intersects(rowIds, configured) && !intersects(candidate, configured)) {
      return candidate
    }
    for (const id of rowIds) {
      if (uniqueMatch(meta.participants, new Set([id])) === row) candidate.add(id)
    }
  } catch (error) {
    log.warn({ code: errorCode(error) }, 'No se pudieron contrastar alias en el grupo de origen')
  }
  return candidate
}

function parseTarget(m, text, args) {
  const supplied = typeof text === 'string' && text.trim()
    ? text.trim()
    : Array.isArray(args) && args.length
      ? args.join(' ').trim()
      : String(m.text || '').trim().replace(/^[.!/#]?(?:kickall|k5)(?:\s+|$)/i, '').trim()
  const match = /^(\d+@g\.us)(?:\s+(revisar))?$/i.exec(supplied)
  return match
    ? { destination: match[1].toLowerCase(), dryRun: Boolean(match[2]) }
    : { destination: '', dryRun: false }
}

async function getSnapshot(conn, group, sender) {
  const meta = await conn.groupMetadata(group)
  if (meta?.id && meta.id !== group) throw new Error('GROUP_MISMATCH')
  if (!Array.isArray(meta?.participants)) throw new Error('INVALID_METADATA')

  const owners = ownerIds()
  const bot = botIds(conn)
  const botRow = uniqueMatch(meta.participants, bot)
  const actor = uniqueMatch(meta.participants, sender)

  // La autorización debe existir también en el grupo elegido,
  // no solamente en el grupo donde se escribe el comando.
  if (!intersects(sender, owners)) throw new Error('OWNER_NOT_VERIFIED')
  if (!actor) throw new Error('ACTOR_NOT_FOUND')
  if (!isAdmin(actor)) throw new Error('TARGET_PERMISSION')

  if (!botRow || !isAdmin(botRow)) {
    throw new Error('BOT_NOT_ADMIN')
  }

  for (const id of idsOf(botRow)) bot.add(id)
  for (const id of idsOf(actor)) owners.add(id)

  return { meta, owners, bot }
}

function errorCode(error) {
  const value = error?.output?.statusCode ?? error?.statusCode ?? error?.status
  return Number(value) || 0
}

async function report(conn, m, destination, text) {
  // Se mantiene el modo sin avisos en el grupo sobre el que se actúa.
  if (m.chat === destination) {
    log.info({ group: destination, result: text.replace(/\n/g, ' | ') })
    return
  }
  try {
    await conn.sendMessage(m.chat, { text })
  } catch (error) {
    log.warn({ status: errorCode(error) }, 'No se pudo enviar el resumen')
  }
}

const handler = async (m, { conn, text, args }) => {
  log.info({ group: Boolean(m?.isGroup || String(m?.chat || '').endsWith('@g.us')) }, 'Comando recibido')
  if (!m?.chat || !String(m.chat).endsWith('@g.us')) {
    log.warn('Comando rechazado: no se ejecutó en un grupo')
    return
  }

  const configured = ownerIds()
  const rawSender = senderIds(m)

  // Primero validar el destino explícito. Nunca usar el grupo actual por omisión.
  const { destination, dryRun } = parseTarget(m, text, args)
  if (!intersects(rawSender, configured) && !rawSender.size) {
    log.warn('Owner sin identificadores válidos')
    return
  }
  const sender = await resolveSender(conn, m, rawSender)
  if (!intersects(sender, configured)) {
    log.warn({
      pn: [...sender].some(id => id.endsWith('@s.whatsapp.net')),
      lid: [...sender].some(id => id.endsWith('@lid')),
      identitiesConfigured: configured.size
    }, 'Owner no verificado; no se hizo ninguna modificación')
    return
  }
  if (!GROUPS.has(destination)) {
    log.warn('Destino no incluido en los grupos autorizados')
    // Nunca actuar sobre el grupo actual por omisión.
    return report(conn, m, '', '⚠️ Indicá un ID de grupo autorizado.\n\nUso: .kickall <ID@g.us>')
  }

  if (mutex.isLocked()) {
    return report(conn, m, destination, '⏳ Ya hay una limpieza en curso.')
  }

  const release = await mutex.acquire()

  let planned = 0
  let removed = 0
  let skipped = 0
  let failed = 0
  let consecutive = 0
  let stopped = false
  let reason = ''
  let name = 'Grupo autorizado'
  let totalParticipants = 0
  const excluded = { owner: 0, bot: 0, creator: 0, unresolved: 0, invalid: 0 }

  try {
    const initial = await getSnapshot(conn, destination, sender)
    name = String(initial.meta.subject || name).slice(0, 100)

    // El comando opera sobre una lista inicial: no persigue nuevas altas.
    totalParticipants = initial.meta.participants.length
    const targets = []
    for (const p of initial.meta.participants) {
      const why = protectionReason(p, initial.meta, initial.owners, initial.bot)
      if (why) excluded[why]++
      else targets.push(idsOf(p))
    }
    planned = targets.length

    log.info({ group: destination, totalParticipants, planned, excluded, dryRun }, 'Verificación del grupo completada')

    if (dryRun) {
      return await report(conn, m, destination, [
        '🔎 *DIAGNÓSTICO KICKALL*',
        '👥 Grupo: ' + name,
        '👥 Participantes: ' + totalParticipants,
        '📋 Seleccionables: ' + planned,
        '🛡️ Protegidos: ' + (excluded.owner + excluded.bot + excluded.creator),
        '🪪 Identidad sin verificar: ' + (excluded.unresolved + excluded.invalid),
        '✅ Permisos verificados',
        '_No se realizó ninguna expulsión._'
      ].join('\n'))
    }

    if (!planned) {
      stopped = true
      reason = excluded.unresolved || excluded.invalid
        ? 'No hay participantes seleccionables. Hay identidades que no fue posible verificar.'
        : 'No hay participantes seleccionables.'
    }

    for (let i = 0; i < targets.length; i += BATCH_SIZE) {
      const current = await getSnapshot(conn, destination, sender)
      const slice = targets.slice(i, i + BATCH_SIZE)
      const selected = new Map()

      for (const aliases of slice) {
        const p = uniqueMatch(current.meta.participants, aliases)
        if (!p || protectedParticipant(p, current.meta, current.owners, current.bot)) {
          skipped++
          continue
        }
        const id = normalize(p.id)
        if (selected.has(id)) {
          skipped++
          continue
        }
        selected.set(id, idsOf(p))
      }

      if (!selected.size) continue

      const ids = [...selected.keys()]
      let updateError = null
      let response

      try {
        response = await conn.groupParticipantsUpdate(destination, ids, 'remove')
      } catch (error) {
        updateError = error
      }

      // Nunca usar el tamaño de la tanda como número de expulsados.
      // Comprobar con una consulta posterior a la operación.
      let after
      try {
        after = await conn.groupMetadata(destination)
        if (!Array.isArray(after?.participants) || (after.id && after.id !== destination)) {
          throw new Error('INVALID_METADATA')
        }
      } catch (error) {
        failed += ids.length
        stopped = true
        reason = 'No fue posible verificar la última tanda.'
        break
      }

      let batchFailed = 0

      for (const aliases of selected.values()) {
        const present = after.participants.some(p => intersects(idsOf(p), aliases))
        if (!present) removed++
        else batchFailed++
      }

      failed += batchFailed
      consecutive = batchFailed || updateError ? consecutive + 1 : 0

      const statuses = Array.isArray(response)
        ? response.map(row => Number(row?.status)).filter(Boolean)
        : []

      log.info({
        group: destination,
        attempted: ids.length,
        absentAfter: ids.length - batchFailed,
        stillPresent: batchFailed,
        statuses
      }, 'Tanda verificada')

      // Ante restricciones del servidor no insistir ni reintentar la expulsión.
      const status = errorCode(updateError)
      if ([401, 403, 429].includes(status) || statuses.some(s => [401, 403, 429].includes(s))) {
        stopped = true
        reason = 'WhatsApp rechazó o limitó la operación.'
        break
      }

      if (consecutive >= MAX_CONSECUTIVE_ERRORS) {
        stopped = true
        reason = 'Demasiadas tandas consecutivas con errores.'
        break
      }

      if (i + BATCH_SIZE < targets.length) await sleep(BATCH_DELAY)
    }
  } catch (error) {
    stopped = true
    const messages = {
      OWNER_NOT_VERIFIED: 'La identidad del solicitante ya no coincide con la configuración.',
      ACTOR_NOT_FOUND: 'No pude identificar al solicitante entre los miembros del grupo seleccionado.',
      TARGET_PERMISSION: 'El owner debe ser administrador del grupo seleccionado.',
      BOT_NOT_ADMIN: 'El bot no tiene permisos de administrador en ese grupo.',
      INVALID_METADATA: 'No se pudieron verificar los participantes.',
      GROUP_MISMATCH: 'El grupo recibido no coincide con el solicitado.'
    }
    reason = messages[error?.message] || 'No se pudo completar la operación.'
    log.warn({ group: destination, status: errorCode(error), type: error?.name, code: messages[error?.message] ? error.message : 'REQUEST_FAILED' }, reason)
  } finally {
    release()
  }

  // “Ya no presentes” es una verificación de estado, no prueba de quién
  // los expulsó: podrían haber salido durante la operación.
  const pending = Math.max(0, planned - removed - skipped - failed)

  return report(conn, m, destination, [
    stopped ? '⚠️ *LIMPIEZA DETENIDA*' : '🧹 *LIMPIEZA FINALIZADA*',
    '',
    '👥 Grupo: ' + name,
    '👥 Participantes revisados: ' + totalParticipants,
    '📋 Seleccionados: ' + planned,
    '🛡️ Protegidos: ' + (excluded.owner + excluded.bot + excluded.creator),
    '🪪 Identidad sin verificar: ' + (excluded.unresolved + excluded.invalid),
    '✅ Ya no presentes: ' + removed,
    '🛡️ Omitidos al revalidar: ' + skipped,
    '⚠️ No verificados o aún presentes: ' + failed,
    '⏳ Sin procesar: ' + pending,
    ...(reason ? ['', reason] : []),
    '',
    '_El grupo no se elimina de WhatsApp._'
  ].join('\n'))
}

handler.command = /^(kickall|k5)$/i
handler.help = ['kickall <ID@g.us>', 'k5 <ID@g.us>', 'kickall <ID@g.us> revisar']
handler.tags = ['owner']
handler.group = true
handler.owner = true

export default handler
