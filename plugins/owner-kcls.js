// 📂 plugins/propietario-kicklid.js
// ⚙️ WHATSAPP-BOT — KICKLID V1.0 ULTRA
// Comandos: .kc / .ls
// Node.js 24 — Baileys ESM

const GRUPOS = Object.freeze([
  '120363416936369807@g.us',
  '120363411879032168@g.us',
  '120363431552029002@g.us',
  '120363414746978056@g.us',
  '120363433317962849@g.us',
  '120363415358827674@g.us',
  '120363415687056340@g.us'
])

let ocupado = false

const esperar = ms => new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🪪 NORMALIZAR IDENTIFICADORES
// ============================================================

function normalizar(valor) {
  if (typeof valor !== 'string') return ''

  const match = valor.trim().toLowerCase().match(
    /^(\d+)(?::\d+)?@(lid|s\.whatsapp\.net|c\.us)$/
  )

  if (!match) return ''

  const servidor = match[2] === 'c.us'
    ? 's.whatsapp.net'
    : match[2]

  return `${match[1]}@${servidor}`
}

function interpretar(valor) {
  const texto = String(valor || '').trim()

  if (/^\d+$/.test(texto)) {
    return `${texto}@lid`
  }

  if (/^\+[1-9]\d{5,14}$/.test(texto)) {
    return `${texto.slice(1)}@s.whatsapp.net`
  }

  return normalizar(texto)
}

function identidades(persona) {
  const ids = new Set()

  function agregar(valor, tipo) {
    if (typeof valor !== 'string') return

    const jid = normalizar(valor) ||
      (tipo && /^\d+$/.test(valor)
        ? `${valor}@${tipo}`
        : '')

    if (jid) ids.add(jid)
  }

  if (!persona) return ids

  if (typeof persona === 'string') {
    agregar(persona)
    return ids
  }

  agregar(persona.id)
  agregar(persona.jid)
  agregar(persona.lid, 'lid')
  agregar(persona.phoneNumber, 's.whatsapp.net')
  agregar(persona.pn, 's.whatsapp.net')

  return ids
}

function coincide(a, b) {
  return [...a].some(id => b.has(id))
}

// ============================================================
// 👑 PROTECCIÓN DE OWNERS
// ============================================================

function obtenerOwners(m, conn) {
  const ids = new Set()

  function agregar(valor) {
    if (Array.isArray(valor)) valor = valor[0]

    if (typeof valor !== 'string') return

    const limpio = valor.trim().replace(/^\+/, '')

    const jid = normalizar(limpio) ||
      (/^\d+$/.test(limpio)
        ? `${limpio}@s.whatsapp.net`
        : '')

    if (jid) ids.add(jid)
  }

  for (const lista of [global.owner, global.rowner]) {
    if (Array.isArray(lista)) {
      for (const entrada of lista) agregar(entrada)
    }
  }

  for (const id of identidades(conn.user)) ids.add(id)

  agregar(m.sender)
  agregar(m.key?.participant)
  agregar(m.key?.participantAlt)

  return ids
}

// ============================================================
// 🔄 RESOLVER PN → LID CUANDO ESTÉ DISPONIBLE
// ============================================================

async function resolverIdentidades(conn, ids) {
  const resultado = new Set(ids)

  const mapping = conn.signalRepository?.lidMapping

  if (!mapping) return resultado

  for (const jid of ids) {
    try {
      if (
        jid.endsWith('@s.whatsapp.net') &&
        typeof mapping.getLIDForPN === 'function'
      ) {
        const lid = await mapping.getLIDForPN(jid)
        const normalizado = normalizar(lid)

        if (normalizado) resultado.add(normalizado)
      }

      if (
        jid.endsWith('@lid') &&
        typeof mapping.getPNForLID === 'function'
      ) {
        const pn = await mapping.getPNForLID(jid)
        const normalizado = normalizar(pn)

        if (normalizado) resultado.add(normalizado)
      }
    } catch {
      // Continuar utilizando las identidades conocidas.
    }
  }

  return resultado
}

// ============================================================
// 🛡️ PERMISOS Y PROTECCIONES
// ============================================================

function esAdmin(participante) {
  return (
    participante?.admin === 'admin' ||
    participante?.admin === 'superadmin' ||
    participante?.admin === true ||
    participante?.isAdmin === true ||
    participante?.isSuperAdmin === true
  )
}

function ampliarConMetadata(ids, participantes) {
  const resultado = new Set(ids)

  for (const participante of participantes) {
    const aliases = identidades(participante)

    if (coincide(resultado, aliases)) {
      for (const id of aliases) resultado.add(id)
    }
  }

  return resultado
}

// ============================================================
// ☠️ EXPULSAR DE UN GRUPO
// ============================================================

async function expulsar(conn, grupo, objetivo, owners, bot) {
  try {
    const metadata = await conn.groupMetadata(grupo)

    const participantes = Array.isArray(metadata.participants)
      ? metadata.participants
      : []

    if (!participantes.length) {
      return 'error'
    }

    const botIDs = ampliarConMetadata(bot, participantes)

    const yo = participantes.find(p =>
      coincide(identidades(p), botIDs)
    )

    const encontrados = participantes.filter(p =>
      identidades(p).has(objetivo)
    )

    if (encontrados.length === 0) {
      return 'ausente'
    }

    if (encontrados.length !== 1) {
      return 'ambiguo'
    }

    const usuario = encontrados[0]

    if (!yo || !esAdmin(yo)) {
      return 'sinadmin'
    }

    const protegido = ampliarConMetadata(
      owners,
      participantes
    )

    const usuarioIDs = await resolverIdentidades(
      conn,
      identidades(usuario)
    )

    // Proteger administradores, owners y al propio bot.
    if (
      esAdmin(usuario) ||
      coincide(usuarioIDs, protegido) ||
      coincide(usuarioIDs, botIDs)
    ) {
      return 'protegido'
    }

    // Proteger al creador del grupo.
    const creador = new Set([
      normalizar(metadata.owner),
      normalizar(metadata.ownerPn)
    ].filter(Boolean))

    if (coincide(usuarioIDs, creador)) {
      return 'protegido'
    }

    // Si faltan identidades para verificar a los owners,
    // evitar una expulsión potencialmente incorrecta.
    const tienePN = [...usuarioIDs].some(id =>
      id.endsWith('@s.whatsapp.net')
    )

    const tieneLID = [...usuarioIDs].some(id =>
      id.endsWith('@lid')
    )

    const ownersSoloPN = [...protegido].some(id => {
      if (!id.endsWith('@s.whatsapp.net')) return false

      return !participantes.some(p => {
        const ids = identidades(p)

        return ids.has(id) &&
          [...ids].some(x => x.endsWith('@lid'))
      })
    })

    if (tieneLID && !tienePN && ownersSoloPN) {
      return 'noverificado'
    }

    // Usar el identificador real del participante.
    const idReal = usuario.id || usuario.jid

    if (!normalizar(idReal)) {
      return 'error'
    }

    const respuesta = await conn.groupParticipantsUpdate(
      grupo,
      [idReal],
      'remove'
    )

    const estado = Array.isArray(respuesta)
      ? respuesta[0]?.status
      : respuesta?.status

    if (String(estado) === '200') {
      return 'expulsado'
    }

    // Verificar la salida si la API no devuelve estado.
    if (estado == null) {
      const actualizado = await conn.groupMetadata(grupo)

      if (!Array.isArray(actualizado.participants)) {
        return 'error'
      }

      const sigue = actualizado.participants.some(p =>
        coincide(identidades(p), usuarioIDs)
      )

      return sigue ? 'error' : 'expulsado'
    }

    console.error(
      '[KICKLID] Expulsión rechazada:',
      grupo,
      estado
    )

    return 'error'

  } catch (error) {
    console.error(
      '[KICKLID]',
      grupo,
      error?.message || error
    )

    return 'error'
  }
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
  conn,
  args,
  command,
  usedPrefix,
  isOwner,
  isROwner
}) => {

  if (!m.isGroup) return

  const autorizado = isOwner || isROwner || m.fromMe

  if (!autorizado) {
    await conn.sendMessage(m.chat, {
      react: {
        text: '⏳',
        key: m.key
      }
    }).catch(() => {})

    return
  }

  const prefijo = usedPrefix || '.'
  const cmd = String(command || '').toLowerCase()

  const objetivo = interpretar(args?.[0])

  if (!objetivo || args?.length !== 1) {
    return m.reply(
      '╭━━━〔 ☠️ *KICKLID* 〕━━━╮\n' +
      '┃\n' +
      `┃ ✦ *${prefijo}kc LID*\n` +
      '┃ Expulsar del grupo actual.\n' +
      '┃\n' +
      `┃ ✦ *${prefijo}ls LID*\n` +
      '┃ Expulsar de los 7 grupos.\n' +
      '┃\n' +
      '┃ 🪪 Ejemplo:\n' +
      `┃ ${prefijo}${cmd} 123456789@lid\n` +
      '┃\n' +
      '╰━━━━━━━━━━━━━━━━━━╯'
    )
  }

  if (ocupado) {
    return m.reply('⏳ Ya hay una expulsión en proceso.')
  }

  ocupado = true

  try {
    const owners = await resolverIdentidades(
      conn,
      obtenerOwners(m, conn)
    )

    const bot = await resolverIdentidades(
      conn,
      identidades(conn.user)
    )

    if (owners.has(objetivo) || bot.has(objetivo)) {
      return m.reply('🛡️ Este usuario está protegido.')
    }

    await conn.sendMessage(m.chat, {
      react: {
        text: '☠️',
        key: m.key
      }
    }).catch(() => {})

    // .kc únicamente afecta al grupo actual.
    // .ls únicamente afecta a los 7 grupos configurados.
    const grupos = cmd === 'kc'
      ? [m.chat]
      : GRUPOS

    const resumen = {
      revisados: 0,
      expulsado: 0,
      ausente: 0,
      sinadmin: 0,
      protegido: 0,
      noverificado: 0,
      ambiguo: 0,
      error: 0
    }

    for (let i = 0; i < grupos.length; i++) {
      const grupo = grupos[i]

      resumen.revisados++

      const resultado = await expulsar(
        conn,
        grupo,
        objetivo,
        owners,
        bot
      )

      resumen[resultado]++

      if (i < grupos.length - 1) {
        await esperar(500)
      }
    }

    if (cmd === 'kc') {
      const mensajes = {
        expulsado: '☠️ Usuario expulsado correctamente.',
        ausente: '🔎 No se encontró ese identificador.',
        sinadmin: '⚠️ El bot no es administrador.',
        protegido: '🛡️ Este usuario está protegido.',
        noverificado: '⚠️ No pude verificar su identidad de forma segura.',
        ambiguo: '⚠️ Se encontraron identificadores contradictorios.',
        error: '❌ No se pudo realizar la expulsión.'
      }

      const resultado = Object.keys(mensajes).find(
        clave => resumen[clave] > 0
      )

      return m.reply(
        mensajes[resultado] || mensajes.error
      )
    }

    await m.reply(
      '╭━━━〔 ☠️ *KICKLID GLOBAL* 〕━━━╮\n' +
      '┃\n' +
      `┃ 🌐 Grupos revisados: ${resumen.revisados}\n` +
      `┃ ✅ Expulsiones: ${resumen.expulsado}\n` +
      `┃ 🔎 No encontrado: ${resumen.ausente}\n` +
      `┃ ⚠️ Sin administrador: ${resumen.sinadmin}\n` +
      `┃ 🛡️ Protegidos: ${resumen.protegido}\n` +
      `┃ 🪪 No verificados: ${resumen.noverificado}\n` +
      `┃ 🔀 Ambiguos: ${resumen.ambiguo}\n` +
      `┃ ❌ Fallos: ${resumen.error}\n` +
      '┃\n' +
      '╰━━━━━━━━━━━━━━━━━━━━╯'
    )

  } finally {
    ocupado = false
  }
}

handler.help = ['kc <lid>', 'ls <lid>']
handler.tags = ['owner']
handler.command = /^(kc|ls)$/i
handler.group = true

export default handler
