/**
 * ============================================================
 * WHATSAPP-BOT — OWNER WELCOME V2.0
 * CREATOR AUTHORITY EDITION
 * plugins/_owner-welcome.js
 * ============================================================
 * Detección mediante messageStubType.
 * Owners obtenidos desde global.owner.
 * Compatible con PN y LID.
 * 15 mensajes aleatorios.
 * Menciones reales.
 * Independiente de welcome.
 * Protección contra duplicados.
 * Protección contra errores 429.
 * Sin consultas constantes de metadata.
 * Sin mensajes privados.
 * Compatible con Node.js 24.
 * ============================================================
 */

const CONFIG = {
    cooldown: 60000,
    pausa429: 900000,
    timeoutLid: 1500,
    maxMemoria: 2000,
    cooldownLog: 60000,
    debug: false
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.owner-welcome.v2'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        avisos: new Map(),
        frases: new Map(),
        pausaHasta: 0,
        ultimoLog: 0
    }
}

const memoria = globalThis[KEY]

// ============================================================
// 🛡️ CACHE COMPARTIDA OPCIONAL
// ============================================================

let cache = null

const cargarCache = import('../lib/group-cache.js')
    .then(modulo => {
        cache = modulo
    })
    .catch(() => null)

// ============================================================
// 👤 NORMALIZAR JID
// ============================================================

function normalizarJid(valor) {
    if (
        typeof valor !== 'string' &&
        typeof valor !== 'number'
    ) return ''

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
// 👑 OBTENER OWNERS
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

            if (jid) {
                owners.add(jid)
            }
        }
    }

    return owners
}

// ============================================================
// 🔗 EXTRAER IDENTIDADES
// ============================================================

function obtenerIdentidades(valor) {
    if (!valor) return []

    if (typeof valor === 'string') {
        const jid = normalizarJid(valor)

        if (jid) return [jid]

        try {
            const objeto = JSON.parse(valor)

            if (objeto && typeof objeto === 'object') {
                return obtenerIdentidades(objeto)
            }
        } catch {}

        return []
    }

    if (typeof valor === 'object') {
        return [...new Set(
            [
                valor.id,
                valor.jid,
                valor.lid,
                valor.pn,
                valor.phoneNumber,
                valor.participant,
                valor.participantAlt,
                valor.participantPn,
                valor.participantLid
            ]
                .map(normalizarJid)
                .filter(Boolean)
        )]
    }

    return []
}

// ============================================================
// 🛡️ PROTECCIÓN CONTRA ERRORES
// ============================================================

function esRateLimit(error) {
    return [
        error?.message,
        error?.data,
        error?.code,
        error?.status,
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

        try {
            cache?.pause?.()
        } catch {}
    }

    if (
        ahora - memoria.ultimoLog <
        CONFIG.cooldownLog
    ) return

    memoria.ultimoLog = ahora

    console.warn(
        '[OWNER WELCOME V2]',
        String(error?.message || error)
            .slice(0, 200)
    )
}

function pausado() {
    if (Date.now() < memoria.pausaHasta) {
        return true
    }

    try {
        return Boolean(cache?.paused?.())
    } catch {
        return false
    }
}

// ============================================================
// 🔗 RESOLVER PN Y LID
// ============================================================

async function resolverIdentidades(conn, ids) {
    const resultado = new Set(ids)

    const mapping =
        conn.signalRepository?.lidMapping

    if (!mapping) {
        return [...resultado]
    }

    for (const jid of ids) {
        if (pausado()) break

        let timer

        try {
            const metodo = jid.endsWith('@lid')
                ? mapping.getPNForLID
                : mapping.getLIDForPN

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
                        CONFIG.timeoutLid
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
// 🤖 IDENTIDAD DEL BOT
// ============================================================

function obtenerBotIds(conn) {
    const user = conn.user || {}

    return [
        user.id,
        user.jid,
        user.lid,
        user.phoneNumber,
        conn.authState?.creds?.me?.id,
        conn.authState?.creds?.me?.lid
    ]
        .map(normalizarJid)
        .filter(Boolean)
}

// ============================================================
// 🎲 MENSAJES DE BIENVENIDA
// ============================================================

const FRASES = [

    {
        titulo: '👑 CREADOR DETECTADO',
        texto: `Mi creador se ha unido al grupo.

⚠️ Cuidado, humanos.
Pórtense bien, los estoy vigilando. 👀`
    },

    {
        titulo: '🚨 ALERTA DE AUTORIDAD',
        texto: `Mi creador acaba de llegar.

Se terminó el recreo, muchachos.
Ahora todos a portarse bien. 😈`
    },

    {
        titulo: '🔥 PRESENCIA SUPREMA',
        texto: `El responsable de mi existencia
acaba de ingresar al grupo.

⚠️ Mantengan el orden.
Mi creador está presente.`
    },

    {
        titulo: '💀 EL JEFE HA LLEGADO',
        texto: `Silencio, humanos.

Mi creador acaba de entrar.
Después no digan que no les avisé. 👀`
    },

    {
        titulo: '🔱 AUTORIDAD MÁXIMA',
        texto: `Identidad reconocida.
Mi creador se encuentra presente.

Activen sus mejores modales.`
    },

    {
        titulo: '😈 MODO CREADOR',
        texto: `Mi creador se ha unido al grupo.

Hasta yo tengo que comportarme
cuando está presente. 🤖`
    },

    {
        titulo: '⚡ ALERTA DEL SISTEMA',
        texto: `Acabo de detectar a uno de mis creadores.

⚠️ Compórtense como corresponde.
No me hagan quedar mal. 😂`
    },

    {
        titulo: '🐉 EL MAESTRO HA LLEGADO',
        texto: `La persona que controla mi sistema
acaba de ingresar al grupo.

Humanos, quedan advertidos. 👀`
    },

    {
        titulo: '🛡️ PROTOCOLO ACTIVADO',
        texto: `Creador reconocido. ✅
Identidad verificada. ✅

Mi creador está en el grupo.
Cuidado con las travesuras.`
    },

    {
        titulo: '👑 EL REY ESTÁ PRESENTE',
        texto: `Mi creador acaba de hacer su entrada.

Que comience el espectáculo.
Pero con respeto, por favor. 😎`
    },

    {
        titulo: '🚨 NIVEL DE AUTORIDAD MÁXIMO',
        texto: `Atención a todos los integrantes.

Mi creador se ha unido al grupo.
No quiero ver ningún desastre. 👀`
    },

    {
        titulo: '🤖 CREADOR EN LÍNEA',
        texto: `Mi creador ha llegado.

Sean buenos, al menos mientras
esté mirando. 😂`
    },

    {
        titulo: '💎 INVITADO SUPREMO',
        texto: `No acaba de entrar cualquier persona.

Es uno de mis creadores.
Bienvenido a nuestra comunidad.`
    },

    {
        titulo: '🔥 EL PATRÓN ESTÁ AQUÍ',
        texto: `Atención, humanos.

Mi creador acaba de ingresar.
Se recomienda mantener la calma. 😈`
    },

    {
        titulo: '⚠️ PRESENCIA LEGENDARIA',
        texto: `Mi creador se ha unido al grupo.

El sistema reconoce su autoridad.
Pórtense bien y disfruten. 👑`
    }

]

// ============================================================
// 🎲 EVITAR REPETIR MENSAJES
// ============================================================

function crearMensaje(chat, jid) {
    const anterior = memoria.frases.get(chat)

    const disponibles = FRASES
        .map((frase, index) => ({
            frase,
            index
        }))
        .filter(item => item.index !== anterior)

    const opciones = disponibles.length
        ? disponibles
        : FRASES.map((frase, index) => ({
            frase,
            index
        }))

    const elegido = opciones[
        Math.floor(Math.random() * opciones.length)
    ]

    memoria.frases.delete(chat)

    memoria.frases.set(
        chat,
        elegido.index
    )

    while (
        memoria.frases.size >
        CONFIG.maxMemoria
    ) {
        memoria.frases.delete(
            memoria.frases.keys().next().value
        )
    }

    const tag = '@' + jid.split('@')[0]

    return `
╭━━〔 ${elegido.frase.titulo} 〕━━╮
┃
┃ 👑 *Bienvenido, ${tag}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯

${elegido.frase.texto}

━━━━━━━━━━━━━━━━━━━━━━
🛡️ *Protocolo de creador activado.*
━━━━━━━━━━━━━━━━━━━━━━

> WHATSAPP-BOT • Owner Authority
`.trim()
}

// ============================================================
// 🚫 PROTECCIÓN CONTRA DUPLICADOS
// ============================================================

function reservarAviso(chat, identidades) {
    const ahora = Date.now()

    for (const [clave, tiempo] of memoria.avisos) {
        if (ahora - tiempo >= CONFIG.cooldown) {
            memoria.avisos.delete(clave)
        }
    }

    const claves = identidades.map(
        jid => `${chat}:${jid}`
    )

    if (
        claves.some(clave =>
            memoria.avisos.has(clave)
        )
    ) return false

    for (const clave of claves) {
        memoria.avisos.set(clave, ahora)
    }

    while (
        memoria.avisos.size >
        CONFIG.maxMemoria
    ) {
        memoria.avisos.delete(
            memoria.avisos.keys().next().value
        )
    }

    return true
}

// ============================================================
// 📥 EXTRAER PARTICIPANTES DEL EVENTO
// ============================================================

function obtenerParticipantes(m) {
    const parametros =
        m.messageStubParameters ||
        m.msg?.messageStubParameters ||
        m.message?.messageStubParameters ||
        []

    if (!Array.isArray(parametros)) {
        return []
    }

    return parametros
        .map(obtenerIdentidades)
        .filter(ids => ids.length > 0)
}

// ============================================================
// 👑 IDENTIFICAR Y SALUDAR AL OWNER
// ============================================================

async function saludarOwner(
    conn,
    chat,
    ids,
    owners
) {
    if (!ids.length || pausado()) return

    let identidades = [...ids]

    let owner = identidades.find(
        jid => owners.has(jid)
    )

    // Resolver PN/LID únicamente si es necesario.

    if (!owner) {
        identidades = await resolverIdentidades(
            conn,
            ids
        )

        owner = identidades.find(
            jid => owners.has(jid)
        )
    }

    if (!owner || pausado()) return

    const botIds = obtenerBotIds(conn)

    if (
        identidades.some(jid =>
            botIds.includes(jid)
        )
    ) return

    if (
        !reservarAviso(
            chat,
            [...new Set([
                owner,
                ...identidades
            ])]
        )
    ) return

    const jidMencion = ids[0]

    const mensaje = crearMensaje(
        chat,
        jidMencion
    )

    try {
        if (pausado()) return

        await conn.sendMessage(
            chat,
            {
                text: mensaje,
                mentions: [jidMencion]
            }
        )

        if (CONFIG.debug) {
            console.log(
                '[OWNER WELCOME] Bienvenida enviada.'
            )
        }

    } catch (error) {
        registrarError(error)
    }
}

// ============================================================
// ⚙️ HANDLER AUTOMÁTICO
// ============================================================

const handler = async () => {}

// ============================================================
// 📥 DETECTAR INGRESOS
// Mismo mecanismo utilizado por welcome.js.
// ============================================================

handler.before = async function (
    m,
    contexto = {}
) {
    try {
        const conn = contexto.conn || this

        if (!conn || !m) return

        if (!m.isGroup) return

        if (
            typeof m.chat !== 'string' ||
            !m.chat.endsWith('@g.us')
        ) return

        // 27: Participante agregado.
        // 31: Participante ingresó por invitación.

        const tipo = Number(
            m.messageStubType
        )

        if (![27, 31].includes(tipo)) {
            return
        }

        await cargarCache

        if (pausado()) return

        const owners = obtenerOwners()

        if (!owners.size) return

        const participantes =
            obtenerParticipantes(m)

        if (CONFIG.debug) {
            console.log(
                '[OWNER WELCOME] Evento:',
                tipo,
                '| Participantes:',
                participantes.length,
                '| Owners:',
                owners.size
            )
        }

        if (!participantes.length) return

        for (const ids of participantes) {
            if (pausado()) break

            await saludarOwner(
                conn,
                m.chat,
                ids,
                owners
            )
        }

    } catch (error) {
        registrarError(error)
    }
}

export default handler
