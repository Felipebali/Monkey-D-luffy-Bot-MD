// 📂 plugins/tagallT.js
// 🦌 WHATSAPP-BOT — CORNUDOS EDITION V1.3
// 🔤 Activador: T o t sin prefijo
// 🔐 Solo ROOT OWNERS
// 👤 Descanso personalizado aleatorio
// 🫥 Mención oculta al resto
// 🚫 Sin citar el mensaje original

function getRootOwners() {
  return (global.owner || [])
    .map(owner => {
      if (Array.isArray(owner)) owner = owner[0]

      if (typeof owner !== 'string' && typeof owner !== 'number') {
        return null
      }

      const number = String(owner).replace(/[^0-9]/g, '')

      return number || null
    })
    .filter(Boolean)
}

function normalizeJid(jid, conn) {
  if (!jid) return null

  try {
    if (conn?.decodeJid) {
      jid = conn.decodeJid(jid)
    }
  } catch {}

  return String(jid).trim()
}

function isRootOwner(m, conn) {
  const owners = getRootOwners()
  const sender = normalizeJid(m.sender, conn)

  if (!sender) return false

  const senderNumber = sender
    .split('@')[0]
    .replace(/[^0-9]/g, '')

  return owners.includes(senderNumber)
}

let handler = async (m, { conn, groupMetadata }) => {
  try {
    if (!m.isGroup) return

    if (!isRootOwner(m, conn)) return

    const texto = String(m.text || '').trim()

    if (!/^t$/i.test(texto)) return

    const participantes = (groupMetadata?.participants || [])
      .map(p => {
        if (!p?.id) return null
        return normalizeJid(p.id, conn)
      })
      .filter(Boolean)

    if (participantes.length < 2) return

    // 🎲 USUARIO ALEATORIO
    const usuarioAzar =
      participantes[
        Math.floor(Math.random() * participantes.length)
      ]

    const usuario = `@${usuarioAzar.split('@')[0]}`

    // 🫥 MENCIONES OCULTAS
    const mencionesOcultas = participantes.filter(
      jid => jid !== usuarioAzar
    )

    // 🦌 DESCANSOS PERSONALIZADOS
    const frases = [
      `🦌 ${usuario}, si los cuernos fueran plata, tendrías más guita que Elon Musk.`,

      `😂 ${usuario}, tu próxima cita romántica es con Papá Noel y los otros renos.`,

      `📢 Aparezcan todos, que ${usuario} necesita ayuda para lustrar semejante cornamenta.`,

      `📡 ${usuario}, levantá los cuernos, la puta madre, que no llega el WiFi.`,

      `💘 ${usuario}, tanto buscar el amor y terminaste buscando licencia de reno.`,

      `🦌 ${usuario}, cuando tengas novia o novio, acordate de dejar espacio para los cuernos.`,

      `🏆 ${usuario}, campeón mundial de cornamentas y subcampeón del amor.`,

      `😂 ${usuario}, Cupido te apuntó al corazón y terminó dibujándote dos cuernos.`,

      `🚨 ${usuario}, agachate, pelotudo, que vas a romper el marco de la puerta.`,

      `💍 ${usuario}, el día de tu casamiento vas a precisar un casco con dos agujeros.`,

      `🛰️ ${usuario}, prestale los cuernos a la NASA, no seas rata.`,

      `🦌 ${usuario}, dejá de hacerte el romántico y vení a la reunión de renos.`,

      `🍻 ${usuario}, traé a tu pareja al congreso de cornudos, que hay descuento familiar.`,

      `😂 ${usuario}, tu horóscopo dice que sos de Capricornio, pero semejantes cuernos son de alce.`,

      `🎄 ${usuario}, Papá Noel pregunta si estás soltero o disponible para tirar del trineo.`,

      `📢 ${usuario}, convocá a tus compañeros de cornamenta, carajo.`,

      `💘 ${usuario}, menos canciones románticas y más mantenimiento de astas.`,

      `🦌 ${usuario}, tenés más cuernos que un zoológico entero, la puta madre.`,

      `🚔 ${usuario}, documentación del vehículo y permiso de circulación de cornamenta.`,

      `📶 ${usuario}, con esos cuernos podés contratar internet sin router.`,

      `😂 ${usuario}, el amor será ciego, pero esos cuernos se ven desde la otra cuadra.`,

      `👑 ${usuario}, presidente de los cornudos, ministro del desamor y embajador de los renos.`,

      `💀 ${usuario}, dejá de romper las pelotas con el amor y comprate un casco.`,

      `🎓 ${usuario}, doctorado en romanticismo y maestría en cornamentas.`,

      `🦌 ${usuario}, ni con una motosierra terminamos de podar semejante bosque.`,

      `📢 ${usuario}, despertá a todos los cornudos, que empieza la asamblea.`,

      `😂 ${usuario}, con esos cuernos no necesitás pareja, necesitás permiso de construcción.`,

      `💘 ${usuario}, tu próxima declaración de amor va a tener que incluir un seguro contra cornamentas.`,

      `⚠️ ${usuario}, no te acerques al ventilador, cornudo, que vas a romper las aspas.`,

      `🦌 ${usuario}, dejá el chamuyo romántico para después y vení a pastar con los demás renos.`
    ]

    const mensaje =
      frases[Math.floor(Math.random() * frases.length)]

    // 📢 ENVIAR SIN CITAR
    await conn.sendMessage(m.chat, {
      text: mensaje,
      mentions: [
        usuarioAzar,
        ...mencionesOcultas
      ]
    })

  } catch (error) {
    console.error('[tagallT]', error.message)
  }
}

handler.customPrefix = /^\s*t\s*$/i
handler.command = new RegExp()
handler.group = true

export default handler
