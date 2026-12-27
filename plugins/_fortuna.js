/**
 * FORTUNA ULTRA V3.0 — COLECCIÓN DEL DESTINO
 * Node.js 24 · Baileys ESM · Solo grupos.
 * Misma probabilidad V2: rara 40%, normal 40%, mala 20%.
 * Sin cooldown, sin servicios externos, sin comandos nuevos.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomInt, createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { Mutex } from 'async-mutex'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import writeFileAtomic from 'write-file-atomic'
import { z } from 'zod'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
import pTimeout from 'p-timeout'
import pino from 'pino'
import emojiRegex from 'emoji-regex'

dayjs.extend(utc)
dayjs.extend(timezone)
const require = createRequire(import.meta.url)
const CONFIG = {
  width:1000,height:1120,concurrency:3,maxQueue:24,
  zone:'America/Montevideo',sendTimeout:20000,maxFile:2*1024*1024,
  maxReceipts:512
}
const FILE=path.resolve('database','fortunas.json')
const logger=pino({name:'FORTUNA V3.0',level:'info'})
const log=(op,e)=>logger.warn({operacion:op,detalle:String(e?.message||e||'')
  .replace(/\d+(?::\d+)?@(lid|s\.whatsapp\.net|g\.us)/gi,'[JID]')
  .replace(/https?:\/\/\S+/gi,'[URL]').slice(0,160)},'Incidencia')
const key=Symbol.for('whatsapp-bot.fortuna.v3.runtime')
const runtime=globalThis[key]||(globalThis[key]={
  mutex:new Mutex(),queue:new PQueue({concurrency:CONFIG.concurrency}),
  active:new Set(),messages:new LRUCache({max:10000,ttl:10*60000}),
  notices:new LRUCache({max:3000,ttl:15000}),pauseUntil:0
})
const instance=Symbol('fortuna-v3')
runtime.instance=instance
const optional=new Map()
function optionalImport(name){
  if(!optional.has(name))optional.set(name,import(name).catch(()=>null))
  return optional.get(name)
}
const normales = [

    'Algo bueno puede llegar cuando menos lo esperes.',

    'Hoy es un gran día para intentar algo nuevo.',

    'Las pequeñas sorpresas también alegran la vida.',

    'Escuchá tu intuición, pero no olvides pensar.',

    'Cada esfuerzo es un paso hacia tus objetivos.',

    'La suerte favorece a quienes se animan.',

    'Siempre hay motivos para esperar buenas noticias.',

    'La paciencia será tu mejor aliada.',

    'Un pequeño gesto puede alegrarle el día a alguien.',

    'Los cambios también traen oportunidades.',

    'Disfrutá las pequeñas cosas de la vida.',

    'No necesitás tener todo resuelto hoy.',

    'Una buena conversación puede cambiar tu día.',

    'Los grandes caminos comienzan con pequeños pasos.',

    'Date tiempo para disfrutar lo que conseguiste.',

    'Una sonrisa puede mejorar cualquier momento.',

    'Tu próximo intento puede ser mejor que el anterior.',

    'A veces descansar también es avanzar.',

    'La creatividad aparece donde menos la esperás.',

    'Hoy puede ser un buen día para aprender algo.',

    'Cada experiencia tiene algo para enseñarte.',

    'Un mate y una buena charla nunca vienen mal.',

    'No subestimes el valor de los pequeños logros.',

    'Una pausa puede ayudarte a encontrar nuevas ideas.',

    'Los mejores recuerdos suelen ser inesperados.',

    'Compartir una alegría puede multiplicarla.',

    'Tu ritmo también es válido.',

    'Siempre podés comenzar un nuevo capítulo.',

    'Una decisión pequeña puede abrir nuevos caminos.',

    'Disfrutá el presente sin apurar el futuro.'

]

const raras = [

    'Una oportunidad inesperada puede convertirse en una gran aventura.',

    'Tu próxima gran idea podría estar más cerca de lo que imaginás.',

    'Los sueños grandes comienzan con decisiones valientes.',

    'Hoy desbloqueaste una dosis legendaria de buena suerte imaginaria.',

    'La fortuna dorada acompaña a quienes se animan a crecer.',

    'Una puerta inesperada puede llevarte a nuevos horizontes.',

    'Tu creatividad podría sorprender hasta al universo.',

    'El éxito comienza cuando decidís intentarlo.',

    'Las grandes historias nacen de pequeños momentos.',

    'Tu esfuerzo merece una celebración legendaria.',

    'El universo del juego te otorgó una fortuna de oro.',

    'Una aventura extraordinaria comienza con curiosidad.',

    'Hoy recibiste el nivel premium de optimismo.',

    'Los obstáculos también pueden convertirse en oportunidades.',

    'La imaginación es una llave que abre infinitas puertas.',

    'Tu próxima meta merece toda tu dedicación.',

    'La galleta imperial reconoce tu espíritu aventurero.',

    'Un momento sencillo puede convertirse en un recuerdo inolvidable.',

    'Las mejores oportunidades también se construyen.',

    'Hoy la ruleta cósmica te entregó una fortuna especial.',

    'La constancia puede transformar lo difícil en posible.',

    'Un nuevo comienzo puede ser tu mejor aventura.',

    'La suerte dorada te invita a intentar algo diferente.',

    'Las ideas valientes merecen una oportunidad.',

    'Hoy el destino ficticio te regaló una corona de buena suerte.',

    'No hay mapa para todas las aventuras. Animate a explorar.',

    'Tu historia todavía tiene capítulos extraordinarios por escribir.',

    'La verdadera fortuna está en disfrutar el camino.',

    'Una pequeña chispa puede encender una gran idea.',

    'Fortuna legendaria desbloqueada. Celebrá este momento.'

]

const malas = [

    'Hoy hasta la galleta necesita vacaciones. JAJAJA.',

    'La suerte salió a comprar pan y todavía no volvió.',

    'El universo está en mantenimiento. Intentá mañana.',

    'Tu fortuna llegó sin saldo. Recargá con unos mates.',

    'La galleta recomienda una siesta urgente.',

    'Error 404: buena suerte no encontrada.',

    'El destino se quedó dormido y perdió el ómnibus.',

    'La suerte está usando Internet Explorer.',

    'Hoy tu fortuna funciona con batería al uno por ciento.',

    'La galleta se rompió antes de terminar el mensaje.',

    'El universo te dejó en visto. JAJAJA.',

    'Tu suerte pidió licencia por estrés laboral.',

    'La fortuna de hoy viene sin garantía.',

    'El destino está esperando cobrar el aguinaldo.',

    'La galleta recomienda apagar y volver a encender el día.',

    'Tu fortuna está cargando desde ayer.',

    'El universo olvidó pagar el internet.',

    'La suerte se tomó el último mate y desapareció.',

    'Hoy desbloqueaste el modo paciencia extrema.',

    'La galleta tenía un mensaje, pero se lo comió el bot.',

    'Tu fortuna viene en versión de prueba.',

    'El destino se fue de vacaciones sin avisar.',

    'La buena suerte está atrapada en el tránsito.',

    'El universo dice que hoy improvises.',

    'La fortuna llegó tarde porque perdió la alarma.',

    'Tu suerte necesita una actualización de software.',

    'La galleta recomienda no discutir con el despertador.',

    'El destino está ocupado mirando memes.',

    'Hoy la fortuna viene con publicidad incluida.',

    'La suerte está fuera de servicio. Probá con una sonrisa.'

]

// Nuevas frases: se agregan al mazo original sin eliminar ninguna.
normales.push(
  'No hace falta una ocasión especial para hacer algo lindo.',
  'Hoy regalate un ratito para hacer lo que disfrutás.',
  'Tal vez la respuesta llegue después de un buen descanso.',
  'Un cambio de perspectiva puede hacer más liviano el camino.',
  'La compañía correcta mejora hasta los planes más sencillos.',
  'No confundas ir despacio con quedarte en el mismo lugar.',
  'Dejá un espacio en el día para algo que te haga reír.',
  'Una pregunta a tiempo puede ahorrar muchas vueltas.',
  'Lo que aprendiste ayer puede ayudarte en el próximo desafío.',
  'Celebrá eso que hacés bien y que casi nunca reconocés.',
  'Una charla sincera vale más que mil suposiciones.',
  'Las ideas más útiles a veces llegan preparando el mate.',
  'La curiosidad puede convertir un día común en una aventura.',
  'No te apures tanto que te pierdas lo bueno del momento.',
  'Hoy podés elegir empezar por lo que sí está a tu alcance.',
  'Un detalle inesperado puede ser el mejor recuerdo del día.',
  'Hacé lugar para quienes te hacen sentir en casa.',
  'Una pausa entre tareas también merece ser disfrutada.',
  'Hay caminos distintos que pueden llevarte a algo hermoso.',
  'La amabilidad con vos también cuenta.',
  'Un plan sencillo puede terminar en una gran anécdota.',
  'Escuchar con atención es un regalo que no cuesta nada.',
  'La próxima buena idea quizá empiece con una pregunta.',
  'El progreso pequeño también es motivo de orgullo.',
  'No todos los días necesitan ser extraordinarios.',
  'Compartí algo que te hizo sonreír hoy.',
  'Dejá que las cosas buenas tengan su propio ritmo.',
  'El mejor momento para reconocer tu esfuerzo es este.',
  'Las conversaciones pendientes pueden esperar a que estés listo.',
  'Que el próximo rato te encuentre haciendo algo que te haga bien.'
)
raras.push(
  'Tu galleta eligió recordarte que todavía quedan muchas historias por vivir.',
  'Hoy el oro está en atreverte a intentar algo que te entusiasma.',
  'La mejor sorpresa puede nacer de una decisión que tomes con calma.',
  'Hay una versión de tus sueños que merece que la explores.',
  'Con paciencia, hasta las ideas pequeñas pueden convertirse en grandes logros.',
  'Que nunca te falten ganas de descubrir lo que hay más allá de lo conocido.',
  'El valor no siempre hace ruido; a veces es simplemente volver a intentar.',
  'Un recuerdo que todavía no existe podría comenzar con una invitación.',
  'La fortuna más linda es encontrar gente con quien puedas ser vos.',
  'Guardá esta galleta como recordatorio de todo lo que sí has conseguido.',
  'Una buena idea, una sonrisa y un poco de coraje hacen una gran combinación.',
  'El futuro también se escribe con los pequeños momentos que elegís hoy.',
  'Que tus próximos desafíos te encuentren rodeado de buenas compañías.',
  'Lo extraordinario no tiene por qué llegar envuelto en papeles dorados.',
  'Hoy te tocó una excusa perfecta para celebrar algo de vos.',
  'El talento crece cuando le das permiso para equivocarse.',
  'Elegí un sueño que te dé ilusión y pensá en un primer paso.',
  'Tu historia merece capítulos escritos a tu manera.',
  'Las personas que suman alegría son un tesoro difícil de igualar.',
  'Un gesto valiente puede ser tan pequeño como decir lo que sentís.',
  'Dejá que tu imaginación encuentre un camino donde no había ninguno.',
  'Hay momentos que brillan sin necesidad de que nadie los vea.',
  'Lo imposible de ayer puede convertirse en una idea interesante mañana.',
  'El mejor amuleto es una buena compañía y ganas de seguir aprendiendo.',
  'Que encuentres motivos para sorprenderte de tus propias capacidades.',
  'A veces una aventura empieza por cambiar de rumbo sin perder tu esencia.',
  'Las mejores victorias también incluyen descanso, risas y buenos recuerdos.',
  'El dorado de esta carta es para celebrar la curiosidad que llevás dentro.',
  'Que nunca te falte un lugar donde puedas volver a empezar.',
  'Hoy recibiste una galleta digna de guardarse entre los buenos recuerdos.'
)
malas.push(
  'La galleta salió a hacer un mandado y volvió sin el cambio.',
  'Tu suerte pidió que le cebaran un mate antes de trabajar.',
  'Hoy el destino tiene menos señal que el ascensor.',
  'La fortuna intentó hacer una actualización y quedó en el 99%.',
  'El universo se olvidó dónde dejó las llaves.',
  'La galleta venía con un consejo, pero estaba escrito en letra médica.',
  'Hoy la suerte llegó con dos medias distintas.',
  'La fortuna pidió dulce de leche y le dieron mayonesa.',
  'El destino fue a buscarte y se tomó el ómnibus equivocado.',
  'Tu suerte se sentó cinco minutos y terminó durmiendo dos horas.',
  'La galleta tiene un pendiente: decidir qué va a cenar.',
  'El universo buscó tu fortuna en el bolsillo del pantalón equivocado.',
  'La suerte hizo una lista de tareas y perdió la lista.',
  'La galleta recomienda no confiarle el despertador a un lunes.',
  'Hoy la fortuna se tomó el día libre para ordenar sus stickers.',
  'El destino estaba listo, pero alguien desenchufó el cargador.',
  'Tu suerte hizo fila en la caja que no avanzaba.',
  'La galleta se tomó tan en serio la siesta que olvidó su turno.',
  'El universo intentó leer el manual y encontró instrucciones en otro idioma.',
  'La fortuna organizó una reunión de emergencia para decidir quién hace el mate.',
  'Hoy la suerte hizo una captura de pantalla con los ojos cerrados.',
  'El destino llegó al chat y preguntó dónde quedaba el grupo.',
  'La galleta quiso hacer magia y solo consiguió perder el lápiz.',
  'Tu fortuna se fue a comprar bizcochos. Quizá traiga uno para vos.',
  'A la suerte le tocó lavar los platos y se declaró en huelga.',
  'El universo quiso poner música y dejó la alarma sonando.',
  'Tu destino buscó una solución rápida y abrió 38 pestañas.',
  'La galleta tiene menos ganas de madrugar que un domingo lluvioso.',
  'Hoy la suerte se olvidó de agregar azúcar al café.',
  'La fortuna te manda saludos desde la sala de espera.'
)

const TEMAS={
  rara:{titulo:'Fortuna rara',edicion:'DORADA',prob:40,icon:'✨',
    bg:'#291D10',deep:'#120D09',accent:'#EFC77F',muted:'#BF945D',paper:'#FFF0D0',ink:'#473017',
    colors:['#DFAB62','#F5E0A7','#AA7542'],lista:raras,clave:'usadasRaras'},
  normal:{titulo:'Fortuna normal',edicion:'ESMERALDA',prob:40,icon:'🌿',
    bg:'#13372E',deep:'#081C18',accent:'#92D7B7',muted:'#65A88B',paper:'#E4F3DF',ink:'#26483B',
    colors:['#71BEAA','#C1E3BB','#4E8D77'],lista:normales,clave:'usadas'},
  mala:{titulo:'Fortuna mala',edicion:'CAOS',prob:20,icon:'🔥',
    bg:'#431E30',deep:'#210D18',accent:'#F3A9B0',muted:'#C87C91',paper:'#FFE5DC',ink:'#673344',
    colors:['#D96B87','#F7CCB0','#A85C75'],lista:malas,clave:'usadasMalas'}
}
const consejos={
  rara:['Hacé algo que te dé ilusión.','Celebrá un logro propio.','Compartí una buena noticia.','Dale espacio a una idea nueva.','Anotá algo que te gustaría intentar.','Sorprendé a alguien con un detalle.'],
  normal:['Regalate una pausa.','Mandá un mensaje lindo.','Disfrutá un rato sin apuro.','Escuchá algo que te guste.','Compartí un mate o una charla.','Encontrá un motivo para reír.'],
  mala:['Plan B: mate y paciencia.','No pelees con el despertador.','Guardá los dramas para mañana.','Una buena siesta nunca falla.','Pedile al destino que reinicie.','Reíte un rato de las vueltas de la vida.']
}
function rareza(n=randomInt(100)){
  return n<40?'rara':n<80?'normal':'mala'
}
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
const dbSchema=z.object({
  usadas:z.array(z.string()).optional(),
  usadasRaras:z.array(z.string()).optional(),
  usadasMalas:z.array(z.string()).optional(),
  coleccionV3:z.object({
    total:count,
    porRareza:z.object({rara:count,normal:count,mala:count}),
    recibos:z.array(z.string().regex(/^[a-f\d]{64}$/)).max(CONFIG.maxReceipts)
  }).passthrough().optional()
}).passthrough()
function parseDB(raw){
  // Fallar sin reemplazar una base inválida.
  const data=JSON.parse(raw)
  if(!dbSchema.safeParse(data).success)throw Error('Archivo de fortunas inválido')
  for(const k of ['usadas','usadasRaras','usadasMalas'])if(!Array.isArray(data[k]))data[k]=[]
  if(!data.coleccionV3)data.coleccionV3={total:0,porRareza:{rara:0,normal:0,mala:0},recibos:[]}
  return data
}
async function leer(){
  try{
    const stat=await fs.stat(FILE)
    if(!stat.isFile()||stat.size>CONFIG.maxFile)throw Error('Archivo fuera de límite')
    const raw=await fs.readFile(FILE,'utf8')
    return {raw,db:parseDB(raw)}
  }catch(e){if(e.code==='ENOENT')return {raw:null,db:parseDB('{}')};throw e}
}
async function rawActual(){
  try{return await fs.readFile(FILE,'utf8')}catch(e){if(e.code==='ENOENT')return null;throw e}
}
function elegirFrase(db,tema){
  const usadas=[...new Set(db[tema.clave].filter(f=>tema.lista.includes(f)))]
  const anterior=usadas.at(-1)
  let disponibles=tema.lista.filter(f=>!usadas.includes(f)),ciclo=usadas
  if(!disponibles.length){
    ciclo=[]
    disponibles=tema.lista.filter(f=>f!==anterior)
  }
  const frase=disponibles[randomInt(disponibles.length)]
  db[tema.clave]=[...ciclo,frase]
  return frase
}
function incremento(n){return n<Number.MAX_SAFE_INTEGER?n+1:n}
async function extraer(recibo,tipo=rareza()){
  return runtime.mutex.runExclusive(async()=>{
    const {raw,db}=await leer()
    const c=db.coleccionV3
    if(recibo&&c.recibos.includes(recibo))return null
    const frase=elegirFrase(db,TEMAS[tipo])
    c.total=incremento(c.total)
    c.porRareza[tipo]=incremento(c.porRareza[tipo])
    if(recibo)c.recibos=[...c.recibos,recibo].slice(-CONFIG.maxReceipts)
    await fs.mkdir(path.dirname(FILE),{recursive:true})
    const next=JSON.stringify(db,null,2)
    if(Buffer.byteLength(next)>CONFIG.maxFile)throw Error('Base de fortunas supera el límite')
    parseDB(next)
    if(await rawActual()!==raw)throw Error('La base cambió durante la operación')
    if(raw!==null)await writeFileAtomic(FILE+'.bak',raw,{mode:0o600})
    if(await rawActual()!==raw)throw Error('La base cambió antes del guardado')
    await writeFileAtomic(FILE,next,{mode:0o600})
    return {tipo,frase,numero:randomInt(1,100),serial:c.total,
      consejo:consejos[tipo][randomInt(consejos[tipo].length)],sello:randomInt(20)===0,
      fecha:dayjs().tz(CONFIG.zone).format('DD/MM/YYYY'),semilla:randomInt(1,0x7fffffff)}
  })
}

// ============================================================
// TARJETA COLECCIONABLE — render local, sin archivos externos.
// ============================================================
let fuentes=false,fuente='sans-serif',emoji=false
function registrar(canvas){
  if(fuentes)return
  fuentes=true
  const fonts=canvas.GlobalFonts
  let roboto=false
  for(const weight of ['400','700']){
    for(const ext of ['woff2','woff']){
      try{
        const f=require.resolve('@fontsource/roboto/files/roboto-latin-'+weight+'-normal.'+ext)
        if(fonts.registerFromPath(f,'Fortuna Roboto')){roboto=true;break}
      }catch{}
    }
  }
  if(roboto)fuente='"Fortuna Roboto"'
  else{
    for(const pair of [
      ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/liberation2/LiberationSans-Regular.ttf','/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf','/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf','/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf']
    ]){
      try{
        if(fonts.registerFromPath(pair[0],'Fortuna Texto')){
          try{fonts.registerFromPath(pair[1],'Fortuna Texto')}catch{}
          fuente='"Fortuna Texto"';break
        }
      }catch{}
    }
  }
  for(const f of [
    'NotoColorEmoji9.ttf','notocoloremoji9.ttf','NotoColorEmoji.ttf',
    'fonts/NotoColorEmoji9.ttf','fonts/NotoColorEmoji.ttf',
    'src/NotoColorEmoji.ttf','src/fonts/NotoColorEmoji.ttf',
    '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf'
  ]){
    try{if(fonts.registerFromPath(path.resolve(f),'Fortuna Emoji')){emoji=true;break}}catch{}
  }
}
const graphemes=s=>[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(s)].map(x=>x.segment)
function limpio(v,max=48){
  let s=String(v||'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim()
  if(/^\+?[\d\s()-]+$/.test(s)||/@(?:lid|s\.whatsapp\.net)$/i.test(s))s=''
  return graphemes(s).slice(0,max).join('')
}
function fuenteCtx(ctx,size,peso='400',emojiOk=false){
  ctx.font=peso+' '+size+'px '+fuente+(emojiOk&&emoji?', "Fortuna Emoji"':'')+', sans-serif'
}
function fit(ctx,v,x,y,width,size,color,peso='400',align='center',emojiOk=false){
  const s=emojiOk&&!emoji?String(v).replace(emojiRegex(),'').trim():String(v)
  if(!s)return
  ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color
  let n=size
  fuenteCtx(ctx,n,peso,emojiOk)
  while(n>16&&ctx.measureText(s).width>width){n--;fuenteCtx(ctx,n,peso,emojiOk)}
  let t=s
  if(ctx.measureText(t).width>width){
    const arr=graphemes(t)
    while(arr.length&&ctx.measureText(arr.join('')+'…').width>width)arr.pop()
    t=arr.join('')+'…'
  }
  ctx.fillText(t,x,y)
}
function wrap(ctx,str,width){
  const rows=[];let line=''
  for(const word of str.split(/\s+/).filter(Boolean)){
    const candidate=line?line+' '+word:word
    if(line&&ctx.measureText(candidate).width>width){rows.push(line);line=word}
    else line=candidate
  }
  if(line)rows.push(line)
  return rows
}
function rr(ctx,x,y,w,h,r,c){
  ctx.beginPath();ctx.roundRect(x,y,w,h,r)
  if(c){ctx.fillStyle=c;ctx.fill()}
}
function line(ctx,x,y,x2,y2,c,w=1){
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.lineWidth=w;ctx.strokeStyle=c;ctx.stroke()
}
function dot(ctx,x,y,r,c){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=c;ctx.fill()
}
function estrella(ctx,x,y,r,c){
  ctx.beginPath()
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4-Math.PI/2,m=i%2===0?r:r*.22
    const px=x+Math.cos(a)*m,py=y+Math.sin(a)*m
    if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py)
  }
  ctx.closePath();ctx.fillStyle=c;ctx.fill()
}
function rngFrom(seed){
  let s=seed>>>0
  return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
}
function galleta(ctx,x,y,s,rnd){
  ctx.save();ctx.translate(x,y);ctx.scale(s,s)
  // Papel con una pequeña inclinación, detrás de la galleta.
  ctx.save();ctx.translate(115,33);ctx.rotate(.15)
  ctx.shadowColor='#00000070';ctx.shadowBlur=14
  const paper=ctx.createLinearGradient(-20,-20,175,45)
  paper.addColorStop(0,'#FFFAEA');paper.addColorStop(1,'#E6D5AF')
  rr(ctx,-22,-27,200,58,7,paper);ctx.shadowBlur=0
  fit(ctx,'TU FORTUNA',85,0,156,14,'#896B3D','700')
  ctx.restore()
  // Sombra y silueta: dos mitades plegadas.
  ctx.beginPath();ctx.ellipse(0,99,190,20,0,0,Math.PI*2)
  ctx.fillStyle='#00000045';ctx.fill()
  const cookie=ctx.createLinearGradient(-140,-115,115,115)
  cookie.addColorStop(0,'#FFE0A0');cookie.addColorStop(.32,'#F7C46C')
  cookie.addColorStop(.65,'#C88435');cookie.addColorStop(1,'#9C4F1D')
  ctx.beginPath()
  ctx.moveTo(-188,-58)
  ctx.bezierCurveTo(-152,-156,-57,-144,0,-85)
  ctx.bezierCurveTo(61,-149,151,-153,188,-58)
  ctx.bezierCurveTo(225,25,163,109,102,102)
  ctx.bezierCurveTo(48,99,17,64,0,26)
  ctx.bezierCurveTo(-17,64,-48,99,-102,102)
  ctx.bezierCurveTo(-163,109,-225,25,-188,-58)
  ctx.closePath()
  ctx.shadowColor='#00000066';ctx.shadowBlur=28
  ctx.fillStyle=cookie;ctx.fill();ctx.shadowBlur=0
  ctx.strokeStyle='#FFE0A0AA';ctx.lineWidth=3;ctx.stroke()
  ctx.save();ctx.clip()
  for(let i=0;i<180;i++){
    dot(ctx,-205+rnd()*410,-140+rnd()*255,.7+rnd()*1.7,rnd()>.48?'#FFF1BA38':'#7934142B')
  }
  ctx.restore()
  ctx.lineCap='round'
  ctx.beginPath();ctx.moveTo(-179,-55);ctx.quadraticCurveTo(-65,-96,0,30);ctx.quadraticCurveTo(63,-97,179,-55)
  ctx.lineWidth=12;ctx.strokeStyle='#854218';ctx.stroke()
  ctx.beginPath();ctx.moveTo(-169,-61);ctx.quadraticCurveTo(-66,-105,-8,15)
  ctx.lineWidth=4;ctx.strokeStyle='#ECA655';ctx.stroke()
  ctx.beginPath();ctx.moveTo(-171,-84);ctx.quadraticCurveTo(-119,-142,-48,-106)
  ctx.strokeStyle='#FFF0BD99';ctx.lineWidth=7;ctx.stroke()
  ctx.beginPath();ctx.moveTo(51,-107);ctx.quadraticCurveTo(118,-143,174,-83)
  ctx.strokeStyle='#FFF0BD66';ctx.lineWidth=5;ctx.stroke()
  ctx.restore()
}
async function tarjeta(draw,nombre=''){
  const canvas=await optionalImport('@napi-rs/canvas')
  if(!canvas?.createCanvas)return null
  registrar(canvas)
  // Verificación simple de tinta: no enviar tarjetas sin tipografía.
  const test=canvas.createCanvas(260,64).getContext('2d')
  fit(test,'Tu fortuna de hoy',130,32,240,24,'#FFFFFF','700')
  const pixels=test.getImageData(0,0,260,64).data
  let ink=0
  for(let i=3;i<pixels.length;i+=4)if(pixels[i]>110)ink++
  if(ink<150)return null
  const t=TEMAS[draw.tipo],rnd=rngFrom(draw.semilla)
  const c=canvas.createCanvas(CONFIG.width,CONFIG.height),ctx=c.getContext('2d')
  const bg=ctx.createLinearGradient(0,0,1000,1120)
  bg.addColorStop(0,t.bg);bg.addColorStop(.68,t.deep);bg.addColorStop(1,'#151318')
  ctx.fillStyle=bg;ctx.fillRect(0,0,1000,1120)
  // Marco fino, constelaciones discretas solo en el área de ilustración.
  rr(ctx,27,27,946,1066,30);ctx.lineWidth=2;ctx.strokeStyle=t.muted+'AA';ctx.stroke()
  rr(ctx,40,40,920,1040,24);ctx.lineWidth=1;ctx.strokeStyle=t.muted+'44';ctx.stroke()
  for(let i=0;i<56;i++){
    const x=66+rnd()*868,y=200+rnd()*300
    if(x>268&&x<732)continue
    if(i%5===0)estrella(ctx,x,y,7+rnd()*8,t.colors[i%3]+'99')
    else dot(ctx,x,y,1+rnd()*2,t.colors[i%3]+'77')
  }
  fit(ctx,'COLECCIÓN DEL DESTINO',500,85,800,25,t.accent,'700')
  fit(ctx,'Tu fortuna',500,153,850,72,'#FFF9EF','700')
  const clean=limpio(nombre)
  fit(ctx,clean?'Para '+clean:'La galleta de hoy',500,213,760,27,'#FFF9EFCC','400','center',true)
  // Órbita decorativa detrás de la galleta.
  const glow=ctx.createRadialGradient(500,362,20,500,362,260)
  glow.addColorStop(0,t.accent+'28');glow.addColorStop(1,t.accent+'00')
  ctx.fillStyle=glow;ctx.fillRect(220,214,560,296)
  ctx.beginPath();ctx.arc(500,365,147,0,Math.PI*2);ctx.strokeStyle=t.muted+'44';ctx.lineWidth=2;ctx.stroke()
  galleta(ctx,500,366,1.0,rnd)
  estrella(ctx,244,300,17,t.accent);estrella(ctx,761,413,13,t.accent)
  // Categoría y probabilidad visibles; sello es independiente del resultado.
  rr(ctx,280,509,440,57,28,t.accent)
  fit(ctx,t.titulo.toUpperCase()+' · '+t.prob+'%',500,538,410,26,t.ink,'700')
  if(draw.sello){
    // Sello coleccionable 5%, no altera las tres probabilidades.
    rr(ctx,729,507,189,60,14,'#EFE0B3')
    fit(ctx,'SELLO ESPECIAL',823,526,175,15,'#614821','700')
    fit(ctx,'EDICIÓN 5%',823,547,170,15,'#614821','700')
  }
  // Papel claro, con frase grande, tipo papel de galleta de la fortuna.
  ctx.shadowColor='#00000045';ctx.shadowBlur=20
  rr(ctx,72,594,856,254,27,t.paper);ctx.shadowBlur=0
  fit(ctx,'TU MENSAJE',500,627,730,22,t.ink,'700')
  line(ctx,142,652,858,652,t.muted+'88')
  let sz=39,rows
  for(;;){
    fuenteCtx(ctx,sz,'700')
    rows=wrap(ctx,draw.frase,740)
    if(rows.length*sz*1.25<=156||sz<=24)break
    sz-=2
  }
  const step=sz*1.25,cy=745
  rows.forEach((r,i)=>fit(ctx,r,500,cy+(i-(rows.length-1)/2)*step,740,sz,t.ink,'700'))
  // Número y sugerencia en un bloque único de lectura rápida.
  rr(ctx,72,873,856,142,24,'#FFFFFF0C')
  ctx.strokeStyle=t.muted+'66';ctx.lineWidth=1;ctx.stroke()
  fit(ctx,'NÚMERO DE SUERTE',211,905,245,19,t.accent,'700')
  fit(ctx,String(draw.numero).padStart(2,'0'),211,961,245,61,'#FFF9EF','700')
  line(ctx,355,896,355,992,t.muted+'66')
  fit(ctx,'UN PEQUEÑO CONSEJO',390,905,500,19,t.accent,'700','left')
  fuenteCtx(ctx,26,'400')
  const advice=wrap(ctx,draw.consejo,500)
  advice.slice(0,3).forEach((r,i)=>fit(ctx,r,390,949+(i-(advice.length-1)/2)*31,500,26,'#FFF9EF','400','left'))
  fit(ctx,'N.º '+String(draw.serial).padStart(6,'0')+'  ·  '+t.edicion+'  ·  '+draw.fecha,500,1040,850,20,t.accent,'700')
  fit(ctx,'Galleta de la fortuna · Juego de azar sin premios reales',500,1070,850,17,'#FFF9EF88')
  const sharp=(await optionalImport('sharp'))?.default
  const png=c.toBuffer('image/png')
  if(typeof sharp==='function'){
    try{return await sharp(png,{limitInputPixels:2000000}).jpeg({quality:90,mozjpeg:true}).toBuffer()}catch(e){log('compresión',e)}
  }
  return png
}
function fallback(draw){
  const t=TEMAS[draw.tipo]
  return t.icon+' *'+t.titulo+' · '+t.prob+'%*\n\n'+
    '«'+draw.frase+'»\n\n🍀 Número de suerte: *'+String(draw.numero).padStart(2,'0')+'*\n'+
    '💡 '+draw.consejo+(draw.sello?'\n✨ Sello especial de colección (5%).':'')+
    '\n\n_Col. '+String(draw.serial).padStart(6,'0')+' · '+draw.fecha+' · Solo diversión._'
}

// ============================================================
// CONTROL DE EJECUCIONES — sin cooldown para partidas normales.
// ============================================================
function normalizar(v){
  const s=String(v||'').trim().toLowerCase().replace(/@c\.us$/,'@s.whatsapp.net')
  return /^\d+(?::\d+)?@(lid|s\.whatsapp\.net)$/.test(s)?s.replace(/:\d+@/,'@'):''
}
function identidad(m){
  // Utilizar solo JID y alternativas aportadas por el mensaje. Nunca
  // transformar dígitos de LID en PN ni consultar fotos/perfiles.
  const primary=normalizar(m.key?.participant)||normalizar(m.sender)
  const sender=normalizar(m.sender)
  const refs=[...new Set([primary,normalizar(m.key?.participantAlt),sender,
    sender?normalizar(m.senderAlt):''].filter(Boolean))]
  // Si llegan identidades del mismo dominio contradictorias, usar solo la principal.
  if(refs.filter(j=>j.endsWith('@lid')).length>1||refs.filter(j=>j.endsWith('@s.whatsapp.net')).length>1)
    return primary?[primary]:[]
  return refs
}
function activoJuegos(chat){
  if(!global.db?.data?.chats)return false
  const d=global.db.data.chats[chat]
  return d?.games!==false&&!(d?.games===undefined&&d?.juegos===false)
}
function esGrupo(chat){return typeof chat==='string'&&/^\d+(?:-\d+)?@g\.us$/.test(chat)}
function conectado(conn){
  return typeof conn?.sendMessage==='function'&&conn.ws?.isOpen!==false&&
    (typeof conn.ws?.readyState!=='number'||conn.ws.readyState===1)
}
function es429(e){
  return Number(e?.output?.statusCode||e?.statusCode||e?.status)===429||/429|rate[-_ ]?overlimit|too many requests/i.test(String(e?.message||''))
}
function pausaRed(e){
  if(es429(e))runtime.pauseUntil=Math.max(runtime.pauseUntil,Date.now()+5*60000)
  else if(/timeout|tiempo agotado|connection closed|timed out|socket/i.test(String(e?.message||'')))
    runtime.pauseUntil=Math.max(runtime.pauseUntil,Date.now()+30000)
}
async function aviso(conn,m,tipo,text){
  if(!conectado(conn)||Date.now()<runtime.pauseUntil)return
  const k=m.chat+'|'+tipo
  if(runtime.notices.has(k))return
  runtime.notices.set(k,true)
  // No dejar avisos bloqueados indefinidamente ni reintentar envíos inciertos.
  try{await pTimeout(Promise.resolve().then(()=>conn.sendMessage(m.chat,{text})),{milliseconds:CONFIG.sendTimeout})}
  catch(e){pausaRed(e);log('aviso',e)}
}
const handler=async(m,{conn,usedPrefix='.'}={})=>{
  if(!m?.isGroup||!esGrupo(m.chat)||!conectado(conn)||!global.db?.data?.chats)return
  if(!activoJuegos(m.chat)){
    return aviso(conn,m,'juegos','🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *'+(usedPrefix||'.')+'juegos* para activarlos.')
  }
  if(Date.now()<runtime.pauseUntil)return
  const refs=identidad(m),keys=refs.length?refs:['chat:'+m.chat]
  const msgId=typeof m.key?.id==='string'&&m.key.id?m.key.id:null
  const recibo=msgId?createHash('sha256').update(m.chat+'|'+msgId).digest('hex'):null
  if(recibo&&runtime.messages.has(recibo))return
  if(keys.some(k=>runtime.active.has(k)))return
  if(runtime.queue.size+runtime.queue.pending>=CONFIG.maxQueue){
    return aviso(conn,m,'cola','🥠 Hay varias galletas por abrir. Probá nuevamente en un ratito.')
  }
  for(const k of keys)runtime.active.add(k)
  if(recibo)runtime.messages.set(recibo,true)
  let draw=null
  try{
    await runtime.queue.add(async()=>{
      if(runtime.instance!==instance||!conectado(conn)||!activoJuegos(m.chat)||Date.now()<runtime.pauseUntil)return
      draw=await extraer(recibo)
      if(!draw)return
      let image=null
      try{image=await tarjeta(draw,m.pushName||m.name||'')}catch(e){log('tarjeta',e)}
      if(runtime.instance!==instance||!conectado(conn)||!activoJuegos(m.chat)||Date.now()<runtime.pauseUntil)return
      // Resultado exacto, un único envío. Nunca duplicar una imagen
      // cuyo envío quedó incierto por error de conexión.
      const payload=image?{image}:{text:fallback(draw)}
      const promise=Promise.resolve().then(()=>conn.sendMessage(m.chat,payload,{quoted:m}))
      await pTimeout(promise,{milliseconds:CONFIG.sendTimeout,message:'Tiempo agotado enviando fortuna'})
    })
  }catch(e){
    pausaRed(e)
    log(draw?'envío de fortuna':'registro de fortuna',e)
    // Un intento consumido no se vuelve a generar ni a enviar automáticamente.
    if(!draw)await aviso(conn,m,'error','🥠 No pude abrir esta galleta. Probá de nuevo más tarde.')
  }finally{for(const k of keys)runtime.active.delete(k)}
}
handler.help=['fortuna','galleta','galletafortuna']
handler.tags=['fun','juego']
handler.command=/^(fortuna|galleta|galletafortuna|fortunacookie)$/i
handler.group=true
export default handler
