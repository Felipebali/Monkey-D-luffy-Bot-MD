// 📂 plugins/update.js
// 🤖 WHATSAPP-BOT
// 🔄 UPDATE V4.0 SMART UPDATE ULTIMATE EDITION
// 📦 GitHub Update System
// 📢 Global Announcement System
// 🛡️ Backup & Rollback
// 🔒 Anti-429 Protection
// 🧠 Smart Plugin Detection
// ⚡ Node.js 24

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'

const ejecutar = promisify(execFile)

const ROOT = process.cwd()

const REPO =
  'https://github.com/Felipebali/Monkey-D-luffy-Bot-MD.git'

const VERSION = 'V4.0 ULTIMATE EDITION'

const DB = path.join(
  ROOT,
  'database',
  'smart-update.json'
)

const SNAPSHOT = path.join(
  ROOT,
  '.last_update_snapshot.json'
)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  intervaloEnvio: 3500,
  pausa429: 15 * 60 * 1000,
  timeoutGit: 120000,
  timeoutSyntax: 15000,
  historialMaximo: 30,
  maxNovedades: 5,
  maxMensaje: 55000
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
  'whatsapp-bot.update.v4'
)

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    ocupado: false
  }
}

const memoria = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🕒 FECHA URUGUAYA
// ============================================================

function fecha() {
  return new Date().toLocaleString('es-UY', {
    timeZone: 'America/Montevideo'
  })
}

// ============================================================
// 🧹 LIMPIAR TEXTO
// ============================================================

function limpiar(texto, max = 200) {
  return String(texto ?? '')
    .replace(/[\x00-\x1f]/g, ' ')
    .replace(/[@*_~`]/g, '')
    .trim()
    .slice(0, max)
}

// ============================================================
// 💾 BASE DE DATOS PERSISTENTE
// ============================================================

function guardarJSON(file, data) {

  fs.mkdirSync(path.dirname(file), {
    recursive: true
  })

  fs.writeFileSync(
    file + '.tmp',
    JSON.stringify(data, null, 2),
    { mode: 0o600 }
  )

  fs.renameSync(
    file + '.tmp',
    file
  )
}

function cargarDB() {

  try {

    const data = JSON.parse(
      fs.readFileSync(DB, 'utf8')
    )

    if (
      !data ||
      !Array.isArray(data.historial) ||
      !Array.isArray(data.pendientes)
    ) {
      throw Error('Base de actualizaciones inválida.')
    }

    return data

  } catch (error) {

    if (error.code !== 'ENOENT') {
      throw error
    }

    return {
      version: VERSION,
      pausaHasta: 0,
      ultimoCommit: '',
      commitAnterior: '',
      historial: [],
      pendientes: [],
      ultimaActualizacion: null
    }
  }
}

function guardarDB(db) {

  db.version = VERSION

  db.historial = db.historial.slice(
    0,
    CONFIG.historialMaximo
  )

  guardarJSON(DB, db)
}

// ============================================================
// 🔒 PROTECCIÓN CONTRA ERRORES 429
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

function pausado(db) {
  return Date.now() < Number(db.pausaHasta || 0)
}

function activarPausa(db) {

  db.pausaHasta =
    Date.now() + CONFIG.pausa429

  guardarDB(db)
}

function tiempoPausa(db) {

  return Math.max(
    0,
    Math.ceil(
      (Number(db.pausaHasta || 0) - Date.now()) /
      60000
    )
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
      maxBuffer: 32 * 1024 * 1024,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0'
      }
    }
  )

  return resultado.stdout.trim()
}

async function obtenerHead() {

  try {
    return await git('rev-parse', 'HEAD')
  } catch {
    return ''
  }
}

async function conectarGitHub() {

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
        'El repositorio origin no coincide con el autorizado.'
      )
    }
  }

  await git(
    'fetch',
    'origin',
    'main'
  )

  return await git(
    'rev-parse',
    'origin/main'
  )
}

// ============================================================
// 🛡️ PROTECCIÓN DE CAMBIOS LOCALES
// ============================================================

function esProtegido(nombre) {

  return PROTEGIDOS.some(item =>
    nombre === item ||
    nombre.startsWith(item + '/')
  )
}

async function cambiosLocales() {

  const staged = await git(
    'diff',
    '--cached',
    '--name-only',
    '-z'
  )

  const unstaged = await git(
    'diff',
    '--name-only',
    '-z'
  )

  const untracked = await git(
    'ls-files',
    '--others',
    '--exclude-standard',
    '-z'
  )

  return [...new Set([
    ...staged.split('\0'),
    ...unstaged.split('\0'),
    ...untracked.split('\0')
  ])].filter(nombre =>
    nombre &&
    !esProtegido(nombre)
  )
}

async function verificarCambiosLocales(destino) {

  const cambios = await cambiosLocales()

  if (!cambios.length) return

  const archivosRemotos = new Set(
    (await git(
      'ls-tree',
      '-r',
      '--name-only',
      '-z',
      destino
    )).split('\0')
  )

  const rastreados = new Set(
    (await git(
      'ls-files',
      '-z'
    )).split('\0')
  )

  const conflictos = cambios.filter(nombre => {

    if (rastreados.has(nombre)) {
      return true
    }

    return [...archivosRemotos].some(remoto =>
      remoto === nombre ||
      remoto.startsWith(nombre + '/') ||
      nombre.startsWith(remoto + '/')
    )
  })

  if (conflictos.length) {

    throw Error(
      'Existen cambios locales sin respaldar: ' +
      conflictos.slice(0, 8).join(', ')
    )
  }
}

// ============================================================
// 📝 LEER ETIQUETAS DE ACTUALIZACIÓN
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
// 👑 DETECCIÓN DE PLUGINS PRIVADOS
// ============================================================

function esPrivado(nombre, codigo) {

  if (
    /(^|[-_])(owner|rowner|propietario|creador|developer|sudo)([-_.]|$)/i
      .test(nombre)
  ) return true

  if (
    /^(update|up|_actualizaciones)\.js$/i
      .test(nombre)
  ) return true

  if (
    /handler\s*\.\s*(owner|rowner|mods|premium)\s*=\s*(?!false\b)/i
      .test(codigo)
  ) return true

  if (
    /handler\s*\[\s*['"](?:owner|rowner|mods|premium)['"]\s*\]\s*=/i
      .test(codigo)
  ) return true

  const acceso = leerCampo(
    codigo,
    'acceso'
  ).toLowerCase()

  if (
    ['owner', 'rowner', 'privado', 'interno']
      .includes(acceso)
  ) return true

  return false
}

// ============================================================
// 🧠 DETECTAR COMANDOS AUTOMÁTICAMENTE
// ============================================================

function comandosAutomaticos(codigo) {

  const comandos = []

  // handler.command = ['play', 'mp3']

  const array = codigo.match(
    /handler\s*\.\s*command\s*=\s*\[([\s\S]*?)\]/
  )

  if (array) {

    const contenido = array[1]

    const coincidencias = [
      ...contenido.matchAll(
        /['"]([a-z0-9_-]{1,40})['"]/gi
      )
    ]

    const resto = contenido
      .replace(
        /['"][a-z0-9_-]{1,40}['"]/gi,
        ''
      )
      .replace(/[\s,]/g, '')

    if (!resto) {

      for (const item of coincidencias) {
        comandos.push(item[1])
      }
    }
  }

  // handler.command = /^(play|mp3)$/i

  const regex = codigo.match(
    /handler\s*\.\s*command\s*=\s*\/\^\(([a-z0-9_|-]+)\)\$\/i?/i
  )

  if (regex) {
    comandos.push(...regex[1].split('|'))
  }

  // handler.command = /^play$/i

  const simple = codigo.match(
    /handler\s*\.\s*command\s*=\s*\/\^([a-z0-9_-]+)\$\/i?/i
  )

  if (simple) {
    comandos.push(simple[1])
  }

  // handler.command = 'play'

  const texto = codigo.match(
    /handler\s*\.\s*command\s*=\s*['"]([a-z0-9_-]+)['"]/i
  )

  if (texto) {
    comandos.push(texto[1])
  }

  return [...new Set(comandos)]
}

// ============================================================
// 🔐 COMANDOS INTERNOS EXCLUIDOS
// ============================================================

const COMANDOS_PRIVADOS = new Set([
  'up',
  'update',
  'eval',
  'exec',
  'shell',
  'restart',
  'reiniciar',
  'shutdown',
  'apagabot',
  'addowner',
  'delowner',
  'setowner',
  'getsession',
  'session',
  'backup',
  'restore',
  'rollback',
  'ln',
  'unln',
  'vln',
  'clrn',
  'analizar',
  'ko',
  'k5',
  'salir'
])

// ============================================================
// 📂 CATEGORÍAS AUTOMÁTICAS
// ============================================================

function obtenerCategoria(nombre, codigo, acceso) {

  const categoria = leerCampo(
    codigo,
    'categoria'
  ).toLowerCase()

  const categorias = {
    juegos: '🎮 MINIJUEGOS',
    musica: '🎵 MÚSICA',
    entretenimiento: '🎭 ENTRETENIMIENTO',
    admin: '🛡️ ADMINISTRACIÓN',
    stickers: '🎨 STICKERS',
    descargas: '📥 DESCARGAS',
    social: '💞 SOCIAL',
    general: '⚙️ GENERAL'
  }

  if (acceso === 'Administradores') {
    return categorias.admin
  }

  if (categorias[categoria]) {
    return categorias[categoria]
  }

  if (
    /juego|game|trivia|bandera|capital|mayormenor|adivinanza|math|ppt|ttt/i
      .test(nombre)
  ) return categorias.juegos

  if (
    /play|spotify|musica|audio|ytmp3/i
      .test(nombre)
  ) return categorias.musica

  if (
    /sticker|ttp|brat|attp/i
      .test(nombre)
  ) return categorias.stickers

  if (
    /pareja|hermano|casar|social|perfil/i
      .test(nombre)
  ) return categorias.social

  if (
    /descarga|download|tiktok|mediafire|youtube/i
      .test(nombre)
  ) return categorias.descargas

  return categorias.general
}

// ============================================================
// 🎯 IDENTIFICAR INFORMACIÓN PÚBLICA
// ============================================================

function obtenerInfo(nombre, codigo) {

  if (esPrivado(nombre, codigo)) {
    return null
  }

  const etiqueta = leerCampo(
    codigo,
    'acceso'
  ).toLowerCase()

  const declarado = leerCampo(
    codigo,
    'comando'
  )

  const accesoExplicito =
    ['publico', 'admin'].includes(etiqueta)

  // No anunciar plugins con permisos internos
  // dudosos sin clasificación explícita.

  if (
    !accesoExplicito &&
    /\b(isROwner|isOwner|global\s*\.\s*owner|isMods|isPrems)\b/
      .test(codigo)
  ) {
    return null
  }

  // Ignorar plugins automáticos sin comandos
  // públicos identificables.

  if (
    !accesoExplicito &&
    nombre.startsWith('_')
  ) {
    return null
  }

  let comandos = declarado
    ? declarado.split(/[\s,|]+/)
    : comandosAutomaticos(codigo)

  comandos = [...new Set(
    comandos.map(comando =>
      comando.replace(/^\./, '')
    )
  )].filter(comando =>
    /^[a-z0-9_-]{1,40}$/i.test(comando)
  )

  if (!comandos.length) {
    return null
  }

  // Si contiene comandos privados, excluir
  // todo el plugin del anuncio público.

  if (
    comandos.some(comando =>
      COMANDOS_PRIVADOS.has(
        comando.toLowerCase()
      )
    )
  ) {
    return null
  }

  const admin =
    etiqueta === 'admin' ||
    /handler\s*\.\s*admin\s*=\s*true\b/
      .test(codigo)

  const acceso = admin
    ? 'Administradores'
    : 'Todos los usuarios'

  const version = limpiar(
    leerCampo(codigo, 'version'),
    80
  )

  const novedades = [
    ...codigo.matchAll(
      /^\s*\/\/\s*@novedad\s+(.+)$/gim
    )
  ].map(item =>
    limpiar(item[1], 180)
  ).filter(Boolean)
    .slice(0, CONFIG.maxNovedades)

  return {
    comando: '.' + comandos[0],

    comandos: comandos.map(
      comando => '.' + comando
    ),

    acceso,
    version,
    novedades,

    categoria: obtenerCategoria(
      nombre,
      codigo,
      acceso
    )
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
    throw Error('Carpeta plugins no disponible.')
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

    const contenido = fs.readFileSync(
      path.join(dir, archivo.name)
    )

    resultado.push({
      name: archivo.name,

      hash: createHash('sha256')
        .update(contenido)
        .digest('hex'),

      info: obtenerInfo(
        archivo.name,
        contenido.toString('utf8')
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

  return {

    added: after.filter(
      p => !anteriores.has(p.name)
    ),

    removed: before.filter(
      p => !actuales.has(p.name)
    ),

    modified: after.filter(p => {

      const anterior = anteriores.get(p.name)

      return anterior &&
        anterior.hash !== p.hash
    })
  }
}

// ============================================================
// 📦 ARCHIVOS MODIFICADOS ENTRE COMMITS
// ============================================================

async function archivosModificados(anterior, nuevo) {

  if (!anterior) {

    return (await git(
      'ls-tree',
      '-r',
      '--name-only',
      '-z',
      nuevo
    )).split('\0').filter(Boolean)
  }

  return (await git(
    'diff',
    '--name-only',
    '-z',
    anterior,
    nuevo
  )).split('\0').filter(Boolean)
}

// ============================================================
// 🧪 VALIDAR SINTAXIS ANTES DE ACTUALIZAR
// ============================================================

async function validarSintaxis(commit, archivos) {

  const dir = fs.mkdtempSync(
    path.join(
      os.tmpdir(),
      'whatsapp-syntax-'
    )
  )

  let verificados = 0

  try {

    let tipo = 'module'

    try {

      const contenido = await git(
        'show',
        `${commit}:package.json`
      )

      const pkg = JSON.parse(contenido)

      tipo = pkg.type === 'module'
        ? 'module'
        : 'commonjs'

    } catch (error) {

      throw Error(
        'No se pudo validar package.json remoto.'
      )
    }

    guardarJSON(
      path.join(dir, 'package.json'),
      { type: tipo }
    )

    const existentes = new Set(
      (await git(
        'ls-tree',
        '-r',
        '--name-only',
        '-z',
        commit
      )).split('\0')
    )

    for (const archivo of archivos) {

      if (
        !/\.(js|mjs|cjs)$/i.test(archivo) ||
        !existentes.has(archivo) ||
        esProtegido(archivo)
      ) continue

      const contenido = await git(
        'show',
        `${commit}:${archivo}`
      )

      const temporal = path.join(
        dir,
        `check-${verificados}${path.extname(archivo)}`
      )

      fs.writeFileSync(
        temporal,
        contenido
      )

      try {

        await ejecutar(
          process.execPath,
          ['--check', temporal],
          {
            timeout: CONFIG.timeoutSyntax,
            maxBuffer: 1024 * 1024
          }
        )

      } catch {

        throw Error(
          `Error de sintaxis en ${archivo}.`
        )
      }

      verificados++
    }

    return verificados

  } finally {

    fs.rmSync(dir, {
      recursive: true,
      force: true
    })
  }
}

// ============================================================
// 🛡️ CREAR RESPALDO SEGURO
// ============================================================

function crearRespaldo() {

  const dir = fs.mkdtempSync(
    path.join(
      os.tmpdir(),
      'whatsapp-update-'
    )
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
// 🛡️ RESTAURAR RESPALDO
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
}

function eliminarRespaldo(respaldo) {

  if (!respaldo) return

  fs.rmSync(respaldo.dir, {
    recursive: true,
    force: true
  })
}

// ============================================================
// 🔄 APLICAR COMMIT CON ROLLBACK AUTOMÁTICO
// ============================================================

async function aplicarCommit(anterior, nuevo) {

  if (!anterior) {

    throw Error(
      'No existe un commit local válido. ' +
      'Inicializá el repositorio antes de actualizar.'
    )
  }

  await verificarCambiosLocales(nuevo)

  const respaldo = crearRespaldo()

  let aplicado = false

  try {

    await git(
      'reset',
      '--hard',
      nuevo
    )

    aplicado = true

    restaurarRespaldo(respaldo)

    const head = await obtenerHead()

    if (head !== nuevo) {
      throw Error('No se pudo verificar el commit instalado.')
    }

    // Verificar que la carpeta de plugins
    // pueda leerse correctamente.

    scanPlugins()

    eliminarRespaldo(respaldo)

    return true

  } catch (error) {

    try {

      const headActual = await obtenerHead()

      if (
        aplicado ||
        headActual !== anterior
      ) {

        await git(
          'reset',
          '--hard',
          anterior
        )
      }

      restaurarRespaldo(respaldo)

      eliminarRespaldo(respaldo)

    } catch {

      console.error(
        '[SMART UPDATE] Respaldo de emergencia:',
        respaldo.dir
      )

      throw Error(
        'Falló la recuperación automática. ' +
        'Revisá el respaldo desde la consola.'
      )
    }

    throw Error(
      `${error.message} — Código anterior recuperado.`
    )
  }
}

// ============================================================
// 🎨 PANEL GENERAL
// ============================================================

function panel(titulo, contenido) {

  return `╭━━━〔 🤖 WHATSAPP-BOT 〕━━━⬣
┃ ${titulo}
╰━━━━━━━━━━━━━━━━━━━━⬣

${contenido}`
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

  const categorias = new Map()

  function agregar(plugin, estado) {

    const categoria =
      plugin.info.categoria || '⚙️ GENERAL'

    if (!categorias.has(categoria)) {
      categorias.set(categoria, [])
    }

    categorias.get(categoria).push({
      plugin,
      estado
    })
  }

  for (const plugin of added) {
    agregar(plugin, 'Nuevo')
  }

  for (const plugin of modified) {
    agregar(plugin, 'Actualizado')
  }

  for (const plugin of removed) {
    agregar(plugin, 'Retirado')
  }

  const total =
    added.length +
    modified.length +
    removed.length

  if (!total) return null

  let mensaje =
`╭━━〔 🤖 *WHATSAPP-BOT* 〕━━╮
│ 🚀 *ACTUALIZACIÓN OFICIAL*
╰━━━━━━━━━━━━━━━━━━╯

✨ ¡Tenemos nuevas mejoras disponibles!

`

  for (const [categoria, items] of categorias) {

    mensaje += `*${categoria}*\n\n`

    for (const { plugin, estado } of items) {

      const info = plugin.info

      const emoji =
        estado === 'Nuevo'
          ? '➕'
          : estado === 'Retirado'
            ? '🗑️'
            : '🔄'

      mensaje +=
        `${emoji} *${info.comando}* — ${estado}\n`

      if (estado !== 'Retirado') {

        if (info.version) {
          mensaje += `   📦 ${info.version}\n`
        }

        for (const novedad of info.novedades) {
          mensaje += `   • ${novedad}\n`
        }
      }

      mensaje += '\n'
    }
  }

  mensaje +=
`━━━━━━━━━━━━━━━━━━

📊 *RESUMEN*

➕ Nuevos comandos: ${added.length}
🔄 Actualizados: ${modified.length}
🗑️ Retirados: ${removed.length}
📦 Total de novedades: ${total}

📅 ${fecha()}

🟢 *Código actualizado.*

_Gracias por formar parte de nuestra comunidad._

_¡Seguimos evolucionando! 🐾_`

  // Mantener un solo mensaje por grupo.
  // Si las descripciones son demasiado largas,
  // utilizar un resumen compacto.

  if (mensaje.length > CONFIG.maxMensaje) {

    mensaje =
`🤖 *WHATSAPP-BOT*

🚀 *ACTUALIZACIÓN OFICIAL*

${[...categorias.entries()].map(
  ([categoria, items]) =>
    `*${categoria}*\n` +
    items.map(({ plugin, estado }) =>
      `• ${plugin.info.comando} — ${estado}`
    ).join('\n')
).join('\n\n')}

📦 Total: ${total}

_¡Seguimos mejorando para ustedes!_`
  }

  if (mensaje.length > CONFIG.maxMensaje) {

    throw Error(
      'El anuncio supera el tamaño máximo configurado.'
    )
  }

  return {
    mensaje,
    total,
    added: added.length,
    modified: modified.length,
    removed: removed.length
  }
}

// ============================================================
// 💾 REGISTRAR AVISOS PENDIENTES
// ============================================================

function registrarAnuncio(db, anuncio, commit) {

  if (!anuncio) return

  const id = createHash('sha256')
    .update(commit)
    .update(anuncio.mensaje)
    .digest('hex')

  for (const grupo of GRUPOS) {

    const existe = db.pendientes.some(item =>
      item.id === id &&
      item.grupo === grupo
    )

    if (existe) continue

    db.pendientes.push({
      id,
      commit,
      grupo,
      mensaje: anuncio.mensaje,
      fecha: fecha(),
      intentos: 0,
      estado: 'pendiente'
    })
  }
}

// ============================================================
// 📡 ENVIAR AVISOS PENDIENTES
// ============================================================

async function enviarPendientes(conn, db) {

  const resultado = {
    enviados: 0,
    fallos: 0,
    pendientes: 0
  }

  if (pausado(db)) {

    resultado.pendientes =
      db.pendientes.length

    return resultado
  }

  for (const item of [...db.pendientes]) {

    if (pausado(db)) break

    if (!GRUPOS.includes(item.grupo)) {
      continue
    }

    // Un envío interrumpido por un cierre
    // inesperado puede haber llegado al grupo.
    // No repetirlo automáticamente.

    if (item.estado === 'enviando') {
      item.estado = 'incierto'
      guardarDB(db)
      continue
    }

    if (item.estado === 'incierto') {
      continue
    }

    item.estado = 'enviando'
    item.intentos++

    guardarDB(db)

    try {

      const enviado = await conn.sendMessage(
        item.grupo,
        {
          text: item.mensaje
        }
      )

      if (!enviado?.key?.id) {

        item.estado = 'incierto'

        resultado.fallos++

        guardarDB(db)

        continue
      }

    } catch (error) {

      resultado.fallos++

      if (es429(error)) {

        item.estado = 'pendiente'

        activarPausa(db)

        break
      }

      // Otros errores pueden ser ambiguos:
      // evitar duplicados si WhatsApp recibió
      // el mensaje pero falló la confirmación.

      item.estado = 'incierto'

      guardarDB(db)

      console.warn(
        '[SMART UPDATE AVISO]',
        item.grupo,
        limpiar(error.message)
      )

      await sleep(CONFIG.intervaloEnvio)

      continue
    }

    db.pendientes = db.pendientes.filter(
      pendiente =>
        pendiente.id !== item.id ||
        pendiente.grupo !== item.grupo
    )

    resultado.enviados++

    guardarDB(db)

    await sleep(CONFIG.intervaloEnvio)
  }

  resultado.pendientes =
    db.pendientes.length

  return resultado
}

// ============================================================
// 💬 RESPONDER EN EL GRUPO
// ============================================================

async function responder(conn, m, db, texto) {

  if (pausado(db)) {
    console.log(texto)
    return
  }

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
      activarPausa(db)
    }

    console.warn(
      '[SMART UPDATE RESPUESTA]',
      limpiar(error.message)
    )
  }
}

// ============================================================
// 📋 MENÚ DEL ACTUALIZADOR
// ============================================================

function menu() {

  return panel(
    '🔄 *SMART UPDATE V4.0*',

`👑 *Comandos exclusivos del owner*

.up
Actualizar y anunciar novedades.

.up check
Consultar cambios disponibles.

.up silent
Actualizar sin publicar anuncios.

.up status
Consultar estado del sistema.

.up retry
Reintentar avisos pendientes.

.up retry confirm
Reintentar también avisos inciertos.

.up rollback
Recuperar el código anterior.

.up historial
Consultar historial de actualizaciones.

.up menu
Mostrar este menú.

━━━━━━━━━━━━━━━━━━

⚡ Node.js ${process.versions.node}
📦 ${VERSION}
👥 Grupos autorizados: ${GRUPOS.length}`
  )
}

// ============================================================
// 📊 CONSULTAR ESTADO
// ============================================================

async function mostrarEstado(conn, m, db) {

  const head = await obtenerHead()

  const inciertos = db.pendientes.filter(
    item =>
      item.estado === 'incierto' ||
      item.estado === 'enviando'
  ).length

  await responder(
    conn,
    m,
    db,

    panel(
      '📊 *ESTADO DEL ACTUALIZADOR*',

`📦 Versión: ${VERSION}
⚡ Node.js: ${process.versions.node}

🔖 Commit actual: ${head.slice(0, 12) || 'Desconocido'}

📅 Última actualización:
${db.ultimaActualizacion || 'Sin registros'}

📢 Avisos pendientes: ${db.pendientes.length}
⚠️ Envíos inciertos: ${inciertos}
📚 Historial: ${db.historial.length}
👥 Grupos: ${GRUPOS.length}

🔒 Protección 429: ${
  pausado(db)
    ? `Activa (${tiempoPausa(db)} min)`
    : 'Disponible'
}

🟢 Sistema operativo.`
    )
  )
}

// ============================================================
// 📚 MOSTRAR HISTORIAL
// ============================================================

async function mostrarHistorial(conn, m, db) {

  if (!db.historial.length) {

    return responder(
      conn,
      m,
      db,
      panel(
        '📚 *HISTORIAL*',
        'Todavía no hay actualizaciones registradas.'
      )
    )
  }

  const contenido = db.historial
    .slice(0, 8)
    .map((item, index) =>

`${index + 1}. *${item.tipo}*
📅 ${item.fecha}
🔖 ${item.anterior.slice(0, 7)} → ${item.nuevo.slice(0, 7)}
➕ Añadidos: ${item.added}
🔄 Modificados: ${item.modified}
🗑️ Eliminados: ${item.removed}
📢 Anuncio: ${item.silent ? 'Silencioso' : 'Global'}`

    ).join(
      '\n\n━━━━━━━━━━━━━━━━━━\n\n'
    )

  await responder(
    conn,
    m,
    db,
    panel(
      '📚 *HISTORIAL DE ACTUALIZACIONES*',
      contenido
    )
  )
}

// ============================================================
// 🔎 CONSULTAR ACTUALIZACIONES
// ============================================================

async function consultarCambios(conn, m, db) {

  const anterior = await obtenerHead()

  const nuevo = await conectarGitHub()

  if (anterior === nuevo) {

    return responder(
      conn,
      m,
      db,
      panel(
        '🟢 *SIN ACTUALIZACIONES*',
        'El código ya coincide con GitHub.'
      )
    )
  }

  const archivos = await archivosModificados(
    anterior,
    nuevo
  )

  const plugins = archivos.filter(
    nombre => nombre.startsWith('plugins/')
  )

  const locales = await cambiosLocales()

  const dependencias = archivos.some(
    nombre =>
      nombre === 'package.json' ||
      nombre === 'package-lock.json'
  )

  await responder(
    conn,
    m,
    db,

    panel(
      '📦 *ACTUALIZACIÓN DISPONIBLE*',

`🔖 Actual: ${anterior.slice(0, 12) || 'Sin commit'}
🔖 Nuevo: ${nuevo.slice(0, 12)}

📂 Archivos modificados: ${archivos.length}
🧩 Plugins afectados: ${plugins.length}
📝 Cambios locales: ${locales.length}

📦 Dependencias modificadas: ${
  dependencias ? 'Sí' : 'No'
}

${plugins.slice(0, 20).map(
  nombre => `• ${limpiar(nombre, 100)}`
).join('\n')}

━━━━━━━━━━━━━━━━━━

💡 Usá *.up* para actualizar.

_No se modificó el código._`
    )
  )
}

// ============================================================
// 🔙 ROLLBACK MANUAL
// ============================================================

async function rollback(conn, m, db) {

  const actual = await obtenerHead()

  const anterior = db.commitAnterior

  if (
    !anterior ||
    !/^[a-f0-9]{40,64}$/i.test(anterior) ||
    actual === anterior
  ) {

    return responder(
      conn,
      m,
      db,
      panel(
        '⚠️ *ROLLBACK NO DISPONIBLE*',
        'No hay una versión anterior registrada.'
      )
    )
  }

  const archivos = await archivosModificados(
    actual,
    anterior
  )

  await validarSintaxis(
    anterior,
    archivos
  )

  const before = scanPlugins()

  await aplicarCommit(
    actual,
    anterior
  )

  const now = scanPlugins()

  const cambios = comparar(
    before,
    now
  )

  db.commitAnterior = actual
  db.ultimoCommit = anterior

  // Cancelar anuncios de versiones que
  // ya no están instaladas.

  db.pendientes = []

  db.ultimaActualizacion = fecha()

  db.historial.unshift({
    tipo: 'Rollback',
    fecha: fecha(),
    anterior: actual,
    nuevo: anterior,
    added: cambios.added.length,
    modified: cambios.modified.length,
    removed: cambios.removed.length,
    silent: true
  })

  guardarDB(db)

  guardarJSON(
    SNAPSHOT,
    now
  )

  await responder(
    conn,
    m,
    db,

    panel(
      '🔙 *ROLLBACK COMPLETADO*',

`🔖 Código restaurado:
${anterior.slice(0, 12)}

🛡️ Archivos protegidos conservados.
📢 Avisos anteriores cancelados.

⚠️ Reiniciá el bot para asegurar que
se cargue el código restaurado.`
    )
  )
}

// ============================================================
// 🔄 ACTUALIZACIÓN PRINCIPAL
// ============================================================

async function actualizar(conn, m, db, silent) {

  const inicio = Date.now()

  const anterior = await obtenerHead()

  const nuevo = await conectarGitHub()

  // ==========================================================
  // 🟡 SIN CAMBIOS NUEVOS
  // ==========================================================

  if (anterior === nuevo) {

    let resultado = {
      enviados: 0,
      fallos: 0,
      pendientes: db.pendientes.length
    }

    if (!silent) {

      resultado = await enviarPendientes(
        conn,
        db
      )
    }

    return responder(
      conn,
      m,
      db,

      panel(
        '🟡 *BOT YA ACTUALIZADO*',

`📦 No se encontraron nuevos commits.

🔖 Versión: ${nuevo.slice(0, 12)}

📢 Avisos recuperados: ${resultado.enviados}
⏳ Pendientes: ${resultado.pendientes}

_No se generaron anuncios nuevos._`
      )
    )
  }

  // ==========================================================
  // 🛡️ VALIDAR CAMBIOS LOCALES
  // ==========================================================

  await verificarCambiosLocales(nuevo)

  // ==========================================================
  // 📸 ESTADO ANTERIOR
  // ==========================================================

  const before = scanPlugins()

  const archivos = await archivosModificados(
    anterior,
    nuevo
  )

  // ==========================================================
  // 🧪 VALIDACIÓN PREVIA
  // ==========================================================

  const verificados = await validarSintaxis(
    nuevo,
    archivos
  )

  // ==========================================================
  // 📦 DEPENDENCIAS
  // ==========================================================

  const dependencias = archivos.some(
    nombre =>
      nombre === 'package.json' ||
      nombre === 'package-lock.json'
  )

  // ==========================================================
  // 🔄 INSTALAR ACTUALIZACIÓN
  // ==========================================================

  await aplicarCommit(
    anterior,
    nuevo
  )

  // ==========================================================
  // 🧩 DETECTAR CAMBIOS REALES
  // ==========================================================

  const now = scanPlugins()

  const cambios = comparar(
    before,
    now
  )

  const totalCambios =
    cambios.added.length +
    cambios.modified.length +
    cambios.removed.length

  const anuncio = crearAnuncio(cambios)

  const publicos = anuncio?.total || 0

  const omitidos =
    totalCambios - publicos

  // ==========================================================
  // 💾 GUARDAR HISTORIAL Y AVISOS
  // ==========================================================

  db.commitAnterior = anterior
  db.ultimoCommit = nuevo
  db.ultimaActualizacion = fecha()

  db.historial.unshift({
    tipo: 'Actualización',
    fecha: fecha(),
    anterior,
    nuevo,
    added: cambios.added.length,
    modified: cambios.modified.length,
    removed: cambios.removed.length,
    publicos,
    omitidos,
    verificados,
    dependencias,
    silent
  })

  // No anunciar versiones anteriores
  // que hayan sido reemplazadas.

  const avisosAnteriores =
    db.pendientes.length

  db.pendientes = db.pendientes.filter(
    item => item.commit === nuevo
  )

  if (!silent && anuncio) {

    registrarAnuncio(
      db,
      anuncio,
      nuevo
    )
  }

  guardarDB(db)

  guardarJSON(
    SNAPSHOT,
    now
  )

  // ==========================================================
  // 📢 ANUNCIAR A LOS OCHO GRUPOS
  // ==========================================================

  let resultado = {
    enviados: 0,
    fallos: 0,
    pendientes: db.pendientes.length
  }

  if (!silent && anuncio) {

    resultado = await enviarPendientes(
      conn,
      db
    )
  }

  // ==========================================================
  // ⏱️ TIEMPO TOTAL
  // ==========================================================

  const duracion = (
    (Date.now() - inicio) / 1000
  ).toFixed(2)

  // ==========================================================
  // 🎨 INFORME DEL OWNER
  // ==========================================================

  let msg =
`╭━━━〔 🔄 SMART UPDATE 〕━━━⬣
┃ 🤖 *WHATSAPP-BOT*
┃ 👑 *INFORME DEL OWNER*
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 📦 VERSIONES 〕━━━⬣
┃ Anterior: ${anterior.slice(0, 12)}
┃ Nueva: ${nuevo.slice(0, 12)}
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 🛡️ VERIFICACIÓN 〕━━━⬣
┃ ✅ Código actualizado
┃ ✅ Sintaxis comprobada
┃ 🧪 Archivos verificados: ${verificados}
┃ ✅ Configuración respaldada
┃ ✅ Sesiones respaldadas
┃ ✅ Base de datos respaldada
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 🧩 PLUGINS 〕━━━⬣
┃ ➕ Añadidos: ${cambios.added.length}
┃ ✏️ Modificados: ${cambios.modified.length}
┃ 🗑️ Eliminados: ${cambios.removed.length}
┃ 📦 Total actual: ${now.length}
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 📡 ANUNCIO GLOBAL 〕━━━⬣
┃ 📢 Públicos: ${publicos}
┃ 🔒 Omitidos: ${omitidos}
┃ 👥 Notificados: ${resultado.enviados}/8
┃ ❌ Fallos: ${resultado.fallos}
┃ ⏳ Pendientes: ${resultado.pendientes}
┃ 🔕 Modo: ${silent ? 'Silencioso' : 'Global'}
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 📊 RESUMEN 〕━━━⬣
┃ ⚡ Node.js: ${process.versions.node}
┃ 📅 ${fecha()}
┃ ⏱️ Tiempo: ${duracion}s
╰━━━━━━━━━━━━━━━━━━━━⬣

`

  if (avisosAnteriores) {

    msg +=
      'ℹ️ Se descartaron avisos de versiones anteriores.\n\n'
  }

  if (dependencias) {

    msg +=
`⚠️ *DEPENDENCIAS MODIFICADAS*

Se detectaron cambios en package.json
o package-lock.json.

Revisá las dependencias antes de
reiniciar el bot.

`
  }

  if (resultado.pendientes) {

    msg +=
`📢 Hay avisos pendientes.

Usá *.up retry* para recuperarlos.

`
  }

  if (pausado(db)) {

    msg +=
      `🔒 Pausa 429: ${tiempoPausa(db)} minutos.\n\n`
  }

  msg +=
`🟢 *CÓDIGO ACTUALIZADO CORRECTAMENTE*

ℹ️ La sintaxis fue comprobada.
La carga efectiva de los plugins
depende del cargador del bot.`

  await responder(
    conn,
    m,
    db,
    msg
  )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    conn,
    isROwner,
    args = [],
    text = ''
  } = {}
) => {

  // Exclusivamente owners originales.
  // Solo grupos. Nunca mensajes privados.

  if (
    !conn ||
    !m?.isGroup ||
    !m.chat?.endsWith('@g.us') ||
    isROwner !== true
  ) return

  if (memoria.ocupado) return

  memoria.ocupado = true

  let db

  try {

    db = cargarDB()

    const parametros = (
      text ||
      args.join(' ') ||
      ''
    ).trim().toLowerCase()

    const [accion = '', confirmacion = ''] =
      parametros.split(/\s+/)

    // ========================================================
    // 🔒 PROTECCIÓN CONTRA 429
    // ========================================================

    if (pausado(db)) {

      console.log(
        `[SMART UPDATE] Pausa activa: ${tiempoPausa(db)} min.`
      )

      return
    }

    // ========================================================
    // 📋 MENÚ
    // ========================================================

    if (
      ['menu', 'help', 'ayuda'].includes(accion)
    ) {

      return await responder(
        conn,
        m,
        db,
        menu()
      )
    }

    // ========================================================
    // 📊 ESTADO
    // ========================================================

    if (accion === 'status') {

      return await mostrarEstado(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // 📚 HISTORIAL
    // ========================================================

    if (
      ['historial', 'history'].includes(accion)
    ) {

      return await mostrarHistorial(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // 🔎 CONSULTAR CAMBIOS
    // ========================================================

    if (accion === 'check') {

      return await consultarCambios(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // 🔙 ROLLBACK
    // ========================================================

    if (accion === 'rollback') {

      return await rollback(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // 📡 RECUPERAR AVISOS PENDIENTES
    // ========================================================

    if (accion === 'retry') {

      const actual = await obtenerHead()

      // No enviar avisos de una versión
      // que ya no se encuentra instalada.

      db.pendientes = db.pendientes.filter(
        item => item.commit === actual
      )

      if (confirmacion === 'confirm') {

        for (const item of db.pendientes) {

          if (
            item.estado === 'incierto' ||
            item.estado === 'enviando'
          ) {
            item.estado = 'pendiente'
          }
        }
      }

      guardarDB(db)

      const resultado = await enviarPendientes(
        conn,
        db
      )

      const inciertos = db.pendientes.filter(
        item =>
          item.estado === 'incierto' ||
          item.estado === 'enviando'
      ).length

      return await responder(
        conn,
        m,
        db,

        panel(
          '📡 *RECUPERACIÓN DE AVISOS*',

`✅ Enviados: ${resultado.enviados}
❌ Fallos: ${resultado.fallos}
⏳ Pendientes: ${resultado.pendientes}
⚠️ Inciertos: ${inciertos}

${inciertos
  ? 'Usá *.up retry confirm* únicamente si verificaste que los avisos inciertos no llegaron.'
  : 'Proceso de recuperación finalizado.'}`
        )
      )
    }

    // ========================================================
    // 🔕 ACTUALIZACIÓN SILENCIOSA
    // ========================================================

    if (accion === 'silent') {

      return await actualizar(
        conn,
        m,
        db,
        true
      )
    }

    // ========================================================
    // 🚀 ACTUALIZACIÓN GLOBAL
    // ========================================================

    if (!accion) {

      return await actualizar(
        conn,
        m,
        db,
        false
      )
    }

    // ========================================================
    // ❓ OPCIÓN DESCONOCIDA
    // ========================================================

    await responder(
      conn,
      m,
      db,
      menu()
    )

  } catch (error) {

    if (db && es429(error)) {

      try {
        activarPausa(db)
      } catch {}
    }

    console.error(
      '[SMART UPDATE]',
      limpiar(error.message, 300)
    )

    if (db && !pausado(db)) {

      await responder(
        conn,
        m,
        db,

        panel(
          '🔴 *ERROR DE ACTUALIZACIÓN*',

`⚠️ No se pudo completar el proceso.

📝 Motivo:
${limpiar(error.message, 250)}

ℹ️ Revisá el estado del repositorio
y la consola del hosting.

_No se generará un anuncio nuevo desde este bloque de error._`
        )
      )
    }

  } finally {

    memoria.ocupado = false
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.command = /^(update|up)$/i

handler.rowner = true
handler.group = true

export default handler
