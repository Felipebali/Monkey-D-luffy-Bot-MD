
// 📂 plugins/juegos-verdadoreto.js
// WHATSAPP-BOT — VERDAD O RETO ULTRA V5.5
// 🎭 Ultimate Party Edition — ESM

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
    avisoOcupado: 3500,
    maxGrupos: 1000,
    maxJugadores: 100,
    avisoElegir: 15000,
    avisoDesafio: 30000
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
        ],
        gustos: [
            '¿Cuál es tu comida favorita?',
            '¿Qué canción te pone de buen humor?',
            '¿Qué serie recomendarías sin dudar?',
            '¿Preferís la playa o el campo?',
            '¿Qué gusto de helado nunca elegirías?',
            '¿Qué deporte te gustaría aprender?',
            '¿Cuál es tu época del año favorita?',
            '¿Qué dibujo animado te gustaba de chico?',
            '¿Qué animal te parece más simpático?',
            '¿Qué lugar te gustaría conocer?'
        ],
        personalidad: [
            '¿Qué cosa pequeña te hace feliz?',
            '¿Sos más de improvisar o planificar?',
            '¿Qué habilidad te gustaría mejorar?',
            '¿Qué te motiva a aprender algo nuevo?',
            '¿Cuál es una costumbre divertida que tenés?',
            '¿Qué palabra positiva te describe?',
            '¿Qué actividad te ayuda a relajarte?',
            '¿Qué logro cotidiano te da orgullo?',
            '¿Preferís escuchar o contar historias?',
            '¿Qué consejo útil recordás siempre?'
        ],
        locuras: [
            '¿Qué harías si tu mascota pudiera hablar?',
            '¿Qué objeto sería un pésimo superhéroe?',
            '¿Qué nombre le pondrías a un dragón?',
            '¿Qué comida llevarías a una misión espacial?',
            '¿Qué sonido elegirías como timbre de tu casa?',
            '¿Qué harías si llovieran caramelos?',
            '¿Qué emoji prohibirías en un mundo ficticio?',
            '¿Qué inventarías con una caja y una cuchara?',
            '¿Cómo sería un planeta hecho de chocolate?',
            '¿Qué animal sería el mejor presentador de televisión?'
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
        ],
        gustos: [
            'Describí tu comida favorita sin decir su nombre.',
            'Recomendá una canción con tres palabras.',
            'Inventá un sabor de helado disparatado.',
            'Escribí una reseña graciosa de una película imaginaria.',
            'Nombrá cinco frutas sin repetir letras iniciales.',
            'Inventá el nombre de un restaurante de otro planeta.',
            'Representá una serie usando cuatro emojis.',
            'Escribí un menú de tres platos imaginarios.',
            'Inventá un nombre para una nueva bebida sin alcohol.',
            'Describí tu estación favorita como si fuera una persona.'
        ],
        personalidad: [
            'Describite con tres emojis positivos.',
            'Inventá un lema para tu día.',
            'Escribí una frase que te motive.',
            'Compartí un consejo sencillo para aprender algo nuevo.',
            'Escribí tres cosas que te gusten de vos.',
            'Inventá el título de tu autobiografía ficticia.',
            'Describí un día ideal en cuatro palabras.',
            'Escribí un mensaje de ánimo para tu yo del futuro.',
            'Inventá un premio para una habilidad cotidiana.',
            'Contá una pequeña meta que quieras cumplir, si te apetece.'
        ],
        locuras: [
            'Inventá un diálogo entre un mate y una galletita.',
            'Escribí un mensaje como un robot que perdió el WiFi.',
            'Creá un anuncio para vender aire imaginario.',
            'Inventá un discurso de un gato presidente.',
            'Describí una batalla épica entre dos almohadas.',
            'Inventá un hechizo para encontrar medias perdidas.',
            'Escribí el pronóstico del clima de un planeta ficticio.',
            'Inventá una excusa absurda de un dinosaurio que llegó tarde.',
            'Escribí una frase con las palabras luna, mate y pingüino.',
            'Inventá una conversación entre dos emojis.'
        ]
    }
}

// ============================================================
// 💾 ESTADO Y UTILIDADES
// ============================================================

const CATEGORIAS = Object.keys(BANCO.verdad)

const TOTAL = Object.values(BANCO).reduce(
    (n, b) => n + Object.values(b).reduce(
        (a, v) => a + v.length, 0
    ), 0
)

const grupos = new Map()
const avisos = new Map()

const own = (o, k) =>
    Object.prototype.hasOwnProperty.call(o, k)

const elegir = a => a[randomInt(a.length)]

const num = v =>
    Number.isFinite(Number(v))
        ? Math.max(0, Number(v))
        : 0

const objeto = v =>
    v && typeof v === 'object' && !Array.isArray(v)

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

const unicos = a =>
    [...new Set(a.filter(Boolean))]

const tag = id =>
    '@' + id.split('@')[0]

const segundos = t =>
    Math.ceil(Math.max(0, t.expira - Date.now()) / 1000)

const privilegiado = (m, e) => Boolean(
    e.isAdmin ||
    e.isOwner ||
    e.isROwner ||
    m.fromMe
)

const COMANDOS = [
    'vor',
    'verdadoreto',
    'verdad',
    'reto',
    'menuvor',
    'menuverdadoreto'
]

// ============================================================
// 👤 IDENTIDADES PN / LID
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

function miembros(e) {

    const p =
        e.groupMetadata &&
        e.groupMetadata.participants

    return Array.isArray(p)
        ? p.filter(Boolean)
        : []
}

function idsMiembro(p) {

    return unicos([
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber
    ].map(jid))
}

function ampliar(ids, e) {

    const a = new Set(ids.filter(Boolean))

    let n

    do {

        n = a.size

        for (const p of miembros(e)) {

            const b = idsMiembro(p)

            if (b.some(v => a.has(v))) {

                for (const v of b) a.add(v)
            }
        }

    } while (n !== a.size)

    return [...a]
}

function idsDe(m, e) {

    const k = m.key || {}

    return ampliar([
        m.sender,
        k.participant,
        k.participantAlt,
        m.senderPn,
        m.senderLid
    ].map(jid), e)
}

// Resolver identificadores vinculados en Baileys.

async function resolver(ids, e, conn) {

    if (
        !ids.length ||
        (
            ids.some(v => v.endsWith('@lid')) &&
            ids.some(v => v.endsWith('@s.whatsapp.net'))
        )
    ) return ids

    const map =
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    const metodo = ids[0].endsWith('@lid')
        ? 'getPNForLID'
        : 'getLIDForPN'

    if (
        !map ||
        typeof map[metodo] !== 'function'
    ) return ids

    let timer

    try {

        const alt = await Promise.race([
            Promise.resolve()
                .then(() => map[metodo](ids[0])),

            new Promise(r => {
                timer = setTimeout(() => r(null), 1000)
            })
        ])

        return ampliar(
            unicos([...ids, jid(alt)]),
            e
        )

    } catch {

        return ids

    } finally {

        clearTimeout(timer)
    }
}

function mencion(ids, e, fallback) {

    const p = miembros(e).find(v =>
        coincide(idsMiembro(v), ids)
    )

    return (
        p &&
        jid(p.id || p.jid || p.lid)
    ) || fallback || ids[0]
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

async function aviso(m, conn, p) {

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

function responder(conn, m, text, mentions = []) {

    if (!juegosActivos(m.chat)) {
        return Promise.resolve(null)
    }

    return conn.sendMessage(
        m.chat,
        {
            text,
            mentions: unicos(mentions)
        },
        { quoted: m }
    )
}

// ============================================================
// 💾 ESTADÍSTICAS PERSISTENTES
// Compatible con versiones anteriores.
// ============================================================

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
        retos: 0,
        racha: 0,
        mejorRacha: 0,
        automaticas: 0,
        manuales: 0,
        pasadas: 0,
        expiradas: 0
    }

    if (!k) return base

    if (!objeto(r.usuarios[k])) {

        if (!crear) return base

        r.usuarios[k] = base
    }

    return r.usuarios[k]
}

// ============================================================
// 🏅 RANGOS PREMIUM
// ============================================================

function rango(p) {

    if (p >= 1000) return '👑 Leyenda'

    if (p >= 500) return '💎 Maestro'

    if (p >= 200) return '🔥 Valiente'

    if (p >= 75) return '⭐ Atrevido'

    return '🌱 Principiante'
}

function registrarFin(chat, t, campo, ids = t.ids) {

    const r = registro(chat)

    const u = stats(
        r,
        unicos([...t.ids, ...ids]),
        true
    )

    u[campo] = num(u[campo]) + 1

    r[campo] = num(r[campo]) + 1

    // Reiniciar racha sin quitar puntos.

    if (t.fase === 'desafio') {

        u.racha = 0
    }
}

// ============================================================
// 👥 ESTADO DEL GRUPO
// ============================================================

function grupo(chat) {

    let s = grupos.get(chat)

    if (!s) {

        if (grupos.size >= CONFIG.maxGrupos) {

            for (const [k, g] of grupos) {

                if (!g.turno) {

                    grupos.delete(k)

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
            anterior: [],
            ronda: [],
            numeroRonda: 1
        }
    }

    grupos.delete(chat)

    grupos.set(chat, s)

    return s
}

// ============================================================
// 🧹 CERRAR TURNO Y TEMPORIZADORES
// ============================================================

function cerrar(s, t) {

    if (!s || !t || s.turno !== t) {

        return false
    }

    clearTimeout(t.timer)

    clearTimeout(t.avisoTimer)

    clearInterval(t.vigilancia)

    s.turno = null

    return true
}

// ============================================================
// ⌛ TIEMPO AGOTADO — MENCIÓN PERSONALIZADA
// ============================================================

function expirar(s, t) {

    if (
        !cerrar(s, t) ||
        !juegosActivos(t.chat) ||
        t.fase === 'enviando'
    ) return

    try {

        registrarFin(
            t.chat,
            t,
            'expiradas'
        )

    } catch (e) {

        console.error(
            '[VOR] Estadísticas:',
            e.message
        )
    }

    const motivo =

        t.fase === 'elegir'

            ? 'No elegiste verdad o reto a tiempo.'

            : t.tipo === 'verdad'

                ? 'No respondiste tu verdad a tiempo.'

                : 'No respondiste tu reto a tiempo.'

    const texto = `╭━━〔 ⌛ *¡TIEMPO AGOTADO!* 〕━━╮
┃
┃ 👤 ${tag(t.id)}
┃
┃ ${motivo}
┃
┃ ⭐ No perdiste puntos.
┃ 🎲 El turno quedó libre.
┃
╰━━━━━━━━━━━━━━━━━━╯

💡 Volvé a jugar con *${t.prefijo}verdad*, *${t.prefijo}reto* o *${t.prefijo}vor jugar*.

> 🐾 VERDAD O RETO ULTRA V5.5`

    try {

        return Promise.resolve(
            t.conn.sendMessage(
                t.chat,
                {
                    text: texto,
                    mentions: [t.id]
                }
            )
        ).catch(() => {})

    } catch {}
}

// ============================================================
// 🛡️ VERIFICAR TURNO VIGENTE
// ============================================================

function vigente(s, t) {

    if (s.turno !== t) return false

    if (!juegosActivos(t.chat)) {

        cerrar(s, t)

        return false
    }

    if (Date.now() >= t.expira) {

        expirar(s, t)

        return false
    }

    return true
}

// ============================================================
// ⏰ RELOJ INTELIGENTE V5.5
// ============================================================

function reloj(s, t, ms) {

    clearTimeout(t.timer)

    clearTimeout(t.avisoTimer)

    t.expira = Date.now() + ms

    const fase = t.fase

    // Temporizador de finalización.

    const timer = setTimeout(() => {

        if (
            s.turno === t &&
            t.timer === timer
        ) {

            expirar(s, t)
        }

    }, ms)

    t.timer = timer

    timer.unref()

    // Recordatorio antes del vencimiento.

    const restante = fase === 'elegir'

        ? CONFIG.avisoElegir

        : CONFIG.avisoDesafio

    if (
        fase === 'enviando' ||
        ms <= restante ||
        restante <= 0
    ) return

    const avisoTimer = setTimeout(async () => {

        if (
            s.turno !== t ||
            t.timer !== timer ||
            !vigente(s, t)
        ) return

        const accion = fase === 'elegir'

            ? 'para elegir verdad o reto'

            : 'para responder tu ' + t.tipo

        try {

            const msg = await t.conn.sendMessage(

                t.chat,

                {
                    text: `⏳ *¡ÚLTIMOS SEGUNDOS!*

${tag(t.id)}, te quedan *${segundos(t)} segundos* ${accion}.

💬 Citá ${fase === 'elegir' ? 'el turno' : 'el desafío'} o este aviso.

⏭️ ${t.prefijo}vor pasar para saltarlo.`,

                    mentions: [t.id]
                }
            )

            // También aceptar respuestas citando
            // el recordatorio de tiempo.

            if (
                s.turno === t &&
                t.timer === timer &&
                vigente(s, t)
            ) {

                const id = idMensaje(msg)

                if (id) t.citas.add(id)
            }

        } catch {}

    }, ms - restante)

    t.avisoTimer = avisoTimer

    avisoTimer.unref()
}

// ============================================================
// 🎲 CREAR NUEVO TURNO
// ============================================================

function nuevoTurno(s, chat, ids, id, conn, p) {

    const t = {
        chat,
        ids: [...ids],
        id,
        conn,
        prefijo: p,
        fase: 'enviando',
        citas: new Set(),
        ultimoAviso: 0,
        expira: Date.now() + CONFIG.envio
    }

    s.turno = t

    // Cancelación silenciosa si se desactivan
    // los minijuegos durante una partida.

    t.vigilancia = setInterval(() => {

        if (!juegosActivos(chat)) {

            cerrar(s, t)
        }

    }, 500)

    t.vigilancia.unref()

    return t
}

// ============================================================
// 🧠 PREGUNTAS SIN REPETICIONES
// ============================================================

function pregunta(s, tipo, categoria) {

    const cats = categoria

        ? [categoria]

        : CATEGORIAS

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

function idMensaje(msg) {

    return msg && (
        (msg.key && msg.key.id) ||
        msg.id
    ) || ''
}

// ============================================================
// 📤 ENVIAR TURNO Y GUARDAR SU ID
// ============================================================

async function enviarTurno(
    s,
    t,
    m,
    texto,
    fase,
    ms
) {

    t.fase = 'enviando'

    t.citas.clear()

    reloj(s, t, CONFIG.envio)

    try {

        const msg = await responder(
            t.conn,
            m,
            texto,
            [t.id]
        )

        if (!vigente(s, t) || !msg) {

            cerrar(s, t)

            return false
        }

        const id = idMensaje(msg)

        if (!id) {

            cerrar(s, t)

            throw new Error('Mensaje sin ID')
        }

        t.citas.add(id)

        t.fase = fase

        t.inicio = Date.now()

        if (fase === 'desafio') {

            const r = registro(t.chat)

            r.partidas = num(r.partidas) + 1
        }

        reloj(s, t, ms)

        return true

    } catch (e) {

        cerrar(s, t)

        throw e
    }
}

// ============================================================
// 🎭 GENERAR VERDAD O RETO
// ============================================================

function lanzar(s, t, m, tipo, categoria) {

    t.tipo = tipo === 'sorpresa'

        ? elegir(['verdad', 'reto'])

        : tipo

    const q = pregunta(
        s,
        t.tipo,
        categoria
    )

    const verdad = t.tipo === 'verdad'

    t.q = q

    return enviarTurno(

        s,

        t,

        m,

        `╭━━〔 ${verdad ? '💬 *VERDAD*' : '🔥 *RETO*'} 〕━━╮
┃
┃ 👤 ${tag(t.id)}
┃ 📚 ${q.categoria}
┃ ⭐ +${verdad ? 10 : 15} puntos
┃
╰━━━━━━━━━━━━━━━━━━╯

${q.texto}

⏳ Tenés ${CONFIG.desafio / 1000} segundos.

💬 *Citá ESTE mensaje con cualquier respuesta.*

✅ Se acepta texto, emojis o multimedia.

⏭️ ${t.prefijo}vor pasar

> 🐾 WHATSAPP-BOT • V5.5`,

        'desafio',

        CONFIG.desafio
    )
}

// ============================================================
// 🏆 COMPLETAR VERDAD O RETO
// Automático y manual.
// ============================================================

async function completar(
    s,
    t,
    m,
    ids,
    id,
    automatico,
    e
) {

    if (
        t.fase !== 'desafio' ||
        !coincide(ampliar(t.ids, e), ids) ||
        !vigente(s, t)
    ) return

    // Cerrar antes de sumar los puntos.
    // Impide recompensas duplicadas.

    if (
        !cerrar(s, t) ||
        !juegosActivos(t.chat)
    ) return

    const r = registro(t.chat)

    const u = stats(
        r,
        unicos([...t.ids, ...ids]),
        true
    )

    const verdad = t.tipo === 'verdad'

    const puntos = verdad ? 10 : 15

    const campo = verdad
        ? 'verdades'
        : 'retos'

    const modo = automatico
        ? 'automaticas'
        : 'manuales'

    const anterior = rango(num(u.puntos))

    // Guardar estadísticas.

    u.puntos = num(u.puntos) + puntos

    u.victorias = num(u.victorias) + 1

    u[campo] = num(u[campo]) + 1

    u[modo] = num(u[modo]) + 1

    u.racha = num(u.racha) + 1

    u.mejorRacha = Math.max(
        num(u.mejorRacha),
        u.racha
    )

    r.acertadas = num(r.acertadas) + 1

    const actual = rango(u.puntos)

    const tiempo = Math.max(
        0,
        Date.now() - t.inicio
    ) / 1000

    const titulo = verdad

        ? '💬 *¡VERDAD RESPONDIDA!*'

        : '🔥 *¡RETO COMPLETADO!*'

    const confirmacion = automatico

        ? '✅ Respuesta aceptada automáticamente.'

        : '✅ Confirmación manual aceptada.'

    return responder(

        t.conn,

        m,

        `╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${tag(id)}
┃
┃ ⭐ +${puntos} puntos
┃ 💎 Total: ${u.puntos} pts
┃ ⚡ Tiempo: ${tiempo.toFixed(1)}s
┃ 🔥 Racha: ${u.racha}
┃ 🏅 ${actual}
┃
╰━━━━━━━━━━━━━━━━━━╯

${confirmacion}${anterior !== actual ? '\n🎉 ¡Subiste de rango!' : ''}

🎲 El turno quedó libre.

> 🐾 WHATSAPP-BOT • V5.5`,

        [id]
    )
}

// ============================================================
// ⏭️ PASAR SIN PERDER PUNTOS
// ============================================================

function pasar(s, t, m, ids, id) {

    if (
        !vigente(s, t) ||
        !cerrar(s, t)
    ) return

    registrarFin(
        t.chat,
        t,
        'pasadas',
        ids
    )

    return responder(

        t.conn,

        m,

        `⏭️ ${tag(id)} pasó el turno.

⭐ Sin pérdida de puntos.`,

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
    ) return

    t.ultimoAviso = Date.now()

    return responder(

        conn,

        m,

        `⚠️ Hay un turno en curso.

👤 ${tag(t.id)}

⏳ ${segundos(t)}s`,

        []
    )
}

// ============================================================
// 📋 MENÚ INDEPENDIENTE V5.5
// ============================================================

function menu(p) {

    return `╭━━〔 🎭 *VERDAD O RETO ULTRA V5.5* 〕━━╮
┃
┃ 🎲 ${TOTAL} desafíos
┃ 📚 ${CATEGORIAS.length} categorías
┃
┃ 💬 ${p}verdad [categoría]
┃ 🔥 ${p}reto [categoría]
┃ 🎰 ${p}vor sorpresa [categoría]
┃
┣━━〔 👥 *MODO GRUPAL* 〕━━
┃
┃ ${p}vor entrar — Anotarse
┃ ${p}vor salir — Abandonar
┃ ${p}vor jugadores — Lista
┃ ${p}vor jugar — Sortear
┃ ${p}vor ronda — Progreso
┃
┣━━〔 ⚙️ *CONTROLES* 〕━━
┃
┃ ${p}vor hecho — Manual
┃ ${p}vor pasar — Saltar
┃ ${p}vor estado — Turno
┃ ${p}vor ranking — Top 10
┃ ${p}vor perfil — Estadísticas
┃ ${p}vor categorias — Categorías
┃ ${p}vor cancelar — Admin/owner
┃
╰━━━━━━━━━━━━━━━━━━╯

📚 *CATEGORÍAS*

🎉 diversion
🤝 amistad
🎨 creatividad
🍕 gustos
🌟 personalidad
🤪 locuras

💡 Ejemplo: ${p}reto locuras

⭐ *RECOMPENSAS*

💬 Verdad: +10 puntos.
🔥 Reto: +15 puntos.

⏳ 60s para elegir y 120s para responder.

🔔 Aviso a los 15s y 30s restantes, respectivamente.

🤖 *RESPUESTAS AUTOMÁTICAS*

Citá el turno con verdad, reto o sorpresa.

Citá el desafío o su aviso con cualquier respuesta.

🤝 Participación voluntaria. Pasar o vencer no resta puntos; reinicia la racha si ya había desafío.

> 🐾 WHATSAPP-BOT
> 👑 Ultimate Party Edition`
}

// ============================================================
// 👥 ACTUALIZAR JUGADORES
// ============================================================

function actualizarJugadores(s, e) {

    const ps = miembros(e)

    const nuevos = []

    for (const j of s.jugadores) {

        const ids = ampliar(j.ids, e)

        // Eliminar jugadores que salieron del grupo
        // cuando tenemos los miembros disponibles.

        if (
            ps.length &&
            !ps.some(v =>
                coincide(idsMiembro(v), ids)
            )
        ) continue

        const d = nuevos.find(v =>

            coincide(v.ids, ids)
        )

        if (d) {

            d.ids = unicos([
                ...d.ids,
                ...ids
            ])

        } else {

            nuevos.push({
                ids,
                id: mencion(ids, e, j.id)
            })
        }
    }

    s.jugadores = nuevos
}

function pendientes(s, e) {

    return s.jugadores.filter(j =>

        !s.ronda.some(a =>

            coincide(
                ampliar(a, e),
                j.ids
            )
        )
    )
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, e = {}) => {

    const conn = e.conn

    if (!conn || !esGrupo(m)) return

    const chat = m.chat

    const p = e.usedPrefix || '.'

    const cmd = normalizar(e.command)

    const tokens = normalizar(

        typeof e.text === 'string'

            ? e.text

            : (
                Array.isArray(e.args)

                    ? e.args.join(' ')

                    : ''
            )

    ).split(/\s+/).filter(Boolean)

    const accion =

        ['menuvor', 'menuverdadoreto'].includes(cmd)

            ? 'menu'

            : ['verdad', 'reto'].includes(cmd)

                ? cmd

                : tokens.shift() || 'menu'

    let s = grupos.get(chat)

    // Comprobar juegos antes de resolver identidades.

    if (
        !juegosActivos(chat) &&
        accion !== 'salir'
    ) {

        if (s) cerrar(s, s.turno)

        return aviso(m, conn, p)
    }

    const turnoInicial = s && s.turno

    const ids = await resolver(
        idsDe(m, e),
        e,
        conn
    )

    const id = mencion(
        ids,
        e,
        jid(m.key && m.key.participant) ||
        jid(m.sender)
    )

    s = grupos.get(chat)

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
                ampliar(j.ids, e),
                ids
            )
        )

        if (
            s.turno &&
            coincide(
                ampliar(s.turno.ids, e),
                ids
            )
        ) {

            cerrar(s, s.turno)
        }
    }

    // ========================================================
    // 🎮 COMPROBAR ESTADO NUEVAMENTE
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
                '⚠️ Juego ocupado. Probá más tarde.'
            )
        }

        let t = s.turno

        if (t && !vigente(s, t)) {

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
        // 📚 CATEGORÍAS
        // ====================================================

        if (accion === 'categorias') {

            return await responder(

                conn,

                m,

                '📚 *CATEGORÍAS*\n\n' +

                CATEGORIAS.map(c =>

                    `• ${c}: ${BANCO.verdad[c].length} verdades y ${BANCO.reto[c].length} retos`

                ).join('\n')
            )
        }

        // ====================================================
        // 👥 ANOTARSE
        // ====================================================

        if (accion === 'entrar') {

            const j = s.jugadores.find(v =>

                coincide(
                    ampliar(v.ids, e),
                    ids
                )
            )

            if (j) {

                j.ids = unicos([
                    ...j.ids,
                    ...ids
                ])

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
                    '⚠️ Lista llena.'
                )
            }

            s.jugadores.push({
                ids,
                id
            })

            return await responder(

                conn,

                m,

                `✅ ${tag(id)} se anotó.

🎲 ${p}vor jugar`,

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
        // 🔄 RONDAS Y JUGADORES
        // ====================================================

        if (
            accion === 'jugadores' ||
            accion === 'ronda'
        ) {

            actualizarJugadores(s, e)

            const lista = s.jugadores.map((j, i) => {

                const jugo = s.ronda.some(a =>

                    coincide(
                        ampliar(a, e),
                        j.ids
                    )
                )

                return `${i + 1}. ${tag(j.id)} ${jugo ? '✅' : '⏳'}`

            }).join('\n')

            return await responder(

                conn,

                m,

                `👥 *RONDA ${s.numeroRonda}*

${lista || 'Todavía no hay jugadores.'}

Pendientes: ${pendientes(s, e).length}/${s.jugadores.length}

${p}vor entrar`,

                s.jugadores.map(j => j.id)
            )
        }

        // ====================================================
        // 🏆 RANKING TOP 10
        // ====================================================

        if (
            ['ranking', 'top', 'tabla'].includes(accion)
        ) {

            const rows = Object.entries(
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

            const top = []

            const vistos = new Set()

            for (const [k, u] of rows) {

                const a = ampliar([jid(k)], e)

                if (a.some(v => vistos.has(v))) {

                    continue
                }

                for (const v of a) {

                    vistos.add(v)
                }

                top.push([
                    mencion(a, e, jid(k)),
                    u
                ])

                if (top.length === 10) break
            }

            const ranking = top.map(([k, u], i) => {

                const medalla =

                    ['🥇', '🥈', '🥉'][i] ||

                    (i + 1) + '.'

                return `${medalla} ${tag(k)} — ${num(u.puntos)} pts`

            }).join('\n')

            return await responder(

                conn,

                m,

                '🏆 *RANKING VERDAD O RETO*\n\n' +

                (
                    ranking ||
                    'Todavía no hay puntos.'
                ),

                top.map(([k]) => k)
            )
        }

        // ====================================================
        // 👤 PERFIL COMPLETO
        // ====================================================

        if (
            ['perfil', 'stats', 'puntos'].includes(accion)
        ) {

            const u = stats(
                registro(chat),
                ids
            )

            return await responder(

                conn,

                m,

                `╭━━〔 👤 *PERFIL VOR* 〕━━╮
┃
┃ ${tag(id)}
┃ ${rango(num(u.puntos))}
┃
┃ ⭐ Puntos: ${num(u.puntos)}
┃ 💬 Verdades: ${num(u.verdades)}
┃ 🔥 Retos: ${num(u.retos)}
┃ 🏆 Completados: ${num(u.victorias)}
┃
┃ 🤖 Automáticos: ${num(u.automaticas)}
┃ ✅ Manuales: ${num(u.manuales)}
┃
┃ 🔥 Racha: ${num(u.racha)}
┃ ⚡ Mejor racha: ${num(u.mejorRacha)}
┃
┃ ⏭️ Pasados: ${num(u.pasadas)}
┃ ⌛ Vencidos: ${num(u.expiradas)}
┃
╰━━━━━━━━━━━━━━━━━━╯`,

                [id]
            )
        }

        // ====================================================
        // 📊 ESTADO ACTUAL
        // ====================================================

        if (accion === 'estado') {

            return await responder(

                conn,

                m,

                t

                    ? `🎭 *TURNO ACTIVO*

👤 ${tag(t.id)}

📋 ${t.fase === 'elegir' ? 'Eligiendo' : t.fase === 'desafio' ? t.tipo : 'Preparando'}

⏳ ${segundos(t)} segundos`

                    : '🎭 No hay turno activo.',

                t ? [t.id] : []
            )
        }

        // ====================================================
        // 🛑 CANCELAR TURNO
        // ====================================================

        if (accion === 'cancelar') {

            if (!privilegiado(m, e)) {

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
        // ✅ CONFIRMAR O PASAR MANUALMENTE
        // ====================================================

        if (
            ['hecho', 'pasar'].includes(accion)
        ) {

            // No aplicar una orden antigua
            // a un turno nuevo.

            if (t && t !== turnoInicial) return

            if (!t) {

                return await responder(
                    conn,
                    m,
                    '🎭 No hay turno activo.'
                )
            }

            if (
                !coincide(
                    ampliar(t.ids, e),
                    ids
                )
            ) {

                return await ocupado(
                    conn,
                    m,
                    t
                )
            }

            if (accion === 'pasar') {

                return await pasar(
                    s,
                    t,
                    m,
                    ids,
                    id
                )
            }

            if (t.fase !== 'desafio') {

                return await responder(
                    conn,
                    m,
                    '⏳ Primero elegí verdad o reto.'
                )
            }

            return await completar(
                s,
                t,
                m,
                ids,
                id,
                false,
                e
            )
        }

        // ====================================================
        // 🎲 SORTEO INTELIGENTE POR RONDAS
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

            actualizarJugadores(s, e)

            if (
                !s.jugadores.some(j =>

                    coincide(j.ids, ids)
                )
            ) {

                return await responder(
                    conn,
                    m,
                    `💡 Anotate con ${p}vor entrar.`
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
                !privilegiado(m, e) &&
                Date.now() - s.ultimo <
                CONFIG.cooldown
            ) return

            let pool = pendientes(s, e)

            // Nueva ronda cuando todos tuvieron turno.

            if (!pool.length) {

                s.ronda = []

                s.numeroRonda++

                pool = s.jugadores
            }

            // Evitar repetir jugador inmediatamente.

            const distintos = pool.filter(j =>

                !coincide(
                    j.ids,
                    ampliar(s.anterior, e)
                )
            )

            const j = elegir(

                distintos.length

                    ? distintos

                    : pool
            )

            s.ultimo = Date.now()

            t = nuevoTurno(
                s,
                chat,
                j.ids,
                j.id,
                conn,
                p
            )

            const ok = await enviarTurno(

                s,

                t,

                m,

                `╭━━〔 🎲 *¡TU TURNO!* 〕━━╮
┃
┃ 👑 ${tag(j.id)}
┃ 🔄 Ronda ${s.numeroRonda}
┃
┃ ¿Verdad o reto?
┃
┃ 💬 ${p}verdad
┃ 🔥 ${p}reto
┃ 🎰 ${p}vor sorpresa
┃
┃ ⏭️ ${p}vor pasar
┃
╰━━━━━━━━━━━━━━━━━━╯

⏳ Tenés ${CONFIG.espera / 1000} segundos.

💡 Citá este mensaje y escribí verdad, reto o sorpresa.

> 🐾 Ultimate Party Edition`,

                'elegir',

                CONFIG.espera
            )

            if (ok) {

                s.ronda.push([...j.ids])

                s.anterior = [...j.ids]
            }

            return
        }

        // ====================================================
        // 💬 VERDAD, RETO O SORPRESA
        // ====================================================

        if (
            ['verdad', 'reto', 'sorpresa'].includes(accion)
        ) {

            const categoria = tokens[0]

            if (
                tokens.length > 1 ||
                (
                    categoria &&
                    !CATEGORIAS.includes(categoria)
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
                    t.fase !== 'elegir' ||
                    !coincide(
                        ampliar(t.ids, e),
                        ids
                    )
                ) {

                    return await ocupado(
                        conn,
                        m,
                        t
                    )
                }

                t.ids = unicos([
                    ...t.ids,
                    ...ids
                ])

                t.id = id

            } else {

                // Modo individual.
                // No requiere inscripción.

                if (
                    !privilegiado(m, e) &&
                    Date.now() - s.ultimo <
                    CONFIG.cooldown
                ) return

                s.ultimo = Date.now()

                t = nuevoTurno(
                    s,
                    chat,
                    ids,
                    id,
                    conn,
                    p
                )
            }

            return await lanzar(
                s,
                t,
                m,
                accion,
                categoria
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
// 💬 EXTRAER MENSAJE CITADO
// Compatible con serializador y Baileys.
// ============================================================

function contextoMensaje(m) {

    let msg = m.message || {}

    // Desenvolver mensajes especiales.

    for (let i = 0; i < 8; i++) {

        const w =

            msg.ephemeralMessage ||

            msg.viewOnceMessage ||

            msg.viewOnceMessageV2 ||

            msg.viewOnceMessageV2Extension ||

            msg.documentWithCaptionMessage ||

            msg.deviceSentMessage

        if (!w || !w.message) break

        msg = w.message
    }

    const tipo = Object.keys(msg).find(k =>

        k === 'conversation' ||

        (
            k.endsWith('Message') &&
            k !== 'senderKeyDistributionMessage'
        ) ||

        /^pollCreationMessageV[2345]$/.test(k)

    ) || m.mtype || ''

    const c = msg[tipo] || m.msg || {}

    const q = m.quoted || {}

    const ctx =

        c.contextInfo ||

        (m.msg && m.msg.contextInfo) ||

        {}

    const citado =

        (q.key && q.key.id) ||

        q.id ||

        q.stanzaId ||

        ctx.stanzaId ||

        ''

    const raw = typeof c === 'string'

        ? c

        : c.text || c.caption || ''

    const texto =

        (
            typeof m.text === 'string' &&
            m.text.trim()
        ) ||

        (
            typeof raw === 'string' &&
            raw.trim()
        ) ||

        ''

    return {
        tipo,
        citado,
        texto
    }
}

// ============================================================
// ✅ ACEPTAR CUALQUIER RESPUESTA
// No hay respuestas incorrectas.
// ============================================================

function respuestaValida(m, d, t, e) {

    // No interpretar mensajes propios del bot.

    if (
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) {

        return false
    }

    // Ignorar reacciones y eventos internos.

    if (
        /^(reactionMessage|encReactionMessage|protocolMessage|pollUpdateMessage|senderKeyDistributionMessage|messageContextInfo|editedMessage|keepInChatMessage)$/
            .test(d.tipo)
    ) {

        return false
    }

    // Multimedia válida incluso sin descripción.

    if (
        /^(imageMessage|videoMessage|audioMessage|stickerMessage|documentMessage|ptvMessage|contactMessage|contactsArrayMessage|locationMessage|liveLocationMessage|pollCreationMessage(?:V[2345])?)$/
            .test(d.tipo)
    ) {

        return true
    }

    // Aceptar cualquier texto, número o emoji.

    if (!d.texto) return false

    // Reservar exclusivamente los comandos de control
    // para que sigan funcionando normalmente.

    const prefijos = unicos([
        t.prefijo,
        e.usedPrefix
    ]).filter(v =>
        typeof v === 'string'
    )

    const reservados = [
        ...COMANDOS,
        'juegos',
        'menuj',
        'mj'
    ]

    return !prefijos.some(p =>

        d.texto.startsWith(p) &&

        reservados.includes(

            normalizar(
                d.texto.slice(p.length)
            ).split(/\s+/)[0]
        )
    )
}

// ============================================================
// 🤖 DETECTOR AUTOMÁTICO DE RESPUESTAS V5.5
// ============================================================

handler.before = async (m, e = {}) => {

    if (!esGrupo(m)) return

    const s = grupos.get(m.chat)

    const t = s && s.turno

    if (
        !t ||
        !vigente(s, t) ||
        !['elegir', 'desafio'].includes(t.fase)
    ) {

        return
    }

    // ========================================================
    // 💬 COMPROBAR MENSAJE CITADO
    // ========================================================

    const d = contextoMensaje(m)

    // Puede citar el desafío original o el recordatorio.

    if (
        !t.citas.has(d.citado) ||
        !respuestaValida(m, d, t, e)
    ) {

        return
    }

    const fase = t.fase

    try {

        // ====================================================
        // 👤 IDENTIFICAR PARTICIPANTE
        // ====================================================

        const ids = await resolver(
            idsDe(m, e),
            e,
            e.conn || t.conn
        )

        // Volver a comprobar el turno después
        // de resolver PN/LID.

        if (
            !vigente(s, t) ||
            t.fase !== fase ||
            !t.citas.has(d.citado) ||
            !coincide(
                ampliar(t.ids, e),
                ids
            )
        ) {

            return
        }

        const id = mencion(
            ids,
            e,
            jid(m.key && m.key.participant) ||
            jid(m.sender)
        )

        if (!id) return

        // ====================================================
        // 🎭 ELEGIR CITANDO SIN COMANDOS
        // ====================================================

        if (fase === 'elegir') {

            const [
                tipo,
                categoria,
                ...resto
            ] = normalizar(d.texto).split(/\s+/)

            if (
                !['verdad', 'reto', 'sorpresa'].includes(tipo) ||

                resto.length ||

                (
                    categoria &&
                    !CATEGORIAS.includes(categoria)
                )
            ) {

                return
            }

            t.ids = unicos([
                ...t.ids,
                ...ids
            ])

            t.id = id

            await lanzar(
                s,
                t,
                m,
                tipo,
                categoria
            )

            return
        }

        // ====================================================
        // 🏆 COMPLETAR AUTOMÁTICAMENTE
        // ====================================================
        //
        // No importa qué diga la respuesta.
        // No importa si cumple realmente el reto.
        // Solo debe citar el mensaje correspondiente
        // y pertenecer al jugador del turno.
        //
        // ====================================================

        await completar(

            s,

            t,

            m,

            ids,

            id,

            true,

            e
        )

    } catch (e) {

        console.error(
            '[VOR] Respuesta automática:',
            e.message
        )
    }

    // No enviar avisos por mensajes normales.
    // No requiere escribir .vor hecho.
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.command =
    /^(vor|verdadoreto|verdad|reto|menuvor|menuverdadoreto)$/i

handler.help = COMANDOS

handler.tags = ['juegos']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
