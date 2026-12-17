
/**
 * WHATSAPP-BOT
 * CALL TRACKER V1.2
 * HAND NOTIFICATION EDITION
 *
 * Comandos exclusivos para owners:
 *
 * .registrollamadas
 * .llamadas
 * .llamadas @usuario
 * .topllamadas
 * .resetllamadas
 *
 * • Registro automático por usuario.
 * • Estadísticas independientes por grupo.
 * • Compatibilidad PN / LID.
 * • Base de datos permanente.
 * • Sin mensajes privados.
 * • Sin menciones ocultas.
 * • Independiente del anticall.
 */

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve(
    'database/registro-llamadas.json'
)

// Reiniciar el proceso al sustituir el plugin.
const KEY = Symbol.for(
    'whatsapp-bot.call-tracker.v12'
)

const CONFIG = {
    zona: 'America/Montevideo',
    maxRanking: 10,
    maxEventos: 10000,
    duracionEventos: 86400000,
    diagnostico: true
}

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        conexiones: new WeakSet(),
        cola: Promise.resolve()
    }
}

const memoria = globalThis[KEY]

// ============================================================
// 📂 BASE DE DATOS
// ============================================================

function cargar() {
    try {
        const data = JSON.parse(
            fs.readFileSync(FILE, 'utf8')
        )

        if (!data.grupos) data.grupos = {}
        if (!data.eventos) data.eventos = {}

        return data

    } catch (error) {
        if (error.code === 'ENOENT') {
            return {
                grupos: {},
                eventos: {}
            }
        }

        throw error
    }
}

function guardar(data) {
    fs.mkdirSync(path.dirname(FILE), {
        recursive: true
    })

    fs.writeFileSync(
        FILE + '.tmp',
        JSON.stringify(data, null, 2),
        { mode: 0o600 }
    )

    fs.renameSync(FILE + '.tmp', FILE)
}

function grupo(data, chat) {
    if (!data.grupos[chat]) {
        data.grupos[chat] = {
            activo: false,
            usuarios: {},
            inicio: Date.now()
        }
    }

    return data.grupos[chat]
}

function ejecutar(fn) {
    const tarea = memoria.cola.then(fn)

    memoria.cola = tarea.catch(error => {
        console.error(
            '[CALL TRACKER]',
            error.message
        )
    })

    return tarea
}

// ============================================================
// 📅 FECHAS Y HORARIOS
// ============================================================

function fechaClave(timestamp = Date.now()) {
    const partes = new Intl.DateTimeFormat(
        'en-CA',
        {
            timeZone: CONFIG.zona,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }
    ).formatToParts(new Date(timestamp))

    const obtener = tipo =>
        partes.find(p => p.type === tipo)?.value

    return [
        obtener('year'),
        obtener('month'),
        obtener('day')
    ].join('-')
}

function fechaVisible(timestamp) {
    if (!timestamp) return 'Sin registros'

    return new Date(timestamp).toLocaleString(
        'es-UY',
        {
            timeZone: CONFIG.zona,
            dateStyle: 'short',
            timeStyle: 'medium'
        }
    )
}

// ============================================================
// 👤 IDENTIDADES PN / LID
// ============================================================

function normalizar(valor) {
    if (!valor) return ''

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function unicos(lista) {
    return [
        ...new Set(
            lista.map(normalizar).filter(Boolean)
        )
    ]
}

function coincide(a, b) {
    return a.some(id => b.includes(id))
}

async function timeout(promesa, ms = 5000) {
    let timer

    try {
        return await Promise.race([
            promesa,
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

function idsParticipante(p) {
    return unicos([
        p?.id,
        p?.jid,
        p?.lid,
        p?.pn,
        p?.phoneNumber
    ])
}

async function participantes(conn, chat) {
    try {
        const meta = await timeout(
            conn.groupMetadata(chat)
        )

        return Array.isArray(meta?.participants)
            ? meta.participants
            : []

    } catch {
        return []
    }
}

async function resolver(conn, miembros, ...valores) {
    const ids = new Set(unicos(valores))

    const mapping =
        conn.signalRepository?.lidMapping

    if (mapping) {
        await Promise.all(
            [...ids].map(async jid => {
                try {
                    let alias

                    if (jid.endsWith('@lid')) {
                        if (
                            typeof mapping.getPNForLID
                            === 'function'
                        ) {
                            alias = await timeout(
                                mapping.getPNForLID(jid),
                                1500
                            )
                        }
                    } else {
                        if (
                            typeof mapping.getLIDForPN
                            === 'function'
                        ) {
                            alias = await timeout(
                                mapping.getLIDForPN(jid),
                                1500
                            )
                        }
                    }

                    const id = normalizar(alias)

                    if (id) ids.add(id)

                } catch {}
            })
        )
    }

    const encontrados = miembros.filter(p =>
        coincide(
            idsParticipante(p),
            [...ids]
        )
    )

    if (encontrados.length > 1) return []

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

    if (
        resultado.filter(id =>
            id.endsWith('@lid')
        ).length > 1 ||
        resultado.filter(id =>
            id.endsWith('@s.whatsapp.net')
        ).length > 1
    ) {
        return []
    }

    return resultado
}

// ============================================================
// 👑 VERIFICAR PROPIETARIOS
// ============================================================

async function verificarOwner(conn, miembros, m) {
    const lista = Array.isArray(global.owner)
        ? global.owner
        : [global.owner]

    const numeros = unicos(
        lista.map(owner =>
            Array.isArray(owner)
                ? owner[0]
                : owner
        )
    )

    const sender = await resolver(
        conn,
        miembros,
        m.sender,
        m.key?.participant,
        m.key?.participantAlt
    )

    if (!sender.length) return false

    const owners = await Promise.all(
        numeros.map(jid =>
            resolver(conn, miembros, jid)
        )
    )

    const encontrados = owners.filter(ids =>
        coincide(ids, sender)
    )

    return encontrados.length === 1
}

// ============================================================
// 📊 REGISTROS DE USUARIOS
// ============================================================

function buscarUsuario(g, ids) {
    return Object.entries(g.usuarios).filter(
        ([jid, usuario]) =>
            coincide(
                unicos([
                    jid,
                    ...(usuario.ids || [])
                ]),
                ids
            )
    )
}

function obtenerUsuario(g, ids) {
    const encontrados = buscarUsuario(g, ids)

    const aliases = unicos([
        ...ids,
        ...encontrados.flatMap(([jid, u]) => [
            jid,
            ...(u.ids || [])
        ])
    ])

    if (
        aliases.filter(id =>
            id.endsWith('@lid')
        ).length > 1 ||
        aliases.filter(id =>
            id.endsWith('@s.whatsapp.net')
        ).length > 1
    ) {
        throw new Error('Identidad ambigua.')
    }

    const clave = aliases.find(id =>
        id.endsWith('@s.whatsapp.net')
    ) || aliases[0]

    if (!clave) {
        throw new Error('Identidad no disponible.')
    }

    const usuario = {
        ids: aliases,
        total: 0,
        voz: 0,
        video: 0,
        desconocidas: 0,
        dias: {},
        primera: 0,
        ultima: 0
    }

    for (const [jid, anterior] of encontrados) {
        usuario.total += anterior.total || 0
        usuario.voz += anterior.voz || 0
        usuario.video += anterior.video || 0

        usuario.desconocidas +=
            anterior.desconocidas || 0

        for (
            const [dia, cantidad] of
            Object.entries(anterior.dias || {})
        ) {
            usuario.dias[dia] =
                (usuario.dias[dia] || 0) +
                cantidad
        }

        if (
            anterior.primera &&
            (
                !usuario.primera ||
                anterior.primera < usuario.primera
            )
        ) {
            usuario.primera = anterior.primera
        }

        usuario.ultima = Math.max(
            usuario.ultima,
            anterior.ultima || 0
        )

        delete g.usuarios[jid]
    }

    g.usuarios[clave] = usuario

    return usuario
}

// ============================================================
// 🛡️ EVITAR REGISTROS DUPLICADOS
// ============================================================

function limpiarEventos(data) {
    const ahora = Date.now()

    for (
        const [id, fecha] of
        Object.entries(data.eventos)
    ) {
        if (
            ahora - fecha >
            CONFIG.duracionEventos
        ) {
            delete data.eventos[id]
        }
    }

    const claves = Object.keys(data.eventos)

    while (claves.length > CONFIG.maxEventos) {
        delete data.eventos[claves.shift()]
    }
}

// ============================================================
// 📞 REGISTRAR LLAMADA
// ============================================================

async function registrar(conn, evento) {
    const chat = evento.chat
    const autor = normalizar(evento.autor)

    if (!String(chat || '').endsWith('@g.us')) {
        return
    }

    if (!autor || !evento.id) return

    const inicial = cargar()
    const estadoInicial = inicial.grupos[chat]

    if (estadoInicial?.activo !== true) {
        return
    }

    const generacion = estadoInicial.generacion || 0

    const miembros = await participantes(
        conn,
        chat
    )

    const ids = await resolver(
        conn,
        miembros,
        autor
    )

    if (!ids.length) return

    const bot = await resolver(
        conn,
        miembros,
        conn.user?.id,
        conn.user?.lid,
        conn.user?.jid
    )

    if (coincide(ids, bot)) return

    await ejecutar(() => {
        const data = cargar()
        const g = grupo(data, chat)

        if (!g.activo) return

        if (
            (g.generacion || 0) !== generacion
        ) {
            return
        }

        limpiarEventos(data)

        const clave =
            `${chat}:${evento.id}`

        if (data.eventos[clave]) return

        const usuario = obtenerUsuario(
            g,
            ids
        )

        const ahora = Date.now()
        const dia = fechaClave(ahora)

        usuario.total++

        if (evento.video === true) {
            usuario.video++
        } else if (evento.video === false) {
            usuario.voz++
        } else {
            usuario.desconocidas++
        }

        usuario.dias[dia] =
            (usuario.dias[dia] || 0) + 1

        if (!usuario.primera) {
            usuario.primera = ahora
        }

        usuario.ultima = ahora

        data.eventos[clave] = ahora

        guardar(data)

        console.log(
            '[CALL TRACKER] Llamada registrada:',
            {
                grupo: chat,
                usuario: autor,
                total: usuario.total,
                origen: evento.origen
            }
        )
    })
}

// ============================================================
// 📡 DETECTOR NATIVO DE BAILEYS
// ============================================================

function instalar(conn) {
    if (!conn?.ev) return

    if (memoria.conexiones.has(conn.ev)) {
        return
    }

    memoria.conexiones.add(conn.ev)

    // No sumar ofertas convencionales al contador de manos.
    // Solo registrar una pulsación cuando exista un evento inequívoco.
    const diagnosticar = (origen, objeto) => {
        if (!CONFIG.diagnostico || !objeto) return
        const vistos = new WeakSet()
        const recorrer = (v, ruta = '', nivel = 0) => {
            if (!v || typeof v !== 'object' || nivel > 7 ||
                ArrayBuffer.isView(v) || vistos.has(v)) return
            vistos.add(v)
            const attrs = v.attrs || {}
            const key = v.key || {}
            const campos = Object.keys(v).filter(k =>
                /call|voicechat|raise.?hand|notify|notification/i.test(k))
            const etiqueta = String(v.tag || '')
            const tipo = String(attrs.type || '')
            const relevante = campos.length ||
                /call|voice|hand|notify/i.test(etiqueta + ' ' + tipo) ||
                v.isGroup === true || origen === 'call'
            if (relevante) {
                // No imprimir mensajes, tokens, claves ni contenido binario.
                const seguros = {}
                for (const k of ['id','from','participant','creator','caller','call-id','call-creator','group-jid','type','t','jid','notify-id']) {
                    if (typeof attrs[k] === 'string') seguros[k] = attrs[k]
                }
                console.log('[CALL TRACKER] HAND TRACE:', {
                    origen, ruta, etiqueta, campos, attrs: seguros,
                    chat: key.remoteJid || v.groupJid || v.chatId,
                    autor: key.participant || v.creator || v.caller || v.from,
                    id: key.id || v.id, status: v.status,
                    stub: v.messageStubType,
                    hijos: Array.isArray(v.content) ? v.content.map(x => x?.tag).filter(Boolean) : []
                })
            }
            for (const [k, x] of Object.entries(v)) {
                if (/^(quotedMessage|contextInfo|conversation|text|caption|mediaKey|enc|ciphertext)$/i.test(k)) continue
                if (x && typeof x === 'object') recorrer(x, ruta + '/' + k, nivel + 1)
            }
        }
        try { recorrer(objeto) } catch (e) {
            console.error('[CALL TRACKER] TRACE:', e.message)
        }
    }
    conn.ev.on('call', v => diagnosticar('call', v))
    conn.ev.on('messages.upsert', v => diagnosticar('messages.upsert', v))
    conn.ev.on('messages.update', v => diagnosticar('messages.update', v))
    if (typeof conn.ws?.on === 'function') {
        for (const evento of ['CB:call', 'CB:notification', 'CB:message']) {
            conn.ws.on(evento, v => diagnosticar(evento, v))
        }
        console.log('[CALL TRACKER] Diagnóstico de socket instalado.')
    } else {
        console.log('[CALL TRACKER] Socket interno no disponible.')
    }

    console.log(
        '[CALL TRACKER V1.2] Detector instalado.'
    )
}

// ============================================================
// 📈 ESTADÍSTICAS
// ============================================================

function estadisticas(usuario) {
    const hoy = fechaClave()
    const mes = hoy.slice(0, 7)

    const dias = usuario?.dias || {}

    const mensual = Object.entries(dias)
        .filter(([dia]) =>
            dia.startsWith(mes + '-')
        )
        .reduce(
            (total, [, cantidad]) =>
                total + cantidad,
            0
        )

    return {
        total: usuario?.total || 0,
        hoy: dias[hoy] || 0,
        mes: mensual,
        voz: usuario?.voz || 0,
        video: usuario?.video || 0,
        desconocidas:
            usuario?.desconocidas || 0,
        primera: usuario?.primera || 0,
        ultima: usuario?.ultima || 0
    }
}

// ============================================================
// 👑 COMANDOS EXCLUSIVOS PARA OWNERS
// ============================================================

const handler = async (m, {
    conn,
    command,
    isOwner,
    isROwner
}) => {

    const chat = m.chat || m.key?.remoteJid

    if (!String(chat || '').endsWith('@g.us')) {
        return
    }

    // Protección principal.
    // Administradores y usuarios no autorizados.

    if (!isOwner && !isROwner) return

    try {
        const miembros = await participantes(
            conn,
            chat
        )

        // Segunda verificación mediante global.owner.

        const autorizado = await verificarOwner(
            conn,
            miembros,
            m
        )

        if (!autorizado) return

        instalar(conn)

        const cmd = command.toLowerCase()

        // ====================================================
        // 🔘 ACTIVAR / DESACTIVAR
        // ====================================================

        if (cmd === 'registrollamadas') {
            const activo = await ejecutar(() => {
                const data = cargar()
                const g = grupo(data, chat)

                g.activo = !g.activo

                g.generacion =
                    (g.generacion || 0) + 1

                guardar(data)

                return g.activo
            })

            return conn.sendMessage(chat, {
                text: activo
                    ? '╭━━〔 📞 CALL TRACKER 〕━━╮\n\n' +
                      '🟢 *REGISTRO ACTIVADO*\n\n' +
                      '📊 Diagnóstico de notificaciones de mano activado. El contador espera un evento confirmado.\n\n' +
                      '👑 Acceso exclusivo para propietarios.\n\n' +
                      '╰━━〔 WHATSAPP-BOT 〕━━╯'
                    : '╭━━〔 📞 CALL TRACKER 〕━━╮\n\n' +
                      '🔴 *REGISTRO DESACTIVADO*\n\n' +
                      '📂 Las estadísticas anteriores se conservarán.\n\n' +
                      '╰━━〔 WHATSAPP-BOT 〕━━╯'
            })
        }

        // ====================================================
        // 🗑️ REINICIAR ESTADÍSTICAS
        // ====================================================

        if (cmd === 'resetllamadas') {
            await ejecutar(() => {
                const data = cargar()
                const g = grupo(data, chat)

                g.usuarios = {}
                g.inicio = Date.now()

                g.generacion =
                    (g.generacion || 0) + 1

                guardar(data)
            })

            return conn.sendMessage(chat, {
                text:
                    '🗑️ *REGISTRO REINICIADO*\n\n' +
                    'Se eliminaron las estadísticas de llamadas de este grupo.'
            })
        }

        const data = cargar()
        const g = grupo(data, chat)

        // ====================================================
        // 👤 CONSULTA INDIVIDUAL
        // ====================================================

        if (cmd === 'llamadas') {
            const ctx = m.msg?.contextInfo || m.message?.extendedTextMessage?.contextInfo || m.fakeObj?.message?.extendedTextMessage?.contextInfo || {}
            const menciones = unicos([
                ...(Array.isArray(m.mentionedJid) ? m.mentionedJid : []),
                ...(Array.isArray(ctx.mentionedJid) ? ctx.mentionedJid : [])
            ])
            if (menciones.length > 1) {
                const grupos = await Promise.all(menciones.map(jid => resolver(conn, miembros, jid)))
                if (!grupos.every(ids => coincide(ids, grupos[0]))) return m.reply('⚠️ Mencioná solamente a un usuario.')
            }
            const citados = unicos([m.quoted?.sender, m.quoted?.key?.participant, m.quoted?.key?.participantAlt, ctx.quotedMessage ? ctx.participant : null])
            const objetivo = menciones[0] || citados[0] || m.sender
            if (!menciones.length && (m.quoted || ctx.quotedMessage) && !citados.length) return m.reply('⚠️ No pude identificar al usuario citado.')
            const ids = await resolver(conn, miembros, ...(menciones.length ? menciones : citados.length ? citados : [m.sender, m.key?.participant, m.key?.participantAlt]))

            if (!ids.length) {
                return m.reply(
                    '⚠️ No pude identificar al usuario.'
                )
            }

            const registros = buscarUsuario(
                g,
                ids
            )

            const usuario = registros.length
                ? obtenerUsuario(g, ids)
                : null

            const stats = estadisticas(usuario)

            const participante = miembros.find(p =>
                coincide(
                    idsParticipante(p),
                    ids
                )
            )

            const jid = normalizar(
                participante?.id ||
                participante?.jid
            ) || normalizar(objetivo)

            if (!jid) return

            const porcentajeGrupo =
                Object.values(g.usuarios)
                    .reduce(
                        (total, u) =>
                            total + (u.total || 0),
                        0
                    )

            const porcentaje = porcentajeGrupo
                ? (
                    stats.total /
                    porcentajeGrupo * 100
                ).toFixed(1)
                : '0.0'

            const mensaje =
                '╭━━〔 📞 REGISTRO DE LLAMADAS 〕━━╮\n\n' +
                `👤 Usuario: @${jid.split('@')[0]}\n\n` +
                `📊 Total: *${stats.total}*\n` +
                `📅 Hoy: ${stats.hoy}\n` +
                `📆 Este mes: ${stats.mes}\n` +
                `📈 Porcentaje del grupo: ${porcentaje}%\n\n` +
                `🎙️ Voz: ${stats.voz}\n` +
                `📹 Video: ${stats.video}\n` +
                `📞 Sin clasificar: ${stats.desconocidas}\n\n` +
                `🕒 Primera llamada:\n${fechaVisible(stats.primera)}\n\n` +
                `🕒 Última llamada:\n${fechaVisible(stats.ultima)}\n\n` +
                `🔘 Registro: ${g.activo ? 'Activo' : 'Desactivado'}\n\n` +
                '👑 Consulta exclusiva para owners.\n⚠️ Historial anterior; detección de manos en diagnóstico.\n\n' +
                '╰━━〔 WHATSAPP-BOT 〕━━╯'

            return conn.sendMessage(chat, {
                text: mensaje,
                mentions: [jid]
            })
        }

        // ====================================================
        // 🏆 RANKING DE LLAMADAS
        // ====================================================

        if (cmd === 'topllamadas') {
            const registros = Object.entries(
                g.usuarios
            ).filter(([, u]) => u.total > 0)

            const total = registros.reduce(
                (suma, [, u]) =>
                    suma + u.total,
                0
            )

            const ranking = registros
                .sort(
                    (a, b) =>
                        b[1].total - a[1].total
                )
                .slice(0, CONFIG.maxRanking)

            if (!ranking.length) {
                return m.reply(
                    '📞 Todavía no hay llamadas registradas en este grupo.'
                )
            }

            const medallas = [
                '🥇',
                '🥈',
                '🥉'
            ]

            const menciones = []
            const lineas = []

            for (
                let i = 0;
                i < ranking.length;
                i++
            ) {
                const [id, usuario] = ranking[i]

                const ids = unicos([
                    id,
                    ...(usuario.ids || [])
                ])

                const p = miembros.find(item =>
                    coincide(
                        idsParticipante(item),
                        ids
                    )
                )

                const jid = normalizar(
                    p?.id || p?.jid
                )

                const posicion =
                    medallas[i] || `${i + 1}.`

                const nombre = jid
                    ? `@${jid.split('@')[0]}`
                    : 'Usuario no identificado en el grupo'

                if (jid) menciones.push(jid)

                const porcentaje = total
                    ? (
                        usuario.total / total * 100
                    ).toFixed(1)
                    : '0.0'

                const stats = estadisticas(
                    usuario
                )

                lineas.push(
                    `${posicion} ${nombre}\n` +
                    `    📞 Total: ${stats.total}\n` +
                    `    📅 Hoy: ${stats.hoy}\n` +
                    `    📈 Porcentaje: ${porcentaje}%`
                )
            }

            return conn.sendMessage(chat, {
                text:
                    '╭━━〔 🏆 TOP LLAMADAS 〕━━╮\n\n' +
                    lineas.join('\n\n') +
                    `\n\n📊 Total del grupo: ${total}` +
                    `\n👥 Usuarios registrados: ${registros.length}` +
                    `\n🔘 Registro: ${g.activo ? 'Activo' : 'Desactivado'}` +
                    '\n\n👑 Consulta exclusiva para owners.\n⚠️ Historial anterior; detección de manos en diagnóstico.' +
                    '\n\n╰━━〔 WHATSAPP-BOT 〕━━╯',

                mentions: [
                    ...new Set(menciones)
                ]
            })
        }

    } catch (error) {
        console.error(
            '[CALL TRACKER V1.2]',
            error.message
        )

        await m.reply(
            '⚠️ No pude completar la operación.'
        )
    }
}

// ============================================================
// 🔍 DETECCIÓN DE NOTIFICACIONES DE SISTEMA
// ============================================================

handler.all = async function (m, contexto = {}) {
    const conn = contexto.conn || this

    // El detector automático no tiene restricciones
    // de owner, porque debe registrar a todos.

    instalar(conn)

    const chat = m.chat || m.key?.remoteJid

    if (!String(chat || '').endsWith('@g.us')) {
        return
    }

    if (m.fromMe || m.key?.fromMe) return

    if (!CONFIG.diagnostico) return

    try {
        const data = cargar()

        if (!data.grupos[chat]?.activo) return

        let mensaje =
            m.message ||
            m.fakeObj?.message ||
            {}

        for (let i = 0; i < 6; i++) {
            const interno =
                mensaje.ephemeralMessage?.message ||
                mensaje.viewOnceMessage?.message ||
                mensaje.viewOnceMessageV2?.message ||
                mensaje.viewOnceMessageV2Extension?.message

            if (!interno) break

            mensaje = interno
        }

        const tipos = Object.keys(mensaje)

        const texto = String(
            m.text ||
            m.msg?.text ||
            ''
        )

        const stub =
            m.messageStubType ||
            m.fakeObj?.messageStubType

        const posibleLlamada =
            tipos.some(tipo =>
                /call/i.test(tipo)
            ) ||
            /quiere hablar ahora|[úu]nete a la conversaci[óo]n/i
                .test(texto)

        if (stub === 2 && !tipos.length) return
        if (!posibleLlamada && !stub) return

        console.log(
            '[CALL TRACKER] Notificación de sistema:',
            {
                chat,
                autor: m.sender,
                id: m.key?.id,
                tipos,
                stub,
                parametros:
                    m.messageStubParameters ||
                    m.fakeObj?.messageStubParameters
            }
        )

    } catch (error) {
        console.error(
            '[CALL TRACKER] Diagnóstico:',
            error.message
        )
    }
}

// ============================================================
// 📌 EXPORTACIÓN
// ============================================================

handler.help = [
    'registrollamadas',
    'llamadas',
    'llamadas @usuario',
    'topllamadas',
    'resetllamadas'
]

handler.tags = ['owner']

handler.command =
    /^(registrollamadas|llamadas|topllamadas|resetllamadas)$/i

handler.owner = true
handler.group = true

export default handler
