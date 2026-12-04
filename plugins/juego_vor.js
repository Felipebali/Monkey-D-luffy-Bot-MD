
// 📂 plugins/juegos-verdadoreto.js
// ============================================================
// 🔥 WHATSAPP-BOT — VERDAD O RETO ULTRA V6.0
// 🌶️ INFERNO EDITION
// ============================================================

import { randomInt } from 'node:crypto'

const CONFIG = {
    aviso: 15000,
    espera: 60000,
    desafio: 120000,
    envio: 15000,
    cooldown: 5000,
    ocupado: 15000,
    maxGrupos: 1000,
    maxJugadores: 100,
    avisoElegir: 15000,
    avisoDesafio: 30000
}

// ============================================================
// 🌶️ 160 VERDADES Y RETOS
// ============================================================

const BANCO = {
    verdad: {
        coqueteo: [
            '¿Qué tipo de beso te hace olvidar todo lo demás?',
            '¿Qué te atrae primero de alguien: la mirada, los labios o la actitud?',
            '¿Alguna vez sentiste tanta química que te costó disimularla?',
            '¿Qué frase de conquista te dejaría completamente sin palabras?',
            '¿Qué te pone más nervioso: una mirada fija o que te digan me gustás?',
            '¿Te animarías a pedir un beso si sabés que la otra persona también quiere?',
            '¿Preferís dar el primer beso o que te sorprendan después de preguntarte?',
            '¿Qué gesto de coqueteo te parece imposible de resistir?',
            '¿Qué es lo más descarado que dijiste intentando conquistar a alguien?',
            '¿Qué detalle te hace pensar que entre dos personas hay mucha química?'
        ],
        confesiones: [
            '¿Alguna vez te gustaron dos personas al mismo tiempo?',
            '¿Alguna vez negaste que te gustaba alguien cuando era evidente?',
            '¿Volverías a besar a alguien de tu pasado si ambos quisieran?',
            '¿Alguna vez te arrepentiste de no haber dado un beso?',
            '¿Te pasó que una amistad terminó despertándote sentimientos?',
            '¿Alguna vez tuviste ganas de volver con un ex aunque sabías que no convenía?',
            '¿Cuál fue tu mayor metida de pata intentando ligar?',
            '¿Alguna vez mandaste una indirecta esperando que alguien específico la captara?',
            '¿Te enamoraste alguna vez de alguien que juraste que nunca te iba a gustar?',
            '¿Qué confesión amorosa te daría más vergüenza admitir sin mencionar nombres?'
        ],
        amor: [
            '¿Qué es peor para vos: un beso sin química o mucha química sin un beso?',
            '¿Perdonarías una infidelidad o sería el final de la relación?',
            '¿Alguna vez dijiste que no sentías nada para proteger tu orgullo?',
            '¿Qué red flag te haría perder el interés por alguien que te encanta?',
            '¿Preferís una relación tranquila o una con mucha chispa y complicidad?',
            '¿Qué te enamora más: que te busquen, que te escuchen o que te hagan reír?',
            '¿Qué cosa no volverías a tolerar por amor?',
            '¿Qué harías si descubrieras que tu crush también está enamorado de vos?',
            '¿Te cuesta más decir te quiero o admitir que extrañás a alguien?',
            '¿Qué te haría elegir a alguien por encima de cualquier otro interés romántico?'
        ],
        citas: [
            '¿Besarías en la primera cita si hay química y ganas de ambos?',
            '¿Cuál sería tu lugar ideal para un beso de película?',
            '¿Qué te haría querer una segunda cita inmediatamente?',
            '¿Qué situación en una cita te haría sonrojar hasta las orejas?',
            '¿Qué preferís: una cita de madrugada conversando o una noche bailando juntos?',
            '¿Qué harías si tu cita te confesara que lleva meses queriendo invitarte?',
            '¿Qué es lo más atrevido que te animarías a decir en una primera cita?',
            '¿Qué te hace sentir más química: el contacto visual o una conversación llena de indirectas?',
            '¿Qué te haría rechazar una cita incluso si la persona te parece muy atractiva?',
            '¿Cómo terminaría tu cita perfecta si los dos estuvieran encantados?'
        ],
        indirectas: [
            '¿Qué indirecta tuya fue tan obvia que todos menos tu crush la entendieron?',
            '¿Qué responderías a un mensaje que dice: tengo ganas de verte y no precisamente para hablar?',
            '¿Alguna vez publicaste una canción pensando en alguien que no debía enterarse?',
            '¿Qué mensaje de buenas noches te haría quedarte pensando hasta tarde?',
            '¿Preferís que te digan te extraño o que te inviten directamente a verse?',
            '¿Qué frase con doble sentido te haría reír y sonrojar al mismo tiempo?',
            '¿Qué indirecta te gustaría recibir después de una cita?',
            '¿Alguna vez interpretaste una mirada como una invitación a acercarte y después preguntaste?',
            '¿Qué emoji mandarías para insinuar que te gustaría un beso?',
            '¿Qué frase te delata cuando estás intentando hacerte el difícil?'
        ],
        atrevimiento: [
            '¿Qué te atreverías a confesarle a tu crush si supieras que no te va a juzgar?',
            '¿Alguna vez tuviste un flechazo tan fuerte que cambiaste tus planes?',
            '¿Cuál fue tu momento más vergonzoso después de un beso, sin dar nombres?',
            '¿Qué te daría más nervios: pedir una cita o preguntar si podés besar a alguien?',
            '¿Te animarías a decirle a alguien que te encanta su manera de mirarte?',
            '¿Qué harías si alguien que te gusta te dijera que no puede dejar de pensar en vos?',
            '¿Qué preferís: un beso largo o muchos besos cortos, si ambos quieren?',
            '¿Qué es lo más inesperado que te hizo sentir atraído por alguien?',
            '¿Qué pregunta de amor te pondría contra las cuerdas en este juego?',
            '¿Qué te cuesta más disimular: los celos, los nervios o las ganas de ver a alguien?'
        ],
        besos: [
            '¿Qué recordás más de un beso: los nervios antes o la sonrisa después?',
            '¿Alguna vez un beso cambió lo que sentías por alguien?',
            '¿Te gusta más que te pidan un beso directamente o con una pregunta coqueta?',
            '¿Qué hace que un primer beso sea inolvidable para vos?',
            '¿Alguna vez te quedaste con ganas de un segundo beso?',
            '¿Qué lugar elegirías para un beso bajo las estrellas?',
            '¿Qué harías si después de un beso los dos se ponen a reír?',
            '¿Qué canción elegirías para un primer beso de película?',
            '¿Te daría vergüenza admitir que querés besar a alguien?',
            '¿Un beso puede salvar una cita aburrida si ambos tienen ganas?'
        ],
        secretos: [
            '¿Alguna vez fingiste que no extrañabas a alguien?',
            '¿Te ilusionaste con una persona que parecía imposible de conquistar?',
            '¿Qué mensaje romántico te costaría más admitir que esperás?',
            '¿Alguna vez te pusiste nervioso al ver que tu crush estaba escribiendo?',
            '¿Qué error romántico no repetirías jamás?',
            '¿Te pasó que alguien te gustaba más de lo que querías admitir?',
            '¿Qué te da más vergüenza: un cumplido o que te descubran una indirecta?',
            '¿Alguna vez te arrepentiste de hacerte el difícil?',
            '¿Cuál es tu mayor contradicción cuando te enamorás?',
            '¿Qué pregunta de amor preferirías que nadie te hiciera?'
        ]
    },

    reto: {
        coqueteo: [
            'Tirá tu mejor frase para pedir un beso, sin usar la palabra beso.',
            'Escribí un piropo que haga sonrojar y reír a la vez.',
            'Mandá un audio de coqueteo de película si querés, o escribilo en el grupo.',
            'Inventá una respuesta atrevida para alguien que te dice que le encantan tus ojos.',
            'Escribí una frase con tanta confianza que parezca que ya ganaste la cita.',
            'Completá: Si me seguís mirando así, voy a terminar…',
            'Inventá una frase de conquista con las palabras labios, sonrisa y peligro.',
            'Describí con cinco emojis cómo pedirías un beso a tu crush.',
            'Escribí la frase más descarada que usarías para invitar a alguien a salir.',
            'Hacé un cumplido coqueto sin etiquetar a nadie y sin mencionar el físico.'
        ],
        confesiones: [
            'Confesá una debilidad romántica tuya o inventá una si preferís.',
            'Escribí el mensaje que nunca te animaste a mandar, sin nombres ni destinatarios.',
            'Contá una anécdota graciosa de un beso o inventá una, sin identificar a nadie.',
            'Completá: Me hago el interesante, pero cuando alguien me gusta…',
            'Inventá una confesión que deje al grupo con ganas de saber más.',
            'Escribí tres señales que te delatan cuando estás enamorado.',
            'Admití una red flag romántica propia, si te sentís cómodo, o inventá una.',
            'Escribí una declaración que empiece con: No quería admitirlo, pero…',
            'Inventá una confesión de amor que termine en un giro inesperado.',
            'Describí tu peor intento de coqueteo en una frase, real o ficticio.'
        ],
        amor: [
            'Escribí una declaración de amor intensa que no use te amo ni te quiero.',
            'Inventá un diálogo de reconciliación entre dos personajes de una novela romántica.',
            'Elegí tres palabras para describir una relación con mucha química.',
            'Escribí una frase que sirva para decir que extrañás a alguien sin rogarle.',
            'Inventá el título de una novela de amor prohibido entre dos personajes ficticios adultos.',
            'Escribí una carta de despedida a un crush imaginario en diez palabras.',
            'Completá: No necesito que seas perfecto, necesito que…',
            'Escribí una promesa romántica atrevida pero realista.',
            'Inventá una frase de amor que parezca una canción de despecho.',
            'Declarale tu amor a un personaje ficticio con una sola oración inolvidable.'
        ],
        citas: [
            'Inventá una invitación a una cita tan directa que no deje lugar a indirectas.',
            'Describí un primer beso de película, sin detalles íntimos, en una sola frase.',
            'Escribí cómo pedirías permiso para besar a alguien después de una cita increíble.',
            'Inventá una excusa graciosa para prolongar una cita que va demasiado bien.',
            'Escribí un mensaje para proponer una segunda cita sin hacerte el misterioso.',
            'Armá una cita de ensueño con tres cosas y un final romántico.',
            'Inventá un diálogo de dos líneas entre dos personajes que se atraen.',
            'Describí con emojis una cita que termina con un beso consentido.',
            'Escribí una frase para romper el silencio justo antes de un posible beso.',
            'Inventá un anuncio de la cita más irresistible del planeta.'
        ],
        indirectas: [
            'Tirá una indirecta que empiece con: Si supieras las ganas que tengo de verte…',
            'Inventá un estado coqueto de cuatro palabras, sin publicarlo ni mencionar a nadie.',
            'Escribí una indirecta con doble sentido juguetón que no sea explícita.',
            'Completá: No soy adivino, pero esa mirada tuya…',
            'Escribí un mensaje que parezca casual y termine siendo una invitación romántica.',
            'Inventá una indirecta usando las palabras noche, química y sonrisa.',
            'Escribí una respuesta graciosa a: ¿Me extrañaste o te hacés el difícil?',
            'Mandá una indirecta usando únicamente tres emojis.',
            'Inventá la frase más coqueta que pondrías en un estado, sin tener que publicarla.',
            'Escribí cómo dirías que querés un beso sin decirlo directamente.'
        ],
        atrevimiento: [
            'Escribí una frase de conquista nivel final de telenovela, sin destinatario real.',
            'Inventá un duelo de piropos entre dos personajes ficticios en dos líneas.',
            'Completá: La química entre nosotros es tan evidente que…',
            'Escribí una frase atrevida que empiece con: Te voy a hacer una propuesta…',
            'Inventá tu respuesta más descarada a alguien que te pregunta si te gusta.',
            'Describí con una frase una mirada que termine en un beso de película.',
            'Tirá una frase de doble sentido romántico usando mate y corazón.',
            'Inventá una declaración de conquista que parezca un desafío de concurso.',
            'Escribí una frase para alguien ficticio que te pone nervioso sin tocarte.',
            'Creá tu lema de conquista más atrevido, sin presionar ni etiquetar a nadie.'
        ],
        besos: [
            'Escribí una pregunta coqueta para pedir un beso sin presionar.',
            'Inventá un diálogo en el que ambos quieren besarse pero se mueren de risa.',
            'Completá: Te pediría un beso, pero primero…',
            'Representá con tres emojis la vergüenza de pedir un primer beso.',
            'Inventá el título de una película que termina con un beso.',
            'Escribí una frase para admitir que te quedaste con ganas de otro beso.',
            'Creá un piropo que rime con beso.',
            'Inventá un mensaje para preguntar si la otra persona quiere acercarse.',
            'Describí el beso perfecto en tres palabras, sin detalles íntimos.',
            'Escribí una despedida de cita que deje abierta la posibilidad de otro encuentro.'
        ],
        secretos: [
            'Completá: Mi orgullo dice que no, pero mi corazón…',
            'Inventá una confesión romántica que empiece con: Nadie se imagina que…',
            'Escribí una indirecta que parezca una noticia de último momento.',
            'Contá un secreto romántico inventado, como si fuera una gran revelación.',
            'Inventá la respuesta más ingeniosa a: ¿Por qué te ponés nervioso conmigo?',
            'Escribí una frase para admitir que te gusta alguien sin identificarlo.',
            'Completá: Si mi crush leyera mis pensamientos…',
            'Inventá una confesión que termine con: y ahí perdí toda mi dignidad.',
            'Escribí un mensaje ficticio de alguien que acaba de descubrir que el amor es mutuo.',
            'Inventá una declaración tan inesperada que parezca el final de una novela.'
        ]
    }
}

// ============================================================
// 💾 VARIABLES Y UTILIDADES
// ============================================================

const CATS = Object.keys(BANCO.verdad)

const TOTAL = Object.values(BANCO)
    .flatMap(b => Object.values(b))
    .reduce((n, a) => n + a.length, 0)

const ALIAS = {
    diversion: 'coqueteo',
    amistad: 'confesiones',
    creatividad: 'indirectas',
    gustos: 'citas',
    personalidad: 'amor',
    locuras: 'atrevimiento'
}

const COMMANDS = [
    'vor',
    'verdadoreto',
    'verdad',
    'reto',
    'menuvor',
    'menuverdadoreto'
]

const grupos = new Map()
const avisos = new Map()

const unicos = a =>
    [...new Set(a.filter(Boolean))]

const norm = v => String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

const num = v =>
    Number.isFinite(Number(v))
        ? Math.max(0, Number(v))
        : 0

const obj = v =>
    v && typeof v === 'object' && !Array.isArray(v)

const azar = a =>
    a[randomInt(a.length)]

const coincide = (a, b) =>
    a.some(v => b.includes(v))

const grupoValido = m =>
    m &&
    m.isGroup &&
    String(m.chat || '').endsWith('@g.us')

const tag = id =>
    '@' + id.split('@')[0]

const segundos = t =>
    Math.ceil(Math.max(0, t.expira - Date.now()) / 1000)

const admin = (m, e) => Boolean(
    e.isAdmin ||
    e.isOwner ||
    e.isROwner ||
    m.fromMe
)

const idMensaje = m =>
    m && ((m.key && m.key.id) || m.id) || ''

function categoria(v) {

    const c = norm(v)

    if (
        ['', 'picante', 'hot', 'fuego', 'inferno']
            .includes(c)
    ) return ''

    return Object.prototype.hasOwnProperty.call(ALIAS, c)
        ? ALIAS[c]
        : c
}

// ============================================================
// 👤 MENCIONES REALES PN / LID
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
        p.phoneNumber,
        p.pn,
        p.participant,
        p.participantAlt
    ].map(jid))
}

function ampliar(ids, e) {

    const set = new Set(
        ids.map(jid).filter(Boolean)
    )

    let n

    do {

        n = set.size

        for (const p of miembros(e)) {

            const a = idsMiembro(p)

            if (a.some(v => set.has(v))) {

                for (const v of a) {
                    set.add(v)
                }
            }
        }

    } while (n !== set.size)

    return [...set]
}

function contexto(e, m) {

    const k = m.key || {}
    const meta = e.groupMetadata || {}

    const modo = String(
        meta.addressingMode ||
        k.addressingMode ||
        ''
    ).toLowerCase()

    return {
        ...e,
        modo: modo === 'lid' || modo === 'pn'
            ? modo
            : jid(k.participant || m.sender).endsWith('@lid')
                ? 'lid'
                : 'pn'
    }
}

async function resolver(ids, e, conn) {

    ids = ampliar(ids, e)

    if (
        !ids.length ||
        (
            ids.some(x => x.endsWith('@lid')) &&
            ids.some(x => x.endsWith('@s.whatsapp.net'))
        )
    ) return ids

    const map =
        conn &&
        conn.signalRepository &&
        conn.signalRepository.lidMapping

    const fn = ids[0].endsWith('@lid')
        ? 'getPNForLID'
        : 'getLIDForPN'

    if (
        !map ||
        typeof map[fn] !== 'function'
    ) return ids

    let timer

    try {

        const alt = await Promise.race([
            Promise.resolve()
                .then(() => map[fn](ids[0])),

            new Promise(r => {
                timer = setTimeout(() => r(null), 1000)
            })
        ])

        return ampliar(
            [...ids, jid(alt)],
            e
        )

    } catch {

        return ids

    } finally {

        clearTimeout(timer)
    }
}

function idsDe(m) {

    const k = m.key || {}

    return [
        k.participant,
        m.sender,
        k.participantAlt,
        m.senderPn,
        m.senderLid
    ].map(jid).filter(Boolean)
}

function mencion(ids, e, fallback) {

    const a = ampliar(ids, e)

    const p = miembros(e).find(v =>
        coincide(idsMiembro(v), a)
    )

    const candidatos = unicos([
        jid(fallback),
        p && jid(p.id),
        ...a
    ]).filter(v => a.includes(v))

    const suf = e.modo === 'lid'
        ? '@lid'
        : '@s.whatsapp.net'

    return candidatos.find(v => v.endsWith(suf)) ||
        candidatos[0] ||
        ''
}

// ============================================================
// 🎮 CONTROL DE MINI-JUEGOS
// ============================================================

function activo(chat) {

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

function enviar(conn, chat, text, mentions = [], m) {

    if (!activo(chat)) {
        return Promise.resolve(null)
    }

    const data = {
        text,
        mentions: unicos(mentions.map(jid))
    }

    return m
        ? conn.sendMessage(chat, data, { quoted: m })
        : conn.sendMessage(chat, data)
}

// ============================================================
// 💾 ESTADÍSTICAS PERSISTENTES
// ============================================================

function registro(chat) {

    const db = global.db.data

    if (!obj(db.truthDareWorld)) {
        db.truthDareWorld = {}
    }

    if (!obj(db.truthDareWorld[chat])) {

        db.truthDareWorld[chat] = {
            partidas: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    const r = db.truthDareWorld[chat]

    if (!obj(r.usuarios)) {
        r.usuarios = {}
    }

    return r
}

function stats(r, ids, crear = false) {

    const keys = Object.keys(r.usuarios)
        .filter(k => ids.includes(jid(k)))

    const k =
        keys.find(x => jid(x).endsWith('@s.whatsapp.net')) ||
        keys[0] ||
        ids.find(x => x.endsWith('@s.whatsapp.net')) ||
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

    if (!obj(r.usuarios[k])) {

        if (!crear) return base

        r.usuarios[k] = base
    }

    return r.usuarios[k]
}

function rango(p) {

    if (p >= 1000) return '👑 Leyenda'
    if (p >= 500) return '💎 Maestro'
    if (p >= 200) return '🔥 Valiente'
    if (p >= 75) return '⭐ Atrevido'

    return '🌱 Principiante'
}

function fin(t, campo) {

    const r = registro(t.chat)
    const u = stats(r, t.ids, true)

    u[campo] = num(u[campo]) + 1

    r[campo] = num(r[campo]) + 1

    if (t.fase === 'desafio') {
        u.racha = 0
    }
}

// ============================================================
// 👥 ESTADO DE PARTIDAS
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
        }

        if (grupos.size >= CONFIG.maxGrupos) {
            return null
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
        !activo(t.chat) ||
        t.fase === 'enviando'
    ) return

    try {

        fin(t, 'expiradas')

    } catch (e) {

        console.error('[VOR]', e.message)
    }

    const motivo = t.fase === 'elegir'

        ? 'No elegiste verdad o reto a tiempo.'

        : `No respondiste tu ${t.tipo} a tiempo.`

    return enviar(
        t.conn,
        t.chat,
        `╭━━〔 ⌛ *¡TIEMPO AGOTADO!* 〕━━╮
┃
┃ 👤 ${tag(t.id)}
┃
┃ ${motivo}
┃
┃ ⭐ Sin pérdida de puntos.
┃ 🎲 Turno libre.
┃
╰━━━━━━━━━━━━━━━━━━╯

💡 Volvé a jugar con *${t.p}verdad* o *${t.p}reto*.

> 🔥 INFERNO EDITION V6.0`,
        [t.id]
    ).catch(() => {})
}

function vigente(s, t) {

    if (!t || s.turno !== t) return false

    if (!activo(t.chat)) {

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
// ⏰ TEMPORIZADORES INTELIGENTES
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

    const restante = fase === 'elegir'

        ? CONFIG.avisoElegir

        : CONFIG.avisoDesafio

    if (
        fase === 'enviando' ||
        ms <= restante ||
        restante <= 0
    ) return

    t.avisoTimer = setTimeout(async () => {

        if (
            t.timer !== timer ||
            !vigente(s, t)
        ) return

        try {

            const msg = await enviar(
                t.conn,
                t.chat,
                `⏳ *¡ÚLTIMOS SEGUNDOS!*

${tag(t.id)}, te quedan *${segundos(t)} segundos* ${fase === 'elegir' ? 'para elegir' : 'para responder tu ' + t.tipo}.

💬 Citá ${fase === 'elegir' ? 'el turno' : 'el desafío'} o este aviso.

⏭️ ${t.p}vor pasar`,
                [t.id]
            )

            if (
                t.timer === timer &&
                vigente(s, t) &&
                idMensaje(msg)
            ) {

                t.citas.add(idMensaje(msg))
            }

        } catch {}

    }, ms - restante)

    t.avisoTimer.unref()
}

// ============================================================
// 🎲 NUEVO TURNO
// ============================================================

function nuevo(s, chat, ids, id, conn, p) {

    const t = {
        chat,
        ids: [...ids],
        id,
        conn,
        p,
        fase: 'enviando',
        citas: new Set(),
        ultimoAviso: 0,
        expira: Date.now() + CONFIG.envio
    }

    s.turno = t

    t.vigilancia = setInterval(() => {

        if (!activo(chat)) {

            cerrar(s, t)
        }

    }, 500)

    t.vigilancia.unref()

    return t
}

// ============================================================
// 🧠 DESAFÍOS SIN REPETICIONES
// ============================================================

function pregunta(s, tipo, cat) {

    const pool = (cat ? [cat] : CATS)
        .flatMap(c =>
            BANCO[tipo][c].map(texto => ({
                texto,
                cat: c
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

        if (!libres.length) libres = pool
    }

    const q = azar(libres)

    h.usadas.add(q.texto)

    h.ultima = q.texto

    s.historial.set(tipo, h)

    return q
}

// ============================================================
// 📤 ENVIAR DESAFÍO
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

        const msg = await enviar(
            t.conn,
            t.chat,
            texto,
            [t.id],
            m
        )

        if (!vigente(s, t) || !msg) {

            cerrar(s, t)

            return false
        }

        const id = idMensaje(msg)

        if (!id) {

            throw Error('Mensaje sin ID')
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
// 🌶️ VERDAD O RETO INFERNO
// ============================================================

function lanzar(s, t, m, tipo, cat) {

    t.tipo = tipo === 'sorpresa'

        ? azar(['verdad', 'reto'])

        : tipo

    t.q = pregunta(
        s,
        t.tipo,
        cat
    )

    const v = t.tipo === 'verdad'

    return enviarTurno(
        s,
        t,
        m,
        `╭━━〔 ${v ? '🌶️ *VERDAD PICANTE*' : '🔥 *RETO PICANTE*'} 〕━━╮
┃
┃ 👤 ${tag(t.id)}
┃ 🌶️ ${t.q.cat.toUpperCase()}
┃ ⭐ +${v ? 10 : 15} puntos
┃
╰━━━━━━━━━━━━━━━━━━╯

${t.q.texto}

⏳ Tenés ${CONFIG.desafio / 1000} segundos.

💬 *Citá ESTE mensaje con cualquier respuesta.*

✅ Texto, emojis o multimedia.

⏭️ ${t.p}vor pasar — Sin penalización.

> 🔥 WHATSAPP-BOT • INFERNO V6.0`,
        'desafio',
        CONFIG.desafio
    )
}

// ============================================================
// 🏆 COMPLETAR DESAFÍO AUTOMÁTICAMENTE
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
        !vigente(s, t) ||
        t.fase !== 'desafio' ||
        !coincide(ampliar(t.ids, e), ids)
    ) return

    // Cerrar antes de sumar puntos.
    // Evita recompensas duplicadas.

    if (
        !cerrar(s, t) ||
        !activo(t.chat)
    ) return

    const r = registro(t.chat)

    const u = stats(
        r,
        unicos([...t.ids, ...ids]),
        true
    )

    const v = t.tipo === 'verdad'

    const pts = v ? 10 : 15

    const antes = rango(num(u.puntos))

    const campo = v ? 'verdades' : 'retos'

    const modo = automatico
        ? 'automaticas'
        : 'manuales'

    u.puntos = num(u.puntos) + pts

    u.victorias = num(u.victorias) + 1

    u[campo] = num(u[campo]) + 1

    u[modo] = num(u[modo]) + 1

    u.racha = num(u.racha) + 1

    u.mejorRacha = Math.max(
        num(u.mejorRacha),
        u.racha
    )

    r.acertadas = num(r.acertadas) + 1

    const tiempo = (
        Math.max(0, Date.now() - t.inicio) / 1000
    ).toFixed(1)

    return enviar(
        t.conn,
        t.chat,
        `╭━━〔 ${v ? '💬 *¡VERDAD RESPONDIDA!*' : '🔥 *¡RETO COMPLETADO!*'} 〕━━╮
┃
┃ 👤 ${tag(id)}
┃
┃ ⭐ +${pts} puntos
┃ 💎 Total: ${u.puntos} pts
┃ ⚡ Tiempo: ${tiempo}s
┃ 🔥 Racha: ${u.racha}
┃ 🏅 ${rango(u.puntos)}
┃
╰━━━━━━━━━━━━━━━━━━╯

${automatico ? '✅ Respuesta aceptada automáticamente.' : '✅ Confirmación manual aceptada.'}${antes !== rango(u.puntos) ? '\n🎉 ¡Subiste de rango!' : ''}

🎲 Turno libre.

> 🔥 INFERNO V6.0`,
        [id],
        m
    )
}

// ============================================================
// 👥 ACTUALIZAR JUGADORES Y RONDAS
// ============================================================

function actualizarJugadores(s, e) {

    const ps = miembros(e)
    const nuevos = []

    for (const j of s.jugadores) {

        const ids = ampliar(j.ids, e)

        if (
            ps.length &&
            !ps.some(p =>
                coincide(idsMiembro(p), ids)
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

const pendientes = (s, e) =>
    s.jugadores.filter(j =>
        !s.ronda.some(a =>
            coincide(ampliar(a, e), j.ids)
        )
    )

// ============================================================
// 📋 MENÚ INFERNO V6.0
// ============================================================

function menu(p) {

    return `╭━━〔 🔥 *VERDAD O RETO V6.0* 〕━━╮
┃
┃ 🌶️ ${TOTAL} desafíos
┃ 📚 ${CATS.length} categorías
┃
┃ 💬 ${p}verdad [categoría]
┃ 🔥 ${p}reto [categoría]
┃ 🎰 ${p}vor sorpresa [categoría]
┃
┣━━〔 👥 *MODO GRUPAL* 〕━━
┃
┃ ${p}vor entrar / salir
┃ ${p}vor jugadores / ronda
┃ ${p}vor jugar — Sortear turno
┃
┣━━〔 ⚙️ *CONTROLES* 〕━━
┃
┃ ${p}vor hecho — Manual
┃ ${p}vor pasar — Saltar
┃ ${p}vor estado
┃ ${p}vor ranking
┃ ${p}vor perfil
┃ ${p}vor categorias
┃ ${p}vor cancelar — Admin/owner
┃
╰━━━━━━━━━━━━━━━━━━╯

📚 *CATEGORÍAS*

${CATS.map(c => '🌶️ ' + c).join('\n')}

💡 ${p}verdad besos
💡 ${p}reto secretos

⭐ *RECOMPENSAS*

💬 Verdad: +10 puntos.
🔥 Reto: +15 puntos.

⏳ 60s para elegir y 120s para responder.

🔔 Avisos con 15s y 30s restantes.

🤖 *RESPUESTAS AUTOMÁTICAS*

Citá el turno con verdad, reto o sorpresa.

Citá el desafío o su aviso con cualquier respuesta.

🤝 Participación voluntaria. Podés responder sin nombres, inventar o pasar. No se exige material íntimo.

Pasar o vencer no resta puntos; reinicia la racha si había desafío.

> 🐾 WHATSAPP-BOT
> 🔥 INFERNO EDITION`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, e = {}) => {

    if (
        !grupoValido(m) ||
        !e.conn
    ) return

    e = contexto(e, m)

    const conn = e.conn
    const chat = m.chat
    const p = e.usedPrefix || '.'
    const cmd = norm(e.command)

    const a = norm(

        typeof e.text === 'string'

            ? e.text

            : Array.isArray(e.args)

                ? e.args.join(' ')

                : ''

    ).split(/\s+/).filter(Boolean)

    const accion =

        ['menuvor', 'menuverdadoreto'].includes(cmd)

            ? 'menu'

            : ['verdad', 'reto'].includes(cmd)

                ? cmd

                : a.shift() || 'menu'

    let s = grupos.get(chat)

    const inicial = s && s.turno

    const faseInicial = inicial && inicial.fase

    const reply = (text, mentions = []) =>
        enviar(conn, chat, text, mentions, m)

    if (
        !activo(chat) &&
        accion !== 'salir'
    ) {

        if (s) cerrar(s, s.turno)

        return aviso(m, conn, p)
    }

    try {

        const ids = await resolver(
            idsDe(m),
            e,
            conn
        )

        const id = mencion(
            ids,
            e,
            (m.key || {}).participant || m.sender
        )

        if (!id) return

        s = grupos.get(chat)

        // ====================================================
        // 👋 ABANDONAR JUEGO
        // ====================================================

        if (accion === 'salir' && s) {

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

        if (!activo(chat)) {

            if (s) cerrar(s, s.turno)

            return aviso(m, conn, p)
        }

        s = grupo(chat)

        if (!s) {

            return reply(
                '⚠️ Juego ocupado. Probá más tarde.'
            )
        }

        let t = s.turno

        if (t && !vigente(s, t)) {

            t = null
        }

        // Actualizar las menciones del turno.

        if (t) {

            t.ids = ampliar(t.ids, e)

            t.id = mencion(t.ids, e, t.id) || t.id
        }

        // ====================================================
        // 🛡️ ANTISPAM DE TURNO OCUPADO
        // ====================================================

        const ocupado = () => {

            if (
                !t ||
                Date.now() - t.ultimoAviso < CONFIG.ocupado
            ) return

            t.ultimoAviso = Date.now()

            return reply(
                `⚠️ Turno de ${tag(t.id)}.

⏳ ${segundos(t)} segundos.`,
                [t.id]
            )
        }

        // ====================================================
        // 📋 MENÚ Y CATEGORÍAS
        // ====================================================

        if (
            ['menu', 'ayuda', 'help'].includes(accion)
        ) {

            return await reply(menu(p))
        }

        if (accion === 'categorias') {

            return await reply(

                '📚 *CATEGORÍAS*\n\n' +

                CATS.map(c =>

                    `• ${c}: ${BANCO.verdad[c].length} verdades y ${BANCO.reto[c].length} retos`

                ).join('\n')
            )
        }

        // ====================================================
        // 👥 INSCRIPCIÓN
        // ====================================================

        if (accion === 'entrar') {

            const j = s.jugadores.find(j =>

                coincide(
                    ampliar(j.ids, e),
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
                s.jugadores.length >= CONFIG.maxJugadores
            ) {

                return await reply(
                    '⚠️ Lista llena.'
                )
            }

            s.jugadores.push({
                ids,
                id
            })

            return await reply(
                `✅ ${tag(id)} se anotó.

🎲 ${p}vor jugar`,
                [id]
            )
        }

        if (accion === 'salir') {

            return await reply(
                `👋 ${tag(id)}, ya no participás en el sorteo.`,
                [id]
            )
        }

        // ====================================================
        // 🔄 RONDAS
        // ====================================================

        if (
            ['jugadores', 'ronda'].includes(accion)
        ) {

            actualizarJugadores(s, e)

            const falta = pendientes(s, e)

            return await reply(
                `👥 *RONDA ${s.numeroRonda}*

${s.jugadores.map((j, i) =>

    `${i + 1}. ${tag(j.id)} ${falta.includes(j) ? '⏳' : '✅'}`

).join('\n') || 'Sin jugadores.'}

Pendientes: ${falta.length}/${s.jugadores.length}

${p}vor entrar`,
                s.jugadores.map(j => j.id)
            )
        }

        // ====================================================
        // 🏆 RANKING INFERNO
        // ====================================================

        if (
            ['ranking', 'top', 'tabla'].includes(accion)
        ) {

            const rows = Object.entries(
                registro(chat).usuarios
            )

                .filter(([k, u]) =>

                    jid(k) &&
                    obj(u) &&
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

                const ids = ampliar(
                    [jid(k)],
                    e
                )

                if (ids.some(x => vistos.has(x))) {

                    continue
                }

                for (const x of ids) {

                    vistos.add(x)
                }

                top.push([
                    mencion(ids, e, k),
                    u
                ])

                if (top.length === 10) break
            }

            return await reply(

                '🏆 *RANKING INFERNO*\n\n' +

                (
                    top.map(([k, u], i) =>

                        `${['🥇', '🥈', '🥉'][i] || i + 1 + '.'} ${tag(k)} — ${num(u.puntos)} pts`

                    ).join('\n') ||

                    'Todavía no hay puntos.'
                ),

                top.map(x => x[0])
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

            return await reply(
                `╭━━〔 👤 *PERFIL VOR V6.0* 〕━━╮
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

            return await reply(

                t

                    ? `🎭 *TURNO ACTIVO*

👤 ${tag(t.id)}
📋 ${t.fase === 'desafio' ? t.tipo : t.fase}
⏳ ${segundos(t)} segundos.`

                    : '🎭 No hay turno activo.',

                t ? [t.id] : []
            )
        }

        // ====================================================
        // 🛑 CANCELACIÓN ADMIN / OWNER
        // ====================================================

        if (accion === 'cancelar') {

            if (!admin(m, e)) {

                return await reply(
                    '🚫 Solo admins y owners pueden cancelar.'
                )
            }

            if (
                t &&
                (
                    t !== inicial ||
                    t.fase !== faseInicial
                )
            ) return

            return await reply(

                cerrar(s, t)

                    ? `🛑 Turno de ${tag(t.id)} cancelado.`

                    : '🎭 No hay turno activo.',

                t ? [t.id] : []
            )
        }

        // ====================================================
        // ✅ CONFIRMAR O PASAR
        // ====================================================

        if (
            ['hecho', 'pasar'].includes(accion)
        ) {

            if (
                t &&
                (
                    t !== inicial ||
                    t.fase !== faseInicial
                )
            ) return

            if (!t) {

                return await reply(
                    '🎭 No hay turno activo.'
                )
            }

            if (
                !coincide(
                    ampliar(t.ids, e),
                    ids
                )
            ) {

                return await ocupado()
            }

            if (accion === 'pasar') {

                if (
                    !vigente(s, t) ||
                    !cerrar(s, t)
                ) return

                t.ids = unicos([
                    ...t.ids,
                    ...ids
                ])

                fin(t, 'pasadas')

                return await reply(
                    `⏭️ ${tag(id)} pasó sin perder puntos.`,
                    [id]
                )
            }

            if (t.fase !== 'desafio') {

                return await reply(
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
        // 🎲 SORTEO POR RONDAS
        // ====================================================

        if (
            ['jugar', 'azar', 'siguiente'].includes(accion)
        ) {

            if (t) {

                return await ocupado()
            }

            actualizarJugadores(s, e)

            if (
                !s.jugadores.some(j =>
                    coincide(j.ids, ids)
                )
            ) {

                return await reply(
                    `💡 Anotate con ${p}vor entrar.`
                )
            }

            if (s.jugadores.length < 2) {

                return await reply(
                    '👥 Se necesitan al menos dos voluntarios.'
                )
            }

            // Admins y owners sin cooldown.

            if (
                !admin(m, e) &&
                Date.now() - s.ultimo < CONFIG.cooldown
            ) return

            let pool = pendientes(s, e)

            if (!pool.length) {

                s.ronda = []

                s.numeroRonda++

                pool = s.jugadores
            }

            const otros = pool.filter(j =>

                !coincide(
                    j.ids,
                    ampliar(s.anterior, e)
                )
            )

            const j = azar(

                otros.length
                    ? otros
                    : pool
            )

            s.ultimo = Date.now()

            t = nuevo(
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
                `╭━━〔 🔥 *¡TU TURNO!* 〕━━╮
┃
┃ 👑 ${tag(j.id)}
┃ 🔄 Ronda ${s.numeroRonda}
┃
┃ 💬 ${p}verdad
┃ 🔥 ${p}reto
┃ 🎰 ${p}vor sorpresa
┃
┃ ⏭️ ${p}vor pasar
┃
╰━━━━━━━━━━━━━━━━━━╯

⏳ Tenés ${CONFIG.espera / 1000} segundos.

💡 Citá y escribí verdad, reto o sorpresa.`,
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

            const cat = categoria(a[0])

            if (
                a.length > 1 ||
                (cat && !CATS.includes(cat))
            ) {

                return await reply(menu(p))
            }

            if (t) {

                if (
                    t !== inicial ||
                    t.fase !== faseInicial ||
                    t.fase !== 'elegir' ||
                    !coincide(
                        ampliar(t.ids, e),
                        ids
                    )
                ) {

                    return await ocupado()
                }

                t.ids = unicos([
                    ...t.ids,
                    ...ids
                ])

                t.id = id

            } else {

                // No iniciar un desafío nuevo
                // desde una orden de un turno anterior.

                if (inicial) return

                if (
                    !admin(m, e) &&
                    Date.now() - s.ultimo < CONFIG.cooldown
                ) return

                s.ultimo = Date.now()

                t = nuevo(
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
                cat
            )
        }

        return await reply(menu(p))

    } catch (err) {

        console.error(
            '[VOR]',
            err.message
        )

        try {

            await reply(
                '❌ No se pudo ejecutar el juego.'
            )

        } catch {}
    }
}

// ============================================================
// 💬 DETECTAR MENSAJE CITADO
// ============================================================

function contenido(m) {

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

        ctx.stanzaId ||

        (q.key && q.key.id) ||

        q.id ||

        q.stanzaId ||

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

function valida(m, d, t, e) {

    if (
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) return false

    if (
        /^(reactionMessage|encReactionMessage|protocolMessage|pollUpdateMessage|senderKeyDistributionMessage|messageContextInfo|editedMessage|keepInChatMessage)$/
            .test(d.tipo)
    ) return false

    const reservados = [
        ...COMMANDS,
        'juegos',
        'menuj',
        'mj'
    ]

    // Reservar los comandos del juego para
    // no confundirlos con respuestas normales.

    if (
        d.texto &&

        unicos([t.p, e.usedPrefix])

            .filter(x => typeof x === 'string')

            .some(p =>

                d.texto.startsWith(p) &&

                reservados.includes(

                    norm(
                        d.texto.slice(p.length)
                    ).split(/\s+/)[0]
                )
            )
    ) return false

    // No evaluar el contenido de la respuesta.
    // Aceptar texto o cualquier multimedia compatible.

    return Boolean(d.texto) ||

        /^(imageMessage|videoMessage|audioMessage|stickerMessage|documentMessage|ptvMessage|contactMessage|contactsArrayMessage|locationMessage|liveLocationMessage|pollCreationMessage(?:V[2345])?)$/
            .test(d.tipo)
}

// ============================================================
// 🤖 RESPUESTAS AUTOMÁTICAS INFERNO V6.0
// ============================================================

handler.before = async (m, e = {}) => {

    if (!grupoValido(m)) return

    const s = grupos.get(m.chat)

    const t = s && s.turno

    if (
        !t ||
        !vigente(s, t) ||
        !['elegir', 'desafio'].includes(t.fase)
    ) return

    e = contexto(e, m)

    const d = contenido(m)

    const fase = t.fase

    // Aceptar únicamente el mensaje del desafío
    // o su correspondiente recordatorio.

    if (
        !t.citas.has(d.citado) ||
        !valida(m, d, t, e)
    ) return

    try {

        const ids = await resolver(
            idsDe(m),
            e,
            e.conn || t.conn
        )

        // Revalidar el turno después de resolver
        // la identidad del participante.

        if (
            !vigente(s, t) ||
            t.fase !== fase ||
            !t.citas.has(d.citado) ||
            !coincide(
                ampliar(t.ids, e),
                ids
            )
        ) return

        const id = mencion(
            ids,
            e,
            (m.key || {}).participant || m.sender
        )

        if (!id) return

        // ====================================================
        // 🎭 ELEGIR CITANDO SIN PREFIJO
        // ====================================================

        if (fase === 'elegir') {

            const [
                tipo,
                catOriginal,
                ...resto
            ] = norm(d.texto).split(/\s+/)

            const cat = categoria(catOriginal)

            if (
                !['verdad', 'reto', 'sorpresa'].includes(tipo) ||

                resto.length ||

                (cat && !CATS.includes(cat))
            ) return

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
                cat
            )

            return
        }

        // ====================================================
        // 🏆 COMPLETAR VERDAD O RETO
        // ====================================================
        //
        // Acepta cualquier respuesta citada.
        // No importa lo que responda el participante.
        // No requiere escribir .vor hecho.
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

    } catch (err) {

        console.error(
            '[VOR] Respuesta automática:',
            err.message
        )
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command =
    /^(vor|verdadoreto|verdad|reto|menuvor|menuverdadoreto)$/i

handler.help = COMMANDS

handler.tags = ['juegos']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
