
/**
 * 📂 plugins/_descanso.js
 *
 * DESCANSO ULTRA V3
 * Sin Censura Edition
 *
 * WHATSAPP-BOT
 *
 * ✓ Detección automática avanzada
 * ✓ Siempre activo
 * ✓ Sin comandos
 * ✓ Sin cooldown
 * ✓ Palabras camufladas
 * ✓ Palabras alargadas
 * ✓ Respuestas específicas
 * ✓ Humor uruguayo y argentino
 * ✓ Menciones reales PN/LID
 * ✓ Owners y administradores incluidos
 * ✓ Sin dependencias adicionales
 */

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxTexto: 15000,
    maxProcesados: 10000,
    maxGrupos: 2000,

    ignorarComandos: true,
    detectarCamufladas: true,
    detectarAlargadas: true,
    protegerConversacionesSerias: true,

    debug: false
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.descanso.v3'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        procesados: new Set(),
        frases: new Map()
    }
}

const memoria = global[REGISTRO]

// ============================================================
// 📚 DICCIONARIO AVANZADO
// ============================================================

const PALABRAS = {

    // ========================================================
    // 🤬 PUTA / PUTO Y VARIANTES
    // ========================================================

    puteadas: [
        'puta',
        'putas',
        'puto',
        'putos',
        'putaza',
        'putazas',
        'putazo',
        'putazos',
        'putita',
        'putitas',
        'putito',
        'putitos',
        'putisima',
        'putisimas',
        'putisimo',
        'putisimos',
        'puton',
        'putona',
        'putones',
        'putonas',
        'putear',
        'puteando',
        'puteado',
        'puteada',
        'puteadas',
        'puterio',
        'puteria',
        'putarraca',
        'putarraco',
        'putarracas',
        'putarracos',
        'putamadre',
        'hijodeputa',
        'hijadeputa',
        'hijo de puta',
        'hija de puta',
        'hijos de puta',
        'hijas de puta',
        'la puta madre',
        'la puta que te pario',
        'hdp',
        'lpm',
        'lptm',
        'ptm'
    ],

    // ========================================================
    // 🍆 PIJA / VERGA / PITO
    // ========================================================

    anatomia: [
        'pija',
        'pijas',
        'pijita',
        'pijitas',
        'pijazo',
        'pijazos',
        'pijudo',
        'pijuda',
        'pijudos',
        'pijudas',
        'pijon',
        'pijones',
        'verga',
        'vergas',
        'verguita',
        'vergazo',
        'vergazos',
        'vergota',
        'pito',
        'pitos',
        'pitito',
        'pititos',
        'pitote',
        'pinga',
        'pingas',
        'pene',
        'penes',
        'chota',
        'chotas',
        'chotazo',
        'choto',
        'chotos',
        'chupapija',
        'chupaverga',
        'chupapito',
        'chupapinga',
        'chupamela',
        'chupamelo',
        'chupame la pija',
        'chupame el pito',
        'chupame la verga'
    ],

    // ========================================================
    // 🍑 CULO / ORTO / CONCHA
    // ========================================================

    trasero: [
        'culo',
        'culos',
        'culito',
        'culitos',
        'culazo',
        'culazos',
        'culon',
        'culona',
        'culones',
        'culonas',
        'culero',
        'culera',
        'orto',
        'ortos',
        'ortito',
        'ortazo',
        'ojete',
        'ojetes',
        'ojeteado',
        'chupaculo',
        'rompeculos',
        'rompeortos',
        'trasero',
        'nalgas',
        'nalga',
        'cachetes',
        'concha',
        'conchas',
        'conchita',
        'conchuda',
        'conchudo',
        'conchudas',
        'conchudos',
        'conchadetumadre',
        'la concha de tu madre',
        'la concha de la lora',
        'lcdtm',
        'cuca',
        'chocha',
        'panocha',
        'coño',
        'vagina'
    ],

    // ========================================================
    // 🌶️ EXPRESIONES PICANTES
    // ========================================================

    picante: [
        'coger',
        'cojer',
        'cogiendo',
        'cojiendo',
        'cogerte',
        'cojerte',
        'cogeme',
        'cojeme',
        'cogida',
        'cojida',
        'cogido',
        'cojido',
        'cogemos',
        'cojemos',
        'cogieron',
        'cojieron',
        'cogeria',
        'cojeria',
        'cogedor',
        'cojedor',
        'garchar',
        'garchando',
        'garchado',
        'garchada',
        'garcharte',
        'garchame',
        'garchamos',
        'garcha',
        'garcharon',
        'garcharia',
        'garche',
        'garches',
        'follar',
        'follando',
        'follado',
        'follada',
        'follarte',
        'follame',
        'follamos',
        'sexo',
        'sexual',
        'porno',
        'pornografia',
        'pornografico',
        'hentai',
        'pajero',
        'pajera',
        'pajeros',
        'pajeras',
        'paja',
        'pajas',
        'pajita',
        'pajazo',
        'pajear',
        'pajeando',
        'pajearse',
        'masturbar',
        'masturbacion',
        'masturbando',
        'masturbarse',
        'caliente',
        'calentura',
        'cachondo',
        'cachonda',
        'cachondos',
        'cachondas',
        'teta',
        'tetas',
        'tetona',
        'tetonas',
        'tetudo',
        'tetudos',
        'tetitas',
        'tetazas',
        'ponerla',
        'ponermela',
        'hacer el delicioso',
        'hacer una paja',
        'hacerme una paja',
        'hacerse una paja',
        'orgasmo',
        'orgasmos',
        'eyacular',
        'eyaculacion',
        'semen',
        'ereccion',
        'desnudo',
        'desnuda',
        'desnudos',
        'desnudas',
        'nudes'
    ],

    // ========================================================
    // 🎭 EXPRESIONES GENERALES
    //
    // Humor neutral sobre la conversación.
    // No atribuye orientación sexual al participante.
    // ========================================================

    expresiones: [
        'gay',
        'gays',
        'trolo',
        'trola',
        'trolos',
        'trolas',
        'trolazo',
        'trolaza',
        'trolazos',
        'trolazas',
        'trolito',
        'trolita',
        'maricon',
        'maricones',
        'marica',
        'maricas',
        'mariconazo',
        'mariconazos'
    ],

    // ========================================================
    // 🤬 INSULTOS GENERALES
    // ========================================================

    insultos: [
        'mierda',
        'mierdas',
        'mierdita',
        'carajo',
        'carajos',
        'cagar',
        'cagada',
        'cagadas',
        'cagado',
        'cagados',
        'cagon',
        'cagona',
        'cagones',
        'cagonas',
        'pelotudo',
        'pelotuda',
        'pelotudos',
        'pelotudas',
        'pelotudazo',
        'pelotudaza',
        'boludo',
        'boluda',
        'boludos',
        'boludas',
        'boludazo',
        'boludaza',
        'boludeces',
        'boludez',
        'forro',
        'forra',
        'forros',
        'forras',
        'pendejo',
        'pendeja',
        'pendejos',
        'pendejas',
        'gil',
        'gila',
        'giles',
        'gilazo',
        'gilipollas',
        'imbecil',
        'imbeciles',
        'idiota',
        'idiotas',
        'estupido',
        'estupida',
        'estupidos',
        'estupidas',
        'tarado',
        'tarada',
        'tarados',
        'taradas',
        'salame',
        'salames',
        'bobo',
        'boba',
        'bobos',
        'bobas',
        'cabron',
        'cabrona',
        'cabrones',
        'cojones',
        'joder',
        'jodete',
        'mamaguevo',
        'mamahuevo',
        'mamon',
        'mamona',
        'rompebolas',
        'rompehuevos',
        'rompepelotas',
        'anda a cagar',
        'vete a la mierda',
        'vete al carajo',
        'me chupa un huevo',
        'la re puta madre'
    ],

    // ========================================================
    // 🌿 CANNABIS
    // ========================================================

    cannabis: [
        'marihuana',
        'mariguana',
        'maria juana',
        'cannabis',
        'porro',
        'porros',
        'porrito',
        'porritos',
        'porrazo',
        'faso',
        'fasos',
        'fasito',
        'fasitos',
        'churro',
        'churros',
        'mota',
        'weed',
        'ganja',
        'hachis',
        'hashish',
        'thc',
        'cbd',
        'cogollo',
        'cogollos',
        'prensado',
        'prensadito',
        'canuto',
        'canutos',
        'chala',
        'joint',
        'blunt',
        'blunts',
        'fumeta',
        'fumetas',
        '420'
    ],

    // ========================================================
    // 🧪 COCAÍNA Y DERIVADOS
    // ========================================================

    sustancias: [
        'cocaina',
        'cocaine',
        'merca',
        'merquita',
        'merluza',
        'falopa',
        'farlopa',
        'falopero',
        'falopera',
        'faloperos',
        'faloperas',
        'pasta base',
        'paco',
        'crack',
        'perico',
        'cocainomano',
        'cocainomana',
        'cocainomanos',
        'cocainomanas',
        'droga',
        'drogas',
        'drogado',
        'drogada',
        'drogados',
        'drogadas',
        'drogar',
        'drogarse',
        'drogadicto',
        'drogadicta',
        'drogadictos',
        'drogadictas'
    ],

    // ========================================================
    // 🔬 OTRAS SUSTANCIAS
    // ========================================================

    drogas: [
        'heroina',
        'heroin',
        'fentanilo',
        'metanfetamina',
        'metanfetaminas',
        'anfetamina',
        'anfetaminas',
        'mdma',
        'extasis',
        'lsd',
        'tusi',
        'tussi',
        'tucibi',
        '2cb',
        'ketamina',
        'keta',
        'morfina',
        'opio',
        'psilocibina',
        'mescalina',
        'dmt',
        'ghb',
        'pcp',
        'ayahuasca',
        'ayahu asca',
        'hongos alucinogenos',
        'hongos magicos',
        'acido lisergico',
        'cristal meth',
        'meth',
        'sales de baño',
        'metadona',
        'codeina',
        'tramadol',
        'clonazepam',
        'alprazolam',
        'xanax',
        'rohipnol',
        'benzodiacepinas',
        'barbituricos',
        'nitritos',
        'poppers',
        'peyote',
        'opioides',
        'oxicodona',
        'buprenorfina',
        'salvia divinorum',
        'metilfenidato',
        'dxm',
        'dextrometorfano'
    ]
}

// ============================================================
// 😂 RESPUESTAS ESPECÍFICAS
// ============================================================

const FRASES = {

    puteadas: [
        'JAJAJA @user, ¿te levantaste con el diccionario al revés?',
        '😂 @user, arrancamos temprano con el vocabulario premium.',
        '💀 @user, la educación salió del grupo.',
        '📚 @user, la RAE acaba de bloquearte.',
        '🤡 @user, arrancó la función del circo.',
        '😂 @user, ¿esa puteada venía incluida en el plan de datos?',
        '🏆 @user, campeón mundial de puteadas.',
        '💸 @user, si cobrara por cada puteada ya tendría un Ferrari.',
        '🎓 @user, licenciado en puteadas y comentarios innecesarios.',
        '📢 @user, lenguaje de estadio detectado.',
        '🚨 @user, se escapó una puteada del zoológico.',
        '😂 @user, ni un camionero en hora pico.',
        '🧠 @user, el filtro del teclado pidió licencia.',
        '🛒 @user, ¿compraste ese vocabulario en Temu?',
        '🤖 @user, mi sistema educativo acaba de colapsar.',
        '🇺🇾 @user, pará bo, dejá respirar al diccionario.',
        '🧉 @user, tomá un mate y bajale dos cambios.',
        '💀 @user, el autocorrector se fue al seguro de paro.',
        '😂 @user, qué manera de invertir en puteadas.',
        '📺 @user, bienvenido al horario sin censura.',
        '🏅 @user, medalla de oro en lenguaje callejero.',
        '📡 @user, detectamos una puteada de alta frecuencia.',
        '🎬 @user, película clasificada para mayores.',
        '😂 @user, hasta el teclado quedó sorprendido.',
        '🧯 @user, apaguen ese teclado que está prendido fuego.'
    ],

    anatomia: [
        '📏 @user, ¿estamos en clase de anatomía?',
        '😂 @user, qué particular elección de vocabulario.',
        '📚 @user, abrimos el libro de biología.',
        '🤖 @user, ese tema no estaba en mi programación.',
        '🎓 @user, arrancó la clase de educación sexual.',
        '💀 @user, mi memoria RAM no necesitaba esa información.',
        '📺 @user, cambiamos a un documental de anatomía.',
        '😂 @user, el profesor de biología estaría orgulloso.',
        '🧠 @user, información innecesaria almacenada correctamente.',
        '📢 @user, comunicado anatómico recibido.',
        '🤨 @user, interesante aporte científico.',
        '🛰️ @user, hasta la NASA recibió ese comunicado.',
        '🎙️ @user, acordate de que el micrófono está abierto.',
        '😂 @user, este grupo nunca decepciona.',
        '📖 @user, capítulo de anatomía desbloqueado.',
        '🔬 @user, se solicita un especialista en biología.',
        '🤖 @user, cambiando de tema en tres, dos, uno...',
        '🎬 @user, esa escena no estaba en el guion.',
        '💀 @user, el servidor necesita vacaciones.',
        '🧉 @user, mejor seguimos tomando mate.'
    ],

    trasero: [
        '🍑 @user, apareció la sección de anatomía.',
        '😂 @user, qué nivel de conversación manejamos.',
        '📚 @user, hoy toca biología humana.',
        '🤖 @user, comentario registrado en el departamento de anatomía.',
        '🎬 @user, giro argumental completamente innecesario.',
        '💀 @user, mi procesador acaba de perder la inocencia.',
        '😂 @user, este grupo debería tener un programa de televisión.',
        '📺 @user, arrancó el documental de la noche.',
        '🤨 @user, ¿esa información era necesaria?',
        '🧉 @user, pará un poquito bo.',
        '📢 @user, comunicado recibido por el departamento correspondiente.',
        '🎓 @user, doctorado honorario en comentarios inesperados.',
        '😂 @user, la conversación tomó otro rumbo.',
        '🧠 @user, información que nadie pidió.',
        '🎭 @user, el guionista merece un aumento.',
        '📖 @user, otro capítulo para las memorias del grupo.',
        '🤖 @user, reiniciando mi sentido común.',
        '💀 @user, el diccionario se declaró en huelga.',
        '🍿 @user, voy preparando el pop.',
        '😂 @user, qué hermoso desastre de conversación.'
    ],

    picante: [
        '🌶️ @user, bajale dos cambios al guion.',
        '🧊 @user, alguien traiga hielo para este chat.',
        '😂 @user, esto es WhatsApp, no Netflix para adultos.',
        '📺 @user, cambió el horario de protección al menor.',
        '🌡️ @user, el chat subió veinte grados.',
        '🤖 @user, activando refrigeración de emergencia.',
        '🧯 @user, apaguen el incendio del teclado.',
        '🎬 @user, esa escena no estaba autorizada.',
        '💀 @user, mis circuitos no estaban preparados.',
        '🍿 @user, comenzó la novela de medianoche.',
        '📢 @user, transmisión picante detectada.',
        '😂 @user, pará que todavía no terminó el horario familiar.',
        '🧉 @user, tomate un mate y calmá el guion.',
        '🎭 @user, el escritor de esta novela perdió el control.',
        '🛰️ @user, temperatura elevada detectada desde el espacio.',
        '🤨 @user, ¿así arranca el episodio de hoy?',
        '🧊 @user, prendan el aire acondicionado.',
        '😂 @user, el autocorrector decidió mirar para otro lado.',
        '📖 @user, ese capítulo no estaba en el libro.',
        '🤖 @user, mi ventilador está trabajando horas extras.',
        '🎙️ @user, recordá que seguimos transmitiendo.',
        '💀 @user, el servidor solicita un cambio de temática.',
        '😂 @user, ni las novelas turcas tienen tanto drama.',
        '📺 @user, próximo episodio después de la publicidad.',
        '🌶️ @user, demasiado condimento para un solo mensaje.'
    ],

    expresiones: [
        '😂 @user, qué giro argumental acaba de dar el chat.',
        '🎙️ @user, seguimos transmitiendo en vivo.',
        '🍿 @user, voy preparando el pop.',
        '📺 @user, este grupo merece su propia serie.',
        '🎬 @user, el guionista está trabajando horas extras.',
        '🤖 @user, conversación inesperada detectada.',
        '📝 @user, interesante aporte al debate.',
        '🎭 @user, hoy tenemos episodio especial.',
        '📢 @user, comunicado recibido correctamente.',
        '😂 @user, nunca falta contenido en este grupo.',
        '🎮 @user, conversación aleatoria desbloqueada.',
        '🛰️ @user, transmisión recibida desde el planeta del caos.',
        '📖 @user, otro capítulo para las memorias del grupo.',
        '🤨 @user, ¿qué pasó en el episodio anterior?',
        '🎪 @user, comenzó el espectáculo.',
        '🎤 @user, continuá con tu declaración.',
        '😂 @user, tenemos material para diez temporadas.',
        '🤖 @user, continuamos con la programación habitual.',
        '📡 @user, señal inesperada recibida.',
        '🧉 @user, acá seguimos tomando mate.'
    ],

    insultos: [
        '😂 @user, se te cayó el diccionario de educación.',
        '🤡 @user, llegó la función principal del circo.',
        '💀 @user, el sentido común pidió licencia.',
        '🧉 @user, tomá un mate y bajale dos cambios.',
        '🇺🇾 @user, pará bo, tampoco era para tanto.',
        '📚 @user, el diccionario necesita mantenimiento.',
        '😂 @user, qué elegancia para expresarte.',
        '🏆 @user, premio al vocabulario más creativo.',
        '🤖 @user, error 404: filtro de lenguaje no encontrado.',
        '📺 @user, esto parece un programa de chimentos.',
        '🎓 @user, graduado en comentarios picantes.',
        '🛒 @user, ese vocabulario parece comprado en Temu.',
        '🧠 @user, el autocorrector presentó su renuncia.',
        '📢 @user, comunicado oficial del ministerio de puteadas.',
        '💸 @user, te voy a cobrar impuestos por cada insulto.',
        '😂 @user, ni un taxista en pleno embotellamiento.',
        '🧯 @user, alguien traiga un extintor para ese teclado.',
        '🎬 @user, cine absoluto pero sin censura.',
        '🤨 @user, ¿y esa violencia lingüística?',
        '📝 @user, anotado para el próximo episodio.',
        '😂 @user, el teclado no tiene la culpa.',
        '📡 @user, detectamos una tormenta de palabras.',
        '💀 @user, la educación se tomó vacaciones.',
        '🚀 @user, ese vocabulario alcanzó velocidad supersónica.',
        '🎪 @user, el espectáculo continúa.'
    ],

    cannabis: [
        '🌿 @user, ¿hoy tenemos clase de botánica?',
        '🪴 @user, apareció el departamento de jardinería.',
        '😂 @user, cambiamos de WhatsApp a un vivero.',
        '📚 @user, abrimos el libro de ciencias naturales.',
        '🌱 @user, conversación vegetal detectada.',
        '🤖 @user, mi especialidad es informática, no jardinería.',
        '📺 @user, comenzó el documental de plantas.',
        '🧉 @user, yo por ahora me quedo con el mate.',
        '🔬 @user, arrancó el laboratorio de botánica.',
        '🎓 @user, inauguramos la clase de ciencias naturales.',
        '🍃 @user, cambio inesperado de temática.',
        '😂 @user, este grupo tiene hasta departamento de agricultura.',
        '📢 @user, transmisión especial de jardinería.',
        '📖 @user, capítulo de plantas desbloqueado.',
        '🎬 @user, el documental de naturaleza acaba de comenzar.',
        '🌿 @user, el chat se puso verde.',
        '🪴 @user, bienvenidos al programa de jardinería.',
        '🤨 @user, interesante tema para un documental.',
        '📡 @user, señal recibida desde el departamento de botánica.',
        '😂 @user, nunca sabemos de qué se va a hablar acá.'
    ],

    sustancias: [
        '🧪 @user, apareció el capítulo de química.',
        '📺 @user, cambiamos a un documental policial.',
        '🔬 @user, ¿hoy tenemos laboratorio?',
        '🤖 @user, esa materia no estaba en mi programación.',
        '📚 @user, conversación de química detectada.',
        '😂 @user, este chat cambia de tema más rápido que un noticiero.',
        '🎬 @user, comenzó otro documental.',
        '📢 @user, transmisión especial de ciencias.',
        '📰 @user, nuevo tema para el noticiero.',
        '🎓 @user, inauguramos la clase de química.',
        '📖 @user, página nueva en el diccionario.',
        '🧠 @user, mi base de datos acaba de cambiar de materia.',
        '📡 @user, detectamos un cambio inesperado de temática.',
        '🤨 @user, interesante elección de tema.',
        '🍿 @user, comenzó el documental de la noche.',
        '🧉 @user, mejor seguimos con el mate.',
        '🔎 @user, para ese tema mejor información confiable.',
        '😂 @user, este grupo tiene más materias que un liceo.',
        '🤖 @user, modo documental activado.',
        '🎭 @user, otro giro inesperado del guion.'
    ],

    drogas: [
        '🧪 @user, el chat acaba de cambiar a química avanzada.',
        '🔬 @user, inauguramos el laboratorio de ciencias.',
        '📚 @user, abrimos la enciclopedia de sustancias.',
        '🤖 @user, soy un bot de WhatsApp, no una farmacia.',
        '📺 @user, empezó Discovery Channel.',
        '📰 @user, tenemos nuevo tema para el noticiero.',
        '🎬 @user, arrancó el documental científico.',
        '🧠 @user, mi base de datos cambió de materia.',
        '🎓 @user, clase de química avanzada desbloqueada.',
        '📡 @user, transmisión especial recibida.',
        '🤨 @user, interesante tema de conversación.',
        '🧉 @user, yo sigo con mi mate.',
        '😂 @user, este grupo tiene un programa para cada tema.',
        '📖 @user, otro capítulo de la enciclopedia.',
        '🤖 @user, modo científico activado.',
        '🔎 @user, para ese tema conviene consultar fuentes confiables.',
        '📢 @user, comunicado del departamento de ciencias.',
        '🍿 @user, empezó el documental de hoy.',
        '🎭 @user, el guion acaba de cambiar.',
        '🛰️ @user, cambio de temática detectado.'
    ]
}

// ============================================================
// 🎲 REMATES ALEATORIOS
// ============================================================

const REMATES = [
    '',
    '',
    '',
    'JAJAJAJA.',
    'Cine absoluto. 🚬',
    'No puede ser. 😂',
    'Qué personaje. 😂',
    'Se picó el chat.',
    'Seguimos informando.',
    'Fin del comunicado.',
    'Continuamos con la programación.',
    'Procedo a tomar mate. 🧉',
    'Otro día normal en este grupo.',
    'No estaba preparado para esto.',
    'El servidor sobrevivió de milagro.',
    'Qué nivel, señores.',
    'Bueno, seguimos.',
    'Momento histórico.',
    'Archívese el comunicado.',
    'Esto merece un capítulo aparte.'
]

// ============================================================
// 🛠️ UTILIDADES
// ============================================================

function debug(...args) {
    if (CONFIG.debug) {
        console.log('[DESCANSO-V3]', ...args)
    }
}

function elegir(lista) {
    return lista[randomInt(lista.length)]
}

function guardar(mapa, clave, valor, max) {
    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > max) {
        mapa.delete(
            mapa.keys().next().value
        )
    }
}

// ============================================================
// 🔤 NORMALIZACIÓN
// ============================================================

function normalizarBase(texto) {
    return String(texto || '')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[\u200B-\u200F\uFEFF]/g, '')
        .toLowerCase()
}

function normalizar(texto) {
    return normalizarBase(texto)
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// 🔎 DETECTAR PALABRAS ALARGADAS
//
// putaaaa   → puta
// putoooo   → puto
// putazoooo → putazo
// pijaaaa   → pija
// porrooooo → porro
// ============================================================

function reducirAlargadas(texto) {
    return texto.replace(
        /([a-z])\1{2,}/g,
        '$1'
    )
}

function reducirRepeticiones(texto) {
    return texto.replace(
        /([a-z])\1+/g,
        '$1'
    )
}

// ============================================================
// 🕵️ NORMALIZAR TEXTO CAMUFLADO
// ============================================================

const LEET = {
    '0': 'o',
    '1': 'i',
    '2': 'z',
    '3': 'e',
    '4': 'a',
    '5': 's',
    '6': 'g',
    '7': 't',
    '8': 'b',
    '9': 'g',
    '@': 'a',
    '$': 's',
    '!': 'i'
}

function normalizarCamuflado(texto) {
    let limpio = normalizarBase(texto)

    // Solo transformar caracteres dentro
    // de palabras que contienen letras.

    limpio = limpio.replace(
        /[a-z0-9@$!]+/g,
        palabra => {
            if (!/[a-z]/.test(palabra)) {
                return palabra
            }

            return palabra.replace(
                /[0-9@$!]/g,
                caracter => LEET[caracter] || caracter
            )
        }
    )

    return normalizar(limpio)
}

// ============================================================
// 👤 IDENTIDADES PN / LID
// ============================================================

function normalizarJid(value) {
    const jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function obtenerAutor(m) {
    const key = m.key || {}

    return (
        normalizarJid(key.participant) ||
        normalizarJid(m.sender) ||
        normalizarJid(key.participantAlt)
    )
}

// ============================================================
// 📝 EXTRAER TEXTO
// ============================================================

function obtenerTexto(m) {
    const msg = m.msg || {}
    const message = m.message || {}

    const candidatos = [
        m.text,
        msg.text,
        msg.caption,
        message.conversation,
        (message.extendedTextMessage || {}).text,
        (message.imageMessage || {}).caption,
        (message.videoMessage || {}).caption,
        (message.documentMessage || {}).caption
    ]

    for (const texto of candidatos) {
        if (
            typeof texto === 'string' &&
            texto.trim()
        ) {
            return texto.slice(
                0,
                CONFIG.maxTexto
            )
        }
    }

    return ''
}

// ============================================================
// 🚫 IGNORAR COMANDOS
// ============================================================

function esComando(texto) {
    if (!CONFIG.ignorarComandos) {
        return false
    }

    const contenido = texto.trim()

    if (global.prefix instanceof RegExp) {
        const regex = new RegExp(
            global.prefix.source,
            global.prefix.flags.replace(/[gy]/g, '')
        )

        const match = regex.exec(contenido)

        if (
            match &&
            match.index === 0 &&
            match[0].length
        ) {
            return true
        }
    }

    return /^[.!/#]\s*[a-záéíóúñ]/i.test(
        contenido
    )
}

// ============================================================
// 🛡️ PROTEGER CONVERSACIONES SERIAS
// ============================================================

function necesitaAyuda(texto) {
    if (!CONFIG.protegerConversacionesSerias) {
        return false
    }

    const limpio = normalizar(texto)

    const expresiones = [
        'sobredosis',
        'intoxicacion',
        'ambulancia',
        'emergencia',
        'urgencia',
        'no respira',
        'no puedo respirar',
        'no despierta',
        'perdio el conocimiento',
        'convulsiones',
        'ayuda urgente',
        'necesito ayuda',
        'me quiero morir',
        'me quiero matar',
        'suicidio',
        'suicidarme',
        'dejar de consumir',
        'dejar las drogas',
        'dejar de drogarme',
        'adiccion',
        'abstinencia',
        'rehabilitacion',
        'abuso sexual',
        'violacion',
        'me violaron',
        'me abusaron',
        'me acosaron',
        'medicamento',
        'medicamentos',
        'medicacion',
        'tratamiento',
        'receta medica',
        'me recetaron',
        'me receto',
        'mi medico',
        'mi doctora',
        'dosis recetada',
        'discriminacion',
        'homofobia',
        'acoso',
        'bullying',
        'soy gay',
        'es gay',
        'salir del armario',
        'orientacion sexual',
        'educacion sexual',
        'identidad sexual',
        'me amenazo',
        'me amenazaron',
        'violencia domestica',
        'violencia sexual',
        'efectos secundarios',
        'contraindicaciones'
    ]

    return expresiones.some(
        frase => (
            ' ' + limpio + ' '
        ).includes(
            ' ' + frase + ' '
        )
    )
}

// ============================================================
// ⚡ PREPARAR DICCIONARIOS
// ============================================================

const DICCIONARIO = new Map()
const ALARGADAS = new Map()
const CAMUFLADAS = []

for (const categoria of Object.keys(PALABRAS)) {
    for (const entrada of PALABRAS[categoria]) {

        const palabra = normalizar(entrada)

        if (!palabra) continue

        if (!DICCIONARIO.has(palabra)) {
            DICCIONARIO.set(
                palabra,
                categoria
            )
        }

        // Diccionario de palabras alargadas.

        if (
            palabra.length >= 3 &&
            !palabra.includes(' ')
        ) {
            const reducida =
                reducirRepeticiones(palabra)

            if (!ALARGADAS.has(reducida)) {
                ALARGADAS.set(
                    reducida,
                    {
                        palabra,
                        categoria
                    }
                )
            }
        }
    }
}

// ============================================================
// 🔍 DETECTOR DE PALABRAS COMPLETAS
// ============================================================

const patrones = [...DICCIONARIO.keys()]
    .sort((a, b) => b.length - a.length)
    .map(
        palabra => palabra.replace(
            /\s+/g,
            '\\s+'
        )
    )

const DETECTOR = new RegExp(
    '(?:^|\\s)(' +
    patrones.join('|') +
    ')(?=\\s|$)',
    'gi'
)

// ============================================================
// 🕵️ PREPARAR PALABRAS SEPARADAS
//
// Detecta:
// p.u.t.a
// p u t a
// p-u-t-o
// p_i_j_a
// p*u*t*a
// ============================================================

const PRIORITARIAS = [
    'puta',
    'putas',
    'puto',
    'putos',
    'putaza',
    'putazo',
    'putazas',
    'putazos',
    'putita',
    'putito',
    'putisima',
    'putisimo',
    'pija',
    'verga',
    'pito',
    'concha',
    'culo',
    'orto',
    'trolo',
    'trola',
    'gay',
    'coger',
    'cojer',
    'garchar',
    'follar',
    'porno',
    'hentai',
    'pajero',
    'pajera',
    'mierda',
    'pelotudo',
    'pelotuda',
    'boludo',
    'boluda',
    'marihuana',
    'cocaina',
    'porro',
    'faso',
    'merca',
    'falopa',
    'heroina',
    'ketamina',
    'extasis',
    'fentanilo',
    'droga',
    'drogas',
    'tusi',
    'crack'
]

for (const palabra of PRIORITARIAS) {

    const categoria =
        DICCIONARIO.get(palabra)

    if (!categoria) continue

    const patron = palabra
        .split('')
        .join('[\\s._*\\-~|]{0,3}')

    CAMUFLADAS.push({
        palabra,
        categoria,

        regex: new RegExp(
            '(?:^|[^a-z0-9])' +
            patron +
            '(?=$|[^a-z0-9])',
            'i'
        )
    })
}

// ============================================================
// 🔐 VARIANTES CENSURADAS
// ============================================================

const CENSURADAS = [
    {
        regex: /(?:^|[^a-z])p[*#_]t[a](?=$|[^a-z])/i,
        palabra: 'puta'
    },
    {
        regex: /(?:^|[^a-z])p[*#_]t[o](?=$|[^a-z])/i,
        palabra: 'puto'
    },
    {
        regex: /(?:^|[^a-z])p[*#_]taza(?=$|[^a-z])/i,
        palabra: 'putaza'
    },
    {
        regex: /(?:^|[^a-z])p[*#_]tazo(?=$|[^a-z])/i,
        palabra: 'putazo'
    },
    {
        regex: /(?:^|[^a-z])p[*#_]ja(?=$|[^a-z])/i,
        palabra: 'pija'
    },
    {
        regex: /(?:^|[^a-z])v[*#_]rga(?=$|[^a-z])/i,
        palabra: 'verga'
    },
    {
        regex: /(?:^|[^a-z])c[*#_]lo(?=$|[^a-z])/i,
        palabra: 'culo'
    },
    {
        regex: /(?:^|[^a-z])c[*#_]ncha(?=$|[^a-z])/i,
        palabra: 'concha'
    },
    {
        regex: /(?:^|[^a-z])m[*#_]erda(?=$|[^a-z])/i,
        palabra: 'mierda'
    },
    {
        regex: /(?:^|[^a-z])tr[*#_]lo(?=$|[^a-z])/i,
        palabra: 'trolo'
    },
    {
        regex: /(?:^|[^a-z])p[*#_]rro(?=$|[^a-z])/i,
        palabra: 'porro'
    },
    {
        regex: /(?:^|[^a-z])f[*#_]lopa(?=$|[^a-z])/i,
        palabra: 'falopa'
    }
]

// ============================================================
// 🔎 DETECTOR PRINCIPAL
// ============================================================

function detectar(texto) {
    const encontrados = new Map()

    function agregar(palabra, categoria) {
        if (!palabra || !categoria) return

        if (!encontrados.has(palabra)) {
            encontrados.set(
                palabra,
                {
                    palabra,
                    categoria
                }
            )
        }
    }

    function buscarNormal(contenido) {
        DETECTOR.lastIndex = 0

        let match

        while (
            (match = DETECTOR.exec(contenido)) !== null
        ) {
            const palabra = match[1]

            agregar(
                palabra,
                DICCIONARIO.get(palabra)
            )
        }

        DETECTOR.lastIndex = 0
    }

    const limpio = normalizar(texto)

    // 1. Palabras normales.

    buscarNormal(limpio)

    // 2. Palabras alargadas.

    if (CONFIG.detectarAlargadas) {

        const reducido =
            reducirAlargadas(limpio)

        buscarNormal(reducido)

        for (const token of limpio.split(' ')) {

            if (!/([a-z])\1/.test(token)) {
                continue
            }

            const clave =
                reducirRepeticiones(token)

            const resultado =
                ALARGADAS.get(clave)

            if (resultado) {
                agregar(
                    resultado.palabra,
                    resultado.categoria
                )
            }
        }
    }

    // 3. Palabras con números y símbolos.

    if (CONFIG.detectarCamufladas) {

        const camuflado =
            normalizarCamuflado(texto)

        buscarNormal(camuflado)

        if (CONFIG.detectarAlargadas) {
            buscarNormal(
                reducirAlargadas(camuflado)
            )
        }

        const original =
            normalizarBase(texto)

        // 4. Palabras separadas.

        for (const item of CAMUFLADAS) {
            if (item.regex.test(original)) {
                agregar(
                    item.palabra,
                    item.categoria
                )
            }
        }

        // 5. Palabras censuradas.

        for (const item of CENSURADAS) {
            if (item.regex.test(original)) {
                agregar(
                    item.palabra,
                    DICCIONARIO.get(item.palabra)
                )
            }
        }
    }

    return [...encontrados.values()]
}

// ============================================================
// 🎲 RESPUESTAS SIN REPETICIÓN CONSECUTIVA
// ============================================================

function obtenerFrase(chat, categoria) {

    const lista =
        FRASES[categoria] ||
        FRASES.insultos

    const anterior =
        memoria.frases.get(chat)

    const disponibles = lista.filter(
        frase => frase !== anterior
    )

    const frase = elegir(
        disponibles.length
            ? disponibles
            : lista
    )

    guardar(
        memoria.frases,
        chat,
        frase,
        CONFIG.maxGrupos
    )

    return frase
}

// ============================================================
// 😂 CREAR RESPUESTA FINAL
// ============================================================

function crearRespuesta(
    chat,
    autor,
    resultado
) {
    const mencion =
        '@' + autor.split('@')[0]

    let respuesta = obtenerFrase(
        chat,
        resultado.categoria
    ).replace(
        /@user/g,
        mencion
    )

    // Remates aleatorios.
    // Se mantienen mensajes cortos.

    if (randomInt(100) < 25) {

        const remate = elegir(REMATES)

        if (remate) {
            respuesta += '\n\n_' + remate + '_'
        }
    }

    return respuesta
}

// ============================================================
// 🛡️ EVITAR DUPLICADOS
// ============================================================

function mensajeProcesado(m) {

    const key = m.key || {}
    const id = key.id || m.id

    if (!id) return true

    const clave = `${m.chat}:${id}`

    if (memoria.procesados.has(clave)) {
        return true
    }

    memoria.procesados.add(clave)

    while (
        memoria.procesados.size >
        CONFIG.maxProcesados
    ) {
        memoria.procesados.delete(
            memoria.procesados.values().next().value
        )
    }

    return false
}

// ============================================================
// 🚫 RESPETAR GRUPOS BLOQUEADOS
// ============================================================

function grupoBloqueado(id) {

    if (!global.db || !global.db.data) {
        return false
    }

    const chats = global.db.data.chats

    if (!chats) return false

    const chat = chats[id]

    return Boolean(
        chat && chat.isBanned
    )
}

// ============================================================
// 🤖 EJECUCIÓN AUTOMÁTICA
// ============================================================

async function ejecutarDescanso(m, conn) {

    try {

        if (!m || !conn) return

        if (
            typeof conn.sendMessage !== 'function'
        ) return

        // Exclusivamente grupos.

        if (
            typeof m.chat !== 'string' ||
            !m.chat.endsWith('@g.us')
        ) return

        const key = m.key || {}

        // Ignorar mensajes del bot.

        if (
            m.fromMe ||
            key.fromMe ||
            m.isBaileys
        ) return

        // Ignorar eventos del sistema.

        if (
            Number(m.messageStubType) > 0
        ) return

        // Respetar grupos bloqueados.

        if (grupoBloqueado(m.chat)) return

        // Extraer texto.

        const texto =
            obtenerTexto(m).trim()

        if (!texto) return

        // No interferir con otros plugins.

        if (esComando(texto)) return

        // No bromear ante situaciones serias.

        if (necesitaAyuda(texto)) return

        // Detectar palabras.

        const resultados = detectar(texto)

        if (!resultados.length) return

        // Identidad real del participante.

        const autor = obtenerAutor(m)

        if (!autor) return

        // Evitar respuestas duplicadas.

        if (mensajeProcesado(m)) return

        // Priorizar respuestas neutrales cuando
        // aparecen expresiones de orientación.

        const neutrales = resultados.filter(
            item => item.categoria === 'expresiones'
        )

        const resultado = elegir(
            neutrales.length
                ? neutrales
                : resultados
        )

        // Crear respuesta.

        const respuesta = crearRespuesta(
            m.chat,
            autor,
            resultado
        )

        debug(
            'Categorías detectadas:',
            resultados.map(
                item => item.categoria
            )
        )

        // Una sola respuesta por mensaje.
        //
        // Sin cooldown.
        // Sin excluir owners.
        // Sin excluir administradores.
        // Sin depender de .juegos.

        await conn.sendMessage(
            m.chat,
            {
                text: respuesta,
                mentions: [autor]
            },
            {
                quoted: m
            }
        )

    } catch (error) {
        debug(
            'Error automático:',
            error.message
        )
    }
}

// ============================================================
// ⚙️ HANDLER SIN COMANDOS
// ============================================================

const handler = async () => {}

// ============================================================
// 🔄 EVENTO AUTOMÁTICO
// ============================================================

handler.all = async function (m, extra = {}) {

    const conn = extra.conn || this

    await ejecutarDescanso(
        m,
        conn
    )
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.command = /(?!)/
handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
