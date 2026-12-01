/**
 * 📂 plugins/busquedas-google.js
 *
 * GOOGLE SEARCH ULTRA V2
 * Multi Search Edition
 *
 * Créditos originales:
 * github.com/BrayanOFC
 *
 * ✓ Fuentes alternativas
 * ✓ Búsqueda libre
 * ✓ Sin cooldown
 * ✓ Sin mensajes privados
 * ✓ Sin registros de consola
 */

import axios from 'axios'
import { randomInt } from 'node:crypto'

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxResultados: 5,
    maxConsulta: 250,
    maxConcurrent: 5,
    timeout: 10000,
    maxResponse: 2 * 1024 * 1024,
    debug: false
}

const activos = new Set()

// ============================================================
// CLIENTE HTTP
// ============================================================

const HTTP = axios.create({
    timeout: CONFIG.timeout,
    maxRedirects: 0,
    maxContentLength: CONFIG.maxResponse,

    headers: {
        'User-Agent': 'WhatsAppBot-Search/2.0',
        Accept: '*/*'
    }
})

// ============================================================
// FRASES DE ERROR
// ============================================================

const FRASES_ERROR = [
    '🔎 No encontré resultados. Probá con otras palabras.',
    '📡 Los buscadores no respondieron. Intentá nuevamente.',
    '😂 Revolví Internet y volví con las manos vacías.',
    '🧠 Internet decidió esconderme los resultados.',
    '⚠️ No pude completar la búsqueda.',
    '🕵️ Hasta Sherlock Holmes tendría problemas con esta búsqueda.',
    '😂 El buscador se tomó vacaciones sin avisar.',
    '📚 No encontré información disponible en las fuentes consultadas.'
]

// ============================================================
// LIMPIAR TEXTO Y HTML
// ============================================================

function limpiarTexto(value, max = 300) {

    return String(value || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&#x27;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&nbsp;/g, ' ')
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
}

// ============================================================
// VALIDAR ENLACES
// ============================================================

function validarURL(value) {

    try {

        const url = new URL(value)

        if (
            url.protocol !== 'https:' &&
            url.protocol !== 'http:'
        ) return null

        if (
            url.username ||
            url.password
        ) return null

        return url.href

    } catch {

        return null
    }
}

// ============================================================
// DEBUG OPCIONAL
// ============================================================

function debug(fuente, error) {

    if (!CONFIG.debug) return

    console.log(
        '[GOOGLE-SEARCH]',
        fuente,
        error && error.message
            ? error.message
            : String(error)
    )
}

// ============================================================
// OBTENER JSON DE FORMA SEGURA
// ============================================================

async function obtenerJSON(url, params = {}) {

    const respuesta = await HTTP.get(url, {
        params,
        responseType: 'text',

        headers: {
            Accept: 'application/json'
        }
    })

    const body = respuesta.data

    if (
        body &&
        typeof body === 'object'
    ) {

        return body
    }

    if (typeof body !== 'string') {

        throw new Error(
            'Respuesta inválida'
        )
    }

    const contenido = body.trim()

    if (
        !contenido.startsWith('{') &&
        !contenido.startsWith('[')
    ) {

        throw new Error(
            'La API no devolvió JSON'
        )
    }

    try {

        return JSON.parse(contenido)

    } catch {

        throw new Error(
            'JSON inválido'
        )
    }
}

// ============================================================
// NORMALIZAR RESULTADOS
// ============================================================

function normalizarResultados(resultados) {

    if (!Array.isArray(resultados)) {
        return []
    }

    const urls = new Set()
    const salida = []

    for (const item of resultados) {

        if (!item) continue

        const titulo = limpiarTexto(
            item.title || item.titulo,
            180
        )

        const enlace = validarURL(
            item.link ||
            item.url ||
            item.href
        )

        const descripcion = limpiarTexto(
            item.description ||
            item.snippet ||
            item.desc ||
            '',
            220
        )

        if (!titulo || !enlace) continue

        if (urls.has(enlace)) continue

        urls.add(enlace)

        salida.push({
            titulo,
            enlace,
            descripcion
        })

        if (
            salida.length >=
            CONFIG.maxResultados
        ) break
    }

    return salida
}

// ============================================================
// FUENTE 1 — DELIRIUS GOOGLE
// ============================================================

async function buscarDelirius(consulta) {

    const data = await obtenerJSON(
        'https://delirius-apiofc.vercel.app/search/googlesearch',
        {
            query: consulta
        }
    )

    if (!data) return []

    let resultados = []

    if (Array.isArray(data.result)) {

        resultados = data.result

    } else if (Array.isArray(data.results)) {

        resultados = data.results

    } else if (Array.isArray(data.data)) {

        resultados = data.data
    }

    return normalizarResultados(
        resultados
    )
}

// ============================================================
// PROCESAR ENLACES DE DUCKDUCKGO
// ============================================================

function enlaceDuckDuckGo(value) {

    try {

        let enlace = String(value || '')
            .replace(/&amp;/g, '&')

        if (enlace.startsWith('//')) {

            enlace = 'https:' + enlace
        }

        const url = new URL(
            enlace,
            'https://duckduckgo.com'
        )

        const destino =
            url.searchParams.get('uddg')

        return validarURL(
            destino || url.href
        )

    } catch {

        return null
    }
}

// ============================================================
// FUENTE 2 — DUCKDUCKGO
// ============================================================

async function buscarDuckDuckGo(consulta) {

    const respuesta = await HTTP.get(
        'https://html.duckduckgo.com/html/',
        {
            params: {
                q: consulta,
                kl: 'uy-es',
                kp: '1'
            },

            responseType: 'text',

            headers: {
                Accept: 'text/html',

                'User-Agent':
                    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
            }
        }
    )

    const html = String(
        respuesta.data || ''
    )

    const resultados = []

    const regex =
        /<a\b[^>]*class=["'][^"']*\bresult__a\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi

    let match

    while ((match = regex.exec(html)) !== null) {

        const etiqueta = match[0]

        const href = etiqueta.match(
            /\bhref=["']([^"']+)["']/i
        )

        if (!href) continue

        const enlace = enlaceDuckDuckGo(
            href[1]
        )

        const titulo = limpiarTexto(
            match[1],
            180
        )

        if (!enlace || !titulo) continue

        resultados.push({
            title: titulo,
            link: enlace
        })

        if (resultados.length >= 15) break
    }

    return normalizarResultados(
        resultados
    )
}

// ============================================================
// FUENTE 3 — WIKIPEDIA
// ============================================================

async function buscarWikipedia(
    consulta,
    idioma = 'es'
) {

    const dominio = idioma === 'en'
        ? 'en.wikipedia.org'
        : 'es.wikipedia.org'

    const data = await obtenerJSON(
        `https://${dominio}/w/api.php`,
        {
            action: 'query',
            list: 'search',
            srsearch: consulta,
            srlimit: CONFIG.maxResultados,
            format: 'json',
            utf8: 1
        }
    )

    const resultados =
        data &&
        data.query &&
        Array.isArray(data.query.search)
            ? data.query.search
            : []

    return normalizarResultados(

        resultados.map(item => ({
            title: item.title,

            link:
                `https://${dominio}/?curid=${item.pageid}`,

            description: item.snippet
        }))
    )
}

// ============================================================
// SISTEMA DE FUENTES ALTERNATIVAS
// ============================================================

async function buscarInternet(consulta) {

    const fuentes = [
        {
            nombre: 'Google — Delirius',
            buscar: buscarDelirius
        },
        {
            nombre: 'DuckDuckGo',
            buscar: buscarDuckDuckGo
        },
        {
            nombre: 'Wikipedia ES',
            buscar: texto =>
                buscarWikipedia(texto, 'es')
        },
        {
            nombre: 'Wikipedia EN',
            buscar: texto =>
                buscarWikipedia(texto, 'en')
        }
    ]

    for (const fuente of fuentes) {

        try {

            const resultados =
                await fuente.buscar(consulta)

            if (resultados.length) {

                return {
                    fuente: fuente.nombre,
                    resultados
                }
            }

        } catch (error) {

            debug(
                fuente.nombre,
                error
            )
        }
    }

    return null
}

// ============================================================
// NORMALIZAR PN / LID
// ============================================================

function normalizarJid(value) {

    const jid = String(value || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function obtenerAutor(m) {

    const key = m.key || {}

    return (
        normalizarJid(key.participant) ||
        normalizarJid(m.sender) ||
        normalizarJid(key.participantAlt)
    )
}

// ============================================================
// CREAR RESULTADOS
// ============================================================

function crearMensaje(
    consulta,
    datos,
    autor
) {

    const lineas = [

        '╭━━━〔 🌐 〕━━━╮',

        '   *GOOGLE SEARCH ULTRA*',

        '╰━━━━━━━━━━━━━━╯',

        '',

        `🔎 *Búsqueda:* ${consulta}`,

        `🌍 *Fuente:* ${datos.fuente}`,

        `📊 *Resultados:* ${datos.resultados.length}`
    ]

    if (autor) {

        lineas.push(
            `👤 *Solicitado por:* @${autor.split('@')[0]}`
        )
    }

    lineas.push(
        '',
        '━━━━━━━━━━━━━━━━━━'
    )

    datos.resultados.forEach((item, i) => {

        lineas.push(
            '',
            `〔 ${i + 1} 〕 *${item.titulo}*`
        )

        if (item.descripcion) {

            lineas.push(
                `📝 ${item.descripcion}`
            )
        }

        lineas.push(
            `🔗 ${item.enlace}`,
            '',
            '━━━━━━━━━━━━━━━━━━'
        )
    })

    lineas.push(
        '',
        '> WHATSAPP-BOT • Multi Search Edition'
    )

    return lineas.join('\n')
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text,
        args,
        usedPrefix
    }
) => {

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    const prefijo = usedPrefix || '.'

    const consulta = limpiarTexto(
        text ||
        (
            Array.isArray(args)
                ? args.join(' ')
                : ''
        ),
        CONFIG.maxConsulta
    )

    // ========================================================
    // MENÚ DE AYUDA
    // ========================================================

    if (!consulta) {

        return m.reply(`
╭━━━〔 🌐 〕━━━╮
   *GOOGLE SEARCH ULTRA*
╰━━━━━━━━━━━━━━╯

🔎 Escribí lo que quieras buscar.

📌 *Ejemplos:*

➜ ${prefijo}google Anubis
➜ ${prefijo}google Rammstein
➜ ${prefijo}google noticias Uruguay
➜ ${prefijo}google cómo funciona JavaScript
➜ ${prefijo}google historia de Egipto

🌍 Múltiples buscadores
⚡ Sin cooldown

> WHATSAPP-BOT
`.trim())
    }

    // ========================================================
    // PROTECCIÓN DE RECURSOS
    // ========================================================

    if (
        activos.size >= CONFIG.maxConcurrent ||
        activos.has(m.chat)
    ) return

    activos.add(m.chat)

    try {

        // ====================================================
        // BUSCAR
        // ====================================================

        const datos = await buscarInternet(
            consulta
        )

        if (!datos) {

            const frase = FRASES_ERROR[
                randomInt(FRASES_ERROR.length)
            ]

            return m.reply(
                `${frase}\n\n🔗 https://www.google.com/search?q=${encodeURIComponent(consulta)}`
            )
        }

        // ====================================================
        // MENCIÓN REAL
        // ====================================================

        const autor = obtenerAutor(m)

        const mentions = autor
            ? [autor]
            : []

        const mensaje = crearMensaje(
            consulta,
            datos,
            autor
        )

        // ====================================================
        // ENVIAR RESULTADOS
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                text: mensaje,
                mentions
            },
            {
                quoted: m
            }
        )

    } catch (error) {

        debug('HANDLER', error)

        try {

            await m.reply(
                '⚠️ No pude completar la búsqueda.'
            )

        } catch {}

    } finally {

        activos.delete(m.chat)
    }
}

// ============================================================
// CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'google <texto>',
    'buscar <texto>'
]

handler.tags = [
    'buscador'
]

handler.command =
    /^(google|buscar|search|googlesearch|busqueda|búsqueda)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
