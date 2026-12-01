/**
 * 📂 plugins/_validCommand.js
 *
 * VALID COMMAND ULTRA V2
 * Smart Troll Edition
 *
 * ✓ Sin cooldown
 * ✓ Exclusivamente en grupos
 * ✓ Sin dependencias adicionales
 * ✓ Detección dinámica de comandos
 * ✓ Sugerencias por similitud
 * ✓ Frases serias y graciosas
 * ✓ Compatible con PN y LID
 * ✓ Sin registros de consola
 */

import { randomInt } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxSugerencias: 3,
    maxLongitud: 40,
    maxGrupos: 1000,
    probabilidadTroll: 65,
    ocultarRestringidos: true,
    prefijos: /^[.#/!]/
}

// ============================================================
// FRASES GRACIOSAS
// ============================================================

const FRASES_TROLL = [

    {
        titulo: '😂 ERROR 404: CEREBRO NO ENCONTRADO',
        texto: 'Hasta el teclado se avergonzó de ese comando.'
    },
    {
        titulo: '🤡 COMANDO DE TEMU',
        texto: 'Ese comando todavía está viajando desde China.'
    },
    {
        titulo: '🧠 HOUSTON, TENEMOS UN PROBLEMA',
        texto: 'Revisá lo que escribiste, campeón.'
    },
    {
        titulo: '💀 FALLO MULTISISTÉMICO',
        texto: 'El comando murió antes de llegar al servidor.'
    },
    {
        titulo: '🐒 MOMENTO MONUMENTAL',
        texto: 'Un mono con teclado tenía más posibilidades.'
    },
    {
        titulo: '🗿 SILENCIO ABSOLUTO',
        texto: 'Hasta las piedras quedaron sorprendidas.'
    },
    {
        titulo: '🏆 PREMIO AL INVENTOR DEL AÑO',
        texto: 'Felicitaciones, acabás de inventar un comando.'
    },
    {
        titulo: '📉 INTELIGENCIA EN MANTENIMIENTO',
        texto: 'El teclado necesita vacaciones después de esto.'
    },
    {
        titulo: '🚑 EMERGENCIA ORTOGRÁFICA',
        texto: 'Necesitamos asistencia técnica para ese comando.'
    },
    {
        titulo: '👽 COMANDO EXTRATERRESTRE',
        texto: 'No hablamos ese idioma en este planeta.'
    },
    {
        titulo: '🎪 BIENVENIDO AL CIRCO',
        texto: 'El espectáculo comenzó con tu comando.'
    },
    {
        titulo: '🪦 DESCANSE EN PAZ',
        texto: 'Ese comando nunca tuvo oportunidad.'
    },
    {
        titulo: '📦 PEDIDO EXTRAVIADO',
        texto: 'Tu comando se perdió durante el envío.'
    },
    {
        titulo: '🥔 MODO PAPA ACTIVADO',
        texto: 'Procesando... No, definitivamente no existe.'
    },
    {
        titulo: '🧙 HECHIZO DESCONOCIDO',
        texto: 'Ni Harry Potter reconoce semejante comando.'
    },
    {
        titulo: '🚔 POLICÍA DE COMANDOS',
        texto: 'Queda detenido por inventar funciones.'
    },
    {
        titulo: '📡 SIN SEÑAL DE INTELIGENCIA',
        texto: 'Intentá escribir nuevamente, máquina.'
    },
    {
        titulo: '🍿 CINE ABSOLUTO',
        texto: 'La película se llama: El comando que nunca existió.'
    },
    {
        titulo: '🐢 PROCESAMIENTO LENTO',
        texto: 'Hasta una tortuga encontró el error.'
    },
    {
        titulo: '💸 COMANDO SIN FONDOS',
        texto: 'Tu solicitud fue rechazada por falta de existencia.'
    },
    {
        titulo: '🔨 TECLADO EN REPARACIÓN',
        texto: '¿Escribiste con los dedos o con los codos?'
    },
    {
        titulo: '🎓 UNIVERSIDAD DEL ERROR',
        texto: 'Aprobaste con honores la materia comandos inventados.'
    },
    {
        titulo: '🛸 ABDUCCIÓN CONFIRMADA',
        texto: 'Los extraterrestres se llevaron el comando correcto.'
    },
    {
        titulo: '🤖 BOT CONFUNDIDO',
        texto: 'Tengo miles de líneas de código y ninguna entiende eso.'
    },
    {
        titulo: '🧯 INCENDIO EN EL TECLADO',
        texto: 'Alguien traiga un extintor para semejante comando.'
    },
    {
        titulo: '🧃 TOMATE UN JUGUITO',
        texto: 'Descansá cinco segundos y volvé a escribir.'
    },
    {
        titulo: '🐣 COMANDO RECIÉN NACIDO',
        texto: 'Todavía no existe, pero apreciamos tu creatividad.'
    },
    {
        titulo: '📺 ERROR DE TRANSMISIÓN',
        texto: 'Interrumpimos la programación por falta de comando.'
    },
    {
        titulo: '⚰️ FUNERAL DIGITAL',
        texto: 'Un minuto de silencio por el comando incorrecto.'
    },
    {
        titulo: '🥇 CAMPEÓN MUNDIAL',
        texto: 'Medalla de oro en escribir cualquier cosa.'
    }
]

// ============================================================
// FRASES SERIAS
// ============================================================

const FRASES_SERIAS = [

    {
        titulo: '⚠️ COMANDO NO ENCONTRADO',
        texto: 'El comando ingresado no está disponible.'
    },
    {
        titulo: '🔎 COMANDO NO RECONOCIDO',
        texto: 'Verificá que el comando esté escrito correctamente.'
    },
    {
        titulo: '📖 ASISTENTE DE COMANDOS',
        texto: 'No encontramos una función con ese nombre.'
    },
    {
        titulo: '❌ SOLICITUD INCORRECTA',
        texto: 'El comando no coincide con las funciones disponibles.'
    },
    {
        titulo: '💡 SUGERENCIA DEL SISTEMA',
        texto: 'Es posible que hayas cometido un error de escritura.'
    },
    {
        titulo: '🛠️ COMANDO INVÁLIDO',
        texto: 'Revisá el nombre del comando e intentá nuevamente.'
    },
    {
        titulo: '📋 FUNCIÓN NO DISPONIBLE',
        texto: 'No se encontró el comando solicitado.'
    },
    {
        titulo: '🔍 BÚSQUEDA DE COMANDOS',
        texto: 'El sistema no reconoce la función ingresada.'
    },
    {
        titulo: 'ℹ️ INFORMACIÓN DEL SISTEMA',
        texto: 'Consultá los comandos disponibles en el menú.'
    },
    {
        titulo: '🤖 WHATSAPP-BOT',
        texto: 'El comando solicitado no está registrado.'
    },
    {
        titulo: '📌 COMANDO DESCONOCIDO',
        texto: 'Comprobá el nombre y el prefijo utilizado.'
    },
    {
        titulo: '⚙️ VALIDACIÓN DE COMANDOS',
        texto: 'No encontramos coincidencias exactas.'
    },
    {
        titulo: '📝 ERROR DE ESCRITURA',
        texto: 'Revisá si falta o sobra alguna letra.'
    },
    {
        titulo: '📚 AYUDA DE COMANDOS',
        texto: 'Utilizá una de las funciones disponibles.'
    },
    {
        titulo: '🔔 AVISO DEL SISTEMA',
        texto: 'El comando ingresado no pudo ser identificado.'
    }
]

// ============================================================
// MEMORIA DE FRASES
// ============================================================

const ultimasFrases = new Map()

function seleccionarFrase(chat) {

    const esTroll =
        randomInt(100) < CONFIG.probabilidadTroll

    const frases = esTroll
        ? FRASES_TROLL
        : FRASES_SERIAS

    const anterior = ultimasFrases.get(chat)

    const disponibles = frases.filter(
        frase => frase.titulo !== anterior
    )

    const lista = disponibles.length
        ? disponibles
        : frases

    const seleccion =
        lista[randomInt(lista.length)]

    ultimasFrases.delete(chat)

    ultimasFrases.set(
        chat,
        seleccion.titulo
    )

    if (
        ultimasFrases.size >
        CONFIG.maxGrupos
    ) {

        const primero =
            ultimasFrases.keys().next().value

        ultimasFrases.delete(primero)
    }

    return seleccion
}

// ============================================================
// NORMALIZACIÓN
// ============================================================

function normalizar(texto) {

    return String(texto || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

// ============================================================
// COMPROBAR EXPRESIONES REGULARES
// ============================================================

function probarRegex(regex, comando) {

    try {

        const flags = regex.flags
            .replace(/g/g, '')
            .replace(/y/g, '')

        const copia = new RegExp(
            regex.source,
            flags
        )

        return copia.test(comando)

    } catch {

        return false
    }
}

// ============================================================
// COMPROBAR COMANDO EXISTENTE
// ============================================================

function comandoValido(definicion, comando) {

    if (!definicion) return false

    if (definicion instanceof RegExp) {

        return probarRegex(
            definicion,
            comando
        )
    }

    if (typeof definicion === 'string') {

        return definicion.toLowerCase() ===
            comando.toLowerCase()
    }

    if (Array.isArray(definicion)) {

        return definicion.some(
            elemento => comandoValido(
                elemento,
                comando
            )
        )
    }

    return false
}

// ============================================================
// EXTRAER ALIAS DE REGEX SIMPLES
// ============================================================

function extraerComandos(definicion) {

    if (!definicion) return []

    if (typeof definicion === 'string') {

        return /^[\p{L}\p{N}_-]+$/u.test(
            definicion
        )
            ? [definicion.toLowerCase()]
            : []
    }

    if (Array.isArray(definicion)) {

        return definicion.flatMap(
            extraerComandos
        )
    }

    if (definicion instanceof RegExp) {

        let fuente = definicion.source

        fuente = fuente
            .replace(/^\^/, '')
            .replace(/\$$/, '')
            .replace(/\(\?:/g, '(')

        // Solo extrae alternativas literales.
        // No inventa comandos de regex complejas.

        if (
            !/^[\p{L}\p{N}_|()-]+$/u.test(
                fuente
            )
        ) {

            return []
        }

        const candidatos = fuente
            .replace(/[()]/g, '')
            .split('|')
            .map(texto => texto.toLowerCase())
            .filter(Boolean)

        return candidatos.filter(
            comando =>
                /^[\p{L}\p{N}_-]+$/u.test(comando) &&
                probarRegex(definicion, comando)
        )
    }

    return []
}

// ============================================================
// PERMISOS PARA SUGERENCIAS
// ============================================================

function puedeSugerir(plugin, permisos) {

    if (!CONFIG.ocultarRestringidos) {
        return true
    }

    if (
        plugin.rowner &&
        !permisos.isROwner
    ) {

        return false
    }

    if (
        plugin.owner &&
        !permisos.isOwner &&
        !permisos.isROwner
    ) {

        return false
    }

    if (
        plugin.admin &&
        !permisos.isAdmin &&
        !permisos.isOwner &&
        !permisos.isROwner
    ) {

        return false
    }

    if (
        plugin.botAdmin &&
        !permisos.isBotAdmin
    ) {

        return false
    }

    if (
        plugin.mods &&
        !permisos.isMods &&
        !permisos.isOwner &&
        !permisos.isROwner
    ) {

        return false
    }

    if (
        plugin.premium &&
        !permisos.isPrems &&
        !permisos.isOwner &&
        !permisos.isROwner
    ) {

        return false
    }

    if (plugin.private) return false

    return true
}

// ============================================================
// DISTANCIA DAMERAU-LEVENSHTEIN
// ============================================================

function distancia(a, b) {

    a = normalizar(a)
    b = normalizar(b)

    const matriz = Array.from(
        { length: a.length + 1 },
        () => Array(b.length + 1).fill(0)
    )

    for (let i = 0; i <= a.length; i++) {
        matriz[i][0] = i
    }

    for (let j = 0; j <= b.length; j++) {
        matriz[0][j] = j
    }

    for (let i = 1; i <= a.length; i++) {

        for (let j = 1; j <= b.length; j++) {

            const costo =
                a[i - 1] === b[j - 1]
                    ? 0
                    : 1

            matriz[i][j] = Math.min(

                matriz[i - 1][j] + 1,

                matriz[i][j - 1] + 1,

                matriz[i - 1][j - 1] + costo
            )

            // Detectar letras intercambiadas.
            // Ejemplo: mneu -> menu

            if (
                i > 1 &&
                j > 1 &&
                a[i - 1] === b[j - 2] &&
                a[i - 2] === b[j - 1]
            ) {

                matriz[i][j] = Math.min(
                    matriz[i][j],
                    matriz[i - 2][j - 2] + 1
                )
            }
        }
    }

    return matriz[a.length][b.length]
}

// ============================================================
// CALCULAR SIMILITUD
// ============================================================

function similitud(a, b) {

    const longitud = Math.max(
        normalizar(a).length,
        normalizar(b).length
    )

    if (!longitud) return 1

    return 1 - (
        distancia(a, b) / longitud
    )
}

// ============================================================
// BUSCAR SUGERENCIAS
// ============================================================

function buscarSugerencias(
    comando,
    comandos
) {

    return [...new Set(comandos)]

        .map(nombre => {

            return {
                nombre,
                distancia: distancia(
                    comando,
                    nombre
                ),
                similitud: similitud(
                    comando,
                    nombre
                )
            }
        })

        .filter(item => {

            if (comando.length <= 2) {

                return item.distancia <= 1 &&
                    item.similitud >= 0.5
            }

            if (comando.length <= 5) {

                return item.distancia <= 2 &&
                    item.similitud >= 0.5
            }

            return item.distancia <= 3 &&
                item.similitud >= 0.6
        })

        .sort((a, b) => {

            return (
                b.similitud - a.similitud ||
                a.distancia - b.distancia ||
                a.nombre.localeCompare(b.nombre)
            )
        })

        .slice(
            0,
            CONFIG.maxSugerencias
        )

        .map(item => item.nombre)
}

// ============================================================
// DETECCIÓN DE PREFIJO
// ============================================================

function detectarPrefijo(texto) {

    const regex = global.prefix instanceof RegExp
        ? global.prefix
        : CONFIG.prefijos

    try {

        const copia = new RegExp(
            regex.source,
            regex.flags.replace(/[gy]/g, '')
        )

        const resultado = copia.exec(texto)

        if (
            !resultado ||
            resultado.index !== 0 ||
            !resultado[0]
        ) {

            return null
        }

        return resultado[0]

    } catch {

        return null
    }
}

// ============================================================
// CONTROL DE PREFIJOS PERSONALIZADOS
// ============================================================

function coincidePrefijoPersonalizado(
    plugin,
    texto
) {

    const prefijos = Array.isArray(
        plugin.customPrefix
    )
        ? plugin.customPrefix
        : [plugin.customPrefix]

    return prefijos.some(prefijo => {

        if (prefijo instanceof RegExp) {

            return probarRegex(
                prefijo,
                texto
            )
        }

        if (
            typeof prefijo === 'string' &&
            prefijo.length
        ) {

            return texto.startsWith(prefijo)
        }

        return false
    })
}

// ============================================================
// EVITAR MENSAJES QUE NO SON COMANDOS
// ============================================================

function obtenerComando(texto, prefijo) {

    const contenido = texto
        .slice(prefijo.length)
        .trim()

    if (!contenido) return null

    const comando = contenido
        .split(/\s+/)[0]
        .toLowerCase()

    if (
        comando.length >
        CONFIG.maxLongitud
    ) {

        return null
    }

    // Ignora enlaces, emojis, signos y
    // mensajes que contienen solo números.

    if (
        !/^[\p{L}][\p{L}\p{N}_-]*$/u.test(
            comando
        )
    ) {

        return null
    }

    return comando
}

// ============================================================
// FORMATO DE RESPUESTA
// ============================================================

function crearRespuesta(
    comando,
    prefijo,
    sugerencias,
    frase
) {

    let mensaje =
        `╭━━━〔 *VALID COMMAND* 〕━━━╮\n` +
        `┃ ${frase.titulo}\n` +
        `╰━━━━━━━━━━━━━━━━━━╯\n\n` +
        `${frase.texto}\n\n` +
        `✘ *Comando:* ${prefijo}${comando}`

    if (sugerencias.length === 1) {

        mensaje +=
            `\n\n💡 *¿Quisiste decir?*\n` +
            `➜ ${prefijo}${sugerencias[0]}`

    } else if (sugerencias.length > 1) {

        mensaje +=
            '\n\n💡 *Comandos similares:*\n'

        mensaje += sugerencias
            .map(
                nombre =>
                    `➜ ${prefijo}${nombre}`
            )
            .join('\n')
    }

    mensaje +=
        `\n\n📖 Consultá *${prefijo}menu*` +
        '\n\n> WHATSAPP-BOT'

    return mensaje
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async () => {}

// ============================================================
// DETECCIÓN AUTOMÁTICA
// ============================================================

handler.before = async function (
    m,
    {
        conn,
        isAdmin,
        isBotAdmin,
        isOwner,
        isROwner,
        isMods,
        isPrems
    } = {}
) {

    try {

        if (!m || !conn) return false

        // Exclusivamente en grupos.

        if (!m.isGroup) return false

        if (
            typeof m.chat !== 'string' ||
            !m.chat.endsWith('@g.us')
        ) {

            return false
        }

        // Ignorar mensajes del propio bot.

        if (m.fromMe || m.isBaileys) {

            return false
        }

        if (m.key && m.key.fromMe) {

            return false
        }

        if (
            typeof m.text !== 'string' ||
            !m.text.trim()
        ) {

            return false
        }

        const texto = m.text.trim()

        // No responder a comandos sin prefijo.

        const prefijo = detectarPrefijo(texto)

        if (!prefijo) return false

        const comando = obtenerComando(
            texto,
            prefijo
        )

        if (!comando) return false

        // Respetar modo admin y grupos desactivados.

        const chats =
            global.db &&
            global.db.data &&
            global.db.data.chats
                ? global.db.data.chats
                : {}

        const chat = chats[m.chat] || {}

        if (chat.isBanned) return false

        if (
            (chat.onlyadmin ||
             chat.onlyAdmin ||
             chat.modoadmin) &&
            !isAdmin &&
            !isOwner &&
            !isROwner
        ) {

            return false
        }

        // No interferir con usuarios bloqueados.

        const usuarios =
            global.db &&
            global.db.data &&
            global.db.data.users
                ? global.db.data.users
                : {}

        const usuario =
            usuarios[m.sender] || {}

        if (
            usuario.banned &&
            !isOwner &&
            !isROwner
        ) {

            return false
        }

        // Leer todos los plugins dinámicamente.

        const plugins = Object.entries(
            global.plugins || {}
        )

        if (!plugins.length) return false

        const comandos = new Set()

        const permisos = {
            isAdmin,
            isBotAdmin,
            isOwner,
            isROwner,
            isMods,
            isPrems
        }

        for (
            const [archivo, plugin]
            of plugins
        ) {

            if (!plugin) continue

            if (
                archivo === '_validCommand.js'
            ) {

                continue
            }

            if (plugin.disabled) continue

            // Respetar comandos personalizados.

            if (plugin.customPrefix) {

                if (
                    coincidePrefijoPersonalizado(
                        plugin,
                        texto
                    )
                ) {

                    return false
                }

                continue
            }

            // Si existe, dejar que handler.js
            // gestione permisos y ejecución.

            if (
                comandoValido(
                    plugin.command,
                    comando
                )
            ) {

                return false
            }

            // No sugerir comandos restringidos.

            if (
                !puedeSugerir(
                    plugin,
                    permisos
                )
            ) {

                continue
            }

            const disponibles =
                extraerComandos(
                    plugin.command
                )

            for (
                const nombre
                of disponibles
            ) {

                comandos.add(nombre)
            }
        }

        if (!comandos.size) return false

        // Buscar alternativas.

        const sugerencias =
            buscarSugerencias(
                comando,
                [...comandos]
            )

        const frase =
            seleccionarFrase(m.chat)

        const mensaje =
            crearRespuesta(
                comando,
                prefijo,
                sugerencias,
                frase
            )

        // Una única respuesta.
        // Sin cooldown, sin reacciones,
        // sin mensajes privados.

        await conn.sendMessage(
            m.chat,
            {
                text: mensaje
            },
            {
                quoted: m
            }
        )

        return false

    } catch {

        return false
    }
}

// ============================================================
// EXPORTACIÓN
// ============================================================

export default handler
