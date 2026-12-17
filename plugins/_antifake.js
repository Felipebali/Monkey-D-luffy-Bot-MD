/**
 * 📂 plugins/antifake-offline.js
 * 🤖 WHATSAPP-BOT
 *
 * 🛡️ ANTIFAKE V2.0
 * SMART PHONE PROTECTION
 *
 * • Prefijo internacional +505.
 * • Identificación PN / LID.
 * • Protección de owners y administradores.
 * • Cola inteligente.
 * • Prevención de expulsiones duplicadas.
 * • Protección ante errores 429.
 * • Sin menciones ocultas.
 * • Sin mensajes privados.
 * • Node.js 24.
 */

import { parsePhoneNumberFromString } from 'libphonenumber-js'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    prefijo: '505',
    pais: 'NI',

    esperaExpulsion: 2000,
    pausa429: 15 * 60 * 1000,

    timeoutMetadata: 8000,
    timeoutIdentidad: 1500,

    maxCola: 100,
    maxCache: 5000,

    intervalo: 3000,
    concurrencia: 1
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.antifake.v2'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        pausa: 0,

        pendientes: new Set(),

        eventos: new LRUCache({
            max: CONFIG.maxCache,
            ttl: 10 * 60 * 1000
        }),

        errores: new LRUCache({
            max: 100,
            ttl: 60000
        }),

        cola: new PQueue({
            concurrency: CONFIG.concurrencia,
            intervalCap: 1,
            interval: CONFIG.intervalo
        })
    }
}

const memoria = globalThis[KEY]

// ============================================================
// ⏳ UTILIDADES
// ============================================================

const esperar = ms =>
    new Promise(resolve =>
        setTimeout(resolve, ms)
    )

async function timeout(promesa, ms) {
    let timer

    try {
        return await Promise.race([
            Promise.resolve(promesa),

            new Promise(resolve => {
                timer = setTimeout(
                    () => resolve(null),
                    ms
                )
            })
        ])
    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// 📡 PROTECCIÓN CONTRA ERRORES 429
// ============================================================

function detectar429(error) {
    const status =
        error?.output?.statusCode ||
        error?.statusCode ||
        error?.status

    return (
        Number(status) === 429 ||
        /too many requests|rate.overlimit|\b429\b/i.test(
            String(error?.message || '')
        )
    )
}

function registrarError(etapa, error) {
    if (detectar429(error)) {
        memoria.pausa =
            Date.now() + CONFIG.pausa429

        if (!memoria.errores.has('429')) {
            memoria.errores.set('429', true)

            console.warn(
                '[ANTIFAKE] Pausa temporal por límite de WhatsApp.'
            )
        }

        return
    }

    const mensaje = String(
        error?.message || 'Error desconocido'
    )
        .replace(/[\r\n]+/g, ' ')
        .slice(0, 180)

    const clave = `${etapa}:${mensaje}`

    if (memoria.errores.has(clave)) return

    memoria.errores.set(clave, true)

    console.error(
        `[ANTIFAKE] ${etapa}: ${mensaje}`
    )
}

// ============================================================
// 💾 CONFIGURACIÓN DEL GRUPO
// ============================================================

function obtenerChat(chat, crear = false) {
    const data = global.db?.data

    if (!data) return null

    if (!data.chats) {
        if (!crear) return null

        data.chats = {}
    }

    if (!data.chats[chat] && crear) {
        data.chats[chat] = {}
    }

    return data.chats[chat] || null
}

function estaActivo(chat) {
    return obtenerChat(chat)?.antifake === true
}

// ============================================================
// 👤 NORMALIZAR IDENTIDADES
// ============================================================

function normalizar(
    valor,
    dominio = 's.whatsapp.net'
) {
    if (!valor) return ''

    let jid = String(valor)
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid =
            jid.replace(/^\+/, '') +
            '@' +
            dominio
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function unicos(valores) {
    return [
        ...new Set(
            valores
                .map(id => normalizar(id))
                .filter(Boolean)
        )
    ]
}

function coincide(a, b) {
    return a.some(id => b.includes(id))
}

function idsParticipante(p) {
    if (typeof p === 'string') {
        return unicos([p])
    }

    return unicos([
        p?.id,
        p?.jid,
        p?.pn,
        p?.phoneNumber,
        normalizar(p?.lid, 'lid')
    ])
}

function identidadValida(ids) {
    const pn = ids.filter(id =>
        id.endsWith('@s.whatsapp.net')
    )

    const lid = ids.filter(id =>
        id.endsWith('@lid')
    )

    return (
        ids.length > 0 &&
        pn.length <= 1 &&
        lid.length <= 1
    )
}

// ============================================================
// 🔄 RESOLVER PN / LID
// ============================================================

async function resolver(
    conn,
    miembros,
    ...valores
) {
    const ids = new Set(
        unicos(valores)
    )

    const mapping =
        conn.signalRepository?.lidMapping

    if (mapping) {
        await Promise.all(
            [...ids].map(async jid => {
                try {
                    let alias = null

                    if (jid.endsWith('@lid')) {
                        if (
                            typeof mapping.getPNForLID ===
                            'function'
                        ) {
                            alias = await timeout(
                                mapping.getPNForLID(jid),
                                CONFIG.timeoutIdentidad
                            )

                            alias = normalizar(
                                alias,
                                's.whatsapp.net'
                            )
                        }

                    } else {
                        if (
                            typeof mapping.getLIDForPN ===
                            'function'
                        ) {
                            alias = await timeout(
                                mapping.getLIDForPN(jid),
                                CONFIG.timeoutIdentidad
                            )

                            alias = normalizar(
                                alias,
                                'lid'
                            )
                        }
                    }

                    if (alias) {
                        ids.add(alias)
                    }

                } catch (error) {
                    if (detectar429(error)) {
                        registrarError(
                            'Identidad',
                            error
                        )
                    }
                }
            })
        )
    }

    const encontrados = miembros.filter(p =>
        coincide(
            idsParticipante(p),
            [...ids]
        )
    )

    if (encontrados.length > 1) {
        return []
    }

    if (encontrados.length === 1) {
        for (
            const id of idsParticipante(
                encontrados[0]
            )
        ) {
            ids.add(id)
        }
    }

    const resultado = [...ids]

    return identidadValida(resultado)
        ? resultado
        : []
}

// ============================================================
// 🌎 VERIFICAR NÚMERO TELEFÓNICO REAL
// ============================================================

function verificarPrefijo(ids) {
    const pn = ids.find(id =>
        id.endsWith('@s.whatsapp.net')
    )

    // Nunca interpretar un LID como teléfono.

    if (!pn) return null

    const numero = pn.split('@')[0]

    try {
        const telefono =
            parsePhoneNumberFromString(
                '+' + numero
            )

        if (!telefono) return null

        if (!telefono.isPossible()) {
            return null
        }

        if (
            telefono.countryCallingCode !==
            CONFIG.prefijo
        ) {
            return null
        }

        if (
            telefono.country !== CONFIG.pais
        ) {
            return null
        }

        return {
            jid: pn,
            numero,
            prefijo:
                '+' + telefono.countryCallingCode,

            internacional:
                telefono.formatInternational(),

            pais: 'Nicaragua'
        }

    } catch {
        return null
    }
}

// ============================================================
// 👑 PROTECCIÓN DE OWNERS
// ============================================================

async function obtenerOwners(
    conn,
    miembros
) {
    const lista = Array.isArray(global.owner)
        ? global.owner
        : [global.owner]

    const originales = unicos(
        lista.map(owner =>
            Array.isArray(owner)
                ? owner[0]
                : owner
        )
    )

    const resueltos = await Promise.all(
        originales.map(id =>
            resolver(conn, miembros, id)
        )
    )

    return originales.map((id, i) =>
        unicos([
            id,
            ...resueltos[i]
        ])
    )
}

// ============================================================
// 🛡️ ADMINISTRADORES
// ============================================================

function esAdmin(p) {
    return Boolean(
        p?.admin === 'admin' ||
        p?.admin === 'superadmin' ||
        p?.isAdmin === true ||
        p?.isSuperAdmin === true
    )
}

function buscarParticipante(
    miembros,
    ids
) {
    const encontrados = miembros.filter(p =>
        coincide(
            idsParticipante(p),
            ids
        )
    )

    return encontrados.length === 1
        ? encontrados[0]
        : null
}

// ============================================================
// 📋 METADATA ACTUALIZADA
// ============================================================

async function metadataGrupo(conn, chat) {
    const metadata = await timeout(
        conn.groupMetadata(chat),
        CONFIG.timeoutMetadata
    )

    if (
        !Array.isArray(
            metadata?.participants
        )
    ) {
        throw new Error(
            'No pude verificar los participantes.'
        )
    }

    return metadata
}

// ============================================================
// 🔐 VERIFICAR PROTECCIONES
// ============================================================

async function verificar(
    conn,
    chat,
    identidades
) {
    const metadata =
        await metadataGrupo(conn, chat)

    const miembros =
        metadata.participants

    const [
        usuarioIds,
        botIds,
        owners
    ] = await Promise.all([

        resolver(
            conn,
            miembros,
            ...identidades
        ),

        resolver(
            conn,
            miembros,
            conn.user?.id,
            conn.user?.jid,
            normalizar(conn.user?.lid, 'lid')
        ),

        obtenerOwners(
            conn,
            miembros
        )
    ])

    const usuario = buscarParticipante(
        miembros,
        usuarioIds
    )

    const bot = buscarParticipante(
        miembros,
        botIds
    )

    const owner = owners.some(ids =>
        coincide(ids, usuarioIds)
    )

    const ownerIncierto = owners.some(ids => {
        if (coincide(ids, usuarioIds)) {
            return false
        }

        return !ids.some(id =>
            usuarioIds.some(usuarioId =>
                id.split('@')[1] ===
                usuarioId.split('@')[1]
            )
        )
    })

    const creador = coincide(
        usuarioIds,
        unicos([
            metadata.owner,
            metadata.ownerPn
        ])
    )

    return {
        usuario,
        usuarioIds,
        bot,
        owner,

        protegido:
            owner ||
            ownerIncierto ||
            creador ||
            esAdmin(usuario) ||
            coincide(usuarioIds, botIds)
    }
}

// ============================================================
// 🔘 COMANDOS .ANTIFAKE / .ANTIVIRTUALES
// ============================================================

const handler = async (
    m,
    contexto = {}
) => {
    const conn = contexto.conn

    const chat =
        m.chat ||
        m.key?.remoteJid

    if (
        !conn ||
        !String(chat || '').endsWith('@g.us')
    ) {
        return
    }

    try {
        const permisos = await verificar(
            conn,
            chat,
            unicos([
                m.sender,
                m.key?.participant,
                m.key?.participantAlt,
                m.participant
            ])
        )

        const autorizado =
            contexto.isOwner ||
            contexto.isROwner ||
            permisos.owner ||
            esAdmin(permisos.usuario)

        if (!autorizado) {
            return conn.sendMessage(chat, {
                text:
                    '⛔ Solo admins y owners.'
            })
        }

        const configuracion =
            obtenerChat(chat, true)

        if (!configuracion) {
            throw new Error(
                'Base de datos no disponible.'
            )
        }

        const nuevoEstado =
            configuracion.antifake !== true

        if (
            nuevoEstado &&
            !esAdmin(permisos.bot)
        ) {
            return conn.sendMessage(chat, {
                text:
                    '⚠️ Necesito ser administrador.'
            })
        }

        configuracion.antifake =
            nuevoEstado

        await conn.sendMessage(chat, {
            text: nuevoEstado

                ? '🛡️ *ANTIFAKE ACTIVADO*\n\n' +
                  '🇳🇮 Prefijo bloqueado: +505\n\n' +
                  'Admins y owners protegidos.'

                : '🔕 *ANTIFAKE DESACTIVADO*'
        })

    } catch (error) {
        registrarError(
            'Configuración',
            error
        )

        try {
            await conn.sendMessage(chat, {
                text:
                    '❌ No pude cambiar el estado del antifake.'
            })
        } catch {}
    }
}

// ============================================================
// 🚫 PROCESAR NUEVO PARTICIPANTE
// ============================================================

async function procesarIngreso(
    conn,
    chat,
    identidades
) {
    if (Date.now() < memoria.pausa) return
    if (!estaActivo(chat)) return

    // ========================================================
    // 🛡️ VERIFICACIÓN INICIAL
    // ========================================================

    const permisos = await verificar(
        conn,
        chat,
        identidades
    )

    if (!permisos.usuario) return
    if (permisos.protegido) return
    if (!esAdmin(permisos.bot)) return

    const telefono = verificarPrefijo(
        permisos.usuarioIds
    )

    if (!telefono) return

    const objetivo = normalizar(
        permisos.usuario.id ||
        permisos.usuario.jid
    )

    if (!objetivo) return

    if (Date.now() < memoria.pausa) return
    if (!estaActivo(chat)) return

    // ========================================================
    // ⚠️ AVISO VISIBLE
    // ========================================================

    await conn.sendMessage(chat, {
        text:
            '🚨 *ANTIFAKE*\n\n' +

            `👤 @${objetivo.split('@')[0]}\n` +

            '🌎 País: Nicaragua\n' +

            '📞 Prefijo: +505\n\n' +

            '⛔ Expulsión en 2 segundos.',

        mentions: [objetivo]
    })

    await esperar(
        CONFIG.esperaExpulsion
    )

    // ========================================================
    // 🔐 VERIFICACIÓN FINAL
    // ========================================================

    if (Date.now() < memoria.pausa) return
    if (!estaActivo(chat)) return

    const final = await verificar(
        conn,
        chat,
        permisos.usuarioIds
    )

    if (!final.usuario) return
    if (final.protegido) return
    if (!esAdmin(final.bot)) return

    const telefonoFinal = verificarPrefijo(
        final.usuarioIds
    )

    if (!telefonoFinal) return

    if (
        telefonoFinal.jid !== telefono.jid
    ) {
        return
    }

    const jidFinal = normalizar(
        final.usuario.id ||
        final.usuario.jid
    )

    if (!jidFinal) return

    if (Date.now() < memoria.pausa) return
    if (!estaActivo(chat)) return

    // ========================================================
    // ⛔ EXPULSAR PARTICIPANTE
    // ========================================================

    const respuesta =
        await conn.groupParticipantsUpdate(
            chat,
            [jidFinal],
            'remove'
        )

    const resultados = Array.isArray(respuesta)
        ? respuesta
        : []

    if (
        resultados.some(item =>
            Number(item?.status) === 429
        )
    ) {
        registrarError(
            'Expulsión',
            {
                status: 429,
                message: 'Rate limit'
            }
        )

        return
    }

    // ========================================================
    // 🔎 CONFIRMAR EXPULSIÓN
    // ========================================================

    const confirmado = resultados.some(item =>
        Number(item?.status) === 200
    )

    if (confirmado) {
        console.log(
            '[ANTIFAKE] ✅ Expulsión confirmada | Prefijo +505'
        )

        return
    }

    const metadata = await metadataGrupo(
        conn,
        chat
    )

    const presente =
        metadata.participants.some(p =>
            coincide(
                idsParticipante(p),
                final.usuarioIds
            )
        )

    if (!presente) {
        console.log(
            '[ANTIFAKE] Participante ya no presente.'
        )
    } else {
        console.warn(
            '[ANTIFAKE] No se confirmó la expulsión.'
        )
    }
}

// ============================================================
// 📡 DETECTAR INGRESOS
// ============================================================

handler.all = async function (m) {
    const conn =
        this?.groupMetadata
            ? this
            : global.conn

    const chat =
        m?.chat ||
        m?.key?.remoteJid

    if (
        !conn ||
        !String(chat || '').endsWith('@g.us')
    ) {
        return
    }

    if (Date.now() < memoria.pausa) {
        return
    }

    if (!estaActivo(chat)) {
        return
    }

    try {
        const action =
            m.messageStubType

        const tipo =
            String(action || '')
                .toLowerCase()

        const ingreso =
            Number(action) === 27 ||
            tipo === 'group_participant_add' ||
            tipo === 'participant_add'

        if (!ingreso) return

        const participantes =
            m.messageStubParameters ||
            m.participants ||
            []

        if (
            !Array.isArray(participantes) ||
            !participantes.length
        ) {
            return
        }

        for (const participante of participantes) {
            const identidades =
                idsParticipante(participante)

            if (!identidades.length) {
                continue
            }

            // Si existe un PN conocido de otro
            // prefijo, evitar consultas innecesarias.

            const pn = identidades.find(id =>
                id.endsWith('@s.whatsapp.net')
            )

            if (
                pn &&
                !verificarPrefijo(identidades)
            ) {
                continue
            }

            const identidad =
                pn || identidades[0]

            const clave =
                `${chat}:${identidad}`

            const evento =
                m.key?.id
                    ? `${chat}:${m.key.id}:${identidad}`
                    : null

            if (
                evento &&
                memoria.eventos.has(evento)
            ) {
                continue
            }

            if (
                memoria.pendientes.has(clave)
            ) {
                continue
            }

            const cantidad =
                memoria.cola.size +
                memoria.cola.pending

            if (
                cantidad >= CONFIG.maxCola
            ) {
                continue
            }

            memoria.pendientes.add(clave)

            if (evento) {
                memoria.eventos.set(
                    evento,
                    true
                )
            }

            // No bloquear el dispatcher.

            memoria.cola.add(async () => {
                try {
                    await procesarIngreso(
                        conn,
                        chat,
                        identidades
                    )

                } catch (error) {
                    registrarError(
                        'Ingreso',
                        error
                    )

                } finally {
                    memoria.pendientes.delete(
                        clave
                    )
                }

            }).catch(error => {
                memoria.pendientes.delete(
                    clave
                )

                registrarError(
                    'Cola',
                    error
                )
            })
        }

    } catch (error) {
        registrarError(
            'Detección',
            error
        )
    }
}

// ============================================================
// 📌 EXPORTACIÓN
// ============================================================

handler.help = ['antifake']
handler.tags = ['group']
handler.command = /^(antifake|antivirtuales)$/i
handler.group = true

export default handler
