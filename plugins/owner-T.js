// 📂 plugins/tagallT.js
// 🦌 WHATSAPP-BOT — CORNUDOS V2.0 ULTRA ROAST
// 🔤 Activador: T / t sin prefijo
// 👑 Solo ROOT OWNERS
// 👤 Mención visible aleatoria
// 🫥 Mención oculta al resto
// 🔄 Ciclo de frases sin repetición
// 🆔 Soporte PN/LID
// 🚫 Sin citar mensajes

import { randomInt } from 'node:crypto'

const memoria = new Map()
const procesando = new Set()

const CONFIG = {
  maxGrupos: 1000,
  intervalo: 15000,
  pausa429: 15 * 60 * 1000
}

let pausaHasta = 0

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES
// ============================================================

function normalizeJid(jid, conn) {
  if (!jid) return null

  try {
    if (conn?.decodeJid) {
      jid = conn.decodeJid(jid)
    }
  } catch {}

  jid = String(jid)
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') + '@s.whatsapp.net'
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : null
}

// ============================================================
// 👑 VERIFICAR ROOT OWNERS
// ============================================================

async function isRootOwner(m, conn) {
  const owners = (global.owner || [])
    .map(owner => Array.isArray(owner) ? owner[0] : owner)
    .map(owner => normalizeJid(owner, conn))
    .filter(Boolean)

  if (!owners.length) return false

  const senderIds = [
    m.sender,
    m.senderAlt,
    m.senderPn,
    m.key?.participant,
    m.key?.participantAlt
  ]
    .map(jid => normalizeJid(jid, conn))
    .filter(Boolean)

  if (senderIds.some(jid => owners.includes(jid))) {
    return true
  }

  const mapping = conn.signalRepository?.lidMapping

  if (!mapping) return false

  for (const jid of senderIds) {
    try {
      const linked = jid.endsWith('@lid')
        ? await mapping.getPNForLID?.(jid)
        : await mapping.getLIDForPN?.(jid)

      if (owners.includes(normalizeJid(linked, conn))) {
        return true
      }
    } catch {}
  }

  return false
}

// ============================================================
// 🦌 FRASES ULTRA ROAST
// ============================================================

const frases = [

  // 💔 AMOR Y CORNAMENTAS

  `🦌 {user}, Cupido te regaló un arco, dos flechas y un par de cuernos de la puta madre.`,

  `😂 {user}, vos buscando el amor y Papá Noel buscando tu currículum.`,

  `💍 {user}, si algún día te casás, pedí que el salón tenga puertas altas.`,

  `💘 {user}, menos declaraciones románticas y más presupuesto para el casco.`,

  `🦌 {user}, el amor es complicado, pero encontrar un sombrero para semejantes cuernos es peor.`,

  `📢 {user}, traé a tu novia o novio al congreso de cornudos. Hay promoción para parejas.`,

  `😂 {user}, tu próxima cita tiene que ser al aire libre. No queremos daños estructurales.`,

  `💔 {user}, Cupido mandó la flecha y terminó enganchada en una cornamenta.`,

  `💍 {user}, para el casamiento precisás dos anillos y un permiso de construcción.`,

  `🦌 {user}, dejá de romper las pelotas con el romanticismo y vení a la reunión de renos.`,

  // 📡 CORNUDOS TECNOLÓGICOS

  `📡 {user}, levantá los cuernos, carajo, que se cortó el internet.`,

  `🛰️ {user}, la NASA quiere alquilarte las astas para comunicarse con Marte.`,

  `📶 {user}, con semejante cornamenta podés mandar a la mierda la factura del WiFi.`,

  `🤖 {user}, actualización completada: cornamenta V9.0 Ultra Premium.`,

  `😂 {user}, tenés señal 5G directamente en la cabeza, qué hijo de puta.`,

  `📡 {user}, girá un poquito a la izquierda, cornudo, que estamos captando canales argentinos.`,

  `🔋 {user}, tus cuernos vienen con Bluetooth, carga rápida y garantía extendida.`,

  `🛰️ {user}, dejá de moverte, pelotudo, que perdemos la señal satelital.`,

  `📺 {user}, acercate a la ventana, que queremos mirar el partido sin pagar cable.`,

  `💻 {user}, error 404: casco compatible con semejante cornamenta no encontrado.`,

  // 🎄 RENOS Y ZOOLÓGICO

  `🎄 {user}, Papá Noel pregunta qué mierda hacés en WhatsApp en horario laboral.`,

  `🦌 {user}, devolvé el trineo, carajo, que se acerca Navidad.`,

  `😂 {user}, con esos cuernos no precisás disfraz para Halloween.`,

  `🚨 {user}, se escapó un reno del zoológico. Presentá documentación.`,

  `🎅 {user}, dejá de hacerte el boludo y ponete adelante del trineo.`,

  `🐂 {user}, el toro de la estancia acaba de pedirte consejos de estética.`,

  `🦌 {user}, no te metas en el monte, que después no sabemos distinguirte de los árboles.`,

  `😂 {user}, hasta los alces están preguntando qué carajo comés para desarrollar semejantes astas.`,

  `🎄 {user}, felicitaciones por ascender a gerente general de los renos.`,

  `🦌 {user}, vení a pastar con los demás cornudos y dejate de joder.`,

  // 🇺🇾 DESCANSOS URUGUAYOS

  `🧉 {user}, cebate un mate y acomodate los cuernos, la puta madre.`,

  `🍺 {user}, dejá de rascarte las pelotas y organizá el asado de los cornudos.`,

  `😂 {user}, entrá de costado, animal, que recién pintamos la puerta.`,

  `📢 {user}, mové el culo y convocá a la manga de renos del grupo.`,

  `🥩 {user}, con semejantes astas podemos colgar toda la carne del asado.`,

  `🚍 {user}, el guarda del bondi pregunta si tus cuernos pagan boleto aparte.`,

  `🦌 {user}, qué manera de ocupar espacio al pedo con semejante cornamenta.`,

  `🍻 {user}, la próxima ronda la paga el sindicato de cornudos. Organizate, carajo.`,

  `⚽ {user}, no cabecees la pelota, pelotudo, que la vas a pinchar.`,

  `🧉 {user}, hasta la bombilla del mate tiene menos curvas que tus cuernos.`,

  // 👑 PREMIOS Y CARGOS

  `🏆 {user}, ganador del Balón de Oro de la Cornamenta.`,

  `👑 {user}, presidente vitalicio de la República Oriental de los Cornudos.`,

  `🎓 {user}, licenciado en romanticismo y doctorado en ingeniería de astas.`,

  `🏛️ {user}, ministro de Cornamentas y secretario de Asuntos Románticos.`,

  `🥇 {user}, medalla de oro en salto de obstáculos con cuernos.`,

  `📜 {user}, tu certificado de cornudo honorario ya está listo. Pasá a retirarlo.`,

  `⚖️ {user}, el tribunal supremo de los renos te declara patrimonio nacional.`,

  `🎖️ {user}, ascendido a comandante de la brigada de cornudos.`,

  `🏆 {user}, récord Guinness por hacer entrar semejante cornamenta en una foto de perfil.`,

  `👑 {user}, asumí tu cargo, carajo. La asociación de renos necesita liderazgo.`,

  // ☠️ REMATES ZARPADOS

  `🚧 {user}, necesitás permiso municipal para circular con esa estructura en la cabeza.`,

  `💀 {user}, comprate un casco industrial, la puta madre. El común ya no sirve.`,

  `😂 {user}, no te acerques al ventilador, que vamos a terminar sin techo.`,

  `🚁 {user}, controlá esos cuernos, que estás interfiriendo con el tráfico aéreo.`,

  `🦌 {user}, con semejantes astas podés abrir una empresa de antenas.`,

  `⚠️ {user}, agachate, carajo, que el seguro no cubre daños por cornamentas.`,

  `🪚 {user}, la ferretería pregunta si necesitás una motosierra o directamente una excavadora.`,

  `📢 {user}, dejá de hacer quilombo, que tus cuernos ya tienen código postal propio.`,

  `💀 {user}, hasta el arquitecto renunció cuando le pediste una puerta a medida.`,

  `🦌 {user}, cerrá Tinder y abrí una cuenta en Renos Unidos, la puta madre.`

]

// ============================================================
// 🔀 MEZCLAR FRASES
// ============================================================

function mezclar(array) {
  const copia = [...array]

  for (let i = copia.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)

    ;[copia[i], copia[j]] = [copia[j], copia[i]]
  }

  return copia
}

// ============================================================
// 💾 MEMORIA INDEPENDIENTE POR GRUPO
// ============================================================

function obtenerEstado(chat) {
  if (!memoria.has(chat)) {
    memoria.set(chat, {
      pendientes: mezclar(frases),
      ultimaFrase: null,
      ultimoUsuario: null,
      ultimoEnvio: 0
    })
  }

  const estado = memoria.get(chat)

  // Actualizar posición para conservar grupos recientes.
  memoria.delete(chat)
  memoria.set(chat, estado)

  while (memoria.size > CONFIG.maxGrupos) {
    memoria.delete(memoria.keys().next().value)
  }

  return estado
}

// ============================================================
// 🎲 ELEGIR FRASE SIN REPETIR
// ============================================================

function obtenerFrase(estado) {
  if (!estado.pendientes.length) {
    estado.pendientes = mezclar(frases)

    // Evitar repetir al comenzar otro ciclo.
    if (
      estado.pendientes.length > 1 &&
      estado.pendientes[0] === estado.ultimaFrase
    ) {
      const primera = estado.pendientes.shift()
      estado.pendientes.push(primera)
    }
  }

  return estado.pendientes[0]
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn, groupMetadata }) => {
  if (!m.isGroup) return

  const texto = String(m.text || '').trim()

  if (!/^t$/i.test(texto)) return

  if (Date.now() < pausaHasta) return

  if (procesando.has(m.chat)) return

  procesando.add(m.chat)

  try {
    if (!(await isRootOwner(m, conn))) return

    const estado = obtenerEstado(m.chat)

    // 🛡️ ANTISPAM
    if (
      Date.now() - estado.ultimoEnvio <
      CONFIG.intervalo
    ) {
      return
    }

    // 👥 PARTICIPANTES
    const participantes = [
      ...new Set(
        (groupMetadata?.participants || [])
          .map(p => normalizeJid(p.id || p.jid, conn))
          .filter(Boolean)
      )
    ]

    if (participantes.length < 2) return

    // 🤖 EXCLUIR AL BOT DEL SORTEO
    const botIds = [
      conn.user?.id,
      conn.user?.lid,
      conn.user?.phoneNumber
    ]
      .map(jid => normalizeJid(jid, conn))
      .filter(Boolean)

    let candidatos = participantes.filter(
      jid => !botIds.includes(jid)
    )

    if (!candidatos.length) return

    // 🔄 EVITAR REPETIR USUARIO
    if (candidatos.length > 1) {
      candidatos = candidatos.filter(
        jid => jid !== estado.ultimoUsuario
      )
    }

    const usuarioAzar =
      candidatos[randomInt(candidatos.length)]

    const usuario = `@${usuarioAzar.split('@')[0]}`

    // 🫥 MENCIONES OCULTAS
    const mencionesOcultas = participantes.filter(
      jid =>
        jid !== usuarioAzar &&
        !botIds.includes(jid)
    )

    // 🦌 FRASE SIN REPETICIÓN
    const frase = obtenerFrase(estado)

    const mensaje = frase.replace(
      /\{user\}/g,
      usuario
    )

    // 📢 ENVIAR SIN CITAR
    await conn.sendMessage(m.chat, {
      text: mensaje,
      mentions: [
        usuarioAzar,
        ...mencionesOcultas
      ]
    })

    // 💾 GUARDAR ÚNICAMENTE SI SE ENVIÓ
    estado.pendientes.shift()
    estado.ultimaFrase = frase
    estado.ultimoUsuario = usuarioAzar
    estado.ultimoEnvio = Date.now()

  } catch (error) {
    const detalle = [
      error?.message,
      error?.status,
      error?.statusCode,
      error?.output?.statusCode
    ].join(' ')

    if (
      /\b429\b|rate[-_ ]?overlimit|rate limit|too many requests/i
        .test(detalle)
    ) {
      pausaHasta = Date.now() + CONFIG.pausa429
    }

    console.error('[TAGALL T]', error.message)

  } finally {
    procesando.delete(m.chat)
  }
}

handler.customPrefix = /^\s*t\s*$/i
handler.command = new RegExp()
handler.group = true

export default handler
