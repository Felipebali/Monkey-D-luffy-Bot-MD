/**
 * KISS V3.0 — CARIÑO / IDENTITY SYNC
 * .kiss / .beso | Node.js 24 · ESM · Baileys
 * Juego independiente: parejas.json y perfiles.json son de SOLO LECTURA.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { z } from 'zod'
import pino from 'pino'

const CONFIG = { timeout: 3500, maxConcurrent: 5, maxPending: 40, alertarParejas: true,
  cooldownAlertas: 60000, frasesAleatorias: true }
const FILE=path.join('./database','parejas.json')
const PERFIL_FILE=path.join('./database','perfiles.json')
const HERMANOS_FILE=path.join('./database','hermanos.json')
const schema=z.record(z.string(),z.unknown())
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const logger=pino({name:'KISS V3.0'})
const log=(scope,e)=>logger.warn({scope,tipo:e?.name||'Error',detalle:String(e?.message||e||'').replace(/\d{7,}(?::\d+)?@(lid|s\.whatsapp\.net|g\.us)/gi,'[JID]').slice(0,160)},'Incidencia')
const KEY=Symbol.for('whatsapp-bot.kiss.v3')
const runtime=globalThis[KEY]||(globalThis[KEY]={
  queue:new PQueue({concurrency:CONFIG.maxConcurrent}),
  mapping:new WeakMap(),
  phrases:new LRUCache({max:3000,ttl:86400000}),
  messages:new LRUCache({max:10000,ttl:600000}),
  alerts:new LRUCache({max:3000,ttl:CONFIG.cooldownAlertas})
})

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
  // Resolver juntos y comprobar contra metadatos/mapeo antes de utilizar.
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

const BESOS = [
  '{a} le mandó un beso a {b}. 😘',
  '{a} sorprendió a {b} con un besito. 💋',
  '{a} le dedicó un beso especial a {b}. 💌',
  '{a} le regaló un poquito de cariño a {b}. 🫶',
  '{a} envió un beso enorme para {b}. 💞',
  '{a} saludó a {b} con un beso amistoso. 😊',
  '{a} le dejó un besito a {b}. 🥰',
  '{a} lanzó un beso directo hacia {b}. 💋',
  '{a} le mandó un beso lleno de ternura a {b}.',
  '{a} sorprendió a {b} con mucho cariño. 💕',
  '{a} le dedicó un beso de película a {b}. 🎬',
  '{a} le envió un beso inesperado a {b}. 😳',
  '{a} mandó un besito con destino a {b}. 💌',
  '{a} le regaló una sonrisa y un beso a {b}.',
  '{a} le mandó un beso con buena energía a {b}.',
  '{a} dejó un beso para {b}. 🌹',
  '{a} le dedicó un besito cariñoso a {b}.',
  '{a} envió un beso gigante a {b}. 😘',
  '{a} le mandó un beso sorpresa a {b}.',
  '{a} compartió un poquito de ternura con {b}.',
  '{a} le dedicó un beso desde el corazón a {b}.',
  '{a} envió un beso con entrega inmediata a {b}.',
  '{a} le regaló un besito amistoso a {b}.',
  '{a} activó el modo cariñoso con {b}. 💋',
  '{a} acaba de enviarle un beso a {b}.'
]

// ============================================================
// 💑 BESOS ENTRE NOVIOS — 20 FRASES
// ============================================================

const BESOS_NOVIOS = [
  '{a} le dio un beso lleno de amor a su pareja {b}.',
  '{a} sorprendió a su amor {b} con un besito.',
  '{a} le dedicó un beso romántico a {b}.',
  '{a} le recordó a {b} cuánto cariño le tiene.',
  '{a} le regaló un beso especial a su pareja {b}.',
  '{a} llenó de ternura a su amor {b}.',
  '{a} le mandó un beso de novela a {b}.',
  '{a} compartió un momento romántico con {b}.',
  '{a} le dedicó un besito a su persona especial {b}.',
  '{a} le mandó un beso directamente al corazón de {b}.',
  '{a} le regaló otro recuerdo bonito a {b}.',
  '{a} activó el modo enamorado con {b}.',
  '{a} le envió todo su cariño a {b} en un beso.',
  '{a} sorprendió a su pareja {b} con mucho amor.',
  '{a} le dedicó un beso digno de una película a {b}.',
  '{a} sumó otro momento bonito junto a {b}.',
  '{a} le mandó un beso interminable a {b}.',
  '{a} le dejó un besito lleno de ternura a {b}.',
  '{a} le regaló un instante romántico a {b}.',
  '{a} y {b} sumaron otro capítulo a su historia.'
]

// ============================================================
// 💍 BESOS ENTRE CASADOS — 20 FRASES
// ============================================================

const BESOS_CASADOS = [
  '{a} le mandó un beso lleno de cariño a {b}.',
  '{a} le recordó a {b} la magia de su boda.',
  '{a} sorprendió a su amor de matrimonio {b}.',
  '{a} le dedicó un beso digno de recién casados a {b}.',
  '{a} renovó su cariño con un beso para {b}.',
  '{a} le mandó un beso especial a {b}.',
  '{a} compartió otro momento especial con {b}.',
  '{a} le dedicó un beso lleno de ternura a {b}.',
  '{a} le dedicó un beso eterno a {b}.',
  '{a} le recordó a {b} su historia de amor.',
  '{a} le mandó un besito a {b}.',
  '{a} le regaló un beso lleno de recuerdos a {b}.',
  '{a} sorprendió a {b} con un beso de aniversario.',
  '{a} le mandó un besito a su pareja de matrimonio {b}.',
  '{a} le dedicó un beso con anillo incluido a {b}.',
  '{a} y {b} celebraron su matrimonio con un beso.',
  '{a} le envió un beso especial a su gran amor {b}.',
  '{a} compartió un beso de película con {b}.',
  '{a} le regaló otro momento matrimonial a {b}.',
  '{a} y {b} siguen sumando recuerdos a su matrimonio.'
]

// ============================================================
// 💨 BESOS AL AIRE — 15 FRASES
// ============================================================

const BESOS_AIRE = [
  '{a} mandó un beso al aire. 😘',
  '{a} repartió cariño por todo el grupo.',
  '{a} dejó un besito flotando en el ambiente.',
  '{a} lanzó un beso para quien lo necesite.',
  '{a} mandó un beso sin destinatario.',
  '{a} envió un beso directamente al universo.',
  '{a} activó el modo besitos gratis.',
  '{a} repartió besos.',
  '{a} dejó un beso perdido por el grupo.',
  '{a} lanzó un beso y Cupido perdió el rumbo.',
  '{a} mandó un beso sin dirección de entrega.',
  '{a} envió un beso al espacio exterior.',
  '{a} dejó un poquito de cariño en el ambiente.',
  '{a} mandó un beso con destino desconocido.',
  '{a} lanzó un besito para alegrar el día.'
]

// ============================================================
// 😂 BESOS PROPIOS — 15 FRASES
// ============================================================

const BESOS_PROPIOS = [
  '{a} se mandó un beso. ¡Amor propio!',
  '{a} activó la autoestima al máximo.',
  '{a} no necesita compañía para mandar besitos.',
  '{a} se regaló un poquito de cariño.',
  '{a} se dedicó un beso de protagonista.',
  '{a} se enamoró de su propio reflejo.',
  '{a} se mandó un beso VIP.',
  '{a} acaba de demostrar amor propio.',
  '{a} se regaló un besito exclusivo.',
  '{a} es su propio admirador secreto.',
  '{a} se dedicó un beso premium.',
  '{a} se mandó un beso con envío gratuito.',
  '{a} decidió consentirse un poquito.',
  '{a} se convirtió en su propio Cupido.',
  '{a} se regaló un beso legendario.'
]


const TITULOS = {
  normal:['💋 Un besito','💌 De corazón','🌷 Un detalle bonito','✨ Beso sorpresa'],
  novios:['💞 Un gesto de amor','💌 Para vos, mi amor','🌷 Un beso especial'],
  casados:['💍 Un beso para siempre','🤍 Su historia continúa','💞 Un poquito de amor'],
  aire:['💋 Besito al aire','🌷 Un poquito de cariño'],
  propio:['🫶 Amor propio','💖 Un beso para mí'],
  alerta:['👀 Cupido se enteró','💌 Un beso inesperado','🌷 Pequeño giro de guion']
}

function elegir(lista,key) {
  const prev=runtime.phrases.get(key)
  let i=CONFIG.frasesAleatorias?randomInt(lista.length):0
  if(CONFIG.frasesAleatorias&&lista.length>1&&Number.isInteger(prev)&&prev<lista.length){
    i=randomInt(lista.length-1)
    if(i>=prev)i++
  }
  runtime.phrases.set(key,i)
  return lista[i]
}

async function leer(file) {
  try {
    const data=JSON.parse(await fs.readFile(file,'utf8'))
    if(!schema.safeParse(data).success||!Object.entries(data).every(([key,row])=> !['__proto__','constructor','prototype'].includes(key)&&object(row))){
      throw new Error('Base de datos inválida')
    }
    return {data,valido:true}
  }catch(e){
    if(e.code==='ENOENT')return {data:{},valido:true}
    log(path.basename(file),e)
    return {data:{},valido:false}
  }
}
function construirGrafo(fuentes) {
  const graph=new Map()
  for(const [data,field] of fuentes){
    for(const [key,row] of Object.entries(data)){
      if(!normalizarId(key)||!Array.isArray(row[field]))continue
      const ids=idsUnicos(key,row[field])
      for(const id of ids){
        if(!graph.has(id))graph.set(id,new Set())
        for(const alias of ids)graph.get(id).add(alias)
      }
    }
  }
  return graph
}
function expandir(graph,refs) {
  const all=new Set(comprobar(refs))
  for(const id of all){
    for(const alias of graph.get(id)||[])all.add(alias)
    comprobar([...all])
  }
  return [...all]
}
function indexar(data,field) {
  const index=new Map()
  for(const [key,row] of Object.entries(data)){
    if(!normalizarId(key))continue
    const ids=idsUnicos(key,Array.isArray(row[field])?row[field]:[])
    for(const id of ids){
      if(!index.has(id))index.set(id,new Set())
      index.get(id).add(key)
    }
  }
  return index
}
async function contextoSocial() {
  const [parejas,hermanos,perfil]=await Promise.all([leer(FILE),leer(HERMANOS_FILE),leer(PERFIL_FILE)])
  return {
    parejas,perfil,
    graph:construirGrafo([[parejas.data,'aliases'],[hermanos.data,'aliases'],[perfil.data,'privacyAliases']]),
    index:indexar(parejas.data,'aliases'),
    perfilIndex:indexar(perfil.data,'privacyAliases')
  }
}
async function identidadSocial(conn,members,social,refs) {
  const initial=await identidad(conn,members,refs)
  const expanded=expandir(social.graph,initial.ids)
  return expanded.length!==initial.ids.length?identidad(conn,members,expanded):initial
}
function registro(social,refs) {
  const ids=expandir(social.graph,refs)
  const keys=new Set()
  for(const id of ids)for(const key of social.index.get(id)||[])keys.add(key)
  if(keys.size>1)throw new Error('Registros PN/LID duplicados')
  return {key:[...keys][0]||null,ids}
}
function privada(social,refs) {
  if(!social.perfil.valido)return true
  try{
    const ids=expandir(social.graph,refs)
    const rows=new Set()
    for(const id of ids)for(const k of social.perfilIndex.get(id)||[])rows.add(k)
    return [...rows].some(k=>social.perfil.data[k]?.privacidad?.relaciones===true)
  }catch(e){log('privacidad',e);return true}
}
async function relacion(conn,members,social,who) {
  if(!social.parejas.valido)return null
  const a=registro(social,who.ids)
  if(!a.key)return null
  const u=social.parejas.data[a.key]
  if(!u?.pareja||u.estado==='soltero')return null
  const other=await identidadSocial(conn,members,social,[u.pareja])
  const b=registro(social,other.ids)
  if(!b.key||a.key===b.key)return null
  const v=social.parejas.data[b.key]
  if(!v?.pareja||v.estado==='soltero')return null
  const back=await identidadSocial(conn,members,social,[v.pareja])
  if(registro(social,back.ids).key!==a.key)return null
  return {a:a.key,b:b.key,idsA:a.ids,idsB:b.ids,other,
    privada:privada(social,a.ids)||privada(social,b.ids),
    casados:u.estado==='casados'||v.estado==='casados'||Boolean(u.matrimonioFecha||v.matrimonioFecha)}
}
const tag=jid=>'@'+String(jid).split('@')[0]
const visible=(body,ids)=>idsUnicos(ids).filter(j=>new RegExp('@'+j.split('@')[0]+'(?!\\d)').test(body))
const escena=(array,a,b,key)=>elegir(array,key).replace(/\{([ab])\}/g,(_,v)=>v==='a'?tag(a):tag(b))
async function enviar(conn,chat,title,body,ids=[]) {
  const text='*'+title+'*\n\n'+body
  // Un mensaje por comando; si la entrega es ambigua, no volver a enviar.
  const ok=await limitado(async()=>{await conn.sendMessage(chat,{text,mentions:visible(text,ids)});return true},12000)
  if(!ok)log('envío','Sin confirmación de entrega')
}
async function ejecutar(m,extra) {
  const conn=extra.conn,chat=m.chat
  const key=chat+'|kiss'
  let members=await miembrosDe(conn,chat,extra)
  const authorRefs=refsAutor(m),targetRefs=refsObjetivo(m)
  if(members.length&&(!participante(members,authorRefs)||(targetRefs.length&&!participante(members,targetRefs)))){
    const updated=await miembrosDe(conn,chat,{},true)
    if(updated.length)members=updated
  }
  let social=await contextoSocial()
  const a=await identidadSocial(conn,members,social,authorRefs)
  if(!a.jid)return
  const si=a.jid
  const texto=async(kind,body,ids)=>enviar(conn,chat,elegir(TITULOS[kind],key+':titulo:'+kind),body,ids)
  if(!targetRefs.length){
    if(m.quoted||menciones(m).length||ctxs(m).some(c=>c.stanzaId||c.quotedMessage)){
      return enviar(conn,chat,'💌 Cupido','No pude reconocer a quién respondiste.')
    }
    return texto('aire',escena(BESOS_AIRE,si,si,key+':aire'),[si])
  }
  const b=await identidadSocial(conn,members,social,targetRefs)
  if(intersecta(a.ids,b.ids))return texto('propio',escena(BESOS_PROPIOS,si,si,key+':propio'),[si])
  const bot=await identidadSocial(conn,members,social,idsUnicos(conn.user?.id,normalizarId(conn.user?.lid,'lid')))
  if(intersecta(b.ids,bot.ids)||(!menciones(m).length&&(m.quoted?.key?.fromMe===true||m.quoted?.fromMe===true))){
    return enviar(conn,chat,'🤍 Un beso para Cupido',tag(si)+' me mandó un besito. ¡Qué lindo!',[si])
  }
  if(!b.miembro||!b.jid)return enviar(conn,chat,'💌 Cupido','No pude identificar a esa persona en el grupo.')
  const di=b.jid
  // Consultar las relaciones en una lectura fresca, sin guardar nunca los JSON.
  social=await contextoSocial()
  const [ra,rb]=await Promise.all([relacion(conn,members,social,a),relacion(conn,members,social,b)])
  const publicPair=ra&&rb&&!ra.privada&&!rb.privada&&ra.a===rb.b&&ra.b===rb.a
  const normal=()=>texto('normal',escena(BESOS,si,di,key+':normal'),[si,di])
  if(publicPair){
    // Verificar la privacidad inmediatamente antes de revelar el vínculo.
    const fresh=await contextoSocial()
    if(privada(fresh,a.ids)||privada(fresh,b.ids)||!fresh.parejas.valido)return normal()
    const [checkA,checkB]=await Promise.all([relacion(conn,members,fresh,a),relacion(conn,members,fresh,b)])
    if(!checkA||!checkB||checkA.b!==checkB.a||checkB.b!==checkA.a||checkA.privada||checkB.privada)return normal()
    const kind=checkA.casados||checkB.casados?'casados':'novios'
    return texto(kind,escena(kind==='casados'?BESOS_CASADOS:BESOS_NOVIOS,si,di,key+':'+kind),[si,di])
  }
  // No avisar a terceros si el vínculo es privado, incompleto o no puede
  // comprobarse. No se etiqueta a una persona ausente del grupo.
  const candidates=[
    [ra,b.ids,si],[rb,a.ids,di]
  ].filter(([r,other])=>r&&!r.privada&&!intersecta(r.idsB,other))
  if(CONFIG.alertarParejas&&candidates.length){
    const latest=await contextoSocial()
    const checked=[]
    for(const [r,,jid] of candidates){
      if(privada(latest,r.idsA)||privada(latest,r.idsB)||!latest.parejas.valido)continue
      const nowUser=jid===si?a:b
      const current=await relacion(conn,members,latest,nowUser)
      if(!current||current.privada||current.b!==r.b)continue
      const partner=participante(members,current.idsB)
      const id=jidParticipante(partner)
      if(!partner||!id||id===si||id===di)continue
      checked.push({partner:id,jid,casados:current.casados,key:[current.a,current.b].sort().join('|')})
    }
    const alerts=[]
    const mentions=[si,di]
    const unique=new Set()
    for(const x of checked){
      const k=chat+':'+x.key
      if(unique.has(k)||runtime.alerts.has(k))continue
      unique.add(k);runtime.alerts.set(k,true)
      mentions.push(x.partner)
      alerts.push((x.casados?'💍 ':'💞 ')+tag(x.jid)+' y '+tag(x.partner)+(x.casados?' están casados.':' son pareja.'))
    }
    if(alerts.length){
      return texto('alerta',escena(BESOS,si,di,key+':alerta')+'\n\n'+alerts.join('\n'),mentions)
    }
  }
  return normal()
}
const handler=async(m,extra={})=>{
  const conn=extra.conn
  if(!conn?.sendMessage||!String(m?.chat||'').endsWith('@g.us')||m.key?.fromMe||m.fromMe)return
  const lock=m.key?.id?m.chat+'|'+m.key.id:null
  if(lock&&runtime.messages.has(lock))return
  if(runtime.queue.size+runtime.queue.pending>=CONFIG.maxPending)return
  if(lock)runtime.messages.set(lock,true)
  try{
    await runtime.queue.add(()=>ejecutar(m,extra))
  }catch(e){
    log('kiss',e)
    await enviar(conn,m.chat,'💌 Cupido','No pude verificar esa identidad. Probá citando o mencionando nuevamente.').catch(err=>log('respuesta',err))
  }
}
handler.help=['kiss @usuario','beso @usuario']
handler.tags=['fun']
handler.command=/^(kiss|beso)$/i
handler.group=true
logger.info('KISS V3.0 cargado — lectura social')
export default handler
