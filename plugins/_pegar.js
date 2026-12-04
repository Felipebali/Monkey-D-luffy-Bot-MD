
// 📂 plugins/acciones.js
// 🤖 WHATSAPP-BOT
// ============================================================
// 🎭 ACCIONES ULTRA V7.0
// SOCIAL INTERACTION EDITION
//
// ✅ 6 acciones principales
// ✅ 240 frases
// ✅ 5 rarezas
// ✅ Sistema de venganza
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
    maxConcurrent: 3
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.acciones.v70'
)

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
    ]
}

// ============================================================
// 🏷️ TÍTULOS
// ============================================================

const titulos = {
    pegar: '👊 𝐏𝐄𝐆𝐀𝐑',
    cachetear: '🖐️ 𝐂𝐀𝐂𝐇𝐄𝐓𝐄𝐀𝐑',
    nalgear: '😂 𝐁𝐑𝐎𝐌𝐀',
    empujar: '👉 𝐄𝐌𝐏𝐔𝐉𝐀𝐑',
    morder: '🦷 𝐌𝐎𝐑𝐃𝐄𝐑',
    patear: '🦵 𝐏𝐀𝐓𝐄𝐀𝐑'
}

const nombres = {
    pegar: 'combate de almohadas',
    cachetear: 'escena de novela',
    nalgear: 'travesura de comedia',
    empujar: 'duelo de equilibrio',
    morder: 'mordida de caricatura',
    patear: 'patada de videojuego'
}

// ============================================================
// ✨ EXPANSIÓN DE FRASES
//
// 24 frases con objetivo.
// 8 frases sin objetivo.
// 8 frases para uno mismo.
//
// 40 frases por acción.
// 240 frases en total.
// ============================================================

for (const cmd of Object.keys(titulos)) {

    const n = nombres[cmd]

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

        if (n < peso) {
            return nombre
        }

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
        memoria.errores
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

function fraseAleatoria(
    chat,
    cmd,
    modo,
    lista
) {

    const clave = `${chat}:${cmd}:${modo}`

    const anterior = memoria.historial.get(clave)

    const ultima = anterior

        ? anterior.ultima

        : -1

    let disponibles = anterior

        ? [...anterior.disponibles]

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
// Un aviso cada 15 segundos por grupo.
// ============================================================

async function avisoDesactivado(
    conn,
    m,
    prefijo
) {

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

    if (typeof value !== 'string') {

        return ''
    }

    let jid = value
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid = jid.replace(/^\+/, '') +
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

    if (
        !p ||
        typeof p !== 'object'
    ) return []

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

        if (
            typeof mapping[fn] === 'function'
        ) {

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

            .map(p => p && (p.id || p.jid))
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

function obtenerObjetivo(m) {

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

    if (citado.length) {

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

    // Un objetivo por acción.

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
// 📋 MENÚ DE ACCIONES
// ============================================================

function menu(p) {

    return `╭━━〔 🎭 ACCIONES ULTRA V7.0 〕━━⬣
┃ 👊 ${p}pegar
┃ 🖐️ ${p}cachetear
┃ 😂 ${p}nalgear
┃ 👉 ${p}empujar
┃ 🦷 ${p}morder
┃ 🦵 ${p}patear
┃
┃ 🎯 Mencioná o citá a alguien.
┃ 🔥 ${p}venganza: citá una acción recibida.
┃ ⏳ Tenés 60 segundos para devolverla.
┃ 🎲 240 frases y 5 rarezas.
╰━━━━━━━━━━━━━━━━━━⬣
🤖 *WHATSAPP-BOT*`
}

// ============================================================
// 🎨 DISEÑO WHATSAPP-BOT
// ============================================================

function crearMensaje(
    titulo,
    usuario,
    objetivo,
    frase,
    nivel,
    pista
) {

    return `╭━━〔 ${titulo} 〕━━⬣
┃ 👤 *Usuario:* ${usuario}${objetivo ? `\n┃ 🎯 *Objetivo:* ${objetivo}` : ''}
┃ ✨ *Rareza:* ${nivel}
┃
┃ ${frase}${pista ? `\n┃\n┃ ${pista}` : ''}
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
        `[ACCIONES-V7.0] ❌ ${etapa}`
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

    if (
        chat &&
        chat !== m.chat
    ) return ''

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

    const esMenu = cmd === 'menuacciones'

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
    // 🚫 PROTECCIÓN CONTRA DUPLICADOS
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

    async function enviar(
        text,
        mentions = []
    ) {

        intento = true

        etapa = 'Envío no confirmado'

        return conTimeout(

            () => conn.sendMessage(

                chat,

                {
                    text,
                    mentions
                },

                {
                    quoted: m
                }
            ),

            CONFIG.envio
        )
    }

    async function aviso(text) {

        if (!juegosActivos(chat)) return

        registrar()

        return enviar(text)
    }

    try {

        // ====================================================
        // 📋 MOSTRAR MENÚ
        // ====================================================

        if (esMenu) {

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

                '🔥 Citá una acción recibida durante los últimos 60 segundos.'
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

        const objetivoRaw = contra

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
        // ⚡ RESOLUCIÓN PN / LID EN PARALELO
        // ====================================================

        const [a, objetivoIds, botIds] =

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
        // Una sola vez.
        // Máximo 60 segundos.
        // ====================================================

        if (contra) {

            if (

                memoria.venganzas.get(ref) !== anterior ||

                anterior.vence <= Date.now()

            ) return

            const receptor =

                await resolverIdentidad(

                    conn,

                    anterior.objetivo,

                    miembros
                )

            if (

                !coincide(
                    autorIds,
                    receptor
                )

            ) return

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
        // 🛡️ NO MENCIONAR USUARIOS AJENOS AL GRUPO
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

                '🎯 No pude verificar al participante. Mencionalo o citá un mensaje suyo.'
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

                '🤖 Para devolver una acción del bot, citá el mensaje con ' +

                p +

                'venganza.'
            )
        }

        // ====================================================
        // 📢 FORMATO REAL DE MENCIÓN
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
        // Incluye owners y administradores.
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

        // Comprobar nuevamente después de resolver identidades.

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
        // 🎲 ELEGIR FRASE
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
        // No se añade en contraataques.
        // Evita cadenas infinitas.
        // ====================================================

        const pista = objetivo && !contra

            ? `🔥 Citá con *${p}venganza* (60 s).`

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
        // No generar mensajes adicionales innecesarios.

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

handler.command =

    /^(pegar|cachetear|nalgear|empujar|morder|patear|venganza|menuacciones)$/i

handler.help = [

    ...Object.keys(titulos).map(
        cmd => `${cmd} @usuario`
    ),

    'venganza',

    'menuacciones'
]

handler.tags = ['fun']

handler.group = true

export default handler
