/**
 * ADMINS V2.0 — SMART GROUP IDENTITY
 * WhatsApp-Bot | Baileys ESM | Node.js 24
 * .admins / .admins <aviso>
 * Muestra como máximo dos owners presentes en el grupo.
 */

const MAX_OWNERS = 2
const JID = /^\d+@(s\.whatsapp\.net|lid)$/
const GROUP = /^\d+(?:-\d+)?@g\.us$/

function normalize(value, domain = 's.whatsapp.net') {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  let id = String(value).trim().toLowerCase()
    .replace(/:\d+@/, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?[\d\s().-]+$/.test(id)) {
    id = id.replace(/\D/g, '') + '@' + domain
  }

  return JID.test(id) ? id : ''
}

const unique = values => [...new Set(values.filter(Boolean))]
const intersects = (a, b) => a.some(id => b.includes(id))
const isLid = id => id.endsWith('@lid')
const tag = id => '@' + id.split('@')[0]

function identities(p) {
  return unique([
    normalize(p?.id),
    normalize(p?.jid),
    normalize(p?.pn),
    normalize(p?.phoneNumber),
    normalize(p?.lid, 'lid')
  ])
}

function senderIds(m) {
  return unique([
    normalize(m.sender),
    normalize(m.key?.participant),
    normalize(m.senderAlt),
    normalize(m.key?.participantAlt),
    normalize(m.senderPn),
    normalize(m.senderLid, 'lid')
  ])
}

function configuredOwners() {
  const entries = Array.isArray(global.owner)
    ? global.owner
    : global.owner == null ? [] : [global.owner]

  return unique(entries.map(entry =>
    normalize(Array.isArray(entry) ? entry[0] : entry)
  ))
}

function adminRole(p) {
  if (p?.admin === 'superadmin' || p?.admin === 'owner' || p?.isSuperAdmin === true) return 2
  if (p?.admin === 'admin' || p?.admin === true || p?.isAdmin === true) return 1
  return 0
}

function deadline(task, ms = 4500) {
  let timer
  return Promise.race([
    Promise.resolve().then(task),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Tiempo de espera agotado')), ms)
    })
  ]).finally(() => clearTimeout(timer))
}

// Solo usa asociaciones PN/LID verificadas por Baileys.
// Nunca equipara un LID a un teléfono por tener los mismos dígitos.
async function aliases(conn, ids) {
  const store = conn.signalRepository?.lidMapping || conn.lidMapping
  const extra = await Promise.all(ids.map(async id => {
    const method = isLid(id) ? 'getPNForLID' : 'getLIDForPN'
    const source = typeof store?.[method] === 'function' ? store : conn
    if (typeof source?.[method] !== 'function') return ''

    try {
      const mapped = normalize(
        await deadline(() => source[method](id), 1600),
        isLid(id) ? 's.whatsapp.net' : 'lid'
      )
      return mapped && isLid(mapped) !== isLid(id) ? mapped : ''
    } catch {
      return ''
    }
  }))
  return unique([...ids, ...extra])
}

// Unifica entradas únicamente si comparten un identificador verificado.
function groupMembers(participants) {
  const members = []
  for (const p of participants) {
    const ids = identities(p)
    if (!ids.length) continue

    const primary = normalize(p.id || p.jid) || ids[0]
    const matched = members.filter(member => intersects(member.ids, ids))
    if (!matched.length) {
      members.push({ ids, primary, role: adminRole(p) })
      continue
    }

    const first = matched[0]
    first.ids = unique([...ids, ...matched.flatMap(member => member.ids)])
    first.role = Math.max(adminRole(p), ...matched.map(member => member.role))

    for (const duplicate of matched.slice(1)) {
      members.splice(members.indexOf(duplicate), 1)
    }
  }
  return members
}

function findMember(members, ids) {
  const matches = members.filter(member => intersects(member.ids, ids))
  return matches.length === 1 ? matches[0] : null
}

function groupJid(member, metadata) {
  const mode = String(metadata?.addressingMode || '').toLowerCase()
  if (mode === 'lid') return member.ids.find(isLid) || member.primary
  if (mode === 'pn') return member.ids.find(id => !isLid(id)) || member.primary
  return member.primary
}

async function resolveMember(conn, members, ids) {
  const direct = findMember(members, ids)
  if (direct || !ids.length) return direct
  return findMember(members, await aliases(conn, ids))
}

const clean = value => String(value || '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
  .trim()

function ownerTitle(index) {
  if (index === 0) return 'Dueño principal'
  if (index === 1) return 'Creador asociado'
  return 'Propietario del bot'
}

const handler = async (m, ctx = {}) => {
  const { conn, groupMetadata, isAdmin, isBotAdmin, isOwner, isROwner, text } = ctx
  const chat = m.chat || m.key?.remoteJid
  if (!conn?.sendMessage || !chat) return

  const send = (message, mentions = []) => conn.sendMessage(chat, {
    text: message,
    ...(mentions.length ? { mentions: unique(mentions) } : {})
  })

  try {
    if (!GROUP.test(chat)) {
      return await send('❗ Este comando solo funciona en grupos.')
    }

    const owners = configuredOwners()
    const sender = senderIds(m)

    // Reutiliza la metadata del dispatcher si corresponde al grupo.
    const metadata = Array.isArray(groupMetadata?.participants) &&
      groupMetadata.participants.length &&
      (!groupMetadata.id || groupMetadata.id === chat)
      ? groupMetadata
      : await deadline(() => conn.groupMetadata(chat))

    if (!Array.isArray(metadata?.participants) || !metadata.participants.length ||
        (metadata.id && metadata.id !== chat)) {
      return await send('⚠️ No pude verificar los participantes del grupo.')
    }

    const members = groupMembers(metadata.participants)
    if (!members.length) {
      return await send('⚠️ No pude verificar los participantes del grupo.')
    }

    const botIds = identities(conn.user)
    const [senderMember, botMember, ownerMatches] = await Promise.all([
      resolveMember(conn, members, sender),
      resolveMember(conn, members, botIds),
      Promise.all(owners.map(async (id, index) => ({
        index,
        id,
        member: await resolveMember(conn, members, [id])
      })))
    ])

    const senderIsOwner = Boolean(
      isOwner === true || isROwner === true || m.key?.fromMe || m.fromMe ||
      intersects(owners, sender) ||
      (senderMember && ownerMatches.some(owner => owner.member === senderMember))
    )

    const senderIsAdmin = isAdmin === true || Boolean(senderMember?.role)

    if (!senderIsOwner && !senderIsAdmin) {
      return await send('🚫 Solo los administradores del grupo o los dueños del bot pueden usar este comando.')
    }

    // Conserva el requisito de administración del plugin original.
    if (isBotAdmin !== true && !botMember?.role) {
      return await send('❗ Necesito ser administrador del grupo para consultar los participantes.')
    }

    // Primero se verifica presencia, después se limita a dos.
    const presentOwners = []
    const seenOwners = new Set()

    for (const owner of ownerMatches) {
      if (!owner.member || seenOwners.has(owner.member)) continue
      seenOwners.add(owner.member)
      presentOwners.push(owner)
    }

    const visibleOwners = presentOwners.slice(0, MAX_OWNERS)

    // No se repite a los owners reconocidos ni al propio bot.
    const admins = members
      .filter(member => member.role && member !== botMember &&
        !intersects(member.ids, botIds) && !seenOwners.has(member))
      .sort((a, b) => b.role - a.role)

    const ownerJids = visibleOwners.map(owner => groupJid(owner.member, metadata))
    const adminJids = admins.map(admin => groupJid(admin, metadata))
    const requester = senderMember ? groupJid(senderMember, metadata) : sender[0]

    const aviso = clean(text)
    const lines = [
      '╭━━━〔 🛡️ *ADMINISTRACIÓN* 〕━━━╮',
      '',
      '👥 *Grupo:* ' + (clean(metadata.subject) || 'Sin nombre'),
      '👤 *Integrantes:* ' + metadata.participants.length,
      '👑 *Owners presentes:* ' + visibleOwners.length,
      '🛡️ *Admins listados:* ' + admins.length,
      '',
      '╭─〔 📢 *AVISO* 〕',
      aviso || 'Sin aviso adicional.',
      '╰────────────────────',
      '',
      '╭─〔 👑 *OWNERS DEL BOT* 〕',
      ...(visibleOwners.length
        ? visibleOwners.map((owner, index) =>
          '│ ▸ ' + tag(ownerJids[index]) + ' — ' + ownerTitle(owner.index))
        : ['│ No hay owners identificados en el grupo.']),
      '╰────────────────────',
      '',
      '╭─〔 🛡️ *ADMINISTRADORES* 〕',
      ...(admins.length
        ? admins.map((admin, index) => '│ ▸ ' + tag(adminJids[index]) + (admin.role === 2 ? ' • Creador del grupo' : ''))
        : ['│ No hay otros administradores.']),
      '╰────────────────────',
      '',
      '✦ *Solicitado por:* ' + (requester ? tag(requester) : 'Usuario autorizado'),
      '✦ *Rol:* ' + (senderIsOwner ? '👑 Dueño del bot' : '🛡️ Administrador'),
      '╰━━━━━━━━━━━━━━━━━━━━╯'
    ]

    // Todas las menciones son visibles y corresponden a IDs del grupo.
    return await send(lines.join('\n'), [...ownerJids, ...adminJids, requester])
  } catch (error) {
    console.error('[ADMINS V2]', error?.message || error)

    if (/\b429\b|rate[-_ ]?overlimit|rate limit|too many requests/i.test(
      String(error?.message || '') + ' ' + String(error?.output?.statusCode || '')
    )) return

    return await send('❌ No pude obtener la administración del grupo. Probá más tarde.').catch(() => {})
  }
}

handler.help = ['admins', 'admins <aviso>']
handler.tags = ['group']
handler.command = /^admins$/i
handler.group = true

export default handler
