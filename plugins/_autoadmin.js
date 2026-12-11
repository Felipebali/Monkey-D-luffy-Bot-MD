// 📂 plugins/_auto-leave.js
// 🤖 WHATSAPP-BOT — AUTO LEAVE V1.1
// 🛡️ ADMIN PROTECTION EDITION
// Node.js 24 — PN/LID

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  activo: true,

  espera: 60 * 1000,

  revision: 30 * 1000,

  avisos: true,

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

  cancelado: `╭━━━〔 ✅ *PERMISOS* 〕━━━╮

👑 *PERMISOS RESTABLECIDOS*

Gracias por otorgarme administrador.

🛡️ Salida automática cancelada.

🤖 Continuaré protegiendo el grupo.

╰━━━━━━━━━━━━━━━━━━━━╯`,

  salida: `╭━━━〔 🚪 *DESPEDIDA* 〕━━━╮

⚠️ *SALIDA AUTOMÁTICA*

No recibí permisos de administrador dentro del tiempo establecido.

👋 ¡Hasta pronto!

╰━━━━━━━━━━━━━━━━━━━━╯`
}

// ============================================================
// 💾 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
  'whatsapp-bot.auto-leave.v11'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    pendientes: new Map(),
    revisando: new Set(),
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

// ============================================================
// 🔍 RESOLVER PN/LID
// ============================================================

async function resolver(conn, refs) {
  const encontrados = [...refs]

  const mapping = conn.signalRepository?.lidMapping

  if (!mapping) return encontrados

  for (const jid of refs) {
    let timer

    try {
      const esLid = jid.endsWith('@lid')

      const domain = esLid
        ? 's.whatsapp.net'
        : 'lid'

      const metodo = esLid
        ? mapping.getPNForLID
        : mapping.getLIDForPN

      if (typeof metodo !== 'function') {
        continue
      }

      const resultado = await Promise.race([
        Promise.resolve(
          metodo.call(mapping, jid)
        ),

        new Promise(resolve => {
          timer = setTimeout(
            () => resolve(null),
            1500
          )
        })
      ])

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

    } catch {
      // Funcionamiento silencioso.
    } finally {
      clearTimeout(timer)
    }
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
    const metadata = datos ||
      await conn.groupMetadata(chat)

    if (
      !metadata ||
      !Array.isArray(metadata.participants)
    ) {
      return null
    }

    const bot = await obtenerBot(conn)

    if (!identidadValida(bot)) return null

    const encontrados = metadata.participants.filter(
      participante => {
        const refs = participanteRefs(participante)

        if (!identidadValida(refs)) return false

        const combinados = identidades(bot, refs)

        if (!identidadValida(combinados)) {
          return false
        }

        return refs.some(
          jid => bot.includes(jid)
        )
      }
    )

    // No salir si la identidad del bot es incierta.

    if (encontrados.length !== 1) {
      return null
    }

    const participante = encontrados[0]

    const esAdmin =
      participante.admin === 'admin' ||
      participante.admin === 'superadmin' ||
      participante.admin === true ||
      participante.isAdmin === true ||
      participante.isSuperAdmin === true

    if (esAdmin) return true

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
// 💬 ENVIAR AVISOS EXCLUSIVAMENTE AL GRUPO
// ============================================================

async function avisar(conn, chat, texto) {
  if (!CONFIG.avisos) return

  if (!chat?.endsWith('@g.us')) return

  let timer

  try {
    await Promise.race([
      conn.sendMessage(chat, {
        text: texto
      }),

      new Promise(resolve => {
        timer = setTimeout(resolve, 5000)
      })
    ])

  } catch {
    // Si el grupo está cerrado y el bot no
    // puede escribir, continuar normalmente.

  } finally {
    clearTimeout(timer)
  }
}

// ============================================================
// 🔑 IDENTIFICADOR DE BOT Y GRUPO
// ============================================================

function obtenerKey(conn, chat) {
  const bot = normalizar(
    conn.user?.id || conn.user?.jid
  )

  if (!bot) return ''

  return bot + ':' + chat
}

// ============================================================
// ❌ CANCELAR SALIDA
// ============================================================

async function cancelar(conn, chat, key, aviso = false) {
  const pendiente = mem.pendientes.get(key)

  if (!pendiente) return

  clearTimeout(pendiente.timer)

  mem.pendientes.delete(key)

  if (aviso && CONFIG.activo) {
    await avisar(
      conn,
      chat,
      MENSAJES.cancelado
    )
  }
}

// ============================================================
// 🚪 ABANDONAR GRUPO AUTOMÁTICAMENTE
// ============================================================

async function abandonar(conn, chat, key, registro) {
  try {
    if (mem.pendientes.get(key) !== registro) {
      return
    }

    if (!CONFIG.activo) return

    if (CONFIG.excepciones.includes(chat)) {
      return
    }

    if (!conn.user) return

    // Verificar permisos después de los 60 segundos.

    const admin = await estadoAdmin(conn, chat)

    if (mem.pendientes.get(key) !== registro) {
      return
    }

    // Si recibió administrador, cancelar salida.

    if (admin === true) {
      await cancelar(
        conn,
        chat,
        key,
        true
      )

      return
    }

    // Si no podemos confirmar sus permisos,
    // no abandonar el grupo.

    if (admin !== false) return

    // Aviso de despedida.

    await avisar(
      conn,
      chat,
      MENSAJES.salida
    )

    // Última comprobación de seguridad.

    if (mem.pendientes.get(key) !== registro) {
      return
    }

    if (!CONFIG.activo) return

    if (CONFIG.excepciones.includes(chat)) {
      return
    }

    const confirmacion = await estadoAdmin(
      conn,
      chat
    )

    if (mem.pendientes.get(key) !== registro) {
      return
    }

    if (confirmacion === true) {
      await cancelar(
        conn,
        chat,
        key,
        true
      )

      return
    }

    if (confirmacion !== false) return

    // Abandonar el grupo.

    await conn.groupLeave(chat)

  } catch {
    // Sin mensajes privados ni errores en consola.

  } finally {
    if (mem.pendientes.get(key) === registro) {
      mem.pendientes.delete(key)
    }
  }
}

// ============================================================
// ⏳ PROGRAMAR SALIDA AUTOMÁTICA
// ============================================================

async function programar(conn, chat, key) {
  // Evitar avisos y temporizadores duplicados.

  if (mem.pendientes.has(key)) return

  const registro = {
    inicio: Date.now(),
    timer: null
  }

  mem.pendientes.set(key, registro)

  registro.timer = setTimeout(() => {
    abandonar(
      conn,
      chat,
      key,
      registro
    )
  }, CONFIG.espera)

  registro.timer.unref?.()

  // Enviar una sola advertencia por proceso.

  await avisar(
    conn,
    chat,
    MENSAJES.advertencia
  )
}

// ============================================================
// 🔎 REVISAR GRUPO
// ============================================================

async function revisarGrupo(conn, chat, datos = null) {
  if (!CONFIG.activo || !conn?.user) return

  if (
    typeof chat !== 'string' ||
    !chat.endsWith('@g.us')
  ) {
    return
  }

  const key = obtenerKey(conn, chat)

  if (!key) return

  if (CONFIG.excepciones.includes(chat)) {
    await cancelar(
      conn,
      chat,
      key
    )

    return
  }

  if (mem.revisando.has(key)) return

  mem.revisando.add(key)

  try {
    const admin = await estadoAdmin(
      conn,
      chat,
      datos
    )

    // 👑 Tiene administrador.

    if (admin === true) {
      await cancelar(
        conn,
        chat,
        key,
        true
      )

      return
    }

    // ⚠️ No tiene administrador.

    if (admin === false) {
      await programar(
        conn,
        chat,
        key
      )

      return
    }

    // Permisos desconocidos: no iniciar salida.

  } catch {
    // Funcionamiento silencioso.

  } finally {
    mem.revisando.delete(key)
  }
}

// ============================================================
// 🌍 REVISAR TODOS LOS GRUPOS
// ============================================================

async function revisarTodos(conn, estado) {
  if (!CONFIG.activo || !conn?.user) return

  if (estado.ocupado || estado.cerrado) return

  estado.ocupado = true

  try {
    if (
      typeof conn.groupFetchAllParticipating !==
      'function'
    ) {
      return
    }

    const grupos =
      await conn.groupFetchAllParticipating()

    if (!grupos || typeof grupos !== 'object') {
      return
    }

    for (const [chat, datos] of Object.entries(grupos)) {
      if (estado.cerrado) break

      if (!chat.endsWith('@g.us')) continue

      await revisarGrupo(
        conn,
        chat,
        datos
      )

      // Evitar solicitudes excesivas.

      await new Promise(resolve => {
        setTimeout(resolve, 500)
      })
    }

  } catch {
    // Sin registros innecesarios.

  } finally {
    estado.ocupado = false
  }
}

// ============================================================
// 📡 DETECTAR CAMBIOS DE ADMINISTRADOR
// ============================================================

function iniciar(conn) {
  if (!CONFIG.activo) return

  if (!conn?.ev || !conn?.user) return

  if (mem.conexiones.has(conn)) return

  const estado = {
    ocupado: false,
    cerrado: false,
    intervalo: null
  }

  mem.conexiones.set(conn, estado)

  const bot = normalizar(
    conn.user?.id || conn.user?.jid
  )

  // Detectar cambios de participantes y permisos.

  const participantesUpdate = async evento => {
    if (estado.cerrado) return

    if (!evento?.id) return

    if (
      evento.action === 'add' ||
      evento.action === 'remove' ||
      evento.action === 'promote' ||
      evento.action === 'demote'
    ) {
      await revisarGrupo(
        conn,
        evento.id
      )
    }
  }

  // Detectar nuevos grupos.

  const gruposUpdate = async eventos => {
    if (estado.cerrado) return

    if (!Array.isArray(eventos)) return

    for (const evento of eventos) {
      if (evento?.id) {
        await revisarGrupo(
          conn,
          evento.id
        )
      }
    }
  }

  // Limpiar temporizadores al desconectarse.

  const connectionUpdate = evento => {
    if (evento?.connection !== 'close') {
      return
    }

    estado.cerrado = true

    clearInterval(estado.intervalo)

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

    if (bot) {
      for (const key of mem.pendientes.keys()) {
        if (key.startsWith(bot + ':')) {
          const registro = mem.pendientes.get(key)

          if (registro) {
            clearTimeout(registro.timer)
          }

          mem.pendientes.delete(key)
        }
      }
    }

    mem.conexiones.delete(conn)
  }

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

  // Revisión automática periódica.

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
