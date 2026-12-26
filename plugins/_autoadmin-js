// 📂 plugins/_auto-leave.js
// 🤖 WHATSAPP-BOT — AUTO LEAVE V1.2
// 🛡️ INSTANT LEAVE EDITION
// Node.js 24 — PN/LID

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  activo: true,
  espera: 60000,
  revision: 30000,
  avisos: true,
  salidaInmediata: true,

  // Grupos protegidos contra la salida automática.
  excepciones: []
}

// ============================================================
// 💬 MENSAJES
// ============================================================

const MENSAJES = {
  advertencia: `╭━━━〔 ⚠️ *ADVERTENCIA* 〕━━━╮

🤖 *ADMINISTRADOR REQUERIDO*

No tengo permisos de administrador en este grupo.

⏳ Tienen *60 segundos* para otorgarme administrador.

De lo contrario, abandonaré el grupo automáticamente.

╰━━━━━━━━━━━━━━━━━━━━╯`,

  cancelado: `╭━━━〔 👑 *PERMISOS* 〕━━━╮

✅ *PERMISOS RESTABLECIDOS*

Gracias por otorgarme administrador.

🛡️ Salida automática cancelada.

🤖 Continuaré protegiendo el grupo.

╰━━━━━━━━━━━━━━━━━━━━╯`,

  salida: `╭━━━〔 🚪 *DESPEDIDA* 〕━━━╮

⚠️ *SALIDA AUTOMÁTICA*

No recibí permisos de administrador dentro del tiempo establecido.

👋 ¡Hasta pronto!

╰━━━━━━━━━━━━━━━━━━━━╯`,

  degradado: `╭━━━〔 🚨 *SEGURIDAD* 〕━━━╮

❌ *PERMISOS RETIRADOS*

He detectado que me quitaron los permisos de administrador.

🛡️ Por motivos de seguridad, abandonaré el grupo inmediatamente.

👋 ¡Hasta pronto!

╰━━━━━━━━━━━━━━━━━━━━╯`
}

// ============================================================
// 💾 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
  'whatsapp-bot.auto-leave.v12'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    conexiones: new WeakMap()
  }
}

const mem = globalThis[KEY]

// ============================================================
// 🆔 NORMALIZACIÓN PN/LID
// ============================================================

function normalizar(value, domain = 's.whatsapp.net') {
  let jid = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') + '@' + domain
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function identidades(...values) {
  return [...new Set(
    values
      .flat(Infinity)
      .map(value => normalizar(value))
      .filter(Boolean)
  )]
}

function identidadValida(refs) {
  return (
    refs.length > 0 &&
    refs.filter(jid =>
      jid.endsWith('@lid')
    ).length <= 1 &&
    refs.filter(jid =>
      jid.endsWith('@s.whatsapp.net')
    ).length <= 1
  )
}

function coinciden(a, b) {
  if (!identidadValida(a)) return false
  if (!identidadValida(b)) return false

  if (!identidadValida(identidades(a, b))) {
    return false
  }

  return a.some(jid => b.includes(jid))
}

// ============================================================
// ⏱️ CONTROL DE TIEMPOS
// ============================================================

function conTimeout(promesa, tiempo = 10000) {
  let timer

  return Promise.race([
    Promise.resolve(promesa),

    new Promise((resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error('TIMEOUT'))
      }, tiempo)
    })
  ]).finally(() => {
    clearTimeout(timer)
  })
}

// ============================================================
// 🔍 RESOLVER PN/LID
// ============================================================

async function resolver(conn, refs) {
  const encontrados = [...refs]

  const mapping = conn.signalRepository?.lidMapping

  if (!mapping) return encontrados

  for (const jid of refs) {
    try {
      const esLid = jid.endsWith('@lid')

      const domain = esLid
        ? 's.whatsapp.net'
        : 'lid'

      const metodo = esLid
        ? mapping.getPNForLID
        : mapping.getLIDForPN

      if (typeof metodo !== 'function') continue

      const resultado = await conTimeout(
        metodo.call(mapping, jid),
        1500
      )

      const convertido = normalizar(
        resultado,
        domain
      )

      if (
        convertido &&
        convertido.endsWith('@' + domain)
      ) {
        encontrados.push(convertido)
      }

    } catch {}
  }

  const resultado = identidades(encontrados)

  return identidadValida(resultado)
    ? resultado
    : []
}

// ============================================================
// 🤖 IDENTIFICAR AL BOT
// ============================================================

async function obtenerBot(conn) {
  const refs = identidades(
    conn.user?.id,
    conn.user?.jid,
    conn.user?.phoneNumber,
    conn.user?.pn,
    normalizar(conn.user?.lid, 'lid'),
    conn.authState?.creds?.me?.id,
    normalizar(
      conn.authState?.creds?.me?.lid,
      'lid'
    )
  )

  if (!identidadValida(refs)) return []

  return resolver(conn, refs)
}

function participanteRefs(participante) {
  if (typeof participante === 'string') {
    return identidades(participante)
  }

  if (!participante) return []

  return identidades(
    participante.id,
    participante.jid,
    participante.phoneNumber,
    participante.pn,
    normalizar(participante.lid, 'lid')
  )
}

// ============================================================
// 🛡️ COMPROBAR ADMINISTRADOR
// ============================================================

async function estadoAdmin(conn, chat, datos = null) {
  try {
    const metadata = datos || await conTimeout(
      conn.groupMetadata(chat)
    )

    if (
      !metadata ||
      !Array.isArray(metadata.participants)
    ) {
      return null
    }

    const bot = await obtenerBot(conn)

    if (!identidadValida(bot)) return null

    const encontrados = metadata.participants.filter(
      participante =>
        coinciden(
          bot,
          participanteRefs(participante)
        )
    )

    // No salir si la identidad del bot es incierta.

    if (encontrados.length !== 1) {
      return null
    }

    const participante = encontrados[0]

    if (
      participante.admin === 'admin' ||
      participante.admin === 'superadmin' ||
      participante.admin === true ||
      participante.isAdmin === true ||
      participante.isSuperAdmin === true
    ) {
      return true
    }

    if (
      participante.admin === null ||
      participante.admin === false
    ) {
      return false
    }

    if (
      participante.isAdmin === false &&
      participante.isSuperAdmin !== true
    ) {
      return false
    }

    return null

  } catch {
    return null
  }
}

// ============================================================
// 💬 AVISOS EXCLUSIVAMENTE EN GRUPOS
// ============================================================

async function avisar(conn, chat, texto) {
  if (!CONFIG.avisos) return

  if (!chat?.endsWith('@g.us')) return

  try {
    await conTimeout(
      conn.sendMessage(chat, {
        text: texto
      }),
      5000
    )

  } catch {
    // Si el grupo está cerrado, continuar.
  }
}

// ============================================================
// 🔒 COMPROBAR GRUPOS AUTORIZADOS
// ============================================================

function permitido(estado, chat) {
  return (
    CONFIG.activo &&
    !estado.cerrado &&
    typeof chat === 'string' &&
    chat.endsWith('@g.us') &&
    !CONFIG.excepciones.includes(chat)
  )
}

// ============================================================
// ❌ CANCELAR TEMPORIZADOR
// ============================================================

function cancelarTimer(estado, chat) {
  const registro = estado.pendientes.get(chat)

  if (!registro) return false

  clearTimeout(registro.timer)

  estado.pendientes.delete(chat)

  return true
}

// ============================================================
// 👑 CANCELAR SALIDA POR ADMINISTRADOR
// ============================================================

async function cancelarSalida(conn, estado, chat) {
  const pendiente = cancelarTimer(
    estado,
    chat
  )

  const inmediato = estado.degradados.delete(chat)

  estado.permisos.set(chat, true)

  estado.advertidos.delete(chat)

  if (
    (pendiente || inmediato) &&
    permitido(estado, chat)
  ) {
    await avisar(
      conn,
      chat,
      MENSAJES.cancelado
    )
  }
}

// ============================================================
// 🚪 ABANDONAR GRUPO
// ============================================================

async function abandonar(
  conn,
  estado,
  chat,
  inmediato = false
) {
  if (!permitido(estado, chat)) return

  if (estado.saliendo.has(chat)) return

  estado.saliendo.add(chat)

  try {
    // Confirmar permisos antes de salir.

    const admin = await estadoAdmin(
      conn,
      chat
    )

    if (!permitido(estado, chat)) return

    if (admin === true) {
      await cancelarSalida(
        conn,
        estado,
        chat
      )

      return
    }

    if (admin !== false) return

    cancelarTimer(estado, chat)

    // Evitar despedidas duplicadas.

    if (!estado.despedidas.has(chat)) {
      estado.despedidas.add(chat)

      await avisar(
        conn,
        chat,
        inmediato
          ? MENSAJES.degradado
          : MENSAJES.salida
      )
    }

    // Última comprobación antes de abandonar.

    if (!permitido(estado, chat)) return

    const confirmacion = await estadoAdmin(
      conn,
      chat
    )

    if (!permitido(estado, chat)) return

    if (confirmacion === true) {
      await cancelarSalida(
        conn,
        estado,
        chat
      )

      estado.despedidas.delete(chat)

      return
    }

    if (confirmacion !== false) return

    await conTimeout(
      conn.groupLeave(chat),
      15000
    )

    estado.permisos.delete(chat)
    estado.degradados.delete(chat)
    estado.advertidos.delete(chat)
    estado.despedidas.delete(chat)

  } catch {
    // Sin mensajes privados ni registros.

  } finally {
    estado.saliendo.delete(chat)
  }
}

// ============================================================
// ⏳ PROGRAMAR SALIDA DE 60 SEGUNDOS
// ============================================================

async function programar(conn, estado, chat) {
  if (!permitido(estado, chat)) return

  if (estado.pendientes.has(chat)) return

  if (estado.saliendo.has(chat)) return

  const registro = {
    inicio: Date.now(),
    timer: null
  }

  estado.pendientes.set(chat, registro)

  registro.timer = setTimeout(async () => {
    if (
      estado.pendientes.get(chat) !== registro
    ) {
      return
    }

    try {
      await abandonar(
        conn,
        estado,
        chat,
        false
      )

    } finally {
      if (
        estado.pendientes.get(chat) === registro
      ) {
        estado.pendientes.delete(chat)
      }
    }
  }, CONFIG.espera)

  registro.timer.unref?.()

  if (!estado.advertidos.has(chat)) {
    estado.advertidos.add(chat)

    await avisar(
      conn,
      chat,
      MENSAJES.advertencia
    )
  }
}

// ============================================================
// 🔎 REVISAR PERMISOS DEL GRUPO
// ============================================================

async function revisarGrupo(
  conn,
  estado,
  chat,
  datos = null
) {
  if (!permitido(estado, chat)) return

  if (estado.revisando.has(chat)) return

  if (estado.saliendo.has(chat)) return

  estado.revisando.add(chat)

  try {
    const admin = await estadoAdmin(
      conn,
      chat,
      datos
    )

    if (!permitido(estado, chat)) return

    if (admin === null) return

    const anterior = estado.permisos.get(chat)

    estado.permisos.set(chat, admin)

    // 👑 Actualmente tiene administrador.

    if (admin === true) {
      await cancelarSalida(
        conn,
        estado,
        chat
      )

      estado.despedidas.delete(chat)

      return
    }

    // 🚨 Antes era admin y ahora no lo es.

    if (
      CONFIG.salidaInmediata &&
      (
        anterior === true ||
        estado.degradados.has(chat)
      )
    ) {
      estado.degradados.add(chat)

      cancelarTimer(estado, chat)

      await abandonar(
        conn,
        estado,
        chat,
        true
      )

      return
    }

    // ⏳ Nunca tuvo admin: esperar 60 segundos.

    await programar(
      conn,
      estado,
      chat
    )

  } catch {

  } finally {
    estado.revisando.delete(chat)
  }
}

// ============================================================
// 🚨 DETECTAR SI LE QUITARON ADMIN AL BOT
// ============================================================

async function detectarDegradacion(
  conn,
  estado,
  evento
) {
  const chat = evento?.id

  if (!permitido(estado, chat)) return

  if (evento.action !== 'demote') return

  const bot = await obtenerBot(conn)

  if (!identidadValida(bot)) return

  const participantes = Array.isArray(
    evento.participants
  )
    ? evento.participants
    : []

  let esBot = false

  for (const participante of participantes) {
    const refs = await resolver(
      conn,
      participanteRefs(participante)
    )

    if (coinciden(bot, refs)) {
      esBot = true
      break
    }
  }

  // Si degradaron a otro administrador,
  // no activar la salida inmediata.

  if (!esBot) return

  if (!CONFIG.salidaInmediata) {
    await revisarGrupo(
      conn,
      estado,
      chat
    )

    return
  }

  if (!permitido(estado, chat)) return

  estado.degradados.add(chat)

  estado.permisos.set(chat, false)

  cancelarTimer(estado, chat)

  // 🚪 Salir sin esperar los 60 segundos.

  await abandonar(
    conn,
    estado,
    chat,
    true
  )
}

// ============================================================
// 🌍 REVISAR TODOS LOS GRUPOS
// ============================================================

async function revisarTodos(conn, estado) {
  if (!CONFIG.activo) return

  if (estado.cerrado || estado.ocupado) return

  if (!conn?.user) return

  estado.ocupado = true

  try {
    if (
      typeof conn.groupFetchAllParticipating !==
      'function'
    ) {
      return
    }

    const grupos = await conTimeout(
      conn.groupFetchAllParticipating(),
      30000
    )

    if (!grupos || typeof grupos !== 'object') {
      return
    }

    for (const [chat, datos] of Object.entries(grupos)) {
      if (estado.cerrado) break

      if (!permitido(estado, chat)) continue

      await revisarGrupo(
        conn,
        estado,
        chat,
        datos
      )

      await new Promise(resolve => {
        setTimeout(resolve, 500)
      })
    }

  } catch {

  } finally {
    estado.ocupado = false
  }
}

// ============================================================
// 📡 INICIAR DETECCIÓN AUTOMÁTICA
// ============================================================

function iniciar(conn) {
  if (!CONFIG.activo) return

  if (!conn?.ev || !conn?.user) return

  if (mem.conexiones.has(conn)) return

  const estado = {
    cerrado: false,
    ocupado: false,
    intervalo: null,

    pendientes: new Map(),
    permisos: new Map(),

    revisando: new Set(),
    saliendo: new Set(),
    degradados: new Set(),
    advertidos: new Set(),
    despedidas: new Set()
  }

  mem.conexiones.set(conn, estado)

  // ==========================================================
  // 👥 EVENTOS DE PARTICIPANTES
  // ==========================================================

  const participantesUpdate = async evento => {
    try {
      if (estado.cerrado) return

      const chat = evento?.id

      if (!permitido(estado, chat)) return

      if (evento.action === 'demote') {
        await detectarDegradacion(
          conn,
          estado,
          evento
        )
      }

      if (
        evento.action === 'add' ||
        evento.action === 'remove' ||
        evento.action === 'promote' ||
        evento.action === 'demote'
      ) {
        await revisarGrupo(
          conn,
          estado,
          chat
        )
      }

    } catch {}
  }

  // ==========================================================
  // 🆕 NUEVOS GRUPOS
  // ==========================================================

  const gruposUpdate = async eventos => {
    try {
      if (estado.cerrado) return

      if (!Array.isArray(eventos)) return

      for (const evento of eventos) {
        if (!evento?.id) continue

        await revisarGrupo(
          conn,
          estado,
          evento.id
        )
      }

    } catch {}
  }

  // ==========================================================
  // 🔌 LIMPIEZA AL DESCONECTARSE
  // ==========================================================

  const connectionUpdate = evento => {
    if (evento?.connection !== 'close') {
      return
    }

    estado.cerrado = true

    clearInterval(estado.intervalo)

    for (const registro of estado.pendientes.values()) {
      clearTimeout(registro.timer)
    }

    estado.pendientes.clear()
    estado.permisos.clear()
    estado.revisando.clear()
    estado.saliendo.clear()
    estado.degradados.clear()
    estado.advertidos.clear()
    estado.despedidas.clear()

    try {
      conn.ev.off(
        'group-participants.update',
        participantesUpdate
      )

      conn.ev.off(
        'groups.upsert',
        gruposUpdate
      )

      conn.ev.off(
        'connection.update',
        connectionUpdate
      )

    } catch {}

    mem.conexiones.delete(conn)
  }

  // ==========================================================
  // 📡 REGISTRAR EVENTOS
  // ==========================================================

  conn.ev.on(
    'group-participants.update',
    participantesUpdate
  )

  conn.ev.on(
    'groups.upsert',
    gruposUpdate
  )

  conn.ev.on(
    'connection.update',
    connectionUpdate
  )

  // Revisión automática cada 30 segundos.

  estado.intervalo = setInterval(() => {
    revisarTodos(
      conn,
      estado
    )
  }, CONFIG.revision)

  estado.intervalo.unref?.()

  // Primera revisión automática.

  revisarTodos(
    conn,
    estado
  )
}

// ============================================================
// 🤖 ACTIVACIÓN AUTOMÁTICA
// ============================================================

const handler = async () => {}

handler.all = async function () {
  const conn = this

  if (!CONFIG.activo || !conn?.user) return

  iniciar(conn)
}

export default handler
