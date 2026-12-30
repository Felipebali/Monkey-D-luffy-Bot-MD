// WORK ULTRA V4.5 — RECIBOS SIMPLES · UYU virtual · Node 24 ESM · sin Canvas
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { Mutex } from 'async-mutex'
import { LRUCache } from 'lru-cache'
import writeFileAtomic from 'write-file-atomic'
import { z } from 'zod'
import DecimalLib from 'decimal.js'
import pino from 'pino'
const Decimal=DecimalLib.clone({precision:40})
const FILE=path.resolve('database/work-ultra.json'), SHIFT=28800000, LEGACY=86400000
const HOUR=3600000, WEEK=7*LEGACY, MAX_WEEK_HOURS=168
const KEY=Symbol.for('whatsapp-bot.work-ultra.v1')
if(!globalThis[KEY]) globalThis[KEY]={busy:false}
const mem=globalThis[KEY]
if(!mem.mutex)mem.mutex=new Mutex()
if(!Number.isSafeInteger(mem.pending))mem.pending=0
if(!(mem.avisos instanceof LRUCache))mem.avisos=new LRUCache({max:1000,ttl:15000})
if(!mem.identity)mem.identity=new WeakMap()
const logger=pino({name:'WORK ULTRA V4.5',level:'info'})
const money=n=>{const d=new Decimal(n).toDecimalPlaces(2);return '$ '+new Intl.NumberFormat('es-UY',{minimumFractionDigits:d.isInteger()?0:2,maximumFractionDigits:2}).format(d.toNumber())+' UYU'}
const porHora=(salary,h)=>money(new Decimal(salary).div(h))
const norm=(v,domain='s.whatsapp.net')=>{let s=String(v||'').trim().toLowerCase().replace(/:\d+@/,'@').replace(/@c\.us$/,'@s.whatsapp.net');if(/^\+?\d+$/.test(s))s=s.replace('+','')+'@'+domain;return /^\d+@(lid|s\.whatsapp\.net)$/.test(s)?s:''}
const unicos=(...v)=>[...new Set(v.flat(Infinity).map(x=>norm(x)).filter(Boolean))]
const checked=a=>{
 if(!a.length)throw Error('No pude identificar al usuario.')
 if(a.filter(x=>x.endsWith('@lid')).length>1||a.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.')
 return a
}
const refsParticipante=p=>unicos(typeof p==='string'?p:null,p?.id,p?.jid,norm(p?.lid,'lid'),p?.phoneNumber,p?.pn,p?.phoneJid)
const intersect=(a,b)=>a.some(x=>b.includes(x))
async function limitado(fn,ms=1500){
 let timer
 try{return await Promise.race([Promise.resolve().then(fn),new Promise(r=>{timer=setTimeout(()=>r(null),ms)})])}
 catch{return null}finally{clearTimeout(timer)}
}
function cacheIdentidad(conn){
 if(!mem.identity.has(conn))mem.identity.set(conn,new LRUCache({max:3000,ttl:60000}))
 return mem.identity.get(conn)
}
async function ids(conn,...vs){
 const a=checked(unicos(vs))
 const cache=cacheIdentidad(conn)
 if(a.length===1){
  const j=a[0], map=conn.signalRepository?.lidMapping, domain=j.endsWith('@lid')?'s.whatsapp.net':'lid'
  const method=j.endsWith('@lid')?'getPNForLID':'getLIDForPN'
  let other=cache.get(j)
  if(!other&&typeof map?.[method]==='function')other=norm(await limitado(()=>map[method](j)),domain)
  if(other?.endsWith('@'+domain))a.push(other)
 }
 const b=checked(unicos(a))
 if(b.length===2){
  for(const [a1,a2] of [[b[0],b[1]],[b[1],b[0]]]){
   const old=cache.get(a1)
   if(old&&old!==a2){cache.delete(a1);cache.delete(old);throw Error('Identidad contradictoria.')}
  }
  cache.set(b[0],b[1]);cache.set(b[1],b[0])
 }
 return b
}
async function participantes(conn,m,extra={}){
 if(Array.isArray(extra.participants)&&extra.participants.length)return extra.participants
 if(Array.isArray(extra.groupMetadata?.participants)&&extra.groupMetadata.participants.length)return extra.groupMetadata.participants
 if(typeof conn.groupMetadata!=='function')return []
 const meta=await limitado(()=>conn.groupMetadata(m.chat),5000)
 return Array.isArray(meta?.participants)?meta.participants:[]
}
async function identidadGrupo(conn,ps,...values){
 const initial=checked(unicos(values))
 const find=refs=>{const matches=ps.filter(p=>intersect(refsParticipante(p),refs));if(matches.length>1)throw Error('Identidad ambigua en el grupo.');return matches[0]}
 const first=find(initial)
 const a=await ids(conn,initial,refsParticipante(first))
 return checked(unicos(a,refsParticipante(find(a))))
}
function contextos(m){
 let node=m.message||{}
 for(let i=0;i<6;i++){
  const next=node.ephemeralMessage?.message||node.viewOnceMessage?.message||node.viewOnceMessageV2?.message||node.viewOnceMessageV2Extension?.message||node.documentWithCaptionMessage?.message
  if(!next)break;node=next
 }
 const direct=[node.extendedTextMessage?.contextInfo,node.imageMessage?.contextInfo,node.videoMessage?.contextInfo,node.documentMessage?.contextInfo,node.audioMessage?.contextInfo,node.stickerMessage?.contextInfo].filter(Boolean)
 return direct.length?direct:[m.msg?.contextInfo,m.contextInfo].filter(Boolean)
}
function menciones(m){
 const ctx=contextos(m), raw=unicos(ctx.flatMap(c=>c.mentionedJid||[]))
 if(raw.length)return raw
 if(m.quoted||ctx.some(c=>c.stanzaId||c.quotedMessage))return []
 return unicos(m.mentionedJid||[])
}
function cita(m){
 const q=m.quoted,c=contextos(m).find(x=>x.stanzaId||x.quotedMessage)
 if(!q&&!c)return []
 if([q?.chat,q?.key?.remoteJid,c?.remoteJid].some(j=>typeof j==='string'&&j.endsWith('@g.us')&&j!==m.chat))throw Error('Citá un mensaje de este grupo.')
 const id=q?.key?.id||q?.id
 if(c?.stanzaId&&id&&c.stanzaId!==id)throw Error('Cita contradictoria.')
 const primary=norm(c?.participant)||norm(q?.key?.participant)||norm(q?.sender)
 if(!primary)return []
 return checked(unicos(primary,norm(c?.participant)===primary?c?.participantAlt:null,norm(q?.key?.participant)===primary?q?.key?.participantAlt:null,norm(q?.sender)===primary?q?.senderAlt:null))
}
function autor(m){
 const key=norm(m.key?.participant),sender=norm(m.sender)
 return checked(unicos(key||sender,key?m.key?.participantAlt:null,sender===key||!key?m.senderAlt:null))
}
async function objetivo(conn,ps,m){
 const ms=menciones(m),q=ms.length?[]:cita(m)
 if(!ms.length&&!q.length)throw Error('Mencioná al usuario o citá su mensaje.')
 const aliases=await identidadGrupo(conn,ps,ms.length?ms[0]:q)
 if(ms.some(j=>!aliases.includes(j)))throw Error('Elegí un solo usuario.')
 return aliases
}
function quitarEtiqueta(text,aliases){
 const allowed=new Set(aliases.map(j=>j.split('@')[0]))
 let invalida=false
 const clean=String(text).replace(/(?:^|\s)@(\d+)(?=\s|$)/g,(all,n)=>{if(!allowed.has(n)){invalida=true;return all}return ' '}).trim()
 if(invalida)throw Error('La mención no corresponde a la persona seleccionada.')
 return clean
}
// Unificar únicamente cuentas cuya equivalencia PN/LID está comprobada.
function reconciliar(d,a){
 const keys=Object.keys(d.users).filter(k=>[k,...d.users[k].ids].some(x=>a.includes(x)));
 if(keys.length<2)return account(d,a);
 const aliases=[...new Set([...a,...keys.flatMap(k=>[k,...d.users[k].ids])])];
 if(aliases.filter(x=>x.endsWith('@lid')).length>1||aliases.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.');
 if(keys.filter(k=>d.offers[k]).length>1||d.contracts.filter(c=>keys.includes(c.worker)&&vigente(c)).length>1)throw Error('Hay contratos u ofertas duplicados. Se requiere revisión del owner.');
 const k=keys.find(x=>d.offers[x])||keys[0];
 for(const old of keys){if(old===k)continue;const u=d.users[old],v=d.users[k];v.balance=add(v.balance,u.balance);v.earned=add(v.earned,u.earned);v.owner=Boolean(v.owner||u.owner);if(d.offers[old]){d.offers[k]=d.offers[old];delete d.offers[old]}for(const c of d.contracts){if(c.worker===old)c.worker=k;if(c.boss===old)c.boss=k}for(const o of Object.values(d.offers))if(o.boss===old)o.boss=k;for(const r of (d.movements||[])){if(r.actor===old)r.actor=k;if(r.target===old)r.target=k}for(const r of (d.receipts||[])){if(r.worker===old)r.worker=k;if(r.issuer===old)r.issuer=k;for(const line of r.details)if(line.boss===old)line.boss=k}delete d.users[old]}
 d.users[k].ids=aliases;return k;
}
// Las etiquetas internas se resuelven únicamente al enviar el mensaje.
const tag=k=>`\uE000${k}\uE001`
async function enviarMenciones(conn,m,d,reply,ps=[]){
 const keys=[...new Set([...reply.matchAll(/\uE000([^\uE001]+)\uE001/g)].map(x=>x[1]))]
 if(!keys.length)return m.reply(reply)
 const labels=new Map(),mentions=new Set()
 for(const k of keys){
  const aliases=unicos(k,d?.users?.[k]?.ids||[])
  const matches=ps.filter(p=>intersect(refsParticipante(p),aliases))
  let jid=''
  if(matches.length===1){
   try{checked(unicos(aliases,refsParticipante(matches[0])));jid=norm(typeof matches[0]==='string'?matches[0]:matches[0].id||matches[0].jid)||norm(matches[0].lid,'lid')}catch{}
  }
  if(!jid&&matches.length===0){
   // Fuera del grupo no revelar el número guardado. Mantener la mención del autor si es verificable.
   const author=norm(m.key?.participant)||norm(m.sender)
   if(aliases.includes(author))jid=author
  }
  if(jid){mentions.add(jid);labels.set(k,'@'+jid.split('@')[0])}
  else labels.set(k,'Usuario')
 }
 const text=reply.replace(/\uE000([^\uE001]+)\uE001/g,(_,k)=>labels.get(k)||'Usuario')
 return conn.sendMessage(m.chat,{text,mentions:[...mentions]},{quoted:m})
}

// Base V1 compatible: validar, conservar copia anterior y escribir de forma atómica.
const nat=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const positivo=nat.min(1)
const importeValido=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=Number.MAX_SAFE_INTEGER&&new Decimal(n).decimalPlaces()<=2
const importeSchema=z.number().refine(importeValido)
const tarifaSchema=importeSchema.refine(n=>n>0)
const jidSchema=z.string().regex(/^\d+@(lid|s\.whatsapp\.net)$/)
const usuario=z.object({ids:z.array(jidSchema).min(1),balance:importeSchema,earned:importeSchema,owner:z.boolean().optional()}).passthrough()
const cierre=z.union([nat,z.null(),z.literal(false)]).optional()
const contratoBase=z.object({id:z.string().min(1),worker:jidSchema,boss:jidSchema,job:z.string().min(1),start:nat,closed:cierre,advance:importeSchema.optional()})
const contrato=z.union([
 contratoBase.extend({mode:z.literal('weekly'),hourlyRate:tarifaSchema,weeklyHours:positivo.max(MAX_WEEK_HOURS),paidHours:nat}).passthrough(),
 contratoBase.extend({mode:z.literal('legacy').optional(),salary:importeSchema.refine(n=>n>0),days:positivo,end:nat,paid:nat,shiftMs:nat.optional()}).passthrough()
])
const ofertaBase=z.object({id:z.string().min(1),boss:jidSchema,job:z.string().min(1),kind:z.string().optional(),base:z.string().nullable().optional(),created:nat.optional(),counter:tarifaSchema.nullable().optional()})
const oferta=z.union([
 ofertaBase.extend({mode:z.literal('weekly'),hourlyRate:tarifaSchema,weeklyHours:positivo.max(MAX_WEEK_HOURS)}).passthrough(),
 ofertaBase.extend({mode:z.literal('legacy').optional(),salary:tarifaSchema,days:positivo,shiftMs:nat.optional()}).passthrough()
])
const movimiento=z.object({id:z.string().min(1),time:nat,type:z.string(),actor:jidSchema,target:jidSchema,amount:importeSchema,legacyReceiptNumber:positivo.optional()}).passthrough()
const reciboLinea=z.object({
 contractId:z.string().min(1),boss:jidSchema,job:z.string().min(1),mode:z.enum(['weekly','legacy']),
 units:positivo,hours:positivo,rate:tarifaSchema,weeklyHours:positivo.max(MAX_WEEK_HOURS).optional(),shiftHours:positivo.optional(),
 from:nat,to:nat,gross:importeSchema,offset:importeSchema,net:importeSchema
}).passthrough()
const reciboSchema=z.object({
 id:z.string().regex(/^RH-\d{6,}$/),seq:positivo,worker:jidSchema,issuer:jidSchema,time:nat,
 source:z.enum(['cobrar','pagarsueldo','pagarnomina']),payroll:z.string().regex(/^NM-\d{6,}$/).nullable(),
 balanceBefore:importeSchema,balanceAfter:importeSchema,details:z.array(reciboLinea).min(1)
}).passthrough()
const dbSchema=z.object({version:z.literal(1),users:z.record(z.string(),usuario),contracts:z.array(contrato),offers:z.record(z.string(),oferta),expenses:importeSchema.optional(),movements:z.array(movimiento).optional(),processed:z.record(z.string(),nat).optional(),receipts:z.array(reciboSchema).optional(),receiptSeq:nat.optional(),payrollSeq:nat.optional()}).passthrough()
function validarDB(data){
 const parsed=dbSchema.safeParse(data)
 if(!parsed.success)throw Error('Base de datos inválida. No se modificó ningún saldo.')
 if(!data.expenses&&data.expenses!==0)data.expenses=0
 if(!data.movements)data.movements=[]
 if(!data.processed)data.processed={}
 if(!data.receipts)data.receipts=[]
 if(data.receiptSeq===undefined)data.receiptSeq=0
 if(data.payrollSeq===undefined)data.payrollSeq=0
 const recibosIds=new Set(),recibosSeq=new Set()
 let maxRecibo=data.receiptSeq,maxNomina=data.payrollSeq
 for(const r of data.receipts){
  if(recibosIds.has(r.id)||recibosSeq.has(r.seq)||r.id!==codigoSecuencial('RH',r.seq)||!data.users[r.worker]||!data.users[r.issuer])throw Error('Registro de recibos inconsistente.')
  recibosIds.add(r.id);recibosSeq.add(r.seq);maxRecibo=Math.max(maxRecibo,r.seq)
  if(r.payroll)maxNomina=Math.max(maxNomina,Number(r.payroll.slice(3)))
  if(!Number.isSafeInteger(maxNomina))throw Error('Numeración de nómina inválida.')
  for(const x of r.details){
   if(!data.users[x.boss]||x.from>x.to||x.to>r.time||x.offset>x.gross||producto(x.units,x.rate)!==x.gross||sub(x.gross,x.offset)!==x.net||x.hours!==x.units*(x.mode==='weekly'?1:x.shiftHours)||x.mode==='weekly'&&!x.weeklyHours)throw Error('Detalle de recibo inconsistente.')
  }
  if(add(r.balanceBefore,sum(r.details.map(x=>x.net)))!==r.balanceAfter)throw Error('Importe de recibo inconsistente.')
 }
 const oldNumbers=new Map()
 for(const m of data.movements){
  if(m.legacyReceiptNumber===undefined)continue
  const n=m.legacyReceiptNumber,key=claveHistorica(m)
  if(!esSalario(m)||!data.users[m.target]||recibosSeq.has(n)||recibosIds.has(referenciaHistorica(m))&&data.receipts.some(r=>r.id===referenciaHistorica(m)&&r.worker===m.target))throw Error('Numeración histórica inconsistente.')
  if(oldNumbers.has(n)&&oldNumbers.get(n)!==key)throw Error('Número de recibo histórico duplicado.')
  oldNumbers.set(n,key);maxRecibo=Math.max(maxRecibo,n)
 }
 data.receiptSeq=maxRecibo;data.payrollSeq=maxNomina
 const contractIds=new Set()
 for(const [key,u] of Object.entries(data.users)){
  if(!norm(key)||norm(key)!==key||!u.ids.includes(key))throw Error('Identidad inválida en la base.')
  checked(unicos(u.ids))
 }
 for(const c of data.contracts){
  if(contractIds.has(c.id)||!data.users[c.worker]||!data.users[c.boss]||c.worker===c.boss||(c.closed&&c.closed<c.start))throw Error('Contrato inconsistente en la base.')
  contractIds.add(c.id)
  if(semanal(c)){
   if(c.paidHours>unidades(c))throw Error('Horas cobradas inconsistentes.')
   producto(c.hourlyRate,c.weeklyHours)
  }else{
   if(c.end<c.start||c.paid>c.days)throw Error('Contrato anterior inconsistente.')
   producto(c.salary,c.days)
  }
 }
 for(const [key,o] of Object.entries(data.offers)){
  if(!data.users[key]||!data.users[o.boss]||key===o.boss)throw Error('Oferta inconsistente en la base.')
  producto(tarifa(o),semanal(o)?o.weeklyHours:o.days)
  if(o.counter)producto(o.counter,semanal(o)?o.weeklyHours:o.days)
  if(!o.kind)o.kind=o.base?'renovarcontrato':'nuevo'
 }
 return data
}
const snapshots=new WeakMap()
async function leerActual(){
 try{return await fs.promises.readFile(FILE,'utf8')}
 catch(e){if(e.code==='ENOENT')return null;throw e}
}
async function load(){
 const raw=await leerActual()
 if(raw===null&&fs.existsSync(FILE+'.bak'))throw Error('Base principal ausente. Revisá la copia de seguridad; no se restauró automáticamente.')
 const d=validarDB(raw===null?{version:1,users:{},contracts:[],offers:{},expenses:0}:JSON.parse(raw))
 asignarNumerosHistoricos(d)
 snapshots.set(d,raw)
 return d
}
async function save(d){
 validarDB(d)
 if(!snapshots.has(d))throw Error('Transacción sin lectura previa.')
 const previo=snapshots.get(d),nuevo=JSON.stringify(d,null,2)
 if(nuevo===previo)return
 await fs.promises.mkdir(path.dirname(FILE),{recursive:true})
 if(await leerActual()!==previo)throw Error('La base cambió durante la operación. Intentá nuevamente.')
 if(previo!==null)await writeFileAtomic(FILE+'.bak',previo,{mode:0o600,fsync:true})
 if(await leerActual()!==previo)throw Error('La base cambió antes de guardar.')
 await writeFileAtomic(FILE,nuevo,{mode:0o600,fsync:true})
 snapshots.set(d,nuevo)
}
const MUTACIONES=new Set('ofrecercontrato aceptarcontrato rechazarcontrato negociarcontrato cobrar renunciar transferir aceptarnegociacion rechazarnegociacion aumento ascender despedir renovarcontrato bono emitirdinero pagarnomina pagarsueldo adelanto retirardinero'.split(' '))
const MAX_REPETIDOS=4000, VIDA_REPETIDOS=7*86400000
function claveMensaje(m,cmd){
 const id=m.key?.id||m.id
 return id?createHash('sha256').update(m.chat+'|'+String(id)+'|'+cmd).digest('hex'):''
}
function deduplicar(d,key){
 if(!key)return
 const now=Date.now()
 for(const [k,t] of Object.entries(d.processed))if(now-t>VIDA_REPETIDOS)delete d.processed[k]
 d.processed[key]=now
 const keys=Object.keys(d.processed)
 if(keys.length>MAX_REPETIDOS)for(const k of keys.sort((a,b)=>d.processed[a]-d.processed[b]).slice(0,keys.length-MAX_REPETIDOS))delete d.processed[k]
}
function account(d,a){const matches=Object.entries(d.users).filter(([k,u])=>intersect([k,...u.ids],a));if(matches.length>1)throw Error('Identidades duplicadas: requiere revisión.');if(matches.length){const [k,u]=matches[0];const all=[...new Set([...u.ids,...a])];if(all.filter(x=>x.endsWith('@lid')).length>1||all.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.');u.ids=all;return k}const k=a.find(x=>x.endsWith('@s.whatsapp.net'))||a[0];d.users[k]={ids:a,balance:0,earned:0};return k}
const integer=(v,max=100000000)=>{if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v))||Number(v)<1||Number(v)>max)throw Error('Ingresá un número entero válido entre 1 y '+max+'.');return Number(v)}
function deDecimal(value){
 const d=new Decimal(value),n=d.toNumber()
 if(!importeValido(n)||!d.eq(new Decimal(n)))throw Error('El importe supera el límite monetario.')
 return n
}
function monto(v,max=100000000){
 const text=String(v).trim()
 if(!/^\d+(?:[.,]\d{1,2})?$/.test(text))throw Error('Ingresá un importe válido, por ejemplo 150 o 149,50.')
 const d=new Decimal(text.replace(',','.'))
 if(d.lte(0)||d.gt(max))throw Error('El importe debe ser mayor a 0 y hasta '+max+'.')
 return deDecimal(d)
}
const add=(a,b)=>deDecimal(new Decimal(a).plus(b))
const sub=(a,b)=>deDecimal(new Decimal(a).minus(b))
const producto=(a,b)=>deDecimal(new Decimal(a).times(b))
const clean=v=>String(v||'').replace(/[\r\n\x00-\x1f\uE000\uE001]/g,' ').trim().slice(0,80)
const semanal=c=>c?.mode==='weekly'
const vigente=(c,now=Date.now())=>Boolean(c&&!c.closed&&(semanal(c)||now<c.end))
const active=(d,k)=>d.contracts.find(c=>c.worker===k&&vigente(c))
const unit=c=>c.shiftMs===SHIFT?SHIFT:LEGACY
const days=(c,now=Date.now())=>Math.max(0,Math.min(c.days,Math.floor((Math.min(now,c.closed||c.end,c.end)-c.start)/unit(c))))
const tarifa=c=>semanal(c)?c.hourlyRate:c.salary
const pagadas=c=>semanal(c)?c.paidHours:c.paid
function unidades(c,now=Date.now()){
 if(!semanal(c))return days(c,now)
 const elapsed=Math.max(0,Math.min(now,c.closed||now)-c.start)
 // Una semana móvil desde la aceptación. Sin timers: tiempo transcurrido = horas acreditables.
 return Math.floor(elapsed/WEEK)*c.weeklyHours+Math.floor((elapsed%WEEK)*c.weeklyHours/WEEK)
}
const horasPorUnidad=c=>semanal(c)?1:unit(c)/HOUR
const unidadesPendientes=(c,now=Date.now())=>Math.max(0,unidades(c,now)-pagadas(c))
const bruto=(c,now=Date.now())=>producto(unidadesPendientes(c,now),tarifa(c))
const due=(c,now=Date.now())=>{const n=bruto(c,now);return sub(n,Math.min(n,c.advance||0))}
const sum=(values)=>values.reduce((n,v)=>add(n,v),0)
const semanalBruto=c=>producto(c.hourlyRate,c.weeklyHours)
const tarifaTexto=c=>money(tarifa(c))+(semanal(c)?'/hora':'/jornada')
const cargaTexto=c=>semanal(c)?c.weeklyHours+' h/semana':c.days+' jornadas de '+unit(c)/HOUR+' h'
const progresoTexto=(c,now=Date.now())=>semanal(c)?(unidades(c,now)%c.weeklyHours)+'/'+c.weeklyHours+' h del ciclo semanal actual':days(c,now)+'/'+c.days+' jornadas'
const trabajadasTexto=(c,now=Date.now())=>semanal(c)?unidades(c,now)+' horas':days(c,now)+' jornadas'
function record(d,type,actor,target,amount,details={}){if(!d.movements)d.movements=[];const r={id:randomUUID(),time:Date.now(),type,actor,target,amount,...details};d.movements.push(r);return ref('OP',r.id)}
function limiteUnidad(c,n){
 if(semanal(c)){
  // Calcular ciclos y fracción por separado, evitando overflow y redondeos.
  const completos=Math.floor(n/c.weeklyHours),resto=n%c.weeklyHours
  return c.start+completos*WEEK+Math.ceil(resto*WEEK/c.weeklyHours)
 }
 return c.start+n*unit(c)
}
function settle(d,x,actor,now,receipt){
 const previous=pagadas(x),count=unidades(x,now),units=Math.max(0,count-previous)
 if(!units)return null
 const gross=producto(units,tarifa(x)),offset=Math.min(gross,x.advance||0),n=sub(gross,offset)
 const line={
  contractId:x.id,boss:x.boss,job:x.job,mode:semanal(x)?'weekly':'legacy',
  units,hours:units*horasPorUnidad(x),rate:tarifa(x),
  ...(semanal(x)?{weeklyHours:x.weeklyHours}:{shiftHours:unit(x)/HOUR}),
  from:limiteUnidad(x,previous),to:limiteUnidad(x,count),gross,offset,net:n
 }
 x.advance=sub(x.advance||0,offset)
 if(semanal(x))x.paidHours=count
 else x.paid=count
 const u=d.users[x.worker];u.balance=add(u.balance,n);u.earned=add(u.earned,n);d.expenses=add(d.expenses,n)
 record(d,n?'Salario':'Compensación de adelanto',actor,x.worker,n,{
  receipt,contractId:x.id,gross,offset,hours:line.hours,from:line.from,to:line.to,rate:line.rate
 })
 return line
}
function codigoSecuencial(prefix,n){
 return prefix+'-'+String(n).padStart(6,'0')
}
function siguienteCodigo(d,campo,prefix){
 let n=d[campo]+1
 // Un código antiguo jamás debe confundirse con un recibo nuevo.
 if(prefix==='RH')while(Number.isSafeInteger(n)&&d.movements.some(m=>String(m.receipt||'').toUpperCase()===codigoSecuencial(prefix,n)))n++
 if(!Number.isSafeInteger(n))throw Error('Numeración agotada.')
 d[campo]=n
 return {id:codigoSecuencial(prefix,n),seq:n}
}
function liquidarTrabajador(d,list,worker,issuer,source,now,payroll=null){
 const pendientes=list.filter(x=>unidadesPendientes(x,now)>0)
 if(!pendientes.length)return null
 const {id,seq}=siguienteCodigo(d,'receiptSeq','RH')
 const balanceBefore=d.users[worker].balance
 const details=pendientes.map(x=>settle(d,x,issuer,now,id)).filter(Boolean)
 const r={id,seq,worker,issuer,source,payroll,time:now,balanceBefore,balanceAfter:d.users[worker].balance,details}
 d.receipts.push(r)
 return r
}
function totalesRecibo(r){
 const datos=r.details
 const known=campo=>datos.every(x=>typeof x[campo]==='number')?sum(datos.map(x=>x[campo])):null
 return {hours:known('hours'),gross:known('gross'),offset:known('offset'),net:sum(datos.map(x=>x.net))}
}
// Los identificadores RH/OP permanecen internos para compatibilidad.
// Cada recibo actual tiene un correlativo permanente; los históricos reciben uno
// una sola vez con la misma transacción atómica que protege todos los saldos.
function esSalario(m){return ['Salario','Compensación de adelanto'].includes(m.type)}
function referenciaHistorica(m){return typeof m.receipt==='string'&&/^RH-[A-Z0-9-]{1,60}$/i.test(m.receipt)?m.receipt.toUpperCase():null}
function claveHistorica(m){return m.target+'|'+(referenciaHistorica(m)||'OP:'+m.id)}
function asignarNumerosHistoricos(d){
 const actuales=new Set(d.receipts.map(r=>r.worker+'|'+r.id))
 const known=new Map(),pendientes=new Map()
 for(const m of d.movements){
  if(!esSalario(m))continue
  const ref=referenciaHistorica(m)
  if(ref&&actuales.has(m.target+'|'+ref))continue
  const key=claveHistorica(m)
  if(m.legacyReceiptNumber!==undefined){
   if(!known.has(key))known.set(key,new Set())
   known.get(key).add(m.legacyReceiptNumber)
  }else{
   if(!pendientes.has(key))pendientes.set(key,[])
   pendientes.get(key).push(m)
  }
 }
 const grupos=[...pendientes.entries()].sort((a,b)=>a[1][0].time-b[1][0].time||a[0].localeCompare(b[0]))
 for(const [key,movs] of grupos){
  const old=known.get(key)
  // Una eventual unificación de aliases no debe renumerar comprobantes ya emitidos.
  let number=old?.size===1?[...old][0]:null
  if(number===null){
   number=d.receiptSeq+1
   if(!Number.isSafeInteger(number))throw Error('Numeración agotada.')
   d.receiptSeq=number
  }
  for(const m of movs)m.legacyReceiptNumber=number
 }
}
function recibosDe(d,worker=null){
 const actuales=d.receipts.filter(r=>!worker||r.worker===worker)
 const ids=new Set(actuales.map(r=>r.worker+'|'+r.id)),legacy=new Map()
 const contratos=new Map(d.contracts.map(c=>[c.id,c]))
 const opCounts=new Map()
 const movimientos=d.movements.filter(m=>(!worker||m.target===worker)&&esSalario(m))
 for(const m of movimientos){
  if(referenciaHistorica(m))continue
  const key=m.target+'|'+ref('OP',m.id)
  opCounts.set(key,(opCounts.get(key)||0)+1)
 }
 for(const m of movimientos){
  const saved=referenciaHistorica(m),short=ref('OP',m.id)
  if(saved&&ids.has(m.target+'|'+saved))continue
  const id=saved||(opCounts.get(m.target+'|'+short)>1?'OP-'+createHash('sha256').update(m.id).digest('hex').slice(0,16).toUpperCase():short)
  const number=m.legacyReceiptNumber
  if(!Number.isSafeInteger(number)||number<1)throw Error('No se pudo verificar el número del recibo histórico.')
  if(!legacy.has(number))legacy.set(number,{id,seq:number,worker:m.target,time:m.time,issuer:m.actor,details:[],legacy:true})
  const r=legacy.get(number),found=contratos.get(m.contractId)
  const c=found?.worker===m.target?found:null
  r.time=Math.max(r.time,m.time)
  const known=importeValido(m.gross)&&importeValido(m.offset)&&m.gross>=m.offset&&sub(m.gross,m.offset)===m.amount
  const hours=Number.isSafeInteger(m.hours)&&m.hours>0?m.hours:null
  const periodOk=Number.isSafeInteger(m.from)&&Number.isSafeInteger(m.to)&&m.from>=0&&m.to>=m.from&&m.to<=m.time
  r.details.push({contractId:c?.id||null,boss:c?.boss||null,job:c?.job||'Cargo no registrado',
   mode:c?(semanal(c)?'weekly':'legacy'):null,weeklyHours:c?.weeklyHours,shiftHours:c&&!semanal(c)?unit(c)/HOUR:null,
   rate:importeValido(m.rate)&&m.rate>0?m.rate:c?tarifa(c):null,hours,units:c&&hours&&Number.isInteger(hours/horasPorUnidad(c))?hours/horasPorUnidad(c):null,
   gross:known?m.gross:null,offset:known?m.offset:null,net:m.amount,from:periodOk?m.from:null,to:periodOk?m.to:null})
 }
 return [...actuales,...legacy.values()].sort((a,b)=>b.time-a.time||b.seq-a.seq)
}

function ownersConfigurados(){
 const raw=Array.isArray(global.owner)?global.owner:global.owner?[global.owner]:[]
 return unicos(raw.map(entry=>{
  const value=Array.isArray(entry)?entry[0]:entry
  if(typeof value!=='string'&&typeof value!=='number')return ''
  const text=String(value).trim()
  return /^\+?[\d\s().-]+$/.test(text)?norm(text.replace(/[^\d]/g,'')):norm(text)
 }))
}
const ownerCmd=new Set('ofrecercontrato aceptarnegociacion rechazarnegociacion aumento ascender despedir renovarcontrato bono emitirdinero empleados contratos nomina pagarnomina pagarsueldo adelanto retirardinero economia auditoria'.split(' '))
const fechaHora=t=>new Intl.DateTimeFormat('es-UY',{timeZone:'America/Montevideo',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t)
const proxima=(c,now=Date.now())=>{
 if(!vigente(c,now))return 'Contrato finalizado.'
 const at=semanal(c)?c.start+Math.ceil((unidades(c,now)+1)*WEEK/c.weeklyHours):c.start+(days(c,now)+1)*unit(c)
 const mins=Math.max(1,Math.ceil((at-now)/60000))
 return `Próxima ${semanal(c)?'hora acreditada':'jornada'}: ${Math.floor(mins/60)} h ${mins%60} min\nImporte: ${money(tarifa(c))}\nFecha: ${fechaHora(at)}`
}
const fecha=t=>new Intl.DateTimeFormat('es-UY',{timeZone:'America/Montevideo',day:'2-digit',month:'2-digit',year:'numeric'}).format(t||Date.now())
const ref=(prefix,id=randomUUID())=>prefix+'-'+id.slice(0,8).toUpperCase()
const panel=(icon,title,body,footer='WORK ULTRA · Economía virtual')=>`${icon} *${title}*\n${fecha()}\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n_${footer}_`
function condiciones(c){
 if(semanal(c))return `Modalidad: Tiempo indefinido\nSalario por hora: *${money(c.hourlyRate)}*\nCarga semanal: ${c.weeklyHours} horas\nSalario semanal: *${money(semanalBruto(c))}*\nEquivalente de 4 semanas: ${money(producto(semanalBruto(c),4))}`
 return `Modalidad: Contrato a término (anterior)\nSalario por jornada: ${money(c.salary)}\nDuración: ${c.days} jornadas de ${unit(c)/HOUR} horas\nValor por hora: ${porHora(c.salary,unit(c)/HOUR)}\nValor contractual: ${money(producto(c.salary,c.days))}`
}
const resumen=c=>`Documento: ${ref('CT',c.id)}\nEmpleador: ${tag(c.boss)}\nTrabajador: ${tag(c.worker)}\nCargo: ${c.job}\nIngreso: ${fechaHora(c.start)}\n${semanal(c)?'Vencimiento: Sin fecha de finalización':'Vencimiento: '+fechaHora(c.end)}\n\n${condiciones(c)}`
const guia=c=>semanal(c)?'Las horas se acreditan automáticamente, de forma proporcional durante cada período de siete días desde la firma. Se pagan horas completas. Podés cobrar lo acumulado cuando quieras.':'Se acreditan jornadas completas según las condiciones originales. Podés cobrar lo acumulado con .cobrar.'

function menuTrabajo(owner,prefix='.'){
 const p=typeof prefix==='string'&&prefix.trim()?prefix:'.'
 const lines=[
 '╭─ 🇺🇾 *WORK ULTRA*',
 '│ Mercado laboral y financiero',
 '│ Sistema semanal · UYU virtual',
 '╰────────────────────',
 '',
 '💼 *CARRERA LABORAL*',
 '• '+p+'trabajos — Catálogo de cargos',
 '• '+p+'contrato — Mi contrato',
 '• '+p+'sueldo — Horas y haberes',
 '• '+p+'aceptarcontrato — Firmar propuesta',
 '• '+p+'rechazarcontrato — Rechazar oferta',
 '• '+p+'negociarcontrato <tarifa>',
 '• '+p+'renunciar — Finalizar contrato',
 '• '+p+'historiallaboral [página]',
 '',
 '💳 *BANCA PERSONAL*',
 '• '+p+'saldo — Mi saldo',
 '• '+p+'cobrar — Retirar haberes',
 '• '+p+'transferir @usuario monto',
 '• '+p+'movimientos [página]',
 '• '+p+'topricos [página]',
 '',
 ...(owner?[]:[
 '🧾 *MIS RECIBOS*',
 '• '+p+'recibo — Última liquidación',
 '• '+p+'recibos [página] — Mi historial',
 '• '+p+'recibo 1 — Consultar por número'
 ])
 ]
 if(owner)lines.push(
 '',
 '🏢 *RECURSOS HUMANOS*',
 '• '+p+'ofrecercontrato @usuario cargo | tarifa | h/sem',
 '• '+p+'aceptarnegociacion @usuario',
 '• '+p+'rechazarnegociacion @usuario',
 '• '+p+'aumento @usuario tarifa',
 '• '+p+'ascender @usuario cargo',
 '• '+p+'renovarcontrato @usuario h/sem',
 '• '+p+'despedir @usuario',
 '• '+p+'empleados [página]',
 '• '+p+'contratos [página]',
 '',
 '🏛️ *TESORERÍA*',
 '• '+p+'nomina [página]',
 '• '+p+'pagarnomina — Liquidar haberes',
 '• '+p+'pagarsueldo @usuario',
 '• '+p+'adelanto @usuario monto',
 '• '+p+'bono @usuario monto',
 '• '+p+'emitirdinero @usuario monto',
 '• '+p+'retirardinero @usuario monto',
 '• '+p+'economia — Estado monetario',
 '• '+p+'auditoria [página]',
 '',
 '🧾 *RECIBOS ADMINISTRATIVOS*',
 '• '+p+'recibos [página] — Registro general',
 '• '+p+'recibo 1 — Consultar por número',
 '• '+p+'recibos @usuario [página] — Por trabajador',
 '• '+p+'recibo @usuario 1 — Detalle individual',
 '_También podés citar al trabajador o un recibo._'
 )
 lines.push('','━━━━━━━━━━━━━━━━━━','_Economía virtual · Sin valor monetario real_')
 return lines.join('\n')
}

// Respuestas institucionales para autoridades monetarias.
const avisosOwner={
 cobrar:['TESORERÍA GENERAL','Su solicitud de cobro es innecesaria. Usted no percibe salarios: financia los salarios de los demás.','Usted no trabaja por dinero. El dinero trabaja para usted.'],
 sueldo:['DIRECCIÓN GENERAL','Salario por hora: No aplicable\nPatrimonio: ♾️ Ilimitado\nSuperior jerárquico: Ninguno','¿Para qué cobrar un sueldo si puede emitir dinero?'],
 contrato:['REGISTRO DE AUTORIDADES','Cargo: Autoridad monetaria\nModalidad: Dirección soberana\nContrato laboral: No requerido','Usted firma contratos, no necesita uno.'],
 aceptarcontrato:['RECURSOS HUMANOS','No necesita aceptar una contratación. Su categoría es empresarial.','La dirección no necesita postularse.'],
 rechazarcontrato:['RECURSOS HUMANOS','Su cargo soberano no requiere ofertas laborales.','La autoridad está por encima de la nómina.'],
 negociarcontrato:['DIRECCIÓN GENERAL','No corresponde negociar su remuneración: dispone de fondos ilimitados.','No negocia su sueldo; establece el de sus empleados.'],
 renunciar:['DIRECCIÓN GENERAL','No corresponde presentar una renuncia laboral desde una cuenta soberana.','Su autoridad no depende de un contrato.'],
 historiallaboral:['REGISTRO INSTITUCIONAL','Categoría: OWNER\nTrayectoria: Dirección empresarial\nDependencia salarial: Ninguna','Su trayectoria se mide en decisiones, no en jornales.']
}
// Una oferta pertenece al trabajador; la referencia al empleador solo la valida.
async function validarRespuesta(conn,m,d,o,rest,cmd,ps){
 if(!o)throw Error('No tenés una propuesta pendiente. Pedile a tu empleador que revise .contratos.')
 const ms=menciones(m),q=ms.length?[]:cita(m)
 const bot=refsParticipante(conn.user), citaBot=!ms.length&&(m.quoted?.fromMe===true||m.quoted?.key?.fromMe===true||intersect(q,bot))
 const boss=unicos(o.boss,d.users[o.boss]?.ids||[])
 if(ms.length||q.length&&!citaBot){
  const a=await identidadGrupo(conn,ps,ms.length?ms[0]:q)
  if(ms.some(j=>!a.includes(j))||!intersect(a,boss))throw Error('La persona indicada no es el empleador de tu oferta pendiente.')
  rest=quitarEtiqueta(rest,unicos(a,boss))
 }else if(/(?:^|\s)@\d+(?=\s|$)/.test(rest))throw Error('Usá una mención válida al empleador.')
 if(cmd!=='negociarcontrato'&&rest.trim())throw Error('Usá el comando solo, citando o mencionando al empleador.')
 return rest.trim()
}
const TARGETS=new Set('ofrecercontrato aceptarnegociacion rechazarnegociacion aumento ascender despedir renovarcontrato bono transferir emitirdinero pagarsueldo adelanto retirardinero'.split(' '))
function pagina(rest,total,size=15){
 const n=rest?integer(rest,1000000):1,max=Math.max(1,Math.ceil(total/size))
 if(n>max)throw Error('Hay '+max+' páginas disponibles.')
 return {start:(n-1)*size,end:n*size,foot:max>1?'\n\nPágina '+n+'/'+max:''}
}
function periodoTexto(x){
 return typeof x.from==='number'&&typeof x.to==='number'?fechaHora(x.from)+' — '+fechaHora(x.to):'No registrado'
}
function dineroRecibo(n){return '$ '+new Intl.NumberFormat('es-UY',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n)+' UYU'}
function dineroDato(n){
 return typeof n==='number'?dineroRecibo(n):'No registrado'
}
function formatearRecibo(r,detallePagina='',prefix='.',forOther=false){
 const t=totalesRecibo(r),pg=pagina(detallePagina,r.details.length,8)
 const empleadores=[...new Set(r.details.map(x=>x.boss).filter(Boolean))]
 const cargos=[...new Set(r.details.map(x=>x.job))]
 const modes=[...new Set(r.details.map(x=>x.mode))]
 const header=[
  'Recibo n.º: *'+r.seq+'*',
  'Emitido: '+fechaHora(r.time),
  'Estado: '+(t.net?'ACREDITADO':'COMPENSADO POR ADELANTOS'),
  ...(r.payroll?['Nómina n.º: '+Number(r.payroll.slice(3))]:[]),
  '',
  '*DATOS LABORALES*',
  'Trabajador: '+tag(r.worker),
  'Empleador: '+(empleadores.length?empleadores.slice(0,5).map(tag).join(' · ')+(empleadores.length>5?' y otros':''):'No registrado'),
  'Cargo: '+(cargos.length===1?cargos[0]:'Varios cargos'),
  'Modalidad: '+(modes.length===1&&modes[0]==='weekly'?'Tiempo indefinido':modes.length===1&&modes[0]==='legacy'?'Contrato a término':'Varios contratos / no disponible'),
  '',
  '*LIQUIDACIÓN*'
 ]
 const detalle=r.details.slice(pg.start,pg.end).map(x=>[
  ...(r.details.length>1?[x.job]:[]),
  'Período: '+periodoTexto(x),
  'Valor '+(x.mode==='legacy'?'jornada':'hora')+': '+dineroDato(x.rate),
  ...(x.mode==='weekly'&&x.weeklyHours?['Carga: '+x.weeklyHours+' h/sem']:[]),
  'Horas liquidadas: '+(x.hours===null||x.hours===undefined?'No registrado':x.hours),
  ...(r.details.length>1?['Nominal: '+dineroDato(x.gross)]:[])
 ].join('\n')).join('\n\n')
 const tail=[
  ...(pg.foot?[pg.foot,'Detalle: '+prefix+'recibo '+(forOther?tag(r.worker)+' ':'')+r.seq+' <página>']:[]),
  '',
  ...(r.details.length>1?['Total horas: '+(t.hours===null?'No registrado':t.hours)]:[]),
  'Sueldo nominal: '+dineroDato(t.gross),
  '',
  '*DESCUENTOS*',
  'Adelantos: '+dineroDato(t.offset),
  '',
  '💵 *LÍQUIDO ACREDITADO*',
  '*'+dineroRecibo(t.net)+'*',
  '',
  'Saldo anterior: '+dineroDato(r.balanceBefore),
  'Saldo actual al pago: '+dineroDato(r.balanceAfter),
  ...(r.legacy?['','_Comprobante histórico: no se completaron datos que no estaban registrados._']:[])
 ]
 return '🧾 *RECIBO DE HABERES*\n━━━━━━━━━━━━━━━━━━\n\n'+[...header,detalle,...tail].join('\n')+'\n\n━━━━━━━━━━━━━━━━━━\n_Comprobante de economía virtual · Sin validez jurídica_'
}
function listarRecibos(d,worker,rest,prefix='.',forOther=false){
 const globalView=worker===null,rows=recibosDe(d,worker),pg=pagina(rest,rows.length,10)
 const titulo=globalView?'REGISTRO GENERAL DE RECIBOS':'HISTORIAL DE RECIBOS'
 const titular=globalView?'Alcance: Todos los trabajadores':'Titular: '+tag(worker)
 if(!rows.length)return panel('🧾',titulo,titular+'\n\nTodavía no hay liquidaciones registradas.')
 const part=rows.slice(pg.start,pg.end)
 const menuTarget=forOther?tag(worker)+' ':''
 return panel('🧾',titulo,titular+'\nTotal: '+rows.length+'\n\n'+part.map((r,i)=>
  '*N.º '+r.seq+'*'+(globalView?' · '+tag(r.worker):'')+'\n'+fecha(r.time)+' · '+dineroRecibo(totalesRecibo(r).net)+(r.legacy?' · Histórico':'')
 ).join('\n\n')+pg.foot+'\n\n'+prefix+'recibo '+menuTarget+part[0].seq+' — Ver este recibo'+(globalView?'\n'+prefix+'recibos @usuario — Filtrar por trabajador':''))
}
function consultarRecibo(d,worker,rest,prefix='.',forOther=false){
 const globalView=worker===null,rows=recibosDe(d,worker)
 if(!rows.length)return panel('🧾','RECIBOS',(globalView?'Alcance: Todos los trabajadores':'Titular: '+tag(worker))+'\n\nTodavía no hay liquidaciones registradas.')
 const [sel='',page='',...more]=rest.trim().split(/\s+/).filter(Boolean)
 if(more.length)throw Error('Usá '+prefix+'recibo <número> [página de detalle].')
 let r
 if(!sel)r=rows[0]
 else if(/^\d+$/.test(sel))r=rows.find(x=>x.seq===integer(sel,Number.MAX_SAFE_INTEGER))
 else{
  if(!/^(RH|OP)-[A-Z0-9-]{1,60}$/i.test(sel))throw Error('Indicá el número que aparece en la lista de recibos.')
  const matches=rows.filter(x=>x.id.toUpperCase()===sel.toUpperCase())
  if(matches.length>1)throw Error('Hay varios recibos históricos con esa referencia. Usá '+prefix+'recibos y elegí el número que aparece en la lista.')
  r=matches[0]
 }
 if(!r)throw Error('No se encontró ese recibo en el historial autorizado. Consultá '+prefix+'recibos.')
 // En consulta global el ID es suficiente; en consulta filtrada conservar la mención.
 return formatearRecibo(r,page,prefix,forOther)
}
// Únicamente leer la referencia de un comprobante citado del bot.
// Los permisos del solicitante se comprueban después, con la cuenta canónica.
function codigoReciboCitado(m){
 const q=m.quoted
 const raw=q?.text||q?.msg?.text||q?.message?.extendedTextMessage?.text||q?.message?.conversation||
  contextos(m).find(x=>x.quotedMessage)?.quotedMessage?.extendedTextMessage?.text||''
 if(typeof raw!=='string'||!/^🧾\s+\*?RECIBO DE HABERES/im.test(raw))return ''
 const number=raw.match(/^Recibo\s+n[.º°]+\s*:?\s*\*?(\d+)\*?\s*$/im)
 if(number)return number[1]
 const match=raw.match(/^Recibo:\s*\*?((?:RH|OP)-[A-Z0-9-]{1,60})\*?\s*$/im)
 return match?match[1]:''
}

function cerrarParaReemplazo(c,offer,now){
 const gross=bruto(c,now),advance=c.advance||0
 const transferido=sub(advance,Math.min(advance,gross))
 if(!semanal(offer)&&transferido>producto(offer.salary,offer.days))throw Error('La nueva propuesta no cubre el adelanto pendiente.')
 c.advance=Math.min(advance,gross)
 return transferido
}

function nuevaOferta(job,rate,load,kind,base,prev,whose){
 const props={id:randomUUID(),boss:whose,job,kind,base,created:Date.now(),counter:null}
 if(!prev||semanal(prev)||kind==='renovarcontrato'){
  return {...props,mode:'weekly',hourlyRate:rate,weeklyHours:load}
 }
 return {...props,mode:'legacy',salary:rate,days:load,shiftMs:unit(prev)}
}
function nuevoContrato(o,worker,now,advance){
 const props={id:o.id,worker,boss:o.boss,job:o.job,start:now,closed:null,advance}
 if(semanal(o))return {...props,mode:'weekly',hourlyRate:o.hourlyRate,weeklyHours:o.weeklyHours,paidHours:0}
 return {...props,mode:'legacy',salary:o.salary,days:o.days,shiftMs:unit(o),end:now+o.days*unit(o),paid:0}
}

const handler=async(m,extra={})=>{
 const {conn,command,text='',args=[],isOwner,isROwner}=extra
 const prefix=typeof extra.usedPrefix==='string'&&extra.usedPrefix.trim()?extra.usedPrefix:'.'
 if(!conn?.sendMessage||!m?.isGroup||!m.chat?.endsWith('@g.us'))return
 const cmd=String(command||'').toLowerCase()
 let owner=isOwner===true||isROwner===true
 if(!handler.help.includes(cmd))return
 const chat=global.db?.data?.chats?.[m.chat]
 if(!chat?.games||chat.juegos===false){
  if(!mem.avisos.has(m.chat)){mem.avisos.set(m.chat,true);await m.reply('🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.')}
  return
 }
 if(cmd==='menutrabajo'&&owner)return m.reply(menuTrabajo(true,prefix))
 if(cmd==='trabajos')return m.reply(panel('👷','CATÁLOGO LABORAL','🚕 Taxista\n🚛 Camionero\n🧱 Albañil\n🏭 Operario\n💻 Programador\n🍔 Cocinero\n🔧 Mecánico\n👔 Gerente\n\nEl owner puede crear cualquier cargo.'))
 if(mem.pending>=30)return m.reply('⏳ Hay varias operaciones pendientes. Probá nuevamente en unos segundos.')
 mem.pending++
 let reply,d,ps=[]
 try{
  ps=await participantes(conn,m,extra)
  const a=await identidadGrupo(conn,ps,autor(m))
  // Fallback exacto para un owner cuyo dispatcher no reconoció el LID.
  owner=owner||intersect(a,ownersConfigurados())
  if(ownerCmd.has(cmd)&&!owner)return
  if(cmd==='menutrabajo')return await m.reply(menuTrabajo(owner,prefix))
  if(owner&&Object.hasOwn(avisosOwner,cmd)){
   const [titulo,cuerpo,frase]=avisosOwner[cmd]
   const jid=a[0]
   reply=panel('🏛️',titulo,`Estimado/a ${tag(jid)}:\n\n${cuerpo}\n\n*Capital:* ♾️ Ilimitado\n\n> ${frase}`)
   d={users:{[jid]:{ids:a}}}
  }else{
   const receiptQuery=['recibo','recibos'].includes(cmd)
   const receiptMention=receiptQuery?menciones(m):[]
   const receiptQuote=receiptQuery&&!receiptMention.length?cita(m):[]
   const quoteBot=receiptQuery&&!receiptMention.length&&(m.quoted?.fromMe===true||m.quoted?.key?.fromMe===true||intersect(receiptQuote,refsParticipante(conn.user)))
   const targetRefs=TARGETS.has(cmd)||(receiptQuery&&(receiptMention.length||receiptQuote.length&&!quoteBot))?await objetivo(conn,ps,m):null
   let rest=String(text||args.join(' ')).trim()
   if(targetRefs)rest=quitarEtiqueta(rest,targetRefs)
   if(cmd==='recibo'&&quoteBot&&!rest)rest=codigoReciboCitado(m)
   const result=await mem.mutex.runExclusive(async()=>{
    const d=await load()
    const key=MUTACIONES.has(cmd)?claveMensaje(m,cmd):''
    if(key&&d.processed[key]&&Date.now()-d.processed[key]<=VIDA_REPETIDOS)return null
    const me=reconciliar(d,a)
    let target
    if(targetRefs){target=reconciliar(d,targetRefs);if(receiptQuery&&!owner&&target!==me)throw Error('Solo podés consultar tus propios recibos.');if(!receiptQuery&&target===me)throw Error('No podés operar contigo mismo.')}
    let reply=''
    if(owner)d.users[me].owner=true
    const u=d.users[me],c=active(d,me),o=d.offers[me],tc=target&&active(d,target)
    const offer=(job,rate,load,kind='nuevo',base=null,prev=null)=>{
     if(d.offers[target])throw Error('Ya existe una propuesta pendiente.')
     const p=nuevaOferta(job,rate,load,kind,base,prev,me)
     d.offers[target]=p
     const tipo=kind==='nuevo'?'PROPUESTA DE CONTRATACIÓN':kind==='aumento'?'PROPUESTA DE AUMENTO':kind==='ascender'?'PROPUESTA DE ASCENSO':'PROPUESTA DE CAMBIO DE CARGA'
     reply=panel('📄',tipo,`Expediente: ${ref('RH',p.id)}\n\nTrabajador: ${tag(target)}\nEmpleador: ${tag(me)}\nCargo: ${job}\n\n${condiciones(p)}\n\n_Pendiente de tu aceptación._\n\n✅ .aceptarcontrato\n❌ .rechazarcontrato\n🤝 .negociarcontrato ${semanal(p)?'<pago por hora>':'<pago por jornada>'}`,'Recursos Humanos · Juego virtual')
    }
    if(['aceptarcontrato','rechazarcontrato','negociarcontrato'].includes(cmd))rest=await validarRespuesta(conn,m,d,o,rest,cmd,ps)
    switch(cmd){
    case 'ofrecercontrato':{
     if(tc)throw Error('El usuario ya tiene contrato activo.')
     const [job,s,n,...extra]=rest.split('|').map(x=>x.trim())
     if(!clean(job)||extra.length||!s||!n)throw Error('Uso: .ofrecercontrato @usuario Taxista | 150 | 40 (pago por hora y horas semanales)')
     offer(clean(job),monto(s),integer(n,MAX_WEEK_HOURS));break
    }
    case 'negociarcontrato':{
     o.counter=monto(rest)
     const rate=tarifa(o),cantidad=semanal(o)?o.weeklyHours:o.days
     reply=panel('🤝','REVISIÓN SALARIAL',`Expediente: ${ref('RH',o.id)}\nEmpleador: ${tag(o.boss)}\nTrabajador: ${tag(me)}\n\nOferta original: ${tarifaTexto(o)}\nNueva tarifa: *${money(o.counter)}${semanal(o)?'/hora':'/jornada'}*\nVariación: ${new Decimal(o.counter).div(rate).minus(1).times(100).toFixed(2)}%\nCarga: ${cargaTexto(o)}\n${semanal(o)?'Nuevo salario semanal':'Nuevo valor contractual'}: ${money(producto(o.counter,cantidad))}\n\nPendiente de resolución.\n.aceptarnegociacion\n.rechazarnegociacion`)
     break
    }
    case 'aceptarnegociacion':case 'rechazarnegociacion':{
     const p=d.offers[target]
     if(!p||p.boss!==me||!p.counter)throw Error('No hay negociación tuya pendiente.')
     if(cmd==='aceptarnegociacion'){
      if(semanal(p))p.hourlyRate=p.counter
      else p.salary=p.counter
     }
     p.counter=null
     reply=panel('🤝',cmd==='aceptarnegociacion'?'NEGOCIACIÓN ACEPTADA':'NEGOCIACIÓN RECHAZADA',`Trabajador: ${tag(target)}\nEmpleador: ${tag(me)}\n\n${condiciones(p)}\n\n${cmd==='rechazarnegociacion'?'Se conserva la propuesta original.\n':''}El trabajador puede aceptar o rechazar el contrato.`);break
    }
    case 'aceptarcontrato':{
     if(!o||o.counter)throw Error('No hay oferta lista para firmar.')
     if(o.kind==='nuevo'&&c)throw Error('Ya tenés empleo.')
     if(o.kind!=='nuevo'&&(!c||c.id!==o.base))throw Error('La propuesta ya no corresponde al contrato vigente.')
     const now=Date.now(),carry=c?cerrarParaReemplazo(c,o,now):0
     if(c)c.closed=now
     const nuevo=nuevoContrato(o,me,now,carry)
     d.contracts.push(nuevo);delete d.offers[me]
     reply=panel('📄','CONTRATO DE TRABAJO',resumen(nuevo)+`\n\n🟢 Estado: VIGENTE\n\n${guia(nuevo)}\n${carry?'Adelanto pendiente: '+money(carry)+'\n':''}\nAmbas partes aceptaron las condiciones.`,'Documento virtual sin validez jurídica');break
    }
case 'rechazarcontrato':if(!o)throw Error('No tenés oferta.');delete d.offers[me];reply=panel('📄','RESOLUCIÓN DE OFERTA',`Expediente: ${ref('RH',o.id)}\nPostulante: ${tag(me)}\nEmpleador: ${tag(o.boss)}\nEstado: RECHAZADA\nNo se formalizó la contratación.`);break;
case 'aumento':case 'ascender':case 'renovarcontrato':{
 if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.')
 const job=cmd==='ascender'?clean(rest):tc.job
 if(!job)throw Error('Indicá el nuevo cargo.')
 if(cmd==='renovarcontrato'){
  // Una modificación de carga transforma antiguos contratos solamente con consentimiento.
  const hourly=semanal(tc)?tc.hourlyRate:deDecimal(new Decimal(tc.salary).div(unit(tc)/HOUR).toDecimalPlaces(2))
  if(hourly<=0)throw Error('La tarifa anterior es demasiado baja. Primero acordá un aumento.')
  offer(job,hourly,integer(rest,MAX_WEEK_HOURS),cmd,tc.id,tc)
 }else if(semanal(tc)){
  offer(job,cmd==='aumento'?monto(rest):tc.hourlyRate,tc.weeklyHours,cmd,tc.id,tc)
 }else{
  const daily=cmd==='aumento'?producto(monto(rest),unit(tc)/HOUR):tc.salary
  offer(job,daily,Math.max(1,tc.days-days(tc)),cmd,tc.id,tc)
 }
 break
}
case 'despedir':case 'renunciar':{
 const x=cmd==='despedir'?tc:c
 if(!x||(cmd==='despedir'&&x.boss!==me))throw Error('No hay contrato válido.')
 x.closed=Date.now();delete d.offers[x.worker]
 reply=panel('📩','FINALIZACIÓN DE CONTRATO',`Trabajador: ${tag(x.worker)}\nEmpleador: ${tag(x.boss)}\nCargo: ${x.job}\nFecha de egreso: ${fecha(x.closed)}\nMotivo: ${cmd==='despedir'?'Decisión empresarial':'Renuncia voluntaria'}\n\nTrabajo acreditado: ${trabajadasTexto(x)}\nHaberes pendientes: *${money(due(x))}*\n\nLos haberes siguen disponibles mediante .cobrar. Gracias por el trabajo compartido.`)
 break
}
case 'cobrar':{
 const now=Date.now()
 const r=liquidarTrabajador(d,d.contracts.filter(x=>x.worker===me),me,me,'cobrar',now)
 reply=r?formatearRecibo(r,'',prefix):panel('⏳','HABERES',c?'Todavía no tenés '+(semanal(c)?'horas':'jornadas')+' disponibles para cobrar.\n\n'+proxima(c,now):'No tenés haberes pendientes ni contrato vigente.')
 break
}
case 'recibo':reply=consultarRecibo(d,target||(owner?null:me),rest,prefix,Boolean(target&&target!==me));break
case 'recibos':reply=listarRecibos(d,target||(owner?null:me),rest,prefix,Boolean(target&&target!==me));break
case 'saldo':reply=owner?panel('🏛️','BANCO CENTRAL',`👑 *CUENTA SOBERANA*\nTitular: ${tag(me)}\n💳 Categoría: OWNER\n\n━━━━━━━━━━━━━━━━\n      *♾️ ILIMITADO*\n━━━━━━━━━━━━━━━━\n\n🟢 Fondos permanentes\n🟢 Emisión monetaria autorizada`):panel('💳','BANCA PERSONAL',`👤 Titular: ${tag(me)}\n\n💰 *SALDO DISPONIBLE*\n${money(u.balance)}\n\n📈 Salarios cobrados: ${money(u.earned)}`);break;
case 'sueldo':case 'contrato':{
 const now=Date.now(),pendientes=sum(d.contracts.filter(x=>x.worker===me).map(x=>due(x,now)))
 const info=c?resumen(c)+`\n\n🟢 VIGENTE\nTrabajo acumulado: ${trabajadasTexto(c,now)}\nProgreso: ${progresoTexto(c,now)}\nTrabajo ya liquidado: ${pagadas(c)*horasPorUnidad(c)} h\nAdelanto sin descontar: ${money(c.advance||0)}\n\n${proxima(c,now)}`:'Sin contrato vigente.'
 reply=panel('📋',cmd==='sueldo'?'REMUNERACIÓN':'MI CONTRATO',`Titular: ${tag(me)}\n\n${info}\n\n💵 *Pendiente de cobro: ${money(pendientes)}*`+(o?`\n\n📩 Oferta pendiente: ${o.job} · ${tarifaTexto(o)} · ${cargaTexto(o)}`:'')+'\n\n.cobrar — Retirar haberes.')
 break
}

case 'emitirdinero':case 'bono':case 'transferir':{const n=monto(rest);if(cmd==='transferir'){if(!owner){if(u.balance<n)throw Error('Saldo insuficiente.');u.balance=sub(u.balance,n)}}else if(cmd==='bono'){if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.');d.expenses=add(d.expenses,n)}d.users[target].balance=add(d.users[target].balance,n);const operation=record(d,cmd,me,target,n);reply=panel('💸','COMPROBANTE BANCARIO',`Operación: ${operation}\nEstado: PROCESADA\nOrdenante: ${tag(me)}\nBeneficiario: ${tag(target)}\nConcepto: ${cmd==='bono'?'Bonificación laboral':cmd==='emitirdinero'?'Emisión monetaria':'Transferencia de fondos'}\n\n*IMPORTE ACREDITADO*\n${money(n)}\nComisión: $0\n\nFondos acreditados en la cuenta del beneficiario.`+(owner?'\n♾️ Fondos ilimitados':''));break}
case 'historiallaboral':{
 const rows=d.contracts.filter(x=>x.worker===me).slice().reverse(),pg=pagina(rest,rows.length,10)
 reply=panel('📚','HISTORIAL LABORAL',(rows.slice(pg.start,pg.end).map(x=>`${x.job} · ${vigente(x)?'Vigente':'Finalizado'}\n${tarifaTexto(x)} · ${cargaTexto(x)}\n${trabajadasTexto(x)} · Desde ${fecha(x.start)}`).join('\n\n')||'Sin historial.')+pg.foot)
 break
}
case 'topricos':{
 const protectedIds=ownersConfigurados()
 const known=unicos(protectedIds,ps.filter(p=>intersect(refsParticipante(p),protectedIds)).map(refsParticipante))
 const rows=Object.entries(d.users).filter(([k,x])=>x.balance>0&&!x.owner&&!intersect(x.ids,known)).sort((a,b)=>b[1].balance-a[1].balance||a[0].localeCompare(b[0]))
 const pg=pagina(rest,rows.length,10)
 reply=panel('🏆','RANKING DE PATRIMONIOS',rows.slice(pg.start,pg.end).map(([k,x],i)=>`${pg.start+i+1}. ${tag(k)} · ${money(x.balance)}`).join('\n')||'Sin patrimonios registrados.')
 if(pg.foot)reply+=pg.foot
 break
}
case 'empleados':case 'contratos':{
 const rows=d.contracts.filter(x=>x.boss===me&&(cmd==='contratos'||active(d,x.worker)?.id===x.id)).slice().reverse()
 const pg=pagina(rest,rows.length)
 const pending=Object.entries(d.offers).filter(([k,x])=>x.boss===me)
 reply=panel('💼',cmd==='empleados'?'PLANTILLA EMPRESARIAL':'GESTIÓN DE CONTRATOS',
  (rows.slice(pg.start,pg.end).map(x=>`${tag(x.worker)} · ${x.job}\n${tarifaTexto(x)} · ${cargaTexto(x)} · ${vigente(x)?'Activo':'Finalizado'}`).join('\n\n')||'Sin contratos.')
  +pg.foot+'\n\n📝 Ofertas pendientes: '+pending.length+'\n'+pending.slice(0,10).map(([k,x])=>`${tag(k)} · ${x.job} · ${tarifaTexto(x)} · ${cargaTexto(x)} · ${ref('RH',x.id)}`).join('\n')+(pending.length>10?'\n… '+(pending.length-10)+' más.':''))
 break
}
case 'nomina':{
 const now=Date.now(),list=d.contracts.filter(x=>x.boss===me&&(unidadesPendientes(x,now)>0||vigente(x,now)))
 const pg=pagina(rest,list.length)
 reply=panel('📊','NÓMINA EMPRESARIAL','💵 Total pendiente: *'+money(sum(list.map(x=>due(x,now))))+'*\nRegistros: '+list.length+'\n\n'+
 (list.slice(pg.start,pg.end).map(x=>`${tag(x.worker)} · ${x.job}\nTrabajo: ${trabajadasTexto(x,now)} · Pendiente: ${money(due(x,now))}`).join('\n\n')||'Sin haberes pendientes.')+
 pg.foot+'\n\nPagos globales: '+money(d.expenses)+'\n.pagarnomina — Liquidar haberes')
 break
}
case 'pagarnomina':case 'pagarsueldo':{
 const now=Date.now(),list=d.contracts.filter(x=>x.boss===me&&(cmd==='pagarnomina'||x.worker===target)&&unidadesPendientes(x,now)>0)
 if(!list.length){reply=panel('🧾','LIQUIDACIÓN EMPRESARIAL','No hay haberes pendientes de pago.');break}
 const payroll=cmd==='pagarnomina'?siguienteCodigo(d,'payrollSeq','NM').id:null
 const grupos=new Map()
 for(const x of list){if(!grupos.has(x.worker))grupos.set(x.worker,[]);grupos.get(x.worker).push(x)}
 const recibos=[]
 for(const [worker,contratos] of grupos){
  const r=liquidarTrabajador(d,contratos,worker,me,cmd,now,payroll)
  if(r)recibos.push(r)
 }
 if(cmd==='pagarsueldo'){reply=formatearRecibo(recibos[0],'',prefix,true);break}
 const totales=recibos.map(totalesRecibo),horas=sum(totales.map(x=>x.hours)),offset=sum(totales.map(x=>x.offset)),total=sum(totales.map(x=>x.net))
 reply=panel('🏢','LIQUIDACIÓN DE NÓMINA',[
  'Nómina n.º: *'+Number(payroll.slice(3))+'*','Fecha: '+fechaHora(now),'',
  ...recibos.slice(0,25).map((r,i)=>tag(r.worker)+' · '+money(totales[i].net)+'\nRecibo n.º '+r.seq),
  ...(recibos.length>25?['… '+(recibos.length-25)+' recibos más.']:[]),
  '','Trabajadores liquidados: '+recibos.length,'Horas liquidadas: '+horas,'Adelantos compensados: '+money(offset),
  '','💵 *TOTAL ACREDITADO*','*'+money(total)+'*','','Cada trabajador puede consultar su recibo mediante '+prefix+'recibo.'
 ].join('\n'))
 break
}

case 'adelanto':{
 if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.')
 const n=monto(rest)
 const tope=semanal(tc)?add(bruto(tc),semanalBruto(tc)):producto(tc.days-tc.paid,tc.salary)
 const max=sub(tope,Math.min(tope,tc.advance||0))
 if(n>max)throw Error('El adelanto disponible es de hasta '+money(max)+'.')
 tc.advance=add(tc.advance||0,n)
 d.users[target].balance=add(d.users[target].balance,n);d.users[target].earned=add(d.users[target].earned,n);d.expenses=add(d.expenses,n)
 const id=record(d,'Adelanto',me,target,n)
 reply=panel('💵','ADELANTO SALARIAL',`Operación: ${id}\nBeneficiario: ${tag(target)}\nImporte: *${money(n)}*\nAdelanto pendiente de compensar: ${money(tc.advance)}\n\nSe descontará de las próximas liquidaciones.`)
 break
}
case 'retirardinero':{
 const n=monto(rest)
 if(d.users[target].owner)throw Error('No corresponde retirar fondos de una cuenta soberana.')
 if(d.users[target].balance<n)throw Error('Saldo insuficiente.')
 d.users[target].balance=sub(d.users[target].balance,n)
 const id=record(d,'Retiro monetario',me,target,n)
 reply=panel('🏛️','RETIRO DE CIRCULACIÓN',`Operación: ${id}\nCuenta: ${tag(target)}\nImporte retirado: ${money(n)}\nSaldo restante: ${money(d.users[target].balance)}`)
 break
}
case 'economia':reply=panel('🏛️','INFORME MONETARIO','Saldos registrados: '+money(Object.values(d.users).reduce((n,x)=>add(n,x.balance),0))+'\nHaberes pendientes: '+money(d.contracts.reduce((n,x)=>add(n,due(x)),0))+'\nCapital soberano: ♾️ Ilimitado');break;
case 'movimientos':case 'auditoria':{
 const list=d.movements.filter(x=>cmd==='auditoria'||x.actor===me||x.target===me).slice().reverse()
 const pg=pagina(rest,list.length)
 const receiptMap=new Map(d.receipts.map(r=>[r.id,r.seq]))
 const receiptNo=x=>x.legacyReceiptNumber||receiptMap.get(String(x.receipt||'').toUpperCase())
 reply=panel('📒',cmd==='auditoria'?'AUDITORÍA MONETARIA':'MOVIMIENTOS BANCARIOS',
  (list.slice(pg.start,pg.end).map(x=>`${ref('OP',x.id)} · ${fecha(x.time)}\n${x.type} · *${money(x.amount)}*\nOrdenante: ${tag(x.actor)}\nDestino: ${tag(x.target)}${receiptNo(x)?'\nRecibo n.º '+receiptNo(x):''}`).join('\n\n')||'Sin movimientos registrados.')+pg.foot)
 break
}
default:return null
}
    if(key)deduplicar(d,key)
    await save(d)
    return {d,reply}
   })
   if(!result)return
   d=result.d
   reply=result.reply
  }
 }catch(e){
  const msg=String(e?.message||'Operación fallida.')
  if(/JSON|Unexpected token|EACCES|ENOSPC|EIO|EROFS|EPERM/i.test(msg)){
   logger.warn({code:e?.code,kind:e?.name},'Error de persistencia')
   reply='⚠️ No pude verificar o guardar la base. No confirmo la operación.'
  }else{logger.warn({kind:e?.name,code:e?.code},'Operación rechazada');reply='⚠️ '+msg.replace(/[\uE000\uE001]/g,'')}
 }finally{mem.pending=Math.max(0,mem.pending-1)}
 if(reply){
  if(reply.startsWith('⚠️'))reply=panel('⚠️','AVISO',reply.slice(3).trim())
  // El envío no forma parte de la transacción. No se reejecuta una operación
  // monetaria si WhatsApp falla después de guardar.
  try{await enviarMenciones(conn,m,d,reply,ps)}catch(e){logger.warn({kind:e?.name},'Envío sin confirmar; no se repite la operación')}
 }
}
handler.help=['menutrabajo','ofrecercontrato','aceptarcontrato','rechazarcontrato','negociarcontrato','contrato','cobrar','sueldo','saldo','renunciar','historiallaboral','topricos','transferir','trabajos','aceptarnegociacion','rechazarnegociacion','aumento','ascender','despedir','renovarcontrato','bono','emitirdinero','empleados','contratos','nomina','pagarnomina','pagarsueldo','adelanto','retirardinero','economia','movimientos','auditoria','recibo','recibos']
handler.tags=['juego'];handler.command=new RegExp('^('+handler.help.join('|')+')$','i');handler.group=true
export default handler
