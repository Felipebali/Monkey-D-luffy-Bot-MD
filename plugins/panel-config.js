/**
 * 📂 plugins/grupo-configuracion.js
 *
 * ⚙️ WHATSAPP-BOT
 * PANEL DE CONFIGURACIÓN V2.2
 * Estados reales · Fuentes independientes · Solo lectura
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

import { readFile } from 'node:fs/promises'
import path from 'node:path'

// Cada protección tiene su propia fuente de verdad. No combinar dos
// interruptores antiguos con OR: un falso explícito debe respetarse.
const DB_DIR = './database'
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value)

async function leerJSON(nombre) {
  try {
    const data = JSON.parse(await readFile(path.join(DB_DIR, nombre), 'utf8'))
    if (!object(data)) throw new Error('Formato inválido')
    return data
  } catch (error) {
    // Un archivo aún no creado equivale a una configuración sin preferencias.
    if (error.code === 'ENOENT') return {}
    console.warn('[PANEL] Configuración no disponible:', nombre, error.code || error.name)
    return null
  }
}

// AntiLink V3.2: activo cuando el grupo no tiene configuración; si la
// tiene, solo true habilita la protección. AntiLink2 y AntiCanal: opt-in.
// AntiEstado: mapa plano (no data.grupos).
function estadoArchivo(data, groupJid, porDefecto = false, plano = false) {
  if (data === null) return null
  const grupos = plano ? data : (own(data, 'grupos') ? data.grupos : {})
  if (!object(grupos)) return null
  if (!own(grupos, groupJid)) return porDefecto
  const value = grupos[groupJid]
  return typeof value === 'boolean' ? value : null
}

// Flags estrictos: reflejan checks === true de sus plugins.
// Los predeterminados solo se aplican cuando el campo está ausente.
function flag(chat, key, porDefecto = false) {
  if (!own(chat, key)) return porDefecto
  return typeof chat[key] === 'boolean' ? chat[key] : null
}

// Los plugins que usan if (chat.campo) consultan el valor booleano real.
function flagTruthy(chat, key) {
  return Boolean(chat[key])
}

// AntiSpam: conservar la compatibilidad con el campo del panel anterior.
// Sin un registro ni una implementación conocida, no inventar su estado.
function estadoAntispam(chat) {
  for (const key of ['antispam', 'antiSpam']) {
    if (own(chat, key)) return flag(chat, key)
  }
  return null
}

// Estado efectivo del interruptor de juegos: ambos campos participan.
function estadoJuegos(chat) {
  return Boolean(chat.games && chat.juegos !== false)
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

function getSaludosValue(data, groupJid) {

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

  if (!data) {
    return {
      ...defecto,
      disponible: false
    }
  }

  const grupos = data.grupos || {}

  const grupo = grupos[groupJid]

  if (!own(grupos, groupJid)) return defecto
  if (!object(grupo)) return { ...defecto, disponible: false }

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

  // Consulta de solo lectura: no crear ni modificar configuraciones.
  const actual = global.db.data.chats?.[m.chat]
  if (actual != null && !object(actual)) {
    return m.reply('⚠️ No se pudo consultar la configuración de este grupo.')
  }
  const chat = actual || {}

  // Leer nuevamente los archivos en cada consulta; sin caché ni E/S síncrona.
  const [linkData, link2Data, estadoData, canalData, saludosData] = await Promise.all([
    leerJSON('antilink.json'),
    leerJSON('antilink2.json'),
    leerJSON('antiestado.json'),
    leerJSON('anticanal.json'),
    leerJSON('saludos-automaticos.json')
  ])

  // Protección efectiva según los plugins actuales.
  const antilink = estadoArchivo(linkData, m.chat, true)
  const antilink2 = estadoArchivo(link2Data, m.chat)
  const antiestado = estadoArchivo(estadoData, m.chat, false, true)
  const anticanal = estadoArchivo(canalData, m.chat)
  const saludos = getSaludosValue(saludosData, m.chat)

  const antifake = flag(chat, 'antifake')
  const antispam = estadoAntispam(chat)
  const antitagall = flagTruthy(chat, 'tagallEnabled')
  const antiestado2 = flagTruthy(chat, 'antiestado2')
  const antiencuesta = flagTruthy(chat, 'antiencuesta')
  const antievento = flagTruthy(chat, 'antievento')
  const antilocation = flag(chat, 'antilocation', true)
  const antieliminar = flagTruthy(chat, 'antieliminar')

  // Detect y welcome tienen valor inicial true en el dispatcher.
  const evento = flag(chat, 'detect', true)
  const onlyadmin = flagTruthy(chat, 'modoadmin')
  const welcome = flag(chat, 'welcome', true)
  const leave = flag(chat, 'leave')
  const juegos = estadoJuegos(chat)
  const nsfw = flag(chat, 'nsfw')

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

📌 Estados consultados en este momento.
_Indican la configuración, no los permisos del bot._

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

⚡ TagAll (permiso de uso)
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
⚠️ No disponible — estado sin verificar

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
