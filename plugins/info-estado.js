/**
 * 📂 plugins/info-estado.js
 * WHATSAPP-BOT
 *
 * PING V3.0 — SMART LATENCY
 * Node.js 24 | Baileys ESM
 *
 * Comando: .ping
 */

import { performance } from 'node:perf_hooks'
import { LRUCache } from 'lru-cache'
import pTimeout from 'p-timeout'
import pino from 'pino'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = Object.freeze({
    cooldown: 5000,
    timeout: 15000,
    muestras: 5,
    historialTTL: 20 * 60 * 1000
})

// ============================================================
// LOGGER
// ============================================================

const logger = pino({
    name: 'PING',
    level: 'info'
})

// ============================================================
// MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.ping.v3'
)

if (!globalThis[KEY]) {

    globalThis[KEY] = {

        cooldown: new LRUCache({
            max: 2000,
            ttl: CONFIG.cooldown
        }),

        historial: new LRUCache({
            max: 1000,
            ttl: CONFIG.historialTTL
        }),

        procesando: new Set()
    }
}

const memoria = globalThis[KEY]

// ============================================================
// CLASIFICAR VELOCIDAD
// ============================================================

function clasificar(ms) {

    if (ms < 100) {
        return {
            emoji: '🚀',
            estado: 'Excelente',
            mensaje: 'Más rápido que tus excusas.'
        }
    }

    if (ms < 300) {
        return {
            emoji: '⚡',
            estado: 'Muy buena',
            mensaje: 'Estoy funcionando de maravilla.'
        }
    }

    if (ms < 600) {
        return {
            emoji: '🟢',
            estado: 'Estable',
            mensaje: 'Todo funciona correctamente.'
        }
    }

    if (ms < 1000) {
        return {
            emoji: '🟡',
            estado: 'Moderada',
            mensaje: 'Un poquito lento, pero presente.'
        }
    }

    if (ms < 2000) {
        return {
            emoji: '🟠',
            estado: 'Elevada',
            mensaje: 'Hoy estoy medio dormido.'
        }
    }

    return {
        emoji: '🔴',
        estado: 'Muy elevada',
        mensaje: 'Hasta una tortuga me está ganando.'
    }
}

// ============================================================
// HISTORIAL DE MEDICIONES
// ============================================================

function registrarMedicion(chat, ms) {

    const anteriores =
        memoria.historial.get(chat) || []

    const muestras = [
        ...anteriores,
        ms
    ].slice(-CONFIG.muestras)

    memoria.historial.set(
        chat,
        muestras
    )

    const promedio = Math.round(
        muestras.reduce(
            (total, valor) => total + valor,
            0
        ) / muestras.length
    )

    return {
        promedio,
        mejor: Math.min(...muestras),
        muestras: muestras.length
    }
}

// ============================================================
// BARRA VISUAL
// ============================================================

function barraLatencia(ms) {

    const longitud = 10

    const relleno = Math.min(
        longitud,
        Math.max(
            1,
            Math.ceil(ms / 200)
        )
    )

    return (
        '█'.repeat(relleno) +
        '░'.repeat(longitud - relleno)
    )
}

// ============================================================
// DISPONIBILIDAD
// ============================================================

function estadoConexion(conn) {

    if (
        conn.ws?.readyState === 1 ||
        conn.ws?.isOpen === true
    ) {
        return '🟢 En línea'
    }

    if (conn.ws?.readyState === 0) {
        return '🟡 Conectando'
    }

    if (
        conn.ws?.readyState === 2 ||
        conn.ws?.readyState === 3
    ) {
        return '🔴 Sin conexión'
    }

    return '🟢 Respondiendo'
}

// ============================================================
// GENERAR MENSAJE
// ============================================================

function crearMensaje(conn, ms, historial) {

    const velocidad = clasificar(ms)

    return [

        '╭─〔 🏓 *WHATSAPP-BOT* 〕',
        `│ ${estadoConexion(conn)}`,
        '╰────────────────────',

        '',

        `${velocidad.emoji} *PONG!*`,

        `📡 Tiempo de envío: *${ms} ms*`,

        `\`${barraLatencia(ms)}\``,

        '',

        `📊 Promedio: ${historial.promedio} ms`,
        `🏆 Mejor registro reciente: ${historial.mejor} ms`,
        `📶 Respuesta: ${velocidad.estado}`,

        '',

        `_${velocidad.mensaje}_`

    ].join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,
    isOwner,
    isROwner,
    isAdmin

}) => {

    const chat = m.chat

    const privilegiado = Boolean(
        isOwner ||
        isROwner ||
        isAdmin
    )

    // Evitar pruebas simultáneas en el mismo chat.
    if (memoria.procesando.has(chat)) {
        return
    }

    // Owners y administradores sin cooldown.
    if (
        !privilegiado &&
        memoria.cooldown.has(chat)
    ) {
        return
    }

    memoria.procesando.add(chat)
    memoria.cooldown.set(chat, true)

    try {

        // ====================================================
        // MEDIR TIEMPO DE ENVÍO
        // ====================================================

        const inicio = performance.now()

        const mensaje = await pTimeout(

            conn.sendMessage(chat, {
                text: '🏓 *PONG!*\n\n_Midiendo respuesta..._'
            }),

            {
                milliseconds: CONFIG.timeout
            }
        )

        const ms = Math.max(
            0,
            Math.round(
                performance.now() - inicio
            )
        )

        // ====================================================
        // VALIDAR MENSAJE
        // ====================================================

        if (!mensaje?.key?.id) {
            throw new Error(
                'Mensaje sin identificador'
            )
        }

        // ====================================================
        // REGISTRAR HISTORIAL
        // ====================================================

        const historial = registrarMedicion(
            chat,
            ms
        )

        const resultado = crearMensaje(
            conn,
            ms,
            historial
        )

        // ====================================================
        // EDITAR MENSAJE ORIGINAL
        // ====================================================

        try {

            await pTimeout(

                conn.sendMessage(chat, {

                    text: resultado,

                    edit: mensaje.key

                }),

                {
                    milliseconds: CONFIG.timeout
                }
            )

        } catch (error) {

            const estado = Number(
                error?.output?.statusCode ||
                error?.statusCode ||
                error?.status
            )

            // Enviar un mensaje nuevo únicamente
            // cuando la edición fue rechazada.
            if (
                [400, 403, 404, 405, 422]
                    .includes(estado)
            ) {

                await pTimeout(

                    conn.sendMessage(chat, {
                        text: resultado
                    }),

                    {
                        milliseconds: CONFIG.timeout
                    }
                )

            } else {
                throw error
            }
        }

        logger.info({
            latenciaMs: ms,
            promedioMs: historial.promedio,
            muestras: historial.muestras
        }, 'Ping completado')

    } catch (error) {

        logger.warn({

            tipo: error?.name || 'Error',
            codigo: error?.code || null,
            estado: error?.output?.statusCode || null

        }, 'No se pudo completar el ping')

        // Evitar mensajes duplicados si la solicitud
        // agotó su tiempo de espera.

    } finally {

        memoria.procesando.delete(chat)
    }
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.help = ['ping']
handler.tags = ['info']
handler.command = /^ping$/i

export default handler
