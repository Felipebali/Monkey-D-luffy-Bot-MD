/**
 * 📂 plugins/info-infobot.js
 * WHATSAPP-BOT
 *
 * INFOBOT V4.0 — SYSTEM MONITOR
 *
 * Node.js 24 | Baileys ESM
 *
 * Comandos:
 * .infobot
 * .info
 * .estado
 * .status
 */

import os from 'node:os'
import fs from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { setTimeout as sleep } from 'node:timers/promises'

import si from 'systeminformation'
import { LRUCache } from 'lru-cache'
import pTimeout from 'p-timeout'
import pino from 'pino'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = Object.freeze({
    cacheProceso: 8000,
    cacheSistema: 20000,
    timeout: 3000,
    muestraCPU: 200
})

// ============================================================
// LOGGER
// ============================================================

const logger = pino({
    name: 'INFOBOT',
    level: 'info'
})

// ============================================================
// CACHÉ Y CONSULTAS SIMULTÁNEAS
// ============================================================

const cache = new LRUCache({
    max: 10,
    ttl: CONFIG.cacheSistema
})

const pendientes = new Map()

async function obtenerCache(clave, ttl, funcion) {

    const guardado = cache.get(clave)

    if (guardado !== undefined) {
        return guardado
    }

    if (pendientes.has(clave)) {
        return pendientes.get(clave)
    }

    const tarea = Promise.resolve()
        .then(funcion)
        .then(resultado => {

            cache.set(clave, resultado, { ttl })

            return resultado
        })
        .finally(() => {
            pendientes.delete(clave)
        })

    pendientes.set(clave, tarea)

    return tarea
}

// ============================================================
// CONSULTAS PROTEGIDAS
// ============================================================

async function consultaSegura(nombre, funcion) {
    try {

        return await pTimeout(
            Promise.resolve().then(funcion),
            {
                milliseconds: CONFIG.timeout
            }
        )

    } catch (error) {

        logger.warn({
            consulta: nombre,
            tipo: error?.name || 'Error',
            codigo: error?.code || null
        }, 'Métrica no disponible')

        return null
    }
}

// ============================================================
// FORMATO DE NÚMEROS
// ============================================================

const formatoNumero = new Intl.NumberFormat('es-UY')

function numero(valor) {
    return formatoNumero.format(
        Number(valor) || 0
    )
}

function bytes(valor) {

    if (
        !Number.isFinite(valor) ||
        valor < 0
    ) {
        return 'No disponible'
    }

    if (valor === 0) {
        return '0 B'
    }

    const unidades = [
        'B',
        'KiB',
        'MiB',
        'GiB',
        'TiB'
    ]

    const indice = Math.min(
        Math.floor(Math.log(valor) / Math.log(1024)),
        unidades.length - 1
    )

    return (
        (valor / Math.pow(1024, indice)).toFixed(1) +
        ' ' +
        unidades[indice]
    )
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

function barra(valor, longitud = 10) {

    if (!Number.isFinite(valor)) {
        return '░'.repeat(longitud)
    }

    const limitado = Math.min(
        100,
        Math.max(0, valor)
    )

    const relleno = Math.round(
        limitado / 100 * longitud
    )

    return (
        '█'.repeat(relleno) +
        '░'.repeat(longitud - relleno)
    )
}

// ============================================================
// TIEMPO ACTIVO
// ============================================================

function duracion(segundos) {

    const total = Math.max(
        0,
        Math.floor(segundos)
    )

    const dias = Math.floor(total / 86400)
    const horas = Math.floor((total % 86400) / 3600)
    const minutos = Math.floor((total % 3600) / 60)
    const segundosRestantes = total % 60

    const partes = []

    if (dias) partes.push(`${dias}d`)
    if (horas) partes.push(`${horas}h`)
    if (minutos) partes.push(`${minutos}m`)

    partes.push(`${segundosRestantes}s`)

    return partes.join(' ')
}

// ============================================================
// LIMPIAR TEXTOS
// ============================================================

function limpiar(texto, maximo = 70) {
    return String(texto || '')
        .replace(/[\u0000-\u001F\u007F]/g, '')
        .replace(/[*_~`]/g, '')
        .trim()
        .slice(0, maximo)
}

// ============================================================
// ESTADÍSTICAS DEL BOT
// ============================================================

function obtenerEstadisticas(conn) {

    const db = global.db?.data || {}

    const usuarios = Object.keys(
        db.users || {}
    ).length

    const grupos = Object.keys(
        db.chats || {}
    ).filter(id => id.endsWith('@g.us')).length

    const comandos = Object.values(
        db.stats || {}
    ).reduce((total, registro) => {

        const cantidad = Number(registro?.total)

        return total + (
            Number.isFinite(cantidad) &&
            cantidad > 0
                ? cantidad
                : 0
        )

    }, 0)

    const plugins = Object.values(
        global.plugins || {}
    ).filter(plugin =>
        typeof plugin === 'function' &&
        !plugin.disabled
    ).length

    const chats = conn.chats instanceof Map
        ? [...conn.chats.keys()]
        : Object.keys(conn.chats || {})

    const gruposCache = chats.filter(id =>
        String(id).endsWith('@g.us')
    ).length

    return {
        usuarios,
        grupos,
        comandos,
        plugins,
        gruposCache
    }
}

// ============================================================
// MODO DEL BOT
// ============================================================

function obtenerModo(conn) {

    const settings = global.db?.data?.settings || {}

    const ids = [
        conn.user?.jid,
        conn.user?.id
    ]
        .filter(Boolean)
        .map(id => String(id))

    for (const original of ids) {

        let id = original

        try {
            if (typeof conn.decodeJid === 'function') {
                id = conn.decodeJid(id) || id
            }
        } catch {}

        id = String(id).replace(/:\d+(?=@)/g, '')

        const configuracion =
            settings[id] ||
            settings[original]

        if (configuracion?.public === true) {
            return '🌐 Público'
        }

        if (configuracion?.public === false) {
            return '🔒 Privado'
        }
    }

    return 'No verificado'
}

// ============================================================
// CONEXIÓN
// ============================================================

function conexion(conn) {

    const estado = conn.ws?.readyState

    if (estado === 0) return '🟡 Conectando'
    if (estado === 1) return '🟢 En línea'
    if (estado === 2) return '🟡 Desconectando'
    if (estado === 3) return '🔴 Desconectado'

    if (conn.ws?.isOpen === true) {
        return '🟢 En línea'
    }

    return '⚪ No verificada'
}

// ============================================================
// CPU Y MEMORIA DEL PROCESO
// ============================================================

async function medirProceso() {

    const cpuInicial = process.cpuUsage()
    const inicio = performance.now()

    await sleep(CONFIG.muestraCPU)

    const transcurrido = performance.now() - inicio

    const cpuFinal = process.cpuUsage(cpuInicial)

    const cpu = transcurrido > 0
        ? (
            (cpuFinal.user + cpuFinal.system) /
            (transcurrido * 1000)
        ) * 100
        : 0

    const memoria = process.memoryUsage()

    return {
        cpu,
        rss: memoria.rss,
        heapUsed: memoria.heapUsed,
        heapTotal: memoria.heapTotal,
        external: memoria.external,
        retraso: Math.max(
            0,
            transcurrido - CONFIG.muestraCPU
        )
    }
}

// ============================================================
// MEMORIA DEL CONTENEDOR
// ============================================================

async function obtenerMemoriaContenedor() {

    let limiteDetectado = 0

    try {

        if (
            typeof process.constrainedMemory === 'function'
        ) {
            limiteDetectado =
                process.constrainedMemory() || 0
        }

    } catch {}

    if (
        !Number.isFinite(limiteDetectado) ||
        limiteDetectado <= 0
    ) {
        return null
    }

    const rutas = [

        // Cgroups V2
        {
            limite: '/sys/fs/cgroup/memory.max',
            uso: '/sys/fs/cgroup/memory.current'
        },

        // Cgroups V1
        {
            limite: '/sys/fs/cgroup/memory/memory.limit_in_bytes',
            uso: '/sys/fs/cgroup/memory/memory.usage_in_bytes'
        }
    ]

    for (const ruta of rutas) {

        try {

            const [limiteRaw, usoRaw] =
                await Promise.all([
                    fs.readFile(ruta.limite, 'utf8'),
                    fs.readFile(ruta.uso, 'utf8')
                ])

            const limite = Number(limiteRaw.trim())
            const uso = Number(usoRaw.trim())

            if (
                !Number.isSafeInteger(limite) ||
                limite <= 0 ||
                !Number.isSafeInteger(uso) ||
                uso < 0
            ) {
                continue
            }

            // Evitar confundir métricas del host
            // con las restricciones del proceso.
            if (limite !== limiteDetectado) {
                continue
            }

            return {
                uso,
                limite,
                porcentaje: uso / limite * 100,
                verificado: true
            }

        } catch {}
    }

    return {
        uso: null,
        limite: limiteDetectado,
        porcentaje: null,
        verificado: false
    }
}

// ============================================================
// ALMACENAMIENTO
// ============================================================

async function obtenerDisco() {

    try {

        const datos = await fs.statfs(
            process.cwd()
        )

        const total =
            datos.blocks * datos.bsize

        const usado =
            (datos.blocks - datos.bfree) *
            datos.bsize

        const disponible =
            datos.bavail * datos.bsize

        return {
            total,
            usado,
            disponible,
            porcentaje: total > 0
                ? usado / total * 100
                : null
        }

    } catch {
        return null
    }
}

// ============================================================
// MÉTRICAS AVANZADAS
// ============================================================

async function obtenerSistema() {

    const [
        cpu,
        carga,
        sistema,
        contenedor,
        disco
    ] = await Promise.all([

        consultaSegura(
            'cpu',
            () => si.cpu()
        ),

        consultaSegura(
            'carga',
            () => si.currentLoad()
        ),

        consultaSegura(
            'sistema',
            () => si.osInfo()
        ),

        consultaSegura(
            'contenedor',
            obtenerMemoriaContenedor
        ),

        consultaSegura(
            'disco',
            obtenerDisco
        )
    ])

    return {
        cpu,
        carga,
        sistema,
        contenedor,
        disco
    }
}

// ============================================================
// MENSAJE PRINCIPAL
// ============================================================

function crearMensaje({
    nombre,
    estado,
    modo,
    prefijo,
    estadisticas,
    proceso,
    sistema,
    avanzado,
    preparacion
}) {

    const lineas = [

        `╭─〔 🤖 *${nombre}* 〕`,
        `│ ${estado}`,
        `│ ${modo}`,
        `│ ⏱️ Activo: ${duracion(process.uptime())}`,
        `│ ⚡ Prefijo: ${prefijo}`,
        '╰────────────────────',

        '',

        '╭─〔 📊 *ESTADÍSTICAS* 〕',
        `│ 📦 Plugins: ${numero(estadisticas.plugins)}`,
        `│ ⚙️ Comandos: ${numero(estadisticas.comandos)}`,
        `│ 👥 Usuarios: ${numero(estadisticas.usuarios)}`,
        `│ 💬 Grupos: ${numero(estadisticas.grupos)}`,
        '╰────────────────────'
    ]

    if (avanzado && proceso && sistema) {

        lineas.push(
            '',
            '╭─〔 🖥️ *RENDIMIENTO* 〕',
            `│ CPU proceso: ${porcentaje(proceso.cpu)}`,
            `│ RAM proceso: ${bytes(proceso.rss)}`,
            `│ Heap: ${bytes(proceso.heapUsed)}`,
            `│ Retraso del timer: ${proceso.retraso.toFixed(1)} ms`,
            `│ Grupos en caché: ${numero(estadisticas.gruposCache)}`,
            '╰────────────────────'
        )

        const memoria = sistema.contenedor

        lineas.push(
            '',
            '╭─〔 💾 *MEMORIA DEL CONTENEDOR* 〕'
        )

        if (memoria?.verificado) {

            lineas.push(
                `│ ${bytes(memoria.uso)} / ${bytes(memoria.limite)}`,
                `│ ${barra(memoria.porcentaje)} ${porcentaje(memoria.porcentaje)}`
            )

        } else if (memoria?.limite) {

            lineas.push(
                `│ Límite: ${bytes(memoria.limite)}`,
                '│ Consumo no verificado'
            )

        } else {

            lineas.push(
                '│ Límite no disponible'
            )
        }

        lineas.push('╰────────────────────')

        const disco = sistema.disco

        if (disco) {

            lineas.push(
                '',
                '╭─〔 📁 *ALMACENAMIENTO* 〕',
                `│ ${bytes(disco.usado)} / ${bytes(disco.total)}`,
                `│ ${barra(disco.porcentaje)} ${porcentaje(disco.porcentaje)}`,
                `│ Disponible: ${bytes(disco.disponible)}`,
                '│ Volumen del sistema de archivos',
                '╰────────────────────'
            )
        }

        const nombreSistema = limpiar(
            sistema.sistema?.distro ||
            os.platform()
        )

        const modeloCPU = limpiar(
            sistema.cpu?.brand || '',
            60
        )

        lineas.push(
            '',
            '╭─〔 ⚙️ *ENTORNO* 〕',
            `│ Sistema: ${nombreSistema}`,
            `│ Node.js: ${process.version}`,
            `│ Arquitectura: ${os.arch()}`
        )

        if (modeloCPU) {
            lineas.push(`│ CPU: ${modeloCPU}`)
        }

        if (
            Number.isFinite(
                sistema.carga?.currentLoad
            )
        ) {
            lineas.push(
                `│ Carga del sistema visible: ${
                    porcentaje(sistema.carga.currentLoad)
                }`
            )
        }

        lineas.push('╰────────────────────')
    }

    lineas.push(
        '',
        `⚡ _Preparación: ${preparacion.toFixed(1)} ms_`
    )

    return lineas.join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    usedPrefix,
    isOwner,
    isROwner
}) => {

    const inicio = performance.now()

    try {

        const avanzado = Boolean(
            isOwner || isROwner
        )

        const nombre = limpiar(
            conn.user?.name || 'WHATSAPP-BOT'
        ).toUpperCase()

        const estadisticas =
            obtenerEstadisticas(conn)

        let proceso = null
        let sistema = null

        // Los usuarios comunes no ejecutan
        // consultas costosas del sistema.
        if (avanzado) {

            [proceso, sistema] =
                await Promise.all([

                    obtenerCache(
                        'proceso',
                        CONFIG.cacheProceso,
                        medirProceso
                    ),

                    obtenerCache(
                        'sistema',
                        CONFIG.cacheSistema,
                        obtenerSistema
                    )
                ])
        }

        const mensaje = crearMensaje({
            nombre,
            estado: conexion(conn),
            modo: obtenerModo(conn),
            prefijo: limpiar(usedPrefix || '.', 10),
            estadisticas,
            proceso,
            sistema,
            avanzado,
            preparacion: performance.now() - inicio
        })

        await conn.sendMessage(m.chat, {
            text: mensaje
        })

        logger.info({
            avanzado,
            plugins: estadisticas.plugins,
            duracion: Math.round(
                performance.now() - inicio
            )
        }, 'Información enviada')

    } catch (error) {

        logger.error({
            tipo: error?.name || 'Error',
            codigo: error?.code || null
        }, 'Error obteniendo información')

        await conn.sendMessage(m.chat, {
            text: '⚠️ No pude consultar el estado del bot. Probá nuevamente.'
        }).catch(() => {})
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['infobot', 'info']
handler.tags = ['info']

handler.command =
    /^(infobot|info|estado|status)$/i

export default handler
