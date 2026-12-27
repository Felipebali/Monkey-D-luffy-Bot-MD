// 📂 plugins/_pareja.js
// 💞 PAREJAS ULTRA V3.5 — IDENTITY SYNC / CUPIDO
// Node.js 24 · ESM · Baileys · Compatible con parejas.json y PERFIL ULTRA

import fs from 'node:fs'
import path from 'node:path'
import { randomInt, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { Mutex } from 'async-mutex'
import { z } from 'zod'
import dayjs from 'dayjs'
import pino from 'pino'
import emojiRegex from 'emoji-regex'

const CONFIG = {
  diasMatrimonio: 3,
  duracionPropuesta: 24 * 60 * 60 * 1000,
  cooldownRomantico: 30000,
  cooldownAlerta: 60000,
  zonaHoraria: 'America/Montevideo',
  horaMediodia: 12,
  horaNoche: 20,
  alertasRomanticas: true,
  frasesAleatorias: true,
  recordatorios: true,
  aniversarios: true,
  tarjetas: true,
  maxCola: 40,
  maxHistorial: 40,
  maxFotosBytes: 3 * 1024 * 1024,
  timeout: 3500
}

const DIA = 86400000
const TRES_DIAS = CONFIG.diasMatrimonio * DIA
const FILE = path.join('./database', 'parejas.json')
const PERFIL_FILE = path.join('./database', 'perfiles.json')
const schema = z.record(z.string(), z.unknown())
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const integer = v => {
  if ((typeof v !== 'number' && typeof v !== 'string') || String(v).trim() === '') return 0
  const n = Number(v)
  return Number.isSafeInteger(n) && n >= 0 ? n : 0
}
const timestamp = v => {
  const n = typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : v
  const ms = n ? new Date(n).getTime() : NaN
  return Number.isFinite(ms) && ms > 0 && ms <= Date.now() ? ms : null
}
const add = (n, delta) => Math.min(Number.MAX_SAFE_INTEGER, integer(n) + delta)
const logger = pino({ name: 'PAREJAS V3.5', level: 'info' })
const log = (ctx, e) => logger.warn({
  operacion: ctx, tipo: e?.name || 'Error',
  detalle: String(e?.message || e || '').replace(/\d{7,}(?::\d+)?@(lid|s\.whatsapp\.net|g\.us)/gi,'[JID]').replace(/https?:\/\/\S+/gi,'[URL]').slice(0,220)
}, 'Incidencia')

fs.mkdirSync(path.dirname(FILE), { recursive: true })
if (!fs.existsSync(FILE)) {
  try { fs.writeFileSync(FILE, '{}', { flag: 'wx', mode: 0o600 }) }
  catch (e) { if (e.code !== 'EEXIST') throw e }
}

function validarDB(raw, file = FILE) {
  const v = JSON.parse(raw)
  if (!schema.safeParse(v).success || !Object.entries(v).every(([k, u]) =>
    !['__proto__', 'constructor', 'prototype'].includes(k) && object(u))) {
    throw new Error('Base de datos inválida: ' + path.basename(file))
  }
  return v
}
// El snapshot se asocia únicamente a la lectura de la transacción actual.
const snapshots = new WeakMap()
async function leerParejas() {
  const raw = await fs.promises.readFile(FILE, 'utf8')
  const db = validarDB(raw)
  snapshots.set(db, raw)
  await prepararContextoSocial(db)
  return db
}
async function guardarDB(db) {
  const previo = snapshots.get(db)
  if (typeof previo !== 'string') throw new Error('Transacción de parejas sin snapshot')
  const nuevo = JSON.stringify(db, null, 2)
  if (nuevo === previo) return
  validarDB(nuevo)
  // No sobrescribir ediciones externas detectadas ni una base dañada.
  const actual = await fs.promises.readFile(FILE, 'utf8')
  validarDB(actual)
  if (actual !== previo) throw new Error('La base de parejas cambió durante la operación')
  await writeFileAtomic(FILE + '.bak', actual, { mode: 0o600 })
  // Revalidar después de la copia; este control no sustituye un lock entre procesos.
  if (await fs.promises.readFile(FILE, 'utf8') !== previo) {
    throw new Error('La base de parejas cambió antes del guardado')
  }
  await writeFileAtomic(FILE, nuevo, { mode: 0o600 })
  snapshots.set(db, nuevo)
}

const KEY = Symbol.for('whatsapp-bot.parejas.v3.runtime')
const runtime = globalThis[KEY] || (globalThis[KEY] = {
  queue: new PQueue({ concurrency: 3 }),
  mapping: new WeakMap(),
  phrases: new LRUCache({ max: 3000, ttl: 24 * 60 * 60 * 1000 }),
  alerts: new LRUCache({ max: 3000, ttl: CONFIG.cooldownAlerta }),
  messages: new LRUCache({ max: 10000, ttl: 10 * 60 * 1000 }),
  conn: null, scheduler: null, busy: false, schedulerLoading: false, tick: null
})
// Compartido por comandos, recordatorios y recargas del plugin.
if (!runtime.dbMutex) runtime.dbMutex = new Mutex()
runtime.queue.concurrency = 3
if (!runtime.chatJobs) runtime.chatJobs = new Map()
if (!Number.isSafeInteger(runtime.pendingJobs)) runtime.pendingJobs = 0
if (!runtime.avisoBackoff) runtime.avisoBackoff = new LRUCache({max:1000,ttl:300000})
if (!Number.isSafeInteger(runtime.avisoCursor)) runtime.avisoCursor=0
// Desactivar el temporizador de la V2 al recargar el plugin.
const anterior = globalThis[Symbol.for('whatsapp-bot.parejas.notifier.v2')]
if (anterior?.timer) {
  clearInterval(anterior.timer)
  anterior.timer = null
}

function normalizarId(v, dominio = 's.whatsapp.net') {
  const s = String(v || '').trim().toLowerCase().replace(/@c\.us$/, '@s.whatsapp.net')
  if (/^\+?\d+$/.test(s)) return s.replace(/^\+/, '') + '@' + dominio
  if (!/^\d+(?::\d+)?@(s\.whatsapp\.net|lid)$/.test(s)) return ''
  return s.replace(/:\d+@/, '@')
}
const idsUnicos = (...list) => [...new Set(list.flat(Infinity).map(v => normalizarId(v)).filter(Boolean))]
const igual = (a, b) => Boolean(normalizarId(a) && normalizarId(a) === normalizarId(b))
const intersecta = (a, b) => a.some(j => b.includes(j))
function comprobar(ids) {
  ids = idsUnicos(ids)
  if (ids.filter(j => j.endsWith('@lid')).length > 1 ||
      ids.filter(j => j.endsWith('@s.whatsapp.net')).length > 1) {
    throw new Error('Identidades PN/LID contradictorias')
  }
  return ids
}
const idsParticipante = p => idsUnicos(
  typeof p === 'string' ? p : null, p?.id, p?.jid,
  normalizarId(p?.lid, 'lid'), p?.phoneNumber, p?.pn, p?.phoneJid
)
const jidParticipante = p => normalizarId(typeof p === 'string' ? p : p?.id) ||
  normalizarId(p?.jid) || idsParticipante(p)[0] || ''
function participante(miembros, ids) {
  const found = miembros.filter(p => intersecta(idsParticipante(p), ids))
  if (found.length > 1) throw new Error('Identidad ambigua en el grupo')
  return found[0] || null
}
function ctxs(m) {
  let node = m.message || {}
  for (let i = 0; i < 6; i++) {
    const next = node.ephemeralMessage?.message ||
      node.viewOnceMessage?.message || node.viewOnceMessageV2?.message ||
      node.viewOnceMessageV2Extension?.message || node.documentWithCaptionMessage?.message
    if (!next) break
    node = next
  }
  const direct = [node.extendedTextMessage?.contextInfo,
    node.imageMessage?.contextInfo, node.videoMessage?.contextInfo,
    node.documentMessage?.contextInfo, node.stickerMessage?.contextInfo,
    node.audioMessage?.contextInfo].filter(Boolean)
  // Si existe contexto de la carga original, no mezclarlo con el contexto
  // simulado o heredado de la cita por algunos serializadores.
  return direct.length ? direct : [m.msg?.contextInfo, m.contextInfo].filter(Boolean)
}
function mencionesRaw(m) {
  return idsUnicos(ctxs(m).flatMap(c => c.mentionedJid || []))
}
function mencionesSerializadas(m) {
  return idsUnicos(m.mentionedJid || [], m.mentions || [])
}
function menciones(m) {
  const raw = mencionesRaw(m)
  if (raw.length) return raw
  // Una cita no equivale a mencionar a todas las personas del mensaje citado.
  if (m.quoted || ctxs(m).some(c => c.quotedMessage || c.stanzaId)) return []
  return mencionesSerializadas(m)
}
function refsMencion(m, index = 0) {
  const raw = mencionesRaw(m), serialized = mencionesSerializadas(m)
  const primary = menciones(m)[index]
  if (!primary) return []
  // Sólo una mención explícita y su representación alternativa; con varias
  // no emparejar por posición, porque el serializador puede reordenarlas.
  if (raw.length === 1 && (serialized.length === 1 ||
      (serialized.length === 2 && serialized.includes(primary)))) {
    return comprobar(idsUnicos(primary, serialized))
  }
  return [primary]
}
function citar(m) {
  const q = m.quoted
  const c = ctxs(m).find(x => x.quotedMessage || x.stanzaId)
  if (!q && !c) return []
  if ([q?.chat, q?.key?.remoteJid, c?.remoteJid].filter(x => String(x || '').endsWith('@g.us')).some(x => x !== m.chat)) {
    throw new Error('Cita de otro grupo')
  }
  const quoteId = q?.key?.id || q?.id
  if (c?.stanzaId && quoteId && c.stanzaId !== quoteId) {
    throw new Error('Cita contradictoria')
  }
  // PN serializado y LID del contexto pueden pertenecer a la misma cita.
  // Resolver juntos y comprobar contra metadatos/mapeo antes de guardar.
  return comprobar(idsUnicos(
    c?.participant, c?.participantAlt,
    q?.key?.participant, q?.key?.participantAlt,
    q?.participant, q?.sender, q?.senderAlt
  ))
}
function refsAutor(m) {
  // Son representaciones del autor del mismo mensaje entrante, no de la cita.
  return comprobar(idsUnicos(
    m.key?.participant, m.key?.participantAlt,
    m.sender, m.senderAlt, (!m.key?.participant && !m.sender) ? m.participant : null
  ))
}
function refsObjetivo(m) {
  const ms = menciones(m)
  return ms.length ? refsMencion(m) : citar(m)
}

const modulos = new Map()
function modulo(name) {
  if (!modulos.has(name)) modulos.set(name, import(name).catch(e => { log(name, e); return null }))
  return modulos.get(name)
}
async function limitado(fn, ms = CONFIG.timeout) {
  const lib = await modulo('p-timeout')
  const p = Promise.resolve().then(fn)
  const timeout = lib?.default || lib?.pTimeout
  if (typeof timeout === 'function') {
    try { return await timeout(p, { milliseconds: ms, fallback: () => null }) }
    catch { return null }
  }
  let timer
  try { return await Promise.race([p, new Promise(r => { timer = setTimeout(() => r(null), ms) })]) }
  catch { return null }
  finally { clearTimeout(timer) }
}
async function miembrosDe(conn, chat, extra = {}, fresco = false) {
  const known = Array.isArray(extra.participants) && extra.participants.length
    ? extra.participants : extra.groupMetadata?.participants
  if (!fresco && Array.isArray(known) && known.length) return known
  if (typeof conn.groupMetadata !== 'function') return fresco ? [] : (known || [])
  const meta = await limitado(async () => {
    const lib = await modulo('p-retry')
    const retry = lib?.default
    if (typeof retry === 'function') {
      return retry(() => conn.groupMetadata(chat), {
        retries: 1, minTimeout: 300, maxTimeout: 500,
        shouldRetry: ({ error }) => /timeout|timed out|closed|temporar|503/i.test(String(error?.message || ''))
      })
    }
    return conn.groupMetadata(chat)
  }, 5000)
  return Array.isArray(meta?.participants) ? meta.participants : (fresco ? [] : (known || []))
}
function mappingCache(conn) {
  if (!runtime.mapping.has(conn)) runtime.mapping.set(conn, new LRUCache({ max: 5000, ttl: 60000 }))
  return runtime.mapping.get(conn)
}
function cacheVinculo(cache, ids) {
  const pn=ids.find(j=>j.endsWith('@s.whatsapp.net'))
  const lid=ids.find(j=>j.endsWith('@lid'))
  if(pn&&lid){cache.set(pn,lid);cache.set(lid,pn)}
}
async function buscarAlias(conn, id, cache) {
  const lid=id.endsWith('@lid')
  const dominio=lid?'s.whatsapp.net':'lid'
  const map=conn.signalRepository?.lidMapping
  const method=lid?'getPNForLID':'getLIDForPN'
  let alt=cache.get(id)
  if(!alt&&typeof map?.[method]==='function'){
    alt=normalizarId(await limitado(()=>map[method](id),1500),dominio)
    if(alt?.endsWith('@'+dominio))cacheVinculo(cache,[id,alt])
  }
  return alt?.endsWith('@'+dominio)?alt:''
}
async function identidad(conn, miembros, refs) {
  let ids = comprobar(refs)
  if (!ids.length) return { ids: [], jid: null, miembro: null }
  let p = participante(miembros, ids)
  const cache = mappingCache(conn)
  const metadataIds = comprobar(idsParticipante(p))
  ids = comprobar(idsUnicos(ids, metadataIds))
  // El mapeo de un miembro es una evidencia más fuerte que el cache.
  if(metadataIds.length===2)cacheVinculo(cache,metadataIds)
  else {
    // Aun si llegaron dos alias en un mensaje, contrastarlos si Baileys
    // dispone de un mapeo. Nunca crear una relación por similitud de números.
    for(const id of [...ids]){
      const alt=await buscarAlias(conn,id,cache)
      if(alt){
        ids=comprobar(idsUnicos(ids,alt))
        if(ids.length===2)break
      }
    }
  }
  p = participante(miembros, ids) || p
  const verified= comprobar(idsParticipante(p))
  ids = comprobar(idsUnicos(ids, verified))
  if(verified.length===2)cacheVinculo(cache,verified)
  return { ids, jid: jidParticipante(p) || ids[0], miembro: p }
}
// ============================================================
// 🔗 SOCIAL SYNC — ALIASES COMPARTIDOS DE SOLO LECTURA
// Cada plugin conserva su JSON y sólo escribe sus propios datos.
// Jamás se vinculan dos dominios por coincidencia de dígitos.
// ============================================================
// Cada transacción lee los ficheros sociales una sola vez, sin E/S síncrona.
// Los perfiles se vuelven a verificar antes de publicar un informe o una imagen.
const socialIndexes = new WeakMap()
const perfilSnapshots = new WeakMap()
const registroIndexes = new WeakMap()

async function leerSocial(file, failClosed = false) {
  try {
    return { data: validarDB(await fs.promises.readFile(file,'utf8'),file), valido:true }
  } catch(e) {
    if(e.code === 'ENOENT') return {data:{},valido:true}
    log('lectura social '+path.basename(file),e)
    return {data:{},valido:!failClosed}
  }
}
function construirGrafo(fuentes) {
  const graph = new Map()
  for(const [data,field] of fuentes) {
    for(const [key,row] of Object.entries(data)) {
      if(!normalizarId(key)||!Array.isArray(row[field]))continue
      const ids=idsUnicos(key,row[field])
      for(const id of ids) {
        if(!graph.has(id))graph.set(id,new Set())
        for(const alias of ids)graph.get(id).add(alias)
      }
    }
  }
  return graph
}
function expandir(graph, refs) {
  const all = new Set(idsUnicos(refs))
  for (const id of all) {
    for(const alias of graph.get(id)||[]) all.add(alias)
    comprobar([...all])
  }
  return comprobar([...all])
}
function crearSnapshotPerfil(data, valido) {
  const aliasRows=new Map()
  for(const [key,row] of Object.entries(data)) {
    for(const id of idsUnicos(key,Array.isArray(row.privacyAliases)?row.privacyAliases:[])) {
      if(!aliasRows.has(id))aliasRows.set(id,new Set())
      aliasRows.get(id).add(key)
    }
  }
  return {data,valido,aliasRows,graph:construirGrafo([[data,'privacyAliases']])}
}
async function perfilFresco() {
  const {data,valido}=await leerSocial(PERFIL_FILE,true)
  return crearSnapshotPerfil(data,valido)
}
async function prepararContextoSocial(db) {
  const [hermanos,perfil] = await Promise.all([
    leerSocial(path.join('./database','hermanos.json')),
    perfilFresco()
  ])
  perfilSnapshots.set(db,perfil)
  socialIndexes.set(db,construirGrafo([
    [hermanos.data,'aliases'],[db,'aliases'],[perfil.data,'privacyAliases']
  ]))
}
function socialRefs(db, refs) {
  return expandir(socialIndexes.get(db)||new Map(),refs)
}

function indexRegistros(db) {
  if(registroIndexes.has(db))return registroIndexes.get(db)
  const aliases=new Map(),porClave=new Map()
  for(const [key,row] of Object.entries(db)) {
    const all=idsUnicos(key,Array.isArray(row.aliases)?row.aliases:[])
    porClave.set(key,all)
    for(const id of all){
      if(!aliases.has(id))aliases.set(id,new Set())
      aliases.get(id).add(key)
    }
  }
  const index={aliases,porClave}
  registroIndexes.set(db,index)
  return index
}
async function identidadSocial(conn, miembros, db, refs) {
  const initial = await identidad(conn, miembros, refs)
  const expanded = socialRefs(db, initial.ids)
  if (expanded.length !== initial.ids.length) return identidad(conn,miembros,expanded)
  return initial
}

function clavesRegistro(db, refs) {
  const ids = new Set(comprobar(socialRefs(db,refs)))
  if(!ids.size)return {key:null,ids:[]}
  const index=indexRegistros(db),found=new Set()
  for(const id of ids){
    for(const key of index.aliases.get(id)||[]){
      found.add(key)
      for(const alias of index.porClave.get(key)||[])ids.add(alias)
      comprobar([...ids])
      if(found.size>1)throw new Error('Registros PN/LID duplicados; no se modificaron')
    }
  }
  return {key:[...found][0]||null,ids:[...ids]}
}
function registro(db, who, crear = false) {
  const result = clavesRegistro(db, who.ids)
  const key = result.key || (crear ? (result.ids.find(j => j.endsWith('@s.whatsapp.net')) || who.jid) : null)
  if (key && crear && !own(db, key)) {
    db[key] = nuevoUsuario()
    registroIndexes.delete(db)
  }
  return { key, ids: result.ids, row: key ? db[key] : null }
}
function recordar(db,row, refs) {
  if (!row) return
  const next = comprobar(idsUnicos(row.aliases || [], refs))
  if(JSON.stringify(row.aliases)!==JSON.stringify(next)){
    row.aliases=next
    registroIndexes.delete(db)
  }
}
function propietarios() {
  return idsUnicos((Array.isArray(global.owner) ? global.owner : [global.owner]).map(o => {
    const v = String(Array.isArray(o) ? o[0] : o || '').trim()
    const label = Array.isArray(o) ? String(o[1]||'') : ''
    const dominio = /lid$/i.test(label) ? 'lid' : 's.whatsapp.net'
    return normalizarId(/^\+?[\d\s()-]+$/.test(v) ? v.replace(/\D/g, '') : v, dominio)
  }))
}

const nuevoUsuario = () => ({
  pareja: null, estado: 'soltero', propuesta: null, propuestaFecha: null,
  propuestaGrupo: null, propuestaId: null, propuestaMensajeId: null, propuestaMatrimonio: null, propuestaMatrimonioFecha: null,
  propuestaMatrimonioGrupo: null, propuestaMatrimonioId: null, propuestaMatrimonioMensajeId: null, relacionFecha: null, matrimonioFecha: null,
  grupoRelacion: null, avisoCasarseEnviado: false, avisoCasarseEnviadoEn: null,
  avisosCasarseDia: null, avisosCasarseTurnos: [], amor: 0,
  interaccionesPersonales: 0, interaccionesPareja: 0, accionesRomanticas: {},
  rachaPareja: 0, mejorRachaPareja: 0, ultimaActividadDia: null,
  ultimoRomantico: 0, logrosPareja: [], historialPareja: [],
  aniversarioAvisado: null
})
function limpiarPropuestas(row) {
  limpiarNoviazgo(row);limpiarMatrimonio(row)
}
function limpiarNoviazgo(row) {
  Object.assign(row, { propuesta: null, propuestaFecha: null, propuestaGrupo: null, propuestaId:null, propuestaMensajeId:null })
}
function limpiarMatrimonio(row) {
  Object.assign(row, { propuestaMatrimonio: null, propuestaMatrimonioFecha: null, propuestaMatrimonioGrupo: null, propuestaMatrimonioId:null, propuestaMatrimonioMensajeId:null })
}
function reset(row) {
  // No perder aliases ni campos ajenos a este plugin.
  Object.assign(row, nuevoUsuario())
}
function casado(row) { return row?.estado === 'casados' || timestamp(row?.matrimonioFecha) !== null }
function relacion(db, key) {
  const a = db[key]
  if (!a?.pareja) return null
  const b = clavesRegistro(db, [a.pareja])
  if (!b.key || b.key === key) throw new Error('Relación no recíproca o incompleta')
  const back = clavesRegistro(db, [db[b.key]?.pareja])
  if (back.key !== key || a.estado === 'soltero' || db[b.key].estado === 'soltero') {
    throw new Error('Relación no recíproca o incompleta')
  }
  return { a: key, b: b.key, u: a, v: db[b.key], casados: casado(a) || casado(db[b.key]) }
}
function recordatoriosReset(row) {
  row.avisoCasarseEnviado = false
  row.avisoCasarseEnviadoEn = null
  row.avisosCasarseDia = null
  row.avisosCasarseTurnos = []
  row.aniversarioAvisado = null
}
function evento(r, tipo, now = Date.now()) {
  const prev = Array.isArray(r.u.historialPareja) ? r.u.historialPareja : []
  const otro = Array.isArray(r.v.historialPareja) ? r.v.historialPareja : []
  const rows = [...prev, ...otro].filter(e => object(e) && typeof e.tipo === 'string' && timestamp(e.fecha))
  const unique = new Map(rows.map(e => [e.tipo + '|' + e.fecha, { tipo: e.tipo, fecha: e.fecha }]))
  unique.set(tipo + '|' + now, { tipo, fecha: now })
  const history = [...unique.values()].sort((a,b) => a.fecha-b.fecha).slice(-CONFIG.maxHistorial)
  r.u.historialPareja = history
  r.v.historialPareja = history.map(e => ({ ...e }))
}
const RANGOS = [
  [0, '💌 Recién enamorados'], [100, '💕 Corazones unidos'],
  [250, '❤️ Amor verdadero'], [500, '💎 Amor inquebrantable'],
  [1000, '🔥 Almas gemelas'], [2500, '👑 Pareja legendaria'],
  [5000, '♾️ Amor eterno'], [10000, '🌌 Unión trascendental']
]
function rango(puntos) {
  const i = RANGOS.findLastIndex(([n]) => puntos >= n)
  const actual = RANGOS[Math.max(0,i)], siguiente = RANGOS[i+1] || null
  return { titulo: actual[1], siguiente, progreso: siguiente ? Math.max(0,Math.min(1,(puntos-actual[0])/(siguiente[0]-actual[0]))) : 1 }
}
const reloj = new Intl.DateTimeFormat('en-CA', {
  timeZone: CONFIG.zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
})
function calendario(ms = Date.now()) {
  const f = Object.fromEntries(reloj.formatToParts(new Date(ms)).map(x => [x.type,x.value]))
  return { dia: f.year+'-'+f.month+'-'+f.day, hora: Number(f.hour), minuto: Number(f.minute), y:Number(f.year), m:Number(f.month), d:Number(f.day) }
}
function fechaTexto(value) {
  const t = timestamp(value)
  return t ? calendario(t).dia.split('-').reverse().join('/') : 'No registrada'
}
function tiempo(ms) {
  if (!Number.isFinite(ms)) return 'No registrado'
  ms = Math.max(0, ms)
  return Math.floor(ms/DIA) + 'd, ' + Math.floor(ms/3600000)%24 + 'h y ' + Math.floor(ms/60000)%60 + 'min'
}
function diasDesde(v) {
  const t = timestamp(v)
  return t ? Math.max(0, Math.floor(dayjs().diff(dayjs(t), 'millisecond')/DIA)) : null
}
function diferenciaDias(a,b) {
  const x = Date.parse(a+'T00:00:00Z'), y = Date.parse(b+'T00:00:00Z')
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y-x)/DIA) : null
}
function puntos(r) { return Math.max(integer(r.u.amor), integer(r.v.amor)) }
function datosRelacion(r) {
  for(const row of [r.u,r.v])for(const campo of ['amor','interaccionesPareja','interaccionesPersonales','rachaPareja','mejorRachaPareja']){
    const valor=row[campo]
    if(valor!==undefined&&valor!==null&&(
      (typeof valor!=='number'&&typeof valor!=='string')||String(valor).trim()===''||
      !Number.isSafeInteger(Number(valor))||Number(valor)<0
    ))throw new Error('Contador de pareja inválido: '+campo)
  }
  const amor = puntos(r), nivel = rango(amor)
  const fecha = timestamp(r.u.relacionFecha) || timestamp(r.v.relacionFecha)
  const act = Math.max(integer(r.u.interaccionesPareja), integer(r.v.interaccionesPareja))
  const last = [r.u.ultimaActividadDia,r.v.ultimaActividadDia].filter(v => typeof v === 'string').sort().at(-1)
  const hoy = calendario().dia
  const dias = last ? diferenciaDias(last, hoy) : null
  const racha = dias !== null && dias >= 0 && dias <= 1 ? Math.max(0,...[r.u,r.v].filter(u=>u.ultimaActividadDia===last).map(u=>integer(u.rachaPareja))) : 0
  return { amor, nivel, fecha, act, racha, mejor: Math.max(integer(r.u.mejorRachaPareja),integer(r.v.mejorRachaPareja),integer(r.u.rachaPareja),integer(r.v.rachaPareja)),
    personalA: integer(r.u.interaccionesPersonales), personalB: integer(r.v.interaccionesPersonales),
    logros: [...new Set([...(Array.isArray(r.u.logrosPareja) ? r.u.logrosPareja : []),...(Array.isArray(r.v.logrosPareja) ? r.v.logrosPareja : [])])].filter(x=>typeof x==='string'),
    dias: diasDesde(fecha), historial: Array.isArray(r.u.historialPareja) ? r.u.historialPareja : [] }
}
function sumarAccion(r, command, delta, now) {
  const old = datosRelacion(r)
  const amor = add(old.amor, delta)
  const dia = calendario(now).dia
  const ultima = [r.u.ultimaActividadDia, r.v.ultimaActividadDia].filter(x => typeof x === 'string').sort().at(-1)
  const diff = ultima ? diferenciaDias(ultima, dia) : null
  const prev = Math.max(0,...[r.u,r.v].filter(u=>u.ultimaActividadDia===ultima).map(u=>integer(u.rachaPareja)))
  const racha = diff === 0 ? Math.max(1, prev) : diff === 1 ? add(prev,1) : 1
  r.u.interaccionesPersonales = add(r.u.interaccionesPersonales,1)
  const counters = object(r.u.accionesRomanticas) ? r.u.accionesRomanticas : {}
  const anterior=counters[command]
  if(anterior!==undefined&&anterior!==null&&(
    (typeof anterior!=='number'&&typeof anterior!=='string')||String(anterior).trim()===''||
    !Number.isSafeInteger(Number(anterior))||Number(anterior)<0
  ))throw new Error('Contador de acción inválido: '+command)
  r.u.accionesRomanticas = { ...counters, [command]: add(anterior,1) }
  r.u.ultimoRomantico = now
  const total = add(old.act,1)
  const logros = new Set(old.logros)
  const nuevos = []
  const desbloquear = (cond, nombre) => {
    if (cond && !logros.has(nombre)) { logros.add(nombre); nuevos.push(nombre) }
  }
  desbloquear(total >= 1, '💌 Primer detalle')
  desbloquear(total >= 25, '🎁 25 detalles compartidos')
  desbloquear(total >= 100, '💗 100 interacciones')
  desbloquear(racha >= 7, '🔥 Una semana activa')
  desbloquear(racha >= 30, '🌹 Un mes de constancia')
  desbloquear(amor >= 1000, '💎 Mil puntos de amor')
  desbloquear(amor >= 5000, '♾️ Amor eterno')
  for (const row of [r.u,r.v]) Object.assign(row, {
    amor, interaccionesPareja: total, rachaPareja: racha,
    mejorRachaPareja: Math.max(old.mejor,racha), ultimaActividadDia: dia, logrosPareja: [...logros]
  })
  const nuevo = rango(amor)
  if (nuevo.titulo !== old.nivel.titulo) evento(r,'Rango: '+nuevo.titulo,now)
  if (nuevos.length) for (const v of nuevos) evento(r, 'Logro: '+v, now)
  return { ...datosRelacion(r), nuevos, ascenso: nuevo.titulo !== old.nivel.titulo }
}
const ACCIONES = {
  pareja: { emoji: '💌' },
  amor: { emoji: '❤️', puntos: 10 },
  besar: { emoji: '😘', puntos: 5 },
  abrazar: { emoji: '🫂', puntos: 3 },
  flores: { emoji: '💐', puntos: 15 },
  regalo: { emoji: '🎁', puntos: 20 },
  cita: { emoji: '🌹', puntos: 25 }
}

// ============================================================
// 💕 120 ESCENAS ROMÁNTICAS
// ============================================================

const ESCENAS = {

  // ❤️ DECLARACIONES DE AMOR

  amor: [
    ['💌 De corazón a corazón', '{a} le dijo a {b}: «Entre tantas personas, qué lindo haber coincidido con vos».'],
    ['🧉 Mate y confesiones', 'Entre mate y mate, {a} le confesó a {b} que sus días son más lindos desde que se conocieron.'],
    ['🌙 Antes de dormir', '{a} le mandó a {b} un mensaje: «Que descanses. Ojalá mañana tengamos otra razón para sonreír».'],
    ['📻 La canción de los dos', '{a} le dedicó una canción a {b}: «Cada vez que la escucho, me acuerdo de vos».'],
    ['💗 Sin palabras difíciles', '{a} miró a {b} y dijo: «No sé escribir poemas, pero me encanta estar contigo».'],
    ['☀️ Buenos días, corazón', '{a} quiso alegrarle la mañana a {b} con un simple «Qué suerte tenerte en mi vida».'],
    ['📖 Una página nueva', '{a} le contó a {b} que su momento favorito del día es cuando pueden hablar de cualquier cosa.'],
    ['✨ Una pequeña certeza', '{a} le recordó a {b}: «No hace falta que todo salga perfecto para que un día contigo sea lindo».'],
    ['🌷 Lo que importa', '{a} le dijo a {b}: «Me gusta que podamos ser nosotros mismos».'],
    ['💞 Confesión espontánea', '{a} interrumpió la conversación para decirle a {b}: «Che, te quiero mucho. Eso nomás».'],
    ['🎧 Compartiendo auriculares', '{a} compartió su canción favorita con {b} y le dijo: «Ahora también me recuerda a vos».'],
    ['📝 Una nota escondida', '{a} dejó una notita para {b}: «Gracias por todas esas risas que no tenía planeadas».'],
    ['🌦️ En los días grises', '{a} le recordó a {b}: «Si hoy fue un día difícil, acá tenés compañía».'],
    ['🥹 Una sonrisa', '{a} le confesó a {b} que le encanta cuando se ríen hasta olvidarse del tiempo.'],
    ['💬 Un mensaje sencillo', '{a} escribió para {b}: «De todas las conversaciones de hoy, la nuestra fue mi favorita».'],
    ['🌌 Un deseo', '{a} miró las estrellas y le dijo a {b}: «Ojalá nos queden muchas noches así».'],
    ['🎬 Mi escena favorita', '{a} le contó a {b} que los momentos más simples juntos parecen escenas de su película favorita.'],
    ['☕ Café y cariño', '{a} le dijo a {b}: «Te guardé el último pedacito de torta. Eso sí que es amor».'],
    ['🪁 Libertad y cariño', '{a} le dijo a {b}: «Me encanta acompañarte mientras perseguís tus propios sueños».'],
    ['💖 Sin fecha especial', '{a} quiso recordarle a {b} cuánto cariño le tiene, sin esperar ninguna ocasión especial.']
  ],

  // 😘 BESOS

  besar: [
    ['😘 Un besito inesperado', '{a} le pidió un beso a {b} y, entre sonrisas, compartieron un momento lleno de ternura.'],
    ['🌷 Un beso en la frente', '{a} le regaló a {b} un suave beso en la frente, de esos que transmiten tranquilidad.'],
    ['💋 Entre risas', '{a} y {b} se miraron, se rieron por una tontería y compartieron un besito.'],
    ['🌧️ Bajo la lluvia', 'En medio de una llovizna, {a} y {b} se refugiaron bajo el paraguas y compartieron un beso.'],
    ['🌙 Hasta mañana', 'Antes de despedirse, {a} le dio a {b} un beso de buenas noches.'],
    ['🫶 Un gesto pequeño', '{a} besó la mano de {b} y le dedicó una sonrisa enorme.'],
    ['☀️ Un buen despertar', '{a} le deseó un hermoso día a {b} con un tierno beso en la mejilla.'],
    ['🎬 De película', '{a} y {b} compartieron un beso al terminar su película favorita. Los créditos podían esperar.'],
    ['🧉 Pausa para un beso', 'Entre charla y mate, {a} le regaló un besito a {b}.'],
    ['🌅 Un atardecer especial', 'Mientras el sol desaparecía, {a} y {b} compartieron un beso y contemplaron el paisaje.'],
    ['🥹 Un beso tímido', '{a} le preguntó a {b} si podía darle un beso. La escena terminó entre sonrisas.'],
    ['💗 Un beso de alegría', '{a} celebró una buena noticia de {b} con un beso en la mejilla.'],
    ['📸 Una foto para recordar', '{a} y {b} posaron para una foto divertida y compartieron un besito.'],
    ['🎶 Al ritmo de la música', '{a} y {b} terminaron su baile improvisado con un dulce beso.'],
    ['🤍 Un beso tranquilo', '{a} y {b} compartieron un beso sin apuro, disfrutando de la compañía.'],
    ['🍿 El mejor final', '{a} le ofreció pochoclos a {b}; acabaron compartiendo también un beso.'],
    ['🌻 Un paseo bonito', 'Durante un paseo, {a} y {b} se sentaron en un banco y compartieron un beso.'],
    ['💌 Un beso y una promesa', '{a} le dio un beso a {b} y prometió elegir la próxima película con más cuidado.'],
    ['✨ Un segundo de magia', '{a} y {b} compartieron un beso, y por un instante todo pareció quedarse quieto.'],
    ['😄 Besito con risa', '{a} y {b} intentaron ponerse románticos, pero se tentaron de risa antes de darse un beso.']
  ],

  // 🫂 ABRAZOS

  abrazar: [
    ['🫂 Un abrazo que lo dice todo', '{a} abrió los brazos para {b} y compartieron un abrazo de esos que reconfortan.'],
    ['🤍 Un ratito de calma', '{a} acompañó a {b} con un abrazo tranquilo, sin necesidad de decir nada.'],
    ['🧸 Abrazo de oso', '{a} y {b} se dieron un abrazo enorme. ¡Nivel peluche gigante!'],
    ['🌧️ Refugio en un día gris', '{a} le ofreció a {b} un abrazo para hacer más llevadero el día.'],
    ['☀️ Qué lindo verte', 'Al encontrarse, {a} y {b} se saludaron con un abrazo lleno de alegría.'],
    ['🧣 Abriguito compartido', '{a} y {b} se abrazaron para combatir el frío mientras esperaban el ómnibus.'],
    ['🌙 Un abrazo antes de dormir', '{a} le regaló a {b} un abrazo de buenas noches.'],
    ['🥳 ¡Lo lograste!', '{a} celebró el logro de {b} con un gran abrazo.'],
    ['🎵 Bailando despacito', '{a} y {b} terminaron un baile improvisado con un abrazo.'],
    ['🍵 Un momento de paz', '{a} preparó algo calentito para {b} y compartieron un abrazo.'],
    ['💞 Abrazo de bienvenida', '{a} recibió a {b} con los brazos abiertos y una sonrisa.'],
    ['🌻 Sin apuros', '{a} y {b} hicieron una pausa en su paseo para darse un abrazo.'],
    ['😂 Abrazo con cosquillas', '{a} y {b} acabaron riéndose en medio de un abrazo.'],
    ['💬 No hace falta hablar', '{a} le ofreció compañía a {b} y compartieron un abrazo en silencio.'],
    ['🪟 Mirando llover', '{a} y {b} se abrazaron junto a la ventana mientras escuchaban la lluvia.'],
    ['🍂 El calorcito del otoño', '{a} y {b} compartieron un abrazo después de una caminata entre hojas secas.'],
    ['🎬 Pausa romántica', '{a} y {b} pausaron la serie para compartir un abrazo. Después volvieron a discutir qué capítulo tocaba.'],
    ['🧉 Un mimo entre mates', '{a} y {b} dejaron el mate sobre la mesa y se dieron un abrazo.'],
    ['💗 Abrazo de agradecimiento', '{a} le agradeció a {b} por la compañía con un abrazo cariñoso.'],
    ['✨ Un lugarcito seguro', '{a} y {b} compartieron un abrazo largo y disfrutaron de ese ratito juntos.']
  ],

  // 💐 FLORES

  flores: [
    ['🌷 Flores porque sí', '{a} le regaló tulipanes a {b} con una nota: «No hacía falta una fecha especial».'],
    ['🌻 Un poquito de sol', '{a} sorprendió a {b} con girasoles para alegrarle el día.'],
    ['🌹 Una rosa y una sonrisa', '{a} le entregó a {b} una rosa con una dedicatoria escrita a mano.'],
    ['💐 Colores para tu día', '{a} eligió un ramo multicolor para {b}: cada flor llevaba un buen deseo.'],
    ['🌼 Un detalle de primavera', '{a} le llevó margaritas a {b} y una sonrisa de regalo.'],
    ['🪻 Un aroma especial', '{a} le regaló lavanda a {b} para que disfrute de un momento de calma.'],
    ['🌸 Un ramo delicado', '{a} escogió flores rosadas para {b} y las envolvió con una cinta bonita.'],
    ['🪴 Algo para cuidar', '{a} le regaló a {b} una plantita con flores para ver cómo crece con el tiempo.'],
    ['🌺 Un día más alegre', '{a} eligió flores tropicales para llenar de color el rincón favorito de {b}.'],
    ['💌 Un mensaje entre pétalos', '{a} escondió una notita cariñosa entre las flores que le regaló a {b}.'],
    ['🎨 Un ramo a su gusto', '{a} preparó un ramo con los colores favoritos de {b}.'],
    ['🌿 Flores silvestres', '{a} le regaló a {b} un pequeño ramo de flores de una florería del barrio.'],
    ['🌙 Flores de buenas noches', '{a} sorprendió a {b} con unas flores y un deseo de dulces sueños.'],
    ['🌷 Una sorpresa en la puerta', '{a} dejó un ramo para {b} con una tarjeta: «Espero que hoy sonrías mucho».'],
    ['🌹 El clásico nunca falla', '{a} le regaló rosas a {b}. La tarjeta decía: «Pensé en vos».'],
    ['💐 Ramo improvisado', '{a} armó un ramo con flores de papel para {b}. Hasta el moño quedó hecho a mano.'],
    ['🌼 Pequeños detalles', '{a} le regaló una sola margarita a {b}: pequeña, sencilla y llena de cariño.'],
    ['🌻 Sol en un florero', '{a} llevó un ramo amarillo para iluminar el día de {b}.'],
    ['🌸 Un jardín en miniatura', '{a} preparó una macetita con flores para {b} y una etiqueta con una carita feliz.'],
    ['🧉 Flores y merienda', '{a} sorprendió a {b} con flores y una invitación a compartir la merienda.']
  ],

  // 🎁 REGALOS

  regalo: [
    ['🎁 Una pequeña sorpresa', '{a} le dio un regalo a {b}: «Lo vi y enseguida pensé en vos».'],
    ['🍫 Un regalo dulce', '{a} le regaló a {b} una caja de chocolates. Dejó una nota: «Compartir es opcional».'],
    ['🧸 Compañía de peluche', '{a} eligió un peluche suave para {b}, ideal para las noches de frío.'],
    ['📚 Una historia para vos', '{a} le regaló a {b} un libro con un señalador hecho a mano.'],
    ['🎧 Una lista especial', '{a} preparó para {b} una playlist con canciones que le recuerdan sus momentos juntos.'],
    ['🖼️ Un recuerdo enmarcado', '{a} le regaló a {b} un dibujo de un paseo imaginario que podrían compartir.'],
    ['🧉 Un mate nuevo', '{a} le regaló a {b} un mate con una tarjeta: «Para nuestras próximas charlas».'],
    ['🧣 Abrigo con cariño', '{a} eligió una bufanda para {b}, pensando en los días de invierno.'],
    ['🍪 Hecho con paciencia', '{a} preparó galletitas para {b}. Algunas salieron torcidas, pero todas tenían cariño.'],
    ['✉️ Cartas para después', '{a} le regaló a {b} un sobre con pequeñas notas para abrir cuando necesite sonreír.'],
    ['🎨 Un regalo artesanal', '{a} hizo una pulserita para {b} con sus colores favoritos.'],
    ['☕ La taza favorita', '{a} le regaló a {b} una taza para acompañar las mañanas de café.'],
    ['🧩 Una tarde juntos', '{a} le regaló a {b} un rompecabezas y propuso armarlo en compañía.'],
    ['🎬 Vale por una película', '{a} le entregó a {b} un vale hecho a mano para una noche de cine y pochoclos.'],
    ['🪴 Una nueva plantita', '{a} eligió una suculenta para {b}: «Tiene pocas exigencias, menos que nosotros eligiendo qué comer».'],
    ['🌟 Una lucecita', '{a} le regaló a {b} una pequeña lámpara con forma de estrella.'],
    ['📝 Un frasco de sonrisas', '{a} llenó un frasco de mensajes bonitos para {b}.'],
    ['🎮 Un detalle gamer', '{a} le regaló a {b} un llavero de mando y propuso una partida amistosa.'],
    ['🥐 Desayuno sorpresa', '{a} preparó una bandeja de desayuno para {b}, con algo rico y una notita.'],
    ['💝 El regalo más sencillo', '{a} le ofreció a {b} una tarde sin planes, con tiempo para conversar y disfrutar.']
  ],

  // 🌹 CITAS

  cita: [
    ['🌙 Cena bajo las estrellas', '{a} invitó a {b} a una cena con velas, música tranquila y un postre para compartir.'],
    ['🧉 Mate en la rambla', '{a} propuso a {b} una tarde de mate, caminata y charla mirando el río.'],
    ['🍿 Noche de películas', '{a} invitó a {b} a elegir una película, preparar pochoclos y debatir qué ver durante media hora.'],
    ['🌳 Picnic en el parque', '{a} preparó una canasta con frutas y sándwiches para disfrutar una tarde con {b}.'],
    ['☕ Café para dos', '{a} invitó a {b} a un café tranquilo, de esos donde se pierde la noción del tiempo.'],
    ['🎳 Una cita con risas', '{a} propuso jugar a los bolos con {b}. El premio: elegir dónde merendar.'],
    ['🌅 Atardecer frente al agua', '{a} invitó a {b} a mirar el atardecer con una manta y algo rico para tomar.'],
    ['🎨 Una tarde creativa', '{a} y {b} tenían una cita para pintar cuadros. La idea era divertirse, no ganar un concurso.'],
    ['🎶 Música en vivo', '{a} invitó a {b} a escuchar música en una plaza y pasear después.'],
    ['🍕 Pizza casera', '{a} propuso cocinar pizza con {b}. La discusión sobre los ingredientes quedó abierta.'],
    ['🌌 Contando estrellas', '{a} invitó a {b} a mirar el cielo y buscar constelaciones inventadas.'],
    ['📚 Entre libros', '{a} propuso recorrer una librería con {b} y elegir un libro para recomendarse.'],
    ['🚲 Paseo en bicicleta', '{a} invitó a {b} a pedalear tranquilamente y hacer una parada para merendar.'],
    ['🍦 Helado para dos', '{a} invitó a {b} a probar sabores de helado. Elegir uno solo iba a ser difícil.'],
    ['🎲 Juegos de mesa', '{a} organizó una tarde de juegos con {b}. Perder no era excusa para robar fichas.'],
    ['🌧️ Plan de lluvia', '{a} propuso a {b} quedarse bajo techo, preparar chocolate caliente y escuchar música.'],
    ['🍰 Merienda de domingo', '{a} invitó a {b} a una cafetería a probar torta y ponerse al día.'],
    ['🛍️ Feria del barrio', '{a} propuso pasear con {b} por una feria de artesanías y elegir pequeños recuerdos.'],
    ['🎤 Karaoke desafinado', '{a} invitó a {b} a cantar sus canciones favoritas sin preocuparse por las notas.'],
    ['🗺️ Una aventura pequeña', '{a} invitó a {b} a recorrer una calle nueva y descubrir un lugar bonito para volver algún día.']
  ]
}

// ============================================================
// 💌 HISTORIAS DE NOVIAZGO Y MATRIMONIO
// ============================================================

const HISTORIAS = {

  propuesta: [
    ['💌 Una pregunta especial', '{b}, {a} quiere saber si te animás a empezar una linda historia juntos. 🥹\n\n¿Querés ser su pareja?'],
    ['💘 Cupido hizo de las suyas', '{a} juntó valor para preguntarle a {b} si le gustaría compartir una historia de amor.'],
    ['🧉 ¿Compartimos algo más que mates?', '{a} le pregunta a {b}: «¿Y si además de compartir risas, compartimos un noviazgo?»'],
    ['🌷 Un comienzo bonito', '{b}, {a} tiene una pregunta sencilla: «¿Te gustaría que fuéramos pareja?»'],
    ['🎬 Primera escena', '{a} y {b} podrían tener una historia digna de una comedia romántica. Pero primero hace falta una respuesta: ¿querés empezar?'],
    ['💗 Sin discursos largos', '{a} tiene una pregunta para {b}: «¿Querés ser mi pareja?». A veces lo sencillo es lo más lindo.'],
    ['🥹 Mariposas', '{a} se armó de valor y le preguntó a {b}: «¿Me das una oportunidad?»'],
    ['💐 Una carta para vos', '{a} le escribió a {b} una carta con una sola pregunta al final: «¿Empezamos una historia juntos?»'],
    ['✨ El principio de algo', '{b}, {a} quiere proponerte un noviazgo lleno de pequeñas aventuras y buenos momentos.'],
    ['🍀 Una oportunidad', '{a} le pregunta a {b} si quiere darle una oportunidad a esta historia. La respuesta es tuya.']
  ],

  aceptar: [
    ['💞 ¡Ahora son novios!', '{a} ❤️ {b}\n\nQue este sea el comienzo de muchos momentos lindos juntos.'],
    ['🥹 ¡Se dijeron que sí!', '{a} y {b} se dieron una oportunidad. Que nunca falten las risas ni las conversaciones sinceras.'],
    ['🌷 Dos corazones, una historia', '{a} ❤️ {b}\n\nHoy comienza su noviazgo. ¡Que disfruten cada pequeño momento!'],
    ['🎉 ¡Tenemos parejita!', '{a} y {b} empezaron a escribir su historia. ¡Que alguien prepare los pochoclos para la comedia romántica!'],
    ['📖 Capítulo uno', '{a} y {b} comienzan una nueva historia. El resto de las páginas lo escribirán juntos.'],
    ['🧉 Ahora el mate es para dos', '{a} ❤️ {b}\n\n¡Oficialmente novios! Que nunca se olviden de preguntar quién ceba el próximo mate.'],
    ['💖 Qué lindo comienzo', '{a} y {b} se eligieron para compartir este nuevo capítulo. ¡Muchas felicidades!'],
    ['🎬 Final feliz... por ahora', '{a} y {b} ya son novios. Ahora viene la parte divertida: elegir qué película mirar sin discutir.']
  ],

  rechazar: [
    ['🤍 Una respuesta sincera', '{a} decidió no aceptar la propuesta de {b}.\n\nNo siempre sentimos lo mismo, y está bien.'],
    ['🌷 Cada quien a su ritmo', '{a} prefirió no comenzar un noviazgo con {b}. Gracias por respetar su respuesta.'],
    ['🍂 Caminos distintos', '{a} no aceptó la propuesta de {b}. Que los buenos momentos sigan por otros caminos.'],
    ['💌 Una puerta distinta', '{a} le dijo que no a la propuesta de {b}. Un no también merece respeto.'],
    ['🫶 Con cariño y respeto', '{a} decidió no ser pareja de {b}. No hace falta forzar una historia.'],
    ['☀️ Sin rencores', '{a} no aceptó la propuesta de {b}. Lo importante es poder elegir libremente.']
  ],

  casarse: [
    ['💍 La gran pregunta', '{a} se arrodilló frente a {b}, sacó un anillo imaginario y preguntó:\n\n«¿Querés seguir escribiendo esta historia conmigo?»'],
    ['💒 Un paso más', '{b}, {a} quiere dar el siguiente paso a tu lado. 💐\n\n¿Te casarías conmigo?'],
    ['🌌 Bajo las estrellas', '{a} preparó una noche especial para preguntarle a {b}: «¿Nos casamos?»'],
    ['🧉 ¿Y si nos casamos?', 'En medio de una charla, {a} sorprendió a {b} con una pregunta que no estaba en los planes: «¿Querés casarte conmigo?»'],
    ['🎬 Una escena inolvidable', '{a} preparó flores, música y un anillo para {b}. Ahora solo falta escuchar la respuesta.'],
    ['💌 La carta más especial', '{a} le entregó a {b} una carta que terminaba con: «¿Querés comenzar una nueva etapa conmigo?»'],
    ['🥹 Con un poquito de nervios', '{a} respiró hondo y le preguntó a {b}: «¿Me acompañás en este nuevo capítulo?» 💍'],
    ['🌅 Una promesa al atardecer', '{a} quiso convertir un atardecer compartido con {b} en el comienzo de algo nuevo.\n\n¿Querés casarte conmigo?']
  ],

  si: [
    ['💒 ¡Que vivan los recién casados!', '{a} 💍 {b}\n\nQue nunca les falten amor, risas y ganas de compartir.'],
    ['💐 ¡Tenemos boda!', '{a} y {b} se dieron el sí. ¡Que llueva confeti y que nadie se olvide de la torta!'],
    ['🥂 Brindis por los dos', '{a} 💍 {b}\n\nHoy comienza un nuevo capítulo. ¡Por muchas aventuras compartidas!'],
    ['🎊 ¡Oficialmente casados!', '{a} y {b} celebran su matrimonio con flores, música y un abrazo enorme.'],
    ['💍 Dos anillos, una historia', '{a} y {b} se eligieron para esta nueva etapa. Que siempre encuentren motivos para sonreír.'],
    ['🎂 ¿Quién trajo la torta?', '{a} 💍 {b}\n\n¡Ya se casaron! Cupido tiene listo el confeti, pero alguien tiene que cortar la torta.'],
    ['🌷 Una página inolvidable', '{a} y {b} se dieron el sí. Que cada nueva página les traiga cariño y buenos recuerdos.'],
    ['🧉 Casados y con mate', '{a} 💍 {b}\n\n¡Felicidades! Que tengan mucha paciencia, alegría y un termo que nunca se quede sin agua.']
  ],

  no: [
    ['🤍 Todo a su tiempo', '{a} decidió no aceptar la propuesta de matrimonio de {b}.\n\n💞 Siguen siendo novios.'],
    ['🌷 Sin apuros', '{a} prefirió no casarse con {b} por ahora. El noviazgo continúa.'],
    ['💌 Una respuesta que merece respeto', '{a} no aceptó la propuesta de matrimonio de {b}. Todavía son pareja.'],
    ['🫶 Cada decisión importa', '{a} decidió decir que no al matrimonio con {b}.\n\n💑 Su noviazgo sigue.'],
    ['⏳ Un poquito más de tiempo', '{a} no aceptó la propuesta de {b}. No hace falta apresurar esta etapa.\n\n💞 Siguen de novios.'],
    ['🌙 La historia continúa', '{a} no aceptó casarse con {b}.\n\n💑 El noviazgo no termina por esta respuesta.']
  ],

  terminar: [
    ['🥀 No todas las historias son para siempre', '{a} decidió terminar su noviazgo con {b}.\n\n🤍 Ambos vuelven a estar solteros.'],
    ['🍂 Un capítulo termina', '{a} puso fin a su relación con {b}. Que cada quien encuentre su propio camino.\n\n🤍 Ambos quedan solteros.'],
    ['🤍 Hora de seguir', 'El noviazgo de {a} y {b} llegó a su fin por decisión de {a}.\n\nQue los buenos recuerdos permanezcan.'],
    ['📖 Una página nueva', '{a} terminó la relación con {b}. Cada quien puede comenzar una historia diferente.\n\n🤍 Ambos quedan solteros.'],
    ['🌙 Una despedida', '{a} decidió cerrar esta etapa con {b}. Que la despedida sea con respeto.\n\n🤍 Ambos vuelven a estar solteros.'],
    ['🌱 Nuevos caminos', '{a} terminó su noviazgo con {b}.\n\n🤍 A partir de ahora, ambos quedan solteros.']
  ],

  divorciar: [
    ['🥀 Un capítulo que termina', '{a} decidió finalizar su matrimonio con {b}.\n\n💑 Todavía siguen como novios.'],
    ['💍 Los anillos descansan', '{a} puso fin al matrimonio con {b}.\n\n💞 Por ahora continúan de novios.'],
    ['📖 Una etapa diferente', '{a} decidió divorciarse de {b}. Su matrimonio terminó, pero su noviazgo continúa.'],
    ['🤍 Un nuevo capítulo', '{a} ya no quiere continuar el matrimonio con {b}.\n\n💑 Ambos siguen como novios.'],
    ['🌙 Una decisión importante', '{a} terminó el matrimonio con {b}.\n\n💞 El noviazgo todavía sigue.'],
    ['🍂 Un cambio de etapa', '{a} decidió dejar atrás su matrimonio con {b}.\n\n💑 Todavía son pareja.']
  ],

  // 🔔 PRIMER AVISO AL CUMPLIR 72 HORAS

  aviso: [
    ['💍 ¡Ya pueden casarse!', '{a} ❤️ {b}\n\n¡Ya pasaron {dias} días desde que empezó su noviazgo! Si quieren dar el siguiente paso, llegó el momento.'],
    ['💐 Cupido trae buenas noticias', '{a} y {b}, ya cumplieron los {dias} días de noviazgo. ¡Ahora pueden organizar su boda si les apetece!'],
    ['🧉 ¿Habrá boda?', '{a} ❤️ {b}\n\nYa pasaron {dias} días de novios. ¡Cupido tiene listo el confeti, si ustedes quieren!'],
    ['🌷 Una nueva posibilidad', '{a} y {b}, después de {dias} días de noviazgo ya pueden casarse. No hay apuro: disfruten su historia.'],
    ['🎊 Su historia sigue', '{a} ❤️ {b}\n\n¡Se cumplieron los {dias} días! ¿Seguimos de novios o preparamos una boda? Ustedes eligen.'],
    ['💌 Una invitación especial', '{a} y {b}, ya pueden dar el siguiente paso después de {dias} días de noviazgo. ¡Todo a su tiempo!']
  ]
}

// ============================================================
// ☀️🌙 RECORDATORIOS DIARIOS DE MATRIMONIO
// ============================================================

const RECORDATORIOS = {

  // ☀️ 12:00 — HORA URUGUAYA

  mediodia: [
    [
      '💍 ¡Tenemos una boda pendiente!',
      '{a} ❤️ {b}\n\nYa cumplieron los {dias} días de noviazgo. ¿Cuándo nos invitan a la boda? 🥹'
    ],
    [
      '💐 Noticias de Cupido',
      '{a} y {b}, ¡ya pueden casarse! Si les dan ganas, los anillos los esperan.'
    ],
    [
      '🧉 Mate y planes de boda',
      '{a} ❤️ {b}\n\nCupido puso la pava. ¿Charlamos sobre esa boda? Sin apuros, ustedes eligen.'
    ],
    [
      '🌷 Una tarde especial',
      '{a} y {b}, ya pasó el tiempo de espera. Si quieren, pueden empezar un nuevo capítulo.'
    ]
  ],

  // 🌙 20:00 — HORA URUGUAYA

  noche: [
    [
      '👀 ¡Cupido sigue esperando!',
      '{a} y {b}, los anillos están listos y los invitados quieren torta. 😂💍\n\n¿Habrá boda esta noche?'
    ],
    [
      '🌙 Buenas noches, parejita',
      '{a} ❤️ {b}\n\nSi tienen ganas de dar el siguiente paso, las estrellas y Cupido están de testigos.'
    ],
    [
      '🎂 ¿Quién trae la torta?',
      '{a} y {b}, Cupido ya tiene el confeti. Solo falta que ustedes quieran celebrar.'
    ],
    [
      '✨ Una noche de película',
      '{a} ❤️ {b}\n\nEl próximo capítulo podría tener boda... o más noviazgo. ¡Ustedes deciden!'
    ]
  ]
}

// ============================================================
// 💗 FRASES ROMÁNTICAS
// ============================================================

const FRASES_AMOR = [
  'Los pequeños detalles también cuentan.',
  'Que nunca les falten motivos para sonreír.',
  'Ojalá sigan eligiéndose todos los días.',
  'Qué lindo compartir un ratito así.',
  'Una página más de su historia. 📖',
  'Las mejores cosas a veces son las más simples.',
  'Un poco de cariño hace bien al día.',
  'Que sigan encontrando momentos para reírse juntos.',
  'El cariño se demuestra de muchas maneras.',
  'Que el respeto siempre vaya de la mano del amor.',
  'A veces basta con estar ahí.',
  'El amor también tiene sentido del humor. 🤭'
]

// ============================================================
// 😂 ALERTAS PARA NOVIOS
// ============================================================

const TITULOS_NOVIOS = [
  '👀 Cupido trae novedades',
  '🍿 ¡Se armó la novela!',
  '💘 Una flecha fuera de rumbo',
  '🧉 Pausa para el chisme',
  '😂 Cupido pide un minuto',
  '🎬 Escena eliminada',
  '🌷 Corazones ocupados',
  '📬 Mensaje de Cupido',
  '💌 Una pausa romántica',
  '🎭 Giro inesperado de guion'
]

// ============================================================
// 💍 ALERTAS PARA CASADOS
// ============================================================

const TITULOS_CASADOS = [
  '💍 ¡Ojo con el anillo!',
  '💒 Cupido se acordó de la boda',
  '🍿 Escena matrimonial',
  '🎬 La secuela tendrá que esperar',
  '💐 Se suspende el ramo',
  '🧉 Pausa en la luna de miel',
  '😂 Cupido llegó con el álbum de boda',
  '🌙 Un giro en la historia',
  '💍 Los anillos siguen puestos',
  '📬 Cupido trae una aclaración'
]

const FRASES_ALERTA = [
  'Cupido necesita un mate después de esto. 🧉',
  'El guion tomó un giro inesperado. 🎬',
  'Los pochoclos pueden esperar. 🍿',
  'Hasta la flecha se quedó confundida. 🏹',
  'Cupido se equivocó de dirección. 🤭',
  'La comedia romántica sigue mañana.',
  'Tranqui, no hace falta armar una novela.',
  'Cupido decidió cambiar de escena.',
  'El director pidió cortar la escena. 🎬',
  'La flecha vuelve al carcaj.',
  'Un recreíto para Cupido.',
  'La próxima escena será más tranquila.'
]

const FRASES_CASADOS = [
  'El álbum de la boda sigue en su lugar. 📸',
  'Cupido todavía está juntando el confeti.',
  'La luna de miel no necesita capítulos extras.',
  'La torta de boda no se comparte con el drama. 🎂',
  'Cupido va a guardar las flechas por hoy.',
  'El anillo hizo su aparición estelar.',
  'Se cancela la escena, no la boda.',
  'Cupido pidió volver al capítulo anterior.',
  'El ramo vuelve al florero. 💐',
  'El próximo brindis será sin sobresaltos.',
  'Que nadie se olvide del mate.',
  'El guion de la boda sigue igual.'
]

// ============================================================
// 🎲 MENSAJES ALEATORIOS SIN REPETICIÓN INMEDIATA
// ============================================================


// ============================================================
// 💌 RESPUESTAS, IDENTIDADES VISIBLES Y PRIVACIDAD
// ============================================================
function variar(lista, key) {
  if (!Array.isArray(lista) || !lista.length) return ''
  if (!CONFIG.frasesAleatorias || lista.length < 2) return lista[0]
  const old = runtime.phrases.get(key)
  let i = randomInt(lista.length)
  if (Number.isInteger(old) && old >= 0 && old < lista.length) {
    i = randomInt(lista.length-1)
    if (i >= old) i++
  }
  runtime.phrases.set(key,i)
  return lista[i]
}
function escena(lista, key, a, b) {
  const [titulo, cuerpo] = variar(lista,key)
  return { titulo, cuerpo: cuerpo.replace(/\{(a|b|dias)\}/g,(_,k)=>({a,b,dias:CONFIG.diasMatrimonio})[k]) }
}
const grupoValido = id => typeof id === 'string' && id.endsWith('@g.us')
const tagGlobal = jid => '@'+String(jid || '').split('@')[0].split(':')[0]
function jidVisible(db, key, miembros) {
  const r = clavesRegistro(db,[key])
  const p = participante(miembros,r.ids)
  return jidParticipante(p) || normalizarId(key)
}
function visibleMentions(text, ids) {
  return idsUnicos(ids).filter(j => new RegExp('@'+j.split('@')[0]+'(?!\\d)').test(text))
}
async function sendSafe(conn, chat, data) {
  // No reintentar automáticamente un envío ambiguo: podría duplicar el mensaje.
  const ok=await limitado(async()=>{await conn.sendMessage(chat,data);return true},12000)
  if(!ok)log('envío', 'sin confirmación; no se reintentó')
  return ok===true
}
async function enviar(conn, chat, title, body, ids = []) {
  const text = '*' + title + '*\n\n' + body
  return sendSafe(conn,chat,{text,mentions:visibleMentions(text,ids)})
}
function privacidad(ids, field, perfil) {
  if(!perfil?.valido)return true
  try {
    const refs=expandir(perfil.graph,ids)
    const rows=new Set()
    for(const id of refs)for(const key of perfil.aliasRows.get(id)||[])rows.add(key)
    return [...rows].some(key=>perfil.data[key]?.privacidad?.[field]===true)
  }catch(e){
    log('privacidad',e)
    return true
  }
}
function privado(db,key,field,perfil=perfilSnapshots.get(db)) {
  return privacidad(clavesRegistro(db,[key]).ids,field,perfil)
}
function parejaPrivada(db,r,perfil=perfilSnapshots.get(db)) {
  return privado(db,r.a,'relaciones',perfil) || privado(db,r.b,'relaciones',perfil)
}
function vinculados(db, key, miembros) {
  const r = clavesRegistro(db,[key])
  if (!r.key) return r
  const p = participante(miembros,r.ids)
  if (p) {
    const ids = comprobar(idsUnicos(r.ids,idsParticipante(p)))
    const full = clavesRegistro(db,ids)
    if (full.key !== r.key) throw new Error('Identidad ambigua')
    recordar(db,db[r.key],ids)
    return full
  }
  return r
}
function relacionGrupo(db,key,miembros) {
  if (!db[key]?.pareja) return null
  vinculados(db,key,miembros)
  // Resolver referencias guardadas con el JID actual del grupo, sin adivinar por dígitos.
  const ref = db[key].pareja
  const p = participante(miembros,idsUnicos(ref))
  if (p) {
    const found = clavesRegistro(db,idsParticipante(p))
    if (found.key) recordar(db,db[found.key],found.ids)
  } else {
    vinculados(db,ref,miembros)
  }
  return relacion(db,key)
}
function expirada(row, campo, now) {
  const t = timestamp(row[campo])
  return t === null || now-t > CONFIG.duracionPropuesta
}
function destinatarioCoincide(r, ref) {
  return intersecta(r.ids,idsUnicos(ref))
}
function retirarPropuestasSalientes(db,keys) {
  const ids=idsUnicos(keys.flatMap(k=>clavesRegistro(db,[k]).ids))
  for(const row of Object.values(db)){
    if(row.propuesta && intersecta(idsUnicos(row.propuesta),ids))limpiarNoviazgo(row)
    if(row.propuestaMatrimonio && intersecta(idsUnicos(row.propuestaMatrimonio),ids))limpiarMatrimonio(row)
  }
}
function limpiarCaducadas(db,now) {
  let change = false
  for(const row of Object.values(db)) {
    if(row.propuesta && expirada(row,'propuestaFecha',now)){limpiarNoviazgo(row);change=true}
    if(row.propuestaMatrimonio && expirada(row,'propuestaMatrimonioFecha',now)){limpiarMatrimonio(row);change=true}
  }
  return change
}

// ============================================================
// 🎨 TARJETA GRÁFICA PREMIUM
// ============================================================
const require = createRequire(import.meta.url)
let fuentes = false
let emojiDisponible = false
function registrarFuentes(canvas) {
  if(fuentes)return
  fuentes=true
  for(const peso of ['400','700']){
    try{canvas.GlobalFonts?.registerFromPath(require.resolve('@fontsource/roboto/files/roboto-latin-'+peso+'-normal.woff2'),'Love Roboto')}catch{}
  }
  const posibles=[
    'NotoColorEmoji.ttf','NotoColorEmoji9.ttf','notocoloremoji9.ttf',
    'fonts/NotoColorEmoji.ttf','fonts/NotoColorEmoji9.ttf',
    'src/fonts/NotoColorEmoji.ttf','src/NotoColorEmoji.ttf','lib/NotoColorEmoji.ttf',
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
  ]
  for(const file of posibles){
    try{
      if(fs.existsSync(file)&&canvas.GlobalFonts?.registerFromPath(path.resolve(file),'Hermandad Emoji')){
        emojiDisponible=true;break
      }
    }catch{}
  }
  if(!emojiDisponible){
    try{emojiDisponible=/Noto Color Emoji|Segoe UI Emoji|Apple Color Emoji/i.test(String(canvas.GlobalFonts?.families||''))}catch{}
  }
}
function textoCanvas(value) {
  const str=String(value??'').replace(/[\u0000-\u001F\u007F]/g,' ').trim()
  // El texto de WhatsApp conserva todos los emojis. En imágenes sin una
  // fuente emoji instalada, evitamos los cuadrados de reemplazo.
  return emojiDisponible?str:(str.replace(emojiRegex(),'').trim()||'Usuario')
}
function textfit(ctx,value,x,y,max,size,color,weight='400',align='left') {
  const str = textoCanvas(value)
  ctx.textAlign=align
  ctx.textBaseline='middle'
  ctx.fillStyle=color
  let n=size
  ctx.font=weight+' '+n+'px "Love Roboto", "Hermandad Emoji", "Noto Color Emoji", sans-serif'
  while(n>15 && ctx.measureText(str).width>max){n--;ctx.font=weight+' '+n+'px "Love Roboto", "Hermandad Emoji", "Noto Color Emoji", sans-serif'}
  let text=str
  if(ctx.measureText(text).width>max){
    const chars=[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(text)].map(s=>s.segment)
    while(chars.length && ctx.measureText(chars.join('')+'…').width>max) chars.pop()
    text=chars.join('')+'…'
  }
  ctx.fillText(text,x,y)
}
function rounded(ctx,x,y,w,h,r,color) {
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,r)
  ctx.fillStyle=color
  ctx.fill()
}
async function nombre(conn,jid) {
  const name=typeof conn.getName==='function'?await limitado(()=>conn.getName(jid),1500):null
  return typeof name==='string' && name.trim() && !/^\+?[\d\s-]+$/.test(name.trim()) && !name.includes('@')
    ? name.trim().slice(0,80) : 'Usuario'
}
async function foto(conn,id,ids,canvas) {
  if(typeof conn.profilePictureUrl!=='function')return null
  try {
    const raw=await limitado(()=>conn.profilePictureUrl(id,'image'),2000)
    if(!raw)return null
    const url=new URL(raw)
    if(url.protocol!=='https:'||url.username||url.password||url.port||!/(^|\.)(whatsapp\.net|whatsapp\.com|fbcdn\.net)$/i.test(url.hostname))return null
    const signal=AbortSignal.timeout(3500)
    const res=await fetch(url,{signal,redirect:'error'})
    if(!res.ok || !/^image\//i.test(res.headers.get('content-type')||''))return null
    if(Number(res.headers.get('content-length'))>CONFIG.maxFotosBytes){await res.body?.cancel();return null}
    const reader=res.body.getReader(), chunks=[]
    let size=0
    try {
      while(true){
        const {done,value}=await reader.read()
        if(done)break
        size+=value.byteLength
        if(size>CONFIG.maxFotosBytes){await reader.cancel();return null}
        chunks.push(Buffer.from(value))
      }
    } finally {reader.releaseLock()}
    const archivos=await modulo('file-type')
    const contenido=Buffer.concat(chunks)
    const tipo=typeof archivos?.fileTypeFromBuffer==='function'?await archivos.fileTypeFromBuffer(contenido):null
    if(!tipo||!['image/jpeg','image/png','image/webp','image/gif'].includes(tipo.mime))return null
    const sharpMod=await modulo('sharp')
    const sharp=sharpMod?.default
    if(typeof sharp!=='function')return null
    const buffer=await sharp(contenido,{limitInputPixels:16000000})
      .rotate().resize(360,360,{fit:'cover'}).png().toBuffer()
    return await canvas.loadImage(buffer)
  }catch{return null}
}
function avatar(ctx,img,x,y,name,accent) {
  const radius=91
  ctx.save()
  ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.clip()
  ctx.fillStyle='#472B43';ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  if(img)ctx.drawImage(img,x-radius,y-radius,radius*2,radius*2)
  else {
    const initials=[...name.trim().split(/\s+/).slice(0,2)].map(v=>[...v][0]||'').join('').toUpperCase()||'U'
    textfit(ctx,initials,x,y,155,62,'#FFE2EC','700','center')
  }
  ctx.restore()
  ctx.strokeStyle=accent;ctx.lineWidth=5;ctx.beginPath();ctx.arc(x,y,radius+4,0,Math.PI*2);ctx.stroke()
}
async function tarjeta(conn,db,r,a,b,stats,photoA=false,photoB=false) {
  const canvas=await modulo('@napi-rs/canvas')
  if(!canvas?.createCanvas)return null
  registrarFuentes(canvas)
  const [na,nb,fa,fb]=await Promise.all([
    nombre(conn,a),nombre(conn,b),
    photoA?null:foto(conn,a,clavesRegistro(db,[r.a]).ids,canvas),
    photoB?null:foto(conn,b,clavesRegistro(db,[r.b]).ids,canvas)
  ])
  const surface=canvas.createCanvas(1000,1080),ctx=surface.getContext('2d')
  const accent=r.casados?'#F5CA80':'#F2A6CA'
  const bg=ctx.createLinearGradient(0,0,1000,1080)
  bg.addColorStop(0,'#1B142B');bg.addColorStop(.55,'#322033');bg.addColorStop(1,'#1D1527')
  ctx.fillStyle=bg;ctx.fillRect(0,0,1000,1080)
  ctx.strokeStyle='#6B415F';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(24,24,952,1032,28);ctx.stroke()
  textfit(ctx,'WHATSAPP-BOT',500,61,850,24,accent,'700','center')
  textfit(ctx,'NUESTRA HISTORIA',500,112,870,47,'#FFF2F8','700','center')
  avatar(ctx,fa,300,247,na,accent);avatar(ctx,fb,700,247,nb,accent)
  // Corazón vectorial dibujado directamente, no depende de fuentes emoji.
  ctx.save();ctx.translate(500,248);ctx.fillStyle=accent;ctx.beginPath()
  ctx.moveTo(0,24);ctx.bezierCurveTo(-80,-23,-32,-60,0,-27);ctx.bezierCurveTo(32,-60,80,-23,0,24);ctx.fill();ctx.restore()
  textfit(ctx,na,300,365,380,32,'#FFFFFF','700','center')
  textfit(ctx,nb,700,365,380,32,'#FFFFFF','700','center')
  rounded(ctx,240,408,520,54,27,'#58364F')
  textfit(ctx,(r.casados?'CASADOS':'NOVIOS')+'  ·  '+stats.nivel.titulo.replace(/^\S+\s+/,''),500,435,485,25,accent,'700','center')
  const values=[
    ['DÍAS JUNTOS',stats.dias===null?'Sin fecha':stats.dias],
    ['PUNTOS DE AMOR',stats.amor.toLocaleString('es-UY')],
    ['INTERACCIONES',stats.act.toLocaleString('es-UY')],
    ['RACHA ACTIVA',stats.racha+(stats.racha===1?' día':' días')]
  ]
  values.forEach(([label,val],i)=>{
    const x=65+(i%2)*450,y=492+Math.floor(i/2)*132
    rounded(ctx,x,y,420,112,19,'#402B46')
    textfit(ctx,label,x+23,y+27,374,20,accent,'700')
    textfit(ctx,val,x+23,y+73,374,38,'#FFF5FA','700')
  })
  rounded(ctx,65,765,870,142,20,'#402B46')
  const next=stats.nivel.siguiente
  textfit(ctx,next?'PRÓXIMO RANGO: '+next[1].replace(/^\S+\s+/,''):'RANGO MÁXIMO ALCANZADO',90,798,820,23,accent,'700')
  rounded(ctx,90,830,820,19,9,'#2A2030')
  const w=820*stats.nivel.progreso
  if(w>0)rounded(ctx,90,830,w,19,Math.min(9,w/2),accent)
  textfit(ctx,next?'Faltan '+Math.max(0,next[0]-stats.amor).toLocaleString('es-UY')+' puntos':'¡Una historia inolvidable!',90,879,820,22,'#F9E4EE')
  textfit(ctx,'Desde '+fechaTexto(stats.fecha)+'  ·  '+stats.logros.length+(stats.logros.length===1?' logro':' logros'),500,955,850,24,'#EAC7D9','700','center')
  textfit(ctx,'Cada detalle escribe una página de su historia.',500,1014,850,24,'#D1ACBF','400','center')
  return surface.toBuffer('image/png')
}

// ============================================================
// 🔔 AVISOS DE MATRIMONIO Y ANIVERSARIOS
// ============================================================
function aniversario(fecha,now) {
  const t=timestamp(fecha)
  if(!t)return null
  const start=calendario(t),today=calendario(now)
  const days=diferenciaDias(start.dia,today.dia)
  if(days===null||days<7)return null
  // Aniversarios mensuales y anuales por calendario, con ajuste de fin de mes.
  const months=(today.y-start.y)*12+today.m-start.m
  const last=new Date(Date.UTC(today.y,today.m,0)).getUTCDate()
  if(months>0&&today.d===Math.min(start.d,last)){
    if(months%12===0)return months/12+' año'+(months===12?'':'s')
    return months+' mes'+(months===1?'':'es')
  }
  if(days%7===0 && days<=28)return days/7+' semana'+(days===7?'':'s')
  return null
}
function turnoDisponible(r,now) {
  if(r.casados || !CONFIG.recordatorios)return null
  const fecha=timestamp(r.u.relacionFecha)||timestamp(r.v.relacionFecha)
  if(!fecha||now-fecha<TRES_DIAS)return null
  const {dia,hora}=calendario(now)
  const turno=hora>=CONFIG.horaNoche?'noche':'mediodia'
  let inicial=true
  const hechos=new Set()
  for(const u of [r.u,r.v]){
    if(u.avisoCasarseEnviado===true || (timestamp(u.avisoCasarseEnviadoEn)||0)>=fecha)inicial=false
    if(u.avisosCasarseDia===dia&&Array.isArray(u.avisosCasarseTurnos))for(const k of u.avisosCasarseTurnos)hechos.add(k)
    const ts=timestamp(u.avisoCasarseEnviadoEn)
    if(ts&&ts>=fecha&&calendario(ts).dia===dia)hechos.add(calendario(ts).hora>=CONFIG.horaNoche?'noche':'mediodia')
  }
  if(hechos.has(turno)||hechos.size>=2||(!inicial&&hora<CONFIG.horaMediodia))return null
  return {dia,turno,hechos,inicial}
}
function elegibilidad(r,now){
  const hoy=calendario(now),turno=turnoDisponible(r,now)
  const fecha=timestamp(r.u.relacionFecha)||timestamp(r.v.relacionFecha)
  const aniv=CONFIG.aniversarios&&hoy.hora>=CONFIG.horaMediodia&&
    r.u.aniversarioAvisado!==hoy.dia&&r.v.aniversarioAvisado!==hoy.dia?aniversario(fecha,now):null
  return {turno,aniv,hoy}
}
async function candidatosAvisos(){
  return runtime.dbMutex.runExclusive(async()=>{
    const db=await leerParejas(),now=Date.now(),seen=new Set(),rows=[]
    if(limpiarCaducadas(db,now))await guardarDB(db)
    for(const key of Object.keys(db)){
      try{
        const r=relacion(db,key)
        if(!r)continue
        const pair=[r.a,r.b].sort().join('|')
        if(seen.has(pair))continue
        seen.add(pair)
        const group=r.u.grupoRelacion||r.v.grupoRelacion
        if(!grupoValido(group)||runtime.avisoBackoff.has(group)||parejaPrivada(db,r))continue
        const {turno,aniv}=elegibilidad(r,now)
        if(turno||aniv)rows.push({a:r.a,b:r.b,group,fecha:timestamp(r.u.relacionFecha)||timestamp(r.v.relacionFecha)})
      }catch(e){log('recordatorio identidad',e)}
    }
    if(!rows.length)return []
    const offset=runtime.avisoCursor%rows.length
    const orden=[...rows.slice(offset),...rows.slice(0,offset)]
    const list=orden.slice(0,8)
    runtime.avisoCursor=(offset+list.length)%rows.length
    return list
  })
}
async function reservarAviso(c,members){
  return runtime.dbMutex.runExclusive(async()=>{
    const db=await leerParejas(),now=Date.now()
    const r=relacion(db,c.a)
    if(!r||r.b!==c.b||parejaPrivada(db,r)||(r.u.grupoRelacion||r.v.grupoRelacion)!==c.group)return null
    const fecha=timestamp(r.u.relacionFecha)||timestamp(r.v.relacionFecha)
    if(fecha!==c.fecha)return null
    const {turno,aniv,hoy}=elegibilidad(r,now)
    if(!turno&&!aniv)return null
    const aa=clavesRegistro(db,[r.a]),bb=clavesRegistro(db,[r.b])
    const pa=participante(members,aa.ids),pb=participante(members,bb.ids)
    if(!pa||!pb||pa===pb)return null
    const a=jidParticipante(pa),b=jidParticipante(pb)
    if(!a||!b)return null
    recordar(db,r.u,idsUnicos(aa.ids,idsParticipante(pa)))
    recordar(db,r.v,idsUnicos(bb.ids,idsParticipante(pb)))
    if(parejaPrivada(db,r))return null
    let title,body
    if(turno){
      const h=escena(turno.inicial?HISTORIAS.aviso:RECORDATORIOS[turno.turno],c.group+':aviso:'+turno.turno,tagGlobal(a),tagGlobal(b))
      title=h.titulo;body=h.cuerpo+'\n\n💐 *.casarse* — Proponer matrimonio'
      turno.hechos.add(turno.turno)
      for(const u of [r.u,r.v])Object.assign(u,{avisoCasarseEnviado:true,avisoCasarseEnviadoEn:now,avisosCasarseDia:turno.dia,avisosCasarseTurnos:[...turno.hechos]})
    }else{
      title='💞 ¡Feliz aniversario!'
      body=tagGlobal(a)+' ❤️ '+tagGlobal(b)
    }
    if(aniv){
      body+='\n\n🎉 Hoy cumplen '+aniv+' juntos. ¡Que sigan sumando buenos recuerdos!'
      for(const u of [r.u,r.v])u.aniversarioAvisado=hoy.dia
    }
    // Persistir el intento antes del envío, como en V3.2.
    await guardarDB(db)
    return {group:c.group,title,body,ids:[a,b],refs:[clavesRegistro(db,[r.a]).ids,clavesRegistro(db,[r.b]).ids]}
  })
}
let relojVistoEnPlugins=false
function relojActivo(){
  if(!global.plugins||typeof global.plugins!=='object')return true
  if(Object.values(global.plugins).includes(handler)){
    relojVistoEnPlugins=true
    return true
  }
  if(!relojVistoEnPlugins)return true
  // Si el plugin se elimina (no una recarga), apagar el temporizador.
  const anterior=runtime.scheduler
  runtime.scheduler=null
  try{anterior?.stop?.();anterior?.destroy?.()}catch(e){log('detener reloj',e)}
  return false
}
async function revisarAvisos() {
  if(!relojActivo())return
  const conn=global.conn?.sendMessage?global.conn:runtime.conn
  if(!conn||typeof conn.sendMessage!=='function'||conn.ws?.isOpen===false||runtime.busy)return
  runtime.conn=conn
  if(typeof conn.ws?.readyState==='number'&&conn.ws.readyState!==1)return
  if(runtime.pendingJobs>=CONFIG.maxCola)return
  runtime.busy=true
  try{
    const candidates=await candidatosAvisos()
    const grupos=[...new Set(candidates.map(c=>c.group))]
    const queue=new PQueue({concurrency:2})
    const metas=new Map(await Promise.all(grupos.map(group=>queue.add(async()=>{
      const members=await miembrosDe(conn,group,{},true)
      if(!members.length)runtime.avisoBackoff.set(group,true)
      return [group,members]
    }))))
    const enviados=new Set()
    for(const c of candidates){
      if(enviados.size>=3)break
      if(enviados.has(c.group)||!metas.get(c.group)?.length)continue
      try{
        const aviso=await reservarAviso(c,metas.get(c.group))
        if(!aviso)continue
        enviados.add(c.group)
        // Nueva verificación de vínculo y privacidad justo antes de publicar.
        const valido=await runtime.dbMutex.runExclusive(async()=>{
          const db=await leerParejas(),r=relacion(db,c.a)
          return Boolean(r&&r.b===c.b&&(timestamp(r.u.relacionFecha)||timestamp(r.v.relacionFecha))===c.fecha&&!parejaPrivada(db,r))
        })
        if(!valido)continue
        const perfil=await perfilFresco()
        if(privacidad(aviso.refs[0],'relaciones',perfil)||privacidad(aviso.refs[1],'relaciones',perfil))continue
        await enviar(conn,aviso.group,aviso.title,aviso.body,aviso.ids)
      }catch(e){log('envío de recordatorio',e)}
    }
  }catch(e){log('recordatorios',e)}finally{runtime.busy=false}
}
runtime.tick=revisarAvisos
function activarReloj(conn) {
  if(!conn)return
  runtime.conn=global.conn?.sendMessage?global.conn:conn
  if(runtime.scheduler||runtime.schedulerLoading)return
  runtime.schedulerLoading=true
  void (async()=>{
    try {
      const cron=await modulo('node-cron')
      const schedule=cron?.schedule||cron?.default?.schedule
      if(typeof schedule==='function'){
        runtime.scheduler=schedule('* * * * *',()=>{void runtime.tick?.()},{timezone:CONFIG.zonaHoraria})
      }else{
        const timer=setInterval(()=>{void runtime.tick?.()},60000);timer.unref?.()
        runtime.scheduler={stop:()=>clearInterval(timer)}
      }
    }catch(e){
      log('reloj',e)
      const timer=setInterval(()=>{void runtime.tick?.()},60000);timer.unref?.()
      runtime.scheduler={stop:()=>clearInterval(timer)}
    }finally{runtime.schedulerLoading=false}
    void runtime.tick?.()
  })()
}

// ============================================================
// 🚀 COMANDOS — TODOS LOS ORIGINALES
// ============================================================
const COMMANDS=['pareja','aceptar','rechazar','terminar','casarse','casarlos','si','no','divorciar',
  'relacion','amor','besar','abrazar','flores','regalo','cita','listapareja','clearship','menuparejas']
const ACTIONS=Object.keys(ACCIONES).filter(x=>x!=='pareja')
const NO_CHANGE='No se modificó ninguna relación.'
async function responderPropuesta(conn,chat,db,destino,tipo,token,title,body,ids){
  const text='*'+title+'*\n\n'+body
  const receipt=await limitado(()=>conn.sendMessage(chat,{text,mentions:visibleMentions(text,ids)}),12000)
  if(!receipt?.key?.id){log('propuesta','envío sin identificador; se conserva la propuesta');return}
  try{
    await runtime.dbMutex.runExclusive(async()=>{
      const actual=await leerParejas(),ref=clavesRegistro(actual,[destino])
      if(!ref.key)return
      const row=actual[ref.key],id=tipo+'Id',msg=tipo+'MensajeId'
      if(row[id]!==token||row[msg]||!row[tipo])return
      row[msg]=String(receipt.key.id)
      await guardarDB(actual)
    })
  }catch(e){log('receipt propuesta',e)}
}
async function respuestaCorrecta(conn,m,members,db,expected,receiptId){
  const ms=menciones(m),refs=refsObjetivo(m)
  const qid=m.quoted?.key?.id||m.quoted?.id||ctxs(m).find(c=>c.stanzaId)?.stanzaId
  if(!refs.length&&!qid)return true
  const chosen=refs.length?await identidadSocial(conn,members,db,refs):null
  if(ms.length)return Boolean(chosen&&intersecta(chosen.ids,expected))
  // El ID del anuncio persistido identifica la propuesta incluso si la cita
  // del bot llega sólo por LID y Baileys no proporciona su PN en ese momento.
  if(qid&&receiptId&&qid===receiptId)return true
  const bot=await identidad(conn,members,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid')))
  const quotedBot=Boolean(qid&&(m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true||
    (chosen&&intersecta(chosen.ids,bot.ids))))
  if(quotedBot)return Boolean(receiptId&&qid===receiptId)
  return Boolean(chosen&&intersecta(chosen.ids,expected))
}
async function ejecutar(m,extra,preflight) {
  const conn=extra.conn
  const command=String(extra.command||'').toLowerCase()
  const prefix=extra.usedPrefix||'.'
  const text=String(extra.text??(Array.isArray(extra.args)?extra.args.join(' '):'')).trim()
  const reply=(txt)=>()=>enviar(conn,m.chat,'💞 Cupido',txt)
  const {members,s:autorVerificado}=preflight
  if(!autorVerificado.jid)return reply('No pude identificarte.')
  const dueños=propietarios()
  // Privilegios sólo a partir de los datos del mensaje y metadatos, no el grafo social.
  const ownerDirecto=autorVerificado.ids.some(id=>dueños.includes(id))
  const owner=ownerDirecto||extra.isOwner===true||extra.isROwner===true
  if(['casarlos','listapareja','clearship'].includes(command)&&!owner)return reply('🔒 Comando exclusivo de los dueños.')
  if(command==='casarlos'&&!ownerDirecto)return reply('🔒 No pude verificar tu identidad con la configuración de dueños.')

  const db=await leerParejas(), original=JSON.stringify(db), now=Date.now()
  const s=await identidadSocial(conn,members,db,autorVerificado.ids)
  const result=registro(db,s,false)
  let sender=result.key
  // Para alias persistentes, sólo guardar correspondencias verificadas.
  if(sender)recordar(db,db[sender],idsUnicos(sender,result.ids,s.ids))
  const idOf=(key)=>jidVisible(db,key,members)
  const tag=(key)=>tagGlobal(idOf(key))
  const responder=(title,body,keys=[])=>{
    const ids=keys.map(idOf)
    return ()=>enviar(conn,m.chat,title,body,ids)
  }
  const historia=(type,a,b,detail='')=>{
    const h=escena(HISTORIAS[type],m.chat+':'+type,tag(a),tag(b))
    return responder(h.titulo,h.cuerpo+(detail?'\n\n'+detail:''),[a,b])
  }
  const propuesta=(type,a,b,kind,token,detail)=>{
    const h=escena(HISTORIAS[type],m.chat+':'+type,tag(a),tag(b))
    const ids=[idOf(a),idOf(b)]
    return ()=>responderPropuesta(conn,m.chat,db,b,kind,token,h.titulo,h.cuerpo+'\n\n'+detail,ids)
  }
  if(command==='menuparejas')return reply(
    '💌 *NOVIAZGO*\n'+prefix+'pareja @usuario\n'+prefix+'aceptar · '+prefix+'rechazar\n'+prefix+'relacion · '+prefix+'terminar\n\n'+
    '💍 *MATRIMONIO*\n'+prefix+'casarse · '+prefix+'si · '+prefix+'no\n'+prefix+'divorciar\n\n'+
    '💕 *DETALLES DE AMOR*\n'+ACTIONS.map(x=>prefix+x+' @usuario').join('\n')+
    '\n\n📌 También podés citar un mensaje.\n📄 '+prefix+'relacion texto — sin imagen.'+
    (owner?'\n\n👑 *ADMINISTRACIÓN*\n'+prefix+'casarlos @usuario1 @usuario2\n'+prefix+'listapareja\n'+prefix+'clearship confirmar':''))
  if(command==='clearship'){
    if(text.toLowerCase()!=='confirmar')return reply('⚠️ Reinicia todas las parejas. Para confirmar, usá *'+prefix+'clearship confirmar*.')
    const n=Object.values(db).filter(u=>u.pareja).length
    for(const u of Object.values(db))reset(u)
    await guardarDB(db)
    return reply('🧹 Relaciones reiniciadas.\nRegistros activos antes del reinicio: '+n+'\n💾 Copia anterior guardada.')
  }
  if(command==='listapareja'){
    const pairs=new Set(),rows=[]
    let novios=0,casados=0,privadas=0,dudosas=0
    // Si está en el grupo, usar exactamente su JID de participante.
    // Si no está, recuperar el PN verificado de los aliases sociales;
    // conservar el LID si es el único identificador disponible.
    // Nunca transformar los dígitos de un LID en un número de teléfono.
    const jidLista = key => {
      const refs=clavesRegistro(db,[key]).ids
      const member=participante(members,refs)
      if(member){
        const verified=comprobar(idsUnicos(refs,idsParticipante(member)))
        const jid=jidParticipante(member)
        if(jid&&verified.includes(jid))return jid
      }
      return refs.find(id=>id.endsWith('@s.whatsapp.net')) ||
        refs.find(id=>id.endsWith('@lid')) || null
    }
    for(const key of Object.keys(db)){
      let r
      try{r=relacionGrupo(db,key,members)}catch{dudosas++;continue}
      if(!r)continue
      const k=[r.a,r.b].sort().join('|');if(pairs.has(k))continue;pairs.add(k)
      if(r.casados)casados++;else novios++
      if(parejaPrivada(db,r)){privadas++;continue}
      try{
        const st=datosRelacion(r)
        const a=jidLista(r.a),b=jidLista(r.b)
        if(!a||!b||a===b)throw new Error('Identidades de la pareja sin verificar')
        rows.push({
          relacion:r, ids:[a,b],
          text:'*'+(rows.length+1)+'.* '+tagGlobal(a)+' ❤️ '+tagGlobal(b)+'\n'+
            (r.casados?'💍 Casados':'💑 Novios')+' · '+st.amor+' puntos · '+
            (st.dias===null?'Fecha no registrada':st.dias+' días')+'\n'+st.nivel.titulo
        })
      }catch(e){dudosas++;log('lista de parejas',e)}
    }
    const summary='💑 Novios: '+novios+'\n💍 Casados: '+casados+'\n🔒 Relaciones privadas: '+privadas+'\n⚠️ Registros por verificar: '+dudosas
    // Un documento TXT no admite menciones individuales en su contenido.
    // Mantener el listado en texto y dividir solo si supera el tamaño previsto.
    const pages=[]
    let page={body:summary,ids:[],rows:[]}
    for(const row of rows){
      if(page.body.length+row.text.length+2>3500&&page.rows.length){
        pages.push(page)
        page={body:'',ids:[],rows:[]}
      }
      page.body+=(page.body?'\n\n':'')+row.text
      page.ids.push(...row.ids)
      page.rows.push(row.relacion)
    }
    if(!rows.length)page.body+='\n\nSin parejas visibles.'
    pages.push(page)
    return async()=>{
      for(let i=0;i<pages.length;i++){
        const part=pages[i]
        const perfil=await perfilFresco()
        if(!perfil.valido||part.rows.some(r=>parejaPrivada(db,r,perfil))){
          return reply('🔒 La privacidad cambió. Consultá nuevamente.')()
        }
        const title='💞 PAREJAS REGISTRADAS'+(pages.length>1?' · '+(i+1)+'/'+pages.length:'')
        // Los dos JID van en mentions aunque no sean participantes.
        // visibleMentions verifica que cada JID corresponda al @ visible.
        if(!await enviar(conn,m.chat,title,part.body,idsUnicos(part.ids)))return
      }
    }
  }

  if(command==='casarlos'){
    if(!members.length)return reply('No pude verificar la lista de participantes.')
    const ms=menciones(m)
    if(ms.length>2)return reply('Usá '+prefix+'casarlos @usuario1 @usuario2.')
    const a=await identidadSocial(conn,members,db,ms.length?refsMencion(m,0):citar(m))
    if(!a.miembro)return reply('Mencioná o citá a uno de los novios del grupo.')
    const ra=registro(db,a,false)
    if(!ra.key)return reply('Esa persona no tiene pareja registrada.')
    recordar(db,ra.row,idsUnicos(ra.key,ra.ids,a.ids))
    const b=await identidadSocial(conn,members,db,ms.length===2?refsMencion(m,1):[ra.row.pareja])
    if(!b.miembro)return reply('No pude verificar a los dos novios en el grupo.')
    const rb=registro(db,b,false)
    if(!rb.key||ra.key===rb.key)return reply('Solo se puede casar a dos novios registrados.')
    recordar(db,rb.row,idsUnicos(rb.key,rb.ids,b.ids))
    const r=relacion(db,ra.key)
    if(!r||r.b!==rb.key)return reply('Solo se puede casar a una pareja recíproca.')
    if(r.casados)return reply('💍 Ya están casados.')
    for(const u of [r.u,r.v]){u.estado='casados';u.matrimonioFecha=now;limpiarPropuestas(u)}
    evento(r,'Matrimonio',now);await guardarDB(db)
    return historia('si',r.a,r.b)
  }

  // Los comandos personales se sirven del vínculo persistido, incluso al citar.
  let actual=null
  if(sender&&db[sender]?.pareja){
    const ref=db[sender].pareja
    const alt=await identidadSocial(conn,members,db,[ref])
    const partner=registro(db,alt,false)
    if(partner.row)recordar(db,partner.row,idsUnicos(partner.key,partner.ids,alt.ids))
    actual=relacionGrupo(db,sender,members)
  }
  if(command==='terminar'||command==='divorciar'){
    if(!actual)return reply('💔 No tenés pareja registrada.')
    const refs=refsObjetivo(m)
    if(refs.length){
      const chosen=await identidadSocial(conn,members,db,refs)
      const bot=await identidad(conn,members,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid')))
      if(!intersecta(clavesRegistro(db,[actual.b]).ids,chosen.ids)&&
        !(menciones(m).length===0&&(m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true||intersecta(chosen.ids,bot.ids))))return reply('La mención o cita no corresponde a tu pareja.')
    }
    if(command==='terminar'&&actual.casados)return reply('💍 Primero usá *'+prefix+'divorciar*.')
    if(command==='divorciar'&&!actual.casados)return reply('No estás casado/a.')
    if(command==='terminar'){
      // Preparar respuesta antes de limpiar el vínculo. Conservar aliases.
      const a=actual.a,b=actual.b
      retirarPropuestasSalientes(db,[a,b]);reset(actual.u);reset(actual.v);await guardarDB(db)
      return historia('terminar',a,b)
    }
    for(const u of [actual.u,actual.v]){u.estado='novios';u.matrimonioFecha=null;limpiarPropuestas(u)}
    evento(actual,'Divorcio',now);await guardarDB(db)
    return historia('divorciar',actual.a,actual.b,'Para terminar el noviazgo, usá *'+prefix+'terminar*.')
  }
  if(command==='relacion'){
    if(!actual)return reply('💔 Todavía no tenés pareja.')
    // Guardar sólo las equivalencias comprobadas; los campos originales siguen intactos.
    if(JSON.stringify(db)!==original)await guardarDB(db)
    if(parejaPrivada(db,actual))return reply('🔒 Los datos de esta relación son privados.')
    const st=datosRelacion(actual),n=st.nivel.siguiente
    const a=idOf(actual.a),b=idOf(actual.b)
    const body=[
      tagGlobal(a)+' ❤️ '+tagGlobal(b),
      actual.casados?'💍 *Casados*':'💑 *Novios*',
      '🏅 '+st.nivel.titulo,
      '━━━━━━━━━━━━━━━━━━',
      '📅 Desde: '+fechaTexto(st.fecha),
      '⏳ Juntos: '+(st.fecha?tiempo(now-st.fecha):'No registrado'),
      ...(actual.casados?['💍 Matrimonio: '+fechaTexto(actual.u.matrimonioFecha||actual.v.matrimonioFecha)]:[]),
      '❤️ Amor: *'+st.amor.toLocaleString('es-UY')+' puntos*',
      '💬 Interacciones compartidas: '+st.act,
      '• '+tagGlobal(a)+': '+st.personalA+' iniciadas\n• '+tagGlobal(b)+': '+st.personalB+' iniciadas',
      '🔥 Racha: '+st.racha+' días · Récord: '+st.mejor,
      '🏆 Logros: '+(st.logros.length?st.logros.slice(-4).join(' · '):'Por desbloquear'),
      ...(n?['📈 '+n[1]+' — faltan '+Math.max(0,n[0]-st.amor)+' pts']:['👑 Rango máximo alcanzado']),
      ...(!actual.casados&&st.fecha?[(owner||now-st.fecha>=TRES_DIAS)?'💒 Ya pueden casarse.':'💍 Para casarse faltan: '+tiempo(TRES_DIAS-(now-st.fecha))]:[]),
      ...(st.historial.length?['\n📖 *Últimos momentos*',...st.historial.slice(-3).reverse().filter(e=>object(e)&&typeof e.tipo==='string').map(e=>'• '+fechaTexto(e.fecha)+' — '+e.tipo)]:[]),
      '\n_Interacciones y rachas registradas desde la V3.0._'
    ].join('\n')
    return async()=>{
      const antes=await perfilFresco()
      if(parejaPrivada(db,actual,antes))return reply('🔒 Los datos de esta relación son privados.')()
      if(CONFIG.tarjetas&&!/^texto(?:\s|$)/i.test(text)){
        try{
          const photoA=privado(db,actual.a,'foto',antes),photoB=privado(db,actual.b,'foto',antes)
          const image=await tarjeta(conn,db,actual,a,b,st,photoA,photoB)
          const despues=await perfilFresco()
          if(parejaPrivada(db,actual,despues))return reply('🔒 Los datos de esta relación son privados.')()
          if(image&&privado(db,actual.a,'foto',despues)===photoA&&privado(db,actual.b,'foto',despues)===photoB){
            return sendSafe(conn,m.chat,{image,caption:'💞 *NUESTRA HISTORIA*\n\n'+body,mentions:visibleMentions(body,[a,b])})
          }
        }catch(e){log('tarjeta',e)}
      }
      if(parejaPrivada(db,actual,await perfilFresco()))return reply('🔒 Los datos de esta relación son privados.')()
      return enviar(conn,m.chat,'💞 NUESTRA HISTORIA',body,[a,b])
    }
  }
  if(command==='pareja'||ACTIONS.includes(command)){
    const refs=refsObjetivo(m)
    const who=refs.length?await identidadSocial(conn,members,db,refs):null
    if(!who?.miembro)return reply('Mencioná o citá a una persona que esté en este grupo.')
    if(intersecta(s.ids,who.ids))return reply('😂 Para esto necesitás otra persona.')
    if(intersecta(who.ids,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid'))))return reply('🤖 Cupido no participa como pareja.')
    const tr=registro(db,who,false)
    if(tr.row)recordar(db,tr.row,idsUnicos(tr.key,tr.ids,who.ids))
    const targetKey=tr.key
    const other=targetKey&&db[targetKey]?.pareja?relacionGrupo(db,targetKey,members):null
    const occupied=(actual&&actual.b!==targetKey)||(other&&other.b!==sender)
    if(occupied){
      if(!CONFIG.alertasRomanticas)return reply('Ese corazón ya tiene pareja.')
      const lock=m.chat+':'+(sender||s.jid)
      if(runtime.alerts.has(lock))return
      runtime.alerts.set(lock,true)
      // Un aviso breve, sin etiquetar innecesariamente a terceros.
      const title=variar((actual?.casados||other?.casados)?TITULOS_CASADOS:TITULOS_NOVIOS,lock)
      const body='💌 '+tagGlobal(s.jid)+' y '+tagGlobal(who.jid)+': esa acción no está disponible porque alguno ya tiene pareja.\n\n_'+variar(FRASES_ALERTA,lock+':frase')+'_'
      return ()=>enviar(conn,m.chat,title,body,[s.jid,who.jid])
    }
    if(command==='pareja'){
      if(actual||other)return reply('💞 Ya están en una relación.')
      const a=registro(db,s,true),b=registro(db,who,true)
      if(a.key===b.key)return reply('No podés enviarte una propuesta.')
      recordar(db,a.row,idsUnicos(a.key,a.ids,s.ids));recordar(db,b.row,idsUnicos(b.key,b.ids,who.ids))
      if(b.row.propuesta&&!expirada(b.row,'propuestaFecha',now)){
        return reply('💌 Esa persona ya tiene una propuesta pendiente. Esperá su respuesta.')
      }
      // Una sola propuesta saliente activa por persona.
      for(const row of Object.values(db))if(row.propuesta&&intersecta(clavesRegistro(db,[row.propuesta]).ids,a.ids)&&!expirada(row,'propuestaFecha',now)){
        return reply('Ya enviaste una propuesta. Esperá que la acepten, rechacen o venza.')
      }
      const token=randomUUID()
      Object.assign(b.row,{propuesta:a.key,propuestaFecha:now,propuestaGrupo:m.chat,propuestaId:token,propuestaMensajeId:null})
      await guardarDB(db)
      return propuesta('propuesta',a.key,b.key,'propuesta',token,'💗 *'+prefix+'aceptar* — Sí, quiero\n🤍 *'+prefix+'rechazar* — No, gracias\n⏳ Válida durante 24 horas.')
    }
    if(!actual||actual.b!==targetKey)return reply('💞 Para usar '+prefix+command+' primero tienen que ser pareja.')
    const remaining=CONFIG.cooldownRomantico-(now-integer(actual.u.ultimoRomantico))
    if(!owner&&remaining>0)return reply('⏳ Esperá '+Math.ceil(remaining/1000)+' segundos antes de otro detalle.')
    const stats=sumarAccion(actual,command,ACCIONES[command].puntos,now)
    await guardarDB(db)
    const h=escena(ESCENAS[command],m.chat+':'+command,tag(actual.a),tag(actual.b))
    return responder(h.titulo,h.cuerpo+'\n\n❤️ Amor: +'+ACCIONES[command].puntos+
      ' · Total: '+stats.amor+'\n💬 Interacciones: '+stats.act+
      (stats.ascenso?'\n🏅 Nuevo rango: '+stats.nivel.titulo:'')+
      (stats.nuevos.length?'\n🏆 '+stats.nuevos.join(' · '):''),[actual.a,actual.b])
  }
  if(command==='aceptar'||command==='rechazar'){
    if(!sender||!db[sender].propuesta)return reply('💌 No tenés propuestas pendientes.')
    const u=db[sender]
    if(expirada(u,'propuestaFecha',now)){limpiarNoviazgo(u);await guardarDB(db);return reply('⏳ Esa propuesta venció.')}
    if(u.propuestaGrupo&&u.propuestaGrupo!==m.chat)return reply('Respondé en el grupo donde recibiste la propuesta.')
    const proposer=await identidadSocial(conn,members,db,[u.propuesta])
    const pr=registro(db,proposer,false)
    if(!proposer.miembro||!pr.key||pr.key===sender)return reply('No pude verificar al autor de la propuesta en este grupo.')
    recordar(db,pr.row,idsUnicos(pr.key,pr.ids,proposer.ids))
    if(!await respuestaCorrecta(conn,m,members,db,pr.ids,u.propuestaMensajeId)){
      return reply('Esa cita o mención no corresponde a la propuesta vigente. Citá su anuncio o mencioná al emisor.')
    }
    if(command==='rechazar'){limpiarNoviazgo(u);await guardarDB(db);return historia('rechazar',sender,pr.key)}
    if(u.pareja||pr.row.pareja){limpiarNoviazgo(u);await guardarDB(db);return reply('Uno de los dos ya tiene pareja.')}
    // Crear relación nueva sin borrar aliases ni campos ajenos.
    retirarPropuestasSalientes(db,[sender,pr.key])
    for(const [row,ref] of [[u,pr.key],[pr.row,sender]]){
      reset(row);row.pareja=ref;row.estado='novios';row.relacionFecha=now;row.grupoRelacion=m.chat
    }
    const r=relacion(db,sender);evento(r,'Inicio del noviazgo',now);await guardarDB(db)
    return historia('aceptar',sender,pr.key,'💍 En '+CONFIG.diasMatrimonio+' días podrán casarse.')
  }
  if(command==='casarse'){
    if(!actual)return reply('Primero necesitás tener pareja.')
    if(actual.casados)return reply('💍 Ya están casados.')
    const date=timestamp(actual.u.relacionFecha)||timestamp(actual.v.relacionFecha)
    if(!date)return reply('No pude encontrar la fecha del noviazgo.')
    if(!owner&&now-date<TRES_DIAS)return reply('💍 Para casarse faltan: '+tiempo(TRES_DIAS-(now-date)))
    const member=participante(members,clavesRegistro(db,[actual.b]).ids)
    if(!member)return reply('Tu pareja debe estar en este grupo para recibir la propuesta.')
    const refs=refsObjetivo(m)
    if(refs.length){
      const chosen=await identidadSocial(conn,members,db,refs)
      const bot=await identidad(conn,members,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid')))
      if(!intersecta(chosen.ids,clavesRegistro(db,[actual.b]).ids)&&
        !(menciones(m).length===0&&(m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true||intersecta(chosen.ids,bot.ids))))return reply('La cita o mención no corresponde a tu pareja.')
    }
    const b=actual.v
    if(actual.u.propuestaMatrimonio&&!expirada(actual.u,'propuestaMatrimonioFecha',now))return reply('Ya recibiste una propuesta. Respondé con '+prefix+'si o '+prefix+'no.')
    if(b.propuestaMatrimonio&&!expirada(b,'propuestaMatrimonioFecha',now))return reply('Ya existe una propuesta de matrimonio pendiente.')
    const token=randomUUID()
    Object.assign(b,{propuestaMatrimonio:sender,propuestaMatrimonioFecha:now,propuestaMatrimonioGrupo:m.chat,propuestaMatrimonioId:token,propuestaMatrimonioMensajeId:null})
    await guardarDB(db)
    return propuesta('casarse',sender,actual.b,'propuestaMatrimonio',token,'❤️ *'+prefix+'si* — Sí, acepto\n🤍 *'+prefix+'no* — No, gracias\n⏳ Válida durante 24 horas.')
  }
  if(command==='si'||command==='no'){
    if(!sender||!db[sender].propuestaMatrimonio)return reply('💍 No tenés propuestas de matrimonio pendientes.')
    const u=db[sender]
    if(expirada(u,'propuestaMatrimonioFecha',now)){limpiarMatrimonio(u);await guardarDB(db);return reply('⏳ La propuesta venció.')}
    if(u.propuestaMatrimonioGrupo&&u.propuestaMatrimonioGrupo!==m.chat)return reply('Respondé donde recibiste la propuesta.')
    if(!actual||actual.casados||!destinatarioCoincide(clavesRegistro(db,[actual.b]),u.propuestaMatrimonio)){
      limpiarMatrimonio(u);await guardarDB(db);return reply('Esa propuesta ya no es válida.')
    }
    if(!await respuestaCorrecta(conn,m,members,db,clavesRegistro(db,[actual.b]).ids,u.propuestaMatrimonioMensajeId)){
      return reply('Esa cita o mención no corresponde a la propuesta de matrimonio vigente.')
    }
    if(command==='no'){limpiarMatrimonio(u);await guardarDB(db);return historia('no',sender,actual.b)}
    for(const row of [actual.u,actual.v]){row.estado='casados';row.matrimonioFecha=now;limpiarPropuestas(row)}
    evento(actual,'Matrimonio',now);await guardarDB(db)
    return historia('si',sender,actual.b)
  }
}

const handler=async(m,extra={})=>{
  const conn=extra.conn,command=String(extra.command||'').toLowerCase()
  if(!conn?.sendMessage||!grupoValido(m.chat)||!COMMANDS.includes(command))return
  activarReloj(conn)
  const lock=m.key?.id?m.chat+'|'+m.key.id+'|'+command:null
  if(lock&&runtime.messages.has(lock))return
  if(runtime.pendingJobs>=CONFIG.maxCola+3)return
  if(lock)runtime.messages.set(lock,true)
  runtime.pendingJobs++
  const anterior=runtime.chatJobs.get(m.chat)||Promise.resolve()
  const tarea=anterior.catch(()=>{}).then(()=>runtime.queue.add(async()=>{
    let members=await miembrosDe(conn,m.chat,extra,command==='casarlos')
    const authorRefs=refsAutor(m)
    const needsTarget=['pareja','casarlos','terminar','divorciar','casarse','aceptar','rechazar','si','no',...ACTIONS].includes(command)
    const targetRefs=needsTarget?refsObjetivo(m):[]
    // Consultar metadata fresca sólo cuando una referencia no coincide con
    // los miembros en cache; no bloquear todas las acciones por cada mensaje.
    if(command!=='casarlos'&&members.length&&
      (!participante(members,authorRefs)||(targetRefs.length&&!participante(members,targetRefs)))){
      const fresh=await miembrosDe(conn,m.chat,{},true)
      if(fresh.length)members=fresh
    }
    const s=await identidad(conn,members,authorRefs)
    const responder=await runtime.dbMutex.runExclusive(()=>ejecutar(m,extra,{members,s}))
    if(typeof responder==='function')await responder()
  }))
  runtime.chatJobs.set(m.chat,tarea)
  try{await tarea}
  catch(e){
    log(command,e)
    const detail=String(e?.message||'')
    const identity=/identidad|duplicados|recíproca|contradictoria/i.test(detail)
    const message=/duplicados/i.test(detail)
      ? 'Encontré dos registros PN/LID para una identidad. No los fusioné para evitar perder una relación. '+NO_CHANGE
      : identity?'No pude verificar los registros PN/LID o la relación. '+NO_CHANGE:'No pude completar la operación. Revisá la consola.'
    await enviar(conn,m.chat,'⚠️ Cupido',message).catch(err=>log('respuesta',err))
  }finally{
    runtime.pendingJobs=Math.max(0,runtime.pendingJobs-1)
    if(runtime.chatJobs.get(m.chat)===tarea)runtime.chatJobs.delete(m.chat)
  }
}
handler.before=async function(m,extra={}){
  if(grupoValido(m.chat))activarReloj(extra.conn||this)
}
handler.help=COMMANDS
handler.tags=['fun']
handler.command=/^(pareja|aceptar|rechazar|terminar|casarse|casarlos|si|no|divorciar|relacion|amor|besar|abrazar|flores|regalo|cita|listapareja|clearship|menuparejas)$/i
handler.group=true
logger.info('PAREJAS ULTRA V3.5 cargado')
if(global.conn?.sendMessage)activarReloj(global.conn)
export default handler
