// 📂 plugins/hermanos.js
// 🤝 HERMANDAD ULTRA V3.3 — IDENTITY SYNC
// Node.js 24 · ESM · Baileys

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
  maxHermanos: 3, duracionPropuesta: 3*86400000, cooldown: 60000,
  zonaHoraria: 'America/Montevideo', maxCola: 40, maxFotosBytes: 3*1024*1024,
  timeout: 3500, maxPropuestas: 20, frasesAleatorias: true
}
const DIA = 86400000
const FILE = path.join('./database', 'hermanos.json')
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
const logger = pino({ name: 'HERMANOS V3.3', level: 'info' })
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
// Snapshot de la lectura protegida: jamás guardar una versión obsoleta detectada.
const snapshots = new WeakMap()
async function leerHermanos() {
  const raw = await fs.promises.readFile(FILE, 'utf8')
  const db = validarDB(raw)
  snapshots.set(db, raw)
  await prepararContextoSocial(db)
  return db
}
async function guardarDB(db) {
  const previo = snapshots.get(db)
  if (typeof previo !== 'string') throw new Error('Transacción de hermandad sin snapshot')
  const nuevo = JSON.stringify(db, null, 2)
  if (nuevo === previo) return
  validarDB(nuevo)
  const actual = await fs.promises.readFile(FILE, 'utf8')
  validarDB(actual)
  if (actual !== previo) throw new Error('La base de hermandades cambió durante la operación')
  await writeFileAtomic(FILE + '.bak', actual, { mode: 0o600 })
  if (await fs.promises.readFile(FILE, 'utf8') !== previo) {
    throw new Error('La base de hermandades cambió antes del guardado')
  }
  await writeFileAtomic(FILE, nuevo, { mode: 0o600 })
  snapshots.set(db, nuevo)
}

const KEY = Symbol.for('whatsapp-bot.hermanos.v3.runtime')
const runtime = globalThis[KEY] || (globalThis[KEY] = {
  queue: new PQueue({ concurrency: 3 }), mapping: new WeakMap(),
  phrases: new LRUCache({max:3000,ttl:86400000}),
  messages: new LRUCache({max:10000,ttl:600000})
})
// Misma exclusión mutua y cola para todas las recargas del plugin.
if (!runtime.dbMutex) runtime.dbMutex = new Mutex()
// La cola exterior permite paralelismo entre grupos; el mutex de la BD sigue siendo único.
runtime.queue.concurrency = 3
if (!runtime.chatJobs) runtime.chatJobs = new Map()
if (!Number.isSafeInteger(runtime.pendingJobs)) runtime.pendingJobs = 0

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
  const [parejas,perfil] = await Promise.all([
    leerSocial(path.join('./database','parejas.json')),
    perfilFresco()
  ])
  perfilSnapshots.set(db,perfil)
  socialIndexes.set(db,construirGrafo([
    [parejas.data,'aliases'],[db,'aliases'],[perfil.data,'privacyAliases']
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
const ESCENAS = {

  // 🫂 ABRAZOS

  abrazohermano: [

    [
      '🫂 Un abrazo de verdad',
      '{a} le dio a {b} un abrazo de esos que levantan el ánimo.'
    ],
    [
      '🧸 Abrazo de oso',
      '{a} recibió a {b} con un abrazo gigante. ¡Casi se escucha crujir la espalda!'
    ],
    [
      '🌧️ Después de un día largo',
      '{a} le ofreció un abrazo a {b} y un rato para conversar.'
    ],
    [
      '😂 Ataque de cariño',
      '{a} y {b} terminaron riéndose en medio de un abrazo.'
    ],
    [
      '🧉 Entre mates',
      '{a} dejó el termo a un lado y le dio un abrazo a {b}.'
    ],
    [
      '🤍 Sin decir nada',
      '{a} acompañó a {b} con un abrazo tranquilo.'
    ],
    [
      '🥳 ¡Qué alegría!',
      '{a} celebró una buena noticia de {b} con un abrazo enorme.'
    ],
    [
      '🍿 Pausa en la película',
      '{a} y {b} compartieron un abrazo antes de seguir mirando la peli.'
    ],
    [
      '🏠 Qué lindo verte',
      '{a} saludó a {b} con los brazos abiertos.'
    ],
    [
      '💙 Familia elegida',
      '{a} le recordó a {b} con un abrazo que la amistad también es familia.'
    ]
  ],

  // 🛡️ PROTEGER

  proteger: [

    [
      '🛡️ Estoy de tu lado',
      '{a} acompañó a {b} para que no tuviera que afrontar un problema en soledad.'
    ],
    [
      '☔ Paraguas para dos',
      '{a} compartió su paraguas con {b} cuando empezó a llover.'
    ],
    [
      '🤝 Cuenta conmigo',
      '{a} ayudó a {b} a resolver una situación complicada.'
    ],
    [
      '🧥 Abrigo prestado',
      '{a} le prestó su campera a {b} para combatir el frío.'
    ],
    [
      '🎮 Compañero de misión',
      '{a} cubrió a {b} durante una partida cooperativa.'
    ],
    [
      '🧉 Consejo entre mates',
      '{a} escuchó a {b} y le ofreció una mano.'
    ],
    [
      '🚌 Hasta casa',
      '{a} acompañó a {b} hasta la parada del ómnibus.'
    ],
    [
      '🧰 Al rescate',
      '{a} ayudó a {b} cuando un arreglo salió mal.'
    ],
    [
      '💙 Un buen equipo',
      '{a} defendió con respeto la opinión de {b}.'
    ],
    [
      '🌟 No estás solo',
      '{a} le recordó a {b} que puede pedir ayuda cuando la necesite.'
    ]
  ],

  // 🤜 CHOCAR PUÑOS

  chocarhermano: [

    [
      '🤜🤛 ¡Tremendo equipo!',
      '{a} chocó los puños con {b}. ¡Misión cumplida!'
    ],
    [
      '🏆 Dúo imparable',
      '{a} y {b} celebraron una victoria con un choque de puños.'
    ],
    [
      '😂 Saludo secreto',
      '{a} y {b} inventaron un saludo y se olvidaron de la mitad.'
    ],
    [
      '🎮 ¡GG!',
      '{a} chocó los puños con {b} después de una buena partida.'
    ],
    [
      '⚡ Conexión instantánea',
      '{a} y {b} chocaron los puños justo al mismo tiempo.'
    ],
    [
      '😎 Pacto de hermanos',
      '{a} y {b} sellaron un plan para la próxima aventura.'
    ],
    [
      '🍕 Objetivo cumplido',
      '{a} chocó los puños con {b} después de elegir qué comer.'
    ],
    [
      '🙌 ¡Eso salió bien!',
      '{a} felicitó a {b} con un choque de puños.'
    ],
    [
      '🎬 Escena épica',
      '{a} y {b} hicieron un saludo de película en cámara lenta.'
    ],
    [
      '💥 Choque legendario',
      '{a} y {b} celebraron su amistad con un choque de puños.'
    ]
  ],

  // 🏋️ ENTRENAMIENTO

  entrenarhermano: [

    [
      '🏋️ Un entrenamiento en equipo',
      '{a} y {b} se animaron a entrenar juntos, cada quien a su ritmo.'
    ],
    [
      '🏃 Carrera amistosa',
      '{a} salió a trotar con {b}. La meta era disfrutar del paseo.'
    ],
    [
      '⚽ Fútbol de barrio',
      '{a} y {b} practicaron pases y terminaron muertos de risa.'
    ],
    [
      '🚲 Dos ruedas',
      '{a} y {b} salieron a pedalear y se ganaron una buena merienda.'
    ],
    [
      '🧘 Día de recuperación',
      '{a} y {b} hicieron estiramientos suaves después de entrenar.'
    ],
    [
      '🏀 Tiros al aro',
      '{a} y {b} practicaron lanzamientos. ¡Hasta los fallos fueron divertidos!'
    ],
    [
      '💪 Una más',
      '{a} animó a {b} a completar su rutina sin excederse.'
    ],
    [
      '🥊 Entrenamiento sin pelea',
      '{a} y {b} practicaron movimientos de boxeo al aire.'
    ],
    [
      '🌳 Aire libre',
      '{a} invitó a {b} a caminar por el parque.'
    ],
    [
      '🎯 Pequeños logros',
      '{a} y {b} celebraron haber completado su entrenamiento.'
    ]
  ],

  // 💌 PROPUESTAS DE HERMANDAD

  hermano: [

    [
      '💌 Familia que se elige',
      '{a} quiere sumar a {b} a sus aventuras. ¿Te gustaría que fueran hermanos?'
    ],
    [
      '🤝 ¿Hacemos equipo?',
      '{a} le propone a {b} una hermandad llena de risas, confianza y buenas historias.'
    ],
    [
      '🧉 Un mate más en la mesa',
      '{a} quiere que {b} forme parte de su familia de amigos.'
    ],
    [
      '🎮 Compañeros de aventuras',
      '{a} le pregunta a {b}: «¿Querés ser mi hermano?»'
    ]
  ],

  // 🎉 ACEPTAR HERMANDAD

  aceptarhermano: [

    [
      '🎉 ¡Ahora son hermanos!',
      '{a} y {b} se eligieron como familia. ¡Que empiecen las aventuras!'
    ],
    [
      '💙 Hermanos de corazón',
      '{a} 🤝 {b}\nNo hace falta compartir apellido para compartir grandes momentos.'
    ],
    [
      '🍕 ¡Hay que festejar!',
      '{a} y {b} ya son hermanos. ¿Quién trae la pizza?'
    ],
    [
      '📖 Un nuevo capítulo',
      '{a} y {b} empiezan una historia de amistad y complicidad.'
    ]
  ],

  // 🤍 RECHAZAR PROPUESTAS

  rechazarhermano: [

    [
      '🤍 Una decisión sincera',
      '{a} no aceptó la propuesta de {b}. No pasa nada: cada quien elige.'
    ],
    [
      '🌷 Con respeto',
      '{a} prefirió no formar una hermandad con {b}.'
    ]
  ],

  // 💔 TERMINAR HERMANDAD

  romperhermandad: [

    [
      '🍂 Caminos distintos',
      '{a} decidió terminar su hermandad con {b}. Que ambos sigan su camino con respeto.'
    ],
    [
      '📖 Un capítulo termina',
      '{a} puso fin a su hermandad con {b}. Las demás amistades siguen igual.'
    ]
  ]
}

// ============================================================
// 🏆 PUNTOS POR ACCIÓN
// ============================================================

const PUNTOS = {
  abrazohermano: 5,
  proteger: 10,
  chocarhermano: 7,
  entrenarhermano: 15
}

// ============================================================
// 🎲 ESCENAS SIN REPETICIÓN INMEDIATA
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

const nuevoUsuario = () => ({
  hermanos: [], propuestas: [], nivel: 0, interacciones: 0,
  cooldown: 0, hermandadFecha: null, aliases: [],
  vinculos: {}, iniciadas: 0, recibidas: 0, logrosHermandad: []
})
const RANGOS = [[0,'👶 Hermanos Nuevos'],[30,'🙂 Hermanos Cercanos'],[60,'🤝 Hermanos Reales'],
  [120,'💪 Hermanos Fuertes'],[200,'🔥 Hermanos Legendarios'],[300,'👑 Hermanos Supremos']]
function rango(n) {
  const i=RANGOS.findLastIndex(([v])=>n>=v)
  return {titulo:RANGOS[Math.max(0,i)][1],min:RANGOS[Math.max(0,i)][0],next:RANGOS[i+1]||null}
}
function refBro(v) {
  return normalizarId(object(v)?v.jid||v.id||v.hermano||v.usuario:v)
}
function migrar(row) {
  if(!object(row))throw new Error('Registro de hermandad inválido')
  if(!Array.isArray(row.hermanos))row.hermanos=row.hermano?[row.hermano]:[]
  // No inventar fechas antiguas: una propuesta sin fecha válida se considera vencida.
  if(!Array.isArray(row.propuestas))row.propuestas=row.propuesta?[{de:row.propuesta,fecha:row.propuestaFecha}]:[]
  row.hermanos=[...new Set(row.hermanos.map(refBro).filter(Boolean))]
  row.propuestas=row.propuestas.map(p=>object(p)?{...p,de:refBro(p.de),fecha:timestamp(p.fecha)}:{de:refBro(p),fecha:null}).filter(p=>p.de)
  for(const field of ['nivel','interacciones','cooldown','iniciadas','recibidas']){
    if(row[field]!==undefined&&row[field]!==null&&
      ((typeof row[field]!=='number'&&typeof row[field]!=='string')||String(row[field]).trim()===''||
       !Number.isSafeInteger(Number(row[field]))||Number(row[field])<0)) {
      // No sustituir un dato corrupto por cero.
      if(['nivel','interacciones'].includes(field))throw new Error('Contador personal de hermandad inválido: '+field)
    }
    row[field]=integer(row[field])
  }
  row.hermandadFecha=timestamp(row.hermandadFecha)
  row.aliases=Array.isArray(row.aliases)?row.aliases:[]
  row.vinculos=object(row.vinculos)?row.vinculos:{}
  row.logrosHermandad=Array.isArray(row.logrosHermandad)?row.logrosHermandad.filter(v=>typeof v==='string'):[]
  delete row.hermano;delete row.propuesta;delete row.propuestaFecha
  return row
}
function equivalentes(db,a,b) {
  const aa=clavesRegistro(db,[a]).ids,bb=clavesRegistro(db,[b]).ids
  return intersecta(aa,bb)
}
function refsHermanos(row) {
  const v=Array.isArray(row?.hermanos)?row.hermanos:row?.hermano?[row.hermano]:[]
  return v.map(refBro).filter(Boolean)
}
function hermanos(db,key) {
  const input=refsHermanos(db[key]),seen=new Set(),rows=[]
  const ownIds=clavesRegistro(db,[key]).ids
  for(const ref of input){
    const found=clavesRegistro(db,[ref])
    if(intersecta(ownIds,found.ids)||found.ids.some(id=>seen.has(id)))continue
    for(const id of found.ids)seen.add(id)
    const other=found.key||ref
    const reciprocal=Boolean(found.key&&refsHermanos(db[found.key]).some(v=>equivalentes(db,v,key)))
    rows.push({key:other,reciprocal,ids:found.ids})
  }
  return rows
}
function vinculoKey(db,row,other) {
  const keys=Object.keys(object(row.vinculos)?row.vinculos:{})
    .filter(v=>equivalentes(db,v,other))
  if(keys.length>1)throw new Error('Estadísticas de vínculo duplicadas')
  return keys[0]||null
}
function linkStats(db,a,b) {
  const u=db[a],v=db[b]
  if(!u||!v)return null
  const ka=vinculoKey(db,u,b),kb=vinculoKey(db,v,a)
  const x=ka?u.vinculos[ka]:null,y=kb?v.vinculos[kb]:null
  if(!object(x)&&!object(y))return null
  const rows=[x,y].filter(object)
  for(const row of rows)for(const campo of ['interacciones','puntos','racha','mejorRacha']){
    const valor=row[campo]
    if(valor!==undefined&&valor!==null&&(
      (typeof valor!=='number'&&typeof valor!=='string')||String(valor).trim()===''||
      !Number.isSafeInteger(Number(valor))||Number(valor)<0
    ))throw new Error('Contador del vínculo inválido: '+campo)
  }
  // Son dos copias del mismo vínculo: jamás sumar ambos registros.
  const max=k=>Math.max(0,...rows.map(r=>integer(r[k])))
  const dates=rows.map(r=>timestamp(r.desde)).filter(n=>n!==null)
  const last=rows.map(r=>r.ultimaActividadDia).filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1)||null
  const diff=last?diferenciaDias(last,calendario().dia):null
  const streak=last?Math.max(0,...rows.filter(r=>r.ultimaActividadDia===last).map(r=>integer(r.racha))):0
  return {desde:dates.length?Math.min(...dates):null,interacciones:max('interacciones'),puntos:max('puntos'),
    ultimaActividadDia:last,racha:diff!==null&&diff>=0&&diff<=1?streak:0,
    mejorRacha:Math.max(max('mejorRacha'),max('racha'))}
}
function saveLink(db,a,b,stats) {
  for(const [key,other] of [[a,b],[b,a]]){
    const row=migrar(db[key]),old=vinculoKey(db,row,other)
    if(old&&old!==other)delete row.vinculos[old]
    row.vinculos[other]={...stats}
  }
}
function dropLink(db,a,b) {
  const row=migrar(db[a]),key=vinculoKey(db,row,b)
  if(key)delete row.vinculos[key]
}
function sumarVinculo(db,a,b,points,now) {
  const old=linkStats(db,a,b)||{desde:null,interacciones:0,puntos:0,racha:0,mejorRacha:0,ultimaActividadDia:null}
  const day=calendario(now).dia
  const diff=old.ultimaActividadDia?diferenciaDias(old.ultimaActividadDia,day):null
  const streak=diff===0?Math.max(1,old.racha):diff===1?add(old.racha,1):1
  const next={desde:old.desde,interacciones:add(old.interacciones,1),puntos:add(old.puntos,points),
    racha:streak,mejorRacha:Math.max(old.mejorRacha,streak),ultimaActividadDia:day}
  saveLink(db,a,b,next)
  return next
}
function actualizarLogros(row) {
  const list=new Set(row.logrosHermandad),newOnes=[]
  for(const [ok,label] of [
    [row.interacciones>=1,'🤝 Primer encuentro'],[row.interacciones>=25,'💙 25 interacciones'],
    [row.interacciones>=100,'🏆 100 interacciones'],[row.nivel>=120,'💪 Hermandad fuerte'],
    [row.nivel>=300,'👑 Hermandad suprema']]){
    if(ok&&!list.has(label)){list.add(label);newOnes.push(label)}
  }
  row.logrosHermandad=[...list]
  return newOnes
}
function propuestasVigentes(row,now){
  return row.propuestas.filter(p=>p.fecha!==null&&now>=p.fecha&&now-p.fecha<=CONFIG.duracionPropuesta)
}
function quitarPropuesta(db,row,other){
  row.propuestas=row.propuestas.filter(p=>!equivalentes(db,p.de,other))
}
const COMANDOS=['hermano','aceptarhermano','rechazarhermano','romperhermandad','verhermano','relacionhermano','mishermanos','propuestashermano',
  'abrazohermano','proteger','chocarhermano','entrenarhermano','tophermanos','listahermanos','clearbro']
const ADMIN=['tophermanos','listahermanos','clearbro']

async function tarjetaHermandad(conn,db,key,rows,miembros,photoHidden) {
  const canvas=await modulo('@napi-rs/canvas')
  if(!canvas?.createCanvas)return null
  registrarFuentes(canvas)
  const u=migrar(db[key]),jid=jidVisible(db,key,miembros)
  const [na,photo,...names]=await Promise.all([nombre(conn,jid),photoHidden?null:foto(conn,jid,clavesRegistro(db,[key]).ids,canvas),
    ...rows.map(r=>nombre(conn,jidVisible(db,r.key,miembros)))])
  const surface=canvas.createCanvas(1000,1060),ctx=surface.getContext('2d'),accent='#7CD5FF'
  const gradient=ctx.createLinearGradient(0,0,1000,1060)
  gradient.addColorStop(0,'#0D1B35');gradient.addColorStop(1,'#172C4A')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1000,1060)
  ctx.strokeStyle='#365779';ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(24,24,952,1012,28);ctx.stroke()
  textfit(ctx,'WHATSAPP-BOT',500,62,850,24,accent,'700','center')
  textfit(ctx,'HERMANDAD ULTRA',500,108,850,43,'#EFF9FF','700','center')
  avatar(ctx,photo,500,245,na,accent)
  textfit(ctx,na,500,357,870,36,'#FFFFFF','700','center')
  const rank=rango(u.nivel)
  textfit(ctx,rank.titulo.replace(/^\S+\s+/,''),500,403,870,29,accent,'700','center')
  for(const [i,[label,value]] of [['PUNTOS PERSONALES',u.nivel],['INTERACCIONES',u.interacciones],['VÍNCULOS',hermanos(db,key).length+'/'+CONFIG.maxHermanos]].entries()){
    const x=48+i*305
    rounded(ctx,x,447,294,110,18,'#203653')
    textfit(ctx,label,x+17,474,260,20,accent,'700')
    textfit(ctx,value,x+17,519,260,37,'#FFFFFF','700')
  }
  const next=rank.next
  rounded(ctx,48,579,904,96,18,'#203653')
  textfit(ctx,next?'PRÓXIMO RANGO: '+next[1].replace(/^\S+\s+/,''):'RANGO MÁXIMO ALCANZADO',71,606,860,22,accent,'700')
  rounded(ctx,71,632,856,14,7,'#122238')
  const prog=next?(u.nivel-rank.min)/(next[0]-rank.min):1,w=Math.max(0,Math.min(1,prog))*856
  if(w>0)rounded(ctx,71,632,w,14,Math.min(7,w/2),accent)
  textfit(ctx,'HERMANOS REGISTRADOS',64,706,850,21,accent,'700')
  if(!rows.length)textfit(ctx,'Sin hermanos registrados',64,766,860,28,'#E5F5FF')
  rows.slice(0,3).forEach((r,i)=>{
    const y=733+i*79
    rounded(ctx,55,y,890,66,14,'#203653')
    textfit(ctx,names[i],75,y+22,560,25,'#FFFFFF','700')
    const st=r.reciprocal?linkStats(db,key,r.key):null
    textfit(ctx,r.reciprocal?(st?st.interacciones+(st.interacciones===1?' interacción':' interacciones')+' · '+st.puntos+' pts · racha '+st.racha+'d':'Sin historial por vínculo'):'Vínculo sin verificar',75,y+47,850,19,'#AADFFF')
  })
  textfit(ctx,'Desde '+fechaTexto(u.hermandadFecha)+' · '+u.logrosHermandad.length+(u.logrosHermandad.length===1?' logro':' logros'),500,1004,850,22,'#BBDDFF','400','center')
  return surface.toBuffer('image/png')
}

async function ejecutar(m,extra,preflight) {
  const conn=extra.conn,cmd=String(extra.command||'').toLowerCase(),p=extra.usedPrefix||'.'
  const text=String(extra.text??(Array.isArray(extra.args)?extra.args.join(' '):'')).trim()
  const reply=body=>()=>enviar(conn,m.chat,'🤝 Hermandad',body)
  const {miembros,s:autorVerificado}=preflight
  if(!autorVerificado.jid)return reply('No pude identificarte.')
  const owner=extra.isOwner===true||extra.isROwner===true||autorVerificado.ids.some(x=>propietarios().includes(x))
  if(ADMIN.includes(cmd)&&!owner)return reply('🔒 Comando exclusivo de los dueños.')
  const db=await leerHermanos(),initial=JSON.stringify(db),now=Date.now()
  const s=await identidadSocial(conn,miembros,db,autorVerificado.ids)
  const userRecord=registro(db,s,false)
  let uid=userRecord.key
  if(uid)recordar(db,migrar(db[uid]),idsUnicos(uid,userRecord.ids,s.ids))
  const idOf=k=>jidVisible(db,k,miembros),tag=k=>tagGlobal(idOf(k))
  const send=(title,body,keys=[])=>{
    const ids=keys.map(idOf)
    return ()=>enviar(conn,m.chat,title,body,ids)
  }
  const scene=(type,a,b,details='')=>{
    const [title,body]=variar(ESCENAS[type],m.chat+':'+type)
    return send(title,body.replace(/\{([ab])\}/g,(_,k)=>k==='a'?tag(a):tag(b))+(details?'\n\n'+details:''),[a,b])
  }
  const commit=async()=>{if(JSON.stringify(db)!==initial)await guardarDB(db)}
  if(cmd==='clearbro'){
    if(text.toLowerCase()!=='confirmar')return reply('⚠️ Esto reinicia hermandades, propuestas, niveles e interacciones.\nConfirmá con *'+p+'clearbro confirmar*.')
    for(const u of Object.values(db)){const aliases=Array.isArray(u.aliases)?u.aliases:[];Object.assign(u,nuevoUsuario(),{aliases});delete u.hermano;delete u.propuesta;delete u.propuestaFecha}
    await guardarDB(db);return reply('🧹 Hermandades reiniciadas. Se guardó la copia anterior.')
  }
  if(cmd==='tophermanos'||cmd==='listahermanos'){
    const pairs=[],seen=new Set()
    let privateCount=0,unverified=0
    for(const key of Object.keys(db)){
      let rows
      try{rows=hermanos(db,key)}catch(e){unverified++;continue}
      for(const r of rows){
        const k=[key,r.key].sort().join('|');if(seen.has(k))continue;seen.add(k)
        if(!r.reciprocal){unverified++;continue}
        if(privado(db,key,'relaciones')||privado(db,r.key,'relaciones')){privateCount++;continue}
        try{pairs.push({a:key,b:r.key,stats:linkStats(db,key,r.key)})}catch(e){unverified++}
      }
    }
    const top=cmd==='tophermanos'
    if(top)pairs.sort((a,b)=>(b.stats?.interacciones??-1)-(a.stats?.interacciones??-1)||(b.stats?.puntos??-1)-(a.stats?.puntos??-1))
    const shown=top?pairs.slice(0,10):pairs
    const summary='👥 Vínculos visibles: '+pairs.length+'\n🔒 Privados: '+privateCount+'\n⚠️ Sin verificar: '+unverified
    const body=summary+'\n\n'+(shown.map((r,i)=>
      '*'+(i+1)+'.* '+tag(r.a)+' 🤝 '+tag(r.b)+'\n'+(r.stats?'🎮 '+r.stats.interacciones+' interacciones del vínculo · '+r.stats.puntos+' pts conjuntos':'📊 Sin historial por vínculo desde V3.0')).join('\n\n')||'No hay vínculos para mostrar.')
    const ids=shown.flatMap(r=>[r.a,r.b]).filter(k=>participante(miembros,clavesRegistro(db,[k]).ids)).map(idOf)
    return async()=>{
      const perfil=await perfilFresco()
      if(!perfil.valido||shown.some(r=>privado(db,r.a,'relaciones',perfil)||privado(db,r.b,'relaciones',perfil)))return reply('🔒 La privacidad cambió. Consultá nuevamente.')()
      if(body.length>3800)return sendSafe(conn,m.chat,{document:Buffer.from(body.replace(/\*/g,'')),mimetype:'text/plain',fileName:'hermandades.txt',caption:'🤝 *HERMANDADES*\n\n'+summary})
      return enviar(conn,m.chat,top?'🏆 TOP HERMANDADES':'🤝 HERMANDADES',body,ids)
    }
  }
  const refs=['mishermanos','propuestashermano'].includes(cmd)?[]:refsObjetivo(m)
  const who=refs.length?await identidadSocial(conn,miembros,db,refs):null
  const botIds=idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid'))
  const qid=m.quoted?.key?.id||m.quoted?.id||ctxs(m).find(c=>c.stanzaId)?.stanzaId
  // El ID persistido identifica el anuncio de una propuesta vigente,
  // incluso cuando el bot llega citado por el otro dominio PN/LID.
  const receiptMatch=Boolean(qid&&uid&&['aceptarhermano','rechazarhermano'].includes(cmd)&&
    propuestasVigentes(migrar(db[uid]),now).some(x=>x.mensajeId===qid&&(!x.grupo||x.grupo===m.chat)))
  const quotedBot=Boolean(qid&&menciones(m).length===0&&(
    receiptMatch||m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true||
    (who&&intersecta(who.ids,botIds))
  ))
  const tr=who&&!quotedBot?registro(db,who,false):{key:null,row:null,ids:[]}
  if(tr.row)recordar(db,migrar(tr.row),idsUnicos(tr.key,tr.ids,who.ids))
  const target=tr.key
  if(cmd==='mishermanos'||cmd==='verhermano'||cmd==='relacionhermano'){
    if(cmd!=='mishermanos'&&refs.length&&!quotedBot&&!target)return reply('Esa persona no tiene registro de hermandad.')
    const key=cmd==='mishermanos'?uid:target||uid
    if(!key)return reply('Todavía no hay hermanos registrados.')
    const u=migrar(db[key]),rows=hermanos(db,key)
    if(privado(db,key,'relaciones'))return reply('🔒 Los datos de hermandad son privados.')
    const visible=rows.filter(r=>!privado(db,r.key,'relaciones'))
    const rank=rango(u.nivel)
    const lines=[
      '👤 '+tag(key),'💪 *Nivel personal:* '+u.nivel+' pts','🏅 '+rank.titulo,
      '🎮 *Interacciones totales:* '+u.interacciones,
      '📅 Desde: '+fechaTexto(u.hermandadFecha),
      '👥 Hermanos registrados: '+rows.length+'/'+CONFIG.maxHermanos,
      ...(rank.next?['📈 Próximo rango: '+rank.next[1]+' · faltan '+Math.max(0,rank.next[0]-u.nivel)+' pts']:['👑 Rango máximo alcanzado']),
      '\n*Hermanos*',
      ...visible.map((r,i)=>{
        const st=r.reciprocal?linkStats(db,key,r.key):null
        return (i+1)+'. '+tag(r.key)+'\n'+(r.reciprocal?(st?'   🎮 '+st.interacciones+' interacciones · '+st.puntos+' pts del vínculo\n   🔥 Racha: '+st.racha+'d · Récord: '+st.mejorRacha+'d':'   Sin historial por vínculo'):'   ⚠️ Vínculo sin verificar')
      }),
      ...(rows.length&&!visible.length?['🔒 Vínculos privados.']:[]),
      ...(rows.length===0?['Todavía no tiene hermanos.']:[]),
      ...(rows.length>visible.length?['🔒 '+(rows.length-visible.length)+' vínculo(s) privado(s)']:[]),
      ...(u.logrosHermandad.length?['\n🏆 '+u.logrosHermandad.slice(-4).join(' · ')]:[]),
      '\n_El nivel y las interacciones totales incluyen la actividad anterior. El historial de cada vínculo se registra desde la V3.0._'
    ]
    const body=lines.join('\n')
    await commit()
    return async()=>{
      const verifica=async()=>{
        const perfil=await perfilFresco()
        return {perfil,ok:!privado(db,key,'relaciones',perfil)&&visible.every(r=>!privado(db,r.key,'relaciones',perfil))}
      }
      const antes=await verifica()
      if(!antes.ok)return reply('🔒 La privacidad cambió. Consultá nuevamente.')()
      if(cmd==='relacionhermano'&&!/^texto(?:\s|$)/i.test(text)){
        try{
          const photoHidden=privado(db,key,'foto',antes.perfil)
          const image=await tarjetaHermandad(conn,db,key,visible,miembros,photoHidden)
          const despues=await verifica()
          if(!despues.ok)return reply('🔒 La privacidad cambió. Consultá nuevamente.')()
          if(image&&privado(db,key,'foto',despues.perfil)===photoHidden)return sendSafe(conn,m.chat,{image,caption:'🤝 *HERMANDAD ULTRA*\n\n'+body,mentions:visibleMentions(body,[idOf(key),...visible.map(r=>idOf(r.key))])})
        }catch(e){log('tarjeta',e)}
        if(!(await verifica()).ok)return reply('🔒 La privacidad cambió. Consultá nuevamente.')()
      }
      return send('🤝 HERMANDAD ULTRA',body,[key,...visible.map(r=>r.key)])()
    }
  }
  if(cmd==='hermano'){
    if(!who?.miembro||quotedBot||intersecta(who.ids,botIds))return reply('Mencioná o citá a un miembro del grupo (no al bot).')
    if(intersecta(s.ids,who.ids))return reply('😂 Necesitás otra persona.')
    const a=registro(db,s,true),b=registro(db,who,true)
    if(a.key===b.key)return reply('No podés ser tu propio hermano.')
    const u=migrar(a.row),v=migrar(b.row)
    recordar(db,u,idsUnicos(a.key,a.ids,s.ids));recordar(db,v,idsUnicos(b.key,b.ids,who.ids))
    if(hermanos(db,a.key).some(r=>equivalentes(db,r.key,b.key))||hermanos(db,b.key).some(r=>equivalentes(db,r.key,a.key)))return reply('Ya existe un vínculo registrado entre ustedes.')
    if(hermanos(db,a.key).length>=CONFIG.maxHermanos||hermanos(db,b.key).length>=CONFIG.maxHermanos)return reply('Uno de los dos ya tiene tres hermanos.')
    v.propuestas=propuestasVigentes(v,now)
    if(v.propuestas.some(x=>equivalentes(db,x.de,a.key)))return reply('⏳ Ya le enviaste una propuesta.')
    if(v.propuestas.length>=CONFIG.maxPropuestas)return reply('Esa persona tiene demasiadas propuestas pendientes.')
    const proposal={de:a.key,fecha:now,grupo:m.chat,idPropuesta:randomUUID()}
    v.propuestas.push(proposal);await guardarDB(db)
    const [title,body]=variar(ESCENAS.hermano,m.chat+':hermano')
    const message='*'+title+'*\n\n'+body.replace(/\{([ab])\}/g,(_,k)=>k==='a'?tag(a.key):tag(b.key))+
      '\n\n✅ *'+p+'aceptarhermano*\n🤍 *'+p+'rechazarhermano*\n⏳ Vence en 3 días.'
    const mentions=visibleMentions(message,[idOf(a.key),idOf(b.key)])
    const destinatario=b.key, idPropuesta=proposal.idPropuesta
    return async()=>{
      const receipt=await limitado(()=>conn.sendMessage(m.chat,{text:message,mentions}),12000)
      if(!receipt?.key?.id)return
      // El envío se hace fuera del mutex. Registrar el ID de mensaje en otra
      // transacción fresca: nunca sobrescribir una propuesta nueva o retirada.
      try{
        await runtime.dbMutex.runExclusive(async()=>{
          const actual=await leerHermanos()
          const r=clavesRegistro(actual,[destinatario])
          if(!r.key)return
          const row=actual[r.key]
          const found=Array.isArray(row.propuestas)?row.propuestas.find(x=>x?.idPropuesta===idPropuesta):null
          if(!found||found.mensajeId)return
          found.mensajeId=String(receipt.key.id)
          await guardarDB(actual)
        })
      }catch(e){log('registro de mensaje de propuesta',e)}
    }
  }
  if(!uid)return reply('Todavía no tenés hermanos ni propuestas.')
  const u=migrar(db[uid])
  const previous=u.propuestas.length
  u.propuestas=propuestasVigentes(u,now)
  if(previous!==u.propuestas.length)await guardarDB(db)
  const available=u.propuestas.filter(x=>!x.grupo||x.grupo===m.chat)
  if(cmd==='propuestashermano'){
    if(!available.length)return reply('📭 No tenés propuestas vigentes en este grupo.')
    const body=available.map((x,i)=>(i+1)+'. '+tag(x.de)+' · '+fechaTexto(x.fecha)).join('\n')
    return send('💌 TUS PROPUESTAS',body+'\n\n'+p+'aceptarhermano @usuario\n'+p+'rechazarhermano @usuario',available.map(x=>x.de))
  }
  if(cmd==='aceptarhermano'||cmd==='rechazarhermano'){
    if(!available.length)return reply('📭 No tenés propuestas vigentes en este grupo.')
    let proposal
    if(quotedBot&&qid)proposal=available.find(x=>x.mensajeId===qid)
    if(!proposal&&!quotedBot&&who)proposal=available.find(x=>intersecta(clavesRegistro(db,[x.de]).ids,who.ids))
    if(!proposal&&!refs.length&&!qid&&available.length===1)proposal=available[0]
    if(!proposal)return send('💌 ELEGÍ UNA PROPUESTA',
      available.map((x,i)=>(i+1)+'. '+tag(x.de)).join('\n')+'\n\nMencioná o citá a la persona correcta.',available.map(x=>x.de))
    const ir=await identidadSocial(conn,miembros,db,[proposal.de]),a=registro(db,ir,false)
    if(!ir.miembro||!a.key||a.key===uid)return reply('No pude verificar al autor de la propuesta en este grupo.')
    const v=migrar(a.row);recordar(db,v,idsUnicos(a.key,a.ids,ir.ids))
    if(cmd==='rechazarhermano'){quitarPropuesta(db,u,a.key);await guardarDB(db);return scene(cmd,uid,a.key)}
    const rows=hermanos(db,uid),otherRows=hermanos(db,a.key)
    if(rows.some(r=>equivalentes(db,r.key,a.key))||otherRows.some(r=>equivalentes(db,r.key,uid)))return reply('Ya existe una hermandad registrada. No se duplicó.')
    if(rows.length>=CONFIG.maxHermanos||otherRows.length>=CONFIG.maxHermanos)return reply('Uno de los dos alcanzó el máximo de tres hermanos.')
    u.hermanos.push(a.key);v.hermanos.push(uid)
    if(!u.hermandadFecha)u.hermandadFecha=now
    if(!v.hermandadFecha)v.hermandadFecha=now
    quitarPropuesta(db,u,a.key);quitarPropuesta(db,v,uid)
    saveLink(db,uid,a.key,{desde:now,interacciones:0,puntos:0,racha:0,mejorRacha:0,ultimaActividadDia:null})
    await guardarDB(db)
    return scene(cmd,uid,a.key,'👥 '+tag(uid)+': '+hermanos(db,uid).length+'/3\n👥 '+tag(a.key)+': '+hermanos(db,a.key).length+'/3\n📅 Desde: '+fechaTexto(now))
  }
  if(cmd==='romperhermandad'||own(PUNTOS,cmd)){
    const rows=hermanos(db,uid)
    if(!rows.length)return reply('Todavía no tenés hermanos. Usá '+p+'hermano @usuario.')
    const r=who&&!quotedBot?rows.find(r=>intersecta(r.ids,who.ids)):!refs.length&&!qid&&rows.length===1?rows[0]:null
    if(!r)return send('🤝 ELEGÍ A TU HERMANO',rows.map((r,i)=>(i+1)+'. '+tag(r.key)).join('\n')+'\n\nMencioná o citá a uno de ellos.',rows.map(r=>r.key))
    if(!r.reciprocal)return reply('⚠️ El vínculo no es recíproco. Los registros no fueron modificados.')
    const v=migrar(db[r.key])
    if(cmd==='romperhermandad'){
      u.hermanos=u.hermanos.filter(k=>!equivalentes(db,k,r.key))
      v.hermanos=v.hermanos.filter(k=>!equivalentes(db,k,uid))
      if(!u.hermanos.length)u.hermandadFecha=null
      if(!v.hermanos.length)v.hermandadFecha=null
      dropLink(db,uid,r.key);dropLink(db,r.key,uid)
      quitarPropuesta(db,u,r.key);quitarPropuesta(db,v,uid)
      await guardarDB(db);return scene(cmd,uid,r.key)
    }
    if(!participante(miembros,r.ids))return reply('Tu hermano no está en este grupo.')
    // Mantener cooldown original de 60 segundos.
    const remaining=CONFIG.cooldown-(now-u.cooldown)
    if(remaining>0)return reply('⏳ Esperá '+Math.ceil(remaining/1000)+' segundos.')
    const points=PUNTOS[cmd],half=Math.floor(points/2)
    const oldRank=rango(u.nivel).titulo,oldRankOther=rango(v.nivel).titulo
    u.cooldown=now;u.nivel=add(u.nivel,points);v.nivel=add(v.nivel,half)
    u.interacciones=add(u.interacciones,1);v.interacciones=add(v.interacciones,1)
    u.iniciadas=add(u.iniciadas,1);v.recibidas=add(v.recibidas,1)
    const stats=sumarVinculo(db,uid,r.key,points+half,now)
    const logros=actualizarLogros(u),logrosOther=actualizarLogros(v)
    const rank=rango(u.nivel).titulo,rankOther=rango(v.nivel).titulo
    await guardarDB(db)
    return scene(cmd,uid,r.key,'💪 '+tag(uid)+': +'+points+' puntos\n💙 '+tag(r.key)+': +'+half+' puntos\n\n'+
      '🏅 Nivel personal: '+u.nivel+' pts · '+rank+'\n🎮 Interacciones totales: '+u.interacciones+
      '\n🤝 Este vínculo: '+stats.interacciones+' interacciones · '+stats.puntos+' pts'+
      '\n🔥 Racha: '+stats.racha+'d · Récord: '+stats.mejorRacha+'d'+
      (rank!==oldRank?'\n🎉 '+tag(uid)+' alcanzó '+rank:'')+
      (rankOther!==oldRankOther?'\n🎉 '+tag(r.key)+' alcanzó '+rankOther:'')+
      (logros.length?'\n🏆 '+tag(uid)+': '+logros.join(' · '):'')+
      (logrosOther.length?'\n🏆 '+tag(r.key)+': '+logrosOther.join(' · '):''))
  }
}
const handler=async(m,extra={})=>{
  const conn=extra.conn,cmd=String(extra.command||'').toLowerCase()
  if(!conn?.sendMessage||!grupoValido(m.chat)||!COMANDOS.includes(cmd))return
  const lock=m.key?.id?m.chat+'|'+m.key.id+'|'+cmd:null
  if(lock&&runtime.messages.has(lock))return
  if(runtime.pendingJobs>=CONFIG.maxCola+3)return
  if(lock)runtime.messages.set(lock,true)
  runtime.pendingJobs++
  const anterior=runtime.chatJobs.get(m.chat)||Promise.resolve()
  const tarea=anterior.catch(()=>{}).then(()=>runtime.queue.add(async()=>{
    // Red y metadatos fuera del mutex; los cambios de BD siguen siendo atómicos.
    let miembros=await miembrosDe(conn,m.chat,extra)
    const authorRefs=refsAutor(m)
    const needsTarget=['hermano','aceptarhermano','rechazarhermano','romperhermandad','verhermano','relacionhermano'].includes(cmd)||own(PUNTOS,cmd)
    const targetRefs=needsTarget?refsObjetivo(m):[]
    // Una sola actualización de metadata si los datos previos no
    // identifican al autor o al objetivo de la mención/cita.
    if(miembros.length&&(!participante(miembros,authorRefs)||(targetRefs.length&&!participante(miembros,targetRefs)))){
      const fresh=await miembrosDe(conn,m.chat,{},true)
      if(fresh.length)miembros=fresh
    }
    const s=await identidad(conn,miembros,authorRefs)
    const responder=await runtime.dbMutex.runExclusive(()=>ejecutar(m,extra,{miembros,s}))
    if(typeof responder==='function')await responder()
  }))
  runtime.chatJobs.set(m.chat,tarea)
  try{
    await tarea
  }catch(e){
    log(cmd,e)
    const detail=String(e?.message||'')
    const message=/duplicados/i.test(detail)
      ? 'Encontré dos registros PN/LID de una misma identidad. No los fusioné ni modifiqué para evitar perder hermanos o estadísticas.'
      : 'No pude verificar los registros o completar la acción. No se fusionan identidades automáticamente. Revisá la consola.'
    await enviar(conn,m.chat,'⚠️ Hermandad',message).catch(err=>log('respuesta',err))
  }finally{
    runtime.pendingJobs=Math.max(0,runtime.pendingJobs-1)
    if(runtime.chatJobs.get(m.chat)===tarea)runtime.chatJobs.delete(m.chat)
  }
}
handler.command=/^(hermano|aceptarhermano|rechazarhermano|romperhermandad|verhermano|relacionhermano|mishermanos|propuestashermano|abrazohermano|proteger|chocarhermano|entrenarhermano|tophermanos|listahermanos|clearbro)$/i
handler.help=COMANDOS
handler.tags=['fun','juegos','owner']
handler.group=true
logger.info('HERMANDAD ULTRA V3.3 cargado')
export default handler
