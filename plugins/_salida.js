/**
 * 📂 plugins/_bot-asistente.js
 * 🤖 WHATSAPP-BOT — OWNER ASSISTANT V1.1
 *
 * 👑 Exclusivo para propietarios
 * 💬 Conversación sin prefijo
 * 🔑 Activación mediante "bot"
 * 🚪 Expulsión voluntaria del owner
 * ❌ Cancelación con respuestas aleatorias
 * ⏳ Sesión de 30 segundos
 * 🔒 Identificación PN y LID
 * 👥 Solo grupos
 * 🔇 Sin spam
 * 🛡️ Protección contra errores 429
 * ⚡ Node.js 24
 */

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    duracionSesion: 30 * 1000,
    cooldownActivacion: 3000,
    pausa429: 15 * 60 * 1000,
    maxSesiones: 500,
    timeoutLid: 1500
}

const sesiones = new Map()
const pendientes = new Set()
const activaciones = new Map()

let pausaHasta = 0

// ============================================================
// 👑 RESPUESTAS DEL BOT
// ============================================================

const RESPUESTAS = [
    '🤖 Sí, jefe. ¿Qué orden tiene para mí?',
    '🫡 A sus órdenes, jefe.',
    '👑 Dígame, mi creador.',
    '🤖 Aquí estoy, jefe. ¿Qué necesita?',
    '🫡 Lo escucho, patrón.',
    '⚡ Sistema preparado. Espero sus órdenes, jefe.',
    '👑 ¿En qué puedo servirle, mi creador?',
    '🤖 Presente, jefe. Usted manda.',
    '🛡️ A su servicio, comandante.',
    '🐾 Dígame, jefe. Estoy atento.'
]

// ============================================================
// 🚪 RESPUESTAS DE DESPEDIDA
// ============================================================

const DESPEDIDAS = [
    '🫡 A sus órdenes, jefe. Hasta pronto.',
    '👑 Como usted ordene, mi creador.',
    '🤖 Entendido, jefe. Ejecutando su orden.',
    '🫡 Ha sido un honor, patrón. Hasta luego.',
    '🚪 Orden recibida, jefe. Procediendo.',
    '👑 Hasta pronto, mi creador. Cuídese.'
]

// ============================================================
// ❌ RESPUESTAS DE CANCELACIÓN
// ============================================================

const CANCELACIONES = [
    '🫡 Entendido, jefe. Proceso cancelado.',
    '🤖 Orden cancelada. Quedo a sus órdenes, jefe.',
    '👑 Como usted diga, mi creador.',
    '😅 Bueno, jefe. Pensé que necesitaba algo.',
    '🫡 Perfecto, patrón. Volviendo al modo de espera.',
    '⚡ Protocolo cancelado. Sistema en espera.',
    '🤖 Está bien, jefe. Avíseme si necesita algo.',
    '👀 Bueno, jefe. Sigo vigilando el grupo.',
    '🛡️ Operación cancelada correctamente.',
    '😂 ¿Me llamó para nada, jefe? Bueno, acá estoy.'
]

function aleatorio(lista) {
    return lista[
        Math.floor(Math.random() * lista.length)
    ]
}

// ============================================================
// 🔤 NORMALIZAR TEXTO
// ============================================================

function normalizarTexto(texto) {
    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[.,!?¡¿]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// 🔐 NORMALIZAR IDENTIDADES
// ============================================================

function normalizarJid(valor) {

    if (
        typeof valor !== 'string' &&
        typeof valor !== 'number'
    ) {
        return null
    }

    let jid = String(valor).trim()

    if (!jid) return null

    if (/^\+?[\d\s()-]+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    jid = jid
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (
        !/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)
    ) {
        return null
    }

    return jid
}

function identidades(valor) {

    if (!valor) return []

    if (Array.isArray(valor)) {
        return [
            ...new Set(
                valor.flatMap(identidades)
            )
        ]
    }

    if (typeof valor === 'object') {
        return identidades([
            valor.id,
            valor.jid,
            valor.lid,
            valor.pn,
            valor.phoneNumber,
            valor.participant,
            valor.participantAlt
        ])
    }

    const jid = normalizarJid(valor)

    return jid ? [jid] : []
}

// ============================================================
// 👑 OBTENER OWNERS
// ============================================================

function obtenerOwners() {

    const lista = Array.isArray(global.owner)
        ? global.owner
        : [global.owner]

    const resultado = []

    for (const owner of lista) {

        if (Array.isArray(owner)) {

            resultado.push(
                ...identidades(owner[0])
            )

        } else {

            resultado.push(
                ...identidades(owner)
            )
        }
    }

    return [...new Set(resultado)]
}

// ============================================================
// 🔍 IDENTIFICAR REMITENTE
// ============================================================

function obtenerRemitente(m) {

    return identidades([
        m.sender,
        m.senderAlt,
        m.senderPn,
        m.senderLid,
        m.key?.participant,
        m.key?.participantAlt,
        m.key?.participantPn,
        m.key?.participantLid
    ])
}

// ============================================================
// ⏳ TIMEOUT
// ============================================================

async function conTimeout(promesa) {

    let timer

    try {

        return await Promise.race([
            Promise.resolve(promesa),

            new Promise(resolve => {
                timer = setTimeout(
                    () => resolve(null),
                    CONFIG.timeoutLid
                )

                timer.unref?.()
            })
        ])

    } finally {

        clearTimeout(timer)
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

        try {

            let equivalente = null

            if (
                jid.endsWith('@lid') &&
                typeof mapping.getPNForLID === 'function'
            ) {

                equivalente = await conTimeout(
                    mapping.getPNForLID(jid)
                )

            } else if (
                jid.endsWith('@s.whatsapp.net') &&
                typeof mapping.getLIDForPN === 'function'
            ) {

                equivalente = await conTimeout(
                    mapping.getLIDForPN(jid)
                )
            }

            const normalizado =
                normalizarJid(equivalente)

            if (
                normalizado &&
                normalizado.split('@')[1] !==
                    jid.split('@')[1]
            ) {

                resultado.add(normalizado)
            }

        } catch {}
    }

    return [...resultado]
}

// ============================================================
// 👑 VERIFICAR OWNER
// ============================================================

async function identificarOwner(conn, m) {

    const owners = obtenerOwners()

    if (!owners.length) return null

    const remitente = obtenerRemitente(m)

    if (!remitente.length) return null

    let ids = remitente

    let owner = owners.find(
        jid => ids.includes(jid)
    )

    if (!owner) {

        ids = await resolverIdentidades(
            conn,
            remitente
        )

        owner = owners.find(
            jid => ids.includes(jid)
        )
    }

    if (!owner) return null

    return {
        owner,
        ids,
        sender: remitente[0]
    }
}

// ============================================================
// 🛡️ PROTECCIÓN CONTRA 429
// ============================================================

function esRateLimit(error) {

    return [
        error?.message,
        error?.data,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode
    ].some(valor =>
        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor))
    )
}

function registrarError(error) {

    if (esRateLimit(error)) {

        if (Date.now() >= pausaHasta) {

            pausaHasta =
                Date.now() + CONFIG.pausa429

            console.warn(
                '[BOT ASISTENTE] Pausado por 429 durante 15 minutos.'
            )
        }

        return
    }

    console.error(
        '[BOT ASISTENTE]',
        error?.message || error
    )
}

// ============================================================
// 🧹 LIMPIAR SESIONES
// ============================================================

function limpiarSesiones() {

    const ahora = Date.now()

    for (const [clave, sesion] of sesiones) {

        if (sesion.expira <= ahora) {
            sesiones.delete(clave)
        }
    }

    for (const [clave, fecha] of activaciones) {

        if (
            ahora - fecha >
            CONFIG.duracionSesion
        ) {
            activaciones.delete(clave)
        }
    }

    while (
        sesiones.size >= CONFIG.maxSesiones
    ) {

        sesiones.delete(
            sesiones.keys().next().value
        )
    }

    while (
        activaciones.size >= CONFIG.maxSesiones
    ) {

        activaciones.delete(
            activaciones.keys().next().value
        )
    }
}

// ============================================================
// 🔑 ACTIVAR ASISTENTE
// ============================================================

async function activar(conn, m, identidad) {

    limpiarSesiones()

    const clave =
        `${m.chat}:${identidad.owner}`

    if (pendientes.has(clave)) return

    const ultima =
        activaciones.get(clave) || 0

    if (
        Date.now() - ultima <
        CONFIG.cooldownActivacion
    ) {
        return
    }

    pendientes.add(clave)

    activaciones.set(
        clave,
        Date.now()
    )

    try {

        await conn.sendMessage(
            m.chat,
            {
                text: aleatorio(RESPUESTAS)
            },
            {
                quoted: m
            }
        )

        sesiones.set(clave, {
            expira:
                Date.now() +
                CONFIG.duracionSesion
        })

    } catch (error) {

        registrarError(error)

    } finally {

        pendientes.delete(clave)
    }
}

// ============================================================
// ❌ CANCELAR ASISTENTE
// ============================================================

async function cancelarAsistente(
    conn,
    m,
    identidad
) {

    const clave =
        `${m.chat}:${identidad.owner}`

    const sesion = sesiones.get(clave)

    if (!sesion) return

    if (sesion.expira <= Date.now()) {

        sesiones.delete(clave)

        return
    }

    // Eliminar la sesión antes de responder.
    // No se podrá ejecutar ninguna orden posterior
    // sin volver a decir "bot".

    sesiones.delete(clave)

    // Permitir una nueva activación inmediata.

    activaciones.delete(clave)

    try {

        await conn.sendMessage(
            m.chat,
            {
                text: aleatorio(CANCELACIONES)
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        registrarError(error)
    }
}

// ============================================================
// 🔎 COMPROBAR ADMINISTRADOR
// ============================================================

function esAdministrador(participante) {

    return Boolean(
        participante?.admin === 'admin' ||
        participante?.admin === 'superadmin' ||
        participante?.admin === true ||
        participante?.isAdmin === true ||
        participante?.isSuperAdmin === true
    )
}

function obtenerBotIds(conn) {

    return identidades([
        conn.user?.id,
        conn.user?.jid,
        conn.user?.lid,
        conn.user?.phoneNumber,
        conn.authState?.creds?.me?.id,
        conn.authState?.creds?.me?.lid
    ])
}

function idsParticipante(participante) {

    return identidades([
        participante?.id,
        participante?.jid,
        participante?.lid,
        participante?.pn,
        participante?.phoneNumber
    ])
}

// ============================================================
// 🚪 EXPULSAR AL OWNER QUE LO SOLICITA
// ============================================================

async function sacarOwner(
    conn,
    m,
    identidad
) {

    const clave =
        `${m.chat}:${identidad.owner}`

    const sesion = sesiones.get(clave)

    if (!sesion) return

    if (sesion.expira <= Date.now()) {

        sesiones.delete(clave)

        return
    }

    if (pendientes.has(clave)) return

    // Consumir la sesión antes de ejecutar.
    // Evita expulsiones duplicadas.

    sesiones.delete(clave)

    pendientes.add(clave)

    try {

        const metadata =
            await conn.groupMetadata(m.chat)

        const participantes =
            metadata?.participants || []

        const botIds =
            await resolverIdentidades(
                conn,
                obtenerBotIds(conn)
            )

        const bots = participantes.filter(
            participante =>
                idsParticipante(participante)
                    .some(id => botIds.includes(id))
        )

        if (
            bots.length !== 1 ||
            !esAdministrador(bots[0])
        ) {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '⚠️ Jefe, necesito ser administrador para poder sacarlo del grupo.'
                },
                {
                    quoted: m
                }
            )

            return
        }

        const coincidencias =
            participantes.filter(
                participante =>
                    idsParticipante(participante)
                        .some(id =>
                            identidad.ids.includes(id)
                        )
            )

        // No expulsar si la identidad es ambigua.

        if (coincidencias.length !== 1) {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '⚠️ Jefe, no pude verificar su identidad dentro del grupo.'
                },
                {
                    quoted: m
                }
            )

            return
        }

        const objetivo = coincidencias[0]

        const objetivoIds =
            idsParticipante(objetivo)

        // Nunca expulsar al propio bot.

        if (
            objetivoIds.some(
                id => botIds.includes(id)
            )
        ) {
            return
        }

        // WhatsApp protege al creador del grupo.

        if (
            objetivo.admin === 'superadmin' ||
            objetivo.isSuperAdmin === true ||
            identidades(metadata.owner)
                .some(id =>
                    objetivoIds.includes(id)
                )
        ) {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '⚠️ Jefe, WhatsApp no me permite expulsar al creador del grupo.'
                },
                {
                    quoted: m
                }
            )

            return
        }

        const jid = normalizarJid(
            objetivo.id ||
            objetivo.jid ||
            objetivo.lid
        )

        if (!jid) return

        // Mensaje previo a la expulsión.

        await conn.sendMessage(
            m.chat,
            {
                text: aleatorio(DESPEDIDAS)
            },
            {
                quoted: m
            }
        )

        if (Date.now() < pausaHasta) return

        // Ejecutar únicamente contra el owner
        // que solicitó salir del grupo.

        const resultado =
            await conn.groupParticipantsUpdate(
                m.chat,
                [jid],
                'remove'
            )

        const estado = Array.isArray(resultado)
            ? resultado[0]
            : resultado

        const status = Number(
            estado?.status
        )

        if (status === 200) {

            console.log(
                '[BOT ASISTENTE] Salida voluntaria ejecutada.'
            )

        } else {

            if (status === 429) {

                registrarError({
                    status: 429
                })

                return
            }

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '⚠️ Jefe, WhatsApp no confirmó que pudiera sacarlo del grupo.'
                }
            )
        }

    } catch (error) {

        registrarError(error)

        if (Date.now() < pausaHasta) return

        if (
            Number(error?.output?.statusCode) === 428 ||
            /connection closed/i.test(
                String(error?.message || '')
            )
        ) {
            return
        }

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text:
                        '⚠️ Jefe, no pude ejecutar su orden.'
                },
                {
                    quoted: m
                }
            )

        } catch (sendError) {

            registrarError(sendError)
        }

    } finally {

        pendientes.delete(clave)
    }
}

// ============================================================
// 🤖 DETECTAR CONVERSACIÓN
// ============================================================

const handler = async () => {}

handler.before = async function (
    m,
    contexto = {}
) {

    try {

        const conn = contexto.conn || this

        if (!conn) return

        // 👥 Solo grupos.

        if (!m?.isGroup) return

        if (
            !String(m.chat || '')
                .endsWith('@g.us')
        ) {
            return
        }

        // Ignorar mensajes del propio bot.

        if (
            m.fromMe ||
            m.key?.fromMe ||
            m.isBaileys
        ) {
            return
        }

        if (Date.now() < pausaHasta) return

        if (typeof m.text !== 'string') return

        const texto =
            normalizarTexto(m.text)

        if (!texto) return

        // ====================================================
        // 🔑 PALABRA DE ACTIVACIÓN
        // ====================================================

        const activador =
            texto === 'bot'

        // ====================================================
        // 🚪 ÓRDENES DE SALIDA
        // ====================================================

        const ordenSalida =
            /^(sacame|sacame del grupo|expulsame|echame|eliminame del grupo|quiero salir)$/
                .test(texto)

        // ====================================================
        // ❌ ÓRDENES DE CANCELACIÓN
        // ====================================================

        const cancelar =
            /^(cancelar|nada|olvidalo|dejalo)$/
                .test(texto)

        // Ignorar mensajes que no sean órdenes.

        if (
            !activador &&
            !ordenSalida &&
            !cancelar
        ) {
            return
        }

        // No consultar identidades para órdenes
        // si no existe ninguna sesión activa.

        if (!activador && !sesiones.size) {
            return
        }

        // Exclusivamente owners de global.owner.

        const identidad =
            await identificarOwner(conn, m)

        if (!identidad) return

        const clave =
            `${m.chat}:${identidad.owner}`

        // ====================================================
        // 🔑 ACTIVACIÓN: BOT
        // ====================================================

        if (activador) {

            await activar(
                conn,
                m,
                identidad
            )

            return
        }

        // ====================================================
        // 🔒 VERIFICAR SESIÓN
        // ====================================================

        const sesion = sesiones.get(clave)

        if (!sesion) return

        if (sesion.expira <= Date.now()) {

            sesiones.delete(clave)

            return
        }

        // ====================================================
        // ❌ CANCELAR CONVERSACIÓN
        // ====================================================

        if (cancelar) {

            await cancelarAsistente(
                conn,
                m,
                identidad
            )

            return
        }

        // ====================================================
        // 🚪 EJECUTAR ORDEN
        // ====================================================

        if (ordenSalida) {

            await sacarOwner(
                conn,
                m,
                identidad
            )
        }

    } catch (error) {

        registrarError(error)
    }
}

export default handler
