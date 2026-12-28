// 📂 plugins/_pareja.js
// 💞 PAREJAS ULTRA V3.8 — HUMAN EDITION / AVISOS DE PAREJA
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
const logger = pino({ name: 'PAREJAS V3.8', level: 'info' })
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
  const tieneCarga=Object.keys(node||{}).some(k=>!['messageContextInfo','senderKeyDistributionMessage'].includes(k))
  return direct.length||tieneCarga ? direct : [m.msg?.contextInfo, m.contextInfo].filter(Boolean)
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
  // La mención original es la fuente de verdad. Un PN serializado sólo
  // se incorpora si metadatos o lidMapping lo relacionan con ese LID.
  // No emparejar arrays por posición ni mezclar destinatarios.
  const primary = menciones(m)[index]
  return primary ? [primary] : []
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
  // Priorizar la clave de la cita original. Los alternativos sólo se
  // incorporan si corresponden a ese participante y al mismo mensaje.
  const primary=normalizarId(c?.participant)||normalizarId(q?.key?.participant)||
    normalizarId(q?.participant)||normalizarId(q?.sender)
  if(!primary)return []
  return comprobar(idsUnicos(primary,
    igual(c?.participant,primary)?c?.participantAlt:null,
    igual(q?.key?.participant,primary)?q?.key?.participantAlt:null,
    igual(q?.sender,primary)?q?.senderAlt:null))
}
function refsAutor(m) {
  const primary=normalizarId(m.key?.participant)||normalizarId(m.sender)||normalizarId(m.participant)
  if(!primary)return []
  return comprobar(idsUnicos(primary,
    igual(m.key?.participant,primary)?m.key?.participantAlt:null,
    igual(m.sender,primary)?m.senderAlt:null))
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
  if(pn&&lid){
    const oldLid=cache.get(pn),oldPn=cache.get(lid)
    if(oldLid&&oldLid!==lid)cache.delete(oldLid)
    if(oldPn&&oldPn!==pn)cache.delete(oldPn)
    cache.set(pn,lid);cache.set(lid,pn)
  }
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
  if (!Number.isFinite(ms)) return 'Sin fecha'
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
  amor: [
    ["❤️ Qué suerte encontrarte", "{a} le dedica a {b}: «Entre tantas personas, qué lindo haber coincidido con vos»."],
    ["💌 Sin fecha especial", "{a} quiere recordarle a {b} que le alegra los días."],
    ["🌙 Antes de dormir", "{a} le desea a {b} una noche tranquila y sueños lindos."],
    ["☀️ Buen día, corazón", "{a} le manda a {b} un mensajito para empezar el día con una sonrisa."],
    ["🫶 Qué lindo tenerte", "{a} le dice a {b}: «Me encanta poder ser yo cuando estoy contigo»."],
    ["🧉 Mi charla favorita", "{a} le dedica a {b} unos mates y tiempo para hablar de todo."],
    ["💕 Cosas simples", "{a} le recuerda a {b} que los pequeños detalles también cuentan."],
    ["✨ Un ratito de paz", "{a} le dice a {b}: «Qué bien me hace hablar contigo»."],
    ["🌷 Pensando en vos", "{a} le manda a {b} un mensaje bonito porque sí."],
    ["💗 Con cariño", "{a} dedica unas palabras a {b}: «Gracias por tantos motivos para sonreír»."],
    ["🤍 A tu ritmo", "{a} le dice a {b}: «No hace falta que todo sea perfecto»."],
    ["🌦️ Para los días difíciles", "{a} le recuerda a {b} que no tiene que hacer todo en soledad."],
    ["🎧 Esta es para vos", "{a} le dedica una canción a {b}."],
    ["🥹 Te quiero mucho", "{a} le manda a {b} un sencillo pero sincero «te quiero»."],
    ["🌌 Qué linda coincidencia", "{a} le dice a {b}: «De todas las coincidencias, me quedo con la nuestra»."],
    ["😊 Esa sonrisa", "{a} desea que {b} tenga un día lleno de cosas que le hagan sonreír."],
    ["💞 Acá estoy", "{a} le ofrece a {b} compañía, charla y un poquito de cariño."],
    ["📝 Un mensajito", "{a} le escribe a {b}: «Hoy también me acordé de vos»."],
    ["☕ Mi momento favorito", "{a} invita a {b} a hacer una pausa y compartir algo rico."],
    ["🌻 Que te vaya lindo", "{a} le desea a {b} lo mejor en todo lo que se proponga."]
  ],
  besar: [
    ["😘 Un besito porque sí", "{a} le manda un beso a {b}. ❤️"],
    ["💋 Para vos", "{a} le dedica un besito a {b}, sin esperar ninguna ocasión especial."],
    ["🌙 Buenas noches", "{a} le manda a {b} un beso de buenas noches."],
    ["☀️ Un buen despertar", "{a} le manda a {b} un besito para empezar el día."],
    ["🌷 En la frente", "{a} le dedica a {b} un beso en la frente, de esos que dan tranquilidad."],
    ["🫶 Un mimo", "{a} le manda a {b} un besito lleno de cariño."],
    ["🥹 Qué ternura", "{a} le dedica un besito a {b} y una enorme sonrisa."],
    ["💞 De corazón", "{a} le manda a {b} un beso con todo su cariño."],
    ["😊 En la mejilla", "{a} le dedica a {b} un beso en la mejilla."],
    ["💌 Un beso de lejos", "{a} le manda un beso a {b} y le dice que se acordó de esa personita."],
    ["✨ Un detalle pequeño", "{a} le manda a {b} un besito para alegrarle el día."],
    ["🌻 Un poquito de sol", "{a} le dedica a {b} un beso y un lindo deseo."],
    ["🤭 Te mando otro", "{a} le manda a {b} un besito extra, porque uno nunca alcanza."],
    ["💗 Sin apuros", "{a} le dedica a {b} un beso con mucha ternura."],
    ["🍀 Un beso de suerte", "{a} le manda a {b} un besito para que todo salga lindo."],
    ["🎵 Al ritmo del cariño", "{a} le dedica a {b} un besito y una canción."],
    ["🌸 Un beso delicado", "{a} le manda a {b} un beso acompañado de una sonrisa."],
    ["🧉 Pausa para un beso", "{a} le manda a {b} un beso entre mate y mate."],
    ["💖 Porque te quiero", "{a} le dedica a {b} un beso y un «qué lindo tenerte»."],
    ["🤍 Un gesto sincero", "{a} le manda a {b} un besito que dice más que mil palabras."]
  ],
  abrazar: [
    ["🫂 Vení, te abrazo", "{a} le manda a {b} un abrazo enorme, de esos que hacen más lindo el día."],
    ["🤍 Un ratito de calma", "{a} le ofrece a {b} un abrazo tranquilo y compañía."],
    ["🧸 Abrazo de oso", "{a} le dedica a {b} un abrazo tamaño peluche gigante."],
    ["🌧️ En los días grises", "{a} le manda un abrazo a {b}, para que el día pese un poquito menos."],
    ["☀️ Qué lindo saber de vos", "{a} le manda a {b} un abrazo lleno de alegría."],
    ["🧣 Abriguito", "{a} le dedica a {b} un abrazo calentito."],
    ["🌙 Hasta mañana", "{a} le manda a {b} un abrazo de buenas noches."],
    ["🥳 Un abrazo de alegría", "{a} le dedica a {b} un abrazo para celebrar las cosas lindas."],
    ["🫶 Sin palabras", "{a} le ofrece a {b} un abrazo, sin necesidad de explicar nada."],
    ["🍵 Una pausa", "{a} le manda a {b} un abrazo y una invitación a tomar algo calentito."],
    ["💞 Qué bueno tenerte", "{a} le dedica a {b} un abrazo con muchísimo cariño."],
    ["🌻 Un abrazo para hoy", "{a} le manda a {b} un abrazo porque sí."],
    ["😊 Un abrazo con sonrisa", "{a} espera sacarle una sonrisa a {b} con un lindo abrazo."],
    ["💬 Acá tenés compañía", "{a} le ofrece a {b} un abrazo y un oído atento."],
    ["🪟 Mirando llover", "{a} le dedica a {b} un abrazo para los días de lluvia."],
    ["🍂 Sin apuro", "{a} le manda a {b} un abrazo de esos que nadie quiere que termine."],
    ["🎬 Una pausa linda", "{a} le manda a {b} un abrazo y propone una noche de películas."],
    ["🧉 Un mimo entre mates", "{a} le dedica a {b} un abrazo y un mate."],
    ["💗 Gracias por estar", "{a} le manda a {b} un abrazo de agradecimiento."],
    ["✨ Un poquito de cariño", "{a} le dedica a {b} un abrazo y le desea una tarde tranquila."]
  ],
  flores: [
    ["💐 Un detalle para vos", "{a} le dedica a {b} un ramo de flores. No hacía falta una fecha especial."],
    ["🌷 Porque sí", "{a} le dedica tulipanes a {b} y una sonrisa."],
    ["🌻 Un poquito de sol", "{a} le manda a {b} unos girasoles para alegrarle el día."],
    ["🌹 El clásico", "{a} le dedica una rosa a {b}: «Pensé en vos»."],
    ["🌼 Pequeños detalles", "{a} le dedica a {b} margaritas llenas de cariño."],
    ["🪻 Una tarde tranquila", "{a} le dedica lavanda a {b} y un deseo de calma."],
    ["🌸 Flores rosadas", "{a} le manda a {b} un ramo con una dedicatoria bonita."],
    ["🪴 Algo para cuidar", "{a} le dedica a {b} una plantita y un buen deseo."],
    ["🌺 Un día más alegre", "{a} le dedica flores de colores a {b}."],
    ["💌 Entre pétalos", "{a} le manda a {b} flores con un «te quiero»."],
    ["🎨 Tus colores", "{a} le dedica a {b} un ramo de todos los colores."],
    ["🌿 Un gesto sencillo", "{a} le dedica a {b} un pequeño ramo de flores silvestres."],
    ["🌙 Flores de noche", "{a} le manda a {b} flores y dulces sueños."],
    ["🌷 Una sorpresa", "{a} le dedica a {b} un ramo con un deseo: «Ojalá sonrías mucho hoy»."],
    ["💗 Rosas y cariño", "{a} le dedica rosas a {b}, porque a veces sobran las palabras."],
    ["💐 Con todo el cariño", "{a} le dedica a {b} un ramo enorme y una nota bonita."],
    ["🌼 Una sola flor", "{a} le dedica a {b} una margarita. Lo sencillo también es especial."],
    ["🌻 Para iluminar el día", "{a} le manda a {b} flores amarillas y buenas vibras."],
    ["🌸 Un jardín chiquito", "{a} le dedica a {b} unas florecitas y una sonrisa."],
    ["🧉 Flores y merienda", "{a} le dedica flores a {b} y propone unos mates."]
  ],
  regalo: [
    ["🎁 Pensé en vos", "{a} le dedica a {b} un pequeño regalo. Porque los detalles también enamoran."],
    ["🍫 Algo dulce", "{a} le dedica a {b} chocolates. Compartir es opcional. 🤭"],
    ["🧸 Un peluche", "{a} le dedica a {b} un peluche para los días de frío."],
    ["📚 Una historia para vos", "{a} le dedica a {b} un libro y una linda dedicatoria."],
    ["🎧 Una canción especial", "{a} le arma a {b} una dedicatoria musical."],
    ["🖼️ Un recuerdo bonito", "{a} le dedica a {b} un dibujo con mucho cariño."],
    ["🧉 Para los próximos mates", "{a} le dedica a {b} un mate y una charla pendiente."],
    ["🧣 Que no pases frío", "{a} le dedica a {b} una bufanda calentita."],
    ["🍪 Algo rico", "{a} le dedica a {b} unas galletitas y una sonrisa."],
    ["✉️ Una carta", "{a} le dedica a {b} unas palabras para guardar cerquita."],
    ["🎨 Un detalle artesanal", "{a} le dedica a {b} una pulserita de la amistad y el cariño."],
    ["☕ Para tus mañanas", "{a} le dedica a {b} una taza y un buen día."],
    ["🧩 Tiempo para dos", "{a} le propone a {b} armar un rompecabezas juntos."],
    ["🎬 La próxima película", "{a} le dedica a {b} una invitación a elegir el próximo plan."],
    ["🪴 Que crezca bonito", "{a} le dedica a {b} una plantita y mucha suerte."],
    ["🌟 Una lucecita", "{a} le dedica a {b} una estrella para iluminar sus días."],
    ["📝 Un frasco de sonrisas", "{a} le dedica a {b} un montón de mensajitos bonitos."],
    ["🎮 Un plan gamer", "{a} le propone a {b} una partida amistosa."],
    ["🥐 Para la merienda", "{a} le dedica a {b} algo rico y un mensajito."],
    ["💝 Lo más lindo", "{a} le ofrece a {b} una tarde sin apuros y tiempo para hablar."]
  ],
  cita: [
    ["🌙 Un ratito para nosotros", "{a} invita a {b} a compartir una noche de charlas y buenos momentos."],
    ["🧉 Mate en la rambla", "{a} invita a {b} a tomar mate mirando el río."],
    ["🍿 ¿Vemos algo?", "{a} propone a {b} una noche de películas y pochoclos."],
    ["🌳 Un paseo", "{a} invita a {b} a una tarde tranquila en el parque."],
    ["☕ Café para dos", "{a} propone a {b} un café y una charla sin reloj."],
    ["🎳 Una cita con risas", "{a} invita a {b} a jugar a los bolos. Quien pierda elige la merienda."],
    ["🌅 Mirar el atardecer", "{a} invita a {b} a disfrutar de un atardecer juntos."],
    ["🎨 Una tarde creativa", "{a} propone a {b} pintar y reírse de los resultados."],
    ["🎶 Un plan musical", "{a} invita a {b} a compartir música y una caminata."],
    ["🍕 Pizza para dos", "{a} propone a {b} una noche de pizza y charla."],
    ["🌌 Contando estrellas", "{a} invita a {b} a mirar el cielo y charlar."],
    ["📚 Entre libros", "{a} propone a {b} recomendarse sus historias favoritas."],
    ["🚲 Una vuelta", "{a} invita a {b} a dar un paseo en bici y merendar."],
    ["🍦 ¿Un heladito?", "{a} invita a {b} a elegir un sabor rico."],
    ["🎲 Juegos y risas", "{a} invita a {b} a una tarde de juegos."],
    ["🌧️ Plan de lluvia", "{a} propone a {b} chocolate caliente y buena música."],
    ["🍰 Merienda para dos", "{a} invita a {b} a comer torta y ponerse al día."],
    ["🛍️ Paseo de domingo", "{a} propone a {b} recorrer una feria sin apuros."],
    ["🎤 Karaoke", "{a} invita a {b} a cantar sin preocuparse por las notas."],
    ["🗺️ Un plan diferente", "{a} invita a {b} a descubrir un lugar lindo."]
  ]
}

const HISTORIAS = {
  propuesta: [
    ["💌 Tengo algo que preguntarte...", "{b}, {a} quiere preguntarte algo: ¿querés ser su pareja?"],
    ["🥹 ¿Me das una oportunidad?", "{a} quiere empezar una historia junto a {b}. ¿Te animás?"],
    ["🌷 Un comienzo bonito", "{b}, {a} te pregunta: «¿Querés que seamos pareja?»."],
    ["💗 Sin vueltas", "{a} tiene una pregunta para {b}: ¿querés estar conmigo?"],
    ["✨ Qué linda coincidencia", "{a} quiere compartir algo más que charlas con {b}. ¿Quieren empezar juntos?"],
    ["🧉 Algo más que mates", "{a} le pregunta a {b} si quiere compartir un noviazgo."],
    ["💐 Pensando en vos", "{b}, {a} quiere saber si te gustaría ser su pareja."],
    ["🤍 Una pregunta sincera", "{a} le pregunta a {b}: ¿nos damos una oportunidad?"],
    ["💞 Dos corazones", "{a} quiere saber si {b} siente lo mismo."],
    ["💌 Con un poquito de nervios", "{a} le pregunta a {b}: «¿Querés ser mi pareja?»."]
  ],
  aceptar: [
    ["💞 ¡Tenemos nueva parejita!", "{a} ❤️ {b}\n\nQue nunca les falten las risas, el cariño y las ganas de elegirse."],
    ["🥹 ¡Se dijeron que sí!", "{a} y {b}, ¡qué lindo comienzo!"],
    ["🌷 Una historia de dos", "{a} ❤️ {b}\n\nHoy comienza su noviazgo. Disfruten cada pequeño momento."],
    ["🎉 ¡Vivan los novios!", "{a} y {b} ya son pareja. ¡Muchas felicidades!"],
    ["📖 Capítulo uno", "{a} ❤️ {b}\n\nQue las próximas páginas estén llenas de buenos recuerdos."],
    ["🧉 Ahora el mate es para dos", "{a} y {b} comienzan su noviazgo. ¡A compartir!"],
    ["💖 Una linda noticia", "{a} ❤️ {b}\n\nSe eligieron para empezar algo lindo."],
    ["✨ Qué lindo coincidir", "{a} y {b}, que tengan muchos motivos para sonreír juntos."]
  ],
  rechazar: [
    ["🤍 No siempre se da", "{a} prefirió no aceptar la propuesta de {b}. El corazón no se obliga."],
    ["🌷 Cada quien a su ritmo", "{a} decidió no iniciar un noviazgo con {b}. Gracias por respetar su decisión."],
    ["🍂 Caminos distintos", "{a} no aceptó la propuesta de {b}. Está bien sentir distinto."],
    ["💌 Una respuesta sincera", "{a} decidió decirle que no a {b}. Un no también merece respeto."],
    ["🫶 Sin rencores", "{a} prefirió no ser pareja de {b}. No hace falta forzar nada."],
    ["☀️ Todo bien", "{a} no aceptó la propuesta de {b}. Cada quien puede elegir libremente."]
  ],
  casarse: [
    ["💍 Tengo una pregunta", "{b}, {a} quiere dar un paso más contigo. ¿Querés casarte?"],
    ["💒 Un nuevo capítulo", "{a} le pregunta a {b}: «¿Nos casamos?»."],
    ["🌌 Bajo las estrellas", "{a} quiere saber si {b} se anima a dar el siguiente paso."],
    ["🧉 ¿Y si nos casamos?", "{a} tiene una pregunta para {b}: «¿Querés casarte conmigo?»."],
    ["🌷 Una propuesta especial", "{b}, {a} quiere seguir compartiendo esta historia contigo. ¿Aceptás?"],
    ["💌 Un paso más", "{a} quiere preguntarle a {b}: «¿Empezamos una nueva etapa?»."],
    ["🥹 Con un poquito de nervios", "{a} le pregunta a {b}: ¿me acompañás en este nuevo capítulo? 💍"],
    ["💐 Dos corazones", "{a} le propone matrimonio a {b}. La respuesta es tuya."]
  ],
  si: [
    ["🥂 ¡Que vivan los novios!", "{a} 💍 {b}\n\nHoy comienza una nueva etapa de su historia."],
    ["💐 ¡Tenemos boda!", "{a} y {b} se dieron el sí. Que nunca falten las risas."],
    ["💗 Por ustedes", "{a} 💍 {b}\n\nQue tengan muchos motivos para seguir eligiéndose."],
    ["🎊 ¡Casados!", "{a} y {b}, ¡muchas felicidades por este nuevo capítulo!"],
    ["💍 Dos anillos", "{a} y {b} se eligieron de nuevo. Que disfruten lo que viene."],
    ["🎂 ¿Quién trae la torta?", "{a} 💍 {b}\n\n¡Se casaron! Ahora falta brindar."],
    ["🌷 Una página más", "{a} y {b} se dieron el sí. Que sigan sumando recuerdos lindos."],
    ["🧉 Casados y con mate", "{a} 💍 {b}\n\n¡Felicidades! Que nunca falten ganas de compartir."]
  ],
  no: [
    ["🌷 Todo a su tiempo", "{a} todavía no quiere dar ese paso con {b}.\n\n💞 Su noviazgo continúa."],
    ["🤍 Sin apuro", "{a} prefirió no casarse con {b} por ahora. Siguen de novios."],
    ["💌 Una respuesta sincera", "{a} no aceptó casarse con {b}. Todavía son pareja."],
    ["🫶 Cada decisión importa", "{a} decidió no casarse con {b}. Su noviazgo sigue."],
    ["⏳ A su ritmo", "{a} prefirió esperar un poco más con {b}. 💞 Siguen juntos."],
    ["🌙 La historia continúa", "{a} no aceptó la propuesta de matrimonio de {b}. Su noviazgo continúa."]
  ],
  terminar: [
    ["🥀 A veces toca soltar", "{a} decidió terminar su relación con {b}.\n\n🤍 Ambos vuelven a estar solteros."],
    ["🍂 Un capítulo termina", "{a} puso fin a su noviazgo con {b}. Que cada quien encuentre su camino."],
    ["🤍 Hora de seguir", "{a} terminó su relación con {b}. Ambos quedan solteros."],
    ["📖 Una página nueva", "{a} decidió terminar el noviazgo con {b}. Ojalá les vaya lindo."],
    ["🌙 Una despedida", "{a} cerró esta etapa con {b}. Que la despedida sea con respeto."],
    ["🌱 Nuevos caminos", "{a} terminó su noviazgo con {b}. A partir de ahora, ambos quedan solteros."]
  ],
  divorciar: [
    ["💍 Los anillos descansan", "{a} decidió terminar su matrimonio con {b}.\n\n💞 Todavía siguen de novios."],
    ["🍂 Una etapa termina", "{a} puso fin al matrimonio con {b}. Por ahora continúan de novios."],
    ["🤍 Un cambio", "{a} decidió divorciarse de {b}. Su noviazgo continúa."],
    ["🌷 A su ritmo", "{a} dejó atrás el matrimonio con {b}. Ambos siguen como novios."],
    ["🌙 Una decisión importante", "{a} decidió finalizar el matrimonio con {b}. Todavía son pareja."],
    ["📖 Otro capítulo", "{a} y {b} dejan atrás el matrimonio por decisión de {a}. Siguen de novios."]
  ],
  aviso: [
    ["💍 ¡Ya pueden casarse!", "{a} ❤️ {b}\n\nYa pasaron {dias} días de noviazgo. Si quieren dar el siguiente paso, pueden hacerlo."],
    ["🌷 Todo a su tiempo", "{a} y {b}, ¡ya cumplieron los {dias} días juntos! Si les nace, pueden casarse."],
    ["🧉 ¿Habrá boda?", "{a} ❤️ {b}\n\nYa pueden casarse. ¿O seguimos de novios? Ustedes eligen."],
    ["💌 Una etapa nueva", "{a} y {b}, después de {dias} días juntos pueden dar el siguiente paso cuando quieran."],
    ["✨ Qué linda historia", "{a} ❤️ {b}\n\n¡Ya pueden casarse! Disfruten su historia sin apuros."],
    ["🥂 ¿Se viene un brindis?", "{a} y {b}, ya llegó el momento en que pueden casarse, si les apetece."]
  ]
}

const RECORDATORIOS = {
  mediodia: [
    ["🧉 Entre mates y chismes", "{a} y {b}, ¿para cuándo esos anillos? Sin apuro. 🤭"],
    ["💍 ¿Habrá boda?", "{a} ❤️ {b}\n\nSi tienen ganas de dar el siguiente paso, ya pueden."],
    ["🌷 Una tarde linda", "{a} y {b}, disfruten de su noviazgo. Si quieren casarse, ya pueden hacerlo."],
    ["💐 Una pregunta de mediodía", "{a} y {b}, ¿se viene una boda o seguimos de novios? Ustedes deciden."]
  ],
  noche: [
    ["🌙 Buenas noches, tortolitos", "{a} y {b}, si algún día quieren dar el siguiente paso, acá está la opción."],
    ["✨ A su ritmo", "{a} ❤️ {b}\n\nQue descansen. El próximo capítulo lo escriben ustedes."],
    ["🎂 ¿Quién trae la torta?", "{a} y {b}, si hay boda algún día, que no falte la torta. 🤭"],
    ["💗 Una noche bonita", "{a} ❤️ {b}\n\nDisfruten lo que tienen. Si les nace, pueden casarse."]
  ]
}


// Avisos del juego de pareja: todas las relaciones públicas implicadas,
// con menciones reales y distintas frases sin repetir inmediatamente.
const AVISOS_PAREJA = {
  autor: [
    ['👀 ¡Epa, epa!', '{a}, ¿y {pa}? Ustedes {estadoA}. {b}, mejor no armemos una novela. 🤭'],
    ['🍿 Se viene el chisme', '{a}, acordate de que vos y {pa} {estadoA}. {b}, ese capítulo tendrá que esperar.'],
    ['💌 Corazón ocupado', '{a}, tu historia es con {pa}; ustedes {estadoA}. {b}, mejor dejamos el corazón tranquilo.'],
    ['🧉 Pará un poquito', '{a}, {pa} y vos {estadoA}. {b}, vamos a dejar los enredos para las novelas.'],
    ['🤭 Un detalle nomás', '{a}, vos y {pa} {estadoA}. {b}, mejor que ese detalle quede para otro momento.'],
    ['💞 Primero lo primero', '{a}, {pa} ya comparte una historia con vos: ustedes {estadoA}. {b}, todo a su tiempo.'],
    ['😅 Casi, casi', '{a}, no te olvides de que con {pa} {estadoA}. {b}, acá no hace falta agregar otro capítulo.']
  ],
  objetivo: [
    ['👀 Ojo por ahí', '{a}, {b} y {pb} {estadoB}. Mejor respetemos esa historia. 🤍'],
    ['🍿 Hay una historia escrita', '{a}, el corazón de {b} ya comparte una historia con {pb}; los dos {estadoB}.'],
    ['🤭 Epa, despacito', '{a}, antes de seguir: {b} y {pb} {estadoB}. Acá mejor dejamos las cosas como están.'],
    ['💌 Corazón ocupado', '{a}, {b} está en una relación con {pb}. Los dos {estadoB}. Cada corazón tiene su historia.'],
    ['🧉 Pausa para el mate', '{a}, {b} y {pb} {estadoB}. No hace falta que se arme una novela.'],
    ['🌷 Todo a su tiempo', '{a}, {b} comparte esta etapa con {pb}; los dos {estadoB}. Mejor respetar sus tiempos.'],
    ['🎬 Otro capítulo será', '{a}, {b} y {pb} {estadoB}. Esta escena no necesita otro protagonista.']
  ],
  ambos: [
    ['🍿 ¡Dos historias, un chisme!', '{a} y {pa} {estadoA}, mientras que {b} y {pb} {estadoB}. Cada quien con su historia, ¿sí? 🤭'],
    ['👀 ¡Epa, los dos!', '{a}, vos con {pa} {estadoA}. Y {b}, vos con {pb} {estadoB}. No me armen una novela de cuatro protagonistas.'],
    ['🎬 Cambio de guion', '{a} ❤️ {pa}: {estadoA}.\n{b} ❤️ {pb}: {estadoB}.\nMejor seguimos cada historia por su lado.'],
    ['🧉 Mucho movimiento', '{a} y {pa} {estadoA}; {b} y {pb} {estadoB}. Que alguien prepare el mate, pero sin enredos.'],
    ['🤭 Corazones ocupados', '{a}, tu historia es con {pa} y {estadoA}. {b}, la tuya es con {pb} y {estadoB}. Vamos sin cruzar los capítulos.'],
    ['💞 Cada historia a su ritmo', '{a} y {pa} {estadoA}. {b} y {pb} {estadoB}. Que cada pareja siga escribiendo su historia.'],
    ['😅 ¡Un segundo!', '{a}, acordate de {pa}; ustedes {estadoA}. {b}, vos y {pb} {estadoB}. ¡Mejor sin enredos!']
  ]
}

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
// Las etiquetas y el arreglo mentions siempre nacen del MISMO JID.
// En un grupo se utiliza su identidad real (LID o PN según metadata).
// Fuera del grupo se prefiere el PN verificado; jamás se transforma un LID en PN.
const tagGlobal = jid => {
  const id=normalizarId(jid)
  return id?'@'+id.split('@')[0]:'esa persona'
}
function modoGrupo(value){
  const mode=String(value||'').toLowerCase()
  return mode==='lid'?'lid':mode==='pn'?'s.whatsapp.net':''
}
function jidMencion(refs,member=null,mode=''){
  const verified=comprobar(idsUnicos(refs,idsParticipante(member)))
  const actual=jidParticipante(member)
  if(member&&actual){
    const domain=modoGrupo(mode)
    // Si conocemos el modo de direccionamiento, elegir un alias confirmado
    // del mismo participante; de lo contrario conservar su ID real.
    return (domain&&verified.find(j=>j.endsWith('@'+domain)))||actual
  }
  return verified.find(j=>j.endsWith('@s.whatsapp.net'))||
    verified.find(j=>j.endsWith('@lid'))||null
}
function jidVisible(db,key,miembros,mode=''){
  const r=clavesRegistro(db,[key])
  return jidMencion(r.ids,participante(miembros,r.ids),mode)
}
function visibleMentions(text, ids) {
  const all=idsUnicos(ids)
  const byTag=new Map()
  for(const jid of all){
    const token=tagGlobal(jid)
    if(!byTag.has(token))byTag.set(token,[])
    byTag.get(token).push(jid)
  }
  const found=[]
  for(const [token,jids] of byTag){
    // Un mismo token numérico que identifica dos cuentas distintas es ambiguo.
    // No enviar menciones equivocadas por coincidencia de dígitos.
    if(jids.length===1&&new RegExp('(^|[^\\w@])'+token+'(?![0-9])').test(text))found.push(jids[0])
  }
  return found
}
async function sendSafe(conn, chat, data) {
  // No reintentar automáticamente un envío ambiguo: podría duplicar el mensaje.
  const ok=await limitado(async()=>{await conn.sendMessage(chat,data);return true},12000)
  if(!ok)log('envío', 'sin confirmación; no se reintentó')
  return ok===true
}
async function enviar(conn, chat, title, body, ids = []) {
  const text = title ? '*'+title+'*\n\n'+body : body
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
async function relacionResuelta(conn,db,key,miembros){
  if(!key||!db[key]?.pareja)return null
  const alt=await identidadSocial(conn,miembros,db,[db[key].pareja])
  const partner=registro(db,alt,false)
  if(partner.row)recordar(db,partner.row,idsUnicos(partner.key,partner.ids,alt.ids))
  return relacionGrupo(db,key,miembros)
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
// Se usa tanto para propuestas nuevas y detalles románticos como para
// propuestas antiguas cuya aceptación ya no es posible.
function avisoParejasOcupadas(conn,chat,mode,members,autor,objetivo){
  const lock=chat+':'+(autor.ids.find(j=>j.endsWith('@s.whatsapp.net'))||autor.jid)
  if(runtime.alerts.has(lock))return
  runtime.alerts.set(lock,true)
  const aId=jidMencion(autor.ids,autor.miembro,mode)
  const bId=jidMencion(objetivo.ids,objetivo.miembro,mode)
  const a=tagGlobal(aId),b=tagGlobal(bId)
  return async()=>{
    // Volver a leer las relaciones y su privacidad justo antes de notificar.
    // Si cambiaron entre la orden y el envío, nunca etiquetar a una expareja.
    const datos=await runtime.dbMutex.runExclusive(async()=>{
      const live=await leerParejas()
      const ra=registro(live,autor,false),rb=registro(live,objetivo,false)
      const actual=await relacionResuelta(conn,live,ra.key,members)
      const other=await relacionResuelta(conn,live,rb.key,members)
      const ocupadoA=Boolean(actual&&actual.b!==rb.key)
      const ocupadoB=Boolean(other&&other.b!==ra.key)
      if(!ocupadoA&&!ocupadoB)return {cambio:true}
      const obtener=async(r,ocupado)=>{
        if(!ocupado||!r||parejaPrivada(live,r))return null
        const p=await identidadSocial(conn,members,live,clavesRegistro(live,[r.b]).ids)
        if(registro(live,p,false).key!==r.b)return null
        const jid=jidMencion(p.ids,p.miembro,mode)
        if(!jid||intersecta(p.ids,autor.ids)||intersecta(p.ids,objetivo.ids))return null
        return {jid,refsA:clavesRegistro(live,[r.a]).ids,
          refsB:clavesRegistro(live,[r.b]).ids,casados:r.casados}
      }
      const [pa,pb]=await Promise.all([obtener(actual,ocupadoA),obtener(other,ocupadoB)])
      return {pa,pb}
    })
    if(datos.cambio)return enviar(conn,chat,'🤍 Un momento',a+' y '+b+', las cosas cambiaron. Intenten de nuevo.',[aId,bId])
    // Revalidar privacidad después de recuperar alias, por si cambió en otro plugin.
    const perfil=await perfilFresco()
    const publico=p=>p&&!privacidad(p.refsA,'relaciones',perfil)&&!privacidad(p.refsB,'relaciones',perfil)?p:null
    const pa=publico(datos.pa),pb=publico(datos.pb)
    if(!pa&&!pb)return enviar(conn,chat,'🤍 Un momento',a+' y '+b+', ese detalle no está disponible entre ustedes.',[aId,bId])
    const tipo=pa&&pb?'ambos':pa?'autor':'objetivo'
    const [title,template]=variar(AVISOS_PAREJA[tipo],lock+':'+tipo)
    const tags={a,b,pa:tagGlobal(pa?.jid),pb:tagGlobal(pb?.jid),
      estadoA:pa?.casados?'están casados':'ya son pareja',
      estadoB:pb?.casados?'están casados':'ya son pareja'}
    const body=template.replace(/\{(a|b|pa|pb|estadoA|estadoB)\}/g,(_,k)=>tags[k])
    return enviar(conn,chat,title,body,[aId,bId,pa?.jid,pb?.jid])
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
let fuenteTexto = 'sans-serif', fuenteNegrita = 'sans-serif', fuenteEmoji = ''
function registrarFuentes(canvas) {
  if(fuentes)return
  fuentes=true
  const fonts=canvas.GlobalFonts
  if(!fonts)return
  function registrar(file,alias) {
    try {return Boolean(fs.existsSync(file)&&fonts.registerFromPath(path.resolve(file),alias))}catch{return false}
  }
  const familias=()=>{
    try{
      let f=fonts.families
      if(Buffer.isBuffer(f)||typeof f==='string')f=JSON.parse(String(f))
      return Array.isArray(f)?f.map(x=>x.family).filter(Boolean):[]
    }catch{return []}
  }
  function registrarTexto(peso,alias,alternativas) {
    try{
      const file=require.resolve('@fontsource/roboto/files/roboto-latin-'+peso+'-normal.woff2')
      if(registrar(file,alias))return alias
    }catch{}
    for(const file of alternativas)if(registrar(file,alias))return alias
    const names=familias()
    return ['Roboto','DejaVu Sans','Liberation Sans','Arial','Noto Sans'].find(f=>names.includes(f))||'sans-serif'
  }
  fuenteTexto=registrarTexto('400','Love Regular',[
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf'
  ])
  fuenteNegrita=registrarTexto('700','Love Bold',[
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf'
  ])
  const posibles=[
    'NotoColorEmoji.ttf','NotoColorEmoji9.ttf','notocoloremoji9.ttf',
    'fonts/NotoColorEmoji.ttf','fonts/NotoColorEmoji9.ttf','fonts/notocoloremoji9.ttf',
    'src/fonts/NotoColorEmoji.ttf','src/NotoColorEmoji.ttf','lib/NotoColorEmoji.ttf',
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
  ]
  for(const file of posibles){
    if(registrar(file,'Love Emoji')){fuenteEmoji='Love Emoji';break}
  }
  if(!fuenteEmoji)fuenteEmoji=['Noto Color Emoji','Segoe UI Emoji','Apple Color Emoji'].find(x=>familias().includes(x))||''
  emojiDisponible=Boolean(fuenteEmoji)
}
function textoCanvas(value) {
  const str=String(value??'').replace(/[\u0000-\u001F\u007F]/g,' ').trim()
  return emojiDisponible?str:(str.replace(emojiRegex(),'').trim()||'Usuario')
}
// No use una fuente emoji para texto normal: algunos builds de Canvas
// eligen esa fuente para toda la frase y desaparecen las letras.
const segmentadorTarjeta=new Intl.Segmenter('es',{granularity:'grapheme'})
function textfit(ctx,value,x,y,max,size,color,weight='400',align='left') {
  const str=textoCanvas(value)
  const parts=[...segmentadorTarjeta.segment(str)].map(s=>s.segment)
  function runs(chars,n) {
    const out=[]
    for(const t of chars){
      const emoji=emojiDisponible&&emojiRegex().test(t)
      const family=emoji?fuenteEmoji:(weight==='700'?fuenteNegrita:fuenteTexto)
      const font=(emoji?'400':weight)+' '+n+'px '+(family==='sans-serif'?family:'"'+family+'"')
      if(out.length&&out.at(-1).font===font)out.at(-1).text+=t
      else out.push({font,text:t})
    }
    let total=0
    for(const r of out){ctx.font=r.font;r.width=ctx.measureText(r.text).width;total+=r.width}
    return {out,total}
  }
  let n=size,chars=parts.slice(),layout=runs(chars,n)
  while(n>15&&layout.total>max){n--;layout=runs(chars,n)}
  if(layout.total>max){
    while(chars.length&&runs([...chars,'…'],n).total>max)chars.pop()
    layout=runs([...chars,'…'],n)
  }
  ctx.textBaseline='middle'
  ctx.textAlign='left'
  ctx.fillStyle=color
  let offset=x-(align==='center'?layout.total/2:align==='right'?layout.total:0)
  for(const r of layout.out){ctx.font=r.font;ctx.fillText(r.text,offset,y);offset+=r.width}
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
  ctx.fillStyle='#EED9DC';ctx.fillRect(x-radius,y-radius,radius*2,radius*2)
  if(img)ctx.drawImage(img,x-radius,y-radius,radius*2,radius*2)
  else {
    const initials=[...name.trim().split(/\s+/).slice(0,2)].map(v=>[...v][0]||'').join('').toUpperCase()||'U'
    textfit(ctx,initials,x,y,155,62,'#80344D','700','center')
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
  const accent=r.casados?'#96651F':'#A33E60'
  const bg=ctx.createLinearGradient(0,0,1000,1080)
  bg.addColorStop(0,'#FFF9F5');bg.addColorStop(.55,'#FCEFF1');bg.addColorStop(1,'#FFF6EF')
  ctx.fillStyle=bg;ctx.fillRect(0,0,1000,1080)
  ctx.strokeStyle='#E5C7CB';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(24,24,952,1032,28);ctx.stroke()
  textfit(ctx,'Juntos, a su manera',500,61,850,24,accent,'400','center')
  textfit(ctx,'Nuestra historia',500,112,870,47,'#422638','700','center')
  avatar(ctx,fa,300,247,na,accent);avatar(ctx,fb,700,247,nb,accent)
  // Corazón vectorial dibujado directamente, no depende de fuentes emoji.
  ctx.save();ctx.translate(500,248);ctx.fillStyle=accent;ctx.beginPath()
  ctx.moveTo(0,24);ctx.bezierCurveTo(-80,-23,-32,-60,0,-27);ctx.bezierCurveTo(32,-60,80,-23,0,24);ctx.fill();ctx.restore()
  textfit(ctx,na,300,365,380,32,'#422638','700','center')
  textfit(ctx,nb,700,365,380,32,'#422638','700','center')
  rounded(ctx,240,408,520,54,27,'#F0DADD')
  textfit(ctx,(r.casados?'CASADOS':'NOVIOS')+'  ·  '+stats.nivel.titulo.replace(/^\S+\s+/,''),500,435,485,25,accent,'700','center')
  const values=[
    ['Tiempo juntos (días)',stats.dias===null?'Sin fecha':stats.dias],
    ['Puntos de amor',stats.amor.toLocaleString('es-UY')],
    ['Detalles juntos',stats.act.toLocaleString('es-UY')],
    ['Racha activa',stats.racha+(stats.racha===1?' día':' días')]
  ]
  values.forEach(([label,val],i)=>{
    const x=65+(i%2)*450,y=492+Math.floor(i/2)*132
    rounded(ctx,x,y,420,112,19,'#FFFDFC')
    textfit(ctx,label,x+23,y+27,374,20,accent,'700')
    textfit(ctx,val,x+23,y+73,374,38,'#422638','700')
  })
  rounded(ctx,65,765,870,142,20,'#FFFDFC')
  const next=stats.nivel.siguiente
  textfit(ctx,next?'Próximo nivel: '+next[1].replace(/^\S+\s+/,''):'¡Nivel máximo!',90,798,820,23,accent,'700')
  rounded(ctx,90,830,820,19,9,'#F0DADD')
  const w=820*stats.nivel.progreso
  if(w>0)rounded(ctx,90,830,w,19,Math.min(9,w/2),accent)
  textfit(ctx,next?'Faltan '+Math.max(0,next[0]-stats.amor).toLocaleString('es-UY')+' puntos':'¡Una historia inolvidable!',90,879,820,22,'#66424E')
  textfit(ctx,'Desde '+fechaTexto(stats.fecha)+'  ·  '+stats.logros.length+(stats.logros.length===1?' logro':' logros'),500,955,850,24,'#66424E','700','center')
  textfit(ctx,'Cada detalle escribe una página de su historia.',500,1014,850,24,'#805D6A','400','center')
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
    // Avisos automáticos también recuperan equivalencias si cambió el
    // direccionamiento del grupo desde que se guardó la relación.
    const [ia,ib]=await Promise.all([
      identidadSocial(conn,members,db,aa.ids),identidadSocial(conn,members,db,bb.ids)
    ])
    const pa=ia.miembro,pb=ib.miembro
    if(!pa||!pb||pa===pb||intersecta(ia.ids,ib.ids))return null
    if(registro(db,ia,false).key!==r.a||registro(db,ib,false).key!==r.b)return null
    const a=jidMencion(ia.ids,pa),b=jidMencion(ib.ids,pb)
    if(!a||!b)return null
    recordar(db,r.u,idsUnicos(aa.ids,ia.ids))
    recordar(db,r.v,idsUnicos(bb.ids,ib.ids))
    if(parejaPrivada(db,r))return null
    let title,body
    if(turno){
      const h=escena(turno.inicial?HISTORIAS.aviso:RECORDATORIOS[turno.turno],c.group+':aviso:'+turno.turno,tagGlobal(a),tagGlobal(b))
      title=h.titulo;body=h.cuerpo+'\n\n💍 *.casarse* si quieren dar ese paso'
      turno.hechos.add(turno.turno)
      for(const u of [r.u,r.v])Object.assign(u,{avisoCasarseEnviado:true,avisoCasarseEnviadoEn:now,avisosCasarseDia:turno.dia,avisosCasarseTurnos:[...turno.hechos]})
    }else{
      title='💗 Un día especial'
      body=tagGlobal(a)+' ❤️ '+tagGlobal(b)
    }
    if(aniv){
      body+='\n\n💗 Hoy cumplen '+aniv+' juntos. ¡Que sigan compartiendo momentos lindos!'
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
const NO_CHANGE='Tu relación sigue igual.'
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
  const reply=(txt)=>()=>enviar(conn,m.chat,'',txt)
  const {members,s:autorVerificado}=preflight
  const mode=extra.groupMetadata?.addressingMode||m.key?.addressingMode||''
  if(!autorVerificado.jid)return reply('No pude reconocerte. Intentá de nuevo.')
  const dueños=propietarios()
  // Privilegios sólo a partir de los datos del mensaje y metadatos, no el grafo social.
  const ownerDirecto=autorVerificado.ids.some(id=>dueños.includes(id))
  const owner=ownerDirecto||extra.isOwner===true||extra.isROwner===true
  if(['casarlos','listapareja','clearship'].includes(command)&&!owner)return reply('🔒 No tenés permiso para usar este comando.')
  if(command==='casarlos'&&!ownerDirecto)return reply('🔒 No pude confirmar que tengas permiso.')

  const db=await leerParejas(), original=JSON.stringify(db), now=Date.now()
  const s=await identidadSocial(conn,members,db,autorVerificado.ids)
  const result=registro(db,s,false)
  let sender=result.key
  // Para alias persistentes, sólo guardar correspondencias verificadas.
  if(sender)recordar(db,db[sender],idsUnicos(sender,result.ids,s.ids))
  const idOf=(key)=>jidVisible(db,key,members,mode)
  const tag=(key)=>tagGlobal(idOf(key))
  const responder=(title,body,keys=[])=>{
    const ids=keys.map(idOf)
    return ()=>enviar(conn,m.chat,title,body,ids)
  }
  const historia=(type,a,b,detail='')=>{
    const ids=[idOf(a),idOf(b)]
    const h=escena(HISTORIAS[type],m.chat+':'+type,tagGlobal(ids[0]),tagGlobal(ids[1]))
    return ()=>enviar(conn,m.chat,h.titulo,h.cuerpo+(detail?'\n\n'+detail:''),ids)
  }
  const propuesta=(type,a,b,kind,token,detail)=>{
    const ids=[idOf(a),idOf(b)]
    const h=escena(HISTORIAS[type],m.chat+':'+type,tagGlobal(ids[0]),tagGlobal(ids[1]))
    return ()=>responderPropuesta(conn,m.chat,db,b,kind,token,h.titulo,h.cuerpo+'\n\n'+detail,ids)
  }
  if(command==='menuparejas')return reply(
    '💞 *Nuestra historia*\n\n💌 *Noviazgo*\n'+prefix+'pareja @usuario\n'+prefix+'aceptar · '+prefix+'rechazar\n'+prefix+'relacion · '+prefix+'terminar\n\n'+
    '💍 *Matrimonio*\n'+prefix+'casarse · '+prefix+'si · '+prefix+'no\n'+prefix+'divorciar\n\n'+
    '💕 *Detalles de amor*\n'+ACTIONS.map(x=>prefix+x+' @usuario').join('\n')+
    '\n\n📌 También podés citar un mensaje.\n📄 '+prefix+'relacion texto — sin imagen.'+
    (owner?'\n\n🔑 *Administración*\n'+prefix+'casarlos @usuario1 @usuario2\n'+prefix+'listapareja\n'+prefix+'clearship confirmar':''))
  if(command==='clearship'){
    if(text.toLowerCase()!=='confirmar')return reply('⚠️ Todas las parejas volverán a estar solteras. Si querés continuar, usá *'+prefix+'clearship confirmar*.')
    const n=Object.values(db).filter(u=>u.pareja).length
    for(const u of Object.values(db))reset(u)
    await guardarDB(db)
    return reply('🤍 Se reiniciaron todas las relaciones.\nPersonas que tenían pareja: '+n)
  }
  if(command==='listapareja'){
    const pairs=new Set(),rows=[]
    let novios=0,casados=0,privadas=0,dudosas=0
    // Obtener sólo equivalencias verificadas del repositorio local de Baileys.
    // Limitar consultas paralelas para listados grandes; conservar LID si no hay PN.
    const pendientes=[]
    for(const [key,row] of Object.entries(db)){
      if(!row.pareja)continue
      try{
        const refs=clavesRegistro(db,[key]).ids
        if(refs.length===1&&!participante(members,refs))pendientes.push({key,refs})
      }catch{}
    }
    const resolverLista=new PQueue({concurrency:4})
    await Promise.all(pendientes.slice(0,24).map(({key,refs})=>resolverLista.add(async()=>{
      try{
        const who=await identidadSocial(conn,members,db,refs)
        if(who.ids.length>1&&registro(db,who,false).key===key)recordar(db,db[key],idsUnicos(key,who.ids))
      }catch(e){log('mención de lista',e)}
    })))
    const jidLista=key=>jidVisible(db,key,members,mode)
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
            (st.dias===null?'Sin fecha':st.dias+' días')+'\n'+st.nivel.titulo
        })
      }catch(e){dudosas++;log('lista de parejas',e)}
    }
    const summary='💑 Novios: '+novios+'\n💍 Casados: '+casados+'\n🔒 Relaciones privadas: '+privadas+(dudosas?'\nAlgunas relaciones no están disponibles ('+dudosas+').':'')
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
          return reply('🔒 Algunas relaciones ahora son privadas. Volvé a consultar.')()
        }
        const title='💞 Parejas'+(pages.length>1?' · '+(i+1)+'/'+pages.length:'')
        // Los dos JID van en mentions aunque no sean participantes.
        // visibleMentions verifica que cada JID corresponda al @ visible.
        if(!await enviar(conn,m.chat,title,part.body,idsUnicos(part.ids)))return
      }
    }
  }

  if(command==='casarlos'){
    if(!members.length)return reply('No pude saber quiénes están en el grupo. Intentá más tarde.')
    const ms=menciones(m)
    if(ms.length>2)return reply('Usá '+prefix+'casarlos @usuario1 @usuario2.')
    const a=await identidadSocial(conn,members,db,ms.length?refsMencion(m,0):citar(m))
    if(!a.miembro)return reply('Mencioná o citá a uno de los novios del grupo.')
    const ra=registro(db,a,false)
    if(!ra.key)return reply('Esa persona todavía no tiene pareja.')
    recordar(db,ra.row,idsUnicos(ra.key,ra.ids,a.ids))
    const b=await identidadSocial(conn,members,db,ms.length===2?refsMencion(m,1):[ra.row.pareja])
    if(!b.miembro)return reply('No encuentro a los dos novios en este grupo.')
    const rb=registro(db,b,false)
    if(!rb.key||ra.key===rb.key)return reply('Primero tienen que ser novios.')
    recordar(db,rb.row,idsUnicos(rb.key,rb.ids,b.ids))
    const r=relacion(db,ra.key)
    if(!r||r.b!==rb.key)return reply('Tienen que ser pareja para casarse.')
    if(r.casados)return reply('💍 Ya están casados.')
    for(const u of [r.u,r.v]){u.estado='casados';u.matrimonioFecha=now;limpiarPropuestas(u)}
    evento(r,'Matrimonio',now);await guardarDB(db)
    return historia('si',r.a,r.b)
  }

  // Resolver ambos extremos de la relación antes de comparar objetivos.
  const actual=await relacionResuelta(conn,db,sender,members)
  if(command==='terminar'||command==='divorciar'){
    if(!actual)return reply('💔 Todavía no tenés pareja.')
    const refs=refsObjetivo(m)
    if(refs.length){
      const chosen=await identidadSocial(conn,members,db,refs)
      const bot=await identidad(conn,members,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid')))
      if(!intersecta(clavesRegistro(db,[actual.b]).ids,chosen.ids)&&
        !(menciones(m).length===0&&(m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true||intersecta(chosen.ids,bot.ids))))return reply('👀 Esa persona no es tu pareja.')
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
    if(parejaPrivada(db,actual))return reply('🔒 Esta historia es privada.')
    const st=datosRelacion(actual),n=st.nivel.siguiente
    const a=idOf(actual.a),b=idOf(actual.b)
    const body=[
      tagGlobal(a)+' ❤️ '+tagGlobal(b),
      actual.casados?'💍 *Casados*':'💑 *Novios*',
      '🏅 '+st.nivel.titulo,
      '',
      '📅 Desde: '+fechaTexto(st.fecha),
      '⏳ Juntos: '+(st.fecha?tiempo(now-st.fecha):'Sin fecha'),
      ...(actual.casados?['💍 Matrimonio: '+fechaTexto(actual.u.matrimonioFecha||actual.v.matrimonioFecha)]:[]),
      '❤️ Amor: *'+st.amor.toLocaleString('es-UY')+' puntos*',
      '💬 Interacciones compartidas: '+st.act,
      '• '+tagGlobal(a)+': '+st.personalA+' detalles\n• '+tagGlobal(b)+': '+st.personalB+' detalles',
      '🔥 Racha: '+st.racha+' días · Récord: '+st.mejor,
      '🏆 Logros: '+(st.logros.length?st.logros.slice(-4).join(' · '):'Por desbloquear'),
      ...(n?['📈 '+n[1]+' — faltan '+Math.max(0,n[0]-st.amor)+' pts']:['👑 Rango máximo alcanzado']),
      ...(!actual.casados&&st.fecha?[(owner||now-st.fecha>=TRES_DIAS)?'💒 Ya pueden casarse.':'💍 Para casarse faltan: '+tiempo(TRES_DIAS-(now-st.fecha))]:[]),
      ...(st.historial.length?['\n📖 *Últimos momentos*',...st.historial.slice(-3).reverse().filter(e=>object(e)&&typeof e.tipo==='string').map(e=>'• '+fechaTexto(e.fecha)+' — '+e.tipo)]:[]),
      '_Cada detalle cuenta._'
    ].join('\n')
    return async()=>{
      const antes=await perfilFresco()
      if(parejaPrivada(db,actual,antes))return reply('🔒 Esta historia es privada.')()
      if(CONFIG.tarjetas&&!/^texto(?:\s|$)/i.test(text)){
        try{
          const photoA=privado(db,actual.a,'foto',antes),photoB=privado(db,actual.b,'foto',antes)
          const image=await tarjeta(conn,db,actual,a,b,st,photoA,photoB)
          const despues=await perfilFresco()
          if(parejaPrivada(db,actual,despues))return reply('🔒 Esta historia es privada.')()
          if(image&&privado(db,actual.a,'foto',despues)===photoA&&privado(db,actual.b,'foto',despues)===photoB){
            return sendSafe(conn,m.chat,{image,caption:'💞 *Nuestra historia*\n\n'+body,mentions:visibleMentions(body,[a,b])})
          }
        }catch(e){log('tarjeta',e)}
      }
      if(parejaPrivada(db,actual,await perfilFresco()))return reply('🔒 Esta historia es privada.')()
      return enviar(conn,m.chat,'💞 Nuestra historia',body,[a,b])
    }
  }
  if(command==='pareja'||ACTIONS.includes(command)){
    const refs=refsObjetivo(m)
    const who=refs.length?await identidadSocial(conn,members,db,refs):null
    if(!who?.miembro)return reply('Mencioná o citá a una persona que esté en este grupo.')
    if(intersecta(s.ids,who.ids))return reply('😂 Para esto necesitás otra persona.')
    if(intersecta(who.ids,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid'))))return reply('🤭 Elegí a otra persona.')
    const tr=registro(db,who,false)
    if(tr.row)recordar(db,tr.row,idsUnicos(tr.key,tr.ids,who.ids))
    const targetKey=tr.key
    const other=await relacionResuelta(conn,db,targetKey,members)
    const autorOcupado=Boolean(actual&&actual.b!==targetKey)
    const objetivoOcupado=Boolean(other&&other.b!==sender)
    if(autorOcupado||objetivoOcupado){
      if(!CONFIG.alertasRomanticas)return reply('Ese corazón ya tiene pareja.')
      return avisoParejasOcupadas(conn,m.chat,mode,members,s,who)
    }
    if(command==='pareja'){
      if(actual||other){
        const aId=jidMencion(s.ids,s.miembro,mode),bId=jidMencion(who.ids,who.miembro,mode)
        return async()=>{
          const perfil=await perfilFresco()
          const privado=(actual&&parejaPrivada(db,actual,perfil))||(other&&parejaPrivada(db,other,perfil))
          return enviar(conn,m.chat,privado?'🤍 Un momento':'💞 Ya están juntos',
            tagGlobal(aId)+' y '+tagGlobal(bId)+(privado?', ese detalle no está disponible.':', ya tienen una historia juntos.'),[aId,bId])
        }
      }
      const a=registro(db,s,true),b=registro(db,who,true)
      if(a.key===b.key)return reply('No podés enviarte una propuesta.')
      recordar(db,a.row,idsUnicos(a.key,a.ids,s.ids));recordar(db,b.row,idsUnicos(b.key,b.ids,who.ids))
      if(b.row.propuesta&&!expirada(b.row,'propuestaFecha',now)){
        return reply('💌 Esa persona ya tiene una propuesta. Dale tiempo para responder.')
      }
      // Una sola propuesta saliente activa por persona.
      for(const row of Object.values(db))if(row.propuesta&&intersecta(clavesRegistro(db,[row.propuesta]).ids,a.ids)&&!expirada(row,'propuestaFecha',now)){
        return reply('💌 Ya hiciste una propuesta. Esperá su respuesta.')
      }
      const token=randomUUID()
      Object.assign(b.row,{propuesta:a.key,propuestaFecha:now,propuestaGrupo:m.chat,propuestaId:token,propuestaMensajeId:null})
      await guardarDB(db)
      return propuesta('propuesta',a.key,b.key,'propuesta',token,'💗 *'+prefix+'aceptar* — Sí, quiero\n🤍 *'+prefix+'rechazar* — No, gracias\n_Tenés 24 horas para responder._')
    }
    if(!actual||actual.b!==targetKey)return reply('💞 Ese detalle es para tu pareja. Primero tienen que ser novios.')
    const remaining=CONFIG.cooldownRomantico-(now-integer(actual.u.ultimoRomantico))
    if(!owner&&remaining>0)return reply('⏳ Un poquito de paciencia. Esperá '+Math.ceil(remaining/1000)+' s antes de otro detalle.')
    const stats=sumarAccion(actual,command,ACCIONES[command].puntos,now)
    await guardarDB(db)
    const h=escena(ESCENAS[command],m.chat+':'+command,tag(actual.a),tag(actual.b))
    return responder(h.titulo,h.cuerpo+'\n\n❤️ +'+ACCIONES[command].puntos+' puntos · '+stats.amor+' acumulados' +
      ' · '+stats.act+' detalles juntos'+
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
    if(!proposer.miembro||!pr.key||pr.key===sender)return reply('No encuentro a quien te hizo la propuesta en este grupo.')
    recordar(db,pr.row,idsUnicos(pr.key,pr.ids,proposer.ids))
    if(!await respuestaCorrecta(conn,m,members,db,pr.ids,u.propuestaMensajeId)){
      return reply('💌 Esa respuesta no corresponde a tu propuesta. Citá la propuesta o mencioná a quien te la hizo.')
    }
    if(command==='rechazar'){limpiarNoviazgo(u);await guardarDB(db);return historia('rechazar',sender,pr.key)}
    if(u.pareja||pr.row.pareja){
      limpiarNoviazgo(u)
      await guardarDB(db)
      if(CONFIG.alertasRomanticas)return avisoParejasOcupadas(conn,m.chat,mode,members,s,proposer)
      return reply('Uno de los dos ya tiene pareja.')
    }
    // Crear relación nueva sin borrar aliases ni campos ajenos.
    retirarPropuestasSalientes(db,[sender,pr.key])
    for(const [row,ref] of [[u,pr.key],[pr.row,sender]]){
      reset(row);row.pareja=ref;row.estado='novios';row.relacionFecha=now;row.grupoRelacion=m.chat
    }
    const r=relacion(db,sender);evento(r,'Inicio del noviazgo',now);await guardarDB(db)
    return historia('aceptar',sender,pr.key,'💍 En '+CONFIG.diasMatrimonio+' días podrán casarse, si quieren.')
  }
  if(command==='casarse'){
    if(!actual)return reply('Primero necesitás tener pareja.')
    if(actual.casados)return reply('💍 Ya están casados.')
    const date=timestamp(actual.u.relacionFecha)||timestamp(actual.v.relacionFecha)
    if(!date)return reply('No pude encontrar cuándo empezó su noviazgo.')
    if(!owner&&now-date<TRES_DIAS)return reply('💍 Para casarse faltan: '+tiempo(TRES_DIAS-(now-date)))
    const member=participante(members,clavesRegistro(db,[actual.b]).ids)
    if(!member)return reply('Tu pareja debe estar en este grupo para recibir la propuesta.')
    const refs=refsObjetivo(m)
    if(refs.length){
      const chosen=await identidadSocial(conn,members,db,refs)
      const bot=await identidad(conn,members,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid')))
      if(!intersecta(chosen.ids,clavesRegistro(db,[actual.b]).ids)&&
        !(menciones(m).length===0&&(m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true||intersecta(chosen.ids,bot.ids))))return reply('👀 Esa persona no es tu pareja.')
    }
    const b=actual.v
    if(actual.u.propuestaMatrimonio&&!expirada(actual.u,'propuestaMatrimonioFecha',now))return reply('Ya recibiste una propuesta. Respondé con '+prefix+'si o '+prefix+'no.')
    if(b.propuestaMatrimonio&&!expirada(b,'propuestaMatrimonioFecha',now))return reply('💍 Ya hay una propuesta de matrimonio esperando respuesta.')
    const token=randomUUID()
    Object.assign(b,{propuestaMatrimonio:sender,propuestaMatrimonioFecha:now,propuestaMatrimonioGrupo:m.chat,propuestaMatrimonioId:token,propuestaMatrimonioMensajeId:null})
    await guardarDB(db)
    return propuesta('casarse',sender,actual.b,'propuestaMatrimonio',token,'❤️ *'+prefix+'si* — Sí, acepto\n🤍 *'+prefix+'no* — No, gracias\n_Tenés 24 horas para responder._')
  }
  if(command==='si'||command==='no'){
    if(!sender||!db[sender].propuestaMatrimonio)return reply('💍 No tenés propuestas de matrimonio pendientes.')
    const u=db[sender]
    if(expirada(u,'propuestaMatrimonioFecha',now)){limpiarMatrimonio(u);await guardarDB(db);return reply('⏳ La propuesta venció.')}
    if(u.propuestaMatrimonioGrupo&&u.propuestaMatrimonioGrupo!==m.chat)return reply('Respondé donde recibiste la propuesta.')
    if(!actual||actual.casados||!destinatarioCoincide(clavesRegistro(db,[actual.b]),u.propuestaMatrimonio)){
      limpiarMatrimonio(u);await guardarDB(db);return reply('🤍 Esa propuesta ya no está disponible.')
    }
    if(!await respuestaCorrecta(conn,m,members,db,clavesRegistro(db,[actual.b]).ids,u.propuestaMatrimonioMensajeId)){
      return reply('💍 Esa respuesta no corresponde a tu propuesta de matrimonio.')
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
    if(command!=='casarlos'&&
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
    const identity=/identidad|duplicados|recíproca|contradictoria|cita de otro grupo/i.test(detail)
    const message=/duplicados/i.test(detail)
      ? 'No pude confirmar de quién se trata. '+NO_CHANGE
      : identity?'No pude reconocer bien a las personas de esta relación. '+NO_CHANGE:'Ups, algo salió mal. Probá nuevamente.'
    await enviar(conn,m.chat,'',message).catch(err=>log('respuesta',err))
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
logger.info('PAREJAS ULTRA V3.8 cargado')
if(global.conn?.sendMessage)activarReloj(global.conn)
export default handler
