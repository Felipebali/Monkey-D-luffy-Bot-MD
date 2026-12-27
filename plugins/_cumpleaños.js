/** plugins/cumpleanos.js | WHATSAPP-BOT — CUMPLEAÑOS V5.0 — CELEBRATION EDITION
 * Node.js 24 · Baileys ESM · cumpleaños globales con menciones visibles
 * Conserva database/cumpleanos.json (versión 1).
 */
import {promises as fsp} from 'node:fs'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {LRUCache} from 'lru-cache'
import writeFileAtomic from 'write-file-atomic'
import {Mutex} from 'async-mutex'
import PQueue from 'p-queue'
import {z} from 'zod'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import pTimeout from 'p-timeout'
import pino from 'pino'
import {createRequire} from 'node:module'
import emojiRegex from 'emoji-regex'
dayjs.extend(utc)
dayjs.extend(timezone)
const logger=pino({name:'CUMPLE V5.0',level:'info'})
const log=(op,e)=>logger.warn({operacion:op,detalle:String(e?.message||e||'').replace(/https?:\/\/\S+/g,'[URL]').replace(/\d+@(lid|s\.whatsapp\.net|g\.us)/g,'[JID]').slice(0,180)},'Incidencia')
const require=createRequire(import.meta.url)
const optional=new Map()
function modulo(name){
  if(!optional.has(name))optional.set(name,import(name).catch(()=>null))
  return optional.get(name)
}
function es429(e){return Number(e?.output?.statusCode||e?.statusCode||e?.status)===429||/429|rate[-_ ]?overlimit|too many requests/i.test(String(e?.message||e||''))}
function pausa429(e){
  if(!es429(e))return false
  estado.pausaHasta=Math.max(estado.pausaHasta||0,Date.now()+15*60000)
  log('Pausa de consultas y saludos', 'Límite de WhatsApp; 15 minutos')
  return true
}

const ARCHIVO=path.resolve('database/cumpleanos.json')
const ZONA='America/Montevideo'
const CONFIG={tick:30000,barrido:5*60000,impulso:30000,reintento:5*60000,pausaEnvio:1200,porPagina:20,tarjetas:true,maxFotoBytes:3*1024*1024,cacheGrupos:15*60000}
const CLAVE=Symbol.for('whatsapp-bot.cumpleanos.v1')
const estado=globalThis[CLAVE]||{timer:null,ejecutando:false,conn:null,db:null}
globalThis[CLAVE]=estado
if(estado.timer)clearInterval(estado.timer)
try{estado.cron?.stop?.();estado.cron?.destroy?.()}catch{}
estado.cron=null
const instancia=Symbol('cumpleanos-v5')
estado.instancia=instancia
estado.proximo=0
estado.pendiente=true
if(!(estado.recibos instanceof Map))estado.recibos=new Map()
if(!(estado.reintentar instanceof LRUCache))estado.reintentar=new LRUCache({max:10000,ttl:10*60000})
if(!estado.mapeos)estado.mapeos=new LRUCache({max:10000,ttl:60*60000})
if(!estado.mapeosFallidos)estado.mapeosFallidos=new LRUCache({max:5000,ttl:120000})
if(!estado.escritura)estado.escritura=Promise.resolve()
if(!estado.pendientesDisco)estado.pendientesDisco=new Set()
if(!estado.mutex)estado.mutex=new Mutex()
if(!estado.colaLecturas)estado.colaLecturas=new PQueue({concurrency:3})
if(!estado.colaEnvios)estado.colaEnvios=new PQueue({concurrency:1,intervalCap:1,interval:CONFIG.pausaEnvio})
if(!Number.isFinite(estado.pausaHasta))estado.pausaHasta=0
if(!estado.gruposCache)estado.gruposCache=null

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const grupo = jid => typeof jid === 'string' && /^\d+(?:-\d+)?@g\.us$/.test(jid)
const dos = n => String(n).padStart(2, '0')
const fechaTexto = r => r.dia + ' de ' + MESES[r.mes - 1]
const tag = jid => '@' + jid.split('@')[0]

function hoy() {
    const p=dayjs().tz(ZONA)
    return {anio:p.year(),mes:p.month()+1,dia:p.date(),clave:p.format('YYYY-MM-DD')}
}

function fechaValida(d, m) {
    if (!Number.isInteger(d) || !Number.isInteger(m) || d < 1 || m < 1 || m > 12) return false
    return d <= new Date(Date.UTC(2000, m, 0)).getUTCDate()
}

function leerFecha(texto) {
    const match = /^(\d{1,2})[\/\-.](\d{1,2})(?:\s+(foto|sinfoto))?$/i.exec(texto.trim())
    if (!match) return null
    const dia = Number(match[1]), mes = Number(match[2])
    return fechaValida(dia, mes) ? { dia, mes, foto:match[3] ? match[3].toLowerCase()==='foto' : undefined } : null
}

function diaAnual(r, anio) {
    // Nacimientos del 29/02: se celebra el 28/02 en años no bisiestos.
    const max = new Date(Date.UTC(anio, r.mes, 0)).getUTCDate()
    return dayjs.utc(anio+'-'+dos(r.mes)+'-'+dos(Math.min(r.dia,max))).valueOf()
}

function faltan(r, h) {
    const desde = Date.UTC(h.anio, h.mes - 1, h.dia)
    let destino = diaAnual(r, h.anio)
    if (destino < desde) destino = diaAnual(r, h.anio + 1)
    return (destino - desde) / 86400000
}

function normalizar(v, dominio) {
    let s = String(v || '').trim().toLowerCase().replace(/:\d+(?=@)/, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')
    if (dominio && /^\+?\d+$/.test(s)) s = s.replace(/^\+/, '') + '@' + dominio
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(s) ? s : ''
}

function ids(...valores) {
    return [...new Set(valores.flat(Infinity).map(x => normalizar(x)).filter(Boolean))]
}
function pids(p) {
    if (typeof p === 'string') return ids(p)
    return ids(p?.id, p?.jid, normalizar(p?.lid, 'lid'),
        normalizar(p?.phoneNumber, 's.whatsapp.net'), normalizar(p?.pn, 's.whatsapp.net'))
}
const coinciden = (a, b) => a.some(x => b.includes(x))


// Solo relaciones PN/LID obtenidas del mensaje, metadata o Baileys.
function compatibles(refs) {
  return Array.isArray(refs)&&refs.length>0&&refs.length<=2&&refs.every(x=>normalizar(x)===x)&&
    refs.filter(x=>x.endsWith('@lid')).length<=1&&refs.filter(x=>x.endsWith('@s.whatsapp.net')).length<=1
}
async function resolverRefs(conn,refs){
  if(!compatibles(refs)||refs.length!==1)return refs
  const principal=refs[0],cached=estado.mapeos.get(principal)
  if(cached)return compatiblePar(refs,cached)
  if(estado.mapeosFallidos.has(principal))return refs
  const esLid=principal.endsWith('@lid'),mapping=conn.signalRepository?.lidMapping
  const metodo=esLid?mapping?.getPNForLID:mapping?.getLIDForPN
  if(typeof metodo!=='function')return refs
  try{
    const valor=await lectura(()=>metodo.call(mapping,principal),1200,false)
    const otro=normalizar(valor,esLid?'s.whatsapp.net':'lid')
    if(!otro||otro.endsWith('@lid')===esLid){estado.mapeosFallidos.set(principal,true);return refs}
    const nuevos=compatiblePar(refs,otro)
    if(nuevos.length===2){estado.mapeos.set(principal,otro);estado.mapeos.set(otro,principal)}
    return nuevos
  }catch(e){pausa429(e);estado.mapeosFallidos.set(principal,true);return refs}
}

function compatiblePar(a,b){const nuevos=ids(a,b);return compatibles(nuevos)?nuevos:a}
function indiceMeta(meta){
  const mapa=new Map()
  for(const p of meta?.participants||[]){
    for(const jid of pids(p)){
      if(!mapa.has(jid))mapa.set(jid,new Set())
      mapa.get(jid).add(p)
    }
  }
  return mapa
}
function participante(meta,refs,indice=indiceMeta(meta)){
  const encontrados=new Set(refs.flatMap(x=>[...(indice.get(x)||[])]))
  if(encontrados.size!==1)return null
  const p=[...encontrados][0],lista=pids(p)
  const combinados=ids(lista,refs)
  if(!compatibles(combinados))return null
  const modo=String(meta.addressingMode||meta.addressing_mode||'').toLowerCase()
  const preferido=modo==='lid'?lista.find(x=>x.endsWith('@lid')):
    modo==='pn'?lista.find(x=>x.endsWith('@s.whatsapp.net')):null
  const jid=preferido||normalizar(typeof p==='string'?p:p.id||p.jid)||lista[0]
  return jid?{jid,refs:combinados}:null
}
async function identidad(m,conn,meta){
  const principal=normalizar(m.key?.participant||m.sender)
  if(!principal)return []
  const alternos=ids(m.sender,m.key?.participantAlt,normalizar(m.key?.participantPn,'s.whatsapp.net'),
    normalizar(m.key?.participantLid,'lid'),m.senderAlt,normalizar(m.senderPn,'s.whatsapp.net'),
    normalizar(m.senderLid,'lid'))
  let refs=ids(principal,alternos)
  if(!compatibles(refs)||!Array.isArray(meta?.participants))return []
  // Los identificadores del autor vienen de Baileys, no del texto
  // escrito ni de menciones. Corroborar un único participante en el grupo.
  let p=participante(meta,refs)
  if(p){
    const comprobados=await resolverRefs(conn,p.refs)
    const confirmado=participante(meta,comprobados)
    return confirmado&&confirmado.jid===p.jid?confirmado.refs:[]
  }
  const comprobados=await resolverRefs(conn,[principal])
  if(refs.some(id=>!comprobados.includes(id)))return []
  p=participante(meta,comprobados)
  return p?.refs||[]
}
function registroValido(r){return r&&typeof r.id==='string'&&compatibles(r.refs)&&fechaValida(r.dia,r.mes)}
function globales(db){return Array.isArray(db.globales)?db.globales:[]}
function registros(db,chat){return Array.isArray(db.grupos[chat])?db.grupos[chat]:[]}
function candidatos(db,chat){
  const g=globales(db).filter(registroValido)
  return [...g,...registros(db,chat).filter(r=>registroValido(r)&&!g.some(x=>coinciden(x.refs,r.refs)))]
}
function todosRegistros(db){return [...globales(db),...Object.values(db.grupos).filter(Array.isArray).flat()].filter(registroValido)}
const filaSchema=z.object({
  id:z.string().min(1), refs:z.array(z.string()).refine(compatibles),
  dia:z.number().int(),mes:z.number().int(),
  nombre:z.string().optional(),saludado:z.string().optional(),foto:z.boolean().optional()
}).passthrough().refine(r=>fechaValida(r.dia,r.mes))
const reciboSchema=z.object({fecha:z.string(),refs:z.array(z.array(z.string()).refine(compatibles)).optional(),ids:z.array(z.string()).optional()}).passthrough()
const baseSchema=z.object({
  version:z.literal(1),grupos:z.record(z.string(),z.array(filaSchema)),
  globales:z.array(filaSchema).optional(),
  enviados:z.record(z.string(),reciboSchema).optional(),
  reservas:z.record(z.string(),reciboSchema).optional()
}).passthrough()
function parseBase(raw){
  const db=JSON.parse(raw)
  if(!baseSchema.safeParse(db).success||Object.keys(db.grupos).some(g=>!grupo(g)))throw Error('Formato inválido')
  return db
}
async function cargar(){
  if(estado.db)return estado.db
  if(!estado.lectura)estado.lectura=(async()=>{
    try{estado.db=parseBase(await fsp.readFile(ARCHIVO,'utf8'));estado.soloLectura=false;estado.archivoExistia=true}
    catch(e){
      try{
        estado.db=parseBase(await fsp.readFile(ARCHIVO+'.bak','utf8'))
        estado.soloLectura=true
        console.warn('[CUMPLE V5] Base principal no legible. Respaldo disponible en solo lectura.')
      }catch(b){
        estado.db={version:1,grupos:{},globales:[],enviados:{}}
        estado.soloLectura=e.code!=='ENOENT'||b.code!=='ENOENT'
        if(estado.soloLectura)console.error('[CUMPLE V5] Base no legible. Sin sobrescribir archivos.')
      }
    }
    return estado.db
  })()
  return estado.lectura
}
async function mutar(fn,{limpiarBackup=false,despues=null}={}){
  // Esperar escrituras heredadas de V4 antes de pasar al mutex de V5.
  await estado.escritura
  return estado.mutex.runExclusive(async()=>{
    const anterior=await cargar()
    if(estado.soloLectura)throw Error('DB_READ_ONLY')
    const siguiente=structuredClone(anterior)
    const result=fn(siguiente)
    if(result===false)return false
    if(!baseSchema.safeParse(siguiente).success)throw Error('DB_READ_ONLY')
    // No sobrescribir una reparación externa o una corrupción detectada.
    try{
      const disk=parseBase(await fsp.readFile(ARCHIVO,'utf8'))
      if(JSON.stringify(disk)!==JSON.stringify(anterior))throw Error('Cambio externo')
    }catch(e){
      if(e.code!=='ENOENT'||estado.archivoExistia===true||todosRegistros(anterior).length||Object.keys(anterior.enviados||{}).length||Object.keys(anterior.reservas||{}).length){
        estado.soloLectura=true;throw Error('DB_READ_ONLY')
      }
    }
    await fsp.mkdir(path.dirname(ARCHIVO),{recursive:true})
    await writeFileAtomic(ARCHIVO+'.bak',JSON.stringify(limpiarBackup?siguiente:anterior,null,2),{mode:0o600})
    await writeFileAtomic(ARCHIVO,JSON.stringify(siguiente,null,2),{mode:0o600})
    estado.db=siguiente;estado.archivoExistia=true
    // Devuelve un objeto con la promesa; no hay espera de red dentro del mutex.
    return despues?despues(result):result
  })
}
function nombre(m){
  return String(m.pushName||m.name||'Integrante').replace(/[\r\n\u0000-\u001f*_~`]/g,' ').trim().slice(0,45)||'Integrante'
}
const saludos=[
  'Ojalá este nuevo año de vida te regale abrazos sinceros, momentos inolvidables y personas que te hagan bien. Que nunca te falten motivos para sonreír. 🤍',
  'Que hoy sobren las risas, el cariño y las ganas de celebrar. Ojalá la vida te sorprenda con todo eso lindo que merecés. ✨',
  'Hoy empieza otro capítulo de tu historia. Que esté lleno de paz, sueños cumplidos, amistades sinceras y mucha alegría. 🫶',
  'Que este día te recuerde lo especial que es compartir la vida con quienes te quieren. Disfrutá cada instante y que vengan cosas hermosas. 💖',
  'Que los buenos recuerdos se multipliquen, que los sueños sigan creciendo y que la felicidad te encuentre en los pequeños detalles. 🌟',
  'Que este cumpleaños sea una pausa para disfrutar, agradecer y mirar hacia adelante con ilusión. ¡Te deseamos un año maravilloso! 🎈',
  'Que este nuevo capítulo venga con gente que sume, planes que ilusionen y muchas tardes para recordar. 💛',
  'Que la vida te encuentre rodeado de cariño, con sueños nuevos y tiempo para disfrutar de lo que más te gusta. 🫶',
  'Hoy vale festejar a lo grande o simplemente disfrutar de las pequeñas cosas. Que sea un día hermoso. 🎉',
  'Que los próximos meses estén llenos de buenas noticias, amistades que abracen y motivos para brindar. 🌷',
  'Ojalá recibas tanto cariño como el que merecés. Que cada vuelta al sol te traiga algo que valga la pena recordar. ✨',
  'Entre mensajes, risas y abrazos, que este día te deje un recuerdo de los que acompañan toda la vida. 🤍'
]
const saludosPlural=[
  'Qué lindo poder celebrar con ustedes. Que esta nueva vuelta al sol les traiga alegrías, cariño sincero y muchos recuerdos hermosos. 💛',
  'Hoy sobran los motivos para festejar. Que cada uno disfrute de su día a su manera y que lo que venga esté lleno de cosas buenas. 🎉',
  'Ojalá este nuevo año de vida les regale momentos tranquilos, sueños cumplidos y gente que siempre les haga bien. ✨'
]
const cuenta=n=>n===0?'¡Hoy es tu cumpleaños!':n===1?'Falta 1 día':'Faltan '+n+' días'
const espera=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function mensajeSaludo(menciones,fecha,chat){
  const personas=menciones.map(tag).join(' · ')
  const seed=createHash('sha256').update([fecha,chat,...menciones].join('|')).digest().readUInt32BE(0)
  const opciones=menciones.length===1?saludos:saludosPlural
  const saludo=opciones[seed%opciones.length]
  return (menciones.length===1?'🎂 *¡Feliz cumpleaños!*':'🎂 *¡Felices cumpleaños!*')+
    '\n\n'+personas+' 🥳\n\n'+saludo+'\n\n'+
    (menciones.length===1?'_¡Que tengas un día inolvidable!_':'_¡Que tengan un día inolvidable!_')
}
// Tarjetas generadas localmente; sin servicios externos de imágenes.
// Con foto solo si esa persona la habilitó con "cumple DD/MM foto".
const PALETAS=[
  {bg:'#14243A',fondo:'#263951',accent:'#F8CB91',soft:'#E4B9A8',paper:'#FFF3DF',balloon:'#A7C7C2'},
  {bg:'#352136',fondo:'#5A3547',accent:'#FFD79E',soft:'#E9A8B7',paper:'#FFF1EA',balloon:'#CF9ACC'},
  {bg:'#153B38',fondo:'#28534B',accent:'#FFE0A8',soft:'#EFC5A4',paper:'#F9F3D9',balloon:'#94C9BD'},
  {bg:'#24304B',fondo:'#393E67',accent:'#F6D6AC',soft:'#CFB5E5',paper:'#F8EEFF',balloon:'#A5BDFF'}
]
let fuentesListas=false,fuenteEmoji=false,fuenteTexto="sans-serif"
async function fuentes(canvas){
  if(fuentesListas)return
  fuentesListas=true
  // Registrar una familia de texto real antes de la familia emoji.
  // Un alias inexistente seguido de Noto Color Emoji puede producir letras vacías.
  const fonts=canvas.GlobalFonts
  let roboto=false
  for(const peso of ['400','700']){
    try{
      if(fonts?.registerFromPath(require.resolve('@fontsource/roboto/files/roboto-latin-'+peso+'-normal.woff2'),'Cumple Roboto'))roboto=true
    }catch{}
  }
  if(roboto)fuenteTexto='"Cumple Roboto"'
  else{
    for(const files of [
      ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf','/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf','/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf','/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf']
    ]){
      try{
        if(!fonts?.registerFromPath(files[0],'Cumple Fallback'))continue
        try{fonts.registerFromPath(files[1],'Cumple Fallback')}catch{}
        fuenteTexto='"Cumple Fallback"';break
      }catch{}
    }
  }
  for(const file of ['NotoColorEmoji9.ttf','notocoloremoji9.ttf','NotoColorEmoji.ttf','fonts/NotoColorEmoji9.ttf','fonts/NotoColorEmoji.ttf','src/NotoColorEmoji.ttf','src/fonts/NotoColorEmoji.ttf','/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf']){
    try{
      await fsp.access(file)
      if(canvas.GlobalFonts?.registerFromPath(path.resolve(file),'Cumple Emoji')){fuenteEmoji=true;break}
    }catch{}
  }
}
const dominioFoto=h=>/(^|\.)(whatsapp\.net|whatsapp\.com|fbcdn\.net)$/i.test(h)
async function avatarFoto(conn,e,canvas){
  if(e.r.foto!==true||typeof conn.profilePictureUrl!=='function'||Date.now()<estado.pausaHasta)return null
  try{
    const raw=await lectura(()=>conn.profilePictureUrl(e.jid,'image'),2500,false)
    if(!raw)return null
    const url=new URL(raw)
    if(url.protocol!=='https:'||url.username||url.password||url.port||!dominioFoto(url.hostname))return null
    const res=await fetch(url,{signal:AbortSignal.timeout(4000),redirect:'error'})
    if(!res.ok||!/^image\//i.test(res.headers.get('content-type')||'')||
       Number(res.headers.get('content-length'))>CONFIG.maxFotoBytes){await res.body?.cancel();return null}
    if(!res.body)return null
    const reader=res.body.getReader(),parts=[];let total=0
    try{
      for(;;){
        const {done,value}=await reader.read();if(done)break
        total+=value.byteLength
        if(total>CONFIG.maxFotoBytes){await reader.cancel();return null}
        parts.push(Buffer.from(value))
      }
    }finally{reader.releaseLock()}
    const data=Buffer.concat(parts)
    const ft=await modulo('file-type'),sharp=(await modulo('sharp'))?.default
    if(!ft?.fileTypeFromBuffer||typeof sharp!=='function')return null
    const tipo=await ft.fileTypeFromBuffer(data)
    if(!tipo||!['image/jpeg','image/png','image/webp','image/gif'].includes(tipo.mime))return null
    const pic=await sharp(data,{limitInputPixels:16000000}).rotate().resize(280,280,{fit:'cover'}).png().toBuffer()
    return await canvas.loadImage(pic)
  }catch(e){pausa429(e);return null}
}
function limpiaNombre(v){
  const str=String(v||'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,60)
  return (fuenteEmoji?str:str.replace(emojiRegex(),'').trim())||'Festejante'
}
function textoFit(ctx,v,x,y,w,size,color,peso='400',align='center'){
  const t=limpiaNombre(v)
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle'
  let n=size
  const font=()=>{ctx.font=peso+' '+n+'px '+fuenteTexto+(fuenteEmoji?', "Cumple Emoji"':'')+', sans-serif'}
  font()
  while(n>18&&ctx.measureText(t).width>w){n--;font()}
  let texto=t
  if(ctx.measureText(texto).width>w){
    const chars=[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(t)].map(q=>q.segment)
    while(chars.length&&ctx.measureText(chars.join('')+'…').width>w)chars.pop()
    texto=chars.join('')+'…'
  }
  ctx.fillText(texto,x,y)
}
function rect(ctx,x,y,w,h,r,color){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=color;ctx.fill()
}
function circulo(ctx,x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()}
function globo(ctx,x,y,r,fill,accent){
  ctx.save();ctx.translate(x,y);ctx.rotate(x<500?-0.15:0.18)
  ctx.fillStyle=fill;ctx.beginPath();ctx.ellipse(0,0,r,r*1.25,0,0,Math.PI*2);ctx.fill()
  ctx.fillStyle=accent;ctx.beginPath();ctx.ellipse(-r*.3,-r*.4,r*.14,r*.45,-.4,0,Math.PI*2);ctx.fill()
  ctx.beginPath();ctx.moveTo(0,r*1.25);ctx.lineTo(-7,r*1.25+12);ctx.lineTo(7,r*1.25+12);ctx.closePath();ctx.fillStyle=fill;ctx.fill()
  ctx.beginPath();ctx.moveTo(0,r*1.25+12);ctx.bezierCurveTo(-16,95,19,110,0,153);ctx.lineWidth=2;ctx.strokeStyle=accent;ctx.stroke();ctx.restore()
}
function torta(ctx,x,y,p){
  ctx.save();ctx.translate(x,y)
  rect(ctx,-88,58,176,15,7,p.accent)
  rect(ctx,-69,-5,138,62,15,p.soft)
  rect(ctx,-60,-22,120,31,12,p.paper)
  for(const i of [-43,-14,14,43])circulo(ctx,i,5,9,p.paper)
  for(const i of [-35,0,35]){
    rect(ctx,i-4,-49,8,27,3,p.accent)
    ctx.beginPath();ctx.moveTo(i,-68);ctx.quadraticCurveTo(i+12,-52,i,-52);ctx.quadraticCurveTo(i-12,-52,i,-68);ctx.fillStyle='#FFD46C';ctx.fill()
  }
  ctx.restore()
}
function pintarAvatar(ctx,e,img,x,y,r,p){
  ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.clip()
  circulo(ctx,x,y,r,p.fondo)
  if(img)ctx.drawImage(img,x-r,y-r,r*2,r*2)
  else{
    const clean=limpiaNombre(e.r.nombre).replace(emojiRegex(),'').trim()
    const inicial=clean.split(/\s+/).slice(0,2).map(v=>[...v][0]||'').join('').toUpperCase()||'♥'
    textoFit(ctx,inicial,x,y,r*1.5,r*.78,p.paper,'700')
  }
  ctx.restore();ctx.lineWidth=4;ctx.strokeStyle=p.accent;ctx.beginPath();ctx.arc(x,y,r+5,0,2*Math.PI);ctx.stroke()
}
async function tarjetaCumple(conn,lote,h,chat){
  const canvas=await modulo('@napi-rs/canvas')
  const sharp=(await modulo('sharp'))?.default
  if(!canvas?.createCanvas||typeof sharp!=='function')return null
  await fuentes(canvas)
  const prueba=canvas.createCanvas(256,64).getContext('2d')
  prueba.clearRect(0,0,256,64)
  textoFit(prueba,'Feliz cumpleaños',128,32,240,24,'#FFFFFF','700')
  const pix=prueba.getImageData(0,0,256,64).data
  let tinta=0
  for(let i=3;i<pix.length;i+=4)if(pix[i]>100)tinta++
  if(tinta<150)return null
  const seed=createHash('sha256').update([chat,h.clave,...lote.map(e=>e.jid)].join('|')).digest().readUInt32BE(0)
  const p=PALETAS[seed%PALETAS.length],multi=lote.length>1
  const mostrar=lote.slice(0,3)
  const fotos=await Promise.all(mostrar.map(e=>avatarFoto(conn,e,canvas)))
  const s=canvas.createCanvas(1000,780),ctx=s.getContext('2d')
  const grad=ctx.createLinearGradient(0,0,1000,780)
  grad.addColorStop(0,p.bg);grad.addColorStop(1,p.fondo)
  ctx.fillStyle=grad;ctx.fillRect(0,0,1000,780)
  // Distribución reproducible durante el día, sin depender de emojis rasterizados.
  let rng=seed||1
  const rnd=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296}
  for(let i=0;i<105;i++){
    const x=rnd()*1000,y=rnd()*780
    if(x>170&&x<830&&y>57&&y<720)continue
    ctx.save();ctx.translate(x,y);ctx.rotate(rnd()*6.28);ctx.globalAlpha=.35+rnd()*.5
    ctx.fillStyle=[p.accent,p.soft,p.balloon,p.paper][i%4]
    ctx.fillRect(-3,-6,4+rnd()*4,7+rnd()*7);ctx.restore()
  }
  ctx.strokeStyle=p.accent;ctx.globalAlpha=.65;ctx.lineWidth=2;ctx.beginPath();ctx.roundRect(30,30,940,720,26);ctx.stroke();ctx.globalAlpha=1
  globo(ctx,90,295,37,p.soft,p.paper);globo(ctx,144,232,29,p.balloon,p.paper)
  globo(ctx,910,295,37,p.balloon,p.paper);globo(ctx,856,232,29,p.soft,p.paper)
  textoFit(ctx,h.dia+' DE '+MESES[h.mes-1].toUpperCase(),500,80,660,23,p.accent,'700')
  textoFit(ctx,multi?'¡FELICES CUMPLEAÑOS!':'¡FELIZ CUMPLEAÑOS!',500,142,840,54,p.paper,'700')
  const xs=mostrar.length===1?[500]:mostrar.length===2?[360,640]:[275,500,725]
  const radio=mostrar.length===1?105:77
  for(let i=0;i<mostrar.length;i++){
    pintarAvatar(ctx,mostrar[i],fotos[i],xs[i],289,radio,p)
    textoFit(ctx,mostrar[i].r.nombre||'Festejante',xs[i],multi?400:428,multi?215:660,multi?26:39,p.paper,'700')
  }
  if(lote.length>mostrar.length)textoFit(ctx,'Y '+(lote.length-mostrar.length)+' más celebran hoy',500,451,770,23,p.accent,'700')
  torta(ctx,500,545,p)
  textoFit(ctx,multi?'Que disfruten su día.':'Que disfrutes tu día.',500,645,820,34,p.paper,'700')
  textoFit(ctx,'Que nunca falten motivos para sonreír.',500,695,820,25,p.accent)
  return sharp(s.toBuffer('image/png')).jpeg({quality:88,mozjpeg:true}).toBuffer()
}

function reciboValido(r,fecha){
  return r?.fecha===fecha?{fecha,refs:Array.isArray(r.refs)?r.refs.filter(compatibles):[],ids:Array.isArray(r.ids)?r.ids.filter(x=>typeof x==='string'):[]}:
    {fecha,refs:[],ids:[]}
}
function fusionRecibos(fecha,...recibos){
  const merged={fecha,refs:[],ids:[]}
  for(const r of recibos.map(x=>reciboValido(x,fecha))){
    r.ids.forEach(x=>{if(!merged.ids.includes(x))merged.ids.push(x)})
    for(const a of r.refs){if(!merged.refs.some(b=>a.length===b.length&&a.every(x=>b.includes(x))))merged.refs.push(a)}
  }
  return merged
}
function entregado(recibo,r,refs=r.refs){
  return recibo.ids.includes(r.id)||recibo.refs.some(a=>coinciden(a,refs))
}
async function guardarRecibo(chat,recibo){
  estado.recibos.set(chat,recibo)
  estado.pendientesDisco.add(chat)
  await mutar(db=>{
    if(!db.enviados)db.enviados={}
    const actual=hoy().clave
    for(const [g,r] of Object.entries(db.enviados))if(r?.fecha!==actual)delete db.enviados[g]
    if(recibo.fecha===actual)db.enviados[chat]=fusionRecibos(recibo.fecha,db.enviados[chat],recibo)
    // Conservar la marca de saludado de los registros antiguos por grupo.
    for(const r of registros(db,chat))if(registroValido(r)&&recibo.fecha===actual&&faltan(r,hoy())===0&&entregado(recibo,r))r.saludado=actual
    return true
  })
  estado.pendientesDisco.delete(chat)
}
function conexionActiva(conn){
  return Boolean(conn?.sendMessage&&conn?.groupMetadata&&conn.ws?.isOpen!==false&&
    (typeof conn.ws?.readyState!=='number'||conn.ws.readyState===1))
}
function conexion(){
  for(const conn of [global.conn,estado.conn]){
    if(conexionActiva(conn))return conn
  }
  return null
}
function vigente(){return estado.instancia===instancia}
async function resolverLista(conn,meta,lista,refsCache=new Map()){
  const indice=indiceMeta(meta)
  const out=[]
  // Resolver solo los registros sin coincidencia directa. Paralelismo limitado.
  let cursor=0
  async function worker(){
    while(cursor<lista.length){
      const r=lista[cursor++]
      let p=participante(meta,r.refs,indice)
      if(!p){
        const key=r.refs.join('|')
        if(!refsCache.has(key))refsCache.set(key,resolverRefs(conn,r.refs))
        p=participante(meta,await refsCache.get(key),indice)
      }
      if(p)out.push({r,...p})
    }
  }
  await Promise.all(Array.from({length:Math.min(8,lista.length)},worker))
  return out
}
function solicitarBarrido(){
  estado.pendiente=true
  // No acelerar más de una vez cada 30 segundos aunque haya muchos registros.
  estado.proximo=Math.min(estado.proximo||0,(estado.ultimoBarrido||0)+CONFIG.impulso)
}
function mismoRegistro(a,b){
  return a.id===b.id&&a.dia===b.dia&&a.mes===b.mes&&
    Boolean(a.foto)===Boolean(b.foto)&&String(a.nombre||'')===String(b.nombre||'')&&
    compatibles(ids(a.refs,b.refs))&&coinciden(a.refs,b.refs)
}
function recibosDia(db,chat,h){
  // Las reservas son intentos persistidos ANTES de enviar; si el proceso
  // muere o la red responde ambiguamente no se vuelve a saludar a ciegas.
  return fusionRecibos(h.clave,db.enviados?.[chat],db.reservas?.[chat],estado.recibos.get(chat))
}
function pendientesDia(db,chat,h){
  const recibo=recibosDia(db,chat,h)
  return candidatos(db,chat).filter(r=>faltan(r,h)===0&&
    (globales(db).includes(r)||r.saludado!==h.clave)&&!entregado(recibo,r))
}
async function listarGrupos(conn){
  const cached=estado.gruposCache
  if(cached?.conn===conn&&Date.now()<cached.expira)return cached.metadata
  const raw=await lectura(()=>conn.groupFetchAllParticipating(),20000)
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Grupos no disponibles')
  const metadata=new Map(Object.entries(raw).filter(([chat])=>grupo(chat)))
  estado.gruposCache={conn,metadata,expira:Date.now()+CONFIG.cacheGrupos}
  estado.gruposConocidos=new Set(metadata.keys())
  return metadata
}
async function enviarLote(conn,chat,h,encontrados){
  if(!encontrados.length||!vigente()||!conexionActiva(conn))return false
  const actual=await cargar(),recibo=recibosDia(actual,chat,h)
  const elegibles=pendientesDia(actual,chat,h),porJid=new Map()
  for(const e of encontrados){
    const r=elegibles.find(x=>mismoRegistro(x,e.r))
    if(!r||entregado(recibo,r,e.refs)||porJid.has(e.jid))continue
    porJid.set(e.jid,{...e,r})
  }
  const lote=[...porJid.values()]
  if(!lote.length)return false
  // Dibujar primero: el error de render no consume una oportunidad de saludo.
  let imagen=null
  if(CONFIG.tarjetas){
    try{imagen=await tarjetaCumple(conn,lote,h,chat)}catch(e){log('tarjeta',e)}
  }
  // Comprobar de nuevo miembros después de preparar imágenes y antes de reservar.
  // No publicar una foto, nombre o mención de alguien que ya no está.
  const meta=await lectura(()=>conn.groupMetadata(chat),15000)
  if(!Array.isArray(meta?.participants))throw Error('Participantes no disponibles')
  const index=indiceMeta(meta)
  if(lote.some(e=>{
    const p=participante(meta,e.refs,index)
    return !p||p.jid!==e.jid
  }))return false
  return estado.colaEnvios.add(async()=>{
    if(!vigente()||!conexionActiva(conn)||hoy().clave!==h.clave||Date.now()<estado.pausaHasta)return false
    const menciones=lote.map(e=>e.jid),texto=mensajeSaludo(menciones,h.clave,chat)
    const payload=imagen?{image:imagen,caption:texto,mentions:menciones}:{text:texto,mentions:menciones}
    const intento={fecha:h.clave,ids:lote.map(e=>e.r.id),refs:lote.map(e=>e.refs)}
    // Mutex: comprobar consentimiento y registro, reservar en disco y
    // arrancar la solicitud en el mismo tramo protegido (sin esperar red).
    const iniciado=await mutar(db=>{
      if(!vigente()||!conexionActiva(conn)||hoy().clave!==h.clave||Date.now()<estado.pausaHasta)return false
      const posibles=pendientesDia(db,chat,h)
      if(lote.some(e=>!posibles.some(r=>mismoRegistro(r,e.r))))return false
      if(!db.reservas)db.reservas={}
      db.reservas[chat]=fusionRecibos(h.clave,db.reservas[chat],intento)
      return true
    },{despues:()=>{
      if(!vigente()||!conexionActiva(conn)||hoy().clave!==h.clave||Date.now()<estado.pausaHasta)return false
      // Exactamente una llamada. Un error ambiguo no autoriza otro intento.
      const promesa=Promise.resolve().then(()=>conn.sendMessage(chat,payload))
      promesa.catch(()=>{})
      return {promesa}
    }})
    if(!iniciado)return false
    let resultado
    try{resultado=await limite(()=>iniciado.promesa,20000)}
    catch(e){
      pausa429(e)
      // Evitar bombardear otros grupos si parece una desconexión.
      estado.pausaHasta=Math.max(estado.pausaHasta||0,Date.now()+CONFIG.reintento)
      log('saludo sin confirmación; reservado, no se repite',e)
      return false
    }
    if(!resultado?.key?.id){
      log('saludo sin ID de respuesta; reservado, no se repite','Resultado incierto')
      return false
    }
    try{
      await mutar(db=>{
        // El registro pudo ser borrado mientras la red respondía. No
        // reintroducir sus identificadores en el archivo de recibos.
        if(hoy().clave!==h.clave)return false
        const vigentes=todosRegistros(db).filter(r=>lote.some(e=>mismoRegistro(r,e.r)))
        const permitidos=lote.filter(e=>vigentes.some(r=>mismoRegistro(r,e.r)))
        if(!permitidos.length)return false
        if(!db.enviados)db.enviados={}
        const exitos={fecha:h.clave,ids:permitidos.map(e=>e.r.id),refs:permitidos.map(e=>e.refs)}
        db.enviados[chat]=fusionRecibos(h.clave,db.enviados[chat],exitos)
        for(const r of registros(db,chat))if(faltan(r,h)===0&&entregado(exitos,r))r.saludado=h.clave
        return true
      })
    }catch(e){log('recibo no guardado; reserva persistente conservada',e)}
    logger.info({personas:lote.length,tarjeta:Boolean(imagen)},'Solicitud de saludo completada (no confirma entrega al dispositivo)')
    return true
  })
}
async function felicitar(){
  if(!vigente()||estado.ejecutando)return
  const conn=conexion()
  if(!conn||Date.now()<estado.pausaHasta)return
  const h=hoy()
  if(estado.dia!==h.clave){
    estado.dia=h.clave;estado.proximo=0;estado.pendiente=true
    estado.reintentar.clear()
    for(const [chat,r] of estado.recibos)if(r?.fecha!==h.clave)estado.recibos.delete(chat)
    for(const chat of estado.pendientesDisco)if(!estado.recibos.has(chat))estado.pendientesDisco.delete(chat)
  }
  if(Date.now()<estado.proximo)return
  estado.ejecutando=true
  estado.ultimoBarrido=Date.now()
  estado.proximo=Date.now()+CONFIG.barrido
  estado.pendiente=false
  try{
    let db=await cargar()
    if(estado.soloLectura)return
    // Eliminar únicamente recibos y reservas de fechas anteriores.
    if(['enviados','reservas'].some(k=>Object.values(db[k]||{}).some(r=>r.fecha!==h.clave))){
      await mutar(nuevo=>{
        for(const campo of ['enviados','reservas'])for(const [chat,r] of Object.entries(nuevo[campo]||{}))
          if(r.fecha!==h.clave)delete nuevo[campo][chat]
        return true
      });db=await cargar()
    }
    // Recuperación de recibos pendientes de la versión anterior en recarga.
    for(const chat of [...estado.pendientesDisco]){
      const recibo=estado.recibos.get(chat)
      if(recibo?.fecha===h.clave)try{await guardarRecibo(chat,recibo)}catch(e){log('recibo anterior',e)}
    }
    const globalHoy=globales(db).filter(r=>registroValido(r)&&faltan(r,h)===0)
    const chats=new Set(Object.keys(db.grupos).filter(chat=>grupo(chat)&&pendientesDia(db,chat,h).length))
    if(!globalHoy.length&&!chats.size)return
    const refsCache=new Map();let metadata=new Map()
    if(globalHoy.length){
      try{metadata=await listarGrupos(conn);for(const chat of metadata.keys())chats.add(chat)}
      catch(e){log('lista de grupos',e);for(const chat of estado.gruposConocidos||[])if(grupo(chat))chats.add(chat)}
    }
    for(const chat of chats){
      if(!vigente()||!conexionActiva(conn)||hoy().clave!==h.clave||Date.now()<estado.pausaHasta)break
      if((estado.reintentar.get(chat)||0)>Date.now())continue
      try{
        const cur=await cargar(),lista=pendientesDia(cur,chat,h)
        if(!lista.length)continue
        let meta=metadata.get(chat)
        if(!Array.isArray(meta?.participants))meta=await lectura(()=>conn.groupMetadata(chat),15000)
        if(!Array.isArray(meta?.participants))throw Error('Participantes no disponibles')
        const encontrados=await resolverLista(conn,meta,lista,refsCache)
        if(!vigente()||hoy().clave!==h.clave)break
        if(encontrados.length)await enviarLote(conn,chat,h,encontrados)
        estado.reintentar.delete(chat)
      }catch(e){
        pausa429(e);estado.reintentar.set(chat,Date.now()+CONFIG.reintento)
        log('barrido; se revisará nuevamente',e)
      }
    }
  }catch(e){pausa429(e);log('reloj',e)}
  finally{
    estado.ejecutando=false
    if(estado.pendiente)estado.proximo=Math.min(estado.proximo,Math.max(Date.now(),estado.ultimoBarrido+CONFIG.impulso))
  }
}

async function limite(fn,ms){
  return pTimeout(Promise.resolve().then(fn),{milliseconds:ms,message:'Tiempo de consulta agotado'})
}
function temporal(e){return /timeout|tiempo de consulta|closed|temporar|econnreset|503|502/i.test(String(e?.message||''))}
async function lectura(fn,ms=15000,reintentar=true){
  const task=async()=>{
    if(Date.now()<(estado.pausaHasta||0))throw Error('Consultas pausadas')
    try{return await estado.colaLecturas.add(()=>limite(()=>{
      if(Date.now()<(estado.pausaHasta||0))throw Error('Consultas pausadas')
      return fn()
    },ms))}
    catch(e){pausa429(e);throw e}
  }
  if(!reintentar)return task()
  const lib=await modulo('p-retry'),retry=lib?.default
  if(typeof retry==='function'){
    return retry(task,{retries:1,minTimeout:400,maxTimeout:1000,
      shouldRetry:arg=>{const e=arg?.error||arg;return !es429(e)&&temporal(e)}})
  }
  try{return await task()}catch(e){
    if(es429(e)||!temporal(e))throw e
    await espera(400);return task()
  }
}
async function obtenerMeta(conn,chat){try{return await lectura(()=>conn.groupMetadata(chat),15000)}catch{return null}}
const handler=async(m,{conn,command,text='',args=[],usedPrefix='.'})=>{
  if(!grupo(m.chat))return
  estado.conn=conn
  const prefijo=usedPrefix||'.',cmd=String(command||'cumple').toLowerCase()
  const input=String(text||args.join(' ')).trim()
  // Toda mención enviada aparece explícitamente en el texto.
  const enviar=(texto,menciones=[])=>conn.sendMessage(m.chat,{text:texto,...(menciones.length?{mentions:ids(menciones)}:{})})
  try{
    if(['cumples','cumplelista','listacumple'].includes(cmd)){
      const h=hoy(),meta=await obtenerMeta(conn,m.chat)
      if(!Array.isArray(meta?.participants))return enviar('⚠️ No pude consultar los participantes. Probá más tarde.')
      const encontrados=await resolverLista(conn,meta,candidatos(await cargar(),m.chat))
      const vistos=new Set(),lista=[]
      for(const e of encontrados){
        if(vistos.has(e.jid))continue
        vistos.add(e.jid);lista.push({...e.r,jid:e.jid,dias:faltan(e.r,h)})
      }
      lista.sort((a,b)=>a.dias-b.dias||String(a.nombre||'').localeCompare(String(b.nombre||''),'es'))
      if(!lista.length)return enviar('🎂 Todavía no hay cumpleaños registrados en este grupo.\n\nUsá *'+prefijo+'cumple 31/12* para agregar el tuyo.')
      const paginas=Math.ceil(lista.length/CONFIG.porPagina),pagina=input?Number(input):1
      if(!Number.isInteger(pagina)||pagina<1||pagina>paginas)return enviar('📅 Elegí una página del 1 al '+paginas+'.')
      const inicio=(pagina-1)*CONFIG.porPagina,visibles=lista.slice(inicio,inicio+CONFIG.porPagina)
      const lineas=[];let anterior=''
      for(const r of visibles){
        const dia=dayjs.utc(Date.UTC(h.anio,h.mes-1,h.dia)+r.dias*86400000)
        const mes=MESES[dia.month()]+' '+dia.year()
        if(mes!==anterior){if(anterior)lineas.push('');lineas.push('*'+mes[0].toUpperCase()+mes.slice(1)+'*');anterior=mes}
        lineas.push((r.dias===0?'🎉 ':'🎂 ')+dos(dia.date())+'/'+dos(dia.month()+1)+' · '+tag(r.jid)+' · '+(r.dias===0?'¡Hoy!':r.dias===1?'Mañana':r.dias+' días'))
      }
      const proximo=lista[0]
      return enviar('🗓️ *Calendario de cumpleaños*\n'+lista.length+' registrados'+(lista.some(r=>r.dias===0)?' · '+lista.filter(r=>r.dias===0).length+' hoy':'')+
        '\n\n'+(proximo.dias===0?'🎉 Hoy estamos de festejo.':'🎈 Próximo: '+fechaTexto(proximo)+' · '+cuenta(proximo.dias))+'\n\n'+lineas.join('\n')+
        (paginas>1?'\n\n_Página '+pagina+'/'+paginas+' · '+prefijo+'cumples '+(pagina<paginas?pagina+1:1)+'_':''),visibles.map(r=>r.jid))
    }
    const meta=await obtenerMeta(conn,m.chat),refs=await identidad(m,conn,meta)
    if(!compatibles(refs))return enviar('⚠️ No pude confirmar tu identidad. Probá nuevamente.')
    const autor=participante(meta,refs)?.jid||normalizar(m.key?.participant||m.sender)
    const db=await cargar(),propios=todosRegistros(db).filter(r=>coinciden(r.refs,refs))
    const todosIds=ids(refs,propios.flatMap(r=>r.refs))
    if(!compatibles(todosIds))return enviar('⚠️ Hay identificadores contradictorios. No se modificó tu registro.')
    if(!input){
      const r=propios[0]
      return enviar(r?'🎂 *Tu día especial*\n\n📅 '+fechaTexto(r)+'\n⏳ '+cuenta(faltan(r,hoy()))+'\n🖼️ Foto en tarjeta: '+(r.foto===true?'Sí':'No')+'\n\n_Para cambiarlo: '+prefijo+'cumple DD/MM [foto o sinfoto]\nPara quitarlo: '+prefijo+'cumple borrar_':
        '🎂 *Registrá tu cumpleaños*\n\nUsá *'+prefijo+'cumple 31/12*. Solo día y mes.\nSi querés incluir tu foto en la tarjeta: *'+prefijo+'cumple 31/12 foto*.\n_Al registrarte, autorizás saludos en los grupos que compartimos._')
    }
    if(/^(borrar|eliminar)$/i.test(input)){
      let eliminado=false
      await mutar(nuevo=>{
        const coincidentes=todosRegistros(nuevo).filter(r=>coinciden(r.refs,todosIds))
        if(!coincidentes.length)return false
        if(!compatibles(ids(todosIds,coincidentes.flatMap(r=>r.refs))))throw Error('IDENTITY_CONFLICT')
        nuevo.globales=globales(nuevo).filter(r=>!coincidentes.includes(r))
        for(const chat of Object.keys(nuevo.grupos))nuevo.grupos[chat]=registros(nuevo,chat).filter(r=>!coincidentes.includes(r))
        const borrados=new Set(coincidentes.map(r=>r.id))
        const all=ids(todosIds,coincidentes.flatMap(r=>r.refs))
        for(const campo of ['enviados','reservas'])for(const [chat,recibo] of Object.entries(nuevo[campo]||{})){
          recibo.ids=(recibo.ids||[]).filter(x=>!borrados.has(x))
          recibo.refs=(recibo.refs||[]).filter(x=>!coinciden(x,all))
          if(!recibo.ids.length&&!recibo.refs.length)delete nuevo[campo][chat]
        }
        eliminado=true;return true
      },{limpiarBackup:true})
      if(eliminado){
        for(const [chat,r] of estado.recibos){
          const limpio={...r,refs:(r.refs||[]).filter(a=>!coinciden(a,todosIds)),ids:(r.ids||[]).filter(id=>!propios.some(p=>p.id===id))}
          if(!limpio.refs.length&&!limpio.ids.length){estado.recibos.delete(chat);estado.pendientesDisco.delete(chat)}
          else estado.recibos.set(chat,limpio)
        }
      }
      return enviar(eliminado?'🗑️ Tu cumpleaños fue eliminado. No se programarán nuevos saludos.':'🎂 Todavía no tenés un cumpleaños registrado.')
    }
    const fecha=leerFecha(input)
    if(!fecha)return enviar('⚠️ Escribí una fecha válida. Ejemplo: *'+prefijo+'cumple 31/12*.')
    let nuevoRegistro,actualizado=false
    await mutar(nuevo=>{
      const g=globales(nuevo),coincidentes=todosRegistros(nuevo).filter(r=>coinciden(r.refs,todosIds))
      const combinados=ids(todosIds,coincidentes.flatMap(r=>r.refs))
      if(!compatibles(combinados))throw Error('IDENTITY_CONFLICT')
      actualizado=coincidentes.length>0
      nuevoRegistro={id:coincidentes[0]?.id||randomUUID(),refs:combinados,nombre:nombre(m),dia:fecha.dia,mes:fecha.mes,
        foto:fecha.foto??(coincidentes.length>0&&coincidentes.every(r=>r.foto===true)),
        saludado:coincidentes.map(r=>r.saludado).filter(Boolean).sort().at(-1)||''}
      nuevo.globales=[...g.filter(r=>!coincidentes.includes(r)),nuevoRegistro]
      for(const chat of Object.keys(nuevo.grupos))nuevo.grupos[chat]=registros(nuevo,chat).filter(r=>!coincidentes.includes(r))
      return true
    })
    await enviar((actualizado?'🎂 *Fecha actualizada*':'🎂 *¡Fecha guardada!*')+'\n\n'+(autor?tag(autor)+'\n':'')+
      '📅 '+fechaTexto(nuevoRegistro)+'\n⏳ '+cuenta(faltan(nuevoRegistro,hoy()))+
      '\n🖼️ Foto en tarjeta: '+(nuevoRegistro.foto?'Sí':'No')+'\n\n_Cuando llegue tu día, te saludaremos en los grupos que compartamos. 🤍_\n_Para quitar tu registro: '+prefijo+'cumple borrar._',autor?[autor]:[])
    if(faltan(nuevoRegistro,hoy())===0){solicitarBarrido();void felicitar()}
  }catch(e){
    pausa429(e);log('comando',e)
    const msg=e.message==='DB_READ_ONLY'?'⚠️ No pude guardar cambios de forma segura. Tu registro no se modificó.':
      e.message==='IDENTITY_CONFLICT'?'⚠️ No pude verificar los identificadores. No se modificó tu registro.':'⚠️ No pude completar el registro. Probá más tarde.'
    await enviar(msg).catch(()=>{})
  }
}
handler.command=/^(cumple|cumpleaños|cumpleanos|cumples|cumplelista|listacumple)$/i
handler.help=['cumple DD/MM','cumple','cumples','cumple borrar']
handler.tags=['group']
handler.group=true
handler.all=function(m,ctx){
  const conn=ctx?.conn||this
  if(conn?.sendMessage&&conn?.groupMetadata)estado.conn=conn
}
let vistoEnPlugins=false
function relojActivo(){
  if(!vigente())return false
  if(global.plugins&&typeof global.plugins==='object'){
    if(Object.values(global.plugins).includes(handler))vistoEnPlugins=true
    else if(vistoEnPlugins){
      clearInterval(estado.timer);estado.timer=null
      try{estado.cron?.stop?.();estado.cron?.destroy?.()}catch{}
      estado.cron=null;estado.instancia=null;return false
    }
  }
  return true
}
estado.timer=setInterval(()=>{if(relojActivo())void felicitar()},CONFIG.tick)
estado.timer.unref?.()
// Cron para medianoche, watchdog para reinicios y ejecuciones perdidas.
void (async()=>{
  const cron=await modulo('node-cron')
  if(!vigente())return
  const schedule=cron?.schedule||cron?.default?.schedule
  if(typeof schedule==='function'){
    try{
      estado.cron=schedule('0 0 * * *',()=>{if(relojActivo()){estado.proximo=0;void felicitar()}},{timezone:ZONA})
    }catch(e){log('cron',e)}
  }
  if(relojActivo())void felicitar()
})()
export default handler
