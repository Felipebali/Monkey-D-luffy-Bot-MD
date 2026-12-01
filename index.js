/**
 * WHATSAPP-BOT
 * INDEX V3 — STABLE CONNECTION EDITION
 * Node.js 22 / 24
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '1'

import './settings.js'

import fs from 'fs'
import path from 'path'
import cfonts from 'cfonts'
import chalk from 'chalk'
import pino from 'pino'
import yargs from 'yargs'
import lodash from 'lodash'
import readline from 'readline'
import NodeCache from 'node-cache'
import qrcode from 'qrcode-terminal'

import { createRequire } from 'module'
import { fileURLToPath, pathToFileURL } from 'url'
import { platform } from 'process'
import { spawn } from 'child_process'
import { join } from 'path'
import { Low, JSONFile } from 'lowdb'

import {
    makeWASocket,
    protoType,
    serialize
} from './lib/simple.js'

import { checkCodesEndpoint } from './lib/apiChecker.js'
import store from './lib/store.js'

import pkg from 'google-libphonenumber'

const { PhoneNumberUtil } = pkg
const phoneUtil = PhoneNumberUtil.getInstance()

const {
    DisconnectReason,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    jidNormalizedUser
} = await import('@whiskeysockets/baileys')

const { chain } = lodash

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    reconexionInicial: 5000,
    reconexionMaxima: 60000,
    maxReconexiones: 8,
    intervaloDatabase: 30000,
    intervaloCodigos: 60000,
    debug: false
}

// ============================================================
// PRESENTACIÓN
// ============================================================

cfonts.say('WHATSAPP-BOT', {
    font: 'chrome',
    align: 'center',
    gradient: [
        '#d4af37',
        '#ffffff',
        '#00ff7f'
    ],
    transition: true,
    env: 'node'
})

console.log(
    chalk.cyanBright(
        `Node.js: ${process.version}`
    )
)

console.log(
    chalk.greenBright(
        '✦ Iniciando WHATSAPP-BOT...'
    )
)

// ============================================================
// PROTOTIPOS
// ============================================================

protoType()
serialize()

// ============================================================
// VARIABLES GLOBALES
// ============================================================

global.__filename = function filename(
    pathURL = import.meta.url,
    rmPrefix = platform !== 'win32'
) {
    return rmPrefix
        ? /file:\/\/\//.test(pathURL)
            ? fileURLToPath(pathURL)
            : pathURL
        : pathToFileURL(pathURL).toString()
}

global.__dirname = function dirname(pathURL) {
    return path.dirname(
        global.__filename(pathURL, true)
    )
}

global.__require = function require(
    dir = import.meta.url
) {
    return createRequire(dir)
}

const __dirname = global.__dirname(import.meta.url)

global.API = (
    name,
    ruta = '/',
    query = {},
    apikeyqueryname
) => {

    const APIs = global.APIs || {}
    const APIKeys = global.APIKeys || {}

    const base = name in APIs
        ? APIs[name]
        : name

    const parametros = {
        ...query
    }

    if (apikeyqueryname) {
        parametros[apikeyqueryname] =
            APIKeys[base]
    }

    const search = new URLSearchParams(
        Object.entries(parametros)
    ).toString()

    return base + ruta + (
        search ? '?' + search : ''
    )
}

global.timestamp = {
    start: new Date()
}

global.opts = yargs(
    process.argv.slice(2)
)
    .exitProcess(false)
    .parse()

global.prefix = new RegExp('^[#/!.]')

global.stopped = 'connecting'

global.plugins = {}

global.support = {}

// ============================================================
// BASE DE DATOS
// ============================================================

const databasePath = join(
    __dirname,
    'src/database/database.json'
)

fs.mkdirSync(
    path.dirname(databasePath),
    {
        recursive: true
    }
)

global.db = new Low(
    new JSONFile(databasePath)
)

global.DATABASE = global.db

let databaseLoading = null
let databaseWriting = false

global.loadDatabase = async function () {

    if (global.db.data !== null) {
        return global.db.data
    }

    if (databaseLoading) {
        return databaseLoading
    }

    databaseLoading = (async () => {

        await global.db.read()

        global.db.data = {
            users: {},
            chats: {},
            stats: {},
            msgs: {},
            sticker: {},
            settings: {},
            ...(global.db.data || {})
        }

        global.db.chain = chain(
            global.db.data
        )

        return global.db.data

    })()

    try {
        return await databaseLoading
    } finally {
        databaseLoading = null
    }
}

await global.loadDatabase()

async function guardarDatabase() {

    if (databaseWriting) return
    if (!global.db || !global.db.data) return

    databaseWriting = true

    try {
        await global.db.write()
    } catch (error) {
        console.error(
            '[DATABASE]',
            error.message
        )
    } finally {
        databaseWriting = false
    }
}

if (!global.opts.test) {
    setInterval(
        guardarDatabase,
        CONFIG.intervaloDatabase
    )
}

// ============================================================
// SESIÓN
// ============================================================

const sessionFolder =
    global.LuffySessions ||
    'LuffySessions'

fs.mkdirSync(
    sessionFolder,
    {
        recursive: true
    }
)

const {
    state,
    saveCreds
} = await useMultiFileAuthState(
    sessionFolder
)

const msgRetryCounterCache =
    new NodeCache()

// ============================================================
// VERSIÓN DE WHATSAPP
// ============================================================

let version

try {

    const resultado =
        await fetchLatestBaileysVersion()

    version = resultado.version

    console.log(
        chalk.green(
            '[BAILEYS] Versión WhatsApp:',
            version.join('.')
        )
    )

} catch (error) {

    console.log(
        chalk.yellow(
            '[BAILEYS] Se utilizará la versión predeterminada.'
        )
    )
}

// ============================================================
// MÉTODO DE VINCULACIÓN
// ============================================================

const methodCodeQR =
    process.argv.includes('qr')

const methodCode =
    process.argv.includes('code') ||
    Boolean(global.botNumber)

let phoneNumber = String(
    global.botNumber || ''
)

let opcion = null
let addNumber = null

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
})

const question = texto =>
    new Promise(resolve => {
        rl.question(texto, resolve)
    })

function isValidPhoneNumber(number) {

    try {

        const numero =
            '+' + String(number)
                .replace(/\D/g, '')

        const parsed =
            phoneUtil.parseAndKeepRawInput(
                numero
            )

        return phoneUtil.isValidNumber(
            parsed
        )

    } catch {
        return false
    }
}

// ============================================================
// PREPARAR VINCULACIÓN ANTES DE ABRIR SOCKET
// ============================================================

if (!state.creds.registered) {

    if (methodCodeQR) {

        opcion = '1'

    } else if (methodCode) {

        opcion = '2'

    } else {

        do {

            opcion = await question(
                chalk.cyanBright(
                    '\n╭━━━〔 VINCULACIÓN 〕━━━╮\n' +
                    '│ 1. Código QR\n' +
                    '│ 2. Código de 8 dígitos\n' +
                    '╰━━━━━━━━━━━━━━━━━━━━╯\n' +
                    'Seleccioná una opción: '
                )
            )

            opcion = opcion.trim()

        } while (
            opcion !== '1' &&
            opcion !== '2'
        )
    }

    if (opcion === '2') {

        while (
            !isValidPhoneNumber(phoneNumber)
        ) {

            phoneNumber = await question(
                chalk.greenBright(
                    '\nIngresá tu número de WhatsApp\n' +
                    'Incluyendo código de país.\n' +
                    'Ejemplo: 598XXXXXXXX\n\n' +
                    'Número: '
                )
            )
        }

        addNumber = phoneNumber.replace(
            /\D/g,
            ''
        )

        console.log(
            chalk.cyan(
                '[VINCULACIÓN] Número preparado.'
            )
        )
    }

} else {

    console.log(
        chalk.green(
            '[SESIÓN] Sesión existente encontrada.'
        )
    )
}

rl.close()

// ============================================================
// LOGGER
// ============================================================

const logger = pino({
    level: CONFIG.debug
        ? 'debug'
        : 'silent'
})

// ============================================================
// OPCIONES DE CONEXIÓN
// ============================================================

const connectionOptions = {

    logger,

    printQRInTerminal: false,

    browser: opcion === '1'
        ? [
            global.nameqr || 'WHATSAPP-BOT',
            'Chrome',
            '22.0.0'
        ]
        : [
            'Ubuntu',
            'Chrome',
            '22.0.0'
        ],

    auth: {
        creds: state.creds,

        keys: makeCacheableSignalKeyStore(
            state.keys,
            logger
        )
    },

    markOnlineOnConnect: true,

    generateHighQualityLinkPreview: true,

    connectTimeoutMs: 60000,

    defaultQueryTimeoutMs: 60000,

    keepAliveIntervalMs: 30000,

    retryRequestDelayMs: 1000,

    msgRetryCounterCache,

    getMessage: async clave => {

        try {

            const jid = jidNormalizedUser(
                clave.remoteJid
            )

            const msg = await store.loadMessage(
                jid,
                clave.id
            )

            return msg && msg.message
                ? msg.message
                : undefined

        } catch {
            return undefined
        }
    }
}

if (version) {
    connectionOptions.version = version
}

// ============================================================
// ESTADO DE CONEXIÓN
// ============================================================

let reconnectionTimer = null
let reconnectionAttempts = 0

let reconnecting = false
let shuttingDown = false

let pairingRequested = false
let pairingInProgress = false

let endpointRunning = false

let socketGeneration = 0

let handler = null

global.codesCheckInterval = null

// ============================================================
// CONTROL DE ERRORES
// ============================================================

function obtenerCodigoError(error) {

    if (!error) return 0

    if (
        error.output &&
        error.output.statusCode
    ) {
        return Number(
            error.output.statusCode
        )
    }

    if (error.statusCode) {
        return Number(
            error.statusCode
        )
    }

    return 0
}

// ============================================================
// SOLICITAR CÓDIGO DE VINCULACIÓN
// ============================================================

async function solicitarCodigo(socket) {

    if (socket !== global.conn) return

    if (shuttingDown) return

    if (state.creds.registered) return

    if (opcion !== '2') return

    if (!addNumber) return

    if (pairingRequested) return

    if (pairingInProgress) return

    pairingInProgress = true

    try {

        console.log(
            chalk.cyan(
                '[VINCULACIÓN] Solicitando código...'
            )
        )

        const code =
            await socket.requestPairingCode(
                addNumber
            )

        if (socket !== global.conn) return

        if (!code) {
            throw new Error(
                'WhatsApp no devolvió un código.'
            )
        }

        pairingRequested = true

        const codeBot =
            String(code)
                .match(/.{1,4}/g)
                .join('-')

        console.log(
            chalk.magentaBright(
                '\n╭━━━〔 WHATSAPP-BOT 〕━━━╮'
            )
        )

        console.log(
            chalk.whiteBright(
                '│ CÓDIGO DE VINCULACIÓN'
            )
        )

        console.log(
            chalk.greenBright(
                `│ ${codeBot}`
            )
        )

        console.log(
            chalk.magentaBright(
                '╰━━━━━━━━━━━━━━━━━━━━━╯\n'
            )
        )

        console.log(
            chalk.yellow(
                'Ingresá el código en dispositivos vinculados.'
            )
        )

    } catch (error) {

        if (socket !== global.conn) return

        const status =
            obtenerCodigoError(error)

        console.error(
            chalk.redBright(
                `[VINCULACIÓN] Error ${status || ''}:`
            ),
            error.message
        )

        pairingRequested = false

        if (
            status === 428 ||
            status === 408 ||
            status === 503
        ) {

            programarReconexion(
                socket,
                status
            )

        } else if (status === 429) {

            console.log(
                chalk.yellow(
                    '[VINCULACIÓN] Demasiadas solicitudes. Esperá antes de volver a intentar.'
                )
            )

            pairingRequested = true

        } else {

            pairingRequested = true

            console.log(
                chalk.yellow(
                    '[VINCULACIÓN] Revisá el número y la versión de Baileys.'
                )
            )
        }

    } finally {

        if (socket === global.conn) {
            pairingInProgress = false
        }
    }
}

// ============================================================
// ENDPOINT DE CÓDIGOS
// ============================================================

function detenerEndpoint() {

    if (global.codesCheckInterval) {

        clearInterval(
            global.codesCheckInterval
        )

        global.codesCheckInterval = null
    }
}

async function ejecutarEndpoint(socket) {

    if (socket !== global.conn) return

    if (global.stopped !== 'open') return

    if (endpointRunning) return

    endpointRunning = true

    try {

        await checkCodesEndpoint(
            socket,
            global.db.data
        )

    } catch (error) {

        console.error(
            '[ENDPOINT]',
            error.message
        )

    } finally {

        endpointRunning = false
    }
}

function iniciarEndpoint(socket) {

    detenerEndpoint()

    ejecutarEndpoint(socket)

    global.codesCheckInterval = setInterval(
        () => ejecutarEndpoint(socket),
        CONFIG.intervaloCodigos
    )
}

// ============================================================
// RECONEXIÓN CONTROLADA
// ============================================================

function programarReconexion(
    socket,
    reason
) {

    if (shuttingDown) return

    if (socket !== global.conn) return

    if (reconnectionTimer) return

    if (reconnecting) return

    detenerEndpoint()

    if (
        reconnectionAttempts >=
        CONFIG.maxReconexiones
    ) {

        console.error(
            chalk.redBright(
                '[CONEXIÓN] Límite de reconexiones alcanzado.'
            )
        )

        console.log(
            chalk.yellow(
                'Revisá la conexión y reiniciá manualmente.'
            )
        )

        return
    }

    reconnectionAttempts++

    const espera = Math.min(
        CONFIG.reconexionInicial *
        Math.pow(
            2,
            reconnectionAttempts - 1
        ),
        CONFIG.reconexionMaxima
    )

    console.log(
        chalk.yellow(
            `[CONEXIÓN] Error ${reason || 'desconocido'}.`
        )
    )

    console.log(
        chalk.cyan(
            `[CONEXIÓN] Reconexión ${reconnectionAttempts}/${CONFIG.maxReconexiones} en ${espera / 1000}s.`
        )
    )

    reconnectionTimer = setTimeout(
        async () => {

            reconnectionTimer = null

            if (shuttingDown) return

            if (socket !== global.conn) return

            try {

                await global.reloadHandler(
                    true
                )

            } catch (error) {

                console.error(
                    '[RECONEXIÓN]',
                    error.message
                )

                programarReconexion(
                    global.conn,
                    reason
                )
            }
        },
        espera
    )
}

// ============================================================
// EVENTOS DE CONEXIÓN
// ============================================================

async function connectionUpdate(
    update,
    socket
) {

    if (socket !== global.conn) return

    if (shuttingDown) return

    const {
        connection,
        lastDisconnect,
        isNewLogin,
        qr
    } = update

    if (connection) {
        global.stopped = connection
    }

    if (isNewLogin) {
        socket.isInit = true
    }

    // Esperar QR antes de solicitar pairing code.

    if (
        qr &&
        connection !== 'close' &&
        !state.creds.registered
    ) {

        if (opcion === '1') {

            console.log(
                chalk.yellowBright(
                    '\nEscaneá el código QR desde WhatsApp.\n'
                )
            )

            qrcode.generate(
                qr,
                {
                    small: true
                }
            )

        } else if (opcion === '2') {

            await solicitarCodigo(socket)
        }
    }

    // Conectando.

    if (connection === 'connecting') {

        console.log(
            chalk.cyan(
                '[CONEXIÓN] Conectando a WhatsApp...'
            )
        )
    }

    // Conexión establecida.

    if (connection === 'open') {

        if (reconnectionTimer) {

            clearTimeout(
                reconnectionTimer
            )

            reconnectionTimer = null
        }

        reconnectionAttempts = 0

        pairingRequested = false
        pairingInProgress = false

        global.timestamp.connect =
            new Date()

        socket.well = true

        console.log(
            chalk.greenBright(
                '\n╭━━━〔 WHATSAPP-BOT 〕━━━╮\n' +
                '│ ESTADO: CONECTADO\n' +
                '│ CONEXIÓN ESTABLECIDA\n' +
                '╰━━━━━━━━━━━━━━━━━━━━━╯\n'
            )
        )

        iniciarEndpoint(socket)

        return
    }

    // Conexión cerrada.

    if (connection !== 'close') return

    socket.well = false

    detenerEndpoint()

    const error = lastDisconnect
        ? lastDisconnect.error
        : null

    const reason =
        obtenerCodigoError(error)

    console.log(
        chalk.redBright(
            `[CONEXIÓN] Cerrada. Código: ${reason || 'desconocido'}`
        )
    )

    if (error && error.message) {

        console.log(
            chalk.yellow(
                `[CONEXIÓN] ${error.message}`
            )
        )
    }

    // Sesión cerrada desde WhatsApp.

    if (
        reason === 401 ||
        reason === DisconnectReason.loggedOut
    ) {

        console.log(
            chalk.redBright(
                '[SESIÓN] WhatsApp cerró la sesión.'
            )
        )

        console.log(
            chalk.yellow(
                'No se eliminarán archivos automáticamente.'
            )
        )

        return
    }

    // Otra conexión reemplazó esta sesión.

    if (
        reason === 440 ||
        reason === DisconnectReason.connectionReplaced
    ) {

        console.log(
            chalk.redBright(
                '[SESIÓN] Conexión reemplazada por otra instancia.'
            )
        )

        return
    }

    // Sesión inválida.

    if (
        reason === 500 ||
        reason === DisconnectReason.badSession
    ) {

        console.log(
            chalk.redBright(
                '[SESIÓN] Sesión inválida.'
            )
        )

        console.log(
            chalk.yellow(
                'Realizá una copia de seguridad antes de modificarla.'
            )
        )

        return
    }

    // Restricciones o incompatibilidad.

    if (
        reason === 403 ||
        reason === 411 ||
        reason === 429
    ) {

        console.log(
            chalk.redBright(
                '[CONEXIÓN] Reconexión detenida para evitar solicitudes repetidas.'
            )
        )

        return
    }

    // Reinicio solicitado por WhatsApp.

    if (
        reason === 515 ||
        reason === DisconnectReason.restartRequired
    ) {

        console.log(
            chalk.cyanBright(
                '[CONEXIÓN] Reinicio solicitado por WhatsApp.'
            )
        )

        programarReconexion(
            socket,
            reason
        )

        return
    }

    // 428, 408, 503 y otras desconexiones.

    programarReconexion(
        socket,
        reason
    )
}

// ============================================================
// HANDLER
// ============================================================

handler = await import('./handler.js')

function quitarListeners(socket) {

    if (!socket || !socket.ev) return

    if (socket.handler) {

        socket.ev.off(
            'messages.upsert',
            socket.handler
        )
    }

    if (socket.connectionUpdate) {

        socket.ev.off(
            'connection.update',
            socket.connectionUpdate
        )
    }

    if (socket.credsUpdate) {

        socket.ev.off(
            'creds.update',
            socket.credsUpdate
        )
    }
}

function registrarListeners(socket) {

    quitarListeners(socket)

    socket.handler = async function (
        update
    ) {

        if (socket !== global.conn) return

        try {

            await handler.handler.call(
                socket,
                update
            )

        } catch (error) {

            console.error(
                '[HANDLER]',
                error.message
            )
        }
    }

    socket.connectionUpdate =
        async update => {

            try {

                await connectionUpdate(
                    update,
                    socket
                )

            } catch (error) {

                console.error(
                    '[CONNECTION-UPDATE]',
                    error.message
                )
            }
        }

    socket.credsUpdate =
        async () => {

            try {
                await saveCreds()
            } catch (error) {

                console.error(
                    '[CREDENTIALS]',
                    error.message
                )
            }
        }

    socket.ev.on(
        'messages.upsert',
        socket.handler
    )

    socket.ev.on(
        'connection.update',
        socket.connectionUpdate
    )

    socket.ev.on(
        'creds.update',
        socket.credsUpdate
    )
}

// ============================================================
// CREAR SOCKET
// ============================================================

function crearSocket(oldChats = {}) {

    socketGeneration++

    pairingRequested = false
    pairingInProgress = false

    global.stopped = 'connecting'

    const socket = makeWASocket(
        connectionOptions,
        {
            chats: oldChats
        }
    )

    global.conn = socket

    socket.isInit = false
    socket.well = false

    socket.generation = socketGeneration

    registrarListeners(socket)

    return socket
}

// ============================================================
// RECARGAR HANDLER
// ============================================================

global.reloadHandler = async function (
    restartConn = false
) {

    if (shuttingDown) return false

    if (reconnecting) return false

    if (restartConn) {
        reconnecting = true
    }

    try {

        try {

            const actualizado =
                await import(
                    `./handler.js?update=${Date.now()}`
                )

            if (
                typeof actualizado.handler ===
                'function'
            ) {
                handler = actualizado
            }

        } catch (error) {

            console.error(
                '[RELOAD-HANDLER]',
                error.message
            )
        }

        if (restartConn) {

            detenerEndpoint()

            if (reconnectionTimer) {

                clearTimeout(
                    reconnectionTimer
                )

                reconnectionTimer = null
            }

            const oldSocket =
                global.conn

            const oldChats =
                oldSocket && oldSocket.chats
                    ? oldSocket.chats
                    : {}

            if (oldSocket) {

                quitarListeners(
                    oldSocket
                )

                try {

                    if (
                        typeof oldSocket.end ===
                        'function'
                    ) {

                        oldSocket.end(
                            undefined
                        )

                    } else if (oldSocket.ws) {

                        oldSocket.ws.close()
                    }

                } catch {}
            }

            crearSocket(oldChats)

        } else if (global.conn) {

            registrarListeners(
                global.conn
            )
        }

        return true

    } finally {

        if (restartConn) {
            reconnecting = false
        }
    }
}

// ============================================================
// BOTONES
// ============================================================

global.dispatchCommandFromButton =
    async function (fakeMessage) {

        try {

            if (!global.conn) return

            await handler.handler.call(
                global.conn,
                {
                    messages: [
                        fakeMessage
                    ]
                }
            )

        } catch (error) {

            console.error(
                '[BUTTON]',
                error.message
            )
        }
    }

// ============================================================
// CARPETA DE PLUGINS
// ============================================================

const pluginFolder = join(
    __dirname,
    'plugins'
)

fs.mkdirSync(
    pluginFolder,
    {
        recursive: true
    }
)

const pluginFilter = filename =>
    typeof filename === 'string' &&
    filename.endsWith('.js')

function ordenarPlugins() {

    global.plugins = Object.fromEntries(
        Object.entries(
            global.plugins
        ).sort(
            ([a], [b]) =>
                a.localeCompare(b)
        )
    )
}

// ============================================================
// CARGAR PLUGINS
// ============================================================

async function filesInit() {

    const archivos = fs.readdirSync(
        pluginFolder
    ).filter(pluginFilter)

    let cargados = 0
    let errores = 0

    for (const filename of archivos) {

        try {

            const file = pathToFileURL(
                join(
                    pluginFolder,
                    filename
                )
            ).href

            const modulo = await import(
                file
            )

            global.plugins[filename] =
                modulo.default || modulo

            cargados++

        } catch (error) {

            errores++

            console.error(
                `[PLUGIN] ${filename}:`,
                error.message
            )

            delete global.plugins[
                filename
            ]
        }
    }

    ordenarPlugins()

    console.log(
        chalk.greenBright(
            `[PLUGINS] Cargados: ${cargados}`
        )
    )

    if (errores) {

        console.log(
            chalk.yellowBright(
                `[PLUGINS] Errores: ${errores}`
            )
        )
    }
}

// ============================================================
// RECARGA AUTOMÁTICA DE PLUGINS
// ============================================================

const reloadTimers = new Map()

global.reload = async function (
    _event,
    filename
) {

    if (!pluginFilter(filename)) return

    const file = join(
        pluginFolder,
        filename
    )

    if (!fs.existsSync(file)) {

        delete global.plugins[
            filename
        ]

        return
    }

    try {

        const url = pathToFileURL(
            file
        ).href

        const modulo = await import(
            `${url}?update=${Date.now()}`
        )

        global.plugins[filename] =
            modulo.default || modulo

        ordenarPlugins()

        if (CONFIG.debug) {

            console.log(
                `[PLUGIN] Actualizado: ${filename}`
            )
        }

    } catch (error) {

        console.error(
            `[PLUGIN] ${filename}:`,
            error.message
        )
    }
}

await filesInit()

const pluginWatcher = fs.watch(
    pluginFolder,
    (event, filename) => {

        if (!pluginFilter(filename)) {
            return
        }

        if (reloadTimers.has(filename)) {

            clearTimeout(
                reloadTimers.get(filename)
            )
        }

        const timer = setTimeout(
            () => {

                reloadTimers.delete(
                    filename
                )

                global.reload(
                    event,
                    filename
                )

            },
            500
        )

        reloadTimers.set(
            filename,
            timer
        )
    }
)

// ============================================================
// SUBBOTS
// ============================================================

global.rutaJadiBot = join(
    __dirname,
    'LuffyJadiBots'
)

if (global.LuffyJadibts) {

    fs.mkdirSync(
        global.rutaJadiBot,
        {
            recursive: true
        }
    )
}

// ============================================================
// COMPROBAR HERRAMIENTAS
// ============================================================

function comprobarPrograma(
    programa,
    args = ['-version']
) {

    return new Promise(resolve => {

        try {

            const proceso = spawn(
                programa,
                args,
                {
                    stdio: 'ignore'
                }
            )

            proceso.once(
                'error',
                () => resolve(false)
            )

            proceso.once(
                'close',
                code => resolve(
                    code === 0
                )
            )

        } catch {
            resolve(false)
        }
    })
}

async function quickTest() {

    const [
        ffmpeg,
        ffprobe,
        convert,
        magick,
        gm,
        find
    ] = await Promise.all([

        comprobarPrograma('ffmpeg'),

        comprobarPrograma('ffprobe'),

        comprobarPrograma('convert'),

        comprobarPrograma('magick'),

        comprobarPrograma(
            'gm',
            ['version']
        ),

        comprobarPrograma(
            'find',
            ['--version']
        )
    ])

    const ffmpegWebp = ffmpeg
        ? await comprobarPrograma(
            'ffmpeg',
            [
                '-hide_banner',
                '-loglevel',
                'error',
                '-f',
                'lavfi',
                '-i',
                'color=s=16x16',
                '-frames:v',
                '1',
                '-f',
                'webp',
                '-'
            ]
        )
        : false

    global.support = Object.freeze({
        ffmpeg,
        ffprobe,
        ffmpegWebp,
        convert,
        magick,
        gm,
        find
    })
}

quickTest().catch(error => {

    console.error(
        '[QUICK-TEST]',
        error.message
    )
})

// ============================================================
// LIMPIEZA SEGURA DE TEMPORALES
// ============================================================

const tmpFolder = join(
    __dirname,
    'tmp'
)

fs.mkdirSync(
    tmpFolder,
    {
        recursive: true
    }
)

async function clearTmp() {

    try {

        const archivos =
            await fs.promises.readdir(
                tmpFolder
            )

        const ahora = Date.now()

        for (const archivo of archivos) {

            const ruta = join(
                tmpFolder,
                archivo
            )

            try {

                const stat =
                    await fs.promises.lstat(
                        ruta
                    )

                if (!stat.isFile()) continue

                // Solo archivos de más de una hora.

                if (
                    ahora - stat.mtimeMs <
                    3600000
                ) {
                    continue
                }

                await fs.promises.unlink(
                    ruta
                )

            } catch {}
        }

    } catch (error) {

        if (CONFIG.debug) {

            console.error(
                '[TMP]',
                error.message
            )
        }
    }
}

const tmpInterval = setInterval(
    clearTmp,
    600000
)

// ============================================================
// CIERRE SEGURO
// ============================================================

async function shutdown() {

    if (shuttingDown) return

    shuttingDown = true

    detenerEndpoint()

    clearInterval(tmpInterval)

    if (reconnectionTimer) {

        clearTimeout(
            reconnectionTimer
        )
    }

    try {
        pluginWatcher.close()
    } catch {}

    for (const timer of reloadTimers.values()) {

        clearTimeout(timer)
    }

    try {

        await guardarDatabase()

    } catch {}

    try {

        if (global.conn) {

            quitarListeners(
                global.conn
            )

            if (
                typeof global.conn.end ===
                'function'
            ) {

                global.conn.end(
                    undefined
                )

            } else if (global.conn.ws) {

                global.conn.ws.close()
            }
        }

    } catch {}

    process.exit(0)
}

process.once(
    'SIGINT',
    shutdown
)

process.once(
    'SIGTERM',
    shutdown
)

// ============================================================
// CONTROL DE PROMESAS RECHAZADAS
// ============================================================

process.on(
    'unhandledRejection',
    error => {

        console.error(
            '[UNHANDLED-REJECTION]',
            error && error.message
                ? error.message
                : error
        )
    }
)

// ============================================================
// ARRANQUE PRINCIPAL
// ============================================================

console.log(
    chalk.cyanBright(
        '[SISTEMA] Iniciando conexión principal...'
    )
)

crearSocket()
