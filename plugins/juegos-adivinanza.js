
/**
 * ============================================================
 * WHATSAPP-BOT — RIDDLE WORLD ULTRA V3
 * 📂 plugins/juegos-adivinanza.js
 * Mystery Edition
 * ============================================================
 *
 * 60 adivinanzas.
 * 5 categorías.
 * 3 dificultades.
 * Ranking independiente por grupo.
 * Estadísticas persistentes.
 * Rachas, rangos, puntos y pistas.
 * Menciones compatibles con PN y LID.
 * Protección antispam.
 * Exclusivamente grupos.
 * Sin dependencias externas.
 *
 * ============================================================
 */

const CONFIG = {
    maxRanking: 10,
    maxRecientes: 20,
    cooldownError: 3500,
    cooldownReaccion: 1000,
    esperaPista: 10000,

    niveles: {
        facil: {
            nombre: 'Fácil',
            emoji: '🟢',
            tiempo: 40,
            puntos: 10
        },

        normal: {
            nombre: 'Normal',
            emoji: '🟡',
            tiempo: 35,
            puntos: 20
        },

        dificil: {
            nombre: 'Difícil',
            emoji: '🔴',
            tiempo: 30,
            puntos: 30
        }
    }
}

const CATEGORIAS = {
    objetos: '🔑 Objetos',
    animales: '🐾 Animales',
    naturaleza: '🌿 Naturaleza',
    logica: '🧠 Lógica',
    palabras: '🔤 Palabras'
}

// ============================================================
// 📚 BASE DE DATOS
// Formato: pregunta, respuesta y respuestas alternativas.
// ============================================================

const ADIVINANZAS = []

function agregar(categoria, nivel, lista) {

    for (const [pregunta, respuesta, ...alias] of lista) {

        ADIVINANZAS.push({
            id: ADIVINANZAS.length + 1,
            categoria,
            nivel,
            pregunta,
            respuesta,
            alias
        })
    }
}

// ============================================================
// 🔑 OBJETOS — 12 ADIVINANZAS
// ============================================================

agregar('objetos', 'facil', [

    [
        'Tengo hojas, pero no soy un árbol. Tengo páginas y puedo contar historias. ¿Qué soy?',
        'Libro',
        'Libros'
    ],

    [
        'Tengo teclas blancas y negras, pero no soy una computadora. ¿Qué soy?',
        'Piano'
    ],

    [
        'Tengo dientes, pero no puedo morder. Sirvo para arreglar tu pelo. ¿Qué soy?',
        'Peine',
        'Peinilla'
    ],

    [
        'Tengo un ojo, pero no puedo ver. Sirvo para coser. ¿Qué soy?',
        'Aguja',
        'Aguja de coser'
    ]
])

agregar('objetos', 'normal', [

    [
        'Tengo agujas, pero no sé coser. Tengo números, pero no sé contar. ¿Qué soy?',
        'Reloj'
    ],

    [
        'Cuanto más seco, más mojado quedo. ¿Qué soy?',
        'Toalla',
        'Toallon'
    ],

    [
        'Tengo cuello, pero no cabeza. Tengo cuerpo, pero no piernas. Puedo contener agua. ¿Qué soy?',
        'Botella'
    ],

    [
        'Tengo cuatro patas y respaldo, pero no puedo caminar. ¿Qué soy?',
        'Silla'
    ]
])

agregar('objetos', 'dificil', [

    [
        'Me enciendo para iluminar y, mientras trabajo, mi cuerpo desaparece. ¿Qué soy?',
        'Vela',
        'Candela'
    ],

    [
        'Puedo viajar por todo el mundo sin moverme de la esquina de un sobre. ¿Qué soy?',
        'Sello',
        'Estampilla',
        'Sello postal',
        'Timbre postal'
    ],

    [
        'Tengo ciudades sin casas, montañas sin árboles y mares sin agua. ¿Qué soy?',
        'Mapa',
        'Mapamundi'
    ],

    [
        'Cuanto más escribo, más pequeño me vuelvo. ¿Qué soy?',
        'Lápiz',
        'Lapicero de grafito'
    ]
])

// ============================================================
// 🐾 ANIMALES — 12 ADIVINANZAS
// ============================================================

agregar('animales', 'facil', [

    [
        'Tengo una gran melena y me conocen como el rey de la selva. ¿Quién soy?',
        'León'
    ],

    [
        'Llevo mi casa sobre la espalda y camino muy despacio. Tengo antenas. ¿Quién soy?',
        'Caracol'
    ],

    [
        'Tengo orejas largas, salto mucho y me gustan las zanahorias. ¿Quién soy?',
        'Conejo'
    ],

    [
        'Tengo una trompa larga y unas orejas enormes. ¿Quién soy?',
        'Elefante'
    ]
])

agregar('animales', 'normal', [

    [
        'Tengo ocho patas y fabrico trampas con hilos. ¿Quién soy?',
        'Araña'
    ],

    [
        'Soy un mamífero que puede volar y suelo dormir cabeza abajo. ¿Quién soy?',
        'Murciélago'
    ],

    [
        'Cambio de color, tengo una lengua muy larga y puedo mover mis ojos de forma independiente. ¿Quién soy?',
        'Camaleón'
    ],

    [
        'Soy un ave que no vuela, tengo plumas blancas y negras y soy excelente nadando. ¿Quién soy?',
        'Pingüino'
    ]
])

agregar('animales', 'dificil', [

    [
        'Tengo ocho brazos, tres corazones y puedo expulsar tinta para escapar. ¿Quién soy?',
        'Pulpo'
    ],

    [
        'Soy un mamífero con pico parecido al de un pato y pongo huevos. ¿Quién soy?',
        'Ornitorrinco'
    ],

    [
        'Tengo armadura natural, no tengo dientes y me enrollo para protegerme. Mis escamas son muy particulares. ¿Quién soy?',
        'Pangolín'
    ],

    [
        'Soy un pez en el que el macho lleva los huevos en una bolsa hasta que nacen las crías. ¿Quién soy?',
        'Caballito de mar',
        'Hipocampo'
    ]
])

// ============================================================
// 🌿 NATURALEZA — 12 ADIVINANZAS
// ============================================================

agregar('naturaleza', 'facil', [

    [
        'Salgo de día, doy luz y calor, y soy una estrella. ¿Qué soy?',
        'Sol'
    ],

    [
        'Tengo siete colores y aparezco cuando la luz del sol atraviesa gotas de agua. ¿Qué soy?',
        'Arcoíris',
        'Arco iris'
    ],

    [
        'Soy agua congelada y desaparezco con el calor. ¿Qué soy?',
        'Hielo'
    ],

    [
        'Caigo de las nubes y mojo todo lo que encuentro. ¿Qué soy?',
        'Lluvia'
    ]
])

agregar('naturaleza', 'normal', [

    [
        'Tengo un cauce y una desembocadura. Corro constantemente, pero no tengo piernas. ¿Qué soy?',
        'Río'
    ],

    [
        'No podés verme, pero puedo mover árboles y hacer volar papeles. ¿Qué soy?',
        'Viento',
        'Aire'
    ],

    [
        'Te sigo cuando hay luz, pero desaparezco en la oscuridad absoluta. ¿Qué soy?',
        'Sombra'
    ],

    [
        'Estoy en el cielo, cambio de forma aparente y giro alrededor de la Tierra. ¿Qué soy?',
        'Luna'
    ]
])

agregar('naturaleza', 'dificil', [

    [
        'Puedo dormir durante siglos y despertar expulsando fuego, cenizas y rocas. ¿Qué soy?',
        'Volcán'
    ],

    [
        'Soy blanca, aparezco cerca del suelo y dificulto la visión sin ser una pared. ¿Qué soy?',
        'Niebla',
        'Neblina',
        'Bruma'
    ],

    [
        'Nazco de una tormenta, ilumino el cielo y puedo preceder a un gran estruendo. ¿Qué soy?',
        'Relámpago',
        'Rayo'
    ],

    [
        'Repito tus palabras entre montañas sin tener boca ni oídos. ¿Qué soy?',
        'Eco'
    ]
])

// ============================================================
// 🧠 LÓGICA — 12 ADIVINANZAS
// ============================================================

agregar('logica', 'facil', [

    [
        '¿Qué aumenta con cada cumpleaños y nunca disminuye?',
        'Edad',
        'La edad'
    ],

    [
        '¿Qué pesa más: un kilo de hierro o un kilo de algodón?',
        'Pesan lo mismo',
        'Igual',
        'Lo mismo',
        'Los dos pesan igual',
        'Un kilo',
        'Ambos pesan lo mismo'
    ],

    [
        '¿Cuántos meses del año tienen al menos 28 días?',
        '12',
        'Doce',
        'Todos',
        'Todos los meses'
    ],

    [
        'Si tenés tres manzanas y te comés una, ¿cuántas manzanas enteras te quedan?',
        '2',
        'Dos'
    ]
])

agregar('logica', 'normal', [

    [
        '¿Qué cosa, cuanto más hay, menos podés ver?',
        'Oscuridad'
    ],

    [
        '¿Qué podés romper simplemente hablando?',
        'Silencio'
    ],

    [
        '¿Qué se hace más grande cuanto más tierra le quitás?',
        'Agujero',
        'Hoyo',
        'Pozo',
        'Hueco'
    ],

    [
        'Si adelantás a quien está en segundo lugar en una carrera, ¿en qué posición quedás?',
        'Segundo',
        'Segunda',
        '2',
        'Segundo lugar',
        'Segunda posicion'
    ]
])

agregar('logica', 'dificil', [

    [
        'Dos padres y dos hijos comen tres manzanas. Cada persona come una. ¿Cuántas personas había?',
        '3',
        'Tres',
        'Tres personas',
        'Abuelo padre e hijo'
    ],

    [
        'Un gallo está sobre un techo inclinado. Si pone un huevo, ¿hacia qué lado cae?',
        'Los gallos no ponen huevos',
        'Ninguno',
        'No pone huevos',
        'El gallo no pone huevos',
        'Los gallos no ponen'
    ],

    [
        'Un tren eléctrico viaja hacia el norte. ¿Hacia dónde va el humo de su locomotora eléctrica?',
        'No tiene humo',
        'No hay humo',
        'Ninguno',
        'No produce humo',
        'No sale humo',
        'Es electrico'
    ],

    [
        'Un médico te da tres pastillas y te pide tomar una ahora y otra cada media hora. ¿Cuánto tardás en tomarlas todas?',
        'Una hora',
        '1 hora',
        '60 minutos',
        '60',
        'Una hora exacta'
    ]
])

// ============================================================
// 🔤 PALABRAS — 12 ADIVINANZAS
// ============================================================

agregar('palabras', 'facil', [

    [
        'Oro parece, plata no es. ¿Qué fruta es?',
        'Plátano',
        'Banana',
        'Banano'
    ],

    [
        'Blanca por dentro, verde por fuera. Si querés que te lo diga, espera. ¿Qué fruta es?',
        'Pera'
    ],

    [
        '¿Qué letra aparece al principio de la palabra Uruguay?',
        'U',
        'Letra U'
    ],

    [
        '¿Qué letra aparece dos veces en mamá y una vez en papá, si ignoramos las tildes?',
        'A',
        'Letra A'
    ]
])

// Corregir la última pregunta:
// En "mamá" y "papá" aparecen dos letras A.
// Se utiliza una formulación inequívoca.

ADIVINANZAS[ADIVINANZAS.length - 1].pregunta =
    '¿Qué vocal aparece dos veces en la palabra casa?'

agregar('palabras', 'normal', [

    [
        '¿Qué letra está en el centro de la palabra mar?',
        'A',
        'Letra A'
    ],

    [
        '¿Qué palabra se lee igual de izquierda a derecha que de derecha a izquierda y significa admitir algo?',
        'Reconocer'
    ],

    [
        '¿Qué letra aparece una vez en minuto, dos veces en momento y ninguna vez en hora?',
        'M',
        'Letra M'
    ],

    [
        '¿Qué palabra de cinco letras se vuelve corta cuando le quitás la primera letra a acorta?',
        'Corta'
    ]
])

agregar('palabras', 'dificil', [

    [
        '¿Qué palabra que significa un gran número de personas se lee igual en ambos sentidos?',
        'Somos'
    ],

    [
        'Si a la palabra peso le cambiás la primera letra por una B, ¿qué obtenés?',
        'Beso',
        'Un beso'
    ],

    [
        '¿Qué letra aparece en lunes y miércoles, pero no en sábado ni domingo?',
        'E',
        'Letra E'
    ],

    [
        '¿Qué palabra contiene las cinco vocales distintas y nombra a un animal volador nocturno?',
        'Murciélago'
    ]
])

// Ajustar adivinanzas de palabras ambiguas.

const palabrasDificiles = ADIVINANZAS.filter(
    item =>
        item.categoria === 'palabras' &&
        item.nivel === 'dificil'
)

palabrasDificiles[0].pregunta =
    '¿Qué forma del verbo ser, en primera persona del plural, se lee igual en ambos sentidos?'

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

if (!global.riddleWorld) {

    global.riddleWorld = {
        partidas: new Map(),
        recientes: new Map(),
        iniciando: new Map()
    }
}

const memoria = global.riddleWorld

// ============================================================
// 🧹 NORMALIZAR RESPUESTAS
// ============================================================

function normalizar(texto = '') {

    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[.,!?¡¿'"’]/g, '')
        .replace(/[-_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function normalizarRespuesta(texto) {

    return normalizar(texto)

        // Permitir expresiones como "es el reloj".

        .replace(
            /^(creo que es|la respuesta es|respuesta|es)\s+/,
            ''
        )

        // Ignorar artículos iniciales.

        .replace(
            /^(el|la|los|las|un|una|unos|unas)\s+/,
            ''
        )

        .trim()
}

// ============================================================
// 🔧 FUNCIONES AUXILIARES
// ============================================================

function existe(objeto, clave) {

    return Object.prototype.hasOwnProperty.call(
        objeto,
        clave
    )
}

function azar(lista) {

    return lista[
        Math.floor(
            Math.random() * lista.length
        )
    ]
}

function esGrupo(m) {

    return Boolean(
        m &&
        m.isGroup &&
        String(m.chat || '').endsWith('@g.us')
    )
}

function juegosActivos(chat) {

    const db = global.db

    const config =
        db &&
        db.data &&
        db.data.chats &&
        db.data.chats[chat]

    return Boolean(
        config &&
        config.games &&
        config.juegos !== false
    )
}

// ============================================================
// 👤 IDENTIDAD COMPATIBLE CON PN Y LID
// ============================================================

async function obtenerJid(m, conn) {

    let jid =
        m.sender ||
        (m.key && m.key.participant) ||
        ''

    if (!jid) return ''

    try {

        if (typeof conn.decodeJid === 'function') {

            jid =
                await conn.decodeJid(jid) || jid
        }

    } catch (error) {}

    jid = String(jid)

        .trim()

        .replace(/:\d+@/, '@')

        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)) {

        return ''
    }

    return jid
}

function mencionar(jid) {

    return '@' + jid.split('@')[0]
}

// ============================================================
// 📌 DETECTAR MENSAJE CITADO
// ============================================================

function obtenerCitado(m) {

    const q = m.quoted || {}

    const ext =
        m.message &&
        m.message.extendedTextMessage

    return (

        (q.key && q.key.id) ||

        q.id ||

        q.stanzaId ||

        (
            m.msg &&
            m.msg.contextInfo &&
            m.msg.contextInfo.stanzaId
        ) ||

        (
            ext &&
            ext.contextInfo &&
            ext.contextInfo.stanzaId
        )
    )
}

// ============================================================
// 📤 MENSAJES Y REACCIONES
// ============================================================

async function enviar(
    conn,
    m,
    text,
    mentions = []
) {

    return conn.sendMessage(
        m.chat,
        {
            text,
            mentions
        },
        {
            quoted: m
        }
    )
}

async function reaccionar(conn, m, emoji) {

    try {

        if (!m.key) return

        await conn.sendMessage(
            m.chat,
            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )

    } catch (error) {}
}

// ============================================================
// 🛑 CERRAR PARTIDA
// ============================================================

function cerrar(chat, game) {

    if (memoria.partidas.get(chat) !== game) {

        return false
    }

    clearTimeout(game.timeout)

    memoria.partidas.delete(chat)

    return true
}

// ============================================================
// 💾 BASE DE DATOS PERSISTENTE
// ============================================================

function obtenerGrupo(chat) {

    const db = global.db

    if (!db || !db.data) {

        throw new Error(
            'Base de datos no disponible'
        )
    }

    if (!db.data.riddleWorld) {

        db.data.riddleWorld = {}
    }

    if (!db.data.riddleWorld[chat]) {

        db.data.riddleWorld[chat] = {
            partidas: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    return db.data.riddleWorld[chat]
}

function obtenerUsuario(chat, jid) {

    const grupo = obtenerGrupo(chat)

    if (!grupo.usuarios[jid]) {

        grupo.usuarios[jid] = {
            puntos: 0,
            victorias: 0,
            errores: 0,
            racha: 0,
            mejorRacha: 0
        }
    }

    return grupo.usuarios[jid]
}

// ============================================================
// 🏅 SISTEMA DE RANGOS
// ============================================================

function obtenerRango(puntos) {

    if (puntos >= 10000)
        return '🌌 Leyenda de los Misterios'

    if (puntos >= 5000)
        return '👑 Maestro de Enigmas'

    if (puntos >= 2500)
        return '💎 Genio del Misterio'

    if (puntos >= 1000)
        return '🏆 Detective Supremo'

    if (puntos >= 500)
        return '🥇 Detective Élite'

    if (puntos >= 250)
        return '🥈 Mente Brillante'

    if (puntos >= 100)
        return '🥉 Investigador'

    return '🌱 Principiante'
}

function clasificacion(chat) {

    return Object.entries(
        obtenerGrupo(chat).usuarios
    )

        .filter(([, u]) => u.puntos > 0)

        .sort((a, b) =>

            b[1].puntos - a[1].puntos ||

            b[1].victorias - a[1].victorias ||

            a[1].errores - b[1].errores
        )
}

// ============================================================
// 🎲 SELECCIONAR ADIVINANZA
// Evitar repeticiones consecutivas.
// ============================================================

function elegir(chat, categoria, nivel) {

    let lista = ADIVINANZAS.filter(item =>

        (!categoria || item.categoria === categoria) &&

        (!nivel || item.nivel === nivel)
    )

    if (!lista.length) return null

    const recientes =
        memoria.recientes.get(chat) || []

    const nuevas = lista.filter(
        item => !recientes.includes(item.id)
    )

    if (nuevas.length) {

        lista = nuevas

    } else if (lista.length > 1) {

        const ultima =
            recientes[recientes.length - 1]

        lista = lista.filter(
            item => item.id !== ultima
        )
    }

    const elegida = azar(lista)

    memoria.recientes.set(
        chat,
        recientes.concat(elegida.id)
            .slice(-CONFIG.maxRecientes)
    )

    return elegida
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function crearMenu(prefijo = '.') {

    return `
╭━━〔 🧩 *RIDDLE WORLD ULTRA* 〕━━╮
┃
┃ 🌌 *Mystery Edition*
┃ 📚 Adivinanzas: *${ADIVINANZAS.length}*
┃
┣━━〔 🎮 *MODOS DE JUEGO* 〕
┃
┃ ⌗ ${prefijo}adivinanza jugar
┃ ⌗ ${prefijo}adivinanza facil
┃ ⌗ ${prefijo}adivinanza normal
┃ ⌗ ${prefijo}adivinanza dificil
┃
┣━━〔 📚 *CATEGORÍAS* 〕
┃
┃ 🔑 ${prefijo}adivinanza objetos
┃ 🐾 ${prefijo}adivinanza animales
┃ 🌿 ${prefijo}adivinanza naturaleza
┃ 🧠 ${prefijo}adivinanza logica
┃ 🔤 ${prefijo}adivinanza palabras
┃
┣━━〔 🏆 *COMPETICIÓN* 〕
┃
┃ ⌗ ${prefijo}adivinanza ranking
┃ ⌗ ${prefijo}adivinanza perfil
┃ ⌗ ${prefijo}adivinanza pista
┃ ⌗ ${prefijo}adivinanza estado
┃ ⌗ ${prefijo}adivinanza cancelar
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 🟢 Fácil: 10 puntos
┃ 🟡 Normal: 20 puntos
┃ 🔴 Difícil: 30 puntos
┃ ⚡ Rapidez: +5 puntos
┃ 🔥 Rachas: hasta +20 puntos
┃ 💡 Pista: -50% puntos base
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mystery Edition
`.trim()
}

// ============================================================
// 🏆 RANKING DEL GRUPO
// ============================================================

async function mostrarRanking(m, conn) {

    const grupo = obtenerGrupo(m.chat)

    const top = clasificacion(m.chat)

        .slice(0, CONFIG.maxRanking)

    if (!top.length) {

        return enviar(
            conn,
            m,
            '🏆 Todavía no hay jugadores en el ranking.'
        )
    }

    const medallas = [
        '🥇',
        '🥈',
        '🥉'
    ]

    const lista = top.map(
        ([jid, u], i) =>

`${medallas[i] || (i + 1) + '.'} *${mencionar(jid)}*
   💎 Puntos: ${u.puntos}
   🏆 Victorias: ${u.victorias}
   🔥 Récord: ${u.mejorRacha}`

    ).join('\n\n')

    return enviar(
        conn,
        m,
        `╭━━〔 🏆 *RANKING DE MISTERIOS* 〕━━╮

${lista}

━━━━━━━━━━━━━━━━━━

🎮 Partidas: *${grupo.partidas}*
✅ Resueltas: *${grupo.acertadas}*
👥 Jugadores: *${Object.keys(grupo.usuarios).length}*

╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mystery Edition`,
        top.map(([jid]) => jid)
    )
}

// ============================================================
// 👤 PERFIL DEL JUGADOR
// ============================================================

async function mostrarPerfil(m, conn) {

    const jid = await obtenerJid(m, conn)

    if (!jid) return

    const u = obtenerUsuario(m.chat, jid)

    const total =
        u.victorias + u.errores

    const precision = total

        ? Math.round(
            u.victorias / total * 100
        )

        : 0

    const posicion = clasificacion(m.chat)

        .findIndex(
            ([id]) => id === jid
        ) + 1

    return enviar(
        conn,
        m,
        `╭━━〔 👤 *PERFIL DE DETECTIVE* 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ ${obtenerRango(u.puntos)}
┃
┃ 🏅 Posición: *${posicion || 'Sin posición'}*
┃ 💎 Puntos: *${u.puntos}*
┃ 🏆 Victorias: *${u.victorias}*
┃ ❌ Errores: *${u.errores}*
┃ 🎯 Precisión: *${precision}%*
┃ 🔥 Racha actual: *${u.racha}*
┃ ⚡ Mejor racha: *${u.mejorRacha}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mystery Edition`,
        [jid]
    )
}

// ============================================================
// 💡 SISTEMA DE PISTAS
// ============================================================

async function mostrarPista(m, conn) {

    const game = memoria.partidas.get(m.chat)

    if (!game || Date.now() >= game.fin) {

        return reaccionar(
            conn,
            m,
            '❌'
        )
    }

    if (game.pistaUsada) {

        return reaccionar(
            conn,
            m,
            '💡'
        )
    }

    if (
        Date.now() - game.inicio <
        CONFIG.esperaPista
    ) {

        return reaccionar(
            conn,
            m,
            '⏳'
        )
    }

    game.pistaUsada = true

    const respuesta = game.adivinanza.respuesta

    const palabras = respuesta.split(/\s+/)

    // Para respuestas de un solo carácter,
    // no revelar directamente la solución.

    const pista = palabras.map(palabra => {

        if (palabra.length === 1) {

            return '_'
        }

        return palabra.charAt(0).toUpperCase() +

            ' _'.repeat(
                Math.max(0, palabra.length - 1)
            )

    }).join('   ')

    const cantidad = respuesta

        .replace(/\s/g, '')

        .length

    try {

        const mensaje = await enviar(
            conn,
            m,
            `╭━━〔 💡 *PISTA DESBLOQUEADA* 〕━━╮
┃
┃ ❓ ${game.adivinanza.pregunta}
┃
┃ 🔤 ${pista}
┃ 📏 Caracteres: *${cantidad}*
┃ 📝 Palabras: *${palabras.length}*
┃
┃ 💎 Puntos base reducidos al 50%.
┃
┃ 💬 Respondé citando esta pista
┃ o la adivinanza original.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`
        )

        if (
            mensaje &&
            mensaje.key &&
            mensaje.key.id &&
            memoria.partidas.get(m.chat) === game
        ) {

            game.ids.add(
                String(mensaje.key.id)
            )
        }

    } catch (error) {

        if (memoria.partidas.get(m.chat) === game) {

            game.pistaUsada = false
        }
    }
}

// ============================================================
// 📊 ESTADO DE LA PARTIDA
// ============================================================

async function mostrarEstado(m, conn) {

    const game = memoria.partidas.get(m.chat)

    if (!game) {

        return reaccionar(
            conn,
            m,
            '❌'
        )
    }

    const segundos = Math.max(
        0,
        Math.ceil(
            (game.fin - Date.now()) / 1000
        )
    )

    return enviar(
        conn,
        m,
        `╭━━〔 📊 *MISTERIO ACTUAL* 〕━━╮
┃
┃ ${CATEGORIAS[game.adivinanza.categoria]}
┃ ${game.nivel.emoji} Nivel: *${game.nivel.nombre}*
┃
┃ ⏱️ Tiempo restante: *${segundos}s*
┃ 🎯 Intentos: *${game.intentos}*
┃ 💡 Pista: *${game.pistaUsada ? 'Utilizada' : 'Disponible'}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
    )
}

// ============================================================
// 🎮 INICIAR PARTIDA
// ============================================================

async function iniciarPartida(
    m,
    conn,
    categoria,
    nivel,
    prefijo
) {

    if (
        memoria.partidas.has(m.chat) ||
        memoria.iniciando.has(m.chat)
    ) {

        return reaccionar(
            conn,
            m,
            '⏳'
        )
    }

    // Bloquear nuevos inicios mientras se envía la pregunta.

    const token = {}

    memoria.iniciando.set(
        m.chat,
        token
    )

    let game

    try {

        const adivinanza = elegir(
            m.chat,
            categoria,
            nivel
        )

        if (!adivinanza) {

            return enviar(
                conn,
                m,
                '⚠️ No hay adivinanzas disponibles para ese modo.'
            )
        }

        const datos = CONFIG.niveles[
            adivinanza.nivel
        ]

        const grupo = obtenerGrupo(m.chat)

        // ====================================================
        // 📤 ENVIAR ADIVINANZA
        // ====================================================

        const mensaje = await enviar(
            conn,
            m,
            `╭━━〔 🧩 *RIDDLE WORLD* 〕━━╮
┃
┃ ${datos.emoji} Nivel: *${datos.nombre}*
┃ 📚 ${CATEGORIAS[adivinanza.categoria]}
┃
┣━━〔 🔍 *EL MISTERIO* 〕
┃
┃ ❓ *${adivinanza.pregunta}*
┃
┣━━━━━━━━━━━━━━━━━━━━
┃
┃ ⏱️ Tiempo: *${datos.tiempo}s*
┃ 💎 Recompensa: *${datos.puntos} puntos*
┃ 🎯 Intentos: Ilimitados
┃
┃ 💬 Respondé citando este mensaje.
┃
┃ 💡 ${prefijo}adivinanza pista
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mystery Edition`
        )

        if (
            !mensaje ||
            !mensaje.key ||
            !mensaje.key.id
        ) {

            throw new Error(
                'Mensaje sin ID'
            )
        }

        if (
            memoria.iniciando.get(m.chat) !== token ||
            !juegosActivos(m.chat)
        ) return

        const ahora = Date.now()

        game = {
            adivinanza,

            nivel: datos,

            respuestas: [
                adivinanza.respuesta,
                ...adivinanza.alias
            ].map(normalizarRespuesta),

            ids: new Set([
                String(mensaje.key.id)
            ]),

            inicio: ahora,

            fin:
                ahora +
                datos.tiempo * 1000,

            intentos: 0,

            pistaUsada: false,

            errores: new Map(),

            ultimaReaccion: 0,

            timeout: null
        }

        memoria.partidas.set(
            m.chat,
            game
        )

        grupo.partidas++

        // ====================================================
        // ⏰ TIEMPO AGOTADO
        // ====================================================

        game.timeout = setTimeout(async () => {

            // Cerrar primero para evitar partidas bloqueadas.

            if (!cerrar(m.chat, game)) {

                return
            }

            if (!juegosActivos(m.chat)) {

                return
            }

            try {

                await conn.sendMessage(
                    m.chat,
                    {
                        text:
`╭━━〔 ⏰ *TIEMPO AGOTADO* 〕━━╮
┃
┃ ❓ ${adivinanza.pregunta}
┃
┃ 🔓 La respuesta era:
┃ *${adivinanza.respuesta}*
┃
┃ 🎯 Intentos: ${game.intentos}
┃ 💎 Nadie ganó puntos.
┃
┃ 🧩 ¡Vamos por otro misterio!
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mystery Edition`
                    },
                    {
                        quoted: mensaje
                    }
                )

            } catch (error) {}

        }, datos.tiempo * 1000)

        if (
            game.timeout &&
            typeof game.timeout.unref === 'function'
        ) {

            game.timeout.unref()
        }

    } catch (error) {

        if (game) {

            cerrar(
                m.chat,
                game
            )
        }

        await reaccionar(
            conn,
            m,
            '⚠️'
        )

    } finally {

        if (
            memoria.iniciando.get(m.chat) === token
        ) {

            memoria.iniciando.delete(
                m.chat
            )
        }
    }
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, contexto = {}) => {

    const {
        conn,
        text,
        command,
        usedPrefix,
        isAdmin,
        isOwner,
        isROwner
    } = contexto

    if (!conn || !esGrupo(m)) return

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS: SILENCIO TOTAL
    // ========================================================

    if (!juegosActivos(m.chat)) {

        const game = memoria.partidas.get(m.chat)

        if (game) {

            cerrar(
                m.chat,
                game
            )
        }

        memoria.iniciando.delete(m.chat)

        return
    }

    const prefijo = usedPrefix || '.'

    const opcion = normalizar(text || '')

    try {

        // ====================================================
        // 📋 MENÚ
        // ====================================================

        if (
            normalizar(command) === 'menuadivinanza' ||
            [
                'menu',
                'ayuda',
                'help',
                'categorias'
            ].includes(opcion)
        ) {

            return await enviar(
                conn,
                m,
                crearMenu(prefijo)
            )
        }

        // ====================================================
        // 🏆 RANKING Y PERFIL
        // ====================================================

        if (
            [
                'ranking',
                'top',
                'tabla'
            ].includes(opcion)
        ) {

            return await mostrarRanking(
                m,
                conn
            )
        }

        if (
            [
                'perfil',
                'stats',
                'puntos'
            ].includes(opcion)
        ) {

            return await mostrarPerfil(
                m,
                conn
            )
        }

        // ====================================================
        // 💡 PISTA
        // ====================================================

        if (
            [
                'pista',
                'hint',
                'ayudita'
            ].includes(opcion)
        ) {

            return await mostrarPista(
                m,
                conn
            )
        }

        // ====================================================
        // 📊 ESTADO
        // ====================================================

        if (
            [
                'estado',
                'partida'
            ].includes(opcion)
        ) {

            return await mostrarEstado(
                m,
                conn
            )
        }

        // ====================================================
        // 🛑 CANCELAR
        // Solo administradores y owners.
        // ====================================================

        if (
            [
                'cancelar',
                'stop',
                'terminar'
            ].includes(opcion)
        ) {

            if (!isAdmin && !isOwner && !isROwner) {

                return reaccionar(
                    conn,
                    m,
                    '🔒'
                )
            }

            const game = memoria.partidas.get(m.chat)

            const iniciando =
                memoria.iniciando.has(m.chat)

            if (!game && !iniciando) {

                return reaccionar(
                    conn,
                    m,
                    '❌'
                )
            }

            if (game) {

                cerrar(
                    m.chat,
                    game
                )
            }

            memoria.iniciando.delete(m.chat)

            return await enviar(
                conn,
                m,
                '🛑 *Adivinanza cancelada por la administración.*'
            )
        }

        // ====================================================
        // 📚 CATEGORÍAS Y DIFICULTADES
        // ====================================================

        let categoria = null

        let nivel = null

        if (

            opcion &&

            ![
                'jugar',
                'azar',
                'random',
                'mundial',
                'sorpresa'
            ].includes(opcion)

        ) {

            for (const parte of opcion.split(' ')) {

                if (
                    !categoria &&
                    existe(CATEGORIAS, parte)
                ) {

                    categoria = parte

                } else if (
                    !nivel &&
                    existe(CONFIG.niveles, parte)
                ) {

                    nivel = parte

                } else {

                    return await enviar(
                        conn,
                        m,
                        crearMenu(prefijo)
                    )
                }
            }
        }

        return await iniciarPartida(
            m,
            conn,
            categoria,
            nivel,
            prefijo
        )

    } catch (error) {

        return reaccionar(
            conn,
            m,
            '⚠️'
        )
    }
}

// ============================================================
// 🧠 DETECTAR RESPUESTAS
// ============================================================

handler.before = async (m, contexto = {}) => {

    const conn = contexto.conn

    if (
        !conn ||
        !esGrupo(m) ||
        m.fromMe ||
        (m.key && m.key.fromMe) ||
        !m.text
    ) return

    const game = memoria.partidas.get(m.chat)

    if (!game) return

    if (!juegosActivos(m.chat)) {

        cerrar(
            m.chat,
            game
        )

        return
    }

    if (Date.now() >= game.fin) return

    // ========================================================
    // 📌 SOLO RESPUESTAS CITADAS
    // ========================================================

    const citado = obtenerCitado(m)

    if (
        !citado ||
        !game.ids.has(String(citado))
    ) return

    const texto = String(m.text).trim()

    if (!texto || texto.length > 150) return

    // Ignorar otros comandos.

    if (/^[.!/#]/.test(texto)) return

    // ========================================================
    // 🔎 NORMALIZAR Y COMPROBAR RESPUESTA
    // ========================================================

    const respuesta =
        normalizarRespuesta(texto)

    if (!respuesta) return

    const correcta =
        game.respuestas.includes(respuesta)

    // ========================================================
    // 👤 OBTENER IDENTIDAD
    // ========================================================

    const jid = await obtenerJid(m, conn)

    if (
        !jid ||
        memoria.partidas.get(m.chat) !== game ||
        Date.now() >= game.fin ||
        !juegosActivos(m.chat)
    ) return

    try {

        const usuario = obtenerUsuario(
            m.chat,
            jid
        )

        // ====================================================
        // ❌ RESPUESTA INCORRECTA — ANTISPAM
        // ====================================================

        if (!correcta) {

            const ahora = Date.now()

            const ultimoError =
                game.errores.get(jid) || 0

            if (
                ahora - ultimoError <
                CONFIG.cooldownError
            ) return

            game.errores.set(
                jid,
                ahora
            )

            game.intentos++

            usuario.errores++

            usuario.racha = 0

            // Limitar las reacciones generales del grupo.

            if (
                ahora - game.ultimaReaccion >=
                CONFIG.cooldownReaccion
            ) {

                game.ultimaReaccion = ahora

                await reaccionar(
                    conn,
                    m,
                    azar([
                        '❌',
                        '🤔',
                        '🙈',
                        '😅',
                        '🧐',
                        '🙃'
                    ])
                )
            }

            return
        }

        // ====================================================
        // 🏆 RESPUESTA CORRECTA
        // Cerrar antes de enviar para evitar dos ganadores.
        // ====================================================

        if (!cerrar(m.chat, game)) {

            return
        }

        game.intentos++

        usuario.victorias++

        usuario.racha++

        usuario.mejorRacha = Math.max(

            usuario.mejorRacha,

            usuario.racha
        )

        // ====================================================
        // 💎 SISTEMA DE PUNTOS
        // ====================================================

        const segundos = Math.max(
            0,
            (Date.now() - game.inicio) / 1000
        )

        const puntosBase = game.pistaUsada

            ? Math.floor(
                game.nivel.puntos / 2
            )

            : game.nivel.puntos

        // Bonificación por rapidez.

        const bonusRapidez =
            segundos <= 5 ? 5 : 0

        // Bonificación desde tres aciertos sin errores.

        const bonusRacha =
            usuario.racha >= 3

                ? Math.min(
                    usuario.racha * 2,
                    20
                )

                : 0

        const puntos =

            puntosBase +

            bonusRapidez +

            bonusRacha

        const rangoAnterior = obtenerRango(
            usuario.puntos
        )

        usuario.puntos += puntos

        obtenerGrupo(
            m.chat
        ).acertadas++

        const rangoActual = obtenerRango(
            usuario.puntos
        )

        // ====================================================
        // 🎉 TÍTULOS ALEATORIOS
        // ====================================================

        const titulo = azar([
            '🎉 ¡RESPUESTA CORRECTA!',
            '🏆 ¡MISTERIO RESUELTO!',
            '🔥 ¡ENIGMA SUPERADO!',
            '🧠 ¡MENTE BRILLANTE!',
            '🔍 ¡CASO CERRADO!',
            '👑 ¡SOS UN CRACK!',
            '💎 ¡DETECTIVE LEGENDARIO!'
        ])

        // ====================================================
        // 🏅 AVISO DE NUEVO RANGO
        // Dentro del mismo mensaje para evitar spam.
        // ====================================================

        const nuevoRango =

            rangoAnterior !== rangoActual

                ? `\n┃ 🎊 ¡NUEVO RANGO!\n┃ ${rangoActual}\n┃`

                : ''

        // ====================================================
        // 📤 RESULTADO CON MENCIÓN REAL
        // ====================================================

        await enviar(
            conn,
            m,
            `╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃ 📚 ${CATEGORIAS[game.adivinanza.categoria]}
┃
┃ ✅ Respuesta: *${game.adivinanza.respuesta}*
┃
┃ ⏱️ Tiempo: *${segundos.toFixed(1)}s*
┃ 🎯 Intentos: *${game.intentos}*
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 💎 Puntos base: +${puntosBase}
┃ ⚡ Rapidez: +${bonusRapidez}
┃ 🔥 Bonus de racha: +${bonusRacha}
┃ 💡 Pista: ${game.pistaUsada ? 'Utilizada' : 'No utilizada'}
┃
┃ 🏆 Ganaste: *+${puntos} puntos*
┃ 💰 Total: *${usuario.puntos} puntos*
┃ 🔥 Racha: *${usuario.racha}*
┃
┃ ${rangoActual}
┃${nuevoRango}
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mystery Edition`,
            [jid]
        )

        await reaccionar(
            conn,
            m,
            '🏆'
        )

    } catch (error) {

        // Sin registros de consola ni mensajes adicionales.
        // La partida permanece cerrada si falla el envío.
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'adivinanza',
    'adivinanza menu',
    'adivinanza jugar',
    'adivinanza facil',
    'adivinanza normal',
    'adivinanza dificil',
    'adivinanza objetos',
    'adivinanza animales',
    'adivinanza naturaleza',
    'adivinanza logica',
    'adivinanza palabras',
    'adivinanza ranking',
    'adivinanza perfil',
    'adivinanza pista',
    'adivinanza estado',
    'adivinanza cancelar'
]

handler.tags = ['juegos']

handler.command = /^(adivinanza|adivinanzas|riddle|enigma|enigmas|menuadivinanza)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
