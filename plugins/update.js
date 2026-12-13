/**
 * 📂 plugins/update.js
 * 🤖 WHATSAPP-BOT
 * 🔄 V4.3 STABLE EDITION
 *
 * Compatible con Node.js 24.
 * Sin dependencias adicionales.
 */

// @comando up update
// @acceso owner
// @version V4.3 STABLE EDITION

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

const VERSION = 'V4.3 STABLE EDITION'

const DB = path.join(ROOT, 'database', 'smart-update.json')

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
// 👥 OCHO GRUPOS ORIGINALES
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

const KEY = Symbol.for('whatsapp-bot.update.v4')

if (!globalThis[KEY]) {
  globalThis[KEY] = {
    ocupado: false
  }
}

const memoria = globalThis[KEY]

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🛠️ UTILIDADES
// ============================================================

function fecha() {
  return new Date().toLocaleString('es-UY', {
    timeZone: 'America/Montevideo'
  })
}

function limpiar(valor, max = 200) {
  return String(valor ?? '')
    .replace(
      /https?:\/\/[^/\s]+@/gi,
      'https://[OCULTO]@'
    )
    .replace(
      /(?:ghp_|gho_|ghu_|ghs_|ghr_|github_pat_)[a-z0-9_]+/gi,
      '[TOKEN OCULTO]'
    )
    .replace(/[\x00-\x1F\x7F]/g, ' ')
    .replace(/[@*_~`]/g, '')
    .trim()
    .slice(0, max)
}

function hash(valor) {
  return createHash('sha256')
    .update(valor)
    .digest('hex')
}

function commitValido(valor) {
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i
    .test(String(valor || ''))
}

function protegido(nombre) {
  return PROTEGIDOS.some(item =>
    nombre === item ||
    nombre.startsWith(item + '/')
  )
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function guardarJSON(archivo, datos) {

  fs.mkdirSync(path.dirname(archivo), {
    recursive: true
  })

  const temporal = archivo + '.tmp'

  fs.writeFileSync(
    temporal,
    JSON.stringify(datos, null, 2),
    { mode: 0o600 }
  )

  fs.renameSync(temporal, archivo)
}

function cargarDB() {

  let db

  try {

    db = JSON.parse(
      fs.readFileSync(DB, 'utf8')
    )

  } catch (error) {

    if (error.code !== 'ENOENT') {
      throw error
    }

    db = {
      version: 4.3,
      pausaHasta: 0,
      ultimoCommit: '',
      commitAnterior: '',
      ultimaActualizacion: null,
      historial: [],
      pendientes: [],
      enviados: [],
      registrados: []
    }
  }

  if (
    !db ||
    !Array.isArray(db.historial) ||
    !Array.isArray(db.pendientes)
  ) {
    throw Error('Base de actualizaciones inválida.')
  }

  if (!Array.isArray(db.enviados)) {
    db.enviados = []
  }

  if (!Array.isArray(db.registrados)) {
    db.registrados = []
  }

  db.version = 4.3

  db.pendientes = db.pendientes.filter(item =>
    item &&
    GRUPOS.includes(item.grupo) &&
    typeof item.mensaje === 'string'
  )

  return db
}

function guardarDB(db) {

  db.historial = db.historial.slice(
    0,
    CONFIG.historialMaximo
  )

  guardarJSON(DB, db)
}

// ============================================================
// 🔒 PROTECCIÓN 429
// ============================================================

function es429(error) {

  return [
    error,
    error?.message,
    error?.status,
    error?.statusCode,
    error?.data?.statusCode,
    error?.output?.statusCode
  ].some(valor =>
    /(?:\b429\b|rate[-_ ]?overlimit|rate limit|too many requests)/i
      .test(String(valor ?? ''))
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

// ============================================================
// 📦 EJECUTAR GIT
// ============================================================

async function gitRaw(...args) {

  try {

    const { stdout } = await ejecutar(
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

    return stdout

  } catch (error) {

    throw Error(
      limpiar(
        error?.stderr ||
        error?.message ||
        'Error de Git.',
        1500
      )
    )
  }
}

async function git(...args) {
  return (await gitRaw(...args)).trim()
}

async function obtenerHead() {

  try {
    return await git('rev-parse', 'HEAD')
  } catch {
    return ''
  }
}

// ============================================================
// 🌐 NORMALIZAR REPOSITORIO GITHUB
// ============================================================

function normalizarRepositorio(valor) {

  const original = String(valor || '').trim()

  if (!original) return null

  let ruta = ''

  // Formato SSH:
  // git@github.com:Felipebali/repositorio.git

  const ssh = original.match(
    /^git@github\.com:([^?#\s]+)$/i
  )

  if (ssh) {

    ruta = ssh[1]

  } else {

    try {

      const url = new URL(original)

      if (
        !['https:', 'ssh:'].includes(url.protocol)
      ) {
        return null
      }

      if (
        url.hostname.toLowerCase() !== 'github.com'
      ) {
        return null
      }

      if (
        url.port &&
        !(
          url.protocol === 'ssh:' &&
          url.port === '22'
        )
      ) {
        return null
      }

      if (url.search || url.hash) {
        return null
      }

      ruta = url.pathname

    } catch {

      return null
    }
  }

  ruta = ruta
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.git$/i, '')

  if (
    !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i
      .test(ruta)
  ) {
    return null
  }

  return 'github.com/' + ruta.toLowerCase()
}

// ============================================================
// 🛡️ VALIDAR REPOSITORIO AUTORIZADO
// ============================================================

function repositorioAutorizado(valor) {

  const actual = normalizarRepositorio(valor)

  const autorizado = normalizarRepositorio(REPO)

  return Boolean(
    actual &&
    autorizado &&
    actual === autorizado
  )
}

// ============================================================
// 🌐 CONECTAR CON GITHUB — FIX V4.3
// ============================================================

async function conectarGitHub() {

  if (!fs.existsSync(path.join(ROOT, '.git'))) {
    await git('init')
  }

  const remotos = (
    await git('remote')
  ).split(/\r?\n/)

  if (!remotos.includes('origin')) {

    await git(
      'remote',
      'add',
      'origin',
      REPO
    )
  }

  // Obtener URL efectiva de Git.
  // No mostrar credenciales en consola.

  const urls = (
    await git(
      'remote',
      'get-url',
      '--all',
      'origin'
    )
  ).split(/\r?\n/).filter(Boolean)

  if (
    !urls.length ||
    !urls.every(repositorioAutorizado)
  ) {

    throw Error(
      'Origin apunta a un repositorio diferente del autorizado. Revisá la configuración de Git.'
    )
  }

  // Se conserva la URL original y su autenticación.
  // No se elimina origin ni se modifica su contraseña.

  await git(
    'fetch',
    'origin',
    '+refs/heads/main:refs/remotes/origin/main'
  )

  const commit = await git(
    'rev-parse',
    'refs/remotes/origin/main'
  )

  if (!commitValido(commit)) {
    throw Error('Commit remoto inválido.')
  }

  return commit
}

// ============================================================
// 🛡️ DETECTAR CAMBIOS LOCALES
// ============================================================

async function cambiosLocales() {

  const staged = await gitRaw(
    'diff',
    '--cached',
    '--name-only',
    '-z'
  )

  const unstaged = await gitRaw(
    'diff',
    '--name-only',
    '-z'
  )

  const untracked = await gitRaw(
    'ls-files',
    '--others',
    '--exclude-standard',
    '-z'
  )

  return [...new Set(
    (staged + unstaged + untracked)
      .split('\0')
      .filter(Boolean)
  )].filter(nombre => !protegido(nombre))
}

async function verificarCambiosLocales(nuevo) {

  const staged = await gitRaw(
    'diff',
    '--cached',
    '--name-only',
    '-z'
  )

  const unstaged = await gitRaw(
    'diff',
    '--name-only',
    '-z'
  )

  const modificados = [...new Set(
    (staged + unstaged)
      .split('\0')
      .filter(Boolean)
  )].filter(nombre => !protegido(nombre))

  if (modificados.length) {

    throw Error(
      'Existen cambios locales sin guardar:\n' +
      modificados.slice(0, 15).join('\n')
    )
  }

  const remotos = (
    await gitRaw(
      'ls-tree',
      '-r',
      '--name-only',
      '-z',
      nuevo
    )
  ).split('\0').filter(Boolean)

  const locales = (
    await gitRaw(
      'ls-files',
      '--others',
      '-z'
    )
  ).split('\0').filter(Boolean)
    .filter(nombre => !protegido(nombre))

  const remotoSet = new Set(remotos)

  const colisiones = locales.filter(nombre => {

    if (remotoSet.has(nombre)) {
      return true
    }

    const partes = nombre.split('/')

    while (partes.length > 1) {

      partes.pop()

      if (remotoSet.has(partes.join('/'))) {
        return true
      }
    }

    return remotos.some(remoto =>
      remoto.startsWith(nombre + '/')
    )
  })

  if (colisiones.length) {

    throw Error(
      'La actualización sobrescribiría archivos locales:\n' +
      colisiones.slice(0, 15).join('\n')
    )
  }
}

// ============================================================
// 👑 COMANDOS PRIVADOS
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
  'salir',
  'banowner',
  'unbanowner',
  'broadcast',
  'bc',
  'bcgc',
  'bcall',
  'setbotname',
  'setbotbio'
])

// ============================================================
// 📝 ETIQUETAS OPCIONALES
// ============================================================

function etiquetas(codigo, nombre) {

  const resultado = []

  const patron = new RegExp(
    '^\\s*(?://+|/\\*+|\\*)\\s*@' +
    nombre +
    '\\s+([^\\r\\n]+)',
    'gim'
  )

  for (const match of codigo.matchAll(patron)) {

    const valor = match[1]
      .replace(/\*\/\s*$/, '')
      .trim()

    if (valor) resultado.push(valor)
  }

  return resultado
}

// ============================================================
// 🧩 DETECCIÓN AUTOMÁTICA DE COMANDOS
// ============================================================

function normalizarComandos(valores) {

  return [...new Set(

    valores.map(valor =>
      String(valor)
        .trim()
        .replace(/^\./, '')
        .toLowerCase()
    ).filter(valor =>
      /^[a-z0-9_-]{1,40}$/.test(valor)
    )

  )]
}

function comandosAutomaticos(codigo) {

  const comandos = []

  const propiedad =
    String.raw`handler\s*(?:\.\s*command|\[\s*['"]command['"]\s*\])`

  const patronArray = new RegExp(
    propiedad + String.raw`\s*=\s*\[([\s\S]*?)\]`,
    'g'
  )

  for (const match of codigo.matchAll(patronArray)) {

    for (const valor of match[1].matchAll(
      /(['"`])([a-z0-9_-]+)\1/gi
    )) {

      comandos.push(valor[2])
    }
  }

  const patronTexto = new RegExp(
    propiedad +
    "\\s*=\\s*(['\"`])([a-z0-9_-]+)\\1",
    'gi'
  )

  for (const match of codigo.matchAll(patronTexto)) {
    comandos.push(match[2])
  }

  const patronRegex = new RegExp(
    propiedad +
    String.raw`\s*=\s*\/((?:\\.|[^/\r\n])+)\/[a-z]*`,
    'gi'
  )

  for (const match of codigo.matchAll(patronRegex)) {

    let contenido = match[1]
      .replace(/^\^/, '')
      .replace(/\$$/, '')
      .replace(/^\(\?:/, '(')

    if (
      contenido.startsWith('(') &&
      contenido.endsWith(')')
    ) {
      contenido = contenido.slice(1, -1)
    }

    if (
      /^[a-z0-9_-]+(?:\|[a-z0-9_-]+)*$/i
        .test(contenido)
    ) {

      comandos.push(
        ...contenido.split('|')
      )
    }
  }

  return normalizarComandos(comandos)
}

// ============================================================
// 🔎 DETECTAR PERMISOS
// ============================================================

function propiedadHandler(codigo, nombre) {

  const patron = new RegExp(
    String.raw`handler\s*(?:\.\s*` +
    nombre +
    String.raw`|\[\s*['"]` +
    nombre +
    String.raw`['"]\s*\])\s*=\s*([^;\r\n]+)`,
    'gi'
  )

  return [...codigo.matchAll(patron)]
    .map(match => match[1].trim())
}

function permisoActivo(codigo, nombre) {

  return propiedadHandler(codigo, nombre)
    .some(valor =>
      !/^(?:false|0|null|undefined)\s*(?:\/\/.*)?$/i
        .test(valor)
    )
}

function accesoInternoOwner(codigo) {

  const patrones = [

    /if\s*\(\s*!\s*(?:isROwner|isOwner|isCreator|isBotOwner)\s*\)\s*(?:\{\s*)?(?:return\b|throw\b)/i,

    /if\s*\(\s*!\s*(?:isROwner|isOwner|isCreator|isBotOwner)\s*&&\s*!\s*(?:isROwner|isOwner|isCreator|isBotOwner)\s*\)\s*(?:\{\s*)?(?:return\b|throw\b)/i,

    /if\s*\(\s*!\s*(?:esOwner|esPropietario|esCreador|ownerAutorizado)\s*\)\s*(?:\{\s*)?(?:return\b|throw\b)/i,

    /if\s*\(\s*!\s*global(?:This)?\.owner\b/i
  ]

  return patrones.some(patron =>
    patron.test(codigo)
  )
}

// ============================================================
// 🔐 EXCLUIR FUNCIONES PRIVADAS
// ============================================================

function esPrivado(nombre, codigo, comandos) {

  const archivo = path.basename(nombre)

  if (
    /(?:^|[-_.])(?:owner|rowner|propietario|creador|developer|sudo)(?:[-_.]|$)/i
      .test(archivo)
  ) {
    return true
  }

  if (
    /^(?:update|up|_actualizaciones)\.js$/i
      .test(archivo)
  ) {
    return true
  }

  const accesos = etiquetas(
    codigo,
    'acceso'
  ).map(valor => valor.toLowerCase())

  if (
    accesos.some(valor =>
      /^(?:owner|rowner|privado|interno|propietario|developer|premium|mods)\b/i
        .test(valor)
    )
  ) {
    return true
  }

  if (
    permisoActivo(codigo, 'owner') ||
    permisoActivo(codigo, 'rowner') ||
    permisoActivo(codigo, 'mods') ||
    permisoActivo(codigo, 'premium')
  ) {
    return true
  }

  if (
    comandos.some(comando =>
      COMANDOS_PRIVADOS.has(comando)
    )
  ) {
    return true
  }

  if (accesoInternoOwner(codigo)) {
    return true
  }

  if (
    propiedadHandler(
      codigo,
      'customPrefix'
    ).length &&
    !accesos.includes('publico') &&
    !accesos.includes('admin')
  ) {
    return true
  }

  return false
}

// ============================================================
// 🏷️ CATEGORÍAS AUTOMÁTICAS
// ============================================================

function obtenerCategoria(nombre, codigo) {

  const etiqueta = etiquetas(
    codigo,
    'categoria'
  )[0]

  const base = (
    etiqueta || nombre
  ).toLowerCase()

  if (/admin|grupo|moderacion|seguridad/.test(base)) {
    return '🛡️ ADMINISTRACIÓN'
  }

  if (/juego|game|trivia|adivinanza/.test(base)) {
    return '🎮 MINIJUEGOS'
  }

  if (/play|musica|music|audio|spotify/.test(base)) {
    return '🎵 MÚSICA'
  }

  if (/sticker|ttp|brat/.test(base)) {
    return '🎨 STICKERS'
  }

  if (/social|instagram|pareja|hermano|perfil/.test(base)) {
    return '💖 SOCIAL'
  }

  if (/descarga|download|tiktok|mediafire/.test(base)) {
    return '📥 DESCARGAS'
  }

  return '⚙️ GENERAL'
}

// ============================================================
// 🔖 DETECTAR VERSIONES
// ============================================================

function obtenerVersion(codigo) {

  const etiqueta = etiquetas(
    codigo,
    'version'
  )[0]

  if (etiqueta) {
    return limpiar(etiqueta, 80)
  }

  const variable = codigo.match(
    /\b(?:const|let)\s+VERSION\s*=\s*['"`]([^'"`\r\n]+)['"`]/i
  )

  if (variable) {
    return limpiar(variable[1], 80)
  }

  const comentario = codigo
    .slice(0, 5000)
    .match(/\bV\d+(?:\.\d+){1,3}\b/i)

  return comentario
    ? comentario[0].toUpperCase()
    : ''
}

// ============================================================
// 🧠 INFORMACIÓN DEL PLUGIN
// ============================================================

function obtenerInfo(nombre, codigo) {

  const declarados = etiquetas(
    codigo,
    'comando'
  ).flatMap(valor =>
    valor.split(/[\s,|]+/)
  )

  const automaticos =
    comandosAutomaticos(codigo)

  const comandos = normalizarComandos([
    ...automaticos,
    ...declarados
  ])

  if (!comandos.length) return null

  if (esPrivado(nombre, codigo, comandos)) {
    return null
  }

  const acceso = etiquetas(
    codigo,
    'acceso'
  )[0]?.toLowerCase()

  const admin =
    acceso === 'admin' ||
    permisoActivo(codigo, 'admin') ||
    /if\s*\(\s*!\s*isAdmin\s*\)\s*(?:\{\s*)?(?:return\b|throw\b)/i
      .test(codigo)

  const novedades = etiquetas(
    codigo,
    'novedad'
  ).map(valor =>
    limpiar(valor, 180)
  ).filter(Boolean).slice(
    0,
    CONFIG.maxNovedades
  )

  return {
    comando: '.' + comandos[0],
    comandos,
    acceso: admin ? 'admin' : 'publico',
    categoria: obtenerCategoria(nombre, codigo),
    version: obtenerVersion(codigo),
    novedades
  }
}

// ============================================================
// 📸 ESCANEAR PLUGINS LOCALES
// ============================================================

function scanPlugins() {

  const carpeta = path.join(ROOT, 'plugins')

  if (!fs.existsSync(carpeta)) {
    throw Error('No existe la carpeta plugins.')
  }

  const resultado = []

  const archivos = fs.readdirSync(
    carpeta,
    { withFileTypes: true }
  )

  for (const archivo of archivos) {

    if (
      !archivo.isFile() ||
      !archivo.name.endsWith('.js')
    ) continue

    const contenido = fs.readFileSync(
      path.join(carpeta, archivo.name)
    )

    resultado.push({
      nombre: archivo.name,
      hash: hash(contenido),
      info: obtenerInfo(
        archivo.name,
        contenido.toString('utf8')
      )
    })
  }

  return resultado.sort((a, b) =>
    a.nombre.localeCompare(b.nombre)
  )
}

// ============================================================
// 🔎 ESCANEAR COMMIT
// ============================================================

async function scanCommit(commit) {

  if (!commitValido(commit)) {
    throw Error('Commit inválido.')
  }

  const archivos = (
    await gitRaw(
      'ls-tree',
      '-r',
      '--name-only',
      '-z',
      commit,
      '--',
      'plugins'
    )
  ).split('\0').filter(nombre =>
    /^plugins\/[^/]+\.js$/.test(nombre)
  )

  const resultado = []

  for (const archivo of archivos) {

    const codigo = await gitRaw(
      'show',
      `${commit}:${archivo}`
    )

    const nombre = path.basename(archivo)

    resultado.push({
      nombre,
      hash: hash(codigo),
      info: obtenerInfo(nombre, codigo)
    })
  }

  return resultado
}

// ============================================================
// 🧩 COMPARAR PLUGINS
// ============================================================

function comparar(before, now) {

  const anteriores = new Map(
    before.map(plugin => [
      plugin.nombre,
      plugin
    ])
  )

  const actuales = new Map(
    now.map(plugin => [
      plugin.nombre,
      plugin
    ])
  )

  const added = []
  const modified = []
  const removed = []

  for (const plugin of now) {

    const anterior = anteriores.get(
      plugin.nombre
    )

    if (!anterior) {

      added.push(plugin)

    } else if (
      anterior.hash !== plugin.hash
    ) {

      modified.push(plugin)
    }
  }

  for (const plugin of before) {

    if (!actuales.has(plugin.nombre)) {

      removed.push(plugin)
    }
  }

  return {
    added,
    modified,
    removed
  }
}

// ============================================================
// 📂 ARCHIVOS MODIFICADOS
// ============================================================

async function archivosModificados(anterior, nuevo) {

  if (!commitValido(nuevo)) {
    throw Error('Commit de destino inválido.')
  }

  const salida = anterior

    ? await gitRaw(
        'diff',
        '--name-only',
        '-z',
        anterior,
        nuevo
      )

    : await gitRaw(
        'ls-tree',
        '-r',
        '--name-only',
        '-z',
        nuevo
      )

  return salida
    .split('\0')
    .filter(Boolean)
}

// ============================================================
// 🧪 VALIDAR SINTAXIS
// ============================================================

async function validarSintaxis(commit, archivos) {

  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'whatsapp-check-')
  )

  let verificados = 0

  try {

    const existentes = new Set(
      (
        await gitRaw(
          'ls-tree',
          '-r',
          '--name-only',
          '-z',
          commit
        )
      ).split('\0').filter(Boolean)
    )

    let packageJSON = {
      type: 'module'
    }

    if (existentes.has('package.json')) {

      packageJSON = JSON.parse(
        await gitRaw(
          'show',
          `${commit}:package.json`
        )
      )
    }

    fs.writeFileSync(
      path.join(dir, 'package.json'),
      JSON.stringify({
        type: packageJSON.type || 'commonjs'
      })
    )

    for (const archivo of archivos) {

      if (
        !/\.(?:js|mjs|cjs)$/.test(archivo) ||
        protegido(archivo) ||
        !existentes.has(archivo)
      ) continue

      const codigo = await gitRaw(
        'show',
        `${commit}:${archivo}`
      )

      const temporal = path.join(
        dir,
        `check-${verificados}${path.extname(archivo)}`
      )

      fs.writeFileSync(temporal, codigo)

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
// 🛡️ RESPALDO
// ============================================================

function crearRespaldo() {

  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'whatsapp-update-')
  )

  const archivos = []

  try {

    for (const nombre of PROTEGIDOS) {

      const origen = path.join(ROOT, nombre)

      if (!fs.existsSync(origen)) continue

      const destino = path.join(dir, nombre)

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

function restaurarRespaldo(respaldo) {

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

  fs.rmSync(respaldo.dir, {
    recursive: true,
    force: true
  })
}

// ============================================================
// 🔄 APLICAR ACTUALIZACIÓN
// ============================================================

async function aplicarCommit(anterior, nuevo) {

  if (
    !commitValido(anterior) ||
    !commitValido(nuevo)
  ) {

    throw Error(
      'No existe un commit local o remoto válido.'
    )
  }

  await verificarCambiosLocales(nuevo)

  if (await obtenerHead() !== anterior) {

    throw Error(
      'El repositorio cambió durante la actualización.'
    )
  }

  const respaldo = crearRespaldo()

  try {

    await git(
      'reset',
      '--hard',
      nuevo
    )

    restaurarRespaldo(respaldo)

    if (await obtenerHead() !== nuevo) {

      throw Error(
        'No se pudo verificar el commit instalado.'
      )
    }

    scanPlugins()

    eliminarRespaldo(respaldo)

  } catch (error) {

    try {

      await git(
        'reset',
        '--hard',
        anterior
      )

      restaurarRespaldo(respaldo)

      eliminarRespaldo(respaldo)

    } catch {

      console.error(
        '[SMART UPDATE] Respaldo de emergencia:',
        respaldo.dir
      )

      throw Error(
        'Falló la recuperación automática. Revisá el respaldo desde la consola.'
      )
    }

    throw Error(
      `${error.message} — Código anterior recuperado.`
    )
  }
}

// ============================================================
// 🎨 PANEL
// ============================================================

function panel(titulo, contenido) {

  return `
╭━━━〔 🤖 WHATSAPP-BOT 〕━━━⬣
┃ ${titulo}
╰━━━━━━━━━━━━━━━━━━━━⬣

${contenido}
`.trim()
}

// ============================================================
// 📢 CREAR ANUNCIO GLOBAL
// ============================================================

function crearAnuncio(cambios) {

  const categorias = new Map()

  const gruposCambios = [
    ['Nuevo', cambios.added],
    ['Actualizado', cambios.modified],
    ['Retirado', cambios.removed]
  ]

  let total = 0

  for (const [estado, plugins] of gruposCambios) {

    for (const plugin of plugins) {

      if (!plugin.info) continue

      const categoria = plugin.info.categoria

      if (!categorias.has(categoria)) {
        categorias.set(categoria, [])
      }

      categorias.get(categoria).push({
        plugin,
        estado
      })

      total++
    }
  }

  if (!total) return null

  let mensaje = `
╭━━〔 🤖 *WHATSAPP-BOT* 〕━━╮
│ 🚀 *ACTUALIZACIÓN OFICIAL*
╰━━━━━━━━━━━━━━━━━━╯

✨ ¡Tenemos nuevas mejoras disponibles!

`.trimStart()

  for (const [categoria, items] of categorias) {

    mensaje += `*${categoria}*\n\n`

    for (const { plugin, estado } of items) {

      const info = plugin.info

      const emoji = estado === 'Nuevo'

        ? '🆕'

        : estado === 'Retirado'

          ? '🗑️'

          : '🔄'

      const comandos = info.comandos
        .map(comando => '.' + comando)
        .join(', ')

      mensaje += `${emoji} *${info.comando}*\n`

      mensaje += `📌 Estado: ${estado}\n`

      if (info.version) {

        mensaje +=
          `🔖 Versión: ${info.version}\n`
      }

      mensaje +=
        `👥 Acceso: ${
          info.acceso === 'admin'
            ? 'Administradores'
            : 'Todos los integrantes'
        }\n`

      mensaje +=
        `⌨️ Comandos: ${comandos}\n`

      if (estado !== 'Retirado') {

        if (info.novedades.length) {

          mensaje += '📝 *Novedades:*\n'

          for (const novedad of info.novedades) {

            mensaje += `• ${novedad}\n`
          }

        } else {

          mensaje += estado === 'Nuevo'

            ? '• Nueva función disponible.\n'

            : '• El código de esta función fue actualizado.\n'
        }
      }

      mensaje += '\n'
    }

    mensaje += '━━━━━━━━━━━━━━━━━━\n\n'
  }

  mensaje += `
📦 *Plugins anunciados:* ${total}

🕒 ${fecha()}

_¡Gracias por formar parte de nuestra comunidad!_ ❤️
_¡Seguimos mejorando para ustedes!_
`.trim()

  if (mensaje.length > CONFIG.maxMensaje) {

    mensaje =
      '🤖 *WHATSAPP-BOT*\n\n' +
      '🚀 *ACTUALIZACIÓN OFICIAL*\n\n'

    for (const [categoria, items] of categorias) {

      mensaje += `*${categoria}*\n`

      for (const { plugin, estado } of items) {

        mensaje +=
          `• ${plugin.info.comando} — ${estado}\n`
      }

      mensaje += '\n'
    }

    mensaje += `📦 Total: ${total}`
  }

  if (mensaje.length > CONFIG.maxMensaje) {

    throw Error(
      'El anuncio supera el tamaño máximo permitido.'
    )
  }

  return {
    mensaje,
    total
  }
}

// ============================================================
// 💾 REGISTRAR ANUNCIOS
// ============================================================

function registrarAnuncio(db, anuncio, commit) {

  if (!anuncio) return 0

  const id = hash(
    `global-update:${commit}`
  )

  if (db.registrados.includes(commit)) {
    return 0
  }

  // Compatibilidad con avisos de versiones anteriores.

  if (
    db.pendientes.some(item =>
      item.commit === commit
    )
  ) {
    return 0
  }

  let agregados = 0

  for (const grupo of GRUPOS) {

    const existe = db.pendientes.some(item =>
      item.commit === commit &&
      item.grupo === grupo
    )

    const enviado = db.enviados.some(item =>
      item.commit === commit &&
      item.grupo === grupo
    )

    if (existe || enviado) continue

    db.pendientes.push({
      id,
      commit,
      grupo,
      mensaje: anuncio.mensaje,
      fecha: fecha(),
      intentos: 0,
      estado: 'pendiente'
    })

    agregados++
  }

  db.registrados.push(commit)

  return agregados
}

// ============================================================
// 📡 ENVIAR AVISOS PENDIENTES
// ============================================================

async function enviarPendientes(conn, db) {

  const resultado = {
    enviados: 0,
    fallos: 0,
    pendientes: 0,
    grupos: new Set()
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

    const enviadoAnterior = db.enviados.some(
      registro =>
        registro.commit === item.commit &&
        registro.grupo === item.grupo
    )

    if (enviadoAnterior) {

      db.pendientes = db.pendientes.filter(
        registro => registro !== item
      )

      guardarDB(db)

      continue
    }

    if (item.estado === 'enviando') {

      item.estado = 'incierto'

      guardarDB(db)

      continue
    }

    if (item.estado === 'incierto') {
      continue
    }

    item.estado = 'enviando'

    item.intentos =
      Number(item.intentos || 0) + 1

    guardarDB(db)

    try {

      const respuesta = await conn.sendMessage(
        item.grupo,
        {
          text: item.mensaje
        }
      )

      if (!respuesta?.key?.id) {

        item.estado = 'incierto'

        resultado.fallos++

        guardarDB(db)

        await sleep(CONFIG.intervaloEnvio)

        continue
      }

      db.enviados.push({
        id: item.id,
        commit: item.commit,
        grupo: item.grupo,
        mensajeId: respuesta.key.id,
        fecha: fecha()
      })

      db.pendientes = db.pendientes.filter(
        registro => registro !== item
      )

      resultado.enviados++

      resultado.grupos.add(item.grupo)

      guardarDB(db)

    } catch (error) {

      resultado.fallos++

      item.ultimoError = limpiar(
        error?.message || error,
        150
      )

      if (es429(error)) {

        item.estado = 'pendiente'

        activarPausa(db)

        break
      }

      const estado = Number(
        error?.output?.statusCode ||
        error?.statusCode ||
        error?.status ||
        0
      )

      if ([401, 403, 404].includes(estado)) {

        item.estado = 'pendiente'

      } else {

        item.estado = 'incierto'
      }

      guardarDB(db)

      console.warn(
        '[SMART UPDATE AVISO]',
        item.grupo,
        item.ultimoError
      )
    }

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

  if (
    !m.isGroup ||
    !String(m.chat).endsWith('@g.us')
  ) return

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
      limpiar(error?.message)
    )
  }
}

// ============================================================
// 📋 MENÚ
// ============================================================

function menu() {

  return panel(
    '🔄 *SMART UPDATE V4.3*',
    `
👑 *Comandos del propietario*

• *.up*
Actualizar y anunciar a los ocho grupos.

• *.up check*
Consultar actualizaciones disponibles.

• *.up silent*
Actualizar sin enviar anuncios.

• *.up status*
Consultar el estado de los avisos.

• *.up retry*
Reintentar avisos pendientes.

• *.up retry confirm*
Reintentar también envíos inciertos.

• *.up recuperar*
Preparar el anuncio anterior no publicado.

• *.up recuperar confirm*
Confirmar la recuperación y enviar.

• *.up rollback*
Recuperar el código anterior.

• *.up historial*
Consultar actualizaciones anteriores.

• *.up menu*
Mostrar este menú.

━━━━━━━━━━━━━━━━━━

📦 ${VERSION}
⚡ Node.js ${process.versions.node}
👥 Grupos: ${GRUPOS.length}
`.trim()
  )
}

// ============================================================
// 📊 ESTADO
// ============================================================

async function mostrarEstado(conn, m, db) {

  const head = await obtenerHead()

  let originValido = false

  try {

    const urls = (
      await git(
        'remote',
        'get-url',
        '--all',
        'origin'
      )
    ).split(/\r?\n/).filter(Boolean)

    originValido =
      urls.length > 0 &&
      urls.every(repositorioAutorizado)

  } catch {}

  const inciertos = db.pendientes.filter(
    item =>
      item.estado === 'incierto' ||
      item.estado === 'enviando'
  ).length

  const grupos = GRUPOS.map((grupo, index) => {

    const enviados = db.enviados.filter(
      item =>
        item.grupo === grupo &&
        item.commit === head
    ).length

    const pendientes = db.pendientes.filter(
      item => item.grupo === grupo
    ).length

    const estado = pendientes

      ? `⏳ ${pendientes} pendiente(s)`

      : enviados

        ? '✅ Enviado'

        : '⚪ Sin registro'

    return `┃ Grupo ${index + 1}: ${estado}`

  }).join('\n')

  await responder(
    conn,
    m,
    db,
    panel(
      '📊 *ESTADO DEL ACTUALIZADOR*',
      `
📦 ${VERSION}

🌐 GitHub: ${
  originValido
    ? '✅ Repositorio autorizado'
    : '⚠️ Origin no reconocido'
}

🔖 Commit: ${head.slice(0, 12) || 'Desconocido'}

📅 Última actualización:
${db.ultimaActualizacion || 'Sin registros'}

📢 Avisos pendientes: ${db.pendientes.length}
⚠️ Inciertos: ${inciertos}
📚 Historial: ${db.historial.length}

╭━━〔 📡 GRUPOS 〕━━╮
${grupos}
╰━━━━━━━━━━━━━━━━━━╯

🔒 Protección 429: ${
  pausado(db)
    ? 'Activa'
    : 'Disponible'
}
`.trim()
    )
  )
}

// ============================================================
// 📚 HISTORIAL
// ============================================================

async function mostrarHistorial(conn, m, db) {

  const contenido = db.historial.length

    ? db.historial.slice(0, 10).map(
        (item, index) => `
${index + 1}. *${item.tipo || 'Actualización'}*

📅 ${item.fecha || 'Sin fecha'}
🔖 ${String(item.nuevo || '').slice(0, 12)}
➕ Nuevos: ${item.added || 0}
🔄 Modificados: ${item.modified || 0}
🗑️ Eliminados: ${item.removed || 0}
📢 Anunciables: ${item.publicos || 0}
🔕 Modo: ${item.silent ? 'Silencioso' : 'Global'}
`.trim()
      ).join('\n\n━━━━━━━━━━━━━━━━━━\n\n')

    : 'Todavía no hay actualizaciones registradas.'

  await responder(
    conn,
    m,
    db,
    panel(
      '📚 *HISTORIAL*',
      contenido
    )
  )
}

// ============================================================
// 🔎 COMPROBAR ACTUALIZACIONES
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
        '🟢 *BOT ACTUALIZADO*',
        `
🌐 Repositorio autorizado correctamente.

El código ya coincide con GitHub.

📢 Pendientes: ${db.pendientes.length}

💡 Si faltó anunciar una actualización anterior, usá *.up recuperar*.
`.trim()
      )
    )
  }

  const archivos = await archivosModificados(
    anterior,
    nuevo
  )

  const plugins = archivos.filter(nombre =>
    nombre.startsWith('plugins/')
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
      `
🌐 GitHub autorizado.

🔖 Actual: ${anterior.slice(0, 12) || 'Sin commit'}
🔖 Nuevo: ${nuevo.slice(0, 12)}

📂 Archivos modificados: ${archivos.length}
🧩 Plugins afectados: ${plugins.length}
📝 Cambios locales: ${locales.length}

📦 Dependencias modificadas: ${
  dependencias ? 'Sí' : 'No'
}

${plugins.slice(0, 25).map(nombre =>
  '• ' + limpiar(nombre, 100)
).join('\n')}

💡 Usá *.up* para actualizar.

_No se modificó el código._
`.trim()
    )
  )
}

// ============================================================
// ♻️ RECUPERAR ANUNCIOS ANTERIORES
// ============================================================

async function recuperarAnuncio(
  conn,
  m,
  db,
  confirmar
) {

  const actual = await obtenerHead()

  const registro = db.historial.find(item =>
    item.tipo === 'Actualización' &&
    item.nuevo === actual &&
    !item.silent
  )

  if (!registro) {

    return responder(
      conn,
      m,
      db,
      panel(
        '⚠️ *RECUPERACIÓN NO DISPONIBLE*',
        'No existe una actualización global registrada para el commit actual.'
      )
    )
  }

  const anterior = registro.anterior

  if (
    !commitValido(anterior) ||
    !commitValido(actual)
  ) {

    throw Error(
      'No se encontró el commit anterior.'
    )
  }

  if (
    db.registrados.includes(actual) ||
    db.pendientes.some(item =>
      item.commit === actual
    ) ||
    db.enviados.some(item =>
      item.commit === actual
    )
  ) {

    return responder(
      conn,
      m,
      db,
      panel(
        '📢 *ANUNCIO YA REGISTRADO*',
        'Usá *.up retry* para recuperar los envíos pendientes.'
      )
    )
  }

  const before = await scanCommit(anterior)

  const now = await scanCommit(actual)

  const cambios = comparar(before, now)

  const anuncio = crearAnuncio(cambios)

  if (!anuncio) {

    return responder(
      conn,
      m,
      db,
      panel(
        '🔎 *SIN COMANDOS ANUNCIABLES*',
        'La actualización anterior no contiene comandos públicos o administrativos reconocibles.'
      )
    )
  }

  if (!confirmar) {

    return responder(
      conn,
      m,
      db,
      panel(
        '♻️ *RECUPERAR ANUNCIO*',
        `
📦 Plugins detectados: ${anuncio.total}
👥 Grupos: ${GRUPOS.length}

${anuncio.mensaje}

━━━━━━━━━━━━━━━━━━

⚠️ Las versiones anteriores podrían no haber registrado todos los mensajes enviados.

Confirmá únicamente si los grupos no recibieron el anuncio.

*.up recuperar confirm*
`.trim()
      )
    )
  }

  const agregados = registrarAnuncio(
    db,
    anuncio,
    actual
  )

  guardarDB(db)

  const resultado = await enviarPendientes(
    conn,
    db
  )

  await responder(
    conn,
    m,
    db,
    panel(
      '♻️ *ANUNCIO RECUPERADO*',
      `
📦 Plugins detectados: ${anuncio.total}
📢 Avisos preparados: ${agregados}
✅ Grupos notificados: ${resultado.grupos.size}/${GRUPOS.length}
❌ Fallos: ${resultado.fallos}
⏳ Pendientes: ${resultado.pendientes}
`.trim()
    )
  )
}

// ============================================================
// 🔁 REINTENTAR AVISOS
// ============================================================

async function reintentar(
  conn,
  m,
  db,
  confirmar
) {

  if (confirmar) {

    for (const item of db.pendientes) {

      if (
        item.estado === 'incierto' ||
        item.estado === 'enviando'
      ) {

        item.estado = 'pendiente'
      }
    }

    guardarDB(db)
  }

  const resultado = await enviarPendientes(
    conn,
    db
  )

  const inciertos = db.pendientes.filter(
    item => item.estado === 'incierto'
  ).length

  await responder(
    conn,
    m,
    db,
    panel(
      '🔁 *REINTENTO DE AVISOS*',
      `
📢 Avisos enviados: ${resultado.enviados}
👥 Grupos notificados: ${resultado.grupos.size}/${GRUPOS.length}
❌ Fallos: ${resultado.fallos}
⏳ Pendientes: ${resultado.pendientes}
⚠️ Inciertos: ${inciertos}

${inciertos
  ? 'Usá *.up retry confirm* únicamente si comprobaste que los avisos inciertos no llegaron.'
  : 'Proceso finalizado.'}
`.trim()
    )
  )
}

// ============================================================
// 🔙 ROLLBACK
// ============================================================

async function rollback(conn, m, db) {

  const actual = await obtenerHead()

  const anterior = db.commitAnterior

  if (
    !commitValido(anterior) ||
    !commitValido(actual) ||
    anterior === actual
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

  const verificados = await validarSintaxis(
    anterior,
    archivos
  )

  const before = scanPlugins()

  await aplicarCommit(
    actual,
    anterior
  )

  const now = scanPlugins()

  const cambios = comparar(before, now)

  db.commitAnterior = actual
  db.ultimoCommit = anterior
  db.ultimaActualizacion = fecha()

  const cantidadAnterior =
    db.pendientes.length

  db.pendientes = db.pendientes.filter(
    item => item.commit !== actual
  )

  const cancelados =
    cantidadAnterior - db.pendientes.length

  db.historial.unshift({
    tipo: 'Rollback',
    fecha: fecha(),
    anterior: actual,
    nuevo: anterior,
    added: cambios.added.length,
    modified: cambios.modified.length,
    removed: cambios.removed.length,
    verificados,
    silent: true
  })

  guardarDB(db)

  guardarJSON(SNAPSHOT, now)

  await responder(
    conn,
    m,
    db,
    panel(
      '🔙 *ROLLBACK COMPLETADO*',
      `
🔖 Versión restaurada: ${anterior.slice(0, 12)}

🧪 Archivos verificados: ${verificados}
📢 Avisos cancelados: ${cancelados}

✅ Código anterior recuperado.
🛡️ Archivos protegidos conservados.

⚠️ Reiniciá el bot para cargar la versión restaurada.
`.trim()
    )
  )
}

// ============================================================
// 🚀 ACTUALIZACIÓN PRINCIPAL
// ============================================================

async function actualizar(conn, m, db, silent) {

  const inicio = Date.now()

  const anterior = await obtenerHead()

  const nuevo = await conectarGitHub()

  if (anterior === nuevo) {

    let resultado = {
      enviados: 0,
      fallos: 0,
      pendientes: db.pendientes.length,
      grupos: new Set()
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
        '🟢 *BOT YA ACTUALIZADO*',
        `
🌐 GitHub conectado correctamente.

📦 No se encontraron nuevos commits.

🔖 Versión: ${nuevo.slice(0, 12)}

📢 Avisos recuperados: ${resultado.enviados}
👥 Grupos notificados: ${resultado.grupos.size}/${GRUPOS.length}
⏳ Pendientes: ${resultado.pendientes}

💡 Si la actualización anterior no fue anunciada, usá:

*.up recuperar*
`.trim()
      )
    )
  }

  if (!commitValido(anterior)) {

    throw Error(
      'No existe un commit local válido.'
    )
  }

  // ==========================================================
  // VALIDACIONES PREVIAS
  // ==========================================================

  await verificarCambiosLocales(nuevo)

  const before = scanPlugins()

  const archivos = await archivosModificados(
    anterior,
    nuevo
  )

  const verificados = await validarSintaxis(
    nuevo,
    archivos
  )

  const dependencias = archivos.some(
    nombre =>
      nombre === 'package.json' ||
      nombre === 'package-lock.json'
  )

  const destino = await scanCommit(nuevo)

  const previstos = comparar(
    before,
    destino
  )

  for (const tipo of [
    'added',
    'modified',
    'removed'
  ]) {

    previstos[tipo] = previstos[tipo].filter(
      plugin =>
        !protegido(
          'plugins/' + plugin.nombre
        )
    )
  }

  crearAnuncio(previstos)

  // ==========================================================
  // INSTALAR ACTUALIZACIÓN
  // ==========================================================

  await aplicarCommit(
    anterior,
    nuevo
  )

  // ==========================================================
  // DETECTAR CAMBIOS REALES
  // ==========================================================

  const now = scanPlugins()

  const cambios = comparar(before, now)

  const totalCambios =
    cambios.added.length +
    cambios.modified.length +
    cambios.removed.length

  const anuncio = crearAnuncio(cambios)

  const publicos = anuncio?.total || 0

  const omitidos =
    totalCambios - publicos

  // ==========================================================
  // GUARDAR HISTORIAL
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

  let agregados = 0

  if (!silent && anuncio) {

    agregados = registrarAnuncio(
      db,
      anuncio,
      nuevo
    )
  }

  guardarDB(db)

  guardarJSON(SNAPSHOT, now)

  // ==========================================================
  // ENVIAR ANUNCIOS
  // ==========================================================

  let resultado = {
    enviados: 0,
    fallos: 0,
    pendientes: db.pendientes.length,
    grupos: new Set()
  }

  if (!silent) {

    resultado = await enviarPendientes(
      conn,
      db
    )
  }

  const notificadosActuales = new Set(

    db.enviados.filter(
      item => item.commit === nuevo
    ).map(item => item.grupo)

  ).size

  // ==========================================================
  // INFORME DEL OWNER
  // ==========================================================

  const duracion = (
    (Date.now() - inicio) / 1000
  ).toFixed(2)

  const detalle = [
    ...cambios.added.map(plugin =>
      '➕ ' + limpiar(plugin.nombre, 100)
    ),
    ...cambios.modified.map(plugin =>
      '🔄 ' + limpiar(plugin.nombre, 100)
    ),
    ...cambios.removed.map(plugin =>
      '🗑️ ' + limpiar(plugin.nombre, 100)
    )
  ]

  let mensaje = `
╭━━━〔 🔄 *SMART UPDATE* 〕━━━⬣
┃ 🤖 *WHATSAPP-BOT*
┃ 👑 *INFORME DEL OWNER*
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 🌐 GITHUB 〕━━━⬣
┃ ✅ Repositorio autorizado
┃ ✅ Conexión establecida
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 📦 VERSIONES 〕━━━⬣
┃ Anterior: ${anterior.slice(0, 12)}
┃ Nueva: ${nuevo.slice(0, 12)}
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 🛡️ VERIFICACIÓN 〕━━━⬣
┃ ✅ Código actualizado
┃ ✅ Sintaxis comprobada
┃ 🧪 Verificados: ${verificados}
┃ 🛡️ Archivos protegidos conservados
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 🧩 PLUGINS 〕━━━⬣
┃ ➕ Nuevos: ${cambios.added.length}
┃ 🔄 Modificados: ${cambios.modified.length}
┃ 🗑️ Eliminados: ${cambios.removed.length}
┃ 📦 Total: ${now.length}
╰━━━━━━━━━━━━━━━━━━━━⬣

╭━━━〔 📡 ANUNCIO GLOBAL 〕━━━⬣
┃ 📢 Anunciables: ${publicos}
┃ 🔒 Omitidos: ${omitidos}
┃ 📝 Avisos preparados: ${agregados}
┃ 👥 Notificados: ${notificadosActuales}/${GRUPOS.length}
┃ 📤 Envíos totales: ${resultado.enviados}
┃ ❌ Fallos: ${resultado.fallos}
┃ ⏳ Pendientes: ${resultado.pendientes}
┃ 🔕 Modo: ${silent ? 'Silencioso' : 'Global'}
╰━━━━━━━━━━━━━━━━━━━━⬣

📂 *ARCHIVOS MODIFICADOS*

${detalle.slice(0, 40).join('\n') || 'Sin cambios en plugins.'}

⏱️ Tiempo: ${duracion} segundos

📦 ${VERSION}
`.trim()

  if (!silent && !publicos) {

    mensaje += `

ℹ️ No se encontraron comandos públicos o administrativos reconocibles para anunciar.`
  }

  if (dependencias) {

    mensaje += `

⚠️ Se modificaron las dependencias del proyecto.

No se ejecutó npm install automáticamente.`
  }

  if (resultado.pendientes) {

    mensaje += `

💡 Usá *.up retry* para recuperar avisos pendientes.`
  }

  mensaje += `

🔄 Reiniciá el bot para asegurar que se carguen todos los cambios.`

  await responder(
    conn,
    m,
    db,
    mensaje
  )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    conn,
    text = '',
    args = [],
    isROwner
  } = {}
) => {

  if (
    !conn ||
    !m?.isGroup ||
    !String(m.chat || '').endsWith('@g.us')
  ) return

  if (!isROwner) return

  if (memoria.ocupado) return

  memoria.ocupado = true

  let db

  try {

    db = cargarDB()

    if (pausado(db)) {

      console.warn(
        '[SMART UPDATE] Protección 429 activa.'
      )

      return
    }

    const opcion = String(
      text ||
      args.join(' ') ||
      ''
    ).trim().toLowerCase()

    // ========================================================
    // MENÚ
    // ========================================================

    if (
      ['menu', 'help', 'ayuda']
        .includes(opcion)
    ) {

      return await responder(
        conn,
        m,
        db,
        menu()
      )
    }

    // ========================================================
    // ESTADO
    // ========================================================

    if (
      ['status', 'estado']
        .includes(opcion)
    ) {

      return await mostrarEstado(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // HISTORIAL
    // ========================================================

    if (
      ['historial', 'history']
        .includes(opcion)
    ) {

      return await mostrarHistorial(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // COMPROBAR ACTUALIZACIONES
    // ========================================================

    if (
      ['check', 'comprobar']
        .includes(opcion)
    ) {

      return await consultarCambios(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // RECUPERAR ANUNCIOS
    // ========================================================

    if (
      ['recuperar', 'recover']
        .includes(opcion)
    ) {

      return await recuperarAnuncio(
        conn,
        m,
        db,
        false
      )
    }

    if (
      [
        'recuperar confirm',
        'recover confirm'
      ].includes(opcion)
    ) {

      return await recuperarAnuncio(
        conn,
        m,
        db,
        true
      )
    }

    // ========================================================
    // REINTENTAR ENVÍOS
    // ========================================================

    if (
      ['retry', 'reintentar']
        .includes(opcion)
    ) {

      return await reintentar(
        conn,
        m,
        db,
        false
      )
    }

    if (
      [
        'retry confirm',
        'reintentar confirm'
      ].includes(opcion)
    ) {

      return await reintentar(
        conn,
        m,
        db,
        true
      )
    }

    // ========================================================
    // ROLLBACK
    // ========================================================

    if (
      ['rollback', 'restaurar']
        .includes(opcion)
    ) {

      return await rollback(
        conn,
        m,
        db
      )
    }

    // ========================================================
    // ACTUALIZACIÓN SILENCIOSA
    // ========================================================

    if (
      ['silent', 'silencioso']
        .includes(opcion)
    ) {

      return await actualizar(
        conn,
        m,
        db,
        true
      )
    }

    // ========================================================
    // ACTUALIZACIÓN GLOBAL
    // ========================================================

    if (!opcion) {

      return await actualizar(
        conn,
        m,
        db,
        false
      )
    }

    return await responder(
      conn,
      m,
      db,
      menu()
    )

  } catch (error) {

    if (db && es429(error)) {

      activarPausa(db)

      return
    }

    console.error(
      '[SMART UPDATE]',
      limpiar(error?.message, 300)
    )

    if (db && !pausado(db)) {

      await responder(
        conn,
        m,
        db,
        panel(
          '❌ *ERROR DE ACTUALIZACIÓN*',
          limpiar(
            error?.message || error,
            1500
          )
        )
      )
    }

  } finally {

    memoria.ocupado = false
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(update|up)$/i

handler.help = [
  'up',
  'up check',
  'up silent',
  'up status',
  'up retry',
  'up retry confirm',
  'up recuperar',
  'up recuperar confirm',
  'up rollback',
  'up historial',
  'up menu'
]

handler.tags = ['owner']

handler.rowner = true
handler.group = true

export default handler
