/**
 * 📂 plugins/main-ping.js
 * WHATSAPP-BOT
 *
 * SPEED V3.0 — PERFORMANCE MONITOR
 * Node.js 24 | Baileys ESM
 *
 * Comando: .speed
 *
 * .info pertenece exclusivamente a info-infobot.js
 */

import {
    performance,
    monitorEventLoopDelay
} from 'node:perf_hooks'

import {
    setTimeout as sleep
} from 'node:timers/promises'

import si from 'systeminformation'
import { LRUCache } from 'lru-cache'
import pTimeout from 'p-timeout'
import pino from 'pino'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = Object.freeze({

    muestra: 800,
    resolucion: 20,
    cooldown: 5000,

    timeoutEnvio: 15000,
    timeoutSistema: 3000,

    cacheProceso: 5000,
    cacheSistema: 20000

})

// ============================================================
// LOGGER
// ============================================================

const logger = pino({
    name: 'SPEED',
    level: 'info'
})

// ============================================================
// MEMORIA GLOBAL — RESISTENTE A RECARGAS
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.speed.v3'
)

if (!globalThis[KEY]) {

    globalThis[KEY] = {

        procesando: new Set(),

        cooldown: new LRUCache({
            max: 2000,
            ttl: CONFIG.cooldown
        }),

        metricas: new LRUCache({
            max: 10,
            ttl: CONFIG.cacheSistema
        }),

        pendientes: new Map()
    }
}

const memoria = globalThis[KEY]

// ============================================================
// CONSULTAS COMPARTIDAS
// ============================================================

async function obtenerCache(clave, ttl, tarea) {

    const guardado =
        memoria.metricas.get(clave)

    if (guardado !== undefined) {
        return guardado
    }

    if (memoria.pendientes.has(clave)) {

        return memoria.pendientes.get(
            clave
        )
    }

    const promesa = Promise.resolve()

        .then(tarea)

        .then(resultado => {

            memoria.metricas.set(
                clave,
                resultado,
                { ttl }
            )

            return resultado
        })

        .finally(() => {
            memoria.pendientes.delete(clave)
        })

    memoria.pendientes.set(
        clave,
        promesa
    )

    return promesa
}

// ============================================================
// FORMATO
// ============================================================

function formatoTiempo(segundos) {

    const total = Math.max(
        0,
        Math.floor(segundos)
    )

    const dias = Math.floor(total / 86400)

    const horas = Math.floor(
        (total % 86400) / 3600
    )

    const minutos = Math.floor(
        (total % 3600) / 60
    )

    const restantes = total % 60

    const partes = []

    if (dias) partes.push(`${dias}d`)
    if (horas) partes.push(`${horas}h`)
    if (minutos) partes.push(`${minutos}m`)

    partes.push(`${restantes}s`)

    return partes.join(' ')
}

function porcentaje(valor) {

    if (!Number.isFinite(valor)) {
        return 'No disponible'
    }

    return valor.toLocaleString('es-UY', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    }) + '%'
}

function milisegundos(valor) {

    if (!Number.isFinite(valor)) {
        return 'No disponible'
    }

    return valor.toFixed(1) + ' ms'
}

function memoriaMiB(valor) {

    if (!Number.isFinite(valor)) {
        return 'No disponible'
    }

    return (
        valor / 1024 / 1024
    ).toFixed(1) + ' MiB'
}

// ============================================================
// BARRA VISUAL
// ============================================================

function barra(valor, longitud = 10) {

    if (!Number.isFinite(valor)) {
        return '░'.repeat(longitud)
    }

    const limitado = Math.max(
        0,
        Math.min(100, valor)
    )

    const llenos = Math.round(
        limitado / 100 * longitud
    )

    return (
        '█'.repeat(llenos) +
        '░'.repeat(longitud - llenos)
    )
}

// ============================================================
// MONITOREAR NODE.JS
// ============================================================

async function medirProceso() {

    const monitor = monitorEventLoopDelay({

        resolution: CONFIG.resolucion

    })

    monitor.enable()

    const inicioCPU = process.cpuUsage()

    const inicioELU =
        performance.eventLoopUtilization()

    const inicio = performance.now()

    try {

        // Espera asíncrona:
        // no bloquea el event loop.
        await sleep(CONFIG.muestra)

        const duracion =
            performance.now() - inicio

        const cpu =
            process.cpuUsage(inicioCPU)

        const elu =
            performance.eventLoopUtilization(
                inicioELU
            )

        const usoCPU = duracion > 0

            ? (
                (cpu.user + cpu.system) /
                (duracion * 1000)
            ) * 100

            : null

        const ocupacion = Math.min(
            100,
            Math.max(
                0,
                elu.utilization * 100
            )
        )

        const tieneMuestras =
            Number(monitor.count) > 0

        const p95 = tieneMuestras

            ? monitor.percentile(95) / 1000000

            : null

        const retrasoMaximo = tieneMuestras

            ? Number(monitor.max) / 1000000

            : null

        const memoriaProceso =
            process.memoryUsage()

        return {

            cpu: usoCPU,

            ocupacion,

            p95,

            retrasoMaximo,

            retrasoTimer: Math.max(
                0,
                duracion - CONFIG.muestra
            ),

            rss: memoriaProceso.rss,

            heapUsed: memoriaProceso.heapUsed,

            heapTotal: memoriaProceso.heapTotal,

            duracion

        }

    } finally {

        monitor.disable()
    }
}

// ============================================================
// CARGA DEL SISTEMA VISIBLE
// ============================================================

async function medirSistema() {

    try {

        const datos = await pTimeout(

            si.currentLoad(),

            {
                milliseconds: CONFIG.timeoutSistema
            }
        )

        return Number.isFinite(datos?.currentLoad)

            ? datos.currentLoad

            : null

    } catch (error) {

        logger.warn({

            tipo: error?.name || 'Error'

        }, 'Carga del sistema no disponible')

        return null
    }
}

// ============================================================
// EVALUAR ESTADO
// ============================================================

function evaluarEstado(envio, metricas) {

    if (
        envio >= 1500 ||
        metricas.retrasoTimer >= 300 ||
        metricas.ocupacion >= 90
    ) {

        return {
            emoji: '🔴',
            titulo: 'Rendimiento elevado',
            detalle: 'Se detectaron señales de sobrecarga.'
        }
    }

    if (
        envio >= 600 ||
        metricas.retrasoTimer >= 100 ||
        metricas.ocupacion >= 65 ||
        (
            Number.isFinite(metricas.p95) &&
            metricas.p95 >= 100
        )
    ) {

        return {
            emoji: '🟡',
            titulo: 'Rendimiento moderado',
            detalle: 'Se detectaron algunas demoras.'
        }
    }

    return {
        emoji: '🟢',
        titulo: 'Rendimiento estable',
        detalle: 'Sin señales importantes de sobrecarga en la muestra.'
    }
}

// ============================================================
// CREAR MENSAJE
// ============================================================

function crearMensaje({

    envio,
    metricas,
    cargaSistema,
    avanzado

}) {

    const estado =
        evaluarEstado(envio, metricas)

    const lineas = [

        '╭─〔 ⚡ *WHATSAPP-BOT* 〕',
        `│ ${estado.emoji} ${estado.titulo}`,
        '╰────────────────────',

        '',

        `📡 *Tiempo de envío:* ${envio} ms`,

        `⏱️ *Tiempo activo:* ${
            formatoTiempo(process.uptime())
        }`,

        `🔄 *Event loop P95:* ${
            milisegundos(metricas.p95)
        }`

    ]

    // Información técnica para owners.
    if (avanzado) {

        lineas.push(

            '',

            '╭─〔 🖥️ *RENDIMIENTO* 〕',

            `│ CPU proceso: ${
                porcentaje(metricas.cpu)
            }`,

            `│ RAM proceso: ${
                memoriaMiB(metricas.rss)
            }`,

            `│ Heap: ${
                memoriaMiB(metricas.heapUsed)
            }`,

            `│ Event loop: ${
                porcentaje(metricas.ocupacion)
            }`,

            `│ ${barra(metricas.ocupacion)}`,

            `│ Intervalo máximo: ${
                milisegundos(metricas.retrasoMaximo)
            }`,

            `│ Retraso del timer: ${
                milisegundos(metricas.retrasoTimer)
            }`

        )

        if (Number.isFinite(cargaSistema)) {

            lineas.push(

                `│ Carga sistema visible: ${
                    porcentaje(cargaSistema)
                }`

            )
        }

        lineas.push(

            '╰────────────────────',

            '',

            `⚙️ Node.js ${process.version}`

        )
    }

    lineas.push(

        '',

        `_${estado.detalle}_`

    )

    return lineas.join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {

    conn,
    isAdmin,
    isOwner,
    isROwner

}) => {

    const chat = m.chat

    const avanzado = Boolean(
        isOwner || isROwner
    )

    const privilegiado = Boolean(
        avanzado || isAdmin
    )

    // Evitar análisis simultáneos por chat.
    if (memoria.procesando.has(chat)) {
        return
    }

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
        // MEDIR ENVÍO
        // ====================================================

        const inicio = performance.now()

        const mensaje = await pTimeout(

            conn.sendMessage(chat, {

                text: '⚡ *WHATSAPP-BOT*\n\n_Analizando rendimiento..._'

            }),

            {
                milliseconds: CONFIG.timeoutEnvio
            }
        )

        const envio = Math.max(
            0,
            Math.round(
                performance.now() - inicio
            )
        )

        if (!mensaje?.key?.id) {

            throw new Error(
                'Mensaje sin identificador'
            )
        }

        // ====================================================
        // OBTENER MÉTRICAS
        // ====================================================

        const [metricas, cargaSistema] =
            await Promise.all([

                obtenerCache(

                    'proceso',

                    CONFIG.cacheProceso,

                    medirProceso

                ),

                avanzado

                    ? obtenerCache(

                        'sistema',

                        CONFIG.cacheSistema,

                        medirSistema

                    )

                    : Promise.resolve(null)

            ])

        // ====================================================
        // GENERAR RESULTADO
        // ====================================================

        const resultado = crearMensaje({

            envio,
            metricas,
            cargaSistema,
            avanzado

        })

        // ====================================================
        // ACTUALIZAR MENSAJE
        // ====================================================

        try {

            await pTimeout(

                conn.sendMessage(chat, {

                    text: resultado,

                    edit: mensaje.key

                }),

                {
                    milliseconds: CONFIG.timeoutEnvio
                }
            )

        } catch (error) {

            const estado = Number(

                error?.output?.statusCode ||

                error?.statusCode ||

                error?.status

            )

            // Enviar otro mensaje solo si la edición
            // fue rechazada explícitamente.
            if (
                [400, 403, 404, 405, 422]
                    .includes(estado)
            ) {

                await pTimeout(

                    conn.sendMessage(chat, {

                        text: resultado

                    }),

                    {
                        milliseconds: CONFIG.timeoutEnvio
                    }
                )

            } else {

                throw error
            }
        }

        logger.info({

            envioMs: envio,

            cpu: metricas.cpu,

            eventLoop: metricas.ocupacion,

            p95: metricas.p95,

            avanzado

        }, 'Análisis completado')

    } catch (error) {

        logger.warn({

            tipo: error?.name || 'Error',

            codigo: error?.code || null

        }, 'No se pudo completar el análisis')

    } finally {

        memoria.procesando.delete(chat)

    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = ['speed']
handler.tags = ['info']

handler.command = /^speed$/i

export default handler
