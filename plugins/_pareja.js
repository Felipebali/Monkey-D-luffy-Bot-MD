// 📂 plugins/_pareja.js
// 💞 PAREJAS ULTRA V2.7 — HISTORIAS DE CUPIDO
// 🤖 WHATSAPP-BOT
// Node.js 24 · PN/LID · Menciones y citas
// Recordatorios diarios: 12:00 y 20:00 Uruguay

import fs from 'node:fs'
import path from 'node:path'
import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  diasMatrimonio: 3,
  intervaloAviso: 15000,
  zonaHoraria: 'America/Montevideo',
  horaMediodia: 12,
  horaNoche: 20,
  reintentoAviso: 300000,
  alertasRomanticas: true,
  frasesAleatorias: true,
  debug: false
}

const TRES_DIAS = CONFIG.diasMatrimonio * 86400000
const file = path.join('./database', 'parejas.json')

fs.mkdirSync(path.dirname(file), { recursive: true })

if (!fs.existsSync(file)) {
  fs.writeFileSync(file, '{}')
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function loadDB() {
  const db = JSON.parse(fs.readFileSync(file, 'utf8'))

  if (!db || typeof db !== 'object' || Array.isArray(db)) {
    throw Error('Base de datos inválida')
  }

  return db
}

function saveDB(db) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(db, null, 2))
  fs.renameSync(file + '.tmp', file)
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
  avisosCasarseDia: null,
  avisosCasarseTurnos: [],
  amor: 0
})

// ============================================================
// 🆔 IDENTIFICACIÓN PN/LID
// ============================================================

function normalizarId(valor, dominio = 's.whatsapp.net') {
  let j = String(valor || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+@/g, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(j)) {
    j = j.replace(/^\+/, '') + '@' + dominio
  }

  return /^\d+@(s\.whatsapp\.net|lid)$/.test(j) ? j : ''
}

const idsUnicos = (...v) => [...new Set(
  v.flat(Infinity)
    .map(x => normalizarId(x))
    .filter(Boolean)
)]

const mismoJid = (a, b) => Boolean(
  normalizarId(a) &&
  normalizarId(a) === normalizarId(b)
)

const idsParticipante = p => idsUnicos(
  typeof p === 'string' ? p : null,
  p?.id,
  p?.jid,
  normalizarId(p?.lid, 'lid'),
  p?.phoneNumber,
  p?.pn
)

function comprobar(ids) {
  if (
    ids.filter(j => j.endsWith('@lid')).length > 1 ||
    ids.filter(j => j.endsWith('@s.whatsapp.net')).length > 1
  ) {
    throw Error('Identidades contradictorias')
  }

  return ids
}

function buscarParticipante(miembros, ids) {
  const encontrados = miembros.filter(p =>
    idsParticipante(p).some(j => ids.includes(j))
  )

  if (encontrados.length > 1) {
    throw Error('Identidad ambigua')
  }

  return encontrados[0]
}

async function conTimeout(fn, ms = 1500) {
  let timer

  try {
    return await Promise.race([
      Promise.resolve().then(fn),
      new Promise(resolve => {
        timer = setTimeout(() => resolve(null), ms)
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

// ============================================================
// 👤 MENCIONES Y CITAS — COMO MUTE
// ============================================================

function obtenerObjetivo(m) {
  const ctxs = [
    m.msg?.contextInfo,
    m.message?.extendedTextMessage?.contextInfo,
    m.contextInfo
  ].filter(Boolean)

  const mencion = idsUnicos(
    m.mentionedJid || [],
    ctxs.flatMap(c => c.mentionedJid || [])
  )[0]

  // La mención tiene prioridad.

  if (mencion) return [mencion]

  const q = m.quoted

  const ctx = ctxs.find(
    c => c.stanzaId || c.quotedMessage
  )

  if (!q && !ctx) return []

  if (
    [
      q?.chat,
      q?.key?.remoteJid,
      ctx?.remoteJid
    ].filter(Boolean).some(j => j !== m.chat)
  ) {
    throw Error('Cita de otro grupo')
  }

  const qid = q?.key?.id || q?.id

  if (
    ctx?.stanzaId &&
    qid &&
    ctx.stanzaId !== qid
  ) {
    throw Error('Cita contradictoria')
  }

  return comprobar(idsUnicos(
    q?.sender,
    q?.senderAlt,
    q?.key?.participant,
    q?.key?.participantAlt,
    ctx?.participant,
    ctx?.participantAlt
  ))
}

// ============================================================
// 🔄 VINCULAR NÚMERO Y LID
// ============================================================

async function resolverParticipante(conn, miembros, refs) {
  let ids = comprobar(idsUnicos(refs))

  if (!ids.length) {
    return { ids, jid: null }
  }

  let p = buscarParticipante(miembros, ids)

  ids = comprobar(idsUnicos(ids, idsParticipante(p)))

  if (ids.length === 1) {
    const mapping = conn.signalRepository?.lidMapping
    const lid = ids[0].endsWith('@lid')

    const metodo = lid
      ? 'getPNForLID'
      : 'getLIDForPN'

    const dominio = lid
      ? 's.whatsapp.net'
      : 'lid'

    let alt = ''

    try {
      if (typeof mapping?.[metodo] === 'function') {
        alt = normalizarId(
          await conTimeout(() => mapping[metodo](ids[0])),
          dominio
        )
      }
    } catch {}

    if (alt.endsWith('@' + dominio)) {
      ids = comprobar(idsUnicos(ids, alt))
    }
  }

  p = buscarParticipante(miembros, ids) || p

  ids = comprobar(idsUnicos(ids, idsParticipante(p)))

  return {
    ids,
    jid: normalizarId(typeof p === 'string' ? p : p?.id || p?.jid) || ids[0]
  }
}

function buscarUsuario(db, jid) {
  if (!normalizarId(jid)) return null

  return Object.hasOwn(db, jid)
    ? jid
    : Object.keys(db).find(k => mismoJid(k, jid)) || null
}

function resolverClave(db, identidad) {
  const encontrados = Object.keys(db).filter(
    k => identidad.ids.some(j => mismoJid(j, k))
  )

  if (encontrados.length > 1) {
    throw Error('Identidades duplicadas')
  }

  return encontrados[0] || identidad.jid
}

// ============================================================
// 👑 OWNERS
// ============================================================

const ownersJid = () => idsUnicos(
  (
    Array.isArray(global.owner)
      ? global.owner
      : [global.owner]
  ).map(o => {
    const valor = Array.isArray(o) ? o[0] : o
    const texto = String(valor || '').trim()
    return /^\+?[\d\s()-]+$/.test(texto)
      ? texto.replace(/\D/g, '')
      : valor
  })
)

// ============================================================
// 💗 UTILIDADES
// ============================================================

const box = (titulo, texto) =>
  `*${titulo}*\n\n${texto}`

const tagGlobal = j =>
  '@' + normalizarId(j).split('@')[0]

function tiempo(ms) {
  ms = Math.max(0, Number(ms) || 0)

  const d = Math.floor(ms / 86400000)
  const h = Math.floor(ms / 3600000) % 24
  const m = Math.floor(ms / 60000) % 60

  return `${d}d, ${h}h y ${m}min`
}

const estaCasado = u => Boolean(
  u && (
    u.matrimonioFecha ||
    u.estado === 'casados'
  )
)

function limpiarPropuestas(u) {
  u.propuesta = null
  u.propuestaFecha = null
  u.propuestaMatrimonio = null
  u.propuestaMatrimonioFecha = null
}

// ============================================================
// ❤️ PUNTOS DE AMOR
// ============================================================

const ACCIONES = {
  pareja: { emoji: '💌' },
  amor: { emoji: '❤️', puntos: 10 },
  besar: { emoji: '😘', puntos: 5 },
  abrazar: { emoji: '🫂', puntos: 3 },
  flores: { emoji: '💐', puntos: 15 },
  regalo: { emoji: '🎁', puntos: 20 },
  cita: { emoji: '🌹', puntos: 25 }
}

// ============================================================
// 💕 120 ESCENAS ROMÁNTICAS
// ============================================================

const ESCENAS = {

  // ❤️ DECLARACIONES DE AMOR

  amor: [
    ['💌 De corazón a corazón', '{a} le dijo a {b}: «Entre tantas personas, qué lindo haber coincidido con vos».'],
    ['🧉 Mate y confesiones', 'Entre mate y mate, {a} le confesó a {b} que sus días son más lindos desde que se conocieron.'],
    ['🌙 Antes de dormir', '{a} le mandó a {b} un mensaje: «Que descanses. Ojalá mañana tengamos otra razón para sonreír».'],
    ['📻 La canción de los dos', '{a} le dedicó una canción a {b}: «Cada vez que la escucho, me acuerdo de vos».'],
    ['💗 Sin palabras difíciles', '{a} miró a {b} y dijo: «No sé escribir poemas, pero me encanta estar contigo».'],
    ['☀️ Buenos días, corazón', '{a} quiso alegrarle la mañana a {b} con un simple «Qué suerte tenerte en mi vida».'],
    ['📖 Una página nueva', '{a} le contó a {b} que su momento favorito del día es cuando pueden hablar de cualquier cosa.'],
    ['✨ Una pequeña certeza', '{a} le recordó a {b}: «No hace falta que todo salga perfecto para que un día contigo sea lindo».'],
    ['🌷 Lo que importa', '{a} le dijo a {b}: «Me gusta que podamos ser nosotros mismos».'],
    ['💞 Confesión espontánea', '{a} interrumpió la conversación para decirle a {b}: «Che, te quiero mucho. Eso nomás».'],
    ['🎧 Compartiendo auriculares', '{a} compartió su canción favorita con {b} y le dijo: «Ahora también me recuerda a vos».'],
    ['📝 Una nota escondida', '{a} dejó una notita para {b}: «Gracias por todas esas risas que no tenía planeadas».'],
    ['🌦️ En los días grises', '{a} le recordó a {b}: «Si hoy fue un día difícil, acá tenés compañía».'],
    ['🥹 Una sonrisa', '{a} le confesó a {b} que le encanta cuando se ríen hasta olvidarse del tiempo.'],
    ['💬 Un mensaje sencillo', '{a} escribió para {b}: «De todas las conversaciones de hoy, la nuestra fue mi favorita».'],
    ['🌌 Un deseo', '{a} miró las estrellas y le dijo a {b}: «Ojalá nos queden muchas noches así».'],
    ['🎬 Mi escena favorita', '{a} le contó a {b} que los momentos más simples juntos parecen escenas de su película favorita.'],
    ['☕ Café y cariño', '{a} le dijo a {b}: «Te guardé el último pedacito de torta. Eso sí que es amor».'],
    ['🪁 Libertad y cariño', '{a} le dijo a {b}: «Me encanta acompañarte mientras perseguís tus propios sueños».'],
    ['💖 Sin fecha especial', '{a} quiso recordarle a {b} cuánto cariño le tiene, sin esperar ninguna ocasión especial.']
  ],

  // 😘 BESOS

  besar: [
    ['😘 Un besito inesperado', '{a} le pidió un beso a {b} y, entre sonrisas, compartieron un momento lleno de ternura.'],
    ['🌷 Un beso en la frente', '{a} le regaló a {b} un suave beso en la frente, de esos que transmiten tranquilidad.'],
    ['💋 Entre risas', '{a} y {b} se miraron, se rieron por una tontería y compartieron un besito.'],
    ['🌧️ Bajo la lluvia', 'En medio de una llovizna, {a} y {b} se refugiaron bajo el paraguas y compartieron un beso.'],
    ['🌙 Hasta mañana', 'Antes de despedirse, {a} le dio a {b} un beso de buenas noches.'],
    ['🫶 Un gesto pequeño', '{a} besó la mano de {b} y le dedicó una sonrisa enorme.'],
    ['☀️ Un buen despertar', '{a} le deseó un hermoso día a {b} con un tierno beso en la mejilla.'],
    ['🎬 De película', '{a} y {b} compartieron un beso al terminar su película favorita. Los créditos podían esperar.'],
    ['🧉 Pausa para un beso', 'Entre charla y mate, {a} le regaló un besito a {b}.'],
    ['🌅 Un atardecer especial', 'Mientras el sol desaparecía, {a} y {b} compartieron un beso y contemplaron el paisaje.'],
    ['🥹 Un beso tímido', '{a} le preguntó a {b} si podía darle un beso. La escena terminó entre sonrisas.'],
    ['💗 Un beso de alegría', '{a} celebró una buena noticia de {b} con un beso en la mejilla.'],
    ['📸 Una foto para recordar', '{a} y {b} posaron para una foto divertida y compartieron un besito.'],
    ['🎶 Al ritmo de la música', '{a} y {b} terminaron su baile improvisado con un dulce beso.'],
    ['🤍 Un beso tranquilo', '{a} y {b} compartieron un beso sin apuro, disfrutando de la compañía.'],
    ['🍿 El mejor final', '{a} le ofreció pochoclos a {b}; acabaron compartiendo también un beso.'],
    ['🌻 Un paseo bonito', 'Durante un paseo, {a} y {b} se sentaron en un banco y compartieron un beso.'],
    ['💌 Un beso y una promesa', '{a} le dio un beso a {b} y prometió elegir la próxima película con más cuidado.'],
    ['✨ Un segundo de magia', '{a} y {b} compartieron un beso, y por un instante todo pareció quedarse quieto.'],
    ['😄 Besito con risa', '{a} y {b} intentaron ponerse románticos, pero se tentaron de risa antes de darse un beso.']
  ],

  // 🫂 ABRAZOS

  abrazar: [
    ['🫂 Un abrazo que lo dice todo', '{a} abrió los brazos para {b} y compartieron un abrazo de esos que reconfortan.'],
    ['🤍 Un ratito de calma', '{a} acompañó a {b} con un abrazo tranquilo, sin necesidad de decir nada.'],
    ['🧸 Abrazo de oso', '{a} y {b} se dieron un abrazo enorme. ¡Nivel peluche gigante!'],
    ['🌧️ Refugio en un día gris', '{a} le ofreció a {b} un abrazo para hacer más llevadero el día.'],
    ['☀️ Qué lindo verte', 'Al encontrarse, {a} y {b} se saludaron con un abrazo lleno de alegría.'],
    ['🧣 Abriguito compartido', '{a} y {b} se abrazaron para combatir el frío mientras esperaban el ómnibus.'],
    ['🌙 Un abrazo antes de dormir', '{a} le regaló a {b} un abrazo de buenas noches.'],
    ['🥳 ¡Lo lograste!', '{a} celebró el logro de {b} con un gran abrazo.'],
    ['🎵 Bailando despacito', '{a} y {b} terminaron un baile improvisado con un abrazo.'],
    ['🍵 Un momento de paz', '{a} preparó algo calentito para {b} y compartieron un abrazo.'],
    ['💞 Abrazo de bienvenida', '{a} recibió a {b} con los brazos abiertos y una sonrisa.'],
    ['🌻 Sin apuros', '{a} y {b} hicieron una pausa en su paseo para darse un abrazo.'],
    ['😂 Abrazo con cosquillas', '{a} y {b} acabaron riéndose en medio de un abrazo.'],
    ['💬 No hace falta hablar', '{a} le ofreció compañía a {b} y compartieron un abrazo en silencio.'],
    ['🪟 Mirando llover', '{a} y {b} se abrazaron junto a la ventana mientras escuchaban la lluvia.'],
    ['🍂 El calorcito del otoño', '{a} y {b} compartieron un abrazo después de una caminata entre hojas secas.'],
    ['🎬 Pausa romántica', '{a} y {b} pausaron la serie para compartir un abrazo. Después volvieron a discutir qué capítulo tocaba.'],
    ['🧉 Un mimo entre mates', '{a} y {b} dejaron el mate sobre la mesa y se dieron un abrazo.'],
    ['💗 Abrazo de agradecimiento', '{a} le agradeció a {b} por la compañía con un abrazo cariñoso.'],
    ['✨ Un lugarcito seguro', '{a} y {b} compartieron un abrazo largo y disfrutaron de ese ratito juntos.']
  ],

  // 💐 FLORES

  flores: [
    ['🌷 Flores porque sí', '{a} le regaló tulipanes a {b} con una nota: «No hacía falta una fecha especial».'],
    ['🌻 Un poquito de sol', '{a} sorprendió a {b} con girasoles para alegrarle el día.'],
    ['🌹 Una rosa y una sonrisa', '{a} le entregó a {b} una rosa con una dedicatoria escrita a mano.'],
    ['💐 Colores para tu día', '{a} eligió un ramo multicolor para {b}: cada flor llevaba un buen deseo.'],
    ['🌼 Un detalle de primavera', '{a} le llevó margaritas a {b} y una sonrisa de regalo.'],
    ['🪻 Un aroma especial', '{a} le regaló lavanda a {b} para que disfrute de un momento de calma.'],
    ['🌸 Un ramo delicado', '{a} escogió flores rosadas para {b} y las envolvió con una cinta bonita.'],
    ['🪴 Algo para cuidar', '{a} le regaló a {b} una plantita con flores para ver cómo crece con el tiempo.'],
    ['🌺 Un día más alegre', '{a} eligió flores tropicales para llenar de color el rincón favorito de {b}.'],
    ['💌 Un mensaje entre pétalos', '{a} escondió una notita cariñosa entre las flores que le regaló a {b}.'],
    ['🎨 Un ramo a su gusto', '{a} preparó un ramo con los colores favoritos de {b}.'],
    ['🌿 Flores silvestres', '{a} le regaló a {b} un pequeño ramo de flores de una florería del barrio.'],
    ['🌙 Flores de buenas noches', '{a} sorprendió a {b} con unas flores y un deseo de dulces sueños.'],
    ['🌷 Una sorpresa en la puerta', '{a} dejó un ramo para {b} con una tarjeta: «Espero que hoy sonrías mucho».'],
    ['🌹 El clásico nunca falla', '{a} le regaló rosas a {b}. La tarjeta decía: «Pensé en vos».'],
    ['💐 Ramo improvisado', '{a} armó un ramo con flores de papel para {b}. Hasta el moño quedó hecho a mano.'],
    ['🌼 Pequeños detalles', '{a} le regaló una sola margarita a {b}: pequeña, sencilla y llena de cariño.'],
    ['🌻 Sol en un florero', '{a} llevó un ramo amarillo para iluminar el día de {b}.'],
    ['🌸 Un jardín en miniatura', '{a} preparó una macetita con flores para {b} y una etiqueta con una carita feliz.'],
    ['🧉 Flores y merienda', '{a} sorprendió a {b} con flores y una invitación a compartir la merienda.']
  ],

  // 🎁 REGALOS

  regalo: [
    ['🎁 Una pequeña sorpresa', '{a} le dio un regalo a {b}: «Lo vi y enseguida pensé en vos».'],
    ['🍫 Un regalo dulce', '{a} le regaló a {b} una caja de chocolates. Dejó una nota: «Compartir es opcional».'],
    ['🧸 Compañía de peluche', '{a} eligió un peluche suave para {b}, ideal para las noches de frío.'],
    ['📚 Una historia para vos', '{a} le regaló a {b} un libro con un señalador hecho a mano.'],
    ['🎧 Una lista especial', '{a} preparó para {b} una playlist con canciones que le recuerdan sus momentos juntos.'],
    ['🖼️ Un recuerdo enmarcado', '{a} le regaló a {b} un dibujo de un paseo imaginario que podrían compartir.'],
    ['🧉 Un mate nuevo', '{a} le regaló a {b} un mate con una tarjeta: «Para nuestras próximas charlas».'],
    ['🧣 Abrigo con cariño', '{a} eligió una bufanda para {b}, pensando en los días de invierno.'],
    ['🍪 Hecho con paciencia', '{a} preparó galletitas para {b}. Algunas salieron torcidas, pero todas tenían cariño.'],
    ['✉️ Cartas para después', '{a} le regaló a {b} un sobre con pequeñas notas para abrir cuando necesite sonreír.'],
    ['🎨 Un regalo artesanal', '{a} hizo una pulserita para {b} con sus colores favoritos.'],
    ['☕ La taza favorita', '{a} le regaló a {b} una taza para acompañar las mañanas de café.'],
    ['🧩 Una tarde juntos', '{a} le regaló a {b} un rompecabezas y propuso armarlo en compañía.'],
    ['🎬 Vale por una película', '{a} le entregó a {b} un vale hecho a mano para una noche de cine y pochoclos.'],
    ['🪴 Una nueva plantita', '{a} eligió una suculenta para {b}: «Tiene pocas exigencias, menos que nosotros eligiendo qué comer».'],
    ['🌟 Una lucecita', '{a} le regaló a {b} una pequeña lámpara con forma de estrella.'],
    ['📝 Un frasco de sonrisas', '{a} llenó un frasco de mensajes bonitos para {b}.'],
    ['🎮 Un detalle gamer', '{a} le regaló a {b} un llavero de mando y propuso una partida amistosa.'],
    ['🥐 Desayuno sorpresa', '{a} preparó una bandeja de desayuno para {b}, con algo rico y una notita.'],
    ['💝 El regalo más sencillo', '{a} le ofreció a {b} una tarde sin planes, con tiempo para conversar y disfrutar.']
  ],

  // 🌹 CITAS

  cita: [
    ['🌙 Cena bajo las estrellas', '{a} invitó a {b} a una cena con velas, música tranquila y un postre para compartir.'],
    ['🧉 Mate en la rambla', '{a} propuso a {b} una tarde de mate, caminata y charla mirando el río.'],
    ['🍿 Noche de películas', '{a} invitó a {b} a elegir una película, preparar pochoclos y debatir qué ver durante media hora.'],
    ['🌳 Picnic en el parque', '{a} preparó una canasta con frutas y sándwiches para disfrutar una tarde con {b}.'],
    ['☕ Café para dos', '{a} invitó a {b} a un café tranquilo, de esos donde se pierde la noción del tiempo.'],
    ['🎳 Una cita con risas', '{a} propuso jugar a los bolos con {b}. El premio: elegir dónde merendar.'],
    ['🌅 Atardecer frente al agua', '{a} invitó a {b} a mirar el atardecer con una manta y algo rico para tomar.'],
    ['🎨 Una tarde creativa', '{a} y {b} tenían una cita para pintar cuadros. La idea era divertirse, no ganar un concurso.'],
    ['🎶 Música en vivo', '{a} invitó a {b} a escuchar música en una plaza y pasear después.'],
    ['🍕 Pizza casera', '{a} propuso cocinar pizza con {b}. La discusión sobre los ingredientes quedó abierta.'],
    ['🌌 Contando estrellas', '{a} invitó a {b} a mirar el cielo y buscar constelaciones inventadas.'],
    ['📚 Entre libros', '{a} propuso recorrer una librería con {b} y elegir un libro para recomendarse.'],
    ['🚲 Paseo en bicicleta', '{a} invitó a {b} a pedalear tranquilamente y hacer una parada para merendar.'],
    ['🍦 Helado para dos', '{a} invitó a {b} a probar sabores de helado. Elegir uno solo iba a ser difícil.'],
    ['🎲 Juegos de mesa', '{a} organizó una tarde de juegos con {b}. Perder no era excusa para robar fichas.'],
    ['🌧️ Plan de lluvia', '{a} propuso a {b} quedarse bajo techo, preparar chocolate caliente y escuchar música.'],
    ['🍰 Merienda de domingo', '{a} invitó a {b} a una cafetería a probar torta y ponerse al día.'],
    ['🛍️ Feria del barrio', '{a} propuso pasear con {b} por una feria de artesanías y elegir pequeños recuerdos.'],
    ['🎤 Karaoke desafinado', '{a} invitó a {b} a cantar sus canciones favoritas sin preocuparse por las notas.'],
    ['🗺️ Una aventura pequeña', '{a} invitó a {b} a recorrer una calle nueva y descubrir un lugar bonito para volver algún día.']
  ]
}

// ============================================================
// 💌 HISTORIAS DE NOVIAZGO Y MATRIMONIO
// ============================================================

const HISTORIAS = {

  propuesta: [
    ['💌 Una pregunta especial', '{b}, {a} quiere saber si te animás a empezar una linda historia juntos. 🥹\n\n¿Querés ser su pareja?'],
    ['💘 Cupido hizo de las suyas', '{a} juntó valor para preguntarle a {b} si le gustaría compartir una historia de amor.'],
    ['🧉 ¿Compartimos algo más que mates?', '{a} le pregunta a {b}: «¿Y si además de compartir risas, compartimos un noviazgo?»'],
    ['🌷 Un comienzo bonito', '{b}, {a} tiene una pregunta sencilla: «¿Te gustaría que fuéramos pareja?»'],
    ['🎬 Primera escena', '{a} y {b} podrían tener una historia digna de una comedia romántica. Pero primero hace falta una respuesta: ¿querés empezar?'],
    ['💗 Sin discursos largos', '{a} tiene una pregunta para {b}: «¿Querés ser mi pareja?». A veces lo sencillo es lo más lindo.'],
    ['🥹 Mariposas', '{a} se armó de valor y le preguntó a {b}: «¿Me das una oportunidad?»'],
    ['💐 Una carta para vos', '{a} le escribió a {b} una carta con una sola pregunta al final: «¿Empezamos una historia juntos?»'],
    ['✨ El principio de algo', '{b}, {a} quiere proponerte un noviazgo lleno de pequeñas aventuras y buenos momentos.'],
    ['🍀 Una oportunidad', '{a} le pregunta a {b} si quiere darle una oportunidad a esta historia. La respuesta es tuya.']
  ],

  aceptar: [
    ['💞 ¡Ahora son novios!', '{a} ❤️ {b}\n\nQue este sea el comienzo de muchos momentos lindos juntos.'],
    ['🥹 ¡Se dijeron que sí!', '{a} y {b} se dieron una oportunidad. Que nunca falten las risas ni las conversaciones sinceras.'],
    ['🌷 Dos corazones, una historia', '{a} ❤️ {b}\n\nHoy comienza su noviazgo. ¡Que disfruten cada pequeño momento!'],
    ['🎉 ¡Tenemos parejita!', '{a} y {b} empezaron a escribir su historia. ¡Que alguien prepare los pochoclos para la comedia romántica!'],
    ['📖 Capítulo uno', '{a} y {b} comienzan una nueva historia. El resto de las páginas lo escribirán juntos.'],
    ['🧉 Ahora el mate es para dos', '{a} ❤️ {b}\n\n¡Oficialmente novios! Que nunca se olviden de preguntar quién ceba el próximo mate.'],
    ['💖 Qué lindo comienzo', '{a} y {b} se eligieron para compartir este nuevo capítulo. ¡Muchas felicidades!'],
    ['🎬 Final feliz... por ahora', '{a} y {b} ya son novios. Ahora viene la parte divertida: elegir qué película mirar sin discutir.']
  ],

  rechazar: [
    ['🤍 Una respuesta sincera', '{a} decidió no aceptar la propuesta de {b}.\n\nNo siempre sentimos lo mismo, y está bien.'],
    ['🌷 Cada quien a su ritmo', '{a} prefirió no comenzar un noviazgo con {b}. Gracias por respetar su respuesta.'],
    ['🍂 Caminos distintos', '{a} no aceptó la propuesta de {b}. Que los buenos momentos sigan por otros caminos.'],
    ['💌 Una puerta distinta', '{a} le dijo que no a la propuesta de {b}. Un no también merece respeto.'],
    ['🫶 Con cariño y respeto', '{a} decidió no ser pareja de {b}. No hace falta forzar una historia.'],
    ['☀️ Sin rencores', '{a} no aceptó la propuesta de {b}. Lo importante es poder elegir libremente.']
  ],

  casarse: [
    ['💍 La gran pregunta', '{a} se arrodilló frente a {b}, sacó un anillo imaginario y preguntó:\n\n«¿Querés seguir escribiendo esta historia conmigo?»'],
    ['💒 Un paso más', '{b}, {a} quiere dar el siguiente paso a tu lado. 💐\n\n¿Te casarías conmigo?'],
    ['🌌 Bajo las estrellas', '{a} preparó una noche especial para preguntarle a {b}: «¿Nos casamos?»'],
    ['🧉 ¿Y si nos casamos?', 'En medio de una charla, {a} sorprendió a {b} con una pregunta que no estaba en los planes: «¿Querés casarte conmigo?»'],
    ['🎬 Una escena inolvidable', '{a} preparó flores, música y un anillo para {b}. Ahora solo falta escuchar la respuesta.'],
    ['💌 La carta más especial', '{a} le entregó a {b} una carta que terminaba con: «¿Querés comenzar una nueva etapa conmigo?»'],
    ['🥹 Con un poquito de nervios', '{a} respiró hondo y le preguntó a {b}: «¿Me acompañás en este nuevo capítulo?» 💍'],
    ['🌅 Una promesa al atardecer', '{a} quiso convertir un atardecer compartido con {b} en el comienzo de algo nuevo.\n\n¿Querés casarte conmigo?']
  ],

  si: [
    ['💒 ¡Que vivan los recién casados!', '{a} 💍 {b}\n\nQue nunca les falten amor, risas y ganas de compartir.'],
    ['💐 ¡Tenemos boda!', '{a} y {b} se dieron el sí. ¡Que llueva confeti y que nadie se olvide de la torta!'],
    ['🥂 Brindis por los dos', '{a} 💍 {b}\n\nHoy comienza un nuevo capítulo. ¡Por muchas aventuras compartidas!'],
    ['🎊 ¡Oficialmente casados!', '{a} y {b} celebran su matrimonio con flores, música y un abrazo enorme.'],
    ['💍 Dos anillos, una historia', '{a} y {b} se eligieron para esta nueva etapa. Que siempre encuentren motivos para sonreír.'],
    ['🎂 ¿Quién trajo la torta?', '{a} 💍 {b}\n\n¡Ya se casaron! Cupido tiene listo el confeti, pero alguien tiene que cortar la torta.'],
    ['🌷 Una página inolvidable', '{a} y {b} se dieron el sí. Que cada nueva página les traiga cariño y buenos recuerdos.'],
    ['🧉 Casados y con mate', '{a} 💍 {b}\n\n¡Felicidades! Que tengan mucha paciencia, alegría y un termo que nunca se quede sin agua.']
  ],

  no: [
    ['🤍 Todo a su tiempo', '{a} decidió no aceptar la propuesta de matrimonio de {b}.\n\n💞 Siguen siendo novios.'],
    ['🌷 Sin apuros', '{a} prefirió no casarse con {b} por ahora. El noviazgo continúa.'],
    ['💌 Una respuesta que merece respeto', '{a} no aceptó la propuesta de matrimonio de {b}. Todavía son pareja.'],
    ['🫶 Cada decisión importa', '{a} decidió decir que no al matrimonio con {b}.\n\n💑 Su noviazgo sigue.'],
    ['⏳ Un poquito más de tiempo', '{a} no aceptó la propuesta de {b}. No hace falta apresurar esta etapa.\n\n💞 Siguen de novios.'],
    ['🌙 La historia continúa', '{a} no aceptó casarse con {b}.\n\n💑 El noviazgo no termina por esta respuesta.']
  ],

  terminar: [
    ['🥀 No todas las historias son para siempre', '{a} decidió terminar su noviazgo con {b}.\n\n🤍 Ambos vuelven a estar solteros.'],
    ['🍂 Un capítulo termina', '{a} puso fin a su relación con {b}. Que cada quien encuentre su propio camino.\n\n🤍 Ambos quedan solteros.'],
    ['🤍 Hora de seguir', 'El noviazgo de {a} y {b} llegó a su fin por decisión de {a}.\n\nQue los buenos recuerdos permanezcan.'],
    ['📖 Una página nueva', '{a} terminó la relación con {b}. Cada quien puede comenzar una historia diferente.\n\n🤍 Ambos quedan solteros.'],
    ['🌙 Una despedida', '{a} decidió cerrar esta etapa con {b}. Que la despedida sea con respeto.\n\n🤍 Ambos vuelven a estar solteros.'],
    ['🌱 Nuevos caminos', '{a} terminó su noviazgo con {b}.\n\n🤍 A partir de ahora, ambos quedan solteros.']
  ],

  divorciar: [
    ['🥀 Un capítulo que termina', '{a} decidió finalizar su matrimonio con {b}.\n\n💑 Todavía siguen como novios.'],
    ['💍 Los anillos descansan', '{a} puso fin al matrimonio con {b}.\n\n💞 Por ahora continúan de novios.'],
    ['📖 Una etapa diferente', '{a} decidió divorciarse de {b}. Su matrimonio terminó, pero su noviazgo continúa.'],
    ['🤍 Un nuevo capítulo', '{a} ya no quiere continuar el matrimonio con {b}.\n\n💑 Ambos siguen como novios.'],
    ['🌙 Una decisión importante', '{a} terminó el matrimonio con {b}.\n\n💞 El noviazgo todavía sigue.'],
    ['🍂 Un cambio de etapa', '{a} decidió dejar atrás su matrimonio con {b}.\n\n💑 Todavía son pareja.']
  ],

  // 🔔 PRIMER AVISO AL CUMPLIR 72 HORAS

  aviso: [
    ['💍 ¡Ya pueden casarse!', '{a} ❤️ {b}\n\n¡Ya pasaron {dias} días desde que empezó su noviazgo! Si quieren dar el siguiente paso, llegó el momento.'],
    ['💐 Cupido trae buenas noticias', '{a} y {b}, ya cumplieron los {dias} días de noviazgo. ¡Ahora pueden organizar su boda si les apetece!'],
    ['🧉 ¿Habrá boda?', '{a} ❤️ {b}\n\nYa pasaron {dias} días de novios. ¡Cupido tiene listo el confeti, si ustedes quieren!'],
    ['🌷 Una nueva posibilidad', '{a} y {b}, después de {dias} días de noviazgo ya pueden casarse. No hay apuro: disfruten su historia.'],
    ['🎊 Su historia sigue', '{a} ❤️ {b}\n\n¡Se cumplieron los {dias} días! ¿Seguimos de novios o preparamos una boda? Ustedes eligen.'],
    ['💌 Una invitación especial', '{a} y {b}, ya pueden dar el siguiente paso después de {dias} días de noviazgo. ¡Todo a su tiempo!']
  ]
}

// ============================================================
// ☀️🌙 RECORDATORIOS DIARIOS DE MATRIMONIO
// ============================================================

const RECORDATORIOS = {

  // ☀️ 12:00 — HORA URUGUAYA

  mediodia: [
    [
      '💍 ¡Tenemos una boda pendiente!',
      '{a} ❤️ {b}\n\nYa cumplieron los {dias} días de noviazgo. ¿Cuándo nos invitan a la boda? 🥹'
    ],
    [
      '💐 Noticias de Cupido',
      '{a} y {b}, ¡ya pueden casarse! Si les dan ganas, los anillos los esperan.'
    ],
    [
      '🧉 Mate y planes de boda',
      '{a} ❤️ {b}\n\nCupido puso la pava. ¿Charlamos sobre esa boda? Sin apuros, ustedes eligen.'
    ],
    [
      '🌷 Una tarde especial',
      '{a} y {b}, ya pasó el tiempo de espera. Si quieren, pueden empezar un nuevo capítulo.'
    ]
  ],

  // 🌙 20:00 — HORA URUGUAYA

  noche: [
    [
      '👀 ¡Cupido sigue esperando!',
      '{a} y {b}, los anillos están listos y los invitados quieren torta. 😂💍\n\n¿Habrá boda esta noche?'
    ],
    [
      '🌙 Buenas noches, parejita',
      '{a} ❤️ {b}\n\nSi tienen ganas de dar el siguiente paso, las estrellas y Cupido están de testigos.'
    ],
    [
      '🎂 ¿Quién trae la torta?',
      '{a} y {b}, Cupido ya tiene el confeti. Solo falta que ustedes quieran celebrar.'
    ],
    [
      '✨ Una noche de película',
      '{a} ❤️ {b}\n\nEl próximo capítulo podría tener boda... o más noviazgo. ¡Ustedes deciden!'
    ]
  ]
}

// ============================================================
// 💗 FRASES ROMÁNTICAS
// ============================================================

const FRASES_AMOR = [
  'Los pequeños detalles también cuentan.',
  'Que nunca les falten motivos para sonreír.',
  'Ojalá sigan eligiéndose todos los días.',
  'Qué lindo compartir un ratito así.',
  'Una página más de su historia. 📖',
  'Las mejores cosas a veces son las más simples.',
  'Un poco de cariño hace bien al día.',
  'Que sigan encontrando momentos para reírse juntos.',
  'El cariño se demuestra de muchas maneras.',
  'Que el respeto siempre vaya de la mano del amor.',
  'A veces basta con estar ahí.',
  'El amor también tiene sentido del humor. 🤭'
]

// ============================================================
// 😂 ALERTAS PARA NOVIOS
// ============================================================

const TITULOS_NOVIOS = [
  '👀 Cupido trae novedades',
  '🍿 ¡Se armó la novela!',
  '💘 Una flecha fuera de rumbo',
  '🧉 Pausa para el chisme',
  '😂 Cupido pide un minuto',
  '🎬 Escena eliminada',
  '🌷 Corazones ocupados',
  '📬 Mensaje de Cupido',
  '💌 Una pausa romántica',
  '🎭 Giro inesperado de guion'
]

// ============================================================
// 💍 ALERTAS PARA CASADOS
// ============================================================

const TITULOS_CASADOS = [
  '💍 ¡Ojo con el anillo!',
  '💒 Cupido se acordó de la boda',
  '🍿 Escena matrimonial',
  '🎬 La secuela tendrá que esperar',
  '💐 Se suspende el ramo',
  '🧉 Pausa en la luna de miel',
  '😂 Cupido llegó con el álbum de boda',
  '🌙 Un giro en la historia',
  '💍 Los anillos siguen puestos',
  '📬 Cupido trae una aclaración'
]

const FRASES_ALERTA = [
  'Cupido necesita un mate después de esto. 🧉',
  'El guion tomó un giro inesperado. 🎬',
  'Los pochoclos pueden esperar. 🍿',
  'Hasta la flecha se quedó confundida. 🏹',
  'Cupido se equivocó de dirección. 🤭',
  'La comedia romántica sigue mañana.',
  'Tranqui, no hace falta armar una novela.',
  'Cupido decidió cambiar de escena.',
  'El director pidió cortar la escena. 🎬',
  'La flecha vuelve al carcaj.',
  'Un recreíto para Cupido.',
  'La próxima escena será más tranquila.'
]

const FRASES_CASADOS = [
  'El álbum de la boda sigue en su lugar. 📸',
  'Cupido todavía está juntando el confeti.',
  'La luna de miel no necesita capítulos extras.',
  'La torta de boda no se comparte con el drama. 🎂',
  'Cupido va a guardar las flechas por hoy.',
  'El anillo hizo su aparición estelar.',
  'Se cancela la escena, no la boda.',
  'Cupido pidió volver al capítulo anterior.',
  'El ramo vuelve al florero. 💐',
  'El próximo brindis será sin sobresaltos.',
  'Que nadie se olvide del mate.',
  'El guion de la boda sigue igual.'
]

// ============================================================
// 🎲 MENSAJES ALEATORIOS SIN REPETICIÓN INMEDIATA
// ============================================================

const ultimas = new Map()

function variar(lista, clave) {
  if (!CONFIG.frasesAleatorias || lista.length < 2) {
    return lista[0]
  }

  const anterior = ultimas.get(clave)

  let indice = randomInt(lista.length)

  if (
    Number.isInteger(anterior) &&
    anterior >= 0 &&
    anterior < lista.length
  ) {
    indice = randomInt(lista.length - 1)

    if (indice >= anterior) {
      indice++
    }
  }

  ultimas.delete(clave)
  ultimas.set(clave, indice)

  if (ultimas.size > 2000) {
    ultimas.delete(ultimas.keys().next().value)
  }

  return lista[indice]
}

function escena(lista, clave, a, b) {
  const [titulo, cuerpo] = variar(lista, clave)

  const valores = {
    a,
    b,
    dias: String(CONFIG.diasMatrimonio)
  }

  return {
    titulo,
    cuerpo: cuerpo.replace(
      /\{(a|b|dias)\}/g,
      (_, k) => valores[k]
    )
  }
}

// ============================================================
// 🔔 AVISOS AUTOMÁTICOS — DOS POR DÍA
// ============================================================

const KEY = Symbol.for(
  'whatsapp-bot.parejas.notifier.v2'
)

const notifier = globalThis[KEY] ||
  (globalThis[KEY] = {
    conn: null,
    timer: null,
    revisando: false
  })

const intentos = new Map()
const ultimoGrupo = new Map()

// ============================================================
// 🇺🇾 HORARIO DE URUGUAY
// ============================================================

const relojUY = new Intl.DateTimeFormat('en-GB', {
  timeZone: CONFIG.zonaHoraria,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23'
})

function calendario(ms) {
  const v = Object.fromEntries(
    relojUY.formatToParts(new Date(ms))
      .map(x => [x.type, x.value])
  )

  return {
    dia: `${v.year}-${v.month}-${v.day}`,
    hora: Number(v.hour)
  }
}

const turnoDe = hora =>
  hora >= CONFIG.horaNoche
    ? 'noche'
    : 'mediodia'

// ============================================================
// 🛡️ CONTROL DE AVISOS DUPLICADOS
// ============================================================

function turnoPendiente(a, b, ahora, fecha) {
  const { dia, hora } = calendario(ahora)

  const hechos = new Set()

  let inicialEnviado = false

  for (const u of [a, b]) {

    const ts = Number(
      u.avisoCasarseEnviadoEn || 0
    )

    if (
      u.avisoCasarseEnviado === true ||
      (Number.isFinite(ts) && ts >= fecha)
    ) {
      inicialEnviado = true
    }

    if (
      u.avisosCasarseDia === dia &&
      Array.isArray(u.avisosCasarseTurnos)
    ) {
      for (const t of u.avisosCasarseTurnos) {
        if (t === 'mediodia' || t === 'noche') {
          hechos.add(t)
        }
      }
    }

    // Compatibilidad con versiones anteriores.

    if (
      Number.isFinite(ts) &&
      ts >= fecha &&
      ts <= ahora
    ) {
      const anterior = calendario(ts)

      if (anterior.dia === dia) {
        hechos.add(turnoDe(anterior.hora))
      }
    }
  }

  const turno = turnoDe(hora)

  // Máximo dos avisos diarios.

  if (
    hechos.has(turno) ||
    hechos.size >= 2
  ) {
    return null
  }

  // El primer aviso puede salir al cumplir 72 horas.
  // Los siguientes comienzan a las 12:00.

  if (
    inicialEnviado &&
    hora < CONFIG.horaMediodia
  ) {
    return null
  }

  return {
    dia,
    turno,
    hechos,
    inicial: !inicialEnviado
  }
}

// ============================================================
// 🔔 TEMPORIZADOR DE MATRIMONIOS
// ============================================================

function registerMarriageNotifier(conn) {
  if (!conn) return

  notifier.conn = conn

  if (notifier.timer) return

  const revisar = async () => {

    const c = notifier.conn

    if (
      notifier.revisando ||
      c?.ws?.isOpen !== true
    ) return

    notifier.revisando = true

    try {

      const db = loadDB()

      const vistas = new Set()

      const inicio = Date.now()

      // Limpiar controles temporales vencidos.

      for (const mapa of [intentos, ultimoGrupo]) {

        for (const [k, v] of mapa) {

          if (v <= inicio) {
            mapa.delete(k)
          }
        }
      }

      for (const [id, u] of Object.entries(db)) {

        // Ignorar solteros y casados.

        if (
          !u?.pareja ||
          !u.relacionFecha ||
          estaCasado(u)
        ) continue

        const otro = buscarUsuario(db, u.pareja)

        const b = db[otro]

        if (
          !otro ||
          mismoJid(id, otro) ||
          !b ||
          estaCasado(b) ||
          !mismoJid(b.pareja, id)
        ) continue

        const fecha = Number(u.relacionFecha)

        // Deben haber transcurrido 72 horas.

        if (
          !Number.isFinite(fecha) ||
          fecha <= 0 ||
          Date.now() - fecha < TRES_DIAS
        ) continue

        const llave =
          [id, otro].sort().join('|') +
          ':' + fecha

        // Evitar revisar dos veces la misma pareja.

        if (vistas.has(llave)) continue

        vistas.add(llave)

        const grupo =
          u.grupoRelacion ||
          b.grupoRelacion

        // Exclusivamente grupos.

        if (
          !String(grupo || '').endsWith('@g.us')
        ) continue

        // Evitar reintentos rápidos y spam.

        if (
          Date.now() < (intentos.get(llave) || 0) ||
          Date.now() < (ultimoGrupo.get(grupo) || 0)
        ) continue

        // Comprobar que la relación sigue vigente.

        const vigente = (a, b) =>
          a &&
          b &&
          mismoJid(a.pareja, otro) &&
          mismoJid(b.pareja, id) &&
          Number(a.relacionFecha) === fecha &&
          !estaCasado(a) &&
          !estaCasado(b) &&
          (a.grupoRelacion || b.grupoRelacion) === grupo

        try {

          const actual = loadDB()

          if (
            !vigente(
              actual[id],
              actual[otro]
            )
          ) continue

          const pendiente = turnoPendiente(
            actual[id],
            actual[otro],
            Date.now(),
            fecha
          )

          if (!pendiente) continue

          const {
            dia,
            turno,
            hechos,
            inicial
          } = pendiente

          const historia = escena(
            inicial
              ? HISTORIAS.aviso
              : RECORDATORIOS[turno],

            `${grupo}:aviso:${inicial ? 'inicial' : turno}`,

            tagGlobal(id),
            tagGlobal(otro)
          )

          const enviadoEn = Date.now()

          // Cinco minutos antes de reintentar.
          // Quince segundos entre avisos del grupo.

          intentos.set(
            llave,
            enviadoEn + CONFIG.reintentoAviso
          )

          ultimoGrupo.set(
            grupo,
            enviadoEn + CONFIG.intervaloAviso
          )

          // ==================================================
          // 💌 ENVIAR RECORDATORIO
          // ==================================================

          await c.sendMessage(grupo, {

            text: box(
              historia.titulo,

`${historia.cuerpo}

💐 *.casarse* — Proponer matrimonio
❤️ *.si* — Aceptar
🤍 *.no* — Rechazar`

            ),

            mentions: idsUnicos(id, otro)
          })

          // Guardar el aviso sin sobrescribir
          // cambios realizados durante el envío.

          const nuevo = loadDB()

          if (
            vigente(
              nuevo[id],
              nuevo[otro]
            )
          ) {

            hechos.add(turno)

            for (const k of [id, otro]) {

              nuevo[k].avisoCasarseEnviado = true

              nuevo[k].avisoCasarseEnviadoEn =
                enviadoEn

              nuevo[k].avisosCasarseDia =
                dia

              nuevo[k].avisosCasarseTurnos =
                [...hechos]
            }

            saveDB(nuevo)
          }

        } catch (e) {

          if (CONFIG.debug) {
            console.warn('[PAREJAS]', e.message)
          }
        }
      }

    } catch (e) {

      if (CONFIG.debug) {
        console.warn('[PAREJAS]', e.message)
      }

    } finally {

      notifier.revisando = false
    }
  }

  notifier.timer = setInterval(
    revisar,
    CONFIG.intervaloAviso
  )

  notifier.timer.unref?.()

  void revisar()
}

// ============================================================
// 👑 CASAR PAREJAS — EXCLUSIVO DE OWNERS
// ============================================================

async function casarParejaOwner(m, conn, miembros, s, p) {
  // Solo los propietarios configurados en global.owner.
  if (!s.ids.some(j => ownersJid().includes(j))) return

  const responder = (titulo, texto, mentions = []) =>
    conn.sendMessage(m.chat, { text: box(titulo, texto), mentions })

  try {
    const ctxs = [
      m.msg?.contextInfo,
      m.message?.extendedTextMessage?.contextInfo,
      m.contextInfo
    ].filter(Boolean)

    // Preferir las menciones originales del mensaje: el serializador
    // puede devolver el mismo usuario en formato PN y LID.
    const originales = idsUnicos(ctxs.flatMap(c => c.mentionedJid || []))
    const menciones = originales.length
      ? originales
      : idsUnicos(m.mentionedJid || [])

    let refs

    if (menciones.length) {
      if (menciones.length > 2) {
        return responder('💍 Elegí una pareja', `Usá *${p}casarlos @usuario1 @usuario2*.`)
      }
      refs = menciones.map(j => [j])
    } else {
      const q = m.quoted
      const ctx = ctxs.find(c => c.stanzaId || c.quotedMessage)
      const qid = q?.key?.id || q?.id

      if (!q && !ctx) {
        return responder('💍 Elegí una pareja',
          `Usá *${p}casarlos @usuario1 @usuario2*, mencioná a uno de los novios o citá su mensaje.`)
      }

      if ([q?.chat, q?.key?.remoteJid, ctx?.remoteJid]
        .filter(j => typeof j === 'string' && j.endsWith('@g.us'))
        .some(j => j !== m.chat) ||
        (qid && ctx?.stanzaId && qid !== ctx.stanzaId)) {
        return responder('⚠️ Cita inválida', 'Citá un mensaje de este grupo.')
      }

      refs = [comprobar(idsUnicos(
        q?.sender, q?.senderAlt, q?.key?.participant,
        q?.key?.participantAlt, ctx?.participant, ctx?.participantAlt
      ))]
    }

    if (!Array.isArray(miembros) || !miembros.length) {
      return responder('⚠️ No pude verificar el grupo', 'Intentá nuevamente.')
    }

    const a = await resolverParticipante(conn, miembros, refs[0])
    if (!a.jid) return responder('⚠️ Usuario no identificado', 'Mencioná a uno de los novios.')

    let b
    if (refs.length === 2) {
      b = await resolverParticipante(conn, miembros, refs[1])
    } else {
      const previo = loadDB()
      const clave = resolverClave(previo, a)
      const pareja = previo[clave]?.pareja
      if (!pareja) return responder('💔 Sin pareja', 'Esa persona no tiene pareja registrada.')
      b = await resolverParticipante(conn, miembros, [pareja])
    }

    if (!b.jid || a.ids.some(j => b.ids.includes(j))) {
      return responder('⚠️ Pareja inválida', 'Elegí dos personas distintas.')
    }

    const pa = buscarParticipante(miembros, a.ids)
    const pb = buscarParticipante(miembros, b.ids)
    if (!pa || !pb || pa === pb) {
      return responder('⚠️ No pude verificar a ambos novios', 'WhatsApp no confirmó sus identificadores en la lista del grupo. Probá mencionar a ambos directamente. No se modificó la pareja.')
    }

    // Leer de nuevo tras las consultas asíncronas para no perder cambios.
    if (!s.ids.some(j => ownersJid().includes(j))) return
    const db = loadDB()
    const ka = resolverClave(db, a)
    const kb = resolverClave(db, b)
    const ua = db[ka]
    const ub = db[kb]

    if (!ua || !ub || ka === kb ||
      !b.ids.some(j => mismoJid(j, ua.pareja)) ||
      !a.ids.some(j => mismoJid(j, ub.pareja))) {
      return responder('💔 No son pareja', 'Solo se puede casar a dos personas que ya son novios entre sí.')
    }

    if (estaCasado(ua) || estaCasado(ub)) {
      return responder('💍 Ya están casados', 'Esta pareja ya tiene un matrimonio registrado.')
    }

    // Preservar fechas de noviazgo, puntos y datos de avisos.
    const fecha = Date.now()
    for (const u of [ua, ub]) {
      u.estado = 'casados'
      u.matrimonioFecha = fecha
      limpiarPropuestas(u)
    }
    saveDB(db)

    return responder('💒 ¡TENEMOS BODA!',
      `${tagGlobal(a.jid)} 💍 ${tagGlobal(b.jid)}\n\n¡Cupido acaba de celebrar una boda!\n\n👑 Ceremonia realizada por: ${tagGlobal(s.jid)}\n\n❤️ Estado: *Casados*\n\n💐 ¡Que vivan los recién casados!`,
      idsUnicos(a.jid, b.jid, s.jid))
  } catch (e) {
    if (CONFIG.debug) console.warn('[CASARLOS]', e.message)
    const motivo = e?.message === 'Identidades duplicadas'
      ? 'Hay registros PN/LID duplicados en la base de parejas. No se modificó ningún registro.'
      : e?.message === 'Identidad ambigua' || e?.message === 'Identidades contradictorias'
        ? 'WhatsApp devolvió identificadores contradictorios. Probá citar a uno de los novios o mencionarlos directamente.'
        : 'Revisá las menciones o los registros de la pareja.'
    return responder('⚠️ No pude celebrar la boda', motivo)
  }
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

  conn,
  command,
  isOwner,
  isROwner,
  participants,
  groupMetadata,
  usedPrefix = '.'

} = {}) => {

  if (
    !conn ||
    !String(m.chat || '').endsWith('@g.us')
  ) return

  registerMarriageNotifier(conn)

  command = String(command || '').toLowerCase()

  const p = usedPrefix || '.'

  let miembros =
    Array.isArray(participants) &&
    participants.length
      ? participants
      : groupMetadata?.participants || []

  // Rupturas: usar la relación persistida, sin depender del objetivo del mensaje.
  if (command === 'terminar' || command === 'divorciar') {
    try {
      const refs = idsUnicos(m.sender, m.senderAlt, m.key?.participant, m.key?.participantAlt)
      const ids = new Set(refs)
      for (const ref of refs) {
        try {
          const identidad = await resolverParticipante(conn, Array.isArray(miembros) ? miembros : [], [ref])
          for (const id of identidad.ids) ids.add(id)
        } catch {}
      }
      const datos = loadDB()
      const claves = Object.keys(datos).filter(k => [...ids].some(j => mismoJid(j, k)))
      const activas = claves.filter(k => datos[k]?.pareja)
      if (activas.length !== 1) return m.reply(activas.length ? '⚠️ Hay relaciones duplicadas. No se modificó ningún registro.' : '💔 No tenés pareja.')
      const a = activas[0]
      const referencia = datos[a].pareja
      const aliases = new Set(idsUnicos(referencia))
      try {
        const identidad = await resolverParticipante(conn, Array.isArray(miembros) ? miembros : [], [referencia])
        for (const id of identidad.ids) aliases.add(id)
      } catch {}
      const actual = loadDB()
      if (actual[a]?.pareja !== referencia) return m.reply('⚠️ La relación cambió. Volvé a ejecutar el comando.')
      const candidatos = Object.keys(actual).filter(k => k !== a && [...aliases].some(j => mismoJid(j, k)) && [...ids].some(j => mismoJid(j, actual[k]?.pareja)))
      if (candidatos.length !== 1) return m.reply('⚠️ La relación guardada no es recíproca o está duplicada. No se modificó ningún registro.')
      const b = candidatos[0]
      const casados = estaCasado(actual[a]) || estaCasado(actual[b])
      if (command === 'terminar' && casados) return m.reply(`💍 Primero usá *${p}divorciar*.`)
      if (command === 'divorciar' && !casados) return m.reply('💍 No estás casado/a.')
      if (command === 'terminar') {
        actual[a] = nuevoUsuario()
        actual[b] = nuevoUsuario()
      } else {
        for (const u of [actual[a], actual[b]]) {
          u.matrimonioFecha = null
          u.estado = 'novios'
          limpiarPropuestas(u)
        }
      }
      saveDB(actual)
      const h = escena(HISTORIAS[command], `${m.chat}:${command}`, tagGlobal(a), tagGlobal(b))
      return conn.sendMessage(m.chat, {
        text: box(h.titulo, h.cuerpo + (command === 'divorciar' ? `\n\nPara terminar el noviazgo, usá *${p}terminar*.` : '')),
        mentions: idsUnicos(a, b)
      })
    } catch (e) {
      console.warn('[PAREJAS]', command, e.message)
      return m.reply('⚠️ No pude procesar la relación. Revisá la consola del bot.')
    }
  }

  let s, t, db, sender, target

  // ==========================================================
  // 👤 IDENTIFICAR USUARIOS
  // ==========================================================

  try {

    // .casarlos necesita verificar miembros actuales, no solo la caché.
    if (
      command === 'casarlos' ||
      !Array.isArray(miembros) ||
      !miembros.length
    ) {

      const meta = await conTimeout(
        () => conn.groupMetadata(m.chat),
        5000
      ).catch(() => null)

      if (Array.isArray(meta?.participants) && meta.participants.length) {
        const cache = Array.isArray(miembros) ? miembros : []
        miembros = command === 'casarlos'
          ? meta.participants.map(persona => {
              // La lista nueva confirma quién pertenece al grupo.
              // La caché solo ayuda a recuperar aliases PN/LID.
              const actuales = idsParticipante(persona)
              const coincidencias = cache.filter(c =>
                idsParticipante(c).some(j => actuales.includes(j))
              )
              if (coincidencias.length !== 1) return persona
              const aliases = idsUnicos(actuales, idsParticipante(coincidencias[0]))
              try {
                comprobar(aliases)
              } catch {
                return persona
              }
              return {
                ...(typeof persona === 'object' && persona ? persona : {}),
                id: normalizarId(typeof persona === 'string' ? persona : persona?.id || persona?.jid) || actuales[0],
                lid: aliases.find(j => j.endsWith('@lid')),
                phoneNumber: aliases.find(j => j.endsWith('@s.whatsapp.net'))
              }
            })
          : meta.participants
      } else if (!Array.isArray(miembros)) {
        miembros = []
      }
    }

    ;[s, t] = await Promise.all([

      resolverParticipante(
        conn,
        miembros,
        idsUnicos(
          m.sender,
          m.senderAlt,
          m.key?.participant,
          m.key?.participantAlt
        )
      ),

      resolverParticipante(
        conn,
        miembros,
        ACCIONES[command]
          ? obtenerObjetivo(m)
          : []
      )
    ])

    if (!s.jid) return

    // El owner no necesita un registro propio de pareja para casar a otros.
    if (command === 'casarlos') {
      if (!s.ids.some(j => ownersJid().includes(j))) {
        if (isROwner === true || isOwner === true) {
          return m.reply('🔐 No pude vincular tu identidad PN/LID con global.owner. Revisá la configuración de owners.')
        }
        return
      }
      return await casarParejaOwner(m, conn, miembros, s, p)
    }

    db = loadDB()

    sender = resolverClave(db, s)
    target = resolverClave(db, t)

    // Resolver automáticamente la pareja guardada, sin menciones ni citas.
    if (command === 'terminar' || command === 'divorciar') {
      const parejaGuardada = db[sender]?.pareja
      if (parejaGuardada) {
        t = await resolverParticipante(conn, miembros, [parejaGuardada])
        db = loadDB()
        sender = resolverClave(db, s)
        target = resolverClave(db, t)
        if (db[sender]?.pareja !== parejaGuardada) {
          return m.reply('⚠️ La relación cambió. Volvé a ejecutar el comando.')
        }
      }
    }

  } catch (e) {

    if (CONFIG.debug) {
      console.warn('[PAREJAS]', e.message)
    }

    return m.reply(
      ['terminar', 'divorciar'].includes(command)
        ? '⚠️ No pude verificar los identificadores de tu relación registrada.'
        : '⚠️ No pude identificar correctamente a la persona. Probá mencionándola o citando su mensaje.'
    )
  }


  const ahora = Date.now()

  const esOwner = Boolean(
    isOwner ||
    isROwner ||
    s.ids.some(j => ownersJid().includes(j))
  )

  const sameUser = (a, b) => Boolean(
    a &&
    b &&
    (
      mismoJid(a, b) ||
      [s.ids, t.ids].some(ids =>
        ids.some(j => mismoJid(j, a)) &&
        ids.some(j => mismoJid(j, b))
      )
    )
  )

  const findUserId = j => {

    if (!j) return null

    if (sameUser(j, sender)) {
      return sender
    }

    if (target && sameUser(j, target)) {
      return target
    }

    return buscarUsuario(db, j) ||
      normalizarId(j)
  }

  // ==========================================================
  // 💾 OBTENER USUARIO
  // ==========================================================

  const getUser = id => {

    if (!db[id]) {
      db[id] = nuevoUsuario()
    }

    const u = db[id]

    if (u.grupoRelacion == null) {
      u.grupoRelacion = null
    }

    if (u.avisoCasarseEnviado == null) {
      u.avisoCasarseEnviado = false
    }

    if (u.amor == null) {
      u.amor = 0
    }

    return u
  }

  // ==========================================================
  // 📢 MENCIONES REALES
  // ==========================================================

  const jidMencion = id => {

    if (s.ids.some(j => mismoJid(j, id))) {
      return s.jid
    }

    if (t.ids.some(j => mismoJid(j, id))) {
      return t.jid
    }

    const persona = buscarParticipante(
      miembros,
      idsUnicos(id)
    )

    return normalizarId(
      persona?.id || persona?.jid
    ) || normalizarId(id)
  }

  const tag = j =>
    '@' + jidMencion(j).split('@')[0]

  const responder = (
    titulo,
    texto,
    menciones = []
  ) => conn.reply(

    m.chat,

    box(titulo, texto),

    m,

    {
      mentions: idsUnicos(
        menciones.map(jidMencion)
      )
    }
  )

  const historia = (tipo, a, b, extra = '') => {

    const h = escena(
      HISTORIAS[tipo],
      `${m.chat}:${tipo}`,
      tag(a),
      tag(b)
    )

    return responder(
      h.titulo,
      h.cuerpo + (extra ? '\n\n' + extra : ''),
      [a, b]
    )
  }

  // ==========================================================
  // 💑 OBTENER RELACIÓN ACTIVA
  // ==========================================================

  function obtenerRelacion(id) {

    const usuarioId = findUserId(id)

    const usuario = db[usuarioId]

    if (!usuario?.pareja) return null

    const parejaId = findUserId(
      usuario.pareja
    )

    const pareja = db[parejaId]

    if (
      !parejaId ||
      sameUser(usuarioId, parejaId) ||
      !pareja?.pareja ||
      !sameUser(pareja.pareja, usuarioId)
    ) return null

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
        ? '💍 Casados'
        : '💑 Novios'
    }
  }

  const actual = obtenerRelacion(sender)

  // Conservar relaciones antiguas.

  if (
    actual &&
    !actual.usuario.grupoRelacion
  ) {

    actual.usuario.grupoRelacion = m.chat

    actual.pareja.grupoRelacion = m.chat

    saveDB(db)
  }

  // ==========================================================
  // 🛡️ PROTECCIÓN ROMÁNTICA
  // ==========================================================

  if (ACCIONES[command]) {

    if (!target) {

      return m.reply(
        `💌 Mencioná a una persona o respondé a su mensaje con *${p}${command}*.`
      )
    }

    if (sameUser(sender, target)) {

      return m.reply(
        '😂 Para esta acción necesitás otra persona.'
      )
    }

    const a = obtenerRelacion(sender)

    const b = obtenerRelacion(target)

    const ocupadoA =
      a &&
      !sameUser(a.parejaId, target)

    const ocupadoB =
      b &&
      !sameUser(b.parejaId, sender)

    if (
      CONFIG.alertasRomanticas &&
      (ocupadoA || ocupadoB)
    ) {

      const casados = Boolean(
        (ocupadoA && a.casados) ||
        (ocupadoB && b.casados)
      )

      const avisos = []

      const menciones = [sender, target]

      if (ocupadoB) {

        avisos.push(

`${tag(b.parejaId)}, ${tag(sender)} quiso usar *${p}${command}* con ${tag(target)}, ${
  b.casados
    ? 'la persona con la que te casaste'
    : 'tu pareja en el juego'
}.`

        )

        menciones.push(b.parejaId)
      }

      if (ocupadoA) {

        avisos.push(

`${tag(a.parejaId)}, ${tag(sender)} quiso usar *${p}${command}* con ${tag(target)}.`

        )

        menciones.push(a.parejaId)
      }

      avisos.push(
        '🎭 Escena del juego cancelada. Este aviso solo se refiere al comando.'
      )

      if (CONFIG.frasesAleatorias) {

        avisos.push(

          `_${variar(
            casados
              ? FRASES_CASADOS
              : FRASES_ALERTA,
            `${m.chat}:alerta:frase:${casados}`
          )}_`

        )
      }

      return responder(

        variar(
          casados
            ? TITULOS_CASADOS
            : TITULOS_NOVIOS,
          `${m.chat}:alerta:titulo:${casados}`
        ),

        avisos.join('\n\n'),

        menciones
      )
    }
  }

  // ==========================================================
  // 💌 PROPONER NOVIAZGO
  // ==========================================================

  if (command === 'pareja') {

    const u = getUser(sender)

    const v = getUser(target)

    if (u.pareja) {

      return responder(
        '💞 Ya tenés pareja',
        `${tag(sender)} ❤️ ${tag(u.pareja)}`,
        [sender, u.pareja]
      )
    }

    if (v.pareja) {

      return responder(
        '💞 Ese corazón ya está ocupado',
        `${tag(target)} ❤️ ${tag(v.pareja)}`,
        [target, v.pareja]
      )
    }

    v.propuesta = sender

    v.propuestaFecha = ahora

    saveDB(db)

    return historia(

      'propuesta',

      sender,

      target,

`💗 *${p}aceptar* — Sí, quiero
🤍 *${p}rechazar* — No, gracias`

    )
  }

  // ==========================================================
  // 💖 ACEPTAR O RECHAZAR NOVIAZGO
  // ==========================================================

  if (
    command === 'aceptar' ||
    command === 'rechazar'
  ) {

    const u = getUser(sender)

    if (!u.propuesta) {

      return m.reply(
        '💌 No tenés propuestas pendientes.'
      )
    }

    const otro = findUserId(u.propuesta)

    if (
      !otro ||
      sameUser(sender, otro)
    ) {

      return m.reply(
        '⚠️ Esa propuesta ya no es válida.'
      )
    }

    if (command === 'rechazar') {

      u.propuesta = null

      u.propuestaFecha = null

      saveDB(db)

      return historia(
        'rechazar',
        sender,
        otro
      )
    }

    const v = getUser(otro)

    if (u.pareja || v.pareja) {

      u.propuesta = null

      u.propuestaFecha = null

      saveDB(db)

      return m.reply(
        '💔 Uno de los dos ya tiene pareja.'
      )
    }

    // Crear noviazgo recíproco.
    // Reiniciar los avisos para esta nueva relación.

    for (const [a, b] of [
      [u, otro],
      [v, sender]
    ]) {

      Object.assign(a, {

        pareja: b,

        estado: 'novios',

        relacionFecha: ahora,

        matrimonioFecha: null,

        grupoRelacion: m.chat,

        avisoCasarseEnviado: false,

        avisosCasarseDia: null,

        avisosCasarseTurnos: [],

        amor: 0
      })

      delete a.avisoCasarseEnviadoEn

      limpiarPropuestas(a)
    }

    saveDB(db)

    return historia(

      'aceptar',

      sender,

      otro,

      `💍 En ${CONFIG.diasMatrimonio} días podrán casarse.`
    )
  }

  // ==========================================================
  // 💗 CONSULTAR RELACIÓN
  // ==========================================================

  if (command === 'relacion') {

    if (!actual) {

      return m.reply(
        '💔 Todavía no tenés pareja.'
      )
    }

    const u = actual.usuario

    let texto = `${tag(sender)} ❤️ ${tag(actual.parejaId)}

${actual.estado}

⏳ Juntos: ${
  u.relacionFecha
    ? tiempo(ahora - Number(u.relacionFecha))
    : 'Desconocido'
}

❤️ Puntos de amor: ${Number(u.amor || 0)}

🛡️ Protección de pareja: ${
  CONFIG.alertasRomanticas
    ? 'Activa'
    : 'Inactiva'
}`

    if (actual.casados) {

      texto += `\n\n💍 Casados desde hace: ${
        u.matrimonioFecha
          ? tiempo(ahora - Number(u.matrimonioFecha))
          : 'Desconocido'
      }`

    } else if (u.relacionFecha) {

      const resta =
        TRES_DIAS -
        (ahora - Number(u.relacionFecha))

      texto += resta <= 0 || esOwner

        ? '\n\n💒 ¡Ya pueden casarse!'

        : `\n\n💍 Para casarse faltan: ${tiempo(resta)}`
    }

    return responder(

      '💗 Su historia de amor',

      texto,

      [sender, actual.parejaId]
    )
  }

  // ==========================================================
  // 💍 PROPONER MATRIMONIO
  // ==========================================================

  if (command === 'casarse') {

    if (!actual) {

      return m.reply(
        '💔 Primero necesitás tener pareja.'
      )
    }

    if (actual.casados) {

      return m.reply(
        '💍 ¡Ya están casados!'
      )
    }

    const fecha = Number(
      actual.usuario.relacionFecha
    )

    if (
      !Number.isFinite(fecha) ||
      fecha <= 0
    ) {

      return m.reply(
        '⚠️ No pude encontrar la fecha del noviazgo.'
      )
    }

    const resta =
      TRES_DIAS - (ahora - fecha)

    // Owners sin tiempo de espera.

    if (!esOwner && resta > 0) {

      return responder(

        '⏳ Todavía falta un poquito',

`Disfruten del noviazgo. 💞

💍 Para casarse faltan: ${tiempo(resta)}`,

        [sender, actual.parejaId]
      )
    }

    actual.pareja.propuestaMatrimonio =
      sender

    actual.pareja.propuestaMatrimonioFecha =
      ahora

    saveDB(db)

    return historia(

      'casarse',

      sender,

      actual.parejaId,

`❤️ *${p}si* — Sí, acepto
🤍 *${p}no* — No, gracias`

    )
  }

  // ==========================================================
  // 💒 ACEPTAR O RECHAZAR MATRIMONIO
  // ==========================================================

  if (
    command === 'si' ||
    command === 'no'
  ) {

    const u = getUser(sender)

    if (!u.propuestaMatrimonio) {

      return m.reply(
        '💍 No tenés propuestas de matrimonio pendientes.'
      )
    }

    const otro = findUserId(
      u.propuestaMatrimonio
    )

    if (command === 'no') {

      u.propuestaMatrimonio = null

      u.propuestaMatrimonioFecha = null

      saveDB(db)

      return historia(
        'no',
        sender,
        otro
      )
    }

    if (
      !actual ||
      actual.casados ||
      !sameUser(actual.parejaId, otro)
    ) {

      u.propuestaMatrimonio = null

      u.propuestaMatrimonioFecha = null

      saveDB(db)

      return m.reply(
        '⚠️ Esa propuesta ya no es válida.'
      )
    }

    // Al casarse dejan de recibir recordatorios.

    for (const a of [
      u,
      actual.pareja
    ]) {

      a.estado = 'casados'

      a.matrimonioFecha = ahora

      limpiarPropuestas(a)
    }

    saveDB(db)

    return historia(
      'si',
      sender,
      otro
    )
  }

  // ==========================================================
  // 💔 TERMINAR NOVIAZGO
  // ==========================================================

  if (command === 'terminar') {

    if (!actual) {

      return m.reply(
        '💔 No tenés pareja.'
      )
    }

    if (actual.casados) {

      return m.reply(
        `💍 Primero usá *${p}divorciar*.`
      )
    }

    db[sender] = nuevoUsuario()

    db[actual.parejaId] = nuevoUsuario()

    saveDB(db)

    return historia(

      'terminar',

      sender,

      actual.parejaId
    )
  }

  // ==========================================================
  // 🥀 DIVORCIAR
  // ==========================================================

  if (command === 'divorciar') {

    if (!actual?.casados) {

      return m.reply(
        '💍 No estás casado/a.'
      )
    }

    for (const a of [
      actual.usuario,
      actual.pareja
    ]) {

      a.matrimonioFecha = null

      a.estado = 'novios'

      limpiarPropuestas(a)
    }

    saveDB(db)

    return historia(

      'divorciar',

      sender,

      actual.parejaId,

      `Para terminar el noviazgo, usá *${p}terminar*.`
    )
  }

  // ==========================================================
  // 💕 ACCIONES ROMÁNTICAS
  // ==========================================================

  if (ACCIONES[command]) {

    if (
      !actual ||
      !sameUser(actual.parejaId, target)
    ) {

      return m.reply(
        `💞 Para usar *${p}${command}*, primero tienen que ser pareja.`
      )
    }

    const accion = ACCIONES[command]

    for (const a of [
      actual.usuario,
      actual.pareja
    ]) {

      a.amor =
        Number(a.amor || 0) +
        accion.puntos
    }

    saveDB(db)

    const h = escena(

      ESCENAS[command],

      `${m.chat}:${command}`,

      tag(sender),

      tag(target)
    )

    const detalle = CONFIG.frasesAleatorias

      ? `\n\n_${variar(
          FRASES_AMOR,
          `${m.chat}:cierre:${command}`
        )}_`

      : ''

    return responder(

      h.titulo,

`${h.cuerpo}

❤️ Amor: +${accion.puntos}
💗 Total: ${actual.usuario.amor}${detalle}`,

      [sender, target]
    )
  }

  // ==========================================================
  // 👑 COMANDOS EXCLUSIVOS DE OWNERS
  // ==========================================================

  if (
    command === 'listapareja' ||
    command === 'clearship'
  ) {

    if (!esOwner) {

      return m.reply(
        '🔒 Este comando es exclusivo de los owners.'
      )
    }

    // 🧹 Reiniciar todas las relaciones.

    if (command === 'clearship') {

      for (const id of Object.keys(db)) {

        db[id] = nuevoUsuario()
      }

      saveDB(db)

      return responder(

        '🧹 Un nuevo comienzo',

        'Todas las parejas y matrimonios fueron reiniciados.'
      )
    }

    // 📋 Lista de parejas.

    const vistas = new Set()

    const menciones = []

    const filas = []

    let novios = 0

    let casados = 0

    for (const id of Object.keys(db)) {

      const r = obtenerRelacion(id)

      if (!r) continue

      const llave = [
        r.usuarioId,
        r.parejaId
      ].sort().join('|')

      if (vistas.has(llave)) continue

      vistas.add(llave)

      if (r.casados) {

        casados++

      } else {

        novios++
      }

      menciones.push(
        r.usuarioId,
        r.parejaId
      )

      filas.push(

`*${filas.length + 1}.* ${tag(r.usuarioId)} ❤️ ${tag(r.parejaId)}
${r.estado}
❤️ Amor: ${Number(r.usuario.amor || 0)} puntos
⏳ Juntos: ${
  r.usuario.relacionFecha
    ? tiempo(ahora - Number(r.usuario.relacionFecha))
    : 'Desconocido'
}
🛡️ Protección: ${
  CONFIG.alertasRomanticas
    ? 'Activa'
    : 'Inactiva'
}`

      )
    }

    return responder(

      '💞 Parejitas',

`💑 Novios: ${novios}
💍 Casados: ${casados}
💗 Total: ${novios + casados}

${filas.join('\n\n') || 'Todavía no hay parejas.'}`,

      menciones
    )
  }

  // ==========================================================
  // 📋 MENÚ DE PAREJAS
  // ==========================================================

  if (command === 'menuparejas') {

    let texto = `💌 *NOVIAZGO*

${p}pareja @usuario
${p}aceptar
${p}rechazar
${p}relacion
${p}terminar

💍 *MATRIMONIO*

${p}casarse
${p}si
${p}no
${p}divorciar

💕 *DETALLES DE AMOR*

${p}amor @usuario
${p}besar @usuario
${p}abrazar @usuario
${p}flores @usuario
${p}regalo @usuario
${p}cita @usuario

🎭 Historias de Cupido: juego de parejas.
💡 Podés mencionar a alguien o responder a su mensaje.`

    if (esOwner) {

      texto += `

👑 *OWNERS*

${s.ids.some(j => ownersJid().includes(j)) ? `${p}casarlos @usuario1 @usuario2\n` : ''}${p}listapareja
${p}clearship`
    }

    return responder(

      '💞 El rincón del amor',

      texto
    )
  }
}

// ============================================================
// 🔔 INICIAR AVISOS AUTOMÁTICOS
// ============================================================

handler.before = async function (m, extra = {}) {

  if (
    String(m.chat || '').endsWith('@g.us')
  ) {

    registerMarriageNotifier(
      extra.conn || this
    )
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.help = [
  'pareja',
  'aceptar',
  'rechazar',
  'terminar',
  'casarse',
  'casarlos',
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

handler.command =
  /^(pareja|aceptar|rechazar|terminar|casarse|casarlos|si|no|divorciar|relacion|amor|besar|abrazar|flores|regalo|cita|listapareja|clearship|menuparejas)$/i

handler.group = true

export default handler
