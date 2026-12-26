/**
 * 📂 plugins/topparejas.js
 *
 * 🏆 TOP PAREJAS ULTRA V3.0
 * 👑 Royal Love Edition
 *
 * 💞 WHATSAPP-BOT
 * Compatible con PAREJAS ULTRA V3.4 y PERFIL ULTRA V3.6
 */

import fs from 'fs'
import path from 'path'
import { randomInt } from 'crypto'
import { createRequire } from 'module'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { z } from 'zod'
import PQueue from 'p-queue'
import { LRUCache } from 'lru-cache'
import pino from 'pino'
import emojiRegex from 'emoji-regex'
import pTimeout from 'p-timeout'
import dayjs from 'dayjs'

const logger = pino({ name:'TOP PAREJAS V3.0' })
const recordSchema = z.record(z.string(), z.record(z.string(), z.unknown()))
const PERFIL = './database/perfiles.json'
const HERMANOS = './database/hermanos.json'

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
    activos: new Set(),
    queue: new PQueue({ concurrency: 3 }),
    names: new PQueue({ concurrency: 4 }),
    mappings: new WeakMap()
  }
}

const STATE = globalThis[STATE_KEY]
if (!STATE.queue) STATE.queue = new PQueue({concurrency:3})
if (!STATE.names) STATE.names = new PQueue({concurrency:4})
if (!STATE.mappings) STATE.mappings = new WeakMap()
const seg = new Intl.Segmenter('es', {granularity:'grapheme'})
const graphemes = s => [...seg.segment(String(s ?? ''))].map(v=>v.segment)

// ============================================================
// 🔤 FUENTES
// ============================================================

let FONT = '"RankingRoboto"'
let textReady = false, emojiReady = false
function registrarFuentes() {
  if (textReady) return
  for (const weight of ['400','700']) {
    try { textReady = Boolean(GlobalFonts.registerFromPath(require.resolve('@fontsource/roboto/files/roboto-latin-'+weight+'-normal.woff2'),'RankingRoboto')) || textReady } catch {}
  }
  if (!textReady) {
    for (const [regular,bold] of [
      ['fonts/Roboto-Regular.ttf','fonts/Roboto-Bold.ttf'],
      ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf','/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf','/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf']
    ]) {
      try {
        if (fs.existsSync(regular) && GlobalFonts.registerFromPath(path.resolve(regular),'RankingRoboto')) {
          if (fs.existsSync(bold)) GlobalFonts.registerFromPath(path.resolve(bold),'RankingRoboto')
          textReady = true; break
        }
      } catch {}
    }
  }
  if (!textReady) throw Error('Fuente de texto no disponible')
  for (const file of ['NotoColorEmoji.ttf','NotoColorEmoji9.ttf','notocoloremoji9.ttf',
    'fonts/NotoColorEmoji.ttf','fonts/NotoColorEmoji9.ttf','fonts/notocoloremoji9.ttf',
    'src/fonts/NotoColorEmoji.ttf','src/NotoColorEmoji.ttf','lib/NotoColorEmoji.ttf',
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf']) {
    try {
      if (fs.existsSync(file)&&GlobalFonts.registerFromPath(path.resolve(file),'RankingEmoji')) {
        emojiReady = true; break
      }
    } catch {}
  }
  if (!emojiReady) {
    try { emojiReady = /Noto Color Emoji|Segoe UI Emoji|Apple Color Emoji/i.test(String(GlobalFonts.families||'')) } catch {}
  }
}
async function loadDB(file=FILE) {
  try {
    const data=JSON.parse(await fs.promises.readFile(file,'utf8'))
    if(!recordSchema.safeParse(data).success || Object.keys(data).some(k=>['__proto__','constructor','prototype'].includes(k))) {
      throw Error('Base social inválida')
    }
    return data
  } catch(e) { if(e.code==='ENOENT')return {}; throw e }
}

const normalizarJid=(value,domain='s.whatsapp.net')=>{
  const s=String(value||'').trim().toLowerCase().replace(/@c\.us$/,'@s.whatsapp.net')
  if(/^\+?\d+$/.test(s))return s.replace(/^\+/,'')+'@'+domain
  return /^\d+(?::\d+)?@(s\.whatsapp\.net|lid)$/.test(s)?s.replace(/:\d+@/,'@'):''
}
const jidValido=id=>Boolean(normalizarJid(id))
const tag=jid=>'@'+normalizarJid(jid).split('@')[0]
const idsUnicos=(...values)=>[...new Set(values.flat(Infinity).map(v=>normalizarJid(v)).filter(Boolean))]
const compatible=ids=>ids.filter(id=>id.endsWith('@lid')).length<=1&&ids.filter(id=>id.endsWith('@s.whatsapp.net')).length<=1
const elegir=lista=>lista[randomInt(lista.length)]
const participantIds=p=>idsUnicos(p?.id,p?.jid,normalizarJid(p?.lid,'lid'),p?.phoneNumber,p?.pn)
const primary=p=>normalizarJid(p?.id||p?.jid)
async function conTimeout(p,ms=1500) {
  try{return await pTimeout(Promise.resolve(p),{milliseconds:ms,fallback:()=>null})}catch{return null}
}
async function obtenerIdentidades(conn,jid) {
  const id=normalizarJid(jid)
  if(!id)return []
  if(!STATE.mappings.has(conn))STATE.mappings.set(conn,new LRUCache({max:5000,ttl:60000}))
  const cache=STATE.mappings.get(conn)
  if(cache.has(id))return idsUnicos(id,cache.get(id))
  const isLid=id.endsWith('@lid'),domain=isLid?'s.whatsapp.net':'lid'
  const mapping=conn.signalRepository?.lidMapping,method=isLid?'getPNForLID':'getLIDForPN'
  if(typeof mapping?.[method]!=='function')return [id]
  const alt=normalizarJid(await conTimeout(Promise.resolve().then(()=>mapping[method](id))),domain)
  if(alt.endsWith('@'+domain)){cache.set(id,alt);return idsUnicos(id,alt)}
  return [id]
}
async function getMembers(conn,m,extra) {
  if(Array.isArray(extra.participants))return extra.participants
  if(Array.isArray(extra.groupMetadata?.participants))return extra.groupMetadata.participants
  if(typeof conn.groupMetadata!=='function')return []
  const meta=await conTimeout(Promise.resolve().then(()=>conn.groupMetadata(m.chat)),3500)
  return Array.isArray(meta?.participants)?meta.participants:[]
}

// ============================================================
// 👑 VERIFICACIÓN DE OWNERS
// ============================================================

async function verificarOwner(m,conn,isOwner,isROwner) {
  if(isOwner||isROwner||m.key?.fromMe||m.fromMe)return true
  const author=normalizarJid(m.key?.participant||m.sender)
  if(!author)return false
  const refs=idsUnicos(author,m.key?.participantAlt,normalizarJid(m.sender)===author?m.senderAlt:null,
    await obtenerIdentidades(conn,author))
  if(!compatible(refs))return false
  const owners=idsUnicos((Array.isArray(global.owner)?global.owner:[global.owner])
    .map(v=>Array.isArray(v)?v[0]:v))
  return refs.some(id=>owners.includes(id))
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

const RANGOS = [
  [0,'Recién enamorados','💌','#cbd5e1'],
  [100,'Corazones unidos','💕','#f472b6'],
  [250,'Amor verdadero','❤️','#fb7185'],
  [500,'Amor inquebrantable','💎','#67e8f9'],
  [1000,'Almas gemelas','🔥','#fb923c'],
  [2500,'Pareja legendaria','👑','#fbbf24'],
  [5000,'Amor eterno','♾️','#c084fc'],
  [10000,'Unión trascendental','🌌','#a5b4fc']
]
function nivelAmor(puntos) {
  const [,nombre,emoji,color]=RANGOS.findLast(v=>puntos>=v[0])||RANGOS[0]
  return {nombre,emoji,color}
}
function counter(value) {
  if(value===undefined||value===null)return null
  if((typeof value!=='number'&&typeof value!=='string')||String(value).trim()===''||
    !Number.isSafeInteger(Number(value))||Number(value)<0)throw Error('Contador inválido')
  return Number(value)
}
function shared(rows,field) {
  const values=rows.map(row=>counter(row[field])).filter(v=>v!==null)
  return values.length?Math.max(...values):null
}
function fechaValida(value) {
  if(value===null||value===undefined||value==='')return 0
  const input=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value
  if(typeof input!=='number'&&typeof input!=='string')return 0
  const date=new Date(input).getTime()
  return Number.isFinite(date)&&date>0&&date<=Date.now()?date:0
}
const clock=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Montevideo',year:'numeric',month:'2-digit',day:'2-digit'})
const todayUY=()=>clock.format(new Date())
function diasFecha(value) {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null
  const n=Date.parse(value+'T00:00:00Z')
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n/86400000:null
}
function racha(rows) {
  const record=shared(rows,'rachaPareja')
  if(record===null)return null
  const last=rows.map(r=>r.ultimaActividadDia).filter(d=>diasFecha(d)!==null).sort().at(-1)
  const diff=last?diasFecha(todayUY())-diasFecha(last):Infinity
  if(diff<0||diff>1)return 0
  return shared(rows.filter(r=>r.ultimaActividadDia===last),'rachaPareja')
}

function tiempoRelacion(fecha) {
  fecha = fechaValida(fecha)

  if (!fecha) return 'Sin fecha registrada'

  const ms = Math.max(
    0,
    dayjs().diff(dayjs(fecha),'millisecond')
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

// Índice de identidades propio, no vincula LID y PN por sus dígitos.
// Los datos se usan exclusivamente en lectura.
function makeIdentityGraph(db,hermanos,perfil,members) {
  const graph=new Map()
  const link=raw=>{
    const ids=idsUnicos(raw)
    for(const id of ids){
      if(!graph.has(id))graph.set(id,new Set())
      for(const alias of ids)graph.get(id).add(alias)
    }
  }
  for(const [data,field] of [[db,'aliases'],[hermanos,'aliases'],[perfil,'privacyAliases']]){
    for(const [key,row] of Object.entries(data))if(jidValido(key)){
      link([key,Array.isArray(row[field])?row[field]:[]])
    }
  }
  for(const p of members)link(participantIds(p))
  const expand=refs=>{
    const all=new Set(idsUnicos(refs))
    for(const id of all){
      for(const alias of graph.get(id)||[])all.add(alias)
      if(!compatible([...all]))throw Error('Identidad contradictoria')
    }
    return [...all]
  }
  return {link,expand}
}
function recordIndex(db) {
  const map=new Map()
  for(const key of Object.keys(db)){
    const id=normalizarJid(key)
    if(!id)continue
    if(!map.has(id))map.set(id,[])
    map.get(id).push(key)
  }
  return map
}
function resolve(index,ids){
  const keys=[...new Set(ids.flatMap(id=>index.get(id)||[]))]
  if(keys.length>1)throw Error('Registros de identidad duplicados')
  return keys[0]||null
}
function privacyIndex(perfil,graph){
  const hidden=new Set(),ambiguous=new Set()
  for(const [key,row] of Object.entries(perfil)){
    if(row?.privacidad?.relaciones!==true)continue
    const raw=idsUnicos(key,Array.isArray(row.privacyAliases)?row.privacyAliases:[])
    if(!raw.length)throw Error('Privacidad sin identidad verificable')
    try{for(const id of graph.expand(raw))hidden.add(id)}
    catch{for(const id of raw)ambiguous.add(id)}
  }
  return refs=>{
    const ids=graph.expand(refs)
    return ids.some(id=>hidden.has(id)||ambiguous.has(id))
  }
}
async function snapshot(conn,members,learn=true) {
  const [db,hermanos,perfil]=await Promise.all([loadDB(),loadDB(HERMANOS),loadDB(PERFIL)])
  const graph=makeIdentityGraph(db,hermanos,perfil,members)
  const index=recordIndex(db)
  if(learn&&typeof conn.signalRepository?.lidMapping==='object'){
    // Resolver las referencias antiguas que no existen por su dominio original.
    // También intenta vincular los registros con privacidad activada.
    const pending=new Set()
    for(const [key,row] of Object.entries(perfil)){
      if(!row?.privacidad?.relaciones)continue
      try{const refs=graph.expand([key]);if(refs.length===1)pending.add(refs[0])}catch{}
    }
    for(const [key,row] of Object.entries(db)){
      if(!row.pareja)continue
      try {
        const refs=graph.expand([row.pareja])
        if(!resolve(index,refs)&&refs.length===1)pending.add(refs[0])
        const self=graph.expand([key])
        if(self.length===1&&self[0].endsWith('@lid'))pending.add(self[0])
      } catch{}
    }
    const queue=new PQueue({concurrency:6})
    const deadline=Date.now()+3500
    await Promise.allSettled([...pending].slice(0,48).map(id=>queue.add(async()=>{
      if(Date.now()>=deadline)return
      const ids=await obtenerIdentidades(conn,id)
      if(ids.length>1)graph.link(ids)
    })))
  }
  return {db,graph,index,private:privacyIndex(perfil,graph)}
}
function mentionFor(ids,members) {
  const found=members.filter(p=>participantIds(p).some(j=>ids.includes(j)))
  if(found.length>1)throw Error('Participante ambiguo')
  const jid=primary(found[0])
  if(jid&&ids.includes(jid))return jid
  return ids.find(id=>id.endsWith('@s.whatsapp.net'))||ids.find(id=>id.endsWith('@lid'))
}
function recopilarParejas(snap,members) {
  const {db,graph,index}=snap
  const parejas=[],seen=new Set()
  for(const [id,row] of Object.entries(db)){
    if(!row.pareja||row.estado==='soltero')continue
    try{
      const a=graph.expand([id])
      if(resolve(index,a)!==id)continue
      const bKey=resolve(index,graph.expand([row.pareja]))
      if(!bKey||bKey===id)continue
      const b=graph.expand([bKey]),other=db[bKey]
      if(!other?.pareja||other.estado==='soltero'||resolve(index,graph.expand([other.pareja]))!==id)continue
      const clave=[id,bKey].sort().join('|')
      if(seen.has(clave))continue
      seen.add(clave)
      if(snap.private(a)||snap.private(b))continue
      const rows=[row,other]
      for(const field of ['amor','interaccionesPareja','interaccionesPersonales','rachaPareja','mejorRachaPareja'])shared(rows,field)
      const amor=shared(rows,'amor')??0
      const casados=rows.some(r=>r.estado==='casados'||fechaValida(r.matrimonioFecha))
      const dates=rows.map(r=>fechaValida(r.relacionFecha)).filter(Boolean)
      const married=rows.map(r=>fechaValida(r.matrimonioFecha)).filter(Boolean)
      const best=[shared(rows,'rachaPareja'),shared(rows,'mejorRachaPareja')].filter(v=>v!==null)
      const u1=mentionFor(a,members),u2=mentionFor(b,members)
      if(!u1||!u2||u1===u2)continue
      parejas.push({clave,u1,u2,refs:[a,b],amor,casados,
        relacionFecha:dates.length?Math.min(...dates):0,
        matrimonioFecha:married.length?Math.min(...married):0,nivel:nivelAmor(amor),
        interacciones:shared(rows,'interaccionesPareja'),racha:racha(rows),
        mejorRacha:best.length?Math.max(...best):null})
    }catch(error){logger.warn({type:error?.name},'Relación omitida por datos contradictorios o inválidos')}
  }
  return parejas.sort((a,b)=>b.amor-a.amor||
    (a.relacionFecha||Number.MAX_SAFE_INTEGER)-(b.relacionFecha||Number.MAX_SAFE_INTEGER)||a.clave.localeCompare(b.clave))
}
async function privacidadVigente(conn,members,parejas) {
  const fresh=await snapshot(conn,members,false)
  return parejas.every(p=>p.refs.every(ids=>!fresh.private(ids)))
}
function mentionList(text,ids){
  return idsUnicos(ids).filter(id=>new RegExp('@'+id.split('@')[0]+'(?!\\d)').test(text))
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
    (total, p) => Math.min(Number.MAX_SAFE_INTEGER,total + p.amor),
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
  return graphemes(String(nombre || '')
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim()).slice(0,35).join('')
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

        if (limpio && !/^\+?[\d -]+$/.test(limpio) && !/@(?:lid|s\.whatsapp\.net)/i.test(limpio)) return limpio
      }
    }
  } catch {
    // Utilizar nombre alternativo.
  }

  return 'Usuario'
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

function runs(ctx,value,size,bold=false){
  const content=emojiReady?String(value??''):String(value??'').replace(emojiRegex(),'')
  const list=[]
  for(const part of graphemes(content)){
    const font=emojiReady&&emojiRegex().test(part)?size+'px "RankingEmoji", "Noto Color Emoji"':
      (bold?'bold ':'')+size+'px '+FONT
    if(list.at(-1)?.font===font)list.at(-1).text+=part
    else list.push({font,text:part})
  }
  for(const run of list){ctx.font=run.font;run.width=ctx.measureText(run.text).width}
  return list
}
function measure(ctx,value,size,bold){return runs(ctx,value,size,bold).reduce((n,r)=>n+r.width,0)}
function texto(ctx,contenido,x,y,size,color='#ffffff',negrita=false,alineacion='left'){
  ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='middle'
  const parts=runs(ctx,contenido,size,negrita),width=parts.reduce((n,r)=>n+r.width,0)
  let pos=alineacion==='center'?x-width/2:alineacion==='right'?x-width:x
  for(const run of parts){ctx.font=run.font;ctx.fillText(run.text,pos,y);pos+=run.width}
}
function ajustarTexto(ctx,contenido,maxAncho,size,negrita=false){
  const parts=graphemes(contenido)
  if(measure(ctx,parts.join(''),size,negrita)<=maxAncho)return parts.join('')
  while(parts.length&&measure(ctx,parts.join('')+'…',size,negrita)>maxAncho)parts.pop()
  return parts.join('')+'…'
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

async function crearImagen(top, stats, conn, filtro = 'todos') {
  registrarFuentes()
  const tema = elegir(TEMAS)

  const nombres = await Promise.all(
    top.map(async pareja => {
      const [nombre1, nombre2] =
        await Promise.all([
          STATE.names.add(()=>obtenerNombre(conn,pareja.u1)),
          STATE.names.add(()=>obtenerNombre(conn,pareja.u2))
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
    filtro==='casados'?'TOP MATRIMONIOS':filtro==='novios'?'TOP NOVIAZGOS':'TOP PAREJAS',
    500,
    230,
    filtro==='todos'?68:55,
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
      titulo: 'VISIBLES',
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
      ajustarTexto(ctx,p.nivel.nombre+(p.interacciones===null?'':' · '+formatoPuntos(p.interacciones)+' inter.'),510,19,true),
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
      p.racha===null?tiempoRelacion(p.relacionFecha):'Racha: '+p.racha+' d',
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
    'TOP PAREJAS ULTRA V3.0',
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

function crearMensaje(top,stats,filtro) {
  const titulo=filtro==='casados'?'💍 TOP MATRIMONIOS':filtro==='novios'?'💑 TOP NOVIAZGOS':'🏆 TOP PAREJAS'
  const lines=['*'+titulo+'*','',
    '💞 Parejas visibles: '+stats.total+'  •  💍 Casados: '+stats.casados,
    '💗 Amor acumulado: '+formatoPuntos(stats.puntos),'']
  top.forEach((p,i)=>{
    const medal=['🥇','🥈','🥉'][i]||'💗'
    lines.push(medal+' *'+(i+1)+'.* '+tag(p.u1)+' '+(p.casados?'💍':'❤️')+' '+tag(p.u2),
      (p.casados?'Casados':'Novios')+' · *'+formatoPuntos(p.amor)+' pts* · '+p.nivel.nombre)
    const details=[]
    if(p.interacciones!==null)details.push(formatoPuntos(p.interacciones)+' interacciones')
    if(p.racha!==null)details.push('🔥 '+p.racha+' d')
    if(p.mejorRacha!==null)details.push('🏆 '+p.mejorRacha+' d')
    if(details.length)lines.push(details.join(' · '))
    if(CONFIG.mostrarTiempo)lines.push('Juntos: '+tiempoRelacion(p.relacionFecha))
    lines.push('')
  })
  return lines.join('\n')+'_WHATSAPP-BOT · Royal Love_'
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

📄 *.topparejas texto*
Ranking sin imagen.

❤️ *NIVELES DE AMOR*

${RANGOS.map(([pts,name,emoji])=>emoji+' '+formatoPuntos(pts)+' — '+name).join('\n')}

🔒 Exclusivo para owners.

╰━━━━━━━━━━━━━━━━⬣
       💜 WHATSAPP-BOT`

// ============================================================
// 🏆 HANDLER PRINCIPAL
// ============================================================

const runHandler = async (
  m,
  {
    conn,
    command,
    text,
    isOwner,
    isROwner,
    ...extra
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
    const members = await getMembers(conn,m,extra)
    const snap = await snapshot(conn,members)
    const parejas = recopilarParejas(snap,members)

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

💞 *ESTADÍSTICAS DE PAREJAS VISIBLES*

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

      if(!await privacidadVigente(conn,members,parejas))return m.reply('🔒 La privacidad cambió. Consultá nuevamente.')
      return await conn.sendMessage(
        m.chat,
        {
          text: mensaje,
          mentions: mentionList(mensaje,menciones)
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

No hay ${estado} visibles para mostrar.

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

    const mentions = mentionList(mensaje,top.flatMap(p=>[p.u1,p.u2]))

    // --------------------------------------------------------
    // 🎨 GENERAR IMAGEN
    // --------------------------------------------------------

    let imagen = null

    if (CONFIG.enviarImagen && opcion!=='texto') {
      try {
        imagen = await crearImagen(
          top,
          stats,
          conn,
          filtro
        )
      } catch (error) {
        if (CONFIG.debug) {
          logger.warn({type:error?.name},'No se pudo generar la tarjeta')
        }
      }
    }

    // --------------------------------------------------------
    // 📤 ENVIAR RESULTADO
    // --------------------------------------------------------

    if(!await privacidadVigente(conn,members,parejas))return m.reply('🔒 La privacidad cambió. Consultá nuevamente.')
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
    logger.warn({type:error?.name,code:error?.code},'Error preparando ranking')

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

const handler=async(m,extra={})=>{
  if(!extra.conn||!String(m.chat||'').endsWith('@g.us'))return
  if(STATE.queue.size>=5)return m.reply('⏳ El ranking está ocupado. Probá en unos segundos.')
  return STATE.queue.add(()=>runHandler(m,extra))
}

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

export default handler
