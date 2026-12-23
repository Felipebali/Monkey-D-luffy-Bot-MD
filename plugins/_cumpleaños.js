/** plugins/cumpleanos.js | WHATSAPP-BOT — CUMPLEAÑOS V4.0
 * Node.js 24 · Baileys ESM · cumpleaños globales con menciones visibles
 * Conserva database/cumpleanos.json (versión 1).
 */
import {promises as fsp} from 'node:fs'
import path from 'node:path'
import {randomUUID,createHash} from 'node:crypto'
import {LRUCache} from 'lru-cache'
import writeFileAtomic from 'write-file-atomic'
const ARCHIVO=path.resolve('database/cumpleanos.json')
const ZONA='America/Montevideo'
const CONFIG={tick:30000,barrido:5*60000,impulso:30000,reintento:5*60000,pausaEnvio:1200,porPagina:20}
const CLAVE=Symbol.for('whatsapp-bot.cumpleanos.v1')
const estado=globalThis[CLAVE]||{timer:null,ejecutando:false,conn:null,db:null}
globalThis[CLAVE]=estado
if(estado.timer)clearInterval(estado.timer)
const instancia=Symbol('cumpleanos-v4')
estado.instancia=instancia
estado.proximo=0
estado.pendiente=true
if(!(estado.recibos instanceof Map))estado.recibos=new Map()
if(!(estado.reintentar instanceof LRUCache))estado.reintentar=new LRUCache({max:10000,ttl:10*60000})
if(!estado.mapeos)estado.mapeos=new LRUCache({max:10000,ttl:60*60000})
if(!estado.mapeosFallidos)estado.mapeosFallidos=new LRUCache({max:5000,ttl:120000})
if(!estado.escritura)estado.escritura=Promise.resolve()
if(!estado.pendientesDisco)estado.pendientesDisco=new Set()
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: 'numeric', day: 'numeric'
})
const grupo = jid => typeof jid === 'string' && jid.endsWith('@g.us')
const dos = n => String(n).padStart(2, '0')
const fechaTexto = r => r.dia + ' de ' + MESES[r.mes - 1]
const tag = jid => '@' + jid.split('@')[0]

function hoy() {
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value]))
    return { anio: Number(p.year), mes: Number(p.month), dia: Number(p.day),
        clave: p.year + '-' + dos(p.month) + '-' + dos(p.day) }
}

function fechaValida(d, m) {
    if (!Number.isInteger(d) || !Number.isInteger(m) || d < 1 || m < 1 || m > 12) return false
    return d <= new Date(Date.UTC(2000, m, 0)).getUTCDate()
}

function leerFecha(texto) {
    const match = /^(\d{1,2})[\/\-.](\d{1,2})$/.exec(texto.trim())
    if (!match) return null
    const dia = Number(match[1]), mes = Number(match[2])
    return fechaValida(dia, mes) ? { dia, mes } : null
}

function diaAnual(r, anio) {
    // Nacimientos del 29/02: se celebra el 28/02 en años no bisiestos.
    const max = new Date(Date.UTC(anio, r.mes, 0)).getUTCDate()
    return Date.UTC(anio, r.mes - 1, Math.min(r.dia, max))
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
  let timer
  try{
    const valor=await Promise.race([Promise.resolve().then(()=>metodo.call(mapping,principal)),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1200)})])
    const otro=normalizar(valor,esLid?'s.whatsapp.net':'lid')
    if(!otro||otro.endsWith('@lid')===esLid){estado.mapeosFallidos.set(principal,true);return refs}
    const nuevos=compatiblePar(refs,otro)
    if(nuevos.length===2){estado.mapeos.set(principal,otro);estado.mapeos.set(otro,principal)}
    return nuevos
  }catch{estado.mapeosFallidos.set(principal,true);return refs}finally{clearTimeout(timer)}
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
  if(!compatibles(refs))refs=[principal]
  const p=participante(meta,refs)
  if(p)refs=p.refs
  return resolverRefs(conn,refs)
}
function registroValido(r){return r&&typeof r.id==='string'&&compatibles(r.refs)&&fechaValida(r.dia,r.mes)}
function globales(db){return Array.isArray(db.globales)?db.globales:[]}
function registros(db,chat){return Array.isArray(db.grupos[chat])?db.grupos[chat]:[]}
function candidatos(db,chat){
  const g=globales(db).filter(registroValido)
  return [...g,...registros(db,chat).filter(r=>registroValido(r)&&!g.some(x=>coinciden(x.refs,r.refs)))]
}
function todosRegistros(db){return [...globales(db),...Object.values(db.grupos).filter(Array.isArray).flat()].filter(registroValido)}
function parseBase(raw){
  const db=JSON.parse(raw)
  if(db?.version!==1||!db.grupos||typeof db.grupos!=='object'||Array.isArray(db.grupos)||
    ('globales'in db&&!Array.isArray(db.globales))||('enviados'in db&&(!db.enviados||typeof db.enviados!=='object'||Array.isArray(db.enviados))))throw Error('Formato inválido')
  return db
}
async function cargar(){
  if(estado.db)return estado.db
  if(!estado.lectura)estado.lectura=(async()=>{
    try{estado.db=parseBase(await fsp.readFile(ARCHIVO,'utf8'));estado.soloLectura=false}
    catch(e){
      try{
        estado.db=parseBase(await fsp.readFile(ARCHIVO+'.bak','utf8'))
        estado.soloLectura=true
        console.warn('[CUMPLE V4] Base principal no legible. Respaldo disponible en solo lectura.')
      }catch(b){
        estado.db={version:1,grupos:{},globales:[],enviados:{}}
        estado.soloLectura=e.code!=='ENOENT'||b.code!=='ENOENT'
        if(estado.soloLectura)console.error('[CUMPLE V4] Base no legible. Sin sobrescribir archivos.')
      }
    }
    return estado.db
  })()
  return estado.lectura
}
async function mutar(fn,{limpiarBackup=false}={}){
  const job=estado.escritura.then(async()=>{
    const anterior=await cargar()
    if(estado.soloLectura)throw Error('DB_READ_ONLY')
    const siguiente=structuredClone(anterior)
    const result=fn(siguiente)
    if(result===false)return false
    await fsp.mkdir(path.dirname(ARCHIVO),{recursive:true})
    await writeFileAtomic(ARCHIVO+'.bak',JSON.stringify(limpiarBackup?siguiente:anterior,null,2),{mode:0o600})
    await writeFileAtomic(ARCHIVO,JSON.stringify(siguiente,null,2),{mode:0o600})
    estado.db=siguiente
    return result
  })
  estado.escritura=job.catch(()=>{})
  return job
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
  'Que este cumpleaños sea una pausa para disfrutar, agradecer y mirar hacia adelante con ilusión. ¡Te deseamos un año maravilloso! 🎈'
]
const cuenta=n=>n===0?'¡Hoy es tu cumpleaños!':n===1?'Falta 1 día':'Faltan '+n+' días'
const espera=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function mensajeSaludo(menciones,fecha,chat){
  const personas=menciones.map(tag).join(' · ')
  const seed=createHash('sha256').update([fecha,chat,...menciones].join('|')).digest().readUInt32BE(0)
  const saludo=saludos[seed%saludos.length]
  return (menciones.length===1?'🎂 *¡Feliz cumpleaños!*':'🎂 *¡Felices cumpleaños!*')+
    '\n\n'+personas+' 🥳\n\n'+saludo+'\n\n'+
    (menciones.length===1?'_¡Que tengas un día inolvidable!_':'_¡Que tengan un día inolvidable!_')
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
function conexion(){
  for(const conn of [global.conn,estado.conn]){
    if(conn?.sendMessage&&conn?.groupMetadata&&conn.ws?.isOpen!==false)return conn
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
async function felicitar(){
  if(!vigente()||estado.ejecutando)return
  const conn=conexion()
  if(!conn)return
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
    const db=await cargar()
    if(estado.soloLectura)return
    for(const chat of [...estado.pendientesDisco]){
      const recibo=estado.recibos.get(chat)
      if(recibo?.fecha===h.clave)try{await guardarRecibo(chat,recibo)}catch(e){console.warn('[CUMPLE V4] Recibo pendiente:',e.message)}
    }
    const cumpleHoy=r=>registroValido(r)&&faltan(r,h)===0
    const globalHoy=globales(db).filter(cumpleHoy)
    const chats=new Set(Object.keys(db.grupos).filter(chat=>grupo(chat)&&registros(db,chat).some(r=>cumpleHoy(r)&&r.saludado!==h.clave)))
    if(!globalHoy.length&&!chats.size)return
    const metadata=new Map(),refsCache=new Map()
    // Solamente se consulta la red cuando hay cumpleaños. Un barrido cada 5 min.
    if(globalHoy.length){
      try{
        const grupos=await limite(()=>conn.groupFetchAllParticipating(),20000)
        for(const [chat,meta] of Object.entries(grupos||{}))if(grupo(chat)){
          chats.add(chat);if(Array.isArray(meta?.participants))metadata.set(chat,meta)
        }
        estado.gruposConocidos=new Set([...metadata.keys(),...Object.keys(grupos||{}).filter(grupo)])
      }catch(e){
        console.warn('[CUMPLE V4] No pude listar grupos:',e.message)
        for(const chat of estado.gruposConocidos||[])if(grupo(chat))chats.add(chat)
      }
    }
    for(const chat of chats){
      if(!vigente()||hoy().clave!==h.clave)break
      if((estado.reintentar.get(chat)||0)>Date.now())continue
      try{
        const cur=await cargar()
        let recibo=fusionRecibos(h.clave,cur.enviados?.[chat],estado.recibos.get(chat))
        const lista=candidatos(cur,chat).filter(r=>cumpleHoy(r)&&
          (globales(cur).includes(r)||r.saludado!==h.clave)&&!entregado(recibo,r))
        if(!lista.length)continue
        const meta=metadata.get(chat)||await limite(()=>conn.groupMetadata(chat),15000)
        if(!Array.isArray(meta?.participants))throw Error('Participantes no disponibles')
        const encontrados=await resolverLista(conn,meta,lista,refsCache)
        if(!vigente()||hoy().clave!==h.clave)break
        const actual=await cargar()
        recibo=fusionRecibos(h.clave,actual.enviados?.[chat],estado.recibos.get(chat))
        // Verificar de nuevo tras los awaits: un registro pudo cambiar o borrarse.
        const autorizados=candidatos(actual,chat).filter(r=>cumpleHoy(r)&&
          (globales(actual).includes(r)||r.saludado!==h.clave))
        const porJid=new Map(),nuevasIds=[],nuevasRefs=[]
        for(const e of encontrados){
          const r=autorizados.find(x=>x.id===e.r.id&&coinciden(x.refs,e.refs))
          if(!r||entregado(recibo,r,e.refs))continue
          if(!porJid.has(e.jid))porJid.set(e.jid,e)
          nuevasIds.push(r.id);nuevasRefs.push(e.refs)
        }
        const menciones=[...porJid.keys()]
        if(!menciones.length)continue
        if(!vigente()||hoy().clave!==h.clave)break
        // Una sola felicitación por grupo y por lote de cumpleaños, menciones visibles.
        await conn.sendMessage(chat,{text:mensajeSaludo(menciones,h.clave,chat),mentions:menciones})
        const nuevo=fusionRecibos(h.clave,recibo,{fecha:h.clave,refs:nuevasRefs,ids:nuevasIds})
        estado.recibos.set(chat,nuevo)
        try{await guardarRecibo(chat,nuevo)}
        catch(e){console.warn('[CUMPLE V4] Saludo enviado, recibo pendiente de guardar:',e.message)}
        estado.reintentar.delete(chat)
        console.log('[CUMPLE V4] Saludo enviado:',chat,menciones.length)
        if(CONFIG.pausaEnvio)await espera(CONFIG.pausaEnvio)
      }catch(e){
        estado.reintentar.set(chat,Date.now()+CONFIG.reintento)
        console.warn('[CUMPLE V4] Reintento en 5 minutos:',e?.message||e)
      }
    }
  }catch(e){console.error('[CUMPLE V4]',e?.message||e)}
  finally{
    estado.ejecutando=false
    if(estado.pendiente)estado.proximo=Math.min(estado.proximo,Math.max(Date.now(),estado.ultimoBarrido+CONFIG.impulso))
  }
}
async function limite(fn,ms){
  let timer
  try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Tiempo de consulta agotado')),ms)})])}
  finally{clearTimeout(timer)}
}
async function obtenerMeta(conn,chat){try{return await limite(()=>conn.groupMetadata(chat),15000)}catch{return null}}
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
      const lineas=visibles.map(r=>(r.dias===0?'🎉 ':'🎂 ')+tag(r.jid)+' · '+fechaTexto(r)+'\n   _'+(r.dias===0?'¡Hoy!':cuenta(r.dias))+'_')
      return enviar('🗓️ *CUMPLEAÑOS DEL GRUPO*\n'+lista.length+' registrados · '+lista.filter(r=>r.dias===0).length+' hoy\n\n'+lineas.join('\n\n')+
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
      return enviar(r?'🎂 *Tu día especial*\n\n📅 '+fechaTexto(r)+'\n⏳ '+cuenta(faltan(r,hoy()))+'\n\n_Para cambiarlo: '+prefijo+'cumple DD/MM\nPara quitarlo: '+prefijo+'cumple borrar_':
        '🎂 *Registrá tu cumpleaños*\n\nUsá *'+prefijo+'cumple 31/12*. Solo día y mes.\n_Al registrarte, autorizás saludos en los grupos que compartimos._')
    }
    if(/^(borrar|eliminar)$/i.test(input)){
      let eliminado=false
      await mutar(nuevo=>{
        const coincidentes=todosRegistros(nuevo).filter(r=>coinciden(r.refs,todosIds))
        if(!coincidentes.length)return false
        if(!compatibles(ids(todosIds,coincidentes.flatMap(r=>r.refs))))throw Error('IDENTITY_CONFLICT')
        nuevo.globales=globales(nuevo).filter(r=>!coincidentes.includes(r))
        for(const chat of Object.keys(nuevo.grupos))nuevo.grupos[chat]=registros(nuevo,chat).filter(r=>!coincidentes.includes(r))
        eliminado=true;return true
      },{limpiarBackup:true})
      return enviar(eliminado?'🗑️ Tu cumpleaños fue eliminado de todos los registros.':'🎂 Todavía no tenés un cumpleaños registrado.')
    }
    const fecha=leerFecha(input)
    if(!fecha)return enviar('⚠️ Escribí una fecha válida. Ejemplo: *'+prefijo+'cumple 31/12*.')
    let nuevoRegistro,actualizado=false
    await mutar(nuevo=>{
      const g=globales(nuevo),coincidentes=todosRegistros(nuevo).filter(r=>coinciden(r.refs,todosIds))
      const combinados=ids(todosIds,coincidentes.flatMap(r=>r.refs))
      if(!compatibles(combinados))throw Error('IDENTITY_CONFLICT')
      actualizado=coincidentes.length>0
      nuevoRegistro={id:coincidentes[0]?.id||randomUUID(),refs:combinados,nombre:nombre(m),...fecha,
        saludado:coincidentes.map(r=>r.saludado).filter(Boolean).sort().at(-1)||''}
      nuevo.globales=[...g.filter(r=>!coincidentes.includes(r)),nuevoRegistro]
      for(const chat of Object.keys(nuevo.grupos))nuevo.grupos[chat]=registros(nuevo,chat).filter(r=>!coincidentes.includes(r))
      return true
    })
    await enviar('🎂 *Cumpleaños '+(actualizado?'actualizado':'registrado')+'*\n\n'+(autor?tag(autor)+'\n':'')+
      '📅 '+fechaTexto(nuevoRegistro)+'\n⏳ '+cuenta(faltan(nuevoRegistro,hoy()))+
      '\n\n_Tu día ya está guardado. Te felicitaré en los grupos que compartamos. 🤍_\n_Para quitar tu registro: '+prefijo+'cumple borrar._',autor?[autor]:[])
    if(faltan(nuevoRegistro,hoy())===0){solicitarBarrido();void felicitar()}
  }catch(e){
    console.error('[CUMPLE V4] Comando:',e?.message||e)
    const msg=e.message==='DB_READ_ONLY'?'⚠️ La base está protegida en solo lectura. Tus datos no se modificaron.':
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
estado.timer=setInterval(()=>{
  if(!vigente())return
  if(global.plugins&&typeof global.plugins==='object'){
    if(Object.values(global.plugins).includes(handler))vistoEnPlugins=true
    else if(vistoEnPlugins){clearInterval(estado.timer);estado.timer=null;estado.instancia=null;return}
  }
  void felicitar()
},CONFIG.tick)
estado.timer.unref?.()
export default handler
