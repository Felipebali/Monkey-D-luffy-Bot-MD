// 📂 plugins/casino-owner.js
// 🎰 CASINO VIP V3.1 — DÓLARES Y PESOS + MENCIONES
// 🤖 WHATSAPP-BOT
// Node.js 24 · PN/LID · Exclusivo de owners

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
  inicial: 1000,
  jackpot: 5000,
  cotizacion: 42,
  cooldown: 5000,
  premioEspera: 86400000
}

const KEY = Symbol.for('whatsapp-bot.casino.vip.cooldown')

const usos = globalThis[KEY] ||
  (globalThis[KEY] = new Map())

const COSTOS = {
  slot: 100,
  ruleta: 150,
  blackjack: 200,
  jackpot: 300
}

const COMANDOS = [
  'casino',
  'menucasino',
  'slot',
  'ruleta',
  'blackjack',
  'apostar',
  'balance',
  'doble',
  'coinflip',
  'dados',
  'premio',
  'jackpot',
  'conversion',
  'conversión',
  'estadisticascasino'
]

// ============================================================
// 💵 FORMATO DE MONEDAS
// ============================================================

const entero = n =>
  Number.isSafeInteger(n) && n >= 0

const fmt = n =>
  n.toLocaleString('es-UY')

const usd = n =>
  `USD ${fmt(n)}`

const uyu = n =>
  `$${fmt(n)} UYU`

const equivalente = n =>
  BigInt(n) * BigInt(CONFIG.cotizacion)

const panel = (titulo, cuerpo) =>
  `*${titulo}*\n\n${cuerpo}`

// ============================================================
// 🆔 IDENTIFICACIÓN PN/LID
// ============================================================

function jid(v, dominio = 's.whatsapp.net') {
  let s = String(v == null ? '' : v)
    .trim()
    .toLowerCase()
    .replace(/:\d+@/g, '@')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?[\d\s()-]+$/.test(s)) {
    s = s.replace(/\D/g, '') + '@' + dominio
  }

  return /^\d+@(s\.whatsapp\.net|lid)$/.test(s)
    ? s
    : ''
}

const ids = (...v) => [...new Set(
  v.flat(Infinity)
    .map(x => jid(x))
    .filter(Boolean)
)]

const pids = p => ids(
  p?.id,
  p?.jid,
  jid(p?.lid, 'lid'),
  p?.phoneNumber,
  p?.pn
)

const coincide = (a, b) =>
  a.some(x => b.includes(x))

const valido = a =>
  a.length > 0 &&
  a.filter(x => x.endsWith('@lid')).length <= 1 &&
  a.filter(x => x.endsWith('@s.whatsapp.net')).length <= 1

// ============================================================
// 👑 SEGURIDAD EXCLUSIVA DE OWNERS
// ============================================================

async function identidadOwner(m, conn, participants) {
  const raw = Array.isArray(global.owner)
    ? global.owner
    : [global.owner]

  const owners = ids(
    raw.map(x => Array.isArray(x) ? x[0] : x)
  )

  let a = ids(
    m.sender,
    m.senderAlt,
    m.key?.participant,
    m.key?.participantAlt
  )

  if (!valido(a) || !owners.length) return null

  if (Array.isArray(participants)) {
    const encontrados = participants.filter(
      p => coincide(a, pids(p))
    )

    if (encontrados.length > 1) return null

    a = ids(a, pids(encontrados[0]))
  }

  if (!valido(a)) return null

  if (a.length === 1) {
    const mapping = conn.signalRepository?.lidMapping

    const lid = a[0].endsWith('@lid')

    const metodo = lid
      ? 'getPNForLID'
      : 'getLIDForPN'

    let timer

    try {
      if (typeof mapping?.[metodo] === 'function') {
        const alt = await Promise.race([
          Promise.resolve().then(
            () => mapping[metodo](a[0])
          ),

          new Promise(r => {
            timer = setTimeout(() => r(null), 1500)
          })
        ])

        const dominio = lid
          ? 's.whatsapp.net'
          : 'lid'

        const j = jid(alt, dominio)

        if (j.endsWith('@' + dominio)) {
          a = ids(a, j)
        }
      }
    } catch {
      // No autorizar identidades desconocidas.
    } finally {
      clearTimeout(timer)
    }
  }

  if (!valido(a)) return null

  const hits = owners.filter(x => a.includes(x))

  if (!hits.length) return null

  return {
    ids: a,
    clave: hits.find(
      x => x.endsWith('@s.whatsapp.net')
    ) || hits[0]
  }
}

// ============================================================
// 💾 ECONOMÍA Y BILLETERA
// ============================================================

function cuenta(data, identidad) {
  const claves = Object.keys(data.users).filter(
    k => identidad.ids.includes(jid(k))
  )

  const conSaldo = claves.filter(
    k => data.users[k]?.money != null
  )

  if (conSaldo.length > 1) {
    throw Error('Saldos PN/LID duplicados')
  }

  const clave =
    conSaldo[0] ||
    claves.find(k => jid(k) === identidad.clave) ||
    claves[0] ||
    identidad.clave

  if (!data.users[clave]) {
    data.users[clave] = {}
  }

  const u = data.users[clave]

  if (
    !u ||
    typeof u !== 'object' ||
    Array.isArray(u)
  ) {
    throw Error('Cuenta inválida')
  }

  // Dinero original expresado en USD virtuales.
  // El saldo cero se conserva.

  if (u.money == null) {
    u.money = CONFIG.inicial
  }

  if (data.jackpot == null) {
    data.jackpot = CONFIG.jackpot
  }

  if (!entero(u.money) || !entero(data.jackpot)) {
    throw Error('Saldo inválido')
  }

  if (u.casinoVIP == null) {
    u.casinoVIP = {}
  }

  const stats = u.casinoVIP

  if (
    !stats ||
    typeof stats !== 'object' ||
    Array.isArray(stats)
  ) {
    throw Error('Estadísticas inválidas')
  }

  for (const k of [
    'jugadas',
    'ganadas',
    'perdidas',
    'empates',
    'ganado',
    'perdido',
    'ultimoPremio',
    'pesosUYU',
    'dolaresConvertidos'
  ]) {
    if (stats[k] == null) {
      stats[k] = 0
    }

    if (!entero(stats[k])) {
      throw Error('Datos económicos inválidos')
    }
  }

  return { u, stats }
}

// ============================================================
// 🃏 BLACKJACK AUTOMÁTICO
// ============================================================

function blackjack() {
  const mazo = []

  for (let palo = 0; palo < 4; palo++) {
    for (let n = 1; n <= 13; n++) {
      mazo.push(n)
    }
  }

  const sacar = () =>
    mazo.splice(randomInt(mazo.length), 1)[0]

  const valor = cartas => {
    let n = cartas.reduce(
      (s, c) => s + Math.min(c, 10), 0
    )

    if (cartas.includes(1) && n + 10 <= 21) {
      n += 10
    }

    return n
  }

  const mano = () => {
    const c = [sacar(), sacar()]

    while (valor(c) < 17) {
      c.push(sacar())
    }

    return c
  }

  const a = mano()
  const b = mano()

  const p = valor(a)
  const d = valor(b)

  const mostrar = c => c.map(
    x => ({
      1: 'A',
      11: 'J',
      12: 'Q',
      13: 'K'
    }[x] || x)
  ).join(' · ')

  return {
    gana: p <= 21 && (d > 21 || p > d),
    empate: p <= 21 && p === d,
    texto:

`👤 Tu mano: ${mostrar(a)} (${p})
🃏 Banca: ${mostrar(b)} (${d})`

  }
}

// ============================================================
// 🎰 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
  conn,
  command,
  usedPrefix = '.',
  args = [],
  participants,
  groupMetadata
} = {}) => {

  // Exclusivamente grupos.

  if (
    !conn ||
    !m.isGroup ||
    !String(m.chat || '').endsWith('@g.us')
  ) return

  command = String(command || '').toLowerCase()

  if (!COMANDOS.includes(command)) return

  if (command === 'conversión') {
    command = 'conversion'
  }

  // ==========================================================
  // 🔐 VERIFICAR OWNER
  // ==========================================================

  const identidad = await identidadOwner(
    m,
    conn,
    participants || groupMetadata?.participants
  )

  // Los usuarios comunes no reciben respuesta del plugin.

  if (!identidad) return

  const p = usedPrefix || '.'

  // ==========================================================
  // 👑 MENCIÓN REAL DEL OWNER QUE EJECUTÓ EL COMANDO
  // ==========================================================

  const miembros =
    Array.isArray(participants) && participants.length
      ? participants
      : groupMetadata?.participants || []

  const encontrados = miembros.filter(
    participante =>
      coincide(identidad.ids, pids(participante))
  )

  const participante =
    encontrados.length === 1
      ? encontrados[0]
      : null

  const ownerJid = ids(
    participante?.id,
    participante?.jid,
    m.key?.participant,
    m.sender,
    identidad.clave
  ).find(j => identidad.ids.includes(j))

  if (!ownerJid) return

  const ownerTag = '@' + ownerJid.split('@')[0]

  // Todas las respuestas mencionan únicamente al owner
  // que ejecutó el comando.

  const reply = text => conn.sendMessage(m.chat, {
    text: `👑 *Owner:* ${ownerTag}\n\n${text}`,
    mentions: [ownerJid]
  })

  try {
    const data = global.db?.data

    if (
      !data ||
      !data.users ||
      typeof data.users !== 'object' ||
      Array.isArray(data.users)
    ) {
      return reply(
        '⚠️ La base de datos no está disponible.'
      )
    }

    const { u, stats } = cuenta(data, identidad)

    const saldo = () =>
      `💵 Saldo: *${usd(u.money)}*`

    const patrimonio = () =>
      equivalente(u.money) + BigInt(stats.pesosUYU)

    const billetera = () =>

`🇺🇸 Dólares: *${usd(u.money)}*
🇺🇾 Pesos: *${uyu(stats.pesosUYU)}*

💎 Patrimonio total: ${uyu(patrimonio())}`

    // ========================================================
    // 📋 MENÚ DEL CASINO
    // ========================================================

    if (
      command === 'casino' ||
      command === 'menucasino'
    ) {
      return reply(panel(
        '🎰 CASINO VIP',

`${billetera()}

🏆 Jackpot: ${usd(data.jackpot)}

🎲 *JUEGOS*

🍒 ${p}slot — USD 100
🎡 ${p}ruleta — USD 150
🃏 ${p}blackjack — USD 200
💎 ${p}apostar 100
🔥 ${p}doble — Todo o nada
🪙 ${p}coinflip — Gratis
🎲 ${p}dados — Gratis
🎁 ${p}premio — Cada 24 horas
🏆 ${p}jackpot — USD 300

💱 *FINANZAS*

💰 ${p}balance
🇺🇾 ${p}conversión
💵 ${p}conversión 100
📊 ${p}estadisticascasino

👑 Exclusivo de owners.
Monedas virtuales, sin valor real.`

      ))
    }

    // ========================================================
    // 💰 BALANCE
    // ========================================================

    if (command === 'balance') {
      return reply(panel(
        '👑 BILLETERA VIP',

`${billetera()}

🏆 Jackpot: ${usd(data.jackpot)}
💱 Cambio virtual: USD 1 = ${uyu(CONFIG.cotizacion)}`

      ))
    }

    // ========================================================
    // 💱 CONVERTIR DÓLARES A PESOS URUGUAYOS
    // ========================================================

    if (command === 'conversion') {
      const entrada = String(args[0] || '')
        .trim()
        .toLowerCase()

      // Consultar cotización sin mover dinero.

      if (!entrada) {
        return reply(panel(
          '💱 CASA DE CAMBIO VIP',

`🇺🇸 USD 1 = ${uyu(CONFIG.cotizacion)}

${billetera()}

💵 Tus dólares equivalen a:
*${uyu(equivalente(u.money))}*

📌 *Cómo convertir*

${p}conversión 100
${p}conversión todo

La conversión es únicamente virtual.`

        ))
      }

      let cantidad

      if (entrada === 'todo') {
        cantidad = u.money
      } else {
        if (!/^\d+$/.test(entrada)) {
          return reply(
            `💱 Ejemplo: *${p}conversión 100*`
          )
        }

        cantidad = Number(entrada)
      }

      if (!entero(cantidad) || cantidad <= 0) {
        return reply(
          '⚠️ Ingresá una cantidad válida de dólares.'
        )
      }

      if (cantidad > u.money) {
        return reply(

`❌ No tenés suficientes dólares.

${saldo()}`

        )
      }

      const pesos = cantidad * CONFIG.cotizacion

      const nuevoSaldo = stats.pesosUYU + pesos

      const totalConvertido =
        stats.dolaresConvertidos + cantidad

      if (![pesos, nuevoSaldo, totalConvertido].every(entero)) {
        return reply(
          '⚠️ La conversión supera el límite permitido.'
        )
      }

      // Descontar USD y acreditar UYU.

      u.money -= cantidad

      stats.pesosUYU = nuevoSaldo

      stats.dolaresConvertidos = totalConvertido

      return reply(panel(
        '💱 CAMBIO EXITOSO',

`🇺🇸 Entregaste: *${usd(cantidad)}*
🇺🇾 Recibiste: *${uyu(pesos)}*

📈 Cotización: ${uyu(CONFIG.cotizacion)} por USD

💰 *Tu nueva billetera*

${billetera()}`

      ))
    }

    // ========================================================
    // 📊 ESTADÍSTICAS PERSONALES
    // ========================================================

    if (command === 'estadisticascasino') {
      return reply(panel(
        '📊 HISTORIAL VIP',

`${billetera()}

🎮 Jugadas: ${fmt(stats.jugadas)}
🏅 Victorias: ${fmt(stats.ganadas)}
🥀 Derrotas: ${fmt(stats.perdidas)}
🤝 Empates: ${fmt(stats.empates)}

📈 Ganancias: ${usd(stats.ganado)}
📉 Pérdidas: ${usd(stats.perdido)}
💱 Total convertido: ${usd(stats.dolaresConvertidos)}`

      ))
    }

    // ========================================================
    // ⏳ COOLDOWN
    // ========================================================

    const ahora = Date.now()

    const restante = Math.ceil(
      (
        (usos.get(identidad.clave) || 0) +
        CONFIG.cooldown -
        ahora
      ) / 1000
    )

    if (restante > 0) {
      return reply(
        `⏳ Esperá ${restante}s para volver a jugar.`
      )
    }

    let costo = COSTOS[command] || 0

    // ========================================================
    // 💎 VALIDAR APUESTAS
    // ========================================================

    if (command === 'apostar') {
      if (!/^\d+$/.test(String(args[0] || ''))) {
        return reply(
          `💎 Ejemplo: *${p}apostar 100*`
        )
      }

      costo = Number(args[0])

      if (!entero(costo) || costo === 0) {
        return reply('⚠️ Cantidad inválida.')
      }
    }

    if (command === 'doble') {
      costo = u.money
    }

    if (
      costo > u.money ||
      (command === 'doble' && costo === 0)
    ) {
      return reply(

`🥀 No tenés suficientes dólares.

${saldo()}

🎁 ${p}premio
🎲 ${p}dados`

      )
    }

    // ========================================================
    // 🎁 PREMIO CADA 24 HORAS
    // ========================================================

    if (
      command === 'premio' &&
      ahora - stats.ultimoPremio < CONFIG.premioEspera
    ) {
      const min = Math.ceil(
        (
          CONFIG.premioEspera -
          (ahora - stats.ultimoPremio)
        ) / 60000
      )

      return reply(

`🎁 Ya retiraste tu premio.

⏳ Disponible en ${Math.floor(min / 60)}h ${min % 60}min.`

      )
    }

    let delta = 0
    let pozo = data.jackpot
    let titulo = ''
    let detalle = ''
    let resultado = null

    // ========================================================
    // 🎮 JUEGOS
    // ========================================================

    switch (command) {

      // ======================================================
      // 🍒 TRAGAMONEDAS
      // ======================================================

      case 'slot': {
        const e = [
          '🍒',
          '🍇',
          '🍉',
          '⭐',
          '💎'
        ]

        const r = Array.from(
          { length: 3 },
          () => e[randomInt(e.length)]
        )

        const gana = r.every(x => x === r[0])

        delta = gana ? 500 : -costo

        pozo += gana ? 200 : costo

        titulo = '🎰 TRAGAMONEDAS'

        detalle =

`╭──────────────╮
   ${r.join(' │ ')}
╰──────────────╯`

        resultado = gana
          ? 'ganadas'
          : 'perdidas'

        break
      }

      // ======================================================
      // 🎡 RULETA
      // ======================================================

      case 'ruleta': {
        const gana = randomInt(2) === 0

        delta = gana ? 300 : -costo

        titulo = '🎡 RULETA VIP'

        detalle = gana
          ? '🟢 ¡La fortuna está de tu lado!'
          : '🔴 La ruleta no te favoreció.'

        resultado = gana
          ? 'ganadas'
          : 'perdidas'

        break
      }

      // ======================================================
      // 🃏 BLACKJACK
      // ======================================================

      case 'blackjack': {
        const r = blackjack()

        delta = r.empate
          ? 0
          : r.gana
            ? 400
            : -costo

        titulo = '🃏 BLACKJACK'

        detalle = r.texto

        resultado = r.empate
          ? 'empates'
          : r.gana
            ? 'ganadas'
            : 'perdidas'

        break
      }

      // ======================================================
      // 💎 APOSTAR Y DOBLE
      // ======================================================

      case 'apostar':
      case 'doble': {
        const gana = randomInt(2) === 0

        delta = gana ? costo : -costo

        titulo = command === 'doble'
          ? '🔥 TODO O NADA'
          : '💎 APUESTA VIP'

        detalle = `💵 En juego: ${usd(costo)}`

        resultado = gana
          ? 'ganadas'
          : 'perdidas'

        break
      }

      // ======================================================
      // 🪙 CARA O CRUZ
      // ======================================================

      case 'coinflip': {
        titulo = '🪙 CARA O CRUZ'

        detalle = randomInt(2) === 0
          ? '☀️ ¡Salió cara!'
          : '🌙 ¡Salió cruz!'

        break
      }

      // ======================================================
      // 🎲 DADOS
      // ======================================================

      case 'dados': {
        const d = randomInt(1, 7)

        const caras = [
          '⚀',
          '⚁',
          '⚂',
          '⚃',
          '⚄',
          '⚅'
        ]

        delta = d * 20

        titulo = '🎲 DADOS DE LA SUERTE'

        detalle = `${caras[d - 1]} Sacaste un ${d}.`

        resultado = 'ganadas'

        break
      }

      // ======================================================
      // 🎁 PREMIO DIARIO
      // ======================================================

      case 'premio': {
        delta = randomInt(100, 600)

        titulo = '🎁 PREMIO VIP'

        detalle = '✨ ¡Tu recompensa diaria!'

        break
      }

      // ======================================================
      // 🏆 JACKPOT GLOBAL
      // ======================================================

      case 'jackpot': {
        const gana = randomInt(5) === 0

        delta = gana ? pozo : -costo

        pozo = gana
          ? CONFIG.jackpot
          : pozo + costo

        titulo = gana
          ? '🏆 ¡JACKPOT GANADO!'
          : '🏆 JACKPOT VIP'

        detalle = gana
          ? '🎊 ¡Te llevaste el premio mayor!'
          : `🥀 Esta vez no salió.\n🏆 Pozo: ${usd(pozo)}`

        resultado = gana
          ? 'ganadas'
          : 'perdidas'

        break
      }
    }

    // ========================================================
    // 🛡️ VALIDAR OPERACIONES
    // ========================================================

    const nuevo = u.money + delta

    const ganado =
      stats.ganado + Math.max(0, delta)

    const perdido =
      stats.perdido + Math.max(0, -delta)

    if (![
      nuevo,
      pozo,
      ganado,
      perdido,
      stats.jugadas + (resultado ? 1 : 0),
      resultado ? stats[resultado] + 1 : 0
    ].every(entero)) {
      return reply(
        '⚠️ La operación supera el límite permitido.'
      )
    }

    // ========================================================
    // 💾 ACTUALIZAR ECONOMÍA
    // ========================================================

    u.money = nuevo

    data.jackpot = pozo

    stats.ganado = ganado

    stats.perdido = perdido

    if (resultado) {
      stats.jugadas++
      stats[resultado]++
    }

    if (command === 'premio') {
      stats.ultimoPremio = ahora
    }

    usos.set(identidad.clave, ahora)

    // Limpiar cooldowns vencidos.

    for (const [k, v] of usos) {
      if (ahora - v >= CONFIG.cooldown) {
        usos.delete(k)
      }
    }

    // ========================================================
    // 🎉 RESULTADO FINAL
    // ========================================================

    const cambio = delta > 0
      ? `🎉 Ganaste *${usd(delta)}*`
      : delta < 0
        ? `🥀 Perdiste *${usd(-delta)}*`
        : resultado === 'empates'
          ? '🤝 Empate. Conservás tus dólares.'
          : ''

    const conversion = delta !== 0
      ? `🇺🇾 Equivalente: ${uyu(equivalente(Math.abs(delta)))}`
      : ''

    return reply(panel(
      titulo,

      [
        detalle,
        cambio,
        conversion,
        saldo()
      ].filter(Boolean).join('\n\n')

    ))

  } catch (e) {
    console.warn(
      '[CASINO VIP]',
      e?.message || e
    )

    return reply(
      '⚠️ No pude completar la operación.'
    )
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.help = [
  'casino',
  'menucasino',
  'slot',
  'ruleta',
  'blackjack',
  'apostar',
  'balance',
  'doble',
  'coinflip',
  'dados',
  'premio',
  'jackpot',
  'conversion',
  'conversión',
  'estadisticascasino'
]

handler.tags = ['owner']

handler.command =
  /^(casino|menucasino|slot|ruleta|blackjack|apostar|balance|doble|coinflip|dados|premio|jackpot|conversion|conversión|estadisticascasino)$/i

handler.group = true
handler.rowner = true

export default handler
