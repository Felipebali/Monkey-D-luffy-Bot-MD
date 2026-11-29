/**
 * 📂 plugins/ia.js
 * 🤖 WHATSAPP-BOT — IA ULTRA
 *
 * 🧠 Gemini + Groq
 * 💬 Memoria individual
 * 🖼️ Análisis de imágenes
 * 💻 Generación de código
 * 🔄 Respaldo automático
 * 👥 Solo grupos
 * ♾️ Sin cooldown
 * 🔇 Sin spam
 */

import axios from 'axios'
import sharp from 'sharp'
import { loadEnvFile } from 'node:process'

// ============================================================
// 🔑 CARGAR API KEYS
// ============================================================

try {
    loadEnvFile('.env')
} catch {}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    botname: 'WhatsApp-Bot',
    creator: 'Anónimo🐼',
    version: '11.0 ULTRA',

    timeout: 45000,
    maxConcurrent: 2,
    maxPrompt: 6000,
    maxResponse: 60000,

    maxImage: 10 * 1024 * 1024,

    maxHistory: 8,
    maxUsers: 500,
    historyTTL: 60 * 60 * 1000,

    gemini: {
        key: process.env.GEMINI_API_KEY || '',
        model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        url: 'https://generativelanguage.googleapis.com/v1beta/models'
    },

    groq: {
        key: process.env.GROQ_API_KEY || '',
        model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
        url: 'https://api.groq.com/openai/v1/chat/completions'
    }
}

const processing = new Set()
const conversaciones = new Map()
const proveedoresSuspendidos = new Map()

// ============================================================
// 💻 LENGUAJES
// ============================================================

const LANGS = {
    javascript: 'js',
    js: 'js',
    typescript: 'ts',
    ts: 'ts',
    python: 'py',
    py: 'py',
    html: 'html',
    css: 'css',
    java: 'java',
    cpp: 'cpp',
    'c++': 'cpp',
    c: 'c',
    json: 'json',
    bash: 'sh',
    shell: 'sh',
    sh: 'sh',
    sql: 'sql',
    rust: 'rs',
    go: 'go',
    php: 'php',
    ruby: 'rb',
    yaml: 'yaml',
    xml: 'xml',
    markdown: 'md',
    text: 'txt',
    txt: 'txt'
}

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function react(conn, m, emoji) {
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
// 📋 MENÚ
// ============================================================

function menu(prefix) {
    return `
╭━━━〔 🧠 𝑰𝑨 𝑼𝑳𝑻𝑹𝑨 〕━━━⬣
┃
┃ 🤖 ${CONFIG.botname}
┃ ⚡ ${CONFIG.version}
┃
┣━━━〔 COMANDOS 〕━━━⬣
┃
┃ 🧠 ${prefix}ia pregunta
┃ 💬 ${prefix}chatgpt pregunta
┃ ✨ ${prefix}gemini pregunta
┃ ⚡ ${prefix}groq pregunta
┃ 💻 ${prefix}gpt pregunta
┃
┣━━━〔 MULTIMEDIA 〕━━━⬣
┃
┃ 🖼️ Citá una imagen con:
┃ ${prefix}ia --imagen Qué ves acá?
┃
┃ 💻 Generación de código
┃ 📁 Envío de archivos
┃
┣━━━〔 MEMORIA 〕━━━⬣
┃
┃ 🧠 Conversación individual
┃ 🧹 ${prefix}borraria
┃
┣━━━〔 PROVEEDORES 〕━━━⬣
┃
┃ ✨ Gemini: ${CONFIG.gemini.key ? '🟢 Configurado' : '🔴 Sin clave'}
┃ ⚡ Groq: ${CONFIG.groq.key ? '🟢 Configurado' : '🔴 Sin clave'}
┃
┃ 👥 Solo grupos
┃ ♾️ Sin cooldown
┃ 🔄 Respaldo automático
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣

📌 Las consultas se envían a proveedores externos.
`.trim()
}

// ============================================================
// 🧠 MEMORIA INDIVIDUAL
// ============================================================

function obtenerID(m) {
    return `${m.chat}:${m.sender}`
}

function limpiarMemoria() {
    const ahora = Date.now()

    for (const [id, datos] of conversaciones) {
        if (ahora - datos.updated > CONFIG.historyTTL) {
            conversaciones.delete(id)
        }
    }

    while (conversaciones.size > CONFIG.maxUsers) {
        const primero = conversaciones.keys().next().value
        conversaciones.delete(primero)
    }
}

function obtenerHistorial(id) {
    const datos = conversaciones.get(id)

    if (!datos) return []

    if (Date.now() - datos.updated > CONFIG.historyTTL) {
        conversaciones.delete(id)
        return []
    }

    return datos.messages
}

function guardarHistorial(id, pregunta, respuesta) {
    const historial = [...obtenerHistorial(id)]

    historial.push({
        role: 'user',
        content: pregunta.slice(0, 3000)
    })

    historial.push({
        role: 'assistant',
        content: respuesta.slice(0, 4000)
    })

    conversaciones.delete(id)

    conversaciones.set(id, {
        updated: Date.now(),
        messages: historial.slice(-CONFIG.maxHistory)
    })

    limpiarMemoria()
}

// ============================================================
// 📝 PERSONALIDAD DEL BOT
// ============================================================

function crearPrompt() {
    return `
Tu nombre es ${CONFIG.botname}.
La versión del bot es ${CONFIG.version}.
El creador configurado es ${CONFIG.creator}.

Eres un asistente de inteligencia artificial
integrado en un bot de WhatsApp.

Responde siempre en español, preferentemente
con expresiones naturales de Uruguay.

Sé amigable, divertido, respetuoso y útil.

Responde de forma clara y directa.

Puedes mantener conversaciones, explicar temas,
resolver problemas y generar código.

Cuando soliciten código de programación,
utiliza bloques Markdown indicando el lenguaje.

Cuando soliciten código completo, procura
entregarlo completo y sin omitir funciones.

No inventes información.

No afirmes ser ChatGPT de OpenAI.

No inventes acceso a archivos, contraseñas,
cuentas, servidores o servicios externos.

Evita respuestas repetitivas e innecesarias.
`.trim()
}

// ============================================================
// 🖼️ DETECTAR IMAGEN
// ============================================================

function obtenerImagen(m) {
    const q = m.quoted || m
    const msg = q.msg || {}
    const message = q.message || {}

    if (
        q.viewOnce ||
        msg.viewOnce ||
        message.viewOnceMessage ||
        message.viewOnceMessageV2 ||
        message.viewOnceMessageV2Extension
    ) {
        return null
    }

    const mime = String(
        msg.mimetype ||
        q.mimetype ||
        (
            message.imageMessage
                ? message.imageMessage.mimetype
                : ''
        ) ||
        ''
    )

    const tipo = String(
        q.mtype ||
        q.mediaType ||
        ''
    )

    if (
        /^image\//i.test(mime) ||
        tipo === 'imageMessage' ||
        message.imageMessage
    ) {
        return q
    }

    return null
}

// ============================================================
// 📥 DESCARGAR Y PREPARAR IMAGEN
// ============================================================

async function descargarImagen(conn, media) {
    let buffer

    if (typeof media.download === 'function') {
        buffer = await media.download()

    } else if (
        typeof conn.downloadM === 'function' &&
        media.msg
    ) {
        buffer = await conn.downloadM(
            media.msg,
            'image'
        )
    }

    if (!buffer) {
        throw new Error('IMAGE_DOWNLOAD_FAILED')
    }

    buffer = Buffer.from(buffer)

    if (!buffer.length || buffer.length > CONFIG.maxImage) {
        throw new Error('IMAGE_TOO_LARGE')
    }

    return sharp(buffer, {
        limitInputPixels: 25000000
    })
        .rotate()
        .resize(1280, 1280, {
            fit: 'inside',
            withoutEnlargement: true
        })
        .flatten({
            background: '#FFFFFF'
        })
        .jpeg({
            quality: 80
        })
        .toBuffer()
}

// ============================================================
// ✨ GEMINI OFICIAL
// ============================================================

async function consultarGemini(
    pregunta,
    prompt,
    historial,
    imagen
) {
    if (!CONFIG.gemini.key) {
        throw new Error('NO_GEMINI_KEY')
    }

    const contents = historial.map(mensaje => ({
        role: mensaje.role === 'assistant'
            ? 'model'
            : 'user',

        parts: [
            {
                text: mensaje.content
            }
        ]
    }))

    const parts = [
        {
            text: pregunta
        }
    ]

    if (imagen) {
        parts.push({
            inlineData: {
                mimeType: 'image/jpeg',
                data: imagen.toString('base64')
            }
        })
    }

    contents.push({
        role: 'user',
        parts
    })

    const url =
        `${CONFIG.gemini.url}/` +
        `${encodeURIComponent(CONFIG.gemini.model)}` +
        ':generateContent'

    const response = await axios.post(
        url,
        {
            systemInstruction: {
                parts: [
                    {
                        text: prompt
                    }
                ]
            },

            contents,

            generationConfig: {
                temperature: 0.7,
                maxOutputTokens: 8192
            }
        },
        {
            timeout: CONFIG.timeout,

            maxBodyLength: 20 * 1024 * 1024,
            maxContentLength: 4 * 1024 * 1024,

            maxRedirects: 0,

            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': CONFIG.gemini.key
            }
        }
    )

    const data = response.data || {}

    if (
        !data.candidates ||
        !data.candidates[0] ||
        !data.candidates[0].content ||
        !Array.isArray(data.candidates[0].content.parts)
    ) {
        throw new Error('EMPTY_GEMINI_RESPONSE')
    }

    const texto = data.candidates[0]
        .content.parts
        .filter(part =>
            typeof part.text === 'string' &&
            !part.thought
        )
        .map(part => part.text)
        .join('\n')
        .trim()

    if (!texto) {
        throw new Error('EMPTY_GEMINI_RESPONSE')
    }

    return texto.slice(0, CONFIG.maxResponse)
}

// ============================================================
// ⚡ GROQ OFICIAL
// ============================================================

async function consultarGroq(
    pregunta,
    prompt,
    historial
) {
    if (!CONFIG.groq.key) {
        throw new Error('NO_GROQ_KEY')
    }

    const messages = [
        {
            role: 'system',
            content: prompt
        },

        ...historial,

        {
            role: 'user',
            content: pregunta
        }
    ]

    const response = await axios.post(
        CONFIG.groq.url,
        {
            model: CONFIG.groq.model,
            messages,
            temperature: 0.7,
            max_completion_tokens: 4096
        },
        {
            timeout: CONFIG.timeout,

            maxContentLength: 4 * 1024 * 1024,
            maxRedirects: 0,

            headers: {
                'Authorization': `Bearer ${CONFIG.groq.key}`,
                'Content-Type': 'application/json'
            }
        }
    )

    const data = response.data || {}

    if (
        !data.choices ||
        !data.choices[0] ||
        !data.choices[0].message ||
        typeof data.choices[0].message.content !== 'string'
    ) {
        throw new Error('EMPTY_GROQ_RESPONSE')
    }

    const texto = data.choices[0]
        .message.content.trim()

    if (!texto) {
        throw new Error('EMPTY_GROQ_RESPONSE')
    }

    return texto.slice(0, CONFIG.maxResponse)
}

// ============================================================
// 🔄 CONTROL DE PROVEEDORES
// ============================================================

function proveedorDisponible(nombre) {
    const hasta = proveedoresSuspendidos.get(nombre)

    if (!hasta) return true

    if (Date.now() >= hasta) {
        proveedoresSuspendidos.delete(nombre)
        return true
    }

    return false
}

function suspenderProveedor(nombre, error) {
    const status = error.response
        ? error.response.status
        : 0

    let tiempo = 30000

    if (status === 429) {
        tiempo = 120000
    }

    if (
        status === 401 ||
        status === 403 ||
        status === 404
    ) {
        tiempo = 300000
    }

    proveedoresSuspendidos.set(
        nombre,
        Date.now() + tiempo
    )
}

// ============================================================
// 🧠 SISTEMA DE RESPALDO AUTOMÁTICO
// ============================================================

async function consultarIA(
    pregunta,
    prompt,
    historial,
    imagen,
    comando
) {
    const proveedores = []

    if (CONFIG.gemini.key) {
        proveedores.push({
            nombre: 'Gemini',

            ejecutar: () =>
                consultarGemini(
                    pregunta,
                    prompt,
                    historial,
                    imagen
                )
        })
    }

    // Groq está configurado únicamente para texto.

    if (!imagen && CONFIG.groq.key) {
        proveedores.push({
            nombre: 'Groq',

            ejecutar: () =>
                consultarGroq(
                    pregunta,
                    prompt,
                    historial
                )
        })
    }

    if (comando === 'groq') {
        proveedores.sort((a, b) =>
            Number(b.nombre === 'Groq') -
            Number(a.nombre === 'Groq')
        )
    }

    if (!proveedores.length) {
        throw new Error(
            imagen
                ? 'NO_VISION_KEY'
                : 'NO_API_KEYS'
        )
    }

    const errores = []

    for (const proveedor of proveedores) {
        if (!proveedorDisponible(proveedor.nombre)) {
            console.log(
                `[IA] ${proveedor.nombre}: temporalmente suspendido.`
            )

            continue
        }

        try {
            console.log(
                `[IA] Consultando ${proveedor.nombre}`
            )

            const texto = await proveedor.ejecutar()

            proveedoresSuspendidos.delete(
                proveedor.nombre
            )

            console.log(
                `[IA] Respuesta de ${proveedor.nombre}`
            )

            return {
                texto,
                proveedor: proveedor.nombre
            }

        } catch (error) {
            const status = error.response
                ? error.response.status
                : 0

            const codigo = status
                ? `HTTP ${status}`
                : error.code || error.message || 'ERROR'

            console.error(
                `[IA] ${proveedor.nombre}: ${codigo}`
            )

            errores.push({
                proveedor: proveedor.nombre,
                status,
                codigo
            })

            suspenderProveedor(
                proveedor.nombre,
                error
            )
        }
    }

    if (errores.some(e => e.status === 429)) {
        throw new Error('RATE_LIMIT')
    }

    if (
        errores.some(e =>
            e.status === 401 ||
            e.status === 403
        )
    ) {
        throw new Error('INVALID_API_KEY')
    }

    if (errores.some(e => e.status === 404)) {
        throw new Error('MODEL_NOT_FOUND')
    }

    if (errores.some(e => e.status === 400)) {
        throw new Error('INVALID_API_REQUEST')
    }

    throw new Error('NO_RESPONSE')
}

// ============================================================
// 💻 DETECTAR CÓDIGO
// ============================================================

function extraerCodigo(texto) {
    const bloques = []

    const regex =
        /```([a-zA-Z0-9_+#-]*)[ \t]*\r?\n([\s\S]*?)```/g

    let match

    while ((match = regex.exec(texto)) !== null) {
        const lenguaje = String(
            match[1] || 'txt'
        ).toLowerCase()

        const codigo = String(
            match[2] || ''
        ).trim()

        if (!codigo) continue

        const extension =
            Object.prototype.hasOwnProperty.call(
                LANGS,
                lenguaje
            )
                ? LANGS[lenguaje]
                : 'txt'

        bloques.push({
            lenguaje,
            extension,
            codigo
        })
    }

    return bloques
}

function solicitaCodigo(pregunta) {
    return /c[oó]digo|script|programa|funci[oó]n|plugin|handler|javascript|python|typescript|html|archivo/i
        .test(pregunta)
}

// ============================================================
// 📤 ENVIAR RESPUESTA
// ============================================================

async function enviarRespuesta(
    conn,
    m,
    pregunta,
    respuesta
) {
    const texto = respuesta.texto
    const bloques = extraerCodigo(texto)

    if (
        bloques.length &&
        solicitaCodigo(pregunta)
    ) {
        const unico = bloques.length === 1

        const extension = unico
            ? bloques[0].extension
            : 'txt'

        const contenido = unico
            ? bloques[0].codigo
            : texto

        const lenguaje = unico
            ? bloques[0].lenguaje
            : 'Múltiples'

        const buffer = Buffer.from(
            contenido,
            'utf8'
        )

        const caption = `
╭━━━〔 💻 𝑰𝑨 𝑼𝑳𝑻𝑹𝑨 〕━━━⬣
┃
┃ 📁 Archivo: respuesta.${extension}
┃ 💻 Lenguaje: ${lenguaje}
┃ 📄 Líneas: ${contenido.split('\n').length}
┃ 📦 Tamaño: ${(buffer.length / 1024).toFixed(2)} KB
┃ 🧠 Proveedor: ${respuesta.proveedor}
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣
`.trim()

        await conn.sendMessage(
            m.chat,
            {
                document: buffer,
                mimetype: 'text/plain',
                fileName: `respuesta.${extension}`,
                caption
            },
            {
                quoted: m
            }
        )

        return
    }

    if (texto.length > 12000) {
        await conn.sendMessage(
            m.chat,
            {
                document: Buffer.from(texto, 'utf8'),
                mimetype: 'text/plain',
                fileName: 'respuesta-ia.txt',
                caption: '🧠 Respuesta completa de la IA.'
            },
            {
                quoted: m
            }
        )

        return
    }

    await conn.reply(
        m.chat,
        texto,
        m
    )
}

// ============================================================
// 🚨 ERRORES
// ============================================================

function obtenerError(error) {
    switch (error.message) {

        case 'NO_API_KEYS':
            return '⚠️ El propietario todavía no configuró la IA.'

        case 'NO_VISION_KEY':
            return '⚠️ El análisis de imágenes requiere Gemini.'

        case 'INVALID_API_KEY':
            return '❌ La clave de la IA no es válida o no tiene permisos.'

        case 'MODEL_NOT_FOUND':
            return '❌ El modelo de IA configurado no está disponible.'

        case 'INVALID_API_REQUEST':
            return '❌ El proveedor rechazó la consulta.'

        case 'RATE_LIMIT':
            return '⏳ Se alcanzó el límite del proveedor. Intentá más tarde.'

        case 'IMAGE_DOWNLOAD_FAILED':
            return '❌ No se pudo descargar la imagen.'

        case 'IMAGE_TOO_LARGE':
            return '⚠️ La imagen supera los 10 MB.'

        case 'NO_RESPONSE':
            return '❌ La IA no está disponible temporalmente.'

        default:
            return '❌ No se pudo procesar tu consulta.'
    }
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text = '',
    args = [],
    command = 'ia',
    usedPrefix = '.'
}) => {

    if (!m.isGroup) return

    const sender = m.sender
    const id = obtenerID(m)

    const comando = String(
        command
    ).toLowerCase()

    // ========================================================
    // 🧹 BORRAR MEMORIA
    // ========================================================

    if (/^(borraria|resetia|clearia)$/i.test(comando)) {
        if (processing.has(sender)) {
            return react(conn, m, '⏳')
        }

        conversaciones.delete(id)

        return conn.reply(
            m.chat,
            '🧹 Tu historial local con la IA fue eliminado.',
            m
        )
    }

    // ========================================================
    // 📝 CONSULTA
    // ========================================================

    let pregunta = String(
        text ||
        args.join(' ') ||
        ''
    ).trim()

    const media = obtenerImagen(m)

    if (
        !pregunta &&
        m.quoted &&
        m.quoted.text &&
        !media
    ) {
        pregunta = String(
            m.quoted.text
        ).trim()
    }

    if (
        /^(menu|menú|ayuda)$/i.test(pregunta) ||
        (!pregunta && !media)
    ) {
        return conn.reply(
            m.chat,
            menu(usedPrefix),
            m
        )
    }

    if (pregunta.length > CONFIG.maxPrompt) {
        return conn.reply(
            m.chat,
            '⚠️ Máximo 6000 caracteres por consulta.',
            m
        )
    }

    // ========================================================
    // 🖼️ CONFIRMACIÓN DE IMAGEN
    // ========================================================

    if (media) {
        if (!/^--imagen(?:\s|$)/i.test(pregunta)) {
            return conn.reply(
                m.chat,
                '🖼️ Citá la imagen con:\n\n' +
                `${usedPrefix}ia --imagen Qué aparece acá?\n\n` +
                'La imagen será enviada a Gemini. Compartí únicamente imágenes que tengas permiso para utilizar.',
                m
            )
        }

        if (!CONFIG.gemini.key) {
            return conn.reply(
                m.chat,
                '⚠️ Gemini no está configurado.',
                m
            )
        }

        pregunta = pregunta
            .replace(/^--imagen\s*/i, '')
            .trim()

        if (!pregunta) {
            pregunta = 'Describe esta imagen.'
        }

    } else if (/^--imagen(?:\s|$)/i.test(pregunta)) {
        return conn.reply(
            m.chat,
            '🖼️ Citá una imagen para analizarla.',
            m
        )
    }

    // ========================================================
    // ⚡ CONTROL DE PROCESOS
    // ========================================================

    if (processing.has(sender)) return

    if (processing.size >= CONFIG.maxConcurrent) {
        return react(conn, m, '⏳')
    }

    processing.add(sender)

    try {
        await react(conn, m, '🧠')

        limpiarMemoria()

        const historial = obtenerHistorial(id)
        const prompt = crearPrompt()

        let imagen = null

        if (media) {
            console.log('[IA] Preparando imagen.')

            imagen = await descargarImagen(
                conn,
                media
            )
        }

        const respuesta = await consultarIA(
            pregunta,
            prompt,
            historial,
            imagen,
            comando
        )

        await enviarRespuesta(
            conn,
            m,
            pregunta,
            respuesta
        )

        guardarHistorial(
            id,
            pregunta,
            respuesta.texto
        )

        await react(conn, m, '✅')

    } catch (error) {
        console.error(
            '[IA] ERROR:',
            error.response
                ? `HTTP ${error.response.status}`
                : String(
                    error.code ||
                    error.message ||
                    'ERROR'
                )
                .replace(
                    /https?:\/\/[^\s]+/gi,
                    '[URL OCULTA]'
                )
                .slice(0, 150)
        )

        if (
            error.output &&
            error.output.statusCode === 428
        ) {
            return
        }

        await react(conn, m, '❌')

        await conn.reply(
            m.chat,
            obtenerError(error),
            m
        )

    } finally {
        processing.delete(sender)
    }
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.help = [
    'ia',
    'chatgpt',
    'gpt',
    'gemini',
    'groq',
    'borraria'
]

handler.tags = ['tools']

handler.command =
    /^(ia|chatgpt|gpt|gemini|groq|borraria|resetia|clearia)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
