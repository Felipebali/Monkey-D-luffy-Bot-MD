
/**
 * ============================================================
 * WHATSAPP-BOT — TRIVIA WORLD ULTRA V4.0 — Mastermind Edition
 * plugins/trivia.js
 * ============================================================
 * 96 preguntas | 8 categorías | 3 dificultades.
 * Ranking, perfiles, rachas, pistas y puntos.
 * Compatible con PN y LID.
 * Aviso de juegos desactivados cada 15 segundos.
 * Protección antispam.
 * Exclusivamente en grupos.
 * Sin dependencias externas.
 * ============================================================
 */

import { randomInt } from 'node:crypto'

const CONFIG = {
    maxRanking: 10,
    maxRecientes: 20,
    cooldownError: 3500,
    cooldownReaccion: 1000,
    cooldownAviso: 15000,
    esperaPista: 8000,

    niveles: {
        facil: {
            nombre: 'Fácil',
            emoji: '🟢',
            tiempo: 30,
            puntos: 10
        },
        normal: {
            nombre: 'Normal',
            emoji: '🟡',
            tiempo: 25,
            puntos: 20
        },
        dificil: {
            nombre: 'Difícil',
            emoji: '🔴',
            tiempo: 20,
            puntos: 30
        }
    }
}

const CATEGORIAS = {
    ciencia: '🔬 Ciencia',
    geografia: '🌍 Geografía',
    historia: '📜 Historia',
    deportes: '⚽ Deportes',
    tecnologia: '💻 Tecnología',
    cultura: '🎭 Cultura general',
    matematica: '🔢 Matemática',
    uruguay: '🇺🇾 Uruguay'
}

// ============================================================
// 📚 BASE DE DATOS
// ============================================================

const PREGUNTAS = []

function agregar(categoria, nivel, lista) {

    for (const [pregunta, respuesta, ...alternativas] of lista) {

        PREGUNTAS.push({
            id: PREGUNTAS.length + 1,
            categoria,
            nivel,
            pregunta,
            respuesta,
            alternativas
        })
    }
}

// ============================================================
// 🔬 CIENCIA
// ============================================================

agregar('ciencia', 'facil', [
    ['¿Cuál es el planeta más grande del sistema solar?',
        'Júpiter', 'Marte', 'Saturno', 'Neptuno'],

    ['¿Qué órgano bombea la sangre?',
        'Corazón', 'Pulmón', 'Riñón', 'Hígado'],

    ['¿Qué planeta es conocido como el planeta rojo?',
        'Marte', 'Venus', 'Mercurio', 'Urano']
])

agregar('ciencia', 'normal', [
    ['¿Qué instrumento mide la temperatura?',
        'Termómetro', 'Barómetro', 'Higrómetro', 'Anemómetro'],

    ['¿Cuál es el animal terrestre más grande por masa?',
        'Elefante africano', 'Jirafa', 'Hipopótamo', 'Rinoceronte'],

    ['¿Qué gas es el más abundante en la atmósfera terrestre?',
        'Nitrógeno', 'Oxígeno', 'Helio', 'Argón']
])

agregar('ciencia', 'dificil', [
    ['¿Cuál es el símbolo químico del wolframio?',
        'W', 'Wo', 'T', 'Wf'],

    ['¿Qué orgánulo produce la mayor parte del ATP en una célula animal?',
        'Mitocondria', 'Ribosoma', 'Lisosoma', 'Núcleo'],

    ['¿Cuál es la unidad de resistencia eléctrica?',
        'Ohmio', 'Vatio', 'Voltio', 'Amperio']
])

// ============================================================
// 🌍 GEOGRAFÍA
// ============================================================

agregar('geografia', 'facil', [
    ['¿Cuál es la capital de Japón?',
        'Tokio', 'Seúl', 'Kioto', 'Osaka'],

    ['¿Cuál es el océano más grande del mundo?',
        'Pacífico', 'Atlántico', 'Índico', 'Ártico'],

    ['¿En qué continente se encuentra la mayor parte de Egipto?',
        'África', 'Europa', 'Oceanía', 'América']
])

agregar('geografia', 'normal', [
    ['¿Cuántos continentes hay en el modelo que separa América del Norte y del Sur e incluye la Antártida?',
        '7', '5', '6', '8'],

    ['¿Cuál es la capital de Canadá?',
        'Ottawa', 'Toronto', 'Vancouver', 'Montreal'],

    ['¿En qué país está el monte Kilimanjaro?',
        'Tanzania', 'Kenia', 'Etiopía', 'Uganda']
])

agregar('geografia', 'dificil', [
    ['¿Cuál es la capital de Mongolia?',
        'Ulán Bator', 'Astaná', 'Biskek', 'Taskent'],

    ['¿Qué estrecho separa Asia de América del Norte?',
        'Bering', 'Gibraltar', 'Ormuz', 'Malaca'],

    ['¿Cuál es la capital de Bután?',
        'Timbu', 'Katmandú', 'Daca', 'Malé']
])

// ============================================================
// 📜 HISTORIA
// ============================================================

agregar('historia', 'facil', [
    ['¿En qué año llegó Cristóbal Colón a América en su primer viaje?',
        '1492', '1500', '1510', '1482'],

    ['¿En qué país se encuentran las pirámides de Guiza?',
        'Egipto', 'Grecia', 'Italia', 'Irak'],

    ['¿Quién fue el primer ser humano en pisar la Luna?',
        'Neil Armstrong', 'Buzz Aldrin', 'Yuri Gagarin', 'Michael Collins']
])

agregar('historia', 'normal', [
    ['¿En qué año comenzó la Revolución francesa?',
        '1789', '1776', '1810', '1804'],

    ['¿En qué año cayó el Muro de Berlín?',
        '1989', '1985', '1991', '1979'],

    ['¿Qué civilización construyó Machu Picchu?',
        'Inca', 'Maya', 'Azteca', 'Romana']
])

agregar('historia', 'dificil', [
    ['¿En qué año cayó Constantinopla ante los otomanos?',
        '1453', '1492', '1415', '1520'],

    ['¿Qué tratado de 1919 estableció las condiciones de paz con Alemania tras la Primera Guerra Mundial?',
        'Versalles', 'Utrecht', 'Tordesillas', 'Westfalia'],

    ['¿Quién fue el primer emperador romano?',
        'Augusto', 'Nerón', 'Trajano', 'Calígula']
])

// ============================================================
// ⚽ DEPORTES
// ============================================================

agregar('deportes', 'facil', [
    ['¿Qué país ganó el Mundial de fútbol 2022?',
        'Argentina', 'Francia', 'Brasil', 'España'],

    ['¿Cuántos jugadores tiene un equipo de fútbol al comenzar un partido?',
        '11', '9', '10', '12'],

    ['¿En qué deporte se utiliza una raqueta en Wimbledon?',
        'Tenis', 'Rugby', 'Golf', 'Hockey']
])

agregar('deportes', 'normal', [
    ['¿Qué país ganó el Mundial de fútbol de 1930?',
        'Uruguay', 'Argentina', 'Brasil', 'Italia'],

    ['¿Cuántos anillos tiene el símbolo olímpico?',
        '5', '4', '6', '7'],

    ['¿Cuántos jugadores por equipo hay en cancha en el básquetbol tradicional?',
        '5', '6', '7', '11']
])

agregar('deportes', 'dificil', [
    ['¿En qué año se disputó el primer campeonato mundial de Fórmula 1?',
        '1950', '1948', '1955', '1960'],

    ['¿Cuál es la distancia oficial de una maratón?',
        '42,195 km', '40 km', '45 km', '41 km'],

    ['¿Qué selección ganó la Eurocopa 2004?',
        'Grecia', 'Portugal', 'Francia', 'Italia']
])

// ============================================================
// 💻 TECNOLOGÍA
// ============================================================

agregar('tecnologia', 'facil', [
    ['¿Qué dispositivo se utiliza para escribir en una computadora?',
        'Teclado', 'Monitor', 'Impresora', 'Parlante'],

    ['¿Qué extensión suele tener un archivo PDF?',
        '.pdf', '.mp3', '.jpg', '.exe'],

    ['¿Qué componente ejecuta las instrucciones de una computadora?',
        'Procesador', 'Monitor', 'Teclado', 'Impresora']
])

agregar('tecnologia', 'normal', [
    ['¿Cuántos bits tiene un byte?',
        '8', '16', '32', '64'],

    ['¿Qué lenguaje define la estructura de una página web?',
        'HTML', 'CSS', 'SQL', 'Python'],

    ['¿Qué significa RAM?',
        'Memoria de acceso aleatorio',
        'Red de acceso mundial',
        'Memoria de solo lectura',
        'Registro automático de mensajes']
])

agregar('tecnologia', 'dificil', [
    ['¿Qué protocolo utiliza normalmente el puerto 443?',
        'HTTPS', 'FTP', 'SMTP', 'SSH'],

    ['¿Qué estructura de datos sigue el principio FIFO?',
        'Cola', 'Pila', 'Árbol binario', 'Conjunto'],

    ['¿Qué código HTTP significa que un recurso no fue encontrado?',
        '404', '200', '301', '500']
])

// ============================================================
// 🎭 CULTURA GENERAL
// ============================================================

agregar('cultura', 'facil', [
    ['¿Cuántos días tiene una semana?',
        '7', '5', '6', '8'],

    ['¿Cuántos meses tiene un año?',
        '12', '10', '11', '13'],

    ['¿Qué instrumento tiene teclas blancas y negras?',
        'Piano', 'Violín', 'Trompeta', 'Flauta']
])

agregar('cultura', 'normal', [
    ['¿Quién pintó la Mona Lisa?',
        'Leonardo da Vinci', 'Pablo Picasso',
        'Vincent van Gogh', 'Claude Monet'],

    ['¿Quién escribió Don Quijote de la Mancha?',
        'Miguel de Cervantes', 'Federico García Lorca',
        'Pablo Neruda', 'Jorge Luis Borges'],

    ['¿De qué país es originaria la banda Rammstein?',
        'Alemania', 'Austria', 'Suecia', 'Suiza']
])

agregar('cultura', 'dificil', [
    ['¿A quién se atribuye tradicionalmente la Odisea?',
        'Homero', 'Virgilio', 'Sófocles', 'Platón'],

    ['¿Quién compuso Las cuatro estaciones?',
        'Antonio Vivaldi', 'Mozart', 'Beethoven', 'Chopin'],

    ['¿Quién pintó La persistencia de la memoria?',
        'Salvador Dalí', 'Pablo Picasso', 'René Magritte', 'Joan Miró']
])

// ============================================================
// 🔢 MATEMÁTICA
// ============================================================

agregar('matematica', 'facil', [
    ['¿Cuánto es 8 × 7?',
        '56', '54', '48', '64'],

    ['¿Cuánto es la mitad de 150?',
        '75', '65', '80', '70'],

    ['¿Cuántos lados tiene un hexágono?',
        '6', '5', '7', '8']
])

agregar('matematica', 'normal', [
    ['¿Cuánto es el 15% de 200?',
        '30', '15', '25', '40'],

    ['¿Cuál es la raíz cuadrada de 144?',
        '12', '11', '14', '16'],

    ['¿Cuánto es 3² + 4²?',
        '25', '49', '12', '7']
])

agregar('matematica', 'dificil', [
    ['Si 3x + 7 = 28, ¿cuánto vale x?',
        '7', '6', '9', '11'],

    ['¿Cuánto vale 2 elevado a 10?',
        '1024', '512', '1000', '2048'],

    ['¿Cuánto suman los ángulos interiores de un octágono?',
        '1080°', '720°', '900°', '1260°']
])

// ============================================================
// 🇺🇾 URUGUAY
// ============================================================

agregar('uruguay', 'facil', [
    ['¿Cuál es la capital de Uruguay?',
        'Montevideo', 'Salto', 'Mercedes', 'Maldonado'],

    ['¿Cuántos departamentos tiene Uruguay?',
        '19', '18', '20', '17'],

    ['¿En qué departamento se encuentra Mercedes?',
        'Soriano', 'Colonia', 'Río Negro', 'Flores']
])

agregar('uruguay', 'normal', [
    ['¿En qué fecha se conmemora la Declaratoria de la Independencia de Uruguay?',
        '25 de agosto', '18 de julio', '19 de abril', '19 de junio'],

    ['¿En qué año ocurrió el Maracanazo?',
        '1950', '1930', '1954', '1966'],

    ['¿Qué río separa la ciudad de Salto de Concordia?',
        'Río Uruguay', 'Río Negro', 'Río de la Plata', 'Río Santa Lucía']
])

agregar('uruguay', 'dificil', [
    ['¿En qué año se juró la primera Constitución uruguaya?',
        '1830', '1825', '1828', '1840'],

    ['¿En qué año ocurrió la batalla de Las Piedras?',
        '1811', '1810', '1815', '1825'],

    ['¿En qué año se inauguró el Estadio Centenario?',
        '1930', '1928', '1924', '1950']
])

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

agregar('ciencia', 'facil', [["¿Qué gas absorben las plantas durante la fotosíntesis?", "Dióxido de carbono", "Helio", "Hidrógeno", "Neón"]])
agregar('ciencia', 'normal', [["¿Cuál es la unidad de frecuencia?", "Hercio", "Julio", "Pascal", "Tesla"]])
agregar('ciencia', 'dificil', [["¿Qué elemento tiene número atómico 26?", "Hierro", "Cobre", "Zinc", "Níquel"]])
agregar('geografia', 'facil', [["¿Cuál es la capital de Italia?", "Roma", "Milán", "Turín", "Nápoles"]])
agregar('geografia', 'normal', [["¿Qué país tiene capital en Helsinki?", "Finlandia", "Suecia", "Noruega", "Dinamarca"]])
agregar('geografia', 'dificil', [["¿Cuál es la capital de Namibia?", "Windhoek", "Lusaka", "Harare", "Gaborone"]])
agregar('historia', 'facil', [["¿En qué país nació Napoleón Bonaparte?", "Francia", "Italia", "España", "Portugal"]])
agregar('historia', 'normal', [["¿En qué año terminó la Segunda Guerra Mundial?", "1945", "1944", "1946", "1939"]])
agregar('historia', 'dificil', [["¿En qué año se firmó la Carta Magna inglesa?", "1215", "1066", "1492", "1315"]])
agregar('deportes', 'facil', [["¿Con qué deporte se asocia el Tour de Francia?", "Ciclismo", "Tenis", "Natación", "Golf"]])
agregar('deportes', 'normal', [["¿Cuántos sets debe ganar un tenista en un partido al mejor de tres?", "2", "1", "3", "4"]])
agregar('deportes', 'dificil', [["¿En qué ciudad se celebraron los Juegos Olímpicos de 1992?", "Barcelona", "Seúl", "Atlanta", "Roma"]])
agregar('tecnologia', 'facil', [["¿Qué dispositivo muestra imágenes de una computadora?", "Monitor", "Ratón", "Micrófono", "Teclado"]])
agregar('tecnologia', 'normal', [["¿Qué lenguaje se utiliza principalmente para estilos web?", "CSS", "SQL", "HTML", "Bash"]])
agregar('tecnologia', 'dificil', [["¿Qué código HTTP indica acceso prohibido?", "403", "404", "201", "500"]])
agregar('cultura', 'facil', [["¿Qué instrumento tiene seis cuerdas habitualmente?", "Guitarra", "Flauta", "Trompeta", "Tambor"]])
agregar('cultura', 'normal', [["¿Quién escribió El principito?", "Antoine de Saint-Exupéry", "Julio Verne", "Victor Hugo", "Albert Camus"]])
agregar('cultura', 'dificil', [["¿Quién escribió La metamorfosis?", "Franz Kafka", "Thomas Mann", "Hermann Hesse", "Bertolt Brecht"]])
agregar('matematica', 'facil', [["¿Cuánto es 9 × 9?", "81", "72", "90", "99"]])
agregar('matematica', 'normal', [["¿Cuánto es el 25% de 360?", "90", "80", "100", "120"]])
agregar('matematica', 'dificil', [["¿Cuál es la raíz cúbica de 729?", "9", "7", "8", "12"]])
agregar('uruguay', 'facil', [["¿Cuál es la moneda oficial de Uruguay?", "Peso uruguayo", "Real", "Guaraní", "Euro"]])
agregar('uruguay', 'normal', [["¿En qué departamento está Punta del Este?", "Maldonado", "Rocha", "Canelones", "Colonia"]])
agregar('uruguay', 'dificil', [["¿En qué año se fundó la ciudad de Colonia del Sacramento?", "1680", "1726", "1811", "1830"]])

if (!global.triviaWorld) {

    global.triviaWorld = {
        partidas: new Map(),
        recientes: new Map(),
        iniciando: new Map(),
        avisos: new Map()
    }
}

const memoria = global.triviaWorld

// Compatibilidad con versiones anteriores.

if (!(memoria.iniciando instanceof Map)) {

    memoria.iniciando = new Map()
}

if (!(memoria.avisos instanceof Map)) {

    memoria.avisos = new Map()
}

// ============================================================
// 🧹 NORMALIZAR TEXTO
// ============================================================

function normalizar(texto = '') {

    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[\uFE0F\u20E3]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// 🔧 FUNCIONES AUXILIARES
// ============================================================

function existe(obj, key) {

    return Object.prototype.hasOwnProperty.call(
        obj,
        key
    )
}

function azar(lista) {

    return lista[
        randomInt(lista.length)
    ]
}

function mezclar(lista) {

    const copia = lista.slice()

    for (let i = copia.length - 1; i > 0; i--) {

        const j = randomInt(i + 1)

        const tmp = copia[i]

        copia[i] = copia[j]

        copia[j] = tmp
    }

    return copia
}

function esGrupo(m) {

    return Boolean(
        m &&
        m.isGroup &&
        String(m.chat || '').endsWith('@g.us')
    )
}

// ============================================================
// 🎮 COMPROBAR CONFIGURACIÓN DE JUEGOS
// ============================================================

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
// 👤 IDENTIDAD PN Y LID
// ============================================================

async function obtenerJid(m, conn) {
    const normal = v => String(v || '').trim().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    const valid = v => /^\d+@(s\.whatsapp\.net|lid)$/.test(v)
    const key = m.key || {}
    const ids = new Set([m.sender, key.participant, m.senderAlt, key.participantAlt, m.senderPn, m.senderLid].map(normal).filter(valid))
    const mapping = conn.signalRepository?.lidMapping
    for (const id of [...ids]) {
        try {
            const alt = normal(await (id.endsWith('@lid') ? mapping?.getPNForLID?.(id) : mapping?.getLIDForPN?.(id)))
            if (valid(alt)) ids.add(alt)
        } catch {}
    }
    const users = global.db?.data?.triviaWorld?.[m.chat]?.usuarios || {}
    return [...ids].find(id => users[id]) || [...ids].find(id => id.endsWith('@s.whatsapp.net')) || [...ids][0] || ''
}

function mencionar(jid) {

    return '@' + jid.split('@')[0]
}

// ============================================================
// 📌 OBTENER MENSAJE CITADO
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

async function enviar(conn, m, text, mentions = []) {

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
// 🛑 CANCELAR PARTIDA E INICIOS PENDIENTES
// ============================================================

function cancelarJuego(chat) {

    const game = memoria.partidas.get(chat)

    if (game) {

        cerrar(chat, game)
    }

    memoria.iniciando.delete(chat)
}

// ============================================================
// ⚠️ AVISO DE JUEGOS DESACTIVADOS
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(
    m,
    conn,
    prefijo = '.'
) {

    // Cerrar partidas activas e inicios pendientes.

    cancelarJuego(m.chat)

    const ahora = Date.now()

    // Limpiar avisos antiguos.

    for (const [chat, tiempo] of memoria.avisos) {

        if (
            ahora - tiempo >= CONFIG.cooldownAviso
        ) {

            memoria.avisos.delete(chat)
        }
    }

    // Protección antispam.

    if (memoria.avisos.has(m.chat)) return

    memoria.avisos.set(m.chat, ahora)

    try {

        await enviar(
            conn,
            m,
            `🎮 *Los minijuegos están desactivados.*

💡 Usá *.juegos* para activarlos.`
        )

    } catch (error) {}
}

// ============================================================
// 💾 ESTADÍSTICAS PERSISTENTES
// ============================================================

function grupo(chat) {

    const db = global.db

    if (!db || !db.data) {

        throw new Error(
            'Base de datos no disponible'
        )
    }

    if (!db.data.triviaWorld) {

        db.data.triviaWorld = {}
    }

    if (!db.data.triviaWorld[chat]) {

        db.data.triviaWorld[chat] = {
            partidas: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    return db.data.triviaWorld[chat]
}

function jugador(chat, jid) {

    const g = grupo(chat)

    if (!g.usuarios[jid]) {

        g.usuarios[jid] = {
            puntos: 0,
            victorias: 0,
            errores: 0,
            racha: 0,
            mejorRacha: 0
        }
    }

    return g.usuarios[jid]
}

// ============================================================
// 🏅 SISTEMA DE RANGOS
// ============================================================

function rango(puntos) {

    if (puntos >= 10000)
        return '🌍 Leyenda de la Trivia'

    if (puntos >= 5000)
        return '👑 Genio Supremo'

    if (puntos >= 2500)
        return '💎 Maestro del Saber'

    if (puntos >= 1000)
        return '🏆 Experto Mundial'

    if (puntos >= 500)
        return '🥇 Sabio Élite'

    if (puntos >= 250)
        return '🥈 Cerebro Avanzado'

    if (puntos >= 100)
        return '🥉 Aprendiz Destacado'

    return '🌱 Principiante'
}

function clasificacion(chat) {

    return Object.entries(grupo(chat).usuarios)

        .filter(([, u]) => u.puntos > 0)

        .sort((a, b) =>

            b[1].puntos - a[1].puntos ||

            b[1].victorias - a[1].victorias ||

            a[1].errores - b[1].errores
        )
}

// ============================================================
// 🎲 SELECCIONAR PREGUNTA SIN REPETICIONES INMEDIATAS
// ============================================================

function elegir(chat, categoria, nivel) {

    let lista = PREGUNTAS.filter(p =>

        (!categoria || p.categoria === categoria) &&

        (!nivel || p.nivel === nivel)
    )

    if (!lista.length) return null

    const recientes =
        memoria.recientes.get(chat) || []

    const nuevas = lista.filter(
        p => !recientes.includes(p.id)
    )

    if (nuevas.length) {

        lista = nuevas

    } else if (lista.length > 1) {

        lista = lista.filter(
            p => p.id !== recientes[recientes.length - 1]
        )
    }

    const p = azar(lista)

    memoria.recientes.set(
        chat,
        recientes.concat(p.id)
            .slice(-CONFIG.maxRecientes)
    )

    return p
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function menu(prefijo) {

    const categorias = Object.keys(CATEGORIAS)

        .map(c =>
            `┃ ${CATEGORIAS[c]}: ${prefijo}trivia ${c}`
        )

        .join('\n')

    return `╭━━〔 🧠 *TRIVIA WORLD ULTRA* 〕━━╮
┃
┃ 🌐 Preguntas: *${PREGUNTAS.length}*
┃
┣━━〔 🎮 *MODOS* 〕
┃
┃ ${prefijo}trivia jugar
┃ ${prefijo}trivia facil
┃ ${prefijo}trivia normal
┃ ${prefijo}trivia dificil
┃
┣━━〔 📚 *CATEGORÍAS* 〕
┃
${categorias}
┃
┣━━〔 🏆 *COMPETICIÓN* 〕
┃
┃ ${prefijo}trivia ranking
┃ ${prefijo}trivia perfil
┃ ${prefijo}trivia pista
┃ ${prefijo}trivia estado
┃ ${prefijo}trivia cancelar
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 🟢 Fácil: 10 puntos
┃ 🟡 Normal: 20 puntos
┃ 🔴 Difícil: 30 puntos
┃ ⚡ Rapidez: +5 puntos
┃ 🔥 Racha: hasta +20 puntos
┃ 💡 Pista: -50% puntos base
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mastermind Edition`
}

// ============================================================
// 🏆 RANKING DEL GRUPO
// ============================================================

async function ranking(m, conn) {

    const g = grupo(m.chat)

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

`${medallas[i] || (i + 1) + '.'} ${mencionar(jid)}
   💎 ${u.puntos} puntos
   🏆 ${u.victorias} victorias
   🔥 Récord: ${u.mejorRacha}`

    ).join('\n\n')

    return enviar(
        conn,
        m,
        `╭━━〔 🏆 *RANKING TRIVIA* 〕━━╮

${lista}

━━━━━━━━━━━━━━━━━━

🎮 Partidas: ${g.partidas}
✅ Resueltas: ${g.acertadas}

╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`,
        top.map(([jid]) => jid)
    )
}

// ============================================================
// 👤 PERFIL PERSONAL
// ============================================================

async function perfil(m, conn, prefijo) {

    const jid = await obtenerJid(m, conn)

    if (!jid) return

    // Segunda comprobación de juegos.

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    const u = jugador(m.chat, jid)

    const total =
        u.victorias + u.errores

    const precision = total

        ? Math.round(
            u.victorias / total * 100
        )

        : 0

    const pos = clasificacion(m.chat)
        .findIndex(([id]) => id === jid) + 1

    return enviar(
        conn,
        m,
        `╭━━〔 👤 *PERFIL TRIVIA* 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃ ${rango(u.puntos)}
┃
┃ 🏅 Posición: *${pos || 'Sin posición'}*
┃ 💎 Puntos: *${u.puntos}*
┃ 🏆 Victorias: *${u.victorias}*
┃ ❌ Errores: *${u.errores}*
┃ 🎯 Precisión: *${precision}%*
┃ 🔥 Racha: *${u.racha}*
┃ ⚡ Mejor racha: *${u.mejorRacha}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mastermind Edition`,
        [jid]
    )
}

// ============================================================
// 💡 SISTEMA DE PISTAS
// ============================================================

async function pista(m, conn) {

    const game = memoria.partidas.get(m.chat)

    if (!game || Date.now() >= game.fin) {

        return reaccionar(conn, m, '❌')
    }

    if (game.pistaUsada) {

        return reaccionar(conn, m, '💡')
    }

    if (
        Date.now() - game.inicio <
        CONFIG.esperaPista
    ) {

        return reaccionar(conn, m, '⏳')
    }

    game.pistaUsada = true

    // Eliminar dos respuestas incorrectas.

    const incorrectas = [0, 1, 2, 3]

        .filter(i => i !== game.indice)

    const eliminadas = mezclar(incorrectas)
        .slice(0, 2)

    game.eliminadas = new Set(eliminadas)
    const lista = game.opciones.map(
        (o, i) => eliminadas.includes(i)

            ? `┃ ${i + 1}. ~${o}~ ❌`

            : `┃ ${i + 1}. *${o}*`

    ).join('\n')

    try {

        const msg = await enviar(
            conn,
            m,
            `╭━━〔 💡 *PISTA DESBLOQUEADA* 〕━━╮
┃
┃ ❓ ${game.pregunta.pregunta}
┃
┃ Se eliminaron dos opciones.
┃
${lista}
┃
┃ 💎 Puntos base reducidos al 50%.
┃
┃ 💬 Respondé citando esta pista
┃ o la pregunta original.
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
        )

        if (
            msg &&
            msg.key &&
            msg.key.id &&
            memoria.partidas.get(m.chat) === game
        ) {

            game.ids.add(
                String(msg.key.id)
            )
        }

    } catch (error) {

        if (memoria.partidas.get(m.chat) === game) {

            game.pistaUsada = false
            game.eliminadas = new Set()
        }
    }
}

// ============================================================
// 📊 ESTADO DE LA PARTIDA
// ============================================================

async function estado(m, conn) {

    const game = memoria.partidas.get(m.chat)

    if (!game) {

        return reaccionar(conn, m, '❌')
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
        `╭━━〔 📊 *TRIVIA ACTUAL* 〕━━╮
┃
┃ ${CATEGORIAS[game.pregunta.categoria]}
┃ ${game.nivel.emoji} Nivel: ${game.nivel.nombre}
┃
┃ ⏱️ ${segundos}s restantes
┃ 🎯 Intentos: ${game.intentos}
┃ 💡 Pista: ${game.pistaUsada ? 'Utilizada' : 'Disponible'}
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
    )
}

// ============================================================
// 🎮 INICIAR PARTIDA
// ============================================================

async function iniciar(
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

        return reaccionar(conn, m, '⏳')
    }

    // Bloqueo de inicios simultáneos.
    // Identificador único para evitar recuperar
    // partidas que ya fueron canceladas.

    const token = {}

    memoria.iniciando.set(m.chat, token)

    let game

    try {

        const p = elegir(
            m.chat,
            categoria,
            nivel
        )

        if (!p) {

            return enviar(
                conn,
                m,
                '⚠️ No hay preguntas para ese modo.'
            )
        }

        const g = grupo(m.chat)

        const datos = CONFIG.niveles[p.nivel]

        const opciones = mezclar(
            [p.respuesta].concat(p.alternativas)
        )

        const indice = opciones.indexOf(
            p.respuesta
        )

        const lista = opciones.map(
            (o, i) => `┃ ${i + 1}️⃣ ${o}`
        ).join('\n')

        // ====================================================
        // 📤 ENVIAR PREGUNTA
        // ====================================================

        const msg = await enviar(
            conn,
            m,
            `╭━━〔 🧠 *TRIVIA WORLD* 〕━━╮
┃
┃ ${CATEGORIAS[p.categoria]}
┃ ${datos.emoji} Nivel: *${datos.nombre}*
┃
┃ ❓ *${p.pregunta}*
┃
┣━━〔 🔢 *OPCIONES* 〕
┃
${lista}
┃
┣━━━━━━━━━━━━━━━━━━━━
┃
┃ ⏱️ Tiempo: *${datos.tiempo}s*
┃ 💎 Recompensa: *${datos.puntos} puntos*
┃
┃ 💬 Citá este mensaje y respondé
┃ con el número, letra A-D o texto.
┃
┃ 💡 ${prefijo}trivia pista
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mastermind Edition`
        )

        if (
            !msg ||
            !msg.key ||
            !msg.key.id
        ) {

            throw new Error('Mensaje sin ID')
        }

        // Comprobar que no se canceló el inicio.

        if (
            memoria.iniciando.get(m.chat) !== token
        ) return

        // Segunda comprobación de juegos.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        const ahora = Date.now()

        game = {
            pregunta: p,
            opciones,
            indice,
            nivel: datos,

            ids: new Set([
                String(msg.key.id)
            ]),

            inicio: ahora,

            fin:
                ahora + datos.tiempo * 1000,

            intentos: 0,

            pistaUsada: false,
            eliminadas: new Set(),
            vistos: new Set(),

            errores: new Map(),

            ultimaReaccion: 0,

            timeout: null
        }

        memoria.partidas.set(
            m.chat,
            game
        )

        g.partidas++

        // ====================================================
        // ⏰ TEMPORIZADOR
        // ====================================================

        game.timeout = setTimeout(async () => {

            // Cerrar antes de enviar cualquier resultado.

            if (
                !cerrar(m.chat, game) ||
                !juegosActivos(m.chat)
            ) return

            try {

                await conn.sendMessage(
                    m.chat,
                    {
                        text:
`╭━━〔 ⏰ *TIEMPO AGOTADO* 〕━━╮
┃
┃ ❓ ${p.pregunta}
┃
┃ ✅ Respuesta: *${p.respuesta}*
┃ 🔢 Opción: *${indice + 1}*
┃ 🎯 Intentos: ${game.intentos}
┃
┃ 💎 Nadie ganó puntos.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`
                    },
                    {
                        quoted: msg
                    }
                )

            } catch (error) {}

        }, datos.tiempo * 1000)

        if (
            typeof game.timeout.unref === 'function'
        ) {

            game.timeout.unref()
        }

    } catch (error) {

        if (game) {

            cerrar(m.chat, game)
        }

        if (
            memoria.iniciando.get(m.chat) !== token
        ) return

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        await reaccionar(conn, m, '⚠️')

    } finally {

        // No eliminar el bloqueo de una partida posterior.

        if (
            memoria.iniciando.get(m.chat) === token
        ) {

            memoria.iniciando.delete(m.chat)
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

    const prefijo = usedPrefix || '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // Todos los comandos respetan la configuración.
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    const opcion = normalizar(text || '')

    try {

        // ====================================================
        // 📋 MENÚ PRINCIPAL
        // ====================================================

        if (
            normalizar(command) === 'menutrivia' ||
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
                menu(prefijo)
            )
        }

        // ====================================================
        // 🏆 ESTADÍSTICAS
        // ====================================================

        if (
            ['ranking', 'top', 'tabla'].includes(opcion)
        ) {

            return await ranking(m, conn)
        }

        if (
            ['perfil', 'stats', 'puntos'].includes(opcion)
        ) {

            return await perfil(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 💡 PISTA Y ESTADO
        // ====================================================

        if (
            ['pista', 'hint'].includes(opcion)
        ) {

            return await pista(m, conn)
        }

        if (
            ['estado', 'partida'].includes(opcion)
        ) {

            return await estado(m, conn)
        }

        // ====================================================
        // 🛑 CANCELAR PARTIDA
        // Solo administradores y owners.
        // ====================================================

        if (
            ['cancelar', 'stop', 'terminar'].includes(opcion)
        ) {

            if (!isAdmin && !isOwner && !isROwner) {

                return reaccionar(
                    conn,
                    m,
                    '🔒'
                )
            }

            const game = memoria.partidas.get(m.chat)

            if (
                !game &&
                !memoria.iniciando.has(m.chat)
            ) {

                return reaccionar(
                    conn,
                    m,
                    '❌'
                )
            }

            cancelarJuego(m.chat)

            return await enviar(
                conn,
                m,
                '🛑 *Trivia cancelada por la administración.*'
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
                'mundial'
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
                        menu(prefijo)
                    )
                }
            }
        }

        return await iniciar(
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

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS
    // No enviar avisos por mensajes normales.
    // Cancelar partidas silenciosamente.
    // ========================================================

    if (!juegosActivos(m.chat)) {

        cancelarJuego(m.chat)

        return
    }

    if (!game) return

    if (Date.now() >= game.fin) return

    // ========================================================
    // 📌 COMPROBAR MENSAJE CITADO
    // ========================================================

    const citado = obtenerCitado(m)

    if (
        !citado ||
        !game.ids.has(String(citado))
    ) return

    const texto = String(m.text).trim()

    if (!texto || texto.length > 120) return

    // Ignorar comandos, pero permitir respuestas
    // válidas como .pdf.

    if (
        /^[.!/#]/.test(texto) &&
        !game.opciones.some(
            o => normalizar(o) === normalizar(texto)
        )
    ) return

    const respuesta = normalizar(texto)

    let correcta
    let opcionElegida = -1

    // ========================================================
    // 🔢 RESPUESTAS NUMÉRICAS
    // ========================================================

    if (/^[1-4]$/.test(respuesta)) {

        opcionElegida = Number(respuesta) - 1
        correcta = opcionElegida === game.indice

    // ========================================================
    // 🔤 RESPUESTAS A, B, C Y D
    // ========================================================

    } else if (
        /^[a-d]$/.test(respuesta) &&
        !game.opciones.some(
            o => normalizar(o) === respuesta
        )
    ) {

        opcionElegida = 'abcd'.indexOf(respuesta)
        correcta = opcionElegida === game.indice

    // ========================================================
    // 📝 RESPUESTAS POR TEXTO
    // ========================================================

    } else {

        opcionElegida = game.opciones.findIndex(o => normalizar(o) === respuesta.replace(/^respuesta\s+/, ''))
        correcta = opcionElegida === game.indice
    }

    // ========================================================
    // 👤 OBTENER IDENTIDAD PN Y LID
    // ========================================================

    if (game.eliminadas?.has(opcionElegida)) return
    const jid = await obtenerJid(m, conn)

    // Verificar nuevamente después de decodificar el JID.

    if (
        !jid ||
        memoria.partidas.get(m.chat) !== game ||
        Date.now() >= game.fin ||
        !juegosActivos(m.chat)
    ) return

    try {

        const idMensaje = m.key?.id
        if (!(game.vistos instanceof Set)) game.vistos = new Set()
        if (idMensaje && game.vistos.has(idMensaje)) return
        if (idMensaje) game.vistos.add(idMensaje)
        const u = jugador(m.chat, jid)

        // ====================================================
        // ❌ RESPUESTA INCORRECTA — ANTISPAM
        // ====================================================

        if (!correcta) {

            const ahora = Date.now()

            if (
                ahora - (game.errores.get(jid) || 0) <
                CONFIG.cooldownError
            ) return

            game.errores.set(
                jid,
                ahora
            )

            game.intentos++

            u.errores++

            u.racha = 0

            // Evitar demasiadas reacciones en el grupo.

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
                        '😅',
                        '🙈'
                    ])
                )
            }

            return
        }

        // ====================================================
        // 🏆 RESPUESTA CORRECTA
        // Cerrar antes de enviar para evitar dos ganadores.
        // ====================================================

        if (!cerrar(m.chat, game)) return

        game.intentos++

        u.victorias++

        u.racha++

        u.mejorRacha = Math.max(
            u.mejorRacha,
            u.racha
        )

        // ====================================================
        // 💎 CALCULAR PUNTOS
        // ====================================================

        const segundos = Math.max(
            0,
            (Date.now() - game.inicio) / 1000
        )

        const base = game.pistaUsada

            ? Math.floor(game.nivel.puntos / 2)

            : game.nivel.puntos

        // Bonus por responder en cinco segundos o menos.

        const rapidez =
            segundos <= 5 ? 5 : 0

        // Bonus desde tres aciertos sin errores.

        const bonus =
            u.racha >= 3

                ? Math.min(u.racha * 2, 20)

                : 0

        const puntos =
            base +
            rapidez +
            bonus

        u.puntos += puntos

        grupo(m.chat).acertadas++

        // ====================================================
        // 🎉 RESULTADO ALEATORIO
        // ====================================================

        const titulo = azar([
            '🎉 ¡RESPUESTA CORRECTA!',
            '🏆 ¡VICTORIA MUNDIAL!',
            '🔥 ¡MENTE BRILLANTE!',
            '🧠 ¡SOS UN CRACK!'
        ])

        // ====================================================
        // 📤 ENVIAR RESULTADO CON MENCIÓN REAL
        // ====================================================

        await enviar(
            conn,
            m,
            `╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃ ${CATEGORIAS[game.pregunta.categoria]}
┃
┃ ✅ Respuesta: *${game.pregunta.respuesta}*
┃
┃ ⏱️ Tiempo: ${segundos.toFixed(1)}s
┃ 🎯 Intentos: ${game.intentos}
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 💎 Puntos base: +${base}
┃ ⚡ Rapidez: +${rapidez}
┃ 🔥 Bonus de racha: +${bonus}
┃ 💡 Pista: ${game.pistaUsada ? 'Utilizada' : 'No utilizada'}
┃
┃ 🏆 Ganaste: *+${puntos} puntos*
┃ 💰 Total: *${u.puntos} puntos*
┃ 🔥 Racha: ${u.racha}
┃
┃ ${rango(u.puntos)}
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Mastermind Edition`,
            [jid]
        )

        await reaccionar(
            conn,
            m,
            '🏆'
        )

    } catch (error) {

        // Sin mensajes adicionales.
        // Sin registros de consola.
        // La partida permanece cerrada si falla el envío.
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'trivia',
    'trivia menu',
    'trivia jugar',
    'trivia facil',
    'trivia normal',
    'trivia dificil',
    'trivia ciencia',
    'trivia geografia',
    'trivia historia',
    'trivia deportes',
    'trivia tecnologia',
    'trivia cultura',
    'trivia matematica',
    'trivia uruguay',
    'trivia ranking',
    'trivia perfil',
    'trivia pista',
    'trivia estado',
    'trivia cancelar'
]

handler.tags = ['juegos']

handler.command =
    /^(trivia|trivias|menutrivia|quiz|mundialtrivia)$/i

handler.group = true

export default handler
