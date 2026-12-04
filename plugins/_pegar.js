
// 📂 plugins/acciones.js
// 🤖 WHATSAPP-BOT
// ============================================================
// 🎭 ACCIONES ULTRA V5.5
// ULTIMATE EDITION
//
// ✅ 108 frases
// ✅ Menciones PN / LID
// ✅ Frases sin repetir
// ✅ Protección antispam
// ✅ Integración con .juegos
// ✅ Consola limpia
// ✅ Exclusivamente grupos
// ============================================================

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cooldownUsuario: 5000,
    cooldownGrupo: 2000,
    cooldownObjetivo: 10000,
    cooldownAviso: 15000,
    cooldownError: 60000,

    memoriaMensaje: 120000,

    timeoutIdentidad: 1500,
    timeoutMetadata: 5000,

    maxMemoria: 3000,
    maxHistorial: 1000,
    maxConcurrent: 3,

    mostrarErrores: true
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.acciones.v55'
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
        errores: new Map()
    }
}

const memoria = global[REGISTRO]

// ============================================================
// 🎭 FRASES DE LAS ACCIONES
// ============================================================

const acciones = {

    // ========================================================
    // 👊 PEGAR
    // ========================================================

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

    // ========================================================
    // 🖐️ CACHETEAR
    // ========================================================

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

    // ========================================================
    // 😂 NALGEAR
    // ========================================================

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

    // ========================================================
    // 👉 EMPUJAR
    // ========================================================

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
    ]
}

// ============================================================
// 🏷️ TÍTULOS
// ============================================================

const titulos = {
    pegar: '👊 𝐏𝐄𝐆𝐀𝐑',
    cachetear: '🖐️ 𝐂𝐀𝐂𝐇𝐄𝐓𝐄𝐀𝐑',
    nalgear: '😂 𝐁𝐑𝐎𝐌𝐀',
    empujar: '👉 𝐄𝐌𝐏𝐔𝐉𝐀𝐑'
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
// 🧹 LIMPIAR MEMORIA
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
// 🔔 AVISO DE MINIJUEGOS DESACTIVADOS
// Máximo un aviso cada 15 segundos por grupo.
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
        Date.now() + CONFIG.cooldownAviso
    )

    try {

        await conn.sendMessage(
            m.chat,
            {
                text:
                    '🎮 *Los minijuegos están desactivados.*\n\n' +
                    `💡 Usá *${prefijo}juegos* para activarlos.`
            },
            {
                quoted: m
            }
        )

    } catch {}
}

// ============================================================
// ⏱️ TIMEOUT
// ============================================================

async function conTimeout(tarea, ms) {

    let timer

    try {

        return await Promise.race([

            Promise.resolve().then(tarea),

            new Promise((_, reject) => {

                timer = setTimeout(() => {

                    reject(
                        new Error('Timeout')
                    )

                }, ms)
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
// 👥 ELIMINAR IDENTIDADES DUPLICADAS
// ============================================================

function unicos(lista) {

    return [...new Set(

        lista
            .map(normalizarJid)
            .filter(Boolean)
    )]
}

// ============================================================
// 🔗 NORMALIZAR IDENTIFICADOR LID
// ============================================================

function jidLid(value) {

    const v = String(
        value || ''
    ).trim()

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

    // Vincular identidades mediante los participantes.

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

    const tieneLid = ids.some(
        j => j.endsWith('@lid')
    )

    const tienePn = ids.some(
        j => j.endsWith('@s.whatsapp.net')
    )

    if (
        mapping &&
        ids.length &&
        !(tieneLid && tienePn)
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
                    /^\d+$/.test(
                        String(alt || '')
                    )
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
// 📢 ELEGIR MENCIÓN REAL DEL GRUPO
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

            .map(p => p.id || p.jid)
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
// Prioridad: mensaje citado > mención.
// ============================================================

function obtenerObjetivo(m) {

    const q = m.quoted || {}

    const key = q.key || {}

    const ctx = contextoMensaje(m)

    const otroChat =
        q.chat ||
        key.remoteJid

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

    // Solamente un objetivo por acción.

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
// 🎨 DISEÑO WHATSAPP-BOT
// ============================================================

function crearMensaje(
    titulo,
    usuario,
    objetivo,
    frase
) {

    return `╭━━〔 ${titulo} 〕━━⬣
┃
┃ 👤 *Usuario:* ${usuario}${objetivo ? `\n┃ 🎯 *Objetivo:* ${objetivo}` : ''}
┃
┃ ${frase}
┃
╰━━━━━━━━━━━━━━━━━━⬣
🤖 *WHATSAPP-BOT*`
}

// ============================================================
// 🖥️ CONSOLA LIMPIA
// Un error por etapa cada 60 segundos.
// ============================================================

function logError(etapa) {

    if (
        !CONFIG.mostrarErrores ||
        vigente(
            memoria.errores,
            etapa
        )
    ) return

    guardar(
        memoria.errores,
        etapa,
        Date.now() + CONFIG.cooldownError
    )

    console.error(
        `[ACCIONES-V5.5] ❌ ${etapa}`
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, e = {}) => {

    const conn = e.conn

    // ========================================================
    // 👥 EXCLUSIVAMENTE GRUPOS
    // ========================================================

    if (
        !conn ||
        !m.isGroup ||
        !String(m.chat || '').endsWith('@g.us')
    ) return

    const chat = m.chat

    const cmd = String(e.command || '')
        .toLowerCase()
        .replace(/^\./, '')

    if (!Object.hasOwn(acciones, cmd)) {
        return
    }

    limpiarMemoria()

    const prefijo = typeof e.usedPrefix === 'string'

        ? e.usedPrefix

        : '.'

    // ========================================================
    // 🎮 COMPROBAR MINIJUEGOS
    // ========================================================

    if (!juegosActivos(chat)) {

        return avisoDesactivado(
            conn,
            m,
            prefijo
        )
    }

    const key = m.key || {}

    // ========================================================
    // 🚫 EVITAR MENSAJES DUPLICADOS
    // ========================================================

    const idMensaje =
        key.id ||
        m.id

    const claveMensaje = idMensaje

        ? `${chat}:${idMensaje}`

        : ''

    if (
        claveMensaje &&
        vigente(
            memoria.mensajes,
            claveMensaje
        )
    ) return

    // ========================================================
    // 🛡️ PROTECCIÓN ANTISPAM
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

    let etapa = 'No pude resolver la identidad.'

    let envioIniciado = false

    try {

        // ====================================================
        // 👥 OBTENER PARTICIPANTES DEL GRUPO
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

        const objetivoRaw = obtenerObjetivo(m)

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
        // 👤 IDENTIFICAR AL REMITENTE
        // ====================================================

        const autorRaw = unicos([
            key.participant,
            m.sender,
            key.participantAlt,
            m.senderPn,
            jidLid(m.senderLid)
        ])

        if (!autorRaw.length) return

        // ====================================================
        // ⚡ RESOLVER PN / LID EN PARALELO
        // ====================================================

        const [autorIds, objetivoIds] =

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
                )
            ])

        // ====================================================
        // 📢 IDENTIFICAR EL FORMATO DE MENCIÓN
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

        if (!autor) return

        // ====================================================
        // 👑 EXENCIÓN DE OWNERS Y ADMINS
        // ====================================================

        const exento = privilegiado(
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

        // ====================================================
        // 🛡️ VERIFICAR QUE EL OBJETIVO SEA DEL GRUPO
        // ====================================================

        if (

            objetivoRaw.length &&

            (
                !objetivoIds.length ||

                !miembros.some(p =>

                    coincide(
                        objetivoIds,
                        idsMiembro(p)
                    )
                )
            ) &&

            !coincide(
                autorIds,
                objetivoIds
            )

        ) {

            if (!juegosActivos(chat)) return

            guardar(
                memoria.grupos,
                chat,
                Date.now() + CONFIG.cooldownGrupo
            )

            if (claveMensaje) {

                guardar(
                    memoria.mensajes,
                    claveMensaje,
                    Date.now() + CONFIG.memoriaMensaje
                )
            }

            if (!exento) {

                for (const j of autorIds) {

                    guardar(
                        memoria.usuarios,
                        `${chat}:${j}`,
                        Date.now() + CONFIG.cooldownUsuario
                    )
                }
            }

            envioIniciado = true

            await conn.sendMessage(

                chat,

                {
                    text:
                        '🎯 No pude verificar al participante. ' +
                        'Mencionalo o citá un mensaje suyo.'
                },

                {
                    quoted: m
                }
            )

            return
        }

        // ====================================================
        // 😅 DETECTAR AUTOMENCIÓN
        // ====================================================

        const propio = coincide(
            autorIds,
            objetivoIds
        )

        const objetivo =

            objetivoIds.length && !propio

                ? elegirMencion(
                    objetivoIds,
                    miembros,
                    modo,
                    objetivoRaw[0]
                )

                : ''

        // ====================================================
        // 🚫 EVITAR SPAM CONTRA UN MISMO USUARIO
        // ====================================================

        if (

            !exento &&

            objetivo &&

            objetivoIds.some(j =>

                vigente(
                    memoria.objetivos,
                    `${chat}:${j}`
                )
            )

        ) return

        // ====================================================
        // 🎭 ELEGIR TIPO DE FRASE
        // ====================================================

        const modoFrase = propio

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
        // 👤 PREPARAR MENCIONES
        // ====================================================

        const usuario =
            '@' + autor.split('@')[0]

        const destino = objetivo

            ? '@' + objetivo.split('@')[0]

            : ''

        // Volver a comprobar los minijuegos antes del envío.

        if (!juegosActivos(chat)) return

        // ====================================================
        // 🎲 GENERAR FRASE SIN REPETIR
        // ====================================================

        const frase = fraseAleatoria(

            chat,

            cmd,

            modoFrase,

            lista

        )

            .replace(/@USER/g, usuario)

            .replace(/@TARGET/g, destino)

        // ====================================================
        // 💾 REGISTRAR COOLDOWNS Y COMANDO
        // ====================================================

        const ahora = Date.now()

        guardar(

            memoria.grupos,

            chat,

            ahora + CONFIG.cooldownGrupo
        )

        if (claveMensaje) {

            guardar(

                memoria.mensajes,

                claveMensaje,

                ahora + CONFIG.memoriaMensaje
            )
        }

        if (!exento) {

            for (const j of autorIds) {

                guardar(

                    memoria.usuarios,

                    `${chat}:${j}`,

                    ahora + CONFIG.cooldownUsuario
                )
            }

            if (objetivo) {

                for (const j of objetivoIds) {

                    guardar(

                        memoria.objetivos,

                        `${chat}:${j}`,

                        ahora + CONFIG.cooldownObjetivo
                    )
                }
            }
        }

        // ====================================================
        // 📤 ENVIAR ACCIÓN
        // Solamente mencionar a quienes participan.
        // ====================================================

        etapa = 'No se confirmó el envío de la acción.'

        envioIniciado = true

        await conn.sendMessage(

            chat,

            {

                text: crearMensaje(

                    titulos[cmd],

                    usuario,

                    destino,

                    frase
                ),

                mentions: unicos([
                    autor,
                    objetivo
                ])
            },

            {

                quoted: m
            }
        )

    } catch {

        // ====================================================
        // ❌ ERRORES SIN SPAM
        // ====================================================

        logError(etapa)

        // No repetir un envío incierto.

        if (

            !envioIniciado &&

            juegosActivos(chat)

        ) {

            guardar(

                memoria.grupos,

                chat,

                Date.now() + CONFIG.cooldownGrupo
            )

            try {

                await conn.sendMessage(

                    chat,

                    {

                        text:
                            '❌ No pude realizar la acción.'
                    },

                    {

                        quoted: m
                    }
                )

            } catch {}
        }

    } finally {

        // Liberar el grupo.

        memoria.activos.delete(chat)
    }
}

// ============================================================
// ⚙️ REGISTRO DE COMANDOS
// ============================================================

handler.command =
    /^(pegar|cachetear|nalgear|empujar)$/i

handler.help = [
    'pegar @usuario',
    'cachetear @usuario',
    'nalgear @usuario',
    'empujar @usuario'
]

handler.tags = ['fun']

handler.group = true

export default handler
