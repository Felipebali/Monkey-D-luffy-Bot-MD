
// 📂 plugins/propietario-kick.js
// 🤖 WHATSAPP-BOT — OWNER KICK V2.1
// 🔇 SILENT MODE
// 🔤 ko / KO sin prefijo
// 👑 Exclusivo para global.owner
// 🛡️ Compatible con PN/LID
// 🚫 Sin reacciones ni avisos de expulsión

function normalizar(v, dominio = 's.whatsapp.net') {
  let j = String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/:\d+@/g, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(j)) {
    j = j.replace(/^\+/, '') + '@' + dominio
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(j)
    ? j
    : ''
}

const ids = (...v) => [...new Set(
  v.flat(Infinity)
    .map(x => normalizar(x))
    .filter(Boolean)
)]

const pids = p => ids(
  p?.id,
  p?.jid,
  normalizar(p?.lid, 'lid'),
  p?.phoneNumber,
  p?.pn
)

const iguales = (a, b) =>
  a.some(j => b.includes(j))

const validos = a =>
  a.length > 0 &&
  a.filter(j => j.endsWith('@lid')).length <= 1 &&
  a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1

const comparables = (a, b) =>
  a.some(j =>
    b.some(k => j.split('@')[1] === k.split('@')[1])
  )

// ============================================================
// 👑 OBTENER ROOT OWNERS REALES
// ============================================================

function getOwners() {
  const raw = Array.isArray(global.owner)
    ? global.owner
    : global.owner
      ? [global.owner]
      : []

  return raw.map(o => {
    const v = Array.isArray(o) ? o[0] : o

    return v && typeof v === 'object'
      ? ids(pids(v), v.number, v.numero)
      : ids(v)
  })
}

// ============================================================
// 👤 BUSCAR PARTICIPANTE PN/LID
// ============================================================

function miembro(meta, refs) {

  if (!Array.isArray(meta?.participants)) {
    throw Error('Participantes no disponibles')
  }

  const encontrados = meta.participants.filter(
    p => iguales(pids(p), refs)
  )

  if (
    encontrados.length > 1 ||
    (
      encontrados.length &&
      !validos(ids(refs, pids(encontrados[0])))
    )
  ) {
    throw Error('Identidad contradictoria')
  }

  return encontrados[0] || null
}

const esAdmin = p =>
  p?.admin === 'admin' ||
  p?.admin === 'superadmin' ||
  p?.isAdmin === true ||
  p?.isSuperAdmin === true

// ============================================================
// 🔤 ACTIVADOR SIN PREFIJO
// ============================================================

const patron = /^\s*ko(?:\s+@\S+)?\s*$/i

// ============================================================
// 👑 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  { conn, groupMetadata } = {}
) => {

  if (
    !conn ||
    !m.isGroup ||
    !m.chat?.endsWith('@g.us')
  ) return

  const texto = String(m.text || '').trim()

  if (!patron.test(texto)) return

  // 🔐 Obtener propietarios autorizados.

  const owners = getOwners()

  if (
    !owners.length ||
    owners.some(a => !validos(a))
  ) return

  const actorIds = ids(
    m.sender,
    m.senderAlt,
    m.key?.participant,
    m.key?.participantAlt
  )

  if (!validos(actorIds)) return

  let autorizado = false

  try {

    let meta = groupMetadata?.participants
      ? groupMetadata
      : await conn.groupMetadata(m.chat)

    let actor = miembro(meta, actorIds)

    // 🔐 SOLO GLOBAL.OWNER
    // Ignorar a administradores y usuarios no autorizados.

    if (
      !actor ||
      !owners.some(a =>
        iguales(a, ids(actorIds, pids(actor)))
      )
    ) return

    autorizado = true

    // Verificar información actualizada.

    if (meta === groupMetadata) {

      meta = await conn.groupMetadata(m.chat)

      actor = miembro(meta, actorIds)

      if (
        !actor ||
        !owners.some(a =>
          iguales(a, ids(actorIds, pids(actor)))
        )
      ) return
    }

    // ========================================================
    // 🤖 VERIFICAR ADMINISTRADOR DEL BOT
    // ========================================================

    const botIds = ids(
      pids(conn.user),
      pids(conn.authState?.creds?.me)
    )

    if (
      !validos(botIds) ||
      !esAdmin(miembro(meta, botIds))
    ) {
      return m.reply(
        '❌ Necesito ser administrador.'
      )
    }

    // ========================================================
    // 🎯 DETECTAR USUARIO
    // ========================================================

    let refs

    if (/^ko\s+@/i.test(texto)) {

      // Mediante mención.

      refs = ids(m.mentionedJid || [])

    } else {

      // Mediante mensaje citado.

      const q = m.quoted

      if (!q) {
        return m.reply(
          '📌 Citá o mencioná al usuario.'
        )
      }

      if (
        [q.chat, q.key?.remoteJid]
          .filter(Boolean)
          .some(j => j !== m.chat)
      ) {
        return m.reply(
          '⚠️ Citá un mensaje de este grupo.'
        )
      }

      refs = ids(
        q.key?.participant,
        q.sender
      )
    }

    if (!validos(refs)) {
      return m.reply(
        '⚠️ Seleccioná un solo usuario.'
      )
    }

    const target = miembro(meta, refs)

    if (!target) {
      return m.reply(
        '⚠️ Usuario no encontrado.'
      )
    }

    const targetIds = ids(
      refs,
      pids(target)
    )

    // ========================================================
    // 🛡️ PROTEGER CREADOR, BOT Y OWNERS
    // ========================================================

    if (
      target.admin === 'superadmin' ||
      target.isSuperAdmin === true
    ) {
      return m.reply(
        '🛡️ Usuario protegido.'
      )
    }

    const protegidos = [
      ...owners,
      botIds,
      ids(actorIds, pids(actor)),
      ids(meta.owner, meta.ownerPn)
    ].filter(a => a.length)

    for (const a of protegidos) {

      const p = miembro(meta, a)

      const alias = ids(
        a,
        pids(p)
      )

      if (
        p === target ||
        iguales(targetIds, alias)
      ) {
        return m.reply(
          '🛡️ Usuario protegido.'
        )
      }

      // Evitar confusiones entre PN y LID.

      if (
        !p &&
        !comparables(targetIds, alias)
      ) {
        return m.reply(
          '⚠️ No pude verificar los usuarios protegidos.'
        )
      }
    }

    // ========================================================
    // 🔇 EXPULSIÓN SILENCIOSA
    // ========================================================

    const jid = target.id || target.jid

    if (!normalizar(jid)) {
      return m.reply(
        '⚠️ Identidad no disponible.'
      )
    }

    const resultado = await conn.groupParticipantsUpdate(
      m.chat,
      [jid],
      'remove'
    )

    const estado = Array.isArray(resultado)
      ? resultado[0]?.status
      : resultado?.status

    if (
      estado != null &&
      Number(estado) !== 200
    ) {
      return m.reply(
        '❌ WhatsApp rechazó la expulsión.'
      )
    }

    // Confirmar si WhatsApp no devuelve estado.

    if (estado == null) {

      const fresh = await conn.groupMetadata(m.chat)

      if (
        miembro(fresh, targetIds) ||
        fresh.participants.some(
          p => !comparables(targetIds, pids(p))
        )
      ) {
        return m.reply(
          '⚠️ Expulsión sin confirmar.'
        )
      }
    }

    // ========================================================
    // 🔇 FINALIZAR SILENCIOSAMENTE
    //
    // Sin reacciones.
    // Sin mensajes de éxito.
    // Sin mensajes privados.
    // ========================================================

    return

  } catch {

    if (autorizado) {
      return m.reply(
        '❌ No se pudo expulsar al usuario.'
      )
    }
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.customPrefix = patron
handler.command = new RegExp()
handler.group = true

export default handler
