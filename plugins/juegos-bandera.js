/**
 * ============================================================
 * WHATSAPP-BOT — FLAG WORLD ULTRA V4.0
 * WORLD CHAMPIONS EDITION
 * plugins/juegos-bandera.js
 * ============================================================
 * 195 países.
 * Tres dificultades.
 * Cinco continentes.
 * Ranking independiente por grupo.
 * Estadísticas persistentes.
 * Rachas y bonificaciones.
 * Sistema de pistas.
 * Aviso de juegos desactivados cada 15 segundos.
 * Protección antispam.
 * Protección contra errores asíncronos.
 * Protección contra rate-overlimit.
 * Integración opcional con group-cache.js.
 * Menciones compatibles con PN y LID.
 * Exclusivamente grupos.
 * Compatible con Node.js 24.
 * ============================================================
 */

import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
let canvasApi = null
try {
    canvasApi = require('@napi-rs/canvas')
    try {
        canvasApi.GlobalFonts.registerFromPath(require.resolve('@fontsource/roboto/files/roboto-latin-400-normal.woff2'), 'Roboto')
    } catch {}
} catch {}

const CONFIG = {
    cooldownError: 3500,
    cooldownPista: 8000,
    cooldownReaccion: 1000,
    cooldownAviso: 15000,
    cooldownConsola: 60000,
    pausa429: 900000,
    maxRanking: 10,
    maxRecientes: 20,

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

const CONTINENTES = {
    america: 'América',
    europa: 'Europa',
    asia: 'Asia',
    africa: 'África',
    oceania: 'Oceanía'
}

// ============================================================
// 🌎 BASE DE DATOS DE PAÍSES
// ============================================================

const PAISES = []

function agregarPaises(continente, nivel, lista) {
    for (const item of lista) {
        const [codigo, nombre, alias = []] = item

        const emoji = String.fromCodePoint(
            ...codigo.toUpperCase()
                .split('')
                .map(letra => letra.charCodeAt(0) + 127397)
        )

        PAISES.push({
            codigo,
            nombre,
            emoji,
            continente,
            nivel,
            alias
        })
    }
}

// ============================================================
// 🌎 AMÉRICA — 35 PAÍSES
// ============================================================

agregarPaises('america', 'facil', [
    ['AR', 'Argentina'],
    ['BO', 'Bolivia'],
    ['BR', 'Brasil', ['Brazil']],
    ['CA', 'Canadá'],
    ['CL', 'Chile'],
    ['CO', 'Colombia'],
    ['CU', 'Cuba'],
    ['EC', 'Ecuador'],
    ['US', 'Estados Unidos', ['USA', 'EEUU', 'EE UU', 'Estados Unidos de América']],
    ['MX', 'México'],
    ['PY', 'Paraguay'],
    ['PE', 'Perú'],
    ['UY', 'Uruguay'],
    ['VE', 'Venezuela']
])

agregarPaises('america', 'normal', [
    ['CR', 'Costa Rica'],
    ['SV', 'El Salvador', ['Salvador']],
    ['GT', 'Guatemala'],
    ['HN', 'Honduras'],
    ['JM', 'Jamaica'],
    ['NI', 'Nicaragua'],
    ['PA', 'Panamá'],
    ['DO', 'República Dominicana'],
    ['HT', 'Haití']
])

agregarPaises('america', 'dificil', [
    ['AG', 'Antigua y Barbuda'],
    ['BS', 'Bahamas'],
    ['BB', 'Barbados'],
    ['BZ', 'Belice', ['Belize']],
    ['DM', 'Dominica'],
    ['GD', 'Granada', ['Grenada']],
    ['GY', 'Guyana'],
    ['KN', 'San Cristóbal y Nieves'],
    ['LC', 'Santa Lucía'],
    ['VC', 'San Vicente y las Granadinas'],
    ['SR', 'Surinam', ['Suriname']],
    ['TT', 'Trinidad y Tobago']
])

// ============================================================
// 🌍 EUROPA — 44 PAÍSES
// ============================================================

agregarPaises('europa', 'facil', [
    ['DE', 'Alemania'],
    ['ES', 'España'],
    ['FR', 'Francia'],
    ['IT', 'Italia'],
    ['PT', 'Portugal'],
    ['GB', 'Reino Unido', ['UK', 'Gran Bretaña']],
    ['RU', 'Rusia'],
    ['GR', 'Grecia'],
    ['UA', 'Ucrania']
])

agregarPaises('europa', 'normal', [
    ['AT', 'Austria'],
    ['BE', 'Bélgica'],
    ['HR', 'Croacia'],
    ['DK', 'Dinamarca'],
    ['FI', 'Finlandia'],
    ['IE', 'Irlanda'],
    ['IS', 'Islandia'],
    ['NO', 'Noruega'],
    ['NL', 'Países Bajos', ['Holanda']],
    ['PL', 'Polonia'],
    ['CZ', 'República Checa', ['Chequia']],
    ['RO', 'Rumania', ['Rumanía']],
    ['RS', 'Serbia'],
    ['SE', 'Suecia'],
    ['CH', 'Suiza'],
    ['HU', 'Hungría'],
    ['BG', 'Bulgaria']
])

agregarPaises('europa', 'dificil', [
    ['AL', 'Albania'],
    ['AD', 'Andorra'],
    ['BY', 'Bielorrusia', ['Belarús', 'Belarus']],
    ['BA', 'Bosnia y Herzegovina', ['Bosnia']],
    ['SK', 'Eslovaquia'],
    ['SI', 'Eslovenia'],
    ['EE', 'Estonia'],
    ['LV', 'Letonia'],
    ['LI', 'Liechtenstein'],
    ['LT', 'Lituania'],
    ['LU', 'Luxemburgo'],
    ['MT', 'Malta'],
    ['MD', 'Moldavia', ['Moldova']],
    ['MC', 'Mónaco'],
    ['ME', 'Montenegro'],
    ['MK', 'Macedonia del Norte', ['Macedonia']],
    ['SM', 'San Marino'],
    ['VA', 'Ciudad del Vaticano', ['Vaticano']]
])

// ============================================================
// 🌏 ASIA — 48 PAÍSES
// ============================================================

agregarPaises('asia', 'facil', [
    ['CN', 'China'],
    ['JP', 'Japón'],
    ['IN', 'India'],
    ['KR', 'Corea del Sur'],
    ['SA', 'Arabia Saudita', ['Arabia Saudí']],
    ['TR', 'Turquía'],
    ['IL', 'Israel'],
    ['TH', 'Tailandia']
])

agregarPaises('asia', 'normal', [
    ['AF', 'Afganistán'],
    ['BD', 'Bangladés', ['Bangladesh']],
    ['KH', 'Camboya'],
    ['KP', 'Corea del Norte'],
    ['ID', 'Indonesia'],
    ['IR', 'Irán'],
    ['IQ', 'Irak', ['Iraq']],
    ['MY', 'Malasia'],
    ['MN', 'Mongolia'],
    ['NP', 'Nepal'],
    ['PK', 'Pakistán'],
    ['PH', 'Filipinas'],
    ['SG', 'Singapur'],
    ['VN', 'Vietnam'],
    ['AE', 'Emiratos Árabes Unidos', ['EAU']],
    ['QA', 'Qatar', ['Catar']]
])

agregarPaises('asia', 'dificil', [
    ['AM', 'Armenia'],
    ['AZ', 'Azerbaiyán'],
    ['BH', 'Baréin', ['Bahréin', 'Bahrain']],
    ['BT', 'Bután'],
    ['BN', 'Brunéi'],
    ['CY', 'Chipre'],
    ['GE', 'Georgia'],
    ['KZ', 'Kazajistán'],
    ['KG', 'Kirguistán', ['Kyrgyzstan']],
    ['KW', 'Kuwait'],
    ['LA', 'Laos'],
    ['LB', 'Líbano'],
    ['MV', 'Maldivas'],
    ['MM', 'Myanmar', ['Birmania']],
    ['OM', 'Omán'],
    ['PS', 'Palestina', ['Estado de Palestina']],
    ['SY', 'Siria'],
    ['TJ', 'Tayikistán'],
    ['TL', 'Timor Oriental', ['Timor Leste']],
    ['TM', 'Turkmenistán'],
    ['UZ', 'Uzbekistán'],
    ['YE', 'Yemen'],
    ['JO', 'Jordania'],
    ['LK', 'Sri Lanka']
])

// ============================================================
// 🌍 ÁFRICA — 54 PAÍSES
// ============================================================

agregarPaises('africa', 'facil', [
    ['EG', 'Egipto'],
    ['ZA', 'Sudáfrica'],
    ['MA', 'Marruecos'],
    ['NG', 'Nigeria'],
    ['KE', 'Kenia']
])

agregarPaises('africa', 'normal', [
    ['DZ', 'Argelia'],
    ['AO', 'Angola'],
    ['CM', 'Camerún'],
    ['ET', 'Etiopía'],
    ['GH', 'Ghana'],
    ['LY', 'Libia'],
    ['MG', 'Madagascar'],
    ['MZ', 'Mozambique'],
    ['SN', 'Senegal'],
    ['TZ', 'Tanzania'],
    ['TN', 'Túnez'],
    ['UG', 'Uganda'],
    ['ZW', 'Zimbabue', ['Zimbabwe']]
])

agregarPaises('africa', 'dificil', [
    ['BJ', 'Benín'],
    ['BW', 'Botsuana', ['Botswana']],
    ['BF', 'Burkina Faso'],
    ['BI', 'Burundi'],
    ['CV', 'Cabo Verde'],
    ['TD', 'Chad'],
    ['KM', 'Comoras'],
    ['CG', 'República del Congo', ['Congo Brazzaville']],
    ['CD', 'República Democrática del Congo', ['Congo Kinshasa', 'RD Congo']],
    ['CI', 'Costa de Marfil'],
    ['DJ', 'Yibuti', ['Djibouti']],
    ['ER', 'Eritrea'],
    ['SZ', 'Esuatini', ['Eswatini', 'Suazilandia']],
    ['GA', 'Gabón'],
    ['GM', 'Gambia'],
    ['GN', 'Guinea'],
    ['GW', 'Guinea-Bisáu', ['Guinea Bissau']],
    ['GQ', 'Guinea Ecuatorial'],
    ['LS', 'Lesoto', ['Lesotho']],
    ['LR', 'Liberia'],
    ['MW', 'Malaui', ['Malawi']],
    ['ML', 'Malí'],
    ['MR', 'Mauritania'],
    ['MU', 'Mauricio'],
    ['NA', 'Namibia'],
    ['NE', 'Níger'],
    ['CF', 'República Centroafricana'],
    ['RW', 'Ruanda', ['Rwanda']],
    ['ST', 'Santo Tomé y Príncipe'],
    ['SC', 'Seychelles'],
    ['SL', 'Sierra Leona'],
    ['SO', 'Somalia'],
    ['SD', 'Sudán'],
    ['SS', 'Sudán del Sur'],
    ['TG', 'Togo'],
    ['ZM', 'Zambia']
])

// ============================================================
// 🌊 OCEANÍA — 14 PAÍSES
// ============================================================

agregarPaises('oceania', 'facil', [
    ['AU', 'Australia'],
    ['NZ', 'Nueva Zelanda']
])

agregarPaises('oceania', 'normal', [
    ['FJ', 'Fiyi', ['Fiji']],
    ['PG', 'Papúa Nueva Guinea'],
    ['WS', 'Samoa']
])

agregarPaises('oceania', 'dificil', [
    ['KI', 'Kiribati'],
    ['MH', 'Islas Marshall'],
    ['FM', 'Micronesia'],
    ['NR', 'Nauru'],
    ['PW', 'Palaos', ['Palau']],
    ['SB', 'Islas Salomón'],
    ['TO', 'Tonga'],
    ['TV', 'Tuvalu'],
    ['VU', 'Vanuatu']
])

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

if (!global.flagWorld) {
    global.flagWorld = {}
}

const memoria = global.flagWorld

for (const clave of [
    'partidas',
    'recientes',
    'iniciando',
    'avisos',
    'vistos'
]) {
    if (!(memoria[clave] instanceof Map)) {
        memoria[clave] = new Map()
    }
}

if (!Number.isFinite(memoria.pausaHasta)) {
    memoria.pausaHasta = 0
}

if (!Number.isFinite(memoria.ultimoLog)) {
    memoria.ultimoLog = 0
}

// ============================================================
// 🛡️ INTEGRACIÓN OPCIONAL CON GROUP CACHE
// ============================================================

let cacheCompartida = null

const cargarCache = import('../lib/group-cache.js')
    .then(modulo => {
        cacheCompartida = modulo
        return modulo
    })
    .catch(() => null)

// ============================================================
// 🛡️ PROTECCIÓN CONTRA ERRORES
// ============================================================

function esRateLimit(error) {
    const valores = [
        error?.message,
        error?.data,
        error?.code,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode,
        error?.output?.payload?.message
    ]

    return valores.some(valor =>
        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(valor || ''))
    )
}

function registrarError(error, origen = 'GENERAL') {
    if (!error) return

    if (esRateLimit(error)) {
        if (Date.now() >= memoria.pausaHasta) {
            memoria.pausaHasta =
                Date.now() + CONFIG.pausa429
        }

        try {
            if (
                typeof cacheCompartida?.pause === 'function' &&
                !cacheCompartida?.paused?.()
            ) {
                cacheCompartida.pause()
            }
        } catch {}
    }

    if (
        error.message === 'PAUSA_429' ||
        error.message === 'FLAG_WORLD_PAUSADO'
    ) return

    const ahora = Date.now()

    if (
        ahora - memoria.ultimoLog <
        CONFIG.cooldownConsola
    ) return

    memoria.ultimoLog = ahora

    const mensaje = esRateLimit(error)
        ? 'Rate-overlimit: envíos pausados durante 15 minutos.'
        : String(error.message || error).slice(0, 200)

    console.warn(
        `[FLAG WORLD V4.0] [${origen}] ${mensaje}`
    )
}

function enviosPausados() {
    if (Date.now() < memoria.pausaHasta) {
        return true
    }

    try {
        return Boolean(cacheCompartida?.paused?.())
    } catch {
        return false
    }
}

async function enviarSeguro(
    conn,
    chat,
    contenido,
    opciones = {}
) {
    if (
        !conn ||
        typeof conn.sendMessage !== 'function' ||
        !String(chat || '').endsWith('@g.us')
    ) {
        throw new Error('Destino de grupo inválido')
    }

    await cargarCache

    if (enviosPausados()) {
        throw new Error('FLAG_WORLD_PAUSADO')
    }

    try {
        return await conn.sendMessage(
            chat,
            contenido,
            opciones
        )
    } catch (error) {
        registrarError(error, 'ENVIO')
        throw error
    }
}

// ============================================================
// 🧹 NORMALIZAR TEXTO
// ============================================================

function normalizar(texto = '') {
    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['".,!?¡¿’]/g, '')
        .replace(/[-_]/g, ' ')
        .replace(/[\uFE0F\u20E3]/g, '')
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

function mezclar(lista) {
    const copia = [...lista]

    for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(
            Math.random() * (i + 1)
        )

        const temporal = copia[i]

        copia[i] = copia[j]
        copia[j] = temporal
    }

    return copia
}

function existe(objeto, clave) {
    return Object.prototype.hasOwnProperty.call(
        objeto,
        clave
    )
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
    const db = global.db

    if (!db || !db.data || !db.data.chats) {
        return false
    }

    const config = db.data.chats[chat] || {}

    return Boolean(config.games ?? config.juegos ?? false) && config.juegos !== false
}

// ============================================================
// 👤 IDENTIDAD PN Y LID
// ============================================================

function normalizarJid(jid) {
    const limpio = String(jid || '')
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(limpio)
        ? limpio
        : ''
}

async function obtenerJid(m, conn) {
    const candidatos = [
        m.sender,
        m.key?.participant,
        m.senderAlt,
        m.senderPn,
        m.senderLid,
        m.key?.participantAlt,
        m.key?.participantPn,
        m.key?.participantLid
    ]

    const ids = []
    for (const candidato of candidatos) {
        if (!candidato) continue
        let jid = candidato
        try {
            if (typeof conn.decodeJid === 'function') jid = await conn.decodeJid(jid) || jid
        } catch {}
        const valido = normalizarJid(jid) || normalizarJid(candidato)
        if (valido && !ids.includes(valido)) ids.push(valido)
    }
    if (!ids.length) return ''
    const grupo = obtenerGrupo(m.chat)
    if (!grupo.identidades || typeof grupo.identidades !== 'object') grupo.identidades = {}
    const conocidos = ids.map(id => grupo.identidades[id]).filter(id => normalizarJid(id))
    const existentes = ids.filter(id => grupo.usuarios[id])
    const canon = conocidos[0] || existentes[0] || ids.find(id => id.endsWith('@s.whatsapp.net')) || ids[0]
    // No sumar perfiles históricos automáticamente: podrían contener puntos duplicados.
    for (const id of ids) {
        if (id !== canon && grupo.usuarios[id]) continue
        grupo.identidades[id] = canon
    }
    // Mantener el identificador real del mensaje para las menciones.
    if (!grupo.menciones || typeof grupo.menciones !== 'object') grupo.menciones = {}
    grupo.menciones[canon] = ids[0]
    return canon
}

function jidMencion(jid, chat) {
    return normalizarJid(global.db?.data?.flagWorld?.[chat]?.menciones?.[jid]) || jid
}

function mencionar(jid, chat) {
    jid = jidMencion(jid, chat)
    return '@' + String(jid).split('@')[0]
}

// ============================================================
// 📤 MENSAJES Y REACCIONES
// ============================================================

function crearTarjeta(texto) {
    if (!canvasApi) return null
    const tipo = texto.includes('¿De qué país') ? 'DESAFÍO MUNDIAL' : texto.includes('RANKING DE BANDERAS') ? 'RANKING DEL GRUPO' : texto.includes('Ganaste:') ? 'VICTORIA MUNDIAL' : null
    if (!tipo) return null
    try {
        const canvas = canvasApi.createCanvas(900, 300)
        const ctx = canvas.getContext('2d')
        const grad = ctx.createLinearGradient(0, 0, 900, 300)
        grad.addColorStop(0, '#101b30'); grad.addColorStop(1, '#174c55')
        ctx.fillStyle = grad; ctx.fillRect(0, 0, 900, 300)
        ctx.fillStyle = '#55e0bb'; ctx.fillRect(48, 45, 65, 6)
        ctx.font = '26px Roboto, sans-serif'; ctx.fillText('WHATSAPP-BOT  /  WORLD EDITION', 48, 94)
        ctx.fillStyle = '#ffffff'; ctx.font = '48px Roboto, sans-serif'; ctx.fillText(tipo, 48, 166)
        ctx.fillStyle = '#b8d9dd'; ctx.font = '26px Roboto, sans-serif'; ctx.fillText('FLAG WORLD ULTRA  •  V4.0', 48, 231)
        return canvas.toBuffer('image/png')
    } catch { return null }
}

async function responder(
    conn,
    m,
    text,
    mentions = []
) {
    const menciones = [...new Set(
        mentions.map(jid => normalizarJid(jidMencion(jid, m.chat))).filter(Boolean)
    )]

    const imagen = crearTarjeta(text)
    return await enviarSeguro(
        conn,
        m.chat,
        imagen ? { image: imagen, caption: text, mentions: menciones } : { text, mentions: menciones },
        {
            quoted: m
        }
    )
}

async function reaccionar(conn, m, emoji) {
    if (!m?.key || enviosPausados()) return

    try {
        await enviarSeguro(
            conn,
            m.chat,
            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )
    } catch (error) {
        registrarError(error, 'REACCION')
    }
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
    if (!esGrupo(m)) return

    cancelarJuego(m.chat)

    if (enviosPausados()) return

    const ahora = Date.now()

    for (const [chat, tiempo] of memoria.avisos) {
        if (
            ahora - tiempo >= CONFIG.cooldownAviso
        ) {
            memoria.avisos.delete(chat)
        }
    }

    if (memoria.avisos.has(m.chat)) return

    memoria.avisos.set(m.chat, ahora)

    try {
        await responder(
            conn,
            m,
            `🎮 *Los minijuegos están desactivados.*

💡 Usá *.juegos* para activarlos.`
        )
    } catch (error) {
        registrarError(error, 'AVISO')
    }
}

// ============================================================
// 💾 BASE DE DATOS PERSISTENTE
// ============================================================

function obtenerGrupo(chat) {
    if (!global.db || !global.db.data) {
        throw new Error('Base de datos no disponible')
    }

    const data = global.db.data

    if (!data.flagWorld) {
        data.flagWorld = {}
    }

    if (!data.flagWorld[chat]) {
        data.flagWorld[chat] = {
            partidas: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    const grupo = data.flagWorld[chat]

    if (!grupo.usuarios) {
        grupo.usuarios = {}
    }

    for (const campo of ['partidas', 'acertadas']) {
        if (!Number.isFinite(grupo[campo])) {
            grupo[campo] = 0
        }
    }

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

    for (const campo of [
        'puntos',
        'victorias',
        'errores',
        'racha',
        'mejorRacha'
    ]) {
        if (!Number.isFinite(usuario[campo])) {
            usuario[campo] = 0
        }
    }

    if (nombre) {
        usuario.nombre = String(nombre)
            .replace(/[\r\n\t]/g, ' ')
            .slice(0, 40)
    }

    return usuario
}

// ============================================================
// 🏅 SISTEMA DE RANGOS
// ============================================================

function obtenerRango(puntos) {
    if (puntos >= 10000)
        return '🌍 Dios de las Banderas'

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
// 🌎 SELECCIONAR PAÍS SIN REPETICIONES
// ============================================================

function seleccionarPais(chat, nivel, continente) {
    let disponibles = PAISES.filter(pais => {
        return (
            (!nivel || pais.nivel === nivel) &&
            (!continente || pais.continente === continente)
        )
    })

    if (!disponibles.length) return null

    const recientes =
        memoria.recientes.get(chat) || []

    const nuevos = disponibles.filter(
        pais => !recientes.includes(pais.codigo)
    )

    if (nuevos.length) {
        disponibles = nuevos

    } else if (disponibles.length > 1) {
        const ultimo =
            recientes[recientes.length - 1]

        disponibles = disponibles.filter(
            pais => pais.codigo !== ultimo
        )
    }

    const elegido = aleatorio(disponibles)

    memoria.recientes.set(
        chat,
        [...recientes, elegido.codigo]
            .slice(-CONFIG.maxRecientes)
    )

    return elegido
}

// ============================================================
// 🔢 GENERAR CUATRO OPCIONES
// ============================================================

function generarOpciones(correcto) {
    let candidatos = []

    if (correcto.nivel === 'facil') {
        candidatos = PAISES.filter(
            pais => pais.codigo !== correcto.codigo
        )

    } else {
        candidatos = PAISES.filter(
            pais =>
                pais.codigo !== correcto.codigo &&
                pais.continente === correcto.continente
        )
    }

    let alternativas = mezclar(candidatos)

    if (correcto.nivel === 'dificil') {
        const similares = alternativas.filter(
            pais => pais.nivel === 'dificil'
        )

        const restantes = alternativas.filter(
            pais => pais.nivel !== 'dificil'
        )

        alternativas = [
            ...similares,
            ...restantes
        ]
    }

    const opciones = [
        correcto,
        ...alternativas.slice(0, 3)
    ]

    if (opciones.length < 4) {
        const disponibles = mezclar(
            PAISES.filter(
                pais => !opciones.some(
                    opcion => opcion.codigo === pais.codigo
                )
            )
        )

        opciones.push(
            ...disponibles.slice(0, 4 - opciones.length)
        )
    }

    return mezclar(opciones)
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function crearMenu(prefijo = '.') {
    return `
╭━━〔 🚩 *FLAG WORLD ULTRA* 〕━━╮
┃
┃ 🌍 *Desafío Mundial de Banderas*
┃ 🌐 Países disponibles: *${PAISES.length}*
┃
┣━━〔 🎮 *MODOS DE JUEGO* 〕
┃
┃ ⌗ ${prefijo}bandera jugar
┃ ⌗ ${prefijo}bandera facil
┃ ⌗ ${prefijo}bandera normal
┃ ⌗ ${prefijo}bandera dificil
┃
┣━━〔 🌎 *CONTINENTES* 〕
┃
┃ ⌗ ${prefijo}bandera america
┃ ⌗ ${prefijo}bandera europa
┃ ⌗ ${prefijo}bandera asia
┃ ⌗ ${prefijo}bandera africa
┃ ⌗ ${prefijo}bandera oceania
┃
┣━━〔 🏆 *COMPETICIÓN* 〕
┃
┃ ⌗ ${prefijo}bandera ranking
┃ ⌗ ${prefijo}bandera perfil
┃ ⌗ ${prefijo}bandera pista
┃ ⌗ ${prefijo}bandera estado
┃ ⌗ ${prefijo}bandera cancelar
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 🟢 Fácil: 10 puntos
┃ 🟡 Normal: 20 puntos
┃ 🔴 Difícil: 30 puntos
┃ ⚡ Rapidez: +5 puntos
┃ 🔥 Rachas: hasta +20 puntos
┃ 💡 Pista: -50% puntos base
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Flag World Edition
`.trim()
}

// ============================================================
// 🏆 RANKING DEL GRUPO
// ============================================================

async function mostrarRanking(m, conn) {
    const grupo = obtenerGrupo(m.chat)

    const jugadores = Object.entries(grupo.usuarios)
        .filter(([jid, usuario]) =>
            normalizarJid(jid) &&
            usuario &&
            usuario.puntos > 0
        )
        .sort((a, b) =>
            b[1].puntos - a[1].puntos ||
            b[1].victorias - a[1].victorias ||
            a[1].errores - b[1].errores
        )
        .slice(0, CONFIG.maxRanking)

    if (!jugadores.length) {
        return await responder(
            conn,
            m,
            '🏆 Todavía no hay jugadores en el ranking.'
        )
    }

    const medallas = ['🥇', '🥈', '🥉']

    const lista = jugadores.map(
        ([jid, usuario], i) => {
            const posicion =
                medallas[i] || `${i + 1}.`

            return `${posicion} *${mencionar(jid, m.chat)}*
   💎 Puntos: ${usuario.puntos}
   🎯 Victorias: ${usuario.victorias}
   🔥 Mejor racha: ${usuario.mejorRacha}`
        }
    ).join('\n\n')

    return await responder(
        conn,
        m,
        `╭━━〔 🏆 *RANKING DE BANDERAS* 〕━━╮

${lista}

━━━━━━━━━━━━━━━━━━

🎮 Partidas: *${grupo.partidas}*
✅ Resueltas: *${grupo.acertadas}*
👥 Jugadores: *${Object.keys(grupo.usuarios).length}*

> WHATSAPP-BOT • Flag World`,
        jugadores.map(([jid]) => jid)
    )
}

// ============================================================
// 👤 PERFIL DEL JUGADOR
// ============================================================

async function mostrarPerfil(m, conn, prefijo) {
    const jid = await obtenerJid(m, conn)

    if (!jid) return

    if (!juegosActivos(m.chat)) {
        return await avisarDesactivados(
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

    const grupo = obtenerGrupo(m.chat)

    const total =
        usuario.victorias +
        usuario.errores

    const precision = total
        ? Math.round(
            usuario.victorias / total * 100
        )
        : 0

    const ranking = Object.entries(grupo.usuarios)
        .filter(([, item]) =>
            item && item.puntos > 0
        )
        .sort((a, b) =>
            b[1].puntos - a[1].puntos ||
            b[1].victorias - a[1].victorias ||
            a[1].errores - b[1].errores
        )

    const posicion =
        ranking.findIndex(
            ([id]) => id === jid
        ) + 1

    return await responder(
        conn,
        m,
        `╭━━〔 👤 *PERFIL GEOGRÁFICO* 〕━━╮
┃
┃ 👤 ${mencionar(jid, m.chat)}
┃
┃ ${obtenerRango(usuario.puntos)}
┃
┃ 🏅 Posición: *${posicion || 'Sin posición'}*
┃ 💎 Puntos: *${usuario.puntos}*
┃ 🏆 Victorias: *${usuario.victorias}*
┃ ❌ Errores: *${usuario.errores}*
┃ 🎯 Precisión: *${precision}%*
┃ 🔥 Racha actual: *${usuario.racha}*
┃ ⚡ Mejor racha: *${usuario.mejorRacha}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Flag World`,
        [jid]
    )
}

// ============================================================
// 💡 SISTEMA DE PISTAS
// ============================================================

async function mostrarPista(m, conn) {
    const game = memoria.partidas.get(m.chat)

    if (!game || Date.now() >= game.fin) {
        return await reaccionar(conn, m, '❌')
    }

    if (game.pistaUsada) {
        return await reaccionar(conn, m, '💡')
    }

    if (
        Date.now() - game.inicio <
        CONFIG.cooldownPista
    ) {
        return await reaccionar(conn, m, '⏳')
    }

    game.pistaUsada = true

    const incorrectas = game.opciones
        .map((pais, index) => ({
            pais,
            index
        }))
        .filter(
            item =>
                item.pais.codigo !== game.correcto.codigo
        )

    const eliminadas = mezclar(incorrectas)
        .slice(0, 2)
        .map(item => item.index)

    game.eliminadas = new Set(eliminadas)

    const numeros = ['1️⃣', '2️⃣', '3️⃣', '4️⃣']

    const lista = game.opciones.map(
        (pais, index) => {
            if (eliminadas.includes(index)) {
                return `┃ ${numeros[index]} ~${pais.nombre}~ ❌`
            }

            return `┃ ${numeros[index]} *${pais.nombre}*`
        }
    ).join('\n')

    try {
        const mensaje = await responder(
            conn,
            m,
            `╭━━〔 💡 *PISTA DESBLOQUEADA* 〕━━╮
┃
┃ ${game.correcto.emoji}
┃
┃ Se eliminaron dos opciones.
┃
${lista}
┃
┃ 💎 Recompensa base reducida al 50%.
┃ 💬 Respondé citando esta pista
┃ o la pregunta original.
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
        )

        if (
            mensaje?.key?.id &&
            memoria.partidas.get(m.chat) === game
        ) {
            game.messageIds.add(mensaje.key.id)
        }

    } catch (error) {
        registrarError(error, 'PISTA')

        if (memoria.partidas.get(m.chat) === game) {
            game.pistaUsada = false
            game.eliminadas = null
        }
    }
}

// ============================================================
// 📊 ESTADO DE LA PARTIDA
// ============================================================

async function mostrarEstado(m, conn) {
    const game = memoria.partidas.get(m.chat)

    if (!game) {
        return await responder(
            conn,
            m,
            '🚩 No hay ninguna partida activa.'
        )
    }

    const restante = Math.max(
        0,
        Math.ceil(
            (game.fin - Date.now()) / 1000
        )
    )

    return await responder(
        conn,
        m,
        `╭━━〔 📊 *PARTIDA ACTUAL* 〕━━╮
┃
┃ 🚩 Bandera: ${game.correcto.emoji}
┃ ${game.nivel.emoji} Nivel: *${game.nivel.nombre}*
┃ ⏱️ Tiempo restante: *${restante}s*
┃ 🎯 Intentos: *${game.intentos}*
┃ 💡 Pista: *${game.pistaUsada ? 'Utilizada' : 'Disponible'}*
┃
╰━━━━━━━━━━━━━━━━━━━━╯`
    )
}

// ============================================================
// ⏰ FINALIZAR POR TIEMPO AGOTADO
// ============================================================

async function finalizarTiempo(
    conn,
    chat,
    game
) {
    if (!cerrarPartida(chat, game)) return

    if (!juegosActivos(chat)) return

    if (enviosPausados()) return

    const correcto = game.correcto

    await enviarSeguro(
        conn,
        chat,
        {
            text:
`╭━━〔 ⏰ *TIEMPO AGOTADO* 〕━━╮
┃
┃ ${correcto.emoji}
┃
┃ 🌍 País: *${correcto.nombre}*
┃ 🔢 Opción correcta: *${game.correctIndex}*
┃ 🌎 Continente: *${CONTINENTES[correcto.continente]}*
┃
┃ 🎯 Intentos: *${game.intentos}*
┃ 💎 Nadie ganó puntos.
┃
┃ 🎮 ¡Vamos por otra partida!
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT`
        },
        {
            quoted: game.mensaje
        }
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
    if (enviosPausados()) return

    if (
        memoria.partidas.has(m.chat) ||
        memoria.iniciando.has(m.chat)
    ) {
        return await reaccionar(conn, m, '⏳')
    }

    const token = {}

    memoria.iniciando.set(m.chat, token)

    let game

    try {
        const correcto = seleccionarPais(
            m.chat,
            nivel,
            continente
        )

        if (!correcto) {
            return await responder(
                conn,
                m,
                '⚠️ No hay banderas disponibles para ese modo.'
            )
        }

        const opciones = generarOpciones(correcto)

        const datosNivel =
            CONFIG.niveles[correcto.nivel]

        const correctIndex =
            opciones.findIndex(
                pais => pais.codigo === correcto.codigo
            ) + 1

        const grupo = obtenerGrupo(m.chat)

        const mensaje = await responder(
            conn,
            m,
            `╭━━〔 🚩 *FLAG WORLD* 〕━━╮
┃
┃ ${datosNivel.emoji} Nivel: *${datosNivel.nombre}*
┃
┃         ${correcto.emoji}
┃
┃ ❓ *¿De qué país es esta bandera?*
┃
┣━━〔 🔢 *OPCIONES* 〕
┃
┃ 1️⃣ ${opciones[0].nombre}
┃ 2️⃣ ${opciones[1].nombre}
┃ 3️⃣ ${opciones[2].nombre}
┃ 4️⃣ ${opciones[3].nombre}
┃
┣━━━━━━━━━━━━━━━━━━━━
┃
┃ ⏱️ Tiempo: *${datosNivel.tiempo}s*
┃ 💎 Recompensa: *${datosNivel.puntos} puntos*
┃ 🎯 Intentos: Ilimitados
┃
┃ 💬 Respondé citando este mensaje
┃ con el nombre o número correcto.
┃
┃ 💡 ${prefijo}bandera pista
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • World Edition`
        )

        if (!mensaje?.key?.id) {
            throw new Error('Mensaje sin ID')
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

        const ahora = Date.now()

        game = {
            correcto,
            opciones,
            correctIndex,
            nivel: datosNivel,

            respuestas: [
                correcto.nombre,
                ...correcto.alias
            ].map(normalizar),

            mensaje,

            messageIds: new Set([
                mensaje.key.id
            ]),

            inicio: ahora,

            fin:
                ahora +
                datosNivel.tiempo * 1000,

            intentos: 0,
            pistaUsada: false,
            errores: new Map(),
            ultimaReaccion: 0,
            timeout: null
        }

        memoria.partidas.set(m.chat, game)

        grupo.partidas++

        // Capturar inmediatamente cualquier rechazo
        // generado por el temporizador.

        game.timeout = setTimeout(() => {
            finalizarTiempo(
                conn,
                m.chat,
                game
            ).catch(error => {
                registrarError(error, 'TEMPORIZADOR')
            })
        }, datosNivel.tiempo * 1000)

        if (
            game.timeout &&
            typeof game.timeout.unref === 'function'
        ) {
            game.timeout.unref()
        }

    } catch (error) {
        registrarError(error, 'INICIAR')

        if (game) {
            cerrarPartida(m.chat, game)
        }

        if (!enviosPausados()) {
            await reaccionar(conn, m, '⚠️')
        }

    } finally {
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

async function ejecutarComando(
    m,
    contexto = {}
) {
    const {
        conn,
        text,
        command,
        usedPrefix,
        isAdmin,
        isOwner,
        isROwner
    } = contexto

    if (!conn || !esGrupo(m)) return

    const prefijo = usedPrefix || '.'

    const opcion = normalizar(text || '')

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS
    // ========================================================

    if (!juegosActivos(m.chat)) {
        return await avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    if (enviosPausados()) return

    // ========================================================
    // 📋 MENÚ
    // ========================================================

    if (
        normalizar(command) === 'menubandera' ||
        ['menu', 'ayuda', 'help'].includes(opcion)
    ) {
        return await responder(
            conn,
            m,
            crearMenu(prefijo)
        )
    }

    // ========================================================
    // 🏆 RANKING Y PERFIL
    // ========================================================

    if (
        ['ranking', 'top', 'tabla'].includes(opcion)
    ) {
        return await mostrarRanking(m, conn)
    }

    if (
        ['perfil', 'stats', 'puntos'].includes(opcion)
    ) {
        return await mostrarPerfil(
            m,
            conn,
            prefijo
        )
    }

    // ========================================================
    // 🛑 CANCELAR — ADMINISTRADORES Y OWNERS
    // ========================================================

    if (
        ['cancelar', 'stop', 'terminar'].includes(opcion)
    ) {
        if (!isAdmin && !isOwner && !isROwner) {
            return await reaccionar(
                conn,
                m,
                '🔒'
            )
        }

        const game = memoria.partidas.get(m.chat)

        if (
            !game &&
            !memoria.iniciando.has(m.chat)
        ) {
            return await reaccionar(
                conn,
                m,
                '❌'
            )
        }

        cancelarJuego(m.chat)

        return await responder(
            conn,
            m,
            '🛑 *Partida cancelada por la administración.*'
        )
    }

    // ========================================================
    // 💡 PISTA Y ESTADO
    // ========================================================

    if (
        ['pista', 'ayudita', 'hint'].includes(opcion)
    ) {
        return await mostrarPista(m, conn)
    }

    if (
        ['estado', 'partida'].includes(opcion)
    ) {
        return await mostrarEstado(m, conn)
    }

    // ========================================================
    // 🌎 MODOS DE JUEGO
    // ========================================================

    let nivel = null

    let continente = null

    if (existe(CONFIG.niveles, opcion)) {
        nivel = opcion

    } else if (existe(CONTINENTES, opcion)) {
        continente = opcion

    } else if (
        !opcion ||
        [
            'jugar',
            'azar',
            'random',
            'mundial',
            'sorpresa'
        ].includes(opcion)
    ) {
        // Partida aleatoria mundial.

    } else {
        const partes = opcion.split(' ')

        if (partes.length !== 2) {
            return await responder(
                conn,
                m,
                crearMenu(prefijo)
            )
        }

        if (
            existe(CONTINENTES, partes[0]) &&
            existe(CONFIG.niveles, partes[1])
        ) {
            continente = partes[0]
            nivel = partes[1]

        } else if (
            existe(CONFIG.niveles, partes[0]) &&
            existe(CONTINENTES, partes[1])
        ) {
            nivel = partes[0]
            continente = partes[1]

        } else {
            return await responder(
                conn,
                m,
                crearMenu(prefijo)
            )
        }
    }

    return await iniciarPartida(
        m,
        conn,
        nivel,
        continente,
        prefijo
    )
}

// ============================================================
// 🛡️ HANDLER PROTEGIDO
// ============================================================

const handler = async (m, contexto = {}) => {
    try {
        return await ejecutarComando(
            m,
            contexto
        )
    } catch (error) {
        registrarError(error, 'HANDLER')

        if (
            contexto.conn &&
            esGrupo(m) &&
            !enviosPausados()
        ) {
            await reaccionar(
                contexto.conn,
                m,
                '⚠️'
            )
        }
    }
}

// ============================================================
// 🧠 DETECTAR RESPUESTAS
// ============================================================

async function detectarRespuesta(
    m,
    contexto = {}
) {
    const conn = contexto.conn

    if (!conn || !esGrupo(m)) return

    if (
        m.fromMe ||
        m.key?.fromMe
    ) return

    if (!m.text) return

    const game = memoria.partidas.get(m.chat)

    // Los mensajes normales no generan avisos.
    // Solo cancelar silenciosamente.

    if (!juegosActivos(m.chat)) {
        cancelarJuego(m.chat)
        return
    }

    if (!game) return

    if (Date.now() >= game.fin) return

    // ========================================================
    // 📌 OBTENER MENSAJE CITADO
    // ========================================================

    const quoted = m.quoted

    const contextInfo =
        m.message?.extendedTextMessage?.contextInfo || m.msg?.contextInfo || m.message?.imageMessage?.contextInfo

    const quotedId =
        quoted?.key?.id ||
        quoted?.id ||
        quoted?.stanzaId ||
        contextInfo?.stanzaId

    if (!quotedId) return

    if (!game.messageIds.has(quotedId)) return

    // ========================================================
    // 📝 VALIDAR RESPUESTA
    // ========================================================

    const texto = String(m.text).trim()

    if (!texto || texto.length > 100) return

    if (/^[.!/#]/.test(texto)) return

    const respuesta = normalizar(texto)

    if (!respuesta) return

    if (
        /^\d+$/.test(respuesta) &&
        !/^[1-4]$/.test(respuesta)
    ) return

    // ========================================================
    // 👤 IDENTIDAD DEL JUGADOR
    // ========================================================

    const jid = await obtenerJid(m, conn)

    if (!jid) return

    if (
        memoria.partidas.get(m.chat) !== game ||
        Date.now() >= game.fin ||
        !juegosActivos(m.chat)
    ) return

    // ========================================================
    // 🔢 RESPUESTA POR NÚMERO O NOMBRE
    // ========================================================

    if (/^[1-4]$/.test(respuesta) && game.eliminadas?.has(Number(respuesta) - 1)) return

    const correctaPorNumero =
        /^[1-4]$/.test(respuesta) &&
        Number(respuesta) === game.correctIndex

    const correctaPorNombre =
        game.respuestas.includes(respuesta)

    const correcta =
        correctaPorNumero ||
        correctaPorNombre

    const idMensaje = m.key?.id || m.id
    if (idMensaje) {
        const clave = `${m.chat}:${idMensaje}`
        const ahora = Date.now()
        for (const [k, t] of memoria.vistos) if (ahora - t > 120000) memoria.vistos.delete(k)
        if (memoria.vistos.has(clave)) return
        memoria.vistos.set(clave, ahora)
        if (memoria.vistos.size > 5000) memoria.vistos.delete(memoria.vistos.keys().next().value)
    }
    const usuario = obtenerUsuario(m.chat, jid, m.pushName)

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
        ) return

        game.errores.set(jid, ahora)

        game.intentos++

        usuario.errores++

        usuario.racha = 0

        if (
            ahora - game.ultimaReaccion >=
            CONFIG.cooldownReaccion
        ) {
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
        }

        return
    }

    // ========================================================
    // 🏆 RESPUESTA CORRECTA
    // ========================================================

    // Cerrar antes de cualquier espera para
    // impedir que existan dos ganadores.

    if (!cerrarPartida(m.chat, game)) return

    game.intentos++

    usuario.victorias++

    usuario.racha++

    usuario.mejorRacha = Math.max(
        usuario.mejorRacha,
        usuario.racha
    )

    // ========================================================
    // 💎 CALCULAR PUNTOS
    // ========================================================

    const puntosBase = game.pistaUsada
        ? Math.floor(game.nivel.puntos / 2)
        : game.nivel.puntos

    const segundos = Math.max(
        0,
        (Date.now() - game.inicio) / 1000
    )

    const bonusRapidez =
        segundos <= 5 ? 5 : 0

    const bonusRacha =
        usuario.racha >= 3
            ? Math.min(usuario.racha * 2, 20)
            : 0

    const puntos =
        puntosBase +
        bonusRapidez +
        bonusRacha

    usuario.puntos += puntos

    obtenerGrupo(m.chat).acertadas++

    // ========================================================
    // 🎉 TÍTULOS ALEATORIOS
    // ========================================================

    const titulo = aleatorio([
        '🎉 ¡RESPUESTA CORRECTA!',
        '🏆 ¡VICTORIA MUNDIAL!',
        '🔥 ¡BANDERA CONQUISTADA!',
        '👑 ¡EXCELENTE JUGADA!',
        '🌍 ¡SOS UN CRACK!',
        '🚩 ¡MISIÓN COMPLETADA!',
        '💎 ¡MAESTRO DE BANDERAS!'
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
┃ 👤 ${mencionar(jid, m.chat)}
┃
┃         ${game.correcto.emoji}
┃
┃ 🌍 País: *${game.correcto.nombre}*
┃ 🌎 Continente: *${CONTINENTES[game.correcto.continente]}*
┃ 🔢 Opción correcta: *${game.correctIndex}*
┃
┃ ⏱️ Tiempo: *${segundos.toFixed(1)}s*
┃ 🎯 Intentos: *${game.intentos}*
┃ 💎 Puntos base: +${puntosBase}
${bonificaciones ? bonificaciones + '\n' : ''}┃
┃ 🏆 Ganaste: *+${puntos} puntos*
┃ 💰 Total: *${usuario.puntos} puntos*
┃ 🔥 Racha: *${usuario.racha}*
┃
┃ ${obtenerRango(usuario.puntos)}
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Flag World Edition
`.trim()

    // Los puntos quedan registrados aunque
    // WhatsApp rechace el envío del resultado.

    if (enviosPausados()) return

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
        registrarError(error, 'RESULTADO')
    }
}

// ============================================================
// 🛡️ BEFORE PROTEGIDO CONTRA PROMESAS RECHAZADAS
// ============================================================

handler.before = async (m, contexto = {}) => {
    try {
        await detectarRespuesta(
            m,
            contexto
        )
    } catch (error) {
        registrarError(error, 'BEFORE')
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'bandera',
    'bandera menu',
    'bandera jugar',
    'bandera facil',
    'bandera normal',
    'bandera dificil',
    'bandera america',
    'bandera europa',
    'bandera asia',
    'bandera africa',
    'bandera oceania',
    'bandera ranking',
    'bandera perfil',
    'bandera pista',
    'bandera estado',
    'bandera cancelar'
]

handler.tags = ['juegos']

handler.command =
    /^(bandera|banderas|flag|flags|menubandera|mundialbandera)$/i

handler.group = true

export default handler
