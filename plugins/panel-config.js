/**
 * 📂 plugins/grupo-configuracion.js
 *
 * ⚙️ WHATSAPP-BOT
 * PANEL DE CONFIGURACIÓN V2.1
 * Independent Welcome & Leave Edition
 *
 * ✓ Seguridad
 * ✓ Administración
 * ✓ Bienvenida independiente
 * ✓ Despedida independiente
 * ✓ Saludos automáticos
 * ✓ Horarios personalizados
 * ✓ Juegos
 * ✓ Estados reales por grupo
 * ✓ Compatible con owners y administradores
 * ✓ Sin mensajes privados
 * ✓ Node.js 24
 */

import fs from 'fs'
import path from 'path'

// ============================================================
// 🔄 ALIAS DE CONFIGURACIÓN
// ============================================================

const aliasMap = {
  antifake: ['antifake', 'antiFake'],
  antispam: ['antispam', 'antiSpam'],
  antilink: ['antilink', 'antiLink'],
  antilink2: ['antilink2', 'antiLink2'],
  antitagall: ['tagallEnabled', 'antitagall'],
  evento: ['detect', 'evento'],
  antievento: ['antievento'],
  antilocation: ['antilocation'],
  antieliminar: ['antieliminar'],

  onlyadmin: [
    'onlyadmin',
    'onlyAdmin',
    'soloAdmins',
    'modoadmin'
  ],

  nsfw: ['nsfw'],
  juegos: ['games', 'juegos'],

  welcome: ['welcome'],
  leave: ['leave'],

  antiestado2: ['antiestado2'],
  antiencuesta: ['antiencuesta']
}

// ============================================================
// 📁 ARCHIVOS DE CONFIGURACIÓN
// ============================================================

const antiestadoFile = path.join(
  './database',
  'antiestado.json'
)

const anticanalFile = path.join(
  './database',
  'anticanal.json'
)

const antilink2File = path.join(
  './database',
  'antilink2.json'
)

const saludosFile = path.join(
  './database',
  'saludos-automaticos.json'
)

// ============================================================
// 📖 LEER ARCHIVOS JSON
// ============================================================

function leerJSON(archivo) {
  try {

    if (!fs.existsSync(archivo)) {
      return {}
    }

    const data = JSON.parse(
      fs.readFileSync(archivo, 'utf8')
    )

    if (
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data)
    ) {
      return {}
    }

    return data

  } catch (error) {

    console.error(
      '[PANEL] Error leyendo:',
      archivo,
      error.message
    )

    return null
  }
}

// ============================================================
// 🛡️ ANTIESTADO
// ============================================================

function getAntiEstadoValue(groupJid) {

  const data = leerJSON(antiestadoFile)

  if (!data) return null

  return data[groupJid] === true
}

// ============================================================
// 📢 ANTICANAL
// ============================================================

function getAntiCanalValue(groupJid) {

  const data = leerJSON(anticanalFile)

  if (!data) return null

  return Boolean(
    data.grupos &&
    data.grupos[groupJid] === true
  )
}

// ============================================================
// 🌍 ANTILINK2
// ============================================================

function getAntiLink2Value(groupJid) {

  const data = leerJSON(antilink2File)

  if (!data) return null

  return Boolean(
    data.grupos &&
    data.grupos[groupJid] === true
  )
}

// ============================================================
// 🕐 VALIDAR HORARIOS
// ============================================================

function validarHorario(horario, defecto) {

  if (
    typeof horario === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(horario)
  ) {
    return horario
  }

  return defecto
}

// ============================================================
// 🌅 SALUDOS AUTOMÁTICOS
// ============================================================

function getSaludosValue(groupJid) {

  const defecto = {

    disponible: true,

    activo: false,

    manana: true,
    tarde: true,
    noche: true,

    horarios: {
      manana: '08:00',
      tarde: '15:00',
      noche: '23:00'
    }
  }

  const data = leerJSON(saludosFile)

  if (!data) {
    return {
      ...defecto,
      disponible: false
    }
  }

  const grupos = data.grupos || {}

  const grupo = grupos[groupJid]

  if (
    !grupo ||
    typeof grupo !== 'object'
  ) {
    return defecto
  }

  const horarios = grupo.horarios || {}

  return {

    disponible: true,

    activo: grupo.activo === true,

    manana: grupo.manana !== false,
    tarde: grupo.tarde !== false,
    noche: grupo.noche !== false,

    horarios: {

      manana: validarHorario(
        horarios.manana,
        '08:00'
      ),

      tarde: validarHorario(
        horarios.tarde,
        '15:00'
      ),

      noche: validarHorario(
        horarios.noche,
        '23:00'
      )
    }
  }
}

// ============================================================
// 🔎 ESTADO DESDE GLOBAL.DB
// ============================================================

function getChatValue(chat, key) {

  const keys = aliasMap[key]

  if (!keys) return false

  for (const k of keys) {

    if (chat[k] === undefined) {
      continue
    }

    const value = chat[k]

    if (
      value === true ||
      value === 1 ||
      value === '1' ||
      value === 'on' ||
      value === 'true' ||
      value === 'activo' ||
      value === 'activado'
    ) {
      return true
    }

    if (
      value === false ||
      value === 0 ||
      value === '0' ||
      value === 'off' ||
      value === 'false' ||
      value === 'desactivado'
    ) {
      return false
    }
  }

  return false
}

// ============================================================
// 🟢 / 🔴 MOSTRAR ESTADOS
// ============================================================

function status(value) {

  if (value === null) {
    return '⚠️ NO DISPONIBLE'
  }

  return value
    ? '🟢 ACTIVADO'
    : '🔴 DESACTIVADO'
}

// ============================================================
// 🌅 ESTADO INDIVIDUAL DE SALUDOS
// ============================================================

function statusSaludo(saludos, tipo) {

  if (!saludos.disponible) {
    return '⚠️ NO DISPONIBLE'
  }

  if (!saludos[tipo]) {
    return '🔴 DESACTIVADO'
  }

  if (!saludos.activo) {
    return '🟡 EN PAUSA'
  }

  return '🟢 ACTIVADO'
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    isAdmin,
    isOwner,
    isROwner
  }
) => {

  // Exclusivamente grupos.

  if (!m.isGroup) return

  // Administradores y owners.

  if (
    !isAdmin &&
    !isOwner &&
    !isROwner
  ) {
    return m.reply(
      '🚫 Solo administradores y owners pueden usar este panel.'
    )
  }

  // Validar base de datos.

  if (!global.db || !global.db.data) {
    return m.reply(
      '❌ La base de datos no está disponible.'
    )
  }

  if (!global.db.data.chats) {
    global.db.data.chats = {}
  }

  if (!global.db.data.chats[m.chat]) {
    global.db.data.chats[m.chat] = {}
  }

  const chat = global.db.data.chats[m.chat]

  // ==========================================================
  // 📁 ESTADOS DE ARCHIVOS INDEPENDIENTES
  // ==========================================================

  const antiestado = getAntiEstadoValue(m.chat)

  const anticanal = getAntiCanalValue(m.chat)

  const antilink2 = getAntiLink2Value(m.chat)

  const saludos = getSaludosValue(m.chat)

  // ==========================================================
  // 🛡️ ESTADOS DE SEGURIDAD
  // ==========================================================

  const antilink = getChatValue(
    chat,
    'antilink'
  )

  const antifake = getChatValue(
    chat,
    'antifake'
  )

  const antispam = getChatValue(
    chat,
    'antispam'
  )

  const antitagall = getChatValue(
    chat,
    'antitagall'
  )

  const antiestado2 = getChatValue(
    chat,
    'antiestado2'
  )

  const antiencuesta = getChatValue(
    chat,
    'antiencuesta'
  )

  const antievento = getChatValue(
    chat,
    'antievento'
  )

  const antilocation = getChatValue(
    chat,
    'antilocation'
  )

  const antieliminar = getChatValue(
    chat,
    'antieliminar'
  )

  // ==========================================================
  // ⚙️ ADMINISTRACIÓN
  // ==========================================================

  const evento = getChatValue(
    chat,
    'evento'
  )

  const onlyadmin = getChatValue(
    chat,
    'onlyadmin'
  )

  // ==========================================================
  // 👋 BIENVENIDA Y DESPEDIDA INDEPENDIENTES
  // ==========================================================

  const welcome = chat.welcome === true

  const leave = chat.leave === true

  // ==========================================================
  // 🎮 EXTRAS
  // ==========================================================

  const juegos = getChatValue(
    chat,
    'juegos'
  )

  const nsfw = getChatValue(
    chat,
    'nsfw'
  )

  // ==========================================================
  // 📊 RESUMEN DE FUNCIONES
  // ==========================================================

  const funciones = [

    antilink,
    antilink2,
    antifake,
    antispam,
    antitagall,
    antiestado,
    antiestado2,
    antiencuesta,
    antieliminar,
    antievento,
    antilocation,
    anticanal,

    evento,
    onlyadmin,

    welcome,
    leave,

    juegos,
    nsfw,

    saludos.disponible
      ? saludos.activo
      : null
  ]

  const activadas = funciones.filter(
    value => value === true
  ).length

  const desactivadas = funciones.filter(
    value => value === false
  ).length

  const noDisponibles = funciones.filter(
    value => value === null
  ).length

  const total = funciones.length

  // ==========================================================
  // 📊 BARRA DE FUNCIONES ACTIVAS
  // ==========================================================

  const porcentaje = Math.round(
    (activadas / total) * 100
  )

  const bloques = Math.round(
    (activadas / total) * 10
  )

  const barra =
    '█'.repeat(bloques) +
    '░'.repeat(10 - bloques)

  // ==========================================================
  // 📋 PANEL DE CONFIGURACIÓN
  // ==========================================================

  const panel = `
╭━━━━━━━━━━━━━━━━━━━━━━╮
┃ ⚙️ *CONFIGURACIÓN DEL GRUPO*
╰━━━━━━━━━━━━━━━━━━━━━━╯

📊 *RESUMEN GENERAL*

🟢 Activadas: *${activadas}*
🔴 Desactivadas: *${desactivadas}*
⚠️ No disponibles: *${noDisponibles}*
⚙️ Total: *${total}*

${barra} ${porcentaje}%

📌 Usá los comandos para activar o desactivar cada función.

━━━━━━━━━━━━━━━━━━━━━━
🛡️ *SEGURIDAD*
━━━━━━━━━━━━━━━━━━━━━━

🔗 AntiLink
└─ ${status(antilink)}
   └─ *.antilink*

🌍 AntiLink Social
└─ ${status(antilink2)}
   └─ *.antilink2*

🚫 AntiFake
└─ ${status(antifake)}
   └─ *.antifake*

🛡️ AntiSpam
└─ ${status(antispam)}
   └─ *.antispam*

⚡ AntiTagAll
└─ ${status(antitagall)}
   └─ *.antitagall*

🚨 AntiEstado
└─ ${status(antiestado)}
   └─ *.antiestado*

🚨 AntiEstado2
└─ ${status(antiestado2)}
   └─ *.antiestado2*

📊 AntiEncuesta
└─ ${status(antiencuesta)}
   └─ *.antiencuesta*

🗑️ AntiEliminar
└─ ${status(antieliminar)}
   └─ *.antieliminar*

🎫 AntiEvento
└─ ${status(antievento)}
   └─ *.antievento*

📍 AntiLocation
└─ ${status(antilocation)}
   └─ *.antilocation*

📢 AntiCanal
└─ ${status(anticanal)}
   └─ *.anticanal*

━━━━━━━━━━━━━━━━━━━━━━
🛠️ *ADMINISTRACIÓN*
━━━━━━━━━━━━━━━━━━━━━━

🎭 Evento del grupo
└─ ${status(evento)}
   └─ *.evento*

👑 Solo Administradores
└─ ${status(onlyadmin)}
   └─ *.modoadmin*

━━━━━━━━━━━━━━━━━━━━━━
👋 *BIENVENIDA Y DESPEDIDA*
━━━━━━━━━━━━━━━━━━━━━━

🎉 Bienvenida
└─ ${status(welcome)}
   └─ *.welcome*

👋 Despedida
└─ ${status(leave)}
   └─ *.leave*

💡 Ambas funciones son independientes.

━━━━━━━━━━━━━━━━━━━━━━
🌅 *SALUDOS AUTOMÁTICOS*
━━━━━━━━━━━━━━━━━━━━━━

🤖 Sistema de saludos
└─ ${status(
    saludos.disponible
      ? saludos.activo
      : null
  )}
   └─ *.saludos*

🌅 Buenos días
└─ ${statusSaludo(saludos, 'manana')}
   ├─ 🕐 Horario: *${saludos.horarios.manana}*
   └─ *.buenosdias*

☀️ Buenas tardes
└─ ${statusSaludo(saludos, 'tarde')}
   ├─ 🕐 Horario: *${saludos.horarios.tarde}*
   └─ *.buenastardes*

🌙 Buenas noches
└─ ${statusSaludo(saludos, 'noche')}
   ├─ 🕐 Horario: *${saludos.horarios.noche}*
   └─ *.buenasnoches*

🌎 Zona horaria: *Uruguay*
📋 Consultar: *.versaludos*
👑 Configuración exclusiva de owners.

━━━━━━━━━━━━━━━━━━━━━━
🎮 *EXTRAS*
━━━━━━━━━━━━━━━━━━━━━━

🎮 Juegos
└─ ${status(juegos)}
   └─ *.juegos*

🔞 NSFW
└─ ${status(nsfw)}
   └─ *.nsfw*

━━━━━━━━━━━━━━━━━━━━━━
📌 *COMANDOS DE CONFIGURACIÓN*
━━━━━━━━━━━━━━━━━━━━━━

🔗 .antilink
🌍 .antilink2
🚫 .antifake
🛡️ .antispam
⚡ .antitagall
🚨 .antiestado
🚨 .antiestado2
📊 .antiencuesta
🗑️ .antieliminar
🎫 .antievento
📍 .antilocation
📢 .anticanal

🎭 .evento
👑 .modoadmin

🎉 .welcome
👋 .leave

🎮 .juegos
🔞 .nsfw

━━━━━━━━━━━━━━━━━━━━━━
🌅 *COMANDOS DE SALUDOS*
━━━━━━━━━━━━━━━━━━━━━━

🤖 .saludos
🌅 .buenosdias
☀️ .buenastardes
🌙 .buenasnoches
📋 .versaludos

🕐 *Cambiar horarios:*

.saludohora mañana 08:00
.saludohora tarde 15:00
.saludohora noche 23:00

🧪 *Probar saludos:*

.saludoprueba mañana
.saludoprueba tarde
.saludoprueba noche

👑 Solo owners pueden configurar los saludos.

━━━━━━━━━━━━━━━━━━━━━━
💡 *FUNCIONAMIENTO*
━━━━━━━━━━━━━━━━━━━━━━

Los comandos de activación funcionan como interruptor.

Ejemplo:

*.anticanal*
🟢 ACTIVADO

Volvés a usar:

*.anticanal*
🔴 DESACTIVADO

*Bienvenida y despedida:*

*.welcome*
Activa o desactiva las bienvenidas.

*.leave*
Activa o desactiva las despedidas.

Podés activar una función sin activar la otra.

*Estados disponibles:*

🟢 Activado
🔴 Desactivado
🟡 En pausa
⚠️ No disponible

Los saludos en pausa están habilitados individualmente, pero el sistema general está desactivado.

━━━━━━━━━━━━━━━━━━━━━━
⚙️ *PANEL DE CONFIGURACIÓN*
━━━━━━━━━━━━━━━━━━━━━━

> WHATSAPP-BOT
`.trim()

  return m.reply(panel)
}

// ============================================================
// 📚 AYUDA Y COMANDOS
// ============================================================

handler.help = [
  'panel',
  'config'
]

handler.tags = [
  'grupo'
]

handler.command =
  /^(panel|config|configuracion|configuración)$/i

handler.group = true

export default handler
