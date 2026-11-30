/**
 * WHATSAPP-BOT — HORA MUNDIAL ULTRA V2
 * 🌎 Búsqueda internacional
 * 🕒 Relojes analógicos y digitales
 * 🎨 Tarjetas Canvas
 * 💾 Ubicación personalizada
 * 👑 Admins y owners sin cooldown
 * 🔑 Sin API Key
 */

import axios from 'axios'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import sharp from 'sharp'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

// ============================================================
// CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WhatsApp-Bot',
    creador: 'Anónimo🐼',
    version: '2.0 ULTRA',
    zona: 'America/Montevideo',
    archivo: './database/hora-usuarios.json',
    cooldown: 30000,
    timeout: 8000,
    cacheTiempo: 86400000,
    maxCache: 500,
    maxConcurrent: 3,
    maxCiudades: 6,
    imagenes: true
}

const cooldowns = new Map()
const avisos = new Map()
const cache = new Map()
const procesando = new Set()
const consultas = new Map()

// ============================================================
// FUENTES CANVAS
// ============================================================

let FUENTE = 'sans-serif'

try {

    const regular = require.resolve(
        '@fontsource/roboto/files/roboto-latin-400-normal.woff'
    )

    const bold = require.resolve(
        '@fontsource/roboto/files/roboto-latin-700-normal.woff'
    )

    const registrada = GlobalFonts.registerFromPath(
        regular,
        'HoraRoboto'
    )

    GlobalFonts.registerFromPath(
        bold,
        'HoraRoboto'
    )

    if (registrada) FUENTE = 'HoraRoboto'

} catch {}

// ============================================================
// NORMALIZAR TEXTO
// ============================================================

function normalizar(texto = '') {

    return String(texto)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// BASE DE CIUDADES OFFLINE
// ============================================================

const ZONAS = new Map()

function registrar(nombre, pais, codigo, zona, alias = []) {

    const datos = {
        nombre,
        pais,
        codigo,
        zona
    }

    const nombres = [
        nombre,
        ...alias
    ]

    for (const entrada of nombres) {

        ZONAS.set(
            normalizar(entrada),
            datos
        )

        ZONAS.set(
            normalizar(entrada).replace(/\s/g, ''),
            datos
        )
    }
}

// ============================================================
// URUGUAY
// ============================================================

registrar(
    'Montevideo', 'Uruguay', 'UY',
    'America/Montevideo',
    ['uruguay', 'uy']
)

const ciudadesUY = [
    'Mercedes',
    'Salto',
    'Paysandú',
    'Fray Bentos',
    'Dolores',
    'Colonia',
    'Colonia del Sacramento',
    'Rivera',
    'Artigas',
    'Tacuarembó',
    'Durazno',
    'Florida',
    'Flores',
    'Trinidad',
    'San José',
    'Canelones',
    'Maldonado',
    'Punta del Este',
    'Rocha',
    'Treinta y Tres',
    'Melo',
    'Cerro Largo',
    'Minas',
    'Lavalleja',
    'Soriano',
    'Río Negro',
    'Pando',
    'Las Piedras',
    'Ciudad de la Costa',
    'Chuy',
    'Carmelo',
    'Nueva Palmira',
    'Young',
    'Bella Unión',
    'Atlántida',
    'Piriápolis'
]

for (const ciudad of ciudadesUY) {

    registrar(
        ciudad,
        'Uruguay',
        'UY',
        'America/Montevideo'
    )
}

registrar(
    'Punta del Este', 'Uruguay', 'UY',
    'America/Montevideo',
    ['punta']
)

// ============================================================
// AMÉRICA DEL SUR
// ============================================================

registrar(
    'Buenos Aires', 'Argentina', 'AR',
    'America/Argentina/Buenos_Aires',
    ['argentina', 'bsas', 'caba']
)

registrar(
    'Córdoba', 'Argentina', 'AR',
    'America/Argentina/Cordoba'
)

registrar(
    'Rosario', 'Argentina', 'AR',
    'America/Argentina/Cordoba'
)

registrar(
    'Mendoza', 'Argentina', 'AR',
    'America/Argentina/Mendoza'
)

registrar(
    'Salta', 'Argentina', 'AR',
    'America/Argentina/Salta'
)

registrar(
    'Tucumán', 'Argentina', 'AR',
    'America/Argentina/Tucuman'
)

registrar(
    'Ushuaia', 'Argentina', 'AR',
    'America/Argentina/Ushuaia'
)

registrar(
    'São Paulo', 'Brasil', 'BR',
    'America/Sao_Paulo',
    ['brasil', 'brazil', 'sao paulo']
)

registrar(
    'Río de Janeiro', 'Brasil', 'BR',
    'America/Sao_Paulo',
    ['rio', 'rio de janeiro']
)

registrar(
    'Brasilia', 'Brasil', 'BR',
    'America/Sao_Paulo'
)

registrar(
    'Salvador de Bahía', 'Brasil', 'BR',
    'America/Bahia'
)

registrar(
    'Recife', 'Brasil', 'BR',
    'America/Recife'
)

registrar(
    'Fortaleza', 'Brasil', 'BR',
    'America/Fortaleza'
)

registrar(
    'Manaos', 'Brasil', 'BR',
    'America/Manaus',
    ['manaus']
)

registrar(
    'Santiago', 'Chile', 'CL',
    'America/Santiago',
    ['chile', 'santiago de chile', 'valparaiso']
)

registrar(
    'Punta Arenas', 'Chile', 'CL',
    'America/Punta_Arenas'
)

registrar(
    'Asunción', 'Paraguay', 'PY',
    'America/Asuncion',
    ['paraguay']
)

registrar(
    'La Paz', 'Bolivia', 'BO',
    'America/La_Paz',
    ['bolivia', 'santa cruz']
)

registrar(
    'Lima', 'Perú', 'PE',
    'America/Lima',
    ['peru', 'cusco']
)

registrar(
    'Bogotá', 'Colombia', 'CO',
    'America/Bogota',
    ['colombia']
)

registrar(
    'Medellín', 'Colombia', 'CO',
    'America/Bogota'
)

registrar(
    'Cali', 'Colombia', 'CO',
    'America/Bogota'
)

registrar(
    'Caracas', 'Venezuela', 'VE',
    'America/Caracas',
    ['venezuela']
)

registrar(
    'Quito', 'Ecuador', 'EC',
    'America/Guayaquil',
    ['ecuador']
)

registrar(
    'Guayaquil', 'Ecuador', 'EC',
    'America/Guayaquil'
)

registrar(
    'Georgetown', 'Guyana', 'GY',
    'America/Guyana',
    ['guyana']
)

registrar(
    'Paramaribo', 'Surinam', 'SR',
    'America/Paramaribo',
    ['surinam']
)

// ============================================================
// MÉXICO Y CENTROAMÉRICA
// ============================================================

registrar(
    'Ciudad de México', 'México', 'MX',
    'America/Mexico_City',
    ['mexico', 'cdmx', 'mexico city', 'ciudad mexico']
)

registrar(
    'Cancún', 'México', 'MX',
    'America/Cancun'
)

registrar(
    'Monterrey', 'México', 'MX',
    'America/Monterrey'
)

registrar(
    'Tijuana', 'México', 'MX',
    'America/Tijuana'
)

registrar(
    'Guadalajara', 'México', 'MX',
    'America/Mexico_City'
)

registrar(
    'Guatemala', 'Guatemala', 'GT',
    'America/Guatemala'
)

registrar(
    'San Salvador', 'El Salvador', 'SV',
    'America/El_Salvador',
    ['el salvador']
)

registrar(
    'Tegucigalpa', 'Honduras', 'HN',
    'America/Tegucigalpa',
    ['honduras']
)

registrar(
    'Managua', 'Nicaragua', 'NI',
    'America/Managua',
    ['nicaragua']
)

registrar(
    'San José de Costa Rica', 'Costa Rica', 'CR',
    'America/Costa_Rica',
    ['costa rica']
)

registrar(
    'Ciudad de Panamá', 'Panamá', 'PA',
    'America/Panama',
    ['panama']
)

registrar(
    'La Habana', 'Cuba', 'CU',
    'America/Havana',
    ['cuba']
)

registrar(
    'Santo Domingo', 'República Dominicana', 'DO',
    'America/Santo_Domingo',
    ['republica dominicana']
)

registrar(
    'San Juan', 'Puerto Rico', 'PR',
    'America/Puerto_Rico',
    ['puerto rico']
)

registrar(
    'Kingston', 'Jamaica', 'JM',
    'America/Jamaica',
    ['jamaica']
)

// ============================================================
// ESTADOS UNIDOS Y CANADÁ
// ============================================================

registrar(
    'Nueva York', 'Estados Unidos', 'US',
    'America/New_York',
    ['usa', 'eeuu', 'estados unidos', 'new york', 'ny']
)

registrar(
    'Miami', 'Estados Unidos', 'US',
    'America/New_York'
)

registrar(
    'Washington D. C.', 'Estados Unidos', 'US',
    'America/New_York',
    ['washington']
)

registrar(
    'Chicago', 'Estados Unidos', 'US',
    'America/Chicago'
)

registrar(
    'Houston', 'Estados Unidos', 'US',
    'America/Chicago',
    ['texas']
)

registrar(
    'Denver', 'Estados Unidos', 'US',
    'America/Denver'
)

registrar(
    'Los Ángeles', 'Estados Unidos', 'US',
    'America/Los_Angeles',
    ['california', 'los angeles']
)

registrar(
    'Las Vegas', 'Estados Unidos', 'US',
    'America/Los_Angeles'
)

registrar(
    'San Francisco', 'Estados Unidos', 'US',
    'America/Los_Angeles'
)

registrar(
    'Honolulu', 'Estados Unidos', 'US',
    'Pacific/Honolulu',
    ['hawaii']
)

registrar(
    'Anchorage', 'Estados Unidos', 'US',
    'America/Anchorage',
    ['alaska']
)

registrar(
    'Toronto', 'Canadá', 'CA',
    'America/Toronto',
    ['canada']
)

registrar(
    'Montreal', 'Canadá', 'CA',
    'America/Toronto'
)

registrar(
    'Vancouver', 'Canadá', 'CA',
    'America/Vancouver'
)

registrar(
    'Ottawa', 'Canadá', 'CA',
    'America/Toronto'
)

// ============================================================
// EUROPA
// ============================================================

registrar(
    'Madrid', 'España', 'ES',
    'Europe/Madrid',
    ['espana']
)

for (const ciudad of [
    'Barcelona',
    'Valencia',
    'Sevilla',
    'Málaga',
    'Bilbao',
    'Alicante',
    'Zaragoza'
]) {

    registrar(
        ciudad, 'España', 'ES',
        'Europe/Madrid'
    )
}

registrar(
    'Islas Canarias', 'España', 'ES',
    'Atlantic/Canary',
    ['canarias', 'tenerife']
)

registrar(
    'Lisboa', 'Portugal', 'PT',
    'Europe/Lisbon',
    ['portugal', 'lisbon']
)

registrar(
    'París', 'Francia', 'FR',
    'Europe/Paris',
    ['francia']
)

registrar(
    'Berlín', 'Alemania', 'DE',
    'Europe/Berlin',
    ['alemania']
)

registrar(
    'Roma', 'Italia', 'IT',
    'Europe/Rome',
    ['italia']
)

registrar(
    'Milán', 'Italia', 'IT',
    'Europe/Rome'
)

registrar(
    'Londres', 'Reino Unido', 'GB',
    'Europe/London',
    ['inglaterra', 'reino unido', 'london', 'uk']
)

registrar(
    'Dublín', 'Irlanda', 'IE',
    'Europe/Dublin',
    ['irlanda']
)

registrar(
    'Moscú', 'Rusia', 'RU',
    'Europe/Moscow',
    ['rusia']
)

registrar(
    'Ámsterdam', 'Países Bajos', 'NL',
    'Europe/Amsterdam',
    ['holanda', 'paises bajos']
)

registrar(
    'Bruselas', 'Bélgica', 'BE',
    'Europe/Brussels',
    ['belgica']
)

registrar(
    'Berna', 'Suiza', 'CH',
    'Europe/Zurich',
    ['suiza', 'zurich']
)

registrar(
    'Viena', 'Austria', 'AT',
    'Europe/Vienna',
    ['austria']
)

registrar(
    'Atenas', 'Grecia', 'GR',
    'Europe/Athens',
    ['grecia']
)

registrar(
    'Oslo', 'Noruega', 'NO',
    'Europe/Oslo',
    ['noruega']
)

registrar(
    'Estocolmo', 'Suecia', 'SE',
    'Europe/Stockholm',
    ['suecia']
)

registrar(
    'Helsinki', 'Finlandia', 'FI',
    'Europe/Helsinki',
    ['finlandia']
)

registrar(
    'Copenhague', 'Dinamarca', 'DK',
    'Europe/Copenhagen',
    ['dinamarca']
)

registrar(
    'Varsovia', 'Polonia', 'PL',
    'Europe/Warsaw',
    ['polonia']
)

registrar(
    'Praga', 'Chequia', 'CZ',
    'Europe/Prague',
    ['chequia', 'republica checa']
)

registrar(
    'Kiev', 'Ucrania', 'UA',
    'Europe/Kyiv',
    ['ucrania', 'kyiv']
)

registrar(
    'Estambul', 'Turquía', 'TR',
    'Europe/Istanbul',
    ['turquia']
)

// ============================================================
// ASIA
// ============================================================

registrar(
    'Tokio', 'Japón', 'JP',
    'Asia/Tokyo',
    ['japon', 'tokyo', 'osaka']
)

registrar(
    'Seúl', 'Corea del Sur', 'KR',
    'Asia/Seoul',
    ['corea', 'corea del sur', 'seoul']
)

registrar(
    'Pekín', 'China', 'CN',
    'Asia/Shanghai',
    ['china', 'beijing']
)

registrar(
    'Shanghái', 'China', 'CN',
    'Asia/Shanghai'
)

registrar(
    'Hong Kong', 'China', 'HK',
    'Asia/Hong_Kong'
)

registrar(
    'Nueva Delhi', 'India', 'IN',
    'Asia/Kolkata',
    ['india', 'delhi']
)

registrar(
    'Mumbai', 'India', 'IN',
    'Asia/Kolkata'
)

registrar(
    'Dubái', 'Emiratos Árabes Unidos', 'AE',
    'Asia/Dubai',
    ['emiratos', 'emiratos arabes', 'abu dabi']
)

registrar(
    'Bangkok', 'Tailandia', 'TH',
    'Asia/Bangkok',
    ['tailandia']
)

registrar(
    'Manila', 'Filipinas', 'PH',
    'Asia/Manila',
    ['filipinas']
)

registrar(
    'Singapur', 'Singapur', 'SG',
    'Asia/Singapore'
)

registrar(
    'Yakarta', 'Indonesia', 'ID',
    'Asia/Jakarta',
    ['indonesia', 'jakarta']
)

registrar(
    'Kuala Lumpur', 'Malasia', 'MY',
    'Asia/Kuala_Lumpur',
    ['malasia']
)

registrar(
    'Katmandú', 'Nepal', 'NP',
    'Asia/Kathmandu',
    ['nepal']
)

registrar(
    'Riad', 'Arabia Saudita', 'SA',
    'Asia/Riyadh',
    ['arabia saudita']
)

registrar(
    'Karachi', 'Pakistán', 'PK',
    'Asia/Karachi',
    ['pakistan']
)

// ============================================================
// ÁFRICA
// ============================================================

registrar(
    'El Cairo', 'Egipto', 'EG',
    'Africa/Cairo',
    ['egipto']
)

registrar(
    'Casablanca', 'Marruecos', 'MA',
    'Africa/Casablanca',
    ['marruecos']
)

registrar(
    'Johannesburgo', 'Sudáfrica', 'ZA',
    'Africa/Johannesburg',
    ['sudafrica']
)

registrar(
    'Nairobi', 'Kenia', 'KE',
    'Africa/Nairobi',
    ['kenia']
)

registrar(
    'Lagos', 'Nigeria', 'NG',
    'Africa/Lagos',
    ['nigeria']
)

registrar(
    'Dakar', 'Senegal', 'SN',
    'Africa/Dakar',
    ['senegal']
)

// ============================================================
// OCEANÍA
// ============================================================

registrar(
    'Sídney', 'Australia', 'AU',
    'Australia/Sydney',
    ['australia', 'sydney', 'sidney']
)

registrar(
    'Melbourne', 'Australia', 'AU',
    'Australia/Melbourne'
)

registrar(
    'Perth', 'Australia', 'AU',
    'Australia/Perth'
)

registrar(
    'Brisbane', 'Australia', 'AU',
    'Australia/Brisbane'
)

registrar(
    'Adelaida', 'Australia', 'AU',
    'Australia/Adelaide'
)

registrar(
    'Auckland', 'Nueva Zelanda', 'NZ',
    'Pacific/Auckland',
    ['nueva zelanda']
)

registrar(
    'UTC', 'Hora universal', '',
    'UTC',
    ['gmt', 'hora universal']
)

// ============================================================
// BASE DE DATOS PERSONAL
// ============================================================

fs.mkdirSync(
    path.dirname(CONFIG.archivo),
    { recursive: true }
)

function cargarBase() {

    if (!fs.existsSync(CONFIG.archivo)) {

        return {
            version: 2,
            usuarios: {}
        }
    }

    const datos = JSON.parse(
        fs.readFileSync(
            CONFIG.archivo,
            'utf8'
        )
    )

    if (
        !datos ||
        !datos.usuarios ||
        typeof datos.usuarios !== 'object' ||
        Array.isArray(datos.usuarios)
    ) {

        throw new Error(
            'Base de datos HORA inválida.'
        )
    }

    return datos
}

const database = cargarBase()

function guardarBase() {

    const temporal =
        CONFIG.archivo + '.tmp'

    fs.writeFileSync(
        temporal,
        JSON.stringify(database, null, 2),
        {
            encoding: 'utf8',
            mode: 0o600
        }
    )

    fs.renameSync(
        temporal,
        CONFIG.archivo
    )
}

// ============================================================
// IDENTIDAD PN / LID
// ============================================================

async function obtenerUsuario(conn, m) {

    let id = String(m.sender || '')
        .replace(/:\d+@/, '@')

    const key = m.key || {}

    const alternativo = String(
        key.participantAlt || ''
    ).replace(/:\d+@/, '@')

    if (
        alternativo.endsWith('@s.whatsapp.net')
    ) {

        return alternativo
    }

    if (id.endsWith('@lid')) {

        try {

            const repository =
                conn.signalRepository || {}

            const mapping =
                repository.lidMapping

            if (
                mapping &&
                typeof mapping.getPNForLID === 'function'
            ) {

                const pn =
                    await mapping.getPNForLID(id)

                if (pn) {

                    id = String(pn)
                        .replace(/:\d+@/, '@')
                }
            }

        } catch {}
    }

    return id
}

// ============================================================
// VALIDAR ZONAS HORARIAS
// ============================================================

function zonaValida(zona) {

    try {

        new Intl.DateTimeFormat(
            'es-UY',
            { timeZone: zona }
        )

        return true

    } catch {

        return false
    }
}

function bandera(codigo) {

    if (
        !/^[A-Z]{2}$/.test(
            String(codigo || '')
        )
    ) {

        return '🌐'
    }

    return String.fromCodePoint(
        ...codigo.split('').map(
            letra =>
                letra.charCodeAt(0) + 127397
        )
    )
}

// ============================================================
// BÚSQUEDA OFFLINE
// ============================================================

function buscarLocal(texto) {

    const limpio = normalizar(texto)

    const encontrado =
        ZONAS.get(limpio) ||
        ZONAS.get(
            limpio.replace(/\s/g, '')
        )

    if (
        encontrado &&
        zonaValida(encontrado.zona)
    ) {

        return encontrado
    }

    // Permitir zonas IANA directamente.

    if (
        texto.includes('/') &&
        zonaValida(texto)
    ) {

        return {
            nombre: texto.split('/').pop()
                .replace(/_/g, ' '),

            pais: 'Zona horaria IANA',
            codigo: '',
            zona: texto
        }
    }

    return null
}

// ============================================================
// BÚSQUEDA INTERNACIONAL OPEN-METEO
// ============================================================

async function buscarCiudad(texto) {

    const entrada = String(texto || '')
        .trim()

    if (!entrada) {

        return buscarLocal('uruguay')
    }

    if (entrada.length > 100) {

        throw new Error('INVALID_CITY')
    }

    const local = buscarLocal(entrada)

    if (local) return local

    const clave = normalizar(entrada)

    const guardado = cache.get(clave)

    if (
        guardado &&
        guardado.expira > Date.now()
    ) {

        return guardado.datos
    }

    if (consultas.has(clave)) {

        return consultas.get(clave)
    }

    const consulta = (async () => {

        const partes = entrada.split(',')
            .map(valor => valor.trim())
            .filter(Boolean)

        const ciudad = partes[0]

        const paisBuscado = partes.length > 1
            ? normalizar(partes[1])
            : null

        const respuesta = await axios.get(
            'https://geocoding-api.open-meteo.com/v1/search',
            {
                params: {
                    name: ciudad,
                    count: 20,
                    language: 'es',
                    format: 'json'
                },

                timeout: CONFIG.timeout,

                maxContentLength: 1024 * 1024
            }
        )

        const resultados =
            respuesta.data &&
            Array.isArray(respuesta.data.results)

                ? respuesta.data.results

                : []

        const validos = resultados.filter(
            item =>
                item.name &&
                item.timezone &&
                zonaValida(item.timezone)
        )

        let elegido = null

        if (paisBuscado) {

            elegido = validos.find(item =>

                normalizar(item.country) === paisBuscado ||

                normalizar(item.country_code) === paisBuscado ||

                normalizar(item.admin1) === paisBuscado
            )

        } else {

            elegido = validos.find(item =>

                normalizar(item.name) ===
                normalizar(ciudad)

            ) || validos[0]
        }

        if (!elegido) return null

        const datos = {

            nombre: elegido.name,

            pais: elegido.country || '',

            region: elegido.admin1 || '',

            codigo: elegido.country_code || '',

            zona: elegido.timezone
        }

        cache.set(clave, {

            datos,

            expira:
                Date.now() + CONFIG.cacheTiempo
        })

        while (cache.size > CONFIG.maxCache) {

            const primero =
                cache.keys().next().value

            cache.delete(primero)
        }

        return datos

    })()

    consultas.set(clave, consulta)

    try {

        return await consulta

    } finally {

        consultas.delete(clave)
    }
}

// ============================================================
// OBTENER FECHA Y HORA
// ============================================================

function obtenerHora(
    lugar,
    instante = new Date(),
    formato = 24
) {

    const partes = new Intl.DateTimeFormat(
        'en-GB',
        {
            timeZone: lugar.zona,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
        }
    ).formatToParts(instante)

    const valores = {}

    for (const parte of partes) {

        valores[parte.type] = parte.value
    }

    const horas = Number(valores.hour)
    const minutos = Number(valores.minute)
    const segundos = Number(valores.second)

    const hora24 =
        valores.hour + ':' +
        valores.minute + ':' +
        valores.second

    const hora12 =
        String(horas % 12 || 12)
            .padStart(2, '0') +
        ':' + valores.minute +
        ':' + valores.second +
        (horas >= 12 ? ' PM' : ' AM')

    const fecha = new Intl.DateTimeFormat(
        'es-UY',
        {
            timeZone: lugar.zona,
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }
    ).format(instante)

    const dia = new Intl.DateTimeFormat(
        'es-UY',
        {
            timeZone: lugar.zona,
            weekday: 'long'
        }
    ).format(instante)

    const localUTC = Date.UTC(
        Number(valores.year),
        Number(valores.month) - 1,
        Number(valores.day),
        horas,
        minutos,
        segundos
    )

    const instanteUTC =
        Math.floor(
            instante.getTime() / 1000
        ) * 1000

    const offset = Math.round(
        (localUTC - instanteUTC) / 60000
    )

    const offsetTexto =
        'UTC' +
        (offset >= 0 ? '+' : '-') +
        String(
            Math.floor(Math.abs(offset) / 60)
        ).padStart(2, '0') +
        ':' +
        String(
            Math.abs(offset) % 60
        ).padStart(2, '0')

    return {

        ...lugar,

        horas,
        minutos,
        segundos,

        hora: formato === 12
            ? hora12
            : hora24,

        hora24,
        hora12,

        fecha:
            fecha.charAt(0).toUpperCase() +
            fecha.slice(1),

        dia:
            dia.charAt(0).toUpperCase() +
            dia.slice(1),

        fechaISO:
            valores.year + '-' +
            valores.month + '-' +
            valores.day,

        offset,
        offsetTexto,

        bandera: bandera(lugar.codigo),

        momento: obtenerMomento(horas)
    }
}

// ============================================================
// MOMENTOS DEL DÍA
// ============================================================

function obtenerMomento(hora) {

    if (hora >= 5 && hora < 7) {

        return {
            emoji: '🌅',
            nombre: 'Amanecer',
            saludo: '¡Muy buenos días!',
            fondo: '#35284F',
            secundario: '#A74D58',
            color: '#FFD39B'
        }
    }

    if (hora >= 7 && hora < 12) {

        return {
            emoji: '☀️',
            nombre: 'Mañana',
            saludo: '¡Buenos días!',
            fondo: '#123D68',
            secundario: '#176C9E',
            color: '#FFE18B'
        }
    }

    if (hora >= 12 && hora < 18) {

        return {
            emoji: '🌞',
            nombre: 'Tarde',
            saludo: '¡Buenas tardes!',
            fondo: '#154E75',
            secundario: '#197D9B',
            color: '#FFD180'
        }
    }

    if (hora >= 18 && hora < 21) {

        return {
            emoji: '🌇',
            nombre: 'Atardecer',
            saludo: '¡Linda tarde!',
            fondo: '#462849',
            secundario: '#A34D49',
            color: '#FFB878'
        }
    }

    if (hora >= 21) {

        return {
            emoji: '🌙',
            nombre: 'Noche',
            saludo: '¡Buenas noches!',
            fondo: '#080F25',
            secundario: '#24365A',
            color: '#A7CAFF'
        }
    }

    return {
        emoji: '🌌',
        nombre: 'Madrugada',
        saludo: '¡Linda madrugada!',
        fondo: '#090C22',
        secundario: '#29234C',
        color: '#C0B0FF'
    }
}

// ============================================================
// DIFERENCIA HORARIA
// ============================================================

function diferenciaTexto(a, b) {

    const diferencia =
        b.offset - a.offset

    if (diferencia === 0) {

        return 'Tienen la misma hora local.'
    }

    const absoluto =
        Math.abs(diferencia)

    const horas =
        Math.floor(absoluto / 60)

    const minutos =
        absoluto % 60

    const duracion = [

        horas
            ? horas + (horas === 1 ? ' hora' : ' horas')
            : '',

        minutos
            ? minutos + (minutos === 1 ? ' minuto' : ' minutos')
            : ''

    ].filter(Boolean).join(' y ')

    return (
        b.nombre + ' está ' +
        duracion +
        (diferencia > 0
            ? ' por delante de '
            : ' por detrás de ') +
        a.nombre + '.'
    )
}

// ============================================================
// CANVAS — UTILIDADES
// ============================================================

function fuente(ctx, size, bold = false) {

    ctx.font =
        `${bold ? 'bold ' : ''}${size}px ${FUENTE}`
}

function rectangulo(
    ctx, x, y, w, h, radio
) {

    const r = Math.min(
        radio,
        w / 2,
        h / 2
    )

    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)

    ctx.quadraticCurveTo(
        x + w, y,
        x + w, y + r
    )

    ctx.lineTo(x + w, y + h - r)

    ctx.quadraticCurveTo(
        x + w, y + h,
        x + w - r, y + h
    )

    ctx.lineTo(x + r, y + h)

    ctx.quadraticCurveTo(
        x, y + h,
        x, y + h - r
    )

    ctx.lineTo(x, y + r)

    ctx.quadraticCurveTo(
        x, y,
        x + r, y
    )

    ctx.closePath()
}

function textoAjustado(
    ctx,
    texto,
    x,
    y,
    ancho,
    size,
    color,
    bold = false
) {

    let actual = size

    fuente(ctx, actual, bold)

    while (
        ctx.measureText(texto).width > ancho &&
        actual > 14
    ) {

        actual -= 2

        fuente(ctx, actual, bold)
    }

    ctx.fillStyle = color

    ctx.fillText(
        texto,
        x,
        y,
        ancho
    )
}

// ============================================================
// FONDO DINÁMICO
// ============================================================

function dibujarFondo(
    ctx,
    W,
    H,
    momento
) {

    const fondo =
        ctx.createLinearGradient(
            0, 0, W, H
        )

    fondo.addColorStop(
        0,
        momento.fondo
    )

    fondo.addColorStop(
        1,
        momento.secundario
    )

    ctx.fillStyle = fondo

    ctx.fillRect(
        0, 0, W, H
    )

    const brillo =
        ctx.createRadialGradient(
            W / 2, H / 3, 0,
            W / 2, H / 3, W / 1.5
        )

    brillo.addColorStop(
        0,
        momento.color + '22'
    )

    brillo.addColorStop(
        1,
        momento.color + '00'
    )

    ctx.fillStyle = brillo

    ctx.fillRect(
        0, 0, W, H
    )

    if (
        ['Noche', 'Madrugada']
            .includes(momento.nombre)
    ) {

        for (let i = 0; i < 100; i++) {

            const x =
                (i * 137 + 31) % W

            const y =
                (i * 193 + 57) % H

            ctx.globalAlpha =
                0.2 + (i % 4) * 0.1

            ctx.fillStyle = '#FFFFFF'

            ctx.beginPath()

            ctx.arc(
                x,
                y,
                i % 3 + 1,
                0,
                Math.PI * 2
            )

            ctx.fill()
        }

        ctx.globalAlpha = 1
    }
}

// ============================================================
// DIBUJAR RELOJ ANALÓGICO
// ============================================================

function dibujarReloj(
    ctx,
    x,
    y,
    radio,
    datos
) {

    ctx.save()

    ctx.translate(x, y)

    const color =
        datos.momento.color

    // Borde exterior

    ctx.beginPath()

    ctx.arc(
        0, 0, radio,
        0, Math.PI * 2
    )

    ctx.fillStyle = '#FFFFFF15'
    ctx.fill()

    ctx.strokeStyle = color
    ctx.lineWidth = radio * 0.018
    ctx.stroke()

    // Interior

    ctx.beginPath()

    ctx.arc(
        0, 0, radio * 0.92,
        0, Math.PI * 2
    )

    ctx.fillStyle = '#081326'
    ctx.fill()

    // Marcas de minutos

    for (let i = 0; i < 60; i++) {

        const angulo =
            i * Math.PI / 30

        const exterior =
            radio * 0.86

        const interior =
            radio * (
                i % 5 === 0
                    ? 0.75
                    : 0.82
            )

        ctx.beginPath()

        ctx.moveTo(
            Math.sin(angulo) * interior,
            -Math.cos(angulo) * interior
        )

        ctx.lineTo(
            Math.sin(angulo) * exterior,
            -Math.cos(angulo) * exterior
        )

        ctx.strokeStyle =
            i % 5 === 0
                ? '#FFFFFF'
                : '#64748B'

        ctx.lineWidth =
            radio * (
                i % 5 === 0
                    ? 0.018
                    : 0.007
            )

        ctx.stroke()
    }

    // Números

    fuente(
        ctx,
        Math.round(radio * 0.15),
        true
    )

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#FFFFFF'

    for (let n = 1; n <= 12; n++) {

        const angulo =
            n * Math.PI / 6

        ctx.fillText(
            String(n),
            Math.sin(angulo) * radio * 0.61,
            -Math.cos(angulo) * radio * 0.61
        )
    }

    // Agujas

    function aguja(
        angulo,
        longitud,
        ancho,
        colorAguja,
        cola = 0
    ) {

        ctx.beginPath()

        ctx.moveTo(
            -Math.sin(angulo) * cola,
            Math.cos(angulo) * cola
        )

        ctx.lineTo(
            Math.sin(angulo) * longitud,
            -Math.cos(angulo) * longitud
        )

        ctx.lineWidth = ancho
        ctx.lineCap = 'round'
        ctx.strokeStyle = colorAguja
        ctx.stroke()
    }

    const anguloHora = (
        datos.horas % 12 +
        datos.minutos / 60 +
        datos.segundos / 3600
    ) * Math.PI / 6

    const anguloMinuto = (
        datos.minutos +
        datos.segundos / 60
    ) * Math.PI / 30

    const anguloSegundo =
        datos.segundos * Math.PI / 30

    aguja(
        anguloHora,
        radio * 0.43,
        radio * 0.055,
        '#FFFFFF'
    )

    aguja(
        anguloMinuto,
        radio * 0.68,
        radio * 0.035,
        color
    )

    aguja(
        anguloSegundo,
        radio * 0.78,
        radio * 0.012,
        '#FF9A76',
        radio * 0.12
    )

    // Centro

    ctx.beginPath()

    ctx.arc(
        0, 0,
        radio * 0.045,
        0, Math.PI * 2
    )

    ctx.fillStyle = '#FFFFFF'
    ctx.fill()

    ctx.restore()
}

// ============================================================
// TARJETA INDIVIDUAL
// ============================================================

async function tarjetaHora(datos) {

    const W = 1000
    const H = 1120

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    const color =
        datos.momento.color

    dibujarFondo(
        ctx, W, H,
        datos.momento
    )

    ctx.strokeStyle = color + '88'
    ctx.lineWidth = 2

    rectangulo(
        ctx, 25, 25,
        W - 50,
        H - 50,
        35
    )

    ctx.stroke()

    ctx.textAlign = 'center'

    fuente(ctx, 25, true)

    ctx.fillStyle = color

    ctx.fillText(
        'HORA MUNDIAL ULTRA',
        500, 80
    )

    textoAjustado(
        ctx,
        datos.nombre.toUpperCase(),
        500, 150,
        870, 65,
        '#FFFFFF',
        true
    )

    textoAjustado(
        ctx,
        datos.pais,
        500, 195,
        850, 30,
        '#D6E5FA'
    )

    dibujarReloj(
        ctx,
        500,
        445,
        205,
        datos
    )

    textoAjustado(
        ctx,
        datos.hora,
        500, 760,
        870, 90,
        '#FFFFFF',
        true
    )

    fuente(ctx, 32, true)

    ctx.fillStyle = color

    ctx.fillText(
        datos.momento.saludo,
        500, 815
    )

    rectangulo(
        ctx,
        65, 855,
        870, 165,
        25
    )

    ctx.fillStyle = '#FFFFFF12'
    ctx.fill()

    textoAjustado(
        ctx,
        datos.fecha,
        500, 900,
        810, 30,
        '#FFFFFF'
    )

    fuente(ctx, 35, true)

    ctx.fillStyle = color

    ctx.fillText(
        datos.offsetTexto,
        500, 950
    )

    textoAjustado(
        ctx,
        datos.zona,
        500, 990,
        810, 22,
        '#D6E5FA'
    )

    fuente(ctx, 23, true)

    ctx.fillStyle = color

    ctx.fillText(
        'WHATSAPP-BOT • ULTRA V2',
        500, 1070
    )

    return sharp(
        canvas.toBuffer('image/png')
    )
        .jpeg({ quality: 88 })
        .toBuffer()
}

// ============================================================
// TARJETA MUNDIAL
// ============================================================

async function tarjetaMundo(datos) {

    const columnas = 2

    const filas = Math.ceil(
        datos.length / columnas
    )

    const W = 1000

    const H =
        180 + filas * 350 + 70

    const canvas = createCanvas(W, H)

    const ctx = canvas.getContext('2d')

    dibujarFondo(
        ctx, W, H,
        obtenerMomento(23)
    )

    ctx.textAlign = 'center'

    fuente(ctx, 45, true)

    ctx.fillStyle = '#FFFFFF'

    ctx.fillText(
        'RELOJ MUNDIAL',
        500, 75
    )

    fuente(ctx, 24)

    ctx.fillStyle = '#A7CAFF'

    ctx.fillText(
        'Diferentes lugares, un mismo instante',
        500, 120
    )

    for (let i = 0; i < datos.length; i++) {

        const item = datos[i]

        const columna = i % 2

        const fila =
            Math.floor(i / 2)

        const x =
            35 + columna * 475

        const y =
            155 + fila * 350

        const centro = x + 227

        rectangulo(
            ctx,
            x, y,
            455, 330,
            25
        )

        ctx.fillStyle = '#FFFFFF0D'
        ctx.fill()

        textoAjustado(
            ctx,
            item.nombre.toUpperCase(),
            centro, y + 38,
            420, 30,
            '#FFFFFF',
            true
        )

        dibujarReloj(
            ctx,
            centro,
            y + 145,
            87,
            item
        )

        ctx.textAlign = 'center'

        textoAjustado(
            ctx,
            item.hora,
            centro, y + 260,
            420, 43,
            item.momento.color,
            true
        )

        fuente(ctx, 23)

        ctx.fillStyle = '#FFFFFF'

        ctx.fillText(
            item.dia +
            ' • ' +
            item.offsetTexto,
            centro,
            y + 295
        )

        fuente(ctx, 19)

        ctx.fillStyle = '#A7CAFF'

        ctx.fillText(
            item.fechaISO,
            centro,
            y + 319
        )
    }

    fuente(ctx, 25, true)

    ctx.fillStyle = '#A7CAFF'

    ctx.fillText(
        'WHATSAPP-BOT — WORLD CLOCK',
        500,
        H - 35
    )

    return sharp(
        canvas.toBuffer('image/png')
    )
        .jpeg({ quality: 86 })
        .toBuffer()
}

// ============================================================
// FORMATO INDIVIDUAL
// ============================================================

function formatoHora(datos) {

    return `
╭━━〔 ${datos.momento.emoji} *HORA MUNDIAL ULTRA* 〕━━╮
┃
┃ ${datos.bandera} *${datos.nombre.toUpperCase()}*
┃ 🌎 País: ${datos.pais}
┃
┣━━〔 🕒 HORA LOCAL 〕━━┫
┃
┃ ⏰ Hora: *${datos.hora}*
┃ 📅 Fecha: ${datos.fecha}
┃ 🌐 Zona: ${datos.zona}
┃ 🌍 UTC: ${datos.offsetTexto}
┃
┣━━〔 ${datos.momento.emoji} MOMENTO DEL DÍA 〕━━┫
┃
┃ ${datos.momento.nombre}
┃ ${datos.momento.saludo}
┃
╰━━〔 🐼 WHATSAPP-BOT 〕━━╯
`.trim()
}

// ============================================================
// FORMATO MUNDIAL
// ============================================================

function formatoMundo(datos) {

    const bloques = datos.map(item =>

        `${item.bandera} *${item.nombre}*\n` +
        `⏰ ${item.hora}\n` +
        `📅 ${item.dia} ${item.fechaISO}\n` +
        `🌐 ${item.offsetTexto}`
    )

    return `
╭━━〔 🌎 *RELOJ MUNDIAL* 〕━━╮

${bloques.join('\n\n')}

╰━━〔 🐼 WHATSAPP-BOT 〕━━╯
`.trim()
}

// ============================================================
// MENÚ
// ============================================================

function menu(prefix) {

    return `
╭━━━〔 🕒 *HORA ULTRA V2* 〕━━━⬣
┃
┃ 🤖 WhatsApp-Bot
┃ 👑 Anónimo🐼
┃ 🌎 Reloj internacional
┃
┣━━〔 ⏰ HORA LOCAL 〕━━┫
┃
┃ ${prefix}hora
┃ ${prefix}hora Mercedes
┃ ${prefix}hora Argentina
┃ ${prefix}hora Japón
┃ ${prefix}hora Nueva York
┃ ${prefix}hora UTC
┃
┣━━〔 🌍 HORA MUNDIAL 〕━━┫
┃
┃ ${prefix}hora mundo
┃ ${prefix}horamundo
┃ ${prefix}hora Uruguay | Japón
┃ ${prefix}hora Uruguay | México | España
┃
┣━━〔 🔄 DIFERENCIA HORARIA 〕━━┫
┃
┃ ${prefix}diferencia Uruguay Japón
┃ ${prefix}diferencia Nueva York | Madrid
┃
┣━━〔 🔢 FORMATOS 〕━━┫
┃
┃ ${prefix}hora 12h México
┃ ${prefix}hora 24h Japón
┃
┣━━〔 💾 UBICACIÓN PERSONAL 〕━━┫
┃
┃ ${prefix}sethora Mercedes
┃ ${prefix}mihora
┃ ${prefix}sethora borrar
┃
┣━━〔 🔎 BÚSQUEDA GLOBAL 〕━━┫
┃
┃ ${prefix}hora ciudad, país
┃ ${prefix}hora Córdoba, España
┃ ${prefix}hora Córdoba, Argentina
┃ ${prefix}hora Asia/Tokyo
┃ ${prefix}hora lista
┃
┣━━〔 ⚙️ SISTEMA 〕━━┫
┃
┃ 🎨 Relojes personalizados
┃ 🌐 Búsqueda internacional
┃ 💾 Memoria permanente
┃ 👑 Admins sin cooldown
┃ 🔑 Sin API Key
┃
╰━━━〔 🐼 WHATSAPP-BOT 〕━━━⬣
`.trim()
}

// ============================================================
// LISTA DE LUGARES
// ============================================================

function listaLugares() {

    const paises = new Map()

    for (const datos of ZONAS.values()) {

        if (!paises.has(datos.pais)) {

            paises.set(
                datos.pais,
                new Set()
            )
        }

        paises.get(datos.pais)
            .add(datos.nombre)
    }

    const bloques = []

    for (const [pais, ciudades] of paises) {

        bloques.push(
            `🌎 *${pais}*\n` +
            [...ciudades].join(', ')
        )
    }

    return `
╭━━〔 🌐 *CIUDADES OFFLINE* 〕━━╮

${bloques.join('\n\n')}

╰━━〔 🐼 WHATSAPP-BOT 〕━━╯

💡 También podés buscar otras ciudades mediante internet.
`.trim()
}

// ============================================================
// SEPARAR CIUDADES
// ============================================================

function separarCiudades(texto) {

    const entrada =
        String(texto || '').trim()

    if (entrada.includes('|')) {

        return entrada.split('|')
            .map(item => item.trim())
            .filter(Boolean)
    }

    // Primero comprobar el nombre completo.

    if (buscarLocal(entrada)) {

        return [entrada]
    }

    // Ciudad y país: se conserva como
    // una sola consulta geográfica.

    if (entrada.includes(',')) {

        return [entrada]
    }

    // Detectar dos lugares conocidos.

    const palabras =
        entrada.split(/\s+/)

    for (let i = 1; i < palabras.length; i++) {

        const primero =
            palabras.slice(0, i).join(' ')

        const segundo =
            palabras.slice(i).join(' ')

        if (
            buscarLocal(primero) &&
            buscarLocal(segundo)
        ) {

            return [
                primero,
                segundo
            ]
        }
    }

    return [entrada]
}

// ============================================================
// REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    try {

        await conn.sendMessage(
            m.chat,
            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )

    } catch {}
}

// ============================================================
// ENVIAR TARJETA CON FALLBACK
// ============================================================

async function enviarResultado(
    conn,
    m,
    datos,
    caption
) {

    let imagen = null

    if (CONFIG.imagenes) {

        try {

            imagen = datos.length === 1

                ? await tarjetaHora(datos[0])

                : await tarjetaMundo(datos)

        } catch (error) {

            console.error(
                '[HORA ULTRA] Canvas:',
                error.message
            )
        }
    }

    if (imagen) {

        return conn.sendMessage(
            m.chat,
            {
                image: imagen,
                caption
            },
            {
                quoted: m
            }
        )
    }

    return conn.sendMessage(
        m.chat,
        {
            text: caption
        },
        {
            quoted: m
        }
    )
}

// ============================================================
// LIMPIEZA DE COOLDOWNS
// ============================================================

function limpiarMapas() {

    const ahora = Date.now()

    for (const [id, tiempo] of cooldowns) {

        if (
            ahora - tiempo >= CONFIG.cooldown
        ) {

            cooldowns.delete(id)
        }
    }

    for (const [id, tiempo] of avisos) {

        if (ahora - tiempo >= 15000) {

            avisos.delete(id)
        }
    }

    for (const [id, datos] of cache) {

        if (datos.expira <= ahora) {

            cache.delete(id)
        }
    }
}

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text = '',
        command = '',
        usedPrefix = '.',
        isAdmin,
        isOwner,
        isROwner
    }
) => {

    // Exclusivamente grupos.

    if (!m.isGroup) return

    if (
        !String(m.chat || '')
            .endsWith('@g.us')
    ) {

        return
    }

    const comando = normalizar(command)

    let entrada =
        String(text || '').trim()

    const responder = contenido =>

        conn.sendMessage(
            m.chat,
            { text: contenido },
            { quoted: m }
        )

    const usuario = await obtenerUsuario(
        conn,
        m
    )

    if (!usuario) return

    const exento =
        isAdmin === true ||
        isOwner === true ||
        isROwner === true ||
        m.fromMe === true

    limpiarMapas()

    // ========================================================
    // MENÚ
    // ========================================================

    if (
        comando === 'menuhora' ||
        comando === 'horamenu' ||
        ['menu', 'ayuda'].includes(
            normalizar(entrada)
        )
    ) {

        return responder(
            menu(usedPrefix)
        )
    }

    // ========================================================
    // COOLDOWN
    // ========================================================

    if (!exento) {

        const ultimo =
            cooldowns.get(usuario) || 0

        const restante =
            CONFIG.cooldown -
            (Date.now() - ultimo)

        if (restante > 0) {

            const clave =
                m.chat + '|' + usuario

            if (!avisos.has(clave)) {

                avisos.set(
                    clave,
                    Date.now()
                )

                return responder(
                    '🕒 ¡El reloj no se va a escapar! ' +
                    `Esperá *${Math.ceil(restante / 1000)} segundos*.`
                )
            }

            return reaccionar(
                conn,
                m,
                '⏳'
            )
        }
    }

    // ========================================================
    // CONTROL DE PROCESOS
    // ========================================================

    if (procesando.has(usuario)) {

        return
    }

    if (
        procesando.size >= CONFIG.maxConcurrent
    ) {

        return reaccionar(
            conn,
            m,
            '⏳'
        )
    }

    procesando.add(usuario)

    try {

        // ====================================================
        // LISTA OFFLINE
        // ====================================================

        if (
            normalizar(entrada) === 'lista' ||
            comando === 'horalista'
        ) {

            await responder(
                listaLugares()
            )

            if (!exento) {

                cooldowns.set(
                    usuario,
                    Date.now()
                )
            }

            return
        }

        // ====================================================
        // GUARDAR UBICACIÓN PERSONAL
        // ====================================================

        if (comando === 'sethora') {

            if (!entrada) {

                const guardado =
                    database.usuarios[usuario]

                return responder(

                    guardado

                        ? `📍 Tu ubicación guardada es *${guardado.nombre}, ${guardado.pais}*.`

                        : `📍 Usá ${usedPrefix}sethora Mercedes`
                )
            }

            if (
                ['borrar', 'eliminar']
                    .includes(normalizar(entrada))
            ) {

                delete database.usuarios[usuario]

                guardarBase()

                await responder(
                    '🗑️ Tu ubicación guardada fue eliminada.'
                )

                if (!exento) {

                    cooldowns.set(
                        usuario,
                        Date.now()
                    )
                }

                return
            }

            const lugar =
                await buscarCiudad(entrada)

            if (!lugar) {

                return responder(
                    '❌ No encontré esa ubicación.'
                )
            }

            database.usuarios[usuario] = {

                nombre: lugar.nombre,

                pais: lugar.pais,

                codigo: lugar.codigo,

                zona: lugar.zona,

                actualizado:
                    new Date().toISOString()
            }

            guardarBase()

            await responder(
                `💾 Ubicación guardada: ${bandera(lugar.codigo)} *${lugar.nombre}, ${lugar.pais}*\n\n` +
                `Consultala con ${usedPrefix}mihora`
            )

            if (!exento) {

                cooldowns.set(
                    usuario,
                    Date.now()
                )
            }

            return
        }

        // ====================================================
        // FORMATO 12 / 24 HORAS
        // ====================================================

        let formato = 24

        const formatoMatch = entrada.match(
            /^(12h|24h|am\/pm)(?:\s+|$)/i
        )

        if (formatoMatch) {

            formato =
                formatoMatch[1].toLowerCase() === '24h'
                    ? 24
                    : 12

            entrada = entrada.slice(
                formatoMatch[0].length
            ).trim()
        }

        let lugares = []

        // ====================================================
        // UBICACIÓN PERSONAL
        // ====================================================

        if (comando === 'mihora') {

            const guardado =
                database.usuarios[usuario]

            if (
                !guardado ||
                !zonaValida(guardado.zona)
            ) {

                return responder(
                    '📍 Primero guardá tu ubicación.\n\n' +
                    `Ejemplo: ${usedPrefix}sethora Mercedes`
                )
            }

            lugares.push(guardado)

        // ====================================================
        // RELOJ MUNDIAL
        // ====================================================

        } else if (
            comando === 'horamundo' ||
            normalizar(entrada) === 'mundo' ||
            normalizar(entrada) === 'mundial'
        ) {

            lugares = [

                'uruguay',
                'argentina',
                'mexico',
                'nueva york',
                'espana',
                'japon'

            ].map(buscarLocal)
                .filter(Boolean)

        // ====================================================
        // CONSULTA NORMAL O COMPARACIÓN
        // ====================================================

        } else {

            if (
                !entrada &&
                comando === 'diferencia'
            ) {

                return responder(
                    `🌎 Ejemplo: ${usedPrefix}diferencia Uruguay | Japón`
                )
            }

            const nombres = separarCiudades(
                entrada || 'uruguay'
            )

            if (
                nombres.length > CONFIG.maxCiudades
            ) {

                return responder(
                    `⚠️ Podés comparar hasta ${CONFIG.maxCiudades} ciudades.`
                )
            }

            if (
                comando === 'diferencia' &&
                nombres.length !== 2
            ) {

                return responder(
                    '⚠️ Ingresá dos lugares separados por |.\n\n' +
                    `${usedPrefix}diferencia Uruguay | Japón`
                )
            }

            await reaccionar(
                conn,
                m,
                '🔎'
            )

            for (const nombre of nombres) {

                const lugar =
                    await buscarCiudad(nombre)

                if (!lugar) {

                    return responder(
                        `❌ No encontré *${nombre.slice(0, 100)}*.\n\n` +
                        'Probá indicando ciudad y país.\n' +
                        `Ejemplo: ${usedPrefix}hora Córdoba, España`
                    )
                }

                lugares.push(lugar)
            }
        }

        if (!lugares.length) {

            return responder(
                '❌ No encontré lugares válidos.'
            )
        }

        // ====================================================
        // MISMO INSTANTE PARA TODOS LOS RELOJES
        // ====================================================

        const instante = new Date()

        const datos = lugares.map(lugar =>

            obtenerHora(
                lugar,
                instante,
                formato
            )
        )

        // ====================================================
        // RESPUESTA INDIVIDUAL
        // ====================================================

        if (datos.length === 1) {

            await enviarResultado(
                conn,
                m,
                datos,
                formatoHora(datos[0])
            )

        // ====================================================
        // RESPUESTA COMPARATIVA
        // ====================================================

        } else {

            let caption =
                formatoMundo(datos)

            if (datos.length === 2) {

                caption +=
                    '\n\n🔄 *Diferencia horaria:*\n' +
                    diferenciaTexto(
                        datos[0],
                        datos[1]
                    )
            }

            await enviarResultado(
                conn,
                m,
                datos,
                caption
            )
        }

        if (!exento) {

            cooldowns.set(
                usuario,
                Date.now()
            )
        }

        await reaccionar(
            conn,
            m,
            datos.length === 1

                ? datos[0].momento.emoji

                : '🌎'
        )

    } catch (error) {

        console.error(
            '[HORA ULTRA V2] ERROR:',
            error.message
        )

        if (
            error.output &&
            error.output.statusCode === 428
        ) {

            return
        }

        await reaccionar(
            conn,
            m,
            '❌'
        )

        try {

            if (
                error.code === 'ECONNABORTED' ||
                error.code === 'ENOTFOUND' ||
                error.code === 'ETIMEDOUT' ||
                error.code === 'ECONNRESET'
            ) {

                return await responder(
                    '🌐 La búsqueda internacional no está disponible.\n\n' +
                    `Usá ${usedPrefix}hora lista para consultar ciudades offline.`
                )
            }

            if (
                error.message === 'INVALID_CITY'
            ) {

                return await responder(
                    '⚠️ El nombre de la ciudad es demasiado largo.'
                )
            }

            await responder(
                '⚠️ No pude completar la consulta horaria. Intentá nuevamente.'
            )

        } catch {}

    } finally {

        procesando.delete(usuario)
    }
}

// ============================================================
// REGISTRO DEL PLUGIN
// ============================================================

handler.help = [
    'hora',
    'hora <ciudad>',
    'hora <país>',
    'hora mundo',
    'hora lista',
    'hora 12h <ciudad>',
    'hora 24h <ciudad>',
    'horamundo',
    'diferencia <ciudad> | <ciudad>',
    'sethora <ciudad>',
    'mihora',
    'menuhora'
]

handler.tags = ['utilidad']

handler.command =
    /^(hora|time|horamundo|menuhora|horamenu|horalista|diferencia|sethora|mihora)$/i

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

console.log(
    '[HORA ULTRA V2] Sistema horario cargado correctamente.'
)

export default handler
