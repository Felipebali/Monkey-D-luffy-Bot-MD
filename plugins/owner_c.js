// 📂 plugins/tagallC.js
// 🔥 WHATSAPP-BOT — ROAST EDITION V2.0
// 🔤 Activador: C / c sin prefijo
// 👑 Solo ROOT OWNERS
// 👤 Mención visible aleatoria
// 🫥 Mención oculta al resto
// 🔄 Frases sin repetición consecutiva
// 🆔 Compatible con PN/LID
// 🚫 Sin citar mensajes

const lastMessage = new Map()

function cleanJid(conn, jid) {
  if (!jid) return null

  try {
    if (conn.decodeJid) {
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

async function isRootOwner(m, conn) {
  const owners = (global.owner || [])
    .map(owner => Array.isArray(owner) ? owner[0] : owner)
    .map(owner => cleanJid(conn, owner))
    .filter(Boolean)

  const senderIds = [
    m.sender,
    m.senderAlt,
    m.senderPn,
    m.key?.participant,
    m.key?.participantAlt
  ]
    .map(jid => cleanJid(conn, jid))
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

      if (owners.includes(cleanJid(conn, linked))) {
        return true
      }
    } catch {}
  }

  return false
}

// ============================================================
// 🔥 FRASES — ROAST EDITION
// ============================================================

const frases = [

  // 😂 DESCANSOS PERSONALES

  `😂 {user}, si la boludez pagara impuestos, Uruguay no tendría deuda externa.`,

  `🧠 {user}, ¿qué carajo pasó? ¿Te instalaron el cerebro sin conexión a internet?`,

  `💀 {user}, tenés menos futuro como comediante que un mimo por teléfono.`,

  `🤡 {user}, devolvé el traje, que el circo abre a las ocho.`,

  `📉 {user}, tu chamuyo cotiza más bajo que una moneda de chocolate.`,

  `😂 {user}, sos capaz de perder una discusión contra el contestador automático.`,

  `🪫 {user}, cargá las neuronas, la puta madre, que estamos esperando.`,

  `📢 {user}, dejá de romper las pelotas y contá algo interesante.`,

  `🧠 {user}, pensá tranquilo. Tenemos todo el puto día.`,

  `🤖 {user}, hasta el bot necesita reiniciarse después de escuchar tus ocurrencias.`,

  // 💘 CHAMUYO Y ROMANCE

  `💘 {user}, con ese chamuyo no conquistás ni al asistente de Google.`,

  `😂 {user}, preparaste tanto la declaración de amor que terminó venciendo el plazo.`,

  `📱 {user}, mandaste un hola y ya estás eligiendo los nombres de los gurises. Pará un poco, carajo.`,

  `💍 {user}, primero conseguí una cita y después organizá el casamiento, la puta madre.`,

  `💀 {user}, tu estrategia de conquista parece un tutorial de YouTube sin audio.`,

  `💌 {user}, dejá de mandar indirectas, que ni el GPS entiende adónde querés llegar.`,

  `🌹 {user}, compraste flores y terminaste decorando el escritorio. Tremenda inversión.`,

  `😂 {user}, Cupido te pidió que dejaras de romperle las pelotas.`,

  `📲 {user}, soltá el celular, que actualizar el chat cada dos segundos no acelera las respuestas.`,

  `🎭 {user}, menos novela romántica y más salir a tomar unos mates.`,

  // 🇺🇾 HUMOR URUGUAYO

  `🧉 {user}, cebate un mate y dejá de decir boludeces por cinco minutos.`,

  `😂 {user}, tenés menos organización que un asado improvisado sin parrilla.`,

  `🍺 {user}, traé la cerveza y dejate de romper los huevos.`,

  `🚨 {user}, se te fue el bondi de las buenas ideas, la puta madre.`,

  `🧉 {user}, hasta el mate lavado tiene más energía que vos un lunes.`,

  `🥩 {user}, no te hagas el asador profesional si todavía estás peleando con el fuego.`,

  `📢 {user}, mové el culo y organizá el próximo asado, carajo.`,

  `😂 {user}, dejá el chamuyo para la feria y aparecé con los bizcochos.`,

  `⚽ {user}, tenés más excusas que un cuadro que perdió cinco a cero.`,

  `🍻 {user}, menos promesas y más pagar la próxima ronda, la puta madre.`,

  // 🤪 HUMOR ABSURDO

  `🦆 {user}, un pato acaba de solicitar formalmente que le devuelvas sus ideas.`,

  `🥔 {user}, una papa te desafió al ajedrez. No te pongas nervioso.`,

  `📡 {user}, la NASA pregunta qué mierda estás intentando comunicar.`,

  `🚪 {user}, entraste a una habitación y te olvidaste hasta del argumento.`,

  `🐒 {user}, el zoológico quiere contratarte para organizar las reuniones.`,

  `🍞 {user}, hasta una tostadora tiene un plan más claro para esta noche.`,

  `🛒 {user}, fuiste a comprar pan y volviste con tres boludeces y sin pan.`,

  `🧦 {user}, explicame cómo carajo desaparecen tus medias si vivís en la misma casa.`,

  `🛰️ {user}, Houston, tenemos un quilombo y aparentemente vos lo organizaste.`,

  `🦖 {user}, los dinosaurios se extinguieron esperando que terminaras de contar el chiste.`,

  // 🔥 SARCASMO

  `🏆 {user}, felicitaciones por desbloquear el logro de complicar lo que era sencillo.`,

  `📋 {user}, el comité de boludeces solicita una explicación por escrito.`,

  `⚖️ {user}, quedás condenado a pagar una ronda por semejante comentario.`,

  `🎬 {user}, cortá el drama, que Netflix todavía no compró los derechos.`,

  `📉 {user}, tu plan tenía tantas posibilidades que hasta la calculadora se rindió.`,

  `🚔 {user}, control de excusas. Presentá documentación, carajo.`,

  `📢 {user}, dejá de vender humo, que ya saltó la alarma de incendios.`,

  `💸 {user}, si cobráramos por cada boludez que decís, hoy comíamos asado.`,

  `🎓 {user}, acabás de recibir un diploma en complicaciones innecesarias.`,

  `😂 {user}, qué manera de hacer quilombo por una pavada, la puta madre.`,

  // ☠️ REMATES

  `💀 {user}, cerrá el tutorial de cómo hacerse el interesante, que no está funcionando.`,

  `🎪 {user}, el espectáculo terminó. Podés devolver el micrófono.`,

  `🔥 {user}, bajá un cambio, que estás discutiendo hasta con las comas.`,

  `😂 {user}, no te hagas el misterioso si contás toda tu vida en cinco audios.`,

  `📱 {user}, mandaste siete minutos de audio para decir una sola boludez.`,

  `🚨 {user}, se declara emergencia nacional por exceso de quilombo.`,

  `🧉 {user}, tomate un mate antes de organizar otra reunión que nadie pidió.`,

  `🤡 {user}, el grupo te agradece por mantener viva la industria del entretenimiento.`,

  `💥 {user}, ¿quién carajo te dio permiso para improvisar semejante plan?`,

  `😂 {user}, apagá y prendé de nuevo, que hoy arrancaste con errores.`

]

// ============================================================
// ⚙️ HANDLER
// ============================================================

const handler = async (m, { conn, groupMetadata }) => {
  try {
    if (!m.isGroup) return

    const texto = String(m.text || '').trim()

    if (!/^c$/i.test(texto)) return

    if (!(await isRootOwner(m, conn))) return

    const participantes = [
      ...new Set(
        (groupMetadata?.participants || [])
          .map(p => cleanJid(conn, p.id || p.jid))
          .filter(Boolean)
      )
    ]

    if (participantes.length < 2) return

    // 🎲 USUARIO ALEATORIO

    const usuarioAzar =
      participantes[
        Math.floor(Math.random() * participantes.length)
      ]

    const user = `@${usuarioAzar.split('@')[0]}`

    // 🫥 MENCIONES OCULTAS

    const mencionesOcultas = participantes.filter(
      jid => jid !== usuarioAzar
    )

    // 🔄 EVITAR REPETIR LA ÚLTIMA FRASE

    const ultima = lastMessage.get(m.chat)

    const disponibles = frases.filter(
      frase => frase !== ultima
    )

    const frase =
      disponibles[
        Math.floor(Math.random() * disponibles.length)
      ]

    const mensaje = frase.replace(/\{user\}/g, user)

    // 📢 ENVIAR SIN CITAR

    await conn.sendMessage(m.chat, {
      text: mensaje,
      mentions: [
        usuarioAzar,
        ...mencionesOcultas
      ]
    })

    // 💾 GUARDAR FRASE ORIGINAL

    lastMessage.set(m.chat, frase)

    // 🧹 CONTROL DE MEMORIA

    while (lastMessage.size > 1000) {
      lastMessage.delete(
        lastMessage.keys().next().value
      )
    }

  } catch (error) {
    console.error('[TAGALL C]', error.message)
  }
}

handler.customPrefix = /^\s*c\s*$/i
handler.command = new RegExp()
handler.group = true

export default handler
