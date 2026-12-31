// 📂 plugins/propietario-kicklid.js
// 🤖 WHATSAPP-BOT — KICKLID V5.0 — PERSISTENCIA SEGURA
// .kc = grupo actual | .ls = grupos configurados
// .unls = liberar | .vls = ver lista | .analizar2 = revisión de bloqueos activos
// Una revisión automática por ingreso confirmado del bot. Sin análisis de arranque ni conciliación periódica.
// Manual: todos los grupos configurados y grupos con bloqueos activos; entrada: solo el grupo de ingreso.
// Base independiente: database/kicklids.json
// Lee pares PN/LID activos de database/blacklist.json, sin copiar bloqueos.
// .analizar2 prioriza el diagnóstico de LID pendientes de BLACKLIST y revisa coincidencias guardadas.
// Sincronización de identidades de BLACKLIST · bloqueos independientes

import fs from 'node:fs'
import path from 'node:path'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { Mutex } from 'async-mutex'
import pino from 'pino' 

const GRUPOS = [
  '120363411879032168@g.us',
  '120363431552029002@g.us',
  '120363414746978056@g.us',
  '120363433317962849@g.us',
  '120363415687056340@g.us',
  '120363415105402232@g.us',
  '120363407332966093@g.us',
  '120363417751589576@g.us',
  '120363415329520797@g.us'
]

const INTERVALO = 1800
const PAUSA_429 = 15 * 60 * 1000
const PAUSA_FILE = path.resolve('./database/kicklids.pause.json')
const PAUSA_BLACKLIST = path.resolve('./database/blacklist.json.pause.json')
const FILE_BLACKLIST = path.resolve('./database/blacklist.json')
const SERVICIO_PENDIENTES = Symbol.for('whatsapp-bot.blacklist.pendientes-lid.v1')
const SERVICIO_LS_PENDIENTES = Symbol.for('whatsapp-bot.blacklist.pendientes-ls.v1')
const SERVICIO_AVISOS = Symbol.for('whatsapp-bot.blacklist.avisos-agrupados.v1')
const MAX_VISIBLES_AVISO = 12
const MAX_LID_PENDIENTES = 30

// Compartir bloqueo y pausa con BLACKLIST V3.7.1.
const KEY = Symbol.for('whatsapp-bot.blacklist.aviso')
if (!globalThis[KEY]) {
  globalThis[KEY] = { busy: false, pausa: 0, ultima: 0, auto: new Map() }
}

const mem = globalThis[KEY]
// Motor compartido: una sola cola de red, cachés acotadas por conexión y
// mutex de escritura. Los dos módulos pueden seguir cargándose por separado.
const MOTOR_KEY = Symbol.for('whatsapp-bot.moderacion.unified.v1')
const motor = globalThis[MOTOR_KEY] || (globalThis[MOTOR_KEY] = {
    cola: new PQueue({ concurrency: 1 }),
    escritura: new Mutex(),
    ultima: 0,
    conexiones: new WeakMap()
})
function estadoMotor(conn) {
    let e = motor.conexiones.get(conn)
    if (!e) {
        e = { metas: new LRUCache({max: 150, ttl: 10000}),
            eliminados: new LRUCache({max: 1500, ttl: 15000}),
            mapeos: new LRUCache({max: 4000, ttl: 120000}),
            versiones: new LRUCache({max: 300, ttl: 120000}),
            pendientes: new Map(), reingresos: new LRUCache({max:300,ttl:120000}), cambios: 0 }
        motor.conexiones.set(conn,e)
    }
    return e
}
function invalidarMotor(conn, chat, reingreso=false) {
    const e=estadoMotor(conn)
    e.metas.delete(chat)
    e.pendientes.delete(chat)
    e.versiones.set(chat,++e.cambios)
    if(reingreso){
        e.reingresos.set(chat,e.cambios)
        for(const key of [...e.eliminados.keys()])if(key.startsWith(chat+'|'))e.eliminados.delete(key)
    }
}
function resetMotor(conn) {
    if(conn) motor.conexiones.delete(conn)
}
async function metaMotor(conn,chat,fresco=false) {
    const e=estadoMotor(conn)
    if(!fresco){
        const c=e.metas.get(chat)
        if(c)return structuredClone(c)
        const enCurso=e.pendientes.get(chat)
        if(enCurso)return structuredClone(await enCurso)
    }
    const tarea=api(async()=>{
        const version=e.versiones.get(chat)||0
        const meta=await lecturaMetaMotor(conn,chat)
        if(!Array.isArray(meta?.participants))throw Error('Participantes no disponibles')
        if((e.versiones.get(chat)||0)===version)e.metas.set(chat,structuredClone(meta))
        else if(fresco)throw Error('Participantes cambiaron durante la consulta')
        return meta
    },fresco?5:0)
    e.pendientes.set(chat,tarea)
    try{return structuredClone(await tarea)}
    finally{if(e.pendientes.get(chat)===tarea)e.pendientes.delete(chat)}
}
async function lecturaMetaMotor(conn,chat){
    let timer
    try{return await Promise.race([
        Promise.resolve().then(()=>conn.groupMetadata(chat)),
        new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo de espera metadata')),10000)})
    ])}finally{clearTimeout(timer)}
}
async function consultarMapaMotor(conn,jid,method,ms=1500,fresco=false){
    const e=estadoMotor(conn),key=method+'|'+jid
    if(!fresco&&e.mapeos.has(key))return e.mapeos.get(key)
    const mapa=conn.signalRepository?.lidMapping
    if(typeof mapa?.[method]!=='function')return null
    let timer
    try{
        const v=await Promise.race([
            Promise.resolve().then(()=>mapa[method](jid)),
            new Promise(r=>{timer=setTimeout(()=>r(null),ms)})
        ])
        // Solo almacenar respuestas directas del repositorio de Baileys.
        // El consumidor valida dominio y contradicciones.
        if(typeof v==='string'&&v)e.mapeos.set(key,v)
        return v
    }finally{clearTimeout(timer)}
}
function clavesRemocion(chat,refs){
    return ids(refs).map(j=>chat+'|'+j)
}
function remocionReciente(conn,chat,refs){
    const e=estadoMotor(conn)
    return clavesRemocion(chat,refs).some(j=>e.eliminados.has(j))
}
function registrarRemocion(conn,chat,refs,entrada){
    invalidarMotor(conn,chat)
    const e=estadoMotor(conn)
    if(entrada!==(e.reingresos.get(chat)||0))return
    for(const key of clavesRemocion(chat,refs))e.eliminados.set(key,true)
}
function respuestaRemocion200(result,refs){
    const rows=Array.isArray(result)?result:[result]
    return rows.length===1&&Number(rows[0]?.status)===200&&
        (!ids(rows[0]?.jid,rows[0]?.id,rows[0]?.participant).length||
          same(ids(rows[0]?.jid,rows[0]?.id,rows[0]?.participant),ids(refs)))
}
async function rotarCopias(file,validar){
    // No recuperar automáticamente copias antiguas: podrían contener
    // bloqueos que ya fueron liberados. Solo historial de recuperación.
    for(const [desde,hasta] of [['.bak.2','.bak.3'],['.bak','.bak.2']]){
        let raw
        try{raw=await fs.promises.readFile(file+desde,'utf8')}
        catch(e){if(e.code==='ENOENT')continue;throw e}
        try{validar(raw)}catch{continue}
        await writeFileAtomic(file+hasta,raw,{mode:0o600,fsync:true})
    }
}

const denegados = new Map()
const sleep = ms => new Promise(r => setTimeout(r, ms))
const blacklistActual = () => globalThis[Symbol.for('whatsapp-bot.blacklist.v44.fast')]
// Si la otra lista está en pausa, respetar su pausa sin modificar sus datos.
const paused = () => Date.now() < Math.max(mem.pausa || 0, blacklistActual()?.pausa || 0)
const log = (...args) => console.warn('[KICKLID V5.0]', ...args)
const rate = e => [
  e, e?.message, e?.status, e?.statusCode, e?.output?.statusCode
].some(x => /(\b429\b|rate[-_ ]?overlimit|rate limit|too many requests)/i.test(String(x || '')))

function leerPausa(file) {
  try {
    const s=JSON.parse(fs.readFileSync(file,'utf8')), ahora=Date.now()
    if(Number.isFinite(s.pausa)&&s.pausa>ahora&&s.pausa<=ahora+3600000)
      mem.pausa=Math.max(mem.pausa||0,s.pausa)
    if(Number.isFinite(s.ultimo429)&&s.ultimo429<=ahora&&s.ultimo429>(mem.ultimo429||0)){
      mem.ultimo429=s.ultimo429
      mem.nivel429=[0,1,2].includes(s.nivel429)?s.nivel429:0
    }
  } catch(e) { if(e.code!=='ENOENT')log('Pausa no verificable:',e.message) }
}
function compartirPausa() {
  const otra=blacklistActual()
  if(!otra)return
  const hasta=Math.max(mem.pausa||0,otra.pausa||0)
  mem.pausa=hasta
  otra.pausa=hasta
  if((mem.ultimo429||0)>(otra.ultimo429||0)){
    otra.ultimo429=mem.ultimo429
    otra.nivel429=mem.nivel429
  }
}
function pause() {
  // No extender indefinidamente la pausa al detectar PAUSA_429 interna.
  if(paused())return
  const ahora=Date.now(), otra=blacklistActual()
  const ultimo=Math.max(mem.ultimo429||0,otra?.ultimo429||0)
  const nivel=ultimo===(otra?.ultimo429||0)?(otra?.nivel429||0):(mem.nivel429||0)
  mem.nivel429=ahora-ultimo<6*3600000?Math.min(2,nivel+1):0
  mem.ultimo429=ahora
  mem.pausa=ahora+PAUSA_429*(2**mem.nivel429)
  compartirPausa()
  const raw=JSON.stringify({pausa:mem.pausa,ultimo429:ahora,nivel429:mem.nivel429})
  try{
    fs.mkdirSync(path.dirname(PAUSA_FILE),{recursive:true})
    writeFileAtomic.sync(PAUSA_FILE,raw,{mode:0o600,fsync:true})
    // Compartir únicamente el estado de limitación; no tocar la lista negra.
    writeFileAtomic.sync(PAUSA_BLACKLIST,raw,{mode:0o600,fsync:true})
  }catch(e){log('Error guardando pausa:',e.message)}
  log('Pausa 429:',15*(2**mem.nivel429),'minutos.')
}
leerPausa(PAUSA_FILE)
leerPausa(PAUSA_BLACKLIST)
compartirPausa()

async function api(fn,priority=0) {
  if(motor.cola.size>=250)throw Error('Cola de red llena')
  return motor.cola.add(async()=>{
    const otra=blacklistActual()
    if(paused())throw Error('PAUSA_429')
    await sleep(Math.max(0,Math.max(motor.ultima,mem.ultima||0,otra?.ultima||0)+4000-Date.now()))
    if(paused())throw Error('PAUSA_429')
    try{return await fn()}catch(e){if(rate(e))pause();throw e}
    finally{motor.ultima=mem.ultima=Date.now();if(otra)otra.ultima=mem.ultima}
  },{priority})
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

// Solo los campos explícitos pueden aportar un par. No interpretar un LID
// numérico como PN por coincidencia de dígitos. No importar registros liberados.
function refsBlacklist(key, row) {
  const explicito = v => typeof v === 'string' && /@(lid|s\.whatsapp\.net|c\.us)$/i.test(v.trim()) ? normalize(v) : ''
  const lid = normalize(row.lid, 'lid')
  const pn = normalize(row.phoneNumber)
  if ((lid && !lid.endsWith('@lid')) || (pn && !pn.endsWith('@s.whatsapp.net'))) return []
  const a = ids(explicito(key), lid, pn, Array.isArray(row.aliases) ? row.aliases.map(explicito) : [])
  return valid(a) ? a : []
}
let ultimoErrorBlacklist = 0
async function aprenderBlacklist(cache) {
  try {
    const raw = await fs.promises.readFile(FILE_BLACKLIST, 'utf8')
    const data = JSON.parse(raw)
    if (!obj(data) || Object.entries(data).some(([key,row]) =>
      ['__proto__','prototype','constructor'].includes(key) || !obj(row))) throw Error('Formato no verificable')
    const pares = new Map(), motivos = new Map()
    for (const [key,row] of Object.entries(data)) {
      if (row.banned !== true) continue
      const a = refsBlacklist(key,row)
      if (a.length === 2) pares.set(a.slice().sort().join('|'), a)
      if (a.length && typeof row.reason==='string' && row.reason.trim()) {
        const entrada={refs:a,motivo:motivoVisible(row.reason)}
        for(const id of a){
          if(!motivos.has(id))motivos.set(id,[])
          motivos.get(id).push(entrada)
        }
      }
    }
    // Si dos registros se contradicen, aprender conserva ambos y checked
    // bloquea la identidad conflictiva. La lista externa nunca se escribe.
    aprender(cache, [...pares.values()])
    return { pares: pares.size, disponible: true, motivos }
  } catch (e) {
    if (e.code !== 'ENOENT' && Date.now()-ultimoErrorBlacklist>60000) {
      ultimoErrorBlacklist=Date.now()
      log('BLACKLIST no disponible; se conserva la lista independiente:', e.message)
    }
    return { pares:0, disponible:false, motivos:new Map() }
  }
}

// Sincronizar exclusivamente el campo reason de bloqueos KICKLID
// existentes. Una coincidencia parcial o contradictoria no transfiere motivos.
function motivoBlacklist(origen,refs,cache){
  if(!origen?.disponible)return null
  let a=ids(refs)
  if(!valid(a))return null
  if(cache)a=ids(a,a.map(j=>cache.get(j)||[]))
  if(!valid(a))return null
  const filas=new Set()
  for(let i=0;i<a.length;i++){
    for(const fila of origen.motivos.get(a[i])||[]){
      filas.add(fila)
      a=ids(a,fila.refs)
      if(!valid(a))return null
    }
  }
  const valores=[...new Set([...filas].map(f=>f.motivo))]
  return valores.length===1?valores[0]:null
}
async function sincronizarMotivos(db,origen,cache,seleccion=activeRows(db)){
  let cambios=0
  for(const r of seleccion){
    const razon=motivoBlacklist(origen,r.aliases,cache)
    if(!razon)continue
    let actualizado=false
    for(const g of Object.values(r.groups)){
      if(g.active===true&&g.reason!==razon){
        g.reason=razon
        actualizado=true
      }
    }
    if(actualizado)cambios++
  }
  if(cambios)await saveDB(db)
  return cambios
}

// El propio BLACKLIST valida sus registros vigentes, gestiona los avisos,
// la cola y el borrado de pendientes confirmados. No hacemos otra expulsión
// solo porque un LID figure en blacklist-pendientes.json.
async function revisarPendientesBlacklist(conn,m,isROwner,informe){
  const servicios=[...new Set(Object.values(global.plugins||{}).filter(p=>
    typeof p==='function'&&!p.disabled&&typeof p[SERVICIO_PENDIENTES]==='function'))]
  if(paused())return informe.finalizar?.({estado:'pausa'})
  if(servicios.length!==1)return informe.finalizar?.({estado:'no_disponible'})
  // El cierre conjunto requiere la nueva versión de BLACKLIST. Con una
  // versión vieja no dejar el resumen esperando indefinidamente.
  if(typeof servicios[0][SERVICIO_AVISOS]!=='function'){
    return informe.finalizar?.({estado:'actualizar'})
  }
  try{
    const r=await servicios[0][SERVICIO_PENDIENTES](m,{conn,isROwner,revision:informe})
    if(r?.estado!=='en_cola')return informe.finalizar?.({estado:r?.estado||'error',restantes:r?.pendientes})
  }catch(e){
    log('Revisión vinculada:',e?.message)
    return informe.finalizar?.({estado:'error'})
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
      try {
        const alt = await consultarMapaMotor(conn,a[0],metodo)
        const j = normalize(alt, dominio)
        if (j.endsWith('@' + dominio)) a = checked(ids(a, j))
      } catch (e) {
        if (rate(e)) { pause(); throw e }
        if (String(e.message).includes('contradictoria')) throw e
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

const tag = jid => normalize(jid) ? '@' + normalize(jid).split('@')[0] : 'Usuario sin identificar'
const motivoVisible = v => String(v || '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0,160) || 'No especificado'

// Avisos del mismo estilo que BLACKLIST V6.3, sin confundir los alcances.
function formatoExpulsiones(confirmados) {
  const varios=confirmados.length>1
  const visibles=confirmados.slice(0,MAX_VISIBLES_AVISO)
  return (varios?'🚫 *Expulsados: '+confirmados.length+'*':'🚫 *Lista negra*')+'\n'+
    visibles.map((u,i)=>(varios?'*'+(i+1)+'.* ':'👤 ')+tag(u.jid)+'\n📝 '+motivoVisible(u.motivo??u.reason)).join('\n\n')+
    (confirmados.length>visibles.length?'\n… '+(confirmados.length-visibles.length)+' más.':'')
}
function formatoExpulsion(jid,motivo){return formatoExpulsiones([{jid,motivo}])}
function juntarAvisos(avisos,chat,filas){
  if(!avisos.has(chat))avisos.set(chat,new Map())
  const grupo=avisos.get(chat)
  for(const fila of filas){
    const jid=normalize(fila?.jid)
    if(jid)grupo.set(jid,{jid,motivo:motivoVisible(fila.motivo??fila.reason)})
  }
}
async function notificarExpulsiones(conn,chat,filas){
  if(!filas.length)return true
  const providers=[...new Set(Object.values(global.plugins||{}).filter(p=>
    typeof p==='function'&&!p.disabled&&typeof p[SERVICIO_AVISOS]==='function'))]
  if(providers.length===1){
    const r=providers[0][SERVICIO_AVISOS](conn,chat,filas)
    if(r?.estado==='pendiente'||r?.estado==='enviado')return true
    if(r?.estado!=='no_autorizado')return false
  }
  return enviar(conn,chat,formatoExpulsiones(filas),filas.slice(0,MAX_VISIBLES_AVISO).map(u=>u.jid))
}

function formatoBloqueo(registro,motivo,resumen,revisados,total){
  return [
    '🔒 *Usuario bloqueado*',
    identidadTexto(registro)+' — '+motivoVisible(motivo),
    '👥 Grupos: '+revisados+'/'+total+' · Bloqueados: '+resumen.guardados,
    '🚫 Expulsiones: '+resumen.expulsado,
    ...(resumen.sinadmin?['⚠️ Sin permisos: '+resumen.sinadmin]:[]),
    ...(resumen.protegido?['🛡️ Protegidos: '+resumen.protegido]:[]),
    ...(resumen.noverificado||resumen.error?['⚠️ Por revisar: '+(resumen.noverificado+resumen.error)]:[])
  ].join('\n')
}

function formatoLiberacion(registro, total) {
  return panel('🕊️ *Bloqueo retirado*', '👤 ' + identidadTexto(registro) +
    '\n\n✅ Ya no está bloqueado en ' + total + (total===1?' grupo.':' grupos.'))
}

async function enviar(conn, chat, text, mentions = []) {
  if (paused()) return false
  try {
    await api(() => conn.sendMessage(chat, { text, ...(mentions.length ? { mentions } : {}) }, { useCachedGroupMetadata:false }))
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
  catch(e){
    if(e.code!=='ENOENT')throw e
    if(fs.existsSync(FILE+'.bak'))throw Error('Base principal ausente; revisar copia de seguridad')
  }
  const db=validarDB(raw===null?{version:1,users:[]}:JSON.parse(raw))
  snapshots.set(db,raw)
  return db
}
async function saveDB(db){
  return motor.escritura.runExclusive(()=>guardarDBInterno(db))
}
async function guardarDBInterno(db){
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
  if(prev!==null){validarDB(JSON.parse(prev));await rotarCopias(FILE,raw=>validarDB(JSON.parse(raw)));await writeFileAtomic(FILE+'.bak',prev,{mode:0o600,fsync:true})}
  if(await leer()!==prev)throw Error('La lista cambió antes del guardado')
  await writeFileAtomic(FILE,raw,{mode:0o600,fsync:true})
  snapshots.set(db,raw)
}

const indicesKL=new WeakMap()
function indiceKL(db){
  let index=indicesKL.get(db)
  if(!index){
    index=new Map()
    for(const r of db.users)for(const id of r.aliases){
      if(!index.has(id))index.set(id,new Set())
      index.get(id).add(r)
    }
    indicesKL.set(db,index)
  }
  return index
}
function buscar(db, refs) {
  const index=indiceKL(db)
  const found=[...new Set(ids(refs).flatMap(id=>[...(index.get(id)||[])]))]
  if (found.length > 1) throw Error('Registros PN/LID contradictorios; revisar kicklids.json')
  if (found.length) checked(ids(refs, found[0].aliases))
  return found[0] || null
}

function actualizarAliases(db, r, refs) {
  const a = checked(ids(r.aliases, refs))
  const otro = db.users.find(x => x !== r && same(x.aliases, a))
  if (otro) throw Error('Otro registro tiene la misma identidad')
  r.aliases = a
  indicesKL.delete(db)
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
  return tag(r.id)
}

function fecha(v) {
  const d = new Date(v)
  if (!v || !Number.isFinite(d.getTime())) return 'Sin fecha'
  return d.toLocaleDateString('es-UY', {
    timeZone: 'America/Montevideo',
    day: '2-digit', month: '2-digit', year: 'numeric'
  })
}

function textoLista(db, pagina = 1) {
  const rows = activeRows(db)
  const porPagina = 15
  const paginas = Math.max(1, Math.ceil(rows.length / porPagina))
  if (pagina < 1 || pagina > paginas) throw Error('Página inválida')

  const desde = (pagina - 1) * porPagina
  const lista = rows.slice(desde, desde + porPagina)

  if (!rows.length) return panel('📋 *Lista KICKLID*', '✅ No hay bloqueos propios de KICKLID. Se consultarán los pendientes de BLACKLIST.')

  const cuerpo = lista.map((r, i) => {
    const scope = Object.entries(r.groups).filter(([, g]) => g.active)
    const reciente = scope.map(([, g]) => g).sort((a, b) => b.addedAt - a.addedAt)[0]
    const ultimo = Math.max(...scope.map(([, g]) => g.lastKickAt || 0))
    const n = desde + i + 1

    const lid = r.aliases.find(j => j.endsWith('@lid'))
    // Mantener los motivos por alcance; si difieren, no ocultarlos.
    const razones = new Map()
    for (const [,g] of scope) {
      const razon = motivoVisible(g.reason)
      razones.set(razon,(razones.get(razon)||0)+1)
    }
    return '*' + String(n).padStart(2,'0') + '.* ' + identidadTexto(r) + '\n' +
      [...razones].map(([razon,cantidad])=>'📝 '+razon+
        (razones.size>1?' ('+cantidad+(cantidad===1?' grupo)':' grupos)'):'')).join('\n') + '\n' +
      (lid ? '🪪 ' + lid + '\n' : '') +
      '🔒 ' + scope.length + (scope.length===1?' grupo':' grupos') + ' · ' + fecha(reciente.addedAt) +
      (ultimo ? '\n🚫 Última expulsión: ' + fecha(ultimo) : '')
  }).join('\n──────────────\n')

  return panel('📋 *Lista KICKLID*',
    '🔒 ' + rows.length + (rows.length === 1 ? ' usuario bloqueado' : ' usuarios bloqueados') +
    '\n\n' + cuerpo + '\n\n💡 *.unls 1* — Liberar usuario' +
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
  if (total) {
    await saveDB(db)
    for(const [key,tarea] of ingresoBot.personas){
      if(same(tarea.refs,r.aliases))ingresoBot.personas.delete(key)
    }
    guardarDiario()
  }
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
  const bot = checked(refsBot(conn))
  aprender(cache, [bot])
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
  meta = await metaMotor(conn,chat,true)
  const versionPermisos=estadoMotor(conn).versiones.get(chat)||0
  aprenderGrupo(cache, meta)
  const final = await resolver(conn, cache, ids(a, pids(inicial)))
  const p = persona(meta, final)
  if (!p) return meta.participants.every(x=>valid(pids(x))&&comparable(final,pids(x)))?'ausente':'noverificado'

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

  let entradaSolicitud=estadoMotor(conn).reingresos.get(chat)||0
  const result = await api(async () => {
    const dbActual = await readDB()
    const vigente = buscar(dbActual, final)
    if (!vigente || !activeIn(vigente, chat) ||
        snapshots.get(dbActual) !== snapshots.get(guardado.db)) {
      throw Error('El bloqueo cambió durante la revisión; repetí el comando')
    }
    // Un timeout/rechazo de WhatsApp no se presentará como expulsión confirmada.
    if(remocionReciente(conn,chat,ids(jid,final)))return {duplicado:true}
    if((estadoMotor(conn).versiones.get(chat)||0)!==versionPermisos)throw Error('Permisos o participantes cambiaron; repetir revisión')
    entradaSolicitud=estadoMotor(conn).reingresos.get(chat)||0
    guardado?.onAttempt?.()
    const r=await conn.groupParticipantsUpdate(chat,[jid],'remove')
    if(respuestaRemocion200(r,ids(jid,final)))registrarRemocion(conn,chat,ids(jid,final),entradaSolicitud)
    return r
  },10)
  if(result?.duplicado)return 'ausente'
  const fila = Array.isArray(result)
    ? result.find(x => same(ids(x?.jid,x?.id,x?.participant),ids(jid,final))) ||
      (result.length===1 && !ids(result[0]?.jid,result[0]?.id,result[0]?.participant).length ? result[0] : null)
    : (!ids(result?.jid,result?.id,result?.participant).length||same(ids(result?.jid,result?.id,result?.participant),ids(jid,final))?result:null)
  const status = fila?.status

  if ((Array.isArray(result)&&result.some(x=>rate(x?.status)))||rate(status)) { pause(); throw Error('PAUSA_429') }
  if (status != null && Number(status) !== 200) throw Error('Expulsión rechazada: ' + status)

  if (status == null) {
    const fresh = await metaMotor(conn,chat,true)
    aprenderGrupo(cache, fresh)
    if (persona(fresh, final) ||
      fresh.participants.some(x => !comparable(final, pids(x)))) {
      throw Error('Expulsión sin confirmar')
    }
  }

  if(status==null)registrarRemocion(conn,chat,ids(jid,final),entradaSolicitud)
  // Confirmado: registrar el evento antes de anunciarlo.
  try {
    await registrarKick(guardado.db, guardado.registro, chat, final, guardado.automatico)
  } catch (e) {
    // La salida puede haber ocurrido aunque falle el historial.
    console.error('[KICKLID] Expulsión confirmada, historial no guardado:', e.message)
  }

  if (Array.isArray(guardado?.confirmados)) {
    guardado.confirmados.push({ jid: normalize(jid), motivo: motivoVisible(motivo) })
  } else {
    const avisado=await notificarExpulsiones(conn,chat,[{jid:normalize(jid),motivo}])
    guardado?.onNotice?.(avisado)
  }
  return 'expulsado'
}

// ============================================================
// 🪪 .ANALIZAR2 — LID PENDIENTES TRATADOS COMO .LS MANUAL
// ============================================================

function servicioPendientesLS(m,conn,isROwner){
  const proveedores=[...new Set(Object.values(global.plugins||{}).filter(p=>
    typeof p==='function'&&!p.disabled&&typeof p[SERVICIO_LS_PENDIENTES]==='function'))]
  if(proveedores.length!==1)return null
  return datos=>proveedores[0][SERVICIO_LS_PENDIENTES](m,{conn,isROwner,...datos})
}

async function importarPendientesLS(conn,db,ctx,metas,servicio,origen){
  const info={disponible:Boolean(servicio),total:0,guardados:0,yaActivos:0,protegidos:0,
    noverificados:0,omitidos:0,porRevisar:0,expulsados:0,limpiados:0,
    seleccionados:new Set(),todos:new Set()}
  if(!servicio||paused())return info
  const dato=await servicio({accion:'leer'})
  if(dato?.estado!=='ok'){info.disponible=false;return info}
  const lids=[...new Set((Array.isArray(dato.lids)?dato.lids:[]).filter(j=>typeof j==='string'&&/^\d+@lid$/.test(j)))]
  info.total=lids.length
  info.todos=new Set(lids)
  info.omitidos=Number(dato.omitidos)||0
  const {cache,estado,protegidos,actor}=ctx
  // Rotar el orden para que pendientes protegidos o con problemas
  // persistentes no impidan llegar a los demás.
  const offset=lids.length?(Number.isSafeInteger(mem.cursorPendientesLS)?mem.cursorPendientesLS:0)%lids.length:0
  const orden=[...lids.slice(offset),...lids.slice(0,offset)]
  let revisados=0
  for(const lid of orden){
    if(paused()||revisados>=MAX_LID_PENDIENTES)break
    revisados++
    let refs,existente,permitidos
    try{
      refs=await resolver(conn,cache,[lid])
      existente=buscar(db,refs)
      if(existente)refs=await resolver(conn,cache,ids(refs,existente.aliases))
      // Exactamente el control previo de .ls, incluso para owners
      // ausentes de los nueve grupos.
      if(await protegido(conn,cache,estado,{participants:[]},null,refs,protegidos)){
        info.protegidos++
        continue
      }
      refs=await resolver(conn,cache,refs)
      permitidos=[]
      const scope=[...new Set([...GRUPOS,...Object.keys(global.db?.data?.chats||{}).filter(g=>isGroup(g)&&global.db.data.chats[g]?.blacklistGlobal===true)])]
      for(const g of scope){
        const meta=metas.get(g)
        const p=meta?persona(meta,refs):null
        const creador=meta?ids(meta.owner,meta.ownerPn):[]
        if(admin(p)||same(refs,creador))continue
        permitidos.push(g)
      }
      if(!permitidos.length){info.protegidos++;continue}
    }catch(e){
      if(rate(e))pause()
      info.noverificados++
      log('Pendiente LS:',e?.message)
      continue
    }
    if(paused())break
    // Conservar motivo e historial de bloqueos ya activos; crear
    // únicamente los que faltan, con el mismo registro que .ls.
    const nuevos=permitidos.filter(g=>!existente||!activeIn(existente,g))
    if(nuevos.length){
      // Si el guardado falla, abortar la revisión: no continuar con un
      // snapshot mutado y no confirmado.
      await registrar(db,refs,nuevos,motivoBlacklist(origen,refs,cache)||'Bloqueo manual por LID pendiente',actor[0])
      info.guardados++
    }else info.yaActivos++
    info.seleccionados.add(lid)
  }
  mem.cursorPendientesLS=lids.length?(offset+revisados)%lids.length:0
  info.porRevisar=Math.max(0,lids.length-revisados)
  return info
}

// ============================================================
// 🔎 ANALIZAR2 — SOLO BLOQUEOS KICKLID ACTIVOS
// ============================================================
async function analizar2(conn,m,db,{cache,estado,protegidos,bot,actor},{
  automatico=false, soloGrupo=null, metadataInicial=null, servicioLS=null,promover=false
}={}){
  const rows=activeRows(db)
  let origenBlacklist=await aprenderBlacklist(cache)
  aprender(cache,rows.map(r=>r.aliases))
  const porGrupo=new Map()
  for(const r of rows)for(const [g,data] of Object.entries(r.groups)){
    if(!data.active||(soloGrupo&&g!==soloGrupo))continue
    if(!porGrupo.has(g))porGrupo.set(g,[])
    porGrupo.get(g).push(r)
  }
  // Manual: incluir todos los grupos configurados, aunque todavía no haya
  // bloqueos KICKLID. .kc conserva su alcance local fuera de esta lista.
  // La entrada automática conserva estrictamente el alcance de un grupo.
  const extras=Object.keys(global.db?.data?.chats||{}).filter(g=>
    isGroup(g)&&global.db.data.chats[g]?.blacklistGlobal===true)
  const grupos=automatico
    ? [...porGrupo.keys()]
    : [...new Set([...GRUPOS,...extras,...porGrupo.keys()])].filter(isGroup)
  const stats={revisados:0,verificados:0,coincidencias:0,expulsado:0,ausente:0,sinadmin:0,
    protegido:0,noverificado:0,error:0,pendientes:0,avisosAceptados:0,avisosFallidos:0,
    paresBlacklist:origenBlacklist.pares}
  if(!grupos.length){
    if(!automatico)await enviar(conn,m.chat,panel('🔎 *ANÁLISIS KICKLID*','✅ No hay usuarios bloqueados.'))
    return {stats,detalle:[],total:0}
  }
  const metas=new Map(),avisosPorGrupo=new Map()
  const detalle=grupos.map(id=>({
    id,name:id,consultado:false,intentado:false,admin:'sin verificar',
    total:(porGrupo.get(id)||[]).length,participantes:0,revisados:0,coincidencias:0,
    expulsado:0,protegido:0,ausente:0,sinadmin:0,noverificado:0,error:0,pendientes:0
  }))
  if(!automatico){
    await reaccionar(conn,m,'🔎')
  }
  // Una lectura inicial por grupo. Aprender equivalencias verificadas antes de analizar.
  for(const d of detalle){
    if(paused())break
    const g=d.id
    d.intentado=true
    try{
      const meta=automatico&&g===soloGrupo&&metadataInicial?metadataInicial:await metaMotor(conn,g,true)
      aprenderGrupo(cache,meta)
      metas.set(g,meta)
      d.consultado=true
      d.participantes=meta.participants.length
      d.name=String(meta.subject||g).replace(/[\x00-\x1f*_~`]/g,' ').slice(0,80)
      stats.revisados++
      try {
        const yo=persona(meta,await resolver(conn,cache,bot))
        if(yo)d.admin=admin(yo)?'sí':'no'
      } catch(e){if(rate(e))pause()}
    }catch(e){
      if(rate(e))pause()
      stats.error++
      d.error++
      log('Metadata:',g,e?.message)
    }
  }
  // Solo un .analizar2 ejecutado manualmente por un root owner puede
  // transformar los LID pendientes en bloqueos propios de KICKLID.
  let pendientesLS=null
  if(!automatico&&servicioLS&&!paused()){
    origenBlacklist=await aprenderBlacklist(cache)
    if(promover)pendientesLS=await importarPendientesLS(conn,db,{cache,estado,protegidos,actor},metas,servicioLS,origenBlacklist)
    else{
      const dato=await servicioLS({accion:'leer'})
      const total=Array.isArray(dato?.lids)?new Set(dato.lids).size:0
      pendientesLS={total,guardados:0,limpiados:0,expulsados:0,seleccionados:new Set(),todos:new Set(),porRevisar:total,soloVerificar:true}
    }
    // Registros nuevos ya persistidos: ahora analizarlos normalmente.
    porGrupo.clear()
    for(const r of activeRows(db))for(const [g,data] of Object.entries(r.groups)){
      if(!data.active)continue
      if(!porGrupo.has(g))porGrupo.set(g,[])
      porGrupo.get(g).push(r)
    }
    for(const d of detalle)d.total=(porGrupo.get(d.id)||[]).length
  }
  stats.motivosSincronizados=await sincronizarMotivos(db,origenBlacklist,cache,
    automatico?activeRows(db).filter(r=>activeIn(r,soloGrupo)):activeRows(db))
  for(const d of detalle){
    const g=d.id,meta=metas.get(g),targets=porGrupo.get(g)||[],confirmados=[]
    const seleccionado=r=>r.aliases.find(j=>pendientesLS?.seleccionados.has(j))
    // Priorizar los LID que el owner acaba de ordenar bloquear.
    targets.sort((a,b)=>Number(Boolean(seleccionado(b)))-Number(Boolean(seleccionado(a))))
    if(!meta||paused()){d.pendientes=targets.length;stats.pendientes+=targets.length;continue}
    for(const r of targets){
      if(paused()){stats.pendientes++;d.pendientes++;continue}
      if(!activeIn(r,g))continue
      d.revisados++
      try{
        const status=await expulsar(conn,cache,estado,g,meta,r.aliases,protegidos,bot,
          r.groups[g].reason||'No especificado',
          {db,registro:r,automatico,confirmados,onMatch:()=>{stats.coincidencias++;d.coincidencias++}})
        stats[status]++
        if(Object.hasOwn(d,status))d[status]++
        const lid=seleccionado(r)
        if(lid&&['expulsado','ausente'].includes(status)){
          if(status==='expulsado')pendientesLS.expulsados++
          try{
            const res=await servicioLS({accion:'resolver',lid,chat:g,resultado:status})
            pendientesLS.limpiados+=Number(res?.limpiados)||0
          }catch(e){log('Pendiente LS no limpiado:',e?.message)}
        }
      }catch(e){
        if(rate(e))pause()
        const code=e?.code==='VINCULO_PNLID'||/contradictori|identidad|PN\/LID/i.test(e?.message||'')
          ? 'noverificado' : 'error'
        stats[code]++
        d[code]++
        log('Análisis:',g,e?.message)
      }
    }
    if(confirmados.length){
      const unicos=[...new Map(confirmados.map(u=>[u.jid,u])).values()]
      if(!automatico)juntarAvisos(avisosPorGrupo,g,unicos)
      else{
        const ok=await notificarExpulsiones(conn,g,unicos)
        if(ok)stats.avisosAceptados++
        else stats.avisosFallidos++
      }
    }
  }
  stats.verificados=detalle.filter(d=>d.consultado&&d.admin==='sí'&&!d.noverificado&&!d.sinadmin&&!d.error&&!d.pendientes).length
  const informe={stats,detalle,total:grupos.length,grupos,metas,
    excluirPendientesLids:pendientesLS?.todos||new Set()}
  // La revisión vinculada aplica exactamente la protección de .ls, con
  // los aliases de owners confirmados, bot, autor y creador. No se copia
  // el bloqueo global a KICKLID.
  if(!automatico)informe.verificarProteccion=async(meta,p,refs)=>{
    aprenderGrupo(cache,meta)
    const yo=persona(meta,await resolver(conn,cache,bot))
    if(!yo)return 'sin_resolver'
    if(!admin(yo))return 'sin_admin'
    if(await protegido(conn,cache,estado,meta,p,refs,protegidos))return 'protegido'
    return 'permitido'
  }
  if(automatico)return informe
  informe.agregarAviso=(chat,fila)=>juntarAvisos(avisosPorGrupo,chat,[fila])
  let finalizado=false
  informe.finalizar=async(resultado={})=>{
    if(finalizado)return
    finalizado=true
    // Un aviso por grupo después de ambas revisiones; el grupo de origen
    // recibe sus expulsiones dentro del propio resumen, nunca aparte.
    for(const [chat,filas] of avisosPorGrupo){
      if(chat===m.chat)continue
      try{
        const ok=await notificarExpulsiones(conn,chat,[...filas.values()])
        if(ok)stats.avisosAceptados++
        else stats.avisosFallidos++
      }catch(e){stats.avisosFallidos++;log('Aviso agrupado:',e?.message)}
    }
    const propias=[...(avisosPorGrupo.get(m.chat)?.values()||[])]
    if(paused()){
      // No enviar solicitudes adicionales en pausa. Encolar el aviso
      // confirmado si la cola compartida está disponible.
      if(propias.length)await notificarExpulsiones(conn,m.chat,propias).catch(()=>{})
      log('Análisis parcial por límite de WhatsApp:',stats)
      return
    }
    const cuerpo=formatoAnalisis(stats,grupos.length,detalle,pendientesLS,resultado)
    await enviar(conn,m.chat,cuerpo+(propias.length?'\n\n'+formatoExpulsiones(propias):''),
      propias.slice(0,MAX_VISIBLES_AVISO).map(u=>u.jid))
  }
  return informe
}

function formatoAnalisis(stats,total,detalle,pendientesLS=null,bl={}){
  const blPorGrupo=new Map((bl.detalles||[]).map(d=>[d.chat,d]))
  const incidencias=stats.verificados<total||stats.noverificado||stats.sinadmin||
    stats.error||stats.pendientes||pendientesLS?.noverificados||(!pendientesLS?.soloVerificar&&pendientesLS?.porRevisar)||
    bl.porRevisar||bl.restantes||bl.limite||bl.estado!=='ok'
  return [
    '🔎 *Análisis global*',
    '👥 Grupos: '+stats.revisados+'/'+total,
    '🚫 Expulsiones: '+(stats.expulsado+(bl.expulsados||0)),
    ...(pendientesLS?['🪪 LID pendientes: '+pendientesLS.total+' · Bloqueos nuevos: '+pendientesLS.guardados,
      '✅ Pendientes resueltos: '+(pendientesLS.limpiados+(bl.diagResueltos||0)),...(pendientesLS.soloVerificar?['ℹ️ Los LID sin bloqueo confirmado no se bloquean.']:['🚫 Expulsiones de pendientes: '+pendientesLS.expulsados])]:[]),
    '📝 Motivos actualizados: '+(stats.motivosSincronizados||0),
    ...(bl.restantes?['⏳ LID por revisar: '+bl.restantes]:[]),
    ...(stats.protegido||bl.protegidos?['🛡️ Protegidos: '+(stats.protegido+(bl.protegidos||0))]:[]),
    ...(stats.avisosFallidos?['⚠️ Avisos sin confirmar: '+stats.avisosFallidos]:[]),
    '',
    ...detalle.map(d=>{
      const extra=blPorGrupo.get(d.id)
      const ok=d.consultado&&d.admin==='sí'&&!d.error&&!d.noverificado&&!d.pendientes&&!extra?.pendientes
      return (ok?'🟢 ':d.consultado?'🟡 ':'⚪ ')+d.name+' · '+(d.expulsado+(extra?.expulsados||0))+' expuls.'
    }),
    ...(bl.estado==='actualizar'||bl.estado==='no_disponible'?['','⚠️ Actualizá también BLACKLIST.']:[]),
    ...(incidencias?['','⚠️ Revisión con pendientes o incidencias.']:['','✅ Revisión completada.'])
  ].join('\n')
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, { conn, command, isROwner, text = '' } = {}) => {
  activarEventoIngresoBot(conn)
  if (!conn || !m.isGroup || !isGroup(m.chat)) return
  const cmd = String(command || '').toLowerCase()
  if (!['kc', 'ls', 'unls', 'vls', 'analizar2'].includes(cmd)) return
  if(mem.busy){
    if(isROwner!==true||cmd!=='unls')return
    // Do not wait for a long scan: a release is a local, guarded change.
    try{
      const db=await readDB(),actor=contexto(conn,m).actor
      const input=String(text||'').trim(),n=input.match(/^#?(\d+)$/)
      const refs=n?listas.get(claveLista(m,actor))?.[Number(n[1])-1]:seleccionar(m,input).refs
      if(!refs){if(!paused())await enviar(conn,m.chat,'📋 Consultá *.vls* primero.');return}
      const r=buscar(db,refs)
      if(!r||!Object.values(r.groups).some(g=>g.active))return
      const total=await liberar(db,r,actor[0])
      listas.delete(claveLista(m,actor))
      if(!paused())await enviar(conn,m.chat,formatoLiberacion(r,total),[r.id])
    }catch(e){if(!paused())await enviar(conn,m.chat,'⚠️ La lista cambió. Consultá *.vls* y repetí.')}
    return
  }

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
  if(cmd==='analizar2'&&mem.informeAnalizar2Pendiente){
    // La cola vinculada aún está trabajando: no abrir otra revisión.
    if(blacklistActual()?.diagnosticoPendiente)return
    mem.informeAnalizar2Pendiente=null
  }

  mem.busy = true

  try {
    const db = await readDB()
    const input = String(text || '').trim()
    const { cache, estado, protegidos, bot, actor } = contexto(conn, m)

    if (cmd === 'analizar2') {
      if(input&&input.toLowerCase()!=='pendientes')return await enviar(conn,m.chat,'💡 Usá *.analizar2* o *.analizar2 pendientes*.')
      // Opt-in: los pendientes de diagnóstico no prueban un bloqueo.
      // La variante explícita conserva la moderación manual anterior.
      const servicioLS=servicioPendientesLS(m,conn,isROwner)
      const promover=input.toLowerCase()==='pendientes'
      const informe=await analizar2(conn,m,db,{cache,estado,protegidos,bot,actor},{servicioLS,promover})
      if(typeof informe.finalizar==='function'){
        const finalizar=informe.finalizar
        const token={}
        mem.informeAnalizar2Pendiente=token
        // Relevar la marca solo al terminar la segunda fase, no al
        // soltar el handler principal.
        informe.finalizar=async(...args)=>{
          try{return await finalizar(...args)}
          finally{if(mem.informeAnalizar2Pendiente===token)mem.informeAnalizar2Pendiente=null}
        }
      }
      await revisarPendientesBlacklist(conn,m,isROwner,informe)
      return
    }

    if (cmd === 'vls') {
      const origen=await aprenderBlacklist(cache)
      await sincronizarMotivos(db,origen,cache)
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
          if(!paused())await enviar(conn,m.chat,'📋 Consultá *.vls* y elegí el número que querés liberar.')
          return
        }
        r=buscar(db,ref)
        if(!r||!Object.values(r.groups).some(g=>g.active)){
          if(!paused())await enviar(conn,m.chat,'ℹ️ Este usuario ya no está bloqueado. Actualizá con *.vls*.')
          return
        }

      } else {
        const { refs } = seleccionar(m, text)
        r = buscar(db, refs)

        if (!r && !paused()) {
          await aprenderBlacklist(cache)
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
        if (!paused()) await enviar(conn, m.chat, 'ℹ️ Este usuario no tiene bloqueos activos.')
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
        '*.unls número* · *.vls* · *.analizar2*'))
    }

    let { motivo } = objetivo
    await aprenderBlacklist(cache)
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
        const meta = await metaMotor(conn,g,true)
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
      return await enviar(conn, m.chat, '🛡️ Este usuario está protegido.')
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
      return await enviar(conn, m.chat, '🛡️ Este usuario está protegido en los grupos indicados.')
    }

    // Persistir antes de cualquier expulsión: aunque esté ausente,
    // el bloqueo queda activo para cuando vuelva a entrar.
    const fuenteMotivos=await aprenderBlacklist(cache)
    motivo=motivoBlacklist(fuenteMotivos,refs,cache)||motivo
    await sincronizarMotivos(db,fuenteMotivos,cache)
    const registro = await registrar(db, refs, permitidos, motivo, actor[0])
    resumen.guardados = permitidos.length
    // Registrar tareas puntuales pendientes antes del primer intento.
    // Las ausencias comprobadas no necesitan un nuevo trabajo.
    for(const g of permitidos){
      const meta=metas.get(g)
      if(!meta||persona(meta,registro.aliases)||meta.participants.some(p=>!comparable(registro.aliases,pids(p))))
        await agendarPersona(conn,g,registro.aliases,true)
    }
    const confirmadosOrigen=[]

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
          { db, registro, automatico: false,
            ...(cmd==='ls'&&g===m.chat?{confirmados:confirmadosOrigen}:{}) }
        )
        resumen[resultado]++
        if(['expulsado','ausente','protegido'].includes(resultado))retirarTareaPersona(g,registro.aliases)

      } catch (e) {
        if (rate(e)) pause()
        if (e.code === 'VINCULO_PNLID') resumen.noverificado++
        else resumen.error++
        console.warn('[KICKLID]', g, e.message)
      }
    }

    if (paused()) {
      if(confirmadosOrigen.length)await notificarExpulsiones(conn,m.chat,confirmadosOrigen).catch(()=>{})
      console.warn('[KICKLID] Bloqueos guardados; operación parcial por 429:', resumen)
      return
    }

    if (cmd === 'kc' && resumen.expulsado) return

    // Mostrar solo metadatos consultados con éxito, no grupos meramente recorridos.
    await enviar(conn, m.chat, formatoBloqueo(registro,motivo,resumen,metas.size,grupos.length), [registro.id])

  } catch (e) {
    if (rate(e)) pause()
    console.warn('[KICKLID]', e.message)
    if (!paused()) {
      const error=String(e?.message||'')
      const aviso=/base principal|kicklids\.json inválido|lista cambió|JSON/i.test(error)
        ? '⚠️ No se pudo verificar la lista. Revisá los archivos antes de realizar cambios.'
        : /Página inválida|Usá \.vls/i.test(error)
        ? '📋 Página no disponible. Usá *.vls*.'
        : /identidad|PN\/LID|vínculo|contradictori/i.test(error)
          ? '🪪 No pude confirmar la identidad del usuario.'
          : '⚠️ No pude completar la operación. Probá nuevamente.'
      await enviar(conn,m.chat,aviso)
    }
  } finally {
    mem.busy = false
    if(mem.motivosV5Pendientes)void aplicarMotivosPendientes()
  }
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL HABLAR O INGRESAR
// ============================================================

async function auto(conn, m, refs, entrada = false, onAttempt = null) {
  if (!conn || !isGroup(m?.chat) || mem.busy || paused() || !valid(refs)) return

  mem.busy = true

  try {
    const db = await readDB()
    const activos = activeRows(db).filter(r => activeIn(r, m.chat))
    if (!activos.length) return

    let r = activos.find(x => same(x.aliases, refs))
    let a = refs
    let metaEntrada = null
    let cacheCruce = null

    // No consultar todos los grupos o WhatsApp por cada mensaje:
    // solo intentar el mapa local si las identidades no son comparables.
    if (!r && activos.some(x => !comparable(a, x.aliases))) {
      const c = new Map()
      cacheCruce = c
      aprender(c, ALIAS_PROTEGIDOS)
      await aprenderBlacklist(c)
      aprender(c, activos.map(x => x.aliases))
      a = await resolver(conn, c, a)
      r = activos.find(x => same(x.aliases, a))

      // Al ingresar, la metadata recién recibida puede aportar la
      // equivalencia faltante. Evitar esta consulta por cada mensaje.
      if (!r && entrada) {
        metaEntrada = await metaMotor(conn,m.chat,entrada)
        aprenderGrupo(c, metaEntrada)
        a = await resolver(conn, c, a)
        r = activos.find(x => same(x.aliases, a))
      }
    }

    if (!r || !permitirAuto(m.chat, r)) return

    const { cache, estado, protegidos, bot } = contexto(conn)
    if (cacheCruce) {
      for (const [id,refs] of cacheCruce) cache.set(id,ids(cache.get(id)||[],refs))
    }
    const origenMotivos=await aprenderBlacklist(cache)
    aprender(cache, activos.map(x => x.aliases))
    a = await resolver(conn, cache, ids(a, r.aliases))

    const meta = metaEntrada || await metaMotor(conn,m.chat,entrada)
    aprenderGrupo(cache, meta)

    await sincronizarMotivos(db,origenMotivos,cache,[r])
    const motivo = r.groups[m.chat].reason || 'No especificado' 

    const claveAuto = m.chat + ':' + r.id
    const resultado = await expulsar(
      conn, cache, estado, m.chat, meta, a, protegidos, bot, motivo,
      { db, registro: r, automatico: true, onAttempt }
    )

    // Una salida confirmada no debe impedir una nueva expulsión
    // si la misma persona vuelve a entrar inmediatamente.
    if (resultado === 'expulsado') {
      autoCooldown.delete(claveAuto)
      autoCooldown.delete(m.chat + ':' + r.id)
    }
    return resultado

  } catch (e) {
    if (rate(e)) pause()
    if (!paused() && Date.now() - ultimoErrorAuto >= 15000) {
      ultimoErrorAuto = Date.now()
      console.warn('[KICKLID] Autoexpulsión:', e.message)
    }
  } finally {
    mem.busy = false
    if(mem.motivosV5Pendientes)void aplicarMotivosPendientes()
  }
}

handler.all = async function (m) {
  if (m?.isGroup) activarEventoIngresoBot(this)
  if (!m?.isGroup || m.fromMe || m.key?.fromMe || m.messageStubType) return
  const refs=ids(m.sender,m.senderAlt,m.key?.participant,m.key?.participantAlt)
  if([...ingresoBot.personas.values()].some(t=>t.chat===m.chat&&same(t.refs,refs)))return
  if(mem.busy||paused()){await agendarPersona(this,m.chat,refs,true);return}
  await auto(this,m,refs)
}

// ============================================================
// 🔎 ANÁLISIS AUTOMÁTICO AL INGRESAR EL BOT
// ============================================================
const JOIN_KEY=Symbol.for('whatsapp-bot.kicklids.join.v34')
const ingresoBot=globalThis[JOIN_KEY]||(globalThis[JOIN_KEY]={
  tareas:new Map(),vistos:new Map(),fallidos:new Set(),listeners:new WeakMap(),
  timer:null,timerConexion:null,activo:false
})
const INSTANCIA=Symbol('kicklid.v37.join')
ingresoBot.instancia=INSTANCIA
if(ingresoBot.timer)clearTimeout(ingresoBot.timer)
if(ingresoBot.timerConexion)clearInterval(ingresoBot.timerConexion)
ingresoBot.timer=null
// Descartar trabajos de arranque/conciliación de versiones anteriores.
// En futuras recargas se conservan las entradas reales aún sin analizar.
if (!(ingresoBot.entradasReales instanceof Map)) {
  ingresoBot.entradasReales=new Map()
  ingresoBot.tareas.clear()
  ingresoBot.vistos.clear()
  ingresoBot.fallidos.clear()
  ingresoBot.estadoGrupos=new Map()
}
if(!(ingresoBot.personas instanceof Map))ingresoBot.personas=new Map()
const DIARIO=path.resolve('./database/kicklids-ingresos.json')
const VIDA_INGRESO=24*60*60*1000
const MAX_PERSONAS=500
const RETRASOS_BOT=[2500,10000,30000,60000]
const COOLDOWN_BOT=10*60*1000
const arranqueBot={conn:null,ev:null,abierto:false,epoch:0}

function conexionListaBot(conn){
  return Boolean(conn?.user&&valid(refsBot(conn))&&
    typeof conn.groupMetadata==='function'&&conn.ws?.isOpen!==false&&
    (typeof conn.ws?.readyState!=='number'||conn.ws.readyState===1))
}

function accesoDenegado(e){
  return [e?.status,e?.statusCode,e?.output?.statusCode].some(x=>[403,404].includes(Number(x)))||
    /item-not-found|not-authorized|forbidden|not.participant/i.test(String(e?.message||''))
}

// Solo para lecturas, nunca para una expulsión cuyo resultado podría
// resultar ambiguo. Evita bloquear toda la cola por metadata sin respuesta.
async function lecturaLimitada(fn,ms=12000){
  let timer
  try{
    return await Promise.race([
      Promise.resolve().then(fn),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo de consulta agotado')),ms)})
    ])
  }finally{clearTimeout(timer)}
}

function observarConexionRevision(conn,cambio=null){
  if(cambio==='close'||cambio==='connecting')resetMotor(conn)
  if(!conn?.ev||ingresoBot.instancia!==INSTANCIA)return
  const principal=global.conn
  if(principal?.ev&&principal.ev!==conn.ev)return
  const cambioSocket=arranqueBot.ev!==conn.ev
  const estabaAbierto=arranqueBot.abierto
  if(cambioSocket){
    arranqueBot.ev=conn.ev
    arranqueBot.epoch++
    arranqueBot.cambio=null
    if(ingresoBot.cuenta&&esBotEvento(conn,ingresoBot.cuenta)){
      for(const tarea of ingresoBot.tareas.values()){
        tarea.conn=conn
        tarea.epoch=arranqueBot.epoch
      }
    }
  }
  arranqueBot.conn=conn
  if(cambio)arranqueBot.cambio=cambio
  arranqueBot.abierto=!['close','connecting'].includes(arranqueBot.cambio)&&conexionListaBot(conn)
  compartirPausa()
  if(arranqueBot.abierto){
    cargarDiario(conn)
    if(cambioSocket||!estabaAbierto||cambio==='open')programarRelojIngreso()
  }
}

function refsIngreso(raw){
  let value=raw
  if(typeof value==='string'&&value.trim().startsWith('{')){
    try{value=JSON.parse(value)}catch{return []}
  }
  if(typeof value==='string')return /@/.test(value)?ids(value):[]
  if(!value||typeof value!=='object'||Array.isArray(value))return []
  return ids(pids(value),value.participant,value.participantAlt,
    value.participantPn,normalize(value.participantLid,'lid'),
    typeof value.id==='object'?pids(value.id):[],
    typeof value.participant==='object'?pids(value.participant):[])
}

function refsBot(conn){
  const base=pids(conn?.user)
  const cred=pids(conn?.authState?.creds?.me)
  // Nunca vincular PN/LID por coincidencia de dígitos ni por credenciales contradictorias.
  const all=ids(base,cred)
  return valid(base)&&valid(cred)&&same(base,cred)&&valid(all)?all:base
}
function esBotEvento(conn,refs){
  const bot=refsBot(conn)
  return valid(bot)&&valid(refs)&&same(bot,refs)&&valid(ids(bot,refs))
}

// Diario de eventos reales. Ninguna conciliación o consulta de grupos al iniciar.
function cargarDiario(conn){
  if(ingresoBot.diarioCargadoV37||!valid(refsBot(conn)))return
  const ahora=Date.now()
  try{
    const raw=fs.readFileSync(DIARIO,'utf8'), d=JSON.parse(raw)
    if(d?.version!==1||!Array.isArray(d.bot)||!Array.isArray(d.personas)||
      !esBotEvento(conn,ids(d.cuenta)))throw Error('Diario inválido o de otra cuenta')
    for(const row of d.bot.slice(0,500)){
      if(!row||!isGroup(row.chat)||!Number.isFinite(row.creado)||row.creado>ahora||
        !['pendiente','finalizado'].includes(row.estado)||ingresoBot.entradasReales.has(row.chat))continue
      const entrada={estado:row.estado==='pendiente'&&ahora-row.creado<=VIDA_INGRESO?'pendiente':'finalizado',creado:row.creado}
      ingresoBot.entradasReales.set(row.chat,entrada)
      if(entrada.estado==='pendiente'&&row.tarea&&ingresoBot.tareas.size<100&&
        Number.isInteger(row.tarea.intentos)&&row.tarea.intentos>=0&&row.tarea.intentos<RETRASOS_BOT.length){
        ingresoBot.tareas.set(row.chat,{conn,chat:row.chat,entrada,epoch:arranqueBot.epoch,
          intentos:row.tarea.intentos,proximo:Math.max(ahora,Math.min(ahora+60000,Number(row.tarea.proximo)||ahora)),enCurso:false})
      }
    }
    for(const row of d.personas.slice(0,MAX_PERSONAS)){
      if(!row||!isGroup(row.chat)||!Array.isArray(row.refs)||
        !Number.isFinite(row.creado)||row.creado>ahora||ahora-row.creado>VIDA_INGRESO)continue
      const refs=ids(row.refs)
      if(!valid(refs)||refs.length!==row.refs.length)continue
      const key=row.chat+':'+refs.slice().sort().join('|')
      if(!ingresoBot.personas.has(key))ingresoBot.personas.set(key,{key,chat:row.chat,refs,
        creado:row.creado,proximo:Math.max(ahora,Math.min(ahora+60000,Number(row.proximo)||ahora)),enCurso:false})
    }
    ingresoBot.diarioTextoV37=raw
    console.log('[KICKLID V5.0] Diario de ingresos recuperado.')
  }catch(e){
    if(e.code!=='ENOENT'){
      if(!ingresoBot.errorDiarioV37)log('Diario conservado sin cambios:',e.message)
      ingresoBot.errorDiarioV37=true
      return
    }
  }
  ingresoBot.cuenta=refsBot(conn)
  ingresoBot.diarioCargadoV37=true
}
function guardarDiario(){
  if(ingresoBot.instancia!==INSTANCIA||!ingresoBot.diarioCargadoV37||
    (arranqueBot.conn&&!esBotEvento(arranqueBot.conn,ingresoBot.cuenta)))return false
  try{
    const ahora=Date.now()
    const bot=[...ingresoBot.entradasReales].slice(0,500).map(([chat,entrada])=>{
      const tarea=ingresoBot.tareas.get(chat)
      return {chat,estado:entrada.estado,creado:entrada.creado||(entrada.creado=ahora),
        tarea:tarea&&entrada.estado==='pendiente'?{intentos:tarea.intentos,proximo:tarea.proximo}:null}
    })
    const personas=[...ingresoBot.personas.values()].slice(0,MAX_PERSONAS).map(t=>({
      chat:t.chat,refs:t.refs,creado:t.creado,proximo:t.proximo,enCurso:Boolean(t.enCurso)
    }))
    const raw=JSON.stringify({version:1,cuenta:ingresoBot.cuenta,bot,personas},null,2)
    if(raw!==ingresoBot.diarioTextoV37){
      fs.mkdirSync(path.dirname(DIARIO),{recursive:true})
      writeFileAtomic.sync(DIARIO,raw,{mode:0o600,fsync:true})
      ingresoBot.diarioTextoV37=raw
    }
    return true
  }catch(e){log('Diario:',e.message);return false}
}
function retirarTareaPersona(chat,refs){
  for(const [key,t] of ingresoBot.personas)if(t.chat===chat&&same(t.refs,refs))ingresoBot.personas.delete(key)
  guardarDiario()
}
async function agendarPersona(conn,chat,refs,exacto=false){
  if(ingresoBot.instancia!==INSTANCIA||!isGroup(chat)||!valid(refs)||
    esBotEvento(conn,refs)||!ingresoBot.diarioCargadoV37||
    !esBotEvento(conn,ingresoBot.cuenta))return
  try{
    const db=await readDB()
    const activos=activeRows(db).filter(r=>activeIn(r,chat))
    if(!activos.length||!activos.some(r=>same(r.aliases,refs)||(!exacto&&!comparable(r.aliases,refs))))return
    if(ingresoBot.instancia!==INSTANCIA||arranqueBot.ev!==conn.ev)return
    // Coalescer stub y evento: no expulsar por una identidad contradictoria.
    const coincidencia=activos.find(r=>same(r.aliases,refs))
    const objetivo=coincidencia?checked(ids(coincidencia.aliases,refs)):refs
    if([...ingresoBot.personas.values()].some(t=>t.chat===chat&&same(t.refs,objetivo)))return
    if(ingresoBot.personas.size>=MAX_PERSONAS){log('Cola de ingresos llena; detección al hablar sigue activa.');return}
    const key=chat+':'+objetivo.slice().sort().join('|')
    ingresoBot.personas.set(key,{key,chat,refs:objetivo,creado:Date.now(),proximo:Date.now()+RETRASOS_BOT[0],enCurso:false})
    programarRelojIngreso()
  }catch(e){log('Ingreso de participante:',e.message)}
}
async function procesarPersona(tarea){
  const conn=arranqueBot.conn
  if(!arranqueBot.abierto||!conexionListaBot(conn)||!esBotEvento(conn,ingresoBot.cuenta))return
  if(ingresoBot.personas.get(tarea.key)!==tarea)return
  // No duplicar una solicitud cuyo resultado pudo quedar incierto tras caída.
  tarea.enCurso=true
  if(!guardarDiario()){ingresoBot.personas.delete(tarea.key);return}
  let solicitada=false
  try{
    await auto(conn,{chat:tarea.chat},tarea.refs,true,()=>{solicitada=true})
  }finally{
    if(ingresoBot.personas.get(tarea.key)===tarea){
      // Solo continuar tras una pausa si aún no se solicitó expulsión.
      if(paused()){
        tarea.enCurso=false
        tarea.proximo=Math.max(mem.pausa||0,blacklistActual()?.pausa||0)+1000
      }else ingresoBot.personas.delete(tarea.key)
    }
    guardarDiario()
    programarRelojIngreso()
  }
}
function depurarDiario(){
  const ahora=Date.now()
  for(const [key,t] of ingresoBot.personas)
    if(ahora-t.creado>VIDA_INGRESO)ingresoBot.personas.delete(key)
  for(const [chat,t] of ingresoBot.tareas){
    if (!t.entrada.creado) t.entrada.creado = ahora
    if(ahora-t.entrada.creado>VIDA_INGRESO){
      t.entrada.estado='finalizado'
      ingresoBot.tareas.delete(chat)
    }
  }
}
function programarRelojIngreso(){
  if(ingresoBot.instancia!==INSTANCIA)return
  if(ingresoBot.timer)clearTimeout(ingresoBot.timer)
  ingresoBot.timer=null
  depurarDiario()
  guardarDiario()
  if(ingresoBot.activo||(!ingresoBot.tareas.size&&!ingresoBot.personas.size)||
    !arranqueBot.abierto||!conexionListaBot(arranqueBot.conn)||
    !esBotEvento(arranqueBot.conn,ingresoBot.cuenta||[]))return
  const ahora=Date.now()
  const pausa=Math.max(mem.pausa||0,blacklistActual()?.pausa||0)
  const siguiente=Math.min(...[...ingresoBot.tareas.values(),...ingresoBot.personas.values()].map(t=>t.proximo))
  const espera=Math.max(30,siguiente-ahora,pausa>ahora?pausa-ahora+100:0,mem.busy?1000:0)
  ingresoBot.timer=setTimeout(()=>{
    ingresoBot.timer=null
    void procesarRevisionIngreso()
  },espera)
  ingresoBot.timer.unref?.()
}

async function agendarIngresoBot(conn,chat,accion='add'){
  if(!conn?.user||!isGroup(chat)||ingresoBot.instancia!==INSTANCIA||
    !['add','promote'].includes(accion)||!ingresoBot.diarioCargadoV37||
    !esBotEvento(conn,ingresoBot.cuenta))return
  let entrada=ingresoBot.entradasReales.get(chat)
  if(accion==='add'){
    if(entrada)return
    entrada={estado:'pendiente',creado:Date.now()}
    ingresoBot.entradasReales.set(chat,entrada)
  }else if(!entrada||entrada.estado!=='pendiente'||Date.now()-(entrada.creado||Date.now())>VIDA_INGRESO)return
  try{
    const db=await readDB()
    if(ingresoBot.instancia!==INSTANCIA||ingresoBot.entradasReales.get(chat)!==entrada||
      (arranqueBot.ev&&conn.ev!==arranqueBot.ev))return
    if(!activeRows(db).some(r=>activeIn(r,chat))){
      entrada.estado='finalizado'
      guardarDiario()
      return
    }
    const anterior=ingresoBot.tareas.get(chat)
    if(anterior){
      anterior.conn=conn
      if(accion==='promote'){
        if(anterior.enCurso)anterior.promocionPendiente=true
        else {
          anterior.proximo=Date.now()+RETRASOS_BOT[0]
          anterior.intentos=0
        }
      }
      programarRelojIngreso()
      return
    }
    if(ingresoBot.tareas.size>=100)return
    ingresoBot.estadoGrupos.set(chat,'en_cola')
    ingresoBot.tareas.set(chat,{conn,chat,entrada,epoch:arranqueBot.epoch,
      intentos:0,proximo:Date.now()+RETRASOS_BOT[0],enCurso:false})
    programarRelojIngreso()
  }catch(e){log('Ingreso del bot:',e.message)}
}

async function procesarRevisionIngreso(){
  if(ingresoBot.instancia!==INSTANCIA||ingresoBot.activo)return
  if(mem.busy||paused()||!arranqueBot.abierto||!esBotEvento(arranqueBot.conn,ingresoBot.cuenta||[])){programarRelojIngreso();return}
  const personaPendiente=[...ingresoBot.personas.values()].find(t=>!t.enCurso&&t.proximo<=Date.now())
  if(personaPendiente){await procesarPersona(personaPendiente);return}
  const tarea=[...ingresoBot.tareas.values()].find(t=>t.proximo<=Date.now())
  if(!tarea){programarRelojIngreso();return}
  ingresoBot.activo=true
  tarea.enCurso=true
  mem.busy=true
  const {chat}=tarea
  let terminar=false,exito=false,estadoFinal=null
  try{
    if(ingresoBot.entradasReales.get(chat)!==tarea.entrada||
      tarea.entrada?.estado!=='pendiente'){terminar=true;return}
    const db=await readDB()
    if(!activeRows(db).some(r=>activeIn(r,chat))){
      tarea.entrada.estado='finalizado';terminar=true;estadoFinal='sin_bloqueos';return
    }
    const conn=global.conn?.user&&global.conn?.groupMetadata&&
      esBotEvento(global.conn,pids(tarea.conn?.user))?global.conn:tarea.conn
    if(!conexionListaBot(conn)||!arranqueBot.abierto||tarea.epoch!==arranqueBot.epoch){
      tarea.proximo=Date.now()+5000
      tarea.esperaConexion=true
      return
    }
    const ctx=contexto(conn)
    const meta=await metaMotor(conn,chat)
    aprenderGrupo(ctx.cache,meta)
    const yo=persona(meta,await resolver(conn,ctx.cache,ctx.bot))
    if(!yo||!admin(yo)){
      estadoFinal=yo?'sin_admin':'membresia_pendiente'
      // Reintentar únicamente la verificación de membresía con los límites existentes.
      // Si falta administrador, esperar una promoción real.
      terminar=Boolean(yo)
      console.log('[KICKLID REVISIÓN AUTO]',chat,'|',yo?'Sin administrador':'Membresía no verificada')
      return
    }
    if(paused()||ingresoBot.instancia!==INSTANCIA||ingresoBot.tareas.get(chat)!==tarea||tarea.epoch!==arranqueBot.epoch||!arranqueBot.abierto)return
    if(ingresoBot.entradasReales.get(chat)!==tarea.entrada)return
    tarea.entrada.estado='finalizado'
    terminar=true
    if(!guardarDiario()){log('Diario no disponible; usar .analizar2 manualmente.');return}
    const informe=await analizar2(conn,null,db,ctx,{automatico:true,soloGrupo:chat,metadataInicial:meta})
    if(!informe||paused())return
    const {stats}=informe
    console.log('[KICKLID REVISIÓN AUTO]',chat,'| Coincidencias:',stats.coincidencias,
      '| Expulsiones:',stats.expulsado,'| Identidades por verificar:',stats.noverificado,'| Fallos:',stats.error)
    exito=(informe.total===0||(stats.revisados===1&&!stats.error&&!stats.sinadmin&&!stats.pendientes&&
      informe.detalle[0]?.admin==='sí'))&&!stats.noverificado
    estadoFinal=exito?'verificado':'identidades_pendientes'
  }catch(e){
    if(rate(e))pause()
    if(accesoDenegado(e)){terminar=true;estadoFinal='sin_acceso'}
    log('Revisión automática:',e.message)
  }finally{
    tarea.enCurso=false
    if(ingresoBot.instancia===INSTANCIA&&ingresoBot.tareas.get(chat)===tarea){
      if(tarea.epoch!==arranqueBot.epoch){
        tarea.proximo=Date.now()+RETRASOS_BOT[0]
        ingresoBot.estadoGrupos.set(chat,'pendiente')
      }else if(tarea.promocionPendiente&&tarea.entrada.estado==='pendiente'){
        tarea.promocionPendiente=false
        tarea.intentos=0
        tarea.proximo=Date.now()+RETRASOS_BOT[0]
      }else if(terminar){
        ingresoBot.tareas.delete(chat)
        ingresoBot.estadoGrupos.set(chat,estadoFinal||'pendiente')
        ingresoBot.vistos.set(chat,Date.now()+COOLDOWN_BOT)
        if(exito)ingresoBot.fallidos.delete(chat)
        else ingresoBot.fallidos.add(chat)
      }else if(tarea.esperaConexion){
        tarea.esperaConexion=false
      }else if(!paused()){
        tarea.intentos++
        const espera=RETRASOS_BOT[tarea.intentos]
        if(espera==null){
          ingresoBot.tareas.delete(chat)
          ingresoBot.fallidos.add(chat)
          ingresoBot.vistos.set(chat,Date.now()+COOLDOWN_BOT)
          ingresoBot.estadoGrupos.set(chat,'pendiente')
          log('Revisión automática pospuesta:',chat)
        }else tarea.proximo=Date.now()+espera
      }
    }
    mem.busy=false
    if(mem.motivosV5Pendientes)void aplicarMotivosPendientes()
    ingresoBot.activo=false
    programarRelojIngreso()
  }
}

function activarEventoIngresoBot(conn){
  const ev=conn?.ev
  if(!ev||typeof ev.on!=='function'||ingresoBot.instancia!==INSTANCIA)return
  observarConexionRevision(conn)
  if(arranqueBot.ev!==ev)return
  const anterior=ingresoBot.listeners.get(ev)
  if(anterior?.instancia===INSTANCIA)return
  if(anterior){
    const quitar=ev.off||ev.removeListener
    if(typeof quitar==='function'){
      quitar.call(ev,'group-participants.update',anterior.participantes)
      if(anterior.upsert)quitar.call(ev,'groups.upsert',anterior.upsert)
      if(anterior.conexion)quitar.call(ev,'connection.update',anterior.conexion)
    }
  }
  const participantes=dato=>{
    if(ingresoBot.instancia!==INSTANCIA||arranqueBot.ev!==ev||!isGroup(dato?.id))return
    const accion=String(dato.action||'').toLowerCase()
    invalidarMotor(conn,dato.id,accion==='add')
    if(!Array.isArray(dato.participants)||!esBotEvento(conn,ingresoBot.cuenta||[]))return
    const propio=dato.participants.some(p=>esBotEvento(conn,refsIngreso(p)))
    if(accion==='add')for(const p of dato.participants){
      const refs=refsIngreso(p)
      if(valid(refs)&&!esBotEvento(conn,refs))void agendarPersona(conn,dato.id,refs)
    }
    if(!propio)return
    if(accion==='remove'||accion==='demote'){
      if(accion==='remove') {
        ingresoBot.entradasReales.delete(dato.id)
        for(const [key,t] of ingresoBot.personas)if(t.chat===dato.id)ingresoBot.personas.delete(key)
      }
      ingresoBot.tareas.delete(dato.id)
      ingresoBot.vistos.delete(dato.id)
      ingresoBot.fallidos.delete(dato.id)
      ingresoBot.estadoGrupos.set(dato.id,accion==='demote'?'sin_admin':'sin_acceso')
      programarRelojIngreso()
    }else if(accion==='add'||accion==='promote')void agendarIngresoBot(conn,dato.id,accion)
  }
  const conexion=update=>{
    if(ingresoBot.instancia!==INSTANCIA||arranqueBot.ev!==ev)return
    if(['open','close','connecting'].includes(update?.connection))observarConexionRevision(conn,update.connection)
  }
  ev.on('group-participants.update',participantes)
  ev.on('connection.update',conexion)
  ingresoBot.listeners.set(ev,{instancia:INSTANCIA,participantes,conexion})
}

handler.before = async function (m, { conn, chatUpdate } = {}) {
  const conexion=conn||this
  activarEventoIngresoBot(conexion)
  if (!m?.isGroup) return false
  const tipo=Number(m.messageStubType)
  const t=Number(m.messageTimestamp)
  const ms=t<1e12?t*1000:t
  const reciente=chatUpdate?.type!=='append'&&Number.isFinite(ms)&&ms>0&&Math.abs(Date.now()-ms)<=120000
  if([28,32].includes(tipo)&&reciente&&
    (m.messageStubParameters||[]).some(p=>esBotEvento(conexion,refsIngreso(p)))){
    ingresoBot.entradasReales.delete(m.chat)
    for(const [key,t] of ingresoBot.personas)if(t.chat===m.chat)ingresoBot.personas.delete(key)
    ingresoBot.tareas.delete(m.chat)
    ingresoBot.vistos.delete(m.chat)
    ingresoBot.fallidos.delete(m.chat)
    ingresoBot.estadoGrupos.delete(m.chat)
    programarRelojIngreso()
    return false
  }
  if (![27,31].includes(tipo)||!reciente) return false
  invalidarMotor(conexion,m.chat,true)
  for (const raw of m.messageStubParameters || []) {
    const refs=refsIngreso(raw)
    if(esBotEvento(conexion,refs)){
      if(reciente)void agendarIngresoBot(conexion,m.chat)
      continue
    }
    await agendarPersona(conexion,m.chat,refs)
  }
  return false
}

const SERVICIO_MOTIVOS=Symbol.for('whatsapp-bot.kicklid.motivos.v1')
const logMotor=pino({name:'KICKLID V5.0'})
async function aplicarMotivosPendientes(){
  if(!mem.motivosV5Pendientes||mem.busy)return
  mem.busy=true
  mem.motivosV5Pendientes=false
  try{
    const db=await readDB(),cache=new Map()
    const origen=await aprenderBlacklist(cache)
    const cambios=await sincronizarMotivos(db,origen,cache)
    if(cambios)logMotor.info({cambios},'Motivos sincronizados')
  }catch(e){logMotor.warn('Sincronización de motivos no completada; se intentará en próxima consulta')}
  finally{mem.busy=false}
}
handler[SERVICIO_MOTIVOS]=async()=>{
  mem.motivosV5Pendientes=true
  await aplicarMotivosPendientes()
  return {pendiente:mem.motivosV5Pendientes===true}
}
handler.command = /^(kc|ls|unls|vls|analizar2)$/i
handler.help = ['kc LID [motivo]', 'ls LID [motivo]', 'unls número', 'vls', 'analizar2', 'analizar2 pendientes']
handler.tags = ['owner']
handler.group = true

if(global.conn?.ev)activarEventoIngresoBot(global.conn)
let vistoEnPlugins=false
ingresoBot.timerConexion=setInterval(()=>{
  if(ingresoBot.instancia!==INSTANCIA)return
  if(global.plugins&&typeof global.plugins==='object'){
    const activo=Object.values(global.plugins).includes(handler)
    if(activo)vistoEnPlugins=true
    else if(vistoEnPlugins){
      ingresoBot.instancia=null
      clearInterval(ingresoBot.timerConexion)
      clearTimeout(ingresoBot.timer)
      ingresoBot.timer=null
      ingresoBot.tareas.clear()
      ingresoBot.personas.clear()
      ingresoBot.vistos.clear()
      ingresoBot.fallidos.clear()
      ingresoBot.estadoGrupos.clear()
      const ev=arranqueBot.ev,registro=ev&&ingresoBot.listeners.get(ev)
      const quitar=ev?.off||ev?.removeListener
      if(registro?.instancia===INSTANCIA&&typeof quitar==='function'){
        quitar.call(ev,'group-participants.update',registro.participantes)
        if(registro.upsert)quitar.call(ev,'groups.upsert',registro.upsert)
        quitar.call(ev,'connection.update',registro.conexion)
        ingresoBot.listeners.delete(ev)
      }
      return
    }
  }
  const conn=global.conn?.ev?global.conn:arranqueBot.conn
  if(conn?.ev)activarEventoIngresoBot(conn)
  if((ingresoBot.tareas.size||ingresoBot.personas.size)&&!ingresoBot.timer&&!ingresoBot.activo)programarRelojIngreso()
},2000)
ingresoBot.timerConexion.unref?.()
programarRelojIngreso()
console.log('[KICKLID V5.0] Revisión inicial por ingreso real preparada.')

export default handler
