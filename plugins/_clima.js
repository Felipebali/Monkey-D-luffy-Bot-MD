/**
 * 📂 plugins/clima.js
 * 🤖 WHATSAPP-BOT — CLIMA V2.0 SMART WEATHER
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
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { LRUCache } from 'lru-cache'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    botname: 'WhatsApp-Bot',
    timeout: 9500,
    cacheTTL: 5 * 60 * 1000,
    maxConcurrent: 3,
    maxPendientes: 30,
    maxCityLength: 100,
    defaultCountry: 'UY',
    width: 1000,
    height: 1120
}
const KEY = Symbol.for('whatsapp-bot.clima.v20')
if (!globalThis[KEY]) {
    globalThis[KEY] = {
        geo: new LRUCache({ max: 600, ttl: 24 * 3600000 }),
        clima: new LRUCache({ max: 180, ttl: CONFIG.cacheTTL }),
        respaldo: new LRUCache({ max: 360, ttl: 35 * 60000 }),
        imagenes: new LRUCache({ max: 50, maxSize: 16 * 1024 * 1024,
            sizeCalculation: buffer => buffer.length, ttl: CONFIG.cacheTTL }),
        inFlight: new Map(), processing: new Set(),
        cola: [], enCurso: 0, fuentes: null
    }
}
const mem = globalThis[KEY]
const processing = mem.processing
const require = createRequire(import.meta.url)

function cargarFuentes() {
    if (mem.fuentes) return mem.fuentes
    const resultado = { roboto: false, emoji: false }
    try {
        const base = path.dirname(require.resolve('@fontsource/roboto/package.json'))
        for (const peso of [400, 500, 700]) {
            const archivo = path.join(base, 'files', 'roboto-latin-' + peso + '-normal.woff2')
            if (fs.existsSync(archivo) && GlobalFonts.registerFromPath(archivo, 'Clima Roboto')) resultado.roboto = true
        }
    } catch {}
    for (const archivo of [path.resolve('fonts/NotoColorEmoji.ttf'),
        path.resolve('assets/fonts/NotoColorEmoji.ttf'),
        path.resolve('media/fonts/NotoColorEmoji.ttf'),
        '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf']) {
        try {
            if (fs.existsSync(archivo) && GlobalFonts.registerFromPath(archivo, 'Clima Emoji')) {
                resultado.emoji = true
                break
            }
        } catch {}
    }
    mem.fuentes = resultado
    return resultado
}
function familiaFuente() {
    const fuente = cargarFuentes()
    return [fuente.roboto ? '"Clima Roboto"' : '', '"DejaVu Sans"', 'Arial',
        fuente.emoji ? '"Clima Emoji"' : '', 'sans-serif'].filter(Boolean).join(', ')
}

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

    if (!dia && (tipo === 'sun' || tipo === 'partly')) {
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
// CACHÉ, CONSULTAS COMPARTIDAS Y COLA
// ============================================================
function claveConsulta(texto) {
    return normalizar(texto).toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/\s*,\s*/g, ',')
}
function compartir(key, fn) {
    const existente = mem.inFlight.get(key)
    if (existente) return existente
    const tarea = Promise.resolve().then(fn).finally(() => {
        if (mem.inFlight.get(key) === tarea) mem.inFlight.delete(key)
    })
    mem.inFlight.set(key, tarea)
    return tarea
}
function encolar(fn) {
    if (mem.cola.length >= CONFIG.maxPendientes) return Promise.reject(Error('QUEUE_FULL'))
    return new Promise((resolve, reject) => {
        mem.cola.push({ fn, resolve, reject })
        avanzarCola()
    })
}
function avanzarCola() {
    while (mem.enCurso < CONFIG.maxConcurrent && mem.cola.length) {
        const trabajo = mem.cola.shift()
        mem.enCurso++
        Promise.resolve().then(trabajo.fn).then(trabajo.resolve, trabajo.reject)
            .finally(() => { mem.enCurso--; avanzarCola() })
    }
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

// Reintentar únicamente fallos transitorios. 429 se deriva al proveedor
// de respaldo, sin aumentar la presión sobre el proveedor limitado.
async function getJSON(url, params = {}) {
    for (let intento = 0; intento < 2; intento++) {
        try {
            const response = await axios.get(url, {
                params, timeout: CONFIG.timeout,
                maxContentLength: 4 * 1024 * 1024, maxRedirects: 0,
                headers: { 'User-Agent': 'WhatsApp-Bot/Weather-2.0', Accept: 'application/json' }
            })
            if (!response.data || typeof response.data !== 'object') throw Error('INVALID_RESPONSE')
            return response.data
        } catch (error) {
            const status = Number(error?.response?.status || 0)
            const transitorio = status === 408 || status >= 500 ||
                ['ECONNRESET', 'ECONNABORTED', 'ETIMEDOUT', 'EAI_AGAIN', 'ERR_NETWORK'].includes(error?.code)
            if (!transitorio || intento === 1) throw error
            await sleep(450 + Math.floor(Math.random() * 250))
        }
    }
}

function desglosar(consulta) {
    const partes = consulta.split(',').map(normalizar).filter(Boolean)
    const ciudad = partes.shift() || consulta
    const ultimo = partes.at(-1) || ''
    const countryCode = COUNTRIES[claveTexto(ultimo)] ||
        (/^[a-z]{2}$/i.test(ultimo) ? ultimo.toUpperCase() : '')
    return { ciudad, countryCode, regiones: countryCode ? partes.slice(0, -1) : partes }
}
function coordenadasValidas(lat, lon) {
    return lat !== null && lon !== null && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
}
function distanciaKm(a, b) {
    const rad = n => n * Math.PI / 180
    const dlat = rad(b.lat - a.lat), dlon = rad(b.lon - a.lon)
    const q = Math.sin(dlat / 2) ** 2 +
        Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dlon / 2) ** 2
    return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, q))))
}

async function buscarCiudad(consulta) {
    const key = claveConsulta(consulta)
    const guardado = mem.geo.get(key)
    if (guardado) return guardado
    return compartir('geo:' + key, async () => {
        const { ciudad, countryCode, regiones } = desglosar(consulta)
        const params = { name: ciudad, count: 30, language: 'es', format: 'json' }
        if (countryCode) params.countryCode = countryCode
        const data = await getJSON('https://geocoding-api.open-meteo.com/v1/search', params)
        let resultados = Array.isArray(data.results) ? data.results.filter(r =>
            coordenadasValidas(numero(r.latitude), numero(r.longitude))) : []
        if (countryCode) resultados = resultados.filter(r => r.country_code === countryCode)
        if (regiones.length) resultados = resultados.filter(r => regiones.every(region =>
            [r.country, r.admin1, r.admin2, r.admin3].some(v => claveTexto(v).includes(claveTexto(region)))))
        if (!resultados.length) throw Error('CITY_NOT_FOUND')
        const exactas = resultados.filter(r => claveTexto(r.name) === claveTexto(ciudad))
        const opciones = exactas.length ? exactas : resultados
        // Prioridad a ciudades uruguayas con nombre exacto solo si no hay
        // restricciones geográficas explícitas.
        const local = !countryCode && !regiones.length && exactas.find(r => r.country_code === CONFIG.defaultCountry)
        const elegido = local || opciones[0]
        const lugar = {
            nombre: elegido.name || ciudad, region: elegido.admin1 || '',
            pais: elegido.country || '', paisCode: elegido.country_code || '',
            lat: numero(elegido.latitude), lon: numero(elegido.longitude),
            timezone: elegido.timezone || ''
        }
        mem.geo.set(key, lugar)
        return lugar
    })
}

// ============================================================
// 🌤️ OPEN-METEO — PROVEEDOR PRINCIPAL
// ============================================================

async function consultarOpenMeteo(lugar) {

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
                'is_day',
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
        !Array.isArray(data.hourly.time) ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(data.current.time)) ||
        numero(data.current.temperature_2m) === null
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
        numero(c.is_day) !== 0
    )

    const dias = d.time.slice(0, 7).map((fecha, i) => ({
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

    const horas = h.time.slice(0, 192).map((fecha, i) => ({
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
            valorArray(h, 'weather_code', i),
            numero(valorArray(h, 'is_day', i)) !== 0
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

        dia: numero(c.is_day) === null ? null : Number(c.is_day) === 1,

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

function hora24(texto) {
    const s = String(texto || '').trim()
    const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(s)
    if (!m) return /^\d{2}:\d{2}$/.test(s) ? s : 'N/D'
    const hh = Number(m[1]) % 12 + (m[3].toUpperCase() === 'PM' ? 12 : 0)
    return String(hh).padStart(2, '0') + ':' + m[2]
}

function paisCompatible(country, code) {
    if (!code) return true
    const val = claveTexto(country)
    if (COUNTRIES[val] === code) return true
    try {
        const posibles = ['es', 'en'].map(lang => claveTexto(new Intl.DisplayNames([lang], { type: 'region' }).of(code)))
        return posibles.some(x => x && (val === x || val.startsWith(x)))
    } catch { return false }
}

async function consultarWttr(ciudad, lugar = null) {
    const consulta = lugar ? [...new Set([lugar.nombre, lugar.region, lugar.pais].filter(Boolean))].join(', ') : ciudad
    const raw = await getJSON('https://wttr.in/' + encodeURIComponent(consulta), { format: 'j1', lang: 'es' })
    const data = raw?.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw
    if (!Array.isArray(data.current_condition) || !data.current_condition[0] ||
        numero(data.current_condition[0].temp_C) === null) throw Error('INVALID_WTTR_RESPONSE')
    const c = data.current_condition[0]
    const area = Array.isArray(data.nearest_area) ? data.nearest_area[0] || {} : {}
    const alternativo = {
        nombre: primerValor(area, 'areaName'), region: primerValor(area, 'region'),
        pais: primerValor(area, 'country'), lat: numero(area.latitude), lon: numero(area.longitude)
    }
    if (!alternativo.nombre) throw Error('LOCATION_MISMATCH')
    if (lugar) {
        const tieneCoords = coordenadasValidas(alternativo.lat, alternativo.lon)
        // Wttr puede informar una estación cercana. Rechazar ciudades
        // incompatibles; conservar la ubicación canónica del geocodificador.
        if (tieneCoords) {
            if (distanciaKm(lugar, alternativo) > 60) throw Error('LOCATION_MISMATCH')
            if (alternativo.pais && lugar.paisCode && !paisCompatible(alternativo.pais, lugar.paisCode)) throw Error('LOCATION_MISMATCH')
        } else if (claveTexto(alternativo.nombre) !== claveTexto(lugar.nombre) ||
            !paisCompatible(alternativo.pais, lugar.paisCode)) throw Error('LOCATION_MISMATCH')
    } else {
        const pedido = desglosar(ciudad)
        if (claveTexto(alternativo.nombre) !== claveTexto(pedido.ciudad) ||
            !paisCompatible(alternativo.pais, pedido.countryCode) ||
            !pedido.regiones.every(region => [alternativo.region, alternativo.pais].some(x =>
                claveTexto(x).includes(claveTexto(region))))) throw Error('LOCATION_MISMATCH')
    }

    const weather = Array.isArray(data.weather)
        ? data.weather
        : []

    const dias = weather.slice(0, 7).map(d => {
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

            amanecer: hora24(astro.sunrise),

            atardecer: hora24(astro.sunset)
        }
    })

    const horas = []

    for (const d of weather.slice(0, 7)) {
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

    const hhmm = fechaLocal.match(/(?:T| )(\d{1,2}):(\d{2})/)
    const hh = hhmm ? hora24(hhmm[1].padStart(2, '0') + ':' + hhmm[2] +
        (/\b(?:AM|PM)\b/i.test(fechaLocal) ? ' ' + fechaLocal.match(/\b(?:AM|PM)\b/i)[0] : '')) : ''
    const solar = dias.find(d => d.fecha === fechaActual) || dias[0]
    const dia = hh && solar?.amanecer !== 'N/D' && solar?.atardecer !== 'N/D' && solar
        ? hh >= solar.amanecer && hh < solar.atardecer : null
    let estado = estadoWttr(c.weatherCode)
    if (dia === false && ['sun', 'partly'].includes(estado.tipo)) estado = { ...estado, tipo: 'moon', emoji: '🌙' }

    return {
        proveedor: 'Wttr.in',

        lugar: lugar || alternativo,

        timezone: lugar?.timezone || '',

        fechaActual,

        hora: hh ? fechaActual + 'T' + hh : (fechaLocal || 'N/D'),

        dia,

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
// PROVEEDORES + CACHÉ DE PRONÓSTICOS
// ============================================================
function claveLugar(lugar, consulta) {
    return lugar ? lugar.lat.toFixed(4) + ',' + lugar.lon.toFixed(4) : 'consulta:' + claveConsulta(consulta)
}
function validarPronostico(data) {
    if (!data?.lugar || numero(data.temperatura) === null ||
        !Array.isArray(data.dias) || !Array.isArray(data.horas)) throw Error('INVALID_WEATHER')
    return data
}
async function obtenerClima(ciudad) {
    let lugar = null
    const q = claveConsulta(ciudad)
    try { lugar = await buscarCiudad(ciudad) }
    catch (error) {
        if (error?.message === 'CITY_NOT_FOUND') throw error
        console.warn('[CLIMA V2] Geocoding no disponible:', error?.response?.status || error?.code || error?.message)
        // Un fallo de red no implica que la ciudad no exista. Wttr.in
        // deberá corroborar el nombre y las restricciones indicadas.
    }
    const key = claveLugar(lugar, ciudad)
    const guardado = mem.clima.get(key)
    if (guardado) return { ...guardado, cache: true }
    return compartir('clima:' + key, async () => {
        const segundo = mem.clima.get(key)
        if (segundo) return { ...segundo, cache: true }
        let data, original
        try {
            if (!lugar) throw Error('GEO_UNAVAILABLE')
            data = validarPronostico(await consultarOpenMeteo(lugar))
        } catch (error) {
            original = error
            console.warn('[CLIMA V2] Open-Meteo:', error?.response?.status || error?.code || error?.message)
            try { data = validarPronostico(await consultarWttr(ciudad, lugar)) }
            catch (respaldo) {
                console.warn('[CLIMA V2] Wttr.in:', respaldo?.response?.status || respaldo?.code || respaldo?.message)
                // Datos anteriores solo para la misma consulta/ubicación,
                // con un límite de antigüedad y aviso visible.
                const anterior = mem.respaldo.get(key) || mem.respaldo.get('query:' + q)
                if (anterior && (!lugar || distanciaKm(lugar, anterior.lugar) <= 1)) {
                    return { ...anterior, cache: true, desactualizado: true }
                }
                if (respaldo?.message === 'LOCATION_MISMATCH') throw respaldo
                throw original || respaldo
            }
        }
        data = { ...data, consultado: Date.now(), cache: false, desactualizado: false }
        mem.clima.set(key, data)
        mem.respaldo.set(key, data)
        mem.respaldo.set('query:' + q, data)
        return data
    })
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

function escribir(ctx, texto, x, y, size = 30, color = '#FFFFFF', bold = false, align = 'left', maxWidth = 0) {
    ctx.save()
    const contenido = String(texto ?? 'N/D').replace(/[\u0000-\u001F\u007F]/g, ' ')
    let fontSize = size
    const fuente = () => { ctx.font = (bold ? '700 ' : '400 ') + fontSize + 'px ' + familiaFuente() }
    fuente()
    while (maxWidth > 0 && ctx.measureText(contenido).width > maxWidth && fontSize > Math.max(14, size * 0.58)) {
        fontSize--
        fuente()
    }
    let valor = contenido
    if (maxWidth > 0 && ctx.measureText(valor).width > maxWidth) {
        const grafemas = Array.from(new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(valor), x => x.segment)
        while (grafemas.length && ctx.measureText(grafemas.join('') + '…').width > maxWidth) grafemas.pop()
        valor = grafemas.join('') + '…'
    }
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = 'middle'
    ctx.fillText(valor, x, y)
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
// FECHAS LOCALES Y PRONÓSTICOS
// ============================================================
function localISO(data, fecha = new Date()) {
    if (data.timezone && data.timezone !== 'auto') {
        try {
            const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
                timeZone: data.timezone, year: 'numeric', month: '2-digit',
                day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
            }).formatToParts(fecha).map(x => [x.type, x.value]))
            return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute
        } catch {}
    }
    const h = String(data.hora || '')
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(h) ? h.slice(0, 16) : (data.fechaActual || '') + 'T00:00'
}
function diaLocal(data) { return localISO(data).slice(0, 10) }
function diaSiguiente(fecha) {
    const t = Date.parse(fecha + 'T12:00:00Z')
    return Number.isFinite(t) ? new Date(t + 86400000).toISOString().slice(0, 10) : ''
}
function fechaCorta(fecha) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(fecha || ''))
    return m ? m[3] + '/' + m[2] : 'N/D'
}
function observacion(data) {
    const h = String(data.hora || '')
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(h)
        ? fechaCorta(h) + ' ' + h.slice(11, 16) : 'N/D'
}
function ubicacion(data) {
    return [...new Set([data.lugar.nombre, data.lugar.region, data.lugar.pais].filter(Boolean))].join(', ')
}
function regionTexto(data) {
    return [...new Set([data.lugar.region, data.lugar.pais].filter(x => x && x !== data.lugar.nombre))].join(', ')
}
function obtenerDia(data, fecha = diaLocal(data)) {
    return data.dias.find(d => d.fecha === fecha) || {}
}
function diasFuturos(data) {
    const fecha = diaLocal(data)
    return data.dias.filter(d => d.fecha >= fecha)
}
function proximasHoras(data, soloHoy = false, limite = 8, intervalo = 3) {
    const ahora = localISO(data).slice(0, 13) + ':00'
    const t = Date.parse(ahora + ':00Z')
    const fecha = ahora.slice(0, 10)
    let ultima = -Infinity
    const lista = []
    for (const h of data.horas) {
        if (typeof h.fecha !== 'string' || h.fecha < ahora || (soloHoy && !h.fecha.startsWith(fecha))) continue
        const hora = Date.parse(h.fecha.slice(0, 16) + ':00Z')
        if (!Number.isFinite(hora) || (Number.isFinite(t) && hora - t >= 24 * 3600000)) continue
        if (hora - ultima < intervalo * 3600000) continue
        lista.push(h)
        ultima = hora
        if (lista.length >= limite) break
    }
    return lista
}

function fuenteTexto(data) {
    return data.proveedor + (data.desactualizado ? ' · ÚLTIMO REGISTRO GUARDADO' : '')
}
function infoFuente(data) {
    const edad = data.consultado ? Math.max(0, Math.floor((Date.now() - data.consultado) / 60000)) : null
    const marca = data.desactualizado ? '⚠️ Datos guardados' :
        '📡 ' + data.proveedor
    return marca + (data.desactualizado ? ' · ' + data.proveedor : '') +
        (edad !== null ? ' · consultado hace ' + edad + ' min' : '') +
        '\n🕒 Hora de los datos: ' + observacion(data) +
        (data.desactualizado ? '\n_No es una consulta en vivo._' : '')
}

function conUnidad(v, unidad = '', decimales = 0) { return formato(v, unidad, decimales) }
function solTexto(hoy) {
    return 'Amanecer ' + (hoy.amanecer || 'N/D') + '  ·  Atardecer ' + (hoy.atardecer || 'N/D')
}
function lluviaTexto(h) { return conUnidad(h.lluvia, '%') }

// Indicadores de datos del pronóstico (no son avisos oficiales).
function indicadores(data) {
    const valores = []
    if (numero(data.rafagas) >= 60) valores.push('Ráfagas intensas previstas')
    if (numero(data.lluvia) >= 80) valores.push('Probabilidad alta de lluvia')
    if (numero(data.uv) >= 8) valores.push('UV muy alto')
    return valores
}

// ============================================================
// TARJETAS LOCALES
// ============================================================
const BLANCO = '#FFFFFF'
const SEC = '#DDEAF6'
function crearFondo(data, height) {
    const canvas = createCanvas(CONFIG.width, height)
    const ctx = canvas.getContext('2d')
    const tema = obtenerTema(data)
    const g = ctx.createLinearGradient(0, 0, 1000, height)
    g.addColorStop(0, tema.top)
    g.addColorStop(1, tema.bottom)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, CONFIG.width, height)
    // Luz atmosférica discreta.
    const halo = ctx.createRadialGradient(830, 160, 0, 830, 160, 530)
    halo.addColorStop(0, 'rgba(255,255,255,0.12)')
    halo.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, 1000, height)
    return { canvas, ctx, tema }
}
function linea(ctx, x1, y1, x2, y2, color = 'rgba(255,255,255,0.15)', w = 1) {
    ctx.strokeStyle = color; ctx.lineWidth = w
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
}
function encabezado(ctx, data, tema, titulo = 'CLIMA ACTUAL') {
    escribir(ctx, titulo, 48, 38, 23, tema.accent, true, 'left', 650)
    escribir(ctx, data.desactualizado ? 'DATOS GUARDADOS' : data.proveedor, 952, 38, 20, SEC, false, 'right', 270)
    escribir(ctx, data.lugar.nombre, 48, 100, 55, BLANCO, true, 'left', 904)
    escribir(ctx, regionTexto(data) || 'Horario local', 50, 153, 24, SEC, false, 'left', 904)
}
function pie(ctx, data, height) {
    linea(ctx, 48, height - 61, 952, height - 61)
    escribir(ctx, 'Hora de los datos: ' + observacion(data), 48, height - 30, 19, SEC, false, 'left', 570)
    escribir(ctx, fuenteTexto(data), 952, height - 30, 19, SEC, true, 'right', 330)
}
function dato(ctx, x, y, w, h, titulo, valor) {
    panel(ctx, x, y, w, h)
    escribir(ctx, titulo, x + 18, y + 23, 19, SEC, false, 'left', w - 36)
    escribir(ctx, valor, x + 18, y + 57, 32, BLANCO, true, 'left', w - 36)
}
function etiquetaHora(h, fecha) {
    return h.fecha.slice(0, 10) === fecha ? h.hora : fechaCorta(h.fecha) + ' ' + h.hora
}
function graficoHoras(ctx, data, horas, tema, x, y, w, h) {
    panel(ctx, x, y, w, h)
    escribir(ctx, 'EVOLUCIÓN DE TEMPERATURA', x + 22, y + 27, 21, SEC, true)
    if (!horas.length || !horas.some(h => numero(h.temperatura) !== null)) {
        escribir(ctx, 'Pronóstico horario no disponible', x + w / 2, y + h / 2, 25, SEC, false, 'center')
        return
    }
    const valores = horas.map(h => numero(h.temperatura)).filter(n => n !== null)
    const min = Math.min(...valores) - 1, max = Math.max(...valores) + 1
    const rango = Math.max(3, max - min)
    const izq = x + 60, der = x + w - 60, techo = y + 65, piso = y + h - 68
    for (let i = 0; i < 3; i++) {
        const ly = techo + (piso - techo) * i / 2
        linea(ctx, izq - 12, ly, der + 12, ly, 'rgba(255,255,255,0.10)')
    }
    const puntos = horas.map((hr, i) => {
        const n = numero(hr.temperatura)
        return { x: horas.length === 1 ? (izq + der) / 2 : izq + (der - izq) * i / (horas.length - 1),
            y: n === null ? null : piso - (n - min) / rango * (piso - techo),
            hr, n }
    })
    ctx.strokeStyle = tema.accent
    ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.beginPath()
    let previo = false
    for (const p of puntos) {
        if (p.y === null) { previo = false; continue }
        if (previo) ctx.lineTo(p.x, p.y)
        else ctx.moveTo(p.x, p.y)
        previo = true
    }
    ctx.stroke()
    const fecha = diaLocal(data)
    for (const p of puntos) {
        if (p.y !== null) {
            ctx.fillStyle = tema.accent; ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill()
            escribir(ctx, conUnidad(p.n, '°'), p.x, p.y - 18, 20, BLANCO, true, 'center', 74)
        }
        escribir(ctx, p.hr.hora, p.x, y + h - 38, 17, SEC, false, 'center', 90)
        if (!p.hr.fecha.startsWith(fecha)) escribir(ctx, fechaCorta(p.hr.fecha), p.x, y + h - 17, 13, SEC, false, 'center', 90)
    }
}
function miniDias(ctx, data, dias, x, y, w, h) {
    escribir(ctx, 'PRÓXIMOS DÍAS', x, y - 20, 21, SEC, true)
    if (!dias.length) {
        panel(ctx, x, y, w, h)
        escribir(ctx, 'No hay días adicionales disponibles', x + w / 2, y + h / 2, 24, SEC, false, 'center')
        return
    }
    const gap = 10, ancho = (w - gap * (dias.length - 1)) / dias.length
    dias.forEach((d, i) => {
        const xx = x + i * (ancho + gap)
        panel(ctx, xx, y, ancho, h)
        escribir(ctx, nombreDia(d.fecha), xx + ancho / 2, y + 22, 21, SEC, true, 'center', ancho - 12)
        dibujarIcono(ctx, d.estado.tipo, xx + ancho / 2, y + 62, 70)
        escribir(ctx, conUnidad(d.max, '°') + ' / ' + conUnidad(d.min, '°'), xx + ancho / 2,
            y + h - 22, 23, BLANCO, true, 'center', ancho - 14)
    })
}

function tarjetaActual(data) {
    const height = 1170
    const { canvas, ctx, tema } = crearFondo(data, height)
    encabezado(ctx, data, tema)
    const hoy = obtenerDia(data)
    escribir(ctx, conUnidad(data.temperatura, '°'), 48, 253, 126, BLANCO, true, 'left', 540)
    escribir(ctx, data.estado.texto, 53, 337, 33, BLANCO, true, 'left', 620)
    escribir(ctx, 'Sensación ' + conUnidad(data.sensacion, '°C') + '  ·  ' +
        conUnidad(hoy.max, '°') + ' / ' + conUnidad(hoy.min, '°'), 53, 381, 26, SEC, false, 'left', 690)
    dibujarIcono(ctx, data.estado.tipo, 804, 260, 252)
    const campos = [
        ['HUMEDAD', conUnidad(data.humedad, '%')],
        ['VIENTO', conUnidad(data.viento, ' km/h')],
        ['PROB. DE LLUVIA', lluviaTexto(data)],
        ['RÁFAGAS', conUnidad(data.rafagas, ' km/h')],
        ['ÍNDICE UV', conUnidad(data.uv, '', 1)],
        ['VISIBILIDAD', conUnidad(data.visibilidad, ' km', 1)]
    ]
    campos.forEach((d, i) => dato(ctx, 48 + (i % 3) * 306, 420 + Math.floor(i / 3) * 89, 292, 80, d[0], d[1]))
    escribir(ctx, solTexto(hoy), 50, 616, 24, SEC, false, 'left', 902)
    graficoHoras(ctx, data, proximasHoras(data, false, 6, 2), tema, 48, 648, 904, 240)
    miniDias(ctx, data, diasFuturos(data).filter(d => d.fecha > diaLocal(data)).slice(0, 5), 48, 931, 904, 151)
    pie(ctx, data, height)
    return canvas.toBuffer('image/jpeg', 90)
}

function tarjetaPronostico(data, dias, titulo) {
    const height = 245 + dias.length * 110 + 45
    const { canvas, ctx, tema } = crearFondo(data, height)
    encabezado(ctx, data, tema, titulo)
    escribir(ctx, 'DÍA', 72, 202, 18, SEC, true)
    escribir(ctx, 'CONDICIONES', 244, 202, 18, SEC, true)
    escribir(ctx, 'MÍN / MÁX', 730, 202, 18, SEC, true, 'center')
    escribir(ctx, 'LLUVIA', 925, 202, 18, SEC, true, 'right')
    const ns = dias.flatMap(d => [numero(d.min), numero(d.max)]).filter(n => n !== null)
    const minimo = ns.length ? Math.min(...ns) : 0, maximo = ns.length ? Math.max(...ns) : 1
    const rango = Math.max(1, maximo - minimo)
    dias.forEach((d, i) => {
        const y = 224 + i * 110
        panel(ctx, 48, y, 904, 100)
        escribir(ctx, nombreDia(d.fecha), 66, y + 29, 24, BLANCO, true)
        escribir(ctx, fechaCorta(d.fecha), 66, y + 67, 21, SEC)
        dibujarIcono(ctx, d.estado.tipo, 183, y + 50, 76)
        escribir(ctx, d.estado.texto, 243, y + 32, 25, BLANCO, true, 'left', 250)
        escribir(ctx, 'Viento ' + conUnidad(d.viento, ' km/h'), 243, y + 71, 19, SEC, false, 'left', 290)
        escribir(ctx, conUnidad(d.min, '°'), 580, y + 49, 28, SEC, true, 'right', 78)
        const lo = numero(d.min), hi = numero(d.max)
        rounded(ctx, 600, y + 44, 185, 12, 6); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill()
        if (lo !== null && hi !== null && hi >= lo) {
            const left = 600 + (lo - minimo) / rango * 185
            const length = Math.max(4, (hi - lo) / rango * 185)
            const grad = ctx.createLinearGradient(left, 0, left + length, 0)
            grad.addColorStop(0, '#96D8FF'); grad.addColorStop(1, '#FFD489')
            rounded(ctx, left, y + 44, Math.min(length, 785 - left + 4), 12, 6)
            ctx.fillStyle = grad; ctx.fill()
        }
        escribir(ctx, conUnidad(d.max, '°'), 845, y + 49, 30, BLANCO, true, 'right', 57)
        escribir(ctx, lluviaTexto(d), 930, y + 49, 24, '#B9E9FF', true, 'right', 72)
    })
    pie(ctx, data, height)
    return canvas.toBuffer('image/jpeg', 90)
}
function tarjetaHoras(data, horas, titulo) {
    const height = 552 + horas.length * 85
    const { canvas, ctx, tema } = crearFondo(data, height)
    encabezado(ctx, data, tema, titulo)
    graficoHoras(ctx, data, horas, tema, 48, 184, 904, 246)
    escribir(ctx, 'HORA', 70, 465, 18, SEC, true)
    escribir(ctx, 'CONDICIONES', 246, 465, 18, SEC, true)
    escribir(ctx, 'TEMP.', 788, 465, 18, SEC, true, 'right')
    escribir(ctx, 'LLUVIA', 930, 465, 18, SEC, true, 'right')
    horas.forEach((h, i) => {
        const y = 486 + i * 85
        panel(ctx, 48, y, 904, 76)
        escribir(ctx, h.hora, 65, y + (h.fecha.startsWith(diaLocal(data)) ? 38 : 27), 25, BLANCO, true)
        if (!h.fecha.startsWith(diaLocal(data))) escribir(ctx, fechaCorta(h.fecha), 65, y + 56, 18, SEC)
        dibujarIcono(ctx, h.estado.tipo, 186, y + 37, 66)
        escribir(ctx, h.estado.texto, 246, y + 37, 24, BLANCO, false, 'left', 390)
        escribir(ctx, conUnidad(h.temperatura, '°C'), 788, y + 38, 29, BLANCO, true, 'right')
        escribir(ctx, lluviaTexto(h), 930, y + 38, 26, '#B9E9FF', true, 'right')
    })
    pie(ctx, data, height)
    return canvas.toBuffer('image/jpeg', 90)
}

// ============================================================
// TEXTO Y HANDLER
// ============================================================
function textoActual(data) {
    const hoy = obtenerDia(data)
    const avisos = indicadores(data)
    return [
        data.estado.emoji + ' *' + ubicacion(data) + '*',
        '',
        '*Clima actual: ' + conUnidad(data.temperatura, '°C') + '* · ' + data.estado.texto,
        '🌡️ Sensación ' + conUnidad(data.sensacion, '°C') + ' · Máx. ' + conUnidad(hoy.max, '°') + ' / Mín. ' + conUnidad(hoy.min, '°'),
        '💧 Humedad ' + conUnidad(data.humedad, '%') + ' · ☔ Lluvia ' + lluviaTexto(data),
        '💨 Viento ' + conUnidad(data.viento, ' km/h') + ' ' + data.direccion + ' · Ráfagas ' + conUnidad(data.rafagas, ' km/h'),
        '☁️ Nubosidad ' + conUnidad(data.nubosidad, '%') + ' · UV ' + conUnidad(data.uv, '', 1),
        '📊 Presión ' + conUnidad(data.presion, ' hPa') + ' · Visibilidad ' + conUnidad(data.visibilidad, ' km', 1),
        '🌅 ' + (hoy.amanecer || 'N/D') + ' · 🌇 ' + (hoy.atardecer || 'N/D'),
        ...(avisos.length ? ['', '📍 Indicadores del pronóstico: ' + avisos.join(' · ') + ' (no son alertas oficiales).'] : []),
        '', infoFuente(data)
    ].join('\n')
}
function textoPronostico(data, dias, titulo) {
    return '📅 *' + titulo + '*\n📍 ' + ubicacion(data) + '\n\n' +
        dias.map(d => d.estado.emoji + ' *' + nombreDia(d.fecha) + ' ' + fechaCorta(d.fecha) + '*  ' +
            conUnidad(d.max, '°') + ' / ' + conUnidad(d.min, '°') + ' · 💧 ' + lluviaTexto(d) +
            '\n' + d.estado.texto + ' · 💨 ' + conUnidad(d.viento, ' km/h')).join('\n\n') +
        '\n\n' + infoFuente(data) + '\n_Pronóstico sujeto a cambios._'
}
function textoHoras(data, horas, titulo) {
    return '🕒 *' + titulo + '*\n📍 ' + ubicacion(data) + '\n\n' +
        horas.map(h => h.estado.emoji + ' *' + etiquetaHora(h, diaLocal(data)) + '* · ' +
            conUnidad(h.temperatura, '°C') + ' · 💧 ' + lluviaTexto(h)).join('\n') +
        '\n\n' + infoFuente(data)
}
function menu(prefix) {
    return [
        '🌦️ *CLIMA SMART*', '',
        prefix + 'clima Mercedes — estado actual',
        prefix + 'tiempo Montevideo — estado actual',
        prefix + 'pronostico Mercedes — hasta 7 días',
        prefix + 'climahoy Mercedes — horas restantes de hoy',
        prefix + 'climahoras Mercedes — próximas 24 horas',
        prefix + 'climamanana Mercedes — mañana',
        '', '🌎 Para distinguir ciudades: ' + prefix + 'clima Mercedes, Argentina',
        '_Fuentes: Open-Meteo y Wttr.in._'
    ].join('\n')
}
function responder(conn, m, texto) {
    if (typeof conn.reply === 'function') return conn.reply(m.chat, texto, m)
    return conn.sendMessage(m.chat, { text: texto }, { quoted: m })
}
function claveImagen(data, tipo, detalle) {
    return [data.proveedor, claveLugar(coordenadasValidas(numero(data.lugar.lat), numero(data.lugar.lon)) ? data.lugar : null,
        ubicacion(data)), data.consultado, data.desactualizado ? 'guardado' : 'normal',
        localISO(data).slice(0,13), tipo, detalle].join('|')
}
async function enviarTarjeta(conn, m, key, generar, texto) {
    let imagen = mem.imagenes.get(key)
    if (!imagen) {
        try {
            imagen = generar()
            if (!Buffer.isBuffer(imagen) || !imagen.length) throw Error('INVALID_CANVAS')
            if (imagen.length < 16 * 1024 * 1024) mem.imagenes.set(key, imagen)
        } catch (error) {
            console.warn('[CLIMA V2] Canvas:', error?.message || error)
            return responder(conn, m, texto)
        }
    }
    return conn.sendMessage(m.chat, { image: imagen, mimetype: 'image/jpeg', caption: texto }, { quoted: m })
}

const handler = async (m, { conn, text = '', args = [], usedPrefix = '.', command = 'clima' }) => {
    if (!m.isGroup && !m.chat?.endsWith('@g.us')) return
    const ciudad = normalizar(text || args.join(' '))
    const cmd = String(command).toLowerCase()
    const prefix = usedPrefix || '.'
    if (!ciudad || /^(menu|menú|ayuda)$/i.test(ciudad)) return responder(conn, m, menu(prefix))
    if (ciudad.length > CONFIG.maxCityLength || /[\u0000-\u001f\u007f]/.test(ciudad)) {
        return responder(conn, m, '⚠️ Escribí un nombre de ciudad válido.')
    }
    const usuario = m.chat + ':' + (m.sender || m.key?.participant || m.key?.id)
    if (processing.has(usuario)) return react(conn, m, '⏳')
    processing.add(usuario)
    const recibida = Date.now()
    try {
        if (mem.enCurso >= CONFIG.maxConcurrent) void react(conn, m, '⏳')
        await encolar(async () => {
            if (Date.now() - recibida > 120000) throw Error('QUEUE_EXPIRED')
            await react(conn, m, '🌤️')
            const data = await obtenerClima(ciudad)
            let key, generar, mensaje
            if (/^(pronostico|pronóstico|forecast)$/.test(cmd)) {
                const dias = diasFuturos(data).slice(0, 7)
                if (!dias.length) throw Error('NO_FORECAST')
                const titulo = 'PRONÓSTICO DE ' + dias.length + ' DÍAS'
                key = claveImagen(data, 'dias', dias.map(x => x.fecha).join(','))
                generar = () => tarjetaPronostico(data, dias, titulo)
                mensaje = textoPronostico(data, dias, titulo)
            } else if (/^(climamanana|climamañana)$/.test(cmd)) {
                const manana = data.dias.find(d => d.fecha === diaSiguiente(diaLocal(data)))
                if (!manana) throw Error('NO_FORECAST')
                const dias = [manana], titulo = 'CLIMA DE MAÑANA'
                key = claveImagen(data, 'manana', manana.fecha)
                generar = () => tarjetaPronostico(data, dias, titulo)
                mensaje = textoPronostico(data, dias, titulo)
            } else if (/^(climahoy|climahoras)$/.test(cmd)) {
                const soloHoy = cmd === 'climahoy'
                const horas = proximasHoras(data, soloHoy, 8, 3)
                if (!horas.length) throw Error('NO_FORECAST')
                const titulo = soloHoy ? 'HORAS RESTANTES DE HOY' : 'PRÓXIMAS 24 HORAS'
                key = claveImagen(data, cmd, horas.map(h => h.fecha).join(','))
                generar = () => tarjetaHoras(data, horas, titulo)
                mensaje = textoHoras(data, horas, titulo)
            } else {
                key = claveImagen(data, 'actual', '')
                generar = () => tarjetaActual(data)
                mensaje = textoActual(data)
            }
            await enviarTarjeta(conn, m, key, generar, mensaje)
            await react(conn, m, '✅')
        })
    } catch (error) {
        console.warn('[CLIMA V2] ERROR:', error?.response?.status || error?.code || error?.message)
        if (error?.output?.statusCode === 428) return
        await react(conn, m, '❌')
        const mensajes = {
            CITY_NOT_FOUND: '📍 No encontré esa ciudad. Probá con ciudad y país: ' + prefix + 'clima Mercedes, Uruguay',
            NO_FORECAST: '⚠️ No hay datos disponibles para ese período. Probá ' + prefix + 'climahoras ' + ciudad,
            LOCATION_MISMATCH: '📍 El proveedor de respaldo devolvió una ubicación diferente. No voy a mostrarte el clima de otra ciudad.',
            QUEUE_FULL: '⏳ Hay muchas consultas esperando. Probá en unos segundos.',
            QUEUE_EXPIRED: '⏳ La consulta demoró demasiado en la cola. Probá otra vez.'
        }
        await responder(conn, m, mensajes[error?.message] || '⚠️ Los proveedores del clima no están disponibles ahora. Probá más tarde.').catch(() => {})
    } finally {
        processing.delete(usuario)
    }
}

handler.help = ['clima <ciudad>', 'tiempo <ciudad>', 'pronostico <ciudad>', 'climahoy <ciudad>', 'climahoras <ciudad>', 'climamanana <ciudad>']
handler.tags = ['información']
handler.command = /^(clima|tiempo|pronostico|pronóstico|forecast|climahoy|climahoras|climamanana|climamañana)$/i
handler.group = true
export default handler
