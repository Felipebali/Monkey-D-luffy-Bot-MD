/**
 * 📂 plugins/topparejas.js
 *
 * 🏆 TOP PAREJAS ULTRA V2
 * 👑 Royal Love Edition
 *
 * 💞 WHATSAPP-BOT
 * Compatible con PAREJAS ULTRA V2
 */

import fs from 'fs'
import path from 'path'
import { randomInt } from 'crypto'
import { createRequire } from 'module'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  maxParejas: 10,
  maxConcurrent: 3,
  enviarImagen: true,
  frasesAleatorias: true,
  mostrarTiempo: true,
  mostrarNivel: true,
  mostrarEstadisticas: true,
  debug: false
}

const FILE = path.join(
  './database',
  'parejas.json'
)

const STATE_KEY = Symbol.for(
  'whatsapp-bot.topparejas.v2'
)

if (!globalThis[STATE_KEY]) {
  globalThis[STATE_KEY] = {
    activos: new Set()
  }
}

const STATE = globalThis[STATE_KEY]

// ============================================================
// 🔤 FUENTES
// ============================================================

let FONT = 'sans-serif'

try {
  GlobalFonts.registerFromPath(
    require.resolve(
      '@fontsource/roboto/files/roboto-latin-400-normal.woff2'
    ),
    'RankingRoboto'
  )

  GlobalFonts.registerFromPath(
    require.resolve(
      '@fontsource/roboto/files/roboto-latin-700-normal.woff2'
    ),
    'RankingRoboto'
  )

  FONT = 'RankingRoboto'
} catch {
  // Utilizar la fuente disponible en el servidor.
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function loadDB() {
  if (!fs.existsSync(FILE)) {
    return {}
  }

  const data = JSON.parse(
    fs.readFileSync(FILE, 'utf8')
  )

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error(
      'Base de datos de parejas inválida'
    )
  }

  return data
}

// ============================================================
// 🔧 IDENTIFICACIÓN PN Y LID
// ============================================================

const normalizarJid = jid =>
  String(jid || '')
    .trim()
    .toLowerCase()
    .replace(/:\d+@/, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

const jidValido = jid =>
  /^\d+@(s\.whatsapp\.net|lid)$/.test(
    normalizarJid(jid)
  )

const tag = jid =>
  '@' + normalizarJid(jid).split('@')[0]

const mismoJid = (a, b) =>
  Boolean(
    a &&
    b &&
    normalizarJid(a) === normalizarJid(b)
  )

const elegir = lista =>
  lista[randomInt(lista.length)]

async function conTimeout(promesa, ms = 1500) {
  let timer

  try {
    return await Promise.race([
      promesa,

      new Promise(resolve => {
        timer = setTimeout(
          () => resolve(null),
          ms
        )
      })
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function obtenerIdentidades(conn, jid) {
  const id = normalizarJid(jid)

  if (!jidValido(id)) return []

  const ids = new Set([id])

  try {
    const mapping =
      conn.signalRepository &&
      conn.signalRepository.lidMapping

    if (!mapping) return [...ids]

    if (
      id.endsWith('@lid') &&
      typeof mapping.getPNForLID === 'function'
    ) {
      let pn = await conTimeout(
        Promise.resolve(
          mapping.getPNForLID(id)
        )
      )

      if (pn) {
        pn = String(pn)

        if (!pn.includes('@')) {
          pn += '@s.whatsapp.net'
        }

        if (jidValido(pn)) {
          ids.add(normalizarJid(pn))
        }
      }
    }

    if (
      id.endsWith('@s.whatsapp.net') &&
      typeof mapping.getLIDForPN === 'function'
    ) {
      let lid = await conTimeout(
        Promise.resolve(
          mapping.getLIDForPN(id)
        )
      )

      if (lid) {
        lid = String(lid)

        if (!lid.includes('@')) {
          lid += '@lid'
        }

        if (jidValido(lid)) {
          ids.add(normalizarJid(lid))
        }
      }
    }
  } catch {
    // Mantener la identidad original.
  }

  return [...ids]
}

// ============================================================
// 👑 VERIFICACIÓN DE OWNERS
// ============================================================

async function verificarOwner(
  m,
  conn,
  isOwner,
  isROwner
) {
  if (isOwner || isROwner) return true

  const originales = [
    m.sender,

    m.key
      ? m.key.participant
      : null,

    m.key
      ? m.key.participantAlt
      : null
  ]
    .filter(jidValido)
    .map(normalizarJid)

  const identidades = new Set(originales)

  const resultados = await Promise.all(
    originales.map(
      id => obtenerIdentidades(conn, id)
    )
  )

  for (const resultado of resultados) {
    for (const id of resultado) {
      identidades.add(id)
    }
  }

  const owners = (global.owner || [])
    .map(owner => {
      if (Array.isArray(owner)) {
        owner = owner[0]
      }

      if (typeof owner !== 'string') {
        return null
      }

      if (jidValido(owner)) {
        return normalizarJid(owner)
      }

      const numero = owner.replace(/\D/g, '')

      return numero
        ? `${numero}@s.whatsapp.net`
        : null
    })
    .filter(Boolean)

  return owners.some(
    owner => identidades.has(owner)
  )
}

// ============================================================
// 😂 ACCESO DENEGADO
// ============================================================

const FRASES_OWNER = [
  'Cupido pidió credenciales de administrador.',
  'El ranking tiene seguridad presidencial.',
  'El corazón es libre, pero este comando no.',
  'Necesitas la llave dorada de los owners.',
  'Cupido no encontró tu nombre en la lista VIP.',
  'Acceso denegado por el FBI del amor.',
  'El ranking está reservado para la realeza.',
  'Error 403: Cupido no te dio permiso.',
  'Hasta el amor tiene comandos exclusivos.',
  'La entrada VIP no viene incluida.',
  'Cupido está revisando los permisos.',
  'El portero del amor no te dejó pasar.',
  'Este comando tiene seguridad matrimonial.',
  'La corona de owner no se consigue con flores.',
  'El ranking tiene candado y Cupido tiene la llave.'
]

// ============================================================
// ❤️ FRASES DEL RANKING
// ============================================================

const FRASES_PRIMER_PUESTO = [
  '¡Los reyes indiscutidos del amor!',
  '¡La corona del amor les pertenece!',
  '¡Cupido encontró a sus favoritos!',
  '¡La pareja que domina el ranking!',
  '¡Dos corazones conquistaron el trono!',
  '¡El amor tiene nuevos campeones!',
  '¡Nadie les quita la corona por ahora!',
  '¡Una historia digna de la realeza!',
  '¡El primer puesto tiene nombre y apellido!',
  '¡Los campeones oficiales del romance!'
]

const FRASES_SEGUNDO_PUESTO = [
  '¡A un paso de conquistar la corona!',
  '¡Dos corazones que brillan!',
  '¡La competencia está muy romántica!',
  '¡Cupido los tiene en la mira!',
  '¡La plata también brilla con amor!',
  '¡El primer puesto no está tan lejos!',
  '¡Una historia que sigue creciendo!',
  '¡Cuidado, que vienen por el trono!'
]

const FRASES_TERCER_PUESTO = [
  '¡El podio también tiene mucho amor!',
  '¡Una historia llena de cariño!',
  '¡Dos corazones conquistaron el bronce!',
  '¡Cupido les reservó un lugar especial!',
  '¡El amor sigue sumando victorias!',
  '¡Una pareja que merece reconocimiento!',
  '¡El tercer puesto también enamora!',
  '¡Un romance digno de medalla!'
]

const FRASES_GENERALES = [
  'Cada detalle suma a su historia.',
  'El amor se construye día a día.',
  'Dos corazones, una misma aventura.',
  'Cupido sigue escribiendo su historia.',
  'El próximo puesto puede ser suyo.',
  'Los pequeños detalles hacen la diferencia.',
  'Cada punto representa un momento especial.',
  'El ranking todavía puede cambiar.',
  'El amor no necesita competir para brillar.',
  'Una historia que recién comienza.',
  'Sigan acumulando momentos bonitos.',
  'El corazón también tiene sus campeones.',
  'Cada pareja tiene su propia magia.',
  'El romance continúa creciendo.',
  'Dos corazones que siguen sumando.',
  'El amor siempre encuentra su camino.',
  'Una aventura romántica sin terminar.',
  'Cupido todavía tiene planes para ustedes.',
  'Los recuerdos valen más que las medallas.',
  'El verdadero premio es compartir momentos.'
]

const FRASES_FINALES = [
  '¿Quién conquistará la corona del amor?',
  'El trono del amor está en juego.',
  'Cupido sigue observando el ranking.',
  'Cada detalle puede cambiar la historia.',
  '¡Que nunca falten los momentos bonitos!',
  'El amor tiene su propio campeonato.',
  '¿Quién será la próxima pareja campeona?',
  'Las mejores historias se escriben entre dos.',
  'El próximo ranking podría sorprendernos.',
  '¡Que viva el amor en WHATSAPP-BOT!'
]

// ============================================================
// 💗 NIVELES DE AMOR
// ============================================================

function nivelAmor(puntos) {
  if (puntos >= 10000) {
    return {
      nombre: 'AMOR ETERNO',
      emoji: '♾️',
      color: '#fbbf24'
    }
  }

  if (puntos >= 5000) {
    return {
      nombre: 'AMOR LEGENDARIO',
      emoji: '👑',
      color: '#f59e0b'
    }
  }

  if (puntos >= 2500) {
    return {
      nombre: 'ALMAS GEMELAS',
      emoji: '💎',
      color: '#67e8f9'
    }
  }

  if (puntos >= 1000) {
    return {
      nombre: 'AMOR INQUEBRANTABLE',
      emoji: '💍',
      color: '#c084fc'
    }
  }

  if (puntos >= 500) {
    return {
      nombre: 'AMOR VERDADERO',
      emoji: '❤️',
      color: '#fb7185'
    }
  }

  if (puntos >= 250) {
    return {
      nombre: 'ROMANCE INTENSO',
      emoji: '🔥',
      color: '#fb923c'
    }
  }

  if (puntos >= 100) {
    return {
      nombre: 'CORAZONES UNIDOS',
      emoji: '💞',
      color: '#f472b6'
    }
  }

  if (puntos >= 50) {
    return {
      nombre: 'ENAMORADOS',
      emoji: '🥰',
      color: '#f9a8d4'
    }
  }

  if (puntos >= 10) {
    return {
      nombre: 'AMOR CRECIENTE',
      emoji: '🌹',
      color: '#fda4af'
    }
  }

  return {
    nombre: 'PRIMEROS LATIDOS',
    emoji: '💌',
    color: '#cbd5e1'
  }
}

// ============================================================
// ⏳ TIEMPO Y PUNTOS
// ============================================================

function puntosValidos(valor) {
  const puntos = Number(valor)

  return Number.isFinite(puntos)
    ? Math.max(0, Math.floor(puntos))
    : 0
}

function fechaValida(valor) {
  const fecha = Number(valor)

  return Number.isFinite(fecha) && fecha > 0
    ? fecha
    : 0
}

function tiempoRelacion(fecha) {
  fecha = fechaValida(fecha)

  if (!fecha) return 'Sin fecha registrada'

  const ms = Math.max(
    0,
    Date.now() - fecha
  )

  const dias = Math.floor(ms / 86400000)

  const horas = Math.floor(
    (ms % 86400000) / 3600000
  )

  const minutos = Math.floor(
    (ms % 3600000) / 60000
  )

  if (dias > 0) {
    return `${dias}d ${horas}h`
  }

  if (horas > 0) {
    return `${horas}h ${minutos}m`
  }

  return `${minutos} minuto(s)`
}

const formatoPuntos = puntos =>
  Number(puntos).toLocaleString('es-UY')

// ============================================================
// 💑 RECOPILAR RELACIONES VÁLIDAS
// ============================================================

async function recopilarParejas(db, conn) {
  const parejas = []
  const procesadas = new Set()
  const identidades = new Map()
  const indice = new Map()

  const registros = Object.keys(db)
    .filter(jidValido)

  for (const id of registros) {
    const normalizado = normalizarJid(id)

    if (!indice.has(normalizado)) {
      indice.set(normalizado, id)
    }
  }

  async function aliases(jid) {
    const id = normalizarJid(jid)

    if (!identidades.has(id)) {
      identidades.set(
        id,
        obtenerIdentidades(conn, id)
      )
    }

    return identidades.get(id)
  }

  async function resolver(jid) {
    if (!jidValido(jid)) return null

    const id = normalizarJid(jid)

    if (indice.has(id)) {
      return indice.get(id)
    }

    const ids = await aliases(id)

    for (const alias of ids) {
      if (indice.has(alias)) {
        return indice.get(alias)
      }
    }

    return null
  }

  async function identidadCanonica(jid) {
    const ids = await aliases(jid)

    return ids.find(
      id => id.endsWith('@s.whatsapp.net')
    ) || ids[0] || normalizarJid(jid)
  }

  for (const id of registros) {
    const user = db[id]

    if (
      !user ||
      typeof user !== 'object' ||
      !user.pareja
    ) continue

    const parejaId = await resolver(
      user.pareja
    )

    if (!parejaId) continue

    const parejaData = db[parejaId]

    if (
      !parejaData ||
      !parejaData.pareja
    ) continue

    const reciproca = await resolver(
      parejaData.pareja
    )

    if (!reciproca) continue

    const [canonA, canonB, canonReciproca] =
      await Promise.all([
        identidadCanonica(id),
        identidadCanonica(parejaId),
        identidadCanonica(reciproca)
      ])

    if (canonA === canonB) continue

    if (canonReciproca !== canonA) {
      continue
    }

    const clave = [
      canonA,
      canonB
    ].sort().join('|')

    if (procesadas.has(clave)) {
      continue
    }

    procesadas.add(clave)

    // No duplicar los puntos de amor.
    // Ambos integrantes reciben los mismos puntos.
    // Si existe una diferencia antigua, usar el mayor.

    const amor = Math.max(
      puntosValidos(user.amor),
      puntosValidos(parejaData.amor)
    )

    const casados = Boolean(
      user.matrimonioFecha ||
      parejaData.matrimonioFecha ||
      user.estado === 'casados' ||
      parejaData.estado === 'casados'
    )

    const relacionFecha =
      fechaValida(user.relacionFecha) ||
      fechaValida(parejaData.relacionFecha)

    const matrimonioFecha =
      fechaValida(user.matrimonioFecha) ||
      fechaValida(parejaData.matrimonioFecha)

    parejas.push({
      clave,
      u1: normalizarJid(id),
      u2: normalizarJid(parejaId),
      amor,
      casados,
      relacionFecha,
      matrimonioFecha,
      nivel: nivelAmor(amor)
    })
  }

  // Ordenar por amor.
  // En empate, priorizar la relación más antigua.

  parejas.sort((a, b) => {
    if (b.amor !== a.amor) {
      return b.amor - a.amor
    }

    const fechaA =
      a.relacionFecha || Number.MAX_SAFE_INTEGER

    const fechaB =
      b.relacionFecha || Number.MAX_SAFE_INTEGER

    if (fechaA !== fechaB) {
      return fechaA - fechaB
    }

    return a.clave.localeCompare(b.clave)
  })

  return parejas
}

// ============================================================
// 📊 ESTADÍSTICAS
// ============================================================

function obtenerEstadisticas(parejas) {
  const casados = parejas.filter(
    p => p.casados
  ).length

  const novios = parejas.length - casados

  const puntos = parejas.reduce(
    (total, p) => total + p.amor,
    0
  )

  return {
    total: parejas.length,
    casados,
    novios,
    puntos
  }
}

// ============================================================
// 👤 NOMBRES PARA LA IMAGEN
// ============================================================

function limpiarNombre(nombre) {
  return String(nombre || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 35)
}

async function obtenerNombre(conn, jid) {
  try {
    if (typeof conn.getName === 'function') {
      const nombre = await conTimeout(
        Promise.resolve(
          conn.getName(jid)
        ),
        2000
      )

      if (nombre) {
        const limpio = limpiarNombre(nombre)

        if (limpio) return limpio
      }
    }
  } catch {
    // Utilizar nombre alternativo.
  }

  const numero = normalizarJid(jid)
    .split('@')[0]

  return `Usuario ${numero.slice(-4)}`
}

// ============================================================
// 🎨 TEMAS PREMIUM
// ============================================================

const TEMAS = [
  {
    fondo1: '#080604',
    fondo2: '#30200d',
    panel: '#21170c',
    acento: '#fbbf24',
    secundario: '#fde68a',
    borde: '#a16207'
  },
  {
    fondo1: '#160510',
    fondo2: '#4a1030',
    panel: '#301020',
    acento: '#f472b6',
    secundario: '#fbcfe8',
    borde: '#be185d'
  },
  {
    fondo1: '#0d071d',
    fondo2: '#35205c',
    panel: '#211335',
    acento: '#c084fc',
    secundario: '#ddd6fe',
    borde: '#7e22ce'
  },
  {
    fondo1: '#050d1b',
    fondo2: '#16385b',
    panel: '#102238',
    acento: '#67e8f9',
    secundario: '#bae6fd',
    borde: '#0369a1'
  },
  {
    fondo1: '#180708',
    fondo2: '#52181d',
    panel: '#321013',
    acento: '#fb7185',
    secundario: '#fecdd3',
    borde: '#be123c'
  }
]

// ============================================================
// 🖌️ UTILIDADES CANVAS
// ============================================================

function rect(
  ctx,
  x,
  y,
  ancho,
  alto,
  radio,
  color,
  borde = null
) {
  const r = Math.min(
    radio,
    ancho / 2,
    alto / 2
  )

  ctx.beginPath()

  ctx.moveTo(x + r, y)

  ctx.lineTo(x + ancho - r, y)

  ctx.quadraticCurveTo(
    x + ancho,
    y,
    x + ancho,
    y + r
  )

  ctx.lineTo(
    x + ancho,
    y + alto - r
  )

  ctx.quadraticCurveTo(
    x + ancho,
    y + alto,
    x + ancho - r,
    y + alto
  )

  ctx.lineTo(x + r, y + alto)

  ctx.quadraticCurveTo(
    x,
    y + alto,
    x,
    y + alto - r
  )

  ctx.lineTo(x, y + r)

  ctx.quadraticCurveTo(
    x,
    y,
    x + r,
    y
  )

  ctx.closePath()

  if (color) {
    ctx.fillStyle = color
    ctx.fill()
  }

  if (borde) {
    ctx.strokeStyle = borde
    ctx.lineWidth = 2
    ctx.stroke()
  }
}

function texto(
  ctx,
  contenido,
  x,
  y,
  size,
  color = '#ffffff',
  negrita = false,
  alineacion = 'left'
) {
  ctx.font =
    `${negrita ? 'bold ' : ''}${size}px ${FONT}`

  ctx.fillStyle = color
  ctx.textAlign = alineacion
  ctx.textBaseline = 'middle'

  ctx.fillText(
    String(contenido),
    x,
    y
  )
}

function ajustarTexto(
  ctx,
  contenido,
  maxAncho,
  size,
  negrita = false
) {
  let resultado = String(contenido)

  ctx.font =
    `${negrita ? 'bold ' : ''}${size}px ${FONT}`

  if (
    ctx.measureText(resultado).width <= maxAncho
  ) {
    return resultado
  }

  while (
    resultado.length > 1 &&
    ctx.measureText(
      resultado + '…'
    ).width > maxAncho
  ) {
    resultado = resultado.slice(0, -1)
  }

  return resultado + '…'
}

// ============================================================
// ❤️ CORAZÓN VECTORIAL
// ============================================================

function dibujarCorazon(
  ctx,
  x,
  y,
  size,
  color
) {
  ctx.save()

  ctx.translate(x, y)
  ctx.scale(size, size)

  ctx.beginPath()

  ctx.moveTo(0, 0.3)

  ctx.bezierCurveTo(
    -0.8, -0.2,
    -0.5, -0.8,
    0, -0.4
  )

  ctx.bezierCurveTo(
    0.5, -0.8,
    0.8, -0.2,
    0, 0.3
  )

  ctx.fillStyle = color
  ctx.fill()

  ctx.restore()
}

// ============================================================
// 👑 CORONA VECTORIAL
// ============================================================

function dibujarCorona(
  ctx,
  x,
  y,
  size
) {
  ctx.save()

  ctx.translate(x, y)
  ctx.scale(size, size)

  const gradiente =
    ctx.createLinearGradient(0, -1, 0, 1)

  gradiente.addColorStop(0, '#fef3c7')
  gradiente.addColorStop(0.5, '#fbbf24')
  gradiente.addColorStop(1, '#a16207')

  ctx.fillStyle = gradiente

  ctx.beginPath()

  ctx.moveTo(-1, -0.5)
  ctx.lineTo(-0.5, 0)
  ctx.lineTo(0, -0.9)
  ctx.lineTo(0.5, 0)
  ctx.lineTo(1, -0.5)
  ctx.lineTo(0.7, 0.65)
  ctx.lineTo(-0.7, 0.65)

  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#fff7d6'

  for (const punto of [
    [-1, -0.5],
    [0, -0.9],
    [1, -0.5]
  ]) {
    ctx.beginPath()

    ctx.arc(
      punto[0],
      punto[1],
      0.12,
      0,
      Math.PI * 2
    )

    ctx.fill()
  }

  ctx.restore()
}

// ============================================================
// 💍 ANILLOS VECTORIALES
// ============================================================

function dibujarAnillos(
  ctx,
  x,
  y,
  size,
  color
) {
  ctx.save()

  ctx.strokeStyle = color
  ctx.lineWidth = size * 0.15

  ctx.beginPath()

  ctx.arc(
    x - size * 0.3,
    y,
    size * 0.5,
    0,
    Math.PI * 2
  )

  ctx.stroke()

  ctx.beginPath()

  ctx.arc(
    x + size * 0.3,
    y,
    size * 0.5,
    0,
    Math.PI * 2
  )

  ctx.stroke()

  ctx.restore()
}

// ============================================================
// 🏆 GENERAR IMAGEN PREMIUM
// ============================================================

async function crearImagen(top, stats, conn) {
  const tema = elegir(TEMAS)

  const nombres = await Promise.all(
    top.map(async pareja => {
      const [nombre1, nombre2] =
        await Promise.all([
          obtenerNombre(conn, pareja.u1),
          obtenerNombre(conn, pareja.u2)
        ])

      return {
        ...pareja,
        nombre1,
        nombre2
      }
    })
  )

  const WIDTH = 1000
  const ROW_HEIGHT = 150
  const START_Y = 650

  const HEIGHT =
    START_Y +
    top.length * ROW_HEIGHT +
    120

  const canvas = createCanvas(
    WIDTH,
    HEIGHT
  )

  const ctx = canvas.getContext('2d')

  // ----------------------------------------------------------
  // FONDO
  // ----------------------------------------------------------

  const fondo = ctx.createLinearGradient(
    0,
    0,
    WIDTH,
    HEIGHT
  )

  fondo.addColorStop(0, tema.fondo1)
  fondo.addColorStop(0.5, tema.fondo2)
  fondo.addColorStop(1, tema.fondo1)

  ctx.fillStyle = fondo

  ctx.fillRect(
    0,
    0,
    WIDTH,
    HEIGHT
  )

  // Corazones decorativos.

  ctx.save()
  ctx.globalAlpha = 0.06

  for (let i = 0; i < 45; i++) {
    dibujarCorazon(
      ctx,
      randomInt(40, WIDTH - 40),
      randomInt(40, HEIGHT - 40),
      randomInt(15, 65),
      tema.acento
    )
  }

  ctx.restore()

  // Marco exterior.

  rect(
    ctx,
    20,
    20,
    WIDTH - 40,
    HEIGHT - 40,
    35,
    null,
    tema.borde
  )

  // ----------------------------------------------------------
  // ENCABEZADO
  // ----------------------------------------------------------

  texto(
    ctx,
    'WHATSAPP-BOT',
    500,
    65,
    25,
    tema.secundario,
    true,
    'center'
  )

  dibujarCorona(
    ctx,
    500,
    140,
    55
  )

  texto(
    ctx,
    'TOP PAREJAS',
    500,
    230,
    68,
    '#ffffff',
    true,
    'center'
  )

  texto(
    ctx,
    'ROYAL LOVE EDITION',
    500,
    280,
    25,
    tema.acento,
    true,
    'center'
  )

  // ----------------------------------------------------------
  // ESTADÍSTICAS
  // ----------------------------------------------------------

  const estadisticas = [
    {
      titulo: 'PAREJAS',
      valor: stats.total
    },
    {
      titulo: 'NOVIOS',
      valor: stats.novios
    },
    {
      titulo: 'CASADOS',
      valor: stats.casados
    }
  ]

  estadisticas.forEach((stat, i) => {
    const x = 55 + i * 300

    rect(
      ctx,
      x,
      320,
      290,
      100,
      22,
      tema.panel,
      tema.borde
    )

    texto(
      ctx,
      stat.valor,
      x + 145,
      350,
      36,
      tema.acento,
      true,
      'center'
    )

    texto(
      ctx,
      stat.titulo,
      x + 145,
      390,
      20,
      '#ffffff',
      true,
      'center'
    )
  })

  // ----------------------------------------------------------
  // PAREJA CAMPEONA
  // ----------------------------------------------------------

  const campeones = nombres[0]

  rect(
    ctx,
    55,
    445,
    890,
    170,
    25,
    '#211708',
    '#fbbf24'
  )

  dibujarCorona(
    ctx,
    120,
    505,
    35
  )

  texto(
    ctx,
    'PAREJA CAMPEONA',
    510,
    475,
    24,
    '#fbbf24',
    true,
    'center'
  )

  const nombreCampeones = ajustarTexto(
    ctx,
    `${campeones.nombre1} + ${campeones.nombre2}`,
    690,
    32,
    true
  )

  texto(
    ctx,
    nombreCampeones,
    535,
    525,
    32,
    '#ffffff',
    true,
    'center'
  )

  texto(
    ctx,
    `${formatoPuntos(campeones.amor)} PUNTOS DE AMOR`,
    535,
    570,
    24,
    '#fde68a',
    true,
    'center'
  )

  // ----------------------------------------------------------
  // RANKING
  // ----------------------------------------------------------

  const coloresPodio = [
    '#fbbf24',
    '#cbd5e1',
    '#d97745'
  ]

  nombres.forEach((p, i) => {
    const y =
      START_Y + i * ROW_HEIGHT

    const color =
      coloresPodio[i] || tema.acento

    rect(
      ctx,
      55,
      y,
      890,
      135,
      22,
      tema.panel,
      i < 3 ? color : tema.borde
    )

    // Posición.

    rect(
      ctx,
      72,
      y + 18,
      85,
      99,
      18,
      color
    )

    texto(
      ctx,
      `#${i + 1}`,
      114,
      y + 67,
      35,
      '#111111',
      true,
      'center'
    )

    // Nombres.

    const nombresPareja = ajustarTexto(
      ctx,
      `${p.nombre1} + ${p.nombre2}`,
      520,
      28,
      true
    )

    texto(
      ctx,
      nombresPareja,
      180,
      y + 30,
      28,
      '#ffffff',
      true
    )

    // Estado.

    if (p.casados) {
      dibujarAnillos(
        ctx,
        193,
        y + 65,
        16,
        '#fbbf24'
      )
    } else {
      dibujarCorazon(
        ctx,
        193,
        y + 69,
        20,
        '#fb7185'
      )
    }

    texto(
      ctx,
      p.casados ? 'CASADOS' : 'NOVIOS',
      220,
      y + 65,
      20,
      p.casados
        ? '#fbbf24'
        : '#f9a8d4',
      true
    )

    texto(
      ctx,
      p.nivel.nombre,
      180,
      y + 102,
      19,
      p.nivel.color,
      true
    )

    // Puntos.

    texto(
      ctx,
      formatoPuntos(p.amor),
      910,
      y + 40,
      31,
      color,
      true,
      'right'
    )

    texto(
      ctx,
      'PUNTOS',
      910,
      y + 70,
      16,
      '#e2e8f0',
      false,
      'right'
    )

    texto(
      ctx,
      tiempoRelacion(p.relacionFecha),
      910,
      y + 103,
      17,
      '#cbd5e1',
      false,
      'right'
    )
  })

  // ----------------------------------------------------------
  // PIE DE IMAGEN
  // ----------------------------------------------------------

  texto(
    ctx,
    'EL RANKING OFICIAL DEL AMOR',
    500,
    HEIGHT - 80,
    24,
    tema.secundario,
    true,
    'center'
  )

  texto(
    ctx,
    'TOP PAREJAS ULTRA V2',
    500,
    HEIGHT - 45,
    18,
    tema.acento,
    false,
    'center'
  )

  return canvas.toBuffer(
    'image/jpeg',
    90
  )
}

// ============================================================
// 💌 CONSTRUIR MENSAJE
// ============================================================

function frasePuesto(posicion) {
  if (!CONFIG.frasesAleatorias) {
    return ''
  }

  if (posicion === 0) {
    return elegir(FRASES_PRIMER_PUESTO)
  }

  if (posicion === 1) {
    return elegir(FRASES_SEGUNDO_PUESTO)
  }

  if (posicion === 2) {
    return elegir(FRASES_TERCER_PUESTO)
  }

  return elegir(FRASES_GENERALES)
}

function crearMensaje(
  top,
  stats,
  filtro
) {
  const titulo =
    filtro === 'casados'
      ? '💍 TOP MATRIMONIOS'
      : filtro === 'novios'
        ? '💑 TOP NOVIAZGOS'
        : '🏆 TOP PAREJAS'

  let mensaje = `╭━━━〔 ${titulo} 〕━━━⬣

👑 *ROYAL LOVE EDITION*
💞 WHATSAPP-BOT

`

  if (CONFIG.mostrarEstadisticas) {
    mensaje += `📊 *ESTADÍSTICAS GENERALES*

💞 Parejas registradas: ${stats.total}
💑 Noviazgos: ${stats.novios}
💍 Matrimonios: ${stats.casados}
❤️ Puntos totales: ${formatoPuntos(stats.puntos)}

`
  }

  mensaje += '━━━━━━━━━━━━━━━━━━\n\n'

  const medallas = [
    '🥇',
    '🥈',
    '🥉'
  ]

  for (let i = 0; i < top.length; i++) {
    const p = top[i]

    const medalla =
      medallas[i] || '💗'

    const estado = p.casados
      ? '💍 Casados'
      : '💑 Novios'

    mensaje += `${medalla} *PUESTO ${i + 1}*

${tag(p.u1)} ${p.casados ? '💍' : '❤️'} ${tag(p.u2)}

📋 Estado: ${estado}
❤️ Amor: *${formatoPuntos(p.amor)} puntos*
`

    if (CONFIG.mostrarNivel) {
      mensaje += `${p.nivel.emoji} Nivel: ${p.nivel.nombre}\n`
    }

    if (CONFIG.mostrarTiempo) {
      mensaje += `⏳ Juntos: ${tiempoRelacion(p.relacionFecha)}\n`

      if (p.casados) {
        mensaje += `💒 Casados: ${tiempoRelacion(p.matrimonioFecha)}\n`
      }
    }

    const frase = frasePuesto(i)

    if (frase) {
      mensaje += `\n_${frase}_\n`
    }

    mensaje += '\n━━━━━━━━━━━━━━━━━━\n\n'
  }

  mensaje += `🏹 *¡QUE VIVA EL AMOR!*

_${elegir(FRASES_FINALES)}_

╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`

  return mensaje
}

// ============================================================
// 📋 MENÚ
// ============================================================

const MENU = `╭━━━〔 🏆 TOP PAREJAS 〕━━━⬣

👑 *ROYAL LOVE EDITION*

💞 *.topparejas*
Ranking general.

❤️ *.topamor*
Ranking por puntos de amor.

💍 *.topcasados*
Ranking exclusivo de matrimonios.

💑 *.topnovios*
Ranking exclusivo de noviazgos.

📊 *.topparejas stats*
Estadísticas generales.

📋 *.topparejas menu*
Mostrar este menú.

❤️ *NIVELES DE AMOR*

💌 0 — Primeros latidos
🌹 10 — Amor creciente
🥰 50 — Enamorados
💞 100 — Corazones unidos
🔥 250 — Romance intenso
❤️ 500 — Amor verdadero
💍 1.000 — Amor inquebrantable
💎 2.500 — Almas gemelas
👑 5.000 — Amor legendario
♾️ 10.000 — Amor eterno

🔒 Exclusivo para owners.

╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`

// ============================================================
// 🏆 HANDLER PRINCIPAL
// ============================================================

const handler = async (
  m,
  {
    conn,
    command,
    text,
    isOwner,
    isROwner
  }
) => {
  // Solamente grupos.

  if (
    !m.chat ||
    !m.chat.endsWith('@g.us')
  ) return

  // Verificar permisos.

  const autorizado = await verificarOwner(
    m,
    conn,
    isOwner,
    isROwner
  )

  if (!autorizado) {
    return conn.reply(
      m.chat,
      `╭━━━〔 🔒 ACCESO DENEGADO 〕━━━⬣

👑 ${tag(m.sender)}

Este ranking es exclusivo para los propietarios de WHATSAPP-BOT.

😂 _${elegir(FRASES_OWNER)}_

╰━━━━━━━━━━━━━━━━⬣`,
      m,
      {
        mentions: jidValido(m.sender)
          ? [normalizarJid(m.sender)]
          : []
      }
    )
  }

  const opcion = String(text || '')
    .trim()
    .toLowerCase()

  command = String(command || '')
    .toLowerCase()

  if (
    opcion === 'menu' ||
    opcion === 'ayuda'
  ) {
    return m.reply(MENU)
  }

  // Evitar generaciones simultáneas.

  if (STATE.activos.has(m.chat)) {
    return
  }

  if (
    STATE.activos.size >=
    CONFIG.maxConcurrent
  ) {
    return m.reply(
      '🏆 Cupido está preparando otros rankings. Intenta nuevamente en unos segundos.'
    )
  }

  STATE.activos.add(m.chat)

  try {
    const db = loadDB()

    const parejas = await recopilarParejas(
      db,
      conn
    )

    const stats = obtenerEstadisticas(
      parejas
    )

    // --------------------------------------------------------
    // 📊 ESTADÍSTICAS
    // --------------------------------------------------------

    if (
      opcion === 'stats' ||
      opcion === 'estadisticas' ||
      opcion === 'estadísticas'
    ) {
      const promedio = stats.total
        ? Math.floor(
            stats.puntos / stats.total
          )
        : 0

      const campeones = parejas[0]

      const menciones = campeones
        ? [campeones.u1, campeones.u2]
        : []

      let mensaje = `╭━━━〔 📊 ESTADÍSTICAS 〕━━━⬣

💞 *REGISTRO OFICIAL DEL AMOR*

👥 Personas en pareja: ${stats.total * 2}

💑 Noviazgos: ${stats.novios}

💍 Matrimonios: ${stats.casados}

💗 Total de parejas: ${stats.total}

❤️ Puntos acumulados: ${formatoPuntos(stats.puntos)}

📈 Promedio por pareja: ${formatoPuntos(promedio)}

`

      if (campeones) {
        mensaje += `👑 *PAREJA CAMPEONA*

${tag(campeones.u1)} ❤️ ${tag(campeones.u2)}

🏆 ${formatoPuntos(campeones.amor)} puntos

${campeones.nivel.emoji} ${campeones.nivel.nombre}

`
      }

      mensaje += `╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`

      return await conn.sendMessage(
        m.chat,
        {
          text: mensaje,
          mentions: menciones
        },
        { quoted: m }
      )
    }

    // --------------------------------------------------------
    // 🔍 FILTROS
    // --------------------------------------------------------

    let filtro = 'todos'

    if (
      command === 'topcasados' ||
      opcion === 'casados' ||
      opcion === 'matrimonios'
    ) {
      filtro = 'casados'
    }

    if (
      command === 'topnovios' ||
      opcion === 'novios' ||
      opcion === 'noviazgos'
    ) {
      filtro = 'novios'
    }

    let seleccion = parejas

    if (filtro === 'casados') {
      seleccion = parejas.filter(
        p => p.casados
      )
    }

    if (filtro === 'novios') {
      seleccion = parejas.filter(
        p => !p.casados
      )
    }

    const top = seleccion.slice(
      0,
      CONFIG.maxParejas
    )

    // --------------------------------------------------------
    // 💔 SIN RESULTADOS
    // --------------------------------------------------------

    if (!top.length) {
      const estado =
        filtro === 'casados'
          ? 'matrimonios'
          : filtro === 'novios'
            ? 'noviazgos'
            : 'parejas'

      return m.reply(
        `╭━━━〔 💔 RANKING VACÍO 〕━━━⬣

🏹 Cupido todavía está trabajando.

No hay ${estado} registrados para mostrar.

💌 ¡Pronto podría comenzar una nueva historia!

╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`
      )
    }

    // --------------------------------------------------------
    // 💌 PREPARAR MENSAJE
    // --------------------------------------------------------

    const mensaje = crearMensaje(
      top,
      stats,
      filtro
    )

    const mentions = [...new Set(
      top.flatMap(
        p => [p.u1, p.u2]
      )
    )]

    // --------------------------------------------------------
    // 🎨 GENERAR IMAGEN
    // --------------------------------------------------------

    let imagen = null

    if (CONFIG.enviarImagen) {
      try {
        imagen = await crearImagen(
          top,
          stats,
          conn
        )
      } catch (error) {
        if (CONFIG.debug) {
          console.error(
            '[TOP PAREJAS] Canvas:',
            error.message
          )
        }
      }
    }

    // --------------------------------------------------------
    // 📤 ENVIAR RESULTADO
    // --------------------------------------------------------

    if (imagen) {
      return await conn.sendMessage(
        m.chat,
        {
          image: imagen,
          caption: mensaje,
          mentions
        },
        { quoted: m }
      )
    }

    // Si falla Canvas, enviar solamente texto.

    return await conn.sendMessage(
      m.chat,
      {
        text: mensaje,
        mentions
      },
      { quoted: m }
    )

  } catch (error) {
    console.error(
      '[TOP PAREJAS]',
      error.message
    )

    return m.reply(
      '⚠️ No pude preparar el ranking de parejas. Revisa la base de datos e intenta nuevamente.'
    )

  } finally {
    STATE.activos.delete(m.chat)
  }
}

// ============================================================
// ⚙️ COMANDOS Y PERMISOS
// ============================================================

handler.help = [
  'topparejas',
  'topamor',
  'topcasados',
  'topnovios'
]

handler.tags = ['owner']

handler.command =
  /^(topparejas|topamor|topcasados|topnovios)$/i

handler.group = true
handler.private = false
handler.owner = false
handler.rowner = false
handler.admin = false
handler.botAdmin = false
handler.register = false
handler.limit = false

export default handler
