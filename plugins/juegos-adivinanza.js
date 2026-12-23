/**
 * WHATSAPP-BOT — RIDDLE WORLD ULTRA V4.0 | DETECTIVE EDITION
 * Node.js 24 · Baileys ESM · lru-cache
 * Mantiene la base global.db.data.riddleWorld y las puntuaciones.
 */
import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

const CATEGORIAS = {
    objetos: '🔑 Objetos',
    animales: '🐾 Animales',
    naturaleza: '🌿 Naturaleza',
    logica: '🧠 Lógica',
    palabras: '🔤 Palabras'
}

// ============================================================
// 📚 BASE DE DATOS DE ADIVINANZAS
// ============================================================

const ADIVINANZAS = []

function agregar(categoria, nivel, lista) {

    for (const [pregunta, respuesta, ...alias] of lista) {

        ADIVINANZAS.push({
            id: ADIVINANZAS.length + 1,
            categoria,
            nivel,
            pregunta,
            respuesta,
            alias
        })
    }
}

// ============================================================
// 🔑 OBJETOS
// ============================================================

agregar('objetos', 'facil', [

    [
        'Tengo hojas, pero no soy un árbol. Tengo páginas y puedo contar historias. ¿Qué soy?',
        'Libro',
        'Libros'
    ],

    [
        'Tengo teclas blancas y negras, pero no soy una computadora. ¿Qué soy?',
        'Piano'
    ],

    [
        'Tengo dientes, pero no puedo morder. Sirvo para arreglar tu pelo. ¿Qué soy?',
        'Peine',
        'Peinilla'
    ],

    [
        'Tengo un ojo, pero no puedo ver. Sirvo para coser. ¿Qué soy?',
        'Aguja',
        'Aguja de coser'
    ]
])

agregar('objetos', 'normal', [

    [
        'Tengo agujas, pero no sé coser. Tengo números, pero no sé contar. ¿Qué soy?',
        'Reloj'
    ],

    [
        'Cuanto más seco, más mojado quedo. ¿Qué soy?',
        'Toalla',
        'Toallon'
    ],

    [
        'Tengo cuello, pero no cabeza. Tengo cuerpo, pero no piernas. Puedo contener agua. ¿Qué soy?',
        'Botella'
    ],

    [
        'Tengo cuatro patas y respaldo, pero no puedo caminar. ¿Qué soy?',
        'Silla'
    ]
])

agregar('objetos', 'dificil', [

    [
        'Me enciendo para iluminar y, mientras trabajo, mi cuerpo desaparece. ¿Qué soy?',
        'Vela',
        'Candela'
    ],

    [
        'Puedo viajar por todo el mundo sin moverme de la esquina de un sobre. ¿Qué soy?',
        'Sello',
        'Estampilla',
        'Sello postal',
        'Timbre postal'
    ],

    [
        'Tengo ciudades sin casas, montañas sin árboles y mares sin agua. ¿Qué soy?',
        'Mapa',
        'Mapamundi'
    ],

    [
        'Cuanto más escribo y me sacan punta, más pequeño me vuelvo. ¿Qué soy?',
        'Lápiz',
        'Lapicero de grafito',
        'Lápiz de grafito'
    ]
])

// ============================================================
// 🐾 ANIMALES
// ============================================================

agregar('animales', 'facil', [

    [
        'Tengo una gran melena y me conocen como el rey de la selva. ¿Quién soy?',
        'León'
    ],

    [
        'Llevo mi casa sobre la espalda y camino muy despacio. Tengo antenas. ¿Quién soy?',
        'Caracol'
    ],

    [
        'Tengo orejas largas, salto mucho y me gustan las zanahorias. ¿Quién soy?',
        'Conejo'
    ],

    [
        'Tengo una trompa larga y unas orejas enormes. ¿Quién soy?',
        'Elefante'
    ]
])

agregar('animales', 'normal', [

    [
        'Tengo ocho patas y fabrico trampas con hilos. ¿Quién soy?',
        'Araña'
    ],

    [
        'Soy un mamífero que puede volar y suelo dormir cabeza abajo. ¿Quién soy?',
        'Murciélago'
    ],

    [
        'Cambio de color, tengo una lengua muy larga y puedo mover mis ojos de forma independiente. ¿Quién soy?',
        'Camaleón'
    ],

    [
        'Soy un ave marina de plumas blancas y negras, no vuelo y soy excelente nadando. ¿Quién soy?',
        'Pingüino'
    ]
])

agregar('animales', 'dificil', [

    [
        'Tengo ocho brazos, tres corazones y puedo expulsar tinta para escapar. ¿Quién soy?',
        'Pulpo'
    ],

    [
        'Soy un mamífero con pico parecido al de un pato y pongo huevos. ¿Quién soy?',
        'Ornitorrinco'
    ],

    [
        'Tengo armadura natural, no tengo dientes y me enrollo para protegerme. Mis escamas son muy particulares. ¿Quién soy?',
        'Pangolín'
    ],

    [
        'Soy un pez en el que el macho lleva los huevos en una bolsa hasta que nacen las crías. ¿Quién soy?',
        'Caballito de mar',
        'Hipocampo'
    ]
])

// ============================================================
// 🌿 NATURALEZA
// ============================================================

agregar('naturaleza', 'facil', [

    [
        'Salgo de día, doy luz y calor, y soy una estrella. ¿Qué soy?',
        'Sol'
    ],

    [
        'Tengo siete colores y aparezco cuando la luz del sol atraviesa gotas de agua. ¿Qué soy?',
        'Arcoíris',
        'Arco iris'
    ],

    [
        'Soy agua congelada y desaparezco con el calor. ¿Qué soy?',
        'Hielo'
    ],

    [
        'Caigo de las nubes y mojo todo lo que encuentro. ¿Qué soy?',
        'Lluvia'
    ]
])

agregar('naturaleza', 'normal', [

    [
        'Tengo un cauce y una desembocadura. Corro constantemente, pero no tengo piernas. ¿Qué soy?',
        'Río'
    ],

    [
        'No podés verme, pero puedo mover árboles y hacer volar papeles. ¿Qué soy?',
        'Viento'
    ],

    [
        'Te sigo cuando hay luz, pero desaparezco en la oscuridad absoluta. ¿Qué soy?',
        'Sombra'
    ],

    [
        'Estoy en el cielo, cambio de forma aparente y giro alrededor de la Tierra. ¿Qué soy?',
        'Luna'
    ]
])

agregar('naturaleza', 'dificil', [

    [
        'Puedo dormir durante siglos y despertar expulsando fuego, cenizas y rocas. ¿Qué soy?',
        'Volcán'
    ],

    [
        'Soy blanca, aparezco cerca del suelo y dificulto la visión sin ser una pared. ¿Qué soy?',
        'Niebla',
        'Neblina',
        'Bruma'
    ],

    [
        'Nazco de una tormenta, ilumino el cielo y puedo preceder a un gran estruendo. ¿Qué soy?',
        'Relámpago',
        'Rayo'
    ],

    [
        'Repito tus palabras entre montañas sin tener boca ni oídos. ¿Qué soy?',
        'Eco'
    ]
])

// ============================================================
// 🧠 LÓGICA
// ============================================================

agregar('logica', 'facil', [

    [
        '¿Qué aumenta con cada cumpleaños y nunca disminuye?',
        'Edad',
        'La edad'
    ],

    [
        '¿Qué pesa más: un kilo de hierro o un kilo de algodón?',
        'Pesan lo mismo',
        'Igual',
        'Lo mismo',
        'Los dos pesan igual',
        'Un kilo',
        'Ambos pesan lo mismo'
    ],

    [
        '¿Cuántos meses del año tienen al menos 28 días?',
        '12',
        'Doce',
        'Todos',
        'Todos los meses',
        '12 meses',
        'Doce meses'
    ],

    [
        'Si tenés tres manzanas y te comés una, ¿cuántas manzanas enteras te quedan?',
        '2',
        'Dos',
        '2 manzanas',
        'Dos manzanas'
    ]
])

agregar('logica', 'normal', [

    [
        '¿Qué cosa, cuanto más hay, menos podés ver?',
        'Oscuridad'
    ],

    [
        '¿Qué podés romper simplemente hablando?',
        'Silencio'
    ],

    [
        '¿Qué se hace más grande cuanto más tierra le quitás?',
        'Agujero',
        'Hoyo',
        'Pozo',
        'Hueco'
    ],

    [
        'Si adelantás a quien está en segundo lugar en una carrera, ¿en qué posición quedás?',
        'Segundo',
        'Segunda',
        '2',
        'Segundo lugar',
        'Segunda posicion'
    ]
])

agregar('logica', 'dificil', [

    [
        'Dos padres y dos hijos comen tres manzanas. Cada persona come una. ¿Cuántas personas había?',
        '3',
        'Tres',
        'Tres personas',
        'Abuelo padre e hijo'
    ],

    [
        'Un gallo está sobre un techo inclinado. Si pone un huevo, ¿hacia qué lado cae?',
        'Los gallos no ponen huevos',
        'Ninguno',
        'No pone huevos',
        'El gallo no pone huevos',
        'Los gallos no ponen'
    ],

    [
        'Un tren eléctrico viaja hacia el norte. ¿Hacia dónde va el humo de su locomotora eléctrica?',
        'No tiene humo',
        'No hay humo',
        'Ninguno',
        'No produce humo',
        'No sale humo',
        'Es electrico'
    ],

    [
        'Un médico te da tres pastillas y te pide tomar una ahora y otra cada media hora. ¿Cuánto tardás en tomarlas todas?',
        'Una hora',
        '1 hora',
        '60 minutos',
        '60',
        'Una hora exacta'
    ]
])

// ============================================================
// 🔤 PALABRAS
// ============================================================

agregar('palabras', 'facil', [

    [
        'Oro parece, plata no es. ¿Qué fruta es?',
        'Plátano',
        'Banana',
        'Banano'
    ],

    [
        'Blanca por dentro, verde por fuera. Si querés que te lo diga, espera. ¿Qué fruta es?',
        'Pera'
    ],

    [
        '¿Qué letra aparece al principio de la palabra Uruguay?',
        'U',
        'Letra U'
    ],

    [
        '¿Qué vocal aparece dos veces en la palabra casa?',
        'A',
        'Letra A'
    ]
])

agregar('palabras', 'normal', [

    [
        '¿Qué letra está en el centro de la palabra mar?',
        'A',
        'Letra A'
    ],

    [
        '¿Qué palabra se lee igual de izquierda a derecha que de derecha a izquierda y significa admitir algo?',
        'Reconocer'
    ],

    [
        '¿Qué letra aparece una vez en minuto, dos veces en momento y ninguna vez en hora?',
        'M',
        'Letra M'
    ],

    [
        '¿Qué palabra obtenés si le quitás la primera letra a ACORTA?',
        'Corta'
    ]
])

agregar('palabras', 'dificil', [

    [
        '¿Qué forma del verbo ser, en primera persona del plural, se lee igual en ambos sentidos?',
        'Somos'
    ],

    [
        'Si a la palabra peso le cambiás la primera letra por una B, ¿qué obtenés?',
        'Beso',
        'Un beso'
    ],

    [
        '¿Qué vocal aparece en lunes y miércoles, pero no en sábado ni domingo?',
        'E',
        'Letra E'
    ],

    [
        '¿Qué palabra de diez letras contiene las cinco vocales y nombra a un mamífero volador nocturno?',
        'Murciélago'
    ]
])


const EXTRA = {
  "objetos": {
    "facil": [
      [
        "Me abrís cuando llueve y me cerrás cuando deja de llover. ¿Qué soy?",
        "Paraguas",
        "Sombrilla"
      ],
      [
        "Tengo una pantalla y te muestro canales, películas y noticias. ¿Qué soy?",
        "Televisor",
        "Televisión",
        "TV",
        "Tele"
      ],
      [
        "Me usás para cortar papel, tengo dos hojas y dos aros para los dedos. ¿Qué soy?",
        "Tijera",
        "Tijeras"
      ],
      [
        "Tengo un mango y una parte cóncava para tomar sopa. ¿Qué soy?",
        "Cuchara",
        "Cucharas"
      ]
    ],
    "normal": [
      [
        "Tengo una lengua, pero no hablo. Tengo cordones y protejo tu pie. ¿Qué soy?",
        "Zapato",
        "Zapatilla",
        "Champión",
        "Championes",
        "Calzado"
      ],
      [
        "Guardo cosas en mi interior, llevo una cremallera y viajo sobre tu espalda. ¿Qué soy?",
        "Mochila",
        "Bolso",
        "Morral"
      ],
      [
        "Devuelvo tu imagen sin tomar una foto. ¿Qué soy?",
        "Espejo"
      ],
      [
        "Me llenás de agua, pero tengo agujeros para regar las plantas. ¿Qué soy?",
        "Regadera"
      ]
    ],
    "dificil": [
      [
        "Tengo una aguja que señala el norte, aunque no sé coser ni decir la hora. ¿Qué soy?",
        "Brújula"
      ],
      [
        "Me giran y mis dientes hacen girar a otros sin morder. ¿Qué soy?",
        "Engranaje",
        "Rueda dentada"
      ],
      [
        "Puedo abrirte una puerta con una combinación, pero no soy un número ni una llave. ¿Qué soy?",
        "Candado de combinación",
        "Candado",
        "Cerradura de combinación"
      ],
      [
        "Me deslizo sobre una mesa y hago que una flecha se mueva en una pantalla. No tengo patas ni bigotes. ¿Qué soy?",
        "Ratón",
        "Mouse",
        "Ratón de computadora",
        "Mouse de computadora"
      ]
    ]
  },
  "animales": {
    "facil": [
      [
        "Tengo el cuello largo y alcanzo las hojas más altas de los árboles. ¿Quién soy?",
        "Jirafa"
      ],
      [
        "Tengo rayas blancas y negras y parezco un caballo. ¿Quién soy?",
        "Cebra"
      ],
      [
        "Nado en estanques, salto y hago croac. ¿Quién soy?",
        "Rana",
        "Sapo"
      ],
      [
        "Tengo alas grandes de colores y antes de volar fui una oruga. ¿Quién soy?",
        "Mariposa"
      ]
    ],
    "normal": [
      [
        "Vivo en el agua, tengo aletas y salgo a respirar por un orificio en la cabeza. Soy conocido por mis saltos. ¿Quién soy?",
        "Delfín"
      ],
      [
        "Tengo púas en el cuerpo, soy pequeño y puedo enrollarme como una pelota. ¿Quién soy?",
        "Erizo"
      ],
      [
        "Llevo una bolsa en el vientre y doy grandes saltos. ¿Quién soy?",
        "Canguro"
      ],
      [
        "Tengo pinzas, muchas patas y camino de costado. ¿Quién soy?",
        "Cangrejo"
      ]
    ],
    "dificil": [
      [
        "Tengo seis patas, antenas y vivo en colonias. Puedo cargar objetos mucho mayores que yo. ¿Quién soy?",
        "Hormiga",
        "Hormigas"
      ],
      [
        "Construyo diques con ramas y tengo una cola ancha y plana. ¿Quién soy?",
        "Castor"
      ],
      [
        "Tengo un pico largo, puedo mantenerme en el aire casi inmóvil y me alimento del néctar de flores. ¿Quién soy?",
        "Colibrí",
        "Picaflor"
      ],
      [
        "Tengo manchas negras en la piel, cuerpo de felino y soy conocido por correr a gran velocidad. ¿Quién soy?",
        "Guepardo",
        "Chita",
        "Cheetah"
      ]
    ]
  },
  "naturaleza": {
    "facil": [
      [
        "Soy blanca, caigo en copos y cubro el suelo cuando hace mucho frío. ¿Qué soy?",
        "Nieve"
      ],
      [
        "Tengo raíces, tronco y ramas. ¿Qué soy?",
        "Árbol"
      ],
      [
        "Crezco en un jardín, puedo tener pétalos de muchos colores y atraer abejas. ¿Qué soy?",
        "Flor",
        "Flores"
      ],
      [
        "Soy una gran masa de agua salada y tengo olas. ¿Qué soy?",
        "Mar",
        "Océano"
      ]
    ],
    "normal": [
      [
        "Voy por el cielo, estoy hecha de diminutas gotas de agua o cristales de hielo y a veces traigo lluvia. ¿Qué soy?",
        "Nube",
        "Nubes"
      ],
      [
        "Soy el ruido que escuchás después de un relámpago. ¿Qué soy?",
        "Trueno"
      ],
      [
        "Soy una extensa región de arena o roca donde llueve muy poco. ¿Qué soy?",
        "Desierto"
      ],
      [
        "Caigo en pequeñas bolas de hielo durante algunas tormentas. ¿Qué soy?",
        "Granizo",
        "Pedrisco"
      ]
    ],
    "dificil": [
      [
        "Soy una enorme masa de hielo que se desprende de un glaciar y flota en el mar. ¿Qué soy?",
        "Iceberg",
        "Témpano",
        "Témpano de hielo"
      ],
      [
        "Soy la luz que vemos justo antes de que salga el sol por el horizonte. ¿Qué soy?",
        "Alba",
        "Amanecer",
        "Aurora"
      ],
      [
        "Aparezco en las hojas al amanecer como pequeñas gotas formadas al enfriarse el aire húmedo, sin que haya llovido. ¿Qué soy?",
        "Rocío"
      ],
      [
        "Estoy entre dos montañas y puedo estar atravesado por un río. ¿Qué soy?",
        "Valle"
      ]
    ]
  },
  "logica": {
    "facil": [
      [
        "Tenés cinco caramelos y regalás dos. ¿Cuántos te quedan?",
        "3",
        "Tres",
        "Tres caramelos",
        "3 caramelos"
      ],
      [
        "¿Cuántas ruedas tienen dos bicicletas comunes juntas?",
        "4",
        "Cuatro",
        "Cuatro ruedas",
        "4 ruedas"
      ],
      [
        "Si hoy es lunes, ¿qué día será mañana?",
        "Martes"
      ],
      [
        "¿Cuántos lados tienen dos triángulos separados en total?",
        "6",
        "Seis",
        "Seis lados",
        "6 lados"
      ]
    ],
    "normal": [
      [
        "En una habitación hay cuatro esquinas. En cada esquina hay un gato. Cada gato mira a los otros tres. ¿Cuántos gatos hay?",
        "4",
        "Cuatro",
        "Cuatro gatos",
        "4 gatos"
      ],
      [
        "Si cinco máquinas fabrican cinco piezas en cinco minutos al mismo ritmo, ¿cuánto tardan diez máquinas en fabricar diez piezas?",
        "5 minutos",
        "Cinco minutos",
        "5",
        "Cinco"
      ],
      [
        "Dividí treinta por dos y sumale cinco. ¿Qué número obtenés?",
        "20",
        "Veinte"
      ],
      [
        "Si un reloj marca las tres en punto, ¿cuántos grados hay entre sus dos manecillas principales?",
        "90",
        "Noventa",
        "90 grados",
        "Noventa grados",
        "90°"
      ]
    ],
    "dificil": [
      [
        "Una familia tiene cuatro hijas y cada hija tiene un único hermano, el mismo para todas. ¿Cuántos hijos tiene la familia en total?",
        "5",
        "Cinco",
        "Cinco hijos",
        "5 hijos"
      ],
      [
        "Un número más su doble suma treinta. ¿Cuál es el número?",
        "10",
        "Diez"
      ],
      [
        "Hay tres cajas con cinco bolas cada una. Sacás una bola de cada caja y colocás las tres en una cuarta caja. ¿Cuántas bolas hay en total?",
        "15",
        "Quince",
        "15 bolas",
        "Quince bolas"
      ],
      [
        "¿Qué número de dos cifras tiene ambas cifras iguales y, al sumarlas, da dieciocho?",
        "99",
        "Noventa y nueve"
      ]
    ]
  },
  "palabras": {
    "facil": [
      [
        "¿Qué letra es la última de la palabra mate?",
        "E",
        "Letra E"
      ],
      [
        "¿Cuántas letras tiene la palabra luna?",
        "4",
        "Cuatro",
        "Cuatro letras",
        "4 letras"
      ],
      [
        "¿Qué nombre de fruta de cinco letras también significa la parte por donde agarrás una sartén?",
        "Mango"
      ],
      [
        "¿Qué vocal falta en esta serie: a, e, i, o?",
        "U",
        "Letra U"
      ]
    ],
    "normal": [
      [
        "¿Qué palabra de tres letras nombra una parte de la cara y se lee igual al derecho y al revés?",
        "Ojo"
      ],
      [
        "¿Qué palabra obtenés si invertís las letras de la palabra amor?",
        "Roma"
      ],
      [
        "¿Qué palabra de cinco letras obtenés si ordenás las letras de AMALC para nombrar la tranquilidad?",
        "Calma"
      ],
      [
        "¿Qué palabra de cuatro letras obtenés cambiando la primera letra de gato por P?",
        "Pato"
      ]
    ],
    "dificil": [
      [
        "¿Qué fruta de cinco letras se lee igual al derecho y al revés si ignorás la tilde?",
        "Ananá",
        "Anana"
      ],
      [
        "¿Qué palabra de cinco letras se lee igual de izquierda a derecha y al revés, y nombra un aparato que detecta objetos a distancia?",
        "Radar"
      ],
      [
        "¿Qué palabra se forma ordenando las letras de la palabra saco para nombrar un hecho o un asunto?",
        "Caso"
      ],
      [
        "¿Qué consonante aparece dos veces en la palabra ananá y ninguna en la palabra pera?",
        "N",
        "Letra N"
      ]
    ]
  }
}
for (const [cat,levels] of Object.entries(EXTRA)) for (const [level,questions] of Object.entries(levels)) agregar(cat,level,questions)

const CFG=Object.freeze({
    notice:15000,wrong:3500,reaction:1000,hint:10000,send:15000,settle:5500,maxGames:1000,maxPending:32,
    levels:{facil:{name:'Fácil',icon:'🟢',time:40,points:10},normal:{name:'Normal',icon:'🟡',time:35,points:20},dificil:{name:'Difícil',icon:'🔴',time:30,points:30}}
})
const cache=(max,ttl)=>new LRUCache({max,ttl})
const KEY=Symbol.for('whatsapp-bot.riddle.v4')
if(!globalThis[KEY]){
    const legacy=global.riddleWorld
    if(legacy?.partidas instanceof Map){
        for(const g of legacy.partidas.values())clearTimeout(g?.timeout)
        legacy.partidas.clear()
    }
    if(legacy?.iniciando instanceof Map)legacy.iniciando.clear()
    globalThis[KEY]={games:new Map(),history:cache(1200,86400000),notices:cache(5000,CFG.notice),
        seen:cache(40000,300000),queries:cache(12000,1600),sockets:new WeakMap()}
}
const mem=globalThis[KEY]
const fields=['puntos','victorias','errores','racha','mejorRacha']
const n=v=>Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):0
const add=(a,b)=>Math.min(Number.MAX_SAFE_INTEGER,n(a)+n(b))
const fmt=v=>n(v).toLocaleString('es-UY')
const obj=v=>Boolean(v&&typeof v==='object'&&!Array.isArray(v))
const pick=a=>a[randomInt(a.length)]
const plain=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
const tag=id=>'@'+id.split('@')[0]
const groupOK=m=>Boolean(m?.isGroup&&String(m.chat||'').endsWith('@g.us'))
const msgId=m=>m?.key?.id||m?.id||''
const prefix=e=>typeof e.usedPrefix==='string'&&e.usedPrefix.length<=10?(e.usedPrefix||'.'):'.'
const admin=(m,e)=>Boolean(e.isAdmin||e.isOwner||e.isROwner||m.key?.fromMe||m.fromMe)
const rank=p=>p>=10000?'🌌 Leyenda de los Misterios':p>=5000?'👑 Maestro de Enigmas':p>=2500?'💎 Genio del Misterio':p>=1000?'🏆 Detective Supremo':p>=500?'🥇 Detective Élite':p>=250?'🥈 Mente Brillante':p>=100?'🥉 Investigador':'🌱 Principiante'
function enabled(chat){
    const c=global.db?.data?.chats?.[chat]
    return Boolean(c?.games&&c.juegos!==false)
}
function registry(chat){
    const db=global.db?.data
    if(!obj(db))throw Error('Base de datos no disponible')
    if(db.riddleWorld==null)db.riddleWorld={}
    if(!obj(db.riddleWorld))throw Error('Registro inválido')
    if(db.riddleWorld[chat]==null)db.riddleWorld[chat]={partidas:0,acertadas:0,usuarios:{}}
    const g=db.riddleWorld[chat]
    if(!obj(g))throw Error('Grupo inválido')
    if(g.usuarios==null)g.usuarios={}
    if(g.identidades==null)g.identidades={}
    if(!obj(g.usuarios)||!obj(g.identidades))throw Error('Perfiles inválidos')
    g.partidas=n(g.partidas);g.acertadas=n(g.acertadas)
    return g
}
function user(g,id,create=false){
    if(g.usuarios[id]==null&&create)g.usuarios[id]={}
    const u=g.usuarios[id]||{}
    if(!obj(u))throw Error('Perfil inválido')
    for(const f of fields)u[f]=n(u[f])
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

// Solo relaciones PN/LID confirmadas. Rachas y récords no se suman.
function reconcile(g,person,game) {
    const {id,all}=person,lid=all.find(isLid)
    if(lid&&!isLid(id)){
        const prev=jid(g.identidades[lid])
        if((prev&&prev!==id)||Object.entries(g.identidades).some(([l,p])=>l!==lid&&p===id))return false
        g.identidades[lid]=id
    }
    for(const alias of all){
        if(alias===id)continue
        if(Object.prototype.hasOwnProperty.call(g.usuarios,alias)){
            const from=user(g,alias),to=user(g,id,true)
            for(const f of fields)to[f]=['racha','mejorRacha'].includes(f)?Math.max(to[f],from[f]):add(to[f],from[f])
            delete g.usuarios[alias]
        }
        if(game?.errors.has(alias)){
            game.errors.set(id,Math.max(game.errors.get(id)||0,game.errors.get(alias)||0))
            game.errors.delete(alias)
        }
    }
    return true
}
function refresh(g,meta,game){
    const members=Array.isArray(meta?.participants)?meta.participants:[]
    for(const p of members){
        const a=aliases(p)
        if(!valid(a)||a.length!==2||!locate(a,meta)||!a.some(v=>g.usuarios[v]))continue
        reconcile(g,{id:a.find(v=>!isLid(v)),all:a},game)
    }
}
function visible(id,g,meta){
    const refs=stored(g,[id]),match=valid(refs)?locate(refs,meta):null
    const all=match?.all||[id]
    return (meta?.addressingMode==='lid'&&all.find(isLid))||
        (meta?.addressingMode==='pn'&&all.find(v=>!isLid(v)))||
        jid(typeof match?.member==='string'?match.member:match?.member?.id)||id
}
function standings(g){
    return Object.entries(g.usuarios).filter(([id,u])=>jid(id)&&obj(u)&&n(u.puntos)>0)
      .sort((a,b)=>n(b[1].puntos)-n(a[1].puntos)||n(b[1].victorias)-n(a[1].victorias)||n(a[1].errores)-n(b[1].errores)||a[0].localeCompare(b[0]))
}

// Exactitud por variantes explícitas, no por palabras contenidas ni similitud.
// Conserva la ñ (año ≠ ano) y admite tildes, signos, artículos y frases naturales.
function answer(value){
    let s=String(value||'').toLowerCase().normalize('NFD')
        .replace(/n\u0303/g,'ñ').replace(/[\u0300-\u036f]/g,'')
        .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'')
        .replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim()
    s=s.replace(/^(?:yo creo que es|creo que es|pienso que es|me parece que es|la respuesta correcta es|la respuesta es|mi respuesta es|respuesta|seria|son|es)\s+/,'')
    s=s.replace(/^(?:el|la|los|las|un|una|unos|unas)\s+(?=\S)/,'')
    return s.trim()
}
function answersFor(q){return new Set([q.respuesta,...q.alias].map(answer).filter(Boolean))}
function choose(chat,cat,level){
    const pool=ADIVINANZAS.filter(q=>(!cat||q.categoria===cat)&&(!level||q.nivel===level))
    if(!pool.length)return null
    let h=mem.history.get(chat)
    if(!h){h={seen:new Set(),last:0};mem.history.set(chat,h)}
    let free=pool.filter(q=>!h.seen.has(q.id))
    if(!free.length){
        for(const q of pool)h.seen.delete(q.id)
        free=pool.filter(q=>q.id!==h.last)
    }
    return pick(free.length?free:pool)
}
function mark(chat,q){
    let h=mem.history.get(chat)
    if(!h)h={seen:new Set(),last:0}
    h.seen.add(q.id);h.last=q.id;mem.history.set(chat,h)
}

function send(conn,chat,text,mentions=[]){
    if(!enabled(chat))return Promise.resolve(null)
    return conn.sendMessage(chat,{text,mentions:[...new Set(mentions.filter(Boolean))]})
}
function react(conn,m,emoji){
    if(!m.key?.id||!enabled(m.chat))return Promise.resolve()
    return Promise.resolve().then(()=>conn.sendMessage(m.chat,{react:{text:emoji,key:m.key}})).catch(()=>{})
}
function close(chat,g){
    if(!g||mem.games.get(chat)!==g)return false
    clearTimeout(g.timer);g.closed=true
    mem.games.delete(chat)
    return true
}
function expire(chat,g){
    if(!close(chat,g)||!enabled(chat)||g.phase==='sending')return
    const text='⌛ *TIEMPO AGOTADO* · _Riddle World_\n\n❓ '+g.q.pregunta+'\n\n🔓 Respuesta: *'+g.q.respuesta+'*\n🎯 Intentos: '+g.attempts+'\n\n🧩 '+g.prefix+'adivinanza para otro misterio.'
    void send(g.conn,chat,text).catch(()=>{})
}
function deadline(chat,g){
    if(mem.games.get(chat)!==g||g.phase==='settling')return
    clearTimeout(g.timer)
    if(!enabled(chat)){close(chat,g);return}
    if(g.phase==='sending'){close(chat,g);return}
    // Las respuestas recibidas antes del límite pueden terminar de verificar
    // su identidad. No aceptar respuestas nuevas durante este margen.
    if(g.draining||g.queue.length){
        g.phase='settling'
        g.timer=setTimeout(()=>expire(chat,g),CFG.settle)
        g.timer.unref?.()
    }else expire(chat,g)
}
function current(chat){
    const g=mem.games.get(chat)
    if(!g)return null
    if(!enabled(chat)){close(chat,g);return null}
    if(Date.now()>=g.end&&g.phase!=='settling')deadline(chat,g)
    return mem.games.get(chat)===g?g:null
}
async function disabled(conn,m){
    const g=mem.games.get(m.chat)
    if(g)close(m.chat,g)
    if(mem.notices.has(m.chat))return
    mem.notices.set(m.chat,true)
    try{await conn.sendMessage(m.chat,{text:'🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.'})}catch{}
}
function claim(m){
    const id=msgId(m)
    if(!id)return false
    const key=m.chat+'|'+id
    if(mem.seen.has(key))return false
    mem.seen.set(key,true);return true
}
function remember(g,id){
    if(!id)return
    g.quotes.add(String(id))
    // Mantener pregunta y pista original, limitar copias de estado.
    while(g.quotes.size>32){
        const removable=[...g.quotes].find(v=>v!==g.original&&v!==g.hintId)
        if(!removable)break
        g.quotes.delete(removable)
    }
}
function questionText(g,remaining=g.level.time,header='🧩 *NUEVO MISTERIO*'){
    const points=g.hintUsed?Math.floor(g.level.points/2):g.level.points
    return header+' · _Detective Edition_\n'+g.level.icon+' '+g.level.name+'  ·  '+CATEGORIAS[g.q.categoria]+
        '\n\n❓ *'+g.q.pregunta+'*\n\n⏳ '+remaining+'s  ·  💎 '+points+' pts base'+
        '\n🎯 Intentos: '+g.attempts+' · '+(g.hintUsed?'Pista utilizada':'Sin pista')+
        '\n\n💬 Citá este mensaje con tu respuesta.\n💡 '+g.prefix+'adivinanza pista'
}
function hintText(g){
    const words=g.q.respuesta.split(/\s+/)
    const hint=words.map(word=>{
        const chars=[...word]
        return chars.length===1?'_':chars[0].toUpperCase()+' '+'_ '.repeat(chars.length-1).trim()
    }).join('  /  ')
    return '💡 *PISTA DESBLOQUEADA*\n\n'+g.q.pregunta+'\n\n🔤 '+hint+
        '\n📏 '+[...g.q.respuesta.replace(/\s/g,'')].length+' caracteres · '+words.length+' palabra'+(words.length===1?'':'s')+
        '\n💎 Base: '+Math.floor(g.level.points/2)+' pts\n\n💬 Citá este mensaje o la pregunta original.'
}
async function start(conn,m,cat,level,p){
    if(current(m.chat))return react(conn,m,'⏳')
    if(mem.games.size>=CFG.maxGames)return send(conn,m.chat,'⏳ Juego ocupado. Probá en un momento.')
    const q=choose(m.chat,cat,level)
    if(!q)return send(conn,m.chat,'⚠️ No hay adivinanzas para ese modo.')
    const db=registry(m.chat)
    const g={q,level:CFG.levels[q.nivel],prefix:p,conn,phase:'sending',end:Date.now()+CFG.send,
        attempts:0,quotes:new Set(),answers:answersFor(q),hintUsed:false,hintPending:false,
        errors:cache(3000,CFG.wrong),lastReaction:0,queue:[],draining:null,closed:false}
    mem.games.set(m.chat,g)
    g.timer=setTimeout(()=>deadline(m.chat,g),CFG.send);g.timer.unref?.()
    try{
        const result=await send(conn,m.chat,questionText(g))
        if(mem.games.get(m.chat)!==g||!enabled(m.chat)||Date.now()>=g.end){close(m.chat,g);return}
        if(!msgId(result))throw Error('Mensaje sin ID')
        clearTimeout(g.timer)
        g.original=String(msgId(result));remember(g,g.original)
        g.phase='active';g.start=Date.now();g.end=g.start+g.level.time*1000
        mark(m.chat,q);db.partidas=add(db.partidas,1)
        g.timer=setTimeout(()=>deadline(m.chat,g),g.level.time*1000);g.timer.unref?.()
    }catch(e){close(m.chat,g);throw e}
}
async function hint(conn,m,g){
    if(!g||g.phase!=='active')return react(conn,m,'❌')
    if(g.hintUsed||g.hintPending)return react(conn,m,'💡')
    if(Date.now()-g.start<CFG.hint)return react(conn,m,'⏳')
    g.hintPending=true
    try{
        const result=await send(conn,m.chat,hintText(g))
        if(mem.games.get(m.chat)!==g||g.phase!=='active'||!enabled(m.chat))return
        if(!msgId(result))return
        g.hintUsed=true;g.hintId=String(msgId(result));remember(g,g.hintId)
        g.hintAt=Date.now()
    }finally{g.hintPending=false}
}
function menu(p){
    return '🧩 *RIDDLE WORLD* · _Detective Edition_\n📚 '+ADIVINANZAS.length+' misterios\n\n'+
    '🎮 '+p+'adivinanza jugar\n'+Object.entries(CFG.levels).map(([k,v])=>v.icon+' '+p+'adivinanza '+k+' · '+v.time+'s / '+v.points+' pts').join('\n')+
    '\n\n*Categorías*\n'+Object.entries(CATEGORIAS).map(([k,v])=>v+' · '+p+'adivinanza '+k).join('\n')+
    '\n\n🏆 '+p+'adivinanza ranking / perfil\n💡 '+p+'adivinanza pista\n📊 '+p+'adivinanza estado\n🛑 '+p+'adivinanza cancelar\n\n'+
    '📚 Combiná dificultad y categoría: *'+p+'adivinanza animales dificil*\n⚡ Rapidez: +5 pts (hasta 5s)\n🔥 Racha: desde 3 aciertos, hasta +20\n💡 Pista después de 10s: mitad de puntos base.'
}
function profile(g,person){
    const u=user(g,person.id),total=u.victorias+u.errores
    const accuracy=total?Math.round(u.victorias/total*100):0
    const pos=standings(g).findIndex(([id])=>id===person.id)+1
    return '👤 *PERFIL DE DETECTIVE*\n'+tag(person.who)+'\n'+rank(u.puntos)+'\n\n💎 *'+fmt(u.puntos)+' puntos* · '+(pos?'#'+pos:'Sin posición')+
        '\n🏆 Victorias: '+fmt(u.victorias)+'\n❌ Errores: '+fmt(u.errores)+'\n🎯 Precisión: '+accuracy+'%\n\n'+
        '🔥 Racha: '+fmt(u.racha)+'\n⚡ Récord: '+fmt(u.mejorRacha)
}

const handler=async(m,e={})=>{
    if(!groupOK(m)||!e.conn)return
    const conn=e.conn,chat=m.chat,p=prefix(e)
    if(!enabled(chat))return disabled(conn,m)
    if(!claim(m))return
    const opt=plain(typeof e.text==='string'?e.text:Array.isArray(e.args)?e.args.join(' '):'')
    const initial=current(chat)
    const reply=(text,list=[])=>send(conn,chat,text,list)
    try{
        if(plain(e.command)==='menuadivinanza'||['menu','ayuda','help','categorias'].includes(opt))return await reply(menu(p))
        if(['ranking','top','tabla','perfil','stats','puntos'].includes(opt)){
            const db=registry(chat),meta=await metadata(conn,chat,e)
            const person=await resolve(conn,m,meta,db)
            if(!enabled(chat))return disabled(conn,m)
            if(!person||!reconcile(db,person,current(chat)))return await reply('⚠️ No pude verificar tu identidad.')
            const k=chat+'|'+person.id+'|'+opt
            if(!admin(m,e)&&mem.queries.has(k))return
            mem.queries.set(k,true)
            if(['perfil','stats','puntos'].includes(opt))return await reply(profile(db,person),[person.who])
            refresh(db,meta,current(chat))
            const mentions=[],top=standings(db).slice(0,10)
            const rows=top.map(([id,u],i)=>{
                const who=visible(id,db,meta);mentions.push(who)
                return (['🥇','🥈','🥉'][i]||i+1+'.')+' '+tag(who)+' · *'+fmt(u.puntos)+' pts*\n   🏆 '+fmt(u.victorias)+(u.victorias===1?' victoria':' victorias')+' · 🔥 '+fmt(u.mejorRacha)+' récord'
            })
            return await reply('🏆 *RANKING DE MISTERIOS*\n\n'+(rows.join('\n\n')||'Todavía no hay puntos registrados.')+
                '\n\n🧩 '+fmt(db.acertadas)+' / '+fmt(db.partidas)+' misterios resueltos',mentions)
        }
        if(['pista','hint','ayudita'].includes(opt))return await hint(conn,m,initial)
        if(['estado','partida'].includes(opt)){
            if(!initial)return await reply('🧩 No hay una adivinanza activa.')
            if(initial.phase==='sending'||initial.phase==='settling')return await react(conn,m,'⏳')
            const result=await reply(questionText(initial,Math.max(0,Math.ceil((initial.end-Date.now())/1000)),'🔍 *MISTERIO ACTUAL*'))
            if(current(chat)===initial&&initial.phase==='active')remember(initial,msgId(result))
            return
        }
        if(['cancelar','stop','terminar'].includes(opt)){
            if(!admin(m,e))return await react(conn,m,'🔒')
            if(!close(chat,initial))return await react(conn,m,'❌')
            return await reply('🛑 Adivinanza cancelada por la administración.')
        }
        let cat='',level=''
        if(opt&&!['jugar','azar','random','mundial','sorpresa'].includes(opt)){
            for(const word of opt.split(/\s+/)){
                if(!cat&&Object.prototype.hasOwnProperty.call(CATEGORIAS,word))cat=word
                else if(!level&&Object.prototype.hasOwnProperty.call(CFG.levels,word))level=word
                else return await reply(menu(p))
            }
        }
        return await start(conn,m,cat,level,p)
    }catch(err){console.error('[RIDDLE V4]',err?.message||err);await react(conn,m,'⚠️')}
}

// Extraer el ID citado del paquete y de wrappers de WhatsApp, sin usar texto
// de un mensaje de otro grupo como intento.
function content(m){
    let raw=m.message||{}
    for(let i=0;i<8;i++){
        const w=raw.ephemeralMessage||raw.viewOnceMessage||raw.viewOnceMessageV2||raw.viewOnceMessageV2Extension||
            raw.documentWithCaptionMessage||raw.deviceSentMessage
        if(!w?.message)break
        raw=w.message
    }
    const type=Object.keys(raw).find(k=>k==='conversation'||(k.endsWith('Message')&&k!=='senderKeyDistributionMessage'))||m.mtype||''
    if(/^(reactionMessage|encReactionMessage|protocolMessage|pollUpdateMessage|editedMessage|keepInChatMessage)$/.test(type))return null
    const body=raw[type]||m.msg||{},ctx=body?.contextInfo||m.msg?.contextInfo||{},q=m.quoted||{}
    const cited=ctx.stanzaId||q.key?.id||q.id||q.stanzaId||''
    const remote=ctx.remoteJid||q.key?.remoteJid||q.chat||''
    if(remote&&remote!==m.chat)return null
    const text=typeof m.text==='string'&&m.text.trim()?m.text.trim():String(typeof body==='string'?body:body.text||body.caption||'').trim()
    return {cited:String(cited),text}
}
function finish(game,chat,entry,person,db,u){
    if(!close(chat,game))return
    game.attempts=add(game.attempts,1)
    u.victorias=add(u.victorias,1);u.racha=add(u.racha,1)
    u.mejorRacha=Math.max(u.mejorRacha,u.racha)
    const elapsed=Math.max(0,(entry.arrived-game.start)/1000)
    // El descuento solo aplica si la pista ya se entregó cuando llegó la respuesta.
    const used=game.hintUsed&&game.hintAt<=entry.arrived
    const base=used?Math.floor(game.level.points/2):game.level.points
    const speed=elapsed<=5?5:0,streak=u.racha>=3?Math.min(u.racha*2,20):0
    const pts=base+speed+streak,old=rank(u.puntos)
    u.puntos=add(u.puntos,pts);db.acertadas=add(db.acertadas,1)
    const text=pick(['🏆 *¡MISTERIO RESUELTO!*','🧠 *¡MENTE BRILLANTE!*','🔍 *¡CASO CERRADO!*'])+
        '\n'+tag(person.who)+'\n\n✅ Respuesta: *'+game.q.respuesta+'*\n⏱️ '+elapsed.toFixed(1).replace('.',',')+'s · 🎯 '+game.attempts+' intentos'+
        '\n\n💎 *+'+pts+' puntos*\n'+base+' base'+(used?' (con pista)':'')+' + '+speed+' rapidez + '+streak+' racha'+
        '\n🏆 Total: '+fmt(u.puntos)+' pts\n🔥 Racha: '+fmt(u.racha)+' · Récord: '+fmt(u.mejorRacha)+
        '\n'+rank(u.puntos)+(old!==rank(u.puntos)?'\n🎉 ¡Nuevo rango!':'')+'\n\n🧩 '+game.prefix+'adivinanza para seguir.'
    // El resultado se contabilizó antes de enviar; no reintentar (evita dobles premios).
    void send(game.conn,chat,text,[person.who]).catch(e=>console.error('[RIDDLE V4] Resultado:',e?.message||e))
    void react(game.conn,entry.m,'🏆')
}
function drain(chat,game){
    if(game.draining)return game.draining
    const run=async()=>{
        while(game.queue.length&&mem.games.get(chat)===game){
            const entry=game.queue.shift()
            try{
                const resolved=await entry.identity
                if(!resolved||mem.games.get(chat)!==game||!enabled(chat))continue
                const {person,db}=resolved
                if(!reconcile(db,person,game))continue
                const u=user(db,person.id,true)
                if(entry.correct){finish(game,chat,entry,person,db,u);break}
                const last=game.errors.get(person.id)||0
                if(last&&entry.arrived-last<CFG.wrong)continue
                game.errors.set(person.id,entry.arrived)
                game.attempts=add(game.attempts,1)
                u.errores=add(u.errores,1);u.racha=0
                if(entry.arrived-game.lastReaction>=CFG.reaction){
                    game.lastReaction=entry.arrived
                    void react(game.conn,entry.m,pick(['❌','🤔','🧐']))
                }
            }catch(err){console.error('[RIDDLE V4] Intento:',err?.message||err)}
        }
    }
    game.draining=run().finally(()=>{
        game.draining=null
        if(mem.games.get(chat)===game){
            if(!enabled(chat))close(chat,game)
            else if(game.queue.length)void drain(chat,game)
            else if(Date.now()>=game.end)expire(chat,game)
        }
    })
    return game.draining
}
handler.before=async(m,e={})=>{
    if(!groupOK(m)||m.fromMe||m.key?.fromMe)return
    const game=current(m.chat)
    if(!game||game.phase!=='active'||!enabled(m.chat))return
    const d=content(m)
    if(!d?.cited||!game.quotes.has(d.cited)||!d.text||d.text.length>150)return
    if([game.prefix,e.usedPrefix,'.','!','/','#','-'].filter(v=>typeof v==='string'&&v).some(p=>d.text.startsWith(p)&&/^[\p{L}\p{N}_]/u.test(d.text.slice(p.length))))return
    const value=answer(d.text),arrived=Date.now()
    if(!value||arrived>=game.end)return
    const correct=game.answers.has(value)
    if(game.queue.length>=CFG.maxPending){
        // Conservar espacio para respuestas correctas cuando hay spam.
        if(!correct)return
        const i=game.queue.findLastIndex(entry=>!entry.correct)
        if(i<0)return
        if(!claim(m))return
        game.queue.splice(i,1)
    }else if(!claim(m))return
    const identity=Promise.resolve().then(async()=>{
        const db=registry(m.chat),conn=e.conn||game.conn
        const meta=await metadata(conn,m.chat,e),person=await resolve(conn,m,meta,db)
        return person?{db,person}:null
    }).catch(()=>null)
    game.queue.push({m,identity,arrived,correct})
    await drain(m.chat,game)
}
handler.help=['adivinanza','adivinanza menu','adivinanza jugar','adivinanza facil','adivinanza normal','adivinanza dificil','adivinanza objetos','adivinanza animales','adivinanza naturaleza','adivinanza logica','adivinanza palabras','adivinanza ranking','adivinanza perfil','adivinanza pista','adivinanza estado','adivinanza cancelar']
handler.tags=['juegos']
handler.command=/^(adivinanza|adivinanzas|riddle|enigma|enigmas|menuadivinanza)$/i
handler.group=true
export default handler
