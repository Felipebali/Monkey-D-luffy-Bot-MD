/** plugins/hora.js | WHATSAPP-BOT HORA MUNDIAL V3.0 SMART CLOCK
 * Node.js 24 | Baileys ESM | conservación de hora-usuarios.json V2
 */
import axios from 'axios'
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import { LRUCache } from 'lru-cache'
import writeFileAtomic from 'write-file-atomic'
import fs from 'node:fs'
import { promises as fsp } from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const CONFIG = { archivo: path.resolve('./database/hora-usuarios.json'), cooldown: 30000,
  timeout: 8000, maxConcurrent: 3, maxCola: 30, maxCiudades: 6, imagenes: true }
const KEY = Symbol.for('whatsapp-bot.hora.v3')
if (!globalThis[KEY]) globalThis[KEY] = {
  geo: new LRUCache({max: 500, ttl: 24*3600000}),
  fallos: new LRUCache({max: 250, ttl: 60000}),
  cooldown: new LRUCache({max: 20000, ttl: CONFIG.cooldown}),
  avisos: new LRUCache({max: 20000, ttl: 15000}),
  enCurso: new Set(), consultas: new Map(), queue: [], workers: 0,
  db: null, escritura: Promise.resolve(), fuentes: null
}
const mem = globalThis[KEY]
function normalizar(s='') {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .toLowerCase().replace(/\s+/g,' ').trim()
}
function zonaValida(zona) {
  if (typeof zona !== 'string' || !zona) return false
  try { new Intl.DateTimeFormat('es-UY',{timeZone:zona}); return true } catch { return false }
}
function bandera(codigo) {
  return /^[A-Z]{2}$/.test(codigo || '') ?
    String.fromCodePoint(...codigo.split('').map(x=>x.charCodeAt(0)+127397)) : '🌎'
}
const LUGARES = []
const ZONAS = new Map()

function registrar(nombre, pais, codigo, zona, alias = []) {

    const datos = {
        nombre,
        pais,
        codigo,
        zona
    }

    LUGARES.push(datos)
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
    ['chile', 'santiago de chile']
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
    ['bolivia']
)

registrar(
    'Lima', 'Perú', 'PE',
    'America/Lima',
    ['peru']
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
    ['canarias']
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
    ['suiza']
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
    ['japon', 'tokyo']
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
    ['emiratos', 'emiratos arabes']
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


registrar('Valparaíso','Chile','CL','America/Santiago')
registrar('Cusco','Perú','PE','America/Lima')
registrar('Santa Cruz de la Sierra','Bolivia','BO','America/La_Paz',['santa cruz'])
registrar('Tenerife','España','ES','Atlantic/Canary')
registrar('Zúrich','Suiza','CH','Europe/Zurich',['zurich'])
registrar('Osaka','Japón','JP','Asia/Tokyo')
registrar('Abu Dabi','Emiratos Árabes Unidos','AE','Asia/Dubai',['abu dhabi'])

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


// Identidades del mismo usuario: nunca se identifica un LID por sus dígitos.
function jid(id) {
  const raw=String(id||'').replace(/:\d+@/,'@')
  return /^\d+@(lid|s\.whatsapp\.net)$/.test(raw) ? raw : ''
}
async function identidad(conn,m) {
  const ids=new Set()
  for(const id of [m.sender,m.key?.participant,m.key?.participantAlt,m.senderAlt].map(jid).filter(Boolean)){
    if(![...ids].some(x=>x.split('@')[1]===id.split('@')[1]))ids.add(id)
  }
  const mapping=conn.signalRepository?.lidMapping
  // El par PN/LID se utiliza solo cuando es suministrado por el mensaje o por Baileys.
  for (const id of [...ids]) {
    try {
      if (id.endsWith('@lid') && typeof mapping?.getPNForLID==='function' && ![...ids].some(x=>x.endsWith('@s.whatsapp.net'))) {
        const pn=jid(await mapping.getPNForLID(id)); if(pn.endsWith('@s.whatsapp.net')) ids.add(pn)
      }
      if (id.endsWith('@s.whatsapp.net') && typeof mapping?.getLIDForPN==='function' && ![...ids].some(x=>x.endsWith('@lid'))) {
        const lid=jid(await mapping.getLIDForPN(id)); if(lid.endsWith('@lid')) ids.add(lid)
      }
    } catch {}
  }
  // Recuperar el par ya verificado en una guardada anterior si la sesión
  // actual todavía no conoce la relación. Nunca asociar por semejanza numérica.
  if(ids.size===1){
    const solo=[...ids][0], estado=await leerBase()
    const pares=estado.datos.identidades
    const alterno=jid(pares?.[solo])
    if(alterno&&pares?.[alterno]===solo&&solo.split('@')[1]!==alterno.split('@')[1])ids.add(alterno)
  }
  const lista=[...ids]
  return { ids:lista, principal:lista.find(x=>x.endsWith('@s.whatsapp.net')) || lista[0] || '' }
}
function registroValido(x) {
  return x && typeof x==='object' && typeof x.nombre==='string' && zonaValida(x.zona)
}
function parseBase(raw) {
  const db=JSON.parse(raw)
  if (!db || !db.usuarios || typeof db.usuarios!=='object' || Array.isArray(db.usuarios)) throw Error('INVALID_DB')
  return {...db, usuarios:Object.assign(Object.create(null), db.usuarios),
    identidades:Object.assign(Object.create(null),db.identidades&&typeof db.identidades==='object'&&!Array.isArray(db.identidades)?db.identidades:{})}
}
async function leerBase() {
  if (!mem.db) mem.db=(async()=>{
    try { return {datos:parseBase(await fsp.readFile(CONFIG.archivo,'utf8')),soloLectura:false} }
    catch (e) {
      if(e.code==='ENOENT'){
        try {return {datos:parseBase(await fsp.readFile(CONFIG.archivo+'.bak','utf8')),soloLectura:true}}
        catch(backupError){
          if(backupError.code==='ENOENT')return {datos:{version:3,usuarios:Object.create(null)},soloLectura:false}
          return {datos:{version:3,usuarios:Object.create(null)},soloLectura:true}
        }
      }
      // Nunca sobrescribir un archivo principal dañado. El respaldo permite consultar.
      console.error('[HORA V3] Base principal no legible:',e.message)
      try { return {datos:parseBase(await fsp.readFile(CONFIG.archivo+'.bak','utf8')),soloLectura:true} }
      catch { return {datos:{version:3,usuarios:Object.create(null)},soloLectura:true} }
    }
  })()
  return mem.db
}
async function mutarBase(fn) {
  const job=mem.escritura.then(async()=>{
    const estado=await leerBase()
    if(estado.soloLectura) throw Error('DB_READ_ONLY')
    const next={...estado.datos,version:3,usuarios:Object.assign(Object.create(null),estado.datos.usuarios),
      identidades:Object.assign(Object.create(null),estado.datos.identidades)}
    fn(next.usuarios,next.identidades)
    await fsp.mkdir(path.dirname(CONFIG.archivo),{recursive:true})
    await writeFileAtomic(CONFIG.archivo+'.bak',JSON.stringify(estado.datos,null,2),{mode:0o600})
    await writeFileAtomic(CONFIG.archivo,JSON.stringify(next,null,2),{mode:0o600})
    estado.datos=next
  })
  mem.escritura=job.catch(()=>{})
  return job
}
function obtenerGuardado(base,identidad) {
  return identidad.ids.map(x=>base.usuarios[x]).filter(registroValido).sort((a,b)=>
    String(b.actualizado||'').localeCompare(String(a.actualizado||'')))[0] || null
}

// Búsqueda con calificadores: no reemplazar silenciosamente una ciudad por otra.
const paisNombre=new Intl.DisplayNames(['es'],{type:'region'})
const paisNombreEn=new Intl.DisplayNames(['en'],{type:'region'})
function coincidePais(pais,code,calificador) {
  const k=normalizar(calificador)
  const candidatos=[pais,code]
  if(/^[A-Z]{2}$/.test(code||'')) candidatos.push(paisNombre.of(code),paisNombreEn.of(code))
  if(code==='US') candidatos.push('usa','eeuu','ee. uu.')
  if(code==='GB') candidatos.push('uk','reino unido')
  return candidatos.some(x=>normalizar(x)===k)
}
function partesConsulta(texto) {return String(texto||'').split(',').map(x=>x.trim()).filter(Boolean)}
function buscarLocal(texto) {
  const [nombre,...filtros]=partesConsulta(texto)
  if(!nombre)return null
  if (nombre.includes('/') && zonaValida(nombre) && !filtros.length)
    return {nombre:nombre.split('/').pop().replace(/_/g,' '),pais:'Zona horaria IANA',codigo:'',zona:nombre}
  const k=normalizar(nombre)
  const candidatos=[ZONAS.get(k),ZONAS.get(k.replace(/\s/g,'')),
     ...LUGARES.filter(x=>normalizar(x.nombre)===k)].filter(Boolean)
  return candidatos.find(x=>zonaValida(x.zona)&&filtros.every(f=>coincidePais(x.pais,x.codigo,f)||normalizar(x.region)===normalizar(f)))||null
}
const esperar=ms=>new Promise(r=>setTimeout(r,ms))
function reintentar(e){return !e.response && /ECONN|ETIMEDOUT|EAI_AGAIN|ENOTFOUND/i.test(e.code||'') || [500,502,503,504].includes(e.response?.status)}
async function geocoding(ciudad) {
  for(let i=0;i<2;i++) {
    try {
      return await axios.get('https://geocoding-api.open-meteo.com/v1/search',{
        params:{name:ciudad,count:40,language:'es',format:'json'},timeout:CONFIG.timeout,
        maxContentLength:1024*1024
      })
    } catch(e) {
      if(i===1||!reintentar(e))throw e
      await esperar(250)
    }
  }
}
async function buscarCiudad(texto) {
  const entrada=String(texto||'').trim()||'uruguay'
  if(entrada.length>100||/[\u0000-\u001F\u007F]/.test(entrada))throw Error('INVALID_CITY')
  const local=buscarLocal(entrada)
  if(local)return local
  const clave=normalizar(entrada)
  if(mem.geo.has(clave))return mem.geo.get(clave)
  if(mem.fallos.has(clave))return null
  if(mem.consultas.has(clave))return mem.consultas.get(clave)
  const consulta=(async()=>{
    const [ciudad,...filtros]=partesConsulta(entrada)
    const r=await geocoding(ciudad)
    const candidatos=(Array.isArray(r.data?.results)?r.data.results:[]).filter(x=>
      x.name&&zonaValida(x.timezone)&&filtros.every(f=>coincidePais(x.country,x.country_code,f)||
      [x.admin1,x.admin2,x.admin3].some(y=>normalizar(y)===normalizar(f))))
    candidatos.sort((a,b)=>{
      const score=x=>(normalizar(x.name)===normalizar(ciudad)?4:0)+(!filtros.length&&x.country_code==='UY'?2:0)
      return score(b)-score(a)
    })
    const x=candidatos[0]
    if(!x){mem.fallos.set(clave,true);return null}
    const lugar={nombre:x.name,pais:x.country||'',region:x.admin1||'',codigo:x.country_code||'',zona:x.timezone}
    mem.geo.set(clave,lugar)
    return lugar
  })()
  mem.consultas.set(clave,consulta)
  try{return await consulta}finally{mem.consultas.delete(clave)}
}
function encolar(fn) {
  if(mem.queue.length>=CONFIG.maxCola) return Promise.reject(Error('QUEUE_FULL'))
  return new Promise((resolve,reject)=>{mem.queue.push({fn,resolve,reject});despachar()})
}
function despachar(){
  while(mem.workers<CONFIG.maxConcurrent&&mem.queue.length){
    const {fn,resolve,reject}=mem.queue.shift()
    mem.workers++
    Promise.resolve().then(fn).then(resolve,reject).finally(()=>{mem.workers--;despachar()})
  }
}

// Diseño: íconos vectoriales, sin emojis en el Canvas.
function fuentes(){
  if(mem.fuentes)return mem.fuentes
  let f='DejaVu Sans, sans-serif'
  try{
    const base=path.dirname(require.resolve('@fontsource/roboto/package.json'))
    for(const peso of [400,700]){
      for(const ext of ['woff2','woff']){
        const p=path.join(base,'files','roboto-latin-'+peso+'-normal.'+ext)
        if(fs.existsSync(p)&&GlobalFonts.registerFromPath(p,'Hora Roboto')){f='"Hora Roboto", DejaVu Sans, sans-serif';break}
      }
    }
  }catch{}
  mem.fuentes=f
  return f
}
const W=1000, white='#FFFFFF', sub='#D7E5F5'
function text(ctx,s,x,y,size=24,color=white,bold=false,align='left',width=0){
  ctx.save();s=String(s??'').replace(/[\u0000-\u001f\u007f]/g,' ')
  const font=()=>ctx.font=(bold?'700 ':'400 ')+size+'px '+fuentes()
  font()
  while(width&&ctx.measureText(s).width>width&&size>14){size--;font()}
  if(width&&ctx.measureText(s).width>width){
    const list=[...new Intl.Segmenter('es',{granularity:'grapheme'}).segment(s)].map(x=>x.segment)
    while(list.length&&ctx.measureText(list.join('')+'…').width>width)list.pop()
    s=list.join('')+'…'
  }
  ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(s,x,y);ctx.restore()
}
function panel(ctx,x,y,w,h,color='#FFFFFF12'){
  ctx.beginPath();ctx.roundRect(x,y,w,h,26);ctx.fillStyle=color;ctx.fill()
  ctx.strokeStyle='#FFFFFF20';ctx.lineWidth=1.5;ctx.stroke()
}
function fondo(h,momento){
  const canvas=createCanvas(W,h),ctx=canvas.getContext('2d')
  const g=ctx.createLinearGradient(0,0,W,h);g.addColorStop(0,momento.fondo);g.addColorStop(1,momento.secundario)
  ctx.fillStyle=g;ctx.fillRect(0,0,W,h)
  return {canvas,ctx}
}
function line(ctx,x,y,x2,y2,c,w=2){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()}
function reloj(ctx,cx,cy,r,d){
  const accent=d.momento.color
  ctx.beginPath();ctx.arc(cx,cy,r,0,2*Math.PI);ctx.fillStyle='#0B162844';ctx.fill()
  ctx.strokeStyle='#FFFFFF50';ctx.lineWidth=2;ctx.stroke()
  for(let i=0;i<60;i++){
    const a=i*Math.PI/30-Math.PI/2, p=i%5===0
    line(ctx,cx+Math.cos(a)*r*(p?.83:.91),cy+Math.sin(a)*r*(p?.83:.91),
      cx+Math.cos(a)*r*.95,cy+Math.sin(a)*r*.95,p?accent:'#FFFFFF70',p?3:1)
  }
  for(let n=1;n<=12;n++){
    const a=n*Math.PI/6-Math.PI/2
    text(ctx,n,cx+Math.cos(a)*r*.67,cy+Math.sin(a)*r*.67,Math.round(r*.135),white,true,'center')
  }
  const hand=(a,len,c,w)=>line(ctx,cx,cy,cx+Math.cos(a-Math.PI/2)*len,cy+Math.sin(a-Math.PI/2)*len,c,w)
  hand((d.horas%12+d.minutos/60+d.segundos/3600)*Math.PI/6,r*.43,white,r*.045)
  hand((d.minutos+d.segundos/60)*Math.PI/30,r*.65,white,r*.028)
  hand(d.segundos*Math.PI/30,r*.76,accent,r*.012)
  ctx.beginPath();ctx.arc(cx,cy,r*.045,0,Math.PI*2);ctx.fillStyle=accent;ctx.fill()
}
function iconoMomento(ctx,x,y,size,h,color){
  const noche=h<5||h>=21
  if(noche){
    ctx.beginPath();ctx.arc(x,y,size*.38,.5,Math.PI*1.75)
    ctx.quadraticCurveTo(x-size*.04,y+size*.02,x+size*.335,y+size*.18)
    ctx.fillStyle=color;ctx.closePath();ctx.fill()
  }else{
    const r=size*.23
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill()
    for(let i=0;i<8;i++){const a=i*Math.PI/4;line(ctx,x+Math.cos(a)*r*1.45,y+Math.sin(a)*r*1.45,x+Math.cos(a)*r*1.9,y+Math.sin(a)*r*1.9,color,2.5)}
  }
}
function diferenciaCorta(a,b){
  const val=b.offset-a.offset, abs=Math.abs(val)
  if(!val)return 'Misma hora'
  return (val>0?'+':'−')+(Math.floor(abs/60)?Math.floor(abs/60)+' h':'')+(abs%60?(abs>=60?' ':'')+abs%60+' min':'')
}
function diaRelativo(a,b){
  const dif=Math.round((Date.parse(b.fechaISO)-Date.parse(a.fechaISO))/86400000)
  return dif===0?'Mismo día':dif===1?'Día siguiente':dif===-1?'Día anterior':(dif>0?'+':'')+dif+' días'
}
function tarjetaHora(d){
  const H=850,{canvas,ctx}=fondo(H,d.momento)
  const c=d.momento.color
  text(ctx,'HORA LOCAL',44,43,21,c,true)
  text(ctx,d.offsetTexto,956,43,21,sub,true,'right')
  text(ctx,d.nombre,44,115,62,white,true,'left',912)
  text(ctx,[d.region,d.pais].filter(Boolean).join(', '),46,172,27,sub,false,'left',908)
  panel(ctx,44,218,912,392)
  reloj(ctx,263,414,158,d)
  text(ctx,d.hora,675,356,66,white,true,'center',470)
  iconoMomento(ctx,675,449,65,d.horas,c)
  text(ctx,d.momento.nombre,675,506,27,c,true,'center',440)
  text(ctx,d.momento.saludo,675,549,22,sub,false,'center',450)
  panel(ctx,44,635,912,142)
  text(ctx,'FECHA LOCAL',67,665,19,sub,true)
  text(ctx,d.fecha,67,706,30,white,true,'left',860)
  text(ctx,d.zona,67,749,23,sub,false,'left',860)
  text(ctx,'WHATSAPP-BOT',44,817,18,sub,true)
  text(ctx,'Reloj al momento de la consulta',956,817,18,sub,false,'right')
  return canvas.toBuffer('image/jpeg',89)
}
function tarjetaMundo(datos){
  const columnas=2, rows=Math.ceil(datos.length/columnas), H=180+rows*373+60
  const {canvas,ctx}=fondo(H,obtenerMomento(23)), base=datos[0]
  text(ctx,'RELOJ MUNDIAL',42,55,45,white,true)
  text(ctx,'Referencia: '+base.nombre,44,118,25,sub,false,'left',912)
  datos.forEach((d,i)=>{
    const x=44+(i%2)*465, y=157+Math.floor(i/2)*373, w=447, c=d.momento.color
    panel(ctx,x,y,w,353,d.momento.secundario+'65')
    text(ctx,d.nombre,x+20,y+30,30,white,true,'left',w-40)
    text(ctx,d.pais,x+20,y+65,22,sub,false,'left',w-40)
    reloj(ctx,x+100,y+175,76,d)
    text(ctx,d.hora,x+301,y+148,39,white,true,'center',220)
    iconoMomento(ctx,x+301,y+208,44,d.horas,c)
    text(ctx,d.momento.nombre,x+301,y+246,19,c,true,'center',220)
    text(ctx,d.dia+' · '+d.fechaISO,x+20,y+281,21,sub,false,'left',w-40)
    text(ctx,d.offsetTexto,x+20,y+321,23,white,true)
    text(ctx,i===0?'Referencia':diferenciaCorta(base,d),x+w-20,y+321,22,c,true,'right',215)
  })
  text(ctx,'WHATSAPP-BOT',44,H-31,18,sub,true)
  text(ctx,'Mismo instante · Horas locales',956,H-31,18,sub,false,'right')
  return canvas.toBuffer('image/jpeg',88)
}

function formatoHora(d){
  return [d.bandera+' *'+d.nombre+'*'+(d.pais?' · '+d.pais:''),
    '',d.momento.emoji+' *'+d.hora+'* · '+d.momento.nombre,
    '📅 '+d.fecha,'🌐 '+d.offsetTexto+' · '+d.zona,'',d.momento.saludo].join('\n')
}
function formatoMundo(datos){
  const a=datos[0]
  return '🌎 *RELOJ MUNDIAL*\n\n'+datos.map((d,i)=>d.bandera+' *'+d.nombre+'* · '+d.hora+
    '\n'+d.dia+' '+d.fechaISO+' · '+d.offsetTexto+(i?' · '+diferenciaCorta(a,d):'')).join('\n\n')+
    (datos.length===2?'\n\n🔄 '+diferenciaTexto(a,datos[1])+'\n📅 '+diaRelativo(a,datos[1])+'.':'\n\n_Referencia: '+a.nombre+'._')
}
function menu(p){
  return ['🕒 *HORA MUNDIAL*','',p+'hora Mercedes — hora local',p+'hora mundo — seis relojes',
    p+'hora 12h México — AM/PM',p+'hora Uruguay | Japón — comparar',
    p+'diferencia Nueva York | Madrid',p+'sethora Mercedes — guardar ubicación',
    p+'mihora — tu hora',p+'sethora borrar — eliminar ubicación',p+'hora lista — ciudades offline',
    '', '🌐 Para distinguir ciudades: '+p+'hora Córdoba, España'].join('\n')
}
function listaLugares(){
  const paises=new Map()
  for(const d of LUGARES){if(!paises.has(d.pais))paises.set(d.pais,new Set());paises.get(d.pais).add(d.nombre)}
  return '🌐 *CIUDADES OFFLINE*\n\n'+[...paises].map(([p,c])=>'*'+p+'*\n'+[...c].join(', ')).join('\n\n')+
    '\n\nTambién podés buscar otras ciudades.'
}
function separarCiudades(entrada){
  if(entrada.includes('|'))return entrada.split('|').map(x=>x.trim()).filter(Boolean)
  if(buscarLocal(entrada)||entrada.includes(','))return [entrada]
  const palabras=entrada.split(/\s+/)
  for(let i=1;i<palabras.length;i++){
    const a=palabras.slice(0,i).join(' '),b=palabras.slice(i).join(' ')
    if(buscarLocal(a)&&buscarLocal(b))return [a,b]
  }
  return [entrada]
}
async function reaccionar(conn,m,emoji){try{await conn.sendMessage(m.chat,{react:{text:emoji,key:m.key}})}catch{}}
async function enviarResultado(conn,m,datos){
  const caption=datos.length===1?formatoHora(datos[0]):formatoMundo(datos)
  let image
  if(CONFIG.imagenes){try{image=datos.length===1?tarjetaHora(datos[0]):tarjetaMundo(datos)}catch(e){console.warn('[HORA V3] Canvas:',e.message)}}
  return conn.sendMessage(m.chat,image?{image,mimetype:'image/jpeg',caption}:{text:caption},{quoted:m})
}
const handler=async(m,{conn,text='',args=[],command='hora',usedPrefix='.',isOwner,isROwner,isAdmin})=>{
  if(!m.chat?.endsWith('@g.us'))return
  const cmd=normalizar(command), p=usedPrefix||'.'
  let entrada=String(text||args.join(' ')).trim()
  const responder=contenido=>conn.sendMessage(m.chat,{text:contenido},{quoted:m})
  if(['menuhora','horamenu'].includes(cmd)||['menu','ayuda'].includes(normalizar(entrada)))return responder(menu(p))
  let identidadActual
  try{identidadActual=await identidad(conn,m)}catch{return}
  const {principal,ids}=identidadActual
  if(!principal)return
  const exento=Boolean(isOwner||isROwner||isAdmin||m.fromMe||m.key?.fromMe)
  if(!exento){
    const last=Math.max(0,...ids.map(x=>mem.cooldown.get(x)||0)),resto=CONFIG.cooldown-(Date.now()-last)
    if(resto>0){
      if(ids.some(x=>mem.avisos.has(m.chat+'|'+x)))return reaccionar(conn,m,'⏳')
      ids.forEach(x=>mem.avisos.set(m.chat+'|'+x,true))
      return responder('⏳ Esperá *'+Math.ceil(resto/1000)+' segundos*.')
    }
  }
  if(ids.some(x=>mem.enCurso.has(x)))return reaccionar(conn,m,'⏳')
  ids.forEach(x=>mem.enCurso.add(x))
  const recibido=Date.now()
  try{
    if(mem.workers>=CONFIG.maxConcurrent)void reaccionar(conn,m,'⏳')
    const ok=await encolar(async()=>{
      if(Date.now()-recibido>120000)throw Error('QUEUE_EXPIRED')
      if(cmd==='horalista'||normalizar(entrada)==='lista'){await responder(listaLugares());return true}
      if(cmd==='sethora'){
        const estado=await leerBase(),guardado=obtenerGuardado(estado.datos,identidadActual)
        if(!entrada){await responder(guardado?'📍 Tu ubicación: *'+guardado.nombre+', '+guardado.pais+'*.':'📍 Usá '+p+'sethora Mercedes');return false}
        if(['borrar','eliminar'].includes(normalizar(entrada))){
          await mutarBase((u,pares)=>ids.forEach(x=>{delete u[x];if(pares[pares[x]]===x)delete pares[pares[x]];delete pares[x]}))
          await responder('🗑️ Ubicación eliminada.');return true
        }
        const lugar=await buscarCiudad(entrada)
        if(!lugar){await responder('📍 No encontré esa ubicación. Indicá ciudad y país.');return false}
        await mutarBase((u,pares)=>{
          const pn=ids.find(x=>x.endsWith('@s.whatsapp.net')),lid=ids.find(x=>x.endsWith('@lid'))
          if(pn&&lid){
            for(const x of [pn,lid]){const previo=pares[x];if(previo&&pares[previo]===x)delete pares[previo];delete pares[x]}
            pares[pn]=lid;pares[lid]=pn
          }
          const registro={...lugar,actualizado:new Date().toISOString()}
          ids.forEach(x=>{u[x]=registro})
        })
        await responder(lugar.codigo?bandera(lugar.codigo)+' *'+lugar.nombre+'* · '+lugar.pais+'\n✅ Ubicación guardada. Consultala con '+p+'mihora':
          '📍 *'+lugar.nombre+'*\n✅ Ubicación guardada. Consultala con '+p+'mihora')
        return true
      }
      let formato=24
      const match=entrada.match(/^(12h|24h|am\/pm)(?:\s+|$)/i)
      if(match){formato=match[1].toLowerCase()==='24h'?24:12;entrada=entrada.slice(match[0].length).trim()}
      let lugares=[]
      if(cmd==='mihora'){
        const {datos}=await leerBase(), guardado=obtenerGuardado(datos,identidadActual)
        if(!guardado){await responder('📍 Guardá tu ubicación con '+p+'sethora Mercedes');return false}
        lugares=[guardado]
      }else if(cmd==='horamundo'||['mundo','mundial'].includes(normalizar(entrada))){
        lugares=['uruguay','argentina','mexico','nueva york','espana','japon'].map(buscarLocal).filter(Boolean)
      }else{
        const nombres=separarCiudades(entrada||'uruguay')
        if(!nombres.length||nombres.length>CONFIG.maxCiudades||(cmd==='diferencia'&&nombres.length!==2)){
          await responder(cmd==='diferencia'?'🌎 Usá '+p+'diferencia Uruguay | Japón':'🌎 Podés comparar hasta 6 ciudades.');return false
        }
        await reaccionar(conn,m,'🔎')
        // Secuencial dentro de cada trabajo: límite real de consultas simultáneas.
        for(const nombre of nombres){
          const lugar=await buscarCiudad(nombre)
          if(!lugar){await responder('📍 No encontré *'+nombre.slice(0,100)+'*. Probá con ciudad y país.');return false}
          lugares.push(lugar)
        }
      }
      const instante=new Date(),datos=lugares.map(l=>obtenerHora(l,instante,formato))
      await enviarResultado(conn,m,datos)
      await reaccionar(conn,m,datos.length===1?datos[0].momento.emoji:'🌎')
      return true
    })
    if(ok&&!exento)ids.forEach(x=>mem.cooldown.set(x,Date.now()))
  }catch(e){
    console.error('[HORA V3]',e.response?.status||e.code||e.message)
    await reaccionar(conn,m,'❌')
    const mensajes={INVALID_CITY:'📍 Escribí un nombre de ciudad válido (máximo 100 caracteres).',
      QUEUE_FULL:'⏳ Hay muchas consultas en espera. Probá en unos segundos.',
      QUEUE_EXPIRED:'⏳ La consulta tardó demasiado. Volvé a intentarlo.',
      DB_READ_ONLY:'⚠️ No pude escribir la base de ubicaciones. Los datos existentes no se modificaron.'}
    await responder(mensajes[e.message]||'⚠️ No pude completar la consulta. Probá '+p+'hora lista para ver las ciudades disponibles sin internet.').catch(()=>{})
  }finally{ids.forEach(x=>mem.enCurso.delete(x))}
}
handler.help=['hora','hora <ciudad>','hora <país>','hora mundo','hora lista','hora 12h <ciudad>','hora 24h <ciudad>','horamundo','diferencia <ciudad> | <ciudad>','sethora <ciudad>','mihora','menuhora']
handler.tags=['utilidad']
handler.command=/^(hora|time|horamundo|menuhora|horamenu|horalista|diferencia|sethora|mihora)$/i
handler.group=true
export default handler
