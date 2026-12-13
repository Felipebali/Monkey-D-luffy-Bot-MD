/**
 * 📂 plugins/noadmin.js
 * 🤖 WHATSAPP-BOT
 * 👑 V2.0 ROLE DETECTION EDITION
 * ⚡ Node.js 24 — Baileys ESM
 *
 * @version V2.0 ROLE DETECTION EDITION
 * @categoria social
 * @novedad Detección de cuatro rangos
 * @novedad 80 respuestas nuevas
 * @novedad Compatibilidad PN/LID
 */

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const COOLDOWN = 15000
const CACHE_TTL = 60000
const PAUSA_429 = 15 * 60 * 1000

const cooldowns = new Map()
const ultimasRespuestas = new Map()
const cacheGrupos = new Map()
const consultas = new Map()
const procesando = new Set()

let pausaHasta = 0

// ============================================================
// 😂 RESPUESTAS PERSONALIZADAS
// ============================================================

const RESPUESTAS = {

  // 👤 USUARIOS NORMALES

  usuario: [
    '😂 ¿Admin? Acá no se regalan coronas, mi rey.',
    '🤣 Seguí participando, capaz en el 2050.',
    '💀 La administración rechazó tu candidatura.',
    '🐒 Mucha ambición para tan pocos permisos.',
    '👑 La corona te queda grande todavía.',
    '😂 Admin no hay, admin no se da.',
    '🤡 Otro candidato sin votos.',
    '🚫 Solicitud de admin rechazada exitosamente.',
    '🤣 Primero ganate el respeto del grupo.',
    '😎 Disfrutá tu humilde vida de participante.',
    '💅 No estamos contratando administradores.',
    '🤖 Tu solicitud terminó en la papelera.',
    '😂 ¿Querés admin? Qué lindo es soñar.',
    '💀 Ni juntando firmas conseguís la corona.',
    '🐒 Tranquilo, futuro administrador imaginario.',
    '🤣 La fila para pedir admin empieza nunca.',
    '👀 Te vi mirando la coronita.',
    '😂 Participante del mes, administrador jamás.',
    '🤡 Campaña electoral cancelada.',
    '😴 Dormite y soñá que sos admin.'
  ],

  // 🛡️ ADMINISTRADORES

  admin: [
    '🛡️ Ya sos admin, ¿qué más querés? 😂',
    '🤣 Administrador detectado, proceda a trabajar.',
    '👑 Tenés corona, pero también responsabilidades.',
    '😂 Mucho admin y poco orden en el grupo.',
    '🤖 Señor administrador, controle el zoológico.',
    '💀 Hasta los administradores vienen a romper las bolas.',
    '😎 Mirá quién apareció, el policía del grupo.',
    '🐒 Admin certificado en hacer quilombo.',
    '😂 Dejá de hablar de admin y administrá.',
    '🛡️ Permisos elevados, paciencia agotada.',
    '🤣 El administrador también necesita supervisión.',
    '👀 La autoridad del grupo se hizo presente.',
    '🤡 Admin de día, payaso de noche.',
    '😂 Tenés permisos, no poderes sobrenaturales.',
    '💅 Qué elegancia, llegó la administración.',
    '🤖 Administrador reconocido. Productividad pendiente.',
    '🤣 La corona no te hace inmortal.',
    '🚨 Atención, llegó el inspector del grupo.',
    '😴 El admin salió de su descanso eterno.',
    '😂 Administrá el grupo antes de administrar mi paciencia.'
  ],

  // 💎 CREADORES DEL GRUPO

  creador: [
    '💎 Llegó el fundador de este hermoso quilombo.',
    '👑 Vos creaste el grupo, hacete cargo. 😂',
    '🤣 El arquitecto del desastre se hizo presente.',
    '💎 Mis respetos al creador del zoológico.',
    '😂 Fundaste el grupo y todavía hablás de admin.',
    '🤖 Creador reconocido. Responsabilidad desbloqueada.',
    '😎 Llegó el dueño de la casa.',
    '🐒 El fundador del circo volvió a aparecer.',
    '👑 Su majestad, creador del reino.',
    '🤣 Vos empezaste todo este quilombo.',
    '💀 El creador observando las consecuencias de sus actos.',
    '💎 Máxima autoridad del grupo detectada.',
    '😂 Fundador oficial de la república del desorden.',
    '🤡 El creador también tiene sus momentos.',
    '🫡 Saludos al fundador de esta comunidad.',
    '👀 Llegó quien puso la primera piedra.',
    '🤣 Creaste el grupo, pero el caos se creó solo.',
    '💅 El fundador reclamando protagonismo.',
    '🤖 Autor intelectual del grupo identificado.',
    '😂 Patrón del grupo, controle a sus criaturas.'
  ],

  // 👑 OWNERS DEL BOT

  owner: [
    '👑 Sos mi dueño, ¿qué más permisos querés? 😂',
    '🤣 Llegó el patrón a romper las bolas.',
    '🤖 Owner detectado. Activando paciencia infinita.',
    '😂 Jefe, dejame trabajar tranquilo.',
    '👑 Usted manda, pero también molesta.',
    '💀 Mi propio dueño hablando de admin.',
    '😎 Llegó el que paga el hosting.',
    '🤣 El patrón anda aburrido otra vez.',
    '🐒 Dueño del bot y presidente del quilombo.',
    '👑 Permisos máximos, paciencia mínima.',
    '😂 Jefe, no me reinicie por contestarle.',
    '🤖 Mi creador necesita entretenimiento.',
    '💅 Ni el owner se salva de mis respuestas.',
    '🤣 Patrón, vaya a actualizar los plugins.',
    '💀 El jefe vino a supervisar mis estupideces.',
    '👑 Su majestad del código JavaScript.',
    '😂 Mucho owner, pero seguís rompiendo las bolas.',
    '🫡 A sus órdenes, señor propietario.',
    '🤖 Dueño reconocido. Modo obediencia cuestionable.',
    '🤣 Jefe, dejá de molestar o me pongo en mantenimiento.'
  ]
}

// ============================================================
// 🧹 LIMPIEZA DE MEMORIA
// ============================================================

function limpiarMemoria() {
  const ahora = Date.now()

  for (const [key, value] of cooldowns) {
    if (ahora - value >= COOLDOWN) {
      cooldowns.delete(key)
    }
  }

  for (const [key, value] of cacheGrupos) {
    if (value.expira <= ahora) {
      cacheGrupos.delete(key)
    }
  }

  while (ultimasRespuestas.size > 5000) {
    const key = ultimasRespuestas.keys().next().value
    ultimasRespuestas.delete(key)
  }
}

// ============================================================
// 🚨 PROTECCIÓN 429
// ============================================================

function es429(error) {
  return [
    error?.message,
    error?.status,
    error?.statusCode,
    error?.output?.statusCode
  ].some(value =>
    /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
      .test(String(value || ''))
  )
}

function activarPausa(error) {
  if (es429(error)) {
    pausaHasta = Date.now() + PAUSA_429
  }
}

// ============================================================
// 🆔 NORMALIZAR PN/LID
// ============================================================

function normalizarJid(
  value,
  conn,
  domain = 's.whatsapp.net'
) {
  let jid = String(value || '')
    .trim()
    .toLowerCase()

  if (!jid) return ''

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') + '@' + domain
  }

  try {
    jid = conn?.decodeJid?.(jid) || jid
  } catch {}

  jid = jid
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function unicos(values) {
  return [...new Set(values.filter(Boolean))]
}

function coinciden(a, b) {
  return a.some(id => b.includes(id))
}

// ============================================================
// 👤 IDENTIFICADORES DEL REMITENTE
// ============================================================

function idsRemitente(m, conn) {
  return unicos([
    normalizarJid(m.sender, conn),
    normalizarJid(m.senderAlt, conn),
    normalizarJid(m.senderPn, conn),

    normalizarJid(
      m.senderLid,
      conn,
      'lid'
    ),

    normalizarJid(
      m.key?.participant,
      conn
    ),

    normalizarJid(
      m.key?.participantAlt,
      conn
    ),

    normalizarJid(
      m.key?.participantPn,
      conn
    ),

    normalizarJid(
      m.key?.participantLid,
      conn,
      'lid'
    )
  ])
}

// ============================================================
// 👥 IDENTIFICADORES DE PARTICIPANTES
// ============================================================

function idsParticipante(p, conn) {
  if (!p) return []

  return unicos([
    normalizarJid(p.id, conn),
    normalizarJid(p.jid, conn),
    normalizarJid(p.pn, conn),
    normalizarJid(p.phoneNumber, conn),

    normalizarJid(
      p.lid,
      conn,
      'lid'
    )
  ])
}

// ============================================================
// 🔗 RESOLUCIÓN PN/LID
// ============================================================

async function resolverIdentidad(conn, refs) {
  const mapping =
    conn?.signalRepository?.lidMapping

  if (!mapping) return refs

  const resultado = [...refs]

  for (const jid of refs) {
    if (Date.now() < pausaHasta) break

    const esLid = jid.endsWith('@lid')

    const method = esLid
      ? mapping.getPNForLID
      : mapping.getLIDForPN

    if (typeof method !== 'function') {
      continue
    }

    let timer

    try {
      const value = await Promise.race([
        Promise.resolve().then(() =>
          method.call(mapping, jid)
        ),

        new Promise(resolve => {
          timer = setTimeout(
            () => resolve(null),
            1500
          )
        })
      ])

      const id = normalizarJid(
        value,
        conn,
        esLid ? 's.whatsapp.net' : 'lid'
      )

      if (
        id &&
        id.endsWith(
          esLid ? '@s.whatsapp.net' : '@lid'
        )
      ) {
        resultado.push(id)
      }

    } catch (error) {
      activarPausa(error)
    } finally {
      clearTimeout(timer)
    }
  }

  return unicos(resultado)
}

// ============================================================
// 👑 IDENTIFICAR OWNERS
// ============================================================

function obtenerOwners(conn) {
  const lista = [
    ...(Array.isArray(global.owner)
      ? global.owner
      : global.owner
        ? [global.owner]
        : []),

    ...(Array.isArray(global.owners)
      ? global.owners
      : global.owners
        ? [global.owners]
        : [])
  ]

  const resultado = []

  for (const entry of lista) {
    const value = Array.isArray(entry)
      ? entry[0]
      : entry

    if (value && typeof value === 'object') {
      resultado.push(
        ...idsParticipante(value, conn),

        normalizarJid(
          value.number || value.numero,
          conn
        )
      )
    } else {
      resultado.push(
        normalizarJid(value, conn)
      )
    }
  }

  return unicos(resultado)
}

// ============================================================
// 🌐 METADATOS CON CACHÉ
// ============================================================

async function obtenerMetadata(conn, chat) {
  const cache = cacheGrupos.get(chat)

  if (cache && cache.expira > Date.now()) {
    return cache.data
  }

  if (consultas.has(chat)) {
    return consultas.get(chat)
  }

  if (Date.now() < pausaHasta) return null

  const tarea = Promise.resolve()
    .then(() => conn.groupMetadata(chat))
    .then(data => {
      if (!Array.isArray(data?.participants)) {
        return null
      }

      cacheGrupos.set(chat, {
        data,
        expira: Date.now() + CACHE_TTL
      })

      return data
    })
    .catch(error => {
      activarPausa(error)
      return null
    })
    .finally(() => {
      consultas.delete(chat)
    })

  consultas.set(chat, tarea)

  return tarea
}

// ============================================================
// 👑 DETECCIÓN DE RANGOS
// ============================================================

async function detectarRol(m, conn, contexto = {}) {
  let refs = idsRemitente(m, conn)

  if (!refs.length) return null

  const owners = obtenerOwners(conn)

  // 👑 PRIORIDAD 1: OWNER DEL BOT

  if (
    contexto.isROwner === true ||
    contexto.isOwner === true ||
    m.isOwner === true ||
    coinciden(refs, owners)
  ) {
    return 'owner'
  }

  // Obtener información del grupo.

  const meta = await obtenerMetadata(
    conn,
    m.chat
  )

  const miembros =
    meta?.participants ||
    contexto.participants ||
    []

  if (!Array.isArray(miembros)) {
    return null
  }

  let encontrados = miembros.filter(p =>
    coinciden(
      refs,
      idsParticipante(p, conn)
    )
  )

  if (encontrados.length > 1) {
    return null
  }

  if (encontrados.length === 1) {
    refs = unicos([
      ...refs,
      ...idsParticipante(
        encontrados[0],
        conn
      )
    ])
  }

  // Resolver posibles diferencias PN/LID.

  const tienePN = refs.some(id =>
    id.endsWith('@s.whatsapp.net')
  )

  const tieneLID = refs.some(id =>
    id.endsWith('@lid')
  )

  if (!tienePN || !tieneLID) {
    refs = await resolverIdentidad(
      conn,
      refs
    )
  }

  // Evitar identidades contradictorias.

  if (
    refs.filter(id =>
      id.endsWith('@lid')
    ).length > 1 ||

    refs.filter(id =>
      id.endsWith('@s.whatsapp.net')
    ).length > 1
  ) {
    return null
  }

  // Comprobar owner nuevamente.

  if (coinciden(refs, owners)) {
    return 'owner'
  }

  encontrados = miembros.filter(p =>
    coinciden(
      refs,
      idsParticipante(p, conn)
    )
  )

  if (encontrados.length !== 1) {
    return null
  }

  const participante = encontrados[0]

  const creador = unicos([
    normalizarJid(meta?.owner, conn),
    normalizarJid(meta?.ownerPn, conn),

    normalizarJid(
      meta?.ownerLid,
      conn,
      'lid'
    )
  ])

  // 💎 PRIORIDAD 2: CREADOR DEL GRUPO

  if (
    participante.admin === 'superadmin' ||
    participante.admin === 'owner' ||
    participante.isSuperAdmin === true ||
    coinciden(refs, creador)
  ) {
    return 'creador'
  }

  // 🛡️ PRIORIDAD 3: ADMINISTRADOR

  if (
    participante.admin === 'admin' ||
    participante.admin === true ||
    participante.isAdmin === true ||
    contexto.isAdmin === true ||
    m.isAdmin === true
  ) {
    return 'admin'
  }

  // 👤 PRIORIDAD 4: USUARIO NORMAL

  return 'usuario'
}

// ============================================================
// 📝 OBTENER TEXTO
// ============================================================

function obtenerTexto(m) {
  return String(
    m.text ||
    m.message?.conversation ||
    m.message?.extendedTextMessage?.text ||
    m.message?.imageMessage?.caption ||
    m.message?.videoMessage?.caption ||
    ''
  ).trim()
}

// ============================================================
// 🔍 DETECTAR PALABRAS
// ============================================================

function contieneAdmin(texto) {
  const limpio = String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

  const patron =
    /(?:^|[^\p{L}\p{N}])(?:admin(?:s|es)?|admi|adm|administrador(?:a|es|as)?|administracion|administrativo(?:s|as)?|administrativa(?:s)?)(?=$|[^\p{L}\p{N}])/iu

  return patron.test(limpio)
}

// ============================================================
// 🔄 RESPUESTAS SIN REPETIR
// ============================================================

function elegirRespuesta(tipo, chat) {
  const lista = RESPUESTAS[tipo]

  if (!lista?.length) return null

  const clave = `${chat}:${tipo}`
  const anterior = ultimasRespuestas.get(clave)

  const opciones = lista.filter(
    frase => frase !== anterior
  )

  const disponibles = opciones.length
    ? opciones
    : lista

  const respuesta = disponibles[
    Math.floor(
      Math.random() * disponibles.length
    )
  ]

  ultimasRespuestas.set(
    clave,
    respuesta
  )

  return respuesta
}

// ============================================================
// 🤖 DETECCIÓN AUTOMÁTICA
// ============================================================

async function ejecutarNoAdmin(
  m,
  conn,
  contexto = {}
) {
  if (!conn || !m?.isGroup) return

  if (!m.chat?.endsWith('@g.us')) return

  if (m.fromMe || m.key?.fromMe) return

  if (Date.now() < pausaHasta) return

  const texto = obtenerTexto(m)

  if (!texto) return

  // Ignorar el comando .admins.

  if (/^\s*\.admins(?:\s|$)/i.test(texto)) {
    return
  }

  if (!contieneAdmin(texto)) return

  limpiarMemoria()

  const refs = idsRemitente(m, conn)

  if (!refs.length) return

  const sender = refs[0]

  const clave = `${m.chat}:${sender}`

  // Evitar ejecuciones simultáneas.

  if (procesando.has(clave)) return

  // Cooldown de 15 segundos.

  const ultimo = cooldowns.get(clave) || 0

  if (Date.now() - ultimo < COOLDOWN) {
    return
  }

  procesando.add(clave)

  try {
    const tipo = await detectarRol(
      m,
      conn,
      contexto
    )

    // No responder si no se pudo
    // identificar el rango.

    if (!tipo) return

    if (Date.now() < pausaHasta) return

    const respuesta = elegirRespuesta(
      tipo,
      m.chat
    )

    if (!respuesta) return

    cooldowns.set(
      clave,
      Date.now()
    )

    await conn.sendMessage(
      m.chat,
      {
        text: respuesta
      },
      {
        quoted: m
      }
    )

  } catch (error) {
    activarPausa(error)

  } finally {
    procesando.delete(clave)
  }
}

// ============================================================
// ⚙️ HANDLER AUTOMÁTICO
// ============================================================

const handler = async () => {}

handler.all = async function (
  m,
  contexto = {}
) {
  await ejecutarNoAdmin(
    m,
    contexto.conn || this,
    contexto
  )
}

handler.group = true

export default handler
