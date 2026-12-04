
// 📂 plugins/juegos-verdadoreto.js
// 🤖 WHATSAPP-BOT
// 🎭 VERDAD O RETO ULTRA V1.2
// ✨ Auto Response Edition

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    aviso: 15000,
    espera: 60000,
    desafio: 120000,
    envio: 15000,
    cooldown: 5000,
    maxGrupos: 1000,
    maxJugadores: 100,
    avisoOcupado: 3500
}

// ============================================================
// 🎲 BANCO DE PREGUNTAS Y RETOS
// ============================================================

const BANCO = {

    verdad: {

        diversion: [
            '¿Cuál fue tu momento más gracioso?',
            '¿Qué canción te sabés de memoria?',
            '¿Cuál es tu combinación de comida más rara?',
            '¿Qué personaje de ficción serías por un día?',
            '¿Qué talento inútil tenés?',
            '¿Cuál fue tu peor chiste?',
            '¿Qué película podrías mirar cien veces?',
            '¿Qué palabra pronunciabas mal de chico?',
            '¿Qué emoji te representa mejor?',
            '¿Qué moda antigua volverías a usar?'
        ],

        amistad: [
            '¿Qué valorás más en una amistad?',
            '¿Qué gesto sencillo te alegra el día?',
            '¿Cuál sería tu salida ideal con amigos?',
            '¿Qué cualidad admirás en las personas?',
            '¿Qué consejo le darías a un amigo?',
            '¿Qué recuerdo divertido querés compartir?',
            '¿Qué actividad grupal te gustaría organizar?',
            '¿Qué te hace reír incluso en un mal día?',
            '¿Qué regalo sencillo te haría ilusión?',
            '¿Cómo sería un día perfecto con tus amigos?'
        ],

        creatividad: [
            '¿Qué superpoder elegirías y por qué?',
            '¿Qué invento te gustaría crear?',
            '¿Cómo se llamaría una película sobre tu vida?',
            '¿Qué planeta imaginario visitarías?',
            '¿Qué nombre le pondrías a una banda musical?',
            '¿Qué animal fantástico tendrías de mascota?',
            '¿Qué habilidad aprenderías en un segundo?',
            '¿Cómo sería tu casa soñada?',
            '¿Qué harías si pudieras viajar al futuro?',
            '¿Qué tres objetos llevarías a una isla imaginaria?'
        ]
    },

    reto: {

        diversion: [
            'Contá un chiste en el grupo.',
            'Describí tu día usando solo cinco emojis.',
            'Inventá un trabalenguas de una línea.',
            'Escribí una frase como un villano de película.',
            'Inventá un apodo gracioso para vos mismo.',
            'Escribí el nombre de tres animales que empiecen con P.',
            'Escribí una oración sin usar la letra A.',
            'Inventá un titular de noticia absurda y ficticia.',
            'Describí una pizza usando palabras elegantes.',
            'Escribí una frase que rime con mate.'
        ],

        amistad: [
            'Escribí un mensaje positivo para todo el grupo.',
            'Inventá un saludo divertido para la comunidad.',
            'Compartí una recomendación musical sin enviar enlaces.',
            'Escribí tres cualidades de una buena amistad.',
            'Inventá un nombre para un equipo del grupo.',
            'Escribí una frase motivadora original.',
            'Proponé una actividad divertida para el grupo.',
            'Inventá un premio simpático para todo el grupo.',
            'Recomendá una película y explicá por qué.',
            'Escribí un agradecimiento general a tus amigos.'
        ],

        creatividad: [
            'Inventá una historia de exactamente diez palabras.',
            'Creá un eslogan para un kiosco imaginario.',
            'Inventá un superhéroe y su poder.',
            'Describí un país ficticio en tres líneas.',
            'Escribí un poema de dos versos.',
            'Inventá una nueva palabra y su significado.',
            'Creá una adivinanza sencilla.',
            'Inventá el título de una canción que no existe.',
            'Diseñá una mascota imaginaria usando solo texto.',
            'Inventá un final alternativo para un cuento conocido.'
        ]
    }
}

// ============================================================
// 💾 ESTADO EN MEMORIA
// ============================================================

const grupos = new Map()
const avisos = new Map()

const own = (o, k) =>
    Object.prototype.hasOwnProperty.call(o, k)

const elegir = a => a[randomInt(a.length)]

const num = v =>
    Number.isFinite(Number(v))
        ? Math.max(0, Number(v))
        : 0

const normalizar = v => String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

const esGrupo = m => Boolean(
    m &&
    m.isGroup &&
    String(m.chat || '').endsWith('@g.us')
)

const coincide = (a, b) =>
    a.some(v => b.includes(v))

const tag = id =>
    '@' + id.split('@')[0]

// ============================================================
// 👤 IDENTIFICADORES PN / LID
// ============================================================

function jid(v) {

    let s = String(v || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(s)) {
        s = s.replace(/^\+/, '') + '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(s)
        ? s
        : ''
}

function miembros(extra) {

    const p =
        extra.groupMetadata &&
        extra.groupMetadata.participants

    return Array.isArray(p)
        ? p.filter(Boolean)
        : []
}

function idsMiembro(p) {

    return [
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber
    ].map(jid).filter(Boolean)
}

function ampliar(ids, extra) {

    const set = new Set(ids.filter(Boolean))

    let anterior

    do {

        anterior = set.size

        for (const p of miembros(extra)) {

            const a = idsMiembro(p)

            if (a.some(v => set.has(v))) {

                for (const v of a) {
                    set.add(v)
                }
            }
        }

    } while (set.size !== anterior)

    return [...set]
}

function idsDe(m, extra) {

    const k = m.key || {}

    return ampliar([
        m.sender,
        k.participant,
        k.participantAlt,
        m.senderPn,
        m.senderLid
    ].map(jid), extra)
}

function mencion(ids, extra, fallback) {

    const p = miembros(extra).find(v =>
        coincide(idsMiembro(v), ids)
    )

    return (
        p &&
        jid(p.id || p.jid || p.lid)
    ) || fallback || ids[0]
}

function privilegiado(m, extra) {

    return Boolean(
        extra.isAdmin ||
        extra.isOwner ||
        extra.isROwner ||
        m.fromMe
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
// ⚠️ AVISO UNIFICADO — 15 SEGUNDOS
// ============================================================

async function aviso(m, conn, p = '.') {

    const ahora = Date.now()

    for (const [c, t] of avisos) {

        if (ahora - t >= CONFIG.aviso) {
            avisos.delete(c)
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

// ============================================================
// 📤 RESPUESTAS
// ============================================================

function responder(conn, m, text, mentions = []) {

    if (!juegosActivos(m.chat)) {
        return Promise.resolve(null)
    }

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
// 👥 ESTADO DEL GRUPO
// ============================================================

function grupo(chat) {

    let s = grupos.get(chat)

    if (!s) {

        if (grupos.size >= CONFIG.maxGrupos) {

            for (const [id, g] of grupos) {

                if (!g.turno) {

                    grupos.delete(id)

                    break
                }
            }

            if (grupos.size >= CONFIG.maxGrupos) {
                return null
            }
        }

        s = {
            jugadores: [],
            turno: null,
            historial: new Map(),
            ultimo: 0,
            anterior: []
        }
    }

    grupos.delete(chat)

    grupos.set(chat, s)

    return s
}

// ============================================================
// 🧹 CERRAR TURNO
// ============================================================

function cerrar(s, t) {

    if (!s || !t || s.turno !== t) {
        return false
    }

    clearTimeout(t.timer)

    clearInterval(t.vigilancia)

    s.turno = null

    return true
}

// ============================================================
// ⏰ TEMPORIZADORES SEGUROS
// ============================================================

function reloj(
    s,
    t,
    ms,
    conn,
    chat,
    p,
    silencioso = false
) {

    clearTimeout(t.timer)

    t.expira = Date.now() + ms

    const timer = setTimeout(async () => {

        if (
            t.timer !== timer ||
            !cerrar(s, t) ||
            silencioso ||
            !juegosActivos(chat)
        ) return

        try {

            await conn.sendMessage(chat, {

                text: `⌛ *TURNO TERMINADO*

No se recibió una respuesta a tiempo.

🤝 Sin penalización.

🎭 Usá *${p}vor jugar* o *${p}verdad* para jugar.`

            })

        } catch {}

    }, ms)

    t.timer = timer

    timer.unref()
}

// ============================================================
// 🎲 CREAR TURNO
// ============================================================

function nuevoTurno(s, chat, ids, id) {

    const t = {
        ids: [...ids],
        id,
        fase: 'enviando',
        timer: null,
        vigilancia: null,
        messageId: null,
        expira: Date.now() + CONFIG.envio,
        ultimoAviso: 0
    }

    s.turno = t

    t.vigilancia = setInterval(() => {

        if (!juegosActivos(chat)) {
            cerrar(s, t)
        }

    }, 500)

    t.vigilancia.unref()

    return t
}

function vigente(s, t, chat) {

    if (s.turno !== t) return false

    if (
        !juegosActivos(chat) ||
        Date.now() >= t.expira
    ) {

        cerrar(s, t)

        return false
    }

    return true
}

// ============================================================
// 🧠 DESAFÍOS SIN REPETICIONES
// ============================================================

function pregunta(s, tipo, categoria) {

    const cats = categoria
        ? [categoria]
        : Object.keys(BANCO[tipo])

    const pool = cats.flatMap(c =>

        BANCO[tipo][c].map(texto => ({
            texto,
            categoria: c
        }))
    )

    const h = s.historial.get(tipo) || {
        usadas: new Set(),
        ultima: ''
    }

    let libres = pool.filter(q =>
        !h.usadas.has(q.texto)
    )

    if (!libres.length) {

        for (const q of pool) {
            h.usadas.delete(q.texto)
        }

        libres = pool.filter(q =>
            q.texto !== h.ultima
        )

        if (!libres.length) {
            libres = pool
        }
    }

    const q = elegir(libres)

    h.usadas.add(q.texto)

    h.ultima = q.texto

    s.historial.set(tipo, h)

    return q
}

// ============================================================
// 💾 ESTADÍSTICAS PERSISTENTES
// ============================================================

function objeto(v) {

    return v &&
        typeof v === 'object' &&
        !Array.isArray(v)
}

function registro(chat) {

    const db = global.db.data

    if (!objeto(db.truthDareWorld)) {
        db.truthDareWorld = {}
    }

    if (!objeto(db.truthDareWorld[chat])) {

        db.truthDareWorld[chat] = {
            partidas: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    const r = db.truthDareWorld[chat]

    if (!objeto(r.usuarios)) {
        r.usuarios = {}
    }

    return r
}

function stats(r, ids, crear = false) {

    const keys = Object.keys(r.usuarios)
        .filter(k => ids.includes(jid(k)))

    const k =

        keys.find(v =>
            jid(v).endsWith('@s.whatsapp.net')
        ) ||

        keys[0] ||

        ids.find(v =>
            v.endsWith('@s.whatsapp.net')
        ) ||

        ids[0]

    const base = {
        puntos: 0,
        victorias: 0,
        verdades: 0,
        retos: 0
    }

    if (!k) return base

    if (!objeto(r.usuarios[k])) {

        if (!crear) return base

        r.usuarios[k] = base
    }

    return r.usuarios[k]
}

// ============================================================
// 🏅 RANGOS DE JUGADORES
// ============================================================

function rango(p) {

    if (p >= 1000) return '👑 Leyenda'

    if (p >= 500) return '💎 Maestro'

    if (p >= 200) return '🔥 Valiente'

    if (p >= 75) return '⭐ Atrevido'

    return '🌱 Principiante'
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function menu(p) {

    return `╭━━〔 🎭 *VERDAD O RETO ULTRA* 〕━━╮
┃
┃ ⚡ Versión: V1.2
┃ 🎲 60 desafíos • 3 categorías
┃
┃ 💬 ${p}verdad — Verdad para vos
┃ 🔥 ${p}reto — Reto para vos
┃
┣━━〔 📚 *CATEGORÍAS* 〕━━
┃
┃ 🎉 diversion
┃ 🤝 amistad
┃ 🎨 creatividad
┃
┃ 📌 Ejemplos:
┃ ${p}verdad amistad
┃ ${p}reto creatividad
┃
┣━━〔 👥 *MODO GRUPAL* 〕━━
┃
┃ ${p}vor entrar — Participar
┃ ${p}vor salir — Abandonar
┃ ${p}vor jugadores — Lista
┃ ${p}vor jugar — Sortear turno
┃ ${p}vor verdad / reto — Elegir
┃
┣━━〔 ⚙️ *CONTROLES* 〕━━
┃
┃ ${p}vor hecho — Confirmación manual
┃ ${p}vor pasar — Saltar desafío
┃ ${p}vor estado — Turno actual
┃ ${p}vor ranking — Clasificación
┃ ${p}vor perfil — Estadísticas
┃ ${p}vor cancelar — Admin/owner
┃
╰━━━━━━━━━━━━━━━━━━╯

🤖 *RESPUESTAS AUTOMÁTICAS*

💬 Citá la pregunta o el reto con cualquier respuesta.

📸 Podés responder con texto, emojis, imágenes, audios, videos o stickers.

✅ El bot dará el desafío por completado automáticamente.

⭐ Verdad: +10 puntos.
🔥 Reto: +15 puntos.

⏳ Tenés 60 segundos para elegir y 120 segundos para completar.

🤝 Participación voluntaria.
⏭️ Podés pasar sin penalización.

> 🐾 WHATSAPP-BOT
> ✨ Auto Response Edition`
}

// ============================================================
// 📤 ENVIAR TURNO
// ============================================================

async function enviarTurno(
    conn,
    m,
    s,
    t,
    texto,
    fase,
    ms,
    p
) {

    t.fase = 'enviando'

    reloj(
        s,
        t,
        CONFIG.envio,
        conn,
        m.chat,
        p,
        true
    )

    try {

        const msg = await responder(
            conn,
            m,
            texto,
            [t.id]
        )

        if (
            !vigente(s, t, m.chat) ||
            !msg
        ) {

            cerrar(s, t)

            return
        }

        if (fase === 'desafio') {

            // Guardar el ID exacto del mensaje
            // que el jugador tiene que citar.

            t.messageId =
                (msg.key && msg.key.id) ||
                msg.id ||
                null

            t.prefijo = p

            const r = registro(m.chat)

            r.partidas = num(r.partidas) + 1
        }

        t.fase = fase

        reloj(
            s,
            t,
            ms,
            conn,
            m.chat,
            p
        )

    } catch (e) {

        cerrar(s, t)

        throw e
    }
}

// ============================================================
// 🎭 GENERAR VERDAD O RETO
// ============================================================

function lanzar(
    conn,
    m,
    s,
    t,
    tipo,
    categoria,
    p
) {

    t.tipo = tipo

    const q = pregunta(
        s,
        tipo,
        categoria
    )

    t.q = q

    const verdad = tipo === 'verdad'

    const titulo = verdad
        ? '💬 *VERDAD*'
        : '🔥 *RETO*'

    const puntos = verdad ? 10 : 15

    return enviarTurno(
        conn,
        m,
        s,
        t,
        `╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${tag(t.id)}
┃ 📚 Categoría: ${q.categoria}
┃ ⭐ Recompensa: ${puntos} puntos
┃
╰━━━━━━━━━━━━━━━━━━╯

${q.texto}

⏳ Tenés 120 segundos.

💬 *Citá ESTE mensaje con tu respuesta.*

✅ Se dará por completado automáticamente.

⏭️ ${p}vor pasar — Sin penalización.

> 🐾 VERDAD O RETO ULTRA
> ✨ Auto Response Edition`,
        'desafio',
        CONFIG.desafio,
        p
    )
}

// ============================================================
// ✅ COMPLETAR DESAFÍO
// Automáticamente o mediante .vor hecho
// ============================================================

async function completar(
    conn,
    m,
    s,
    t,
    ids,
    id,
    automatico,
    extra
) {

    const chat = m.chat

    if (!id || !ids.length) return

    // Solo el participante correspondiente.

    if (!coincide(ampliar(t.ids, extra), ids)) {
        return
    }

    if (
        t.fase !== 'desafio' ||
        !['verdad', 'reto'].includes(t.tipo)
    ) {
        return
    }

    // Comprobar que el turno siga activo.

    if (!vigente(s, t, chat)) return

    // Cerrar antes de otorgar puntos.
    // Evita entregar dos recompensas.

    if (
        !cerrar(s, t) ||
        !juegosActivos(chat)
    ) {
        return
    }

    const r = registro(chat)

    const u = stats(
        r,
        [...new Set([...t.ids, ...ids])],
        true
    )

    const verdad = t.tipo === 'verdad'

    const puntos = verdad ? 10 : 15

    const campo = verdad
        ? 'verdades'
        : 'retos'

    u.puntos = num(u.puntos) + puntos

    u.victorias = num(u.victorias) + 1

    u[campo] = num(u[campo]) + 1

    r.acertadas = num(r.acertadas) + 1

    const titulo = verdad

        ? '💬 *¡VERDAD RESPONDIDA!*'

        : '🔥 *¡RETO COMPLETADO!*'

    const confirmacion = automatico

        ? '✅ Respuesta aceptada automáticamente.'

        : '✅ Confirmado por el jugador.'

    return await responder(
        conn,
        m,
        `╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${tag(id)}
┃
┃ ⭐ +${puntos} puntos
┃ 💎 Total: ${u.puntos} pts
┃ 🏅 ${rango(u.puntos)}
┃
╰━━━━━━━━━━━━━━━━━━╯

${confirmacion}

🎉 ¡Muy bien jugado!

> 🐾 WHATSAPP-BOT`,
        [id]
    )
}

// ============================================================
// 🛡️ ANTISPAM DE TURNO OCUPADO
// ============================================================

function ocupado(conn, m, t) {

    if (
        Date.now() - t.ultimoAviso <
        CONFIG.avisoOcupado
    ) {
        return
    }

    t.ultimoAviso = Date.now()

    return responder(
        conn,
        m,
        '⚠️ Ya hay un turno en curso.'
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, extra = {}) => {

    const conn = extra.conn

    if (!conn || !esGrupo(m)) return

    const chat = m.chat

    const p = extra.usedPrefix || '.'

    const cmd = normalizar(extra.command)

    const tokens = normalizar(

        typeof extra.text === 'string'

            ? extra.text

            : (
                Array.isArray(extra.args)

                    ? extra.args.join(' ')

                    : ''
            )

    ).split(/\s+/).filter(Boolean)

    const accion =

        ['menuvor', 'menuverdadoreto'].includes(cmd)

            ? 'menu'

            : ['verdad', 'reto'].includes(cmd)

                ? cmd

                : (tokens.shift() || 'menu')

    const ids = idsDe(m, extra)

    const id = mencion(
        ids,
        extra,
        jid(m.key && m.key.participant) ||
        jid(m.sender)
    )

    let s = grupos.get(chat)

    // ========================================================
    // 👋 PERMITIR ABANDONAR EL SORTEO
    // ========================================================

    if (
        accion === 'salir' &&
        s &&
        ids.length
    ) {

        s.jugadores = s.jugadores.filter(j =>

            !coincide(
                ampliar(j.ids, extra),
                ids
            )
        )

        if (
            s.turno &&
            coincide(
                ampliar(s.turno.ids, extra),
                ids
            )
        ) {

            cerrar(s, s.turno)
        }
    }

    // ========================================================
    // 🎮 COMPROBAR ESTADO
    // ========================================================

    if (!juegosActivos(chat)) {

        if (s) cerrar(s, s.turno)

        return aviso(m, conn, p)
    }

    if (!id || !ids.length) return

    try {

        s = grupo(chat)

        if (!s) {

            return await responder(
                conn,
                m,
                '⚠️ El juego está ocupado. Probá más tarde.'
            )
        }

        let t = s.turno

        if (t && !vigente(s, t, chat)) {
            t = null
        }

        // ====================================================
        // 📋 MENÚ
        // ====================================================

        if (
            ['menu', 'ayuda', 'help'].includes(accion)
        ) {

            return await responder(
                conn,
                m,
                menu(p)
            )
        }

        // ====================================================
        // 👥 ANOTARSE
        // ====================================================

        if (accion === 'entrar') {

            const j = s.jugadores.find(j =>

                coincide(
                    ampliar(j.ids, extra),
                    ids
                )
            )

            if (j) {

                j.ids = [
                    ...new Set([...j.ids, ...ids])
                ]

                j.id = id

                return
            }

            if (
                s.jugadores.length >=
                CONFIG.maxJugadores
            ) {

                return await responder(
                    conn,
                    m,
                    '⚠️ La lista está llena.'
                )
            }

            s.jugadores.push({
                id,
                ids
            })

            return await responder(
                conn,
                m,
                `✅ ${tag(id)} participa en el sorteo.

🎭 ${p}vor jugar
👋 ${p}vor salir`,
                [id]
            )
        }

        // ====================================================
        // 👋 ABANDONAR
        // ====================================================

        if (accion === 'salir') {

            return await responder(
                conn,
                m,
                '👋 Ya no participás en el sorteo.'
            )
        }

        // ====================================================
        // 📋 LISTA DE JUGADORES
        // ====================================================

        if (accion === 'jugadores') {

            return await responder(
                conn,
                m,
                '👥 *JUGADORES VOLUNTARIOS*\n\n' +

                (
                    s.jugadores.map((j, i) =>

                        `${i + 1}. ${tag(j.id)}`

                    ).join('\n') ||

                    'Nadie se anotó todavía.'
                ) +

                `\n\n${p}vor entrar`,

                s.jugadores.map(j => j.id)
            )
        }

        // ====================================================
        // 🏆 RANKING
        // ====================================================

        if (
            ['ranking', 'top'].includes(accion)
        ) {

            const lista = Object.entries(
                registro(chat).usuarios
            )

                .filter(([k, u]) =>

                    jid(k) &&
                    objeto(u) &&
                    num(u.puntos) > 0
                )

                .sort((a, b) =>

                    num(b[1].puntos) -
                    num(a[1].puntos) ||

                    num(b[1].victorias) -
                    num(a[1].victorias)
                )

            const vistos = new Set()

            const top = []

            for (const [k, u] of lista) {

                const a = ampliar(
                    [jid(k)],
                    extra
                )

                if (a.some(v => vistos.has(v))) {
                    continue
                }

                for (const v of a) {
                    vistos.add(v)
                }

                top.push([
                    mencion(a, extra, jid(k)),
                    u
                ])

                if (top.length === 10) break
            }

            const ranking = top.map(([k, u], i) => {

                const medalla =

                    i === 0 ? '🥇' :

                    i === 1 ? '🥈' :

                    i === 2 ? '🥉' :

                    `${i + 1}.`

                return `${medalla} ${tag(k)} — *${num(u.puntos)} pts*`

            }).join('\n')

            return await responder(
                conn,
                m,
                `╭━━〔 🏆 *RANKING VERDAD O RETO* 〕━━╮

${ranking || 'Todavía no hay puntos.'}

╰━━━━━━━━━━━━━━━━━━╯

> 🐾 WHATSAPP-BOT`,
                top.map(([k]) => k)
            )
        }

        // ====================================================
        // 👤 PERFIL DEL JUGADOR
        // ====================================================

        if (
            ['perfil', 'stats'].includes(accion)
        ) {

            const u = stats(
                registro(chat),
                ids
            )

            return await responder(
                conn,
                m,
                `╭━━〔 👤 *PERFIL VERDAD O RETO* 〕━━╮
┃
┃ ${tag(id)}
┃ ${rango(num(u.puntos))}
┃
┃ ⭐ Puntos: ${num(u.puntos)}
┃ 💬 Verdades: ${num(u.verdades)}
┃ 🔥 Retos: ${num(u.retos)}
┃ 🏆 Completados: ${num(u.victorias)}
┃
╰━━━━━━━━━━━━━━━━━━╯

> 🐾 WHATSAPP-BOT`,
                [id]
            )
        }

        // ====================================================
        // 📊 ESTADO DEL TURNO
        // ====================================================

        if (accion === 'estado') {

            return await responder(
                conn,
                m,

                t

                    ? `🎭 *TURNO ACTIVO*

👤 ${tag(t.id)}

📋 Estado: ${t.fase === 'elegir' ? 'Eligiendo' : t.fase === 'desafio' ? 'Desafío activo' : 'Preparando'}

⏳ Quedan ${Math.ceil(Math.max(0, t.expira - Date.now()) / 1000)} segundos.`

                    : '🎭 No hay turno activo.',

                t ? [t.id] : []
            )
        }

        // ====================================================
        // 🛑 CANCELAR
        // ====================================================

        if (accion === 'cancelar') {

            if (!privilegiado(m, extra)) {

                return await responder(
                    conn,
                    m,
                    '🚫 Solo admins y owners pueden cancelar.'
                )
            }

            return await responder(
                conn,
                m,

                cerrar(s, t)

                    ? '🛑 Turno cancelado.'

                    : '🎭 No hay turno activo.'
            )
        }

        // ====================================================
        // ✅ COMPLETAR O PASAR MANUALMENTE
        // ====================================================

        if (
            ['hecho', 'pasar'].includes(accion)
        ) {

            if (!t) {

                return await responder(
                    conn,
                    m,
                    '🎭 No hay turno activo.'
                )
            }

            if (
                !coincide(
                    ampliar(t.ids, extra),
                    ids
                )
            ) {

                return await ocupado(
                    conn,
                    m,
                    t
                )
            }

            if (
                accion === 'hecho' &&
                t.fase !== 'desafio'
            ) {

                return await responder(
                    conn,
                    m,
                    '⏳ Primero elegí verdad o reto.'
                )
            }

            if (accion === 'pasar') {

                if (
                    !vigente(s, t, chat) ||
                    !cerrar(s, t)
                ) {
                    return
                }

                return await responder(
                    conn,
                    m,
                    `⏭️ ${tag(id)} pasó sin penalización.`,
                    [id]
                )
            }

            return await completar(
                conn,
                m,
                s,
                t,
                ids,
                id,
                false,
                extra
            )
        }

        // ====================================================
        // 🎲 SORTEAR PARTICIPANTE
        // ====================================================

        if (
            ['jugar', 'azar'].includes(accion)
        ) {

            if (t) {

                return await ocupado(
                    conn,
                    m,
                    t
                )
            }

            const ps = miembros(extra)

            // Actualizar participantes y evitar
            // duplicados de PN y LID.

            if (ps.length) {

                const nuevos = []

                for (const j of s.jugadores) {

                    const a = ampliar(
                        j.ids,
                        extra
                    )

                    const member = ps.find(v =>

                        coincide(
                            idsMiembro(v),
                            a
                        )
                    )

                    if (!member) continue

                    const duplicado = nuevos.find(v =>

                        coincide(v.ids, a)
                    )

                    if (duplicado) {

                        duplicado.ids = [
                            ...new Set([
                                ...duplicado.ids,
                                ...a
                            ])
                        ]

                    } else {

                        nuevos.push({
                            id: mencion(a, extra, j.id),
                            ids: a
                        })
                    }
                }

                s.jugadores = nuevos
            }

            if (
                !s.jugadores.some(j =>
                    coincide(j.ids, ids)
                )
            ) {

                return await responder(
                    conn,
                    m,
                    `💡 Anotate con *${p}vor entrar*.`
                )
            }

            if (s.jugadores.length < 2) {

                return await responder(
                    conn,
                    m,
                    '👥 Se necesitan al menos dos voluntarios.'
                )
            }

            // Administradores y owners sin cooldown.

            if (
                !privilegiado(m, extra) &&
                Date.now() - s.ultimo <
                CONFIG.cooldown
            ) {
                return
            }

            s.ultimo = Date.now()

            // Evitar seleccionar dos veces seguidas
            // al mismo jugador.

            const pool = s.jugadores.filter(j =>

                !coincide(j.ids, s.anterior)
            )

            const j = elegir(

                pool.length

                    ? pool

                    : s.jugadores
            )

            s.anterior = [...j.ids]

            t = nuevoTurno(
                s,
                chat,
                j.ids,
                j.id
            )

            return await enviarTurno(
                conn,
                m,
                s,
                t,
                `╭━━〔 🎲 *¡TU TURNO!* 〕━━╮
┃
┃ 👑 ${tag(j.id)}
┃
┃ ¿Verdad o reto?
┃
┃ 💬 *${p}verdad*
┃ 🔥 *${p}reto*
┃
┃ ⏭️ ${p}vor pasar
┃
╰━━━━━━━━━━━━━━━━━━╯

⏳ Tenés 60 segundos para elegir.

> 🐾 WHATSAPP-BOT
> ✨ Auto Response Edition`,
                'elegir',
                CONFIG.espera,
                p
            )
        }

        // ====================================================
        // 💬 VERDAD / RETO
        // ====================================================

        if (
            ['verdad', 'reto'].includes(accion)
        ) {

            const categoria = tokens[0]

            if (

                tokens.length > 1 ||

                (
                    categoria &&
                    !own(BANCO[accion], categoria)
                )

            ) {

                return await responder(
                    conn,
                    m,
                    menu(p)
                )
            }

            if (t) {

                if (

                    !coincide(
                        ampliar(t.ids, extra),
                        ids
                    ) ||

                    t.fase !== 'elegir'

                ) {

                    return await ocupado(
                        conn,
                        m,
                        t
                    )
                }

                t.ids = [
                    ...new Set([...t.ids, ...ids])
                ]

                t.id = id

            } else {

                // Modo individual.

                if (
                    !privilegiado(m, extra) &&
                    Date.now() - s.ultimo <
                    CONFIG.cooldown
                ) {
                    return
                }

                s.ultimo = Date.now()

                t = nuevoTurno(
                    s,
                    chat,
                    ids,
                    id
                )
            }

            return await lanzar(
                conn,
                m,
                s,
                t,
                accion,
                categoria,
                p
            )
        }

        // ====================================================
        // 📋 COMANDO DESCONOCIDO
        // ====================================================

        return await responder(
            conn,
            m,
            menu(p)
        )

    } catch (e) {

        console.error(
            '[VOR]',
            e.message
        )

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
// 💬 OBTENER MENSAJE CITADO
// Compatible con texto y multimedia.
// ============================================================

function contextoMensaje(m) {

    let mensaje = m.message

    // Desenvolver mensajes especiales de WhatsApp.

    for (
        let i = 0;
        i < 5 && mensaje && typeof mensaje === 'object';
        i++
    ) {

        const wrapper =

            mensaje.ephemeralMessage ||

            mensaje.viewOnceMessage ||

            mensaje.viewOnceMessageV2 ||

            mensaje.viewOnceMessageV2Extension ||

            mensaje.documentWithCaptionMessage

        if (!wrapper || !wrapper.message) {
            break
        }

        mensaje = wrapper.message
    }

    const tipo = Object.keys(mensaje || {}).find(k =>

        k !== 'messageContextInfo' &&

        k !== 'senderKeyDistributionMessage'

    ) || m.mtype || ''

    const contenido =

        (mensaje && mensaje[tipo]) ||

        m.msg

    const contexto =

        (contenido && contenido.contextInfo) ||

        (m.msg && m.msg.contextInfo)

    const q = m.quoted || {}

    // Obtener el ID del mensaje citado desde
    // el serializador o directamente de Baileys.

    const citado =

        (q.key && q.key.id) ||

        q.id ||

        q.stanzaId ||

        (contexto && contexto.stanzaId)

    return {
        tipo,
        contenido,
        citado,
        mensaje
    }
}

// ============================================================
// ✅ VALIDAR CUALQUIER RESPUESTA
// No se evalúa si es correcta.
// ============================================================

function respuestaValida(m, datos, t, extra) {

    // Ignorar mensajes enviados por el propio bot.

    if (
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) {
        return false
    }

    // Ignorar eventos internos y reacciones.

    if (
        /^(reactionMessage|protocolMessage|pollUpdateMessage|senderKeyDistributionMessage|messageContextInfo)$/
            .test(datos.tipo)
    ) {
        return false
    }

    const texto = typeof m.text === 'string'

        ? m.text.trim()

        : ''

    const contenido = datos.contenido

    const cuerpo =

        typeof contenido === 'string'

            ? contenido.trim()

            : contenido &&
              typeof contenido.text === 'string'

                ? contenido.text.trim()

                : contenido &&
                  typeof contenido.caption === 'string'

                    ? contenido.caption.trim()

                    : ''

    const respuesta = texto || cuerpo

    // Evitar que otros comandos se interpreten
    // como respuestas al juego.
    // .vor hecho y .vor pasar siguen funcionando.

    const prefijos = [
        t.prefijo,
        extra.usedPrefix
    ]

    if (
        respuesta &&
        prefijos.some(p =>

            typeof p === 'string' &&

            p &&

            respuesta.startsWith(p) &&

            /^\p{L}/u.test(
                respuesta.slice(p.length)
            )
        )
    ) {

        return false
    }

    // Aceptar cualquier texto o emoji.

    if (respuesta) return true

    // También aceptar contenido multimedia,
    // aunque no tenga texto ni descripción.

    return /^(imageMessage|videoMessage|audioMessage|stickerMessage|documentMessage|ptvMessage|contactMessage|contactsArrayMessage|locationMessage|liveLocationMessage|pollCreationMessage(?:V[2345])?)$/
        .test(datos.tipo)
}

// ============================================================
// 🤖 RESPUESTAS CITADAS AUTOMÁTICAS
// ============================================================

handler.before = async (m, extra = {}) => {

    if (!esGrupo(m)) return

    const s = grupos.get(m.chat)

    if (!s || !s.turno) return

    const t = s.turno

    // ========================================================
    // 🎮 COMPROBAR ESTADO DE JUEGOS
    // ========================================================

    if (!juegosActivos(m.chat)) {

        cerrar(s, t)

        return
    }

    if (
        !extra.conn ||
        t.fase !== 'desafio' ||
        !t.messageId
    ) {
        return
    }

    // ========================================================
    // 💬 COMPROBAR MENSAJE CITADO
    // ========================================================

    const datos = contextoMensaje(m)

    if (
        !datos.citado ||
        datos.citado !== t.messageId
    ) {
        return
    }

    // ========================================================
    // ✅ ACEPTAR RESPUESTA
    // ========================================================

    if (!respuestaValida(m, datos, t, extra)) {
        return
    }

    // ========================================================
    // 👤 COMPROBAR PARTICIPANTE
    // ========================================================

    const ids = idsDe(m, extra)

    if (
        !ids.length ||
        !coincide(
            ampliar(t.ids, extra),
            ids
        )
    ) {
        return
    }

    const id = mencion(
        ids,
        extra,
        jid(m.key && m.key.participant) ||
        jid(m.sender)
    )

    if (!id) return

    // ========================================================
    // 🏆 COMPLETAR AUTOMÁTICAMENTE
    // ========================================================

    try {

        await completar(
            extra.conn,
            m,
            s,
            t,
            ids,
            id,
            true,
            extra
        )

    } catch (e) {

        console.error(
            '[VOR] Respuesta automática:',
            e.message
        )
    }

    // Sin avisos por mensajes normales.
    // No se evalúa el contenido de la respuesta.
    // No se requiere escribir .vor hecho.
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(vor|verdadoreto|verdad|reto|menuvor|menuverdadoreto)$/i

handler.help = [
    'vor',
    'verdadoreto',
    'verdad',
    'reto',
    'menuvor',
    'menuverdadoreto'
]

handler.tags = ['juegos']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
