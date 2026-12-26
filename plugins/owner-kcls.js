// 📂 plugins/propietario-kicklid.js
// 🤖 WHATSAPP-BOT — KICKLID V2.2 — OWNER PN/LID FIX
// .kc = grupo actual | .ls = siete grupos
// Basado en BLACKLIST V3.7 — sin bloqueo permanente

const GRUPOS = [
  '120363416936369807@g.us',
  '120363411879032168@g.us',
  '120363431552029002@g.us',
  '120363414746978056@g.us',
  '120363433317962849@g.us',
  '120363415358827674@g.us',
  '120363415687056340@g.us'
]

const INTERVALO = 1800
const PAUSA_429 = 15 * 60 * 1000

// Compartir bloqueo y pausa con BLACKLIST V3.7.
const KEY = Symbol.for('whatsapp-bot.blacklist.aviso')
if (!globalThis[KEY]) {
  globalThis[KEY] = { busy: false, pausa: 0, ultima: 0, auto: new Map() }
}

const mem = globalThis[KEY]
const denegados = new Map()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const paused = () => Date.now() < mem.pausa
const rate = e => [
  e, e?.message, e?.status, e?.statusCode, e?.output?.statusCode
].some(x => /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i.test(String(x || '')))

function pause() {
  mem.pausa = Math.max(mem.pausa, Date.now() + PAUSA_429)
}

async function api(fn) {
  if (paused()) throw Error('PAUSA_429')
  await sleep(Math.max(0, mem.ultima + INTERVALO - Date.now()))
  if (paused()) throw Error('PAUSA_429')
  try {
    return await fn()
  } catch (e) {
    if (rate(e)) pause()
    throw e
  } finally {
    mem.ultima = Date.now()
  }
}

// ============================================================
// 🪪 IDENTIDADES PN/LID
// ============================================================

function normalize(v, domain = 's.whatsapp.net') {
  let j = String(v ?? '').trim().toLowerCase()
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(j)) j = j.replace(/^\+/, '') + '@' + domain
  return /^\d+@(lid|s\.whatsapp\.net)$/.test(j) ? j : ''
}

const ids = (...v) => [...new Set(v.flat(Infinity).map(x => normalize(x)).filter(Boolean))]
const pids = p => ids(p?.id, p?.jid, normalize(p?.lid, 'lid'), p?.phoneNumber, p?.pn)
const same = (a, b) => a.some(j => b.includes(j))
const valid = a => a.length > 0 &&
  a.filter(j => j.endsWith('@lid')).length <= 1 &&
  a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1
const comparable = (a, b) => a.some(j => b.some(k => j.split('@')[1] === k.split('@')[1]))
const admin = p => ['admin', 'superadmin', true].includes(p?.admin) ||
  p?.isAdmin === true || p?.isSuperAdmin === true

function checked(a) {
  if (!valid(a)) throw Error('Identidad PN/LID contradictoria')
  return a
}

function aprender(cache, filas) {
  for (const refs of filas) {
    const a = ids(refs)
    if (!valid(a) || a.length !== 2) continue
    for (const j of a) cache.set(j, ids(cache.get(j) || [], a))
  }
}

function aprenderGrupo(cache, meta) {
  if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
  aprender(cache, [
    ...meta.participants.map(pids),
    ids(meta.owner, meta.ownerPn)
  ])
}

async function resolver(conn, cache, refs) {
  let a = checked(ids(refs))
  a = checked(ids(a, a.map(j => cache.get(j) || [])))

  if (a.length === 1) {
    const esLid = a[0].endsWith('@lid')
    const metodo = esLid ? 'getPNForLID' : 'getLIDForPN'
    const dominio = esLid ? 's.whatsapp.net' : 'lid'
    const mapa = conn.signalRepository?.lidMapping

    if (typeof mapa?.[metodo] === 'function') {
      let timer
      try {
        const alt = await Promise.race([
          Promise.resolve().then(() => mapa[metodo](a[0])),
          new Promise(r => { timer = setTimeout(() => r(null), 1500) })
        ])
        const j = normalize(alt, dominio)
        if (j.endsWith('@' + dominio)) a = checked(ids(a, j))
      } catch (e) {
        if (rate(e)) { pause(); throw e }
        if (String(e.message).includes('contradictoria')) throw e
      } finally {
        clearTimeout(timer)
      }
    }
  }

  a = checked(ids(a, a.map(j => cache.get(j) || [])))
  aprender(cache, [a])
  return a
}

function persona(meta, refs) {
  if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
  const found = meta.participants.filter(p => same(pids(p), refs))
  if (found.length > 1) throw Error('Identidad contradictoria')
  if (found.length) checked(ids(refs, pids(found[0])))
  return found[0] || null
}

// ============================================================
// 👑 PROTECCIÓN DE OWNERS, BOT Y ADMINS
// ============================================================

// Solo completar con equivalencias confirmadas, si fuera necesario.
const ALIAS_PROTEGIDOS = [
  // Equivalencias PN/LID confirmadas por el responsable del bot.
  ['59892771455@s.whatsapp.net', '226122126069983@lid'],
  ['59893473187@s.whatsapp.net', '175626212348097@lid']
]

function ownersConfigurados() {
  const raw = Array.isArray(global.owner)
    ? global.owner
    : global.owner ? [global.owner] : []

  if (!raw.length) throw Error('Configuración de owners no disponible')

  const pares = ALIAS_PROTEGIDOS.map(par => checked(ids(par)))
  const pnConocidos = new Set(
    pares.flat().filter(j => j.endsWith('@s.whatsapp.net'))
  )
  const lidConocidos = new Set(
    pares.flat().filter(j => j.endsWith('@lid'))
  )

  const unicos = new Map()

  for (const o of raw) {
    const v = Array.isArray(o) ? o[0] : o
    let refs

    if (typeof v === 'object' && v) {
      refs = checked(ids(pids(v), v.number, v.numero))

    } else if (typeof v === 'string' && /^\d+$/.test(v.trim())) {
      const pn = normalize(v)
      const lid = normalize(v, 'lid')

      // Un LID sin sufijo NO debe convertirse en PN si
      // corresponde a una equivalencia confirmada.
      if (pnConocidos.has(pn) && lidConocidos.has(lid)) {
        throw Error('Owner ambiguo: configurá el sufijo del identificador')
      }

      refs = checked([lidConocidos.has(lid) ? lid : pn])

    } else {
      refs = checked(ids(v))
    }

    // Unificar las entradas PN y LID de una misma persona.
    refs = checked(ids(
      refs,
      pares.filter(par => same(par, refs))
    ))

    const clave = [...refs].sort().join('|')
    unicos.set(clave, refs)
  }

  return [...unicos.values()]
}

// Buscar equivalencias en grupos compartidos, como BLACKLIST.
// Solo se ejecuta una vez por comando y nunca expulsa fuera de GRUPOS.
async function aprenderOtrosGrupos(conn, cache, estado) {
  if (estado.gruposConsultados || paused()) return
  estado.gruposConsultados = true

  if (typeof conn.groupFetchAllParticipating !== 'function') return

  try {
    const grupos = await api(() => conn.groupFetchAllParticipating())
    for (const meta of Object.values(grupos || {})) {
      if (Array.isArray(meta?.participants)) aprenderGrupo(cache, meta)
    }
  } catch (e) {
    if (rate(e) || paused()) {
      pause()
      throw e
    }
    console.warn('[KICKLID] No se pudieron ampliar los grupos:', e.message)
  }
}

// Consulta opcional PN → LID, solo sobre números ya conocidos.
// No intenta obtener un número telefónico oculto a partir de un LID.
async function consultarPN(conn, cache, estado, referencias) {
  if (paused() || typeof conn.onWhatsApp !== 'function') return

  const numeros = ids(referencias).filter(j =>
    j.endsWith('@s.whatsapp.net') && !estado.consultados.has(j)
  )

  for (let i = 0; i < numeros.length; i += 20) {
    const lote = numeros.slice(i, i + 20)
    lote.forEach(j => estado.consultados.add(j))

    try {
      const respuesta = await api(() => conn.onWhatsApp(...lote))

      if (!Array.isArray(respuesta)) continue

      for (const fila of respuesta) {
        if (fila?.exists === false) continue

        const a = pids(fila)

        // Aceptar únicamente parejas PN/LID verificadas
        // y correspondientes a un número de la consulta.
        if (
          valid(a) &&
          a.length === 2 &&
          lote.some(j => a.includes(j))
        ) {
          aprender(cache, [a])
        }
      }
    } catch (e) {
      if (rate(e) || paused()) {
        pause()
        throw e
      }

      console.warn('[KICKLID] Consulta PN/LID:', e.message)
    }
  }
}

async function protegido(conn, cache, estado, meta, p, target, protegidos) {
  if (admin(p)) return true

  const creador = ids(meta.owner, meta.ownerPn)

  const lista = [
    ...protegidos,
    ...(creador.length
      ? [{ nombre: 'creador del grupo', refs: creador }]
      : [])
  ]

  const verificar = async () => {
    const a = await resolver(conn, cache, ids(target, pids(p)))
    const pendientes = []

    for (const { nombre, refs } of lista) {
      let linked = await resolver(conn, cache, refs)
      const member = persona(meta, linked)

      linked = await resolver(conn, cache, ids(linked, pids(member)))

      if (member === p || same(a, linked)) {
        return { bloqueado: true, a, pendientes: [] }
      }

      if (!comparable(a, linked)) {
        pendientes.push({ nombre, refs: linked })
      }
    }

    return { bloqueado: false, a, pendientes }
  }

  let revision = await verificar()
  if (revision.bloqueado) return true

  if (revision.pendientes.length) {
    await aprenderOtrosGrupos(conn, cache, estado)
    revision = await verificar()
    if (revision.bloqueado) return true
  }

  if (revision.pendientes.length) {
    await consultarPN(conn, cache, estado, [
      revision.a,
      ...revision.pendientes.map(x => x.refs)
    ])

    revision = await verificar()
    if (revision.bloqueado) return true
  }

  if (revision.pendientes.length) {
    const error = Error(
      'Falta vínculo PN/LID para verificar: ' +
      revision.pendientes.map(x => x.nombre).join(', ')
    )

    error.code = 'VINCULO_PNLID'
    throw error
  }

  return false
}

// ============================================================
// 🎯 LID, NÚMERO, MENCIÓN O CITA + MOTIVO
// ============================================================

function seleccionar(m, text) {
  const input = String(text || '').trim()
  const [primero = '', ...resto] = input.split(/\s+/)
  const razon = t => String(t || '').replace(/[\x00-\x1f]/g, ' ')
    .trim().slice(0, 160) || 'No especificado'

  const manual = /^\d+$/.test(primero)
    ? normalize(primero, 'lid')
    : /^\+\d+$/.test(primero) || /@(?:lid|s\.whatsapp\.net|c\.us)$/i.test(primero)
      ? normalize(primero) : ''

  if (manual) return { refs: [manual], motivo: razon(resto.join(' ')) }

  const contexts = [m.msg?.contextInfo, m.contextInfo,
    m.message?.extendedTextMessage?.contextInfo].filter(Boolean)

  const ctx = contexts.find(c => c.stanzaId || c.quotedMessage)
  const q = m.quoted
  const menc = ids(m.mentionedJid || [], contexts.flatMap(c => c.mentionedJid || []))

  if (q || ctx) {
    const quoteChats = [ctx?.remoteJid, q?.key?.remoteJid,
      q?.chat?.endsWith('@g.us') ? q.chat : null].filter(Boolean)

    if (quoteChats.some(j => j !== m.chat)) throw Error('Citá un mensaje de este grupo')
    if (ctx?.stanzaId && (q?.id || q?.key?.id) &&
      ctx.stanzaId !== (q?.key?.id || q?.id)) throw Error('Cita contradictoria')

    return {
      refs: checked(ids(ctx?.participant, ctx?.participantAlt,
        q?.key?.participant, q?.key?.participantAlt, q?.sender,
        q?.senderAlt, q?.participant, q?.participantAlt)),
      motivo: razon(input)
    }
  }

  return {
    refs: checked(menc),
    motivo: razon(input.replace(/@\d+/g, '').trim())
  }
}

// ============================================================
// 📢 AVISOS IGUALES AL ESTILO DE BLACKLIST
// ============================================================

const panel = (titulo, cuerpo) => '🤖 *WHATSAPP-BOT*\n' + titulo + '\n\n' + cuerpo

async function enviar(conn, chat, text, mentions = []) {
  if (paused()) return false
  try {
    await api(() => conn.sendMessage(chat, { text, ...(mentions.length ? { mentions } : {}) }))
    return true
  } catch (e) {
    console.warn('[KICKLID] Aviso:', e.message)
    return false
  }
}

async function reaccionar(conn, m, text) {
  if (paused()) return
  try {
    await api(() => typeof m.react === 'function'
      ? m.react(text)
      : conn.sendMessage(m.chat, { react: { text, key: m.key } }))
  } catch {}
}

// ============================================================
// ☠️ EXPULSAR Y CONFIRMAR
// ============================================================

async function expulsar(conn, cache, estado, chat, meta, refs, protegidos, bot, motivo) {
  let a = await resolver(conn, cache, refs)
  let inicial = persona(meta, a)

  // Si el grupo usa otro tipo de JID, ampliar antes de descartar.
  if (!inicial && meta.participants.some(p => !comparable(a, pids(p)))) {
    await aprenderOtrosGrupos(conn, cache, estado)
    await consultarPN(conn, cache, estado, a)
    a = await resolver(conn, cache, a)
    inicial = persona(meta, a)
  }

  if (!inicial) return 'ausente' 

  // Metadatos nuevos justo antes de expulsar.
  meta = await api(() => conn.groupMetadata(chat))
  aprenderGrupo(cache, meta)
  const final = await resolver(conn, cache, ids(a, pids(inicial)))
  const p = persona(meta, final)
  if (!p) return 'ausente'

  const yo = persona(meta, await resolver(conn, cache, bot))
  if (!admin(yo)) return 'sinadmin'
  if (await protegido(conn, cache, estado, meta, p, final, protegidos)) return 'protegido'

  const jid = p.id || p.jid
  if (!normalize(jid)) throw Error('JID real no disponible')

  const result = await api(() => conn.groupParticipantsUpdate(chat, [jid], 'remove'))
  const status = Array.isArray(result) ? result[0]?.status : result?.status

  if (rate(status)) { pause(); throw Error('PAUSA_429') }
  if (status != null && Number(status) !== 200) throw Error('Expulsión rechazada: ' + status)

  if (status == null) {
    const fresh = await api(() => conn.groupMetadata(chat))
    aprenderGrupo(cache, fresh)
    if (persona(fresh, final) ||
      fresh.participants.some(x => !comparable(final, pids(x)))) {
      throw Error('Expulsión sin confirmar')
    }
  }

  await enviar(conn, chat, panel('☠️ *EXPULSIÓN*',
    '👤 Usuario: @' + normalize(jid).split('@')[0] + '\n' +
    '📝 Motivo: ' + motivo + '\n\n✅ Expulsado correctamente.'), [normalize(jid)])

  return 'expulsado'
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn, command, isROwner, text = '' } = {}) => {
  if (!conn || !m.isGroup || !m.chat?.endsWith('@g.us')) return

  const cmd = String(command || '').toLowerCase()
  if (!['kc', 'ls'].includes(cmd)) return
  if (mem.busy || paused()) return

  if (isROwner !== true) {
    const now = Date.now()
    for (const [chat, hasta] of denegados) if (hasta <= now) denegados.delete(chat)
    if (denegados.has(m.chat) || denegados.size >= 2000) return
    denegados.set(m.chat, now + 15000)
    mem.busy = true
    try { await reaccionar(conn, m, '⏳') } finally { mem.busy = false }
    return
  }

  mem.busy = true

  try {
    let objetivo
    try { objetivo = seleccionar(m, text) } catch (e) {
      return await enviar(conn, m.chat, panel('☠️ *KICKLID*',
        'Usá un solo usuario: LID, número, mención o cita.\n\n' +
        '*.kc LID [motivo]* — Grupo actual.\n' +
        '*.ls LID [motivo]* — Siete grupos.\n\n' +
        '⚠️ ' + e.message))
    }

    const { refs, motivo } = objetivo
    const cache = new Map()
    aprender(cache, ALIAS_PROTEGIDOS)
    aprender(cache, [pids(conn.user), pids(conn.authState?.creds?.me)])
    const bot = checked(pids(conn.user))
    const actor = checked(ids(m.sender, m.senderAlt, m.key?.participant, m.key?.participantAlt))
    aprender(cache, [actor])
    const protegidos = [
      { nombre: 'bot', refs: bot },
      { nombre: 'autor del comando', refs: actor },
      ...ownersConfigurados().map((refs, i) => ({
        nombre: 'owner #' + (i + 1),
        refs
      }))
    ]

    const estado = {
      gruposConsultados: false,
      consultados: new Set()
    }

    const grupos = cmd === 'kc' ? [m.chat] : GRUPOS
    const metas = new Map()
    const resumen = { expulsado: 0, ausente: 0, sinadmin: 0, protegido: 0, noverificado: 0, error: 0 }
    let revisados = 0

    await reaccionar(conn, m, '☠️')

    // Aprender equivalencias de los siete grupos antes de expulsar.
    for (const g of grupos) {
      if (paused()) break
      try {
        const meta = await api(() => conn.groupMetadata(g))
        aprenderGrupo(cache, meta)
        metas.set(g, meta)
      } catch (e) {
        if (rate(e)) pause()
        console.warn('[KICKLID]', g, e.message)
      }
    }

    for (const g of grupos) {
      if (paused()) break
      revisados++
      const meta = metas.get(g)

      if (!meta) {
        resumen.error++
        continue
      }

      try {
        const resultado = await expulsar(conn, cache, estado, g, meta, refs, protegidos, bot, motivo)
        resumen[resultado]++
      } catch (e) {
        if (rate(e)) pause()
        if (e.code === 'VINCULO_PNLID') resumen.noverificado++
        else resumen.error++
        console.warn('[KICKLID]', g, e.message)
      }
    }

    if (paused()) {
      console.warn('[KICKLID] Operación parcial por 429:', resumen)
      return
    }

    if (cmd === 'kc' && resumen.expulsado) return

    await enviar(conn, m.chat, panel('☠️ *KICKLID*',
      '🌐 Grupos revisados: ' + revisados + '/' + grupos.length + '\n' +
      '✅ Expulsiones: ' + resumen.expulsado + '\n' +
      '🔎 No localizado: ' + resumen.ausente + '\n' +
      '⚠️ Sin administrador: ' + resumen.sinadmin + '\n' +
      '🛡️ Protegidos: ' + resumen.protegido + '\n' +
      '🪪 No verificados: ' + resumen.noverificado + '\n' +
      '❌ Fallos: ' + resumen.error))

  } catch (e) {
    if (rate(e)) pause()
    console.warn('[KICKLID]', e.message)
    if (!paused()) await enviar(conn, m.chat, '⚠️ Operación no completada: ' + e.message)
  } finally {
    mem.busy = false
  }
}

handler.command = /^(kc|ls)$/i
handler.help = ['kc LID [motivo]', 'ls LID [motivo]']
handler.tags = ['owner']
handler.group = true

export default handler
