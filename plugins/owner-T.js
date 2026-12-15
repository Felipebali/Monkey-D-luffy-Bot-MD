// 📂 plugins/tagallT.js
// 🦌 WHATSAPP-BOT — CORNUDOS EDITION V1.2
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

    const usuarioAzar =
      participantes[
        Math.floor(Math.random() * participantes.length)
      ]

    const usuario = `@${usuarioAzar.split('@')[0]}`

    const mencionesOcultas = participantes.filter(
      jid => jid !== usuarioAzar
    )

    // 🦌 FRASES — SIN FILTRO
    const frases = [
      `🦌 Levántense, manga de cornudos, que ${usuario} está pasando lista.`,

      `📢 ¿Dónde mierda están todos? Hay reunión de cornudos y ${usuario} preside la asamblea.`,

      `😂 Déjense de romper las pelotas y aparezcan, que empezó el festival de la cornamenta.`,

      `🚨 Atención, manga de soretes, se escaparon los renos del grupo.`,

      `🦌 Vamo arriba, cornudos de mierda, que ${usuario} inauguró la temporada de apareamiento de renos.`,

      `📡 Hay tanta cornamenta en este grupo que podemos mandar a la mierda el router.`,

      `🍻 Reunión de cornudos, pelotudos y demás especies. Traigan el mate.`,

      `🎄 Manga de hijos de puta, Papá Noel necesita recuperar sus renos.`,

      `📢 Aparezcan, carajo. ${usuario} está organizando el congreso internacional de cornudos.`,

      `🏆 Se abre oficialmente el campeonato mundial de cornamentas. Dejen de hacerse los boludos.`,

      `🦌 Qué cantidad de cuernos al pedo. Con este grupo armamos un bosque entero.`,

      `😂 Despierten, manga de desgraciados, que hasta los renos tienen más actividad.`,

      `📶 Se cayó el WiFi, la puta madre. Levanten esas cornamentas.`,

      `🚔 Control policial de cuernos. Circulen de a uno, manga de animales.`,

      `🍺 Dejen de rascarse las pelotas. Hay asamblea de cornudos anónimos.`,

      `⚠️ Entren de costado, carajo, que con tantos cuernos no pasan por la puerta.`,

      `🛰️ La NASA llamó. Necesita las antenas de este grupo de cornudos.`,

      `📋 ${usuario} convoca al sindicato de cornudos. No falten, manga de vagos.`,

      `🔥 ¿Qué mierda hacen tan callados? Esto parece un cementerio de renos.`,

      `🦌 Vengan a fichar, manga de cornudos, que la dignidad ya fichó salida.`,

      `🎓 Bienvenidos a la facultad de cornamentas avanzadas. Acá nadie se salva.`,

      `📢 Se terminó la siesta, manga de pelotudos. Arranca la reunión de renos.`,

      `😂 Hay más cuernos que neuronas en este bendito grupo.`,

      `🚨 Alerta nacional: concentración excesiva de cornamentas y boludeces.`,

      `👑 ${usuario} declara inaugurada la república independiente de los cornudos.`,

      `🦌 Muevan el culo, renos de mierda, que el grupo está más muerto que un lunes.`,

      `📡 Con semejante cantidad de cuernos podemos captar hasta los canales de Marte.`,

      `🍻 Vengan todos, manga de atorrantes. Hoy se festeja el día internacional del cornudo.`,

      `💀 Qué silencio de mierda. ¿Se fueron todos a lustrar los cuernos?`,

      `🦌 ¡Presentes, carajo! Que empiece el quilombo en el zoológico.`
    ]

    const mensaje =
      frases[Math.floor(Math.random() * frases.length)]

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
