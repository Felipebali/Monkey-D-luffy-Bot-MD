
// 📂 plugins/propietario-listgroup.js
// ============================================================
// 🤖 WHATSAPP-BOT — LIST GROUPS V3.0 ULTRA EDITION
// 👑 OWNER EXCLUSIVE
// ============================================================

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  reacciones: true,
  intervalo: 1800,
  maxMensaje: 3500,
  pausa429: 15 * 60 * 1000
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for('whatsapp-bot.listgroups')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    activo: false,
    pausa: 0
  }
}

const memoria = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🆔 NORMALIZAR PN / LID
// ============================================================

function normalizeJid(value, domain = 's.whatsapp.net') {

  let jid = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {

    jid = jid.replace(/^\+/, '') + '@' + domain
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

// ============================================================
// 👤 IDENTIFICADORES DEL PARTICIPANTE
// ============================================================

function obtenerIds(p) {

  return [...new Set([

    normalizeJid(p?.id),
    normalizeJid(p?.jid),
    normalizeJid(p?.lid, 'lid'),
    normalizeJid(p?.phoneNumber),
    normalizeJid(p?.pn)

  ].filter(Boolean))]
}

// ============================================================
// 🛡️ DETECTAR ADMINISTRADORES
// ============================================================

function esAdmin(p) {

  return (

    p?.admin === 'admin' ||

    p?.admin === 'superadmin' ||

    p?.isAdmin === true ||

    p?.isSuperAdmin === true
  )
}

// ============================================================
// 🚨 PROTECCIÓN CONTRA ERROR 429
// ============================================================

function es429(error) {

  return [

    error?.message,
    error?.status,
    error?.statusCode,
    error?.output?.statusCode,
    error?.data,
    error

  ].some(value =>

    /rate[-_ ]?overlimit|rate limit|too many requests|^429$/i
      .test(String(value || ''))
  )
}

function pausar() {

  memoria.pausa = Date.now() + CONFIG.pausa429

  console.warn(
    '[LISTGROUP] Error 429. Consultas pausadas durante 15 minutos.'
  )
}

const pausado = () =>
  Date.now() < memoria.pausa

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

  if (!CONFIG.reacciones || pausado()) return

  try {

    if (typeof m.react === 'function') {

      await m.react(emoji)

    } else if (m.key?.id) {

      await conn.sendMessage(m.chat, {

        react: {
          text: emoji,
          key: m.key
        }
      })
    }

  } catch (error) {

    if (es429(error)) {

      pausar()

    } else {

      console.warn(
        '[LISTGROUP] No se pudo reaccionar.'
      )
    }
  }
}

// ============================================================
// 🌐 OBTENER GRUPOS REALES
// ============================================================

async function obtenerGrupos(conn) {

  // Método principal de Baileys.

  if (
    typeof conn.groupFetchAllParticipating === 'function'
  ) {

    const grupos =
      await conn.groupFetchAllParticipating()

    if (!grupos || typeof grupos !== 'object') {

      throw Error('No se pudieron consultar los grupos')
    }

    return Object.entries(grupos)
      .filter(([jid]) => jid.endsWith('@g.us'))
  }

  // Método alternativo usando la caché.

  return Object.entries(conn.chats || {})

    .filter(([jid, chat]) =>

      jid.endsWith('@g.us') &&

      chat?.isChats
    )

    .map(([jid]) => [jid, null])
}

// ============================================================
// 🎨 LIMPIAR NOMBRES
// ============================================================

function limpiarNombre(nombre) {

  return String(nombre || 'Sin nombre')

    .replace(/[\x00-\x1f]/g, ' ')

    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')

    .replace(/[*_~`]/g, '')

    .trim()

    .slice(0, 100) || 'Sin nombre'
}

// ============================================================
// 📄 DIVIDIR MENSAJES LARGOS
// ============================================================

function dividirMensajes(bloques) {

  const paginas = []

  let actual = ''

  for (const bloque of bloques) {

    if (

      actual &&

      actual.length + bloque.length >
        CONFIG.maxMensaje

    ) {

      paginas.push(actual.trim())

      actual = ''
    }

    actual += bloque + '\n\n'
  }

  if (actual.trim()) {

    paginas.push(actual.trim())
  }

  return paginas
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    conn,
    text = ''
  }
) => {

  if (!m.isGroup || !conn) return

  // Evitar consultas simultáneas.

  if (memoria.activo) {

    return m.reply(
      '⏳ Ya hay una consulta de grupos en proceso.'
    )
  }

  if (pausado()) {

    console.warn(
      '[LISTGROUP] Pausa 429 activa.'
    )

    return
  }

  memoria.activo = true

  try {

    // ========================================================
    // 🎭 REACCIÓN INICIAL
    // ========================================================

    await reaccionar(conn, m, '📋')

    if (pausado()) return

    // ========================================================
    // ⚙️ OPCIONES
    // ========================================================

    const mostrarLinks =

      String(text).trim().toLowerCase() !== 'sinlinks'

    // ========================================================
    // 🌐 OBTENER GRUPOS
    // ========================================================

    await sleep(CONFIG.intervalo)

    const grupos = await obtenerGrupos(conn)

    const botIds = obtenerIds(conn.user)

    if (!botIds.length) {

      throw Error(
        'No se pudo identificar al bot'
      )
    }

    // ========================================================
    // 📊 ESTADÍSTICAS
    // ========================================================

    let totalAdmin = 0
    let totalNoAdmin = 0
    let totalDesconocido = 0
    let totalParticipantes = 0
    let totalLinks = 0
    let totalSinDatos = 0
    let totalProcesados = 0

    const registros = []

    // ========================================================
    // 🔎 CONSULTAR CADA GRUPO
    // ========================================================

    for (const [jid, info] of grupos) {

      if (pausado()) break

      let metadata = info

      // Consultar metadata únicamente si hace falta.

      if (!Array.isArray(metadata?.participants)) {

        try {

          await sleep(CONFIG.intervalo)

          metadata = await conn.groupMetadata(jid)

        } catch (error) {

          if (es429(error)) {

            pausar()

            break
          }

          metadata = metadata || {}
        }
      }

      const participants = Array.isArray(
        metadata?.participants
      )
        ? metadata.participants
        : []

      // ======================================================
      // 🤖 BUSCAR IDENTIDAD REAL DEL BOT
      // ======================================================

      const encontrados = participants.filter(p =>

        obtenerIds(p).some(
          id => botIds.includes(id)
        )
      )

      const bot = encontrados.length === 1
        ? encontrados[0]
        : null

      const botAdmin = bot
        ? esAdmin(bot)
        : null

      // ======================================================
      // 📊 CONTAR ADMINISTRADORES
      // ======================================================

      const admins = participants.filter(
        esAdmin
      ).length

      if (botAdmin === true) {

        totalAdmin++

      } else if (botAdmin === false) {

        totalNoAdmin++

      } else {

        totalDesconocido++
      }

      // ======================================================
      // 👥 CONTAR PARTICIPANTES
      // ======================================================

      const cantidad = Array.isArray(
        metadata?.participants
      )

        ? participants.length

        : Number.isInteger(metadata?.size) &&
          metadata.size >= 0

          ? metadata.size

          : null

      if (cantidad !== null) {

        totalParticipantes += cantidad

      } else {

        totalSinDatos++
      }

      // ======================================================
      // 🔗 ENLACE DE INVITACIÓN
      // ======================================================

      let link = '🔒 No disponible'

      if (!mostrarLinks) {

        link = '🙈 Oculto'

      } else if (botAdmin === false) {

        link = '🔒 El bot no es administrador'

      } else if (botAdmin === null) {

        link = '❔ Permisos sin verificar'

      } else if (botAdmin && !pausado()) {

        try {

          await sleep(CONFIG.intervalo)

          const code =
            await conn.groupInviteCode(jid)

          if (
            typeof code === 'string' &&
            /^[A-Za-z0-9_-]+$/.test(code)
          ) {

            link = `https://chat.whatsapp.com/${code}`

            totalLinks++

          } else {

            link = '⚠️ Código no disponible'
          }

        } catch (error) {

          if (es429(error)) {

            pausar()

            link = '⏸️ Consulta limitada'

          } else {

            link = '⚠️ No se pudo obtener'
          }
        }
      }

      // ======================================================
      // 🏆 RANGO DEL BOT
      // ======================================================

      const rango =

        bot?.admin === 'superadmin' ||
        bot?.isSuperAdmin === true

          ? '👑 Superadministrador'

          : botAdmin === true

            ? '🛡️ Administrador'

            : botAdmin === false

              ? '👤 Participante'

              : '❔ Sin verificar'

      // ======================================================
      // 🚦 ESTADO
      // ======================================================

      const estado = bot

        ? '🟢 Participando'

        : '🟡 Identidad sin verificar'

      totalProcesados++

      registros.push({

        jid,

        nombre: limpiarNombre(
          metadata?.subject
        ),

        participantes: cantidad,

        admins: Array.isArray(
          metadata?.participants
        )
          ? admins
          : null,

        botAdmin,

        rango,

        estado,

        link
      })
    }

    // No insistir si WhatsApp devuelve error 429.

    if (pausado()) return

    // ========================================================
    // 🏆 ORDENAR GRUPOS
    //
    // Primero los grupos donde el bot es administrador.
    // ========================================================

    const prioridad = grupo =>

      grupo.botAdmin === true
        ? 0
        : grupo.botAdmin === false
          ? 1
          : 2

    registros.sort((a, b) =>

      prioridad(a) - prioridad(b) ||

      (b.participantes ?? -1) -
      (a.participantes ?? -1) ||

      a.nombre.localeCompare(b.nombre, 'es')
    )

    // ========================================================
    // 🎨 DISEÑO DE CADA GRUPO
    // ========================================================

    const bloques = registros.map((g, i) =>

`╭━━〔 🌐 *GRUPO ${String(i + 1).padStart(2, '0')}* 〕━━╮

🏷️ *Nombre:* ${g.nombre}

🆔 *ID:*
${g.jid}

👥 *Participantes:* ${g.participantes ?? 'Sin datos'}
🛡️ *Administradores:* ${g.admins ?? 'Sin datos'}

🤖 *Rango del bot:*
${g.rango}

📡 *Estado:* ${g.estado}

🔗 *Enlace de invitación:*
${g.link}

╰━━━━━━━━━━━━━━━━╯`
    )

    // ========================================================
    // 📅 FECHA Y HORA DE URUGUAY
    // ========================================================

    const fecha = new Date().toLocaleString(

      'es-UY',

      {
        timeZone: 'America/Montevideo',
        hour12: false
      }
    )

    // ========================================================
    // 📊 PANEL PRINCIPAL
    // ========================================================

    const resumen =

`╭━━〔 🤖 *WHATSAPP-BOT* 〕━━╮

📋 *LISTA GENERAL DE GRUPOS*

━━━━━━━━━━━━━━━━━━

📊 *ESTADÍSTICAS*

🌐 Grupos totales: *${grupos.length}*
✅ Grupos consultados: *${totalProcesados}*
👑 Bot administrador: *${totalAdmin}*
👤 Bot participante: *${totalNoAdmin}*
❔ Rango sin verificar: *${totalDesconocido}*

👥 Participaciones totales: *${totalParticipantes}*
📊 Grupos sin cantidad: *${totalSinDatos}*
🔗 Enlaces disponibles: *${totalLinks}*

━━━━━━━━━━━━━━━━━━

📅 *Actualizado:* ${fecha}
👑 *Acceso:* Owner exclusivo

╰━━━━━━━━━━━━━━━━╯`

    // ========================================================
    // 📢 SIN GRUPOS
    // ========================================================

    if (!registros.length) {

      return await m.reply(

        resumen +

        '\n\n📭 No se encontraron grupos para mostrar.'
      )
    }

    // ========================================================
    // 📄 DIVIDIR LISTA EN PÁGINAS
    // ========================================================

    const paginas = dividirMensajes(bloques)

    // ========================================================
    // 📤 ENVIAR RESUMEN
    // ========================================================

    await conn.sendMessage(

      m.chat,

      { text: resumen },

      { quoted: m }
    )

    // ========================================================
    // 📤 ENVIAR GRUPOS
    // ========================================================

    for (let i = 0; i < paginas.length; i++) {

      if (pausado()) break

      await sleep(CONFIG.intervalo)

      await conn.sendMessage(m.chat, {

        text:

`📋 *GRUPOS — PÁGINA ${i + 1}/${paginas.length}*

${paginas[i]}

⚙️ *WHATSAPP-BOT*`
      })
    }

  } catch (error) {

    if (es429(error)) {

      pausar()

      return
    }

    console.warn(
      '[LISTGROUP]',
      error?.message || 'Error desconocido'
    )

    try {

      await m.reply(
        '⚠️ No se pudo completar la consulta de grupos.'
      )

    } catch {}

  } finally {

    memoria.activo = false
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['listagrupos']

handler.tags = ['owner']

handler.command =
  /^(listgroup|gruposlista|grouplist|listagrupos|groups)$/i

handler.rowner = true
handler.group = true

export default handler
