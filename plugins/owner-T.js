// 📂 plugins/tagallT.js
// 🦌 WHATSAPP-BOT — CORNUDOS EDITION V1.1
// 🔤 Activador: T o t sin prefijo
// 🔐 Solo ROOT OWNERS
// 👤 Mención visible aleatoria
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

      if (!number) return null

      return number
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

    // 🔐 SOLO ROOT OWNERS
    if (!isRootOwner(m, conn)) return

    // 🔤 SOLO T O t
    const texto = String(m.text || '').trim()

    if (!/^t$/i.test(texto)) return

    // 👥 PARTICIPANTES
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

    // 🦌 FRASES DE CORNUDOS
    const frases = [
      `🦌 Atención, ${usuario} convoca a la reunión nacional de cornudos.`,

      `📡 ${usuario} tiene tanta cornamenta que capta WiFi gratis.`,

      `🏆 Felicitaciones, ${usuario} ganó el sorteo del cornudo del día.`,

      `🚨 Alerta de cornamenta: ${usuario} acaba de activar el radar.`,

      `🦌 ${usuario} fue elegido presidente honorario del club de los cornudos.`,

      `📋 ${usuario} está pasando lista en la asociación de cornudos anónimos.`,

      `👑 Todos de pie, llegó ${usuario}, rey de la cornamenta.`,

      `📢 ${usuario} convoca a todos sus compañeros de astas.`,

      `⚠️ Cuidado con las puertas, que viene ${usuario} con los cuernos recién estrenados.`,

      `🛰️ La NASA solicita prestados los cuernos de ${usuario} para mejorar su señal.`,

      `🎓 ${usuario} se acaba de graduar en ingeniería de cornamentas.`,

      `🦌 ${usuario} activó el modo reno. Reúnanse todos.`,

      `🏅 ${usuario} representa al grupo en las olimpiadas de cornudos.`,

      `📶 No funciona el internet. Que ${usuario} levante los cuernos.`,

      `🎄 ${usuario} ya está disponible para tirar del trineo de Papá Noel.`,

      `📢 Asamblea extraordinaria de cornudos dirigida por ${usuario}.`,

      `😂 ${usuario} desbloqueó el logro: cornamenta legendaria.`,

      `🏛️ ${usuario} acaba de inaugurar el sindicato de cornudos unidos.`,

      `🦌 ${usuario} tiene los cuernos en calidad Ultra HD 4K.`,

      `🚔 Control de cornamentas. ${usuario}, presente su licencia de reno.`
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
