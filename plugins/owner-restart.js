/**
 * 📂 plugins/owner-restart.js
 * WHATSAPP-BOT
 *
 * RESTART V3.0 — SMART RECOVERY
 * Node.js 24 | Baileys ESM
 *
 * Comandos:
 * .restart
 * .reiniciar
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

import { Mutex } from 'async-mutex'
import writeFileAtomic from 'write-file-atomic'
import { z } from 'zod'
import pino from 'pino'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const ARCHIVO = path.resolve(
    process.cwd(),
    'database',
    'restart-pendiente.json'
)

const CONFIG = Object.freeze({
    esperaReinicio: 3000,
    intervaloRevision: 2000,
    maxIntentos: 6,
    expiracion: 24 * 60 * 60 * 1000,
    codigoSalida: 0
})

// ============================================================
// LOGGER
// ============================================================

const logger = pino({
    name: 'RESTART',
    level: 'info'
})

function registrarError(mensaje, error) {
    logger.error({
        tipo: error?.name || 'Error',
        codigo: error?.code || null,
        estado: error?.output?.statusCode || null
    }, mensaje)
}

// ============================================================
// VALIDACIÓN
// ============================================================

const RegistroSchema = z.object({
    version: z.literal(1),
    id: z.string(),
    bootId: z.string(),
    chat: z.string().regex(
        /^\d+(?:-\d+)?@(g\.us|s\.whatsapp\.net|lid)$/
    ),
    bot: z.string().min(1),
    creado: z.number().int().positive(),
    intentos: z.number().int().nonnegative(),
    proximoIntento: z.number().nonnegative(),
    estado: z.enum([
        'pendiente',
        'enviado',
        'agotado'
    ])
})

// ============================================================
// MEMORIA GLOBAL RESISTENTE A RECARGAS
// ============================================================

const KEY = Symbol.for(
    'whatsapp-bot.restart.v3'
)

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        bootId: randomUUID(),
        mutex: new Mutex(),
        registro: null,
        cargado: false,
        reiniciando: false,
        revisando: false,
        timer: null,
        exitTimer: null,
        conexion: null,
        conexionAbierta: null,
        listener: null,
        errorLecturaInformado: false
    }
}

const mem = globalThis[KEY]

// ============================================================
// IDENTIDAD DEL BOT
// ============================================================

function obtenerBot(conn) {
    return String(
        conn?.user?.id ||
        conn?.user?.jid ||
        ''
    )
        .trim()
        .replace(/:\d+(?=@)/g, '')
}

// ============================================================
// FORMATO DE TIEMPO
// ============================================================

function duracion(ms) {
    const total = Math.max(
        0,
        Math.floor(ms / 1000)
    )

    const horas = Math.floor(total / 3600)
    const minutos = Math.floor(
        (total % 3600) / 60
    )
    const segundos = total % 60

    const partes = []

    if (horas) partes.push(`${horas} h`)
    if (minutos) partes.push(`${minutos} min`)

    partes.push(`${segundos} s`)

    return partes.join(' ')
}

function fechaActual() {
    return new Date().toLocaleString('es-UY', {
        timeZone: 'America/Montevideo',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit'
    })
}

// ============================================================
// PERSISTENCIA
// ============================================================

async function cargarRegistro() {
    if (mem.cargado) {
        return mem.registro
    }

    try {
        const contenido = await fs.readFile(
            ARCHIVO,
            'utf8'
        )

        mem.registro = RegistroSchema.parse(
            JSON.parse(contenido)
        )

    } catch (error) {

        if (error.code !== 'ENOENT') {
            throw error
        }

        mem.registro = null
    }

    mem.cargado = true

    return mem.registro
}

async function guardarRegistro(registro) {
    const valido = RegistroSchema.parse(registro)

    await fs.mkdir(
        path.dirname(ARCHIVO),
        { recursive: true }
    )

    await writeFileAtomic(
        ARCHIVO,
        JSON.stringify(valido, null, 2),
        {
            encoding: 'utf8',
            fsync: true,
            mode: 0o600
        }
    )

    mem.registro = valido
    mem.cargado = true

    return valido
}

// ============================================================
// CONEXIÓN DE WHATSAPP
// ============================================================

function estaConectado(conn) {
    if (!conn?.user) return false

    const ws = conn.ws

    if (
        typeof ws?.readyState === 'number' &&
        ws.readyState !== 1
    ) {
        return false
    }

    return (
        mem.conexionAbierta === conn ||
        ws?.readyState === 1 ||
        ws?.isOpen === true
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
// RECUPERACIÓN DEL AVISO
// ============================================================

async function recuperarAviso(conn) {
    if (mem.revisando) return

    mem.revisando = true

    try {

        await mem.mutex.runExclusive(async () => {

            const registro = await cargarRegistro()

            if (!registro) return

            if (registro.estado !== 'pendiente') {
                return
            }

            // No anunciar el reinicio dentro del mismo proceso.
            if (registro.bootId === mem.bootId) {
                return
            }

            const ahora = Date.now()

            if (
                ahora - registro.creado > CONFIG.expiracion ||
                registro.intentos >= CONFIG.maxIntentos
            ) {
                await guardarRegistro({
                    ...registro,
                    estado: 'agotado'
                })

                logger.warn(
                    'Aviso de reinicio expirado o sin intentos disponibles.'
                )

                return
            }

            if (!estaConectado(conn)) return

            // Evitar que otra sesión envíe el aviso.
            if (obtenerBot(conn) !== registro.bot) {
                return
            }

            if (ahora < registro.proximoIntento) {
                return
            }

            const siguiente = {
                ...registro,
                intentos: registro.intentos + 1,
                proximoIntento: ahora + Math.min(
                    60000,
                    10000 * Math.pow(2, registro.intentos)
                )
            }

            await guardarRegistro(siguiente)

            const tiempo = duracion(
                ahora - registro.creado
            )

            try {

                const enviado = await conn.sendMessage(
                    registro.chat,
                    {
                        text: [
                            '🟢 *WHATSAPP-BOT*',
                            '',
                            'Reinicio completado.',
                            '',
                            '📡 Conexión restablecida.',
                            `⏱️ Tiempo transcurrido: ${tiempo}`,
                            `🕒 Hora: ${fechaActual()}`,
                            '',
                            '_Bot nuevamente disponible._'
                        ].join('\n')
                    }
                )

                if (!enviado?.key?.id) {
                    throw new Error(
                        'Envío sin identificador'
                    )
                }

            } catch (error) {

                registrarError(
                    'No se pudo enviar el aviso. Se reintentará.',
                    error
                )

                return
            }

            // Evitar repetirlo durante este proceso,
            // incluso si falla el último guardado.
            const finalizado = {
                ...siguiente,
                estado: 'enviado'
            }

            mem.registro = finalizado

            try {
                await guardarRegistro(finalizado)
            } catch (error) {
                registrarError(
                    'El aviso salió, pero no se pudo guardar su estado.',
                    error
                )
            }

            logger.info({
                duracion: tiempo,
                intentos: siguiente.intentos
            }, 'Reinicio completado')

        })

        mem.errorLecturaInformado = false

    } catch (error) {

        if (!mem.errorLecturaInformado) {
            registrarError(
                'Error recuperando el reinicio.',
                error
            )

            mem.errorLecturaInformado = true
        }

    } finally {
        mem.revisando = false
    }
}

// ============================================================
// VINCULAR EVENTOS DE CONEXIÓN
// ============================================================

function desvincularConexion() {
    if (mem.conexion?.ev && mem.listener) {
        try {
            mem.conexion.ev.removeListener(
                'connection.update',
                mem.listener
            )
        } catch {}
    }

    mem.listener = null
}

function vincularConexion(conn) {
    if (!conn?.ev) return

    if (
        mem.conexion === conn &&
        mem.listener
    ) {
        return
    }

    if (mem.conexion !== conn) {
        mem.conexionAbierta = null
    }

    desvincularConexion()

    const listener = update => {
        if (update?.connection === 'open') {

            mem.conexionAbierta = conn

            void recuperarAviso(conn)

        } else if (
            update?.connection === 'close'
        ) {

            if (mem.conexionAbierta === conn) {
                mem.conexionAbierta = null
            }
        }
    }

    mem.conexion = conn
    mem.listener = listener

    conn.ev.on(
        'connection.update',
        listener
    )
}

// ============================================================
// COMANDO PRINCIPAL
// ============================================================

const handler = async (m, { conn }) => {

    try {

        await mem.mutex.runExclusive(async () => {

            if (mem.reiniciando) {
                return conn.sendMessage(m.chat, {
                    text: '⏳ Ya hay un reinicio en curso.'
                })
            }

            const bot = obtenerBot(conn)

            if (!bot) {
                return conn.sendMessage(m.chat, {
                    text: '⚠️ No pude verificar la sesión del bot.'
                })
            }

            // Solo permitir reiniciar desde la sesión principal.
            if (
                global.conn &&
                obtenerBot(global.conn) !== bot
            ) {
                return conn.sendMessage(m.chat, {
                    text: '⚠️ Reinicio disponible únicamente en la sesión principal.'
                })
            }

            await cargarRegistro()

            await reaccionar(conn, m, '🔄')

            // Guardar la base de datos si dispone de write().
            if (
                typeof global.db?.write === 'function'
            ) {
                await global.db.write()
            }

            const registro = {
                version: 1,
                id: randomUUID(),
                bootId: mem.bootId,
                chat: m.chat,
                bot,
                creado: Date.now(),
                intentos: 0,
                proximoIntento: 0,
                estado: 'pendiente'
            }

            await guardarRegistro(registro)

            mem.reiniciando = true

            logger.info(
                'Reinicio solicitado y registro guardado.'
            )

            try {
                await conn.sendMessage(m.chat, {
                    text: [
                        '🔄 *WHATSAPP-BOT*',
                        '',
                        'Reinicio en curso.',
                        'Volveré en unos instantes...'
                    ].join('\n')
                })
            } catch (error) {
                registrarError(
                    'No se pudo enviar el aviso inicial.',
                    error
                )
            }

            mem.exitTimer = setTimeout(() => {

                logger.info(
                    'Cerrando proceso para reinicio.'
                )

                process.exit(CONFIG.codigoSalida)

            }, CONFIG.esperaReinicio)

        })

    } catch (error) {

        registrarError(
            'No se pudo preparar el reinicio.',
            error
        )

        await reaccionar(conn, m, '❌')

        await conn.sendMessage(m.chat, {
            text: '❌ Reinicio cancelado. No pude guardar correctamente el estado.'
        }).catch(() => {})
    }
}

// ============================================================
// CONFIGURACIÓN DEL HANDLER
// ============================================================

handler.help = ['restart']
handler.tags = ['owner']
handler.command = ['restart', 'reiniciar']

handler.rowner = true

// ============================================================
// MONITOR DE RECUPERACIÓN
// ============================================================

// Eliminar el temporizador anterior al recargar.
if (mem.timer) {
    clearInterval(mem.timer)
    mem.timer = null
}

desvincularConexion()

let registradoEnPlugins = false

function revisarConexion() {

    // Evitar dejar temporizadores activos después
    // de eliminar el plugin.
    if (
        global.plugins &&
        typeof global.plugins === 'object'
    ) {

        const activo = Object.values(
            global.plugins
        ).includes(handler)

        if (activo) {
            registradoEnPlugins = true

        } else if (registradoEnPlugins) {

            clearInterval(mem.timer)
            mem.timer = null

            desvincularConexion()

            return
        }
    }

    const conn = global.conn

    if (!conn?.ev) return

    vincularConexion(conn)

    void recuperarAviso(conn)
}

mem.timer = setInterval(
    revisarConexion,
    CONFIG.intervaloRevision
)

mem.timer.unref?.()

revisarConexion()

logger.info(
    'RESTART V3.0 preparado.'
)

export default handler
