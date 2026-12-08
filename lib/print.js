// 📂 lib/print.js
// 🤖 WHATSAPP-BOT — PRINT ULTRA
// ✅ Visualización única
// ✅ Compatible con PN/LID
// ✅ Protección contra eventos vacíos
// ✅ Horario de Uruguay
// ✅ Diseño original de consola

import PhoneNumber from 'awesome-phonenumber'
import chalk from 'chalk'
import { watchFile } from 'fs'

const urlRegex = (
    await import('url-regex-safe')
).default({ strict: false })

// ============================================================
// 📱 FORMATO DE NÚMEROS Y LID
// ============================================================

function telefono(jid) {
    const j = String(jid || '')
        .replace(/:\d+(?=@)/g, '')

    if (!j) return 'Desconocido'

    if (j.endsWith('@lid')) {
        return j.split('@')[0] + ' (LID)'
    }

    if (!/^\d+@(s\.whatsapp\.net|c\.us)$/.test(j)) {
        return j
    }

    const numero = '+' + j.split('@')[0]

    try {
        return PhoneNumber(numero)
            .getNumber('international') || numero
    } catch {
        return numero
    }
}

async function nombre(conn, jid) {
    if (!jid) return ''

    try {
        return String(
            await conn.getName(jid) || ''
        )
    } catch {
        return ''
    }
}

// ============================================================
// 👁️ DETECTAR MENSAJES DE VISUALIZACIÓN ÚNICA
// ============================================================

function detectarUnica(m) {

    const envoltorios = [
        'viewOnceMessage',
        'viewOnceMessageV2',
        'viewOnceMessageV2Extension',
        'ephemeralMessage',
        'documentWithCaptionMessage',
        'deviceSentMessage'
    ]

    const medios = {
        imageMessage: 'Imagen',
        videoMessage: 'Video',
        audioMessage: 'Audio'
    }

    const vistos = new Set()

    let unica =
        /viewOnce/i.test(String(m.mtype || '')) ||
        m.viewOnce === true

    let medio = ''
    let contenido = false

    function revisar(
        nodo,
        profundidad = 0,
        heredada = false
    ) {

        if (
            !nodo ||
            typeof nodo !== 'object' ||
            profundidad > 8 ||
            vistos.has(nodo)
        ) return

        vistos.add(nodo)

        const marcada =
            heredada ||
            nodo.viewOnce === true

        if (marcada) {
            unica = true
        }

        // Detectar imágenes, videos y audios.

        for (const [clave, etiqueta] of Object.entries(medios)) {

            const valor = nodo[clave]

            if (
                !valor ||
                typeof valor !== 'object'
            ) continue

            contenido = true

            if (
                marcada ||
                valor.viewOnce === true
            ) {

                unica = true
                medio = etiqueta

            } else if (!medio) {

                medio = etiqueta
            }
        }

        // Detectar los distintos envoltorios de WhatsApp.

        for (const clave of envoltorios) {

            const valor = nodo[clave]

            if (
                !valor ||
                typeof valor !== 'object'
            ) continue

            const esUnica =
                marcada ||
                /^viewOnce/i.test(clave)

            if (esUnica) {
                unica = true
            }

            revisar(
                valor,
                profundidad + 1,
                esUnica
            )
        }

        revisar(
            nodo.message,
            profundidad + 1,
            marcada
        )
    }

    revisar(m.message)

    revisar(m.msg, 0, unica)

    // Compatibilidad con mensajes ya serializados.

    if (!medio) {

        const tipo = String(m.mtype || '')

        medio =
            /image/i.test(tipo) ? 'Imagen' :
            /video/i.test(tipo) ? 'Video' :
            /audio/i.test(tipo) ? 'Audio' :
            ''
    }

    return {
        unica,
        medio,
        contenido
    }
}

// ============================================================
// 📨 CLASIFICAR MENSAJE
// ============================================================

function clasificar(m, recepcionOriginal) {

    const tipo = String(m.mtype || '')

    const msg = m.msg || {}

    const info = detectarUnica(m)

    // Compatible con handler original y actualizado.

    if (
        /visualización única/i.test(
            recepcionOriginal || ''
        )
    ) {

        return {
            etiqueta: recepcionOriginal,
            unica: true
        }
    }

    // Visualización única.

    if (info.unica) {

        return {
            etiqueta:
                (info.medio || 'Mensaje') +
                ' de visualización única',

            unica: true
        }
    }

    const desconocido =
        !tipo ||
        /^(unknown|desconocido|undefined|null)$/i.test(tipo)

    // Eventos de grupo.

    if (
        Number(m.messageStubType) > 0 &&
        desconocido
    ) {

        return {
            etiqueta:
                'Evento de grupo (' +
                m.messageStubType +
                ')',

            unica: false
        }
    }

    // Evento original sin contenido.

    if (
        /^sin contenido/i.test(
            recepcionOriginal || ''
        )
    ) {

        return {
            etiqueta: 'Sin contenido en el evento original',
            unica: false,
            vacio: true
        }
    }

    // Recuperar el tipo de mensaje disponible.

    if (desconocido && info.medio) {

        return {
            etiqueta: info.medio,
            unica: false
        }
    }

    // Evitar que la consola muestre un evento vacío
    // como si fuera un mensaje normal.

    if (
        desconocido &&
        !m.text &&
        !Object.keys(msg).length &&
        !Object.keys(m.message || {}).length
    ) {

        return {
            etiqueta: 'Evento sin contenido disponible',
            unica: false,
            vacio: true
        }
    }

    // Mensajes normales.

    return {

        etiqueta: desconocido

            ? 'Desconocido'

            : tipo
                .replace(/message$/i, '')
                .replace(
                    'audio',
                    msg.ptt ? 'PTT' : 'audio'
                )
                .replace(
                    /^./,
                    v => v.toUpperCase()
                ),

        unica: false
    }
}

// ============================================================
// 📦 TAMAÑO DE ARCHIVOS
// ============================================================

function longitud(v) {

    const n = Number(
        v?.toNumber?.() ??
        v?.low ??
        v ??
        0
    )

    return Number.isFinite(n) && n > 0
        ? n
        : 0
}

// ============================================================
// 🖥️ CONSOLA PRINCIPAL
// ============================================================

export default async function (
    m,
    conn = { user: {} },
    recepcionOriginal = null
) {

    if (!m) return

    const msg = m.msg || {}

    const tipo = String(m.mtype || '')

    const estado = clasificar(
        m,
        recepcionOriginal
    )

    const texto =
        typeof m.text === 'string'
            ? m.text
            : ''

    // ========================================================
    // 👤 INFORMACIÓN DEL USUARIO
    // ========================================================

    const _name = await nombre(
        conn,
        m.sender
    )

    const sender =
        telefono(m.sender) +
        (_name ? ' ~' + _name : '')

    const chat = await nombre(
        conn,
        m.chat
    )

    const me = telefono(
        conn.user?.jid ||
        conn.user?.id
    )

    const user =
        global.db?.data?.users?.[m.sender] ||
        {}

    // ========================================================
    // 🔒 PRIVACIDAD MULTIMEDIA
    // ========================================================

    // No descargar archivos desde la consola.
    // Solo identificar el tipo de contenido.
    // Esto evita descargas accidentales cuando
    // la marca de visualización única se pierde.

    // ========================================================
    // 📦 CALCULAR TAMAÑO
    // ========================================================

    const filesize =
        estado.unica || estado.vacio

            ? 0

            : (
                msg.vcard?.length ||
                longitud(msg.fileLength) ||
                msg.axolotlSenderKeyDistributionMessage?.length ||
                texto.length ||
                0
            )

    const unidad =
        filesize > 0

            ? Math.min(
                5,
                Math.floor(
                    Math.log(filesize) /
                    Math.log(1000)
                )
            )

            : 0

    const tamano =
        filesize === 0

            ? 0

            : (
                filesize /
                1000 ** unidad
            ).toFixed(1)

    // ========================================================
    // 🇺🇾 HORARIO DE URUGUAY
    // ========================================================

    const oraAttuale = new Date()

    const oraColombia =
        oraAttuale.toLocaleString('es-UY', {

            timeZone: 'America/Montevideo',

            hour: '2-digit',

            minute: '2-digit',

            second: '2-digit'
        })

    const chatName =
        (m.isGroup
            ? 'Grupo: '
            : 'Chat privado: ') +

        (chat || m.chat || 'Desconocido')

    // ========================================================
    // 🎨 DISEÑO ORIGINAL DE LA CONSOLA
    // ========================================================

    console.log(

`╭────────────────────────────────···
│❍  ${chalk.black(chalk.bgCyanBright('%s'))}
│⧖ㅤ${chalk.cyanBright(oraColombia)}
│⎙ㅤ${chalk.cyanBright('%s')}
│⌨ㅤ${chalk.cyanBright('%s [%s %sB]')}
│✦ㅤ${chalk.white('%s')}
│⚑ㅤ${chalk.cyanBright('%s%s')}
│❑ㅤ${chalk.cyanBright(chatName)}
│⎙ ⎗ㅤ${chalk.cyanBright('%s')}
╰───────────────────···`.trim(),

        me + ' ~' + (conn.user?.name || 'bot'),

        m.messageStubType || 'WAMessageStubType',

        filesize,

        tamano,

        ['', ...'KMGTP'][unidad] || '',

        sender,

        m.exp ?? '?',

        '|' +
        (user.exp ?? 0) +
        '|' +
        (user.limit ?? 0),

        estado.etiqueta
    )

    // ========================================================
    // 💬 MOSTRAR MENSAJES DE TEXTO
    // ========================================================

    if (
        !estado.unica &&
        !estado.vacio &&
        texto
    ) {

        let log = texto.replace(
            /\u200e+/g,
            ''
        )

        const mdRegex =
            /(?<=(?:^|[\s\n])\S?)(?:([*_~])(.+?)\1|```([\s\S]+?)```)(?=\S?(?:[\s\n]|$))/g

        const mdFormat =
            (depth = 4) =>
            (_, type, text, monospace) => {

                const types = {

                    _: 'italic',

                    '*': 'bold',

                    '~': 'strikethrough'
                }

                text = text || monospace || ''

                return !types[type] || depth < 1

                    ? text

                    : chalk[types[type]](
                        text.replace(
                            mdRegex,
                            mdFormat(depth - 1)
                        )
                    )
            }

        // ====================================================
        // 🔗 DETECTAR ENLACES
        // ====================================================

        if (log.length < 4096) {

            log = log.replace(

                urlRegex,

                (url, i, text) => {

                    const end = url.length + i

                    return (

                        i === 0 ||

                        end === text.length ||

                        (
                            /^\s$/.test(text[end]) &&
                            /^\s$/.test(text[i - 1])
                        )

                    )

                        ? chalk.blueBright(url)

                        : url
                }
            )
        }

        log = log.replace(
            mdRegex,
            mdFormat(4)
        )

        // ====================================================
        // 👥 MOSTRAR MENCIONES
        // ====================================================

        for (
            const jid
            of Array.isArray(m.mentionedJid)
                ? m.mentionedJid
                : []
        ) {

            if (typeof jid !== 'string') {
                continue
            }

            const n = await nombre(
                conn,
                jid
            )

            if (n) {

                log = log.replace(

                    '@' + jid.split('@')[0],

                    chalk.blueBright('@' + n)
                )
            }
        }

        // ====================================================
        // 🎨 COLORES SEGÚN EL MENSAJE
        // ====================================================

        console.log(

            m.error != null

                ? chalk.red(log)

                : m.isCommand

                    ? chalk.yellow(log)

                    : log
        )
    }

    // ========================================================
    // 🔔 EVENTOS DE GRUPOS
    // ========================================================

    if (Array.isArray(m.messageStubParameters)) {

        const params = await Promise.all(

            m.messageStubParameters.map(async v => {

                const raw =
                    typeof v === 'string'

                        ? v

                        : v?.id || v?.jid || ''

                if (!raw) return ''

                if (
                    !/@(?:s\.whatsapp\.net|lid|c\.us)$/.test(raw)
                ) {

                    return chalk.gray(raw)
                }

                let jid = raw

                try {

                    jid =
                        conn.decodeJid?.(raw) ||
                        raw

                } catch {}

                const n = await nombre(
                    conn,
                    jid
                )

                return chalk.gray(

                    telefono(jid) +

                    (n ? ' (' + n + ')' : '')
                )
            })
        )

        if (params.some(Boolean)) {

            console.log(
                params.filter(Boolean).join(', ')
            )
        }
    }

    // ========================================================
    // 📎 INFORMACIÓN MULTIMEDIA NORMAL
    // ========================================================

    if (
        !estado.unica &&
        !estado.vacio
    ) {

        // 🗂️ Documentos.

        if (/document/i.test(tipo)) {

            console.log(

                `🗂️ ${
                    msg.fileName ||
                    msg.displayName ||
                    'Document'
                }`
            )

        // 👥 Contactos múltiples.

        } else if (/ContactsArray/i.test(tipo)) {

            console.log(
                '👨‍👩‍👧‍👦'
            )

        // 👤 Contactos individuales.

        } else if (/contact/i.test(tipo)) {

            console.log(

                `👨 ${msg.displayName || ''}`
            )

        // 🎵 Audios y mensajes de voz.

        } else if (/audio/i.test(tipo)) {

            const duration = longitud(
                msg.seconds
            )

            const min = Math.floor(
                duration / 60
            )
                .toString()
                .padStart(2, '0')

            const sec = Math.floor(
                duration % 60
            )
                .toString()
                .padStart(2, '0')

            console.log(

                `${msg.ptt
                    ? '🎤ㅤ(PTT '
                    : '🎵ㅤ('
                }AUDIO) ${min}:${sec}`
            )
        }
    }

    console.log()
}

// ============================================================
// 🔄 DETECTAR ACTUALIZACIONES DEL ARCHIVO
// ============================================================

const file =
    typeof global.__filename === 'function'

        ? global.__filename(import.meta.url)

        : new URL(import.meta.url)

watchFile(file, () => {

    console.log(

        chalk.redBright(
            "Update 'lib/print.js'"
        )
    )
})
