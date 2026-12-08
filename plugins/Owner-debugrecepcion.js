// 📂 plugins/propietario-debugrecepcion.js
// 🤖 WHATSAPP-BOT — DEBUG RECEPCIÓN V1.0
// ✅ Diagnóstico de mensajes
// ✅ Detección de visualización única
// ✅ Detección de eventos vacíos
// ✅ Compatible con PN/LID
// ✅ Exclusivo para owners
// ✅ Sin descargas ni mensajes privados

import { createHmac, randomBytes } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const DURACION = 5 * 60 * 1000

const KEY = Symbol.for(
    'whatsapp-bot.debugrecepcion.v1'
)

const sesiones = globalThis[KEY] ||
    (globalThis[KEY] = new WeakMap())

const envoltorios = [
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'ephemeralMessage',
    'documentWithCaptionMessage',
    'deviceSentMessage'
]

const grupo = jid =>
    typeof jid === 'string' &&
    jid.endsWith('@g.us')

// ============================================================
// 🔍 DETECTAR CAMPOS DEL MENSAJE
// ============================================================

function campos(obj) {

    if (!obj || typeof obj !== 'object') {
        return []
    }

    return Object.keys(obj)
        .filter(k =>
            /^[a-zA-Z][a-zA-Z0-9]{0,70}Message(?:V\d+(?:Extension)?)?$/.test(k) ||
            k === 'conversation' ||
            k === 'messageContextInfo'
        )
        .filter(k => obj[k] != null)
        .slice(0, 30)
}

// ============================================================
// 📨 INSPECCIONAR EVENTOS
// ============================================================

function inspeccionar(m) {

    const tipos = new Set()
    const rutas = new Set()
    const vistos = new Set()

    let marca =
        m?.key?.isViewOnce === true ||
        m?.viewOnce === true

    function revisar(nodo, profundidad = 0) {

        if (
            !nodo ||
            typeof nodo !== 'object' ||
            profundidad > 8 ||
            vistos.has(nodo)
        ) return

        vistos.add(nodo)

        if (nodo.viewOnce === true) {
            marca = true
        }

        for (const k of campos(nodo)) {
            tipos.add(k)
        }

        for (const k of [
            'imageMessage',
            'videoMessage',
            'audioMessage'
        ]) {

            if (nodo[k]?.viewOnce === true) {
                marca = true
            }
        }

        for (const k of envoltorios) {

            if (
                nodo[k] &&
                typeof nodo[k] === 'object'
            ) {

                rutas.add(k)

                revisar(
                    nodo[k],
                    profundidad + 1
                )
            }
        }

        revisar(
            nodo.message,
            profundidad + 1
        )
    }

    revisar(m?.message)
    revisar(m?.msg)

    // ========================================================
    // 🚨 DETECTAR EVENTOS SIN CONTENIDO
    // ========================================================

    const stub = Number(
        m?.messageStubType || 0
    )

    const params =
        Array.isArray(m?.messageStubParameters)
            ? m.messageStubParameters
            : []

    const ausente = params.some(p =>
        typeof p === 'string' &&
        /message absent from node/i.test(p)
    )

    const tipo =
        typeof m?.mtype === 'string' &&
        /^[a-zA-Z0-9_]{1,80}$/.test(m.mtype)

            ? m.mtype

            : null

    return {

        campoMensaje:

            m?.message == null

                ? 'ausente'

                : campos(m.message).length

                    ? 'presente'

                    : 'sin tipos reconocidos',

        tipos: [...tipos],

        envoltorios: [...rutas],

        mtype: tipo,

        isViewOnce:

            m?.key?.isViewOnce === true

                ? true

                : m?.key?.isViewOnce === false

                    ? false

                    : null,

        marcaViewOnce: marca,

        stub:

            Number.isFinite(stub)

                ? stub

                : null,

        diagnostico:

            ausente

                ? 'Message absent from node'

                : stub === 2

                    ? 'CIPHERTEXT'

                    : null
    }
}

// ============================================================
// 🖥️ REGISTRAR EN CONSOLA
// ============================================================

function registrar(
    sesion,
    etapa,
    m,
    clase = null
) {

    try {

        if (
            !m ||
            (m.key?.remoteJid || m.chat) !== sesion.chat
        ) return

        if (
            m.key?.fromMe ||
            m.fromMe
        ) return

        if (Date.now() >= sesion.vence) {
            return
        }

        // Referencia anónima para comparar
        // el mismo mensaje en diferentes etapas.

        const id = m.key?.id || m.id

        const ref =
            typeof id === 'string'

                ? createHmac(
                    'sha256',
                    sesion.sal
                )
                    .update(id)
                    .digest('hex')
                    .slice(0, 12)

                : 'sin-id'

        console.log(

            '[DEBUG-RECEPCION]',

            JSON.stringify({

                hora: new Date().toLocaleTimeString(
                    'es-UY',
                    {
                        timeZone: 'America/Montevideo',
                        hour12: false
                    }
                ),

                etapa,

                referencia: ref,

                clase,

                ...inspeccionar(m)
            })
        )

    } catch {

        console.warn(
            '[DEBUG-RECEPCION] No se pudo inspeccionar un evento.'
        )
    }
}

// ============================================================
// 🔴 DESACTIVAR DIAGNÓSTICO
// ============================================================

function detener(ev, sesion) {

    if (sesiones.get(ev) !== sesion) {
        return
    }

    sesiones.delete(ev)

    clearTimeout(sesion.timer)

    ev.off(
        'messages.upsert',
        sesion.upsert
    )

    ev.off(
        'messages.update',
        sesion.update
    )

    console.log(
        '[DEBUG-RECEPCION] Diagnóstico desactivado.'
    )
}

// ============================================================
// 👑 COMANDO EXCLUSIVO DEL OWNER
// ============================================================

const handler = async (
    m,
    {
        conn,
        isROwner
    } = {}
) => {

    if (
        !conn ||
        !m.isGroup ||
        !grupo(m.chat) ||
        isROwner !== true
    ) return

    const ev = conn.ev

    if (
        typeof ev?.on !== 'function' ||
        typeof ev?.off !== 'function'
    ) {

        console.warn(
            '[DEBUG-RECEPCION] Emisor de eventos incompatible.'
        )

        return
    }

    // ========================================================
    // 🔄 ACTIVAR O DESACTIVAR
    // ========================================================

    const anterior = sesiones.get(ev)

    if (anterior) {

        detener(
            ev,
            anterior
        )

        return
    }

    const sesion = {

        chat: m.chat,

        vence: Date.now() + DURACION,

        sal: randomBytes(16),

        timer: null,

        upsert: null,

        update: null
    }

    // ========================================================
    // 📥 EVENTOS DE RECEPCIÓN
    // ========================================================

    sesion.upsert = evento => {

        if (
            !Array.isArray(evento?.messages)
        ) return

        const clase =
            ['notify', 'append'].includes(evento.type)

                ? evento.type

                : null

        for (const mensaje of evento.messages) {

            registrar(
                sesion,
                'messages.upsert',
                mensaje,
                clase
            )
        }
    }

    // ========================================================
    // 🔄 ACTUALIZACIONES DE MENSAJES
    // ========================================================

    sesion.update = eventos => {

        if (!Array.isArray(eventos)) {
            return
        }

        for (const item of eventos) {

            if (
                !item?.update ||
                !item.key
            ) continue

            registrar(

                sesion,

                'messages.update',

                {
                    ...item.update,
                    key: item.key
                }
            )
        }
    }

    // ========================================================
    // 🟢 INICIAR DIAGNÓSTICO
    // ========================================================

    sesiones.set(
        ev,
        sesion
    )

    try {

        ev.on(
            'messages.upsert',
            sesion.upsert
        )

        ev.on(
            'messages.update',
            sesion.update
        )

        // Desactivar automáticamente a los 5 minutos.

        sesion.timer = setTimeout(

            () => detener(
                ev,
                sesion
            ),

            DURACION
        )

        sesion.timer.unref?.()

        console.log(
            '[DEBUG-RECEPCION] Activado durante 5 minutos en este grupo.'
        )

    } catch (e) {

        detener(
            ev,
            sesion
        )

        console.warn(
            '[DEBUG-RECEPCION] No se pudo activar el diagnóstico.'
        )
    }
}

// ============================================================
// 🔎 COMPARAR CON EL MENSAJE DEL HANDLER
// ============================================================

handler.all = function (m) {

    const sesion =
        this?.ev &&
        sesiones.get(this.ev)

    if (
        !sesion ||
        !m?.isGroup ||
        m.chat !== sesion.chat
    ) return

    registrar(
        sesion,
        'handler.all',
        m
    )
}

// ============================================================
// ⚙️ CONFIGURACIÓN FINAL
// ============================================================

handler.command = /^debugrecepcion$/i

handler.help = ['debugrecepcion']

handler.tags = ['owner']

handler.group = true

export default handler
