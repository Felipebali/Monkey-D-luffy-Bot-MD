/** plugins/acciones.js | WHATSAPP-BOT — ACCIONES V9.0 SOCIAL
 * Node.js 24 · Baileys ESM · 12 acciones · 600 frases
 * Grupo, .juegos, menciones visibles, cooldown y venganza.
 */
import {randomInt} from 'node:crypto'
import {LRUCache} from 'lru-cache'
const CONFIG={usuario:5000,grupo:2000,objetivo:10000,aviso:15000,error:60000,duplicado:120000,
  venganza:60000,envio:15000,timeoutIdentidad:1500,timeoutMetadata:5000,
  maxConcurrent:3,maxPendientes:30,maxPorGrupo:3,maxEspera:30000,
  menuCooldown:10000,ayudaCooldown:15000}
const REGISTRO=Symbol.for('whatsapp-bot.acciones.v90')
const ttl=(max,ms)=>new LRUCache({max,ttl:ms})
if(!globalThis[REGISTRO])globalThis[REGISTRO]={
  usuarios:ttl(10000,CONFIG.usuario),grupos:ttl(5000,CONFIG.grupo),objetivos:ttl(10000,CONFIG.objetivo),
  avisos:ttl(5000,CONFIG.aviso),mensajes:ttl(15000,CONFIG.duplicado),historial:ttl(1500,7*86400000),
  errores:ttl(100,CONFIG.error),venganzas:ttl(6000,CONFIG.venganza),menus:ttl(5000,CONFIG.menuCooldown),
  ayudas:ttl(5000,CONFIG.ayudaCooldown),metadata:ttl(250,15000),mapeo:ttl(5000,15*60000),
  sinMapeo:ttl(5000,30000),consultas:new Map(),activos:new Set(),queue:[],timer:null
}
const mem=globalThis[REGISTRO]
const acciones = {

    // 👊 PEGAR

    pegar: [
        '👊 @USER le declaró la guerra de almohadas a @TARGET. 💥',
        '🥊 @USER retó a @TARGET a un combate imaginario.',
        '💢 @USER sorprendió a @TARGET en una batalla de película.',
        '😂 @USER y @TARGET terminaron en una pelea de almohadas.',
        '🎮 @USER derrotó a @TARGET en una pelea virtual.',
        '🤣 @USER lanzó un golpe de película y @TARGET quedó sorprendido.',
        '💥 @USER protagonizó una escena de acción con @TARGET.',
        '🥋 @USER desafió a @TARGET a un duelo de artes marciales.',
        '🎬 @USER y @TARGET grabaron la pelea más dramática del grupo.',
        '😂 @USER ganó la pelea imaginaria contra @TARGET.',
        '🥊 @USER y @TARGET entraron al ring de almohadas.',
        '🎮 @USER lanzó un ataque de videojuego y @TARGET activó el escudo.',
        '🍿 @USER y @TARGET estrenaron una película de acción.',
        '😂 @TARGET esquivó el ataque imaginario de @USER.',
        '🏆 @USER y @TARGET empataron en un duelo de caricatura.',
        '💫 @USER lanzó un golpe de utilería y @TARGET hizo una actuación épica.'
    ],

    // 🖐️ CACHETEAR

    cachetear: [
        '🖐️ @USER le dio un cachetazo de broma a @TARGET. 😂',
        '🎭 @USER y @TARGET protagonizaron una escena de novela.',
        '😳 @USER sorprendió a @TARGET con una actuación dramática.',
        '🎬 @USER pidió repetir la escena con @TARGET.',
        '🤣 @USER hizo una broma teatral y @TARGET quedó sin palabras.',
        '🎭 @USER convirtió el chat en una telenovela con @TARGET.',
        '😂 @USER y @TARGET se llevaron el premio a la escena más dramática.',
        '🖐️ @USER hizo una actuación de película junto a @TARGET.',
        '🎬 @USER ensayó un cachetazo de utilería con @TARGET.',
        '🍿 @USER y @TARGET protagonizaron el capítulo más dramático.',
        '😂 @TARGET pidió otro ensayo de la escena con @USER.',
        '🏆 @USER y @TARGET ganaron un premio por exagerar la actuación.',
        '🎭 @USER hizo un gesto teatral y @TARGET respondió con un aplauso.',
        '🤣 @USER y @TARGET convirtieron la escena en una comedia.',
        '🎥 @USER improvisó un drama y @TARGET pidió un corte.',
        '✨ @TARGET se robó el espectáculo en la actuación de @USER.'
    ],

    // 😂 NALGEAR

    nalgear: [
        '😂 @USER le hizo una broma inesperada a @TARGET.',
        '🏃💨 @USER hizo una travesura y salió corriendo de @TARGET.',
        '🤣 @USER sorprendió a @TARGET con una broma de película.',
        '😈 @USER preparó una travesura para @TARGET.',
        '🎭 @USER y @TARGET protagonizaron una escena cómica.',
        '😂 @TARGET no esperaba semejante ocurrencia de @USER.',
        '🤣 @USER hizo una broma y terminó riéndose con @TARGET.',
        '🏃 @USER escapó antes de que @TARGET pudiera responder.',
        '🎭 @USER le propuso a @TARGET una escena de comedia absurda.',
        '😂 @TARGET descubrió la travesura imaginaria de @USER.',
        '🎮 @USER y @TARGET activaron el modo bromas del videojuego.',
        '🍿 @USER y @TARGET protagonizaron una comedia de enredos.',
        '🤣 @USER preparó una broma y @TARGET le ganó de mano.',
        '🎬 @TARGET improvisó un final inesperado para la escena de @USER.',
        '🏆 @USER y @TARGET compitieron por el premio a la mejor broma.',
        '😅 @USER lanzó una ocurrencia y @TARGET no paró de reír.'
    ],

    // 👉 EMPUJAR

    empujar: [
        '👉 @USER empujó suavemente a @TARGET en una escena de comedia.',
        '💨 @USER hizo que @TARGET diera un paso hacia atrás.',
        '😂 @USER sorprendió a @TARGET con un empujoncito de broma.',
        '🌀 @USER y @TARGET compitieron por mantener el equilibrio.',
        '🎬 @USER protagonizó una escena de acción con @TARGET.',
        '🤣 @USER intentó mover a @TARGET, pero no pudo.',
        '💨 @TARGET esquivó la broma de @USER.',
        '😂 @USER y @TARGET terminaron riéndose de la escena.',
        '🎮 @USER y @TARGET jugaron una partida de equilibrio virtual.',
        '😂 @TARGET esquivó el empujón de caricatura de @USER.',
        '🎬 @USER y @TARGET ensayaron una caída de utilería.',
        '🌀 @USER retó a @TARGET a mantener el equilibrio imaginario.',
        '🏆 @TARGET ganó el desafío virtual de @USER.',
        '🤣 @USER y @TARGET terminaron haciendo una coreografía improvisada.',
        '💨 @USER intentó mover a @TARGET en un videojuego, pero tenía escudo.',
        '🍿 @USER y @TARGET protagonizaron una escena de comedia física.'
    ],

    // 🦷 MORDER

    morder: [
        '🦷 @USER retó a @TARGET a un duelo de dinosaurios de juguete.',
        '😂 @USER y @TARGET ensayaron una mordida de caricatura.',
        '🐶 @USER hizo de perrito de película junto a @TARGET.',
        '🎬 @USER y @TARGET grabaron una comedia de vampiros.',
        '🤣 @TARGET esquivó la mordida imaginaria de @USER.',
        '🦖 @USER interpretó un dinosaurio y @TARGET se rio.',
        '🎭 @USER y @TARGET protagonizaron una escena de monstruos.',
        '🍿 @TARGET pidió repetir la escena de @USER.',
        '🎮 @USER intentó una mordida virtual y @TARGET activó su escudo.',
        '😂 @USER y @TARGET terminaron en una batalla de peluches.',
        '🧛 @USER ensayó su papel de vampiro con @TARGET.',
        '🐉 @TARGET venció al dragón imaginario de @USER.',
        '🏆 @USER y @TARGET ganaron el premio a la mejor comedia.',
        '🦷 @USER mostró su dentadura de utilería a @TARGET.',
        '😅 @USER improvisó un susto de dinosaurio para @TARGET.',
        '🎥 @USER y @TARGET estrenaron una escena de fantasía.'
    ],

    // 🦵 PATEAR

    patear: [
        '🦵 @USER retó a @TARGET a un duelo de caricatura.',
        '⚽ @USER y @TARGET jugaron un partido imaginario.',
        '🎬 @USER ensayó una patada de utilería con @TARGET.',
        '😂 @TARGET esquivó el movimiento de película de @USER.',
        '🎮 @USER lanzó una patada virtual y @TARGET activó el escudo.',
        '🥋 @USER y @TARGET protagonizaron una comedia marcial.',
        '🤣 @USER y @TARGET terminaron pateando una pelota invisible.',
        '🏆 @TARGET ganó el duelo de videojuego contra @USER.',
        '🍿 @USER y @TARGET grabaron una escena de acción.',
        '⚽ @TARGET atajó el penal imaginario de @USER.',
        '🎭 @USER y @TARGET ensayaron una coreografía cómica.',
        '😂 @USER falló la patada virtual y @TARGET se rio.',
        '💫 @USER hizo un movimiento de caricatura junto a @TARGET.',
        '🎥 @TARGET dirigió la escena de artes marciales de @USER.',
        '🤣 @USER y @TARGET improvisaron una película de fútbol.',
        '🥋 @USER y @TARGET empataron en un combate virtual.'
    ],

    // 👻 ASUSTAR

    asustar: [
        '👻 @USER apareció como fantasma de caricatura y @TARGET pidió otro episodio.',
        '🎃 @USER y @TARGET montaron una escena de Halloween.',
        '😂 @TARGET descubrió el disfraz de fantasma de @USER.',
        '🎬 @USER improvisó un susto de utilería con @TARGET.',
        '🦇 @USER y @TARGET estrenaron una comedia de monstruos.',
        '🎮 @TARGET desactivó el modo susto virtual de @USER.',
        '🤣 @USER hizo un «¡buuu!» imaginario y @TARGET respondió con otro.',
        '🍿 @USER y @TARGET convirtieron una película de terror en comedia.'
    ],

    // 🤣 COSQUILLAS

    cosquillas: [
        '🤣 @USER lanzó un ataque de cosquillas virtuales a @TARGET.',
        '😂 @USER y @TARGET compitieron por hacer reír al otro.',
        '🎮 @TARGET activó el escudo anticosquillas contra @USER.',
        '🪶 @USER y @TARGET jugaron con plumas imaginarias.',
        '🎭 @USER retó a @TARGET a una competencia de caras serias.',
        '😹 @TARGET ganó el desafío de la risa de @USER.',
        '🎬 @USER y @TARGET ensayaron una escena de cosquillas de caricatura.',
        '🏆 @USER y @TARGET compartieron el trofeo a la mejor carcajada.'
    ],

    // 🏃 PERSEGUIR

    perseguir: [
        '🏃 @USER desafió a @TARGET a una carrera virtual.',
        '💨 @TARGET adelantó al avatar de @USER en la última curva.',
        '🎮 @USER y @TARGET jugaron una persecución de arcade.',
        '😂 @USER tomó un atajo imaginario y @TARGET llegó primero.',
        '🏁 @USER y @TARGET cruzaron la meta de una carrera de dibujos animados.',
        '🎬 @USER y @TARGET actuaron una persecución cómica de película.',
        '🛼 @TARGET retó a @USER a una vuelta virtual de patines.',
        '🏆 @USER y @TARGET compartieron el podio del circuito ficticio.'
    ],

    // 💨 ESQUIVAR

    esquivar: [
        '💨 @USER esquivó el ataque de almohada imaginario de @TARGET.',
        '🎮 @USER y @TARGET compitieron en un juego de reflejos.',
        '😂 @TARGET lanzó una pelota de utilería y @USER la esquivó.',
        '🌀 @USER hizo una pirueta virtual frente a @TARGET.',
        '🥋 @USER y @TARGET ensayaron una coreografía de esquives.',
        '🏆 @USER superó el circuito de obstáculos ficticio de @TARGET.',
        '🎬 @TARGET pidió cámara lenta para el esquive de película de @USER.',
        '🎯 @USER evitó los obstáculos de caricatura que preparó @TARGET.'
    ],

    // 👏 APLAUDIR

    aplaudir: [
        '👏 @USER dedicó una ovación virtual a @TARGET.',
        '🏆 @USER entregó a @TARGET un premio imaginario por su actuación.',
        '🎭 @USER aplaudió la entrada triunfal de @TARGET.',
        '🎉 @USER y @TARGET celebraron un pequeño logro del chat.',
        '✨ @USER encendió un reflector de utilería para @TARGET.',
        '🎬 @USER le dio a @TARGET cinco estrellas por su actuación de película.',
        '🥳 @USER organizó un festejo imaginario para @TARGET.',
        '🌟 @USER levantó un cartel de aplausos virtuales para @TARGET.'
    ],

    // 😜 TROLEAR

    trolear: [
        '😜 @USER le propuso a @TARGET una broma de caricatura.',
        '🎮 @TARGET descubrió el truco ficticio de @USER en el videojuego.',
        '😂 @USER y @TARGET intercambiaron chistes de película.',
        '🎭 @USER improvisó una escena de enredos con @TARGET.',
        '🤣 @TARGET se adelantó al chiste imaginario de @USER.',
        '🃏 @USER y @TARGET jugaron con cartas de broma virtuales.',
        '🎬 @TARGET dirigió la comedia de trucos de @USER.',
        '🏆 @USER y @TARGET empataron en un torneo de ocurrencias.'
    ]
}

// ============================================================
// 🌬️ FRASES SIN OBJETIVO
// ============================================================

const sinObjetivo = {

    pegar: [
        '👊 @USER lanzó un golpe al aire. 😂',
        '🥊 @USER entrenó contra un enemigo invisible.',
        '💥 @USER perdió una pelea imaginaria.',
        '🤣 @USER desafió al aire y el aire ganó.',
        '🎮 @USER practicó combos contra un rival invisible.',
        '🥊 @USER terminó entrenando con una almohada.'
    ],

    cachetear: [
        '🖐️ @USER quiso cachetear al aire. 😭',
        '🎭 @USER actuó una escena dramática en solitario.',
        '😂 @USER buscó compañía para su telenovela.',
        '🎬 @USER ensayó una escena sin público.',
        '🎭 @USER pidió un reparto para su próxima novela.',
        '🍿 @USER preparó una escena, pero faltó el elenco.'
    ],

    nalgear: [
        '😂 @USER preparó una broma, pero no había nadie.',
        '🤣 @USER se quedó sin compañero para la travesura.',
        '😈 @USER buscó a alguien para hacerle una broma.',
        '🎭 @USER terminó haciendo su actuación en solitario.',
        '🎬 @USER ensayó una broma para una comedia.',
        '😂 @USER se quedó con la ocurrencia guardada.'
    ],

    empujar: [
        '👉 @USER empujó el aire. 💨',
        '😂 @USER intentó mover una pared invisible.',
        '🌀 @USER hizo un movimiento y no movió a nadie.',
        '🤣 @USER perdió contra una fuerza invisible.',
        '🎮 @USER intentó mover un objeto invisible.',
        '🌀 @USER practicó equilibrio sin rival.'
    ],

    morder: [
        '🦷 @USER intentó morder el aire.',
        '🦖 @USER ensayó su rugido de dinosaurio.',
        '😂 @USER buscó un peluche para su comedia.',
        '🎭 @USER hizo una actuación de vampiro en solitario.',
        '🐶 @USER se quedó practicando su papel de perrito.',
        '🍿 @USER se comió las palomitas durante el ensayo.'
    ],

    patear: [
        '⚽ @USER pateó una pelota imaginaria.',
        '😂 @USER falló un penal contra el aire.',
        '🎮 @USER entrenó en modo solitario.',
        '🦵 @USER ensayó una patada de caricatura.',
        '🍿 @USER grabó una escena deportiva sin rival.',
        '🤣 @USER perdió contra una pelota invisible.'
    ],

    asustar: [
        '👻 @USER le dijo «¡buuu!» a una silla vacía.',
        '🎃 @USER ensayó su papel de fantasma sin público.',
        '😂 @USER se quedó esperando a un monstruo imaginario.',
        '🎬 @USER preparó una película de terror sin reparto.',
        '🦇 @USER practicó su actuación de murciélago.',
        '🍿 @USER terminó mirando su propia comedia de terror.'
    ],

    cosquillas: [
        '🤣 @USER organizó un torneo de carcajadas sin rivales.',
        '😂 @USER hizo reír a una almohada imaginaria.',
        '🪶 @USER agitó una pluma de utilería al aire.',
        '🎮 @USER activó el modo risas en solitario.',
        '🎭 @USER ensayó una escena de comedia sin público.',
        '😹 @USER buscó un rival para su concurso de caras serias.'
    ],

    perseguir: [
        '🏃 @USER corrió una vuelta imaginaria sin contrincantes.',
        '💨 @USER perdió una carrera contra el viento de caricatura.',
        '🎮 @USER practicó una pista virtual en solitario.',
        '🏁 @USER cruzó la meta de un circuito invisible.',
        '😂 @USER hizo una salida de película sin rival.',
        '🎬 @USER ensayó una persecución con una nube de utilería.'
    ],

    esquivar: [
        '💨 @USER esquivó una pelota invisible.',
        '🎮 @USER practicó reflejos en un circuito virtual.',
        '😂 @USER hizo una pirueta para evitar el aire.',
        '🌀 @USER ensayó una vuelta de caricatura sin público.',
        '🎯 @USER terminó un circuito imaginario de obstáculos.',
        '🎬 @USER grabó una escena de cámara lenta en solitario.'
    ],

    aplaudir: [
        '👏 @USER aplaudió al público invisible.',
        '🎭 @USER ensayó una ovación en solitario.',
        '🎉 @USER abrió un festival imaginario sin invitados.',
        '🏆 @USER preparó una copa de utilería para su espectáculo.',
        '🌟 @USER levantó un cartel de aplausos al aire.',
        '🥳 @USER celebró el estreno de su propia película ficticia.'
    ],

    trolear: [
        '😜 @USER ensayó un chiste para una silla vacía.',
        '😂 @USER preparó un truco de caricatura sin público.',
        '🎮 @USER activó el modo bromas en solitario.',
        '🎭 @USER protagonizó una comedia de enredos sin reparto.',
        '🃏 @USER barajó cartas imaginarias para su espectáculo.',
        '🤣 @USER guardó su mejor chiste para otra ocasión.'
    ]
}

// ============================================================
// 😅 FRASES PARA UNO MISMO
// ============================================================

const aSiMismo = {

    pegar: [
        '👊 @USER perdió un combate contra sí mismo. 😂',
        '🥊 @USER se retó a un duelo y terminó empatando.',
        '🤣 @USER descubrió que su propio rival era él mismo.',
        '🎮 @USER jugó contra su propio personaje y empató.',
        '🏆 @USER ganó un combate de almohadas en solitario.'
    ],

    cachetear: [
        '🖐️ @USER protagonizó una escena dramática en solitario.',
        '🎭 @USER se convirtió en protagonista de su propia novela.',
        '😂 @USER ensayó una escena frente al espejo.',
        '🎬 @USER hizo de protagonista y extra a la vez.',
        '🍿 @USER recibió un premio por su monólogo dramático.'
    ],

    nalgear: [
        '🤣 @USER preparó una travesura y terminó riéndose solo.',
        '😂 @USER se quedó sin compañero para la broma.',
        '🎭 @USER hizo una escena cómica consigo mismo.',
        '🎭 @USER escribió y protagonizó su propia comedia.',
        '😂 @USER se rio de su propia ocurrencia.'
    ],

    empujar: [
        '👉 @USER intentó empujarse, pero no se movió. 😂',
        '🌀 @USER desafió su propio equilibrio.',
        '🤣 @USER perdió una competencia contra sí mismo.',
        '🎮 @USER activó el modo equilibrio en solitario.',
        '🤣 @USER intentó mover su sombra y se rindió.'
    ],

    morder: [
        '😂 @USER se convirtió en su propio monstruo de caricatura.',
        '🦖 @USER desafió a su reflejo de dinosaurio.',
        '🎭 @USER interpretó dos vampiros en una sola escena.',
        '🤣 @USER perdió contra su propio peluche.',
        '🎮 @USER ensayó una mordida virtual contra su avatar.'
    ],

    patear: [
        '🎮 @USER jugó contra su propio avatar.',
        '⚽ @USER fue delantero y arquero a la vez.',
        '😂 @USER empató un partido consigo mismo.',
        '🎭 @USER ensayó una coreografía frente al espejo.',
        '🏆 @USER ganó su propio torneo imaginario.'
    ],

    asustar: [
        '👻 @USER confundió su sombra con un fantasma de caricatura.',
        '😂 @USER hizo de fantasma y de público a la vez.',
        '🎭 @USER interpretó un monstruo que se asustaba solo.',
        '🎬 @USER ensayó dos papeles en su película de Halloween.',
        '🤣 @USER sorprendió a su propio avatar con un «¡buuu!».'
    ],

    cosquillas: [
        '🤣 @USER perdió su propio desafío de no reírse.',
        '😂 @USER hizo de comediante y espectador a la vez.',
        '🎮 @USER jugó al modo cosquillas contra su avatar.',
        '🎭 @USER improvisó un monólogo lleno de carcajadas.',
        '🏆 @USER ganó el concurso de risas frente al espejo.'
    ],

    perseguir: [
        '🏃 @USER compitió contra su propio récord imaginario.',
        '🎮 @USER persiguió a su avatar en un videojuego.',
        '🏁 @USER empató consigo mismo en una carrera virtual.',
        '😂 @USER corrió en círculos en su caricatura.',
        '🏆 @USER obtuvo una medalla por completar su circuito ficticio.'
    ],

    esquivar: [
        '💨 @USER esquivó a su propia sombra en un dibujo animado.',
        '🎮 @USER superó su récord de reflejos virtuales.',
        '😂 @USER jugó a esquivar los movimientos de su avatar.',
        '🎭 @USER interpretó los dos papeles de una escena de esquives.',
        '🏆 @USER obtuvo una medalla por su pirueta imaginaria.'
    ],

    aplaudir: [
        '👏 @USER se regaló una ronda de aplausos virtuales.',
        '🏆 @USER celebró su pequeño triunfo imaginario.',
        '🎬 @USER fue protagonista y público de su estreno.',
        '🎉 @USER festejó haber terminado su actuación de comedia.',
        '🌟 @USER le dio cinco estrellas a su propio espectáculo ficticio.'
    ],

    trolear: [
        '😜 @USER se sorprendió con su propia broma ficticia.',
        '😂 @USER se contó un chiste frente al espejo.',
        '🎮 @USER hizo una travesura virtual a su avatar.',
        '🎭 @USER escribió una comedia donde interpretaba todos los papeles.',
        '🏆 @USER ganó su concurso de ocurrencias en solitario.'
    ]
}

// ============================================================
// 🏷️ TÍTULOS Y NOMBRES
// ============================================================

const titulos = {
    pegar: '👊 𝐏𝐄𝐆𝐀𝐑',
    cachetear: '🖐️ 𝐂𝐀𝐂𝐇𝐄𝐓𝐄𝐀𝐑',
    nalgear: '😂 𝐁𝐑𝐎𝐌𝐀',
    empujar: '👉 𝐄𝐌𝐏𝐔𝐉𝐀𝐑',
    morder: '🦷 𝐌𝐎𝐑𝐃𝐄𝐑',
    patear: '🦵 𝐏𝐀𝐓𝐄𝐀𝐑',
    asustar: '👻 𝐀𝐒𝐔𝐒𝐓𝐀𝐑',
    cosquillas: '🤣 𝐂𝐎𝐒𝐐𝐔𝐈𝐋𝐋𝐀𝐒',
    perseguir: '🏃 𝐏𝐄𝐑𝐒𝐄𝐆𝐔𝐈𝐑',
    esquivar: '💨 𝐄𝐒𝐐𝐔𝐈𝐕𝐀𝐑',
    aplaudir: '👏 𝐀𝐏𝐋𝐀𝐔𝐃𝐈𝐑',
    trolear: '😜 𝐓𝐑𝐎𝐋𝐄𝐀𝐑'
}

const nombres = {
    pegar: 'combate de almohadas',
    cachetear: 'escena de novela',
    nalgear: 'travesura de comedia',
    empujar: 'duelo de equilibrio',
    morder: 'mordida de caricatura',
    patear: 'patada de videojuego',
    asustar: 'susto de película',
    cosquillas: 'duelo de risas',
    perseguir: 'carrera de caricatura',
    esquivar: 'desafío de reflejos',
    aplaudir: 'ovación de película',
    trolear: 'broma de caricatura'
}

// ============================================================
// ✨ EXPANSIÓN AUTOMÁTICA DE FRASES
//
// 24 frases con objetivo.
// 8 frases sin objetivo.
// 8 frases para uno mismo.
// 40 por acción y 480 en total.
// ============================================================

for (const cmd of Object.keys(titulos)) {

    const n = nombres[cmd]

    // Completar las seis acciones nuevas.

    if (acciones[cmd].length === 8) {

        acciones[cmd].push(
            `🎟️ @USER y @TARGET presentaron un espectáculo de ${n}.`,
            `📺 @TARGET y @USER grabaron un episodio de ${n} para una serie ficticia.`,
            `🎪 @USER y @TARGET abrieron una función de ${n} en un circo imaginario.`,
            `🎞️ @USER y @TARGET estrenaron un cortometraje de ${n}.`,
            `🎙️ @TARGET narró la escena de ${n} que interpretó con @USER.`,
            `🕹️ @USER y @TARGET completaron el nivel virtual de ${n}.`,
            `🎨 @USER y @TARGET dibujaron una viñeta de ${n}.`,
            `🎵 @USER y @TARGET eligieron la banda sonora de su escena de ${n}.`
        )
    }

    acciones[cmd].push(
        `🎬 @USER invitó a @TARGET a un ensayo de ${n}.`,
        `😂 @TARGET improvisó el final de la escena de ${n} de @USER.`,
        `🏆 @USER y @TARGET recibieron un trofeo por la escena de ${n}.`,
        `🎮 @USER activó el modo ${n} con @TARGET.`,
        `🍿 El estreno de ${n} tuvo a @USER y @TARGET como protagonistas.`,
        `🎭 @TARGET pidió un aplauso para la escena de ${n} de @USER.`,
        `✨ @USER y @TARGET hicieron una versión legendaria de ${n}.`,
        `🤣 La escena de ${n} de @USER y @TARGET terminó en risas.`
    )

    sinObjetivo[cmd].push(
        `🎬 @USER ensayó ${n} sin compañero.`,
        `🍿 @USER reservó el papel de ${n} para un rival invisible.`
    )

    aSiMismo[cmd].push(
        `🎭 @USER interpretó ambos papeles de ${n}.`,
        `🏆 @USER recibió un trofeo por la escena de ${n} en solitario.`,
        `😂 @USER empató consigo mismo en el modo ${n}.`
    )
}

// ============================================================
// 💎 SISTEMA DE RAREZAS

// Frases nuevas con humor amistoso, temáticas distintas para cada acción.
const nuevas={
 pegar:[
  '🥊 @USER entró al ring de almohadas con música épica; @TARGET pidió VAR.',
  '😂 @TARGET esquivó el combo de espuma de @USER y saludó a la tribuna.',
  '💥 @USER sacó su ataque especial de videojuego. @TARGET activó modo tanque.',
  '🏆 @USER y @TARGET disputaron el cinturón mundial de almohadazos.',
  '🎮 @TARGET se defendió con un escudo de cartón y dejó a @USER sin combo.',
  '🍿 El duelo virtual entre @USER y @TARGET necesitó tres repeticiones.'
 ],
 cachetear:[
  '🎭 @USER montó el cachetazo de utilería del año y @TARGET pidió un Óscar.',
  '😂 @TARGET hizo una actuación tan dramática que @USER tuvo que pedir publicidad.',
  '🎬 @USER y @TARGET improvisaron la novela de las ocho, con efectos de sonido.',
  '🖐️ @USER ensayó un gesto de película; @TARGET se llevó todos los aplausos.',
  '🍿 @TARGET pidió cámara lenta para la escena de comedia de @USER.',
  '🤣 @USER convirtió una escena de novela con @TARGET en un meme.'
 ],
 nalgear:[
  '😂 @USER preparó la travesura del día, pero @TARGET tenía el guion completo.',
  '🎭 @TARGET se adelantó a la broma imaginaria de @USER y se robó el show.',
  '🏃 @USER activó modo travesura de caricatura y @TARGET pidió revancha cómica.',
  '😹 @USER y @TARGET protagonizaron la comedia más absurda del grupo.',
  '🎬 @USER planeó una ocurrencia de película; @TARGET improvisó el mejor final.',
  '🏆 @TARGET premió a @USER por una travesura de utilería digna de dibujos animados.'
 ],
 empujar:[
  '🌀 @USER lanzó un empujón de videojuego; @TARGET tenía equilibrio nivel experto.',
  '😂 @TARGET hizo una pirueta de caricatura para esquivar el movimiento de @USER.',
  '🏆 @USER y @TARGET compitieron por el trofeo del equilibrio virtual.',
  '🎮 @USER movió una caja de espuma; @TARGET se convirtió en el jefe final.',
  '🍿 @USER y @TARGET grabaron una escena de comedia sin gravedad.',
  '💨 @TARGET activó el modo imán imaginario y el intento de @USER quedó en nada.'
 ],
 morder:[
  '🦖 @USER sacó su dinosaurio de juguete; @TARGET apareció con un escudo de galletas.',
  '🧛 @USER interpretó al vampiro más despistado y @TARGET tuvo que recordarle el guion.',
  '😂 @TARGET esquivó al monstruo de peluche que manejaba @USER.',
  '🎮 @USER lanzó una mordida virtual y @TARGET activó el escudo de píxeles.',
  '🍿 @USER y @TARGET estrenaron una película de dinosaurios de cartón.',
  '🐉 @TARGET domesticó al dragón imaginario de @USER con una galletita.'
 ],
 patear:[
  '⚽ @USER pidió el penal imaginario. @TARGET lo atajó con una almohada.',
  '🎮 @TARGET bloqueó la patada de videojuego de @USER al último segundo.',
  '🏆 @USER y @TARGET disputaron la copa del fútbol de caricatura.',
  '😂 @USER pateó una pelota invisible y @TARGET pidió revisar el VAR.',
  '🎬 @USER ensayó la patada de utilería; @TARGET hizo de comentarista.',
  '🥅 @TARGET cerró el arco virtual y dejó a @USER con el festejo a medias.'
 ],
 asustar:[
  '👻 @USER gritó «¡buuu!» en modo fantasma; @TARGET le pidió identificación.',
  '😂 @TARGET vio el disfraz de @USER y pidió una segunda temporada.',
  '🎃 @USER encendió el modo Halloween de caricatura; @TARGET trajo palomitas.',
  '🦇 @USER y @TARGET protagonizaron una película de terror que terminó en comedia.',
  '🎮 @TARGET desactivó el susto virtual de @USER con un botón de pausa.',
  '😹 @USER improvisó el susto del siglo y @TARGET le puso nota de actuación.'
 ],
 cosquillas:[
  '🤣 @USER activó el modo carcajadas virtuales y @TARGET pidió tiempo técnico.',
  '🎮 @TARGET consiguió el escudo antirrisas justo cuando @USER inició el desafío.',
  '😂 @USER y @TARGET organizaron el campeonato de caras serias.',
  '🪶 @USER sacó una pluma de utilería; @TARGET se llevó la medalla imaginaria.',
  '🏆 @TARGET ganó el desafío de carcajadas de @USER por un segundo.',
  '🎭 @USER y @TARGET estrenaron un concurso de risas de caricatura.'
 ],
 perseguir:[
  '🏁 @USER aceleró su avatar y @TARGET apareció primero en la tabla virtual.',
  '💨 @TARGET tomó la curva de caricatura y @USER pidió repetición de la carrera.',
  '🎮 @USER y @TARGET disputaron la final del circuito arcade.',
  '😂 @USER confundió la meta virtual con el puesto de comida; @TARGET ganó.',
  '🛼 @TARGET adelantó a @USER en la pista de patines imaginaria.',
  '🏆 @USER y @TARGET compartieron el podio de la carrera más disparatada.'
 ],
 esquivar:[
  '💨 @USER esquivó el combo de almohadas virtuales de @TARGET como si nada.',
  '🎮 @TARGET preparó obstáculos de videojuego y @USER superó el nivel.',
  '😂 @USER hizo una pirueta de caricatura y @TARGET pidió cámara lenta.',
  '🏆 @USER y @TARGET disputaron el torneo imaginario de reflejos.',
  '🌀 @USER activó modo ninja de cartón frente a la pelota de espuma de @TARGET.',
  '🎬 @TARGET aplaudió el esquive de película que improvisó @USER.'
 ],
 aplaudir:[
  '👏 @USER pidió una ovación del tamaño de un estadio para @TARGET.',
  '🌟 @USER le otorgó a @TARGET la estrella imaginaria del día.',
  '🏆 @TARGET subió al podio virtual y @USER hizo de presentador.',
  '🎉 @USER celebró a @TARGET con confeti de caricatura.',
  '✨ @USER encendió los reflectores de utilería para la entrada de @TARGET.',
  '🥳 @USER y @TARGET armaron una celebración de película sin presupuesto.'
 ],
 trolear:[
  '😜 @USER preparó una broma de videojuego y @TARGET leyó el manual primero.',
  '😂 @TARGET se adelantó al chiste de @USER y ganó el torneo de ocurrencias.',
  '🃏 @USER sacó una carta de comedia; @TARGET tenía el comodín imaginario.',
  '🎬 @USER y @TARGET estrenaron una comedia de enredos sin guion.',
  '🤣 @USER activó modo bromas y @TARGET respondió con una ocurrencia de película.',
  '🏆 @TARGET y @USER empataron en el campeonato virtual de memes.'
 ]
}
for(const cmd of Object.keys(titulos)){
  acciones[cmd].push(...nuevas[cmd])
  sinObjetivo[cmd].push('🎮 @USER abrió una partida de '+nombres[cmd]+' sin rival.',
    '😂 La escena solitaria de '+nombres[cmd]+' de @USER terminó en bloopers.')
  aSiMismo[cmd].push('🏆 @USER se dio una medalla por su propio desafío de '+nombres[cmd]+'.',
    '🎬 @USER dirigió y protagonizó el estreno de '+nombres[cmd]+' en solitario.')
}
const RAREZAS=[[60,'⚪ Común'],[25,'🔵 Rara'],[10,'🟣 Épica'],[4,'🟡 Legendaria'],[1,'🔴 Mítica']]
function rareza(){let n=randomInt(100);for(const [peso,nombre] of RAREZAS){if(n<peso)return nombre;n-=peso}return RAREZAS[0][1]}
function guardar(mapa,clave,ms){mapa.set(clave,Date.now()+ms,{ttl:ms})}
function restante(mapa,clave){return Math.max(0,(mapa.get(clave)||0)-Date.now())}
function fraseAleatoria(chat,cmd,modo,lista){
  const clave=chat+':'+cmd+':'+modo
  const h=mem.historial.get(clave)
  let disponibles=h?.disponibles?.filter(i=>Number.isInteger(i)&&i>=0&&i<lista.length)||[]
  if(!disponibles.length)disponibles=lista.map((_,i)=>i)
  const opciones=disponibles.length>1?disponibles.filter(i=>i!==h?.ultima):disponibles
  const i=opciones[randomInt(opciones.length)]
  mem.historial.set(clave,{disponibles:disponibles.filter(x=>x!==i),ultima:i})
  return lista[i]
}
function juegosActivos(chat){
  const c=global.db?.data?.chats?.[chat]
  if(!c||c.games===false||c.juegos===false)return false
  return Boolean(c.games||c.juegos===true)
}
async function limite(fn,ms){
  let timer
  try{return await Promise.race([Promise.resolve().then(fn),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TIMEOUT')),ms)})])}
  finally{clearTimeout(timer)}
}
async function avisoDesactivado(conn,m,p){
  if(restante(mem.avisos,m.chat))return
  guardar(mem.avisos,m.chat,CONFIG.aviso)
  try{await limite(()=>conn.sendMessage(m.chat,{text:'🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *'+p+'juegos* para activarlos.'},{quoted:m}),CONFIG.envio)}catch{}
}
function logError(etapa,error){
  if(restante(mem.errores,etapa))return
  guardar(mem.errores,etapa,CONFIG.error)
  console.error('[ACCIONES V9]',etapa, error?.code||error?.message||'Error')
}

// Cola por grupo con un máximo de tres grupos activos.
function encolar(chat,fn){
  if(mem.queue.length>=CONFIG.maxPendientes||mem.queue.filter(t=>t.chat===chat).length>=CONFIG.maxPorGrupo)return null
  return new Promise(resolve=>{mem.queue.push({chat,fn,resolve,desde:Date.now()});despachar()})
}
function despachar(){
  if(mem.timer){clearTimeout(mem.timer);mem.timer=null}
  for(let i=mem.queue.length-1;i>=0;i--){
    if(Date.now()-mem.queue[i].desde>CONFIG.maxEspera){mem.queue.splice(i,1)[0].resolve();continue}
  }
  while(mem.activos.size<CONFIG.maxConcurrent){
    const i=mem.queue.findIndex(t=>!mem.activos.has(t.chat)&&!restante(mem.grupos,t.chat))
    if(i<0)break
    const t=mem.queue.splice(i,1)[0]
    mem.activos.add(t.chat)
    Promise.resolve().then(t.fn).catch(e=>logError('Cola',e)).finally(()=>{
      mem.activos.delete(t.chat);t.resolve();despachar()
    })
  }
  if(mem.queue.length&&mem.activos.size<CONFIG.maxConcurrent){
    const valores=mem.queue.filter(t=>!mem.activos.has(t.chat)).map(t=>restante(mem.grupos,t.chat)).filter(n=>n>0)
    if(valores.length){mem.timer=setTimeout(despachar,Math.min(...valores)+5)}
  }
}

function normalizarJid(v,dominio){
  let raw=String(v||'').trim().replace(/:\d+(?=@)/,'').replace(/@c\.us$/,'@s.whatsapp.net')
  if(dominio&&/^\+?\d+$/.test(raw))raw=raw.replace(/^\+/,'')+'@'+dominio
  return /^\d+@(lid|s\.whatsapp\.net)$/.test(raw)?raw:''
}
const ids=(...v)=>[...new Set(v.flat(Infinity).map(x=>normalizarJid(x)).filter(Boolean))]
const coincide=(a,b)=>a.some(x=>b.includes(x))
function compatibles(refs){return refs.length>0&&refs.length<=2&&refs.filter(x=>x.endsWith('@lid')).length<=1&&refs.filter(x=>x.endsWith('@s.whatsapp.net')).length<=1}
function pids(p){
  if(typeof p==='string')return ids(p)
  return ids(p?.id,p?.jid,normalizarJid(p?.lid,'lid'),normalizarJid(p?.phoneNumber,'s.whatsapp.net'),
    normalizarJid(p?.pn,'s.whatsapp.net'),p?.participant,p?.participantAlt)
}
function indice(miembros){
  const mapa=new Map()
  for(const p of miembros)for(const id of pids(p)){
    if(!mapa.has(id))mapa.set(id,new Set())
    mapa.get(id).add(p)
  }
  return mapa
}
function localizar(refs,ix){
  const encontrados=new Set(refs.flatMap(id=>[...(ix.get(id)||[])]))
  if(encontrados.size>1)return {error:true,ids:refs,member:null}
  if(!encontrados.size)return {error:false,ids:refs,member:null}
  const member=[...encontrados][0],combinados=ids(refs,pids(member))
  return compatibles(combinados)?{error:false,ids:combinados,member}:{error:true,ids:refs,member:null}
}
async function mapear(conn,ref){
  const cached=mem.mapeo.get(ref)
  if(cached)return cached
  if(mem.sinMapeo.has(ref))return ''
  const lid=ref.endsWith('@lid'),mapping=conn.signalRepository?.lidMapping
  const fn=lid?mapping?.getPNForLID:mapping?.getLIDForPN
  if(typeof fn!=='function')return ''
  try{
    const alt=normalizarJid(await limite(()=>fn.call(mapping,ref),CONFIG.timeoutIdentidad),lid?'s.whatsapp.net':'lid')
    if(alt&&alt.endsWith('@lid')!==lid){mem.mapeo.set(ref,alt);mem.mapeo.set(alt,ref);return alt}
  }catch{}
  mem.sinMapeo.set(ref,true)
  return ''
}
async function resolver(conn,raw,ix){
  const refs=ids(raw)
  if(!refs.length)return {ids:[],member:null,error:false}
  if(!compatibles(refs))return {ids:refs,member:null,error:true}
  let r=localizar(refs,ix)
  if(r.error)return r
  if(r.ids.length===1){
    const otro=await mapear(conn,r.ids[0])
    if(otro)r=localizar(ids(r.ids,otro),ix)
  }
  return r
}
function autorRaw(m){
  const k=m.key||{},principal=normalizarJid(k.participant||m.sender)
  if(!principal)return []
  const refs=ids(principal,m.sender,m.senderAlt,k.participantAlt,normalizarJid(k.participantPn,'s.whatsapp.net'),
    normalizarJid(k.participantLid,'lid'),normalizarJid(m.senderPn,'s.whatsapp.net'),normalizarJid(m.senderLid,'lid'))
  return compatibles(refs)?refs:[principal]
}
function menciona(r,modo,preferido){
  const lista=r.member?pids(r.member):[]
  const sufijo=modo==='lid'?'@lid':'@s.whatsapp.net'
  return lista.find(x=>x.endsWith(sufijo))||r.ids.find(x=>x.endsWith(sufijo))||
    normalizarJid(typeof r.member==='string'?r.member:r.member?.id||r.member?.jid)||
    r.ids.find(x=>x===preferido)||r.ids[0]||''
}
function contexto(m){
  const ctx=m.msg?.contextInfo||m.contextInfo
  if(ctx)return ctx
  let raw=m.message||{}
  for(let i=0;i<5;i++){
    const inner=raw.ephemeralMessage?.message||raw.viewOnceMessage?.message||raw.viewOnceMessageV2?.message||
      raw.viewOnceMessageV2Extension?.message||raw.documentWithCaptionMessage?.message
    if(!inner)break
    raw=inner
  }
  return Object.values(raw).find(x=>x&&typeof x==='object'&&x.contextInfo)?.contextInfo||{}
}
function citaInfo(m){
  const q=m.quoted||{},k=q.key||{},ctx=contexto(m)
  const chat=q.chat||k.remoteJid||ctx.remoteJid
  if(chat&&chat!==m.chat)return {id:'',refs:[],ajeno:true}
  return {id:q.id||k.id||ctx.stanzaId||'',refs:ids(q.sender,q.participant,
    normalizarJid(q.senderPn,'s.whatsapp.net'),normalizarJid(q.senderLid,'lid'),q.senderAlt,
    k.participant,k.participantAlt,ctx.stanzaId&&ctx.quotedMessage&&ctx.participant),ajeno:false}
}
function mencionExplicita(m){
  return ids(Array.isArray(m.mentionedJid)?m.mentionedJid:[],Array.isArray(contexto(m).mentionedJid)?contexto(m).mentionedJid:[]).slice(0,1)
}
async function metadata(conn,chat,e,forzar=false){
  if(!forzar){
    if(Array.isArray(e.groupMetadata?.participants)&&e.groupMetadata.participants.length)return e.groupMetadata
    if(Array.isArray(e.participants)&&e.participants.length)return {...e.groupMetadata,participants:e.participants}
    const c=mem.metadata.get(chat);if(c)return c
  }
  if(mem.consultas.has(chat))return mem.consultas.get(chat)
  if(typeof conn.groupMetadata!=='function')return {}
  const prom=(async()=>{
    try{
      const data=await limite(()=>conn.groupMetadata(chat),CONFIG.timeoutMetadata)
      if(Array.isArray(data?.participants)){mem.metadata.set(chat,data);return data}
    }catch{}
    return {}
  })()
  mem.consultas.set(chat,prom)
  try{return await prom}finally{mem.consultas.delete(chat)}
}
function privilegiado(m,e,r){
  if(e.isAdmin||e.isOwner||e.isROwner||m.fromMe||m.key?.fromMe)return true
  if(['admin','superadmin',true].includes(r.member?.admin))return true
  return (Array.isArray(global.owner)?global.owner:[]).some(x=>r.ids.includes(normalizarJid(Array.isArray(x)?x[0]:x,'s.whatsapp.net')))
}
function menu(p){
  const total=Object.keys(titulos).reduce((n,k)=>n+acciones[k].length+sinObjetivo[k].length+aSiMismo[k].length,0)
  return ['🎭 *ACCIONES SOCIALES*','',
    '💥 *Desafíos*',p+'pegar · '+p+'cachetear · '+p+'empujar',p+'morder · '+p+'patear · '+p+'nalgear','',
    '🎉 *Diversión*',p+'asustar · '+p+'cosquillas · '+p+'perseguir',p+'esquivar · '+p+'aplaudir · '+p+'trolear','',
    '🔁 *Venganza*',p+'venganza — citá una acción recibida (60 s).','',
    '💎 *Rarezas*',RAREZAS.map(([v,n])=>n+' '+v+'%').join(' · '),'',
    '🎯 Mencioná o citá a un participante. Sin objetivo, jugás en solitario.',
    '_'+total+' frases · '+Object.keys(titulos).length+' acciones amistosas._'].join('\n')
}
function titulo(cmd){return titulos[cmd].split(' ')[0]+' *'+(cmd==='nalgear'?'BROMA':cmd.toUpperCase())+'*'}
function crearMensaje(cmd,frase,nivel,contra,objetivo,p){
  return (contra?'🔥 *¡VENGANZA!*':titulo(cmd))+'\n\n'+frase+'\n\n'+nivel+
    (nivel==='🔴 Mítica'?' · ¡Acción mítica!':nivel==='🟡 Legendaria'?' · ¡Acción legendaria!':'')+
    (objetivo&&!contra?'\n_↩️ Citá con '+p+'venganza · 60 s_':'')
}
const tag=jid=>'@'+jid.split('@')[0]
const handler=async(m,e={})=>{
  const conn=e.conn||global.conn,chat=m.chat||m.key?.remoteJid
  if(!chat?.endsWith('@g.us')||!conn?.sendMessage)return
  const original=String(e.command||'').toLowerCase(),contra=original==='venganza',esMenu=['menuacciones','menua'].includes(original)
  if(!contra&&!esMenu&&!Object.hasOwn(titulos,original))return
  const p=e.usedPrefix||'.',messageKey=m.key?.id||m.id
  const mid=messageKey?chat+':'+messageKey:''
  if(mid&&restante(mem.mensajes,mid))return
  if(!juegosActivos(chat)){if(mid)guardar(mem.mensajes,mid,CONFIG.duplicado);return avisoDesactivado(conn,m,p)}
  const tarea=encolar(chat,async()=>{
    // Revalidar permisos y juegos después de la espera.
    if(!juegosActivos(chat))return avisoDesactivado(conn,m,p)
    let etapa='Inicio',intento=false
    const enviar=async(text,mentions=[])=>{
      if(!juegosActivos(chat))return null
      intento=true;etapa='Envío'
      guardar(mem.grupos,chat,CONFIG.grupo)
      return limite(()=>conn.sendMessage(chat,{text,...(mentions.length?{mentions}: {})},{quoted:m}),CONFIG.envio)
    }
    const aviso=async(text)=>{
      const k=chat+':'+text
      if(restante(mem.ayudas,k))return
      guardar(mem.ayudas,k,CONFIG.ayudaCooldown)
      return enviar(text)
    }
    try{
      if(esMenu){
        if(restante(mem.menus,chat))return
        guardar(mem.menus,chat,CONFIG.menuCooldown);return enviar(menu(p))
      }
      let cmd=original,previo=null,ref=''
      const cita=citaInfo(m),mencion=mencionExplicita(m),rawAutor=autorRaw(m)
      if(!rawAutor.length)return
      if(contra){
        ref=chat+':'+cita.id
        previo=cita.ajeno?null:mem.venganzas.get(ref)
        if(!previo||previo.vence<=Date.now())return aviso('🔥 Citá una acción que recibiste en los últimos 60 segundos.')
        cmd=previo.cmd
      }
      let rawObjetivo=contra?previo.autor:(!cita.ajeno&&cita.refs.length?cita.refs:mencion)
      const needsMeta=rawObjetivo.length>0
      etapa='Participantes'
      let meta=needsMeta?await metadata(conn,chat,e):e.groupMetadata||{participants:e.participants||[]}
      let ix=indice(Array.isArray(meta.participants)?meta.participants:[])
      const u=conn.user||{}
      const botRaw=ids(u.id,u.jid,normalizarJid(u.lid,'lid'),normalizarJid(u.phoneNumber,'s.whatsapp.net'))
      etapa='Identidad'
      let [autor,objetivo,bot]=await Promise.all([resolver(conn,rawAutor,ix),resolver(conn,rawObjetivo,ix),resolver(conn,botRaw,ix)])
      if(!contra&&coincide(objetivo.ids,bot.ids)&&mencion.length){
        rawObjetivo=mencion;objetivo=await resolver(conn,rawObjetivo,ix)
      }
      if(autor.error||objetivo.error)return aviso('⚠️ No pude verificar la identidad del participante.')
      let propio=coincide(autor.ids,objetivo.ids)
      if(rawObjetivo.length&&!propio&&!objetivo.member){
        // Si la metadata estaba desactualizada, hacer una sola consulta nueva.
        meta=await metadata(conn,chat,e,true);ix=indice(meta.participants||[])
        ;[autor,objetivo,bot]=await Promise.all([resolver(conn,rawAutor,ix),resolver(conn,rawObjetivo,ix),resolver(conn,botRaw,ix)])
        propio=coincide(autor.ids,objetivo.ids)
        if(autor.error||objetivo.error||(!propio&&!objetivo.member))return aviso('🎯 No pude verificar al participante. Mencionalo o citá un mensaje suyo.')
      }
      const exento=privilegiado(m,e,autor)
      if(!exento&&autor.ids.some(id=>restante(mem.usuarios,chat+':'+id)))return
      if(contra){
        if(mem.venganzas.get(ref)!==previo||previo.vence<=Date.now())return
        const receptor=await resolver(conn,previo.objetivo,ix)
        if(receptor.error||!coincide(autor.ids,receptor.ids))return aviso('🔥 Solo quien recibió la acción puede devolverla.')
      }
      if(!propio&&coincide(objetivo.ids,bot.ids))return aviso('🤖 Elegí a un participante del grupo.')
      const modo=String(meta.addressingMode||m.key?.addressingMode||(rawAutor[0].endsWith('@lid')?'lid':'pn')).toLowerCase()
      const a=menciona(autor,modo,rawAutor[0]),b=propio?'':menciona(objetivo,modo,rawObjetivo[0])
      if(!a||contra&&!b)return
      if(b&&tag(a)===tag(b))return aviso('⚠️ No pude diferenciar las menciones.')
      const proteccion=b?Math.max(0,...objetivo.ids.map(id=>restante(mem.objetivos,chat+':'+id))):0
      if(proteccion){
        if(contra&&previo.vence>Date.now()+proteccion)return aviso('⏳ Esperá '+Math.ceil(proteccion/1000)+' segundos y volvé a citar.')
        return
      }
      if(!juegosActivos(chat))return
      if(contra&&(mem.venganzas.get(ref)!==previo||previo.vence<=Date.now()))return
      const tipo=propio?'propio':b?'objetivo':'solo'
      const lista=propio?aSiMismo[cmd]:b?acciones[cmd]:sinObjetivo[cmd]
      const frase=fraseAleatoria(chat,cmd,tipo,lista).replace(/@USER/g,tag(a)).replace(/@TARGET/g,b?tag(b):'')
      // Todas las menciones corresponden al texto realmente visible.
      const menciones=ids(a,b).filter(j=>frase.includes(tag(j)))
      if(!exento)autor.ids.forEach(id=>guardar(mem.usuarios,chat+':'+id,CONFIG.usuario))
      if(b)objetivo.ids.forEach(id=>guardar(mem.objetivos,chat+':'+id,CONFIG.objetivo))
      if(contra)mem.venganzas.delete(ref)
      const res=await enviar(crearMensaje(cmd,frase,rareza(),contra,b,p),menciones)
      if(res?.key?.id&&b&&!contra&&juegosActivos(chat)){
        mem.venganzas.set(chat+':'+res.key.id,{cmd,autor:[...autor.ids],objetivo:[...objetivo.ids],vence:Date.now()+CONFIG.venganza},
          {ttl:CONFIG.venganza})
      }
    }catch(error){
      logError(etapa,error)
      if(!intento&&juegosActivos(chat))try{await aviso('⚠️ No pude realizar la acción.')}catch{}
    }
  })
  if(!tarea)return
  if(mid)guardar(mem.mensajes,mid,CONFIG.duplicado)
  return tarea
}
handler.command=new RegExp('^(?:'+[...Object.keys(titulos),'venganza','menuacciones','menua'].join('|')+')$','i')
handler.help=[...Object.keys(titulos).map(cmd=>cmd+' @usuario'),'venganza','menuacciones','menua']
handler.tags=['fun']
handler.group=true
export default handler
