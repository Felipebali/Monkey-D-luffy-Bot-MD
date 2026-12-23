/** plugins/astro.js | WHATSAPP-BOT — ASTRO V3.0 CELESTIAL
 * Node.js 24 · Baileys ESM · contenido recreativo
 * Conserva database/astro-usuarios.json V2 y guarda solamente el signo.
 */
import axios from 'axios'
import {createCanvas, GlobalFonts, Path2D} from '@napi-rs/canvas'
import {LRUCache} from 'lru-cache'
import writeFileAtomic from 'write-file-atomic'
import fs from 'node:fs'
import {promises as fsp} from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {createRequire} from 'node:module'
const require=createRequire(import.meta.url)
const CONFIG={archivo:path.resolve('./database/astro-usuarios.json'),zona:'America/Montevideo',
  cooldown:30000,timeout:7500,maxConcurrent:3,maxCola:30,online:true,imagenes:true}
const KEY=Symbol.for('whatsapp-bot.astro.v3')
if(!globalThis[KEY])globalThis[KEY]={
  web:new LRUCache({max:48,ttl:3600000}),fallos:new LRUCache({max:48,ttl:300000}),
  imagenes:new LRUCache({max:50,maxSize:16*1024*1024,sizeCalculation:b=>b.length,ttl:3600000}),
  cooldown:new LRUCache({max:20000,ttl:CONFIG.cooldown}),avisos:new LRUCache({max:20000,ttl:15000}),
  consultas:new Map(),enCurso:new Set(),queue:[],workers:0,bloqueoWeb:0,
  db:null,escritura:Promise.resolve(),fuentes:null
}
const mem=globalThis[KEY]
const SIGNOS = {

    aries: {
        nombre: 'Aries',
        emoji: '♈',
        fechas: '21 marzo - 19 abril',
        elemento: 'Fuego',
        planeta: 'Marte',
        modalidad: 'Cardinal',
        color: '#FF5252',
        cualidades: 'Valiente, apasionado, decidido y espontáneo.',
        debilidades: 'Impaciencia, impulsividad y competitividad.',
        compatibles: ['leo', 'sagitario', 'geminis'],
        slug: 'aries'
    },

    tauro: {
        nombre: 'Tauro',
        emoji: '♉',
        fechas: '20 abril - 20 mayo',
        elemento: 'Tierra',
        planeta: 'Venus',
        modalidad: 'Fijo',
        color: '#66BB6A',
        cualidades: 'Leal, paciente, constante y protector.',
        debilidades: 'Terquedad, posesividad y resistencia al cambio.',
        compatibles: ['virgo', 'capricornio', 'cancer'],
        slug: 'tauro'
    },

    geminis: {
        nombre: 'Géminis',
        emoji: '♊',
        fechas: '21 mayo - 20 junio',
        elemento: 'Aire',
        planeta: 'Mercurio',
        modalidad: 'Mutable',
        color: '#FFD54F',
        cualidades: 'Curioso, comunicativo, creativo y adaptable.',
        debilidades: 'Indecisión, inquietud y dispersión.',
        compatibles: ['libra', 'acuario', 'aries'],
        slug: 'geminis'
    },

    cancer: {
        nombre: 'Cáncer',
        emoji: '♋',
        fechas: '21 junio - 22 julio',
        elemento: 'Agua',
        planeta: 'Luna',
        modalidad: 'Cardinal',
        color: '#90CAF9',
        cualidades: 'Sensible, cariñoso, intuitivo y protector.',
        debilidades: 'Susceptibilidad y cambios emocionales.',
        compatibles: ['escorpio', 'piscis', 'tauro'],
        slug: 'cancer'
    },

    leo: {
        nombre: 'Leo',
        emoji: '♌',
        fechas: '23 julio - 22 agosto',
        elemento: 'Fuego',
        planeta: 'Sol',
        modalidad: 'Fijo',
        color: '#FFAB40',
        cualidades: 'Generoso, carismático, creativo y seguro.',
        debilidades: 'Orgullo y necesidad de reconocimiento.',
        compatibles: ['aries', 'sagitario', 'libra'],
        slug: 'leo'
    },

    virgo: {
        nombre: 'Virgo',
        emoji: '♍',
        fechas: '23 agosto - 22 septiembre',
        elemento: 'Tierra',
        planeta: 'Mercurio',
        modalidad: 'Mutable',
        color: '#A5D6A7',
        cualidades: 'Organizado, responsable, atento y analítico.',
        debilidades: 'Perfeccionismo y exceso de preocupación.',
        compatibles: ['tauro', 'capricornio', 'escorpio'],
        slug: 'virgo'
    },

    libra: {
        nombre: 'Libra',
        emoji: '♎',
        fechas: '23 septiembre - 22 octubre',
        elemento: 'Aire',
        planeta: 'Venus',
        modalidad: 'Cardinal',
        color: '#F48FB1',
        cualidades: 'Diplomático, romántico, sociable y equilibrado.',
        debilidades: 'Indecisión y dificultad para afrontar conflictos.',
        compatibles: ['geminis', 'acuario', 'leo'],
        slug: 'libra'
    },

    escorpio: {
        nombre: 'Escorpio',
        emoji: '♏',
        fechas: '23 octubre - 21 noviembre',
        elemento: 'Agua',
        planeta: 'Marte / Plutón',
        modalidad: 'Fijo',
        color: '#CE93D8',
        cualidades: 'Intenso, leal, intuitivo y apasionado.',
        debilidades: 'Celos, desconfianza y resentimiento.',
        compatibles: ['cancer', 'piscis', 'virgo'],
        slug: 'escorpion'
    },

    sagitario: {
        nombre: 'Sagitario',
        emoji: '♐',
        fechas: '22 noviembre - 21 diciembre',
        elemento: 'Fuego',
        planeta: 'Júpiter',
        modalidad: 'Mutable',
        color: '#B39DDB',
        cualidades: 'Optimista, aventurero, independiente y sincero.',
        debilidades: 'Impaciencia y falta de compromiso.',
        compatibles: ['aries', 'leo', 'acuario'],
        slug: 'sagitario'
    },

    capricornio: {
        nombre: 'Capricornio',
        emoji: '♑',
        fechas: '22 diciembre - 19 enero',
        elemento: 'Tierra',
        planeta: 'Saturno',
        modalidad: 'Cardinal',
        color: '#D4AF37',
        cualidades: 'Disciplinado, trabajador, leal y perseverante.',
        debilidades: 'Rigidez, pesimismo y exceso de exigencia.',
        compatibles: ['tauro', 'virgo', 'piscis'],
        slug: 'capricornio'
    },

    acuario: {
        nombre: 'Acuario',
        emoji: '♒',
        fechas: '20 enero - 18 febrero',
        elemento: 'Aire',
        planeta: 'Saturno / Urano',
        modalidad: 'Fijo',
        color: '#40C4FF',
        cualidades: 'Original, independiente, creativo y humanitario.',
        debilidades: 'Distanciamiento emocional e imprevisibilidad.',
        compatibles: ['geminis', 'libra', 'sagitario'],
        slug: 'acuario'
    },

    piscis: {
        nombre: 'Piscis',
        emoji: '♓',
        fechas: '19 febrero - 20 marzo',
        elemento: 'Agua',
        planeta: 'Júpiter / Neptuno',
        modalidad: 'Mutable',
        color: '#80CBC4',
        cualidades: 'Empático, soñador, romántico y sensible.',
        debilidades: 'Idealización y dificultad para poner límites.',
        compatibles: ['cancer', 'escorpio', 'capricornio'],
        slug: 'piscis'
    }
}

const CLAVES = Object.keys(SIGNOS)

// ============================================================
// PREDICCIONES OFFLINE
// Contenido recreativo, no predicciones científicas.
// ============================================================

const PREDICCIONES = {

    general: [
        'Confiá en tus decisiones y no permitas que las dudas ajenas te alejen de tus objetivos.',
        'Una nueva oportunidad puede ayudarte a cambiar tu perspectiva.',
        'Prestá atención a los pequeños detalles que normalmente pasan desapercibidos.',
        'Es un buen momento para ordenar tus prioridades y recuperar la tranquilidad.',
        'No te apresures. Algunas decisiones necesitan tiempo y reflexión.',
        'Dejá atrás aquello que ya no aporta nada positivo a tu vida.',
        'Tu perseverancia puede ayudarte a superar una dificultad.',
        'Permitite disfrutar de las pequeñas cosas sin pensar tanto en el futuro.',
        'Escuchá tus emociones antes de tomar decisiones importantes.',
        'Una conversación inesperada podría darte una perspectiva diferente.',
        'No cargues con responsabilidades que no te corresponden.',
        'Concentrate en aquello que podés controlar y soltá el resto.',
        'Un cambio de rutina podría ayudarte a recuperar la motivación.',
        'Recordá que avanzar lentamente también es avanzar.',
        'Buscá el equilibrio entre tus responsabilidades y tu bienestar.'
    ],

    amor: [
        'Una conversación sincera puede fortalecer tus vínculos.',
        'Demostrá lo que sentís sin esperar que los demás lo adivinen.',
        'No confundas intensidad con una conexión saludable.',
        'Es un buen momento para compartir tiempo con alguien especial.',
        'El cariño también se demuestra con pequeños detalles.',
        'Evitá sacar conclusiones sin escuchar a la otra persona.',
        'Respetá tus sentimientos y los límites de los demás.',
        'La confianza se construye con paciencia y sinceridad.',
        'No idealices a las personas. Valorá quienes realmente son.',
        'Permitite expresar tus emociones con tranquilidad.',
        'Una amistad podría regalarte un momento muy especial.',
        'Dale espacio a los vínculos que te transmiten paz.'
    ],

    dinero: [
        'Revisá tus gastos antes de realizar una compra importante.',
        'Organizar tus cuentas puede darte mayor tranquilidad.',
        'Evitá gastar por impulso y priorizá tus necesidades.',
        'Un pequeño ahorro puede ayudarte a cumplir una meta.',
        'Compará opciones antes de comprometer tu dinero.',
        'Pensá en tus objetivos económicos a largo plazo.',
        'No tomes decisiones financieras por presión de otras personas.',
        'Es un buen momento para revisar tu presupuesto.',
        'Separá tus necesidades de tus deseos momentáneos.',
        'La constancia puede ser una buena aliada para ahorrar.'
    ],

    trabajo: [
        'Tu constancia puede ayudarte a conseguir buenos resultados.',
        'Organizá tus tareas y avanzá una por una.',
        'No dudes en pedir ayuda si la necesitás.',
        'Una idea creativa puede facilitar tus responsabilidades.',
        'Prestá atención a los detalles antes de finalizar una tarea.',
        'Mantené una comunicación clara con tus compañeros.',
        'Reconocé tus avances, incluso los más pequeños.',
        'Aprender algo nuevo puede abrirte otras posibilidades.',
        'Evitá sobrecargarte con tareas innecesarias.',
        'La paciencia puede ayudarte a resolver un inconveniente.'
    ],

    bienestar: [
        'Regalate un momento de tranquilidad y descanso.',
        'Recordá hidratarte y respetar tus horarios de descanso.',
        'Una caminata tranquila puede ser una buena pausa.',
        'No te exijas más de lo necesario.',
        'Buscá tiempo para hacer algo que disfrutes.',
        'Descansar también forma parte de avanzar.',
        'Escuchá las necesidades de tu cuerpo.',
        'Intentá mantener un equilibrio entre actividad y descanso.',
        'Compartir una charla agradable puede mejorar tu día.',
        'Permitite desconectar un rato de las preocupaciones.'
    ],

    consejo: [
        'No persigas lo que te quita la paz.',
        'Elegí personas que también te elijan.',
        'No compares tu proceso con el de los demás.',
        'Tu tiempo también merece respeto.',
        'No tengas miedo de empezar nuevamente.',
        'La paciencia y la constancia pueden hacer grandes cosas.',
        'Aprendé a disfrutar del presente.',
        'No todo necesita una respuesta inmediata.',
        'Valorá lo que tenés mientras trabajás por lo que querés.',
        'Sé amable con vos y con quienes te rodean.'
    ]
}

const COLORES = [
    'Dorado',
    'Rojo',
    'Azul',
    'Verde',
    'Violeta',
    'Blanco',
    'Negro',
    'Rosa',
    'Plateado',
    'Celeste',
    'Naranja',
    'Turquesa'
]


function jid(id) {
  const raw=String(id||'').replace(/:\d+@/,'@')
  return /^\d+@(lid|s\.whatsapp\.net)$/.test(raw) ? raw : ''
}
async function identidad(conn,m) {
  const ids=new Set()
  for(const id of [m.sender,m.key?.participant,m.key?.participantAlt,m.senderAlt].map(jid).filter(Boolean)){
    if(![...ids].some(x=>x.split('@')[1]===id.split('@')[1]))ids.add(id)
  }
  const mapping=conn.signalRepository?.lidMapping
  // El par PN/LID se utiliza solo cuando es suministrado por el mensaje o por Baileys.
  for (const id of [...ids]) {
    try {
      if (id.endsWith('@lid') && typeof mapping?.getPNForLID==='function' && ![...ids].some(x=>x.endsWith('@s.whatsapp.net'))) {
        const pn=jid(await mapping.getPNForLID(id)); if(pn.endsWith('@s.whatsapp.net')) ids.add(pn)
      }
      if (id.endsWith('@s.whatsapp.net') && typeof mapping?.getLIDForPN==='function' && ![...ids].some(x=>x.endsWith('@lid'))) {
        const lid=jid(await mapping.getLIDForPN(id)); if(lid.endsWith('@lid')) ids.add(lid)
      }
    } catch {}
  }
  // Recuperar el par ya verificado en una guardada anterior si la sesión
  // actual todavía no conoce la relación. Nunca asociar por semejanza numérica.
  if(ids.size===1){
    const solo=[...ids][0], estado=await leerBase()
    const pares=estado.datos.identidades
    const alterno=jid(pares?.[solo])
    if(alterno&&pares?.[alterno]===solo&&solo.split('@')[1]!==alterno.split('@')[1])ids.add(alterno)
  }
  const lista=[...ids]
  return { ids:lista, principal:lista.find(x=>x.endsWith('@s.whatsapp.net')) || lista[0] || '' }
}
function registroValido(x) {
  return x && typeof x==='object' && Boolean(obtenerSigno(x.signo))
}
function parseBase(raw) {
  const db=JSON.parse(raw)
  if (!db || !db.usuarios || typeof db.usuarios!=='object' || Array.isArray(db.usuarios)) throw Error('INVALID_DB')
  return {...db, usuarios:Object.assign(Object.create(null), db.usuarios),
    identidades:Object.assign(Object.create(null),db.identidades&&typeof db.identidades==='object'&&!Array.isArray(db.identidades)?db.identidades:{})}
}
async function leerBase() {
  if (!mem.db) mem.db=(async()=>{
    try { return {datos:parseBase(await fsp.readFile(CONFIG.archivo,'utf8')),soloLectura:false} }
    catch (e) {
      if(e.code==='ENOENT'){
        try {return {datos:parseBase(await fsp.readFile(CONFIG.archivo+'.bak','utf8')),soloLectura:true}}
        catch(backupError){
          if(backupError.code==='ENOENT')return {datos:{version:3,usuarios:Object.create(null)},soloLectura:false}
          return {datos:{version:3,usuarios:Object.create(null)},soloLectura:true}
        }
      }
      // Nunca sobrescribir un archivo principal dañado. El respaldo permite consultar.
      console.error('[ASTRO V3] Base principal no legible:',e.message)
      try { return {datos:parseBase(await fsp.readFile(CONFIG.archivo+'.bak','utf8')),soloLectura:true} }
      catch { return {datos:{version:3,usuarios:Object.create(null)},soloLectura:true} }
    }
  })()
  return mem.db
}
async function mutarBase(fn) {
  const job=mem.escritura.then(async()=>{
    const estado=await leerBase()
    if(estado.soloLectura) throw Error('DB_READ_ONLY')
    const next={...estado.datos,version:3,usuarios:Object.assign(Object.create(null),estado.datos.usuarios),
      identidades:Object.assign(Object.create(null),estado.datos.identidades)}
    fn(next.usuarios,next.identidades)
    await fsp.mkdir(path.dirname(CONFIG.archivo),{recursive:true})
    await writeFileAtomic(CONFIG.archivo+'.bak',JSON.stringify(estado.datos,null,2),{mode:0o600})
    await writeFileAtomic(CONFIG.archivo,JSON.stringify(next,null,2),{mode:0o600})
    estado.datos=next
  })
  mem.escritura=job.catch(()=>{})
  return job
}
function obtenerGuardado(base,identidad) {
  return identidad.ids.map(x=>base.usuarios[x]).filter(registroValido).sort((a,b)=>
    String(b.actualizado||'').localeCompare(String(a.actualizado||'')))[0] || null
}


function encolar(fn) {
  if(mem.queue.length>=CONFIG.maxCola) return Promise.reject(Error('QUEUE_FULL'))
  return new Promise((resolve,reject)=>{mem.queue.push({fn,resolve,reject});despachar()})
}
function despachar(){
  while(mem.workers<CONFIG.maxConcurrent&&mem.queue.length){
    const {fn,resolve,reject}=mem.queue.shift()
    mem.workers++
    Promise.resolve().then(fn).then(resolve,reject).finally(()=>{mem.workers--;despachar()})
  }
}



// Calendario en Uruguay: la clave diaria no depende de cuándo fue solicitada.
function normalizar(s=''){
  return String(s??'').normalize('NFD').replace(/[\u0300-\u036f\uFE0E\uFE0F]/g,'')
    .toLowerCase().replace(/\s+/g,' ').trim()
}
function obtenerSigno(s){
  let k=normalizar(s)
  if(k==='escorpion')k='escorpio'
  const icon=CLAVES.find(k2=>normalizar(SIGNOS[k2].emoji)===k)
  if(icon)k=icon
  return CLAVES.includes(k)?{clave:k,...SIGNOS[k]}:null
}
const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:CONFIG.zona,year:'numeric',month:'2-digit',day:'2-digit'})
function fechaUY(instante=new Date()){
  const d=Object.fromEntries(formatter.formatToParts(instante).map(x=>[x.type,x.value]))
  return d.year+'-'+d.month+'-'+d.day
}
function desplazar(fecha,dias){
  const d=new Date(fecha+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+dias);return d.toISOString().slice(0,10)
}
function fechaBonita(fecha){
  return new Intl.DateTimeFormat('es-UY',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(fecha+'T12:00:00Z'))
}
function signoPorFecha(s,instante=new Date()){
  const m=String(s||'').trim().match(/^(\d{1,2})([\/.-])(\d{1,2})(?:\2(\d{4}))?$/)
  if(!m)return null
  const dia=Number(m[1]),mes=Number(m[3]),anio=m[4]?Number(m[4]):2000
  if(anio<1900||mes<1||mes>12||dia<1||dia>31)return null
  const d=new Date(Date.UTC(anio,mes-1,dia))
  if(d.getUTCFullYear()!==anio||d.getUTCMonth()!==mes-1||d.getUTCDate()!==dia)return null
  if(m[4]&&d.toISOString().slice(0,10)>fechaUY(instante))return null
  const limites=[20,19,21,20,21,21,23,23,23,23,22,22]
  const antes=['capricornio','acuario','piscis','aries','tauro','geminis','cancer','leo','virgo','libra','escorpio','sagitario']
  return obtenerSigno(dia<limites[mes-1]?antes[mes-1]:antes[mes%12])
}
function obtenerPeriodo(s){return ({hoy:'hoy',diario:'hoy',manana:'manana',semana:'semanal',semanal:'semanal',mes:'mensual',mensual:'mensual'})[normalizar(s)]||null}
function datosPeriodo(periodo,instante=new Date()){
  const hoy=fechaUY(instante)
  if(periodo==='semanal'){
    const d=new Date(hoy+'T12:00:00Z')
    const lunes=desplazar(hoy,-((d.getUTCDay()+6)%7)),domingo=desplazar(lunes,6)
    return {clave:lunes,tipo:'semanal',titulo:'Semanal',fecha:lunes.split('-').reverse().join('/')+' al '+domingo.split('-').reverse().join('/')}
  }
  if(periodo==='mensual')return {clave:hoy.slice(0,7),tipo:'mensual',titulo:'Mensual',
    fecha:new Intl.DateTimeFormat('es-UY',{timeZone:'UTC',month:'long',year:'numeric'}).format(new Date(hoy+'T12:00:00Z'))}
  const d=periodo==='manana'?desplazar(hoy,1):hoy
  return {clave:d,tipo:'diario',titulo:periodo==='manana'?'Mañana':'Diario',fecha:fechaBonita(d)}
}
function numeroSemilla(texto){return createHash('sha256').update(String(texto)).digest().readUInt32BE(0)}
function aleatorioEstable(semilla,min,max){return min+numeroSemilla(semilla)%(max-min+1)}
function elegir(lista,semilla){return lista[aleatorioEstable(semilla,0,lista.length-1)]}
// Enfoques tradicionales adicionales, sin afirmaciones ni promesas sobre personas.
const ENFOQUES={
  Fuego:['Iniciativa y paciencia','Creatividad y confianza','Entusiasmo con equilibrio'],
  Tierra:['Constancia y flexibilidad','Organización y descanso','Pequeños pasos, grandes metas'],
  Aire:['Curiosidad y escucha','Ideas y conversaciones','Claridad y apertura'],
  Agua:['Sensibilidad y límites','Calma y empatía','Intuición y serenidad']
}
function generarPrediccion(signo,periodo,instante=new Date()){
  const d=datosPeriodo(periodo,instante)
  const semilla=signo.clave+'|'+d.tipo+'|'+d.clave
  const datos={...d,fuente:'Contenido recreativo local'}
  for(const k of Object.keys(PREDICCIONES))datos[k]=elegir(PREDICCIONES[k],semilla+'|'+k)
  datos.numero=aleatorioEstable(semilla+'|numero',1,99);datos.color=elegir(COLORES,semilla+'|color')
  datos.enfoque=elegir(ENFOQUES[signo.elemento],semilla+'|enfoque')
  datos.niveles={}
  for(const clave of ['amor','dinero','trabajo','suerte'])datos.niveles[clave]=aleatorioEstable(semilla+'|nivel-'+clave,45,99)
  return datos
}
function compatibilidad(a, b) {

    const pareja = [
        a.clave,
        b.clave
    ].sort().join('|')

    const mismoElemento =
        a.elemento === b.elemento

    const elementos = [
        a.elemento,
        b.elemento
    ].sort().join('|')

    const complementarios = [
        'Aire|Fuego',
        'Agua|Tierra'
    ].includes(elementos)

    const afinidad =
        a.compatibles.includes(b.clave) ||
        b.compatibles.includes(a.clave)

    let base = 65

    if (mismoElemento) base = 84
    if (complementarios) base = 82
    if (afinidad) base = 87
    if (a.clave === b.clave) base = 79

    const amor = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'amor', -8, 8
        )
    )

    const amistad = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'amistad', -7, 10
        )
    )

    const confianza = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'confianza', -10, 8
        )
    )

    const comunicacion = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'comunicacion', -9, 9
        )
    )

    const quimica = Math.min(
        99,
        base + aleatorioEstable(
            pareja + 'quimica', -6, 10
        )
    )

    const total = Math.round(
        (
            amor +
            amistad +
            confianza +
            comunicacion +
            quimica
        ) / 5
    )

    let descripcion =
        'Sus diferencias pueden complementarse si existe respeto, paciencia y comunicación.'

    if (mismoElemento) {

        descripcion =
            'Comparten un elemento zodiacal, lo que tradicionalmente se interpreta como una afinidad natural.'

    } else if (complementarios) {

        descripcion =
            'Sus elementos se consideran complementarios dentro de la astrología tradicional.'

    } else if (afinidad) {

        descripcion =
            'La astrología tradicional les atribuye una afinidad favorable.'
    }

    return {
        amor,
        amistad,
        confianza,
        comunicacion,
        quimica,
        total,
        descripcion
    }
}

function barra(valor) {

    const llenos = Math.round(valor / 10)

    return (
        '▰'.repeat(llenos) +
        '▱'.repeat(10 - llenos)
    )
}


// Fuente complementaria. Nunca sustituye la lectura diaria local ni atribuye
// los porcentajes recreativos a un tercero. Solo extracto breve y enlace.
function limpiarHTML(texto){
  const ents={nbsp:' ',amp:'&',quot:'"',apos:"'",aacute:'á',eacute:'é',iacute:'í',oacute:'ó',uacute:'ú',ntilde:'ñ',uuml:'ü'}
  return String(texto||'').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]+>/g,' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,(all,k)=>{
      if(k[0]==='#'){
        const n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1))
        return Number.isFinite(n)&&n>=32&&n<=0x10ffff?String.fromCodePoint(n):' '
      }
      return ents[k.toLowerCase()]||all
    }).replace(/\s+/g,' ').trim()
}
function fechaFuente(texto){
  const m=normalizar(texto).match(/\b(\d{1,2})\s+de\s+([a-z]+)\s+(?:de\s+)?(\d{4})\b/)
  const meses=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
  if(!m||!meses.includes(m[2]))return ''
  return m[3]+'-'+String(meses.indexOf(m[2])+1).padStart(2,'0')+'-'+m[1].padStart(2,'0')
}
function extraerHoroscopo(html,fecha){
  if(typeof html!=='string')return null
  for(const area of html.matchAll(/<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/gi)){
    for(const par of area[2].matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)){
      const t=limpiarHTML(par[1]),m=t.match(/^(.{4,80}?\d{4})\s*[-–—:]\s*(.+)$/s)
      if(!m||fechaFuente(m[1])!==fecha||m[2].length<100||
        /cookies|privacidad|suscrib|publicidad|derechos reservados|iniciar sesi[oó]n/i.test(m[2]))continue
      const palabras=m[2].split(/\s+/)
      return palabras.slice(0,23).join(' ')+(palabras.length>23?'…':'')
    }
  }
  return null
}
async function consultarWeb(signo,periodo,datos){
  if(!CONFIG.online||periodo!=='hoy')return null
  const clave=signo.clave+'|'+datos.clave
  if(mem.web.has(clave))return mem.web.get(clave)
  if(mem.fallos.has(clave)||Date.now()<mem.bloqueoWeb)return null
  if(mem.consultas.has(clave))return mem.consultas.get(clave)
  const prom=(async()=>{
    const url='https://www.horoscopo.com/horoscopos/general-diaria-'+signo.slug
    try{
      const r=await axios.get(url,{timeout:CONFIG.timeout,responseType:'text',maxRedirects:3,
        maxContentLength:2*1024*1024,headers:{'User-Agent':'Mozilla/5.0','Accept-Language':'es-UY,es;q=0.9'}})
      const final=r.request?.res?.responseUrl
      if(final){
        const u=new URL(final)
        if(!['www.horoscopo.com','horoscopo.com'].includes(u.hostname) ||
           !u.pathname.replace(/\/$/,'').endsWith('/general-diaria-'+signo.slug))throw Error('SOURCE_MISMATCH')
      }
      const extracto=extraerHoroscopo(r.data,datos.clave)
      if(extracto){const res={extracto,url};mem.web.set(clave,res);return res}
    }catch(e){
      if(e.response?.status===429)mem.bloqueoWeb=Date.now()+5*60000
      console.warn('[ASTRO V3] Fuente complementaria:',e.response?.status||e.code||e.message)
    }
    mem.fallos.set(clave,true);return null
  })()
  mem.consultas.set(clave,prom)
  try{return await prom}finally{mem.consultas.delete(clave)}
}
function fuentes(){
  if(mem.fuentes)return mem.fuentes
  let f='DejaVu Sans, sans-serif'
  try{
    const base=path.dirname(require.resolve('@fontsource/roboto/package.json'))
    for(const peso of [400,700]){
      for(const ext of ['woff2','woff']){
        const p=path.join(base,'files','roboto-latin-'+peso+'-normal.'+ext)
        if(fs.existsSync(p)&&GlobalFonts.registerFromPath(p,'Astro Roboto')){f='"Astro Roboto", DejaVu Sans, sans-serif';break}
      }
    }
  }catch{}
  mem.fuentes=f
  return f
}
const W=1000, white='#FFFFFF', sub='#D7E5F5'
function text(ctx,s,x,y,size=24,color=white,bold=false,align='left',width=0){
  ctx.save();s=String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ')
  const font=()=>ctx.font=(bold?'700 ':'400 ')+size+'px '+fuentes()
  font()
  while(width&&ctx.measureText(s).width>width&&size>14){size--;font()}
  if(width&&ctx.measureText(s).width>width){
    const list=[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(s)].map(x=>x.segment)
    while(list.length&&ctx.measureText(list.join('')+'…').width>width)list.pop()
    s=list.join('')+'…'
  }
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);ctx.restore()
}
function panel(ctx,x,y,w,h,color='#FFFFFF12'){
  ctx.beginPath();ctx.roundRect(x,y,w,h,26);ctx.fillStyle=color;ctx.fill()
  ctx.strokeStyle='#FFFFFF20';ctx.lineWidth=1.5;ctx.stroke()
}
function fondo(h,momento){
  const canvas=createCanvas(W,h),ctx=canvas.getContext('2d')
  const g=ctx.createLinearGradient(0,0,W,h);g.addColorStop(0,momento.fondo);g.addColorStop(1,momento.secundario)
  ctx.fillStyle=g;ctx.fillRect(0,0,W,h)
  return {canvas,ctx}
}
function line(ctx,x,y,x2,y2,c,w=2){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()}

// Símbolos zodiacales trazados como vectores: no dependen de NotoColorEmoji.
const SIMBOLOS={
 aries:'M50 90 L50 38 C50 0 8 6 12 42 C14 56 23 58 29 51 M50 38 C50 0 92 6 88 42 C86 56 77 58 71 51',
 tauro:'M20 12 Q20 42 50 42 Q80 42 80 12 M50 42 A25 25 0 1 0 50 92 A25 25 0 1 0 50 42',
 geminis:'M17 16 Q50 34 83 16 M17 84 Q50 66 83 84 M36 24 L36 76 M64 24 L64 76',
 cancer:'M14 43 Q46 5 82 25 M30 15 A13 13 0 1 0 30 41 A13 13 0 1 0 30 15 M86 57 Q54 95 18 75 M70 59 A13 13 0 1 0 70 85 A13 13 0 1 0 70 59',
 leo:'M25 53 A15 15 0 1 0 25 83 A15 15 0 1 0 25 53 M33 53 C13 6 70 2 71 26 C72 42 48 56 48 73 C48 91 72 94 84 73',
 virgo:'M12 18 Q22 15 22 35 L22 70 M22 32 C25 7 43 9 43 32 L43 69 M43 32 C48 7 64 10 64 32 L64 67 C62 89 83 92 90 72 M64 63 Q96 35 86 63 Q74 87 53 88',
 libra:'M10 85 H90 M10 65 H36 A20 20 0 1 1 64 65 H90',
 escorpio:'M10 20 Q22 14 22 36 L22 70 M22 32 C25 7 43 10 43 32 L43 70 M43 32 C46 8 65 10 65 32 L65 65 Q65 86 92 80 M78 70 L92 80 L80 93',
 sagitario:'M13 88 L86 15 M54 15 H86 V47 M27 48 L54 75',
 capricornio:'M10 25 C22 7 34 20 34 34 L34 64 M34 35 C45 6 63 12 65 37 L64 65 C64 91 93 84 94 63 C95 47 71 43 64 65 M64 65 Q55 90 35 89',
 acuario:'M8 36 L22 20 L37 36 L52 20 L67 36 L82 20 L94 33 M8 69 L22 53 L37 69 L52 53 L67 69 L82 53 L94 66',
 piscis:'M17 12 Q50 50 17 88 M83 12 Q50 50 83 88 M12 50 H88'
}
function dibujarSigno(ctx,s,x,y,size){
  ctx.save()
  ctx.beginPath();ctx.arc(x,y,size*.55,0,Math.PI*2);ctx.fillStyle=s.color+'18';ctx.fill()
  ctx.strokeStyle=s.color+'70';ctx.lineWidth=2;ctx.stroke()
  ctx.translate(x-size*.44,y-size*.44);ctx.scale(size*.88/100,size*.88/100)
  ctx.strokeStyle=s.color;ctx.lineWidth=5;ctx.lineCap='round';ctx.lineJoin='round'
  ctx.stroke(new Path2D(SIMBOLOS[s.clave]))
  ctx.restore()
}
function fondoAstro(h,color,seed){
  const {canvas,ctx}=fondo(h,{fondo:'#101329',secundario:'#251B3D'})
  const g=ctx.createRadialGradient(850,130,0,850,130,620);g.addColorStop(0,color+'35');g.addColorStop(1,color+'00')
  ctx.fillStyle=g;ctx.fillRect(0,0,W,h)
  for(let i=0;i<85;i++){
    const x=aleatorioEstable(seed+'x'+i,8,992),y=aleatorioEstable(seed+'y'+i,5,h-5)
    ctx.fillStyle=i%6===0?color+'75':'#FFFFFF33';ctx.beginPath()
    ctx.arc(x,y,i%6===0?2:1,0,Math.PI*2);ctx.fill()
  }
  return {canvas,ctx}
}
function wrap(ctx,s,w,size){
  ctx.save();ctx.font='400 '+size+'px '+fuentes()
  const palabras=String(s||'').split(/\s+/),lineas=[];let linea=''
  for(const p of palabras){
    if(linea&&ctx.measureText(linea+' '+p).width>w){lineas.push(linea);linea=p}
    else linea+=(linea?' ':'')+p
  }
  if(linea)lineas.push(linea)
  ctx.restore();return lineas
}
function parrafo(ctx,s,x,y,w,size=26,max=4,color=white){
  const lines=wrap(ctx,s,w,size),out=lines.slice(0,max)
  if(lines.length>max)out[max-1]+='…'
  out.forEach((v,i)=>text(ctx,v,x,y+i*size*1.32,size,color,false,'left',w))
}
function metrica(ctx,label,valor,x,y,w,c){
  text(ctx,label,x,y,23,sub,true)
  text(ctx,valor+'%',x+w,y,25,white,true,'right')
  ctx.beginPath();ctx.roundRect(x,y+25,w,12,6);ctx.fillStyle='#FFFFFF1A';ctx.fill()
  ctx.beginPath();ctx.roundRect(x,y+25,w*valor/100,12,6);ctx.fillStyle=c;ctx.fill()
}
function pie(ctx,h){text(ctx,'WHATSAPP-BOT',45,h-30,18,sub,true);text(ctx,'Contenido astrológico recreativo',955,h-30,18,sub,false,'right',570)}
function tarjetaHoroscopo(s,d){
  const H=1040,c=s.color,{canvas,ctx}=fondoAstro(H,c,s.clave+d.clave)
  text(ctx,'HORÓSCOPO '+d.titulo.toUpperCase(),44,43,21,c,true)
  dibujarSigno(ctx,s,856,132,130)
  text(ctx,s.nombre,44,113,65,white,true,'left',715)
  text(ctx,s.elemento+' · '+s.planeta,46,174,27,sub,false,'left',710)
  text(ctx,d.fecha,46,213,22,sub,false,'left',710)
  panel(ctx,44,256,912,180)
  text(ctx,'TU ENFOQUE',66,287,20,c,true)
  text(ctx,d.enfoque,66,330,33,white,true,'left',860)
  parrafo(ctx,d.general,66,377,860,25,2)
  panel(ctx,44,458,912,242)
  text(ctx,'INDICADORES RECREATIVOS',66,487,20,c,true)
  metrica(ctx,'Amor',d.niveles.amor,66,540,405,c)
  metrica(ctx,'Dinero',d.niveles.dinero,528,540,405,c)
  metrica(ctx,'Trabajo',d.niveles.trabajo,66,624,405,c)
  metrica(ctx,'Suerte',d.niveles.suerte,528,624,405,c)
  panel(ctx,44,722,447,107);panel(ctx,509,722,447,107)
  text(ctx,'NÚMERO DE LA SUERTE',66,750,18,sub,true)
  text(ctx,d.numero,66,791,38,c,true)
  text(ctx,'COLOR DE LA SUERTE',531,750,18,sub,true)
  text(ctx,d.color,531,791,37,c,true,'left',390)
  panel(ctx,44,850,912,127)
  text(ctx,'CONSEJO',66,877,19,c,true)
  parrafo(ctx,d.consejo,66,921,860,26,2)
  pie(ctx,H)
  return canvas.toBuffer('image/jpeg',89)
}
function tarjetaCompatibilidad(a,b,d){
  const H=990,{canvas,ctx}=fondoAstro(H,a.color,[a.clave,b.clave].sort().join('|'))
  text(ctx,'COMPATIBILIDAD ZODIACAL',44,43,24,sub,true)
  dibujarSigno(ctx,a,211,145,116);dibujarSigno(ctx,b,789,145,116)
  text(ctx,a.nombre,211,230,32,white,true,'center',330)
  text(ctx,b.nombre,789,230,32,white,true,'center',330)
  text(ctx,a.elemento,211,266,22,sub,false,'center');text(ctx,b.elemento,789,266,22,sub,false,'center')
  ctx.beginPath();ctx.arc(500,151,83,0,Math.PI*2);ctx.strokeStyle='#FFFFFF28';ctx.lineWidth=9;ctx.stroke()
  ctx.beginPath();ctx.arc(500,151,83,-Math.PI/2,-Math.PI/2+Math.PI*2*d.total/100);ctx.strokeStyle='#F2B7D7';ctx.lineWidth=9;ctx.lineCap='round';ctx.stroke()
  text(ctx,d.total+'%',500,148,49,white,true,'center')
  text(ctx,'Afinidad',500,190,19,sub,false,'center')
  panel(ctx,44,307,912,429)
  const campos=[['Amor','amor'],['Amistad','amistad'],['Confianza','confianza'],['Comunicación','comunicacion'],['Química','quimica']]
  campos.forEach(([label,k],i)=>metrica(ctx,label,d[k],70,350+i*77,860,'#F2B7D7'))
  panel(ctx,44,757,912,160)
  text(ctx,'INTERPRETACIÓN TRADICIONAL',66,788,20,'#F2B7D7',true)
  parrafo(ctx,d.descripcion,66,836,860,25,3)
  pie(ctx,H)
  return canvas.toBuffer('image/jpeg',89)
}
function tarjetaTodos(resultados,fecha){
  const H=1440,{canvas,ctx}=fondoAstro(H,'#D7B7F5',fecha)
  text(ctx,'LOS 12 SIGNOS',44,58,48,white,true)
  text(ctx,fechaBonita(fecha),44,116,25,sub,false,'left',912)
  resultados.forEach(({s,d},i)=>{
    const x=44+(i%2)*464,y=155+Math.floor(i/2)*201
    panel(ctx,x,y,448,184)
    dibujarSigno(ctx,s,x+61,y+53,55)
    text(ctx,s.nombre,x+108,y+42,29,white,true,'left',322)
    text(ctx,s.elemento,x+108,y+74,20,sub,false,'left',322)
    text(ctx,d.enfoque,x+20,y+116,22,white,true,'left',407)
    text(ctx,'N.º '+d.numero+' · '+d.color,x+20,y+151,21,s.color,true,'left',242)
    text(ctx,'Suerte '+d.niveles.suerte+'%',x+428,y+151,20,sub,true,'right',167)
  })
  pie(ctx,H);return canvas.toBuffer('image/jpeg',87)
}

function menu(p){
  return ['🌌 *ASTRO CELESTIAL*','',p+'horoscopo capricornio',p+'horoscopo mañana leo',p+'horoscopo semanal libra',
    p+'horoscopo mensual tauro',p+'horoscopo todos', '', '💞 *Afinidad y perfil*',
    p+'compatibilidad aries leo',p+'signo 31/12/1998',p+'zodiaco capricornio',p+'suerte piscis',
    '', '💾 *Mi signo*',p+'misigno capricornio',p+'misigno 31/12/1998',p+'mihoroscopo',p+'mihoroscopo mañana',p+'misigno borrar',
    '',CLAVES.map(k=>SIGNOS[k].emoji+' '+SIGNOS[k].nombre).join(' · '),'','_Contenido recreativo._'].join('\n')
}
function formatoHoroscopo(s,d,online){
  return [s.emoji+' *'+s.nombre.toUpperCase()+'* · '+d.titulo,
    '📅 '+d.fecha,'🌌 '+s.elemento+' · '+s.planeta,'',
    '✨ *'+d.enfoque+'*',d.general,'',
    '❤️ *Amor* · '+d.amor,'💰 *Dinero* · '+d.dinero,'💼 *Trabajo* · '+d.trabajo,'🌿 *Bienestar* · '+d.bienestar,'',
    '📊 Amor '+d.niveles.amor+'% · Dinero '+d.niveles.dinero+'% · Trabajo '+d.niveles.trabajo+'% · Suerte '+d.niveles.suerte+'%',
    '🍀 Número '+d.numero+' · '+d.color,'💌 '+d.consejo,
    ...(online?['','🌐 *Extracto complementario*','“'+online.extracto+'”','Fuente: '+online.url]:[]),
    '', '_Contenido recreativo; los porcentajes no son mediciones reales._'].join('\n')
}
function formatoPerfil(s){
  return [s.emoji+' *'+s.nombre.toUpperCase()+'*', '📅 '+s.fechas,'🌍 '+s.elemento+' · '+s.modalidad,'🪐 '+s.planeta,
    '', '✨ *Cualidades*',s.cualidades,'','🌙 *Desafíos*',s.debilidades,'',
    '💞 Afinidades tradicionales: '+s.compatibles.map(k=>SIGNOS[k].emoji+' '+SIGNOS[k].nombre).join(', '),'',
    '_Interpretación astrológica tradicional._'].join('\n')
}
function formatoCompat(a,b,d){
  return ['💞 *'+a.emoji+' '+a.nombre+' × '+b.emoji+' '+b.nombre+'*','',
    'Afinidad: *'+d.total+'%*','', '❤️ Amor: '+d.amor+'%','🤝 Amistad: '+d.amistad+'%','🔐 Confianza: '+d.confianza+'%',
    '💬 Comunicación: '+d.comunicacion+'%','🔥 Química: '+d.quimica+'%','',d.descripcion,'','_Resultado recreativo, no una medición real._'].join('\n')
}
async function reaccionar(conn,m,emoji){try{await conn.sendMessage(m.chat,{react:{text:emoji,key:m.key}})}catch{}}
async function enviar(conn,m,caption,key,crear){
  let image
  if(CONFIG.imagenes&&crear){
    image=mem.imagenes.get(key)
    if(!image){try{image=crear();if(image.length<16*1024*1024)mem.imagenes.set(key,image)}
      catch(e){console.warn('[ASTRO V3] Canvas:',e.message);image=null}}
  }
  return conn.sendMessage(m.chat,image?{image,mimetype:'image/jpeg',caption}:{text:caption},{quoted:m})
}
const handler=async(m,{conn,text='',args=[],command='astro',usedPrefix='.',isAdmin,isOwner,isROwner})=>{
  if(!m.chat?.endsWith('@g.us'))return
  const cmd=normalizar(command),entrada=String(text||args.join(' ')).trim(),p=usedPrefix||'.'
  const responder=msg=>conn.sendMessage(m.chat,{text:msg},{quoted:m})
  if(['astro','menuastro'].includes(cmd)||cmd==='horoscopo'&&!entrada)return responder(menu(p))
  let ident
  try{ident=await identidad(conn,m)}catch{return}
  const {principal,ids}=ident
  if(!principal)return
  const exento=Boolean(isOwner||isROwner||isAdmin||m.fromMe||m.key?.fromMe)
  if(entrada.length>150)return responder('⚠️ Ingresá un signo o una fecha válida.')
  if(cmd!=='misigno'&&!exento){
    const last=Math.max(0,...ids.map(x=>mem.cooldown.get(x)||0))
    const resto=CONFIG.cooldown-(Date.now()-last)
    if(resto>0){
      if(ids.some(x=>mem.avisos.has(m.chat+'|'+x)))return reaccionar(conn,m,'⏳')
      ids.forEach(x=>mem.avisos.set(m.chat+'|'+x,true))
      return responder('⏳ Esperá *'+Math.ceil(resto/1000)+' segundos*.')
    }
  }
  if(ids.some(x=>mem.enCurso.has(x)))return reaccionar(conn,m,'⏳')
  ids.forEach(x=>mem.enCurso.add(x))
  const recibido=Date.now()
  try{
    if(mem.workers>=CONFIG.maxConcurrent)void reaccionar(conn,m,'⏳')
    const ok=await encolar(async()=>{
      if(Date.now()-recibido>120000)throw Error('QUEUE_EXPIRED')
      const instante=new Date()
      let s=null,b=null,periodo='hoy',todos=false
      if(cmd==='misigno'){
        const estado=await leerBase(), guardado=obtenerGuardado(estado.datos,ident)
        if(!entrada){
          const signo=obtenerSigno(guardado?.signo)
          await responder(signo?signo.emoji+' Tu signo: *'+signo.nombre+'*.':'🔮 Guardá tu signo con '+p+'misigno capricornio.')
          return false
        }
        if(['borrar','eliminar'].includes(normalizar(entrada))){
          await mutarBase((u,pares)=>ids.forEach(x=>{delete u[x];if(pares[pares[x]]===x)delete pares[pares[x]];delete pares[x]}))
          await responder('🗑️ Tu signo guardado fue eliminado.');return false
        }
        s=obtenerSigno(entrada)||signoPorFecha(entrada,instante)
        if(!s){await responder('⚠️ Ingresá un signo o una fecha válida (día/mes/año).');return false}
        await mutarBase((u,pares)=>{
          const pn=ids.find(x=>x.endsWith('@s.whatsapp.net')),lid=ids.find(x=>x.endsWith('@lid'))
          if(pn&&lid){for(const x of [pn,lid]){const prev=pares[x];if(prev&&pares[prev]===x)delete pares[prev];delete pares[x]}
            pares[pn]=lid;pares[lid]=pn}
          const registro={signo:s.clave,actualizado:new Date().toISOString()}
          ids.forEach(x=>{u[x]=registro})
        })
        await responder(s.emoji+' *'+s.nombre+'*\n✅ Signo guardado. Consultalo con '+p+'mihoroscopo.');return false
      }
      if(cmd==='signo')s=signoPorFecha(entrada,instante)
      else if(['compatibilidad','compatibles'].includes(cmd)){
        const partes=normalizar(entrada).split(/[\s+|,]+/).filter(Boolean)
        if(partes.length===2){s=obtenerSigno(partes[0]);b=obtenerSigno(partes[1])}
        if(!s||!b){await responder('💘 Ejemplo: '+p+'compatibilidad aries capricornio');return false}
      }else if(cmd==='mihoroscopo'){
        const {datos}=await leerBase();s=obtenerSigno(obtenerGuardado(datos,ident)?.signo)
        if(!s){await responder('🔮 Primero guardá tu signo con '+p+'misigno.');return false}
        if(entrada){periodo=obtenerPeriodo(entrada);if(!periodo){await responder('⚠️ Usá hoy, mañana, semanal o mensual.');return false}}
      }else if(cmd==='horoscopo'){
        const partes=normalizar(entrada).split(/\s+/)
        if(partes.length===1&&partes[0]==='todos')todos=true
        else if(partes.length===1)s=obtenerSigno(partes[0])
        else if(partes.length===2){
          const a=obtenerPeriodo(partes[0]), b=obtenerPeriodo(partes[1])
          if(a){periodo=a;s=obtenerSigno(partes[1])}else if(b){periodo=b;s=obtenerSigno(partes[0])}
        }
      }else s=obtenerSigno(entrada)
      if(!s&&!todos){await responder(cmd==='signo'?'📅 Ejemplo: '+p+'signo 31/12/1998':'🔮 Signo no reconocido. Mirá '+p+'astro.');return false}
      await reaccionar(conn,m,s?s.emoji:'🔮')
      if(cmd==='signo'||cmd==='zodiaco')await responder(formatoPerfil(s))
      else if(b){
        const d=compatibilidad(s,b)
        await enviar(conn,m,formatoCompat(s,b,d),'compat|'+s.clave+'|'+b.clave,()=>tarjetaCompatibilidad(s,b,d))
      }else if(cmd==='suerte'){
        const d=generarPrediccion(s,'hoy',instante)
        await responder([s.emoji+' *'+s.nombre+' · SUERTE*','📅 '+d.fecha,'','🍀 *'+d.niveles.suerte+'%*',
          '🔢 Número: '+d.numero+' · 🎨 '+d.color,'💌 '+d.consejo,'','_Resultado recreativo._'].join('\n'))
      }else if(todos){
        const fecha=fechaUY(instante),resultados=CLAVES.map(k=>{const s=obtenerSigno(k);return {s,d:generarPrediccion(s,'hoy',instante)}})
        const caption='🌌 *LOS 12 SIGNOS*\n📅 '+fechaBonita(fecha)+'\n\n'+resultados.map(({s,d})=>
          s.emoji+' *'+s.nombre+'* · '+d.niveles.suerte+'%\n'+d.general).join('\n\n')+'\n\n_Contenido recreativo local._'
        await enviar(conn,m,caption,'todos|'+fecha,()=>tarjetaTodos(resultados,fecha))
      }else{
        const d=generarPrediccion(s,periodo,instante),online=await consultarWeb(s,periodo,d)
        await enviar(conn,m,formatoHoroscopo(s,d,online),'horoscopo|'+s.clave+'|'+periodo+'|'+d.clave,()=>tarjetaHoroscopo(s,d))
      }
      await reaccionar(conn,m,'🌠');return true
    })
    if(ok&&!exento)ids.forEach(x=>mem.cooldown.set(x,Date.now()))
  }catch(e){
    console.error('[ASTRO V3]',e.response?.status||e.code||e.message)
    await reaccionar(conn,m,'❌')
    const errores={QUEUE_FULL:'⏳ Hay varias consultas en espera. Probá en unos segundos.',
      QUEUE_EXPIRED:'⏳ La consulta demoró demasiado. Intentá otra vez.',
      DB_READ_ONLY:'⚠️ La base de signos no está disponible para escribir. Los datos existentes no se modificaron.'}
    await responder(errores[e.message]||'⚠️ No pude completar la consulta zodiacal. Intentá nuevamente.').catch(()=>{})
  }finally{ids.forEach(x=>mem.enCurso.delete(x))}
}
handler.help=['astro','horoscopo <signo>','horoscopo mañana <signo>','horoscopo semanal <signo>','horoscopo mensual <signo>','horoscopo todos','signo <fecha>','zodiaco <signo>','compatibilidad <signo> <signo>','suerte <signo>','misigno <signo>','mihoroscopo']
handler.tags=['entretenimiento']
handler.command=/^(astro|menuastro|horoscopo|horóscopo|signo|zodiaco|compatibilidad|compatibles|suerte|misigno|mihoroscopo)$/i
handler.group=true
export default handler
