// 📂 plugins/propietario-kicklid.js
// 🤖 WHATSAPP-BOT — KICKLID V3.3 — MINIMALIST EDITION
// .kc = grupo actual | .ls = grupos configurados
// .unls = liberar | .vls = ver lista | .analizar2 = revisión de bloqueos activos
// Base independiente: database/kicklids.json
// Basado en BLACKLIST V3.7 — bloqueo por alcance

import fs from 'node:fs'
import path from 'node:path'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache' 

const GRUPOS = [
  '120363411879032168@g.us',
  '120363431552029002@g.us',
  '120363414746978056@g.us',
  '120363433317962849@g.us',
  '120363415687056340@g.us',
  '120363415105402232@g.us',
  '120363407332966093@g.us'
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
const blacklistActual = () => globalThis[Symbol.for('whatsapp-bot.blacklist.v44.fast')]
// Si la otra lista está en pausa, respetar su pausa sin modificar sus datos.
const paused = () => Date.now() < Math.max(mem.pausa || 0, blacklistActual()?.pausa || 0)
const log = (...args) => console.warn('[KICKLID V3.3]', ...args)
const rate = e => [
  e, e?.message, e?.status, e?.statusCode, e?.output?.statusCode
].some(x => /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i.test(String(x || '')))

function pause() {
  mem.pausa = Math.max(mem.pausa, Date.now() + PAUSA_429)
}

async function api(fn) {
  const otra=blacklistActual()
  const cola=otra && typeof otra.apiTail?.then==='function' ? otra : mem
  if (typeof cola.apiTail?.then!=='function') cola.apiTail=Promise.resolve()
  const ejecutar=async()=>{
    if (paused()) throw Error('PAUSA_429')
    await sleep(Math.max(0, Math.max(mem.ultima || 0, cola.ultima || 0) + INTERVALO - Date.now()))
    if (paused()) throw Error('PAUSA_429')
    try { return await fn() }
    catch(e) { if(rate(e))pause(); throw e }
    finally { mem.ultima=Date.now(); cola.ultima=mem.ultima }
  }
  const task=cola.apiTail.then(ejecutar,ejecutar)
  cola.apiTail=task.catch(()=>{})
  return task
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
const admin = p => ['admin', 'superadmin', 'creator', true].includes(p?.admin) ||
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

      if ((p && member === p) || same(a, linked)) {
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

const panel = (titulo, cuerpo) => titulo + '\n\n' + cuerpo

// Igual que BLACKLIST V6.2, con alcance local o global según el registro.
function formatoExpulsion(jid, motivo) {
  return panel('🚫 *Usuario eliminado*',
    '@' + normalize(jid).split('@')[0] +
    '\n📝 Motivo: ' + motivo + '\n\n🔒 Expulsado por bloqueo activo.')
}

function formatoBloqueo(registro, motivo, resumen, revisados, total) {
  const incompleto = revisados < total || resumen.sinadmin || resumen.noverificado || resumen.error
  return panel('🚫 *Lista KICKLID*', [
    identidadTexto(registro),
    '📝 Motivo: ' + motivo,
    '',
    '🔒 Bloqueo activo.',
    '👥 Grupos revisados: ' + revisados + '/' + total,
    '🔒 Bloqueos guardados: ' + resumen.guardados,
    '🚫 Expulsiones: ' + resumen.expulsado,
    ...(resumen.ausente ? ['🔎 No localizado: ' + resumen.ausente] : []),
    ...(resumen.sinadmin ? ['⚠️ Sin administrador: ' + resumen.sinadmin] : []),
    ...(resumen.protegido ? ['🛡️ Protegidos: ' + resumen.protegido] : []),
    ...(resumen.noverificado ? ['🪪 Sin verificar: ' + resumen.noverificado] : []),
    ...(resumen.error ? ['❌ Fallos: ' + resumen.error] : []),
    '',
    incompleto ? '⚠️ Revisión incompleta.' : '✅ Revisión finalizada.'
  ].join('\n'))
}

function formatoLiberacion(registro, total) {
  return panel('🕊️ *Usuario liberado*', identidadTexto(registro) +
    '\n\n🌐 Grupos liberados: ' + total + '\n✅ Bloqueo retirado.')
}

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
// 💾 LISTA KICKLIDS PERSISTENTE E INDEPENDIENTE
// ============================================================

const FILE = path.resolve('./database/kicklids.json')
const isGroup = j => typeof j === 'string' && /^\d+(?:-\d+)?@g\.us$/.test(j)
const obj = x => x && typeof x === 'object' && !Array.isArray(x)
const activeIn = (r, chat) => r.groups[chat]?.active === true
const activeRows = db => db.users.filter(r =>
  Object.values(r.groups).some(g => g.active === true)
)

const snapshots=new WeakMap()
function validarDB(db) {
  if(!obj(db)||db.version!==1||!Array.isArray(db.users))throw Error('kicklids.json inválido; no se sobrescribirá')
  const seen=new Set()
  for(const r of db.users){
    if(!obj(r)||!Array.isArray(r.aliases)||!valid(ids(r.aliases))||
      !obj(r.groups)||!Array.isArray(r.history)||
      r.aliases.some(j=>normalize(j)!==j)||!r.aliases.includes(r.id)||
      Object.entries(r.groups).some(([g,v])=>!isGroup(g)||!obj(v)||typeof v.active!=='boolean')){
      throw Error('Registro inválido en kicklids.json; no se sobrescribirá')
    }
    for(const j of r.aliases){
      if(seen.has(j))throw Error('Identidades duplicadas en kicklids.json')
      seen.add(j)
    }
  }
  return db
}
async function readDB(){
  let raw=null
  try { raw=await fs.promises.readFile(FILE,'utf8') }
  catch(e){if(e.code!=='ENOENT')throw e}
  const db=validarDB(raw===null?{version:1,users:[]}:JSON.parse(raw))
  snapshots.set(db,raw)
  return db
}
async function saveDB(db){
  validarDB(db)
  if(!snapshots.has(db))throw Error('Transacción sin lectura previa')
  const prev=snapshots.get(db)
  const raw=JSON.stringify(db,null,2)+'\n'
  if(raw===prev)return
  const leer=async()=>{
    try{return await fs.promises.readFile(FILE,'utf8')}
    catch(e){if(e.code==='ENOENT')return null;throw e}
  }
  if(await leer()!==prev)throw Error('La lista cambió durante la operación')
  await fs.promises.mkdir(path.dirname(FILE),{recursive:true})
  if(prev!==null)await writeFileAtomic(FILE+'.bak',prev,{mode:0o600})
  if(await leer()!==prev)throw Error('La lista cambió antes del guardado')
  await writeFileAtomic(FILE,raw,{mode:0o600})
  snapshots.set(db,raw)
}

function buscar(db, refs) {
  const found = db.users.filter(r => same(r.aliases, refs))
  if (found.length > 1) throw Error('Registros PN/LID contradictorios; revisar kicklids.json')
  if (found.length) checked(ids(refs, found[0].aliases))
  return found[0] || null
}

function actualizarAliases(db, r, refs) {
  const a = checked(ids(r.aliases, refs))
  const otro = db.users.find(x => x !== r && same(x.aliases, a))
  if (otro) throw Error('Otro registro tiene la misma identidad')
  r.aliases = a
  r.id = a.find(j => j.endsWith('@lid')) || a[0]
}

function evento(r, info) {
  r.history.push({ at: Date.now(), ...info })
  // Conservar el estado de todos los grupos y los últimos 100 eventos.
  if (r.history.length > 100) r.history.splice(0, r.history.length - 100)
}

async function registrar(db, refs, grupos, motivo, actor) {
  let r = buscar(db, refs)
  if (!r) {
    r = { id: refs[0], aliases: [], groups: {}, history: [], createdAt: Date.now() }
    actualizarAliases(db, r, refs)
    db.users.push(r)
  } else {
    actualizarAliases(db, r, refs)
  }

  for (const g of grupos) {
    r.groups[g] = {
      ...r.groups[g],
      active: true,
      reason: motivo,
      addedBy: actor,
      addedAt: Date.now(),
      removedAt: null,
      kicks: r.groups[g]?.kicks || 0
    }
    evento(r, { type: 'block', group: g, reason: motivo, by: actor })
  }

  await saveDB(db)
  return r
}

async function registrarKick(db, r, grupo, a, automatico) {
  actualizarAliases(db, r, a)
  const g = r.groups[grupo]
  if (!g?.active) throw Error('El bloqueo ya no está activo')

  g.kicks = (g.kicks || 0) + 1
  g.lastKickAt = Date.now()

  evento(r, {
    type: automatico ? 'auto-kick' : 'kick',
    group: grupo,
    reason: g.reason
  })

  await saveDB(db)
}

function identidadTexto(r) {
  return '@' + r.id.split('@')[0]
}

function fecha(v) {
  if (!v) return 'Sin fecha'
  return new Date(v).toLocaleString('es-UY', {
    timeZone: 'America/Montevideo',
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
  })
}

function textoLista(db, pagina = 1) {
  const rows = activeRows(db)
  const porPagina = 15
  const paginas = Math.max(1, Math.ceil(rows.length / porPagina))
  if (pagina < 1 || pagina > paginas) throw Error('Página inválida')

  const desde = (pagina - 1) * porPagina
  const lista = rows.slice(desde, desde + porPagina)

  if (!rows.length) return panel('📋 *Lista KICKLID*', '✅ No hay bloqueos activos.')

  const cuerpo = lista.map((r, i) => {
    const scope = Object.entries(r.groups).filter(([, g]) => g.active)
    const reciente = scope.map(([, g]) => g).sort((a, b) => b.addedAt - a.addedAt)[0]
    const ultimo = Math.max(...scope.map(([, g]) => g.lastKickAt || 0))
    const n = desde + i + 1

    return '*' + n + '.* ' + identidadTexto(r) + '\n' +
      '📝 ' + (reciente.reason || 'No especificado') + '\n' +
      '🪪 ' + r.id + '\n' +
      '🌐 Grupos: ' + scope.length + '\n' +
      '📅 ' + fecha(reciente.addedAt) +
      (ultimo ? '\n🚫 Última expulsión: ' + fecha(ultimo) : '')
  }).join('\n\n')

  return panel('📋 *Lista KICKLID*',
    '👥 ' + rows.length + (rows.length === 1 ? ' usuario bloqueado' : ' usuarios bloqueados') +
    '\n\n' + cuerpo + '\n\n💡 *.unls número*' +
    (paginas > 1 ? '\n📄 Página ' + pagina + '/' + paginas + ' · *.vls número*' : ''))
}

async function liberar(db, r, actor) {
  let total = 0
  for (const [grupo, g] of Object.entries(r.groups)) {
    if (!g.active) continue
    g.active = false
    g.removedAt = Date.now()
    g.removedBy = actor
    evento(r, { type: 'release', group: grupo, by: actor })
    total++
  }
  if (total) await saveDB(db)
  return total
}

// Caché separada de BLACKLIST; el bloqueo de operaciones y el 429
// se comparten, pero los cooldowns y los registros son independientes.
let ultimoErrorAuto = 0
const KEY_AUTO = Symbol.for('whatsapp-bot.kicklids.auto')
if (!(globalThis[KEY_AUTO] instanceof Map)) globalThis[KEY_AUTO] = new Map()
const autoCooldown = globalThis[KEY_AUTO]
const LIST_KEY=Symbol.for('whatsapp-bot.kicklids.list.v32')
const listas=globalThis[LIST_KEY]||(globalThis[LIST_KEY]=new LRUCache({max:500,ttl:10*60*1000}))
const claveLista=(m,actor)=>m.chat+'|'+actor[0]

function permitirAuto(chat, r) {
  const now = Date.now()
  for (const [k, v] of autoCooldown) if (v <= now) autoCooldown.delete(k)
  const k = chat + ':' + r.id
  if (autoCooldown.has(k) || autoCooldown.size >= 5000) return false
  autoCooldown.set(k, now + 60000)
  return true
}

function contexto(conn, m = null) {
  const cache = new Map()
  aprender(cache, ALIAS_PROTEGIDOS)
  aprender(cache, [pids(conn.user), pids(conn.authState?.creds?.me)])
  const bot = checked(pids(conn.user))
  const protegidos = [
    { nombre: 'bot', refs: bot },
    ...ownersConfigurados().map((refs, i) => ({ nombre: 'owner #' + (i + 1), refs }))
  ]
  let actor = []

  if (m) {
    actor = checked(ids(m.sender, m.senderAlt, m.key?.participant, m.key?.participantAlt))
    aprender(cache, [actor])
    protegidos.push({ nombre: 'autor del comando', refs: actor })
  }

  return {
    cache, bot, protegidos, actor,
    estado: { gruposConsultados: false, consultados: new Set() }
  }
}

// ============================================================
// ☠️ EXPULSAR Y CONFIRMAR
// ============================================================

async function expulsar(conn, cache, estado, chat, meta, refs, protegidos, bot, motivo, guardado) {
  let a = await resolver(conn, cache, refs)
  let inicial = persona(meta, a)

  // Si el grupo usa otro tipo de JID, ampliar antes de descartar.
  if (!inicial && meta.participants.some(p => !comparable(a, pids(p)))) {
    await aprenderOtrosGrupos(conn, cache, estado)
    await consultarPN(conn, cache, estado, a)
    a = await resolver(conn, cache, a)
    inicial = persona(meta, a)
  }

  if (!inicial) return meta.participants.some(p => !comparable(a, pids(p))) ? 'noverificado' : 'ausente'
  guardado?.onMatch?.()

  // Metadatos nuevos justo antes de expulsar.
  meta = await api(() => conn.groupMetadata(chat))
  aprenderGrupo(cache, meta)
  const final = await resolver(conn, cache, ids(a, pids(inicial)))
  const p = persona(meta, final)
  if (!p) return 'ausente'

  const yo = persona(meta, await resolver(conn, cache, bot))
  if (!yo) return 'noverificado'
  if (!admin(yo)) return 'sinadmin'
  if (await protegido(conn, cache, estado, meta, p, final, protegidos)) return 'protegido'

  const jid = p.id || p.jid
  if (!normalize(jid)) throw Error('JID real no disponible')

  // El registro debe seguir activo y el JID debe corresponder a él.
  if (!guardado || !activeIn(guardado.registro, chat)) {
    throw Error('Bloqueo KICKLID no activo')
  }

  // Detectar contradicciones antes de cualquier expulsión.
  actualizarAliases(guardado.db, guardado.registro, final)
  const actual = await readDB()
  const activo = buscar(actual, final)
  if (!activo || !activeIn(activo,chat) ||
      snapshots.get(actual)!==snapshots.get(guardado.db)) {
    throw Error('El bloqueo cambió durante la revisión; repetí el comando')
  }

  const result = await api(() => conn.groupParticipantsUpdate(chat, [jid], 'remove'))
  const fila = Array.isArray(result)
    ? result.find(x => same(ids(x?.jid,x?.id,x?.participant),ids(jid,final))) ||
      (result.length===1 && !ids(result[0]?.jid,result[0]?.id,result[0]?.participant).length ? result[0] : null)
    : (!ids(result?.jid,result?.id,result?.participant).length||same(ids(result?.jid,result?.id,result?.participant),ids(jid,final))?result:null)
  const status = fila?.status

  if ((Array.isArray(result)&&result.some(x=>rate(x?.status)))||rate(status)) { pause(); throw Error('PAUSA_429') }
  if (status != null && Number(status) !== 200) throw Error('Expulsión rechazada: ' + status)

  if (status == null) {
    const fresh = await api(() => conn.groupMetadata(chat))
    aprenderGrupo(cache, fresh)
    if (persona(fresh, final) ||
      fresh.participants.some(x => !comparable(final, pids(x)))) {
      throw Error('Expulsión sin confirmar')
    }
  }

  // Confirmado: registrar el evento antes de anunciarlo.
  try {
    await registrarKick(guardado.db, guardado.registro, chat, final, guardado.automatico)
  } catch (e) {
    // La salida puede haber ocurrido aunque falle el historial.
    console.error('[KICKLID] Expulsión confirmada, historial no guardado:', e.message)
  }

  const avisado=await enviar(conn, chat, formatoExpulsion(jid, motivo), [normalize(jid)])

  guardado?.onNotice?.(avisado)
  return 'expulsado'
}

// ============================================================
// 🔎 ANALIZAR2 — SOLO BLOQUEOS KICKLID ACTIVOS
// ============================================================
async function analizar2(conn,m,db,{cache,estado,protegidos,bot}){
  const rows=activeRows(db)
  if(!rows.length)return enviar(conn,m.chat,panel('🔎 *Análisis KICKLID*','✅ No hay bloqueos activos.'))
  aprender(cache,rows.map(r=>r.aliases))
  const porGrupo=new Map()
  for(const r of rows)for(const [g,data] of Object.entries(r.groups)){
    if(!data.active)continue
    if(!porGrupo.has(g))porGrupo.set(g,[])
    porGrupo.get(g).push(r)
  }
  // Configurados primero; los bloqueos locales ya guardados conservan su alcance.
  const grupos=[...new Set([...GRUPOS.filter(g=>porGrupo.has(g)),...porGrupo.keys()])]
  const stats={revisados:0,coincidencias:0,expulsado:0,ausente:0,sinadmin:0,
    protegido:0,noverificado:0,error:0,pendientes:0,avisosFallidos:0}
  const metas=new Map(),detalle=[]
  await reaccionar(conn,m,'🔎')
  // Una lectura inicial por grupo. Aprender equivalencias verificadas antes de analizar.
  for(const g of grupos){
    if(paused())break
    try{
      const meta=await api(()=>conn.groupMetadata(g))
      aprenderGrupo(cache,meta)
      metas.set(g,meta)
      stats.revisados++
    }catch(e){
      if(rate(e))pause()
      stats.error++
      detalle.push({name:g,metaError:true})
      log('Metadata:',g,e?.message)
    }
  }
  for(const g of grupos){
    const meta=metas.get(g)
    const targets=porGrupo.get(g)
    if(!meta||paused()){stats.pendientes+=targets.length;continue}
    const group={name:String(meta.subject||g).replace(/[\x00-\x1f]/g,' ').slice(0,80),
      expulsado:0,protegido:0,sinadmin:0,noverificado:0,error:0}
    for(const r of targets){
      if(paused()){stats.pendientes++;continue}
      if(!activeIn(r,g))continue
      try{
        const status=await expulsar(conn,cache,estado,g,meta,r.aliases,protegidos,bot,
          r.groups[g].reason||'No especificado',
          {db,registro:r,automatico:false,onMatch:()=>{stats.coincidencias++},onNotice:ok=>{if(!ok)stats.avisosFallidos++}})
        stats[status]++
        if(Object.hasOwn(group,status))group[status]++
      }catch(e){
        if(rate(e))pause()
        const code=e?.code==='VINCULO_PNLID'||/contradictori|identidad|PN\/LID/i.test(e?.message||'')
          ? 'noverificado' : 'error'
        stats[code]++
        group[code]++
        log('Análisis:',g,e?.message)
      }
    }
    if(group.sinadmin||group.noverificado||group.error)detalle.push(group)
  }
  if(paused()){
    log('Análisis parcial por límite de WhatsApp:',stats)
    // No intentar mandar mensajes de WhatsApp durante un 429.
    return
  }
  await enviar(conn,m.chat,formatoAnalisis(stats,grupos.length,detalle))
}

function formatoAnalisis(stats,total,detalle){
  const incompleto=stats.revisados<total||stats.noverificado||stats.sinadmin||stats.error||stats.pendientes
  const body=[
    '👥 Grupos revisados: '+stats.revisados+'/'+total,
    '🔍 Coincidencias: '+stats.coincidencias,
    '🚫 Expulsiones: '+stats.expulsado,
    ...(stats.protegido?['🛡️ Protegidos: '+stats.protegido]:[]),
    ...(stats.ausente?['🕊️ Ausentes: '+stats.ausente]:[]),
    ...(stats.sinadmin?['⚠️ Sin administrador: '+stats.sinadmin]:[]),
    ...(stats.noverificado?['🪪 Sin verificar: '+stats.noverificado]:[]),
    ...(stats.error?['❌ Fallos: '+stats.error]:[]),
    ...(stats.pendientes?['⏳ Pendientes: '+stats.pendientes]:[]),
    ...(stats.avisosFallidos?['📨 Avisos no enviados: '+stats.avisosFallidos]:[]),
    ...(detalle.length?['','*Grupos que requieren revisión*',...detalle.slice(0,15).map(d=>
      '• '+d.name+(d.metaError?' — Sin metadatos':
        [d.sinadmin?'sin admin':null,d.noverificado?d.noverificado+' sin verificar':null,d.error?d.error+' fallos':null].filter(Boolean).join(' · ').replace(/^/,' — '))),
        ...(detalle.length>15?['… y '+(detalle.length-15)+' grupos más.']:[])]:[]),
    '',
    incompleto?'⚠️ Análisis incompleto. No se expulsaron identidades dudosas.':'✅ Análisis finalizado.'
  ].join('\n')
  return panel('🔎 *Análisis KICKLID*',body)
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn, command, isROwner, text = '' } = {}) => {
  if (!conn || !m.isGroup || !isGroup(m.chat)) return
  const cmd = String(command || '').toLowerCase()
  if (!['kc', 'ls', 'unls', 'vls', 'analizar2'].includes(cmd)) return
  if (mem.busy) return

  if (isROwner !== true) {
    if (paused()) return
    const now = Date.now()
    for (const [chat, hasta] of denegados) if (hasta <= now) denegados.delete(chat)
    if (denegados.has(m.chat) || denegados.size >= 2000) return
    denegados.set(m.chat, now + 15000)
    mem.busy = true
    try { await reaccionar(conn, m, '⏳') } finally { mem.busy = false }
    return
  }

  // Permitir la liberación local del registro incluso en pausa 429.
  // No se hacen solicitudes a WhatsApp mientras dure la pausa.
  if (paused() && cmd !== 'unls') return

  mem.busy = true

  try {
    const db = await readDB()
    const input = String(text || '').trim()
    const { cache, estado, protegidos, bot, actor } = contexto(conn, m)

    if (cmd === 'analizar2') {
      if (input) return await enviar(conn,m.chat,'Usá *.analizar2* sin argumentos.')
      return await analizar2(conn,m,db,{cache,estado,protegidos,bot})
    }

    if (cmd === 'vls') {
      if (input && !/^\d+$/.test(input)) throw Error('Usá .vls [página]')
      const pagina = input ? Number(input) : 1
      if (!Number.isSafeInteger(pagina)) throw Error('Página inválida')
      const mensaje=textoLista(db,pagina)
      const rows=activeRows(db)
      const visibles=rows.slice((pagina-1)*15,pagina*15).map(r=>r.id)
      if(await enviar(conn,m.chat,mensaje,visibles)){
        listas.set(claveLista(m,actor),rows.map(r=>r.aliases.slice()))
      }
      return
    }

    if (cmd === 'unls') {
      let r
      const indice = input.match(/^#?(\d+)$/)

      if (indice) {
        const n = Number(indice[1])
        const anterior=listas.get(claveLista(m,actor))
        const ref=Number.isSafeInteger(n)&&n>=1 ? anterior?.[n-1] : null
        if(!ref){ 
          if(!paused())await enviar(conn,m.chat,'⚠️ Consultá *.vls* antes de liberar un número de lista.')
          return
        }
        r=buscar(db,ref)
        if(!r||!Object.values(r.groups).some(g=>g.active)){
          if(!paused())await enviar(conn,m.chat,'ℹ️ Esa persona ya no está bloqueada. Actualizá con *.vls*.')
          return
        }

      } else {
        const { refs } = seleccionar(m, text)
        r = buscar(db, refs)

        if (!r && !paused()) {
          let a = await resolver(conn, cache, refs)
          r = buscar(db, a)

          if (!r) {
            await aprenderOtrosGrupos(conn, cache, estado)
            await consultarPN(conn, cache, estado, a)
            a = await resolver(conn, cache, a)
            r = buscar(db, a)
          }
        }
      }

      if (!r || !Object.values(r.groups).some(g => g.active)) {
        if (!paused()) await enviar(conn, m.chat, 'ℹ️ Ese usuario no tiene bloqueos activos.')
        else console.log('[KICKLID] Liberación: registro activo no localizado.')
        return
      }

      const total = await liberar(db, r, actor[0])
      listas.delete(claveLista(m,actor))

      if (paused()) {
        console.log('[KICKLID] Liberación guardada durante pausa 429:', r.id, total)
        return
      }

      return await enviar(conn, m.chat, formatoLiberacion(r,total),[r.id])
    }

    let objetivo
    try { objetivo = seleccionar(m, text) } catch (e) {
      return await enviar(conn, m.chat, panel('💡 *KICKLID*',
        'Indicá un usuario por LID, número, mención o cita.\n\n' +
        '*.kc LID [motivo]* — Grupo actual.\n' +
        '*.ls LID [motivo]* — Grupos configurados.\n' +
        '*.unls número* · *.vls* · *.analizar2*\n\n⚠️ ' + e.message))
    }

    const { motivo } = objetivo
    const grupos = cmd === 'kc' ? [m.chat] : GRUPOS
    const metas = new Map()
    const resumen = {
      guardados: 0, expulsado: 0, ausente: 0, sinadmin: 0,
      protegido: 0, noverificado: 0, error: 0
    }

    await reaccionar(conn, m, '🚫')

    // Aprender PN/LID en todos los grupos del alcance.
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

    if (paused()) return

    let refs = await resolver(conn, cache, objetivo.refs)
    // Comparar con registros ya guardados sin inventar equivalencias.
    let existente = buscar(db, refs)
    if (existente) refs = await resolver(conn, cache, ids(refs, existente.aliases))

    // Proteger owners, autor y bot incluso si no están en los grupos.
    if (await protegido(conn, cache, estado, { participants: [] }, null, refs, protegidos)) {
      return await enviar(conn, m.chat, '🛡️ Usuario protegido o intento de autobloqueo.')
    }

    refs = await resolver(conn, cache, refs)

    // No activar un bloqueo nuevo en grupos donde ya consta como admin
    // o creador. Si no se localiza, se guarda para futuros ingresos.
    const permitidos = []

    for (const g of grupos) {
      const meta = metas.get(g)
      const p = meta ? persona(meta, refs) : null
      const creador = meta ? ids(meta.owner, meta.ownerPn) : []

      if (admin(p) || same(refs, creador)) {
        resumen.protegido++
        continue
      }

      permitidos.push(g)
    }

    if (!permitidos.length) {
      return await enviar(conn, m.chat, '🛡️ Usuario protegido en todos los grupos solicitados.')
    }

    // Persistir antes de cualquier expulsión: aunque esté ausente,
    // el bloqueo queda activo para cuando vuelva a entrar.
    const registro = await registrar(db, refs, permitidos, motivo, actor[0])
    resumen.guardados = permitidos.length

    for (const g of permitidos) {
      if (paused()) break
      const meta = metas.get(g)

      if (!meta) {
        resumen.error++
        continue
      }

      try {
        const resultado = await expulsar(
          conn, cache, estado, g, meta, registro.aliases,
          protegidos, bot, motivo,
          { db, registro, automatico: false }
        )
        resumen[resultado]++

      } catch (e) {
        if (rate(e)) pause()
        if (e.code === 'VINCULO_PNLID') resumen.noverificado++
        else resumen.error++
        console.warn('[KICKLID]', g, e.message)
      }
    }

    if (paused()) {
      console.warn('[KICKLID] Bloqueos guardados; operación parcial por 429:', resumen)
      return
    }

    if (cmd === 'kc' && resumen.expulsado) return

    // Mostrar solo metadatos consultados con éxito, no grupos meramente recorridos.
    await enviar(conn, m.chat, formatoBloqueo(registro,motivo,resumen,metas.size,grupos.length), [registro.id])

  } catch (e) {
    if (rate(e)) pause()
    console.warn('[KICKLID]', e.message)
    if (!paused()) await enviar(conn, m.chat, '⚠️ No se pudo completar la operación. Revisá que la lista y las identidades estén disponibles.')
  } finally {
    mem.busy = false
  }
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL HABLAR O INGRESAR
// ============================================================

async function auto(conn, m, refs, entrada = false) {
  if (!conn || !isGroup(m?.chat) || mem.busy || paused() || !valid(refs)) return

  mem.busy = true

  try {
    const db = await readDB()
    const activos = activeRows(db).filter(r => activeIn(r, m.chat))
    if (!activos.length) return

    let r = activos.find(x => same(x.aliases, refs))
    let a = refs
    let metaEntrada = null

    // No consultar todos los grupos o WhatsApp por cada mensaje:
    // solo intentar el mapa local si las identidades no son comparables.
    if (!r && activos.some(x => !comparable(a, x.aliases))) {
      const c = new Map()
      aprender(c, ALIAS_PROTEGIDOS)
      aprender(c, activos.map(x => x.aliases))
      a = await resolver(conn, c, a)
      r = activos.find(x => same(x.aliases, a))

      // Al ingresar, la metadata recién recibida puede aportar la
      // equivalencia faltante. Evitar esta consulta por cada mensaje.
      if (!r && entrada) {
        metaEntrada = await api(() => conn.groupMetadata(m.chat))
        aprenderGrupo(c, metaEntrada)
        a = await resolver(conn, c, a)
        r = activos.find(x => same(x.aliases, a))
      }
    }

    if (!r || !permitirAuto(m.chat, r)) return

    const { cache, estado, protegidos, bot } = contexto(conn)
    aprender(cache, activos.map(x => x.aliases))
    a = await resolver(conn, cache, ids(a, r.aliases))

    const meta = metaEntrada || await api(() => conn.groupMetadata(m.chat))
    aprenderGrupo(cache, meta)

    const motivo = r.groups[m.chat].reason || 'No especificado'

    const claveAuto = m.chat + ':' + r.id
    const resultado = await expulsar(
      conn, cache, estado, m.chat, meta, a, protegidos, bot, motivo,
      { db, registro: r, automatico: true }
    )

    // Una salida confirmada no debe impedir una nueva expulsión
    // si la misma persona vuelve a entrar inmediatamente.
    if (resultado === 'expulsado') {
      autoCooldown.delete(claveAuto)
      autoCooldown.delete(m.chat + ':' + r.id)
    }

  } catch (e) {
    if (rate(e)) pause()
    if (!paused() && Date.now() - ultimoErrorAuto >= 15000) {
      ultimoErrorAuto = Date.now()
      console.warn('[KICKLID] Autoexpulsión:', e.message)
    }
  } finally {
    mem.busy = false
  }
}

handler.all = async function (m) {
  if (!m?.isGroup || m.fromMe || m.key?.fromMe || m.messageStubType) return
  await auto(this, m, ids(m.sender, m.senderAlt, m.key?.participant, m.key?.participantAlt))
}

handler.before = async function (m, { conn } = {}) {
  if (!m?.isGroup || ![27, 31].includes(Number(m.messageStubType))) return false

  for (const raw of m.messageStubParameters || []) {
    if (paused()) break
    let value = raw

    if (typeof raw === 'string' && raw.trim().startsWith('{')) {
      try { value = JSON.parse(raw) } catch { continue }
    }

    const refs = typeof value === 'string'
      ? (/@/.test(value) ? ids(value) : [])
      : pids(value)

    await auto(conn || this, m, refs, true)
  }
  return false
}

handler.command = /^(kc|ls|unls|vls|analizar2)$/i
handler.help = ['kc LID [motivo]', 'ls LID [motivo]', 'unls número', 'vls', 'analizar2']
handler.tags = ['owner']
handler.group = true

export default handler
