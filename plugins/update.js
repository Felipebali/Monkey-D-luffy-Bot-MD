// 📂 plugins/update.js
// 🤖 WHATSAPP-BOT
// 🔄 UPDATE V3.0 GLOBAL ANNOUNCEMENT EDITION
// 📦 Actualización desde GitHub
// 📢 Avisos automáticos a 8 grupos
// 👑 Exclusión de plugins privados
// 🛡️ Protección de archivos y sesiones
// 🔒 Protección contra errores 429
// ⚡ Node.js 24

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'

const ejecutar = promisify(execFile)

const ROOT = process.cwd()

const SNAPSHOT = path.join(
  ROOT,
  '.last_update_snapshot.json'
)

const REPO =
  'https://github.com/Felipebali/Monkey-D-luffy-Bot-MD.git'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  intervaloEnvio: 2500,
  pausa429: 15 * 60 * 1000,
  timeoutGit: 120000
}

// ============================================================
// 👥 GRUPOS AUTORIZADOS
// ============================================================

const GRUPOS = [
  '120363416936369807@g.us',
  '120363407332966093@g.us',
  '120363411879032168@g.us',
  '120363412111933069@g.us',
  '120363413008834967@g.us',
  '120363412762075984@g.us',
  '120363432410973678@g.us',
  '120363415642856034@g.us'
]

// ============================================================
// 🛡️ ARCHIVOS PROTEGIDOS
// ============================================================

const PROTEGIDOS = [
  'config.js',
  '.env',
  'owner-ban.js',
  'grupo-warn.js',
  'plugins/owner-ban.js',
  'plugins/grupo-warn.js',
  'LuffySessions',
  'database',
  '.last_update_snapshot.json'
]

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
  'whatsapp-bot.update.v3'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    actualizando: false,
    pausaHasta: 0
  }
}

const memoria = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🔒 PROTECCIÓN CONTRA 429
// ============================================================

function es429(error) {
  return [
    error,
    error?.message,
    error?.status,
    error?.statusCode,
    error?.output?.statusCode,
    error?.data
  ].some(value =>
    /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
      .test(String(value ?? ''))
  )
}

function pausado() {
  return Date.now() < memoria.pausaHasta
}

function activarPausa() {
  memoria.pausaHasta =
    Date.now() + CONFIG.pausa429
}

// ============================================================
// 🧹 LIMPIAR TEXTO
// ============================================================

function limpiar(texto, max = 150) {
  return String(texto ?? '')
    .replace(/[\x00-\x1f]/g, ' ')
    .replace(/[@*_~`]/g, '')
    .trim()
    .slice(0, max)
}

// ============================================================
// 👑 DETECTAR PLUGINS PRIVADOS
// ============================================================

function esPrivado(nombre, codigo) {

  if (
    /(^|[-_])(owner|rowner|propietario|creador)([-_.]|$)/i
      .test(nombre)
  ) return true

  if (
    /^(update|up|_actualizaciones)\.js$/i
      .test(nombre)
  ) return true

  if (
    /handler\s*\.\s*(owner|rowner)\s*=\s*(?!false\b)/i
      .test(codigo)
  ) return true

  return false
}

// ============================================================
// 📝 LEER ETIQUETAS
// ============================================================

function leerCampo(codigo, campo) {

  const regex = new RegExp(
    '^\\s*//\\s*@' +
    campo +
    '\\s+(.+)$',
    'im'
  )

  return codigo.match(regex)?.[1]?.trim() || ''
}

// ============================================================
// 🎯 IDENTIFICAR COMANDO PÚBLICO
// ============================================================

function obtenerInfo(nombre, codigo) {

  if (esPrivado(nombre, codigo)) {
    return null
  }

  const acceso = leerCampo(
    codigo,
    'acceso'
  ).toLowerCase()

  // Solo anunciar plugins expresamente
  // identificados como públicos o administrativos.

  if (!['publico', 'admin'].includes(acceso)) {
    return null
  }

  const comando = limpiar(
    leerCampo(codigo, 'comando'),
    100
  )

  if (!comando) return null

  const version = limpiar(
    leerCampo(codigo, 'version'),
    80
  )

  const novedades = [
    ...codigo.matchAll(
      /^\s*\/\/\s*@novedad\s+(.+)$/gim
    )
  ]
    .map(match => limpiar(match[1]))
    .filter(Boolean)
    .slice(0, 5)

  return {
    comando: comando.startsWith('.')
      ? comando
      : '.' + comando,

    acceso: acceso === 'admin'
      ? 'Administradores'
      : 'Todos los usuarios',

    version,
    novedades
  }
}

// ============================================================
// 🧩 ESCANEAR PLUGINS CON SHA-256
// ============================================================

function scanPlugins() {

  const dir = path.join(
    ROOT,
    'plugins'
  )

  if (!fs.existsSync(dir)) {
    throw Error('Carpeta plugins no disponible')
  }

  const resultado = []

  for (const archivo of fs.readdirSync(
    dir,
    { withFileTypes: true }
  )) {

    if (
      !archivo.isFile() ||
      !archivo.name.endsWith('.js')
    ) continue

    const ruta = path.join(
      dir,
      archivo.name
    )

    const contenido = fs.readFileSync(ruta)

    const codigo = contenido.toString('utf8')

    const hash = createHash('sha256')
      .update(contenido)
      .digest('hex')

    resultado.push({
      name: archivo.name,
      hash,
      info: obtenerInfo(
        archivo.name,
        codigo
      )
    })
  }

  return resultado.sort(
    (a, b) => a.name.localeCompare(b.name)
  )
}

// ============================================================
// 🔎 COMPARAR PLUGINS
// ============================================================

function comparar(before, after) {

  const anteriores = new Map(
    before.map(p => [p.name, p])
  )

  const actuales = new Map(
    after.map(p => [p.name, p])
  )

  const added = after.filter(
    p => !anteriores.has(p.name)
  )

  const removed = before.filter(
    p => !actuales.has(p.name)
  )

  const modified = after.filter(p => {

    const anterior = anteriores.get(p.name)

    return anterior &&
      anterior.hash !== p.hash
  })

  return {
    added,
    removed,
    modified
  }
}

// ============================================================
// 💾 GUARDAR SNAPSHOT
// ============================================================

function guardarSnapshot(plugins) {

  fs.writeFileSync(
    SNAPSHOT + '.tmp',
    JSON.stringify(plugins, null, 2),
    { mode: 0o600 }
  )

  fs.renameSync(
    SNAPSHOT + '.tmp',
    SNAPSHOT
  )
}

// ============================================================
// 🔧 EJECUTAR GIT
// ============================================================

async function git(...args) {

  const resultado = await ejecutar(
    'git',
    args,
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: CONFIG.timeoutGit,
      maxBuffer: 10 * 1024 * 1024,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0'
      }
    }
  )

  return resultado.stdout.trim()
}

// ============================================================
// 🛡️ RESPALDAR ARCHIVOS
// ============================================================

function crearRespaldo() {

  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'whatsapp-update-')
  )

  const archivos = []

  try {

    for (const nombre of PROTEGIDOS) {

      const origen = path.join(
        ROOT,
        nombre
      )

      if (!fs.existsSync(origen)) {
        continue
      }

      const destino = path.join(
        dir,
        nombre
      )

      fs.mkdirSync(
        path.dirname(destino),
        { recursive: true }
      )

      fs.cpSync(
        origen,
        destino,
        {
          recursive: true,
          force: true
        }
      )

      archivos.push(nombre)
    }

    return {
      dir,
      archivos
    }

  } catch (error) {

    fs.rmSync(dir, {
      recursive: true,
      force: true
    })

    throw error
  }
}

// ============================================================
// 🛡️ RESTAURAR ARCHIVOS
// ============================================================

function restaurarRespaldo(respaldo) {

  if (!respaldo) return

  for (const nombre of respaldo.archivos) {

    const origen = path.join(
      respaldo.dir,
      nombre
    )

    const destino = path.join(
      ROOT,
      nombre
    )

    fs.mkdirSync(
      path.dirname(destino),
      { recursive: true }
    )

    fs.cpSync(
      origen,
      destino,
      {
        recursive: true,
        force: true
      }
    )
  }

  fs.rmSync(respaldo.dir, {
    recursive: true,
    force: true
  })
}

// ============================================================
// 🎨 FORMATEAR COMANDO
// ============================================================

function formatearPlugin(plugin) {

  const info = plugin.info

  if (!info) return ''

  const lineas = [
    `⚙️ *${info.comando}*`,
    `👥 Acceso: ${info.acceso}`
  ]

  if (info.version) {
    lineas.push(
      `📦 Versión: ${info.version}`
    )
  }

  for (const novedad of info.novedades) {
    lineas.push(`• ${novedad}`)
  }

  return lineas.join('\n')
}

// ============================================================
// 📢 CREAR ANUNCIO GLOBAL
// ============================================================

function crearAnuncio(cambios) {

  const added = cambios.added.filter(
    p => p.info
  )

  const modified = cambios.modified.filter(
    p => p.info
  )

  const removed = cambios.removed.filter(
    p => p.info
  )

  const total =
    added.length +
    modified.length +
    removed.length

  if (!total) return null

  let mensaje =
`╭━━〔 🤖 *WHATSAPP-BOT* 〕━━╮
│ 🚀 *ACTUALIZACIÓN OFICIAL*
╰━━━━━━━━━━━━━━━━━━╯

📢 Se han implementado nuevas actualizaciones.

`

  if (added.length) {

    mensaje +=
`➕ *NUEVOS COMANDOS*

${added.map(formatearPlugin).join('\n\n')}

`
  }

  if (modified.length) {

    mensaje +=
`✏️ *COMANDOS ACTUALIZADOS*

${modified.map(formatearPlugin).join('\n\n')}

`
  }

  if (removed.length) {

    mensaje +=
`🗑️ *COMANDOS RETIRADOS*

${removed.map(p =>
  `• ${p.info.comando}`
).join('\n')}

`
  }

  mensaje +=
`━━━━━━━━━━━━━━━━━━

📊 *Total de cambios:* ${total}
📅 *Fecha:* ${new Date().toLocaleString(
  'es-UY',
  {
    timeZone: 'America/Montevideo'
  }
)}

🟢 *Código actualizado.*

_¡Seguimos mejorando para ustedes!_`

  return {
    mensaje,
    total
  }
}

// ============================================================
// 📡 ENVIAR AVISO A LOS 8 GRUPOS
// ============================================================

async function anunciarGrupos(conn, anuncio) {

  const resultado = {
    enviados: 0,
    fallos: 0,
    pendientes: 0
  }

  if (!anuncio) return resultado

  for (const grupo of GRUPOS) {

    if (pausado()) break

    try {

      await conn.sendMessage(
        grupo,
        {
          text: anuncio.mensaje
        }
      )

      resultado.enviados++

    } catch (error) {

      resultado.fallos++

      if (es429(error)) {
        activarPausa()
        break
      }

      console.warn(
        '[UPDATE AVISO]',
        grupo,
        error.message
      )
    }

    await sleep(
      CONFIG.intervaloEnvio
    )
  }

  resultado.pendientes =
    GRUPOS.length -
    resultado.enviados -
    resultado.fallos

  return resultado
}

// ============================================================
// 💬 RESPONDER AL OWNER
// ============================================================

async function responder(conn, m, texto) {

  try {

    await conn.sendMessage(
      m.chat,
      {
        text: texto
      },
      {
        quoted: m
      }
    )

  } catch (error) {

    if (es429(error)) {
      activarPausa()
    }

    console.warn(
      '[UPDATE RESPUESTA]',
      error.message
    )
  }
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  { conn, isROwner } = {}
) => {

  if (
    !conn ||
    !m?.isGroup ||
    !m.chat?.endsWith('@g.us') ||
    isROwner !== true
  ) return

  if (memoria.actualizando) {

    await responder(
      conn,
      m,
      '⏳ Ya hay una actualización en curso.'
    )

    return
  }

  if (pausado()) return

  memoria.actualizando = true

  const inicio = Date.now()

  let hasUpdates = false
  let updateError = null
  let remoteCommit = 'Desconocido'
  let respaldo = null

  let before = []
  let now = []

  let cambios = {
    added: [],
    removed: [],
    modified: []
  }

  let avisos = {
    enviados: 0,
    fallos: 0,
    pendientes: 0
  }

  let anuncio = null

  try {

    // ========================================================
    // 📸 ESTADO ANTERIOR REAL
    // ========================================================

    before = scanPlugins()

    // ========================================================
    // 📡 CONECTAR CON GITHUB
    // ========================================================

    await git('init')

    const remotes = await git('remote')

    if (!remotes.split(/\s+/).includes('origin')) {

      await git(
        'remote',
        'add',
        'origin',
        REPO
      )

    } else {

      const actual = await git(
        'remote',
        'get-url',
        'origin'
      )

      if (actual !== REPO) {
        throw Error(
          'El repositorio origin no coincide con REPO.'
        )
      }
    }

    // ========================================================
    // 📦 OBTENER CAMBIOS REMOTOS
    // ========================================================

    await git(
      'fetch',
      'origin',
      'main'
    )

    remoteCommit = await git(
      'log',
      '-1',
      'origin/main',
      '--pretty=format:%h - %s'
    )

    const diff = await git(
      'diff',
      '--name-status',
      'origin/main'
    )

    let head = ''

    try {

      head = await git(
        'rev-parse',
        'HEAD'
      )

    } catch {}

    const remoto = await git(
      'rev-parse',
      'origin/main'
    )

    // ========================================================
    // 🔄 APLICAR ACTUALIZACIÓN
    // ========================================================

    if (diff || head !== remoto) {

      respaldo = crearRespaldo()

      try {

        await git(
          'reset',
          '--hard',
          'origin/main'
        )

        hasUpdates = true

      } finally {

        restaurarRespaldo(respaldo)

        respaldo = null
      }
    }

    // ========================================================
    // 🧩 DETECTAR CAMBIOS REALES
    // ========================================================

    now = scanPlugins()

    cambios = comparar(
      before,
      now
    )

    guardarSnapshot(now)

    // ========================================================
    // 📢 ANUNCIAR SOLO CAMBIOS PÚBLICOS
    // ========================================================

    if (hasUpdates) {

      anuncio = crearAnuncio(cambios)

      if (anuncio) {

        avisos = await anunciarGrupos(
          conn,
          anuncio
        )
      }
    }

  } catch (error) {

    if (es429(error)) {
      activarPausa()
    }

    updateError = limpiar(
      error.message ||
      'Error desconocido',
      250
    )

    console.error(
      '[UPDATE]',
      updateError
    )

    if (respaldo) {

      console.error(
        '[UPDATE] Respaldo disponible en:',
        respaldo.dir
      )
    }

  } finally {

    // ========================================================
    // ⏱️ TIEMPO
    // ========================================================

    const duracion = (
      (Date.now() - inicio) / 1000
    ).toFixed(2)

    // ========================================================
    // 🎨 INFORME PRIVADO PARA EL OWNER
    // ========================================================

    let msg =
`╭━━━〔 🔄 ACTUALIZADOR 〕━━━⬣
┃ 🤖 *WHATSAPP-BOT*
┃ 📡 *GLOBAL UPDATE V3.0*
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 📦 VERSIÓN REMOTA 〕━━━⬣
┃ ${limpiar(remoteCommit, 150)}
╰━━━━━━━━━━━━━━━━━━━━⬣

`

    // ========================================================
    // 📊 ESTADO
    // ========================================================

    if (updateError) {

      msg +=
`╭━━━〔 ❌ ACTUALIZACIÓN 〕━━━⬣
┃ No se pudo completar.
┃ ⚠️ ${updateError}
╰━━━━━━━━━━━━━━━━━━━━⬣

`

    } else if (hasUpdates) {

      msg +=
`╭━━━〔 🟢 ACTUALIZACIÓN 〕━━━⬣
┃ ✅ Código actualizado.
┃ 🛡️ Respaldo restaurado.
╰━━━━━━━━━━━━━━━━━━━━⬣

`

    } else {

      msg +=
`╭━━━〔 🟡 ACTUALIZACIÓN 〕━━━⬣
┃ El bot ya está actualizado.
╰━━━━━━━━━━━━━━━━━━━━⬣

`
    }

    // ========================================================
    // 🧩 CAMBIOS EN PLUGINS
    // ========================================================

    msg +=
`╭━━━〔 🧩 CAMBIOS EN PLUGINS 〕━━━⬣
┃ ➕ Añadidos: ${cambios.added.length}
┃ ✏️ Modificados: ${cambios.modified.length}
┃ ❌ Eliminados: ${cambios.removed.length}
╰━━━━━━━━━━━━━━━━━━━━⬣

`

    // ========================================================
    // 📢 RESUMEN DE ANUNCIOS
    // ========================================================

    msg +=
`╭━━━〔 📡 ANUNCIO GLOBAL 〕━━━⬣
┃ 📦 Cambios públicos: ${anuncio?.total || 0}
┃ 👥 Notificados: ${avisos.enviados}/8
┃ ❌ Fallos: ${avisos.fallos}
┃ ⏳ Pendientes: ${avisos.pendientes}
┃ 👑 Comandos privados: excluidos
╰━━━━━━━━━━━━━━━━━━━━⬣

`

    if (
      !anuncio &&
      !updateError
    ) {

      msg +=
`ℹ️ No hay novedades públicas para anunciar.

`
    }

    // ========================================================
    // 📊 RESUMEN FINAL
    // ========================================================

    msg +=
`╭━━━〔 📊 RESUMEN 〕━━━⬣
┃ 📦 Plugins actuales: ${now.length || before.length}
┃ 🕐 Fecha: ${new Date().toLocaleString(
  'es-UY',
  {
    timeZone: 'America/Montevideo'
  }
)}
┃ ⏱️ Tiempo: ${duracion}s
╰━━━━━━━━━━━━━━━━━━━━⬣

`

    if (updateError) {

      msg +=
        '🔴 *ESTADO: ACTUALIZACIÓN CON ERROR*'

    } else if (hasUpdates) {

      msg +=
        '🟢 *ESTADO: CÓDIGO ACTUALIZADO*'

    } else {

      msg +=
        '🟡 *ESTADO: BOT YA ACTUALIZADO*'
    }

    try {

      if (!pausado()) {

        await responder(
          conn,
          m,
          msg
        )

      } else {

        console.log(msg)
      }

    } finally {

      memoria.actualizando = false
    }
  }
}

// ============================================================
// ⚙️ HANDLER
// ============================================================

handler.command = /^(update|up)$/i

handler.rowner = true
handler.group = true

export default handler
