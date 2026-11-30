/**
 * 📂 plugins/_saludos-automaticos.js
 * 🤖 WHATSAPP-BOT
 * 💌 SALUDOS AUTOMÁTICOS ULTRA V2
 *
 * 90 mensajes diferentes
 * Menciones ocultas a todos
 * Independiente de notagall
 * Horario de Uruguay
 * Exclusivo para owners
 * Sin paquetes adicionales
 */

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WhatsApp-Bot',
    creador: 'Anónimo🐼',
    version: '2.0 ULTRA',

    archivo: './database/saludos-automaticos.json',

    zonaHoraria: 'America/Montevideo',

    intervalo: 30000,

    ventanaEnvio: 5,

    horarios: {
        manana: '08:00',
        tarde: '15:00',
        noche: '23:00'
    }
}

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

function normalizarJid(jid) {
    return String(jid || '')
        .replace(/:\d+@/, '@')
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
// 💾 BASE DE DATOS
// ============================================================

fs.mkdirSync(
    path.dirname(CONFIG.archivo),
    { recursive: true }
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

function guardarBase() {
    const temporal =
        CONFIG.archivo + '.tmp'

    fs.writeFileSync(
        temporal,
        JSON.stringify(database, null, 2),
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
// 🕒 HORARIO DE URUGUAY
// ============================================================

function obtenerHora() {
    const partes =
        new Intl.DateTimeFormat('en-GB', {
            timeZone: CONFIG.zonaHoraria,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
        }).formatToParts(new Date())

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
// 🎲 SELECCIÓN ALEATORIA SIN REPETICIONES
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

    if (usados.length >= lista.length) {
        usados = []
    }

    let disponibles = lista
        .map((_, indice) => indice)
        .filter(
            indice =>
                !usados.includes(indice)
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
            Math.random() *
            disponibles.length
        )
    ]

    usados.push(indice)

    grupo.usados[tipo] = usados

    return lista[indice]
}

// ============================================================
// 👥 IDENTIFICACIÓN PN / LID
// ============================================================

async function obtenerIdentidades(conn, participante) {
    const ids = new Set()

    for (const valor of [
        participante.id,
        participante.jid,
        participante.lid,
        participante.phoneNumber
    ]) {
        if (!valor) continue

        const id = normalizarJid(valor)

        if (
            id.endsWith('@lid') ||
            id.endsWith('@s.whatsapp.net')
        ) {
            ids.add(id)
        }
    }

    try {
        const repository =
            conn.signalRepository || {}

        const mapping =
            repository.lidMapping

        if (!mapping) return ids

        for (const id of [...ids]) {

            if (
                id.endsWith('@lid') &&
                typeof mapping.getPNForLID ===
                'function'
            ) {
                const pn =
                    await mapping.getPNForLID(id)

                if (pn) {
                    ids.add(
                        normalizarJid(pn)
                    )
                }
            }

            if (
                id.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN ===
                'function'
            ) {
                const lid =
                    await mapping.getLIDForPN(id)

                if (lid) {
                    ids.add(
                        normalizarJid(lid)
                    )
                }
            }
        }

    } catch {}

    return ids
}

// ============================================================
// 👻 MENCIONES OCULTAS
// Todos los integrantes excepto el bot.
// ============================================================

async function obtenerMenciones(conn, jid) {
    const metadata =
        await conn.groupMetadata(jid)

    const participantes =
        metadata.participants || []

    const idsBot =
        await obtenerIdentidades(
            conn,
            conn.user || {}
        )

    const menciones = []
    const vistos = new Set()

    for (const participante of participantes) {

        const id = normalizarJid(
            participante.id ||
            participante.jid ||
            participante.lid
        )

        if (!id) continue

        if (
            !id.endsWith('@lid') &&
            !id.endsWith('@s.whatsapp.net')
        ) {
            continue
        }

        const ids = await obtenerIdentidades(
            conn,
            participante
        )

        ids.add(id)

        const excluir = [...ids].some(
            identidad =>
                idsBot.has(identidad) ||
                vistos.has(identidad)
        )

        if (excluir) continue

        for (const identidad of ids) {
            vistos.add(identidad)
        }

        menciones.push(id)
    }

    return menciones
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
// 📤 ENVÍO DE SALUDOS
// ============================================================

const enviosActivos = new Set()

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
        let menciones = []

        try {
            menciones =
                await obtenerMenciones(
                    conn,
                    jid
                )

        } catch (error) {
            console.error(
                '[SALUDOS V2] Error obteniendo integrantes:',
                error.message
            )
        }

        const mensaje =
            elegirMensaje(grupo, tipo)

        guardarBase()

        await conn.sendMessage(
            jid,
            {
                text: formato(
                    tipo,
                    mensaje
                ),

                mentions: menciones
            }
        )

        console.log(
            '[SALUDOS V2]',
            NOMBRES[tipo],
            '| Grupo:',
            jid,
            '| Menciones:',
            menciones.length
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

// Evitar intervalos duplicados al
// recargar el plugin.

const motorAnterior =
    globalThis[CLAVE]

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
// 🔄 REVISAR HORARIOS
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
        for (const jid of
            Object.keys(database.grupos)) {

            if (
                globalThis[CLAVE] !== motor
            ) {
                break
            }

            if (!jid.endsWith('@g.us')) {
                continue
            }

            const grupo =
                obtenerGrupo(jid)

            if (!grupo.activo) {
                continue
            }

            if (enviosActivos.has(jid)) {
                continue
            }

            for (const tipo of TIPOS) {

                if (!grupo.activo) {
                    break
                }

                if (!grupo[tipo]) {
                    continue
                }

                const ahora =
                    obtenerHora()

                const horario =
                    grupo.horarios[tipo]

                const diferencia =
                    minutos(ahora.hora) -
                    minutos(horario)

                // Ventana máxima de envío:
                // cinco minutos.

                if (
                    diferencia < 0 ||
                    diferencia >=
                    CONFIG.ventanaEnvio
                ) {
                    continue
                }

                // Un único envío automático
                // por tipo y por día.

                if (
                    grupo.ultimoEnvio[tipo] ===
                    ahora.fecha
                ) {
                    continue
                }

                try {
                    // Registrar antes de enviar
                    // para evitar duplicados
                    // después de reiniciar.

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

                } catch (error) {
                    console.error(
                        '[SALUDOS V2] Error de envío:',
                        error.message
                    )
                }
            }
        }

    } catch (error) {
        console.error(
            '[SALUDOS V2] Motor:',
            error.message
        )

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

    if (!m.isGroup) return

    if (
        !String(m.chat || '')
            .endsWith('@g.us')
    ) {
        return
    }

    if (
        isOwner !== true &&
        isROwner !== true
    ) {
        return
    }

    conectarMotor(conn)

    const grupo =
        obtenerGrupo(m.chat)

    const comando =
        normalizar(command)

    const argumentos =
        args || []

    // ========================================================
    // 🔄 ACTIVAR / DESACTIVAR SISTEMA
    // ========================================================

    if (comando === 'saludos') {

        grupo.activo =
            !grupo.activo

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

        const tipo =
            alias[comando]

        grupo[tipo] =
            !grupo[tipo]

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

        const ahora =
            obtenerHora()

        return m.reply(`
╭━━〔 💌 *SALUDOS ULTRA V2* 〕━━╮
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
┃ 👥 Todos los integrantes
┃ 🎲 Mensajes aleatorios
┃ 💾 Configuración permanente
┃ 👑 Exclusivo para owners
┃ 📦 Sin paquetes adicionales
┃
┣━━〔 📋 COMANDOS 〕━━┫
┃
┃ .saludos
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

        const tipo =
            normalizar(argumentos[0])

        const hora =
            String(argumentos[1] || '')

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

        grupo.horarios[tipo] =
            hora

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
    // ========================================================

    if (comando === 'saludoprueba') {

        const tipo =
            normalizar(argumentos[0])

        if (!TIPOS.includes(tipo)) {
            return m.reply(`
╭━━〔 💌 *PROBAR SALUDOS* 〕━━╮
┃
┃ .saludoprueba mañana
┃ .saludoprueba tarde
┃ .saludoprueba noche
┃
┃ 👻 Incluye menciones ocultas
┃ 👥 Menciona a los integrantes
┃
╰━━━━━━━━━━━━━━━━━━━━╯
`.trim())
        }

        try {
            const enviado =
                await enviarSaludo(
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

        } catch (error) {
            console.error(
                '[SALUDOS V2] Prueba:',
                error.message
            )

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

console.log(
    '[SALUDOS ULTRA V2] Motor automático cargado.'
)

export default handler
