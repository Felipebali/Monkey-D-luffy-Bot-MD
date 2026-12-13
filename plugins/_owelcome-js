/**
 * ============================================================
 * WHATSAPP-BOT — OWNER WELCOME V3.0
 * CREATOR PRESENCE EDITION
 * plugins/_owner-welcome.js
 * ============================================================
 * Bienvenida automática al ingresar.
 * Saludo automático al hablar.
 * Propietarios desde global.owner.
 * Compatibilidad PN y LID.
 * 15 mensajes aleatorios.
 * Menciones reales.
 * Protección contra spam y duplicados.
 * Protección contra errores 429.
 * Independiente de welcome y juegos.
 * Exclusivamente grupos.
 * Compatible con Node.js 24.
 * ============================================================
 */

const CONFIG = {
    cooldownHablar: 24 * 60 * 60 * 1000,
    cooldownIngreso: 60000,
    pausa429: 900000,
    timeoutLid: 1500,
    cooldownLog: 60000,
    maxMemoria: 5000,
    debug: false
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.owner-welcome.v3'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        saludos: new Map(),
        ingresos: new Map(),
        frases: new Map(),
        pendientes: new Set(),
        identidades: new Map(),
        pausaHasta: 0,
        ultimoLog: 0,
        conexiones: new WeakSet()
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
// 🧹 UTILIDADES
// ============================================================

function debug(...args) {
    if (CONFIG.debug) {
        console.log('[OWNER WELCOME V3]', ...args)
    }
}

function guardar(mapa, clave, valor) {
    mapa.delete(clave)
    mapa.set(clave, valor)

    while (mapa.size > CONFIG.maxMemoria) {
        mapa.delete(mapa.keys().next().value)
    }
}

function normalizarJid(valor) {
    if (
        typeof valor !== 'string' &&
        typeof valor !== 'number'
    ) return ''

    let jid = String(valor).trim()

    if (/^\+?[\d\s()-]+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') +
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
// 👑 OBTENER PROPIETARIOS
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

    if (
        typeof valor === 'string' ||
        typeof valor === 'number'
    ) {
        const jid = normalizarJid(valor)

        if (jid) return [jid]

        if (typeof valor === 'string') {
            try {
                const objeto = JSON.parse(valor)

                if (
                    objeto &&
                    typeof objeto === 'object'
                ) {
                    return obtenerIdentidades(objeto)
                }
            } catch {}
        }

        return []
    }

    if (Array.isArray(valor)) {
        return [...new Set(
            valor.flatMap(obtenerIdentidades)
        )]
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
// 👤 IDENTIDAD DEL REMITENTE
// ============================================================

function obtenerRemitente(m) {
    return [...new Set(
        [
            m.sender,
            m.key?.participant,
            m.senderAlt,
            m.senderPn,
            m.senderLid,
            m.key?.participantAlt,
            m.key?.participantPn,
            m.key?.participantLid
        ]
            .map(normalizarJid)
            .filter(Boolean)
    )]
}

// ============================================================
// 🤖 IDENTIDAD DEL BOT
// ============================================================

function obtenerBotIds(conn) {
    return [
        conn.user?.id,
        conn.user?.jid,
        conn.user?.lid,
        conn.user?.phoneNumber,
        conn.authState?.creds?.me?.id,
        conn.authState?.creds?.me?.lid
    ]
        .map(normalizarJid)
        .filter(Boolean)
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

    if (error?.message === 'PAUSA_429') {
        return
    }

    if (
        ahora - memoria.ultimoLog <
        CONFIG.cooldownLog
    ) return

    memoria.ultimoLog = ahora

    console.warn(
        '[OWNER WELCOME V3]',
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
// 🔗 RESOLVER IDENTIDADES PN Y LID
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

        const anterior =
            memoria.identidades.get(jid)

        if (
            anterior &&
            Date.now() < anterior.expira
        ) {
            if (anterior.jid) {
                resultado.add(anterior.jid)
            }

            continue
        }

        let timer

        try {
            const esLid = jid.endsWith('@lid')

            const metodo = esLid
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

            let normalizado =
                normalizarJid(encontrado)

            // No confundir números PN con LID.

            if (
                normalizado &&
                normalizado.endsWith('@lid') === esLid
            ) {
                normalizado = ''
            }

            guardar(
                memoria.identidades,
                jid,
                {
                    jid: normalizado,
                    expira: Date.now() +
                        (normalizado
                            ? 600000
                            : 60000)
                }
            )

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
// 👑 IDENTIFICAR OWNER
// ============================================================

async function identificarOwner(
    conn,
    ids,
    owners
) {
    if (!ids.length || !owners.size) {
        return null
    }

    let identidades = [...ids]

    let owner = identidades.find(
        jid => owners.has(jid)
    )

    if (!owner) {
        identidades = await resolverIdentidades(
            conn,
            ids
        )

        owner = identidades.find(
            jid => owners.has(jid)
        )
    }

    if (!owner) return null

    const botIds = obtenerBotIds(conn)

    if (
        identidades.some(jid =>
            botIds.includes(jid)
        )
    ) return null

    return {
        owner,
        identidades: [...new Set([
            owner,
            ...identidades
        ])],
        mencion: ids[0]
    }
}

// ============================================================
// 🎲 MENSAJES ALEATORIOS
// ============================================================

const FRASES = [
    {
        titulo: '👑 CREADOR DETECTADO',
        texto: `⚠️ ¡Cuidado, humanos!

Pórtense bien, los estoy vigilando. 👀`
    },
    {
        titulo: '🚨 ALERTA DE AUTORIDAD',
        texto: `Se terminó el recreo, muchachos.

Ahora todos a portarse bien. 😈`
    },
    {
        titulo: '🔥 PRESENCIA SUPREMA',
        texto: `El responsable de mi existencia está presente.

⚠️ Mantengan el orden.`
    },
    {
        titulo: '💀 EL JEFE HA LLEGADO',
        texto: `Silencio, humanos.

Después no digan que no les avisé. 👀`
    },
    {
        titulo: '🔱 AUTORIDAD MÁXIMA',
        texto: `Identidad reconocida correctamente.

Activen sus mejores modales.`
    },
    {
        titulo: '😈 MODO CREADOR',
        texto: `Hasta yo tengo que comportarme cuando está presente. 🤖

Imagínense ustedes.`
    },
    {
        titulo: '⚡ ALERTA DEL SISTEMA',
        texto: `Acabo de detectar a uno de mis creadores.

No me hagan quedar mal. 😂`
    },
    {
        titulo: '🐉 EL MAESTRO HA LLEGADO',
        texto: `La persona que controla mi sistema está presente.

Humanos, quedan advertidos. 👀`
    },
    {
        titulo: '🛡️ PROTOCOLO ACTIVADO',
        texto: `Creador reconocido. ✅
Identidad verificada. ✅

Cuidado con las travesuras.`
    },
    {
        titulo: '👑 EL REY ESTÁ PRESENTE',
        texto: `Que comience el espectáculo.

Pero con respeto, por favor. 😎`
    },
    {
        titulo: '🚨 AUTORIDAD DETECTADA',
        texto: `Atención a todos los integrantes.

No quiero ver ningún desastre. 👀`
    },
    {
        titulo: '🤖 CREADOR EN LÍNEA',
        texto: `Sean buenos, al menos mientras esté mirando. 😂

Yo ya les avisé.`
    },
    {
        titulo: '💎 INVITADO SUPREMO',
        texto: `No es cualquier persona.

Es uno de mis creadores.
Máximo respeto.`
    },
    {
        titulo: '🔥 EL PATRÓN ESTÁ AQUÍ',
        texto: `Atención, humanos.

Se recomienda mantener la calma. 😈`
    },
    {
        titulo: '⚠️ PRESENCIA LEGENDARIA',
        texto: `El sistema reconoce su autoridad.

Pórtense bien y disfruten. 👑`
    }
]

// ============================================================
// 📋 CREAR MENSAJE
// ============================================================

function crearMensaje(chat, jid, tipo) {
    const anterior = memoria.frases.get(chat)

    const opciones = FRASES
        .map((frase, index) => ({
            frase,
            index
        }))
        .filter(item => item.index !== anterior)

    const elegido = opciones[
        Math.floor(Math.random() * opciones.length)
    ]

    guardar(
        memoria.frases,
        chat,
        elegido.index
    )

    const tag = '@' + jid.split('@')[0]

    const presencia = tipo === 'ingreso'
        ? 'Mi creador se ha unido al grupo.'
        : 'Mi creador acaba de aparecer en el grupo.'

    return `
╭━━〔 ${elegido.frase.titulo} 〕━━╮
┃
┃ 👑 *${tag}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯

🤖 *${presencia}*

${elegido.frase.texto}

━━━━━━━━━━━━━━━━━━━━━━
🛡️ *Protocolo de creador activado.*
━━━━━━━━━━━━━━━━━━━━━━

> WHATSAPP-BOT • Owner Presence
`.trim()
}

// ============================================================
// 🚫 CONTROL ANTISPAM
// ============================================================

function obtenerClaves(chat, identidad) {
    return identidad.identidades.map(
        jid => `${chat}:${jid}`
    )
}

function tieneCooldown(claves, tipo) {
    const ahora = Date.now()

    const mapa = tipo === 'ingreso'
        ? memoria.ingresos
        : memoria.saludos

    const cooldown = tipo === 'ingreso'
        ? CONFIG.cooldownIngreso
        : CONFIG.cooldownHablar

    return claves.some(clave => {
        const ultimo = mapa.get(clave) || 0

        return ahora - ultimo < cooldown
    })
}

function registrarSaludo(claves, tipo) {
    const ahora = Date.now()

    for (const clave of claves) {
        guardar(
            memoria.saludos,
            clave,
            ahora
        )

        if (tipo === 'ingreso') {
            guardar(
                memoria.ingresos,
                clave,
                ahora
            )
        }
    }
}

// ============================================================
// 📤 ENVIAR BIENVENIDA
// ============================================================

async function saludar(
    conn,
    chat,
    ids,
    tipo
) {
    if (
        !conn ||
        !String(chat || '').endsWith('@g.us') ||
        !ids.length
    ) return

    await cargarCache

    if (pausado()) return

    const owners = obtenerOwners()

    if (!owners.size) return

    const identidad = await identificarOwner(
        conn,
        ids,
        owners
    )

    if (!identidad || pausado()) return

    const claves = obtenerClaves(
        chat,
        identidad
    )

    if (tieneCooldown(claves, tipo)) {
        return
    }

    if (
        claves.some(clave =>
            memoria.pendientes.has(clave)
        )
    ) return

    for (const clave of claves) {
        memoria.pendientes.add(clave)
    }

    try {
        if (pausado()) return

        const mensaje = crearMensaje(
            chat,
            identidad.mencion,
            tipo
        )

        await conn.sendMessage(
            chat,
            {
                text: mensaje,
                mentions: [
                    identidad.mencion
                ]
            }
        )

        // Registrar únicamente después
        // de enviar correctamente.

        registrarSaludo(claves, tipo)

        debug(
            'Saludo enviado:',
            tipo,
            '| Grupo:',
            chat
        )

    } catch (error) {
        registrarError(error)

    } finally {
        for (const clave of claves) {
            memoria.pendientes.delete(clave)
        }
    }
}

// ============================================================
// 📥 DETECTAR INGRESOS POR EVENTOS
// ============================================================

async function detectarEvento(conn, evento) {
    if (!evento) return

    if (evento.action !== 'add') return

    const chat = evento.id

    if (
        !String(chat || '').endsWith('@g.us')
    ) return

    const participantes =
        Array.isArray(evento.participants)
            ? evento.participants
            : []

    for (const participante of participantes) {
        if (pausado()) break

        const ids = obtenerIdentidades(
            participante
        )

        if (!ids.length) continue

        await saludar(
            conn,
            chat,
            ids,
            'ingreso'
        )
    }
}

// ============================================================
// 🔌 REGISTRAR EVENTOS DE BAILEYS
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
        detectarEvento(
            conn,
            evento
        ).catch(registrarError)
    }

    conn.ev.on(
        'group-participants.update',
        listener
    )

    memoria.conexiones.add(conn)

    debug('Listener registrado correctamente.')
}

// ============================================================
// 📥 DETECTAR INGRESOS POR MESSAGE STUB
// ============================================================

async function detectarStub(conn, m) {
    const tipo = Number(
        m.messageStubType ??
        m.msg?.messageStubType
    )

    if (![27, 31].includes(tipo)) {
        return
    }

    const parametros =
        m.messageStubParameters ||
        m.msg?.messageStubParameters ||
        m.message?.messageStubParameters ||
        []

    if (!Array.isArray(parametros)) {
        return
    }

    for (const participante of parametros) {
        if (pausado()) break

        const ids = obtenerIdentidades(
            participante
        )

        if (!ids.length) continue

        await saludar(
            conn,
            m.chat,
            ids,
            'ingreso'
        )
    }
}

// ============================================================
// 💬 DETECTAR CUANDO UN OWNER HABLA
// ============================================================

async function detectarMensaje(conn, m) {
    if (
        m.fromMe ||
        m.key?.fromMe ||
        m.isBaileys
    ) return

    if (Number(m.messageStubType) > 0) {
        return
    }

    if (!m.message && !m.text && !m.msg) {
        return
    }

    const tipo = m.mtype || ''

    if (
        [
            'protocolMessage',
            'reactionMessage',
            'senderKeyDistributionMessage'
        ].includes(tipo)
    ) return

    const ids = obtenerRemitente(m)

    if (!ids.length) return

    await saludar(
        conn,
        m.chat,
        ids,
        'hablar'
    )
}

// ============================================================
// ⚙️ HANDLER AUTOMÁTICO
// ============================================================

const handler = async () => {}

handler.before = async function (
    m,
    contexto = {}
) {
    try {
        const conn = contexto.conn || this

        if (
            !conn ||
            typeof conn.sendMessage !== 'function'
        ) return

        inicializar(conn)

        if (!m?.isGroup) return

        if (
            !String(m.chat || '').endsWith('@g.us')
        ) return

        if (pausado()) return

        // Detectar ingresos mediante stubs.

        await detectarStub(conn, m)

        // Detectar cuando un owner escribe.

        await detectarMensaje(conn, m)

    } catch (error) {
        registrarError(error)
    }
}

export default handler
