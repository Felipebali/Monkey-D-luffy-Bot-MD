
// 📂 plugins/acciones.js
// 🤖 WHATSAPP-BOT
// ============================================================
// 🎭 ACCIONES ULTRA V8.5
// SOCIAL EXPANSION EDITION
//
// ✅ 12 acciones principales
// ✅ 480 frases
// ✅ 5 rarezas
// ✅ Sistema de venganza
// ✅ Menú: .menuacciones / .menua
// ✅ Menciones PN / LID
// ✅ Frases sin repetir
// ✅ Protección antispam
// ✅ Integración con .juegos
// 🚫 Sin privados
// 🚫 Sin menciones ocultas
// 🚫 Sin spam en consola
// ============================================================

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    usuario: 5000,
    grupo: 2000,
    objetivo: 10000,
    aviso: 15000,
    error: 60000,
    duplicado: 120000,

    venganza: 60000,
    envio: 15000,

    timeoutIdentidad: 1500,
    timeoutMetadata: 5000,

    maxMemoria: 3000,
    maxHistorial: 1000,
    maxConcurrent: 3,

    menuCooldown: 10000,
    ayudaCooldown: 15000
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for('whatsapp-bot.acciones.v70')

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        activos: new Set(),
        usuarios: new Map(),
        grupos: new Map(),
        objetivos: new Map(),
        avisos: new Map(),
        mensajes: new Map(),
        historial: new Map(),
        errores: new Map(),
        venganzas: new Map()
    }
}

const memoria = global[REGISTRO]

for (const nombre of ['menus', 'ayudas']) {
    if (!(memoria[nombre] instanceof Map)) {
        memoria[nombre] = new Map()
    }
}

// ============================================================
// 🎭 FRASES PRINCIPALES
// ============================================================

const acciones = {

    // 👊 PEGAR

    pegar: [
        '👊 @USER le declaró la guerra a @TARGET. 💥',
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
// ============================================================

const RAREZAS = [
    [60, '⚪ Común'],
    [25, '🔵 Rara'],
    [10, '🟣 Épica'],
    [4, '🟡 Legendaria'],
    [1, '🔴 Mítica']
]

function rareza() {

    let n = randomInt(100)

    for (const [peso, nombre] of RAREZAS) {

        if (n < peso) return nombre

        n -= peso
    }
}

// ============================================================
// 💾 MEMORIA LIMITADA
// ============================================================

function guardar(
    mapa,
    clave,
    valor,
    max = CONFIG.maxMemoria
) {

    mapa.delete(clave)

    mapa.set(clave, valor)

    while (mapa.size > max) {

        mapa.delete(
            mapa.keys().next().value
        )
    }
}

function vigente(mapa, clave) {

    return (
        mapa.get(clave) || 0
    ) > Date.now()
}

// ============================================================
// 🧹 LIMPIEZA DE MEMORIA
// ============================================================

function limpiarMemoria() {

    const ahora = Date.now()

    const mapas = [
        memoria.usuarios,
        memoria.grupos,
        memoria.objetivos,
        memoria.avisos,
        memoria.mensajes,
        memoria.errores,
        memoria.menus,
        memoria.ayudas
    ]

    for (const mapa of mapas) {

        for (const [id, vence] of mapa) {

            if (vence <= ahora) {

                mapa.delete(id)
            }
        }
    }

    for (const [id, dato] of memoria.venganzas) {

        if (dato.vence <= ahora) {

            memoria.venganzas.delete(id)
        }
    }
}

// ============================================================
// 🎲 FRASES SIN REPETICIONES
// ============================================================

function fraseAleatoria(chat, cmd, modo, lista) {

    const clave = `${chat}:${cmd}:${modo}`

    const anterior = memoria.historial.get(clave)

    const ultima = anterior
        ? anterior.ultima
        : -1

    let disponibles = anterior

        ? anterior.disponibles.filter(
            i =>
                Number.isInteger(i) &&
                i >= 0 &&
                i < lista.length
        )

        : []

    if (!disponibles.length) {

        disponibles = lista.map(
            (_, i) => i
        )
    }

    const opciones = disponibles.length > 1

        ? disponibles.filter(i => i !== ultima)

        : disponibles

    const indice = opciones[
        randomInt(opciones.length)
    ]

    disponibles = disponibles.filter(
        i => i !== indice
    )

    guardar(
        memoria.historial,
        clave,
        {
            disponibles,
            ultima: indice
        },
        CONFIG.maxHistorial
    )

    return lista[indice]
}

// ============================================================
// 🎮 COMPROBAR MINIJUEGOS
// ============================================================

function juegosActivos(chat) {

    const db =
        global.db &&
        global.db.data

    const c =
        db &&
        db.chats &&
        db.chats[chat]

    return Boolean(
        c &&
        c.games &&
        c.juegos !== false
    )
}

// ============================================================
// 🔔 AVISO DE JUEGOS DESACTIVADOS
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisoDesactivado(conn, m, prefijo) {

    if (
        vigente(
            memoria.avisos,
            m.chat
        )
    ) return

    guardar(
        memoria.avisos,
        m.chat,
        Date.now() + CONFIG.aviso
    )

    try {

        await conTimeout(

            () => conn.sendMessage(
                m.chat,
                {
                    text:
                        '🎮 *Los minijuegos están desactivados.*\n\n' +
                        `💡 Usá *${prefijo}juegos* para activarlos.`
                },
                {
                    quoted: m
                }
            ),

            CONFIG.envio
        )

    } catch {}
}

// ============================================================
// ⏱️ CONTROL DE TIEMPO
// ============================================================

async function conTimeout(tarea, ms) {

    let timer

    try {

        return await Promise.race([

            Promise.resolve().then(tarea),

            new Promise((_, reject) => {

                timer = setTimeout(

                    () => reject(
                        new Error('Timeout')
                    ),

                    ms
                )
            })
        ])

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 👤 NORMALIZAR JID
// ============================================================

function normalizarJid(value) {

    if (typeof value !== 'string') return ''

    let jid = value
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid =
            jid.replace(/^\+/, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)

        ? jid

        : ''
}

// ============================================================
// 👥 ELIMINAR DUPLICADOS
// ============================================================

function unicos(lista) {

    return [...new Set(

        lista
            .map(normalizarJid)
            .filter(Boolean)
    )]
}

function jidLid(value) {

    const v = String(value || '').trim()

    return /^\d+$/.test(v)

        ? v + '@lid'

        : v
}

// ============================================================
// 📱 IDENTIDADES DE PARTICIPANTES
// ============================================================

function idsMiembro(p) {

    if (!p || typeof p !== 'object') return []

    return unicos([
        p.id,
        p.jid,
        jidLid(p.lid),
        p.phoneNumber,
        p.pn,
        p.participant,
        p.participantAlt
    ])
}

function coincide(a, b) {

    return a.some(
        id => b.includes(id)
    )
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES PN / LID
// ============================================================

async function resolverIdentidad(
    conn,
    valores,
    miembros
) {

    let ids = unicos(valores)

    function ampliar() {

        let cambio = true

        while (cambio) {

            const n = ids.length

            for (const p of miembros) {

                const otros = idsMiembro(p)

                if (coincide(ids, otros)) {

                    ids = unicos([
                        ...ids,
                        ...otros
                    ])
                }
            }

            cambio = ids.length !== n
        }
    }

    ampliar()

    const repo = conn.signalRepository

    const mapping =
        repo &&
        repo.lidMapping

    if (

        mapping &&

        ids.length &&

        !(
            ids.some(j => j.endsWith('@lid')) &&
            ids.some(j => j.endsWith('@s.whatsapp.net'))
        )

    ) {

        const jid = ids[0]

        const lid = jid.endsWith('@lid')

        const fn = lid

            ? 'getPNForLID'

            : 'getLIDForPN'

        if (typeof mapping[fn] === 'function') {

            try {

                let alt = await conTimeout(

                    () => mapping[fn](jid),

                    CONFIG.timeoutIdentidad
                )

                if (
                    !lid &&
                    /^\d+$/.test(String(alt || ''))
                ) {

                    alt += '@lid'
                }

                ids = unicos([
                    ...ids,
                    alt
                ])

            } catch {}
        }
    }

    ampliar()

    return ids
}

// ============================================================
// 📢 ELEGIR MENCIÓN REAL
// ============================================================

function elegirMencion(
    ids,
    miembros,
    modo,
    preferido
) {

    const sufijo = modo === 'lid'

        ? '@lid'

        : '@s.whatsapp.net'

    const reales = unicos(

        miembros

            .filter(p =>
                coincide(
                    ids,
                    idsMiembro(p)
                )
            )

            .map(p =>
                p && (p.id || p.jid)
            )
    )

    const candidatos = unicos([
        ...reales,
        preferido,
        ...ids
    ]).filter(j => ids.includes(j))

    return candidatos.find(

        j => j.endsWith(sufijo)

    ) || candidatos[0] || ''
}

// ============================================================
// 📨 CONTEXTO DEL MENSAJE
// ============================================================

function contextoMensaje(m) {

    const raw = m.message || {}

    return (

        (m.msg && m.msg.contextInfo) ||

        m.contextInfo ||

        (
            raw.extendedTextMessage &&
            raw.extendedTextMessage.contextInfo
        ) ||

        (
            raw.imageMessage &&
            raw.imageMessage.contextInfo
        ) ||

        (
            raw.videoMessage &&
            raw.videoMessage.contextInfo
        ) ||

        (
            raw.documentMessage &&
            raw.documentMessage.contextInfo
        ) ||

        {}
    )
}

// ============================================================
// 🎯 OBTENER OBJETIVO
// Prioridad: citado > mencionado.
// ============================================================

function obtenerObjetivo(m, ignorarCita = false) {

    const q = m.quoted || {}

    const key = q.key || {}

    const ctx = contextoMensaje(m)

    const otroChat =
        q.chat ||
        key.remoteJid ||
        ctx.remoteJid

    const citado =

        otroChat && otroChat !== m.chat

            ? []

            : unicos([
                q.sender,
                q.participant,
                q.senderPn,
                jidLid(q.senderLid),
                key.participant,
                key.participantAlt,

                ctx.stanzaId &&
                ctx.quotedMessage &&
                ctx.participant
            ])

    if (!ignorarCita && citado.length) {

        return citado
    }

    const menciones = unicos([

        ...(
            Array.isArray(m.mentionedJid)

                ? m.mentionedJid

                : []
        ),

        ...(
            Array.isArray(ctx.mentionedJid)

                ? ctx.mentionedJid

                : []
        )
    ])

    return menciones.slice(0, 1)
}

// ============================================================
// 👑 OWNERS Y ADMINISTRADORES
// ============================================================

function privilegiado(
    m,
    e,
    ids,
    miembros
) {

    if (
        e.isAdmin ||
        e.isOwner ||
        e.isROwner ||
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) {

        return true
    }

    const admin = miembros.some(p =>

        p &&

        (
            p.admin === 'admin' ||
            p.admin === 'superadmin' ||
            p.admin === true
        ) &&

        coincide(
            ids,
            idsMiembro(p)
        )
    )

    if (admin) return true

    const owners = Array.isArray(global.owner)

        ? global.owner

        : []

    return owners.some(o =>

        ids.includes(

            normalizarJid(

                Array.isArray(o)

                    ? o[0]

                    : o
            )
        )
    )
}

// ============================================================
// 📋 MENÚ PRINCIPAL DE ACCIONES
// .menuacciones / .menua
// ============================================================

function menu(p) {

    const segundos = CONFIG.venganza / 1000

    const total = Object.keys(titulos).reduce(

        (n, cmd) =>

            n +
            acciones[cmd].length +
            sinObjetivo[cmd].length +
            aSiMismo[cmd].length,

        0
    )

    return `╭━━〔 🎭 𝐌𝐄𝐍𝐔́ 𝐀𝐂𝐂𝐈𝐎𝐍𝐄𝐒 〕━━⬣
┃ 🤖 *WHATSAPP-BOT* • V8.5
┃ 🎮 Juegos activados
╰━━━━━━━━━━━━━━━━━━⬣

╭━━〔 💥 𝐀𝐂𝐂𝐈𝐎𝐍𝐄𝐒 〕━━⬣
┃
┃ 👊 *${p}pegar*
┃ 🖐️ *${p}cachetear*
┃ 😂 *${p}nalgear*
┃ 👉 *${p}empujar*
┃ 🦷 *${p}morder*
┃ 🦵 *${p}patear*
┃
╰━━━━━━━━━━━━━━━━━━⬣

╭━━〔 🎉 𝐃𝐈𝐕𝐄𝐑𝐒𝐈𝐎́𝐍 〕━━⬣
┃
┃ 👻 *${p}asustar*
┃ 🤣 *${p}cosquillas*
┃ 🏃 *${p}perseguir*
┃ 💨 *${p}esquivar*
┃ 👏 *${p}aplaudir*
┃ 😜 *${p}trolear*
┃
╰━━━━━━━━━━━━━━━━━━⬣

╭━━〔 🔥 𝐕𝐄𝐍𝐆𝐀𝐍𝐙𝐀 〕━━⬣
┃
┃ 🔥 *${p}venganza*
┃ Citá una acción que hayas recibido.
┃ ⏳ ${segundos} segundos.
┃ 🎯 Una sola respuesta por acción.
┃
╰━━━━━━━━━━━━━━━━━━⬣

╭━━〔 💎 𝐑𝐀𝐑𝐄𝐙𝐀𝐒 〕━━⬣
┃
${RAREZAS.map(
    ([peso, nombre]) => `┃ ${nombre}: ${peso}%`
).join('\n')}
┃
╰━━━━━━━━━━━━━━━━━━⬣

╭━━〔 📖 𝐂𝐎́𝐌𝐎 𝐉𝐔𝐆𝐀𝐑 〕━━⬣
┃
┃ 🎯 Mencioná o citá a un participante.
┃ 💡 Ejemplo: *${p}pegar @usuario*
┃ 👤 Sin objetivo: acción individual.
┃ 🎲 ${total} frases disponibles.
┃ 🎭 ${Object.keys(titulos).length} acciones.
┃ 🛡️ Bromas ficticias y amistosas.
┃
┃ 📋 *${p}menuacciones* | *${p}menua*
┃
╰━━━━━━━━━━━━━━━━━━⬣

🤖 *WHATSAPP-BOT*`
}

// ============================================================
// 🎨 DISEÑO DE LAS ACCIONES
// ============================================================

function crearMensaje(
    titulo,
    usuario,
    objetivo,
    frase,
    nivel,
    pista
) {

    const especial = nivel === '🔴 Mítica'

        ? '\n┃ 🔥 *¡Acción mítica!*'

        : nivel === '🟡 Legendaria'

            ? '\n┃ 🏆 *¡Acción legendaria!*'

            : ''

    return `╭━━〔 ${titulo} 〕━━⬣
┃
┃ 👤 *Usuario:* ${usuario}${objetivo ? `\n┃ 🎯 *Objetivo:* ${objetivo}` : ''}
┃ ✨ *Rareza:* ${nivel}${especial}
┃
┃ ${frase}${pista ? `\n┃\n┃ ${pista}` : ''}
┃
╰━━━━━━━━━━━━━━━━━━⬣
🤖 *WHATSAPP-BOT*`
}

// ============================================================
// 🖥️ CONSOLA SIN SPAM
// Un error por etapa cada 60 segundos.
// ============================================================

function logError(etapa) {

    if (
        vigente(
            memoria.errores,
            etapa
        )
    ) return

    guardar(
        memoria.errores,
        etapa,
        Date.now() + CONFIG.error
    )

    console.error(
        `[ACCIONES-V8.5] ❌ ${etapa}`
    )
}

// ============================================================
// 🔥 IDENTIFICAR ACCIÓN CITADA
// ============================================================

function idCitado(m) {

    const q = m.quoted || {}

    const k = q.key || {}

    const ctx = contextoMensaje(m)

    const chat =
        q.chat ||
        k.remoteJid ||
        ctx.remoteJid

    if (chat && chat !== m.chat) return ''

    return (
        ctx.stanzaId ||
        k.id ||
        q.id ||
        ''
    )
}

// ============================================================
// 🛡️ VERIFICAR PARTICIPANTES
// ============================================================

function pertenece(ids, miembros) {

    return miembros.some(p =>

        coincide(
            ids,
            idsMiembro(p)
        )
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, e = {}) => {

    const conn = e.conn

    const chat = m.chat

    // ========================================================
    // 👥 EXCLUSIVAMENTE GRUPOS
    // ========================================================

    if (
        !conn ||
        !m.isGroup ||
        !String(chat || '').endsWith('@g.us')
    ) return

    let cmd = String(e.command || '')
        .toLowerCase()
        .replace(/^\./, '')

    const contra = cmd === 'venganza'

    const esMenu =
        cmd === 'menuacciones' ||
        cmd === 'menua'

    if (
        !contra &&
        !esMenu &&
        !Object.hasOwn(titulos, cmd)
    ) return

    const p = typeof e.usedPrefix === 'string'

        ? e.usedPrefix

        : '.'

    limpiarMemoria()

    // ========================================================
    // 🎮 COMPROBAR MINIJUEGOS
    // ========================================================

    if (!juegosActivos(chat)) {

        return avisoDesactivado(
            conn,
            m,
            p
        )
    }

    const key = m.key || {}

    const id = key.id || m.id

    const mensajeId = id

        ? `${chat}:${id}`

        : ''

    // ========================================================
    // 🚫 EVITAR COMANDOS DUPLICADOS
    // ========================================================

    if (
        mensajeId &&
        vigente(
            memoria.mensajes,
            mensajeId
        )
    ) return

    // ========================================================
    // 🛡️ CONTROL DE SPAM Y RECURSOS
    // ========================================================

    if (

        memoria.activos.has(chat) ||

        memoria.activos.size >= CONFIG.maxConcurrent ||

        vigente(
            memoria.grupos,
            chat
        )

    ) return

    memoria.activos.add(chat)

    let etapa = 'Identidad'

    let intento = false

    let autorIds = []

    let exento = false

    // ========================================================
    // 💾 REGISTRAR COOLDOWNS
    // ========================================================

    function registrar(objetivoIds = []) {

        const ahora = Date.now()

        guardar(
            memoria.grupos,
            chat,
            ahora + CONFIG.grupo
        )

        if (mensajeId) {

            guardar(
                memoria.mensajes,
                mensajeId,
                ahora + CONFIG.duplicado
            )
        }

        // Owners y admins sin cooldown personal.

        if (!exento) {

            for (const j of autorIds) {

                guardar(
                    memoria.usuarios,
                    `${chat}:${j}`,
                    ahora + CONFIG.usuario
                )
            }
        }

        // Protección del destinatario.
        // También se aplica a owners y admins.

        for (const j of objetivoIds) {

            guardar(
                memoria.objetivos,
                `${chat}:${j}`,
                ahora + CONFIG.objetivo
            )
        }
    }

    // ========================================================
    // 📤 ENVÍO CONTROLADO
    // ========================================================

    async function enviar(text, mentions = []) {

        intento = true

        etapa = 'Envío no confirmado'

        return conTimeout(

            () => {

                // Verificar nuevamente antes de enviar.

                if (!juegosActivos(chat)) return null

                return conn.sendMessage(

                    chat,

                    {
                        text,
                        mentions
                    },

                    {
                        quoted: m
                    }
                )
            },

            CONFIG.envio
        )
    }

    // ========================================================
    // 🔔 AVISOS SIN SPAM
    // ========================================================

    async function aviso(text) {

        if (!juegosActivos(chat)) return

        if (!esMenu) {

            const clave = `${chat}:${text}`

            if (
                vigente(
                    memoria.ayudas,
                    clave
                )
            ) return

            guardar(
                memoria.ayudas,
                clave,
                Date.now() + CONFIG.ayudaCooldown
            )
        }

        registrar()

        return enviar(text)
    }

    try {

        // ====================================================
        // 📋 MOSTRAR MENÚ
        // Máximo un menú cada 10 segundos por grupo.
        // ====================================================

        if (esMenu) {

            if (
                vigente(
                    memoria.menus,
                    chat
                )
            ) return

            guardar(
                memoria.menus,
                chat,
                Date.now() + CONFIG.menuCooldown
            )

            return await aviso(
                menu(p)
            )
        }

        // ====================================================
        // 🔥 BUSCAR VENGANZA
        // ====================================================

        const cita = contra

            ? idCitado(m)

            : ''

        const ref = cita

            ? `${chat}:${cita}`

            : ''

        const anterior = contra

            ? memoria.venganzas.get(ref)

            : null

        if (

            contra &&

            (
                !anterior ||
                anterior.vence <= Date.now()
            )

        ) {

            return await aviso(

                '🔥 Esa acción no está disponible. ' +
                'Citá una acción recibida en los últimos 60 segundos.'
            )
        }

        // ====================================================
        // 👥 OBTENER PARTICIPANTES
        // ====================================================

        let metadata =
            e.groupMetadata || {}

        let miembros =

            Array.isArray(metadata.participants) &&
            metadata.participants.length

                ? metadata.participants

                : (
                    Array.isArray(e.participants)

                        ? e.participants

                        : []
                )

        let objetivoRaw = contra

            ? anterior.autor

            : obtenerObjetivo(m)

        if (

            objetivoRaw.length &&

            !miembros.length &&

            typeof conn.groupMetadata === 'function'

        ) {

            try {

                metadata = await conTimeout(

                    () => conn.groupMetadata(chat),

                    CONFIG.timeoutMetadata

                ) || {}

                miembros = Array.isArray(
                    metadata.participants
                )

                    ? metadata.participants

                    : []

            } catch {}
        }

        // ====================================================
        // 👤 IDENTIFICAR AL AUTOR
        // ====================================================

        const autorRaw = unicos([
            key.participant,
            m.sender,
            key.participantAlt,
            m.senderPn,
            jidLid(m.senderLid)
        ])

        if (!autorRaw.length) return

        const bot = conn.user || {}

        // ====================================================
        // ⚡ RESOLVER PN / LID EN PARALELO
        // ====================================================

        let [a, objetivoIds, botIds] =

            await Promise.all([

                resolverIdentidad(
                    conn,
                    autorRaw,
                    miembros
                ),

                resolverIdentidad(
                    conn,
                    objetivoRaw,
                    miembros
                ),

                resolverIdentidad(
                    conn,
                    [
                        bot.id,
                        bot.jid,
                        jidLid(bot.lid),
                        bot.phoneNumber
                    ],
                    miembros
                )
            ])

        autorIds = a

        // ====================================================
        // 🤖 SI SE CITA AL BOT, RESPETAR MENCIÓN EXPLÍCITA
        // ====================================================

        if (!contra && coincide(objetivoIds, botIds)) {

            const mencion = obtenerObjetivo(m, true)

            if (mencion.length) {

                objetivoRaw = mencion

                objetivoIds = await resolverIdentidad(
                    conn,
                    mencion,
                    miembros
                )
            }
        }

        // ====================================================
        // 👑 PERMISOS ESPECIALES
        // ====================================================

        exento = privilegiado(
            m,
            e,
            autorIds,
            miembros
        )

        // ====================================================
        // ⏳ COOLDOWN PERSONAL
        // ====================================================

        if (

            !exento &&

            autorIds.some(j =>

                vigente(
                    memoria.usuarios,
                    `${chat}:${j}`
                )
            )

        ) return

        if (!juegosActivos(chat)) return

        // ====================================================
        // 🔥 VALIDAR VENGANZA
        // Solo el destinatario original.
        // Una sola vez por acción.
        // Máximo 60 segundos.
        // ====================================================

        if (contra) {

            if (

                memoria.venganzas.get(ref) !== anterior ||

                anterior.vence <= Date.now()

            ) return

            const receptor = await resolverIdentidad(

                conn,

                anterior.objetivo,

                miembros
            )

            if (!coincide(autorIds, receptor)) {

                return await aviso(

                    '🔥 Solo quien recibió la acción puede devolverla.'
                )
            }

            if (

                anterior.vence <= Date.now() ||

                memoria.venganzas.get(ref) !== anterior

            ) return

            // Recuperar la acción original.

            cmd = anterior.cmd
        }

        // ====================================================
        // 😅 DETECTAR AUTOMENCIÓN
        // ====================================================

        const propio = coincide(
            autorIds,
            objetivoIds
        )

        // ====================================================
        // 🛡️ EVITAR MENCIONAR USUARIOS AJENOS AL GRUPO
        // ====================================================

        if (

            objetivoRaw.length &&

            !propio &&

            !pertenece(
                objetivoIds,
                miembros
            )

        ) {

            return await aviso(

                '🎯 No pude verificar al participante. ' +
                'Mencionalo o citá un mensaje suyo.'
            )
        }

        // ====================================================
        // 🤖 EVITAR OBJETIVOS ACCIDENTALES AL BOT
        // ====================================================

        if (

            !propio &&

            coincide(
                objetivoIds,
                botIds
            )

        ) {

            return await aviso(

                '🤖 Para devolver una acción del bot, ' +
                'citá el mensaje con ' +
                p +
                'venganza.'
            )
        }

        // ====================================================
        // 📢 ELEGIR FORMATO REAL DE MENCIÓN
        // ====================================================

        const modo = String(

            metadata.addressingMode ||

            key.addressingMode ||

            (
                autorRaw[0].endsWith('@lid')

                    ? 'lid'

                    : 'pn'
            )

        ).toLowerCase()

        const autor = elegirMencion(
            autorIds,
            miembros,
            modo,
            autorRaw[0]
        )

        const objetivo = propio

            ? ''

            : elegirMencion(
                objetivoIds,
                miembros,
                modo,
                objetivoRaw[0]
            )

        if (
            !autor ||
            (contra && !objetivo)
        ) return

        // ====================================================
        // 🚫 PROTEGER AL DESTINATARIO CONTRA SPAM
        // También se aplica a owners y administradores.
        // ====================================================

        if (

            objetivo &&

            objetivoIds.some(j =>

                vigente(
                    memoria.objetivos,
                    `${chat}:${j}`
                )
            )

        ) return

        // Comprobar nuevamente los minijuegos.

        if (!juegosActivos(chat)) return

        // ====================================================
        // 🎭 SELECCIONAR TIPO DE ACCIÓN
        // ====================================================

        const tipo = propio

            ? 'propio'

            : objetivo

                ? 'objetivo'

                : 'solo'

        const lista = propio

            ? aSiMismo[cmd]

            : objetivo

                ? acciones[cmd]

                : sinObjetivo[cmd]

        // ====================================================
        // 👥 PREPARAR MENCIONES
        // ====================================================

        const usuario =
            '@' + autor.split('@')[0]

        const destino = objetivo

            ? '@' + objetivo.split('@')[0]

            : ''

        // ====================================================
        // 🎲 ELEGIR FRASE SIN REPETIR
        // ====================================================

        const frase = fraseAleatoria(

            chat,

            cmd,

            tipo,

            lista

        )
            .replace(/@USER/g, usuario)
            .replace(/@TARGET/g, destino)

        // ====================================================
        // 💎 ELEGIR RAREZA
        // ====================================================

        const nivel = rareza()

        // ====================================================
        // 🔥 AVISO DE VENGANZA
        // No se incluye en contraataques.
        // Evita cadenas infinitas.
        // ====================================================

        const pista = objetivo && !contra

            ? `🔥 El destinatario puede citar con *${p}venganza* (${CONFIG.venganza / 1000} s).`

            : ''

        // ====================================================
        // 💾 REGISTRAR ACCIÓN
        // ====================================================

        registrar(

            objetivo

                ? objetivoIds

                : []
        )

        // Consumir la venganza antes del envío.

        if (contra) {

            memoria.venganzas.delete(ref)
        }

        // ====================================================
        // 📤 ENVIAR ACCIÓN
        // ====================================================

        const resultado = await enviar(

            crearMensaje(

                contra

                    ? '🔥 𝐕𝐄𝐍𝐆𝐀𝐍𝐙𝐀'

                    : titulos[cmd],

                usuario,

                destino,

                frase,

                nivel,

                pista
            ),

            unicos([
                autor,
                objetivo
            ])
        )

        // ====================================================
        // 💾 GUARDAR ACCIÓN PARA POSIBLE VENGANZA
        // ====================================================

        const enviadoId =

            resultado &&

            resultado.key &&

            resultado.key.id

        if (

            enviadoId &&

            objetivo &&

            !contra &&

            juegosActivos(chat)

        ) {

            guardar(

                memoria.venganzas,

                `${chat}:${enviadoId}`,

                {
                    cmd,

                    autor: [...autorIds],

                    objetivo: [...objetivoIds],

                    vence:

                        Date.now() +

                        CONFIG.venganza
                }
            )
        }

    } catch {

        // ====================================================
        // ❌ CONTROL DE ERRORES SIN SPAM
        // ====================================================

        logError(etapa)

        // No repetir un envío que no fue confirmado.

        if (

            !intento &&

            juegosActivos(chat)

        ) {

            try {

                await aviso(
                    '❌ No pude realizar la acción.'
                )

            } catch {}
        }

    } finally {

        // ====================================================
        // 🧹 LIBERAR RECURSOS
        // ====================================================

        memoria.activos.delete(chat)
    }
}

// ============================================================
// ⚙️ REGISTRO DE COMANDOS
// ============================================================

handler.command = new RegExp(

    '^(?:' +

    [
        ...Object.keys(titulos),
        'venganza',
        'menuacciones',
        'menua'
    ].join('|') +

    ')$',

    'i'
)

handler.help = [
    ...Object.keys(titulos).map(
        cmd => `${cmd} @usuario`
    ),
    'venganza',
    'menuacciones',
    'menua'
]

handler.tags = ['fun']

handler.group = true

export default handler
