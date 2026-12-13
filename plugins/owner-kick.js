// 📂 plugins/propietario-kick.js
// 🤖 WHATSAPP-BOT — OWNER KICK V2.2
// 🔇 TOTAL SILENT EDITION
// 🔤 ko / KO sin prefijo
// 👑 Exclusivo para global.owner
// 🛡️ Compatible con PN/LID
// 🔒 Protección contra errores 429
// 🚫 Sin mensajes, reacciones ni registros
// ⚡ Node.js 24

const CONFIG = {
  pausa429: 15 * 60 * 1000,
  timeoutLid: 1500
}

const KEY = Symbol.for(
  'whatsapp-bot.owner-kick.v22'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    pausaHasta: 0,
    pendientes: new Set()
  }
}

const memoria = globalThis[KEY]

// ============================================================
// 🛡️ PROTECCIÓN CONTRA ERRORES 429
// ============================================================

function es429(error) {
  return [
    error,
    error?.message,
    error?.status,
    error?.statusCode,
    error?.data,
    error?.output?.statusCode
  ].some(value =>
    /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
      .test(String(value ?? ''))
  )
}

function activarPausa() {
  memoria.pausaHasta =
    Date.now() + CONFIG.pausa429
}

function pausado() {
  return Date.now() < memoria.pausaHasta
}

// ============================================================
// 🆔 NORMALIZACIÓN PN/LID
// ============================================================

function normalizar(
  v,
  dominio = 's.whatsapp.net'
) {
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
  Array.isArray(a) &&
  a.length > 0 &&
  a.filter(j => j.endsWith('@lid')).length <= 1 &&
  a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1

const comparables = (a, b) =>
  a.some(j =>
    b.some(k =>
      j.split('@')[1] === k.split('@')[1]
    )
  )

// ============================================================
// ⏳ TIMEOUT
// ============================================================

async function timeout(fn, ms) {
  let timer

  try {
    return await Promise.race([
      Promise.resolve().then(fn),

      new Promise(resolve => {
        timer = setTimeout(
          () => resolve(null),
          ms
        )
      })
    ])

  } finally {
    clearTimeout(timer)
  }
}

// ============================================================
// 🔗 RESOLVER IDENTIDADES PN/LID
// ============================================================

async function resolver(conn, refs) {
  const base = ids(refs)

  if (!validos(base)) {
    throw Error('Identidad inválida')
  }

  if (base.length === 2) {
    return base
  }

  const mapping =
    conn.signalRepository?.lidMapping

  if (!mapping || pausado()) {
    return base
  }

  const jid = base[0]

  const esLid = jid.endsWith('@lid')

  const metodo = esLid
    ? mapping.getPNForLID
    : mapping.getLIDForPN

  if (typeof metodo !== 'function') {
    return base
  }

  try {
    const result = await timeout(
      () => metodo.call(mapping, jid),
      CONFIG.timeoutLid
    )

    const dominio = esLid
      ? 's.whatsapp.net'
      : 'lid'

    const alias = normalizar(
      result,
      dominio
    )

    if (
      alias &&
      alias.endsWith('@' + dominio)
    ) {
      const encontrados = ids(base, alias)

      if (!validos(encontrados)) {
        throw Error('Identidad contradictoria')
      }

      return encontrados
    }

  } catch (error) {
    if (es429(error)) {
      activarPausa()
      throw error
    }
  }

  return base
}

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
    const v = Array.isArray(o)
      ? o[0]
      : o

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
      !validos(
        ids(refs, pids(encontrados[0]))
      )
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
    !m?.isGroup ||
    !m.chat?.endsWith('@g.us') ||
    pausado()
  ) return

  const texto = String(m.text || '').trim()

  if (!patron.test(texto)) return

  const owners = getOwners()

  if (
    !owners.length ||
    owners.some(a => !validos(a))
  ) return

  let actorIds = ids(
    m.sender,
    m.senderAlt,
    m.senderPn,
    normalizar(m.senderLid, 'lid'),
    m.key?.participant,
    m.key?.participantAlt,
    m.key?.participantPn,
    normalizar(m.key?.participantLid, 'lid')
  )

  if (!validos(actorIds)) return

  let pendiente = ''

  try {

    // ========================================================
    // 🔐 VERIFICAR OWNER
    // ========================================================

    actorIds = await resolver(
      conn,
      actorIds
    )

    const ownersResueltos = []

    for (const owner of owners) {
      ownersResueltos.push(
        await resolver(conn, owner)
      )
    }

    if (pausado()) return

    let meta = groupMetadata?.participants
      ? groupMetadata
      : await conn.groupMetadata(m.chat)

    let actor = miembro(meta, actorIds)

    if (!actor) return

    let identidadActor = ids(
      actorIds,
      pids(actor)
    )

    if (!validos(identidadActor)) return

    if (
      !ownersResueltos.some(a =>
        iguales(a, identidadActor)
      )
    ) return

    // ========================================================
    // 🔄 INFORMACIÓN ACTUALIZADA
    // ========================================================

    if (meta === groupMetadata) {
      meta = await conn.groupMetadata(m.chat)

      actor = miembro(meta, actorIds)

      if (!actor) return

      identidadActor = ids(
        actorIds,
        pids(actor)
      )

      if (!validos(identidadActor)) return

      if (
        !ownersResueltos.some(a =>
          iguales(a, identidadActor)
        )
      ) return
    }

    // ========================================================
    // 🤖 VERIFICAR ADMINISTRADOR DEL BOT
    // ========================================================

    const botIds = await resolver(
      conn,
      ids(
        pids(conn.user),
        pids(conn.authState?.creds?.me)
      )
    )

    if (
      !validos(botIds) ||
      !esAdmin(miembro(meta, botIds))
    ) return

    // ========================================================
    // 🎯 DETECTAR USUARIO
    // ========================================================

    let refs

    if (/^ko\s+@/i.test(texto)) {

      // Mediante mención.

      refs = ids(
        m.mentionedJid || [],
        m.msg?.contextInfo?.mentionedJid || [],
        m.contextInfo?.mentionedJid || []
      )

    } else {

      // Mediante mensaje citado.

      const q = m.quoted

      if (!q) return

      if (
        [q.chat, q.key?.remoteJid]
          .filter(Boolean)
          .some(j => j !== m.chat)
      ) return

      refs = ids(
        q.key?.participant,
        q.key?.participantAlt,
        q.sender,
        q.senderAlt,
        q.senderPn,
        normalizar(q.senderLid, 'lid')
      )
    }

    if (!validos(refs)) return

    refs = await resolver(conn, refs)

    const target = miembro(meta, refs)

    if (!target) return

    const targetIds = await resolver(
      conn,
      ids(refs, pids(target))
    )

    if (!validos(targetIds)) return

    // ========================================================
    // 🛡️ PROTEGER CREADOR, BOT Y OWNERS
    // ========================================================

    if (
      target.admin === 'superadmin' ||
      target.isSuperAdmin === true
    ) return

    const protegidos = [
      ...ownersResueltos,
      botIds,
      identidadActor,
      ids(meta.owner, meta.ownerPn)
    ].filter(a => a.length)

    for (const a of protegidos) {

      const resolved = await resolver(
        conn,
        a
      )

      const p = miembro(meta, resolved)

      const alias = ids(
        resolved,
        pids(p)
      )

      if (!validos(alias)) return

      if (
        p === target ||
        iguales(targetIds, alias)
      ) return

      // Evitar confusiones entre PN y LID.

      if (!comparables(targetIds, alias)) {
        return
      }
    }

    // ========================================================
    // 🔒 EVITAR EXPULSIONES DUPLICADAS
    // ========================================================

    const jid = target.id || target.jid

    if (!normalizar(jid)) return

    const clave =
      m.chat + ':' + normalizar(jid)

    if (memoria.pendientes.has(clave)) {
      return
    }

    memoria.pendientes.add(clave)

    pendiente = clave

    if (pausado()) return

    // ========================================================
    // 🔇 EXPULSIÓN TOTALMENTE SILENCIOSA
    // ========================================================

    const resultado =
      await conn.groupParticipantsUpdate(
        m.chat,
        [jid],
        'remove'
      )

    const estado = Array.isArray(resultado)
      ? resultado[0]?.status
      : resultado?.status

    if (es429(estado)) {
      activarPausa()
      return
    }

    if (
      estado != null &&
      Number(estado) !== 200
    ) return

    // ========================================================
    // 🔍 VERIFICACIÓN SILENCIOSA
    // ========================================================

    if (estado == null) {

      const fresh =
        await conn.groupMetadata(m.chat)

      if (
        miembro(fresh, targetIds) ||
        fresh.participants.some(
          p => !comparables(
            targetIds,
            pids(p)
          )
        )
      ) return
    }

    // ========================================================
    // 🔇 FINALIZACIÓN
    //
    // Sin mensajes de éxito.
    // Sin mensajes de error.
    // Sin reacciones.
    // Sin mensajes privados.
    // Sin registros propios en consola.
    // ========================================================

    return

  } catch (error) {

    if (es429(error)) {
      activarPausa()
    }

    return

  } finally {

    if (pendiente) {
      memoria.pendientes.delete(
        pendiente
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
