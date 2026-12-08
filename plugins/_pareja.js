
// 📂 plugins/_pareja.js
// 💞 PAREJAS ULTRA V2.3 — ROMANTIC EDITION
// 🤖 WHATSAPP-BOT
// ✅ Node.js 24
// ✅ PN/LID — Menciones y citas
// ✅ Sin operadores de asignación modernos

import fs from 'node:fs'
import path from 'node:path'
import { randomInt } from 'node:crypto'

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

const file = path.join(
  './database',
  'parejas.json'
)

fs.mkdirSync(path.dirname(file), {
  recursive: true
})

if (!fs.existsSync(file)) {
  fs.writeFileSync(file, '{}')
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function loadDB() {
  const db = JSON.parse(
    fs.readFileSync(file, 'utf8')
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
    file + '.tmp',
    JSON.stringify(db, null, 2)
  )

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
  amor: 0
})

// ============================================================
// 🆔 IDENTIDADES PN/LID
// ============================================================

function normalizarId(
  valor,
  dominio = 's.whatsapp.net'
) {
  let j = String(valor || '')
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
    idsParticipante(p).some(j =>
      ids.includes(j)
    )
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
// 👤 DETECTAR USUARIO COMO EN MUTE
// ============================================================

function obtenerObjetivo(m) {
  const ctxs = [
    m.msg?.contextInfo,
    m.message?.extendedTextMessage?.contextInfo,
    m.contextInfo
  ].filter(Boolean)

  // Prioridad de la mención.

  const mencion = idsUnicos(
    m.mentionedJid || [],
    ctxs.flatMap(c => c.mentionedJid || [])
  )[0]

  if (mencion) return [mencion]

  // Si no hay mención, utilizar la cita.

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
    ]
      .filter(Boolean)
      .some(j => j !== m.chat)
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
// 🔄 VINCULAR PN Y LID
// ============================================================

async function resolverParticipante(
  conn,
  miembros,
  refs
) {
  let ids = comprobar(idsUnicos(refs))

  if (!ids.length) {
    return {
      ids,
      jid: null
    }
  }

  let p = buscarParticipante(miembros, ids)

  ids = comprobar(
    idsUnicos(ids, idsParticipante(p))
  )

  if (ids.length === 1) {
    const mapping =
      conn.signalRepository?.lidMapping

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
          await conTimeout(
            () => mapping[metodo](ids[0])
          ),
          dominio
        )
      }

    } catch {}

    if (alt.endsWith('@' + dominio)) {
      ids = comprobar(
        idsUnicos(ids, alt)
      )
    }
  }

  p = buscarParticipante(miembros, ids) || p

  ids = comprobar(
    idsUnicos(ids, idsParticipante(p))
  )

  return {
    ids,
    jid: normalizarId(p?.id || p?.jid) || ids[0]
  }
}

function buscarUsuario(db, jid) {
  if (!normalizarId(jid)) return null

  return Object.hasOwn(db, jid)
    ? jid
    : Object.keys(db).find(
        k => mismoJid(k, jid)
      ) || null
}

function resolverClave(db, identidad) {
  const encontrados = Object.keys(db).filter(
    k => identidad.ids.some(
      j => mismoJid(j, k)
    )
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
  ).map(o => Array.isArray(o) ? o[0] : o)
)

// ============================================================
// 💗 UTILIDADES
// ============================================================

const elegir = a =>
  a[randomInt(a.length)]

const box = (titulo, texto) =>
  `*${titulo}*\n\n${texto}`

const tag = j =>
  '@' + normalizarId(j).split('@')[0]

function tiempo(ms) {
  ms = Math.max(0, Number(ms) || 0)

  const d = Math.floor(ms / 86400000)
  const h = Math.floor(ms / 3600000) % 24
  const m = Math.floor(ms / 60000) % 60

  return `${d}d, ${h}h y ${m}min`
}

const estaCasado = u => Boolean(
  u &&
  (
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
// 💕 ACCIONES ROMÁNTICAS
// ============================================================

const ACCIONES = {

  pareja: {
    emoji: '💌',
    intento: 'pedirle noviazgo a'
  },

  amor: {
    emoji: '❤️',
    intento: 'declararle su amor a',
    frase: 'le abrió su corazón a',
    puntos: 10
  },

  besar: {
    emoji: '😘',
    intento: 'besar a',
    frase: 'le dio un beso lleno de cariño a',
    puntos: 5
  },

  abrazar: {
    emoji: '🫂',
    intento: 'abrazar a',
    frase: 'abrazó fuerte a',
    puntos: 3
  },

  flores: {
    emoji: '💐',
    intento: 'regalarle flores a',
    frase: 'le regaló un hermoso ramo de flores a',
    puntos: 15
  },

  regalo: {
    emoji: '🎁',
    intento: 'darle un regalo a',
    frase: 'sorprendió con un regalo a',
    puntos: 20
  },

  cita: {
    emoji: '🌹',
    intento: 'invitar a salir a',
    frase: 'invitó a una cita romántica a',
    puntos: 25
  }
}

// ============================================================
// 💌 FRASES ROMÁNTICAS
// ============================================================

const FRASES_AMOR = [
  'Qué lindo tener a alguien con quien compartir estos momentos. 💗',
  'Los pequeños detalles hacen la diferencia.',
  'Que nunca les falten abrazos ni motivos para sonreír.',
  'Un poquito más de amor para esta linda pareja.',
  'Ojalá sigan eligiéndose todos los días.',
  'Hay momentos que se quedan para siempre. 🤍'
]

const TITULOS_NOVIOS = [
  '👀 ¡Atención, parejita!',
  '💘 Cupido tiene algo que contar',
  '💞 Corazones ocupados'
]

const TITULOS_CASADOS = [
  '💍 ¡Atención, matrimonio!',
  '👀 Cupido vio algo',
  '💒 Un corazón comprometido'
]

const FRASES_ALERTA = [
  'Cupido se metió en el medio. 🤭',
  'Parece que ese corazón ya tiene compañía.',
  'El amor tiene sus vueltas.'
]

const FRASES_CASADOS = [
  'Ese anillo sigue puesto. 💍',
  'Hay promesas que siguen en pie.',
  'Cupido se acordó de la boda.'
]

// ============================================================
// 🔔 AVISO AUTOMÁTICO DE MATRIMONIO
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

      for (const [id, u] of Object.entries(db)) {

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

        const llave = [id, otro]
          .sort()
          .join('|')

        if (vistas.has(llave)) continue

        vistas.add(llave)

        const fecha = Number(u.relacionFecha)

        if (
          !Number.isFinite(fecha) ||
          fecha <= 0 ||
          Date.now() - fecha < TRES_DIAS
        ) continue

        if (
          (
            u.avisoCasarseEnviado &&
            u.avisoCasarseEnviadoEn
          ) ||
          (
            b.avisoCasarseEnviado &&
            b.avisoCasarseEnviadoEn
          )
        ) continue

        const grupo =
          u.grupoRelacion ||
          b.grupoRelacion

        if (
          !String(grupo || '').endsWith('@g.us')
        ) continue

        try {
          const actual = loadDB()

          const vigente = (a, b) =>
            a &&
            b &&
            mismoJid(a.pareja, otro) &&
            mismoJid(b.pareja, id) &&
            Number(a.relacionFecha) === fecha &&
            !estaCasado(a) &&
            !estaCasado(b)

          if (
            !vigente(actual[id], actual[otro]) ||
            (
              actual[id].avisoCasarseEnviado &&
              actual[id].avisoCasarseEnviadoEn
            ) ||
            (
              actual[otro].avisoCasarseEnviado &&
              actual[otro].avisoCasarseEnviadoEn
            )
          ) continue

          await c.sendMessage(grupo, {

            text: box(
              '💍 ¡Ya pueden casarse!',

`${tag(id)} ❤️ ${tag(otro)}

¡Ya llevan ${CONFIG.diasMatrimonio} días de novios! Si quieren dar el siguiente paso, llegó el momento. 🥹

💐 *.casarse* — Proponer matrimonio
❤️ *.si* — Aceptar
🤍 *.no* — Rechazar`

            ),

            mentions: idsUnicos(id, otro)
          })

          const nuevo = loadDB()

          if (vigente(nuevo[id], nuevo[otro])) {

            for (const k of [id, otro]) {
              nuevo[k].avisoCasarseEnviado = true

              nuevo[k].avisoCasarseEnviadoEn =
                Date.now()
            }

            saveDB(nuevo)
          }

        } catch (e) {
          if (CONFIG.debug) {
            console.warn(
              '[PAREJAS]',
              e.message
            )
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
// 💞 HANDLER PRINCIPAL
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

  command = String(command || '')
    .toLowerCase()

  const p = usedPrefix || '.'

  let miembros =
    Array.isArray(participants) &&
    participants.length

      ? participants

      : groupMetadata?.participants || []

  let s, t, db, sender, target

  // ==========================================================
  // 👤 IDENTIFICAR EMISOR Y OBJETIVO
  // ==========================================================

  try {

    if (
      !Array.isArray(miembros) ||
      !miembros.length
    ) {
      const meta = await conTimeout(
        () => conn.groupMetadata(m.chat),
        5000
      ).catch(() => null)

      miembros = Array.isArray(meta?.participants)
        ? meta.participants
        : []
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

    db = loadDB()

    sender = resolverClave(db, s)
    target = resolverClave(db, t)

  } catch (e) {
    if (CONFIG.debug) {
      console.warn('[PAREJAS]', e.message)
    }

    return m.reply(
      '⚠️ No pude identificar correctamente a la persona. Probá mencionándola o citando su mensaje.'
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
  // 💾 OBTENER USUARIO — SINTAXIS CORREGIDA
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

  // Conservar las relaciones antiguas.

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

      const accion = ACCIONES[command]

      const avisos = []

      const menciones = [
        sender,
        target
      ]

      if (ocupadoB) {
        avisos.push(

`${tag(b.parejaId)}, ${tag(sender)} intentó ${accion.intento} ${tag(target)}, ${b.casados
  ? 'la persona con la que te casaste'
  : 'tu pareja'}.`

        )

        menciones.push(b.parejaId)
      }

      if (ocupadoA) {
        avisos.push(

`${tag(a.parejaId)}, tu pareja ${tag(sender)} intentó ${accion.intento} ${tag(target)}.`

        )

        menciones.push(a.parejaId)
      }

      avisos.push(
        '💞 La acción no se realizó. Recuerden que esto es solo un juego.'
      )

      if (CONFIG.frasesAleatorias) {

        avisos.push(
          `_${elegir(
            casados
              ? FRASES_CASADOS
              : FRASES_ALERTA
          )}_`
        )
      }

      return responder(

        elegir(
          casados
            ? TITULOS_CASADOS
            : TITULOS_NOVIOS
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

    return responder(

      '💌 Una pregunta especial',

`${tag(target)}, ${tag(sender)} quiere saber si te animás a empezar una linda historia juntos. 🥹

¿Querés ser su pareja?

💗 *${p}aceptar* — Sí, quiero
🤍 *${p}rechazar* — No, gracias`,

      [sender, target]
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

      return responder(

        '🤍 Una respuesta sincera',

`${tag(sender)} decidió no aceptar la propuesta de ${tag(otro)}.

No siempre sentimos lo mismo, y está bien.`,

        [sender, otro]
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
        amor: 0
      })

      delete a.avisoCasarseEnviadoEn

      limpiarPropuestas(a)
    }

    saveDB(db)

    return responder(

      '💞 ¡Ahora son novios!',

`${tag(sender)} ❤️ ${tag(otro)}

¡Que este sea el comienzo de muchos momentos lindos juntos! 🥹

💍 En ${CONFIG.diasMatrimonio} días podrán casarse.`,

      [sender, otro]
    )
  }

  // ==========================================================
  // 💑 CONSULTAR RELACIÓN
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

⏳ Juntos: ${u.relacionFecha
  ? tiempo(ahora - Number(u.relacionFecha))
  : 'Desconocido'}

❤️ Puntos de amor: ${Number(u.amor || 0)}

🛡️ Protección de pareja: ${CONFIG.alertasRomanticas
  ? 'Activa'
  : 'Inactiva'}`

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

    return responder(

      '💍 ¿Querés casarte conmigo?',

`${tag(actual.parejaId)}, ${tag(sender)} quiere dar el siguiente paso a tu lado. 💐

❤️ *${p}si* — Sí, acepto
🤍 *${p}no* — Todavía no`,

      [sender, actual.parejaId]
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

      return responder(

        '🤍 Todo a su tiempo',

`${tag(sender)} prefiere esperar un poco más antes de casarse con ${tag(otro)}.

💞 Siguen siendo novios.`,

        [sender, otro]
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

    for (const a of [
      u,
      actual.pareja
    ]) {

      a.estado = 'casados'
      a.matrimonioFecha = ahora

      limpiarPropuestas(a)
    }

    saveDB(db)

    return responder(

      '💒 ¡Que vivan los recién casados!',

`${tag(sender)} 💍 ${tag(otro)}

Hoy comienza una nueva etapa de su historia. Que nunca les falten amor, risas y ganas de seguir juntos. 🥹💐`,

      [sender, otro]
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

    return responder(

      '💔 Una historia llega a su fin',

`${tag(sender)} y ${tag(actual.parejaId)} han terminado su noviazgo.

🤍 Ahora ambos están solteros.`,

      [sender, actual.parejaId]
    )
  }

  // ==========================================================
  // 💔 DIVORCIAR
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

    return responder(

      '💔 Un nuevo capítulo',

`${tag(sender)} y ${tag(actual.parejaId)} ya no están casados.

💑 Todavía siguen como novios.

Para terminar el noviazgo, usá *${p}terminar*.`,

      [sender, actual.parejaId]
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

    return responder(

      `${accion.emoji} Un momento para los dos`,

`${tag(sender)} ${accion.frase} ${tag(target)}.

❤️ +${accion.puntos} puntos de amor
💗 Total: ${actual.usuario.amor}${
  CONFIG.frasesAleatorias
    ? `\n\n_${elegir(FRASES_AMOR)}_`
    : ''
}`,

      [sender, target]
    )
  }

  // ==========================================================
  // 👑 LISTA Y REINICIO — SOLO OWNERS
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

    // Reiniciar todas las relaciones.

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
⏳ Juntos: ${r.usuario.relacionFecha
  ? tiempo(ahora - Number(r.usuario.relacionFecha))
  : 'Desconocido'}
🛡️ Protección: ${CONFIG.alertasRomanticas
  ? 'Activa'
  : 'Inactiva'}`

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

💡 Podés mencionar a alguien o responder a su mensaje.`

    if (esOwner) {

      texto += `

👑 *OWNERS*

${p}listapareja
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
  /^(pareja|aceptar|rechazar|terminar|casarse|si|no|divorciar|relacion|amor|besar|abrazar|flores|regalo|cita|listapareja|clearship|menuparejas)$/i

handler.group = true

export default handler
