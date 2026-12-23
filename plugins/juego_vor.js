/**
 * WHATSAPP-BOT — VERDAD O RETO ULTRA V7.0 | INFERNO CLUB
 * Node.js 24 · Baileys ESM · lru-cache
 * Inscripción voluntaria, desafíos individuales o por rondas.
 * Conserva global.db.data.truthDareWorld.
 */
import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

const BANCO = {
    verdad: {
        coqueteo: [
            '¿Qué tipo de beso te hace olvidar todo lo demás?',
            '¿Qué te atrae primero de alguien: la mirada, los labios o la actitud?',
            '¿Alguna vez sentiste tanta química que te costó disimularla?',
            '¿Qué frase de conquista te dejaría completamente sin palabras?',
            '¿Qué te pone más nervioso: una mirada fija o que te digan me gustás?',
            '¿Te animarías a pedir un beso si sabés que la otra persona también quiere?',
            '¿Preferís dar el primer beso o que te sorprendan después de preguntarte?',
            '¿Qué gesto de coqueteo te parece imposible de resistir?',
            '¿Qué es lo más descarado que dijiste intentando conquistar a alguien?',
            '¿Qué detalle te hace pensar que entre dos personas hay mucha química?'
        ],
        confesiones: [
            '¿Alguna vez te gustaron dos personas al mismo tiempo?',
            '¿Alguna vez negaste que te gustaba alguien cuando era evidente?',
            '¿Volverías a besar a alguien de tu pasado si ambos quisieran?',
            '¿Alguna vez te arrepentiste de no haber dado un beso?',
            '¿Te pasó que una amistad terminó despertándote sentimientos?',
            '¿Alguna vez tuviste ganas de volver con un ex aunque sabías que no convenía?',
            '¿Cuál fue tu mayor metida de pata intentando ligar?',
            '¿Alguna vez mandaste una indirecta esperando que alguien específico la captara?',
            '¿Te enamoraste alguna vez de alguien que juraste que nunca te iba a gustar?',
            '¿Qué confesión amorosa te daría más vergüenza admitir sin mencionar nombres?'
        ],
        amor: [
            '¿Qué es peor para vos: un beso sin química o mucha química sin un beso?',
            '¿Perdonarías una infidelidad o sería el final de la relación?',
            '¿Alguna vez dijiste que no sentías nada para proteger tu orgullo?',
            '¿Qué red flag te haría perder el interés por alguien que te encanta?',
            '¿Preferís una relación tranquila o una con mucha chispa y complicidad?',
            '¿Qué te enamora más: que te busquen, que te escuchen o que te hagan reír?',
            '¿Qué cosa no volverías a tolerar por amor?',
            '¿Qué harías si descubrieras que tu crush también está enamorado de vos?',
            '¿Te cuesta más decir te quiero o admitir que extrañás a alguien?',
            '¿Qué te haría elegir a alguien por encima de cualquier otro interés romántico?'
        ],
        citas: [
            '¿Besarías en la primera cita si hay química y ganas de ambos?',
            '¿Cuál sería tu lugar ideal para un beso de película?',
            '¿Qué te haría querer una segunda cita inmediatamente?',
            '¿Qué situación en una cita te haría sonrojar hasta las orejas?',
            '¿Qué preferís: una cita de madrugada conversando o una noche bailando juntos?',
            '¿Qué harías si tu cita te confesara que lleva meses queriendo invitarte?',
            '¿Qué es lo más atrevido que te animarías a decir en una primera cita?',
            '¿Qué te hace sentir más química: el contacto visual o una conversación llena de indirectas?',
            '¿Qué te haría rechazar una cita incluso si la persona te parece muy atractiva?',
            '¿Cómo terminaría tu cita perfecta si los dos estuvieran encantados?'
        ],
        indirectas: [
            '¿Qué indirecta tuya fue tan obvia que todos menos tu crush la entendieron?',
            '¿Qué responderías a un mensaje que dice: tengo ganas de verte y no precisamente para hablar?',
            '¿Alguna vez publicaste una canción pensando en alguien que no debía enterarse?',
            '¿Qué mensaje de buenas noches te haría quedarte pensando hasta tarde?',
            '¿Preferís que te digan te extraño o que te inviten directamente a verse?',
            '¿Qué frase con doble sentido te haría reír y sonrojar al mismo tiempo?',
            '¿Qué indirecta te gustaría recibir después de una cita?',
            '¿Alguna vez interpretaste una mirada como una invitación a acercarte y después preguntaste?',
            '¿Qué emoji mandarías para insinuar que te gustaría un beso?',
            '¿Qué frase te delata cuando estás intentando hacerte el difícil?'
        ],
        atrevimiento: [
            '¿Qué te atreverías a confesarle a tu crush si supieras que no te va a juzgar?',
            '¿Alguna vez tuviste un flechazo tan fuerte que cambiaste tus planes?',
            '¿Cuál fue tu momento más vergonzoso después de un beso, sin dar nombres?',
            '¿Qué te daría más nervios: pedir una cita o preguntar si podés besar a alguien?',
            '¿Te animarías a decirle a alguien que te encanta su manera de mirarte?',
            '¿Qué harías si alguien que te gusta te dijera que no puede dejar de pensar en vos?',
            '¿Qué preferís: un beso largo o muchos besos cortos, si ambos quieren?',
            '¿Qué es lo más inesperado que te hizo sentir atraído por alguien?',
            '¿Qué pregunta de amor te pondría contra las cuerdas en este juego?',
            '¿Qué te cuesta más disimular: los celos, los nervios o las ganas de ver a alguien?'
        ],
        besos: [
            '¿Qué recordás más de un beso: los nervios antes o la sonrisa después?',
            '¿Alguna vez un beso cambió lo que sentías por alguien?',
            '¿Te gusta más que te pidan un beso directamente o con una pregunta coqueta?',
            '¿Qué hace que un primer beso sea inolvidable para vos?',
            '¿Alguna vez te quedaste con ganas de un segundo beso?',
            '¿Qué lugar elegirías para un beso bajo las estrellas?',
            '¿Qué harías si después de un beso los dos se ponen a reír?',
            '¿Qué canción elegirías para un primer beso de película?',
            '¿Te daría vergüenza admitir que querés besar a alguien?',
            '¿Un beso puede salvar una cita aburrida si ambos tienen ganas?'
        ],
        secretos: [
            '¿Alguna vez fingiste que no extrañabas a alguien?',
            '¿Te ilusionaste con una persona que parecía imposible de conquistar?',
            '¿Qué mensaje romántico te costaría más admitir que esperás?',
            '¿Alguna vez te pusiste nervioso al ver que tu crush estaba escribiendo?',
            '¿Qué error romántico no repetirías jamás?',
            '¿Te pasó que alguien te gustaba más de lo que querías admitir?',
            '¿Qué te da más vergüenza: un cumplido o que te descubran una indirecta?',
            '¿Alguna vez te arrepentiste de hacerte el difícil?',
            '¿Cuál es tu mayor contradicción cuando te enamorás?',
            '¿Qué pregunta de amor preferirías que nadie te hiciera?'
        ]
    },

    reto: {
        coqueteo: [
            'Tirá tu mejor frase para pedir un beso, sin usar la palabra beso.',
            'Escribí un piropo que haga sonrojar y reír a la vez.',
            'Mandá un audio de coqueteo de película si querés, o escribilo en el grupo.',
            'Inventá una respuesta atrevida para alguien que te dice que le encantan tus ojos.',
            'Escribí una frase con tanta confianza que parezca que ya ganaste la cita.',
            'Completá: Si me seguís mirando así, voy a terminar…',
            'Inventá una frase de conquista con las palabras labios, sonrisa y peligro.',
            'Describí con cinco emojis cómo pedirías un beso a tu crush.',
            'Escribí la frase más descarada que usarías para invitar a alguien a salir.',
            'Hacé un cumplido coqueto sin etiquetar a nadie y sin mencionar el físico.'
        ],
        confesiones: [
            'Confesá una debilidad romántica tuya o inventá una si preferís.',
            'Escribí el mensaje que nunca te animaste a mandar, sin nombres ni destinatarios.',
            'Contá una anécdota graciosa de un beso o inventá una, sin identificar a nadie.',
            'Completá: Me hago el interesante, pero cuando alguien me gusta…',
            'Inventá una confesión que deje al grupo con ganas de saber más.',
            'Escribí tres señales que te delatan cuando estás enamorado.',
            'Admití una red flag romántica propia, si te sentís cómodo, o inventá una.',
            'Escribí una declaración que empiece con: No quería admitirlo, pero…',
            'Inventá una confesión de amor que termine en un giro inesperado.',
            'Describí tu peor intento de coqueteo en una frase, real o ficticio.'
        ],
        amor: [
            'Escribí una declaración de amor intensa que no use te amo ni te quiero.',
            'Inventá un diálogo de reconciliación entre dos personajes de una novela romántica.',
            'Elegí tres palabras para describir una relación con mucha química.',
            'Escribí una frase que sirva para decir que extrañás a alguien sin rogarle.',
            'Inventá el título de una novela de amor prohibido entre dos personajes ficticios adultos.',
            'Escribí una carta de despedida a un crush imaginario en diez palabras.',
            'Completá: No necesito que seas perfecto, necesito que…',
            'Escribí una promesa romántica atrevida pero realista.',
            'Inventá una frase de amor que parezca una canción de despecho.',
            'Declarale tu amor a un personaje ficticio con una sola oración inolvidable.'
        ],
        citas: [
            'Inventá una invitación a una cita tan directa que no deje lugar a indirectas.',
            'Describí un primer beso de película, sin detalles íntimos, en una sola frase.',
            'Escribí cómo pedirías permiso para besar a alguien después de una cita increíble.',
            'Inventá una excusa graciosa para prolongar una cita que va demasiado bien.',
            'Escribí un mensaje para proponer una segunda cita sin hacerte el misterioso.',
            'Armá una cita de ensueño con tres cosas y un final romántico.',
            'Inventá un diálogo de dos líneas entre dos personajes que se atraen.',
            'Describí con emojis una cita que termina con un beso consentido.',
            'Escribí una frase para romper el silencio justo antes de un posible beso.',
            'Inventá un anuncio de la cita más irresistible del planeta.'
        ],
        indirectas: [
            'Tirá una indirecta que empiece con: Si supieras las ganas que tengo de verte…',
            'Inventá un estado coqueto de cuatro palabras, sin publicarlo ni mencionar a nadie.',
            'Escribí una indirecta con doble sentido juguetón que no sea explícita.',
            'Completá: No soy adivino, pero esa mirada tuya…',
            'Escribí un mensaje que parezca casual y termine siendo una invitación romántica.',
            'Inventá una indirecta usando las palabras noche, química y sonrisa.',
            'Escribí una respuesta graciosa a: ¿Me extrañaste o te hacés el difícil?',
            'Mandá una indirecta usando únicamente tres emojis.',
            'Inventá la frase más coqueta que pondrías en un estado, sin tener que publicarla.',
            'Escribí cómo dirías que querés un beso sin decirlo directamente.'
        ],
        atrevimiento: [
            'Escribí una frase de conquista nivel final de telenovela, sin destinatario real.',
            'Inventá un duelo de piropos entre dos personajes ficticios en dos líneas.',
            'Completá: La química entre nosotros es tan evidente que…',
            'Escribí una frase atrevida que empiece con: Te voy a hacer una propuesta…',
            'Inventá tu respuesta más descarada a alguien que te pregunta si te gusta.',
            'Describí con una frase una mirada que termine en un beso de película.',
            'Tirá una frase de doble sentido romántico usando mate y corazón.',
            'Inventá una declaración de conquista que parezca un desafío de concurso.',
            'Escribí una frase para alguien ficticio que te pone nervioso sin tocarte.',
            'Creá tu lema de conquista más atrevido, sin presionar ni etiquetar a nadie.'
        ],
        besos: [
            'Escribí una pregunta coqueta para pedir un beso sin presionar.',
            'Inventá un diálogo en el que ambos quieren besarse pero se mueren de risa.',
            'Completá: Te pediría un beso, pero primero…',
            'Representá con tres emojis la vergüenza de pedir un primer beso.',
            'Inventá el título de una película que termina con un beso.',
            'Escribí una frase para admitir que te quedaste con ganas de otro beso.',
            'Creá un piropo que rime con beso.',
            'Inventá un mensaje para preguntar si la otra persona quiere acercarse.',
            'Describí el beso perfecto en tres palabras, sin detalles íntimos.',
            'Escribí una despedida de cita que deje abierta la posibilidad de otro encuentro.'
        ],
        secretos: [
            'Completá: Mi orgullo dice que no, pero mi corazón…',
            'Inventá una confesión romántica que empiece con: Nadie se imagina que…',
            'Escribí una indirecta que parezca una noticia de último momento.',
            'Contá un secreto romántico inventado, como si fuera una gran revelación.',
            'Inventá la respuesta más ingeniosa a: ¿Por qué te ponés nervioso conmigo?',
            'Escribí una frase para admitir que te gusta alguien sin identificarlo.',
            'Completá: Si mi crush leyera mis pensamientos…',
            'Inventá una confesión que termine con: y ahí perdí toda mi dignidad.',
            'Escribí un mensaje ficticio de alguien que acaba de descubrir que el amor es mutuo.',
            'Inventá una declaración tan inesperada que parezca el final de una novela.'
        ]
    }
}

const EXTRA = {
  "verdad": {
    "coqueteo": [
      "¿Cuál sería la indirecta más torpe que podrías mandar?",
      "¿Te cuesta más recibir un cumplido o devolverlo?",
      "¿Qué te hace sonreír cuando conocés a alguien?",
      "¿Preferís el humor espontáneo o el misterio?",
      "¿Qué detalle convertiría una charla común en una memorable?"
    ],
    "confesiones": [
      "¿Qué cliché romántico te da vergüenza admitir que te gusta?",
      "¿Qué canción te recuerda una etapa linda?",
      "¿Alguna vez preparaste una respuesta ingeniosa y se te olvidó?",
      "¿Qué harías diferente en tu próxima cita?",
      "¿Qué consejo sobre amor te habría servido antes?"
    ],
    "amor": [
      "¿Qué gesto de cariño vale más que un regalo?",
      "¿Qué es para vos la confianza en una pareja?",
      "¿Qué plan cotidiano te parece especialmente romántico?",
      "¿Qué límite te parece fundamental en una relación?",
      "¿Qué aprendiste de una historia de amor, real o ficticia?"
    ],
    "citas": [
      "¿Un picnic o una noche de películas?",
      "¿Qué harías si una cita se cancela por lluvia?",
      "¿Cuál es tu tema de conversación favorito para romper el hielo?",
      "¿Qué postre pedirías para compartir si ambos quisieran?",
      "¿Qué cita de una película te gustaría recrear?"
    ],
    "indirectas": [
      "¿Qué canción usarías como indirecta sin nombrar a nadie?",
      "¿Qué mensaje simpático te gustaría recibir un lunes?",
      "¿Te das cuenta de las indirectas o necesitás claridad?",
      "¿Qué emoji te representa cuando alguien te gusta?",
      "¿Qué frase romántica te parecería demasiado cursi?"
    ],
    "atrevimiento": [
      "¿Te animarías a tomar la iniciativa para organizar una cita?",
      "¿Qué cumplido inesperado te haría reír?",
      "¿Cuándo te sale mejor el ingenio: cuando tenés confianza o cuando hay nervios?",
      "¿Qué pregunta inesperada harías para conocer mejor a alguien?",
      "¿Cuál sería tu respuesta si te invitaran a bailar y no supieras bailar?"
    ],
    "besos": [
      "¿Qué preferís en una escena romántica: la música o la conversación?",
      "¿Qué escena de película te parece tierna?",
      "¿Qué importa más en un primer beso: la confianza o el lugar?",
      "¿Te daría más vergüenza pedir un beso o recibir un cumplido?",
      "¿Qué gesto sin palabras puede expresar cariño?"
    ],
    "secretos": [
      "¿Qué talento escondido te gustaría tener?",
      "¿Qué gusto musical sorprendería a tus amistades?",
      "¿Qué personaje ficticio te parecía genial cuando eras más joven?",
      "¿Qué hábito gracioso tenés cuando estás nervioso?",
      "¿Qué plan sencillo te alegra aunque no lo digas?"
    ]
  },
  "reto": {
    "coqueteo": [
      "Inventá un piropo que incluya una medialuna.",
      "Escribí una invitación a tomar mate en tono de película épica.",
      "Creá una frase de conquista usando solamente seis palabras.",
      "Inventá un anuncio romántico como si fuera un pronóstico del tiempo.",
      "Escribí una frase coqueta que termine con un chiste."
    ],
    "confesiones": [
      "Inventá una confesión romántica narrada por un gato.",
      "Completá: Mi corazón tiene un problema con…",
      "Inventá el peor consejo romántico y después corregilo.",
      "Escribí una anécdota graciosa de una cita ficticia.",
      "Contá algo simpático que te haga feliz, sin mencionar personas."
    ],
    "amor": [
      "Inventá un contrato de cariño con tres cláusulas divertidas.",
      "Escribí una dedicatoria romántica a un personaje de ficción.",
      "Creá una declaración de amor que incluya lluvia y café.",
      "Inventá el nombre de una pareja de dibujos animados.",
      "Describí el cariño en una rima de dos líneas."
    ],
    "citas": [
      "Diseñá una cita perfecta con un presupuesto imaginario de 100 pesos.",
      "Inventá una cita sorpresa en un planeta ficticio.",
      "Proponé un plan romántico para un día de tormenta.",
      "Describí una cita divertida sin usar la letra A.",
      "Inventá el menú de una cafetería para una cita de película."
    ],
    "indirectas": [
      "Escribí una indirecta que parezca una receta de cocina.",
      "Convertí una invitación a salir en un titular de diario.",
      "Usá cuatro emojis para representar un flechazo ficticio.",
      "Inventá una indirecta en verso que rime con corazón.",
      "Escribí una frase misteriosa que termine en una invitación a merendar."
    ],
    "atrevimiento": [
      "Inventá una frase de película para un encuentro con un crush imaginario.",
      "Hacé un discurso de tres líneas como campeón del coqueteo.",
      "Completá: Si esto fuera una telenovela…",
      "Inventá una respuesta divertida a un cumplido ficticio.",
      "Creá un piropo que no se refiera al aspecto físico."
    ],
    "besos": [
      "Inventá un título de canción sobre un primer beso de película.",
      "Escribí un diálogo corto en el que alguien pregunta si puede dar un beso.",
      "Describí una escena romántica usando tres emojis y nada más.",
      "Inventá un verso que rime con sonrisa.",
      "Escribí una despedida tierna para dos personajes ficticios."
    ],
    "secretos": [
      "Inventá una revelación absurda que termine en una carcajada.",
      "Escribí el diario de un corazón enamorado de la pizza.",
      "Completá: Mi secreto mejor guardado es… (puede ser inventado).",
      "Inventá tres pistas para que adivinen un personaje romántico ficticio.",
      "Contá una historia inventada de un mensaje enviado por error."
    ]
  }
}
for (const tipo of Object.keys(EXTRA)) for (const cat of Object.keys(EXTRA[tipo])) BANCO[tipo][cat].push(...EXTRA[tipo][cat])

const CFG = Object.freeze({
    notice:15000, choose:60000, challenge:120000, sending:15000,
    startCooldown:5000, occupied:15000, maxGroups:1000, maxPlayers:100,
    warnChoose:15000, warnChallenge:30000, idle:21600000
})
const CATS=Object.keys(BANCO.verdad)
const TOTAL=Object.values(BANCO).flatMap(v=>Object.values(v)).reduce((n,a)=>n+a.length,0)
const ALIAS={diversion:'coqueteo',amistad:'confesiones',creatividad:'indirectas',gustos:'citas',personalidad:'amor',locuras:'atrevimiento'}
const COMMANDS=['vor','verdadoreto','verdad','reto','menuvor','menuverdadoreto']
const cache=(max,ttl)=>new LRUCache({max,ttl})
const K=Symbol.for('whatsapp-bot.verdadoreto.v7')
if (!globalThis[K]) globalThis[K]={groups:new Map(),notices:cache(6000,CFG.notice),seen:cache(30000,600000),reads:cache(10000,1800),sockets:new WeakMap()}
const mem=globalThis[K]
const fields=['puntos','victorias','verdades','retos','racha','mejorRacha','automaticas','manuales','pasadas','expiradas']
const n=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):0
const add=(a,b)=>Math.min(Number.MAX_SAFE_INTEGER,n(a)+n(b))
const fmt=v=>n(v).toLocaleString('es-UY')
const plain=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const object=v=>Boolean(v&&typeof v==='object'&&!Array.isArray(v))
const pick=a=>a[randomInt(a.length)]
const tag=id=>'@'+id.split('@')[0]
const msgId=m=>m?.key?.id||m?.id||''
const groupOK=m=>Boolean(m?.isGroup&&String(m.chat||'').endsWith('@g.us'))
const admin=(m,e)=>Boolean(e.isAdmin||e.isOwner||e.isROwner||m.key?.fromMe||m.fromMe)
const seconds=t=>Math.max(0,Math.ceil((t.end-Date.now())/1000))
const compatible=(a,b)=>a.some(v=>b.includes(v))&&valid(ids(a,b))
const rank=p=>p>=1000?'👑 Leyenda':p>=500?'💎 Maestro':p>=200?'🔥 Valiente':p>=75?'⭐ Atrevido':'🌱 Principiante'
function category(v) {
    const c=plain(v)
    return ['','picante','hot','fuego','inferno'].includes(c)?'':Object.prototype.hasOwnProperty.call(ALIAS,c)?ALIAS[c]:c
}
function enabled(chat) {
    const c=global.db?.data?.chats?.[chat]
    return Boolean(c?.games&&c.juegos!==false)
}
function registry(chat) {
    const db=global.db?.data
    if (!object(db)) throw Error('Base de datos no disponible')
    if (db.truthDareWorld==null) db.truthDareWorld={}
    if (!object(db.truthDareWorld)) throw Error('Registro inválido')
    if (db.truthDareWorld[chat]==null) db.truthDareWorld[chat]={partidas:0,acertadas:0,usuarios:{}}
    const g=db.truthDareWorld[chat]
    if (!object(g)) throw Error('Registro del grupo inválido')
    if (g.usuarios==null) g.usuarios={}
    if (g.identidades==null) g.identidades={}
    if (!object(g.usuarios)||!object(g.identidades)) throw Error('Registro de jugadores inválido')
    for (const f of ['partidas','acertadas','pasadas','expiradas']) g[f]=n(g[f])
    return g
}
function stats(g,id,create=false) {
    if (g.usuarios[id]==null && create) g.usuarios[id]={}
    const u=g.usuarios[id]||{}
    if (!object(u)) throw Error('Perfil inválido')
    for (const f of fields) u[f]=n(u[f])
    return u
}
// No se considera que un LID sea un teléfono por tener los mismos dígitos.
function jid(v, domain) {
    if (typeof v !== 'string') return ''
    let s = v.trim().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    if (domain && /^\+?\d+$/.test(s)) s = s.replace(/^\+/, '') + '@' + domain
    return /^\d+@(s\.whatsapp\.net|lid)$/.test(s) ? s : ''
}
const isLid = v => v.endsWith('@lid')
const ids = (...values) => [...new Set(values.flat(Infinity).map(v => jid(v)).filter(Boolean))]
function aliases(p) {
    return typeof p === 'string' ? ids(p) : ids(p?.id, p?.jid, jid(p?.lid,'lid'),
        jid(p?.phoneNumber,'s.whatsapp.net'), jid(p?.pn,'s.whatsapp.net'))
}
const valid = values => values.length > 0 && values.length <= 2 &&
    values.filter(isLid).length <= 1 && values.filter(v => !isLid(v)).length <= 1

function bounded(fn, ms) {
    let timer
    return Promise.race([
        Promise.resolve().then(fn),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), ms) })
    ]).finally(() => clearTimeout(timer))
}
function socket(conn) {
    let s = mem.sockets.get(conn)
    if (!s) {
        s = {groups:cache(200,30000), pending:new Map(), mapping:cache(5000,300000)}
        mem.sockets.set(conn,s)
    }
    return s
}
async function metadata(conn, chat, ctx) {
    if (Array.isArray(ctx.groupMetadata?.participants) && ctx.groupMetadata.participants.length) return ctx.groupMetadata
    if (Array.isArray(ctx.participants) && ctx.participants.length) return {participants:ctx.participants}
    const s = socket(conn)
    const hit = s.groups.get(chat)
    if (hit) return hit
    if (s.pending.has(chat)) return s.pending.get(chat)
    if (typeof conn.groupMetadata !== 'function' || s.pending.size >= 100) return {}
    const pending = bounded(() => conn.groupMetadata(chat),3500).then(v => {
        if (Array.isArray(v?.participants)) s.groups.set(chat,v)
        return v || {}
    }).catch(() => ({}))
    s.pending.set(chat,pending)
    try { return await pending } finally { s.pending.delete(chat) }
}
function locate(refs, meta) {
    const members = Array.isArray(meta?.participants) ? meta.participants : []
    const found = members.filter(p => aliases(p).some(v => refs.includes(v)))
    if (found.length > 1) return null
    const all = ids(refs, aliases(found[0]))
    return valid(all) ? {all,member:found[0]} : null
}
function stored(g, refs) {
    const known = []
    for (const id of refs) {
        if (isLid(id)) {
            const pn = jid(g.identidades[id])
            if (pn && !isLid(pn)) known.push(pn)
        } else {
            for (const [lid, pn] of Object.entries(g.identidades)) {
                if (pn === id && jid(lid) && isLid(lid)) known.push(lid)
            }
        }
    }
    return ids(refs, known)
}
async function resolve(conn, m, meta, g) {
    // El identificador real del paquete tiene prioridad frente a un serializer
    // que podría haber reemplazado @lid por @s.whatsapp.net.
    const raw = jid(m.key?.participant)
    const sender = jid(m.sender)
    const refs = raw ? ids(raw, m.key?.participantAlt,
        raw === sender ? m.senderAlt : '',
        raw === sender ? jid(m.senderPn,'s.whatsapp.net') : '',
        raw === sender ? jid(m.senderLid,'lid') : '') :
        ids(sender, m.senderAlt, jid(m.senderPn,'s.whatsapp.net'), jid(m.senderLid,'lid'))
    if (!valid(refs)) return null
    let match = locate(refs,meta)
    if (!match) return null
    const persisted = stored(g,match.all)
    if (valid(persisted)) {
        const resolved = locate(persisted,meta)
        if (resolved) match = resolved
    }
    if (match.all.length === 1) {
        const ref = match.all[0]
        const repo = conn.signalRepository?.lidMapping
        const fn = isLid(ref) ? repo?.getPNForLID : repo?.getLIDForPN
        const s = socket(conn)
        let other = s.mapping.get(ref)
        if (other === undefined && typeof fn === 'function') {
            try {
                other = jid(await bounded(() => fn.call(repo,ref),1200),isLid(ref)?'s.whatsapp.net':'lid')
                s.mapping.set(ref,other || '')
            } catch {}
        }
        if (other && isLid(other) !== isLid(ref)) {
            const resolved = locate(ids(match.all,other),meta)
            if (resolved) match = resolved
        }
    }
    const all = match.all
    const id = all.find(v => !isLid(v)) || all[0]
    const preferred = meta?.addressingMode === 'lid' ? all.find(isLid) : meta?.addressingMode === 'pn' ? all.find(v=>!isLid(v)) : ''
    const who = preferred || jid(typeof match.member === 'string' ? match.member : match.member?.id) || refs[0]
    return {id,who,all}
}

function state(chat,create=true) {
    let s=mem.groups.get(chat)
    if (!s&&create) {
        if (mem.groups.size>=CFG.maxGroups) {
            for (const [k,g] of mem.groups) {
                if (!g.turn) {mem.groups.delete(k);break}
            }
        }
        if (mem.groups.size>=CFG.maxGroups) return null
        s={turn:null, players:new Map(), round:new Set(), previous:'', roundNo:1,
            history:new Map(), lastStart:0, touched:Date.now()}
    }
    if (s) {
        if (!s.turn&&Date.now()-s.touched>CFG.idle) {
            mem.groups.delete(chat)
            return create?state(chat,true):null
        }
        s.touched=Date.now()
        mem.groups.delete(chat);mem.groups.set(chat,s)
    }
    return s||null
}
function reconcile(g,s,person) {
    const {id,all,who}=person
    const lid=all.find(isLid)
    if (lid&&!isLid(id)) {
        const previous=jid(g.identidades[lid])
        if ((previous&&previous!==id)||Object.entries(g.identidades).some(([l,p])=>l!==lid&&p===id)) return false
        g.identidades[lid]=id
    }
    for (const alias of all) {
        if (alias===id) continue
        if (Object.prototype.hasOwnProperty.call(g.usuarios,alias)) {
            const from=stats(g,alias),to=stats(g,id,true)
            for (const f of fields) to[f]=['racha','mejorRacha'].includes(f)?Math.max(to[f],from[f]):add(to[f],from[f])
            delete g.usuarios[alias]
        }
        if (!s) continue
        if (s.players.has(alias)) {
            const old=s.players.get(alias)
            if (!s.players.has(id)) s.players.set(id,{...old,id,who,all})
            s.players.delete(alias)
        }
        if (s.round.delete(alias)) s.round.add(id)
        if (s.previous===alias) s.previous=id
    }
    if (s?.players.has(id)) s.players.set(id,{id,who,all})
    if (s?.turn&&(s.turn.id===id||compatible(s.turn.all,all))) {
        s.turn.id=id;s.turn.all=all;s.turn.who=who
    }
    return true
}
function fromMember(p,meta,g) {
    const all=aliases(p)
    if (!valid(all)) return null
    const allStored=stored(g,all)
    const match=valid(allStored)?locate(allStored,meta):null
    if (!match) return null
    const a=match.all
    const id=a.find(v=>!isLid(v))||a[0]
    const who=(meta.addressingMode==='lid'&&a.find(isLid))||
        (meta.addressingMode==='pn'&&a.find(v=>!isLid(v)))||
        jid(typeof p==='string'?p:p?.id)||id
    return {id,who,all:a}
}
function refresh(g,s,meta) {
    const members=Array.isArray(meta?.participants)?meta.participants:[]
    if (!members.length) return
    const known=new Set(),covered={pn:true,lid:true}
    for (const member of members) {
        const person=fromMember(member,meta,g)
        if (!person) {covered.pn=false;covered.lid=false;continue}
        for (const v of person.all) known.add(v)
        if (!person.all.some(isLid)) covered.lid=false
        if (!person.all.some(v=>!isLid(v))) covered.pn=false
        if (person.all.some(v=>g.usuarios[v]||s?.players.has(v))||s?.turn&&compatible(s.turn.all,person.all)) {
            reconcile(g,s,person)
        }
    }
    if (!s) return
    // Solamente eliminar inscripciones ausentes si ese dominio está
    // cubierto por completo. Una metadata parcial no equivale a una baja.
    for (const [id,p] of s.players) {
        const a=stored(g,p.all)
        if (!a.some(v=>known.has(v))&&a.some(v=>isLid(v)?covered.lid:covered.pn)) {
            s.players.delete(id);s.round.delete(id)
            if (s.turn?.id===id) close(s,s.turn)
        }
    }
}
function display(id,g,meta) {
    const a=stored(g,[id])
    const match=valid(a)?locate(a,meta):null
    const all=match?.all||[id]
    return (meta?.addressingMode==='lid'&&all.find(isLid))||
        (meta?.addressingMode==='pn'&&all.find(v=>!isLid(v)))||
        jid(typeof match?.member==='string'?match.member:match?.member?.id)||id
}
function send(conn,chat,text,mentions=[]) {
    if (!enabled(chat)) return Promise.resolve(null)
    return conn.sendMessage(chat,{text,mentions:[...new Set(mentions.filter(Boolean))]})
}
function close(s,t) {
    if (!s||!t||s.turn!==t) return false
    clearTimeout(t.timer);clearTimeout(t.warning)
    s.turn=null;s.touched=Date.now()
    return true
}
async function disabled(conn,m) {
    const s=mem.groups.get(m.chat)
    if (s?.turn) close(s,s.turn)
    if (mem.notices.has(m.chat)) return
    mem.notices.set(m.chat,true)
    try {
        await conn.sendMessage(m.chat,{text:'🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.'})
    } catch {}
}
function recordSkip(t,field) {
    const g=registry(t.chat),u=stats(g,t.id,true)
    u[field]=add(u[field],1);g[field]=add(g[field],1)
    if (t.phase==='challenge') u.racha=0
}
function expire(s,t) {
    if (!close(s,t)||!enabled(t.chat)||t.phase==='sending') return
    try {recordSkip(t,'expiradas')} catch(e){console.error('[VOR V7] Expiración:',e?.message||e)}
    void send(t.conn,t.chat,'⌛ *TIEMPO AGOTADO*\n'+tag(t.who)+'\n\n'+
        (t.phase==='choose'?'No elegiste a tiempo.':'No respondiste a tiempo.')+
        '\nTus puntos se conservan.\n🎲 Turno libre.',[t.who]).catch(()=>{})
}
function live(s,t) {
    if (!t||s.turn!==t) return false
    if (!enabled(t.chat)) {close(s,t);return false}
    if (Date.now()>=t.end) {expire(s,t);return false}
    return true
}
function rememberQuote(t,id) {
    if(!id)return
    t.quotes.add(id)
    // Mantener siempre la invitación original; limitar copias de estado.
    while(t.quotes.size>24) {
        const iterator=t.quotes.values()
        iterator.next()
        t.quotes.delete(iterator.next().value)
    }
}
function arm(s,t,ms) {
    clearTimeout(t.timer);clearTimeout(t.warning)
    const phase=t.phase
    t.end=Date.now()+ms
    const timer=setTimeout(()=>{if(s.turn===t&&t.timer===timer)expire(s,t)},ms)
    t.timer=timer;timer.unref?.()
    if (phase==='sending') return
    const remaining=phase==='choose'?CFG.warnChoose:CFG.warnChallenge
    if (ms<=remaining) return
    t.warning=setTimeout(async()=>{
        if(t.timer!==timer||!live(s,t)) return
        try {
            const result=await send(t.conn,t.chat,'⏳ '+tag(t.who)+', te quedan *'+seconds(t)+'s*.\nCitá este aviso para '+(phase==='choose'?'elegir verdad o reto.':'responder tu '+t.type+'.')+
                '\n⏭️ '+t.prefix+'vor pasar',[t.who])
            if(t.timer===timer&&live(s,t)&&msgId(result))rememberQuote(t,msgId(result))
        } catch {}
    },ms-remaining)
    t.warning.unref?.()
}
function newTurn(s,chat,person,conn,prefix) {
    const t={chat,id:person.id,who:person.who,all:person.all,conn,prefix,
        phase:'sending',quotes:new Set(),end:Date.now()+CFG.sending,lastNotice:0}
    s.turn=t
    arm(s,t,CFG.sending)
    return t
}
function challenge(s,type,cat) {
    const pool=(cat?[cat]:CATS).flatMap(c=>BANCO[type][c].map((text,i)=>({text,cat:c,key:c+':'+i})))
    let h=s.history.get(type)
    if(!h){h={seen:new Set(),last:''};s.history.set(type,h)}
    let available=pool.filter(v=>!h.seen.has(v.key))
    if(!available.length) {
        for(const p of pool)h.seen.delete(p.key)
        available=pool.filter(v=>v.key!==h.last)
    }
    return pick(available.length?available:pool)
}
function mark(s,t) {
    const h=s.history.get(t.type)
    h.seen.add(t.q.key);h.last=t.q.key
}
function chooseText(t,s,remaining=60) {
    return '🎭 *¡TE TOCA!* · _Inferno Club_\n'+tag(t.who)+'\n🔄 Ronda '+s.roundNo+
        '\n\n💬 Verdad\n🔥 Reto\n🎲 Sorpresa\n\n⏳ '+remaining+' segundos\n'+
        'Citá este mensaje y escribí tu elección, con categoría si querés.\n'+
        '⏭️ '+t.prefix+'vor pasar'
}
function gameText(t,remaining=120) {
    const truth=t.type==='verdad'
    return (truth?'💬 *VERDAD PICANTE*':'🔥 *RETO PICANTE*')+' · _Inferno Club_\n'+tag(t.who)+
        '\n🌶️ '+t.q.cat.toUpperCase()+'  ·  ⭐ +'+(truth?10:15)+' pts\n\n'+t.q.text+
        '\n\n⏳ '+remaining+' segundos\n💬 Citá este mensaje para responder.\n⏭️ '+t.prefix+'vor pasar · Sin perder puntos'
}
async function deliver(s,t,phase,text,ms) {
    // Bloquear la fase antes de cualquier await: dos respuestas no crean dos retos.
    t.phase='sending';t.quotes.clear()
    arm(s,t,CFG.sending)
    try {
        const result=await send(t.conn,t.chat,text,[t.who])
        if (!live(s,t)||!result) {close(s,t);return false}
        // Sin ID no se podría validar una respuesta citada.
        if(!msgId(result))throw Error('Respuesta enviada sin ID')
        rememberQuote(t,msgId(result))
        t.phase=phase;t.started=Date.now()
        if(phase==='challenge'){
            const g=registry(t.chat)
            g.partidas=add(g.partidas,1)
            mark(s,t)
        }
        arm(s,t,ms)
        return true
    } catch(e){close(s,t);throw e}
}
function launch(s,t,type,cat) {
    t.type=type==='sorpresa'?pick(['verdad','reto']):type
    t.q=challenge(s,t.type,cat)
    return deliver(s,t,'challenge',gameText(t),CFG.challenge)
}
async function complete(s,t,person,automatic) {
    if(!live(s,t)||t.phase!=='challenge'||!compatible(t.all,person.all))return
    const g=registry(t.chat),u=stats(g,person.id,true)
    if(!close(s,t))return
    const truth=t.type==='verdad',pts=truth?10:15,oldRank=rank(u.puntos)
    u.puntos=add(u.puntos,pts);u.victorias=add(u.victorias,1)
    const f=truth?'verdades':'retos',mode=automatic?'automaticas':'manuales'
    u[f]=add(u[f],1);u[mode]=add(u[mode],1);u.racha=add(u.racha,1)
    u.mejorRacha=Math.max(u.racha,u.mejorRacha);g.acertadas=add(g.acertadas,1)
    const title=truth?'💬 *¡VERDAD RESPONDIDA!*':'🔥 *¡RETO COMPLETADO!*'
    const elapsed=(Math.max(0,Date.now()-t.started)/1000).toFixed(1).replace('.',',')
    return send(t.conn,t.chat,title+'\n'+tag(person.who)+'\n\n⭐ *+'+pts+' puntos*\n'+
        '💎 Total: '+fmt(u.puntos)+' pts\n🔥 Racha: '+fmt(u.racha)+' · ⚡ '+elapsed+'s\n'+rank(u.puntos)+
        (oldRank!==rank(u.puntos)?'\n🎉 ¡Nuevo rango!':'')+'\n\n'+
        (automatic?'✅ Respuesta registrada.':'✅ Confirmación manual.')+'\n🎲 Turno libre.',[person.who])
}
function menu(p) {
    return '🔥 *VERDAD O RETO* · _Inferno Club_\n'+TOTAL+' desafíos · '+CATS.length+' categorías\n\n'+
        '💬 '+p+'verdad [categoría]\n🔥 '+p+'reto [categoría]\n🎲 '+p+'vor sorpresa [categoría]\n\n'+
        '*Modo grupal*\n'+p+'vor entrar / salir\n'+p+'vor jugar\n'+p+'vor jugadores / ronda\n\n'+
        '*Consultas y controles*\n'+p+'vor perfil / ranking\n'+p+'vor estado / categorias\n'+p+'vor hecho / pasar\n'+
        p+'vor cancelar (admins y owners)\n\n'+
        '⭐ Verdad +10 · Reto +15\n⏳ 60s para elegir, 120s para responder.\n'+
        '🤝 Participación voluntaria. Podés inventar una respuesta, no dar nombres o pasar.'
}
function profile(g,person) {
    const u=stats(g,person.id)
    return '👤 *PERFIL · INFERNO CLUB*\n'+tag(person.who)+'\n'+rank(u.puntos)+'\n\n'+
        '⭐ *'+fmt(u.puntos)+' puntos*\n💬 Verdades: '+fmt(u.verdades)+'\n🔥 Retos: '+fmt(u.retos)+'\n🏆 Completados: '+fmt(u.victorias)+
        '\n\n⚡ Racha: '+fmt(u.racha)+' · Récord: '+fmt(u.mejorRacha)+'\n🤖 Automáticos: '+fmt(u.automaticas)+'\n✅ Manuales: '+fmt(u.manuales)+
        '\n⏭️ Pasados: '+fmt(u.pasadas)+' · ⌛ Vencidos: '+fmt(u.expiradas)
}
function claim(m) {
    const id=msgId(m)
    if(!id)return true
    const k=m.chat+'|'+id
    if(mem.seen.has(k))return false
    mem.seen.set(k,true);return true
}
function pending(s){return [...s.players.values()].filter(p=>!s.round.has(p.id))}
function occupied(conn,chat,t) {
    if(!t||Date.now()-t.lastNotice<CFG.occupied)return
    t.lastNotice=Date.now()
    return send(conn,chat,'🎭 Turno de '+tag(t.who)+' · ⏳ '+seconds(t)+'s.',[t.who])
}
function safePrefix(e){return typeof e.usedPrefix==='string'&&e.usedPrefix.length<=10?(e.usedPrefix||'.'):'.'}

const handler=async(m,e={})=>{
    if(!groupOK(m)||!e.conn)return
    const conn=e.conn,chat=m.chat,p=safePrefix(e),cmd=plain(e.command)
    const args=plain(typeof e.text==='string'?e.text:Array.isArray(e.args)?e.args.join(' '):'').split(/\s+/).filter(Boolean)
    const action=['menuvor','menuverdadoreto'].includes(cmd)?'menu':['verdad','reto'].includes(cmd)?cmd:args.shift()||'menu'
    let s=state(chat,false)
    const initial=s?.turn||null,initialPhase=initial?.phase
    if(!enabled(chat)&&action!=='salir')return disabled(conn,m)
    try {
        const g=registry(chat)
        const meta=await metadata(conn,chat,e)
        const person=await resolve(conn,m,meta,g)
        if(!person)return enabled(chat)?send(conn,chat,'⚠️ No pude verificar tu identidad.'):disabled(conn,m)
        if(!claim(m))return
        s=state(chat,enabled(chat))
        if(!s)return enabled(chat)?send(conn,chat,'⏳ Juego ocupado. Probá más tarde.'):disabled(conn,m)
        if(!reconcile(g,s,person))return send(conn,chat,'⚠️ No pude unificar tus identificadores con seguridad.')
        const {id,who}=person
        // Optar por salir también funciona cuando se desactivaron los minijuegos.
        if(action==='salir'){
            s.players.delete(id);s.round.delete(id)
            if(s.turn?.id===id)close(s,s.turn)
            if(!enabled(chat))return disabled(conn,m)
            return await send(conn,chat,'👋 '+tag(who)+', saliste del sorteo.',[who])
        }
        if(!enabled(chat))return disabled(conn,m)
        const t=live(s,s.turn)?s.turn:null
        const reply=(text,mentions=[])=>send(conn,chat,text,mentions)
        if(['menu','ayuda','help','categorias','perfil','stats','puntos','ranking','top','tabla','estado','jugadores','ronda'].includes(action)){
            const readKey=chat+'|'+id+'|'+action
            if(!admin(m,e)&&mem.reads.has(readKey))return
            mem.reads.set(readKey,true)
        }
        if(['menu','ayuda','help'].includes(action))return await reply(menu(p))
        if(action==='categorias')return await reply('📚 *CATEGORÍAS*\n\n'+CATS.map(c=>'🌶️ '+c+' · '+BANCO.verdad[c].length+' verdades / '+BANCO.reto[c].length+' retos').join('\n'))
        if(action==='entrar'){
            if(s.players.has(id))return
            if(s.players.size>=CFG.maxPlayers)return await reply('⚠️ Lista de jugadores llena.')
            s.players.set(id,person)
            return await reply('✅ '+tag(who)+' se anotó.\n👥 '+s.players.size+' participantes · 🎲 '+p+'vor jugar',[who])
        }
        if(['jugadores','ronda'].includes(action)){
            refresh(g,s,meta)
            const players=[...s.players.values()]
            return await reply('👥 *RONDA '+s.roundNo+'*\n\n'+
                (players.map((j,i)=>(i+1)+'. '+tag(j.who)+' '+(s.round.has(j.id)?'✅':'⏳')).join('\n')||'Sin jugadores.')+
                '\n\nPendientes: '+pending(s).length+'/'+players.length+'\n🎲 '+p+'vor entrar',players.map(j=>j.who))
        }
        if(['ranking','top','tabla'].includes(action)){
            refresh(g,s,meta)
            const rows=Object.entries(g.usuarios).filter(([k,u])=>jid(k)&&object(u)&&n(u.puntos)>0)
                .sort((a,b)=>n(b[1].puntos)-n(a[1].puntos)||n(b[1].victorias)-n(a[1].victorias)||n(b[1].mejorRacha)-n(a[1].mejorRacha)||a[0].localeCompare(b[0])).slice(0,10)
            const mentions=[]
            return await reply('🏆 *RANKING · INFERNO CLUB*\n\n'+(rows.map(([k,u],i)=>{
                const address=display(k,g,meta);mentions.push(address)
                return (['🥇','🥈','🥉'][i]||i+1+'.')+' '+tag(address)+' · *'+fmt(u.puntos)+' pts*\n   💬 '+fmt(u.verdades)+' · 🔥 '+fmt(u.retos)+' · ⚡ '+fmt(u.mejorRacha)+' récord'
            }).join('\n\n')||'Todavía no hay puntos.')+'\n\n🎭 '+fmt(g.acertadas)+' desafíos completados',mentions)
        }
        if(['perfil','stats','puntos'].includes(action))return await reply(profile(g,person),[who])
        if(action==='estado'){
            if(!t)return await reply('🎭 No hay turno activo.')
            const phase=t.phase
            if(phase==='sending')return await reply('⏳ Preparando el turno de '+tag(t.who),[t.who])
            const result=await reply(phase==='choose'?chooseText(t,s,seconds(t)):gameText(t,seconds(t)),[t.who])
            if(live(s,t)&&t.phase===phase&&msgId(result))rememberQuote(t,msgId(result))
            return
        }
        if(action==='cancelar'){
            if(!admin(m,e))return await reply('🚫 Solo administradores y owners pueden cancelar.')
            if(t&&(t!==initial||t.phase!==initialPhase))return
            return await reply(close(s,t)?'🛑 Turno cancelado.':'🎭 No hay turno activo.')
        }
        if(['hecho','pasar'].includes(action)){
            if(!t)return await reply('🎭 No hay turno activo.')
            if(t!==initial||t.phase!==initialPhase)return
            if(!compatible(t.all,person.all))return await occupied(conn,chat,t)
            if(action==='pasar'){
                if(close(s,t)&&t.phase!=='sending')recordSkip(t,'pasadas')
                return await reply('⏭️ '+tag(who)+' pasó sin perder puntos.\n🎲 Turno libre.',[who])
            }
            if(t.phase!=='challenge')return await reply('⏳ Primero elegí verdad o reto.')
            return await complete(s,t,person,false)
        }
        if(['jugar','azar','siguiente'].includes(action)){
            if(t)return await occupied(conn,chat,t)
            if(initial)return
            refresh(g,s,meta)
            if(!s.players.has(id))return await reply('💡 Anotate con '+p+'vor entrar.')
            if(s.players.size<2)return await reply('👥 Se necesitan al menos dos voluntarios.')
            if(!admin(m,e)&&Date.now()-s.lastStart<CFG.startCooldown)return
            let pool=pending(s)
            if(!pool.length){s.round.clear();s.roundNo++;pool=[...s.players.values()]}
            const others=pool.filter(j=>j.id!==s.previous),j=pick(others.length?others:pool)
            s.lastStart=Date.now()
            const next=newTurn(s,chat,j,conn,p)
            // Marcar al jugador únicamente si recibió el turno.
            if(await deliver(s,next,'choose',chooseText(next,s),CFG.choose)){
                s.round.add(next.id);s.previous=next.id
            }
            return
        }
        if(['verdad','reto','sorpresa'].includes(action)){
            const cat=category(args[0])
            if(args.length>1||(cat&&!CATS.includes(cat)))return await reply('📚 Categoría desconocida. Usá '+p+'vor categorias.')
            if(t){
                if(t!==initial||t.phase!==initialPhase||t.phase!=='choose'||!compatible(t.all,person.all))return await occupied(conn,chat,t)
                return await launch(s,t,action,cat)
            }
            if(initial)return
            if(!admin(m,e)&&Date.now()-s.lastStart<CFG.startCooldown)return
            s.lastStart=Date.now()
            return await launch(s,newTurn(s,chat,person,conn,p),action,cat)
        }
        return await reply(menu(p))
    } catch(err){
        console.error('[VOR V7]',err?.message||err)
        // No reintentar una entrega incierta ni volver a sumar recompensas.
    }
}

function content(m){
    let raw=m.message||{}
    for(let i=0;i<8;i++){
        const wrapper=raw.ephemeralMessage||raw.viewOnceMessage||raw.viewOnceMessageV2||raw.viewOnceMessageV2Extension||
            raw.documentWithCaptionMessage||raw.deviceSentMessage
        if(!wrapper?.message)break
        raw=wrapper.message
    }
    const type=Object.keys(raw).find(k=>k==='conversation'||(k.endsWith('Message')&&k!=='senderKeyDistributionMessage')||/^pollCreationMessageV[2345]$/.test(k))||m.mtype||''
    const body=raw[type]||m.msg||{}
    const ctx=body?.contextInfo||m.msg?.contextInfo||{}
    const q=m.quoted||{}
    const cited=ctx.stanzaId||q.key?.id||q.id||q.stanzaId||''
    const quotedChat=ctx.remoteJid||q.key?.remoteJid||q.chat||''
    const text=typeof m.text==='string'&&m.text.trim()?m.text.trim():String(typeof body==='string'?body:body.text||body.caption||'').trim()
    return {type,cited,quotedChat,text}
}
function acceptable(m,d,t,e){
    if(m.fromMe||m.key?.fromMe||!msgId(m))return false
    if(d.quotedChat&&d.quotedChat!==m.chat)return false
    if(/^(reactionMessage|encReactionMessage|protocolMessage|pollUpdateMessage|senderKeyDistributionMessage|messageContextInfo|editedMessage|keepInChatMessage)$/.test(d.type))return false
    // Un comando prefijado no se contabiliza como una respuesta automática.
    const prefixes=[t.prefix,e.usedPrefix,'.','!','/','#','-'].filter(v=>typeof v==='string'&&v.length)
    if(d.text&&prefixes.some(p=>d.text.startsWith(p)&&/^[\p{L}\p{N}_]/u.test(d.text.slice(p.length))))return false
    return Boolean(d.text)||/^(imageMessage|videoMessage|audioMessage|stickerMessage|documentMessage|ptvMessage|contactMessage|contactsArrayMessage|locationMessage|liveLocationMessage|pollCreationMessage(?:V[2345])?)$/.test(d.type)
}
handler.before=async(m,e={})=>{
    if(!groupOK(m))return
    const s=mem.groups.get(m.chat),t=s?.turn
    if(!t||!live(s,t)||!['choose','challenge'].includes(t.phase))return
    const d=content(m),phase=t.phase
    if(!t.quotes.has(d.cited)||!acceptable(m,d,t,e))return
    let type,cat
    if(phase==='choose'){
        const [choice,c,...rest]=plain(d.text).split(/\s+/)
        type=choice;cat=category(c)
        if(!['verdad','reto','sorpresa'].includes(type)||rest.length||(cat&&!CATS.includes(cat)))return
    }
    try{
        const conn=e.conn||t.conn,g=registry(m.chat)
        const meta=await metadata(conn,m.chat,e),person=await resolve(conn,m,meta,g)
        if(!person||!live(s,t)||t.phase!==phase||!t.quotes.has(d.cited))return
        // Si el turno usaba el LID y la respuesta el PN, la relación tiene
        // que estar confirmada por el paquete, metadata o mapeo de Baileys.
        if(!compatible(t.all,person.all)||!claim(m)||!reconcile(g,s,person))return
        if(phase==='choose')await launch(s,t,type,cat)
        else await complete(s,t,person,true)
    }catch(err){console.error('[VOR V7] Respuesta:',err?.message||err)}
}

handler.command=/^(vor|verdadoreto|verdad|reto|menuvor|menuverdadoreto)$/i
handler.help=COMMANDS
handler.tags=['juegos']
handler.group=true
export default handler
