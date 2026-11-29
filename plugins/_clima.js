/**
 * 📂 plugins/clima.js
 * 🤖 WHATSAPP-BOT — CLIMA ULTRA
 *
 * 🌦️ Open-Meteo + Wttr.in
 * 🎨 Tarjetas locales con Canvas
 * 📅 Pronóstico de 7 días
 * 🕒 Pronóstico por horas
 * 🌎 Ciudades de todo el mundo
 * 💾 Caché inteligente
 * 👥 Solo grupos
 * ♾️ Sin cooldown
 */

import axios from 'axios'
import { createCanvas } from '@napi-rs/canvas'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    botname: 'WhatsApp-Bot',

    timeout: 15000,

    cacheTTL: 5 * 60 * 1000,

    maxCache: 150,

    maxConcurrent: 2,

    maxCityLength: 100,

    defaultCountry: 'UY',

    width: 1000,

    height: 1080
}

const cache = new Map()
const processing = new Set()

// ============================================================
// 🌦️ CÓDIGOS METEOROLÓGICOS WMO
// ============================================================

const WEATHER = {
    0: ['Despejado', 'sun'],
    1: ['Mayormente despejado', 'sun'],
    2: ['Parcialmente nublado', 'partly'],
    3: ['Nublado', 'cloud'],

    45: ['Niebla', 'fog'],
    48: ['Niebla helada', 'fog'],

    51: ['Llovizna ligera', 'rain'],
    53: ['Llovizna moderada', 'rain'],
    55: ['Llovizna intensa', 'rain'],

    56: ['Llovizna helada ligera', 'rain'],
    57: ['Llovizna helada intensa', 'rain'],

    61: ['Lluvia ligera', 'rain'],
    63: ['Lluvia moderada', 'rain'],
    65: ['Lluvia intensa', 'rain'],

    66: ['Lluvia helada ligera', 'rain'],
    67: ['Lluvia helada intensa', 'rain'],

    71: ['Nieve ligera', 'snow'],
    73: ['Nieve moderada', 'snow'],
    75: ['Nieve intensa', 'snow'],
    77: ['Granos de nieve', 'snow'],

    80: ['Chubascos ligeros', 'rain'],
    81: ['Chubascos moderados', 'rain'],
    82: ['Chubascos intensos', 'rain'],

    85: ['Chubascos de nieve', 'snow'],
    86: ['Nevadas intensas', 'snow'],

    95: ['Tormenta eléctrica', 'storm'],
    96: ['Tormenta con granizo', 'storm'],
    99: ['Tormenta fuerte con granizo', 'storm']
}

const EMOJIS = {
    sun: '☀️',
    moon: '🌙',
    partly: '🌤️',
    cloud: '☁️',
    rain: '🌧️',
    storm: '⛈️',
    snow: '❄️',
    fog: '🌫️'
}

// ============================================================
// 🌍 PAÍSES
// ============================================================

const COUNTRIES = {
    uruguay: 'UY',
    argentina: 'AR',
    brasil: 'BR',
    brazil: 'BR',
    chile: 'CL',
    paraguay: 'PY',
    bolivia: 'BO',
    peru: 'PE',
    colombia: 'CO',
    venezuela: 'VE',
    ecuador: 'EC',
    mexico: 'MX',
    españa: 'ES',
    espana: 'ES',
    estadosunidos: 'US',
    portugal: 'PT',
    francia: 'FR',
    italia: 'IT',
    alemania: 'DE',
    japon: 'JP',
    china: 'CN'
}

// ============================================================
// 🧰 UTILIDADES
// ============================================================

function normalizar(texto = '') {
    return String(texto)
        .trim()
        .replace(/\s+/g, ' ')
}

function claveTexto(texto = '') {
    return normalizar(texto)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, '')
}

function numero(valor) {
    if (
        valor === null ||
        valor === undefined ||
        valor === ''
    ) {
        return null
    }

    const n = Number(valor)

    return Number.isFinite(n) ? n : null
}

function formato(valor, unidad = '', decimales = 0) {
    const n = numero(valor)

    if (n === null) return 'N/D'

    return `${Number(n.toFixed(decimales))}${unidad}`
}

function valorArray(obj, campo, indice) {
    if (
        !obj ||
        !Array.isArray(obj[campo])
    ) {
        return null
    }

    return obj[campo][indice]
}

function direccionViento(grados) {
    const n = numero(grados)

    if (n === null) return 'N/D'

    const puntos = [
        'N', 'NNE', 'NE', 'ENE',
        'E', 'ESE', 'SE', 'SSE',
        'S', 'SSO', 'SO', 'OSO',
        'O', 'ONO', 'NO', 'NNO'
    ]

    const normal = ((n % 360) + 360) % 360

    return puntos[
        Math.round(normal / 22.5) % 16
    ]
}

function horaCorta(fecha) {
    if (!fecha) return 'N/D'

    const match = String(fecha)
        .match(/T(\d{2}:\d{2})/)

    return match ? match[1] : String(fecha)
}

function nombreDia(fecha) {
    try {
        const date = new Date(
            `${fecha}T12:00:00Z`
        )

        return new Intl.DateTimeFormat(
            'es-UY',
            {
                weekday: 'short',
                timeZone: 'UTC'
            }
        ).format(date)
            .replace('.', '')
            .toUpperCase()

    } catch {
        return fecha || 'N/D'
    }
}

function estadoClima(codigo, dia = true) {
    const estado = WEATHER[codigo] || [
        'Sin información',
        'cloud'
    ]

    let tipo = estado[1]

    if (!dia && tipo === 'sun') {
        tipo = 'moon'
    }

    return {
        texto: estado[0],
        tipo,
        emoji: EMOJIS[tipo] || '🌤️'
    }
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
// 💾 SISTEMA DE CACHÉ
// ============================================================

function obtenerCache(key) {
    const item = cache.get(key)

    if (!item) return null

    if (
        Date.now() - item.fecha >
        CONFIG.cacheTTL
    ) {
        cache.delete(key)
        return null
    }

    return item.data
}

function guardarCache(key, data) {
    const ahora = Date.now()

    for (const [id, item] of cache) {
        if (
            ahora - item.fecha >
            CONFIG.cacheTTL
        ) {
            cache.delete(id)
        }
    }

    cache.delete(key)

    cache.set(key, {
        fecha: ahora,
        data
    })

    while (cache.size > CONFIG.maxCache) {
        const primero =
            cache.keys().next().value

        cache.delete(primero)
    }
}

// ============================================================
// 🌐 PETICIONES HTTP
// ============================================================

async function getJSON(url, params = {}) {
    const response = await axios.get(
        url,
        {
            params,

            timeout: CONFIG.timeout,

            maxContentLength:
                4 * 1024 * 1024,

            maxRedirects: 0,

            headers: {
                'User-Agent': 'WhatsApp-Bot/11.0',
                'Accept': 'application/json'
            }
        }
    )

    if (
        !response.data ||
        typeof response.data !== 'object'
    ) {
        throw new Error('INVALID_RESPONSE')
    }

    return response.data
}

// ============================================================
// 📍 BUSCAR CIUDAD — OPEN-METEO
// ============================================================

async function buscarCiudad(consulta) {
    const partes = consulta
        .split(',')
        .map(p => p.trim())
        .filter(Boolean)

    const ciudad = partes[0] || consulta

    const paisTexto = partes.length > 1
        ? partes[partes.length - 1]
        : ''

    let countryCode = ''

    if (paisTexto) {
        const key = claveTexto(paisTexto)

        countryCode =
            COUNTRIES[key] || ''

        if (
            !countryCode &&
            /^[a-z]{2}$/i.test(paisTexto)
        ) {
            countryCode =
                paisTexto.toUpperCase()
        }
    }

    const params = {
        name: ciudad,
        count: 20,
        language: 'es',
        format: 'json'
    }

    if (countryCode) {
        params.countryCode = countryCode
    }

    const data = await getJSON(
        'https://geocoding-api.open-meteo.com/v1/search',
        params
    )

    if (
        !Array.isArray(data.results) ||
        !data.results.length
    ) {
        throw new Error('CITY_NOT_FOUND')
    }

    let resultados = data.results

    if (paisTexto && !countryCode) {
        const buscado = claveTexto(paisTexto)

        resultados = resultados.filter(r =>
            claveTexto(r.country).includes(buscado) ||
            claveTexto(r.admin1).includes(buscado) ||
            claveTexto(r.admin2).includes(buscado)
        )

        if (!resultados.length) {
            throw new Error('CITY_NOT_FOUND')
        }
    }

    let lugar = resultados[0]

    // Prioridad a Uruguay si no se indica país.

    if (!paisTexto) {
        const uruguay = resultados.find(r =>
            r.country_code === CONFIG.defaultCountry &&
            claveTexto(r.name) === claveTexto(ciudad)
        )

        if (uruguay) {
            lugar = uruguay
        }
    }

    const lat = numero(lugar.latitude)
    const lon = numero(lugar.longitude)

    if (lat === null || lon === null) {
        throw new Error('INVALID_LOCATION')
    }

    return {
        nombre: lugar.name || ciudad,
        region: lugar.admin1 || '',
        pais: lugar.country || '',
        lat,
        lon,
        timezone: lugar.timezone || 'auto'
    }
}

// ============================================================
// 🌤️ OPEN-METEO — PROVEEDOR PRINCIPAL
// ============================================================

async function consultarOpenMeteo(ciudad) {
    const lugar = await buscarCiudad(ciudad)

    const data = await getJSON(
        'https://api.open-meteo.com/v1/forecast',
        {
            latitude: lugar.lat,

            longitude: lugar.lon,

            timezone: 'auto',

            forecast_days: 7,

            temperature_unit: 'celsius',

            wind_speed_unit: 'kmh',

            precipitation_unit: 'mm',

            current: [
                'temperature_2m',
                'relative_humidity_2m',
                'apparent_temperature',
                'is_day',
                'precipitation',
                'weather_code',
                'cloud_cover',
                'surface_pressure',
                'wind_speed_10m',
                'wind_direction_10m',
                'wind_gusts_10m'
            ].join(','),

            hourly: [
                'temperature_2m',
                'apparent_temperature',
                'relative_humidity_2m',
                'precipitation_probability',
                'precipitation',
                'weather_code',
                'visibility',
                'uv_index',
                'wind_speed_10m'
            ].join(','),

            daily: [
                'weather_code',
                'temperature_2m_max',
                'temperature_2m_min',
                'sunrise',
                'sunset',
                'uv_index_max',
                'precipitation_sum',
                'precipitation_probability_max',
                'wind_speed_10m_max',
                'wind_gusts_10m_max'
            ].join(',')
        }
    )

    if (
        !data.current ||
        !data.daily ||
        !data.hourly ||
        !Array.isArray(data.daily.time) ||
        !Array.isArray(data.hourly.time)
    ) {
        throw new Error('INVALID_WEATHER')
    }

    const c = data.current
    const h = data.hourly
    const d = data.daily

    const fechaActual = String(c.time)
        .slice(0, 10)

    const horaActual = String(c.time)
        .slice(0, 13)

    const horaIndex = h.time.findIndex(t =>
        String(t).slice(0, 13) === horaActual
    )

    const estado = estadoClima(
        c.weather_code,
        Number(c.is_day) === 1
    )

    const dias = d.time.map((fecha, i) => ({
        fecha,

        estado: estadoClima(
            valorArray(d, 'weather_code', i)
        ),

        max: valorArray(
            d, 'temperature_2m_max', i
        ),

        min: valorArray(
            d, 'temperature_2m_min', i
        ),

        lluvia: valorArray(
            d,
            'precipitation_probability_max',
            i
        ),

        precipitacion: valorArray(
            d, 'precipitation_sum', i
        ),

        viento: valorArray(
            d, 'wind_speed_10m_max', i
        ),

        rafagas: valorArray(
            d, 'wind_gusts_10m_max', i
        ),

        uv: valorArray(
            d, 'uv_index_max', i
        ),

        amanecer: horaCorta(
            valorArray(d, 'sunrise', i)
        ),

        atardecer: horaCorta(
            valorArray(d, 'sunset', i)
        )
    }))

    const horas = h.time.map((fecha, i) => ({
        fecha,

        hora: horaCorta(fecha),

        temperatura: valorArray(
            h, 'temperature_2m', i
        ),

        sensacion: valorArray(
            h, 'apparent_temperature', i
        ),

        lluvia: valorArray(
            h,
            'precipitation_probability',
            i
        ),

        viento: valorArray(
            h, 'wind_speed_10m', i
        ),

        estado: estadoClima(
            valorArray(h, 'weather_code', i)
        )
    }))

    const visibilidad = numero(
        valorArray(h, 'visibility', horaIndex)
    )

    return {
        proveedor: 'Open-Meteo',

        lugar,

        timezone: data.timezone || lugar.timezone,

        fechaActual,

        hora: c.time,

        dia: Number(c.is_day) === 1,

        estado,

        temperatura: c.temperature_2m,

        sensacion: c.apparent_temperature,

        humedad: c.relative_humidity_2m,

        viento: c.wind_speed_10m,

        rafagas: c.wind_gusts_10m,

        direccion: direccionViento(
            c.wind_direction_10m
        ),

        presion: c.surface_pressure,

        nubosidad: c.cloud_cover,

        precipitacion: c.precipitation,

        lluvia: valorArray(
            h,
            'precipitation_probability',
            horaIndex
        ),

        uv: valorArray(
            h, 'uv_index', horaIndex
        ),

        visibilidad: visibilidad === null
            ? null
            : visibilidad / 1000,

        dias,

        horas
    }
}

// ============================================================
// 🔄 WTTR.IN — RESPALDO
// ============================================================

function estadoWttr(codigo) {
    const n = Number(codigo)

    if (n === 113) {
        return estadoClima(0)
    }

    if (n === 116) {
        return estadoClima(2)
    }

    if ([119, 122].includes(n)) {
        return estadoClima(3)
    }

    if ([143, 248, 260].includes(n)) {
        return estadoClima(45)
    }

    if (
        [200, 386, 389, 392, 395].includes(n)
    ) {
        return estadoClima(95)
    }

    if (
        [
            179, 182, 185, 227, 230,
            320, 323, 326, 329, 332,
            335, 338, 350, 368, 371,
            374, 377
        ].includes(n)
    ) {
        return estadoClima(71)
    }

    if (
        [
            176, 263, 266, 281, 284,
            293, 296, 299, 302, 305,
            308, 311, 314, 317, 353,
            356, 359, 362, 365
        ].includes(n)
    ) {
        return estadoClima(61)
    }

    return estadoClima(-1)
}

function primerValor(obj, campo) {
    if (
        obj &&
        Array.isArray(obj[campo]) &&
        obj[campo][0]
    ) {
        return obj[campo][0].value || ''
    }

    return ''
}

async function consultarWttr(ciudad) {
    const consulta = ciudad.includes(',')
        ? ciudad
        : `${ciudad}, Uruguay`

    const url =
        `https://wttr.in/${encodeURIComponent(consulta)}`

    const data = await getJSON(
        url,
        {
            format: 'j1',
            lang: 'es'
        }
    )

    if (
        !Array.isArray(data.current_condition) ||
        !data.current_condition[0]
    ) {
        throw new Error('INVALID_WTTR_RESPONSE')
    }

    const c = data.current_condition[0]

    const area =
        Array.isArray(data.nearest_area)
            ? data.nearest_area[0] || {}
            : {}

    const weather = Array.isArray(data.weather)
        ? data.weather
        : []

    const dias = weather.map(d => {
        const horas = Array.isArray(d.hourly)
            ? d.hourly
            : []

        const medio = horas[4] || horas[0] || {}

        const astro = Array.isArray(d.astronomy)
            ? d.astronomy[0] || {}
            : {}

        const lluvias = horas
            .map(h => numero(h.chanceofrain))
            .filter(n => n !== null)

        return {
            fecha: d.date,

            estado: estadoWttr(medio.weatherCode),

            max: d.maxtempC,

            min: d.mintempC,

            lluvia: lluvias.length
                ? Math.max(...lluvias)
                : null,

            precipitacion: null,

            viento: null,

            rafagas: null,

            uv: d.uvIndex,

            amanecer: astro.sunrise || 'N/D',

            atardecer: astro.sunset || 'N/D'
        }
    })

    const horas = []

    for (const d of weather) {
        const lista = Array.isArray(d.hourly)
            ? d.hourly
            : []

        for (const h of lista) {
            const tiempo = String(
                h.time || '0'
            ).padStart(4, '0')

            const hora =
                `${tiempo.slice(0, 2)}:${tiempo.slice(2)}`

            horas.push({
                fecha: `${d.date}T${hora}`,
                hora,
                temperatura: h.tempC,
                sensacion: h.FeelsLikeC,
                lluvia: h.chanceofrain,
                viento: h.windspeedKmph,
                estado: estadoWttr(h.weatherCode)
            })
        }
    }

    const fechaLocal = String(
        c.localObsDateTime || ''
    )

    const fechaActual =
        fechaLocal.slice(0, 10) ||
        (dias[0] ? dias[0].fecha : '')

    const estado = estadoWttr(c.weatherCode)

    return {
        proveedor: 'Wttr.in',

        lugar: {
            nombre:
                primerValor(area, 'areaName') ||
                ciudad,

            region:
                primerValor(area, 'region'),

            pais:
                primerValor(area, 'country'),

            lat: numero(area.latitude),

            lon: numero(area.longitude)
        },

        timezone: '',

        fechaActual,

        hora: fechaLocal || 'N/D',

        dia: null,

        estado,

        temperatura: c.temp_C,

        sensacion: c.FeelsLikeC,

        humedad: c.humidity,

        viento: c.windspeedKmph,

        rafagas: null,

        direccion: c.winddir16Point || 'N/D',

        presion: c.pressure,

        nubosidad: c.cloudcover,

        precipitacion: c.precipMM,

        lluvia: null,

        uv: c.uvIndex,

        visibilidad: c.visibility,

        dias,

        horas
    }
}

// ============================================================
// 🌐 PROVEEDORES + CACHÉ
// ============================================================

async function obtenerClima(ciudad) {
    const key = claveTexto(ciudad)

    const guardado = obtenerCache(key)

    if (guardado) {
        console.log('[CLIMA] Respuesta desde caché.')
        return guardado
    }

    let data

    try {
        console.log('[CLIMA] Consultando Open-Meteo.')

        data = await consultarOpenMeteo(ciudad)

    } catch (error) {
        console.log(
            '[CLIMA] Open-Meteo:',
            error.response
                ? `HTTP ${error.response.status}`
                : error.code || error.message
        )

        if (error.message === 'CITY_NOT_FOUND') {
            throw error
        }

        console.log('[CLIMA] Consultando Wttr.in.')

        data = await consultarWttr(ciudad)
    }

    guardarCache(key, data)

    console.log(
        `[CLIMA] Proveedor: ${data.proveedor}`
    )

    return data
}

// ============================================================
// 🎨 TEMAS VISUALES
// ============================================================

function obtenerTema(data) {
    if (data.dia === false) {
        return {
            top: '#080F28',
            bottom: '#233B68',
            accent: '#B9D5FF'
        }
    }

    switch (data.estado.tipo) {
        case 'sun':
            return {
                top: '#1269C7',
                bottom: '#47B5E9',
                accent: '#FFE083'
            }

        case 'rain':
            return {
                top: '#182D48',
                bottom: '#456987',
                accent: '#A9D9FF'
            }

        case 'storm':
            return {
                top: '#18172E',
                bottom: '#4C416D',
                accent: '#FFD76B'
            }

        case 'snow':
            return {
                top: '#305C80',
                bottom: '#86B5CF',
                accent: '#E1F5FF'
            }

        case 'fog':
            return {
                top: '#435467',
                bottom: '#8797A6',
                accent: '#DDE7EF'
            }

        default:
            return {
                top: '#163D69',
                bottom: '#527FA9',
                accent: '#D3E8FF'
            }
    }
}

// ============================================================
// 🖌️ UTILIDADES CANVAS
// ============================================================

function rounded(ctx, x, y, w, h, r) {
    const radio = Math.min(r, w / 2, h / 2)

    ctx.beginPath()

    ctx.moveTo(x + radio, y)

    ctx.arcTo(x + w, y, x + w, y + h, radio)
    ctx.arcTo(x + w, y + h, x, y + h, radio)
    ctx.arcTo(x, y + h, x, y, radio)
    ctx.arcTo(x, y, x + w, y, radio)

    ctx.closePath()
}

function panel(ctx, x, y, w, h) {
    rounded(ctx, x, y, w, h, 24)

    ctx.fillStyle = 'rgba(255,255,255,0.12)'
    ctx.fill()

    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    ctx.lineWidth = 1.5
    ctx.stroke()
}

function escribir(
    ctx,
    texto,
    x,
    y,
    size = 30,
    color = '#FFFFFF',
    bold = false,
    align = 'left',
    maxWidth = 0
) {
    ctx.save()

    ctx.font =
        `${bold ? 'bold' : 'normal'} ${size}px sans-serif`

    ctx.fillStyle = color

    ctx.textAlign = align

    ctx.textBaseline = 'middle'

    if (maxWidth > 0) {
        ctx.fillText(
            String(texto),
            x,
            y,
            maxWidth
        )
    } else {
        ctx.fillText(String(texto), x, y)
    }

    ctx.restore()
}

// ============================================================
// ☀️ ICONOS DIBUJADOS LOCALMENTE
// ============================================================

function dibujarSol(ctx, x, y, r) {
    ctx.save()

    ctx.strokeStyle = '#FFD96A'
    ctx.lineWidth = r * 0.14
    ctx.lineCap = 'round'

    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4

        ctx.beginPath()

        ctx.moveTo(
            x + Math.cos(a) * r * 1.3,
            y + Math.sin(a) * r * 1.3
        )

        ctx.lineTo(
            x + Math.cos(a) * r * 1.65,
            y + Math.sin(a) * r * 1.65
        )

        ctx.stroke()
    }

    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)

    ctx.fillStyle = '#FFD96A'
    ctx.fill()

    ctx.restore()
}

function dibujarNube(ctx, x, y, s) {
    ctx.save()

    ctx.fillStyle = '#E5EFF9'

    const circulos = [
        [-0.65, 0.12, 0.48],
        [-0.18, -0.2, 0.67],
        [0.48, -0.02, 0.53],
        [0.88, 0.19, 0.36]
    ]

    for (const [dx, dy, r] of circulos) {
        ctx.beginPath()

        ctx.arc(
            x + dx * s,
            y + dy * s,
            r * s,
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    rounded(
        ctx,
        x - s,
        y + s * 0.1,
        s * 2.2,
        s * 0.48,
        s * 0.2
    )

    ctx.fill()

    ctx.restore()
}

function dibujarIcono(ctx, tipo, x, y, size) {
    const s = size / 3.2

    ctx.save()

    if (tipo === 'sun') {
        dibujarSol(ctx, x, y, s * 0.85)

    } else if (tipo === 'moon') {
        ctx.fillStyle = '#FFF0B8'

        ctx.beginPath()
        ctx.arc(x, y, s, 0, Math.PI * 2)

        ctx.arc(
            x + s * 0.48,
            y - s * 0.35,
            s * 0.82,
            0,
            Math.PI * 2,
            true
        )

        ctx.fill('evenodd')

    } else if (tipo === 'partly') {
        dibujarSol(
            ctx,
            x + s * 0.5,
            y - s * 0.6,
            s * 0.65
        )

        dibujarNube(
            ctx,
            x - s * 0.25,
            y + s * 0.3,
            s
        )

    } else {
        dibujarNube(
            ctx,
            x,
            y - s * 0.2,
            s
        )

        if (
            tipo === 'rain' ||
            tipo === 'storm'
        ) {
            ctx.strokeStyle = '#80C9FF'
            ctx.lineWidth = s * 0.12
            ctx.lineCap = 'round'

            for (let i = -1; i <= 1; i++) {
                ctx.beginPath()

                ctx.moveTo(
                    x + i * s * 0.6,
                    y + s * 0.55
                )

                ctx.lineTo(
                    x + i * s * 0.6 - s * 0.18,
                    y + s * 1.02
                )

                ctx.stroke()
            }
        }

        if (tipo === 'storm') {
            ctx.fillStyle = '#FFD85A'

            ctx.beginPath()

            ctx.moveTo(x, y + s * 0.25)

            ctx.lineTo(
                x + s * 0.55,
                y + s * 0.25
            )

            ctx.lineTo(
                x + s * 0.15,
                y + s * 0.85
            )

            ctx.lineTo(
                x + s * 0.48,
                y + s * 0.85
            )

            ctx.lineTo(
                x - s * 0.2,
                y + s * 1.5
            )

            ctx.lineTo(
                x,
                y + s * 0.85
            )

            ctx.lineTo(
                x - s * 0.3,
                y + s * 0.85
            )

            ctx.closePath()
            ctx.fill()
        }

        if (tipo === 'snow') {
            ctx.strokeStyle = '#FFFFFF'
            ctx.lineWidth = s * 0.08

            for (let i = -1; i <= 1; i++) {
                const sx = x + i * s * 0.65
                const sy = y + s * 0.9

                for (let a = 0; a < 3; a++) {
                    const ang = a * Math.PI / 3

                    ctx.beginPath()

                    ctx.moveTo(
                        sx - Math.cos(ang) * s * 0.22,
                        sy - Math.sin(ang) * s * 0.22
                    )

                    ctx.lineTo(
                        sx + Math.cos(ang) * s * 0.22,
                        sy + Math.sin(ang) * s * 0.22
                    )

                    ctx.stroke()
                }
            }
        }

        if (tipo === 'fog') {
            ctx.strokeStyle = '#D6E2EE'
            ctx.lineWidth = s * 0.12
            ctx.lineCap = 'round'

            for (let i = 0; i < 3; i++) {
                ctx.beginPath()

                ctx.moveTo(
                    x - s,
                    y + s * (0.65 + i * 0.25)
                )

                ctx.lineTo(
                    x + s,
                    y + s * (0.65 + i * 0.25)
                )

                ctx.stroke()
            }
        }
    }

    ctx.restore()
}

// ============================================================
// 🕒 HORA LOCAL
// ============================================================

function obtenerHoraLocal(data) {
    if (data.timezone) {
        try {
            return new Intl.DateTimeFormat(
                'es-UY',
                {
                    timeZone: data.timezone,
                    dateStyle: 'short',
                    timeStyle: 'short',
                    hour12: false
                }
            ).format(new Date())

        } catch {}
    }

    return data.hora || 'N/D'
}

function ubicacion(data) {
    return [...new Set([
        data.lugar.nombre,
        data.lugar.region,
        data.lugar.pais
    ].filter(Boolean))].join(', ')
}

// ============================================================
// 🎨 CREAR FONDO
// ============================================================

function crearFondo(data, height) {
    const canvas = createCanvas(
        CONFIG.width,
        height
    )

    const ctx = canvas.getContext('2d')

    const tema = obtenerTema(data)

    const gradient = ctx.createLinearGradient(
        0, 0, 1000, height
    )

    gradient.addColorStop(0, tema.top)
    gradient.addColorStop(1, tema.bottom)

    ctx.fillStyle = gradient

    ctx.fillRect(
        0, 0, CONFIG.width, height
    )

    ctx.fillStyle = 'rgba(255,255,255,0.045)'

    ctx.beginPath()
    ctx.arc(930, 50, 280, 0, Math.PI * 2)
    ctx.fill()

    ctx.beginPath()
    ctx.arc(20, height - 60, 220, 0, Math.PI * 2)
    ctx.fill()

    return {
        canvas,
        ctx,
        tema
    }
}

// ============================================================
// 📊 TARJETA DE DATOS
// ============================================================

function dibujarDato(
    ctx,
    x,
    y,
    w,
    h,
    titulo,
    valor
) {
    panel(ctx, x, y, w, h)

    escribir(
        ctx,
        titulo,
        x + 20,
        y + 27,
        22,
        '#D5E5F5',
        false,
        'left',
        w - 40
    )

    escribir(
        ctx,
        valor,
        x + 20,
        y + 65,
        33,
        '#FFFFFF',
        true,
        'left',
        w - 40
    )
}

// ============================================================
// 🖼️ TARJETA DEL CLIMA ACTUAL
// ============================================================

function tarjetaActual(data) {
    const { canvas, ctx, tema } =
        crearFondo(data, 1080)

    const hoy = data.dias[0] || {}

    escribir(
        ctx,
        'CLIMA ULTRA',
        45, 42, 23,
        tema.accent,
        true
    )

    escribir(
        ctx,
        data.lugar.nombre,
        45, 100, 55,
        '#FFFFFF',
        true,
        'left',
        900
    )

    escribir(
        ctx,
        [
            data.lugar.region,
            data.lugar.pais
        ].filter(Boolean).join(', '),
        45, 151, 25,
        '#D5E5F5',
        false,
        'left',
        900
    )

    escribir(
        ctx,
        obtenerHoraLocal(data),
        45, 190, 22,
        '#D5E5F5'
    )

    escribir(
        ctx,
        formato(data.temperatura, '°'),
        45, 285, 125,
        '#FFFFFF',
        true
    )

    escribir(
        ctx,
        data.estado.texto,
        48, 374, 34,
        '#FFFFFF',
        true,
        'left',
        600
    )

    escribir(
        ctx,
        `Sensación: ${formato(data.sensacion, '°C')}`,
        48, 417, 27,
        '#D5E5F5'
    )

    dibujarIcono(
        ctx,
        data.estado.tipo,
        795, 285, 280
    )

    const datos = [
        ['HUMEDAD', formato(data.humedad, '%')],
        ['VIENTO', formato(data.viento, ' km/h')],
        ['PROB. LLUVIA', formato(data.lluvia, '%')],

        ['PRESIÓN', formato(data.presion, ' hPa')],
        ['ÍNDICE UV', formato(data.uv, '', 1)],
        ['VISIBILIDAD', formato(data.visibilidad, ' km', 1)]
    ]

    datos.forEach((d, i) => {
        const col = i % 3
        const row = Math.floor(i / 3)

        dibujarDato(
            ctx,
            40 + col * 310,
            460 + row * 112,
            300,
            100,
            d[0],
            d[1]
        )
    })

    panel(ctx, 40, 695, 920, 82)

    escribir(
        ctx,
        `Amanecer: ${hoy.amanecer || 'N/D'}`,
        65, 735, 25
    )

    escribir(
        ctx,
        `Atardecer: ${hoy.atardecer || 'N/D'}`,
        935, 735, 25,
        '#FFFFFF',
        false,
        'right'
    )

    escribir(
        ctx,
        'PRÓXIMOS DÍAS',
        45, 813, 25,
        '#FFFFFF',
        true
    )

    const proximos = data.dias.slice(1, 6)

    proximos.forEach((d, i) => {
        const x = 40 + i * 185

        panel(ctx, x, 845, 175, 175)

        escribir(
            ctx,
            nombreDia(d.fecha),
            x + 87, 870, 23,
            '#D5E5F5',
            true,
            'center'
        )

        dibujarIcono(
            ctx,
            d.estado.tipo,
            x + 87, 925, 85
        )

        escribir(
            ctx,
            `${formato(d.max, '°')} / ${formato(d.min, '°')}`,
            x + 87, 985, 25,
            '#FFFFFF',
            true,
            'center',
            155
        )
    })

    escribir(
        ctx,
        CONFIG.botname,
        45, 1052, 19,
        '#D5E5F5',
        true
    )

    escribir(
        ctx,
        data.proveedor,
        955, 1052, 19,
        '#D5E5F5',
        false,
        'right'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📅 TARJETA DE PRONÓSTICO
// ============================================================

function tarjetaPronostico(data, dias, titulo) {
    const height = 240 + dias.length * 120

    const { canvas, ctx, tema } =
        crearFondo(data, height)

    escribir(
        ctx,
        titulo,
        45, 48, 30,
        tema.accent,
        true,
        'left',
        910
    )

    escribir(
        ctx,
        data.lugar.nombre,
        45, 105, 50,
        '#FFFFFF',
        true,
        'left',
        910
    )

    escribir(
        ctx,
        ubicacion(data),
        45, 153, 23,
        '#D5E5F5',
        false,
        'left',
        910
    )

    dias.forEach((d, i) => {
        const y = 185 + i * 120

        panel(ctx, 40, y, 920, 108)

        escribir(
            ctx,
            nombreDia(d.fecha),
            65, y + 32, 27,
            '#FFFFFF',
            true
        )

        escribir(
            ctx,
            d.fecha.slice(5),
            65, y + 72, 21,
            '#D5E5F5'
        )

        dibujarIcono(
            ctx,
            d.estado.tipo,
            245, y + 50, 95
        )

        escribir(
            ctx,
            d.estado.texto,
            320, y + 32, 25,
            '#FFFFFF',
            true,
            'left',
            330
        )

        escribir(
            ctx,
            `Lluvia: ${formato(d.lluvia, '%')}`,
            320, y + 72, 22,
            '#D5E5F5'
        )

        escribir(
            ctx,
            formato(d.max, '°'),
            805, y + 50, 38,
            '#FFFFFF',
            true,
            'right'
        )

        escribir(
            ctx,
            formato(d.min, '°'),
            930, y + 50, 32,
            '#BBD6F0',
            false,
            'right'
        )
    })

    escribir(
        ctx,
        `${CONFIG.botname} | ${data.proveedor}`,
        45, height - 24, 20,
        '#D5E5F5'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 🕒 TARJETA POR HORAS
// ============================================================

function tarjetaHoras(data, horas) {
    const height = 240 + horas.length * 88

    const { canvas, ctx, tema } =
        crearFondo(data, height)

    escribir(
        ctx,
        'PRONÓSTICO POR HORAS',
        45, 48, 30,
        tema.accent,
        true
    )

    escribir(
        ctx,
        data.lugar.nombre,
        45, 105, 50,
        '#FFFFFF',
        true,
        'left',
        910
    )

    escribir(
        ctx,
        data.fechaActual,
        45, 153, 24,
        '#D5E5F5'
    )

    horas.forEach((h, i) => {
        const y = 185 + i * 88

        panel(ctx, 40, y, 920, 78)

        escribir(
            ctx,
            h.hora,
            65, y + 39, 28,
            '#FFFFFF',
            true
        )

        dibujarIcono(
            ctx,
            h.estado.tipo,
            240, y + 36, 72
        )

        escribir(
            ctx,
            h.estado.texto,
            305, y + 39, 24,
            '#FFFFFF',
            false,
            'left',
            350
        )

        escribir(
            ctx,
            formato(h.temperatura, '°C'),
            790, y + 39, 29,
            '#FFFFFF',
            true,
            'right'
        )

        escribir(
            ctx,
            formato(h.lluvia, '%'),
            930, y + 39, 25,
            '#BBD6F0',
            false,
            'right'
        )
    })

    escribir(
        ctx,
        `${CONFIG.botname} | ${data.proveedor}`,
        45, height - 24, 20,
        '#D5E5F5'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📝 MENSAJE DEL CLIMA ACTUAL
// ============================================================

function textoActual(data) {
    const hoy = data.dias[0] || {}

    return `
╭━━━〔 ${data.estado.emoji} *CLIMA ULTRA* 〕━━━⬣
┃
┃ 📍 *${ubicacion(data)}*
┃ 🕒 ${obtenerHoraLocal(data)}
┃
┣━━━〔 🌡️ TEMPERATURA 〕━━━⬣
┃
┃ 🌡️ Actual: ${formato(data.temperatura, '°C')}
┃ 🥵 Sensación: ${formato(data.sensacion, '°C')}
┃ 🔺 Máxima: ${formato(hoy.max, '°C')}
┃ 🔻 Mínima: ${formato(hoy.min, '°C')}
┃ ${data.estado.emoji} ${data.estado.texto}
┃
┣━━━〔 🌦️ CONDICIONES 〕━━━⬣
┃
┃ 💧 Humedad: ${formato(data.humedad, '%')}
┃ 💨 Viento: ${formato(data.viento, ' km/h')}
┃ 🌬️ Ráfagas: ${formato(data.rafagas, ' km/h')}
┃ 🧭 Dirección: ${data.direccion}
┃ 🌧️ Prob. lluvia: ${formato(data.lluvia, '%')}
┃ ☔ Precipitación: ${formato(data.precipitacion, ' mm', 1)}
┃ ☁️ Nubosidad: ${formato(data.nubosidad, '%')}
┃ 👁️ Visibilidad: ${formato(data.visibilidad, ' km', 1)}
┃ 🔆 Índice UV: ${formato(data.uv, '', 1)}
┃ 📊 Presión: ${formato(data.presion, ' hPa')}
┃
┣━━━〔 🌅 SOL 〕━━━⬣
┃
┃ 🌅 Amanecer: ${hoy.amanecer || 'N/D'}
┃ 🌇 Atardecer: ${hoy.atardecer || 'N/D'}
┃
┣━━━〔 🌎 INFORMACIÓN 〕━━━⬣
┃
┃ 📡 Fuente: ${data.proveedor}
┃ 🌐 Lat: ${formato(data.lugar.lat, '', 4)}
┃ 🌐 Lon: ${formato(data.lugar.lon, '', 4)}
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣
`.trim()
}

// ============================================================
// 📅 MENSAJE DE PRONÓSTICO
// ============================================================

function textoPronostico(data, dias, titulo) {
    const lista = dias.map(d => `
${d.estado.emoji} *${nombreDia(d.fecha)} ${d.fecha}*
🌡️ Máx: ${formato(d.max, '°C')}
❄️ Mín: ${formato(d.min, '°C')}
🌧️ Prob. lluvia: ${formato(d.lluvia, '%')}
☔ Precipitación: ${formato(d.precipitacion, ' mm', 1)}
💨 Viento máx: ${formato(d.viento, ' km/h')}
🔆 UV máximo: ${formato(d.uv, '', 1)}
🌤️ ${d.estado.texto}
`.trim()).join('\n\n')

    return `
╭━━━〔 📅 *${titulo}* 〕━━━⬣
┃ 📍 ${ubicacion(data)}
┃ 📡 ${data.proveedor}
╰━━━━━━━━━━━━━━━━━━⬣

${lista}

━━━━━━━━━━━━━━━━━━
🤖 *${CONFIG.botname}*
`.trim()
}

// ============================================================
// 🕒 MENSAJE POR HORAS
// ============================================================

function textoHoras(data, horas) {
    const lista = horas.map(h =>
        `${h.estado.emoji} *${h.hora}* — ` +
        `${formato(h.temperatura, '°C')} | ` +
        `Lluvia: ${formato(h.lluvia, '%')}`
    ).join('\n')

    return `
╭━━━〔 🕒 *CLIMA POR HORAS* 〕━━━⬣
┃ 📍 ${ubicacion(data)}
┃ 📅 ${data.fechaActual}
┃ 📡 ${data.proveedor}
╰━━━━━━━━━━━━━━━━━━⬣

${lista}

━━━━━━━━━━━━━━━━━━
🤖 *${CONFIG.botname}*
`.trim()
}

// ============================================================
// 📤 ENVIAR TARJETA
// ============================================================

async function enviarTarjeta(
    conn,
    m,
    generar,
    texto
) {
    let imagen

    try {
        imagen = generar()

        if (
            !Buffer.isBuffer(imagen) ||
            !imagen.length
        ) {
            throw new Error('INVALID_CANVAS')
        }

    } catch (error) {
        console.log(
            '[CLIMA] Canvas:',
            error.message
        )

        return conn.reply(
            m.chat,
            texto,
            m
        )
    }

    await conn.sendMessage(
        m.chat,
        {
            image: imagen,
            caption: texto
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// 📋 MENÚ
// ============================================================

function menu(prefix) {
    return `
╭━━━〔 🌦️ *CLIMA ULTRA* 〕━━━⬣
┃
┃ 🤖 ${CONFIG.botname}
┃ 🌎 Información meteorológica
┃
┣━━━〔 COMANDOS 〕━━━⬣
┃
┃ 🌤️ ${prefix}clima Mercedes
┃ ☀️ ${prefix}tiempo Montevideo
┃ 📅 ${prefix}pronostico Mercedes
┃ 🕒 ${prefix}climahoy Mercedes
┃ 🌅 ${prefix}climamanana Mercedes
┃
┣━━━〔 OTROS PAÍSES 〕━━━⬣
┃
┃ 🇺🇾 ${prefix}clima Mercedes, Uruguay
┃ 🇦🇷 ${prefix}clima Mercedes, Argentina
┃ 🇧🇷 ${prefix}clima São Paulo, Brasil
┃ 🇪🇸 ${prefix}clima Madrid, España
┃ 🇲🇽 ${prefix}clima Cancún, México
┃
┣━━━〔 CARACTERÍSTICAS 〕━━━⬣
┃
┃ 🎨 Tarjetas personalizadas
┃ 📅 Pronóstico de hasta 7 días
┃ 🌐 Proveedores de respaldo
┃ ♾️ Sin cooldown
┃ 👥 Solo grupos
┃
╰━━━〔 WHATSAPP-BOT 〕━━━⬣
`.trim()
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    text = '',
    args = [],
    usedPrefix = '.',
    command = 'clima'
}) => {
    if (!m.isGroup) return

    const ciudad = normalizar(
        text || args.join(' ')
    )

    const comando = String(
        command
    ).toLowerCase()

    if (
        !ciudad ||
        /^(menu|menú|ayuda)$/i.test(ciudad)
    ) {
        return conn.reply(
            m.chat,
            menu(usedPrefix),
            m
        )
    }

    if (ciudad.length > CONFIG.maxCityLength) {
        return conn.reply(
            m.chat,
            '⚠️ El nombre de la ciudad es demasiado largo.',
            m
        )
    }

    const sender = m.sender

    if (processing.has(sender)) {
        return
    }

    if (processing.size >= CONFIG.maxConcurrent) {
        return react(conn, m, '⏳')
    }

    processing.add(sender)

    try {
        await react(conn, m, '🌤️')

        const data = await obtenerClima(ciudad)

        // ====================================================
        // 📅 PRONÓSTICO
        // ====================================================

        if (
            /^(pronostico|pronóstico|forecast)$/i
                .test(comando)
        ) {
            const dias = data.dias.slice(0, 7)

            if (!dias.length) {
                throw new Error('NO_FORECAST')
            }

            const titulo =
                `PRONÓSTICO DE ${dias.length} DÍAS`

            await enviarTarjeta(
                conn,
                m,

                () => tarjetaPronostico(
                    data,
                    dias,
                    titulo
                ),

                textoPronostico(
                    data,
                    dias,
                    titulo
                )
            )

        // ====================================================
        // 🌅 CLIMA DE MAÑANA
        // ====================================================

        } else if (
            /^(climamanana|climamañana)$/i
                .test(comando)
        ) {
            const manana = data.dias[1]

            if (!manana) {
                throw new Error('NO_FORECAST')
            }

            const dias = [manana]

            await enviarTarjeta(
                conn,
                m,

                () => tarjetaPronostico(
                    data,
                    dias,
                    'CLIMA DE MAÑANA'
                ),

                textoPronostico(
                    data,
                    dias,
                    'CLIMA DE MAÑANA'
                )
            )

        // ====================================================
        // 🕒 CLIMA POR HORAS
        // ====================================================

        } else if (
            /^(climahoy|climahoras)$/i
                .test(comando)
        ) {
            let horas = data.horas.filter(h =>
                String(h.fecha).startsWith(
                    data.fechaActual
                )
            )

            // Mostrar intervalos de 3 horas.

            horas = horas.filter(h =>
                Number(h.hora.split(':')[0]) % 3 === 0
            ).slice(0, 8)

            if (!horas.length) {
                throw new Error('NO_FORECAST')
            }

            await enviarTarjeta(
                conn,
                m,

                () => tarjetaHoras(
                    data,
                    horas
                ),

                textoHoras(
                    data,
                    horas
                )
            )

        // ====================================================
        // 🌦️ CLIMA ACTUAL
        // ====================================================

        } else {
            await enviarTarjeta(
                conn,
                m,

                () => tarjetaActual(data),

                textoActual(data)
            )
        }

        await react(conn, m, '✅')

    } catch (error) {
        console.error(
            '[CLIMA] ERROR:',
            error.response
                ? `HTTP ${error.response.status}`
                : error.code || error.message
        )

        if (
            error.output &&
            error.output.statusCode === 428
        ) {
            return
        }

        await react(conn, m, '❌')

        let mensaje =
            '❌ No se pudo consultar el clima.'

        if (error.message === 'CITY_NOT_FOUND') {
            mensaje =
                '📍 No encontré esa ciudad.\n\n' +
                `Probá: ${usedPrefix}clima Mercedes, Uruguay`

        } else if (
            error.message === 'NO_FORECAST'
        ) {
            mensaje =
                '⚠️ El pronóstico solicitado no está disponible.'
        }

        await conn.reply(
            m.chat,
            mensaje,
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
    'clima <ciudad>',
    'tiempo <ciudad>',
    'pronostico <ciudad>',
    'climahoy <ciudad>',
    'climamanana <ciudad>'
]

handler.tags = ['información']

handler.command =
    /^(clima|tiempo|pronostico|pronóstico|forecast|climahoy|climahoras|climamanana|climamañana)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
