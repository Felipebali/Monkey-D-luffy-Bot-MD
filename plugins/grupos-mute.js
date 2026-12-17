/**
 * 📂 plugins/mute.js
 * 🤖 WHATSAPP-BOT
 *
 * 🔇 MUTE V2.0 — SMART SILENCE
 *
 * • Identidades PN / LID.
 * • Menciones y mensajes citados.
 * • Caché inteligente de identidades.
 * • Cola de eliminación automática.
 * • Protección contra errores 429.
 * • Validación de registros con Zod.
 * • Owners y administradores protegidos.
 * • Sin mensajes al usuario silenciado.
 * • Conserva la base de datos original.
 * • Node.js 24.
 */

import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { z } from 'zod'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cacheIdentidad: 5 * 60 * 1000,
    cacheMensajes: 10 * 60 * 1000,

    maxIdentidades: 10000,
    maxMensajes: 20000,

    maxCola: 150,
    concurrencia: 1,
    intervalo: 1000,

    timeoutMetadata: 8000,
    timeoutIdentidad: 1500,

    pausa429: 15 * 60 * 1000,

    maxEdadMensaje: 60000
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.mute.v2'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        pausa: 0,

        pendientes: new Set(),

        identidades: new LRUCache({
            max: CONFIG.maxIdentidades,
            ttl: CONFIG.cacheIdentidad
        }),

        procesados: new LRUCache({
            max: CONFIG.maxMensajes,
            ttl: CONFIG.cacheMensajes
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
// 🗃️ VALIDACIÓN DE BASE DE DATOS
// ============================================================

const esquemaMute = z.record(
    z.string(),
    z.boolean()
)

function database() {
    const data = global.db?.data

    if (!data) {
        throw new Error(
            'Base de datos global no disponible.'
        )
    }

    if (!data.chats) {
        data.chats = {}
    }

    return data.chats
}

function groupData(chat, crear = false) {
    const chats = database()

    if (!chats[chat]) {
        if (!crear) return null

        chats[chat] = {}
    }

    const grupo = chats[chat]

    if (grupo.mutedUsers == null) {
        if (!crear) return null

        grupo.mutedUsers = {}
    }

    const resultado = esquemaMute.safeParse(
        grupo.mutedUsers
    )

    if (!resultado.success) {
        throw new Error(
            'Registro mutedUsers inválido.'
        )
    }

    return grupo
}

// ============================================================
// ⏳ TIMEOUT
// ============================================================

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
                '[MUTE] Pausa temporal por límite de WhatsApp.'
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
        `[MUTE] ${etapa}: ${mensaje}`
    )
}

// ============================================================
// 🪪 NORMALIZAR IDENTIDADES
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
    if (!p) return []

    return unicos([
        p.id,
        p.jid,
        p.pn,
        p.phoneNumber,
        normalizar(p.lid, 'lid')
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
// 🔄 RESOLVER IDENTIDADES PN / LID
// ============================================================

async function resolver(
    conn,
    miembros,
    ...valores
) {
    const ids = new Set(
        unicos(valores)
    )

    if (!ids.size) return []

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

                            if (
                                alias &&
                                !alias.endsWith('@s.whatsapp.net')
                            ) {
                                alias = null
                            }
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

                            if (
                                alias &&
                                !alias.endsWith('@lid')
                            ) {
                                alias = null
                            }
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
// ⚡ CACHÉ DE IDENTIDADES
// ============================================================

function guardarIdentidad(chat, ids) {
    if (!identidadValida(ids)) return

    if (ids.length < 2) return

    for (const id of ids) {
        memoria.identidades.set(
            `${chat}:${id}`,
            [...ids]
        )
    }
}

function obtenerIdentidadCache(chat, ids) {
    const resultado = new Set(ids)

    for (const id of ids) {
        const guardados =
            memoria.identidades.get(
                `${chat}:${id}`
            )

        if (!Array.isArray(guardados)) {
            continue
        }

        for (const alias of guardados) {
            resultado.add(alias)
        }
    }

    const identidades = [...resultado]

    return identidadValida(identidades)
        ? identidades
        : ids
}

// ============================================================
// 👑 OWNERS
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
            resolver(
                conn,
                miembros,
                id
            )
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
// 📋 METADATA DEL GRUPO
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
            'No pude consultar los participantes.'
        )
    }

    return metadata
}

// ============================================================
// 🔐 VERIFICAR IDENTIDAD Y PERMISOS
// ============================================================

async function verificar(
    conn,
    chat,
    identidades,
    metadata = null
) {
    const meta =
        metadata ||
        await metadataGrupo(conn, chat)

    const miembros =
        meta.participants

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

    const ownerIncierto =
        owners.length === 0 ||
        owners.some(ids => {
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
            meta.owner,
            meta.ownerPn
        ])
    )

    const esBot = coincide(
        usuarioIds,
        botIds
    )

    if (usuario) {
        guardarIdentidad(
            chat,
            usuarioIds
        )
    }

    return {
        usuario,
        usuarioIds,
        bot,
        botIds,
        owner,
        ownerIncierto,
        creador,
        esBot,

        protegido:
            owner ||
            ownerIncierto ||
            creador ||
            esBot ||
            esAdmin(usuario)
    }
}

// ============================================================
// 🔇 REGISTROS DEL MUTE
// ============================================================

function hasMute(chat, ids) {
    const grupo = groupData(chat)

    if (!grupo) return false

    const registros =
        grupo.mutedUsers

    return ids.some(id =>
        Object.hasOwn(registros, id) &&
        registros[id] === true
    )
}

function setMute(chat, ids, value) {
    const grupo = groupData(
        chat,
        true
    )

    const registros =
        grupo.mutedUsers

    // También reconoce claves antiguas
    // que tengan identificadores de dispositivo.

    for (const clave of Object.keys(registros)) {
        if (
            ids.includes(
                normalizar(clave)
            )
        ) {
            delete registros[clave]
        }
    }

    if (value) {
        for (const id of ids) {
            registros[id] = true
        }
    }
}

// ============================================================
// 👤 OBTENER USUARIO MENCIONADO O CITADO
// ============================================================

function obtenerObjetivo(m) {
    const mencionado =
        m.mentionedJid?.[0]

    if (mencionado) {
        return unicos([
            mencionado
        ])
    }

    if (m.quoted) {
        return unicos([
            m.quoted.sender,
            m.quoted.senderAlt,
            m.quoted.key?.participant,
            m.quoted.key?.participantAlt
        ])
    }

    return []
}

async function reaccionar(m, emoji) {
    try {
        if (typeof m.react === 'function') {
            await m.react(emoji)
        }
    } catch {}
}

// ============================================================
// 🤖 COMANDOS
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

    const command = String(
        contexto.command || ''
    ).toLowerCase()

    const usedPrefix =
        contexto.usedPrefix || '.'

    const unmute = [
        'unmute',
        'desilenciar'
    ].includes(command)

    try {
        const metadata =
            await metadataGrupo(
                conn,
                chat
            )

        const permisos = await verificar(
            conn,
            chat,
            unicos([
                m.sender,
                m.senderAlt,
                m.key?.participant,
                m.key?.participantAlt
            ]),
            metadata
        )

        const autorizado =
            contexto.isOwner ||
            contexto.isROwner ||
            permisos.owner ||
            esAdmin(permisos.usuario)

        if (!autorizado) {
            return m.reply(
                '⚠️ Solo los administradores pueden usar este comando.'
            )
        }

        if (
            !unmute &&
            !esAdmin(permisos.bot)
        ) {
            return m.reply(
                '⚠️ Necesito ser administrador para borrar mensajes.'
            )
        }

        const objetivo =
            obtenerObjetivo(m)

        if (!objetivo.length) {
            return m.reply(
                `✏️ Uso: ${usedPrefix}${command} @usuario\n` +
                'También podés responder a un mensaje.'
            )
        }

        const resultado = await verificar(
            conn,
            chat,
            objetivo,
            metadata
        )

        if (
            !resultado.usuario ||
            !resultado.usuarioIds.length
        ) {
            return m.reply(
                '❌ No encontré al usuario en el grupo.'
            )
        }

        // Las protecciones impiden silenciar,
        // pero permiten limpiar un mute anterior.

        if (!unmute) {
            if (resultado.owner) {
                await reaccionar(m, '❌')

                return m.reply(
                    '👑 No podés silenciar a un owner.'
                )
            }

            if (resultado.ownerIncierto) {
                return m.reply(
                    '⚠️ No pude verificar la identidad del usuario.'
                )
            }

            if (
                resultado.creador ||
                esAdmin(resultado.usuario)
            ) {
                return m.reply(
                    '⚠️ No podés silenciar a un administrador.'
                )
            }

            if (resultado.esBot) {
                return m.reply(
                    '⚠️ No podés silenciar al bot.'
                )
            }
        }

        if (
            !unmute &&
            Date.now() < memoria.pausa
        ) {
            return m.reply(
                '⏳ El sistema de mute está temporalmente pausado.'
            )
        }

        const ids =
            resultado.usuarioIds

        const idsCache =
            obtenerIdentidadCache(
                chat,
                ids
            )

        // Para desilenciar se incluyen los alias
        // conocidos, sin mezclar identidades
        // contradictorias.

        setMute(
            chat,
            unmute ? idsCache : ids,
            !unmute
        )

        guardarIdentidad(
            chat,
            ids
        )

        console.log(
            `[MUTE] ${unmute ? 'Desilenciado' : 'Silenciado'}:`,
            ids
        )

        await reaccionar(m, '✅')

        return m.reply(
            unmute

                ? '🔊 Usuario desilenciado correctamente.'

                : '🔇 Usuario silenciado correctamente. Sus próximos mensajes serán eliminados.'
        )

    } catch (error) {
        registrarError(
            'Comando',
            error
        )

        return m.reply(
            '❌ No pude actualizar el mute.'
        )
    }
}

// ============================================================
// 🗑️ ELIMINACIÓN AUTOMÁTICA
// ============================================================

async function eliminarMensaje(
    conn,
    chat,
    key,
    identidades,
    clave,
    recibido
) {
    if (Date.now() < memoria.pausa) {
        return
    }

    if (
        Date.now() - recibido >
        CONFIG.maxEdadMensaje
    ) {
        return
    }

    const grupo = groupData(chat)

    if (!grupo) return

    if (
        !Object.values(
            grupo.mutedUsers
        ).some(value => value === true)
    ) {
        return
    }

    // Los permisos siempre se comprueban
    // nuevamente antes de borrar.

    const permisos = await verificar(
        conn,
        chat,
        identidades
    )

    if (!permisos.usuario) return
    if (permisos.protegido) return
    if (!esAdmin(permisos.bot)) return

    if (
        !hasMute(
            chat,
            permisos.usuarioIds
        )
    ) {
        return
    }

    if (Date.now() < memoria.pausa) {
        return
    }

    if (
        Date.now() - recibido >
        CONFIG.maxEdadMensaje
    ) {
        return
    }

    const participante =
        key.participant ||
        permisos.usuario.id ||
        permisos.usuario.jid

    if (!participante) return

    if (
        !permisos.usuarioIds.includes(
            normalizar(participante)
        )
    ) {
        return
    }

    const deleteKey = {
        ...key,
        remoteJid: chat,
        fromMe: false,
        id: key.id,
        participant: participante
    }

    await conn.sendMessage(
        chat,
        {
            delete: deleteKey
        }
    )

    memoria.procesados.set(
        clave,
        true
    )

    console.log(
        '[MUTE] 🗑️ Solicitud de eliminación enviada.'
    )
}

// ============================================================
// 🚨 DETECCIÓN AUTOMÁTICA
// ============================================================

handler.before = async function (
    m,
    contexto = {}
) {
    const conn =
        contexto.conn || this

    const chat =
        m.chat ||
        m.key?.remoteJid

    if (
        !conn ||
        !String(chat || '').endsWith('@g.us')
    ) {
        return
    }

    if (!m.key?.id) return
    if (!m.message) return

    if (
        m.fromMe ||
        m.key?.fromMe
    ) {
        return
    }

    if (
        contexto.isOwner ||
        contexto.isROwner ||
        contexto.isAdmin
    ) {
        return
    }

    if (
        Date.now() < memoria.pausa
    ) {
        return
    }

    try {
        const grupo = groupData(chat)

        if (!grupo) return

        const silenciados =
            Object.keys(
                grupo.mutedUsers
            ).filter(id =>
                grupo.mutedUsers[id] === true
            )

        if (!silenciados.length) {
            return
        }

        const identidades = unicos([
            m.sender,
            m.senderAlt,
            m.key?.participant,
            m.key?.participantAlt,
            m.participant
        ])

        if (
            !identidadValida(identidades)
        ) {
            return
        }

        const cache =
            obtenerIdentidadCache(
                chat,
                identidades
            )

        const posibleMute =
            hasMute(chat, cache)

        // Si no coincide directamente, solo
        // consultar cuando falte resolver PN/LID.

        if (
            !posibleMute &&
            cache.length === 2
        ) {
            return
        }

        const clave =
            `${chat}:${m.key.id}`

        if (
            memoria.procesados.has(clave) ||
            memoria.pendientes.has(clave)
        ) {
            return
        }

        const cantidad =
            memoria.cola.size +
            memoria.cola.pending

        if (
            cantidad >= CONFIG.maxCola
        ) {
            return
        }

        const recibido =
            Date.now()

        const key = {
            ...m.key
        }

        memoria.pendientes.add(
            clave
        )

        // No bloquear el dispatcher principal.

        memoria.cola.add(async () => {
            try {
                await eliminarMensaje(
                    conn,
                    chat,
                    key,
                    identidades,
                    clave,
                    recibido
                )

            } catch (error) {
                registrarError(
                    'Eliminar mensaje',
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

handler.help = [
    'mute',
    'silenciar',
    'unmute',
    'desilenciar'
]

handler.tags = ['group']

handler.command =
    /^(mute|silenciar|unmute|desilenciar)$/i

handler.group = true

export default handler
