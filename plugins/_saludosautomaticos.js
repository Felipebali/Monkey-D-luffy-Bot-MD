
// 📂 plugins/_saludos-automaticos.js
// ============================================================
// 🤖 WHATSAPP-BOT
// 💌 SALUDOS AUTOMÁTICOS ULTRA V2.1
// NOTAGALL SYNC EDITION
//
// ✅ 90 mensajes diferentes
// ✅ Mensajes sin repetir
// ✅ Vinculado a .notagall
// ✅ Compatible con TagAll, Tag y HT
// ✅ Menciones ocultas filtradas
// ✅ Compatibilidad PN / LID
// ✅ Horarios de Uruguay
// ✅ Configuración permanente
// ✅ Exclusivo para owners
// 🚫 Sin privados
// 🚫 Sin spam en consola
// 🚫 Sin paquetes adicionales
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WhatsApp-Bot',
    creador: 'Anónimo🐼',
    version: '2.1 ULTRA',

    archivo: './database/saludos-automaticos.json',

    zonaHoraria: 'America/Montevideo',

    intervalo: 30000,
    timeoutMetadata: 5000,
    timeoutIdentidad: 1200,
    tiempoMaxIdentidades: 12000,
    timeoutEnvio: 60000,
    workers: 8,

    ventanaEnvio: 5,

    horarios: {
        manana: '08:00',
        tarde: '15:00',
        noche: '23:00'
    }
}

// Misma base de datos que .tagall, .tag y .ht.

const DB_FILE = path.join(
    './database',
    'notagall.json'
)

const TIPOS = [
    'manana',
    'tarde',
    'noche'
]

const NOMBRES = {
    manana: '🌅 Buenos días',
    tarde: '🌻 Buenas tardes',
    noche: '🌙 Buenas noches'
}

// ============================================================
// 🌅 BUENOS DÍAS — 30 MENSAJES
// ============================================================

const MANANA = [

    '🌅 ¡Muy buenos días, personitas hermosas! Que hoy les sobren motivos para sonreír y nunca les falten ganas de salir adelante. 🩷',

    '☀️ Arriba, familia hermosa. Un nuevo día significa una nueva oportunidad para ser felices. ¡Que tengan una jornada maravillosa!',

    '🧸 Buenos días, gente linda. Espero que hayan descansado y que hoy reciban todo el cariño que merecen. ❤️',

    '🌻 Que este día llegue cargado de buenas noticias, abrazos sinceros y momentos inolvidables. ¡Buenos días!',

    '☕ Buenos días, manga de dormilones. ¡Arriba que el mate no se prepara solo! 😂🧉',

    '🩷 Que nunca les falte una razón para sonreír, una persona que los quiera y un sueño por cumplir. ¡Hermoso día!',

    '🌈 Hoy puede ser un gran día. No permitan que un mal momento les arruine todas las cosas lindas que están por venir.',

    '🐼 Buenos días, mis personitas favoritas. Les mando un abrazo enorme y las mejores energías para hoy.',

    '✨ Despierten con ganas de comerse el mundo. Cada pequeño paso cuenta, incluso cuando parece insignificante.',

    '🌷 Que hoy la vida los sorprenda con algo bonito que no estaban esperando. ¡Muy buenos días!',

    '☀️ Buenos días, familia. Recuerden que no necesitan tener todo resuelto para comenzar un hermoso día.',

    '🫂 Para quienes hoy tengan un día difícil: les mando un abrazo enorme y mucha fuerza. ¡Ustedes pueden!',

    '💗 Buenos días. Que todo lo bueno que desean para los demás también encuentre el camino hacia ustedes.',

    '🧉 Buen día, gurises. Que no falte el mate, la buena onda ni las ganas de meterle para adelante.',

    '🌸 Hoy es una página nueva. Escriban algo que mañana les haga sonreír.',

    '🌅 Despertar es otra oportunidad para disfrutar, aprender y compartir. ¡Aprovechen este hermoso día!',

    '💫 Que hoy encuentren tranquilidad en medio del ruido y felicidad en las pequeñas cosas.',

    '❤️ Buenos días a todos los que hacen de este grupo un lugar especial. ¡Se los quiere muchísimo!',

    '🐻 Les deseo un día lleno de paz, cariño y momentos que les abracen el corazón.',

    '☀️ Arriba esas caritas lindas. El mundo necesita un poquito de sus sonrisas.',

    '🌻 No importa cómo terminó ayer. Hoy tienen una nueva oportunidad para empezar de nuevo.',

    '💖 Buenos días, preciosuras. Espero que hoy todo les salga mejor de lo que imaginan.',

    '😂 Buenos días, grupo. Reporten quién ya está despierto y quién sigue negociando con la almohada.',

    '🦋 Que este día les recuerde lo valioso que es disfrutar cada pequeño instante.',

    '🌞 Que tengan una jornada tranquila, productiva y llena de personas que les hagan bien.',

    '🤍 Buenos días. No se olviden de cuidarse, comer bien, descansar y regalarse un poquito de tiempo.',

    '🧸 Un abrazo virtual para cada integrante de este grupo. ¡Que tengan un día precioso!',

    '🌷 Que hoy reciban mensajes lindos, noticias buenas y mucho amor del sincero.',

    '💪 Vamos arriba, gente. Un día más para luchar por nuestros sueños y disfrutar del camino.',

    '🐼 Su bot favorito les desea una mañana hermosa. Pórtense bien, o por lo menos disimulen. 😂❤️'
]

// ============================================================
// 🌻 BUENAS TARDES — 30 MENSAJES
// ============================================================

const TARDE = [

    '🌻 ¡Muy buenas tardes, familia hermosa! Espero que estén teniendo un día precioso. Les mando un abrazo enorme. 🩷',

    '☀️ Buenas tardes, personitas lindas. No se olviden de regalarse un momento para descansar y disfrutar.',

    '🧉 Hora de unos mates y buena compañía. ¡Que tengan una tarde espectacular, gurises!',

    '💗 Si nadie se los dijo hoy, espero que estén bien y que la vida les regale algo bonito esta tarde.',

    '🌈 Todavía queda mucho día para que sucedan cosas maravillosas. ¡No pierdan la sonrisa!',

    '🧸 Buenas tardes, gente hermosa. Espero que hayan comido rico y estén pasando un lindo día.',

    '🌷 Que esta tarde les traiga tranquilidad, buenas conversaciones y momentos felices.',

    '😂 Buenas tardes, manga de desaparecidos. ¿Siguen vivos o los secuestró la siesta?',

    '❤️ Un recordatorio: merecen rodearse de personas que les den paz y cariño sincero.',

    '🌸 Que las preocupaciones se hagan pequeñas y las alegrías cada vez más grandes. ¡Linda tarde!',

    '🐼 Su bot favorito pasó a desearles una tarde hermosa. No se olviden de tomar agua y sonreír.',

    '✨ No todos los días tienen que ser perfectos. A veces, una tarde tranquila es más que suficiente.',

    '🫂 Les mando un abrazo a quienes estén trabajando, estudiando o simplemente intentando llegar al final del día.',

    '💖 Buenas tardes, preciosuras. Espero que todo lo que queda del día esté lleno de buenas energías.',

    '☕ Una pausa, un matecito y una sonrisa. A veces la felicidad está en las cosas más sencillas.',

    '🌻 Que hoy encuentren tiempo para hacer algo que realmente disfruten.',

    '🦋 Buenas tardes. Que nunca les falten sueños, amistades sinceras y ganas de seguir adelante.',

    '💫 Si la mañana no fue buena, todavía tienen la oportunidad de hacer que la tarde sea diferente.',

    '🩷 Espero que esta tarde alguien les saque una sonrisa inesperada. ¡Se lo merecen!',

    '🌞 Buenas tardes a todos los que mantienen vivo este hermoso grupo con sus ocurrencias.',

    '😂 Hora de la siesta. El que esté trabajando tiene permiso imaginario para dormir cinco minutos.',

    '🤍 Que esta tarde les permita dejar atrás el estrés y disfrutar de las pequeñas alegrías.',

    '🌷 No olviden que descansar también forma parte de avanzar. ¡Cuídense mucho!',

    '🧸 Buenas tardes, familia. Que estén rodeados de buena gente y momentos que valgan la pena.',

    '💪 Vamos arriba, que ya pasamos buena parte del día. ¡Un último esfuerzo y a descansar!',

    '🌈 Espero que esta tarde esté llena de colores, sonrisas y buenas noticias.',

    '❤️ Gracias por formar parte de este grupo. Cada uno aporta algo especial.',

    '☀️ Buenas tardes, gente linda. Que sus planes salgan bien y sus preocupaciones encuentren solución.',

    '🧉 Que nunca falte un mate, una charla sincera y alguien con quien compartir una buena risa.',

    '🐼 El bot les manda un abrazo grupal. No sean malos entre ustedes y disfruten la tarde. 😂🩷'
]

// ============================================================
// 🌙 BUENAS NOCHES — 30 MENSAJES
// ============================================================

const NOCHE = [

    '🌙 Buenas noches, familia hermosa. Que descansen, que sus preocupaciones se queden en el día de hoy y que mañana despierten con nuevas fuerzas. 🩷🧸',

    '✨ Que tengan dulces sueños, personitas lindas. Espero que mañana la vida los sorprenda con algo maravilloso.',

    '🧸 Buenas noches. Les mando un abrazo enorme y todo el cariño del mundo. Descansen mucho.',

    '💗 Que esta noche les regale la tranquilidad que necesitan y el descanso que merecen.',

    '🌌 Cierren los ojitos y dejen que el cansancio del día se vaya. Mañana será una nueva oportunidad.',

    '🐼 Su bot favorito les desea buenas noches. A dormir, manga de noctámbulos. 😂',

    '🤍 Espero que hoy hayan encontrado al menos un motivo para sonreír. Que tengan una noche preciosa.',

    '🌙 No se lleven las preocupaciones a la almohada. Regálense unas horas de tranquilidad.',

    '❤️ Buenas noches, gente hermosa. Nunca olviden lo importante que es cuidar de ustedes mismos.',

    '⭐ Que las estrellas iluminen sus sueños y que mañana despierten con una sonrisa.',

    '🫂 Un abrazo enorme para quienes tuvieron un día complicado. Espero que mañana sea más amable con ustedes.',

    '🌷 Que esta noche les permita descansar el cuerpo y también la mente.',

    '😂 Buenas noches, grupo. Dejen el celular, que mañana van a andar con cara de lunes.',

    '💖 Dulces sueños, preciosuras. Que nunca les falte cariño sincero ni personas que los hagan felices.',

    '🌙 Hoy hicieron lo que pudieron. Ahora es momento de descansar y recuperar energías.',

    '🦋 Que mañana encuentren nuevas razones para sonreír y seguir luchando por sus sueños.',

    '🧸 Buenas noches, familia. Espero que sus almohadas estén fresquitas y sus sueños sean hermosos.',

    '✨ Que el silencio de la noche les traiga paz y que el amanecer les regale esperanza.',

    '🩷 Les deseo una noche llena de tranquilidad, descanso y sueños bonitos.',

    '🌌 No importa si hoy fue difícil. Mañana podrán intentarlo nuevamente. Descansen.',

    '🐻 Un abrazo de buenas noches para cada integrante de este grupo. ¡Se los quiere mucho!',

    '⭐ Que todo lo que hoy les preocupó encuentre una solución y que mañana sea un día mejor.',

    '🧉 Buenas noches, gurises. Guarden el mate, apaguen las luces y descansen esas cabecitas.',

    '❤️ Espero que se duerman sabiendo que hay personas que valoran su presencia.',

    '🌙 Que esta noche esté llena de calma y que mañana comiencen el día con nuevas energías.',

    '💫 Cada día deja algo para aprender. Agradezcan lo bueno y permitan que lo demás quede atrás.',

    '🤍 Buenas noches a quienes todavía están trabajando o estudiando. Espero que pronto puedan descansar.',

    '😂 Se terminó el horario de hacer macanas. Mañana seguimos. ¡Buenas noches, familia!',

    '🌷 Que sus sueños sean tan lindos como los momentos que desean vivir.',

    '🐼 El bot se despide por hoy. Descansen, cuídense mucho y nunca olviden regalarse una sonrisa. 🩷🌙'
]

const MENSAJES = {
    manana: MANANA,
    tarde: TARDE,
    noche: NOCHE
}

// ============================================================
// 🛠️ UTILIDADES
// ============================================================

function normalizar(texto) {

    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

function esperar(ms) {

    return new Promise(
        resolve => setTimeout(resolve, ms)
    )
}

function objetoValido(valor) {

    return valor &&
        typeof valor === 'object' &&
        !Array.isArray(valor)
}

function horarioValido(hora) {

    return /^([01]\d|2[0-3]):[0-5]\d$/
        .test(String(hora || ''))
}

// ============================================================
// 💾 BASE DE DATOS DE SALUDOS
// ============================================================

fs.mkdirSync(
    path.dirname(CONFIG.archivo),
    {
        recursive: true
    }
)

function cargarBase() {

    if (!fs.existsSync(CONFIG.archivo)) {

        return {
            version: 2,
            grupos: {}
        }
    }

    const datos = JSON.parse(

        fs.readFileSync(
            CONFIG.archivo,
            'utf8'
        )
    )

    if (
        !datos ||
        !objetoValido(datos.grupos)
    ) {

        throw new Error(
            'Base de saludos inválida'
        )
    }

    datos.version = 2

    return datos
}

const database = cargarBase()

// ============================================================
// 💾 GUARDAR CONFIGURACIÓN
// ============================================================

function guardarBase() {

    const temporal =
        CONFIG.archivo + '.tmp'

    fs.writeFileSync(

        temporal,

        JSON.stringify(
            database,
            null,
            2
        ),

        {
            encoding: 'utf8',
            mode: 0o600
        }
    )

    fs.renameSync(
        temporal,
        CONFIG.archivo
    )
}

// ============================================================
// 👥 CONFIGURACIÓN POR GRUPO
// ============================================================

function obtenerGrupo(jid) {

    if (!objetoValido(database.grupos[jid])) {

        database.grupos[jid] = {

            activo: false,

            manana: true,
            tarde: true,
            noche: true,

            horarios: {
                ...CONFIG.horarios
            },

            usados: {
                manana: [],
                tarde: [],
                noche: []
            },

            ultimoEnvio: {
                manana: null,
                tarde: null,
                noche: null
            }
        }
    }

    const grupo = database.grupos[jid]

    if (typeof grupo.activo !== 'boolean') {

        grupo.activo = false
    }

    if (!objetoValido(grupo.horarios)) {

        grupo.horarios = {
            ...CONFIG.horarios
        }
    }

    if (!objetoValido(grupo.usados)) {

        grupo.usados = {}
    }

    if (!objetoValido(grupo.ultimoEnvio)) {

        grupo.ultimoEnvio = {}
    }

    for (const tipo of TIPOS) {

        if (typeof grupo[tipo] !== 'boolean') {

            grupo[tipo] = true
        }

        if (!horarioValido(grupo.horarios[tipo])) {

            grupo.horarios[tipo] =
                CONFIG.horarios[tipo]
        }

        if (!Array.isArray(grupo.usados[tipo])) {

            grupo.usados[tipo] = []
        }

        if (!grupo.ultimoEnvio[tipo]) {

            grupo.ultimoEnvio[tipo] = null
        }
    }

    return grupo
}

// ============================================================
// 🇺🇾 HORARIO DE URUGUAY
// ============================================================

function obtenerHora() {

    const partes = new Intl.DateTimeFormat(

        'en-GB',

        {
            timeZone: CONFIG.zonaHoraria,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
        }

    ).formatToParts(new Date())

    const valores = {}

    for (const parte of partes) {

        valores[parte.type] = parte.value
    }

    return {

        fecha:
            valores.year + '-' +
            valores.month + '-' +
            valores.day,

        hora:
            valores.hour + ':' +
            valores.minute
    }
}

function minutos(hora) {

    const partes = hora.split(':')

    return (
        Number(partes[0]) * 60 +
        Number(partes[1])
    )
}

// ============================================================
// 🎲 MENSAJES ALEATORIOS SIN REPETIR
// ============================================================

function elegirMensaje(grupo, tipo) {

    const lista = MENSAJES[tipo]

    let usados = grupo.usados[tipo]

    if (!Array.isArray(usados)) {

        usados = []
    }

    usados = [...new Set(usados)]
        .filter(indice =>

            Number.isInteger(indice) &&
            indice >= 0 &&
            indice < lista.length
        )

    const ultimo =
        usados[usados.length - 1]

    // Reiniciar cuando se utilizaron todos.

    if (usados.length >= lista.length) {

        usados = []
    }

    let disponibles = lista

        .map((_, indice) => indice)

        .filter(
            indice => !usados.includes(indice)
        )

    // Evitar repetir el último mensaje
    // al comenzar un nuevo ciclo.

    if (
        usados.length === 0 &&
        disponibles.length > 1
    ) {

        disponibles = disponibles.filter(

            indice => indice !== ultimo
        )
    }

    const indice = disponibles[

        Math.floor(
            Math.random() * disponibles.length
        )
    ]

    usados.push(indice)

    grupo.usados[tipo] = usados

    return lista[indice]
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
// 🆔 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizarJid(
    valor,
    tipo = 's.whatsapp.net'
) {

    if (typeof valor !== 'string') return ''

    let jid = valor
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid =
            jid.replace(/^\+/, '') +
            '@' +
            tipo
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)

        ? jid

        : ''
}

// ============================================================
// 👥 ELIMINAR IDENTIDADES DUPLICADAS
// ============================================================

function unicos(...valores) {

    return [...new Set(

        valores
            .flat(Infinity)
            .map(j => normalizarJid(j))
            .filter(Boolean)
    )]
}

function idsParticipante(p = {}) {

    return unicos(
        p.id,
        p.jid,
        normalizarJid(p.lid, 'lid'),
        p.phoneNumber,
        p.pn,
        p.participant,
        p.participantAlt
    )
}

const tienePN = lista => lista.some(

    j => j.endsWith('@s.whatsapp.net')
)

const tieneLID = lista => lista.some(

    j => j.endsWith('@lid')
)

// ============================================================
// 🔕 BASE DE DATOS COMPARTIDA CON NOTAGALL
//
// Usa database/notagall.json.
// No crea otra base.
// No modifica las preferencias existentes.
// ============================================================

function leerNoTagAll() {

    const raw = fs.readFileSync(
        DB_FILE,
        'utf8'
    )

    const data = JSON.parse(raw)

    if (
        !data ||
        !Array.isArray(data.usuarios)
    ) {

        throw new Error(
            'NoTagAll inválido'
        )
    }

    const excluidos = data.usuarios.map(u => {

        if (

            !u ||

            !Array.isArray(u.ids) ||

            !u.ids.length ||

            u.ids.some(j => !normalizarJid(j))

        ) {

            throw new Error(
                'Identidades inválidas'
            )
        }

        return unicos(u.ids)
    })

    return {
        raw,
        excluidos
    }
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES ALTERNATIVAS
// ============================================================

async function resolverIds(
    conn,
    lista,
    limite
) {

    if (

        !lista.length ||

        (
            tienePN(lista) &&
            tieneLID(lista)
        )

    ) {

        return lista
    }

    const jid = lista[0]

    const lid = jid.endsWith('@lid')

    const metodo = lid

        ? 'getPNForLID'

        : 'getLIDForPN'

    const mapping =
        conn.signalRepository?.lidMapping

    const ms = Math.min(

        CONFIG.timeoutIdentidad,

        limite - Date.now()
    )

    if (

        !mapping ||

        typeof mapping[metodo] !== 'function' ||

        ms <= 0

    ) {

        return lista
    }

    try {

        const alt = await conTimeout(

            () => mapping[metodo](jid),

            ms
        )

        return unicos(

            lista,

            normalizarJid(
                alt,
                lid ? 's.whatsapp.net' : 'lid'
            )
        )

    } catch {

        return lista
    }
}

// ============================================================
// ⚡ PROCESAMIENTO EN PARALELO
// ============================================================

async function procesar(lista, fn) {

    let cursor = 0

    const resultados =
        new Array(lista.length)

    await Promise.all(

        Array.from(

            {
                length: Math.min(
                    CONFIG.workers,
                    lista.length
                )
            },

            async () => {

                while (cursor < lista.length) {

                    const i = cursor++

                    resultados[i] =
                        await fn(lista[i])
                }
            }
        )
    )

    return resultados
}

// ============================================================
// 🛡️ FILTRAR PARTICIPANTES RESPETANDO NOTAGALL
// ============================================================

async function filtrarUsuarios(
    conn,
    participantes,
    excluidos
) {

    const limite =
        Date.now() +
        CONFIG.tiempoMaxIdentidades

    const miembros =
        participantes.filter(Boolean)

    const listas = [

        idsParticipante(
            conn.user || {}
        ),

        ...excluidos,

        ...miembros.map(idsParticipante)
    ]

    const resueltas = await procesar(

        listas,

        lista => resolverIds(
            conn,
            lista,
            limite
        )
    )

    // ========================================================
    // 🔗 VINCULAR IDENTIDADES PN / LID
    // ========================================================

    const enlaces = new Map()

    for (const lista of resueltas) {

        for (const jid of lista) {

            if (!enlaces.has(jid)) {

                enlaces.set(
                    jid,
                    new Set()
                )
            }

            for (const otro of lista) {

                enlaces.get(jid).add(otro)
            }
        }
    }

    function ampliar(lista) {

        const conjunto =
            new Set(lista)

        for (const jid of conjunto) {

            for (
                const otro of
                enlaces.get(jid) || []
            ) {

                conjunto.add(otro)
            }
        }

        return [...conjunto]
    }

    // ========================================================
    // 🤖 IDENTIFICAR AL BOT
    // ========================================================

    const bot = ampliar(
        resueltas[0]
    )

    if (!bot.length) {

        throw new Error(
            'Identidad del bot no disponible'
        )
    }

    // ========================================================
    // 🔕 IDENTIFICAR USUARIOS CON NOTAGALL
    // ========================================================

    const protegidos = resueltas

        .slice(
            1,
            1 + excluidos.length
        )

        .map(ampliar)

    const bloqueados = new Set([

        ...bot,

        ...protegidos.flat()
    ])

    // Ante identidades incompletas,
    // evitar menciones dudosas.

    const referencias = [

        bot,

        ...protegidos
    ]

    const requierePN = referencias.some(

        lista => !tieneLID(lista)
    )

    const requiereLID = referencias.some(

        lista => !tienePN(lista)
    )

    const vistos = new Set()

    const menciones = []

    // ========================================================
    // 👥 FILTRAR MENCIONES
    // ========================================================

    for (
        let i = 0;
        i < miembros.length;
        i++
    ) {

        const lista = ampliar(

            resueltas[
                1 + excluidos.length + i
            ]
        )

        const jid =

            normalizarJid(miembros[i].id) ||

            lista[0]

        if (!jid) continue

        // Excluir al bot, usuarios protegidos
        // y participantes duplicados.

        if (

            lista.some(

                j =>
                    bloqueados.has(j) ||
                    vistos.has(j)
            )

        ) continue

        // Si no se puede verificar una identidad,
        // no arriesgar una mención.

        if (

            (requierePN && !tienePN(lista)) ||

            (requiereLID && !tieneLID(lista))

        ) continue

        lista.forEach(

            j => vistos.add(j)
        )

        menciones.push(jid)
    }

    return menciones
}

// ============================================================
// 👻 OBTENER MENCIONES OCULTAS FILTRADAS
// ============================================================

async function obtenerMenciones(conn, jid) {

    const db = leerNoTagAll()

    const metadata = await conTimeout(

        () => conn.groupMetadata(jid),

        CONFIG.timeoutMetadata
    )

    if (!Array.isArray(metadata?.participants)) {

        throw new Error(
            'Participantes no disponibles'
        )
    }

    const menciones = await filtrarUsuarios(

        conn,

        metadata.participants,

        db.excluidos
    )

    return {

        raw: db.raw,

        menciones
    }
}

// ============================================================
// 🔄 COMPROBAR PREFERENCIAS ANTES DE ENVIAR
//
// Si .notagall cambia durante el procesamiento,
// el saludo se envía sin menciones.
// ============================================================

function mencionesVigentes(snapshot) {

    if (!snapshot) return []

    try {

        return fs.readFileSync(

            DB_FILE,

            'utf8'

        ) === snapshot.raw

            ? snapshot.menciones

            : []

    } catch {

        return []
    }
}

// ============================================================
// 💌 DISEÑO DE LOS MENSAJES
// ============================================================

function formato(tipo, mensaje) {

    const encabezados = {

        manana: '🌅 𝐁𝐔𝐄𝐍𝐎𝐒 𝐃Í𝐀𝐒',

        tarde: '🌻 𝐁𝐔𝐄𝐍𝐀𝐒 𝐓𝐀𝐑𝐃𝐄𝐒',

        noche: '🌙 𝐁𝐔𝐄𝐍𝐀𝐒 𝐍𝐎𝐂𝐇𝐄𝐒'
    }

    return `
╭━━━〔 ${encabezados[tipo]} 〕━━━╮

${mensaje}

╰━━━〔 🐼 𝐖𝐇𝐀𝐓𝐒𝐀𝐏𝐏-𝐁𝐎𝐓 〕━━━╯
`.trim()
}

// ============================================================
// 🧠 CONTROL DE ENVÍOS
// ============================================================

const enviosActivos = new Set()

const errores = new Map()

// ============================================================
// 🖥️ CONSOLA SIN SPAM
// Máximo un error por etapa cada 60 segundos.
// ============================================================

function logError(etapa) {

    const ahora = Date.now()

    if (

        (errores.get(etapa) || 0) > ahora

    ) return

    errores.set(
        etapa,
        ahora + 60000
    )

    console.error(

        `[SALUDOS V2.1] Error: ${etapa}`
    )
}

// ============================================================
// 📤 ENVÍO DE SALUDOS
// ============================================================

async function enviarSaludo(
    conn,
    jid,
    tipo,
    grupo
) {

    if (!conn || !conn.user) {

        throw new Error(
            'Conexión no disponible'
        )
    }

    if (!jid.endsWith('@g.us')) {

        return false
    }

    if (!TIPOS.includes(tipo)) {

        return false
    }

    if (enviosActivos.has(jid)) {

        return false
    }

    enviosActivos.add(jid)

    try {

        let snapshot = null

        // ====================================================
        // 🔕 OBTENER MENCIONES RESPETANDO NOTAGALL
        // ====================================================

        try {

            snapshot = await obtenerMenciones(

                conn,

                jid
            )

        } catch {

            // Si NoTagAll no está disponible
            // o está dañado, no mencionar a nadie.
        }

        // No enviar desde un motor reemplazado.

        if (globalThis[CLAVE] !== motor) {

            return false
        }

        // ====================================================
        // 🎲 SELECCIONAR MENSAJE
        // ====================================================

        const mensaje = elegirMensaje(

            grupo,

            tipo
        )

        guardarBase()

        // ====================================================
        // 📤 ENVIAR SALUDO
        // ====================================================

        await conTimeout(

            () => {

                if (globalThis[CLAVE] !== motor) {

                    return false
                }

                // Última comprobación de NoTagAll.

                return conn.sendMessage(

                    jid,

                    {

                        text: formato(
                            tipo,
                            mensaje
                        ),

                        mentions: mencionesVigentes(
                            snapshot
                        )
                    }
                )
            },

            CONFIG.timeoutEnvio
        )

        return true

    } finally {

        enviosActivos.delete(jid)
    }
}

// ============================================================
// ⏰ MOTOR AUTOMÁTICO
// ============================================================

const CLAVE = Symbol.for(

    'whatsapp-bot.saludos.automaticos'
)

// Evitar intervalos duplicados
// al recargar el plugin.

const motorAnterior = globalThis[CLAVE]

if (motorAnterior) {

    clearInterval(
        motorAnterior.intervalo
    )
}

const motor = {

    conn: motorAnterior

        ? motorAnterior.conn

        : null,

    intervalo: null,

    ejecutando: false
}

globalThis[CLAVE] = motor

// ============================================================
// 🔄 REVISAR HORARIOS AUTOMÁTICAMENTE
// ============================================================

async function revisarSaludos() {

    const conn = motor.conn

    if (!conn || !conn.user) {

        return
    }

    if (motor.ejecutando) {

        return
    }

    if (globalThis[CLAVE] !== motor) {

        return
    }

    motor.ejecutando = true

    try {

        for (
            const jid of
            Object.keys(database.grupos)
        ) {

            if (globalThis[CLAVE] !== motor) {

                break
            }

            if (!jid.endsWith('@g.us')) {

                continue
            }

            const grupo = obtenerGrupo(jid)

            if (!grupo.activo) {

                continue
            }

            if (enviosActivos.has(jid)) {

                continue
            }

            // =================================================
            // 🌅 REVISAR MAÑANA, TARDE Y NOCHE
            // =================================================

            for (const tipo of TIPOS) {

                if (!grupo.activo) {

                    break
                }

                if (!grupo[tipo]) {

                    continue
                }

                const ahora = obtenerHora()

                const horario =
                    grupo.horarios[tipo]

                const diferencia =

                    minutos(ahora.hora) -

                    minutos(horario)

                // Ventana máxima de cinco minutos.

                if (

                    diferencia < 0 ||

                    diferencia >= CONFIG.ventanaEnvio

                ) {

                    continue
                }

                // Un único envío automático
                // por tipo, grupo y día.

                if (

                    grupo.ultimoEnvio[tipo] === ahora.fecha

                ) {

                    continue
                }

                try {

                    // Registrar antes de enviar para
                    // evitar duplicados al reiniciar.

                    grupo.ultimoEnvio[tipo] =
                        ahora.fecha

                    guardarBase()

                    await enviarSaludo(

                        conn,

                        jid,

                        tipo,

                        grupo
                    )

                    // Separación entre envíos.

                    await esperar(1500)

                } catch {

                    logError(
                        'Envío automático'
                    )
                }
            }
        }

    } catch {

        logError('Motor')

    } finally {

        motor.ejecutando = false
    }
}

// ============================================================
// 🚀 INICIAR MOTOR
// ============================================================

motor.intervalo = setInterval(

    revisarSaludos,

    CONFIG.intervalo
)

motor.intervalo.unref()

function conectarMotor(conn) {

    if (!conn) return

    motor.conn = conn
}

// ============================================================
// 👑 COMANDOS EXCLUSIVOS PARA OWNERS
// ============================================================

const handler = async (
    m,
    {
        conn,
        command,
        args,
        isOwner,
        isROwner
    }
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE GRUPOS
    // ========================================================

    if (!m.isGroup) return

    if (

        !String(m.chat || '')
            .endsWith('@g.us')

    ) {

        return
    }

    // ========================================================
    // 👑 COMPROBAR OWNERS
    // ========================================================

    if (

        isOwner !== true &&

        isROwner !== true

    ) {

        return
    }

    conectarMotor(conn)

    const grupo = obtenerGrupo(m.chat)

    const comando = normalizar(command)

    const argumentos = args || []

    // ========================================================
    // 🔄 ACTIVAR / DESACTIVAR SALUDOS
    // ========================================================

    if (comando === 'saludos') {

        grupo.activo = !grupo.activo

        guardarBase()

        return m.reply(

            grupo.activo

                ? '💌 Saludos automáticos activados en este grupo.'

                : '🔴 Saludos automáticos desactivados en este grupo.'
        )
    }

    // ========================================================
    // 🌅 ACTIVAR / DESACTIVAR CADA SALUDO
    // ========================================================

    const alias = {

        buenosdias: 'manana',

        buenastardes: 'tarde',

        buenasnoches: 'noche'
    }

    if (alias[comando]) {

        const tipo = alias[comando]

        grupo[tipo] = !grupo[tipo]

        guardarBase()

        return m.reply(

            NOMBRES[tipo] +

            ': ' +

            (

                grupo[tipo]

                    ? '🟢 Activado'

                    : '🔴 Desactivado'
            ) +

            (

                !grupo.activo

                    ? '\n\n⚠️ El sistema general está desactivado. Usá .saludos'

                    : ''
            )
        )
    }

    // ========================================================
    // 📋 PANEL DE CONFIGURACIÓN
    // ========================================================

    if (comando === 'versaludos') {

        const ahora = obtenerHora()

        return m.reply(`
╭━━〔 💌 *SALUDOS ULTRA V2.1* 〕━━╮
┃
┃ 🤖 ${CONFIG.nombre}
┃ 👑 ${CONFIG.creador}
┃ 🏷️ ${CONFIG.version}
┃ 🌎 Uruguay
┃ 🕒 Hora actual: ${ahora.hora}
┃
┃ ⚙️ Sistema: ${grupo.activo ? '🟢 ON' : '🔴 OFF'}
┃
┣━━〔 🌅 MAÑANA 〕━━┫
┃
┃ ⏰ Horario: ${grupo.horarios.manana}
┃ ⚙️ Estado: ${grupo.manana ? '🟢 ON' : '🔴 OFF'}
┃ 💌 Mensajes: ${MANANA.length}
┃ 📊 Usados: ${grupo.usados.manana.length}
┃
┣━━〔 🌻 TARDE 〕━━┫
┃
┃ ⏰ Horario: ${grupo.horarios.tarde}
┃ ⚙️ Estado: ${grupo.tarde ? '🟢 ON' : '🔴 OFF'}
┃ 💌 Mensajes: ${TARDE.length}
┃ 📊 Usados: ${grupo.usados.tarde.length}
┃
┣━━〔 🌙 NOCHE 〕━━┫
┃
┃ ⏰ Horario: ${grupo.horarios.noche}
┃ ⚙️ Estado: ${grupo.noche ? '🟢 ON' : '🔴 OFF'}
┃ 💌 Mensajes: ${NOCHE.length}
┃ 📊 Usados: ${grupo.usados.noche.length}
┃
┣━━〔 ⚡ FUNCIONES 〕━━┫
┃
┃ 👻 Menciones ocultas
┃ 🔕 Respeta .notagall
┃ 🎲 Mensajes aleatorios
┃ 💾 Configuración permanente
┃ 👑 Exclusivo para owners
┃ 📦 Sin paquetes adicionales
┃
┣━━〔 📋 COMANDOS 〕━━┫
┃
┃ .saludos
┃ .versaludos
┃ .buenosdias
┃ .buenastardes
┃ .buenasnoches
┃ .saludohora
┃ .saludoprueba
┃ .saludoreiniciar
┃
╰━━〔 🐼 WHATSAPP-BOT 〕━━╯
`.trim())
    }

    // ========================================================
    // 🕒 MODIFICAR HORARIOS
    // ========================================================

    if (comando === 'saludohora') {

        const tipo = normalizar(
            argumentos[0]
        )

        const hora = String(
            argumentos[1] || ''
        )

        if (

            !TIPOS.includes(tipo) ||

            !horarioValido(hora)

        ) {

            return m.reply(`
╭━━〔 🕒 *CONFIGURAR HORARIOS* 〕━━╮
┃
┃ .saludohora mañana 08:00
┃ .saludohora tarde 15:00
┃ .saludohora noche 23:00
┃
┃ 🌎 Horario de Uruguay
┃ ⏰ Formato de 24 horas
┃
╰━━━━━━━━━━━━━━━━━━━━╯
`.trim())
        }

        grupo.horarios[tipo] = hora

        guardarBase()

        return m.reply(

            '✅ ' +

            NOMBRES[tipo] +

            ' configurado a las *' +

            hora +

            '*.'
        )
    }

    // ========================================================
    // 🧪 PROBAR SALUDOS
    // También respeta .notagall.
    // ========================================================

    if (comando === 'saludoprueba') {

        const tipo = normalizar(
            argumentos[0]
        )

        if (!TIPOS.includes(tipo)) {

            return m.reply(`
╭━━〔 💌 *PROBAR SALUDOS* 〕━━╮
┃
┃ .saludoprueba mañana
┃ .saludoprueba tarde
┃ .saludoprueba noche
┃
┃ 👻 Incluye menciones ocultas
┃ 🔕 Respeta .notagall
┃
╰━━━━━━━━━━━━━━━━━━━━╯
`.trim())
        }

        try {

            const enviado = await enviarSaludo(

                conn,

                m.chat,

                tipo,

                grupo
            )

            if (!enviado) {

                return m.reply(

                    '⏳ Ya hay un saludo procesándose.'
                )
            }

        } catch {

            logError('Prueba')

            return m.reply(

                '❌ No pude enviar el saludo.'
            )
        }

        return
    }

    // ========================================================
    // 🔄 REINICIAR CICLO DE MENSAJES
    // ========================================================

    if (comando === 'saludoreiniciar') {

        grupo.usados = {

            manana: [],

            tarde: [],

            noche: []
        }

        guardarBase()

        return m.reply(

            '🔄 Reinicié los ciclos de mensajes de mañana, tarde y noche.'
        )
    }
}

// ============================================================
// 🔄 HOOK AUTOMÁTICO
// ============================================================

handler.before = async function (
    m,
    { conn } = {}
) {

    conectarMotor(conn)

    return false
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.help = [
    'saludos',
    'buenosdias',
    'buenastardes',
    'buenasnoches',
    'versaludos',
    'saludohora',
    'saludoprueba',
    'saludoreiniciar'
]

handler.tags = ['owner']

handler.command =
    /^(saludos|buenosdias|buenastardes|buenasnoches|versaludos|saludohora|saludoprueba|saludoreiniciar)$/i

handler.group = true
handler.owner = true
handler.admin = false
handler.botAdmin = false
handler.register = false
handler.limit = false

export default handler
