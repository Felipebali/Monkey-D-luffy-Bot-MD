
// 📂 plugins/propietario-kick.js
// 🤖 WHATSAPP-BOT — OWNER KICK
// 👑 Exclusivo para ROOT OWNERS
// ✅ No requiere que el owner sea administrador
// ✅ Compatible con PN/LID
// ✅ Sin spam

function normalize(value, domain = 's.whatsapp.net') {
  let jid = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/:\d+@/g, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') + '@' + domain
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

const ids = (...values) => [
  ...new Set(
    values.flat(Infinity)
      .map(v => normalize(v))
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

function buscarParticipante(participants, refs) {
  const encontrados = participants.filter(
    p => same(pids(p), refs)
  )

  if (
    encontrados.length > 1 ||
    (
      encontrados.length &&
      !valid(ids(refs, pids(encontrados[0])))
    )
  ) {
    throw new Error('Identidad contradictoria')
  }

  return encontrados[0] || null
}

const handler = async (m, { conn }) => {

  if (!m.isGroup) return

  // 🎯 DETECTAR USUARIO

  const menciones = ids(m.mentionedJid || [])

  if (menciones.length > 1) {
    return m.reply(
      '⚠️ Mencioná a un solo usuario.'
    )
  }

  const user = normalize(
    menciones[0] ||
    m.quoted?.key?.participant ||
    m.quoted?.sender
  )

  if (!user) {
    return m.reply(
      '📌 Mencioná o citá al usuario que querés expulsar.'
    )
  }

  if (
    !menciones.length &&
    m.quoted?.chat &&
    m.quoted.chat !== m.chat
  ) {
    return m.reply(
      '⚠️ Citá un mensaje de este grupo.'
    )
  }

  try {

    // 📋 INFORMACIÓN DEL GRUPO

    const metadata = await conn.groupMetadata(m.chat)

    const participants = metadata.participants

    if (!Array.isArray(participants)) {
      return m.reply(
        '❌ No se pudieron obtener los participantes.'
      )
    }

    // 👑 IDENTIFICAR OWNERS

    const rawOwners = Array.isArray(global.owner)
      ? global.owner
      : global.owner
        ? [global.owner]
        : []

    const owners = rawOwners.map(o => {

      const v = Array.isArray(o) ? o[0] : o

      return v && typeof v === 'object'
        ? ids(pids(v), v.number, v.numero)
        : ids(v)
    })

    if (
      !owners.length ||
      owners.some(a => !valid(a))
    ) {
      return m.reply(
        '⚠️ No se pudieron verificar los owners protegidos.'
      )
    }

    // 🤖 VERIFICAR ADMINISTRADOR DEL BOT

    const botIds = ids(
      pids(conn.user),
      pids(conn.authState?.creds?.me)
    )

    if (!valid(botIds)) {
      return m.reply(
        '⚠️ No se pudo verificar la identidad del bot.'
      )
    }

    const bot = buscarParticipante(
      participants,
      botIds
    )

    const botAdmin =
      bot?.admin === 'admin' ||
      bot?.admin === 'superadmin' ||
      bot?.isAdmin === true ||
      bot?.isSuperAdmin === true

    if (!botAdmin) {
      return m.reply(
        '❌ Necesito ser administrador del grupo.'
      )
    }

    // 👤 IDENTIFICAR OBJETIVO

    const target = buscarParticipante(
      participants,
      [user]
    )

    if (!target) {
      return m.reply(
        '⚠️ El usuario no está en el grupo o no pude verificar su identidad.'
      )
    }

    const targetIds = pids(target)

    if (!valid(targetIds)) {
      return m.reply(
        '⚠️ Identidad del usuario no verificada.'
      )
    }

    // 🛡️ PROTEGER AL CREADOR DEL GRUPO

    if (
      target.admin === 'superadmin' ||
      target.isSuperAdmin === true
    ) {
      return m.reply(
        '👑 No se puede expulsar al creador del grupo.'
      )
    }

    // 🛡️ PROTEGER OWNERS, BOT Y CREADOR

    const protegidos = [
      ...owners,
      botIds,
      ids(metadata.owner, metadata.ownerPn),
      ids(
        m.sender,
        m.senderAlt,
        m.key?.participant,
        m.key?.participantAlt
      )
    ].filter(a => a.length)

    for (const refs of protegidos) {

      const protegido = buscarParticipante(
        participants,
        refs
      )

      const aliases = ids(
        refs,
        pids(protegido)
      )

      if (
        protegido === target ||
        same(targetIds, aliases)
      ) {
        return m.reply(
          '🛡️ No podés expulsar a un usuario protegido.'
        )
      }

      // Evitar expulsiones por confusión entre PN y LID.

      if (
        !protegido &&
        !comparable(targetIds, aliases)
      ) {
        return m.reply(
          '⚠️ No pude descartar que sea un usuario protegido.'
        )
      }
    }

    // 🔪 EXPULSAR USUARIO

    const jid = target.id || target.jid

    if (!normalize(jid)) {
      return m.reply(
        '❌ Identificador no disponible.'
      )
    }

    const result = await conn.groupParticipantsUpdate(
      m.chat,
      [jid],
      'remove'
    )

    const status = Array.isArray(result)
      ? result[0]?.status
      : result?.status

    // Verificar respuesta de WhatsApp.

    if (
      status != null &&
      Number(status) !== 200
    ) {
      return m.reply(
        '❌ WhatsApp rechazó la expulsión.'
      )
    }

    // Si no devuelve estado, verificar nuevamente.

    if (status == null) {

      const fresh = await conn.groupMetadata(m.chat)

      if (
        !Array.isArray(fresh.participants) ||
        buscarParticipante(
          fresh.participants,
          targetIds
        ) ||
        fresh.participants.some(
          p => !comparable(targetIds, pids(p))
        )
      ) {
        return m.reply(
          '⚠️ No se pudo confirmar la expulsión.'
        )
      }
    }

    // 🎭 ÚNICAMENTE REACCIÓN

    try {

      if (typeof m.react === 'function') {

        await m.react('🔪')

      } else if (m.key?.id) {

        await conn.sendMessage(m.chat, {
          react: {
            text: '🔪',
            key: m.key
          }
        })
      }

    } catch {}

    // Sin mensaje adicional.

  } catch (err) {

    return m.reply(
      '❌ No se pudo expulsar al usuario.'
    )
  }
}

handler.help = ['ko']
handler.tags = ['owner']
handler.command = ['ko', 'kowner', 'kickowner']
handler.rowner = true
handler.group = true

export default handler
