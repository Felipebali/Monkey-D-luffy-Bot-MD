/**
 * ============================================================
 * WHATSAPP-BOT — OWNER WELCOME V1.0
 * CREATOR DETECTED EDITION
 * plugins/_owner-welcome.js
 * ============================================================
 * Detecta automáticamente el ingreso de owners.
 * Obtiene los propietarios desde global.owner.
 * Compatible con PN y LID.
 * Mensajes aleatorios con mención real.
 * Protección contra mensajes duplicados.
 * Exclusivamente grupos.
 * Independiente del sistema welcome.
 * Compatible con Node.js 24.
 * ============================================================
 */

const CONFIG = {
    cooldown: 60000,
    pausa429: 900000,
    cooldownConsola: 60000
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.owner-welcome.v1'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        conexiones: new WeakSet(),
        avisos: new Map(),
        pausaHasta: 0,
        ultimoLog: 0
    }
}

const memoria = globalThis[KEY]

// ============================================================
// 👤 NORMALIZAR IDENTIDAD
// ============================================================

function normalizarJid(valor) {
    if (typeof valor !== 'string' &&
        typeof valor !== 'number') return ''

    let jid = String(valor).trim()

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/^\+/, '') +
            '@s.whatsapp.net'
    }

    jid = jid
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// 👑 OBTENER OWNERS DESDE GLOBAL.OWNER
// ============================================================

function obtenerOwners() {
    const owners = new Set()

    const lista = Array.isArray(global.owner)
        ? global.owner
        : [global.owner]

    for (const item of lista) {
        let candidatos = []

        if (Array.isArray(item)) {
            candidatos = [item[0]]

        } else if (
            item &&
            typeof item === 'object'
        ) {
            candidatos = [
                item.id,
                item.jid,
                item.numero,
                item.number,
                item.phoneNumber,
                item.pn,
                item.lid
            ]

        } else {
            candidatos = [item]
        }

        for (const candidato of candidatos) {
            const jid = normalizarJid(candidato)

            if (jid) owners.add(jid)
        }
    }

    return owners
}

// ============================================================
// 🔗 IDENTIDADES PN Y LID
// ============================================================

function obtenerIdentidades(participante) {
    const candidatos =
        typeof participante === 'object' &&
        participante !== null
            ? [
                participante.id,
                participante.jid,
                participante.lid,
                participante.pn,
                participante.phoneNumber,
                participante.participant,
                participante.participantAlt
            ]
            : [participante]

    return [...new Set(
        candidatos
            .map(normalizarJid)
            .filter(Boolean)
    )]
}

async function resolverIdentidades(conn, ids) {
    const resultado = new Set(ids)

    const mapping =
        conn.signalRepository?.lidMapping

    if (!mapping) return [...resultado]

    for (const jid of ids) {
        let timer

        try {
            let metodo

            if (jid.endsWith('@lid')) {
                metodo = mapping.getPNForLID

            } else {
                metodo = mapping.getLIDForPN
            }

            if (typeof metodo !== 'function') {
                continue
            }

            const encontrado = await Promise.race([
                Promise.resolve().then(() =>
                    metodo.call(mapping, jid)
                ),

                new Promise(resolve => {
                    timer = setTimeout(
                        () => resolve(null),
                        1500
                    )
                })
            ])

            const normalizado =
                normalizarJid(encontrado)

            if (normalizado) {
                resultado.add(normalizado)
            }

        } catch (error) {
            registrarError(error)

        } finally {
            clearTimeout(timer)
        }
    }

    return [...resultado]
}

// ============================================================
// 🛡️ PROTECCIÓN CONTRA ERRORES
// ============================================================

function esRateLimit(error) {
    return [
        error?.message,
        error?.data,
        error?.code,
        error?.statusCode,
        error?.output?.statusCode
    ].some(valor =>
        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor || ''))
    )
}

function registrarError(error) {
    const ahora = Date.now()

    if (esRateLimit(error)) {
        memoria.pausaHasta = Math.max(
            memoria.pausaHasta,
            ahora + CONFIG.pausa429
        )
    }

    if (
        ahora - memoria.ultimoLog <
        CONFIG.cooldownConsola
    ) return

    memoria.ultimoLog = ahora

    console.warn(
        '[OWNER WELCOME]',
        String(error?.message || error)
            .slice(0, 200)
    )
}

// ============================================================
// 🎲 MENSAJES ALEATORIOS
// ============================================================

function crearMensaje(jid) {
    const tag = '@' + jid.split('@')[0]

    const mensajes = [

`╭━━〔 👑 *CREADOR DETECTADO* 〕━━╮
┃
┃ ⚠️ ¡Atención, miembros del grupo!
┃
┃ 👤 ${tag}
┃
┃ Mi creador se ha unido al grupo.
┃ Pórtense bien, los estoy vigilando. 👀
┃
┃ 🛡️ Protocolo de respeto activado.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Owner System`,

`╭━━〔 ⚠️ *ALERTA DE MÁXIMA AUTORIDAD* 〕━━╮
┃
┃ 👑 ${tag}
┃
┃ Mi creador acaba de llegar.
┃ Se terminó el recreo, muchachos.
┃
┃ 👀 Ahora sí, todos a portarse bien.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Creator Edition`,

`╭━━〔 🔥 *PRESENCIA SUPREMA* 〕━━╮
┃
┃ 👑 ${tag}
┃
┃ El responsable de mi existencia
┃ acaba de ingresar al grupo.
┃
┃ ⚠️ Cuidado con lo que hacen.
┃ Mi creador está presente.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Supreme Authority`,

`╭━━〔 🚨 *ALERTA DEL SISTEMA* 〕━━╮
┃
┃ 👤 Usuario: ${tag}
┃ 👑 Rango: Creador
┃ 🔐 Acceso: Ilimitado
┃
┃ Mi creador ha ingresado.
┃ Compórtense como corresponde. 😈
┃
┃ 🛡️ Autoridad máxima detectada.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Security System`,

`╭━━〔 😈 *EL JEFE HA LLEGADO* 〕━━╮
┃
┃ 👑 ${tag}
┃
┃ Silencio, humanos.
┃ Mi creador acaba de entrar.
┃
┃ ⚠️ Les recomiendo portarse bien.
┃ Después no digan que no avisé.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Owner Detected`,

`╭━━〔 💀 *MODO CREADOR* 〕━━╮
┃
┃ 👑 Bienvenido, ${tag}
┃
┃ Mi creador se ha unido al grupo.
┃ Hasta yo tengo que comportarme
┃ cuando él está presente. 🤖
┃
┃ 👀 Los estoy observando.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Creator Mode`,

`╭━━〔 ⚡ *AUTORIDAD DETECTADA* 〕━━╮
┃
┃ 👑 ${tag}
┃
┃ Atención, grupo.
┃ Acaba de llegar uno de mis creadores.
┃
┃ ⚠️ Mantengan el orden.
┃ No me hagan quedar mal. 😂
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Owner Protocol`,

`╭━━〔 🐉 *EL MAESTRO HA LLEGADO* 〕━━╮
┃
┃ 👑 ${tag}
┃
┃ La persona que controla mi sistema
┃ acaba de ingresar al grupo.
┃
┃ 🔥 Bienvenido, creador.
┃
┃ Humanos, queden advertidos. 👀
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Ultimate Edition`,

`╭━━〔 🔱 *CREADOR EN LÍNEA* 〕━━╮
┃
┃ 👑 ${tag}
┃
┃ Mi creador ha llegado.
┃ Activen sus mejores modales.
┃
┃ 😇 Sean buenos, al menos
┃ mientras él esté mirando.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Creator System`,

`╭━━〔 🤖 *PROTOCOLO DE BIENVENIDA* 〕━━╮
┃
┃ 👑 Creador: ${tag}
┃
┃ Identidad verificada. ✅
┃ Autoridad reconocida. ✅
┃ Bienvenida ejecutada. ✅
┃
┃ ⚠️ Mi creador está en el grupo.
┃ Cuidado con las travesuras.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • System Online`

    ]

    return mensajes[
        Math.floor(
            Math.random() * mensajes.length
        )
    ]
}

// ============================================================
// 🚫 PROTECCIÓN CONTRA DUPLICADOS
// ============================================================

function puedeAvisar(chat, owner) {
    const ahora = Date.now()

    for (const [clave, tiempo] of memoria.avisos) {
        if (
            ahora - tiempo >= CONFIG.cooldown
        ) {
            memoria.avisos.delete(clave)
        }
    }

    const clave = `${chat}:${owner}`

    if (memoria.avisos.has(clave)) {
        return false
    }

    memoria.avisos.set(clave, ahora)

    return true
}

// ============================================================
// 📥 DETECTAR INGRESO DE PARTICIPANTES
// ============================================================

async function detectarIngreso(conn, evento) {
    if (!evento) return

    const chat = evento.id

    if (
        !chat ||
        !chat.endsWith('@g.us')
    ) return

    if (evento.action !== 'add') return

    if (
        Date.now() < memoria.pausaHasta
    ) return

    const owners = obtenerOwners()

    if (!owners.size) return

    const participantes =
        Array.isArray(evento.participants)
            ? evento.participants
            : []

    for (const participante of participantes) {
        if (
            Date.now() < memoria.pausaHasta
        ) break

        const ids = obtenerIdentidades(
            participante
        )

        if (!ids.length) continue

        let owner = ids.find(
            jid => owners.has(jid)
        )

        // Resolver PN/LID únicamente cuando
        // no existe una coincidencia directa.

        if (!owner) {
            const identidades =
                await resolverIdentidades(
                    conn,
                    ids
                )

            owner = identidades.find(
                jid => owners.has(jid)
            )
        }

        if (!owner) continue

        if (
            Date.now() < memoria.pausaHasta
        ) break

        if (!puedeAvisar(chat, owner)) {
            continue
        }

        // Utilizar la identidad recibida en
        // el evento para realizar la mención.

        const jidMencion = ids[0]

        try {
            await conn.sendMessage(
                chat,
                {
                    text: crearMensaje(jidMencion),
                    mentions: [jidMencion]
                }
            )

        } catch (error) {
            registrarError(error)
        }
    }
}

// ============================================================
// 🔌 REGISTRAR EVENTO AUTOMÁTICO
// ============================================================

function inicializar(conn) {
    if (
        !conn ||
        !conn.ev ||
        typeof conn.ev.on !== 'function'
    ) return

    if (memoria.conexiones.has(conn)) {
        return
    }

    const listener = evento => {
        detectarIngreso(
            conn,
            evento
        ).catch(registrarError)
    }

    conn.ev.on(
        'group-participants.update',
        listener
    )

    memoria.conexiones.add(conn)
}

// ============================================================
// ⚙️ HANDLER AUTOMÁTICO
// ============================================================

const handler = async () => {}

handler.all = async function (m, contexto = {}) {
    try {
        const conn = contexto.conn || this

        inicializar(conn)

    } catch (error) {
        registrarError(error)
    }
}

export default handler
