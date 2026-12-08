
// 📂 plugins/hermanos.js
// 🤝 HERMANDAD ULTRA V2 — Historias de hermanos
// Node.js 24 | ESM | PN/LID | Menciones y citas

import fs from 'node:fs'
import path from 'node:path'
import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const MAX_HERMANOS = 3
const DURACION_PROPUESTA = 3 * 86400000
const COOLDOWN = 60000

const FILE = path.join('./database', 'hermanos.json')
const DEBUG = false

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function loadDB() {
  fs.mkdirSync(path.dirname(FILE), {
    recursive: true
  })

  if (!fs.existsSync(FILE)) {
    fs.writeFileSync(FILE, '{}')
  }

  const db = JSON.parse(
    fs.readFileSync(FILE, 'utf8')
  )

  if (
    !db ||
    typeof db !== 'object' ||
    Array.isArray(db)
  ) {
    throw Error('Base de datos inválida')
  }

  return db
}

function saveDB(db) {
  fs.writeFileSync(
    FILE + '.tmp',
    JSON.stringify(db, null, 2)
  )

  fs.renameSync(FILE + '.tmp', FILE)
}

const nuevo = () => ({
  hermanos: [],
  propuestas: [],
  nivel: 0,
  interacciones: 0,
  cooldown: 0,
  hermandadFecha: null,
  aliases: []
})

// ============================================================
// 🆔 IDENTIFICACIÓN PN/LID
// ============================================================

function normalizar(
  v,
  dominio = 's.whatsapp.net'
) {
  let j = String(v == null ? '' : v)
    .trim()
    .toLowerCase()
    .replace(/:\d+@/g, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(j)) {
    j = j.replace(/^\+/, '') + '@' + dominio
  }

  return /^\d+@(s\.whatsapp\.net|lid)$/.test(j)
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

const coincide = (a, b) =>
  a.some(j => b.includes(j))

function validar(a) {

  if (
    a.filter(j => j.endsWith('@lid')).length > 1 ||
    a.filter(j => j.endsWith('@s.whatsapp.net')).length > 1
  ) {
    throw Error('Identidad contradictoria')
  }

  return a
}

// ============================================================
// 🎯 MENCIONAR Y CITAR — COMO MUTE
// ============================================================

function objetivo(m) {

  const ctx = [
    m.msg?.contextInfo,
    m.contextInfo,
    m.message?.extendedTextMessage?.contextInfo
  ].filter(Boolean)

  // La mención tiene prioridad.

  const mention = ids(
    m.mentionedJid || [],
    ctx.flatMap(c => c.mentionedJid || [])
  )[0]

  if (mention) return [mention]

  // Si no hay mención, buscar mensaje citado.

  const q = m.quoted

  const c = ctx.find(
    x => x.stanzaId || x.quotedMessage
  )

  if (!q && !c) return []

  if (
    [
      String(q?.chat || '').endsWith('@g.us')
        ? q.chat
        : null,

      q?.key?.remoteJid,
      c?.remoteJid

    ].filter(Boolean).some(j => j !== m.chat)
  ) {
    throw Error('Cita de otro grupo')
  }

  const qid = q?.key?.id || q?.id

  if (
    qid &&
    c?.stanzaId &&
    qid !== c.stanzaId
  ) {
    throw Error('Cita contradictoria')
  }

  const a = validar(ids(
    q?.sender,
    q?.senderAlt,
    q?.key?.participant,
    q?.key?.participantAlt,
    c?.participant,
    c?.participantAlt
  ))

  if (!a.length) {
    throw Error('Cita sin autor')
  }

  return a
}

// ============================================================
// ⏳ TIEMPO MÁXIMO DE CONSULTA
// ============================================================

async function limite(fn, ms = 1500) {

  let timer

  try {

    return await Promise.race([

      Promise.resolve().then(fn),

      new Promise(r => {
        timer = setTimeout(
          () => r(null),
          ms
        )
      })

    ])

  } finally {
    clearTimeout(timer)
  }
}

// ============================================================
// 🔄 VINCULAR NÚMERO Y LID
// ============================================================

function expandir(refs, grupos) {

  let a = validar(ids(refs))

  for (let cambio = true; cambio;) {

    cambio = false

    for (const g of grupos) {

      if (!coincide(a, g)) continue

      const b = validar(ids(a, g))

      if (b.length !== a.length) {
        a = b
        cambio = true
      }
    }
  }

  return a
}

async function identidad(conn, refs, grupos) {

  let a = expandir(refs, grupos)

  if (a.length !== 1) return a

  const lid = a[0].endsWith('@lid')

  const map =
    conn.signalRepository?.lidMapping

  const metodo = lid
    ? 'getPNForLID'
    : 'getLIDForPN'

  const dominio = lid
    ? 's.whatsapp.net'
    : 'lid'

  let alt = ''

  try {

    if (typeof map?.[metodo] === 'function') {

      alt = normalizar(
        await limite(
          () => map[metodo](a[0])
        ),
        dominio
      )
    }

  } catch {}

  if (alt.endsWith('@' + dominio)) {
    a = expandir(ids(a, alt), grupos)
  }

  return a
}

// ============================================================
// 🔧 COMPATIBILIDAD CON BASES DE DATOS ANTIGUAS
// ============================================================

function migrar(u) {

  if (
    !u ||
    typeof u !== 'object' ||
    Array.isArray(u)
  ) {
    throw Error('Usuario inválido')
  }

  if (!Array.isArray(u.hermanos)) {

    u.hermanos = u.hermano
      ? [u.hermano]
      : []
  }

  if (!Array.isArray(u.propuestas)) {

    u.propuestas = u.propuesta

      ? [{
          de: u.propuesta,
          fecha: Number(u.propuestaFecha) || Date.now()
        }]

      : []
  }

  u.hermanos = [
    ...new Set(u.hermanos.filter(Boolean))
  ]

  u.propuestas = u.propuestas
    .filter(Boolean)
    .map(p => typeof p === 'string'

      ? {
          de: p,
          fecha: Date.now()
        }

      : {
          de: p.de,
          fecha: Number(p.fecha) || Date.now()
        }

    )
    .filter(p => p.de)

  for (const k of [
    'nivel',
    'interacciones',
    'cooldown'
  ]) {
    u[k] = Math.max(
      0,
      Number(u[k]) || 0
    )
  }

  u.hermandadFecha =
    u.hermandadFecha || null

  if (!Array.isArray(u.aliases)) {
    u.aliases = []
  }

  delete u.hermano
  delete u.propuesta
  delete u.propuestaFecha

  return u
}

// ============================================================
// 📅 FECHAS Y RANGOS
// ============================================================

const fecha = ms =>

  ms && Number.isFinite(Number(ms))

    ? new Date(Number(ms)).toLocaleDateString(
        'es-UY',
        { timeZone: 'America/Montevideo' }
      )

    : 'Desconocida'

function rango(n) {

  if (n >= 300) {
    return '👑 Hermanos Supremos'
  }

  if (n >= 200) {
    return '🔥 Hermanos Legendarios'
  }

  if (n >= 120) {
    return '💪 Hermanos Fuertes'
  }

  if (n >= 60) {
    return '🤝 Hermanos Reales'
  }

  if (n >= 30) {
    return '🙂 Hermanos Cercanos'
  }

  return '👶 Hermanos Nuevos'
}

// ============================================================
// 💙 HISTORIAS DE HERMANOS
// ============================================================

const ESCENAS = {

  // 🫂 ABRAZOS

  abrazohermano: [

    [
      '🫂 Un abrazo de verdad',
      '{a} le dio a {b} un abrazo de esos que levantan el ánimo.'
    ],
    [
      '🧸 Abrazo de oso',
      '{a} recibió a {b} con un abrazo gigante. ¡Casi se escucha crujir la espalda!'
    ],
    [
      '🌧️ Después de un día largo',
      '{a} le ofreció un abrazo a {b} y un rato para conversar.'
    ],
    [
      '😂 Ataque de cariño',
      '{a} y {b} terminaron riéndose en medio de un abrazo.'
    ],
    [
      '🧉 Entre mates',
      '{a} dejó el termo a un lado y le dio un abrazo a {b}.'
    ],
    [
      '🤍 Sin decir nada',
      '{a} acompañó a {b} con un abrazo tranquilo.'
    ],
    [
      '🥳 ¡Qué alegría!',
      '{a} celebró una buena noticia de {b} con un abrazo enorme.'
    ],
    [
      '🍿 Pausa en la película',
      '{a} y {b} compartieron un abrazo antes de seguir mirando la peli.'
    ],
    [
      '🏠 Qué lindo verte',
      '{a} saludó a {b} con los brazos abiertos.'
    ],
    [
      '💙 Familia elegida',
      '{a} le recordó a {b} con un abrazo que la amistad también es familia.'
    ]
  ],

  // 🛡️ PROTEGER

  proteger: [

    [
      '🛡️ Estoy de tu lado',
      '{a} acompañó a {b} para que no tuviera que afrontar un problema en soledad.'
    ],
    [
      '☔ Paraguas para dos',
      '{a} compartió su paraguas con {b} cuando empezó a llover.'
    ],
    [
      '🤝 Cuenta conmigo',
      '{a} ayudó a {b} a resolver una situación complicada.'
    ],
    [
      '🧥 Abrigo prestado',
      '{a} le prestó su campera a {b} para combatir el frío.'
    ],
    [
      '🎮 Compañero de misión',
      '{a} cubrió a {b} durante una partida cooperativa.'
    ],
    [
      '🧉 Consejo entre mates',
      '{a} escuchó a {b} y le ofreció una mano.'
    ],
    [
      '🚌 Hasta casa',
      '{a} acompañó a {b} hasta la parada del ómnibus.'
    ],
    [
      '🧰 Al rescate',
      '{a} ayudó a {b} cuando un arreglo salió mal.'
    ],
    [
      '💙 Un buen equipo',
      '{a} defendió con respeto la opinión de {b}.'
    ],
    [
      '🌟 No estás solo',
      '{a} le recordó a {b} que puede pedir ayuda cuando la necesite.'
    ]
  ],

  // 🤜 CHOCAR PUÑOS

  chocarhermano: [

    [
      '🤜🤛 ¡Tremendo equipo!',
      '{a} chocó los puños con {b}. ¡Misión cumplida!'
    ],
    [
      '🏆 Dúo imparable',
      '{a} y {b} celebraron una victoria con un choque de puños.'
    ],
    [
      '😂 Saludo secreto',
      '{a} y {b} inventaron un saludo y se olvidaron de la mitad.'
    ],
    [
      '🎮 ¡GG!',
      '{a} chocó los puños con {b} después de una buena partida.'
    ],
    [
      '⚡ Conexión instantánea',
      '{a} y {b} chocaron los puños justo al mismo tiempo.'
    ],
    [
      '😎 Pacto de hermanos',
      '{a} y {b} sellaron un plan para la próxima aventura.'
    ],
    [
      '🍕 Objetivo cumplido',
      '{a} chocó los puños con {b} después de elegir qué comer.'
    ],
    [
      '🙌 ¡Eso salió bien!',
      '{a} felicitó a {b} con un choque de puños.'
    ],
    [
      '🎬 Escena épica',
      '{a} y {b} hicieron un saludo de película en cámara lenta.'
    ],
    [
      '💥 Choque legendario',
      '{a} y {b} celebraron su amistad con un choque de puños.'
    ]
  ],

  // 🏋️ ENTRENAMIENTO

  entrenarhermano: [

    [
      '🏋️ Un entrenamiento en equipo',
      '{a} y {b} se animaron a entrenar juntos, cada quien a su ritmo.'
    ],
    [
      '🏃 Carrera amistosa',
      '{a} salió a trotar con {b}. La meta era disfrutar del paseo.'
    ],
    [
      '⚽ Fútbol de barrio',
      '{a} y {b} practicaron pases y terminaron muertos de risa.'
    ],
    [
      '🚲 Dos ruedas',
      '{a} y {b} salieron a pedalear y se ganaron una buena merienda.'
    ],
    [
      '🧘 Día de recuperación',
      '{a} y {b} hicieron estiramientos suaves después de entrenar.'
    ],
    [
      '🏀 Tiros al aro',
      '{a} y {b} practicaron lanzamientos. ¡Hasta los fallos fueron divertidos!'
    ],
    [
      '💪 Una más',
      '{a} animó a {b} a completar su rutina sin excederse.'
    ],
    [
      '🥊 Entrenamiento sin pelea',
      '{a} y {b} practicaron movimientos de boxeo al aire.'
    ],
    [
      '🌳 Aire libre',
      '{a} invitó a {b} a caminar por el parque.'
    ],
    [
      '🎯 Pequeños logros',
      '{a} y {b} celebraron haber completado su entrenamiento.'
    ]
  ],

  // 💌 PROPUESTAS DE HERMANDAD

  hermano: [

    [
      '💌 Familia que se elige',
      '{a} quiere sumar a {b} a sus aventuras. ¿Te gustaría que fueran hermanos?'
    ],
    [
      '🤝 ¿Hacemos equipo?',
      '{a} le propone a {b} una hermandad llena de risas, confianza y buenas historias.'
    ],
    [
      '🧉 Un mate más en la mesa',
      '{a} quiere que {b} forme parte de su familia de amigos.'
    ],
    [
      '🎮 Compañeros de aventuras',
      '{a} le pregunta a {b}: «¿Querés ser mi hermano?»'
    ]
  ],

  // 🎉 ACEPTAR HERMANDAD

  aceptarhermano: [

    [
      '🎉 ¡Ahora son hermanos!',
      '{a} y {b} se eligieron como familia. ¡Que empiecen las aventuras!'
    ],
    [
      '💙 Hermanos de corazón',
      '{a} 🤝 {b}\nNo hace falta compartir apellido para compartir grandes momentos.'
    ],
    [
      '🍕 ¡Hay que festejar!',
      '{a} y {b} ya son hermanos. ¿Quién trae la pizza?'
    ],
    [
      '📖 Un nuevo capítulo',
      '{a} y {b} empiezan una historia de amistad y complicidad.'
    ]
  ],

  // 🤍 RECHAZAR PROPUESTAS

  rechazarhermano: [

    [
      '🤍 Una decisión sincera',
      '{a} no aceptó la propuesta de {b}. No pasa nada: cada quien elige.'
    ],
    [
      '🌷 Con respeto',
      '{a} prefirió no formar una hermandad con {b}.'
    ]
  ],

  // 💔 TERMINAR HERMANDAD

  romperhermandad: [

    [
      '🍂 Caminos distintos',
      '{a} decidió terminar su hermandad con {b}. Que ambos sigan su camino con respeto.'
    ],
    [
      '📖 Un capítulo termina',
      '{a} puso fin a su hermandad con {b}. Las demás amistades siguen igual.'
    ]
  ]
}

// ============================================================
// 🏆 PUNTOS POR ACCIÓN
// ============================================================

const PUNTOS = {
  abrazohermano: 5,
  proteger: 10,
  chocarhermano: 7,
  entrenarhermano: 15
}

// ============================================================
// 🎲 ESCENAS SIN REPETICIÓN INMEDIATA
// ============================================================

const ultimas = new Map()

function escena(cmd, chat, a, b) {

  const lista = ESCENAS[cmd]

  const key = chat + ':' + cmd

  const prev = ultimas.get(key)

  let i = randomInt(lista.length)

  if (
    Number.isInteger(prev) &&
    lista.length > 1
  ) {

    i = randomInt(lista.length - 1)

    if (i >= prev) i++
  }

  ultimas.delete(key)

  ultimas.set(key, i)

  if (ultimas.size > 2000) {

    ultimas.delete(
      ultimas.keys().next().value
    )
  }

  return '*' + lista[i][0] + '*\n\n' +

    lista[i][1].replace(
      /\{([ab])\}/g,
      (_, k) => k === 'a' ? a : b
    )
}

// ============================================================
// 👑 COMANDOS ESPECIALES
// ============================================================

const ADMIN = [
  'tophermanos',
  'listahermanos',
  'clearbro'
]

const CON_OBJETIVO = [
  'hermano',
  'aceptarhermano',
  'rechazarhermano',
  'romperhermandad',
  'verhermano',
  'relacionhermano',
  ...Object.keys(PUNTOS)
]

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

  conn,
  command,
  text = '',
  usedPrefix = '.',
  isOwner,
  isROwner,
  participants,
  groupMetadata

} = {}) => {

  // Exclusivamente grupos.

  if (
    !conn ||
    !String(m.chat || '').endsWith('@g.us')
  ) return

  const p = usedPrefix || '.'

  command = String(command || '')
    .toLowerCase()

  const reply = text =>
    conn.sendMessage(m.chat, { text })

  try {

    // ========================================================
    // 👥 OBTENER PARTICIPANTES
    // ========================================================

    let miembros =

      Array.isArray(participants) &&
      participants.length

        ? participants

        : groupMetadata?.participants

    if (
      !Array.isArray(miembros) ||
      !miembros.length
    ) {

      const meta = await limite(

        () => conn.groupMetadata(m.chat),

        5000

      ).catch(() => null)

      miembros =
        Array.isArray(meta?.participants)

          ? meta.participants

          : []
    }

    const grupos = miembros
      .map(pids)
      .filter(a => a.length)

    const refs = CON_OBJETIVO.includes(command)

      ? objetivo(m)

      : []

    // ========================================================
    // 🆔 IDENTIFICAR EMISOR Y OBJETIVO
    // ========================================================

    const [s, t] = await Promise.all([

      identidad(
        conn,

        ids(
          m.sender,
          m.senderAlt,
          m.key?.participant,
          m.key?.participantAlt
        ),

        grupos
      ),

      identidad(
        conn,
        refs,
        grupos
      )

    ])

    if (!s.length) return

    if (
      t.length &&
      miembros.length &&
      !grupos.some(g => coincide(t, g))
    ) {

      return reply(
        '⚠️ No encontré a esa persona en el grupo.'
      )
    }

    // ========================================================
    // 👑 IDENTIFICAR OWNERS
    // ========================================================

    const owners = Array.isArray(global.owner)

      ? global.owner

      : [global.owner]

    const esOwner = Boolean(

      isOwner ||

      isROwner ||

      coincide(

        s,

        ids(
          owners.map(
            o => Array.isArray(o) ? o[0] : o
          )
        )
      )
    )

    if (
      ADMIN.includes(command) &&
      !esOwner
    ) {

      return reply(
        '🔒 Este comando es exclusivo de los owners.'
      )
    }

    // ========================================================
    // 💾 CARGAR BASE DE DATOS
    // ========================================================

    const db = loadDB()

    const ahora = Date.now()

    const claves = Object.keys(db)

    const enlaces = [

      ...grupos,

      s,

      t,

      ...claves.map(k =>

        ids(

          k,

          Array.isArray(db[k]?.aliases)

            ? db[k].aliases

            : []
        )
      )
    ]

    const identidadDB = refs =>
      expandir(refs, enlaces)

    // Buscar el usuario utilizando todos sus alias.

    function clave(refs) {

      const a = identidadDB(refs)

      const hits = claves.filter(
        k => coincide(a, ids(k))
      )

      if (hits.length > 1) {

        throw Error(
          'Registros PN/LID duplicados'
        )
      }

      return hits[0] ||

        a.find(
          j => j.endsWith('@s.whatsapp.net')
        ) ||

        a[0] ||

        null
    }

    const userId = clave(s)

    const targetId = t.length
      ? clave(t)
      : null

    const mismo = (a, b) => Boolean(

      a && b &&

      coincide(
        identidadDB(a),
        identidadDB(b)
      )
    )

    function get(id) {

      if (!id) {
        throw Error('Identidad vacía')
      }

      if (!Object.hasOwn(db, id)) {

        db[id] = nuevo()

        claves.push(id)
      }

      const u = migrar(db[id])

      u.aliases = identidadDB(id)

      return u
    }

    function hermanos(u) {

      return [...new Set(

        u.hermanos
          .map(clave)
          .filter(
            j => j && Object.hasOwn(db, j)
          )

      )]
    }

    // ========================================================
    // 📢 MENCIONES REALES
    // ========================================================

    function mencion(id) {

      const a = identidadDB(id)

      const encontrados = miembros.filter(
        x => coincide(a, pids(x))
      )

      if (encontrados.length > 1) {

        throw Error('Mención ambigua')
      }

      const x = encontrados[0]

      return normalizar(
        x?.id || x?.jid
      ) || a[0] || ''
    }

    const tag = id =>
      '@' + mencion(id).split('@')[0]

    const enviar = (
      text,
      refs = []
    ) => conn.sendMessage(m.chat, {

      text,

      mentions: ids(
        refs.map(mencion)
      )
    })

    const user = get(userId)

    const lista = a => a.map(

      (j, i) => `${i + 1}. ${tag(j)}`

    ).join('\n')

    const guardar = () => saveDB(db)

    // ========================================================
    // 📨 PROPUESTAS Y EXPIRACIÓN
    // ========================================================

    function propuestas(u) {

      return u.propuestas.filter(
        x => ahora - x.fecha <= DURACION_PROPUESTA
      )
    }

    function quitar(u, id) {

      u.propuestas = u.propuestas.filter(
        x => !mismo(x.de, id)
      )
    }

    let expiradas = false

    for (const id of Object.keys(db)) {

      const u = migrar(db[id])

      const vigentes = propuestas(u)

      if (
        vigentes.length !== u.propuestas.length
      ) {

        expiradas = true
      }

      u.propuestas = vigentes
    }

    if (expiradas) guardar()

    // ========================================================
    // 💌 PROPONER HERMANDAD
    // ========================================================

    if (command === 'hermano') {

      if (!targetId) {

        return reply(

`🤝 Mencioná a alguien o citá su mensaje con *${p}hermano*.

👥 Máximo: ${MAX_HERMANOS} hermanos.`

        )
      }

      if (mismo(userId, targetId)) {

        return reply(
          '😂 ¡Necesitás otra persona para formar una hermandad!'
        )
      }

      const target = get(targetId)

      target.propuestas = propuestas(target)

      if (
        hermanos(user).some(
          j => mismo(j, targetId)
        )
      ) {

        return reply(
          '💙 ¡Ya son hermanos!'
        )
      }

      if (
        hermanos(user).length >= MAX_HERMANOS
      ) {

        return reply(
          '👥 Ya tenés tres hermanos.'
        )
      }

      if (
        hermanos(target).length >= MAX_HERMANOS
      ) {

        return enviar(

          `👥 ${tag(targetId)} ya tiene tres hermanos.`,

          [targetId]
        )
      }

      if (
        target.propuestas.some(
          x => mismo(x.de, userId)
        )
      ) {

        return reply(
          '⏳ Ya le enviaste una propuesta. Dale tiempo para responder.'
        )
      }

      target.propuestas.push({

        de: userId,

        fecha: ahora
      })

      guardar()

      return enviar(

        escena(
          command,
          m.chat,
          tag(userId),
          tag(targetId)
        ) +

`\n\n✅ *${p}aceptarhermano*
🤍 *${p}rechazarhermano*
⏳ Vence en 3 días.`,

        [userId, targetId]
      )
    }

    // ========================================================
    // ✅ ACEPTAR O RECHAZAR HERMANDAD
    // ========================================================

    if (
      command === 'aceptarhermano' ||
      command === 'rechazarhermano'
    ) {

      if (!user.propuestas.length) {

        return reply(
          '📭 No tenés propuestas pendientes.'
        )
      }

      // Una mención incorrecta nunca acepta
      // automáticamente la propuesta de otra persona.

      const propuesta = targetId

        ? user.propuestas.find(
            x => mismo(x.de, targetId)
          )

        : user.propuestas.length === 1

          ? user.propuestas[0]

          : null

      if (!propuesta) {

        return enviar(

`💌 *Tus propuestas pendientes*

${lista(user.propuestas.map(x => x.de))}

Mencioná a la persona correcta o citá su mensaje.`,

          user.propuestas.map(x => x.de)
        )
      }

      const otro = clave(propuesta.de)

      if (

        !otro ||

        mismo(userId, otro) ||

        !Object.hasOwn(db, otro)

      ) {

        return reply(
          '⚠️ Esa propuesta no es válida.'
        )
      }

      const bro = get(otro)

      // 🤍 Rechazar propuesta.

      if (command === 'rechazarhermano') {

        quitar(user, otro)

        guardar()

        return enviar(

          escena(
            command,
            m.chat,
            tag(userId),
            tag(otro)
          ),

          [userId, otro]
        )
      }

      if (

        hermanos(user).some(
          j => mismo(j, otro)
        )

      ) {

        quitar(user, otro)

        quitar(bro, userId)

        guardar()

        return reply(
          '💙 ¡Ya son hermanos!'
        )
      }

      if (

        hermanos(user).length >= MAX_HERMANOS ||

        hermanos(bro).length >= MAX_HERMANOS

      ) {

        return reply(
          '👥 Uno de los dos ya tiene tres hermanos.'
        )
      }

      // Crear relación recíproca.

      user.hermanos.push(otro)

      if (

        !hermanos(bro).some(
          j => mismo(j, userId)
        )

      ) {

        bro.hermanos.push(userId)
      }

      if (!user.hermandadFecha) {
        user.hermandadFecha = ahora
      }

      if (!bro.hermandadFecha) {
        bro.hermandadFecha = ahora
      }

      quitar(user, otro)

      quitar(bro, userId)

      guardar()

      return enviar(

        escena(
          command,
          m.chat,
          tag(userId),
          tag(otro)
        ) +

`\n\n👥 ${tag(userId)}: ${hermanos(user).length}/3
👥 ${tag(otro)}: ${hermanos(bro).length}/3

📅 Desde: ${fecha(ahora)}
💪 Nivel: ${user.nivel}
${rango(user.nivel)}`,

        [userId, otro]
      )
    }

    // ========================================================
    // 🧬 CONSULTAR HERMANOS
    // ========================================================

    if (

      command === 'mishermanos' ||

      command === 'verhermano' ||

      command === 'relacionhermano'

    ) {

      const id = command === 'mishermanos'

        ? userId

        : targetId || userId

      const u = get(id)

      const bros = hermanos(u)

      if (!bros.length) {

        return enviar(

          `💙 ${tag(id)} todavía no tiene hermanos.`,

          [id]
        )
      }

      return enviar(

`🧬 *Familia de ${tag(id)}*

${lista(bros)}

👥 Hermanos: ${bros.length}/3
📅 Desde: ${fecha(u.hermandadFecha)}
💪 Nivel: ${u.nivel}
🏅 ${rango(u.nivel)}
🎮 Interacciones: ${u.interacciones}`,

        [id, ...bros]
      )
    }

    // ========================================================
    // 📨 CONSULTAR PROPUESTAS
    // ========================================================

    if (command === 'propuestashermano') {

      if (!user.propuestas.length) {

        return reply(
          '📭 No tenés propuestas pendientes.'
        )
      }

      return enviar(

        '💌 *Tus propuestas*\n\n' +

        user.propuestas.map(

          x => `${tag(x.de)} · ${fecha(x.fecha)}`

        ).join('\n') +

`\n\n⏳ Duran 3 días.

✅ ${p}aceptarhermano @usuario
🤍 ${p}rechazarhermano @usuario`,

        user.propuestas.map(x => x.de)
      )
    }

    // ========================================================
    // 💙 INTERACCIONES Y RUPTURAS
    // ========================================================

    if (

      command === 'romperhermandad' ||

      Object.hasOwn(PUNTOS, command)

    ) {

      const bros = hermanos(user)

      if (!bros.length) {

        return reply(

          `💙 Todavía no tenés hermanos. Usá *${p}hermano @usuario*.`

        )
      }

      // Si tiene un hermano, puede usar
      // el comando sin mencionar a nadie.

      const otro = targetId

        ? bros.find(
            j => mismo(j, targetId)
          )

        : bros.length === 1

          ? bros[0]

          : null

      if (!otro) {

        return targetId

          ? reply(
              '⚠️ Esa persona no es uno de tus hermanos.'
            )

          : enviar(

`🤝 *Elegí a tu hermano*

${lista(bros)}

Mencioná a uno o citá su mensaje.`,

              bros
            )
      }

      const bro = get(otro)

      // ======================================================
      // 💔 TERMINAR HERMANDAD
      // ======================================================

      if (command === 'romperhermandad') {

        user.hermanos = user.hermanos.filter(
          j => !mismo(j, otro)
        )

        bro.hermanos = bro.hermanos.filter(
          j => !mismo(j, userId)
        )

        if (!user.hermanos.length) {

          user.hermandadFecha = null
        }

        if (!bro.hermanos.length) {

          bro.hermandadFecha = null
        }

        guardar()

        return enviar(

          escena(
            command,
            m.chat,
            tag(userId),
            tag(otro)
          ),

          [userId, otro]
        )
      }

      // Comprobar relación recíproca.

      if (

        !hermanos(bro).some(
          j => mismo(j, userId)
        )

      ) {

        return reply(
          '⚠️ La hermandad no es recíproca.'
        )
      }

      // ======================================================
      // ⏳ COOLDOWN ORIGINAL
      // ======================================================

      const restante = Math.ceil(

        (
          COOLDOWN -
          (ahora - user.cooldown)
        ) / 1000
      )

      if (restante > 0) {

        return reply(

          `⏳ Esperá *${restante} segundos* para volver a interactuar.`

        )
      }

      // ======================================================
      // 🏆 ACUMULAR PUNTOS
      // ======================================================

      const puntos = PUNTOS[command]

      const mitad = Math.floor(puntos / 2)

      user.cooldown = ahora

      user.nivel += puntos

      bro.nivel += mitad

      user.interacciones++

      bro.interacciones++

      guardar()

      return enviar(

        escena(
          command,
          m.chat,
          tag(userId),
          tag(otro)
        ) +

`\n\n💪 ${tag(userId)}: +${puntos} puntos
💙 ${tag(otro)}: +${mitad} puntos

🏅 Tu nivel: ${user.nivel} · ${rango(user.nivel)}
🎮 Interacciones: ${user.interacciones}`,

        [userId, otro]
      )
    }

    // ========================================================
    // 🧹 REINICIAR HERMANDADES — OWNERS
    // ========================================================

    if (command === 'clearbro') {

      if (

        String(text)
          .trim()
          .toLowerCase() !== 'confirmar'

      ) {

        return reply(

`⚠️ Esto eliminará todas las hermandades, propuestas y niveles.

Confirmá con *${p}clearbro confirmar*.`

        )
      }

      for (const id of Object.keys(db)) {

        db[id] = {

          ...nuevo(),

          aliases: db[id].aliases
        }
      }

      guardar()

      return reply(

        '🧹 Hermandades, propuestas, niveles e interacciones reiniciados.'

      )
    }

    // ========================================================
    // 🏆 RANKING Y LISTA — OWNERS
    // ========================================================

    if (

      command === 'tophermanos' ||

      command === 'listahermanos'

    ) {

      const pares = []

      const vistos = new Set()

      for (const id of Object.keys(db)) {

        const u = get(id)

        for (const otro of hermanos(u)) {

          if (mismo(id, otro)) continue

          const v = get(otro)

          if (

            !hermanos(v).some(
              j => mismo(j, id)
            )

          ) continue

          const key = [
            clave(id),
            clave(otro)
          ].sort().join('|')

          if (vistos.has(key)) continue

          vistos.add(key)

          pares.push({

            id,

            otro,

            nivel: u.nivel + v.nivel,

            niveles: `${u.nivel} / ${v.nivel}`,

            interacciones:
              u.interacciones +
              v.interacciones
          })
        }
      }

      const top = command === 'tophermanos'

      const filas = top

        ? pares.sort(
            (a, b) => b.nivel - a.nivel
          ).slice(0, 10)

        : pares

      if (!filas.length) {

        return reply(
          '💙 Todavía no hay hermandades.'
        )
      }

      return enviar(

        (
          top

            ? '🏆 *Top hermanos*'

            : '🧬 *Hermandades*'
        ) +

        '\n\n' +

        filas.map(

          (x, i) =>

`${top ? ['🥇', '🥈', '🥉'][i] || '🏅' : '🤝'} ${i + 1}. ${tag(x.id)} 🤝 ${tag(x.otro)}

💪 ${top ? `Nivel conjunto: ${x.nivel}` : `Niveles: ${x.niveles}`}
🎮 Interacciones: ${x.interacciones}`

        ).join('\n\n') +

        `\n\n👥 Total: ${pares.length}`,

        filas.flatMap(
          x => [x.id, x.otro]
        )
      )
    }

  } catch (e) {

    if (DEBUG) {

      console.error(
        '[HERMANOS]',
        e.message
      )
    }

    return reply(

      '⚠️ No pude completar la acción. Si hay un problema de identidad, probá citando el mensaje o mencionando a la persona. No se fusionan cuentas automáticamente.'

    )
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.command =
  /^(hermano|aceptarhermano|rechazarhermano|romperhermandad|verhermano|relacionhermano|mishermanos|propuestashermano|abrazohermano|proteger|chocarhermano|entrenarhermano|tophermanos|listahermanos|clearbro)$/i

handler.help = [
  'hermano @usuario',
  'aceptarhermano',
  'rechazarhermano',
  'romperhermandad',
  'verhermano',
  'relacionhermano',
  'mishermanos',
  'propuestashermano',
  'abrazohermano',
  'proteger',
  'chocarhermano',
  'entrenarhermano',
  'tophermanos',
  'listahermanos',
  'clearbro confirmar'
]

handler.tags = ['fun', 'juegos', 'owner']

handler.group = true

export default handler
