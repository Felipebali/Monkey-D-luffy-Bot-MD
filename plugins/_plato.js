
// 📂 plugins/juegos-opciones.js
// 🤖 WHATSAPP-BOT
// 🎲 OPCIONES WORLD ULTRA V3.0
// ✨ Emoji Challenge Edition

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    aviso: 15000,
    error: 3500,
    avisoPartida: 5000,
    esperaPista: 8000,
    esperaEnvio: 15000,
    maxHistoriales: 1000,
    maxRanking: 10
}

const NIVELES = {
    facil: {
        nombre: '🟢 Fácil',
        tiempo: 30000,
        puntos: 10
    },
    normal: {
        nombre: '🟡 Normal',
        tiempo: 25000,
        puntos: 20
    },
    dificil: {
        nombre: '🔴 Difícil',
        tiempo: 20000,
        puntos: 30
    }
}

// ============================================================
// 🎲 BASE DE DATOS — 72 PREGUNTAS
// 4 preguntas por dificultad en cada categoría.
// ============================================================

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

// ============================================================
// 📚 PREPARAR PREGUNTAS
// ============================================================

const PREGUNTAS = Object.entries(BANCO).flatMap(

    ([categoria, lista]) => lista.map(

        ([name, hint, nombres], i) => ({

            id: categoria + ':' + i,
            categoria,
            name,
            hint,
            nombres: nombres || [],
            nivel: Object.keys(NIVELES)[Math.floor(i / 4)]
        })
    )
)

// ============================================================
// 💾 SISTEMA DE PARTIDAS
// ============================================================

const partidas = new Map()
const recientes = new Map()
const avisos = new Map()

const own = (obj, key) =>
    Object.prototype.hasOwnProperty.call(obj, key)

// ============================================================
// 🎲 FUNCIONES ALEATORIAS
// ============================================================

const elegir = lista =>
    lista[randomInt(lista.length)]

function mezclar(lista) {

    const r = [...lista]

    for (let i = r.length - 1; i > 0; i--) {

        const j = randomInt(i + 1)

        const temp = r[i]

        r[i] = r[j]

        r[j] = temp
    }

    return r
}

// ============================================================
// 🔤 NORMALIZAR TEXTO
// ============================================================

function normalizar(v) {

    return String(v || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// 👤 NORMALIZAR IDENTIFICADORES
// ============================================================

function jid(v) {

    const s = String(v || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\d+$/.test(s)) {

        return s + '@s.whatsapp.net'
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(s)

        ? s

        : null
}

// ============================================================
// 🛡️ VALIDAR GRUPO
// ============================================================

function esGrupo(m) {

    return Boolean(

        m &&

        m.isGroup &&

        String(m.chat).endsWith('@g.us')
    )
}

// ============================================================
// 🎮 CONTROL DE MINIJUEGOS
// ============================================================

function juegosActivos(chat) {

    const db = global.db

    const c =
        db &&
        db.data &&
        db.data.chats &&
        db.data.chats[chat]

    return Boolean(

        c &&

        c.games &&

        c.juegos !== false
    )
}

// ============================================================
// ⚠️ AVISO UNIFICADO
// ============================================================

async function avisarDesactivados(m, conn, p = '.') {

    const ahora = Date.now()

    for (const [chat, t] of avisos) {

        if (ahora - t >= CONFIG.aviso) {

            avisos.delete(chat)
        }
    }

    if (avisos.has(m.chat)) return

    avisos.set(m.chat, ahora)

    try {

        await conn.sendMessage(

            m.chat,

            {
                text: `🎮 *Los minijuegos están desactivados.*

💡 Usá *${p}juegos* para activarlos.`
            },

            { quoted: m }
        )

    } catch {}
}

function responder(conn, m, text, mentions = []) {

    if (!juegosActivos(m.chat)) return

    return conn.sendMessage(

        m.chat,

        {
            text,
            mentions
        },

        { quoted: m }
    )
}

// ============================================================
// 🔗 IDENTIDAD PN / LID
// ============================================================

function identidad(m, extra, id = m.sender) {

    const principal = jid(id)

    if (!principal) return []

    const ids = new Set([principal])

    if (principal === jid(m.sender)) {

        for (const v of [

            m.senderPn,

            m.senderLid,

            m.key && m.key.participantAlt

        ]) {

            const alt = jid(v)

            if (alt) ids.add(alt)
        }
    }

    const members =

        extra.groupMetadata &&

        extra.groupMetadata.participants

    if (Array.isArray(members)) {

        for (const member of members) {

            if (!member) continue

            const values = [

                member.id,

                member.jid,

                member.lid,

                member.phoneNumber

            ].map(jid).filter(Boolean)

            if (values.some(v => ids.has(v))) {

                for (const v of values) {

                    ids.add(v)
                }
            }
        }
    }

    return [...ids]
}

// ============================================================
// 💾 ESTADÍSTICAS PERSISTENTES
// ============================================================

function registro(chat) {

    if (!global.db || !global.db.data) {

        throw new Error('Base de datos no disponible')
    }

    const db = global.db.data

    if (

        !db.optionWorld ||

        typeof db.optionWorld !== 'object'

    ) {

        db.optionWorld = {}
    }

    if (!db.optionWorld[chat]) {

        db.optionWorld[chat] = {

            partidas: 0,

            acertadas: 0,

            usuarios: {}
        }
    }

    const r = db.optionWorld[chat]

    if (

        !r.usuarios ||

        typeof r.usuarios !== 'object'

    ) {

        r.usuarios = {}
    }

    return r
}

function numero(v) {

    return Number.isFinite(Number(v))

        ? Math.max(0, Number(v))

        : 0
}

function estadistica(r, ids, crear = false) {

    const existentes = Object.keys(r.usuarios)

        .filter(k => ids.includes(jid(k)))

    const key =

        existentes.find(k =>
            jid(k).endsWith('@s.whatsapp.net')
        ) ||

        existentes[0] ||

        ids.find(v =>
            v.endsWith('@s.whatsapp.net')
        ) ||

        ids[0]

    if (!key) return null

    if (!own(r.usuarios, key)) {

        const inicial = {

            puntos: 0,

            victorias: 0,

            errores: 0,

            racha: 0,

            mejorRacha: 0
        }

        if (!crear) return inicial

        r.usuarios[key] = inicial
    }

    return r.usuarios[key]
}

// ============================================================
// 🏅 SISTEMA DE RANGOS
// ============================================================

function rango(p) {

    if (p >= 3000) return '👑 Leyenda Emoji'

    if (p >= 1500) return '💎 Maestro'

    if (p >= 750) return '🔥 Experto'

    if (p >= 300) return '⭐ Avanzado'

    if (p >= 100) return '🎯 Explorador'

    return '🌱 Principiante'
}

// ============================================================
// 🧠 PREGUNTAS SIN REPETICIONES
// ============================================================

function pregunta(chat, categoria, nivel) {

    const pool = PREGUNTAS.filter(q =>

        (!categoria || q.categoria === categoria) &&

        (!nivel || q.nivel === nivel)
    )

    let h = recientes.get(chat) || {

        usadas: new Set(),

        ultima: null
    }

    let libres = pool.filter(q =>

        !h.usadas.has(q.id)
    )

    // Reiniciar el ciclo cuando no queden preguntas.

    if (!libres.length) {

        for (const q of pool) {

            h.usadas.delete(q.id)
        }

        libres = pool.filter(q =>

            q.id !== h.ultima
        )

        if (!libres.length) libres = pool
    }

    const q = elegir(libres)

    h.usadas.add(q.id)

    h.ultima = q.id

    recientes.delete(chat)

    recientes.set(chat, h)

    while (recientes.size > CONFIG.maxHistoriales) {

        recientes.delete(
            recientes.keys().next().value
        )
    }

    return q
}

// ============================================================
// 🔀 GENERAR ALTERNATIVAS
// ============================================================

function alternativas(q) {

    const otras = mezclar(

        PREGUNTAS.filter(v =>

            v.categoria === q.categoria &&

            v.id !== q.id &&

            v.hint !== q.hint
        )
    )

    return mezclar([

        q,

        ...otras.slice(0, 3)
    ])
}

// ============================================================
// 🧹 CERRAR PARTIDA
// ============================================================

function cerrar(chat, g) {

    if (!g || partidas.get(chat) !== g) {

        return false
    }

    clearTimeout(g.timeout)

    clearTimeout(g.pendiente)

    clearInterval(g.vigilancia)

    partidas.delete(chat)

    return true
}

// ============================================================
// ⏰ TIEMPO AGOTADO
// ============================================================

async function expirar(chat, g, conn) {

    if (!cerrar(chat, g) || !juegosActivos(chat)) {

        return
    }

    try {

        await conn.sendMessage(

            chat,

            {
                text: `⏰ *¡TIEMPO AGOTADO!*

🎯 Era *${g.q.name}* ${g.q.hint}

> OPCIONES WORLD ULTRA V3`
            },

            { quoted: g.message }
        )

    } catch {}
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function menu(p) {

    return `╭━━〔 🎲 *OPCIONES WORLD ULTRA* 〕━━╮
┃ 72 desafíos • 6 categorías
┃ ${p}opcion — Jugar al azar
┃ ${p}opcion comidas
┃ ${p}opcion animales
┃ ${p}opcion objetos
┃ ${p}opcion personajes
┃ ${p}opcion peliculas
┃ ${p}opcion frases
┃ ${p}opcion facil / normal / dificil
┃ ${p}opcion comidas dificil
┃ ${p}opcion pista
┃ ${p}opcion estado
┃ ${p}opcion ranking
┃ ${p}opcion perfil [@tag]
┃ ${p}opcion cancelar (admin/owner)
╰━━━━━━━━━━━━━━━━━━╯

🟢 Fácil: 30s / 10 pts
🟡 Normal: 25s / 20 pts
🔴 Difícil: 20s / 30 pts

⚡ +5 pts si acertás en 5s.
🔥 Bonus por racha desde 3 victorias.
💡 Una pista elimina dos opciones y reduce los puntos base a la mitad.

> 🐾 WHATSAPP-BOT`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, extra = {}) => {

    const conn = extra.conn

    if (!conn || !esGrupo(m)) return

    const p = extra.usedPrefix || '.'

    const chat = m.chat

    // ========================================================
    // 🎮 COMPROBAR ESTADO
    // ========================================================

    if (!juegosActivos(chat)) {

        cerrar(chat, partidas.get(chat))

        return avisarDesactivados(m, conn, p)
    }

    const texto = normalizar(

        typeof extra.text === 'string'

            ? extra.text

            : (extra.args || []).join(' ')
    )

    const tokens = texto.split(' ').filter(Boolean)

    const accion = tokens[0] || ''

    let g = partidas.get(chat)

    try {

        // ====================================================
        // 📋 MENÚ Y AYUDA
        // ====================================================

        if (

            [
                'menuopcion',
                'menuopciones'
            ].includes(
                String(extra.command).toLowerCase()
            ) ||

            [
                'menu',
                'ayuda',
                'categorias',
                'help'
            ].includes(accion)

        ) {

            return responder(conn, m, menu(p))
        }

        // ====================================================
        // 🏆 RANKING
        // ====================================================

        if (['ranking', 'top', 'tabla'].includes(accion)) {

            const lista = Object.entries(
                registro(chat).usuarios
            )

                .filter(([k, u]) =>

                    jid(k) &&

                    u &&

                    numero(u.puntos) > 0
                )

                .sort((a, b) =>

                    numero(b[1].puntos) -
                    numero(a[1].puntos) ||

                    numero(b[1].victorias) -
                    numero(a[1].victorias)
                )

                .slice(0, CONFIG.maxRanking)

            const ranking = lista.map(([k, u], i) =>

                `${i + 1}. @${jid(k).split('@')[0]} — ${numero(u.puntos)} pts | ${numero(u.victorias)} aciertos`

            ).join('\n')

            return responder(

                conn,

                m,

                `🏆 *RANKING DE OPCIONES*

${ranking || 'Todavía no hay ganadores.'}`,

                lista.map(([k]) => jid(k))
            )
        }

        // ====================================================
        // 👤 PERFIL DEL JUGADOR
        // ====================================================

        if (['perfil', 'stats', 'puntos'].includes(accion)) {

            const target = jid(

                (m.mentionedJid || [])[0] ||

                (m.quoted && m.quoted.sender) ||

                m.sender
            )

            if (!target) return

            const u = estadistica(

                registro(chat),

                identidad(m, extra, target)
            )

            return responder(

                conn,

                m,

                `👤 *PERFIL DE OPCIONES*

@${target.split('@')[0]}
${rango(numero(u.puntos))}

⭐ Puntos: ${numero(u.puntos)}
🏆 Aciertos: ${numero(u.victorias)}
❌ Errores: ${numero(u.errores)}
🔥 Racha: ${numero(u.racha)}
⚡ Mejor racha: ${numero(u.mejorRacha)}`,

                [target]
            )
        }

        // Comprobar vencimiento de partida.

        if (

            g &&

            g.messageId &&

            Date.now() >= g.expira

        ) {

            await expirar(chat, g, conn)

            g = partidas.get(chat)
        }

        if (!juegosActivos(chat)) return

        // ====================================================
        // 🛑 CANCELAR PARTIDA
        // ====================================================

        if (['cancelar', 'stop', 'terminar'].includes(accion)) {

            if (!(

                extra.isAdmin ||

                extra.isOwner ||

                extra.isROwner ||

                m.fromMe

            )) {

                return responder(

                    conn,

                    m,

                    '🚫 Solo admins y owners pueden cancelar.'
                )
            }

            return responder(

                conn,

                m,

                cerrar(chat, g)

                    ? '🛑 Partida cancelada.'

                    : '🎲 No hay partida activa.'
            )
        }

        // ====================================================
        // 📊 ESTADO DE PARTIDA
        // ====================================================

        if (['estado', 'partida'].includes(accion)) {

            return responder(

                conn,

                m,

                !g

                    ? '🎲 No hay partida activa.'

                    : !g.messageId

                        ? '⏳ Preparando pregunta...'

                        : `🎲 *PARTIDA ACTIVA*

Categoría: ${g.q.categoria}
Nivel: ${NIVELES[g.q.nivel].nombre}
⏳ ${Math.ceil(Math.max(0, g.expira - Date.now()) / 1000)}s
💡 Pista: ${g.pista ? 'Usada' : 'Disponible después de 8s'}`
            )
        }

        // ====================================================
        // 💡 SISTEMA DE PISTAS
        // ====================================================

        if (['pista', 'hint', 'ayudita'].includes(accion)) {

            if (!g || !g.messageId) {

                return responder(

                    conn,

                    m,

                    '🎲 No hay pregunta activa.'
                )
            }

            if (g.pista) return

            if (Date.now() - g.inicio < CONFIG.esperaPista) {

                return responder(

                    conn,

                    m,

                    '⏳ Esperá 8 segundos desde el inicio.'
                )
            }

            const incorrectas = mezclar(

                g.options

                    .map((v, i) => ({ v, i }))

                    .filter(x => x.v.id !== g.q.id)
            )

            const restantes = [

                g.correcta,

                incorrectas[0].i

            ].sort((a, b) => a - b)

            g.pista = true

            const opcionesPista = restantes.map(i =>

                `${i + 1}. ${g.options[i].name} (${String.fromCharCode(65 + i)})`

            ).join('\n')

            const msg = await responder(

                conn,

                m,

                `💡 *PISTA*

${opcionesPista}

⭐ Puntos base reducidos a la mitad.

Citá esta pista o la pregunta.`
            )

            if (

                partidas.get(chat) === g &&

                juegosActivos(chat)

            ) {

                g.pistaId =

                    msg &&

                    msg.key &&

                    msg.key.id
            }

            return
        }

        // ====================================================
        // 🌍 CATEGORÍA Y DIFICULTAD
        // ====================================================

        const filtros = tokens.filter(t =>

            ![
                'jugar',
                'azar',
                'random',
                'mundial'
            ].includes(t)
        )

        const categoria = filtros.find(t =>

            own(BANCO, t)
        )

        const nivel = filtros.find(t =>

            own(NIVELES, t)
        )

        if (

            filtros.some(t =>

                !own(BANCO, t) &&

                !own(NIVELES, t)
            ) ||

            filtros.length > 2 ||

            new Set(filtros).size !== filtros.length ||

            filtros.filter(t => own(BANCO, t)).length > 1 ||

            filtros.filter(t => own(NIVELES, t)).length > 1

        ) {

            return responder(conn, m, menu(p))
        }

        // ====================================================
        // 🔒 EVITAR PARTIDAS SIMULTÁNEAS
        // ====================================================

        if (g) {

            if (

                Date.now() - g.ultimoAviso >=

                CONFIG.avisoPartida

            ) {

                g.ultimoAviso = Date.now()

                return responder(

                    conn,

                    m,

                    '⚠️ Ya hay una partida en curso.'
                )
            }

            return
        }

        // ====================================================
        // 🎲 PREPARAR PREGUNTA
        // ====================================================

        registro(chat)

        const q = pregunta(chat, categoria, nivel)

        const options = alternativas(q)

        const nivelInfo = NIVELES[q.nivel]

        g = {

            q,

            options,

            correcta: options.findIndex(v =>

                v.id === q.id
            ),

            pista: false,

            errores: new Map(),

            ultimoError: 0,

            ultimoAviso: Date.now()
        }

        // Reservar la partida antes de enviar.

        partidas.set(chat, g)

        // Vigilar si los juegos se desactivan.

        g.vigilancia = setInterval(() => {

            if (!juegosActivos(chat)) {

                cerrar(chat, g)
            }

        }, 500)

        g.vigilancia.unref()

        // Evitar partidas bloqueadas por envíos pendientes.

        g.pendiente = setTimeout(

            () => cerrar(chat, g),

            CONFIG.esperaEnvio
        )

        g.pendiente.unref()

        // ====================================================
        // 📤 ENVIAR PREGUNTA
        // ====================================================

        try {

            const lista = options.map((v, i) =>

                `┃ *${i + 1}.* ${v.name} (${String.fromCharCode(65 + i)})`

            ).join('\n')

            const msg = await conn.sendMessage(

                chat,

                {
                    text: `╭━━〔 🎲 *OPCIONES WORLD ULTRA* 〕━━╮
┃ 📚 ${q.categoria}
┃ ${nivelInfo.nombre}
┃
┃         ${q.hint}
┃
${lista}
╰━━━━━━━━━━━━━━━━━━╯

⏳ ${nivelInfo.tiempo / 1000}s | ⭐ ${nivelInfo.puntos} pts

💡 Citá este mensaje con número, letra o nombre.

> 🐾 Emoji Challenge Edition`
                }
            )

            // Verificar después del envío.

            if (

                partidas.get(chat) !== g ||

                !juegosActivos(chat)

            ) {

                cerrar(chat, g)

                return
            }

            if (!msg || !msg.key || !msg.key.id) {

                cerrar(chat, g)

                return
            }

            clearTimeout(g.pendiente)

            g.message = msg

            g.messageId = msg.key.id

            g.inicio = Date.now()

            g.expira = g.inicio + nivelInfo.tiempo

            const r = registro(chat)

            r.partidas = numero(r.partidas) + 1

            // =================================================
            // ⏰ TEMPORIZADOR
            // =================================================

            g.timeout = setTimeout(() => {

                expirar(chat, g, conn)

                    .catch(() => {})

            }, nivelInfo.tiempo)

            g.timeout.unref()

        } catch (err) {

            cerrar(chat, g)

            throw err
        }

    } catch (err) {

        console.error('[OPCIONES]', err.message)

        try {

            await responder(

                conn,

                m,

                '❌ No se pudo ejecutar el juego.'
            )

        } catch {}
    }
}

// ============================================================
// 🎯 VERIFICACIÓN AUTOMÁTICA DE RESPUESTAS
// ============================================================

handler.before = async (m, extra = {}) => {

    const conn = extra.conn

    if (!conn || !esGrupo(m)) return

    const chat = m.chat

    const g = partidas.get(chat)

    if (!g) return

    // ========================================================
    // 🎮 VERIFICAR ESTADO DE JUEGOS
    // ========================================================

    if (!juegosActivos(chat)) {

        cerrar(chat, g)

        // No avisar por mensajes normales.

        return
    }

    if (

        !g.messageId ||

        m.fromMe ||

        typeof m.text !== 'string' ||

        !m.quoted

    ) {

        return
    }

    // ========================================================
    // 💬 VALIDAR MENSAJE CITADO
    // ========================================================

    const citado =

        (m.quoted.key && m.quoted.key.id) ||

        m.quoted.id ||

        m.quoted.stanzaId

    if (

        !citado ||

        (
            citado !== g.messageId &&

            citado !== g.pistaId
        )

    ) {

        return
    }

    const raw = m.text.trim()

    // Ignorar comandos y mensajes demasiado largos.

    if (

        !raw ||

        raw.length > 160 ||

        /^[.!#/$]/.test(raw) ||

        (
            extra.usedPrefix &&

            raw.startsWith(extra.usedPrefix)
        )

    ) {

        return
    }

    // Verificar tiempo restante.

    if (Date.now() >= g.expira) {

        return expirar(chat, g, conn)
    }

    // ========================================================
    // 🔤 INTERPRETAR RESPUESTA
    // ========================================================

    const respuesta = normalizar(raw)

    const indice =

        /^[1-4]$/.test(respuesta)

            ? Number(respuesta) - 1

            : /^[a-d]$/.test(respuesta)

                ? 'abcd'.indexOf(respuesta)

                : g.options.findIndex(v =>

                    [

                        v.name,

                        ...v.nombres

                    ].some(n =>

                        normalizar(n) === respuesta
                    )
                )

    // Ignorar mensajes que no sean alternativas válidas.

    if (indice < 0) return

    const ids = identidad(m, extra)

    const sender = jid(m.sender)

    if (!sender || !ids.length) return

    try {

        const r = registro(chat)

        const u = estadistica(r, ids, true)

        const ahora = Date.now()

        // ====================================================
        // 🏆 RESPUESTA CORRECTA
        // ====================================================

        if (indice === g.correcta) {

            // Cerrar antes de asignar puntos.
            // Evita dos ganadores simultáneos.

            if (

                !cerrar(chat, g) ||

                !juegosActivos(chat)

            ) {

                return
            }

            const segundos = Math.max(

                0,

                ahora - g.inicio

            ) / 1000

            const base = NIVELES[g.q.nivel].puntos

            // Actualizar rachas.

            u.racha = numero(u.racha) + 1

            u.mejorRacha = Math.max(

                numero(u.mejorRacha),

                u.racha
            )

            // ⚡ Bonificación de velocidad.

            const bonus = segundos <= 5

                ? 5

                : 0

            // 🔥 Bonificación por racha.

            const racha = u.racha >= 3

                ? Math.min(20, u.racha * 2)

                : 0

            // 💡 Reducir puntos si utilizó pista.

            const puntos =

                (
                    g.pista

                        ? Math.floor(base / 2)

                        : base
                ) +

                bonus +

                racha

            // Guardar estadísticas.

            u.puntos = numero(u.puntos) + puntos

            u.victorias = numero(u.victorias) + 1

            r.acertadas = numero(r.acertadas) + 1

            // =================================================
            // 🎉 MENSAJE DE GANADOR
            // =================================================

            return await responder(

                conn,

                m,

                `╭━━〔 🏆 *¡CORRECTO!* 〕━━╮
┃ 👑 @${sender.split('@')[0]}
┃ 🎯 ${g.q.name} ${g.q.hint}
┃ ⚡ ${segundos.toFixed(1)}s
┃ ⭐ +${puntos} puntos
┃ 🔥 Racha: ${u.racha}
┃ 🏅 ${rango(u.puntos)}
╰━━━━━━━━━━━━━━━━━━╯

Total: *${u.puntos} pts*${bonus ? '\n⚡ Bonus velocidad: +5' : ''}${racha ? '\n🔥 Bonus racha: +' + racha : ''}`,

                [sender]
            )
        }

        // ====================================================
        // ❌ RESPUESTA INCORRECTA
        // ====================================================

        const key = Object.keys(r.usuarios).find(k =>

            r.usuarios[k] === u

        ) || sender

        // Antispam individual.

        if (

            ahora - (g.errores.get(key) || 0) <

            CONFIG.error

        ) {

            return
        }

        g.errores.set(key, ahora)

        u.errores = numero(u.errores) + 1

        // Perder racha al equivocarse.

        u.racha = 0

        // Antispam general del grupo.

        if (

            ahora - g.ultimoError <

            CONFIG.error

        ) {

            return
        }

        g.ultimoError = ahora

        return await responder(

            conn,

            m,

            `❌ ¡Incorrecto!

⏳ Quedan *${Math.ceil((g.expira - ahora) / 1000)}s*.`
        )

    } catch (err) {

        console.error(

            '[OPCIONES] Respuesta:',

            err.message
        )
    }
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.help = [

    'opcion',

    'varios',

    'plato',

    'menuopcion',

    'menuopciones'
]

handler.command = handler.help

handler.tags = ['juegos']

handler.group = true

handler.register = false

handler.limit = false

handler.admin = false

handler.owner = false

handler.rowner = false

handler.botAdmin = false

export default handler
