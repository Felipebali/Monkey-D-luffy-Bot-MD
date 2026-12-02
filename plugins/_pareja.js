// 📂 plugins/parejas.js
// 💞 PAREJAS ULTRA V2
// 🛡️ Romantic Protection Edition
// WHATSAPP-BOT ❤️

import fs from 'fs'
import path from 'path'
import { randomInt } from 'crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  diasMatrimonio: 3,
  intervaloAviso: 15000,
  alertasRomanticas: true,
  frasesAleatorias: true,
  debug: false
}

const TRES_DIAS = CONFIG.diasMatrimonio * 86400000

const dir = './database'
const file = path.join(dir, 'parejas.json')

if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true })
}

if (!fs.existsSync(file)) {
  fs.writeFileSync(file, JSON.stringify({}, null, 2))
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

const loadDB = () => {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Base de datos de parejas inválida')
  }

  return data
}

const saveDB = data => {
  const temporal = file + '.tmp'

  fs.writeFileSync(
    temporal,
    JSON.stringify(data, null, 2)
  )

  fs.renameSync(temporal, file)
}

const nuevoUsuario = () => ({
  pareja: null,
  estado: 'soltero',
  propuesta: null,
  propuestaFecha: null,
  propuestaMatrimonio: null,
  propuestaMatrimonioFecha: null,
  relacionFecha: null,
  matrimonioFecha: null,
  grupoRelacion: null,
  avisoCasarseEnviado: false,
  amor: 0
})

// ============================================================
// 🔧 IDENTIFICACIÓN PN Y LID
// ============================================================

const normalizarJid = jid =>
  String(jid || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+@/, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

const jidValido = jid =>
  /^\d+@(s\.whatsapp\.net|lid)$/.test(
    normalizarJid(jid)
  )

const mismoJid = (a, b) => {
  if (!a || !b) return false

  return normalizarJid(a) === normalizarJid(b)
}

const tag = id =>
  '@' + normalizarJid(id).split('@')[0]

const buscarUsuario = (db, jid) => {
  if (!jid) return null

  if (Object.hasOwn(db, jid)) return jid

  return Object.keys(db).find(
    id => mismoJid(id, jid)
  ) || null
}

const conTimeout = async (promesa, ms = 1500) => {
  let timer

  try {
    return await Promise.race([
      promesa,
      new Promise(resolve => {
        timer = setTimeout(() => resolve(null), ms)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function obtenerIdentidades(conn, jid) {
  const id = normalizarJid(jid)
  const ids = new Set()

  if (!jidValido(id)) return []

  ids.add(id)

  try {
    const mapping =
      conn.signalRepository &&
      conn.signalRepository.lidMapping

    if (!mapping) return [...ids]

    if (
      id.endsWith('@lid') &&
      typeof mapping.getPNForLID === 'function'
    ) {
      let pn = await conTimeout(
        Promise.resolve(mapping.getPNForLID(id))
      )

      if (pn) {
        pn = String(pn)

        if (!pn.includes('@')) {
          pn += '@s.whatsapp.net'
        }

        if (jidValido(pn)) {
          ids.add(normalizarJid(pn))
        }
      }
    }

    if (
      id.endsWith('@s.whatsapp.net') &&
      typeof mapping.getLIDForPN === 'function'
    ) {
      let lid = await conTimeout(
        Promise.resolve(mapping.getLIDForPN(id))
      )

      if (lid) {
        lid = String(lid)

        if (!lid.includes('@')) {
          lid += '@lid'
        }

        if (jidValido(lid)) {
          ids.add(normalizarJid(lid))
        }
      }
    }
  } catch (error) {
    if (CONFIG.debug) {
      console.log('[PAREJAS] Error de identidad:', error.message)
    }
  }

  return [...ids]
}

const getOwnersJid = () => {
  return (global.owner || [])
    .map(owner => {
      if (Array.isArray(owner)) owner = owner[0]

      if (typeof owner !== 'string') return null

      if (jidValido(owner)) {
        return normalizarJid(owner)
      }

      const numero = owner.replace(/\D/g, '')

      return numero
        ? `${numero}@s.whatsapp.net`
        : null
    })
    .filter(Boolean)
}

// ============================================================
// 🎨 UTILIDADES GENERALES
// ============================================================

const elegir = lista => lista[randomInt(lista.length)]

const tiempo = ms => {
  ms = Math.max(0, Number(ms) || 0)

  const dias = Math.floor(ms / 86400000)
  const horas = Math.floor((ms % 86400000) / 3600000)
  const minutos = Math.floor((ms % 3600000) / 60000)

  return `${dias} día(s), ${horas} hora(s) y ${minutos} minuto(s)`
}

const box = (titulo, texto) => `
╭━━━〔 ${titulo} 〕━━━⬣

${texto}

╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`

const estaCasado = usuario =>
  Boolean(
    usuario &&
    (
      usuario.matrimonioFecha ||
      usuario.estado === 'casados'
    )
  )

const limpiarPropuestas = usuario => {
  usuario.propuesta = null
  usuario.propuestaFecha = null
  usuario.propuestaMatrimonio = null
  usuario.propuestaMatrimonioFecha = null
}

// ============================================================
// 💕 ACCIONES ROMÁNTICAS
// ============================================================

const ACCIONES = {
  pareja: {
    emoji: '💌',
    intento: 'proponerle noviazgo a'
  },

  amor: {
    emoji: '❤️',
    intento: 'declararle su amor a',
    detalle: 'Declaración de amor 💌',
    puntos: 10
  },

  besar: {
    emoji: '😘',
    intento: 'besar a',
    detalle: 'Beso lleno de amor 😘',
    puntos: 5
  },

  abrazar: {
    emoji: '🫂',
    intento: 'abrazar a',
    detalle: 'Abrazo lleno de cariño 🫂',
    puntos: 3
  },

  flores: {
    emoji: '💐',
    intento: 'regalarle flores a',
    detalle: 'Hermoso ramo de flores 💐',
    puntos: 15
  },

  regalo: {
    emoji: '🎁',
    intento: 'darle un regalo a',
    detalle: 'Regalo especial 🎁',
    puntos: 20
  },

  cita: {
    emoji: '🌹',
    intento: 'invitar a una cita a',
    detalle: 'Cita romántica 🌹',
    puntos: 25
  }
}

// ============================================================
// 🚨 TÍTULOS DE ALERTAS PARA NOVIOS
// ============================================================

const TITULOS_NOVIOS = [
  '🚨 ¡CUPIDO INFILTRADO!',
  '👀 ¡ACÁ ESTÁ PASANDO ALGO!',
  '🚔 ¡POLICÍA DEL AMOR!',
  '🚩 ¡ALERTA ROMÁNTICA!',
  '😳 ¡TE DESCUBRIERON!',
  '🍿 ¡SE ARMÓ LA NOVELA!',
  '🕵️ ¡CUPIDO DETECTÓ ALGO!',
  '📢 ¡ATENCIÓN, PAREJITA!',
  '😂 ¡CUPIDO NO PERDONA!',
  '🚨 ¡OPERACIÓN CORAZÓN!',
  '📡 ¡RADAR ROMÁNTICO ACTIVADO!',
  '☕ ¡LLEGÓ EL CHISME!',
  '🔐 ¡CORAZÓN PROTEGIDO!',
  '💘 ¡CUPIDO INTERCEPTÓ EL INTENTO!',
  '🎬 ¡NUEVO CAPÍTULO DE LA NOVELA!'
]

// ============================================================
// 💍 TÍTULOS DE ALERTAS PARA CASADOS
// ============================================================

const TITULOS_CASADOS = [
  '💍 ¡MATRIMONIO PROTEGIDO!',
  '🚨 ¡ALERTA MATRIMONIAL!',
  '👀 ¡ATENCIÓN, MATRIMONIO!',
  '🚔 ¡POLICÍA DEL MATRIMONIO!',
  '💒 ¡OPERACIÓN ANILLO!',
  '🔐 ¡ANILLO BAJO PROTECCIÓN!',
  '🍿 ¡NOVELA MATRIMONIAL!',
  '🕵️ ¡CUPIDO PROTEGE EL MATRIMONIO!',
  '📢 ¡ALERTA PARA LOS CASADOS!',
  '💍 ¡EL ANILLO SIGUE PUESTO!',
  '🛡️ ¡ESCUDO MATRIMONIAL ACTIVADO!',
  '🚨 ¡INTENTO ROMÁNTICO BLOQUEADO!',
  '💒 ¡MATRIMONIO BAJO VIGILANCIA!',
  '😂 ¡CUPIDO REVISÓ EL REGISTRO!',
  '📡 ¡RADAR MATRIMONIAL ACTIVADO!'
]

// ============================================================
// 😂 FRASES ALEATORIAS
// ============================================================

const FRASES_ALERTA = [
  'Cupido lo vio todo. 👀',
  'Acá no se nos escapa nada. 😂',
  'El FBI del amor está trabajando. 🕵️',
  'La novela de hoy acaba de comenzar. 🍿',
  'Cupido tiene las cámaras prendidas. 📸',
  'Intento romántico interceptado. 🚔',
  'El radar del amor nunca descansa. 📡',
  'Cupido llegó justo a tiempo. 🏹',
  'El corazón tiene sistema de seguridad. 🔐',
  'Se activó la alarma del amor. 🚨',
  'El chisme llegó automáticamente. ☕',
  'Cupido informa, ustedes deciden. 😂',
  'El departamento del amor sigue vigilando.',
  'Cupido no se toma vacaciones. 🤣',
  'El sistema romántico funciona las 24 horas.',
  'Alguien que prepare los pochoclos. 🍿',
  'Cupido tiene acceso al registro de parejas.',
  'El intento quedó bloqueado por el sistema.',
  'La próxima vez revisá el estado civil. 😂',
  'Hasta el WiFi se enteró. 📡',
  'El corazón tiene contraseña. 🔒',
  'Cupido estaba tomando mate y vio todo. 🧉',
  'El sistema no reconoce ese permiso. 😂',
  'Error 403: corazón ocupado. 🚫',
  'Acceso romántico denegado. 🔐',
  'Cupido activó el modo seguridad.',
  'Este corazón tiene propietario en el juego.',
  'El registro romántico está actualizado.',
  'La seguridad del amor no descansa.',
  'Tranquilos, solamente fue un comando. 🤭'
]

const FRASES_CASADOS = [
  'El anillo tiene protección incluida. 💍',
  'Cupido revisó el certificado matrimonial.',
  'El matrimonio sigue intacto. 💒',
  'Error 403: matrimonio registrado.',
  'El anillo activó su sistema de seguridad.',
  'Cupido protege los votos matrimoniales.',
  'El registro civil del bot no duerme.',
  'Ese corazón ya tiene matrimonio registrado.',
  'El anillo tiene alarma incorporada. 😂',
  'La seguridad matrimonial llegó a tiempo.',
  'Cupido no permite ese movimiento.',
  'El matrimonio tiene antivirus romántico.',
  'La luna de miel sigue protegida. 🌙',
  'El radar detectó un anillo. 💍',
  'Tranquilos, el matrimonio virtual sigue igual.'
]

const FRASES_AMOR = [
  '¡Sigan creando recuerdos bonitos! 🌷',
  'Que nunca les falten motivos para sonreír.',
  'Cupido está orgulloso de ustedes. 💘',
  'Un detalle pequeño puede alegrar el día.',
  'El amor se construye con pequeños detalles.',
  'Otra página bonita de su historia. 📖',
  '¡Qué linda parejita! 🥹',
  'El cariño siempre suma. ❤️',
  'Que sigan compartiendo momentos especiales.',
  'Cupido les manda sus mejores deseos. 🏹',
  'Los pequeños detalles hacen grandes historias.',
  'El amor también se demuestra con acciones.',
  'Una sonrisa vale más que mil palabras.',
  '¡Otro recuerdo para guardar! 💞',
  'Que nunca falten las risas entre ustedes.'
]

// ============================================================
// 🔔 AVISO AUTOMÁTICO DE MATRIMONIO
// ============================================================

const NOTIFIER_KEY = Symbol.for(
  'whatsapp-bot.parejas.notifier.v2'
)

if (!globalThis[NOTIFIER_KEY]) {
  globalThis[NOTIFIER_KEY] = {
    conn: null,
    timer: null,
    revisando: false
  }
}

const notifier = globalThis[NOTIFIER_KEY]

function registerMarriageNotifier(conn) {
  if (!conn) return

  notifier.conn = conn

  if (notifier.timer) return

  const revisarAvisos = async () => {
    if (notifier.revisando) return

    const conexion = notifier.conn

    if (!conexion || !conexion.ws) return
    if (conexion.ws.isOpen !== true) return

    notifier.revisando = true

    try {
      const db = loadDB()
      const ahora = Date.now()
      const procesadas = new Set()

      for (const id of Object.keys(db)) {
        const usuario = db[id]

        if (!usuario || !usuario.pareja) continue
        if (!usuario.relacionFecha) continue
        if (estaCasado(usuario)) continue

        const idPareja = buscarUsuario(
          db,
          usuario.pareja
        )

        if (!idPareja || mismoJid(id, idPareja)) {
          continue
        }

        const pareja = db[idPareja]

        if (!pareja || !pareja.pareja) continue
        if (estaCasado(pareja)) continue

        const reciproca = buscarUsuario(
          db,
          pareja.pareja
        )

        if (!reciproca || !mismoJid(reciproca, id)) {
          continue
        }

        const llave = [id, idPareja]
          .map(normalizarJid)
          .sort()
          .join('|')

        if (procesadas.has(llave)) continue

        procesadas.add(llave)

        const fecha = Number(usuario.relacionFecha)

        if (!Number.isFinite(fecha) || fecha <= 0) {
          continue
        }

        if (ahora - fecha < TRES_DIAS) continue

        if (
          usuario.avisoCasarseEnviado &&
          usuario.avisoCasarseEnviadoEn
        ) continue

        if (
          pareja.avisoCasarseEnviado &&
          pareja.avisoCasarseEnviadoEn
        ) continue

        const grupo =
          usuario.grupoRelacion ||
          pareja.grupoRelacion

        if (
          typeof grupo !== 'string' ||
          !grupo.endsWith('@g.us')
        ) continue

        try {
          // Verificar nuevamente antes de enviar.
          const actual = loadDB()

          const a = actual[id]
          const b = actual[idPareja]

          if (!a || !b) continue
          if (!mismoJid(a.pareja, idPareja)) continue
          if (!mismoJid(b.pareja, id)) continue
          if (estaCasado(a) || estaCasado(b)) continue

          if (Number(a.relacionFecha) !== fecha) {
            continue
          }

          if (
            a.avisoCasarseEnviado &&
            a.avisoCasarseEnviadoEn
          ) continue

          if (
            b.avisoCasarseEnviado &&
            b.avisoCasarseEnviadoEn
          ) continue

          await conexion.sendMessage(grupo, {
            text: box(
              '💍 ¡YA PUEDEN CASARSE!',
              `💞 ${tag(id)} ❤️ ${tag(idPareja)}

🎉 ¡Ya cumplieron ${CONFIG.diasMatrimonio} días de noviazgo!

💐 Ahora pueden dar el siguiente paso.

💍 *.casarse* — Proponer matrimonio
❤️ *.si* — Aceptar
🥺 *.no* — Rechazar

¡Que decidan los dos corazones!`
            ),
            mentions: [id, idPareja]
          })

          const actualizada = loadDB()

          const nuevoA = actualizada[id]
          const nuevoB = actualizada[idPareja]

          if (
            nuevoA &&
            nuevoB &&
            mismoJid(nuevoA.pareja, idPareja) &&
            mismoJid(nuevoB.pareja, id) &&
            Number(nuevoA.relacionFecha) === fecha &&
            !estaCasado(nuevoA) &&
            !estaCasado(nuevoB)
          ) {
            const fechaAviso = Date.now()

            nuevoA.avisoCasarseEnviado = true
            nuevoB.avisoCasarseEnviado = true

            nuevoA.avisoCasarseEnviadoEn = fechaAviso
            nuevoB.avisoCasarseEnviadoEn = fechaAviso

            saveDB(actualizada)
          }
        } catch (error) {
          if (CONFIG.debug) {
            console.log(
              '[PAREJAS] Aviso pendiente:',
              error.message
            )
          }
        }
      }
    } catch (error) {
      console.error(
        '[PAREJAS] Error revisando avisos:',
        error.message
      )
    } finally {
      notifier.revisando = false
    }
  }

  notifier.timer = setInterval(
    revisarAvisos,
    CONFIG.intervaloAviso
  )

  if (typeof notifier.timer.unref === 'function') {
    notifier.timer.unref()
  }

  void revisarAvisos()
}

// ============================================================
// 💞 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  { conn, command, isOwner, isROwner }
) => {
  if (
    !m.chat ||
    !m.chat.endsWith('@g.us')
  ) return

  registerMarriageNotifier(conn)

  command = String(command || '').toLowerCase()

  const senderRaw = normalizarJid(m.sender)

  if (!jidValido(senderRaw)) return

  const targetRaw =
    m.mentionedJid && m.mentionedJid.length
      ? normalizarJid(m.mentionedJid[0])
      : m.quoted && m.quoted.sender
        ? normalizarJid(m.quoted.sender)
        : null

  const [identidadesSender, identidadesTarget] =
    await Promise.all([
      obtenerIdentidades(conn, senderRaw),
      obtenerIdentidades(conn, targetRaw)
    ])

  if (
    m.key &&
    jidValido(m.key.participantAlt)
  ) {
    identidadesSender.push(
      normalizarJid(m.key.participantAlt)
    )
  }

  let db

  try {
    db = loadDB()
  } catch (error) {
    console.error('[PAREJAS]', error.message)

    return m.reply(
      '⚠️ No se pudo leer la base de datos de parejas.'
    )
  }

  const ahora = Date.now()

  const resolverIdentidades = (ids, fallback) => {
    for (const id of ids) {
      const encontrado = buscarUsuario(db, id)

      if (encontrado) return encontrado
    }

    return fallback
  }

  const sender = resolverIdentidades(
    identidadesSender,
    senderRaw
  )

  const target = resolverIdentidades(
    identidadesTarget,
    targetRaw
  )

  const owners = getOwnersJid()

  const esOwner = Boolean(
    isOwner ||
    isROwner ||
    identidadesSender.some(
      id => owners.some(owner => mismoJid(owner, id))
    )
  )

  const sameUser = (a, b) => {
    if (!a || !b) return false

    if (mismoJid(a, b)) return true

    const grupos = [
      identidadesSender,
      identidadesTarget
    ]

    return grupos.some(ids =>
      ids.some(id => mismoJid(id, a)) &&
      ids.some(id => mismoJid(id, b))
    )
  }

  const findUserId = jid => {
    if (!jid) return null

    if (sameUser(jid, sender)) return sender

    if (target && sameUser(jid, target)) {
      return target
    }

    return buscarUsuario(db, jid) ||
      normalizarJid(jid)
  }

  const getUser = id => {
    if (!db[id]) {
      db[id] = nuevoUsuario()
    }

    const usuario = db[id]

    if (usuario.grupoRelacion === undefined) {
      usuario.grupoRelacion = null
    }

    if (usuario.avisoCasarseEnviado === undefined) {
      usuario.avisoCasarseEnviado = false
    }

    if (usuario.amor === undefined) {
      usuario.amor = 0
    }

    return usuario
  }

  const responder = (titulo, texto, ids = []) => {
    const mentions = [...new Set(
      ids
        .filter(jidValido)
        .map(normalizarJid)
    )]

    return conn.reply(
      m.chat,
      box(titulo, texto),
      m,
      { mentions }
    )
  }

  // ==========================================================
  // 💑 OBTENER RELACIÓN ACTIVA
  // ==========================================================

  const obtenerRelacion = id => {
    const usuarioId = findUserId(id)
    const usuario = db[usuarioId]

    if (!usuario || !usuario.pareja) {
      return null
    }

    const parejaId = findUserId(usuario.pareja)

    if (!parejaId || sameUser(usuarioId, parejaId)) {
      return null
    }

    const pareja = db[parejaId]

    if (
      !pareja ||
      !pareja.pareja ||
      !sameUser(pareja.pareja, usuarioId)
    ) {
      return null
    }

    const casados =
      estaCasado(usuario) ||
      estaCasado(pareja)

    return {
      usuarioId,
      parejaId,
      usuario,
      pareja,
      casados,
      estado: casados
        ? '💍 Matrimonio'
        : '💑 Noviazgo'
    }
  }

  // ==========================================================
  // 📍 REGISTRAR GRUPO DE RELACIONES ANTIGUAS
  // ==========================================================

  const relacionActual = obtenerRelacion(sender)

  if (
    relacionActual &&
    !relacionActual.usuario.grupoRelacion
  ) {
    relacionActual.usuario.grupoRelacion = m.chat
    relacionActual.pareja.grupoRelacion = m.chat

    saveDB(db)
  }

  // ==========================================================
  // 🚨 SISTEMA DE PROTECCIÓN ROMÁNTICA
  // ==========================================================

  const verificarAlerta = async () => {
    if (!CONFIG.alertasRomanticas) return false

    const accion = ACCIONES[command]

    if (!accion || !target) return false
    if (sameUser(sender, target)) return false

    const relacionSender = obtenerRelacion(sender)
    const relacionTarget = obtenerRelacion(target)

    const senderOcupado = Boolean(
      relacionSender &&
      !sameUser(relacionSender.parejaId, target)
    )

    const targetOcupado = Boolean(
      relacionTarget &&
      !sameUser(relacionTarget.parejaId, sender)
    )

    if (!senderOcupado && !targetOcupado) {
      return false
    }

    const hayMatrimonio = Boolean(
      (senderOcupado && relacionSender.casados) ||
      (targetOcupado && relacionTarget.casados)
    )

    const titulos = hayMatrimonio
      ? TITULOS_CASADOS
      : TITULOS_NOVIOS

    const titulo = elegir(titulos)

    const menciones = [sender, target]
    const avisos = []

    // Avisar a la pareja de la persona objetivo.

    if (targetOcupado) {
      const parejaObjetivo = relacionTarget.parejaId

      menciones.push(parejaObjetivo)

      const vinculo = relacionTarget.casados
        ? 'la persona con quien estás casado/a'
        : 'tu pareja'

      avisos.push(
        `👀 *¡ATENCIÓN, ${tag(parejaObjetivo)}!*

${accion.emoji} ${tag(sender)} intentó ${accion.intento} ${tag(target)}, ${vinculo} en el bot.

${relacionTarget.estado}: ${tag(target)} ❤️ ${tag(parejaObjetivo)}`
      )
    }

    // Avisar a la pareja de quien ejecutó el comando.

    if (senderOcupado) {
      const parejaSender = relacionSender.parejaId

      menciones.push(parejaSender)

      const vinculo = relacionSender.casados
        ? 'La persona con quien estás casado/a'
        : 'Tu pareja'

      avisos.push(
        `👀 *¡ATENCIÓN, ${tag(parejaSender)}!*

${accion.emoji} ${vinculo}, ${tag(sender)}, intentó ${accion.intento} ${tag(target)}.

${relacionSender.estado}: ${tag(sender)} ❤️ ${tag(parejaSender)}`
      )
    }

    avisos.push(
      `📋 Comando utilizado: *.${command}*`
    )

    avisos.push(
      '🛡️ *ACCIÓN ROMÁNTICA BLOQUEADA*'
    )

    avisos.push(
      hayMatrimonio
        ? '💍 El matrimonio registrado sigue intacto.'
        : '💞 Las relaciones registradas siguen intactas.'
    )

    avisos.push(
      '🎮 Este aviso corresponde únicamente a una acción del juego.'
    )

    if (CONFIG.frasesAleatorias) {
      const frases = hayMatrimonio
        ? [...FRASES_ALERTA, ...FRASES_CASADOS]
        : FRASES_ALERTA

      avisos.push(`_${elegir(frases)}_`)
    }

    await responder(
      titulo,
      avisos.join('\n\n'),
      menciones
    )

    return true
  }

  // ==========================================================
  // 🔍 VERIFICACIÓN ANTES DE CUALQUIER ACCIÓN
  // ==========================================================

  if (
    ACCIONES[command] &&
    target &&
    jidValido(target)
  ) {
    const bloqueado = await verificarAlerta()

    if (bloqueado) return
  }

  // ==========================================================
  // 💌 PROPONER NOVIAZGO
  // ==========================================================

  if (command === 'pareja') {
    if (!target || !jidValido(target)) {
      return m.reply(
        '💌 Menciona a una persona o responde a uno de sus mensajes para proponerle noviazgo.'
      )
    }

    if (sameUser(sender, target)) {
      return m.reply(
        '😂 El amor propio es importante, pero necesitas otra persona.'
      )
    }

    const user = getUser(sender)
    const tu = getUser(target)

    if (user.pareja) {
      return responder(
        '💞 TU CORAZÓN YA TIENE DUEÑO',
        `${tag(sender)} ❤️ ${tag(user.pareja)}

Ya tienes una relación registrada.`,
        [sender, user.pareja]
      )
    }

    if (tu.pareja) {
      return responder(
        '💞 CORAZÓN OCUPADO',
        `${tag(target)} ❤️ ${tag(tu.pareja)}

Esa persona ya tiene una relación registrada.`,
        [sender, target, tu.pareja]
      )
    }

    tu.propuesta = sender
    tu.propuestaFecha = ahora

    saveDB(db)

    return responder(
      '💌 UNA PREGUNTA DEL CORAZÓN',
      `💐 Para: ${tag(target)}

${tag(sender)} quiere comenzar una historia de amor contigo. 💗

💕 ¿Le das una oportunidad?

💖 *.aceptar* — Aceptar
🥺 *.rechazar* — Rechazar`,
      [sender, target]
    )
  }

  // ==========================================================
  // 💖 ACEPTAR NOVIAZGO
  // ==========================================================

  if (command === 'aceptar') {
    const user = getUser(sender)

    if (!user.propuesta) {
      return m.reply(
        '💌 No tienes propuestas de noviazgo pendientes.'
      )
    }

    const proposer = findUserId(user.propuesta)

    if (!proposer || sameUser(sender, proposer)) {
      return m.reply('⚠️ Propuesta inválida.')
    }

    const proposerUser = getUser(proposer)

    if (user.pareja || proposerUser.pareja) {
      user.propuesta = null
      user.propuestaFecha = null

      saveDB(db)

      return m.reply(
        '💔 Uno de los dos ya tiene pareja registrada.'
      )
    }

    user.pareja = proposer
    proposerUser.pareja = sender

    user.estado = 'novios'
    proposerUser.estado = 'novios'

    user.relacionFecha = ahora
    proposerUser.relacionFecha = ahora

    user.matrimonioFecha = null
    proposerUser.matrimonioFecha = null

    user.grupoRelacion = m.chat
    proposerUser.grupoRelacion = m.chat

    user.avisoCasarseEnviado = false
    proposerUser.avisoCasarseEnviado = false

    delete user.avisoCasarseEnviadoEn
    delete proposerUser.avisoCasarseEnviadoEn

    user.amor = 0
    proposerUser.amor = 0

    limpiarPropuestas(user)
    limpiarPropuestas(proposerUser)

    saveDB(db)

    return responder(
      '💞 ¡NACIÓ UNA HISTORIA DE AMOR!',
      `💖 ${tag(sender)} ❤️ ${tag(proposer)}

🎉 ¡Oficialmente son novios!

🛡️ Protección romántica activada.

💍 Después de ${CONFIG.diasMatrimonio} días podrán casarse.

¡Que nunca falten los momentos bonitos!`,
      [sender, proposer]
    )
  }

  // ==========================================================
  // 💔 RECHAZAR NOVIAZGO
  // ==========================================================

  if (command === 'rechazar') {
    const user = getUser(sender)

    if (!user.propuesta) {
      return m.reply(
        '💌 No tienes propuestas pendientes.'
      )
    }

    const proposer = findUserId(user.propuesta)

    user.propuesta = null
    user.propuestaFecha = null

    saveDB(db)

    return responder(
      '💌 UNA RESPUESTA DEL CORAZÓN',
      `${tag(sender)} decidió no aceptar la propuesta de ${tag(proposer)}.

A veces los corazones sienten distinto, y está bien. 🤍`,
      [sender, proposer]
    )
  }

  // ==========================================================
  // 💑 CONSULTAR RELACIÓN
  // ==========================================================

  if (command === 'relacion') {
    const relacion = obtenerRelacion(sender)

    if (!relacion) {
      return m.reply(
        '💔 No tienes una pareja registrada.'
      )
    }

    const user = relacion.usuario
    const pareja = relacion.parejaId

    const juntos = user.relacionFecha
      ? tiempo(ahora - Number(user.relacionFecha))
      : 'Desconocido'

    const matrimonio = user.matrimonioFecha
      ? tiempo(ahora - Number(user.matrimonioFecha))
      : 'Desconocido'

    let texto = `💖 ${tag(sender)} ❤️ ${tag(pareja)}

📋 Estado: ${relacion.casados ? '💍 Casados' : '💑 Novios'}

⏳ Tiempo juntos: ${juntos}

❤️ Amor acumulado: ${Number(user.amor || 0)}

🛡️ Protección romántica: ${
      CONFIG.alertasRomanticas
        ? 'Activada'
        : 'Desactivada'
    }`

    if (relacion.casados) {
      texto += `\n\n💍 Tiempo de matrimonio: ${matrimonio}`
    } else if (user.relacionFecha) {
      const restante = TRES_DIAS -
        (ahora - Number(user.relacionFecha))

      texto += restante <= 0 || esOwner
        ? '\n\n💒 ¡Ya pueden casarse!'
        : `\n\n💍 Tiempo para casarse: ${tiempo(restante)}`
    }

    return responder(
      '💖 SU PEQUEÑA HISTORIA',
      texto,
      [sender, pareja]
    )
  }

  // ==========================================================
  // 💍 PROPONER MATRIMONIO
  // ==========================================================

  if (command === 'casarse') {
    const relacion = obtenerRelacion(sender)

    if (!relacion) {
      return m.reply(
        '💔 Primero necesitas una pareja registrada.'
      )
    }

    if (relacion.casados) {
      return m.reply(
        '💍 ¡Ya estás casado/a con tu pareja!'
      )
    }

    const user = relacion.usuario

    if (!user.relacionFecha) {
      return m.reply(
        '⚠️ No se encuentra la fecha del noviazgo.'
      )
    }

    const tiempoRelacion =
      ahora - Number(user.relacionFecha)

    if (!esOwner && tiempoRelacion < TRES_DIAS) {
      return responder(
        '⏳ TODAVÍA FALTA UN POQUITO',
        `💑 Tiempo juntos: ${tiempo(tiempoRelacion)}

💍 Deben cumplir ${CONFIG.diasMatrimonio} días de noviazgo.

⏳ Tiempo restante: ${tiempo(
          TRES_DIAS - tiempoRelacion
        )}`,
        [sender, relacion.parejaId]
      )
    }

    const idPareja = relacion.parejaId
    const pareja = relacion.pareja

    pareja.propuestaMatrimonio = sender
    pareja.propuestaMatrimonioFecha = ahora

    saveDB(db)

    return responder(
      '💒 ¿QUIERES CASARTE CONMIGO?',
      `💐 Para: ${tag(idPareja)}

💍 ${tag(sender)} quiere dar el siguiente paso contigo.

❤️ ¿Aceptas casarte?

💍 *.si* — Aceptar
🥺 *.no* — Rechazar`,
      [sender, idPareja]
    )
  }

  // ==========================================================
  // 💍 ACEPTAR MATRIMONIO
  // ==========================================================

  if (command === 'si') {
    const user = getUser(sender)

    if (!user.propuestaMatrimonio) {
      return m.reply(
        '💍 No tienes propuestas de matrimonio pendientes.'
      )
    }

    const proposer = findUserId(
      user.propuestaMatrimonio
    )

    const relacion = obtenerRelacion(sender)

    if (
      !relacion ||
      relacion.casados ||
      !sameUser(relacion.parejaId, proposer)
    ) {
      user.propuestaMatrimonio = null
      user.propuestaMatrimonioFecha = null

      saveDB(db)

      return m.reply(
        '⚠️ Esta propuesta de matrimonio ya no es válida.'
      )
    }

    const proposerUser = relacion.pareja

    user.estado = 'casados'
    proposerUser.estado = 'casados'

    user.matrimonioFecha = ahora
    proposerUser.matrimonioFecha = ahora

    limpiarPropuestas(user)
    limpiarPropuestas(proposerUser)

    saveDB(db)

    return responder(
      '💍 ¡DIJERON QUE SÍ!',
      `💖 ${tag(sender)} 💍 ${tag(proposer)}

🎉 ¡OFICIALMENTE CASADOS!

💒 Comienza una nueva etapa de su historia.

🛡️ Protección matrimonial activada.

🚨 Si alguien intenta realizar una acción romántica con alguno de ustedes, el sistema enviará una alerta en el grupo.

¡Felicidades a los recién casados! 🥹💐`,
      [sender, proposer]
    )
  }

  // ==========================================================
  // 💔 RECHAZAR MATRIMONIO
  // ==========================================================

  if (command === 'no') {
    const user = getUser(sender)

    if (!user.propuestaMatrimonio) {
      return m.reply(
        '💍 No tienes propuestas de matrimonio pendientes.'
      )
    }

    const proposer = findUserId(
      user.propuestaMatrimonio
    )

    user.propuestaMatrimonio = null
    user.propuestaMatrimonioFecha = null

    saveDB(db)

    return responder(
      '💌 UNA RESPUESTA SINCERA',
      `${tag(sender)} decidió no aceptar la propuesta de matrimonio de ${tag(proposer)}.

💞 La relación continúa como noviazgo.`,
      [sender, proposer]
    )
  }

  // ==========================================================
  // 💔 TERMINAR NOVIAZGO
  // ==========================================================

  if (command === 'terminar') {
    const relacion = obtenerRelacion(sender)

    if (!relacion) {
      return m.reply(
        '💔 No tienes pareja registrada.'
      )
    }

    if (relacion.casados) {
      return m.reply(
        '💍 Primero debes utilizar *.divorciar*.'
      )
    }

    const exId = relacion.parejaId

    db[sender] = nuevoUsuario()
    db[exId] = nuevoUsuario()

    saveDB(db)

    return responder(
      '💔 UNA HISTORIA LLEGA A SU FIN',
      `${tag(sender)} 💔 ${tag(exId)}

La relación ha terminado.

📋 Ambos vuelven a estar solteros.

🛡️ Protección romántica desactivada.

🤍 Cada historia merece respeto.`,
      [sender, exId]
    )
  }

  // ==========================================================
  // 💔 DIVORCIAR
  // ==========================================================

  if (command === 'divorciar') {
    const relacion = obtenerRelacion(sender)

    if (!relacion || !relacion.casados) {
      return m.reply(
        '💍 No tienes un matrimonio registrado.'
      )
    }

    const user = relacion.usuario
    const pareja = relacion.pareja
    const idPareja = relacion.parejaId

    user.matrimonioFecha = null
    pareja.matrimonioFecha = null

    user.estado = 'novios'
    pareja.estado = 'novios'

    limpiarPropuestas(user)
    limpiarPropuestas(pareja)

    saveDB(db)

    return responder(
      '💔 UN NUEVO CAPÍTULO',
      `${tag(sender)} 💔 ${tag(idPareja)}

💍 El matrimonio ha terminado.

💑 Todavía figuran como novios.

🛡️ La protección de noviazgo continúa activa.

Para finalizar completamente la relación utiliza *.terminar*.`,
      [sender, idPareja]
    )
  }

  // ==========================================================
  // 💕 ACCIONES ROMÁNTICAS
  // ==========================================================

  if (
    [
      'amor',
      'besar',
      'abrazar',
      'flores',
      'regalo',
      'cita'
    ].includes(command)
  ) {
    if (!target || !jidValido(target)) {
      return m.reply(
        `💌 Menciona a una persona o responde a su mensaje.

Acción: *.${command}*`
      )
    }

    if (sameUser(sender, target)) {
      return m.reply(
        '😂 Para esta acción necesitas otra persona.'
      )
    }

    const relacion = obtenerRelacion(sender)

    if (
      !relacion ||
      !sameUser(relacion.parejaId, target)
    ) {
      return m.reply(
        `💞 Para usar *.${command}*, primero deben figurar como pareja.`
      )
    }

    const user = relacion.usuario
    const targetUser = relacion.pareja

    const accion = ACCIONES[command]
    const suma = accion.puntos

    user.amor = Number(user.amor || 0) + suma

    targetUser.amor =
      Number(targetUser.amor || 0) + suma

    saveDB(db)

    const titulo = relacion.casados
      ? '💍 AMOR MATRIMONIAL'
      : '💖 UN MOMENTITO DE AMOR'

    const simbolo = relacion.casados
      ? '💍'
      : '💞'

    return responder(
      titulo,
      `${tag(sender)} ${simbolo} ${tag(target)}

${accion.emoji} Acción: ${accion.detalle}

📋 Estado: ${relacion.estado}

❤️ Amor ganado: +${suma}

💗 Amor acumulado: ${user.amor}

_${elegir(FRASES_AMOR)}_`,
      [sender, target]
    )
  }

  // ==========================================================
  // 👑 LISTA DE PAREJAS — SOLO OWNER
  // ==========================================================

  if (command === 'listapareja') {
    if (!esOwner) {
      return m.reply(
        '🔒 Este comando es exclusivo del owner.'
      )
    }

    const procesadas = new Set()
    const menciones = []

    let novios = 0
    let casados = 0
    let texto = ''

    for (const id of Object.keys(db)) {
      const relacion = obtenerRelacion(id)

      if (!relacion) continue

      const llave = [
        relacion.usuarioId,
        relacion.parejaId
      ].map(normalizarJid).sort().join('|')

      if (procesadas.has(llave)) continue

      procesadas.add(llave)

      if (relacion.casados) {
        casados++
      } else {
        novios++
      }

      const user = relacion.usuario
      const idPareja = relacion.parejaId

      const juntos = user.relacionFecha
        ? tiempo(ahora - Number(user.relacionFecha))
        : 'Desconocido'

      texto += `╭─────────────⬣
${tag(id)} ❤️ ${tag(idPareja)}

📋 Estado: ${relacion.estado}
⏳ Juntos: ${juntos}
❤️ Amor: ${Number(user.amor || 0)}
🛡️ Protección: ${
        CONFIG.alertasRomanticas ? 'Activa' : 'Inactiva'
      }
╰─────────────⬣

`

      menciones.push(id, idPareja)
    }

    if (!texto) {
      texto = '🥺 Todavía no hay parejas registradas.'
    }

    const resumen = `📊 *REGISTRO ROMÁNTICO*

💑 Noviazgos: ${novios}
💍 Matrimonios: ${casados}
💞 Total de parejas: ${novios + casados}

${texto.trim()}`

    return responder(
      '💞 EL RINCÓN DE LAS PAREJITAS',
      resumen,
      menciones
    )
  }

  // ==========================================================
  // 🧹 REINICIAR PAREJAS — SOLO OWNER
  // ==========================================================

  if (command === 'clearship') {
    if (!esOwner) {
      return m.reply(
        '🔒 Este comando es exclusivo del owner.'
      )
    }

    for (const id of Object.keys(db)) {
      db[id] = nuevoUsuario()
    }

    saveDB(db)

    return responder(
      '🧹 REGISTRO REINICIADO',
      `Todas las relaciones y matrimonios fueron reiniciados.

💌 Cupido tiene la libreta en blanco.`
    )
  }

  // ==========================================================
  // 📋 MENÚ DE PAREJAS
  // ==========================================================

  if (command === 'menuparejas') {
    let texto = `💌 *NOVIAZGO*

.pareja @usuario
.aceptar
.rechazar
.relacion
.terminar

💍 *MATRIMONIO*

.casarse
.si
.no
.divorciar

💕 *ACCIONES ROMÁNTICAS*

.amor @usuario
.besar @usuario
.abrazar @usuario
.flores @usuario
.regalo @usuario
.cita @usuario

🛡️ *PROTECCIÓN ROMÁNTICA*

💑 Protección de novios
💍 Protección de matrimonios
🚨 Alertas automáticas
👥 Menciones a los involucrados

También puedes utilizar las acciones respondiendo al mensaje de una persona.`

    if (esOwner) {
      texto += `

👑 *COMANDOS OWNER*

.listapareja
.clearship`
    }

    return responder(
      '💞 PAREJAS ULTRA V2',
      texto
    )
  }
}

// ============================================================
// 🔄 INICIAR AVISOS AL RECIBIR MENSAJES
// ============================================================

handler.before = async function (m, extra = {}) {
  if (!m.chat || !m.chat.endsWith('@g.us')) {
    return
  }

  const conn = extra.conn || this

  if (conn) {
    registerMarriageNotifier(conn)
  }
}

// ============================================================
// 📋 COMANDOS Y PERMISOS
// ============================================================

handler.help = [
  'pareja',
  'aceptar',
  'rechazar',
  'terminar',
  'casarse',
  'si',
  'no',
  'divorciar',
  'relacion',
  'amor',
  'besar',
  'abrazar',
  'flores',
  'regalo',
  'cita',
  'listapareja',
  'clearship',
  'menuparejas'
]

handler.tags = ['fun']

handler.command = /^(pareja|aceptar|rechazar|terminar|casarse|si|no|divorciar|relacion|amor|besar|abrazar|flores|regalo|cita|listapareja|clearship|menuparejas)$/i

handler.group = true
handler.private = false
handler.owner = false
handler.rowner = false
handler.admin = false
handler.botAdmin = false
handler.register = false
handler.limit = false

export default handler
