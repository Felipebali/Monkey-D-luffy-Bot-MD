/**
 * 📂 plugins/kiss.js
 *
 * 💋 KISS ULTRA V2
 * 💞 Romantic Alert Edition
 *
 * WHATSAPP-BOT
 *
 * Compatible con:
 * - parejas.js
 * - topparejas.js
 * - database/parejas.json
 */

import fs from 'fs'
import path from 'path'
import { randomInt } from 'crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  permitirBesosConPareja: true,
  alertarParejas: true,
  sumarAmor: true,
  puntosAmor: 5,
  frasesAleatorias: true,
  maxConcurrent: 5,
  timeoutIdentidad: 1500,
  debug: false
}

const FILE = path.join(
  './database',
  'parejas.json'
)

// ============================================================
// 🧠 ESTADO GLOBAL
// ============================================================

const STATE_KEY = Symbol.for(
  'whatsapp-bot.kiss.v2'
)

if (!globalThis[STATE_KEY]) {
  globalThis[STATE_KEY] = {
    activos: new Set(),
    frases: new Map()
  }
}

const STATE = globalThis[STATE_KEY]

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function cargarParejas() {
  if (!fs.existsSync(FILE)) {
    return {}
  }

  const data = JSON.parse(
    fs.readFileSync(FILE, 'utf8')
  )

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error(
      'Base de datos de parejas inválida'
    )
  }

  return data
}

function guardarParejas(data) {
  const temporal =
    FILE + '.kiss.tmp'

  fs.writeFileSync(
    temporal,
    JSON.stringify(data, null, 2),
    'utf8'
  )

  fs.renameSync(temporal, FILE)
}

// ============================================================
// 🔧 IDENTIFICACIÓN PN Y LID
// ============================================================

function normalizarJid(jid) {
  return String(jid || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+@/, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')
}

function jidValido(jid) {
  return /^\d+@(s\.whatsapp\.net|lid)$/.test(
    normalizarJid(jid)
  )
}

function tag(jid) {
  return '@' + normalizarJid(jid).split('@')[0]
}

function mismoJid(a, b) {
  return Boolean(
    a &&
    b &&
    normalizarJid(a) === normalizarJid(b)
  )
}

async function conTimeout(promesa, ms) {
  let timer

  try {
    return await Promise.race([
      promesa,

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

async function obtenerIdentidades(conn, jid) {
  const id = normalizarJid(jid)

  if (!jidValido(id)) return []

  const ids = new Set([id])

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
        Promise.resolve(
          mapping.getPNForLID(id)
        ),
        CONFIG.timeoutIdentidad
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
        Promise.resolve(
          mapping.getLIDForPN(id)
        ),
        CONFIG.timeoutIdentidad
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
  } catch {
    // Mantener la identidad original.
  }

  return [...ids]
}

// ============================================================
// 🎲 FRASES SIN REPETICIÓN INMEDIATA
// ============================================================

function elegir(lista, grupo, categoria) {
  const clave = `${grupo}:${categoria}`

  const anterior = STATE.frases.get(clave)

  let indice = randomInt(lista.length)

  if (lista.length > 1) {
    while (indice === anterior) {
      indice = randomInt(lista.length)
    }
  }

  STATE.frases.delete(clave)
  STATE.frases.set(clave, indice)

  while (STATE.frases.size > 3000) {
    const primera =
      STATE.frases.keys().next().value

    STATE.frases.delete(primera)
  }

  return lista[indice]
}

// ============================================================
// 💋 BESOS NORMALES — 25 FRASES
// ============================================================

const BESOS = [
  '{a} le mandó un beso a {b}. 😘',
  '{a} sorprendió a {b} con un besito. 💋',
  '{a} le dedicó un beso especial a {b}. 💌',
  '{a} le regaló un poquito de cariño a {b}. 🫶',
  '{a} envió un beso enorme para {b}. 💞',
  '{a} saludó a {b} con un beso amistoso. 😊',
  '{a} le dejó un besito virtual a {b}. 🥰',
  '{a} lanzó un beso directo hacia {b}. 💋',
  '{a} le mandó un beso lleno de ternura a {b}.',
  '{a} sorprendió a {b} con mucho cariño. 💕',
  '{a} le dedicó un beso de película a {b}. 🎬',
  '{a} le envió un beso inesperado a {b}. 😳',
  '{a} mandó un besito con destino a {b}. 💌',
  '{a} le regaló una sonrisa y un beso a {b}.',
  '{a} le mandó un beso con buena energía a {b}.',
  '{a} dejó un beso virtual para {b}. 🌹',
  '{a} le dedicó un besito cariñoso a {b}.',
  '{a} envió un beso gigante a {b}. 😘',
  '{a} le mandó un beso sorpresa a {b}.',
  '{a} compartió un poquito de ternura con {b}.',
  '{a} le dedicó un beso desde el corazón a {b}.',
  '{a} envió un beso con entrega inmediata a {b}.',
  '{a} le regaló un besito amistoso a {b}.',
  '{a} activó el modo cariñoso con {b}. 💋',
  '{a} acaba de enviarle un beso virtual a {b}.'
]

// ============================================================
// 💑 BESOS ENTRE NOVIOS — 20 FRASES
// ============================================================

const BESOS_NOVIOS = [
  '{a} le dio un beso lleno de amor a su pareja {b}.',
  '{a} sorprendió a su amor {b} con un besito.',
  '{a} le dedicó un beso romántico a {b}.',
  '{a} le recordó a {b} cuánto cariño le tiene.',
  '{a} le regaló un beso especial a su pareja {b}.',
  '{a} llenó de ternura a su amor {b}.',
  '{a} le mandó un beso de novela a {b}.',
  '{a} compartió un momento romántico con {b}.',
  '{a} le dedicó un besito a su persona especial {b}.',
  '{a} le mandó un beso directamente al corazón de {b}.',
  '{a} le regaló otro recuerdo bonito a {b}.',
  '{a} activó el modo enamorado con {b}.',
  '{a} le envió todo su cariño a {b} en un beso.',
  '{a} sorprendió a su pareja {b} con mucho amor.',
  '{a} le dedicó un beso digno de una película a {b}.',
  '{a} sumó otro momento bonito junto a {b}.',
  '{a} le mandó un beso interminable a {b}.',
  '{a} le dejó un besito lleno de ternura a {b}.',
  '{a} le regaló un instante romántico a {b}.',
  '{a} y {b} sumaron otro capítulo a su historia.'
]

// ============================================================
// 💍 BESOS ENTRE CASADOS — 20 FRASES
// ============================================================

const BESOS_CASADOS = [
  '{a} le dio un beso matrimonial a {b}.',
  '{a} le recordó a {b} la magia de su boda.',
  '{a} sorprendió a su amor de matrimonio {b}.',
  '{a} le dedicó un beso digno de recién casados a {b}.',
  '{a} renovó su cariño con un beso para {b}.',
  '{a} le mandó un beso con sello matrimonial a {b}.',
  '{a} compartió otro momento especial con {b}.',
  '{a} le regaló un beso de luna de miel a {b}.',
  '{a} le dedicó un beso eterno a {b}.',
  '{a} le recordó a {b} su historia de amor.',
  '{a} activó el modo matrimonio romántico con {b}.',
  '{a} le regaló un beso lleno de recuerdos a {b}.',
  '{a} sorprendió a {b} con un beso de aniversario.',
  '{a} le mandó un besito a su pareja de matrimonio {b}.',
  '{a} le dedicó un beso con anillo incluido a {b}.',
  '{a} y {b} celebraron su matrimonio con un beso.',
  '{a} le envió un beso especial a su gran amor {b}.',
  '{a} compartió un beso de película con {b}.',
  '{a} le regaló otro momento matrimonial a {b}.',
  '{a} y {b} siguen sumando recuerdos a su matrimonio.'
]

// ============================================================
// 💨 BESOS AL AIRE — 15 FRASES
// ============================================================

const BESOS_AIRE = [
  '{a} mandó un beso al aire. 😘',
  '{a} repartió cariño por todo el grupo.',
  '{a} dejó un besito flotando en el ambiente.',
  '{a} lanzó un beso para quien lo necesite.',
  '{a} mandó un beso sin destinatario.',
  '{a} envió un beso directamente al universo.',
  '{a} activó el modo besitos gratis.',
  '{a} repartió besos virtuales.',
  '{a} dejó un beso perdido por el grupo.',
  '{a} lanzó un beso y Cupido perdió el rumbo.',
  '{a} mandó un beso sin dirección de entrega.',
  '{a} envió un beso al espacio exterior.',
  '{a} dejó un poquito de cariño en el ambiente.',
  '{a} mandó un beso con destino desconocido.',
  '{a} lanzó un besito para alegrar el día.'
]

// ============================================================
// 😂 BESOS PROPIOS — 15 FRASES
// ============================================================

const BESOS_PROPIOS = [
  '{a} se mandó un beso. ¡Amor propio!',
  '{a} activó la autoestima al máximo.',
  '{a} no necesita compañía para mandar besitos.',
  '{a} se regaló un poquito de cariño.',
  '{a} se dedicó un beso de protagonista.',
  '{a} se enamoró de su propio reflejo.',
  '{a} se mandó un beso VIP.',
  '{a} acaba de demostrar amor propio.',
  '{a} se regaló un besito exclusivo.',
  '{a} es su propio admirador secreto.',
  '{a} se dedicó un beso premium.',
  '{a} se mandó un beso con envío gratuito.',
  '{a} decidió consentirse un poquito.',
  '{a} se convirtió en su propio Cupido.',
  '{a} se regaló un beso legendario.'
]

// ============================================================
// 🚨 TÍTULOS DE ALERTAS
// ============================================================

const TITULOS_NOVIOS = [
  '🚨 ¡CUPIDO INFILTRADO!',
  '👀 ¡ATENCIÓN, PAREJITA!',
  '🍿 ¡SE ARMÓ LA NOVELA!',
  '💋 ¡BESO DETECTADO!',
  '📡 ¡RADAR ROMÁNTICO!',
  '☕ ¡LLEGÓ EL CHISME!',
  '🕵️ ¡CUPIDO LO VIO TODO!',
  '😂 ¡OPERACIÓN BESITO!',
  '📢 ¡AVISO DEL CORAZÓN!',
  '💞 ¡ALERTA DE NOVIAZGO!'
]

const TITULOS_CASADOS = [
  '💍 ¡ALERTA MATRIMONIAL!',
  '🚨 ¡OPERACIÓN ANILLO!',
  '👀 ¡ATENCIÓN, MATRIMONIO!',
  '💒 ¡CUPIDO INFORMA!',
  '📡 ¡RADAR MATRIMONIAL!',
  '🍿 ¡NOVELA MATRIMONIAL!',
  '💋 ¡BESO DETECTADO!',
  '🕵️ ¡CUPIDO INVESTIGA!',
  '📢 ¡AVISO MATRIMONIAL!',
  '💍 ¡EL ANILLO SIGUE PUESTO!'
]

// ============================================================
// 😂 FRASES PARA ALERTAS — 30 FRASES
// ============================================================

const FRASES_ALERTA = [
  'Cupido estaba tomando mate y vio todo. 🧉',
  'El FBI del amor recibió una notificación.',
  'El radar romántico funciona las 24 horas.',
  'Cupido no se pierde ningún capítulo.',
  'El grupo acaba de recibir una noticia.',
  'Alguien que prepare los pochoclos. 🍿',
  'El sistema de parejas está actualizado.',
  'Cupido sigue trabajando horas extras.',
  'Hasta el WiFi recibió la notificación.',
  'El departamento del amor informa.',
  'Cupido tiene memoria para estas cosas.',
  'El sistema romántico detectó movimiento.',
  'La novela virtual continúa.',
  'Cupido no necesita cámaras para enterarse.',
  'El beso quedó registrado en este mensaje.',
  'El radar del amor nunca descansa.',
  'Cupido estaba de guardia.',
  'El chisme llegó por entrega automática.',
  'El sistema no se toma vacaciones.',
  'Cupido informa, pero no saca conclusiones.',
  'El registro de parejas sigue intacto.',
  'Un nuevo capítulo del juego romántico.',
  'Cupido recibió una alerta en su celular.',
  'El corazón tiene notificaciones activadas.',
  'El beso llegó con aviso incluido.',
  'El bot informa y sigue con su trabajo.',
  'El sistema romántico sigue funcionando.',
  'Cupido ya cumplió con avisar.',
  'Todo queda en el juego de WhatsApp.',
  'Tranquilos, solamente fue un comando.'
]

// ============================================================
// 💍 FRASES MATRIMONIALES — 15 FRASES
// ============================================================

const FRASES_MATRIMONIALES = [
  'El anillo tiene notificaciones incluidas.',
  'Cupido revisó el registro matrimonial.',
  'El matrimonio virtual sigue intacto.',
  'El anillo recibió una alerta.',
  'El registro civil del bot no duerme.',
  'Cupido estaba revisando los matrimonios.',
  'La luna de miel continúa normalmente.',
  'El sistema matrimonial recibió el aviso.',
  'El anillo sigue en su lugar.',
  'Cupido activó las notificaciones matrimoniales.',
  'El matrimonio no perdió puntos de amor.',
  'El radar detectó un matrimonio registrado.',
  'El certificado matrimonial sigue vigente.',
  'El bot no modifica ningún matrimonio.',
  'Solo fue un beso dentro del juego.'
]

// ============================================================
// ❤️ FRASES PARA PAREJAS — 15 FRASES
// ============================================================

const FRASES_AMOR = [
  '¡Que nunca falten los momentos bonitos!',
  'Cupido está orgulloso de ustedes.',
  'Cada detalle suma a su historia.',
  'Dos corazones siguen escribiendo su historia.',
  'El cariño también suma puntos.',
  '¡Otro recuerdo para guardar!',
  'El ranking del amor sigue creciendo.',
  'Los pequeños detalles hacen grandes historias.',
  'Una sonrisa vale más que mil palabras.',
  '¡Qué linda parejita!',
  'El amor se construye día a día.',
  'Sigan compartiendo momentos especiales.',
  'Cupido les manda sus mejores deseos.',
  'Cada beso virtual suma un recuerdo.',
  '¡Van conquistando el ranking del amor!'
]

// ============================================================
// 🎨 FORMATO DE MENSAJES
// ============================================================

function box(titulo, contenido) {
  return `╭━━━〔 ${titulo} 〕━━━⬣

${contenido}

╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`
}

function aplicarFrase(frase, a, b = '') {
  return frase
    .replaceAll('{a}', tag(a))
    .replaceAll('{b}', b ? tag(b) : '')
}

function estaCasado(usuario) {
  return Boolean(
    usuario &&
    (
      usuario.matrimonioFecha ||
      usuario.estado === 'casados'
    )
  )
}

function puntosValidos(valor) {
  const puntos = Number(valor)

  return Number.isFinite(puntos)
    ? Math.max(0, Math.floor(puntos))
    : 0
}

// ============================================================
// 🔍 RESOLUCIÓN DE RELACIONES
// ============================================================

function crearResolver(db, conn) {
  const cache = new Map()
  const indice = new Map()

  for (const id of Object.keys(db)) {
    if (!jidValido(id)) continue

    indice.set(
      normalizarJid(id),
      id
    )
  }

  async function identidades(jid) {
    const id = normalizarJid(jid)

    if (!jidValido(id)) return []

    if (!cache.has(id)) {
      cache.set(
        id,
        obtenerIdentidades(conn, id)
      )
    }

    return cache.get(id)
  }

  async function resolver(jid, extras = []) {
    const id = normalizarJid(jid)

    if (!jidValido(id)) return null

    const ids = [
      id,
      ...extras,
      ...await identidades(id)
    ]

    const candidatos = [...new Set(
      ids.filter(jidValido).map(normalizarJid)
    )]

    // Priorizar registros con pareja activa.

    for (const candidato of candidatos) {
      const encontrado = indice.get(candidato)

      if (
        encontrado &&
        db[encontrado] &&
        db[encontrado].pareja
      ) {
        return encontrado
      }
    }

    for (const candidato of candidatos) {
      if (indice.has(candidato)) {
        return indice.get(candidato)
      }
    }

    return id
  }

  async function iguales(a, b) {
    if (!a || !b) return false

    if (mismoJid(a, b)) return true

    const [idsA, idsB] = await Promise.all([
      identidades(a),
      identidades(b)
    ])

    return idsA.some(
      id => idsB.includes(id)
    )
  }

  async function relacion(jid, extras = []) {
    const id = await resolver(jid, extras)

    if (!id) return null

    const usuario = db[id]

    if (!usuario || !usuario.pareja) {
      return null
    }

    const parejaId = await resolver(
      usuario.pareja
    )

    if (!parejaId) return null

    if (await iguales(id, parejaId)) {
      return null
    }

    const pareja = db[parejaId]

    if (!pareja || !pareja.pareja) {
      return null
    }

    if (
      !await iguales(
        pareja.pareja,
        id
      )
    ) {
      return null
    }

    const casados =
      estaCasado(usuario) ||
      estaCasado(pareja)

    return {
      id,
      parejaId,
      usuario,
      pareja,
      casados,
      estado: casados
        ? '💍 Matrimonio'
        : '💑 Noviazgo'
    }
  }

  return {
    resolver,
    iguales,
    relacion
  }
}

// ============================================================
// ❤️ SUMAR PUNTOS DE AMOR
// ============================================================

async function sumarPuntos(
  conn,
  sender,
  target,
  extrasSender,
  extrasTarget
) {
  // Leer nuevamente para evitar guardar datos antiguos.

  const db = cargarParejas()

  const resolver = crearResolver(db, conn)

  const relacion = await resolver.relacion(
    sender,
    extrasSender
  )

  const destino = await resolver.resolver(
    target,
    extrasTarget
  )

  if (!relacion || !destino) {
    return null
  }

  if (
    !await resolver.iguales(
      relacion.parejaId,
      destino
    )
  ) {
    return null
  }

  // Nueva lectura después de las operaciones asíncronas.

  const actual = cargarParejas()

  const a = actual[relacion.id]
  const b = actual[relacion.parejaId]

  if (!a || !b) return null

  if (
    !mismoJid(
      a.pareja,
      relacion.usuario.pareja
    ) ||
    !mismoJid(
      b.pareja,
      relacion.pareja.pareja
    )
  ) {
    return null
  }

  if (
    a.relacionFecha !==
    relacion.usuario.relacionFecha
  ) {
    return null
  }

  if (
    b.relacionFecha !==
    relacion.pareja.relacionFecha
  ) {
    return null
  }

  const puntos = Math.max(
    puntosValidos(a.amor),
    puntosValidos(b.amor)
  ) + CONFIG.puntosAmor

  // Ambos reciben el mismo total.
  // topparejas.js no duplica estos puntos.

  a.amor = puntos
  b.amor = puntos

  guardarParejas(actual)

  return puntos
}

// ============================================================
// 💋 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn }) => {

  // Exclusivamente grupos.

  if (
    !m.chat ||
    !m.chat.endsWith('@g.us')
  ) return

  const sender = normalizarJid(m.sender)

  if (!jidValido(sender)) return

  const clave = `${m.chat}:${sender}`

  if (STATE.activos.has(clave)) return

  if (
    STATE.activos.size >=
    CONFIG.maxConcurrent
  ) return

  STATE.activos.add(clave)

  try {

    // ========================================================
    // 👤 IDENTIDAD DEL REMITENTE
    // ========================================================

    const extrasSender = [
      sender,

      m.key
        ? m.key.participant
        : null,

      m.key
        ? m.key.participantAlt
        : null

    ].filter(jidValido).map(normalizarJid)

    // ========================================================
    // 🎯 IDENTIFICAR DESTINATARIO
    // ========================================================

    let target = null

    const extrasTarget = []

    // Prioridad: mensaje citado.

    if (m.quoted) {
      const citado = [
        m.quoted.sender,
        m.quoted.participant,

        m.quoted.key
          ? m.quoted.key.participant
          : null,

        m.quoted.key
          ? m.quoted.key.participantAlt
          : null
      ]
        .filter(jidValido)
        .map(normalizarJid)

      if (citado.length) {
        target = citado[0]
        extrasTarget.push(...citado)
      }
    }

    // Segunda prioridad: mención.

    if (
      !target &&
      Array.isArray(m.mentionedJid) &&
      m.mentionedJid.length
    ) {
      const mencionado = normalizarJid(
        m.mentionedJid[0]
      )

      if (jidValido(mencionado)) {
        target = mencionado
        extrasTarget.push(mencionado)
      }
    }

    // ========================================================
    // 📤 FUNCIÓN DE ENVÍO
    // ========================================================

    const enviar = async (
      titulo,
      contenido,
      ids = []
    ) => {
      const mentions = [...new Set(
        ids
          .filter(jidValido)
          .map(normalizarJid)
      )]

      return conn.sendMessage(
        m.chat,
        {
          text: box(titulo, contenido),
          mentions
        },
        { quoted: m }
      )
    }

    // ========================================================
    // 💨 BESO AL AIRE
    // ========================================================

    if (!target) {
      if (
        m.quoted ||
        (
          Array.isArray(m.mentionedJid) &&
          m.mentionedJid.length
        )
      ) {
        return m.reply(
          '⚠️ No pude identificar al destinatario del beso.'
        )
      }

      const frase = aplicarFrase(
        elegir(
          BESOS_AIRE,
          m.chat,
          'aire'
        ),
        sender
      )

      return await enviar(
        '💋 BESITO AL AIRE',
        `💋 ${frase}`,
        [sender]
      )
    }

    // ========================================================
    // 💾 CONSULTAR BASE DE DATOS
    // ========================================================

    const db = cargarParejas()

    const resolver = crearResolver(
      db,
      conn
    )

    // ========================================================
    // 😂 BESO A UNO MISMO
    // ========================================================

    const mismoUsuario =
      extrasSender.some(
        id => extrasTarget.includes(id)
      ) ||
      await resolver.iguales(
        sender,
        target
      )

    if (mismoUsuario) {
      const frase = aplicarFrase(
        elegir(
          BESOS_PROPIOS,
          m.chat,
          'propio'
        ),
        sender
      )

      return await enviar(
        '😂 AMOR PROPIO',
        `💋 ${frase}`,
        [sender]
      )
    }

    // ========================================================
    // 🤖 EVITAR BESAR AL BOT
    // ========================================================

    const botId = normalizarJid(
      conn.user && conn.user.id
    )

    const botLid = normalizarJid(
      conn.user && conn.user.lid
    )

    if (
      extrasTarget.includes(botId) ||
      extrasTarget.includes(botLid) ||
      await resolver.iguales(
        target,
        botId
      )
    ) {
      return await enviar(
        '🤖 CUPIDO DIGITAL',
        `${tag(sender)} intentó besar al bot.

😂 Soy un bot, pero agradezco el cariño.`,
        [sender]
      )
    }

    // ========================================================
    // 💑 DETECTAR RELACIONES
    // ========================================================

    const [
      relacionSender,
      relacionTarget,
      idSender,
      idTarget
    ] = await Promise.all([
      resolver.relacion(
        sender,
        extrasSender
      ),

      resolver.relacion(
        target,
        extrasTarget
      ),

      resolver.resolver(
        sender,
        extrasSender
      ),

      resolver.resolver(
        target,
        extrasTarget
      )
    ])

    const sonPareja = Boolean(
      relacionSender &&
      relacionTarget &&
      await resolver.iguales(
        relacionSender.parejaId,
        idTarget
      ) &&
      await resolver.iguales(
        relacionTarget.parejaId,
        idSender
      )
    )

    // ========================================================
    // 💞 BESO ENTRE PAREJAS REGISTRADAS
    // ========================================================

    if (sonPareja) {
      const casados =
        relacionSender.casados ||
        relacionTarget.casados

      const frases = casados
        ? BESOS_CASADOS
        : BESOS_NOVIOS

      const frase = aplicarFrase(
        elegir(
          frases,
          m.chat,
          casados
            ? 'besos-casados'
            : 'besos-novios'
        ),
        sender,
        target
      )

      let amor = null

      if (CONFIG.sumarAmor) {
        amor = await sumarPuntos(
          conn,
          sender,
          target,
          extrasSender,
          extrasTarget
        )

        if (amor === null) {
          return m.reply(
            '⚠️ La relación cambió mientras procesaba el beso. Intentá nuevamente.'
          )
        }
      }

      let contenido = `💋 ${frase}

${casados ? '💍' : '💞'} ${tag(sender)} ${casados ? '💍' : '❤️'} ${tag(target)}

📋 Estado: ${casados ? 'Casados' : 'Novios'}`

      if (amor !== null) {
        contenido += `

❤️ Amor ganado: +${CONFIG.puntosAmor}

💗 Amor acumulado: ${amor.toLocaleString('es-UY')}

🏆 Ranking actualizado.`
      }

      if (CONFIG.frasesAleatorias) {
        contenido += `

_${elegir(
          FRASES_AMOR,
          m.chat,
          'amor'
        )}_`
      }

      return await enviar(
        casados
          ? '💍 BESO MATRIMONIAL'
          : '💞 BESO DE ENAMORADOS',

        contenido,

        [sender, target]
      )
    }

    // ========================================================
    // 🚨 DETECTAR TERCEROS INVOLUCRADOS
    // ========================================================

    const senderOcupado = Boolean(
      relacionSender &&
      !await resolver.iguales(
        relacionSender.parejaId,
        idTarget
      )
    )

    const targetOcupado = Boolean(
      relacionTarget &&
      !await resolver.iguales(
        relacionTarget.parejaId,
        idSender
      )
    )

    // ========================================================
    // 💋 BESO CON ALERTAS ROMÁNTICAS
    // ========================================================

    if (senderOcupado || targetOcupado) {

      const hayMatrimonio = Boolean(
        (
          senderOcupado &&
          relacionSender.casados
        ) ||
        (
          targetOcupado &&
          relacionTarget.casados
        )
      )

      const permitido =
        CONFIG.permitirBesosConPareja

      const verbo = permitido
        ? 'envió un beso virtual a'
        : 'intentó enviar un beso a'

      const mentions = [
        sender,
        target
      ]

      const avisos = []

      // ------------------------------------------------------
      // 👀 AVISAR A LA PAREJA DEL DESTINATARIO
      // ------------------------------------------------------

      if (
        targetOcupado &&
        CONFIG.alertarParejas
      ) {
        const parejaId =
          relacionTarget.parejaId

        mentions.push(parejaId)

        const vinculo =
          relacionTarget.casados
            ? 'la persona con quien estás casado/a'
            : 'tu pareja'

        avisos.push(
          `👀 *¡ATENCIÓN, ${tag(parejaId)}!*

💋 ${tag(sender)} ${verbo} ${tag(target)}, ${vinculo} en el bot.

${relacionTarget.estado}: ${tag(target)} ${relacionTarget.casados ? '💍' : '❤️'} ${tag(parejaId)}`
        )
      }

      // ------------------------------------------------------
      // 👀 AVISAR A LA PAREJA DEL REMITENTE
      // ------------------------------------------------------

      if (
        senderOcupado &&
        CONFIG.alertarParejas
      ) {
        const parejaId =
          relacionSender.parejaId

        mentions.push(parejaId)

        const vinculo =
          relacionSender.casados
            ? 'La persona con quien estás casado/a'
            : 'Tu pareja'

        avisos.push(
          `👀 *¡ATENCIÓN, ${tag(parejaId)}!*

💋 ${vinculo}, ${tag(sender)}, ${verbo} ${tag(target)}.

${relacionSender.estado}: ${tag(sender)} ${relacionSender.casados ? '💍' : '❤️'} ${tag(parejaId)}`
        )
      }

      if (!avisos.length) {
        avisos.push(
          `💋 ${tag(sender)} ${verbo} ${tag(target)}.`
        )
      }

      // ------------------------------------------------------
      // 📋 RESULTADO DEL BESO
      // ------------------------------------------------------

      avisos.push(
        permitido
          ? '💋 *BESO VIRTUAL PERMITIDO*'
          : '🛡️ *BESO BLOQUEADO*'
      )

      avisos.push(
        '❤️ Puntos de amor: +0'
      )

      avisos.push(
        hayMatrimonio
          ? '💍 Los matrimonios y las relaciones registradas siguen intactos.'
          : '💞 Las relaciones registradas siguen intactas.'
      )

      if (CONFIG.frasesAleatorias) {
        const frases = hayMatrimonio
          ? [
              ...FRASES_ALERTA,
              ...FRASES_MATRIMONIALES
            ]
          : FRASES_ALERTA

        avisos.push(
          `_${elegir(
            frases,
            m.chat,
            'alertas'
          )}_`
        )
      }

      avisos.push(
        '🎮 Este aviso corresponde únicamente al juego del bot.'
      )

      const titulo = CONFIG.alertarParejas
        ? elegir(
            hayMatrimonio
              ? TITULOS_CASADOS
              : TITULOS_NOVIOS,
            m.chat,
            'titulos'
          )
        : '💋 BESO VIRTUAL'

      return await enviar(
        titulo,
        avisos.join('\n\n'),
        mentions
      )
    }

    // ========================================================
    // 💋 BESO NORMAL ENTRE SOLTEROS
    // ========================================================

    const frase = aplicarFrase(
      elegir(
        BESOS,
        m.chat,
        'normal'
      ),
      sender,
      target
    )

    return await enviar(
      '💋 BESITO ESPECIAL',
      `💋 ${frase}

💌 Un poquito de cariño virtual.`,
      [sender, target]
    )

  } catch (error) {

    console.error(
      '[KISS ULTRA V2]',
      error.message
    )

    return m.reply(
      '⚠️ No pude procesar el beso. Intentá nuevamente.'
    )

  } finally {

    STATE.activos.delete(clave)

  }
}

// ============================================================
// ⚙️ COMANDOS Y PERMISOS
// ============================================================

handler.help = [
  'kiss @usuario',
  'beso @usuario',
  'kiss',
  'beso'
]

handler.tags = ['fun']

handler.command = /^(kiss|beso)$/i

handler.group = true
handler.private = false
handler.owner = false
handler.rowner = false
handler.admin = false
handler.botAdmin = false
handler.register = false
handler.limit = false

export default handler
