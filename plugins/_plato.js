/**
 * OPCIONES WORLD V4.0 — EMOJI QUEST
 * Node.js 24 · Baileys ESM · lru-cache
 * Compatible con global.db.data.optionWorld.
 * 144 desafíos · 6 categorías · 3 niveles.
 */
import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

const CONFIG = Object.freeze({
    aviso:15000, error:3500, avisoPartida:5000, esperaPista:8000,
    esperaEnvio:15000, maxHistoriales:1000, maxRanking:10, metaTTL:20000,
    maxPartidas:300
})
const NIVELES = {
    facil:{nombre:'🟢 Fácil',tiempo:30000,puntos:10},
    normal:{nombre:'🟡 Normal',tiempo:25000,puntos:20},
    dificil:{nombre:'🔴 Difícil',tiempo:20000,puntos:30}
}
const CATEGORIAS = {
    comidas:'🍔 Comidas',animales:'🐾 Animales',objetos:'🔧 Objetos',
    personajes:'🎭 Personajes',peliculas:'🎬 Películas y series',frases:'💬 Frases y refranes'
}
const BANCO = {

    // 🍔 COMIDAS

    comidas: [
        ['Chocolate', '🍫'],
        ['Plátano', '🍌', ['banana']],
        ['Helado', '🍨'],
        ['Hamburguesa', '🍔'],

        ['Pizza Napolitana', '🍕🍅🧀', ['pizza']],
        ['Sushi Mixto', '🍣🍱', ['sushi']],
        ['Tacos Picantes', '🌮🌶️', ['tacos']],
        ['Papas fritas', '🍟'],

        ['Chivito', '🥩🥪🥚🇺🇾'],
        ['Ensalada de frutas', '🍎🍇🍌🥣'],
        ['Arroz con leche', '🍚🥛'],
        ['Torta de cumpleaños', '🎂🎉']
    ],

    // 🐾 ANIMALES

    animales: [
        ['Elefante', '🐘'],
        ['Perro', '🐶'],
        ['Panda', '🐼'],
        ['Gato', '🐱'],

        ['León', '🦁'],
        ['Tigre', '🐯'],
        ['Delfín', '🐬'],
        ['Pingüino', '🐧'],

        ['Camello', '🏜️💧🐫'],
        ['Murciélago', '🌙🪽🕳️'],
        ['Oso polar', '❄️🐻🤍'],
        ['Pulpo', '🌊8️⃣🦵']
    ],

    // 🎸 OBJETOS

    objetos: [
        ['Guitarra', '🎸'],
        ['Reloj', '⏰'],
        ['Avión', '✈️'],
        ['Laptop', '💻', ['computadora portatil', 'notebook']],

        ['Coche de carreras', '🏎️🏁', ['auto de carreras']],
        ['Paraguas', '☔'],
        ['Telescopio', '🔭'],
        ['Brújula', '🧭'],

        ['Extintor', '🔥🚫💨'],
        ['Máquina de coser', '🧵🪡👕'],
        ['Cámara fotográfica', '📸🖼️', ['camara']],
        ['Microscopio', '🔍🦠🧪']
    ],

    // 🎭 PERSONAJES

    personajes: [
        ['Mickey Mouse', '🐭🧤'],
        ['Homero Simpson', '🍩👨‍🦲💛', ['homero']],
        ['Naruto', '🍥🥷🦊'],
        ['Iron Man', '🤖🔴🟡'],

        ['Harry Potter', '⚡🪄👓'],
        ['Batman', '🦇🌃'],
        ['Spider-Man', '🕷️🕸️', ['spiderman', 'hombre araña']],
        ['Superman', '🦸‍♂️☀️'],

        ['Sherlock Holmes', '🔎🕵️🎻'],
        ['Pinocho', '🤥🪵'],
        ['Cenicienta', '👠🎃🕛'],
        ['Aladino', '🪔🧞🕌']
    ],

    // 🎬 PELÍCULAS Y SERIES

    peliculas: [
        ['Star Wars', '🌌⚔️🚀'],
        ['El Señor de los Anillos', '💍🧙‍♂️🏔️'],
        ['La Casa de Papel', '🎭💶🏦'],
        ['Avengers', '🛡️⚡🔨', ['vengadores']],

        ['Matrix', '🟩💊🕶️'],
        ['Titanic', '🚢🧊💔'],
        ['Jurassic Park', '🦖🦕🏝️'],
        ['Buscando a Nemo', '🐠🌊🔎'],

        ['Volver al futuro', '🚗⚡🕰️'],
        ['El Rey León', '🦁👑🌅'],
        ['El planeta de los simios', '🌍🦍'],
        ['Una noche en el museo', '🌙🏛️🦴']
    ],

    // 💬 FRASES Y REFRANES

    frases: [
        ['Carpe Diem', '⌛☀️', ['aprovecha el dia']],
        ['Hakuna Matata', '🦁🐗🦦🎵'],
        ['No Pain No Gain', '💪🏋️💦'],
        ['Hasta la vista', '🤖👋🕶️'],

        ['Más vale tarde que nunca', '⏰🐢✅'],
        ['Al mal tiempo, buena cara', '🌧️😊'],
        ['El tiempo es oro', '⏳🪙'],
        ['Ojos que no ven, corazón que no siente', '🙈❤️'],

        ['No todo lo que brilla es oro', '✨🚫🪙'],
        ['A caballo regalado no se le miran los dientes', '🐴🎁🦷'],
        ['Más vale pájaro en mano que cien volando', '🐦🤲💯'],
        ['Camarón que se duerme se lo lleva la corriente', '🦐💤🌊']
    ]
}

const EXTRA = {
  "comidas": [
    [
      [
        "Manzana",
        "🍎"
      ],
      [
        "Sandía",
        "🍉"
      ],
      [
        "Queso",
        "🧀"
      ],
      [
        "Galletitas",
        "🍪",
        [
          "galletas"
        ]
      ]
    ],
    [
      [
        "Empanada",
        "🥟"
      ],
      [
        "Pancho",
        "🌭",
        [
          "hot dog",
          "perrito caliente"
        ]
      ],
      [
        "Donas",
        "🍩",
        [
          "donut",
          "dona"
        ]
      ],
      [
        "Palomitas de maíz",
        "🍿",
        [
          "pochoclos",
          "pop"
        ]
      ]
    ],
    [
      [
        "Milanesa con papas",
        "🥩🍞🍟"
      ],
      [
        "Dulce de leche",
        "🥛🍯🇺🇾"
      ],
      [
        "Tostada con mermelada",
        "🍞🍓"
      ],
      [
        "Mate con bizcochos",
        "🧉🥐"
      ]
    ]
  ],
  "animales": [
    [
      [
        "Conejo",
        "🐰"
      ],
      [
        "Zorro",
        "🦊"
      ],
      [
        "Foca",
        "🦭"
      ],
      [
        "Koala",
        "🐨"
      ]
    ],
    [
      [
        "Jirafa",
        "🦒"
      ],
      [
        "Pavo real",
        "🦚"
      ],
      [
        "Flamenco",
        "🦩"
      ],
      [
        "Canguro",
        "🦘"
      ]
    ],
    [
      [
        "Carpincho",
        "🌿💧🐹",
        [
          "capibara"
        ]
      ],
      [
        "Búho nocturno",
        "🌙🦉",
        [
          "buho"
        ]
      ],
      [
        "Tortuga marina",
        "🐢🌊"
      ],
      [
        "Abeja reina",
        "🐝👑"
      ]
    ]
  ],
  "objetos": [
    [
      [
        "Llave",
        "🔑"
      ],
      [
        "Linterna",
        "🔦"
      ],
      [
        "Mochila",
        "🎒"
      ],
      [
        "Martillo",
        "🔨"
      ]
    ],
    [
      [
        "Auriculares",
        "🎧",
        [
          "audifonos"
        ]
      ],
      [
        "Candado",
        "🔒"
      ],
      [
        "Calculadora",
        "🧮🔢"
      ],
      [
        "Serrucho",
        "🪚"
      ]
    ],
    [
      [
        "Máquina de escribir",
        "⌨️📄🕰️"
      ],
      [
        "Botiquín",
        "🩹💊🧰"
      ],
      [
        "Detector de metales",
        "🧲🔍🪙"
      ],
      [
        "Despertador",
        "🛏️⏰🌅"
      ]
    ]
  ],
  "personajes": [
    [
      [
        "Sonic",
        "🦔💨💙"
      ],
      [
        "Mario",
        "🍄👨🏻‍🔧🔴"
      ],
      [
        "Pikachu",
        "⚡🐭💛"
      ],
      [
        "Hulk",
        "💚💪"
      ]
    ],
    [
      [
        "Dora la exploradora",
        "🎒🗺️🐒",
        [
          "dora"
        ]
      ],
      [
        "Elsa",
        "❄️👸🏻"
      ],
      [
        "Rapunzel",
        "🏰💇‍♀️"
      ],
      [
        "Shrek",
        "🟢👹🏰"
      ]
    ],
    [
      [
        "Willy Wonka",
        "🍫🎩🏭"
      ],
      [
        "Robin Hood",
        "🏹🌳💰"
      ],
      [
        "Alicia",
        "🐇🕰️🎩",
        [
          "alicia en el pais de las maravillas"
        ]
      ],
      [
        "Capitán Garfio",
        "🏴‍☠️🪝"
      ]
    ]
  ],
  "peliculas": [
    [
      [
        "Frozen",
        "❄️☃️👸"
      ],
      [
        "Cars",
        "🏎️🚗🏁"
      ],
      [
        "Toy Story",
        "🤠🚀🧸"
      ],
      [
        "Moana",
        "🌊⛵🌺",
        [
          "vaiana"
        ]
      ]
    ],
    [
      [
        "Ratatouille",
        "🐀👨‍🍳🍲"
      ],
      [
        "Coco",
        "🎸💀🌼"
      ],
      [
        "Los Increíbles",
        "🦸‍♀️🦸‍♂️👨‍👩‍👧‍👦"
      ],
      [
        "Kung Fu Panda",
        "🐼🥋"
      ]
    ],
    [
      [
        "El origen",
        "💤🌀🏙️",
        [
          "inception"
        ]
      ],
      [
        "Interestelar",
        "🚀🪐⏳",
        [
          "interstellar"
        ]
      ],
      [
        "E.T.",
        "👽🚲🌕",
        [
          "et",
          "el extraterrestre"
        ]
      ],
      [
        "La vida es bella",
        "❤️🎞️🎭"
      ]
    ]
  ],
  "frases": [
    [
      [
        "A dormir",
        "🛏️😴"
      ],
      [
        "Buena suerte",
        "🍀🤞"
      ],
      [
        "Feliz cumpleaños",
        "🎉🎂"
      ],
      [
        "Buen viaje",
        "🧳✈️"
      ]
    ],
    [
      [
        "En boca cerrada no entran moscas",
        "🤐🪰"
      ],
      [
        "Perro que ladra no muerde",
        "🐕🗣️🚫🦷"
      ],
      [
        "De tal palo, tal astilla",
        "🪵🪓"
      ],
      [
        "La unión hace la fuerza",
        "🤝💪"
      ]
    ],
    [
      [
        "El que mucho abarca, poco aprieta",
        "🤲📦🤏"
      ],
      [
        "Como Pedro por su casa",
        "🚶🏠😎"
      ],
      [
        "No hay mal que por bien no venga",
        "🌧️➡️🌈"
      ],
      [
        "Cría cuervos y te sacarán los ojos",
        "🐦‍⬛🪺👀"
      ]
    ]
  ]
}

// Conservar IDs y dificultad de las 72 preguntas originales.
const PREGUNTAS = Object.entries(BANCO).flatMap(([categoria, lista]) => {
    const niveles=Object.keys(NIVELES)
    return [
        ...lista.map(([name,hint,nombres],i)=>({id:categoria+':'+i,categoria,name,hint,nombres:nombres||[],nivel:niveles[Math.floor(i/4)]})),
        ...EXTRA[categoria].flatMap((items,n)=>items.map(([name,hint,nombres],i)=>({
            id:categoria+':extra:'+n+':'+i,categoria,name,hint,nombres:nombres||[],nivel:niveles[n]
        })))
    ]
})
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k)
const cache=(max,ttl)=>new LRUCache({max,ttl})
const KEY=Symbol.for('whatsapp-bot.opciones.v4')
if(!globalThis[KEY])globalThis[KEY]={
    partidas:new Map(), recientes:cache(CONFIG.maxHistoriales,7*86400000),
    avisos:cache(5000,CONFIG.aviso), mensajes:cache(20000,120000),
    metadata:new WeakMap(), vigilancia:null
}
const mem=globalThis[KEY], partidas=mem.partidas
function esGrupo(m){return Boolean(m?.isGroup&&String(m.chat).endsWith('@g.us'))}
function juegosActivos(chat){const c=global.db?.data?.chats?.[chat];return Boolean(c?.games&&c.juegos!==false)}
function normalizar(v){return String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9\s]/g,' ').replace(/\s+/g,' ').trim()}
function jid(v,domain){
    let s=String(v||'').trim().replace(/:\d+@/,'@').replace(/@c\.us$/,'@s.whatsapp.net')
    if(domain&&/^\+?\d+$/.test(s))s=s.replace(/^\+/,'')+'@'+domain
    return /^\d+@(s\.whatsapp\.net|lid)$/.test(s)?s:''
}
const storedJid=v=>jid(v,'s.whatsapp.net')
const ids=(...v)=>[...new Set(v.flat(Infinity).map(x=>jid(x)).filter(Boolean))]
const compatible=r=>r.length>0&&r.length<=2&&r.filter(x=>x.endsWith('@lid')).length<=1&&r.filter(x=>x.endsWith('@s.whatsapp.net')).length<=1
function aliases(p){return typeof p==='string'?ids(p):ids(p?.id,p?.jid,jid(p?.lid,'lid'),jid(p?.phoneNumber,'s.whatsapp.net'),jid(p?.pn,'s.whatsapp.net'),p?.participant,p?.participantAlt)}
function mezclar(a){const out=[...a];for(let i=out.length-1;i>0;i--){const j=randomInt(i+1);[out[i],out[j]]=[out[j],out[i]]}return out}
function limite(fn,ms){
    let timer
    return Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('TIMEOUT')),ms)})]).finally(()=>clearTimeout(timer))
}
function grupoCache(conn){
    let s=mem.metadata.get(conn)
    if(!s){s={datos:cache(250,CONFIG.metaTTL),pendientes:new Map()};mem.metadata.set(conn,s)}
    return s
}
function metaDisponible(conn,chat,e){
    if(Array.isArray(e.groupMetadata?.participants)&&e.groupMetadata.participants.length)return e.groupMetadata
    if(Array.isArray(e.participants)&&e.participants.length)return {participants:e.participants}
    return grupoCache(conn).datos.get(chat)||{}
}
async function metadata(conn,chat,e){
    const local=metaDisponible(conn,chat,e)
    if(Array.isArray(local.participants))return local
    const s=grupoCache(conn)
    if(s.pendientes.has(chat))return s.pendientes.get(chat)
    if(typeof conn.groupMetadata!=='function')return {}
    const p=limite(()=>conn.groupMetadata(chat),3500).then(m=>{if(Array.isArray(m?.participants))s.datos.set(chat,m);return m||{}}).catch(()=>({}))
    s.pendientes.set(chat,p)
    try{return await p}finally{s.pendientes.delete(chat)}
}
function contexto(m){
    if(m.msg?.contextInfo||m.contextInfo)return m.msg?.contextInfo||m.contextInfo
    let raw=m.message||{}
    for(let i=0;i<6;i++){
        const child=raw.ephemeralMessage?.message||raw.viewOnceMessage?.message||raw.viewOnceMessageV2?.message||raw.viewOnceMessageV2Extension?.message||raw.documentWithCaptionMessage?.message
        if(!child)break
        raw=child
    }
    return Object.values(raw).find(v=>v&&typeof v==='object'&&v.contextInfo)?.contextInfo||{}
}
function autor(m){
    const k=m.key||{},principal=jid(k.participant||m.sender)
    if(!principal)return []
    const refs=ids(principal,m.sender,m.senderAlt,k.participantAlt,jid(m.senderPn,'s.whatsapp.net'),jid(m.senderLid,'lid'),jid(k.participantPn,'s.whatsapp.net'),jid(k.participantLid,'lid'))
    return compatible(refs)?refs:[principal]
}
function objetivo(m){
    const c=contexto(m),mention=ids(m.mentionedJid||[],c.mentionedJid||[])[0]
    if(mention)return [mention]
    const q=m.quoted||{},k=q.key||{},chat=q.chat||k.remoteJid||c.remoteJid
    if(!chat||chat===m.chat){
        const refs=ids(q.sender,q.participant,k.participant,k.participantAlt,q.senderAlt,jid(q.senderPn,'s.whatsapp.net'),jid(q.senderLid,'lid'),c.stanzaId&&c.quotedMessage&&c.participant)
        if(refs.length)return compatible(refs)?refs:[refs[0]]
    }
    return autor(m)
}
function resolver(refs,meta){
    if(!compatible(refs))return {ids:refs.slice(0,1),who:refs[0]||''}
    const miembros=Array.isArray(meta?.participants)?meta.participants:[]
    const matches=miembros.filter(p=>aliases(p).some(x=>refs.includes(x)))
    let all=refs,member=null
    if(matches.length===1){
        const combined=ids(refs,aliases(matches[0]))
        if(compatible(combined)){all=combined;member=matches[0]}
    }
    const suf=meta?.addressingMode==='lid'?'@lid':meta?.addressingMode==='pn'?'@s.whatsapp.net':''
    const who=(suf&&aliases(member).find(x=>x.endsWith(suf)))||jid(typeof member==='string'?member:member?.id)||refs[0]
    return {ids:all,who}
}
function registro(chat){
    const db=global.db?.data
    if(!db)throw new Error('DB no disponible')
    if(!db.optionWorld||typeof db.optionWorld!=='object'||Array.isArray(db.optionWorld))db.optionWorld={}
    if(!db.optionWorld[chat]||typeof db.optionWorld[chat]!=='object'||Array.isArray(db.optionWorld[chat]))db.optionWorld[chat]={partidas:0,acertadas:0,usuarios:{}}
    const r=db.optionWorld[chat]
    if(!r.usuarios||typeof r.usuarios!=='object'||Array.isArray(r.usuarios))r.usuarios={}
    return r
}
const numero=v=>Number.isFinite(Number(v))?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.trunc(Number(v)))):0
const suma=(a,b)=>Math.min(Number.MAX_SAFE_INTEGER,numero(a)+numero(b))
const vacio=()=>({puntos:0,victorias:0,errores:0,racha:0,mejorRacha:0})
function limpiarStats(obj){
    const v=obj&&typeof obj==='object'?obj:{}
    for(const campo of Object.keys(vacio()))v[campo]=numero(v[campo])
    v.mejorRacha=Math.max(v.mejorRacha,v.racha)
    return v
}
function estadistica(r,refs,crear=false){
    if(!refs.length)return null
    const existentes=Object.keys(r.usuarios).filter(k=>refs.includes(storedJid(k)))
    const canonical=refs.find(x=>x.endsWith('@s.whatsapp.net'))||refs[0]
    if(!existentes.length&&!crear)return {key:canonical,u:vacio()}
    // Unir solo identidades respaldadas por el mensaje o la metadata.
    const principal=existentes.find(k=>storedJid(k)===canonical)||existentes[0]
    let u=limpiarStats(principal?r.usuarios[principal]:vacio())
    const vistos=new Set([r.usuarios[principal],u])
    for(const k of existentes){
        const other=r.usuarios[k]
        if(vistos.has(other))continue
        vistos.add(other)
        const v=limpiarStats(other)
        for(const f of ['puntos','victorias','errores'])u[f]=suma(u[f],v[f])
        u.racha=Math.max(u.racha,v.racha)
        u.mejorRacha=Math.max(u.mejorRacha,v.mejorRacha,u.racha)
    }
    for(const k of existentes)if(k!==canonical)delete r.usuarios[k]
    r.usuarios[canonical]=u
    return {key:canonical,u}
}
function reconciliar(r,meta){
    const members=Array.isArray(meta?.participants)?meta.participants:[]
    const counts=new Map()
    for(const p of members)for(const a of aliases(p))counts.set(a,(counts.get(a)||0)+1)
    for(const p of members){
        const refs=aliases(p)
        if(compatible(refs)&&refs.every(x=>counts.get(x)===1))estadistica(r,refs,false)
    }
}
function rango(p){
    if(p>=3000)return '👑 Leyenda Emoji'
    if(p>=1500)return '💎 Maestro'
    if(p>=750)return '🔥 Experto'
    if(p>=300)return '⭐ Avanzado'
    if(p>=100)return '🎯 Explorador'
    return '🌱 Principiante'
}
function pregunta(chat,categoria,nivel){
    const pool=PREGUNTAS.filter(q=>(!categoria||q.categoria===categoria)&&(!nivel||q.nivel===nivel))
    let h=mem.recientes.get(chat)||{usadas:new Set(),ultima:null}
    let libres=pool.filter(q=>!h.usadas.has(q.id))
    if(!libres.length){for(const q of pool)h.usadas.delete(q.id);libres=pool.filter(q=>q.id!==h.ultima);if(!libres.length)libres=pool}
    const q=libres[randomInt(libres.length)]
    h.usadas.add(q.id);h.ultima=q.id;mem.recientes.set(chat,h)
    return q
}
const formas=q=>[q.name,...q.nombres].map(normalizar).filter(Boolean)
function alternativas(q){
    const used=new Set(formas(q)),result=[q]
    const pool=mezclar(PREGUNTAS.filter(v=>v.categoria===q.categoria&&v.id!==q.id&&v.hint!==q.hint))
    for(const v of pool){
        const words=formas(v)
        if(words.some(w=>used.has(w)))continue
        result.push(v);for(const w of words)used.add(w)
        if(result.length===4)break
    }
    return mezclar(result)
}
function cerrar(chat,g){
    if(!g||partidas.get(chat)!==g)return false
    clearTimeout(g.timeout);clearTimeout(g.pendiente);partidas.delete(chat)
    if(!partidas.size&&mem.vigilancia){clearInterval(mem.vigilancia);mem.vigilancia=null}
    return true
}
function vigilar(){
    if(mem.vigilancia)return
    mem.vigilancia=setInterval(()=>{
        for(const [chat,g] of partidas)if(!juegosActivos(chat))cerrar(chat,g)
    },500)
    mem.vigilancia.unref?.()
}
async function enviar(conn,chat,text,mentions=[],quoted=null){
    const content={text}
    if(mentions.length)content.mentions=[...new Set(mentions)]
    return limite(()=>conn.sendMessage(chat,content,quoted?{quoted}:undefined),CONFIG.esperaEnvio)
}
async function responder(conn,m,text,mentions=[]){if(juegosActivos(m.chat))return enviar(conn,m.chat,text,mentions,m)}
async function aviso(m,conn,p){
    if(mem.avisos.has(m.chat))return
    mem.avisos.set(m.chat,true)
    try{await enviar(conn,m.chat,'🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *'+p+'juegos* para activarlos.',[],m)}catch{}
}
async function expirar(chat,g,conn){
    if(!cerrar(chat,g)||!juegosActivos(chat))return
    try{await enviar(conn,chat,'⏰ *Tiempo agotado*\n\nLa respuesta era *'+g.q.name+'* '+g.q.hint,[],g.message)}catch{}
}
function menu(p){
    return ['🎲 *EMOJI QUEST*','144 desafíos · 6 categorías','','*Jugar*',p+'opcion — Al azar',p+'opcion comidas dificil','','*Categorías*',
        'comidas · animales · objetos','personajes · peliculas · frases','','*Dificultades*','🟢 Fácil · 30s · 10 pts','🟡 Normal · 25s · 20 pts','🔴 Difícil · 20s · 30 pts','',
        '*Durante el juego*',p+'opcion pista · estado',''+p+'opcion cancelar (admin/owner)','', '*Tu progreso*',p+'opcion ranking',p+'opcion perfil [@usuario]','',
        '⚡ +5 pts en 5s · 🔥 Bonus de racha desde 3','💡 La pista elimina dos opciones y divide los puntos base.'].join('\n')
}
function textoPregunta(g){
    const n=NIVELES[g.q.nivel],opts=g.options.map((v,i)=>String.fromCharCode(65+i)+' · '+v.name).join('\n')
    return '🎲 *EMOJI QUEST*\n'+CATEGORIAS[g.q.categoria]+'  ·  '+n.nombre+'\n\n'+g.q.hint+'\n\n'+opts+
        '\n\n⏳ '+n.tiempo/1000+'s  ·  ⭐ '+n.puntos+' pts\n\n_Respondé citando con A–D, 1–4 o el nombre._'
}
function reloj(g){return Math.max(0,Math.ceil((g.expira-Date.now())/1000))}
function cita(m){
    const q=m.quoted||{},c=contexto(m),chat=q.chat||q.key?.remoteJid||c.remoteJid
    if(chat&&chat!==m.chat)return ''
    return q.key?.id||q.id||q.stanzaId||c.stanzaId||''
}
function indice(g,raw){
    const respuesta=normalizar(raw)
    if(/^[1-4]$/.test(respuesta))return Number(respuesta)-1
    if(/^[a-d]$/.test(respuesta))return 'abcd'.indexOf(respuesta)
    return g.options.findIndex(v=>formas(v).includes(respuesta))
}
const handler=async(m,e={})=>{
    const conn=e.conn
    if(!conn||!esGrupo(m))return
    const chat=m.chat,p=e.usedPrefix||'.'
    if(!juegosActivos(chat)){cerrar(chat,partidas.get(chat));return aviso(m,conn,p)}
    const tokens=normalizar(typeof e.text==='string'?e.text:(e.args||[]).join(' ')).split(' ').filter(Boolean),accion=tokens[0]||''
    let g=partidas.get(chat)
    try{
        if(['menuopcion','menuopciones'].includes(String(e.command).toLowerCase())||['menu','ayuda','categorias','help'].includes(accion))return responder(conn,m,menu(p))
        if(['ranking','top','tabla','perfil','stats','puntos'].includes(accion)){
            const meta=await metadata(conn,chat,e)
            if(!juegosActivos(chat))return
            const r=registro(chat)
            if(['ranking','top','tabla'].includes(accion)){
                reconciliar(r,meta)
                const lista=Object.entries(r.usuarios).filter(([k,u])=>storedJid(k)&&numero(u?.puntos)>0).sort((a,b)=>numero(b[1].puntos)-numero(a[1].puntos)||numero(b[1].victorias)-numero(a[1].victorias)||a[0].localeCompare(b[0])).slice(0,CONFIG.maxRanking)
                const tags=lista.map(([k])=>resolver([storedJid(k)],meta).who)
                const lines=lista.map(([k,u],i)=>(['🥇','🥈','🥉'][i]||String(i+1)+'.')+' @'+tags[i].split('@')[0]+'\n    '+numero(u.puntos)+' pts · '+numero(u.victorias)+' aciertos').join('\n')
                return responder(conn,m,'🏆 *RANKING EMOJI QUEST*\n\n'+(lines||'Todavía no hay ganadores.')+'\n\n_Clasificación del grupo._',tags)
            }
            const rtarget=resolver(objetivo(m),meta)
            if(!rtarget.who)return
            const {u}=estadistica(r,rtarget.ids,false)
            const total=suma(u.victorias,u.errores),precision=total?Math.round(u.victorias/total*100):0
            return responder(conn,m,'👤 *PERFIL EMOJI QUEST*\n@'+rtarget.who.split('@')[0]+' · '+rango(u.puntos)+'\n\n⭐ '+u.puntos+' puntos\n🏆 '+u.victorias+' aciertos · ❌ '+u.errores+' errores\n🎯 '+precision+'% de aciertos\n🔥 Racha: '+u.racha+' · Récord: '+u.mejorRacha,[rtarget.who])
        }
        if(g?.messageId&&Date.now()>=g.expira){await expirar(chat,g,conn);g=partidas.get(chat)}
        if(!juegosActivos(chat))return
        if(['cancelar','stop','terminar'].includes(accion)){
            if(!(e.isAdmin||e.isOwner||e.isROwner||m.fromMe||m.key?.fromMe))return responder(conn,m,'🚫 Solo admins y owners pueden cancelar.')
            return responder(conn,m,cerrar(chat,g)?'🛑 Partida cancelada.':'🎲 No hay partida activa.')
        }
        if(['estado','partida'].includes(accion)){
            return responder(conn,m,!g?'🎲 No hay partida activa.':!g.messageId?'⏳ Preparando pregunta…':'🎲 *PARTIDA ACTIVA*\n'+CATEGORIAS[g.q.categoria]+' · '+NIVELES[g.q.nivel].nombre+'\n⏳ '+reloj(g)+'s · 💡 '+(g.pista?'Pista usada':g.pistaPending?'Enviando pista':'Pista disponible después de 8s'))
        }
        if(['pista','hint','ayudita'].includes(accion)){
            if(!g?.messageId)return responder(conn,m,'🎲 No hay pregunta activa.')
            if(g.pista||g.pistaPending)return
            if(Date.now()-g.inicio<CONFIG.esperaPista)return responder(conn,m,'⏳ Esperá 8 segundos desde el inicio.')
            const incorrectas=mezclar(g.options.map((_,i)=>i).filter(i=>i!==g.correcta))
            const restantes=[g.correcta,incorrectas[0]].sort((a,b)=>a-b)
            g.pistaPending=true
            try{
                const msg=await responder(conn,m,'💡 *PISTA 50/50*\n\n'+restantes.map(i=>String.fromCharCode(65+i)+' · '+g.options[i].name).join('\n')+'\n\n⭐ Mitad de los puntos base.\n_Citá la pista o la pregunta._')
                if(msg&&partidas.get(chat)===g&&juegosActivos(chat)&&Date.now()<g.expira){g.pista=true;g.restantes=restantes;g.pistaId=msg.key?.id||''}
            }catch{}finally{g.pistaPending=false}
            return
        }
        const filtros=tokens.filter(t=>!['jugar','azar','random','mundial'].includes(t))
        const categoria=filtros.find(t=>own(BANCO,t)),nivel=filtros.find(t=>own(NIVELES,t))
        if(filtros.some(t=>!own(BANCO,t)&&!own(NIVELES,t))||filtros.length>2||new Set(filtros).size!==filtros.length||filtros.filter(t=>own(BANCO,t)).length>1||filtros.filter(t=>own(NIVELES,t)).length>1)return responder(conn,m,menu(p))
        if(g){if(Date.now()-g.ultimoAviso>=CONFIG.avisoPartida){g.ultimoAviso=Date.now();return responder(conn,m,'⚠️ Ya hay una partida en curso.')}return}
        if(partidas.size>=CONFIG.maxPartidas)return responder(conn,m,'⏳ Hay muchas partidas activas. Probá en unos segundos.')
        registro(chat)
        const q=pregunta(chat,categoria,nivel),options=alternativas(q)
        g={q,options,correcta:options.findIndex(v=>v.id===q.id),pista:false,pistaPending:false,restantes:null,
            errores:cache(1000,CONFIG.error),ultimoError:0,ultimoAviso:Date.now(),meta:metaDisponible(conn,chat,e)}
        partidas.set(chat,g);vigilar()
        g.pendiente=setTimeout(()=>cerrar(chat,g),CONFIG.esperaEnvio);g.pendiente.unref?.()
        // Precargar metadata sin retrasar la pregunta. Las respuestas nunca dependen de red.
        if(!Array.isArray(g.meta?.participants))metadata(conn,chat,e).then(meta=>{if(partidas.get(chat)===g)g.meta=meta}).catch(()=>{})
        try{
            const msg=await enviar(conn,chat,textoPregunta(g))
            if(partidas.get(chat)!==g||!juegosActivos(chat)||!msg?.key?.id){cerrar(chat,g);return}
            clearTimeout(g.pendiente);g.message=msg;g.messageId=msg.key.id;g.inicio=Date.now();g.expira=g.inicio+NIVELES[q.nivel].tiempo
            const r=registro(chat);r.partidas=suma(r.partidas,1)
            g.timeout=setTimeout(()=>expirar(chat,g,conn).catch(()=>{}),NIVELES[q.nivel].tiempo);g.timeout.unref?.()
        }catch(err){cerrar(chat,g);throw err}
    }catch(err){
        console.error('[OPCIONES V4]',err?.message||'Error')
        try{await responder(conn,m,'❌ No pude ejecutar el juego. Probá otra vez.')}catch{}
    }
}
handler.before=async(m,e={})=>{
    const conn=e.conn
    if(!conn||!esGrupo(m))return
    const chat=m.chat,g=partidas.get(chat)
    if(!g)return
    if(!juegosActivos(chat)){cerrar(chat,g);return}
    if(!g.messageId||m.fromMe||m.key?.fromMe||typeof m.text!=='string')return
    const citado=cita(m)
    if(!citado||(citado!==g.messageId&&citado!==g.pistaId))return
    const raw=m.text.trim()
    if(!raw||raw.length>160||/^[.!#/$]/.test(raw)||(typeof e.usedPrefix==='string'&&e.usedPrefix&&raw.startsWith(e.usedPrefix)))return
    if(Date.now()>=g.expira)return expirar(chat,g,conn)
    const i=indice(g,raw)
    if(i<0||i>=g.options.length||(g.pista&&g.restantes&&!g.restantes.includes(i)))return
    const current=metaDisponible(conn,chat,e),meta=Array.isArray(current.participants)?current:g.meta
    const person=resolver(autor(m),meta)
    if(!person.who||!person.ids.length)return
    const id=m.key?.id||m.id,key=id?chat+':'+id:''
    if(key&&mem.mensajes.has(key))return
    if(key)mem.mensajes.set(key,true)
    try{
        const r=registro(chat),ahora=Date.now()
        if(i===g.correcta){
            if(!cerrar(chat,g)||!juegosActivos(chat))return
            const {u}=estadistica(r,person.ids,true)
            const segundos=Math.max(0,ahora-g.inicio)/1000,base=NIVELES[g.q.nivel].puntos
            u.racha=suma(u.racha,1);u.mejorRacha=Math.max(u.mejorRacha,u.racha)
            const bonus=segundos<=5?5:0,racha=u.racha>=3?Math.min(20,u.racha*2):0
            const puntos=(g.pista?Math.floor(base/2):base)+bonus+racha
            u.puntos=suma(u.puntos,puntos);u.victorias=suma(u.victorias,1);r.acertadas=suma(r.acertadas,1)
            return responder(conn,m,'🏆 *¡CORRECTO!*\n👑 @'+person.who.split('@')[0]+'\n\n'+g.q.hint+' *'+g.q.name+'*\n⚡ '+segundos.toFixed(1)+'s · ⭐ +'+puntos+' pts\n🔥 Racha: '+u.racha+(bonus?' · +5 velocidad':'')+(racha?' · +'+racha+' racha':'')+'\n\nTotal: *'+u.puntos+' pts* · '+rango(u.puntos),[person.who])
        }
        // Una respuesta errónea por usuario cada 3,5s, incluyendo alias PN/LID.
        if(person.ids.some(x=>g.errores.has(x)))return
        const {u,key:canonical}=estadistica(r,person.ids,true)
        if(g.errores.has(canonical))return
        for(const x of ids(person.ids,canonical))g.errores.set(x,true)
        u.errores=suma(u.errores,1);u.racha=0
        if(ahora-g.ultimoError<CONFIG.error)return
        g.ultimoError=ahora
        return responder(conn,m,'❌ Incorrecto. · ⏳ '+reloj(g)+'s restantes.')
    }catch(err){console.error('[OPCIONES V4] Respuesta:',err?.message||'Error')}
}
handler.help=['opcion','varios','plato','menuopcion','menuopciones']
handler.command=handler.help
handler.tags=['juegos']
handler.group=true
export default handler
