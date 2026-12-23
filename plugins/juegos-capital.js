
/**
 * ============================================================
 * 🌍 WHATSAPP-BOT — CAPITAL WORLD ULTRA V4.0 — GEOGRAPHY CHAMPIONS
 * 📂 plugins/juegos-capital.js
 * ============================================================
 * 187 países y capitales.
 * 5 continentes y 3 dificultades.
 * Ranking independiente por grupo.
 * Estadísticas persistentes.
 * Puntos, rachas, rangos y pistas.
 * Menciones compatibles con PN y LID.
 * Aviso de juegos desactivados cada 15 segundos.
 * Protección antispam.
 * Exclusivamente grupos.
 * Canvas y Roboto opcionales; respaldo en texto.
 * Sin operadores ||= ni encadenamiento opcional.
 * ============================================================
 */

import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
let canvasApi = null
try {
    canvasApi = require('@napi-rs/canvas')
    try { canvasApi.GlobalFonts.registerFromPath(require.resolve('@fontsource/roboto/files/roboto-latin-400-normal.woff2'), 'Roboto') } catch {}
} catch {}

const CONFIG = {
    cooldownError: 3500,
    cooldownAviso: 15000,
    cooldownPista: 8000,
    maxRanking: 10,

    niveles: {
        facil: {
            nombre: 'Fácil',
            emoji: '🟢',
            tiempo: 30,
            puntos: 10
        },

        normal: {
            nombre: 'Normal',
            emoji: '🟡',
            tiempo: 25,
            puntos: 20
        },

        dificil: {
            nombre: 'Difícil',
            emoji: '🔴',
            tiempo: 20,
            puntos: 30
        }
    }
}

// ============================================================
// 🌎 BASE DE DATOS DE PAÍSES Y CAPITALES
// País, capital, bandera, continente, dificultad y alias.
// ============================================================

const PAISES = [

    // ========================================================
    // 🌎 AMÉRICA
    // ========================================================

    ['Uruguay', 'Montevideo', '🇺🇾', 'america', 'facil'],
    ['Argentina', 'Buenos Aires', '🇦🇷', 'america', 'facil'],
    ['Brasil', 'Brasilia', '🇧🇷', 'america', 'facil'],
    ['Chile', 'Santiago', '🇨🇱', 'america', 'facil', ['Santiago de Chile']],
    ['Paraguay', 'Asunción', '🇵🇾', 'america', 'facil'],
    ['Perú', 'Lima', '🇵🇪', 'america', 'facil'],
    ['Bolivia', 'Sucre', '🇧🇴', 'america', 'normal'],
    ['Ecuador', 'Quito', '🇪🇨', 'america', 'facil'],
    ['Colombia', 'Bogotá', '🇨🇴', 'america', 'facil'],
    ['Venezuela', 'Caracas', '🇻🇪', 'america', 'facil'],
    ['Guyana', 'Georgetown', '🇬🇾', 'america', 'dificil'],
    ['Surinam', 'Paramaribo', '🇸🇷', 'america', 'dificil'],
    ['México', 'Ciudad de México', '🇲🇽', 'america', 'facil', ['CDMX', 'Mexico DF', 'Distrito Federal']],
    ['Guatemala', 'Ciudad de Guatemala', '🇬🇹', 'america', 'normal', ['Guatemala']],
    ['Belice', 'Belmopán', '🇧🇿', 'america', 'dificil'],
    ['Honduras', 'Tegucigalpa', '🇭🇳', 'america', 'normal'],
    ['El Salvador', 'San Salvador', '🇸🇻', 'america', 'normal'],
    ['Nicaragua', 'Managua', '🇳🇮', 'america', 'normal'],
    ['Costa Rica', 'San José', '🇨🇷', 'america', 'normal'],
    ['Panamá', 'Ciudad de Panamá', '🇵🇦', 'america', 'normal', ['Panama']],
    ['Cuba', 'La Habana', '🇨🇺', 'america', 'facil', ['Habana']],
    ['Haití', 'Puerto Príncipe', '🇭🇹', 'america', 'normal', ['Port au Prince']],
    ['República Dominicana', 'Santo Domingo', '🇩🇴', 'america', 'facil'],
    ['Estados Unidos', 'Washington D. C.', '🇺🇸', 'america', 'facil', ['Washington', 'Washington DC', 'Washington D C']],
    ['Canadá', 'Ottawa', '🇨🇦', 'america', 'normal'],
    ['Jamaica', 'Kingston', '🇯🇲', 'america', 'normal'],
    ['Bahamas', 'Nasáu', '🇧🇸', 'america', 'dificil', ['Nassau']],
    ['Barbados', 'Bridgetown', '🇧🇧', 'america', 'dificil'],
    ['Trinidad y Tobago', 'Puerto España', '🇹🇹', 'america', 'dificil', ['Puerto de España', 'Port of Spain']],
    ['Granada', 'Saint George’s', '🇬🇩', 'america', 'dificil', ['Saint Georges']],
    ['Dominica', 'Roseau', '🇩🇲', 'america', 'dificil'],
    ['Santa Lucía', 'Castries', '🇱🇨', 'america', 'dificil'],
    ['Antigua y Barbuda', 'Saint John’s', '🇦🇬', 'america', 'dificil', ['Saint Johns']],
    ['San Cristóbal y Nieves', 'Basseterre', '🇰🇳', 'america', 'dificil'],
    ['San Vicente y las Granadinas', 'Kingstown', '🇻🇨', 'america', 'dificil'],

    // ========================================================
    // 🌍 EUROPA
    // ========================================================

    ['España', 'Madrid', '🇪🇸', 'europa', 'facil'],
    ['Portugal', 'Lisboa', '🇵🇹', 'europa', 'facil'],
    ['Francia', 'París', '🇫🇷', 'europa', 'facil'],
    ['Alemania', 'Berlín', '🇩🇪', 'europa', 'facil'],
    ['Italia', 'Roma', '🇮🇹', 'europa', 'facil'],
    ['Reino Unido', 'Londres', '🇬🇧', 'europa', 'facil', ['London']],
    ['Irlanda', 'Dublín', '🇮🇪', 'europa', 'normal'],
    ['Bélgica', 'Bruselas', '🇧🇪', 'europa', 'normal'],
    ['Países Bajos', 'Ámsterdam', '🇳🇱', 'europa', 'normal'],
    ['Suiza', 'Berna', '🇨🇭', 'europa', 'normal'],
    ['Austria', 'Viena', '🇦🇹', 'europa', 'normal'],
    ['Polonia', 'Varsovia', '🇵🇱', 'europa', 'normal'],
    ['Grecia', 'Atenas', '🇬🇷', 'europa', 'facil'],
    ['Noruega', 'Oslo', '🇳🇴', 'europa', 'normal'],
    ['Suecia', 'Estocolmo', '🇸🇪', 'europa', 'normal'],
    ['Dinamarca', 'Copenhague', '🇩🇰', 'europa', 'normal'],
    ['Finlandia', 'Helsinki', '🇫🇮', 'europa', 'normal'],
    ['Islandia', 'Reikiavik', '🇮🇸', 'europa', 'dificil', ['Reykjavik']],
    ['Ucrania', 'Kiev', '🇺🇦', 'europa', 'normal', ['Kyiv']],
    ['Rumania', 'Bucarest', '🇷🇴', 'europa', 'normal'],
    ['Hungría', 'Budapest', '🇭🇺', 'europa', 'normal'],
    ['Croacia', 'Zagreb', '🇭🇷', 'europa', 'dificil'],
    ['Serbia', 'Belgrado', '🇷🇸', 'europa', 'normal'],
    ['Bulgaria', 'Sofía', '🇧🇬', 'europa', 'normal'],
    ['Eslovaquia', 'Bratislava', '🇸🇰', 'europa', 'dificil'],
    ['Eslovenia', 'Liubliana', '🇸🇮', 'europa', 'dificil', ['Ljubljana']],
    ['Albania', 'Tirana', '🇦🇱', 'europa', 'dificil'],
    ['Rusia', 'Moscú', '🇷🇺', 'europa', 'facil'],
    ['República Checa', 'Praga', '🇨🇿', 'europa', 'normal'],
    ['Estonia', 'Tallin', '🇪🇪', 'europa', 'dificil', ['Tallinn']],
    ['Letonia', 'Riga', '🇱🇻', 'europa', 'dificil'],
    ['Lituania', 'Vilna', '🇱🇹', 'europa', 'dificil', ['Vilnius']],
    ['Bielorrusia', 'Minsk', '🇧🇾', 'europa', 'dificil'],
    ['Moldavia', 'Chisináu', '🇲🇩', 'europa', 'dificil', ['Chisinau', 'Kishinev']],
    ['Montenegro', 'Podgorica', '🇲🇪', 'europa', 'dificil'],
    ['Bosnia y Herzegovina', 'Sarajevo', '🇧🇦', 'europa', 'dificil'],
    ['Macedonia del Norte', 'Skopie', '🇲🇰', 'europa', 'dificil', ['Skopje']],
    ['Andorra', 'Andorra la Vieja', '🇦🇩', 'europa', 'dificil', ['Andorra la Vella']],
    ['Mónaco', 'Mónaco', '🇲🇨', 'europa', 'normal'],
    ['San Marino', 'San Marino', '🇸🇲', 'europa', 'normal'],
    ['Malta', 'La Valeta', '🇲🇹', 'europa', 'dificil', ['Valletta']],
    ['Liechtenstein', 'Vaduz', '🇱🇮', 'europa', 'dificil'],
    ['Luxemburgo', 'Luxemburgo', '🇱🇺', 'europa', 'normal'],
    ['Ciudad del Vaticano', 'Ciudad del Vaticano', '🇻🇦', 'europa', 'normal', ['Vaticano']],

    // ========================================================
    // 🌏 ASIA
    // ========================================================

    ['China', 'Pekín', '🇨🇳', 'asia', 'facil', ['Beijing']],
    ['Japón', 'Tokio', '🇯🇵', 'asia', 'facil', ['Tokyo']],
    ['Corea del Sur', 'Seúl', '🇰🇷', 'asia', 'facil', ['Seoul']],
    ['Corea del Norte', 'Pionyang', '🇰🇵', 'asia', 'dificil', ['Pyongyang']],
    ['India', 'Nueva Delhi', '🇮🇳', 'asia', 'normal', ['New Delhi']],
    ['Pakistán', 'Islamabad', '🇵🇰', 'asia', 'normal'],
    ['Afganistán', 'Kabul', '🇦🇫', 'asia', 'normal'],
    ['Irán', 'Teherán', '🇮🇷', 'asia', 'normal'],
    ['Irak', 'Bagdad', '🇮🇶', 'asia', 'normal'],
    ['Turquía', 'Ankara', '🇹🇷', 'asia', 'normal'],
    ['Arabia Saudita', 'Riad', '🇸🇦', 'asia', 'normal', ['Riyadh']],
    ['Emiratos Árabes Unidos', 'Abu Dabi', '🇦🇪', 'asia', 'normal', ['Abu Dhabi']],
    ['Qatar', 'Doha', '🇶🇦', 'asia', 'normal'],
    ['Jordania', 'Amán', '🇯🇴', 'asia', 'dificil', ['Amman']],
    ['Israel', 'Jerusalén', '🇮🇱', 'asia', 'normal', ['Jerusalem']],
    ['Tailandia', 'Bangkok', '🇹🇭', 'asia', 'normal'],
    ['Vietnam', 'Hanói', '🇻🇳', 'asia', 'normal'],
    ['Filipinas', 'Manila', '🇵🇭', 'asia', 'normal'],
    ['Singapur', 'Singapur', '🇸🇬', 'asia', 'normal'],
    ['Nepal', 'Katmandú', '🇳🇵', 'asia', 'dificil', ['Kathmandu']],
    ['Bangladés', 'Daca', '🇧🇩', 'asia', 'dificil', ['Dhaka']],
    ['Mongolia', 'Ulán Bator', '🇲🇳', 'asia', 'dificil', ['Ulaanbaatar']],
    ['Camboya', 'Nom Pen', '🇰🇭', 'asia', 'dificil', ['Phnom Penh']],
    ['Laos', 'Vientián', '🇱🇦', 'asia', 'dificil', ['Vientiane']],
    ['Myanmar', 'Naipyidó', '🇲🇲', 'asia', 'dificil', ['Naypyidaw']],
    ['Kazajistán', 'Astaná', '🇰🇿', 'asia', 'dificil', ['Astana']],
    ['Uzbekistán', 'Taskent', '🇺🇿', 'asia', 'dificil', ['Tashkent']],
    ['Kirguistán', 'Biskek', '🇰🇬', 'asia', 'dificil', ['Bishkek']],
    ['Tayikistán', 'Dusambé', '🇹🇯', 'asia', 'dificil', ['Dushanbe']],
    ['Turkmenistán', 'Asjabad', '🇹🇲', 'asia', 'dificil', ['Ashgabat']],
    ['Omán', 'Mascate', '🇴🇲', 'asia', 'dificil', ['Muscat']],
    ['Kuwait', 'Ciudad de Kuwait', '🇰🇼', 'asia', 'normal', ['Kuwait']],
    ['Baréin', 'Manama', '🇧🇭', 'asia', 'dificil'],
    ['Líbano', 'Beirut', '🇱🇧', 'asia', 'normal'],
    ['Siria', 'Damasco', '🇸🇾', 'asia', 'normal'],
    ['Bután', 'Timbu', '🇧🇹', 'asia', 'dificil', ['Thimphu']],
    ['Maldivas', 'Malé', '🇲🇻', 'asia', 'dificil'],
    ['Brunéi', 'Bandar Seri Begawan', '🇧🇳', 'asia', 'dificil'],
    ['Timor Oriental', 'Dili', '🇹🇱', 'asia', 'dificil'],
    ['Armenia', 'Ereván', '🇦🇲', 'asia', 'dificil', ['Yerevan']],
    ['Georgia', 'Tiflis', '🇬🇪', 'asia', 'dificil', ['Tbilisi']],
    ['Azerbaiyán', 'Bakú', '🇦🇿', 'asia', 'dificil', ['Baku']],
    ['Chipre', 'Nicosia', '🇨🇾', 'asia', 'dificil'],
    ['Malasia', 'Kuala Lumpur', '🇲🇾', 'asia', 'normal'],

    // ========================================================
    // 🌍 ÁFRICA
    // ========================================================

    ['Egipto', 'El Cairo', '🇪🇬', 'africa', 'facil', ['Cairo']],
    ['Marruecos', 'Rabat', '🇲🇦', 'africa', 'normal'],
    ['Argelia', 'Argel', '🇩🇿', 'africa', 'normal'],
    ['Túnez', 'Túnez', '🇹🇳', 'africa', 'normal'],
    ['Libia', 'Trípoli', '🇱🇾', 'africa', 'normal'],
    ['Sudáfrica', 'Pretoria', '🇿🇦', 'africa', 'normal', ['Ciudad del Cabo', 'Cape Town', 'Bloemfontein']],
    ['Nigeria', 'Abuya', '🇳🇬', 'africa', 'dificil', ['Abuja']],
    ['Kenia', 'Nairobi', '🇰🇪', 'africa', 'normal'],
    ['Etiopía', 'Adís Abeba', '🇪🇹', 'africa', 'dificil', ['Addis Ababa']],
    ['Ghana', 'Acra', '🇬🇭', 'africa', 'dificil', ['Accra']],
    ['Senegal', 'Dakar', '🇸🇳', 'africa', 'normal'],
    ['Tanzania', 'Dodoma', '🇹🇿', 'africa', 'dificil'],
    ['Uganda', 'Kampala', '🇺🇬', 'africa', 'dificil'],
    ['Angola', 'Luanda', '🇦🇴', 'africa', 'normal'],
    ['Mozambique', 'Maputo', '🇲🇿', 'africa', 'dificil'],
    ['Madagascar', 'Antananarivo', '🇲🇬', 'africa', 'dificil'],
    ['Zambia', 'Lusaka', '🇿🇲', 'africa', 'dificil'],
    ['Zimbabue', 'Harare', '🇿🇼', 'africa', 'dificil'],
    ['Botsuana', 'Gaborone', '🇧🇼', 'africa', 'dificil'],
    ['Namibia', 'Windhoek', '🇳🇦', 'africa', 'dificil'],
    ['Ruanda', 'Kigali', '🇷🇼', 'africa', 'dificil'],
    ['Somalia', 'Mogadiscio', '🇸🇴', 'africa', 'dificil', ['Mogadishu']],
    ['Camerún', 'Yaundé', '🇨🇲', 'africa', 'dificil', ['Yaounde']],
    ['Malí', 'Bamako', '🇲🇱', 'africa', 'dificil'],
    ['Níger', 'Niamey', '🇳🇪', 'africa', 'dificil'],
    ['Chad', 'Yamena', '🇹🇩', 'africa', 'dificil', ['Ndjamena', 'N Djamena']],
    ['Mauritania', 'Nuakchot', '🇲🇷', 'africa', 'dificil', ['Nouakchott']],
    ['Burkina Faso', 'Uagadugú', '🇧🇫', 'africa', 'dificil', ['Ouagadougou']],
    ['República Democrática del Congo', 'Kinsasa', '🇨🇩', 'africa', 'dificil', ['Kinshasa']],
    ['República del Congo', 'Brazzaville', '🇨🇬', 'africa', 'dificil'],
    ['Gabón', 'Libreville', '🇬🇦', 'africa', 'dificil'],
    ['Guinea', 'Conakri', '🇬🇳', 'africa', 'dificil', ['Conakry']],
    ['Guinea-Bisáu', 'Bisáu', '🇬🇼', 'africa', 'dificil', ['Bissau']],
    ['Sierra Leona', 'Freetown', '🇸🇱', 'africa', 'dificil'],
    ['Liberia', 'Monrovia', '🇱🇷', 'africa', 'dificil'],
    ['Costa de Marfil', 'Yamusukro', '🇨🇮', 'africa', 'dificil', ['Yamoussoukro']],
    ['Togo', 'Lomé', '🇹🇬', 'africa', 'dificil'],
    ['Benín', 'Porto Novo', '🇧🇯', 'africa', 'dificil'],
    ['Gambia', 'Banjul', '🇬🇲', 'africa', 'dificil'],
    ['Cabo Verde', 'Praia', '🇨🇻', 'africa', 'dificil'],
    ['Burundi', 'Gitega', '🇧🇮', 'africa', 'dificil'],
    ['Malaui', 'Lilongüe', '🇲🇼', 'africa', 'dificil', ['Lilongwe']],
    ['Lesoto', 'Maseru', '🇱🇸', 'africa', 'dificil'],
    ['Eritrea', 'Asmara', '🇪🇷', 'africa', 'dificil'],
    ['Yibuti', 'Yibuti', '🇩🇯', 'africa', 'dificil', ['Djibouti']],
    ['Sudán del Sur', 'Yuba', '🇸🇸', 'africa', 'dificil', ['Juba']],
    ['Mauricio', 'Port Louis', '🇲🇺', 'africa', 'dificil'],
    ['Seychelles', 'Victoria', '🇸🇨', 'africa', 'dificil'],
    ['Comoras', 'Moroni', '🇰🇲', 'africa', 'dificil'],
    ['República Centroafricana', 'Bangui', '🇨🇫', 'africa', 'dificil'],
    ['Santo Tomé y Príncipe', 'Santo Tomé', '🇸🇹', 'africa', 'dificil'],

    // ========================================================
    // 🌊 OCEANÍA
    // ========================================================

    ['Australia', 'Canberra', '🇦🇺', 'oceania', 'facil'],
    ['Nueva Zelanda', 'Wellington', '🇳🇿', 'oceania', 'normal'],
    ['Fiyi', 'Suva', '🇫🇯', 'oceania', 'dificil'],
    ['Samoa', 'Apia', '🇼🇸', 'oceania', 'dificil'],
    ['Tonga', 'Nukualofa', '🇹🇴', 'oceania', 'dificil', ["Nuku'alofa"]],
    ['Vanuatu', 'Port Vila', '🇻🇺', 'oceania', 'dificil'],
    ['Papúa Nueva Guinea', 'Puerto Moresby', '🇵🇬', 'oceania', 'dificil', ['Port Moresby']],
    ['Islas Salomón', 'Honiara', '🇸🇧', 'oceania', 'dificil'],
    ['Kiribati', 'Tarawa Sur', '🇰🇮', 'oceania', 'dificil', ['South Tarawa']],
    ['Tuvalu', 'Funafuti', '🇹🇻', 'oceania', 'dificil'],
    ['Palaos', 'Ngerulmud', '🇵🇼', 'oceania', 'dificil'],
    ['Micronesia', 'Palikir', '🇫🇲', 'oceania', 'dificil'],
    ['Islas Marshall', 'Majuro', '🇲🇭', 'oceania', 'dificil']
]

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

if (!global.capitalWorld) {

    global.capitalWorld = {
        partidas: new Map(),
        recientes: new Map(),
        iniciando: new Map(),
        avisos: new Map()
    }
}

const memoria = global.capitalWorld
for (const k of ['partidas', 'recientes', 'iniciando', 'avisos']) {
    if (!(memoria[k] instanceof Map)) memoria[k] = new Map()
}
function registrarError(error) {
    if (/429|rate[-_ ]?overlimit|too many requests/i.test(String(error?.output?.statusCode || '') + ' ' + String(error?.message || error))) {
        memoria.pausaHasta = Date.now() + 900000
    }
    if (Date.now() - (memoria.ultimoLog || 0) >= 60000) {
        memoria.ultimoLog = Date.now()
        console.warn('[CAPITAL WORLD V4.0]', String(error?.message || error).slice(0, 180))
    }
}
async function enviarSeguro(conn, chat, contenido, opciones) {
    if (!String(chat).endsWith('@g.us') || Date.now() < (memoria.pausaHasta || 0)) throw new Error('Envío pausado o destino inválido')
    try { return await conn.sendMessage(chat, contenido, opciones) }
    catch (error) { registrarError(error); throw error }
}


// Compatibilidad con versiones anteriores.

if (!(memoria.iniciando instanceof Map)) {

    memoria.iniciando = new Map()
}

if (!(memoria.avisos instanceof Map)) {

    memoria.avisos = new Map()
}

// ============================================================
// 🧹 NORMALIZAR TEXTO
// ============================================================

function normalizar(texto = '') {

    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[’'".,!?¡¿]/g, '')
        .replace(/[-_]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

// ============================================================
// 🔧 FUNCIONES AUXILIARES
// ============================================================

function aleatorio(lista) {

    return lista[
        Math.floor(Math.random() * lista.length)
    ]
}

function esGrupo(m) {

    return Boolean(
        m &&
        m.isGroup &&
        String(m.chat || '').endsWith('@g.us')
    )
}

// ============================================================
// 🎮 COMPROBAR CONFIGURACIÓN DE JUEGOS
// ============================================================

function juegosActivos(chat) {

    const data =
        global.db && global.db.data

    const config =
        (data && data.chats && data.chats[chat]) || {}

    return Boolean(
        config.games &&
        config.juegos !== false
    )
}

// ============================================================
// 👤 OBTENER IDENTIDAD — PN Y LID
// ============================================================

function normalizarJid(valor) {
    const jid = String(valor || '').trim().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid) ? jid : ''
}
async function obtenerJid(m, conn) {
    const ids = [m.key?.participant, m.sender, m.key?.participantAlt, m.senderAlt, m.senderPn, m.senderLid, m.key?.participantPn, m.key?.participantLid].map(normalizarJid).filter(Boolean)
    const actual = ids[0]
    if (!actual) return ''
    const grupo = obtenerGrupo(m.chat)
    if (!grupo.identidades || typeof grupo.identidades !== 'object') grupo.identidades = {}
    const canonico = ids.map(id => grupo.identidades[id]).find(id => normalizarJid(id) && grupo.usuarios[id]) || ids.find(id => grupo.usuarios[id]) || ids.find(id => id.endsWith('@s.whatsapp.net')) || actual
    for (const id of ids) {
        if (!grupo.usuarios[id] || id === canonico) grupo.identidades[id] = canonico
    }
    if (!grupo.menciones || typeof grupo.menciones !== 'object') grupo.menciones = {}
    grupo.menciones[canonico] = actual
    return canonico
}

function mencionar(jid) {

    return '@' + String(jid).split('@')[0]
}

// ============================================================
// 📤 ENVIAR MENSAJES
// ============================================================

function tarjeta(text) {
    if (!canvasApi) return null
    const pregunta = text.includes('¿Cuál es la capital de')
    const victoria = text.includes('Ganaste:')
    const ranking = text.includes('RANKING MUNDIAL')
    if (!pregunta && !victoria && !ranking) return null
    try {
        const canvas = canvasApi.createCanvas(900, 300)
        const ctx = canvas.getContext('2d')
        const g = ctx.createLinearGradient(0, 0, 900, 300)
        g.addColorStop(0, '#10243b'); g.addColorStop(1, '#126b70')
        ctx.fillStyle = g; ctx.fillRect(0, 0, 900, 300)
        ctx.fillStyle = '#5eead4'; ctx.fillRect(42, 42, 8, 216)
        ctx.font = '26px Roboto, sans-serif'; ctx.fillText('WHATSAPP-BOT / GEOGRAPHY', 75, 85)
        ctx.fillStyle = '#ffffff'; ctx.font = '48px Roboto, sans-serif'
        ctx.fillText(pregunta ? 'DESAFÍO DE CAPITALES' : victoria ? 'CAPITAL CONQUISTADA' : 'RANKING DEL GRUPO', 75, 160, 780)
        ctx.font = '26px Roboto, sans-serif'; ctx.fillText('CAPITAL WORLD ULTRA • V4.0', 75, 230)
        return canvas.toBuffer('image/png')
    } catch { return null }
}
async function responder(conn, m, text, mentions = []) {
    const mapa = global.db?.data?.capitalWorld?.[m.chat]?.menciones || {}
    for (const id of mentions) {
        const actual = normalizarJid(mapa[id]) || id
        if (actual !== id) text = text.split(mencionar(id)).join(mencionar(actual))
    }
    mentions = [...new Set(mentions.map(id => normalizarJid(mapa[id]) || normalizarJid(id)).filter(Boolean))]
    const image = tarjeta(text)
    return enviarSeguro(conn, m.chat, image ? { image, caption: text, mentions } : { text, mentions }, { quoted: m })
}

// ============================================================
// 🔔 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    try {

        if (!m.key) return

        await enviarSeguro(conn,
            m.chat,
            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )

    } catch (error) {}
}

// ============================================================
// 🛑 CERRAR PARTIDA
// ============================================================

function cerrarPartida(chat, game) {

    if (memoria.partidas.get(chat) !== game) {

        return false
    }

    clearTimeout(game.timeout)

    memoria.partidas.delete(chat)

    return true
}

function cancelarJuego(chat) {

    const game = memoria.partidas.get(chat)

    if (game) {

        cerrarPartida(chat, game)
    }

    // Cancelar también los inicios pendientes.

    memoria.iniciando.delete(chat)
}

// ============================================================
// ⚠️ AVISO DE JUEGOS DESACTIVADOS
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(
    m,
    conn,
    prefijo = '.'
) {

    // Cerrar cualquier partida activa.

    cancelarJuego(m.chat)

    const ahora = Date.now()

    // Limpiar avisos antiguos.

    for (const [chat, tiempo] of memoria.avisos) {

        if (
            ahora - tiempo >= CONFIG.cooldownAviso
        ) {

            memoria.avisos.delete(chat)
        }
    }

    // Protección antispam.

    if (memoria.avisos.has(m.chat)) return

    memoria.avisos.set(m.chat, ahora)

    try {

        await responder(
            conn,
            m,
            `🎮 *Los minijuegos están desactivados.*

💡 Usá *${prefijo}juegos* para activarlos.`
        )

    } catch (error) {}
}

// ============================================================
// 💾 BASE DE DATOS PERSISTENTE
// Conserva los puntos y estadísticas anteriores.
// ============================================================

function obtenerGrupo(chat) {

    if (!global.db || !global.db.data) {

        throw new Error(
            'Base de datos no disponible'
        )
    }

    if (!global.db.data.capitalWorld) {

        global.db.data.capitalWorld = {}
    }

    if (!global.db.data.capitalWorld[chat]) {

        global.db.data.capitalWorld[chat] = {
            partidas: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    const grupo = global.db.data.capitalWorld[chat]
    if (!grupo.usuarios || typeof grupo.usuarios !== 'object') grupo.usuarios = {}
    for (const k of ['partidas', 'acertadas']) if (!Number.isFinite(grupo[k])) grupo[k] = 0
    return grupo
}

function obtenerUsuario(chat, jid, nombre) {

    const grupo = obtenerGrupo(chat)

    if (!grupo.usuarios[jid]) {

        grupo.usuarios[jid] = {
            nombre: nombre || 'Jugador',
            puntos: 0,
            victorias: 0,
            errores: 0,
            racha: 0,
            mejorRacha: 0
        }
    }

    const usuario = grupo.usuarios[jid]
    for (const k of ['puntos', 'victorias', 'errores', 'racha', 'mejorRacha']) if (!Number.isFinite(usuario[k])) usuario[k] = 0

    if (nombre) {

        usuario.nombre = String(nombre)

            .replace(/[\r\n]/g, ' ')

            .slice(0, 40)
    }

    return usuario
}

// ============================================================
// 🏅 SISTEMA DE RANGOS
// ============================================================

function obtenerRango(puntos) {

    if (puntos >= 5000)
        return '👑 Leyenda Mundial'

    if (puntos >= 2500)
        return '💎 Maestro Mundial'

    if (puntos >= 1000)
        return '🏆 Experto Geográfico'

    if (puntos >= 500)
        return '🥇 Explorador Élite'

    if (puntos >= 250)
        return '🥈 Viajero Experto'

    if (puntos >= 100)
        return '🥉 Aventurero'

    return '🌱 Principiante'
}

// ============================================================
// 🌍 SELECCIONAR PAÍS
// ============================================================

function seleccionarPais(
    chat,
    nivel,
    continente
) {

    let disponibles = PAISES.filter(pais => {

        const nivelCorrecto =
            !nivel || pais[4] === nivel

        const continenteCorrecto =
            !continente || pais[3] === continente

        return nivelCorrecto && continenteCorrecto
    })

    if (!disponibles.length) {

        return null
    }

    const recientes =
        memoria.recientes.get(chat) || []

    const nuevos = disponibles.filter(

        pais => !recientes.includes(pais[0])
    )

    if (nuevos.length) {

        disponibles = nuevos
    } else if (disponibles.length > 1) {
        disponibles = disponibles.filter(p => p[0] !== recientes.at(-1))
    }

    const elegido = aleatorio(disponibles)

    memoria.recientes.set(
        chat,
        [...recientes, elegido[0]].slice(-15)
    )

    return elegido
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function crearMenu(prefijo = '.') {

    return `
╭━━━〔 🌍 *CAPITAL WORLD* 〕━━━╮
┃
┃ 🏆 *Desafío Mundial de Capitales*
┃ 🌐 Países disponibles: *${PAISES.length}*
┃
┣━━〔 🎮 *MODOS DE JUEGO* 〕
┃
┃ ⌗ ${prefijo}Capital jugar
┃ ⌗ ${prefijo}Capital facil
┃ ⌗ ${prefijo}Capital normal
┃ ⌗ ${prefijo}Capital dificil
┃
┣━━〔 🌎 *CONTINENTES* 〕
┃
┃ ⌗ ${prefijo}Capital america
┃ ⌗ ${prefijo}Capital europa
┃ ⌗ ${prefijo}Capital asia
┃ ⌗ ${prefijo}Capital africa
┃ ⌗ ${prefijo}Capital oceania
┃
┣━━〔 📊 *COMPETICIÓN* 〕
┃
┃ ⌗ ${prefijo}Capital ranking
┃ ⌗ ${prefijo}Capital perfil
┃ ⌗ ${prefijo}Capital pista
┃ ⌗ ${prefijo}Capital estado
┃ ⌗ ${prefijo}Capital cancelar
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 🟢 Fácil: 10 puntos
┃ 🟡 Normal: 20 puntos
┃ 🔴 Difícil: 30 puntos
┃ 🔥 Racha: puntos adicionales
┃ 💡 Pista: reduce la recompensa
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Geography V4.0
`.trim()
}

// ============================================================
// 🏆 RANKING DEL GRUPO
// ============================================================

async function mostrarRanking(m, conn) {

    const grupo = obtenerGrupo(m.chat)

    const jugadores = Object.entries(
        grupo.usuarios
    )

        .filter(
            ([, usuario]) => usuario.puntos > 0
        )

        .sort((a, b) =>

            b[1].puntos - a[1].puntos ||

            b[1].victorias - a[1].victorias
        )

        .slice(0, CONFIG.maxRanking)

    if (!jugadores.length) {

        return responder(
            conn,
            m,
            '🏆 Todavía no hay jugadores en el ranking.\n\n🎮 ¡Iniciá una partida!'
        )
    }

    const medallas = [
        '🥇',
        '🥈',
        '🥉'
    ]

    const lista = jugadores.map(
        ([jid, usuario], i) => {

            const posicion =
                medallas[i] || `${i + 1}.`

            return `${posicion} *${mencionar(jid)}*
   💎 ${usuario.puntos} puntos
   🎯 ${usuario.victorias} aciertos
   🔥 Récord: ${usuario.mejorRacha}`

        }
    ).join('\n\n')

    return responder(
        conn,
        m,
        `╭━━〔 🏆 *RANKING MUNDIAL* 〕━━╮

${lista}

━━━━━━━━━━━━━━━━━━
🎮 Partidas: ${grupo.partidas}
👥 Jugadores: ${Object.keys(grupo.usuarios).length}

> WHATSAPP-BOT`,
        jugadores.map(([jid]) => jid)
    )
}

// ============================================================
// 👤 PERFIL DEL JUGADOR
// ============================================================

async function mostrarPerfil(
    m,
    conn,
    prefijo
) {

    const jid = await obtenerJid(m, conn)

    if (!jid) return

    // Segunda comprobación de juegos.

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    const usuario = obtenerUsuario(
        m.chat,
        jid,
        m.pushName
    )

    const total =
        usuario.victorias +
        usuario.errores

    const precision = total

        ? Math.round(
            usuario.victorias / total * 100
        )

        : 0

    return responder(
        conn,
        m,
        `╭━━〔 👤 *PERFIL GEOGRÁFICO* 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ ${obtenerRango(usuario.puntos)}
┃
┃ 💎 Puntos: *${usuario.puntos}*
┃ 🏆 Victorias: *${usuario.victorias}*
┃ ❌ Errores: *${usuario.errores}*
┃ 🎯 Precisión: *${precision}%*
┃ 🔥 Racha actual: *${usuario.racha}*
┃ ⚡ Mejor racha: *${usuario.mejorRacha}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`,
        [jid]
    )
}

// ============================================================
// 💡 SISTEMA DE PISTAS
// ============================================================

async function mostrarPista(m, conn) {

    const game = memoria.partidas.get(m.chat)

    if (!game || Date.now() >= game.fin) {

        return responder(
            conn,
            m,
            '🌍 No hay ninguna partida activa.'
        )
    }

    if (game.pistaUsada) {

        return reaccionar(
            conn,
            m,
            '💡'
        )
    }

    if (
        Date.now() - game.inicio <
        CONFIG.cooldownPista
    ) {

        return reaccionar(
            conn,
            m,
            '⏳'
        )
    }

    game.pistaUsada = true

    const pista = game.capital

        .split(' ')

        .map(palabra =>

            palabra.charAt(0).toUpperCase() +

            ' _'.repeat(
                Math.max(0, palabra.length - 1)
            )
        )

        .join('   ')

    try {
    const mensaje = await responder(
        conn,
        m,
        `╭━━〔 💡 *PISTA DESBLOQUEADA* 〕━━╮

${game.bandera} *${game.pais}*

🔤 ${pista}

📏 Letras: ${game.capital.replace(/\s/g, '').length}
💎 Recompensa base reducida al 50%.

╰━━━━━━━━━━━━━━━━━━━━╯`
    )
    if (mensaje?.key?.id && memoria.partidas.get(m.chat) === game) game.messageIds.add(mensaje.key.id)
    } catch (error) {
        if (memoria.partidas.get(m.chat) === game) game.pistaUsada = false
        registrarError(error)
    }
}

// ============================================================
// 📊 ESTADO DE LA PARTIDA
// ============================================================

async function mostrarEstado(m, conn) {

    const game = memoria.partidas.get(m.chat)

    if (!game || Date.now() >= game.fin) {

        return responder(
            conn,
            m,
            '🌍 No hay una partida activa.'
        )
    }

    const restante = Math.max(
        0,
        Math.ceil(
            (game.fin - Date.now()) / 1000
        )
    )

    return responder(
        conn,
        m,
        `🌍 *PARTIDA ACTUAL*

${game.bandera} País: *${game.pais}*
${game.nivel.emoji} Nivel: *${game.nivel.nombre}*
⏱️ Tiempo restante: *${restante}s*
🎯 Intentos: *${game.intentos}*
💡 Pista: *${game.pistaUsada ? 'Utilizada' : 'Disponible'}*`
    )
}

// ============================================================
// 🎮 INICIAR PARTIDA
// ============================================================

async function iniciarPartida(
    m,
    conn,
    nivel,
    continente,
    prefijo
) {

    if (
        memoria.partidas.has(m.chat) ||
        memoria.iniciando.has(m.chat)
    ) {

        return reaccionar(
            conn,
            m,
            '⏳'
        )
    }

    // Identificador único para impedir
    // que se recuperen partidas canceladas.

    const token = {}

    memoria.iniciando.set(
        m.chat,
        token
    )

    let game

    try {

        const seleccionado = seleccionarPais(
            m.chat,
            nivel,
            continente
        )

        if (!seleccionado) {

            return responder(
                conn,
                m,
                '⚠️ No hay países disponibles para ese modo.'
            )
        }

        const [
            pais,
            capital,
            bandera,
            region,
            dificultad,
            alias = []
        ] = seleccionado

        const datosNivel =
            CONFIG.niveles[dificultad]

        const grupo = obtenerGrupo(m.chat)

        // ====================================================
        // 📤 ENVIAR PREGUNTA
        // ====================================================

        const pregunta = await responder(
            conn,
            m,
            `╭━━〔 🌍 *CAPITAL WORLD* 〕━━╮
┃
┃ ${datosNivel.emoji} Nivel: *${datosNivel.nombre}*
┃
┃ ❓ ¿Cuál es la capital de...?
┃
┃ ${bandera} *${pais.toUpperCase()}*
┃
┃ ⏱️ Tiempo: *${datosNivel.tiempo}s*
┃ 💎 Recompensa: *${datosNivel.puntos} puntos*
┃ 🎯 Intentos: Ilimitados
┃
┣━━━━━━━━━━━━━━━━━━━━
┃ 💬 Respondé citando este mensaje.
┃ 💡 ${prefijo}Capital pista
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`
        )

        if (
            !pregunta ||
            !pregunta.key ||
            !pregunta.key.id
        ) {

            throw new Error(
                'Mensaje sin ID'
            )
        }

        // Comprobar que no se canceló el inicio.

        if (
            memoria.iniciando.get(m.chat) !== token
        ) return

        // Segunda comprobación de juegos.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        // ====================================================
        // 💾 REGISTRAR PARTIDA
        // ====================================================

        game = {
            pais,
            capital,
            bandera,
            region,

            nivel: datosNivel,

            respuestas: [
                capital,
                ...alias
            ].map(normalizar),

            messageId: pregunta.key.id,
            messageIds: new Set([pregunta.key.id]),
            vistos: new Set(),
            ultimaReaccion: 0,

            mensaje: pregunta,

            inicio: Date.now(),

            fin:
                Date.now() +
                datosNivel.tiempo * 1000,

            intentos: 0,

            pistaUsada: false,

            errores: new Map(),

            timeout: null
        }

        memoria.partidas.set(
            m.chat,
            game
        )

        grupo.partidas++

        // ====================================================
        // ⏰ TEMPORIZADOR
        // ====================================================

        game.timeout = setTimeout(async () => {

            // Cerrar antes de enviar el resultado.

            if (!cerrarPartida(m.chat, game)) {

                return
            }

            // No enviar mensajes automáticos
            // cuando los juegos están desactivados.

            if (!juegosActivos(m.chat)) {

                return
            }

            try {

                await enviarSeguro(conn,
                    m.chat,
                    {
                        text:
`╭━━〔 ⏰ *TIEMPO AGOTADO* 〕━━╮

${game.bandera} País: *${game.pais}*
🏙️ Capital: *${game.capital}*

🎯 Intentos: ${game.intentos}
💎 Nadie ganó puntos.

🎮 ¡Vamos por otra partida!

╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`
                    },
                    {
                        quoted: game.mensaje
                    }
                )

            } catch (error) {}

        }, datosNivel.tiempo * 1000)

        if (
            game.timeout &&
            typeof game.timeout.unref === 'function'
        ) {

            game.timeout.unref()
        }

        await reaccionar(
            conn,
            m,
            '🌍'
        )

    } catch (error) {

        if (game) {

            cerrarPartida(
                m.chat,
                game
            )
        }

        if (
            memoria.iniciando.get(m.chat) !== token
        ) return

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        await reaccionar(
            conn,
            m,
            '⚠️'
        )

        return responder(
            conn,
            m,
            '❌ No pude iniciar la partida. Probá nuevamente.'
        )

    } finally {

        // No eliminar un inicio posterior.

        if (
            memoria.iniciando.get(m.chat) === token
        ) {

            memoria.iniciando.delete(m.chat)
        }
    }
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const ejecutar = async (m, contexto = {}) => {

    const {
        conn,
        text,
        command,
        usedPrefix,
        isAdmin,
        isOwner,
        isROwner
    } = contexto

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (!conn || !esGrupo(m)) return

    const prefijo = usedPrefix || '.'

    const opcion =
        normalizar(text || '')

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS — AVISO
    // Comprobar antes del menú, ranking, perfil y demás.
    // ========================================================

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    // ========================================================
    // 📋 MENÚ PRINCIPAL
    // ========================================================

    if (

        normalizar(command) === 'menucapital' ||

        (
            !opcion &&
            normalizar(command) === 'capital'
        ) ||

        [
            'menu',
            'ayuda',
            'help'
        ].includes(opcion)

    ) {

        return responder(
            conn,
            m,
            crearMenu(prefijo)
        )
    }

    // ========================================================
    // 📊 RANKING Y PERFIL
    // ========================================================

    try {

        if (
            [
                'ranking',
                'top',
                'tabla'
            ].includes(opcion)
        ) {

            return await mostrarRanking(
                m,
                conn
            )
        }

        if (
            [
                'perfil',
                'puntos',
                'stats'
            ].includes(opcion)
        ) {

            return await mostrarPerfil(
                m,
                conn,
                prefijo
            )
        }

    } catch (error) {

        return responder(
            conn,
            m,
            '⚠️ Las estadísticas no están disponibles.'
        )
    }

    // ========================================================
    // 🛑 CANCELAR PARTIDA
    // Solo administradores y owners.
    // ========================================================

    if (
        [
            'cancelar',
            'stop',
            'terminar'
        ].includes(opcion)
    ) {

        if (!isAdmin && !isOwner && !isROwner) {

            return reaccionar(
                conn,
                m,
                '🔒'
            )
        }

        const game = memoria.partidas.get(m.chat)

        const iniciando =
            memoria.iniciando.has(m.chat)

        if (!game && !iniciando) {

            return reaccionar(
                conn,
                m,
                '❌'
            )
        }

        cancelarJuego(m.chat)

        return responder(
            conn,
            m,
            '🛑 *Partida cancelada por la administración.*'
        )
    }

    // ========================================================
    // 💡 PISTA
    // ========================================================

    if (
        [
            'pista',
            'ayudita'
        ].includes(opcion)
    ) {

        return mostrarPista(
            m,
            conn
        )
    }

    // ========================================================
    // 📊 ESTADO
    // ========================================================

    if (
        [
            'estado',
            'partida'
        ].includes(opcion)
    ) {

        return mostrarEstado(
            m,
            conn
        )
    }

    // ========================================================
    // 🌎 MODOS DE JUEGO
    // ========================================================

    const continentes = [
        'america',
        'europa',
        'asia',
        'africa',
        'oceania'
    ]

    let nivel = null

    let continente = null

    // Dificultad individual.

    if (
        Object.prototype.hasOwnProperty.call(
            CONFIG.niveles,
            opcion
        )
    ) {

        nivel = opcion

    // Continente individual.

    } else if (continentes.includes(opcion)) {

        continente = opcion

    // Partida aleatoria.

    } else if (

        !opcion ||

        [
            'jugar',
            'random',
            'azar',
            'sorpresa'
        ].includes(opcion)

    ) {

        // Selección mundial aleatoria.

    } else {

        const partes = opcion.split(' ')

        // Ejemplo: .capital europa dificil

        if (

            partes.length === 2 &&

            continentes.includes(partes[0]) &&

            Object.prototype.hasOwnProperty.call(
                CONFIG.niveles,
                partes[1]
            )

        ) {

            continente = partes[0]

            nivel = partes[1]

        } else {

            return responder(
                conn,
                m,
                crearMenu(prefijo)
            )
        }
    }

    return iniciarPartida(
        m,
        conn,
        nivel,
        continente,
        prefijo
    )
}

// ============================================================
// 🧠 DETECTAR RESPUESTAS
// ============================================================

const handler = async (m, contexto = {}) => {
    try { await ejecutar(m, contexto) } catch (error) { registrarError(error) }
}
const detectar = async (m, contexto = {}) => {

    const conn = contexto.conn

    if (!conn || !esGrupo(m)) return

    if (
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) return

    if (!m.text) return

    const game =
        memoria.partidas.get(m.chat)

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS
    // Los mensajes normales NO generan avisos.
    // Solo cancelar silenciosamente.
    // ========================================================

    if (!juegosActivos(m.chat)) {

        cancelarJuego(m.chat)

        return
    }

    if (!game) return

    if (Date.now() >= game.fin) return

    // ========================================================
    // 📌 SOLO RESPUESTAS CITADAS
    // ========================================================

    const quoted = m.quoted

    const extended =
        m.message &&
        m.message.extendedTextMessage

    const contextInfo =
        extended &&
        extended.contextInfo

    const quotedId =

        (quoted && quoted.key && quoted.key.id) ||

        (quoted && quoted.id) ||

        (contextInfo && contextInfo.stanzaId)

    if (!quotedId || !(game.messageIds?.has(quotedId) || quotedId === game.messageId)) return

    // ========================================================
    // 🔎 VALIDAR TEXTO
    // ========================================================

    const texto = String(m.text).trim()

    if (!texto || texto.length > 100) return

    // Ignorar otros comandos.

    if (/^[.!/#]/.test(texto)) return

    // ========================================================
    // 👤 OBTENER IDENTIDAD
    // ========================================================

    const jid = await obtenerJid(m, conn)

    if (
        !jid ||
        memoria.partidas.get(m.chat) !== game ||
        Date.now() >= game.fin ||
        !juegosActivos(m.chat)
    ) return

    // ========================================================
    // ✅ COMPROBAR RESPUESTA
    // ========================================================

    if (!game.vistos) game.vistos = new Set()
    const idMensaje = m.key?.id || m.id
    if (idMensaje && game.vistos.has(idMensaje)) return
    if (idMensaje) {
        game.vistos.add(idMensaje)
        if (game.vistos.size > 1000) game.vistos.delete(game.vistos.values().next().value)
    }
    const respuesta =
        normalizar(texto)

    const correcta =
        game.respuestas.includes(respuesta)

    let usuario

    try {

        usuario = obtenerUsuario(
            m.chat,
            jid,
            m.pushName
        )

    } catch (error) {

        return
    }

    // ========================================================
    // ❌ RESPUESTA INCORRECTA — ANTISPAM
    // ========================================================

    if (!correcta) {

        const ahora = Date.now()

        const ultimoError =
            game.errores.get(jid) || 0

        if (
            ahora - ultimoError <
            CONFIG.cooldownError
        ) {

            return
        }

        game.errores.set(
            jid,
            ahora
        )

        game.intentos++

        usuario.errores++

        usuario.racha = 0

        if (ahora - (game.ultimaReaccion || 0) < 1000) return
        game.ultimaReaccion = ahora
        await reaccionar(
            conn,
            m,
            aleatorio([
                '❌',
                '😅',
                '🤔',
                '🙈'
            ])
        )

        return
    }

    // ========================================================
    // 🏆 RESPUESTA CORRECTA
    // Cerrar antes de enviar para impedir dos ganadores.
    // ========================================================

    if (!cerrarPartida(m.chat, game)) {

        return
    }

    game.intentos++

    usuario.victorias++

    usuario.racha++

    usuario.mejorRacha = Math.max(
        usuario.mejorRacha,
        usuario.racha
    )

    // ========================================================
    // 💎 CALCULAR PUNTOS BASE
    // ========================================================

    const puntosBase = game.pistaUsada

        ? Math.floor(
            game.nivel.puntos / 2
        )

        : game.nivel.puntos

    // ========================================================
    // ⚡ BONIFICACIONES
    // ========================================================

    const segundos = Math.max(
        0,
        (Date.now() - game.inicio) / 1000
    )

    // Bonificación por rapidez.

    const bonusRapidez =
        segundos <= 5 ? 5 : 0

    // Bonificación desde tres aciertos sin errores.

    const bonusRacha =
        usuario.racha >= 3

            ? Math.min(
                usuario.racha * 2,
                20
            )

            : 0

    const puntos =
        puntosBase +
        bonusRapidez +
        bonusRacha

    usuario.puntos += puntos

    obtenerGrupo(
        m.chat
    ).acertadas++

    // ========================================================
    // 🎉 TÍTULOS ALEATORIOS
    // ========================================================

    const titulo = aleatorio([
        '🎉 ¡RESPUESTA CORRECTA!',
        '🏆 ¡VICTORIA MUNDIAL!',
        '🔥 ¡CAPITAL CONQUISTADA!',
        '👑 ¡EXCELENTE JUGADA!',
        '🌍 ¡SOS UN CRACK!'
    ])

    const bonificaciones = [

        bonusRapidez

            ? `┃ ⚡ Rapidez: +${bonusRapidez}`

            : '',

        bonusRacha

            ? `┃ 🔥 Bonus de racha: +${bonusRacha}`

            : '',

        game.pistaUsada

            ? '┃ 💡 Pista utilizada: -50% base'

            : ''

    ].filter(Boolean).join('\n')

    // ========================================================
    // 📤 RESULTADO CON MENCIÓN REAL
    // ========================================================

    const resultado = `
╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ ${game.bandera} País: *${game.pais}*
┃ 🏙️ Capital: *${game.capital}*
┃
┃ ⏱️ Tiempo: *${segundos.toFixed(1)}s*
┃ 💎 Puntos base: +${puntosBase}
${bonificaciones ? bonificaciones + '\n' : ''}┃
┃ 🏆 Ganaste: *+${puntos} puntos*
┃ 💰 Total: *${usuario.puntos} puntos*
┃ 🔥 Racha: *${usuario.racha}*
┃
┃ ${obtenerRango(usuario.puntos)}
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Geography V4.0
`.trim()

    try {

        await responder(
            conn,
            m,
            resultado,
            [jid]
        )

        await reaccionar(
            conn,
            m,
            '🏆'
        )

    } catch (error) {

        // La partida ya está cerrada.
        // Sin mensajes adicionales.
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.before = async (m, contexto = {}) => {
    try { await detectar(m, contexto) } catch (error) { registrarError(error) }
}

handler.help = [
    'capital',
    'capital jugar',
    'capital facil',
    'capital normal',
    'capital dificil',
    'capital ranking',
    'capital perfil',
    'capital pista',
    'capital estado',
    'capital cancelar',
    'capitales'
]

handler.tags = ['game']

handler.command =
    /^(capital|capitales|menucapital|mundialcapital)$/i

handler.group = true

export default handler
