/**
 * 📂 plugins/antifake-offline.js
 * 🤖 WHATSAPP-BOT
 *
 * 🛡️ ANTIFAKE V3.1 — SMART SCAN
 * SMART PHONE PROTECTION
 *
 * • Solo permite teléfonos con +598 (Uruguay) o +54 (Argentina).
 * • Bloquea los demás prefijos internacionales comprobados.
 * • Barrido de integrantes existentes al activar en grupos autorizados.
 * • Escaneo silencioso con resumen y cancelación al desactivar.
 * • Protege siempre +598 (Uruguay) y +54 (Argentina).
 * • No expulsa si la identidad PN/LID es ambigua.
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
    prefijosProtegidos: ['598', '54'],

    // Solo estos grupos permiten el barrido de integrantes existentes.
    // En los demás se conserva la protección de nuevos ingresos.
    gruposBarrido: new Set([
        '120363416936369807@g.us',
        '120363407332966093@g.us',
        '120363411879032168@g.us',
        '120363431552029002@g.us',
        '120363414746978056@g.us',
        '120363433317962849@g.us',
        '120363415358827674@g.us'
    ]),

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

// Conservar la cola y la pausa también durante una recarga del plugin.
if (!(memoria.barridos instanceof Map)) {
    memoria.barridos = new Map()
}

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

// Los identificadores sin dominio pueden ser LID, no números.
// Solo interpretamos como teléfono un PN explícito o un número con +.
function identidadExplicita(valor) {
    const texto = String(valor || '').trim()

    if (!texto.includes('@') && !/^\+\d+$/.test(texto)) {
        return ''
    }

    return normalizar(texto)
}

function idsParticipante(p) {
    if (typeof p === 'string') {
        return unicos([identidadExplicita(p)])
    }

    return unicos([
        identidadExplicita(p?.id),
        identidadExplicita(p?.jid),
        normalizar(p?.pn, 's.whatsapp.net'),
        normalizar(p?.phoneNumber, 's.whatsapp.net'),
        normalizar(p?.lid, 'lid')
    ])
}

function paisProtegido(ids) {
    return ids.some(valor => {
        const jid = identidadExplicita(valor)
        if (!jid.endsWith('@s.whatsapp.net')) return false

        const numero = jid.split('@')[0]
        return CONFIG.prefijosProtegidos.some(prefijo =>
            numero.startsWith(prefijo)
        )
    })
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

const nombresRegiones = new Intl.DisplayNames(['es-UY'], {
    type: 'region',
    fallback: 'none'
})

function verificarPrefijo(ids) {
    // Ante identidades contradictorias o protegidas, no actuar.
    if (!identidadValida(ids) || paisProtegido(ids)) return null

    const pn = ids.find(id => id.endsWith('@s.whatsapp.net'))

    // Nunca interpretar los dígitos de un LID como teléfono.
    if (!pn) return null

    const numero = pn.split('@')[0]

    try {
        const telefono = parsePhoneNumberFromString('+' + numero)

        if (!telefono || !telefono.isPossible()) return null

        const prefijo = String(telefono.countryCallingCode || '')

        if (!/^\d{1,3}$/.test(prefijo)) return null

        // Lista blanca: todos los demás prefijos comprobados se bloquean.
        if (CONFIG.prefijosProtegidos.includes(prefijo)) return null

        return {
            jid: pn,
            numero,
            prefijo: '+' + prefijo,
            internacional: telefono.formatInternational(),
            pais: telefono.country
                ? nombresRegiones.of(telefono.country) || 'No determinada'
                : 'No determinada (prefijo compartido o internacional)'
        }
    } catch {
        return null
    }
}

// Seleccionar un JID que realmente pertenezca al participante verificado,
// sin convertir un ID numérico sin dominio en un número de teléfono.
function jidParticipante(participante, ids) {
    if (!participante) return ''

    const candidatos = [
        identidadExplicita(typeof participante === 'string' ? participante : participante.id),
        identidadExplicita(participante.jid),
        ...idsParticipante(participante)
    ]

    return candidatos.find(jid => jid && ids.includes(jid)) || ''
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
        ownerIncierto,

        protegido:
            paisProtegido(identidades) ||
            paisProtegido(usuarioIds) ||
            paisProtegido(idsParticipante(usuario)) ||
            owner ||
            ownerIncierto ||
            creador ||
            esAdmin(usuario) ||
            coincide(usuarioIds, botIds)
    }
}

// ============================================================
// 🧹 BARRIDO DE INTEGRANTES EXISTENTES
// ============================================================

function barridoVigente(chat, token) {
    return (
        CONFIG.gruposBarrido.has(chat) &&
        memoria.barridos.get(chat) === token &&
        estaActivo(chat)
    )
}

async function barrerGrupo(conn, chat, token) {
    const vigente = () => barridoVigente(chat, token)
    if (!vigente()) return

    const datos = {
        total: 0,
        revisados: 0,
        expulsado: 0,
        protegido: 0,
        sin_verificar: 0,
        omitido: 0,
        fallo: 0
    }

    let motivo = ''

    try {
        if (Date.now() < memoria.pausa) {
            motivo = 'Pausa por límite de WhatsApp.'
            return
        }

        const metadata = await metadataGrupo(conn, chat)
        const miembros = metadata.participants.slice()
        datos.total = miembros.length

        for (const miembro of miembros) {
            if (!vigente()) {
                motivo = 'Limpieza cancelada.'
                break
            }

            if (Date.now() < memoria.pausa) {
                motivo = 'Pausa por límite de WhatsApp.'
                break
            }

            const identidades = idsParticipante(miembro)

            // Los admins y los prefijos permitidos no necesitan entrar a la cola.
            if (esAdmin(miembro) || paisProtegido(identidades)) {
                datos.protegido++
                datos.revisados++
                continue
            }

            if (!identidadValida(identidades)) {
                datos.sin_verificar++
                datos.revisados++
                continue
            }

            // No llenar la cola global con cientos de usuarios.
            while (
                vigente() &&
                Date.now() >= memoria.pausa &&
                memoria.cola.size + memoria.cola.pending >= CONFIG.maxCola
            ) {
                await esperar(500)
            }

            if (!vigente() || Date.now() < memoria.pausa) {
                motivo = vigente()
                    ? 'Pausa por límite de WhatsApp.'
                    : 'Limpieza cancelada.'
                break
            }

            // Un integrante por tarea: respeta el intervalo de la cola.
            // No se bloquea el dispatcher y se revalida el grupo en cada tarea.
            let resultado

            try {
                resultado = await memoria.cola.add(async () => {
                    if (!vigente()) return 'interrumpido'
                    if (Date.now() < memoria.pausa) return 'pausa'

                    return procesarIngreso(conn, chat, identidades, {
                        silencioso: true,
                        vigente
                    })
                })
            } catch (error) {
                registrarError('Barrido', error)
                resultado = detectar429(error) ? 'pausa' : 'fallo'
            }

            if (resultado === 'interrumpido' || resultado === 'pausa') {
                motivo = resultado === 'pausa'
                    ? 'Pausa por límite de WhatsApp.'
                    : 'Limpieza cancelada.'
                break
            }

            if (resultado === 'sin_admin') {
                motivo = 'Ya no tengo permisos de administrador.'
                break
            }

            if (Object.hasOwn(datos, resultado)) {
                datos[resultado]++
            } else {
                datos.fallo++
            }

            datos.revisados++
        }
    } catch (error) {
        registrarError('Barrido inicial', error)
        motivo = detectar429(error)
            ? 'Pausa por límite de WhatsApp.'
            : 'No pude completar la consulta del grupo.'
    } finally {
        // Un barrido antiguo nunca cancela otro iniciado posteriormente.
        if (memoria.barridos.get(chat) === token) {
            memoria.barridos.delete(chat)

            const pendientes = Math.max(0, datos.total - datos.revisados)

            const resumen =
                '🛡️ *ANTIFAKE · LIMPIEZA*\n\n' +
                '👥 Integrantes: ' + datos.total + '\n' +
                '🔎 Revisados: ' + datos.revisados + '\n' +
                '✅ Protegidos: ' + datos.protegido + '\n' +
                '⛔ Expulsados: ' + datos.expulsado + '\n' +
                '🔐 Sin verificar: ' + datos.sin_verificar + '\n' +
                '↪️ Omitidos: ' + datos.omitido + '\n' +
                '⚠️ Fallos: ' + datos.fallo + '\n' +
                '⏳ Pendientes: ' + pendientes + '\n\n' +
                (motivo ? '_' + motivo + '_' : '_Revisión finalizada._')

            console.log('[ANTIFAKE] Resumen de limpieza:', chat, datos, motivo)

            // Si WhatsApp aplicó una pausa, no forzar otro envío durante el límite.
            if (estaActivo(chat) && Date.now() >= memoria.pausa) {
                try {
                    await conn.sendMessage(chat, { text: resumen })
                } catch (error) {
                    registrarError('Resumen de limpieza', error)
                }
            }
        }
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
                identidadExplicita(m.sender),
                identidadExplicita(m.key?.participant),
                identidadExplicita(m.key?.participantAlt),
                identidadExplicita(m.participant)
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

        const escanear =
            nuevoEstado && CONFIG.gruposBarrido.has(chat)

        const token = escanear ? Symbol('barrido') : null

        if (token) {
            memoria.barridos.set(chat, token)
        } else {
            memoria.barridos.delete(chat)
        }

        await conn.sendMessage(chat, {
            text: nuevoEstado

                ? '🛡️ *ANTIFAKE ACTIVADO*\n\n' +
                  '🇺🇾 Uruguay (+598)\n' +
                  '🇦🇷 Argentina (+54)\n\n' +
                  '⛔ Los demás prefijos serán bloqueados.\n' +
                  '_Admins y owners protegidos._' +
                  (escanear
                      ? (Date.now() < memoria.pausa
                          ? '\n\n⏳ Limpieza en pausa por límite de WhatsApp. Volvé a activar cuando termine la pausa.'
                          : '\n\n🔎 Iniciando revisión de los integrantes actuales.')
                      : '\n\n_Solo se revisarán los nuevos ingresos._')

                : '🔕 *ANTIFAKE DESACTIVADO*\n_Limpieza cancelada, si estaba en curso._'
        })

        if (token && barridoVigente(chat, token)) {
            // La revisión continúa en segundo plano.
            void barrerGrupo(conn, chat, token).catch(error => {
                registrarError('Barrido', error)
            })
        }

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
    identidades,
    opciones = {}
) {
    const silencioso = opciones.silencioso === true
    const vigente = typeof opciones.vigente === 'function'
        ? opciones.vigente
        : () => true

    const estadoActual = () => {
        if (Date.now() < memoria.pausa) return 'pausa'
        if (!estaActivo(chat) || !vigente()) return 'interrumpido'
        return ''
    }

    let estado = estadoActual()
    if (estado) return estado
    if (paisProtegido(identidades)) return 'protegido'

    // Verificación inicial: grupo, membresía, propietarios y teléfono.
    const permisos = await verificar(conn, chat, identidades)
    estado = estadoActual()
    if (estado) return estado
    if (!esAdmin(permisos.bot)) return 'sin_admin'
    if (!permisos.usuario) return 'sin_verificar'
    if (
        permisos.ownerIncierto && !permisos.owner &&
        !esAdmin(permisos.usuario) && !paisProtegido(permisos.usuarioIds)
    ) return 'sin_verificar'
    if (permisos.protegido || paisProtegido(permisos.usuarioIds)) {
        return 'protegido'
    }

    const telefono = verificarPrefijo(permisos.usuarioIds)
    if (!telefono) return 'sin_verificar'

    const objetivo = jidParticipante(
        permisos.usuario, permisos.usuarioIds
    )
    if (!objetivo) return 'sin_verificar'

    // Los nuevos ingresos mantienen el aviso visible y la mención.
    // Durante el barrido se evita saturar el grupo.
    if (!silencioso) {
        await conn.sendMessage(chat, {
            text:
                '🚨 *ANTIFAKE*\n\n' +
                `👤 @${objetivo.split('@')[0]}\n` +
                `🌎 Región: ${telefono.pais}\n` +
                `📞 Prefijo: ${telefono.prefijo}\n\n` +
                '⛔ Expulsión en 2 segundos.',
            mentions: [objetivo]
        })

        await esperar(CONFIG.esperaExpulsion)
    }

    estado = estadoActual()
    if (estado) return estado

    // Segunda comprobación inmediatamente antes de la expulsión.
    // Si se promocionó a admin, cambió la identidad o se desactivó
    // el antifake, no ejecutar la eliminación.
    const final = await verificar(conn, chat, permisos.usuarioIds)

    estado = estadoActual()
    if (estado) return estado
    if (!esAdmin(final.bot)) return 'sin_admin'
    if (!final.usuario) return 'omitido'
    if (
        final.ownerIncierto && !final.owner &&
        !esAdmin(final.usuario) && !paisProtegido(final.usuarioIds)
    ) return 'sin_verificar'
    if (final.protegido || paisProtegido(final.usuarioIds)) {
        return 'protegido'
    }

    const telefonoFinal = verificarPrefijo(final.usuarioIds)
    if (!telefonoFinal || telefonoFinal.jid !== telefono.jid) {
        return 'sin_verificar'
    }

    const jidFinal = jidParticipante(final.usuario, final.usuarioIds)
    if (!jidFinal) return 'sin_verificar'
    if (paisProtegido([jidFinal, ...final.usuarioIds])) return 'protegido'

    estado = estadoActual()
    if (estado) return estado

    const respuesta = await conn.groupParticipantsUpdate(
        chat,
        [jidFinal],
        'remove'
    )

    const resultados = Array.isArray(respuesta) ? respuesta : []

    if (resultados.some(item => Number(item?.status) === 429)) {
        registrarError('Expulsión', {
            status: 429,
            message: 'Rate limit'
        })
        return 'pausa'
    }

    if (resultados.some(item => Number(item?.status) === 200)) {
        console.log(
            `[ANTIFAKE] ✅ Expulsión confirmada | Prefijo ${telefonoFinal.prefijo}`
        )
        return 'expulsado'
    }

    // No contar una expulsión no confirmada como exitosa.
    const metadata = await metadataGrupo(conn, chat)
    const presente = metadata.participants.some(p =>
        coincide(idsParticipante(p), final.usuarioIds)
    )

    if (!presente) {
        console.log('[ANTIFAKE] Participante ya no presente.')
        return 'omitido'
    }

    console.warn('[ANTIFAKE] No se confirmó la expulsión.')
    return 'fallo'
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

            if (!identidades.length || paisProtegido(identidades)) {
                continue
            }

            // Si hay un PN permitido o no verificable, no encolar expulsiones.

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
