
// 📂 plugins/juegos-verdadoreto.js
// ============================================================
// 🌶️ WHATSAPP-BOT — VERDAD O RETO ULTRA V5.5
// 🔥 PICANTE EDITION — 100% PICANTE
// ============================================================

import { randomInt } from 'node:crypto'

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
// 🌶️ BANCO DE VERDADES Y RETOS PICANTES
// ============================================================

const BANCO = {

    verdad: {

        coqueteo: [
            '¿Qué tipo de mirada te hace sonreír sin querer?',
            '¿Qué piropo te gustaría recibir de alguien que te gusta?',
            '¿Te animás a dar el primer paso o preferís que te conquisten?',
            '¿Qué gesto coqueto te pone nervioso de una linda manera?',
            '¿Cuál sería tu frase favorita para romper el hielo con un crush?',
            '¿Qué detalle hace que alguien te parezca irresistible?',
            '¿Preferís un coqueteo directo o lleno de misterio?',
            '¿Qué emoji usás cuando querés tirar una indirecta?',
            '¿Qué es lo más atrevido que dirías para invitar a alguien a salir?',
            '¿Qué te conquista más: una sonrisa, el humor o una buena conversación?'
        ],

        confesiones: [
            '¿Alguna vez ensayaste un mensaje para alguien que te gustaba?',
            '¿Alguna vez te hiciste el interesante para impresionar a tu crush?',
            '¿Qué confesión romántica te daría más vergüenza hacer?',
            '¿Alguna vez confundiste una indirecta con una simple amistad?',
            '¿Te ha pasado esperar una notificación de alguien especial?',
            '¿Alguna vez te gustó alguien y tardaste mucho en admitirlo?',
            '¿Qué canción te delataría cuando estás enamorado?',
            '¿Cuál es tu mayor debilidad cuando alguien intenta conquistarte?',
            '¿Alguna vez borraste un mensaje coqueto antes de enviarlo?',
            '¿Qué cumplido te dejaría sin saber qué responder?'
        ],

        amor: [
            '¿Creés en el amor a primera vista o en la química que aparece después?',
            '¿Qué gesto romántico te derrite por completo?',
            '¿Qué te hace sentir mariposas en el estómago?',
            '¿Preferís un amor de película o uno lleno de bromas y complicidad?',
            '¿Qué característica te enamora aunque no la esperes?',
            '¿Qué detalle te haría pensar que alguien realmente te conoce?',
            '¿Qué frase romántica te gustaría escuchar alguna vez?',
            '¿Sos de enamorarte despacio o de sentir química enseguida?',
            '¿Qué canción dedicarías a un amor imaginario?',
            '¿Qué sería más especial para vos: un abrazo inesperado o una carta romántica?'
        ],

        citas: [
            '¿Cómo sería tu cita ideal si tuvieras que sorprender a alguien?',
            '¿Preferís una cita bajo las estrellas o una salida espontánea?',
            '¿Qué haría inolvidable una primera cita?',
            '¿Qué plan romántico te animarías a proponer primero?',
            '¿Qué ropa elegirías para una cita en la que querés impresionar?',
            '¿Qué pregunta divertida harías para romper la tensión de una cita?',
            '¿Te gustaría más una cena romántica o bailar bajo las estrellas?',
            '¿Qué harías si en una cita ambos se quedan sin tema de conversación?',
            '¿Qué detalle te gustaría que alguien preparara para sorprenderte?',
            '¿Cuál sería la despedida perfecta de una cita que salió increíble?'
        ],

        indirectas: [
            '¿Qué indirecta romántica te gustaría que alguien entendiera?',
            '¿Qué frase usarías para decir me gustás sin decirlo directamente?',
            '¿Sos bueno captando indirectas o necesitás que te lo digan de frente?',
            '¿Qué canción pondrías en un estado para insinuar que te gusta alguien?',
            '¿Qué mensaje te haría sospechar que le gustás a alguien?',
            '¿Qué frase te haría sonrojar si llegara de forma inesperada?',
            '¿Preferís un mensaje misterioso o una declaración sin vueltas?',
            '¿Qué palabra o emoji te delata cuando estás coqueteando?',
            '¿Qué indirecta sería demasiado obvia incluso para vos?',
            '¿Cómo reaccionarías si alguien te dijera que le alegrás el día?'
        ],

        atrevimiento: [
            '¿Te animarías a confesar que te gusta alguien sin conocer su respuesta?',
            '¿Qué harías si tu crush te invitara a una cita de repente?',
            '¿Cuál sería tu mayor reto al intentar conquistar a alguien?',
            '¿Preferís una declaración romántica inesperada o una invitación divertida?',
            '¿Qué frase atrevida te haría perder la compostura de la risa?',
            '¿Te animarías a dedicar una canción romántica en público?',
            '¿Qué situación de comedia romántica te daría más vergüenza vivir?',
            '¿Qué harías si alguien te respondiera con un piropo mejor que el tuyo?',
            '¿Cuál es tu mejor estrategia para ocultar que estás sonrojado?',
            '¿Qué promesa divertida harías en una cita ficticia para causar buena impresión?'
        ]
    },

    reto: {

        coqueteo: [
            'Inventá un piropo irresistible sin usar las palabras lindo ni hermosa.',
            'Escribí una frase coqueta que empiece con: No sé qué tenés, pero…',
            'Creá un mensaje para conquistar a un crush ficticio usando solo cinco palabras.',
            'Inventá un piropo tan malo que termine siendo encantador.',
            'Escribí una frase de conquista con las palabras mate, sonrisa y corazón.',
            'Interpretá por texto a un galán o una galana de telenovela.',
            'Inventá un saludo coqueto para alguien imaginario que recién conocés.',
            'Creá una frase de coqueteo con un juego de palabras.',
            'Escribí un cumplido elegante que haga sonreír a quien lo lea.',
            'Inventá una frase coqueta usando únicamente emojis.'
        ],

        confesiones: [
            'Escribí una confesión romántica ficticia que empiece con: Tengo que admitir algo…',
            'Inventá un mensaje que te daría vergüenza enviarle a un crush imaginario.',
            'Contá una anécdota romántica graciosa, real o inventada, sin identificar a nadie.',
            'Escribí una declaración de amor exagerada dedicada a un personaje ficticio.',
            'Inventá el mensaje que escribiría alguien demasiado tímido para coquetear.',
            'Representá con emojis el momento en que alguien te gusta.',
            'Completá la frase: Mi corazón me traiciona cuando…',
            'Inventá una confesión romántica como si fuera un titular de prensa.',
            'Escribí dos frases: una para parecer misterioso y otra para admitir que estás nervioso.',
            'Inventá una carta de amor de exactamente diez palabras.'
        ],

        amor: [
            'Escribí una dedicatoria romántica de dos versos.',
            'Inventá una canción de amor en cuatro líneas.',
            'Escribí una frase romántica que no suene a película cursi.',
            'Creá una declaración de amor usando tres emojis y una oración.',
            'Inventá una escena romántica de comedia en tres líneas.',
            'Describí cómo sería conquistar a alguien con un gesto sencillo.',
            'Escribí una frase que empiece con: Si pudiera regalarte un momento…',
            'Inventá un nombre de película para una historia de amor imaginaria.',
            'Creá un poema coqueto que rime con corazón.',
            'Escribí el mensaje de buenos días más encantador que se te ocurra.'
        ],

        citas: [
            'Inventá una invitación a una cita ficticia que sea imposible de olvidar.',
            'Diseñá una cita romántica con presupuesto imaginario de cero pesos.',
            'Escribí cómo invitarías a un crush ficticio a bailar.',
            'Inventá tres preguntas divertidas para una primera cita.',
            'Creá el menú de una cena romántica con nombres graciosos.',
            'Inventá una escena en la que dos personas descubren que tienen química.',
            'Escribí un anuncio para ofrecer la cita más original del mundo.',
            'Describí una despedida romántica ficticia usando solo emojis.',
            'Inventá un plan sorpresa para una cita en un día de lluvia.',
            'Escribí un diálogo coqueto de dos líneas entre personajes inventados.'
        ],

        indirectas: [
            'Escribí una indirecta romántica sin mencionar a ninguna persona.',
            'Inventá un estado coqueto que deje a todos con curiosidad.',
            'Completá la frase: Hay sonrisas que deberían venir con advertencia porque…',
            'Escribí un mensaje misterioso que termine con un corazón.',
            'Inventá una indirecta tan graciosa que sea imposible no entenderla.',
            'Creá una frase de conquista sin utilizar la palabra amor.',
            'Escribí una indirecta con las palabras destino, casualidad y sonrisa.',
            'Inventá una frase para decir me encantás sin usar esas palabras.',
            'Creá un mensaje coqueto con un doble sentido inocente.',
            'Escribí una frase que podría ser la letra de una canción dedicada a un crush ficticio.'
        ],

        atrevimiento: [
            'Escribí tu mejor frase de conquista como si estuvieras en una película.',
            'Inventá un discurso de diez segundos para conquistar a alguien imaginario.',
            'Creá un piropo con tanta confianza que parezca un anuncio de lujo.',
            'Escribí una respuesta divertida a un cumplido romántico imaginario.',
            'Inventá un reto de coqueteo que se pueda completar solo con texto.',
            'Describí una escena de tensión romántica sin usar nombres reales.',
            'Inventá el mensaje de un personaje que intenta hacerse el difícil y termina sonrojado.',
            'Escribí una frase atrevida y graciosa para pedir una cita ficticia.',
            'Creá un título de rey o reina del coqueteo y explicá tu poder imaginario.',
            'Inventá una declaración romántica tan dramática que merezca un premio de actuación.'
        ]
    }
}

// ============================================================
// 📚 CATEGORÍAS Y COMPATIBILIDAD
// ============================================================

const CATEGORIAS = Object.keys(BANCO.verdad)

const ALIAS_CATEGORIAS = {
    diversion: 'coqueteo',
    amistad: 'confesiones',
    creatividad: 'indirectas',
    gustos: 'citas',
    personalidad: 'amor',
    locuras: 'atrevimiento'
}

function categoriaPicante(valor) {

    const c = normalizar(valor)

    if (!c || c === 'picante' || c === 'hot') {
        return ''
    }

    return Object.prototype.hasOwnProperty.call(
        ALIAS_CATEGORIAS,
        c
    ) ? ALIAS_CATEGORIAS[c] : c
}

const TOTAL = Object.values(BANCO).reduce(
    (n, b) => n + Object.values(b).reduce(
        (a, v) => a + v.length, 0
    ), 0
)

// ============================================================
// 💾 ESTADO Y UTILIDADES
// ============================================================

const grupos = new Map()
const avisos = new Map()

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

                for (const v of b) {

                    a.add(v)
                }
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

// ============================================================
// 🔄 RESOLVER IDENTIDADES BAILEYS
// ============================================================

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

                timer = setTimeout(
                    () => r(null),
                    1000
                )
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
// 🏅 RANGOS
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
// 🧹 CERRAR TURNO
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
// ⌛ TIEMPO AGOTADO CON MENCIÓN REAL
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
// 🛡️ COMPROBAR TURNO VIGENTE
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
// ⏰ TEMPORIZADOR INTELIGENTE
// ============================================================

function reloj(s, t, ms) {

    clearTimeout(t.timer)

    clearTimeout(t.avisoTimer)

    t.expira = Date.now() + ms

    const fase = t.fase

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

            // Permitir citar también el recordatorio.

            if (
                s.turno === t &&
                t.timer === timer &&
                vigente(s, t)
            ) {

                const id = idMensaje(msg)

                if (id) {

                    t.citas.add(id)
                }
            }

        } catch {}

    }, ms - restante)

    t.avisoTimer = avisoTimer

    avisoTimer.unref()
}

// ============================================================
// 🎲 CREAR TURNO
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

    // Cancelación silenciosa si se desactivan los juegos.

    t.vigilancia = setInterval(() => {

        if (!juegosActivos(chat)) {

            cerrar(s, t)
        }

    }, 500)

    t.vigilancia.unref()

    return t
}

// ============================================================
// 🧠 PREGUNTAS Y RETOS SIN REPETICIONES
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
// 📤 ENVIAR TURNO Y GUARDAR ID DEL MENSAJE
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
// 🌶️ GENERAR VERDAD O RETO PICANTE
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
        `╭━━〔 ${verdad ? '🌶️ *VERDAD PICANTE*' : '🔥 *RETO PICANTE*'} 〕━━╮
┃
┃ 👤 ${tag(t.id)}
┃ 🌶️ ${q.categoria}
┃ ⭐ +${verdad ? 10 : 15} puntos
┃
╰━━━━━━━━━━━━━━━━━━╯

${q.texto}

⏳ Tenés ${CONFIG.desafio / 1000} segundos.

💬 *Citá ESTE mensaje con cualquier respuesta.*

✅ Se acepta cualquier respuesta: texto, emojis o multimedia.
🤝 No tenés que revelar datos íntimos ni involucrar a otras personas.

⏭️ ${t.prefijo}vor pasar

> 🐾 WHATSAPP-BOT • V5.5`,
        'desafio',
        CONFIG.desafio
    )
}

// ============================================================
// 🏆 COMPLETAR VERDAD O RETO AUTOMÁTICAMENTE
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

    // Cerrar el turno antes de otorgar puntos.
    // Protección contra recompensas duplicadas.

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
// 📋 MENÚ PICANTE V5.5
// ============================================================

function menu(p) {

    return `╭━━〔 🎭 *VERDAD O RETO ULTRA V5.5* 〕━━╮
┃
┃ 🌶️ ${TOTAL} desafíos picantes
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

💘 coqueteo
🙈 confesiones
❤️ amor
🌹 citas
😉 indirectas
🔥 atrevimiento

💡 ${p}verdad picante — Al azar
💡 ${p}reto atrevimiento — Por categoría

⭐ *RECOMPENSAS*

💬 Verdad: +10 puntos.
🔥 Reto: +15 puntos.

⏳ 60s para elegir y 120s para responder.

🔔 Aviso a los 15s y 30s restantes, respectivamente.

🤖 *RESPUESTAS AUTOMÁTICAS*

Citá el turno con verdad, reto o sorpresa.

Citá el desafío o su aviso con cualquier respuesta.

🤝 Participación voluntaria. No hace falta identificar a nadie ni compartir información íntima. Pasar o vencer no resta puntos; reinicia la racha si ya había desafío.

> 🐾 WHATSAPP-BOT
> 👑 Picante Edition`
}

// ============================================================
// 👥 ACTUALIZAR JUGADORES
// ============================================================

function actualizarJugadores(s, e) {

    const ps = miembros(e)

    const nuevos = []

    for (const j of s.jugadores) {

        const ids = ampliar(j.ids, e)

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

    // ========================================================
    // 🎮 COMPROBAR JUEGOS ACTIVADOS
    // ========================================================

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
    // 👋 PERMITIR ABANDONAR EL JUEGO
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
        // 📋 MENÚ PRINCIPAL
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
        // 👥 ANOTARSE PARA PARTICIPAR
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
        // 👤 PERFIL DEL JUGADOR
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
        // 📊 ESTADO DEL TURNO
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
        // 🛑 CANCELACIÓN — ADMINISTRADORES Y OWNERS
        // ====================================================

        if (accion === 'cancelar') {

            if (t && t !== turnoInicial) return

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

            // Admins y owners sin cooldown.

            if (
                !privilegiado(m, e) &&
                Date.now() - s.ultimo <
                CONFIG.cooldown
            ) return

            let pool = pendientes(s, e)

            if (!pool.length) {

                s.ronda = []

                s.numeroRonda++

                pool = s.jugadores
            }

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

> 🐾 Picante Edition`,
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
        // 🌶️ VERDAD, RETO O SORPRESA
        // ====================================================

        if (
            ['verdad', 'reto', 'sorpresa'].includes(accion)
        ) {

            const categoria =
                categoriaPicante(tokens[0])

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

                // Modo individual sin inscripción.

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
// Compatible con texto y multimedia.
// ============================================================

function contextoMensaje(m) {

    let msg = m.message || {}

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
// ============================================================

function respuestaValida(m, d, t, e) {

    // Ignorar mensajes propios del bot.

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

    // Reservar los comandos propios del juego.

    const prefijos = unicos([
        t.prefijo,
        e.usedPrefix
    ]).filter(v =>

        typeof v === 'string' &&
        v.length
    )

    const reservados = [
        ...COMANDOS,
        'juegos',
        'menuj',
        'mj'
    ]

    if (
        d.texto &&
        prefijos.some(p =>

            d.texto.startsWith(p) &&

            reservados.includes(

                normalizar(
                    d.texto.slice(p.length)
                ).split(/\s+/)[0]
            )
        )
    ) return false

    // Cualquier texto, número o emoji.
    // También multimedia sin descripción.

    return Boolean(d.texto) ||

        /^(imageMessage|videoMessage|audioMessage|stickerMessage|documentMessage|ptvMessage|contactMessage|contactsArrayMessage|locationMessage|liveLocationMessage|pollCreationMessage(?:V[2345])?)$/
            .test(d.tipo)
}

// ============================================================
// 🤖 DETECTOR AUTOMÁTICO DE RESPUESTAS CITADAS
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

    // Aceptar el desafío original o su recordatorio.

    if (
        !t.citas.has(d.citado) ||
        !respuestaValida(m, d, t, e)
    ) {

        return
    }

    const fase = t.fase

    try {

        // ====================================================
        // 👤 COMPROBAR IDENTIDAD DEL PARTICIPANTE
        // ====================================================

        const ids = await resolver(
            idsDe(m, e),
            e,
            e.conn || t.conn
        )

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
        // 🎭 ELEGIR VERDAD O RETO SIN COMANDOS
        // ====================================================

        if (fase === 'elegir') {

            const [
                tipo,
                categoriaOriginal,
                ...resto
            ] = normalizar(d.texto).split(/\s+/)

            const categoria =
                categoriaPicante(categoriaOriginal)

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
        // No se evalúa el contenido de la respuesta.
        // Solo debe citar el mensaje correspondiente
        // y pertenecer al jugador del turno.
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

    // Sin avisos por mensajes normales.
    // Sin necesidad de escribir .vor hecho.
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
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
