/**
 * 📂 plugins/tools-errores.js
 * WHATSAPP-BOT
 *
 * SMART DIAGNOSTIC V3.0
 * Node.js 24 | Baileys ESM
 *
 * Comando: .errores
 * Acceso: Owners
 *
 * No importa ni ejecuta los plugins analizados.
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { performance } from 'node:perf_hooks'

import { execa } from 'execa'
import PQueue from 'p-queue'
import pino from 'pino'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = Object.freeze({
    directorio: path.resolve(
        process.cwd(),
        'plugins'
    ),

    concurrencia: 2,
    lote: 25,
    timeout: 30000,
    maxArchivo: 4 * 1024 * 1024,
    maxMensaje: 3500
})

// ============================================================
// LOGS
// ============================================================

const logger = pino({
    name: 'DIAGNOSTIC',
    level: 'info'
})

// ============================================================
// PROTECCIÓN CONTRA ANÁLISIS SIMULTÁNEOS
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.smart-diagnostic.v3'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        procesando: false
    }
}

const memoria = globalThis[KEY]

// ============================================================
// LIMPIAR TEXTO
// ============================================================

function limpiar(valor, limite = 180) {

    return String(valor || '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/[*_~`]/g, '')
        .trim()
        .slice(0, limite)
}

function nombreSeguro(valor) {

    return limpiar(
        path.basename(String(valor || '')),
        100
    )
}

// ============================================================
// REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    try {

        await conn.sendMessage(m.chat, {
            react: {
                text: emoji,
                key: m.key
            }
        })

    } catch {}
}

// ============================================================
// ANALIZADOR AISLADO
// ============================================================

/**
 * Este código se ejecuta en un proceso separado.
 *
 * SourceTextModule analiza módulos ESM sin
 * evaluar ni ejecutar su contenido.
 *
 * import.meta.resolve verifica la resolución
 * de importaciones sin cargar los paquetes.
 */

const ANALIZADOR = String.raw`

import {
    SourceTextModule
} from 'node:vm'

import {
    readFile,
    stat
} from 'node:fs/promises'

import {
    pathToFileURL,
    fileURLToPath
} from 'node:url'

let entrada = ''

for await (const fragmento of process.stdin) {
    entrada += fragmento.toString()
}

const archivos = JSON.parse(entrada)

const resultados = []

for (const archivo of archivos) {

    const resultado = {
        archivo,
        sintaxis: null,
        dependencias: [],
        fallo: null
    }

    try {

        const informacion = await stat(archivo)

        if (
            !informacion.isFile() ||
            informacion.size > 4194304
        ) {

            resultado.fallo = 'ARCHIVO_NO_ANALIZABLE'
            resultados.push(resultado)
            continue
        }

        const contenido = await readFile(
            archivo,
            'utf8'
        )

        const origen = pathToFileURL(
            archivo
        ).href

        let modulo

        try {

            modulo = new SourceTextModule(
                contenido,
                {
                    identifier: origen
                }
            )

        } catch (error) {

            resultado.sintaxis = String(
                error.message || 'Error de sintaxis'
            ).slice(0, 300)

            resultados.push(resultado)

            continue
        }

        const importaciones = Array.isArray(
            modulo.moduleRequests
        )
            ? modulo.moduleRequests.map(
                solicitud => solicitud.specifier
            )
            : modulo.dependencySpecifiers || []

        for (
            const dependencia of new Set(importaciones)
        ) {

            try {

                const resuelta = import.meta.resolve(
                    dependencia,
                    origen
                )

                if (resuelta.startsWith('file:')) {

                    const informacion = await stat(
                        fileURLToPath(resuelta)
                    )

                    if (!informacion.isFile()) {

                        const error = new Error(
                            'La ruta resuelta no es un archivo'
                        )

                        error.code = 'ERR_UNSUPPORTED_DIR_IMPORT'

                        throw error
                    }
                }

            } catch (error) {

                resultado.dependencias.push({
                    nombre: dependencia,
                    codigo: String(
                        error.code ||
                        error.name ||
                        'ERROR'
                    )
                })
            }
        }

    } catch (error) {

        resultado.fallo = String(
            error.code ||
            error.name ||
            'ERROR'
        )
    }

    resultados.push(resultado)
}

process.stdout.write(
    JSON.stringify(resultados)
)

`

// ============================================================
// OBTENER ARCHIVOS
// ============================================================

async function obtenerArchivos() {

    const entradas = await fs.readdir(
        CONFIG.directorio,
        {
            withFileTypes: true
        }
    )

    return entradas

        .filter(entrada =>
            entrada.isFile() &&
            entrada.name.endsWith('.js')
        )

        .map(entrada =>
            path.join(
                CONFIG.directorio,
                entrada.name
            )
        )

        .sort((a, b) =>
            a.localeCompare(b)
        )
}

// ============================================================
// OBTENER LÍNEA DE ERROR
// ============================================================

async function obtenerLinea(archivo) {

    try {

        const resultado = await execa(
            process.execPath,
            [
                '--check',
                archivo
            ],
            {
                reject: false,
                timeout: 5000,
                maxBuffer: 65536,
                env: {
                    NODE_OPTIONS: ''
                }
            }
        )

        const salida = String(
            resultado.stderr || ''
        )

        const primeraLinea = salida
            .split('\n')
            .find(linea => linea.trim())

        const coincidencia =
            primeraLinea?.match(
                /:(\d+)(?::\d+)?$/
            )

        return coincidencia
            ? Number(coincidencia[1])
            : null

    } catch {
        return null
    }
}

// ============================================================
// ANALIZAR LOTES
// ============================================================

async function analizarLote(archivos) {

    try {

        const proceso = await execa(
            process.execPath,
            [
                '--no-warnings',
                '--experimental-vm-modules',
                '--experimental-import-meta-resolve',
                '--input-type=module',
                '-e',
                ANALIZADOR
            ],
            {
                input: JSON.stringify(archivos),
                timeout: CONFIG.timeout,
                maxBuffer: 2 * 1024 * 1024,
                cwd: process.cwd(),
                env: {
                    NODE_OPTIONS: ''
                }
            }
        )

        const resultados = JSON.parse(
            proceso.stdout
        )

        const mapa = new Map(
            resultados.map(resultado => [
                resultado.archivo,
                resultado
            ])
        )

        const verificados = []

        for (const archivo of archivos) {

            const resultado = mapa.get(archivo)

            if (!resultado) {

                verificados.push({
                    archivo,
                    sintaxis: null,
                    dependencias: [],
                    fallo: 'SIN_RESULTADO'
                })

                continue
            }

            if (resultado.sintaxis) {

                resultado.linea =
                    await obtenerLinea(archivo)
            }

            verificados.push(resultado)
        }

        return verificados

    } catch (error) {

        logger.warn({
            tipo: error?.name || 'Error',
            timeout: Boolean(error?.timedOut),
            cantidad: archivos.length
        }, 'Lote no completado')

        return archivos.map(archivo => ({
            archivo,
            sintaxis: null,
            dependencias: [],
            fallo: error?.timedOut
                ? 'TIMEOUT'
                : 'ANALISIS_INCOMPLETO'
        }))
    }
}

// ============================================================
// ANALIZAR TODOS LOS ARCHIVOS
// ============================================================

async function analizarArchivos(archivos) {

    const cola = new PQueue({
        concurrency: CONFIG.concurrencia
    })

    const tareas = []

    for (
        let i = 0;
        i < archivos.length;
        i += CONFIG.lote
    ) {

        const lote = archivos.slice(
            i,
            i + CONFIG.lote
        )

        tareas.push(
            cola.add(() => analizarLote(lote))
        )
    }

    const resultados = await Promise.all(
        tareas
    )

    return resultados.flat()
}

// ============================================================
// DETECTAR COMANDOS DUPLICADOS
// ============================================================

function normalizarComando(valor) {

    if (typeof valor !== 'string') {
        return null
    }

    const comando = valor
        .trim()
        .split(/\s+/)[0]
        .toLowerCase()

    return /^[a-z0-9_áéíóúñü-]{1,48}$/i.test(
        comando
    )
        ? comando
        : null
}

function comandosCandidatos(plugin) {

    const valores = [

        ...(
            Array.isArray(plugin.command)
                ? plugin.command
                : [plugin.command]
        ),

        ...(
            Array.isArray(plugin.help)
                ? plugin.help
                : [plugin.help]
        )
    ]

    return valores
        .map(normalizarComando)
        .filter(Boolean)
}

function coincideComando(definicion, comando) {

    if (typeof definicion === 'string') {
        return definicion.toLowerCase() === comando
    }

    if (definicion instanceof RegExp) {

        try {

            const regex = new RegExp(
                definicion.source,
                definicion.flags
            )

            return regex.test(comando)

        } catch {
            return false
        }
    }

    if (Array.isArray(definicion)) {

        return definicion.some(elemento =>
            coincideComando(
                elemento,
                comando
            )
        )
    }

    return false
}

function detectarDuplicados() {

    const plugins = Object.entries(
        global.plugins || {}
    ).filter(([, plugin]) =>
        typeof plugin === 'function' &&
        !plugin.disabled &&
        plugin.command &&
        !plugin.customPrefix
    )

    const comandos = new Set()

    for (const [, plugin] of plugins) {

        for (
            const comando of comandosCandidatos(plugin)
        ) {

            comandos.add(comando)
        }
    }

    const duplicados = []

    for (const comando of comandos) {

        const coincidencias = plugins

            .filter(([, plugin]) =>
                coincideComando(
                    plugin.command,
                    comando
                )
            )

            .map(([archivo]) =>
                nombreSeguro(archivo)
            )

        if (coincidencias.length > 1) {

            duplicados.push({
                comando,
                archivos: [
                    ...new Set(coincidencias)
                ]
            })
        }
    }

    return duplicados.sort((a, b) =>
        a.comando.localeCompare(b.comando)
    )
}

// ============================================================
// PLUGINS NO CARGADOS
// ============================================================

function detectarNoCargados(archivos) {

    if (
        !global.plugins ||
        typeof global.plugins !== 'object'
    ) {
        return null
    }

    const cargados = new Set(

        Object.entries(global.plugins)

            .filter(([, plugin]) =>
                Boolean(plugin)
            )

            .map(([archivo]) =>
                path.basename(archivo)
            )
    )

    // Si el formato de registro no coincide,
    // no inventar archivos ausentes.
    const coincidencia = archivos.some(
        archivo => cargados.has(
            path.basename(archivo)
        )
    )

    if (
        archivos.length &&
        !coincidencia
    ) {
        return null
    }

    return archivos

        .map(archivo =>
            path.basename(archivo)
        )

        .filter(archivo =>
            !cargados.has(archivo)
        )
}

// ============================================================
// PROTEGER DATOS EN EL INFORME
// ============================================================

function dependenciaSegura(valor) {

    const texto = String(valor || '')

    if (
        /^(https?:|data:|file:)/i.test(texto) ||
        path.isAbsolute(texto)
    ) {
        return '[Ruta externa o absoluta]'
    }

    return limpiar(
        texto.split(/[?#]/)[0],
        120
    )
}

// ============================================================
// GENERAR INFORME
// ============================================================

function crearInforme({
    resultados,
    duplicados,
    noCargados,
    tiempo
}) {

    const sintaxis = resultados.filter(
        resultado => resultado.sintaxis
    )

    const dependencias = resultados.filter(
        resultado =>
            resultado.dependencias?.length
    )

    const fallos = resultados.filter(
        resultado => resultado.fallo
    )

    const correctos = resultados.filter(
        resultado =>
            !resultado.sintaxis &&
            !resultado.dependencias?.length &&
            !resultado.fallo
    ).length

    const totalDependencias = dependencias.reduce(
        (total, resultado) =>
            total + resultado.dependencias.length,
        0
    )

    const requiereRevision = Boolean(
        sintaxis.length ||
        dependencias.length ||
        fallos.length ||
        duplicados.length ||
        noCargados?.length
    )

    const resumen = [

        '🛠️ *WHATSAPP-BOT*',
        '*DIAGNÓSTICO DE PLUGINS*',

        '',

        `📂 Revisados: ${resultados.length}`,
        `✅ Sin problemas detectados: ${correctos}`,
        `❌ Errores de sintaxis: ${sintaxis.length}`,
        `📦 Importaciones sin resolver: ${totalDependencias}`,
        `🔁 Comandos duplicados: ${duplicados.length}`,
        `📥 No cargados: ${noCargados?.length ?? 'No verificado'}`,
        `⚠️ Análisis incompletos: ${fallos.length}`,
        `⏱️ Duración: ${tiempo} s`,

        '',

        requiereRevision
            ? '🟡 *Se requiere revisión.*'
            : '🟢 *Sin problemas detectados.*'

    ].join('\n')

    const detalles = []

    if (sintaxis.length) {

        detalles.push(
            '',
            '❌ *ERRORES DE SINTAXIS*'
        )

        for (const resultado of sintaxis) {

            detalles.push(
                '',
                `📄 ${nombreSeguro(resultado.archivo)}`,
                `📍 Línea: ${resultado.linea || 'No disponible'}`,
                `↳ ${limpiar(resultado.sintaxis)}`
            )
        }
    }

    if (dependencias.length) {

        detalles.push(
            '',
            '📦 *IMPORTACIONES SIN RESOLVER*'
        )

        for (const resultado of dependencias) {

            detalles.push(
                '',
                `📄 ${nombreSeguro(resultado.archivo)}`
            )

            for (
                const dependencia of resultado.dependencias
            ) {

                detalles.push(
                    `↳ ${dependenciaSegura(dependencia.nombre)}`,
                    `   ${limpiar(dependencia.codigo, 70)}`
                )
            }
        }
    }

    if (duplicados.length) {

        detalles.push(
            '',
            '🔁 *COMANDOS DUPLICADOS*'
        )

        for (const duplicado of duplicados) {

            detalles.push(
                '',
                `*.${duplicado.comando}*`
            )

            for (
                const archivo of duplicado.archivos
            ) {

                detalles.push(`▸ ${archivo}`)
            }
        }
    }

    if (noCargados?.length) {

        detalles.push(
            '',
            '📥 *PLUGINS NO CARGADOS*'
        )

        for (const archivo of noCargados) {

            detalles.push(
                `▸ ${nombreSeguro(archivo)}`
            )
        }
    }

    if (fallos.length) {

        detalles.push(
            '',
            '⚠️ *ANÁLISIS INCOMPLETOS*'
        )

        for (const resultado of fallos) {

            detalles.push(
                `▸ ${nombreSeguro(resultado.archivo)}: ${
                    limpiar(resultado.fallo, 80)
                }`
            )
        }
    }

    detalles.push(
        '',
        '────────────────────',
        '_Revisión estática, sin ejecutar plugins._'
    )

    return {
        resumen,
        requiereRevision,
        completo: resumen + '\n' + detalles.join('\n')
    }
}

// ============================================================
// COMANDO .ERRORES
// ============================================================

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {

    if (!isOwner && !isROwner) {
        return
    }

    if (memoria.procesando) {

        return conn.sendMessage(m.chat, {
            text: '⏳ Ya hay un diagnóstico en curso.'
        })
    }

    memoria.procesando = true

    const inicio = performance.now()

    try {

        await reaccionar(conn, m, '🔎')

        const archivos = await obtenerArchivos()

        if (!archivos.length) {

            return conn.sendMessage(m.chat, {
                text: '⚠️ No encontré plugins para revisar.'
            })
        }

        logger.info({
            archivos: archivos.length
        }, 'Diagnóstico iniciado')

        const resultados =
            await analizarArchivos(archivos)

        const duplicados =
            detectarDuplicados()

        const noCargados =
            detectarNoCargados(archivos)

        const tiempo = (
            (performance.now() - inicio) / 1000
        ).toFixed(2)

        const informe = crearInforme({
            resultados,
            duplicados,
            noCargados,
            tiempo
        })

        if (
            informe.completo.length >
            CONFIG.maxMensaje
        ) {

            // Documento en memoria:
            // no crea archivos temporales.
            await conn.sendMessage(m.chat, {

                document: Buffer.from(
                    informe.completo,
                    'utf8'
                ),

                mimetype: 'text/plain',

                fileName: 'diagnostico-plugins.txt',

                caption: informe.resumen +
                    '\n\n📎 Informe completo adjunto.'

            })

        } else {

            await conn.sendMessage(m.chat, {
                text: informe.completo
            })
        }

        await reaccionar(
            conn,
            m,
            informe.requiereRevision
                ? '⚠️'
                : '✅'
        )

        logger.info({
            archivos: archivos.length,
            duplicados: duplicados.length,
            duracion: tiempo
        }, 'Diagnóstico completado')

    } catch (error) {

        logger.error({
            tipo: error?.name || 'Error',
            codigo: error?.code || null
        }, 'Error durante el diagnóstico')

        await reaccionar(conn, m, '❌')

        await conn.sendMessage(m.chat, {
            text: '❌ No pude completar el diagnóstico.'
        }).catch(() => {})

    } finally {

        memoria.procesando = false
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.command = ['errores']
handler.help = ['errores']
handler.tags = ['owner']

handler.owner = true

export default handler
