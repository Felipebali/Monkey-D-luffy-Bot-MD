/**
 * 📂 plugins/_bot-reaccion.js
 * 🤖 WHATSAPP-BOT
 * 🧠 NEURAL V6 — OFFLINE SMART
 *
 * Sin API Key
 * Sin paquetes adicionales
 * Sin modelos externos
 * Memoria automática persistente
 * Reconocimiento de intenciones
 * Búsqueda aproximada
 * Aprendizaje mediante reglas
 * Exclusivo para owners
 * Sin privados
 * Sin cooldown
 */

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    nombre: 'WhatsApp-Bot',
    creador: 'Anónimo🐼',
    version: '6.0 OFFLINE SMART',

    database: './database/bot-memoria.json',

    maxTexto: 4000,
    maxHistorial: 60,
    maxRecuerdos: 100,
    maxAprendizajes: 150,
    maxProcesados: 3000,

    contextoTTL: 20 * 60 * 1000,
    zonaHoraria: 'America/Montevideo'
}

const BOT_REGEX =
    /(?:^|[^\p{L}\p{N}_])bot(?=$|[^\p{L}\p{N}_])/iu

const procesados = new Set()
const ocupados = new Set()
const contextos = new Map()
const confirmaciones = new Map()

// ============================================================
// 🛠️ UTILIDADES
// ============================================================

function limpiar(texto, max = 4000) {
    return String(texto || '')
        .trim()
        .slice(0, max)
}

function normalizar(texto) {
    return limpiar(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function fecha() {
    return new Date().toISOString()
}

function elegir(lista) {
    return lista[
        Math.floor(Math.random() * lista.length)
    ]
}

function objetoValido(valor) {
    return valor &&
        typeof valor === 'object' &&
        !Array.isArray(valor)
}

function fechaUruguay() {
    return new Intl.DateTimeFormat('es-UY', {
        timeZone: CONFIG.zonaHoraria,
        dateStyle: 'full',
        timeStyle: 'short'
    }).format(new Date())
}

function horaUruguay() {
    return new Intl.DateTimeFormat('es-UY', {
        timeZone: CONFIG.zonaHoraria,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }).format(new Date())
}

// ============================================================
// 🔒 FILTRO BÁSICO DE DATOS SENSIBLES
// ============================================================

function seguro(texto) {
    const original = String(texto || '')
    const normal = normalizar(original)

    if (
        /\b(contrasena|password|api key|apikey|token secreto|clave privada|codigo de verificacion|pin bancario|cedula|domicilio|direccion exacta|diagnostico|medicacion|religion|orientacion sexual)\b/
            .test(normal)
    ) {
        return false
    }

    if (
        /AIza[0-9A-Za-z_-]{20,}/.test(original) ||
        /gsk_[0-9A-Za-z_-]{15,}/.test(original) ||
        /sk-[0-9A-Za-z_-]{15,}/.test(original) ||
        /\b\d{13,19}\b/.test(original)
    ) {
        return false
    }

    return true
}

// ============================================================
// 💾 BASE DE DATOS COMPATIBLE CON V5
// ============================================================

fs.mkdirSync(
    path.dirname(CONFIG.database),
    { recursive: true }
)

function cargarBase() {
    if (!fs.existsSync(CONFIG.database)) {
        return {
            version: 6,
            usuarios: {}
        }
    }

    const datos = JSON.parse(
        fs.readFileSync(
            CONFIG.database,
            'utf8'
        )
    )

    if (!objetoValido(datos.usuarios)) {
        throw new Error(
            'Base de memoria inválida. Revisar bot-memoria.json'
        )
    }

    datos.version = 6

    return datos
}

const database = cargarBase()

function guardarBase() {
    const temporal =
        CONFIG.database + '.tmp'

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
        CONFIG.database
    )
}

if (!fs.existsSync(CONFIG.database)) {
    guardarBase()
}

// ============================================================
// 👑 IDENTIDAD UNIVERSAL PN / LID
// ============================================================

async function obtenerIdentidad(conn, m) {
    const key = m.key || {}

    const candidatos = [
        m.sender,
        key.participantAlt,
        key.participant
    ]
        .filter(Boolean)
        .map(id =>
            String(id).replace(/:\d+@/, '@')
        )

    const telefono = candidatos.find(
        id => id.endsWith('@s.whatsapp.net')
    )

    if (telefono) return telefono

    const jid = candidatos[0]

    if (!jid) return null

    if (jid.endsWith('@lid')) {
        try {
            const repository =
                conn.signalRepository || {}

            const mapping =
                repository.lidMapping

            if (
                mapping &&
                typeof mapping.getPNForLID ===
                'function'
            ) {
                const resultado =
                    await mapping.getPNForLID(jid)

                if (resultado) {
                    return String(resultado)
                        .replace(/:\d+@/, '@')
                }
            }
        } catch {}
    }

    return jid
}

// ============================================================
// 👤 PERFIL INDIVIDUAL
// ============================================================

function obtenerUsuario(id, identidad, m) {
    if (!database.usuarios[id]) {
        database.usuarios[id] = {
            jid: identidad,
            grupo: m.chat,

            nombre: limpiar(
                m.pushName || 'Owner',
                80
            ),

            creado: fecha(),
            ultimaConversacion: fecha(),

            mensajes: 0,
            datos: {},
            recuerdos: [],
            preferencias: [],
            aprendizajes: [],
            historial: [],

            memoriaAutomatica: true
        }
    }

    const usuario =
        database.usuarios[id]

    if (!objetoValido(usuario.datos)) {
        usuario.datos = {}
    }

    for (const campo of [
        'recuerdos',
        'preferencias',
        'aprendizajes',
        'historial'
    ]) {
        if (!Array.isArray(usuario[campo])) {
            usuario[campo] = []
        }

        usuario[campo] =
            usuario[campo].filter(objetoValido)
    }

    if (
        typeof usuario.memoriaAutomatica !==
        'boolean'
    ) {
        usuario.memoriaAutomatica = true
    }

    usuario.mensajes =
        Number(usuario.mensajes) || 0

    return usuario
}

function nombreUsuario(usuario) {
    if (!usuario.memoriaAutomatica) {
        return 'jefe'
    }

    return limpiar(
        usuario.datos.apodo ||
        usuario.datos.nombre ||
        usuario.nombre ||
        'jefe',
        80
    )
}

// ============================================================
// 🔤 CORRECCIÓN BÁSICA DE ESCRITURA
// ============================================================

const CORRECCIONES = {
    q: 'que',
    k: 'que',
    ke: 'que',
    qe: 'que',
    xq: 'porque',
    pq: 'porque',
    porq: 'porque',
    tmb: 'tambien',
    tb: 'tambien',
    bn: 'bien',
    bno: 'bueno',
    toy: 'estoy',
    tas: 'estas',
    ta: 'esta',
    holi: 'hola',
    holis: 'hola',
    ola: 'hola',
    wenas: 'buenas',
    wenass: 'buenas',
    grax: 'gracias',
    grx: 'gracias',
    dsp: 'despues',
    ns: 'no se',
    dnd: 'donde',
    cm: 'como',
    komo: 'como',
    kom0: 'como',
    fav: 'favorito',
    faborito: 'favorito',
    faborita: 'favorita',
    llamo: 'llamo',
    acuerdas: 'acordas',
    recuerdas: 'recordas'
}

function corregir(texto) {
    return normalizar(texto)
        .replace(/(.)\1{2,}/g, '$1')
        .split(' ')
        .map(palabra =>
            Object.prototype.hasOwnProperty.call(
                CORRECCIONES,
                palabra
            )
                ? CORRECCIONES[palabra]
                : palabra
        )
        .join(' ')
}

// ============================================================
// 🔎 BÚSQUEDA APROXIMADA SIN FUSE.JS
// ============================================================

const STOPWORDS = new Set([
    'el', 'la', 'los', 'las',
    'un', 'una', 'de', 'del',
    'en', 'por', 'para', 'con',
    'que', 'como', 'cual', 'es',
    'mi', 'mis', 'me', 'yo',
    'vos', 'tu', 'tus', 'bot',
    'te', 'se', 'lo', 'al',
    'y', 'o', 'a'
])

function palabras(texto) {
    return corregir(texto)
        .split(' ')
        .filter(
            palabra =>
                palabra.length > 1 &&
                !STOPWORDS.has(palabra)
        )
}

function distancia(a, b) {
    a = String(a).slice(0, 80)
    b = String(b).slice(0, 80)

    let anterior = Array.from(
        { length: b.length + 1 },
        (_, i) => i
    )

    for (let i = 1; i <= a.length; i++) {
        const actual = [i]

        for (let j = 1; j <= b.length; j++) {
            actual[j] = Math.min(
                actual[j - 1] + 1,
                anterior[j] + 1,
                anterior[j - 1] +
                    (a[i - 1] === b[j - 1] ? 0 : 1)
            )
        }

        anterior = actual
    }

    return anterior[b.length]
}

function similitud(a, b) {
    a = corregir(a).slice(0, 300)
    b = corregir(b).slice(0, 300)

    if (!a || !b) return 0

    if (a === b) return 1

    const aa = palabras(a).slice(0, 20)
    const bb = palabras(b).slice(0, 20)

    if (!aa.length || !bb.length) {
        return 0
    }

    let coincidencias = 0

    const usados = new Set()

    for (const palabra of aa) {
        for (let i = 0; i < bb.length; i++) {
            if (usados.has(i)) continue

            const otra = bb[i]

            const coincide =
                palabra === otra ||
                (
                    palabra.length >= 4 &&
                    otra.length >= 4 &&
                    distancia(palabra, otra) <= 1
                )

            if (coincide) {
                coincidencias++
                usados.add(i)
                break
            }
        }
    }

    return (
        2 * coincidencias /
        (aa.length + bb.length)
    )
}

// ============================================================
// 💾 GUARDAR DATOS
// ============================================================

function guardarDato(usuario, clave, valor) {
    if (!usuario.memoriaAutomatica) {
        return false
    }

    clave = normalizar(clave)
        .replace(/\s+/g, '_')
        .slice(0, 50)

    valor = limpiar(valor, 180)
        .replace(/[.!?]+$/, '')
        .trim()

    if (
        !clave ||
        !valor ||
        !seguro(clave + ' ' + valor)
    ) {
        return false
    }

    if (
        [
            '__proto__',
            'constructor',
            'prototype'
        ].includes(clave)
    ) {
        return false
    }

    usuario.datos[clave] = valor

    if (clave === 'nombre') {
        usuario.nombre = valor
    }

    const claves =
        Object.keys(usuario.datos)

    while (
        claves.length >
        CONFIG.maxRecuerdos
    ) {
        delete usuario.datos[claves.shift()]
    }

    return true
}

function guardarPreferencia(
    usuario,
    valor,
    tipo
) {
    if (!usuario.memoriaAutomatica) {
        return false
    }

    valor = limpiar(valor, 180)
        .replace(/[.!?]+$/, '')
        .trim()

    if (!valor || !seguro(valor)) {
        return false
    }

    usuario.preferencias =
        usuario.preferencias.filter(
            item =>
                normalizar(item.valor) !==
                normalizar(valor)
        )

    usuario.preferencias.push({
        valor,
        tipo,
        fecha: fecha()
    })

    usuario.preferencias =
        usuario.preferencias.slice(
            -CONFIG.maxRecuerdos
        )

    return true
}

function guardarRecuerdo(
    usuario,
    texto,
    categoria
) {
    if (!usuario.memoriaAutomatica) {
        return false
    }

    texto = limpiar(texto, 250)

    if (!texto || !seguro(texto)) {
        return false
    }

    const existe =
        usuario.recuerdos.some(
            item =>
                normalizar(item.texto) ===
                normalizar(texto)
        )

    if (existe) return true

    usuario.recuerdos.push({
        texto,
        categoria,
        fecha: fecha()
    })

    usuario.recuerdos =
        usuario.recuerdos.slice(
            -CONFIG.maxRecuerdos
        )

    return true
}

// ============================================================
// 🧠 PATRONES DE APRENDIZAJE AUTOMÁTICO
// ============================================================

const PATRONES = [
    [
        'nombre',
        /^(?:yo )?(?:me llamo|mi nombre es)\s+(.+)$/i
    ],
    [
        'apodo',
        /^(?:me dicen|mi apodo es|decime|llamame)\s+(.+)$/i
    ],
    [
        'equipo',
        /^(?:yo )?soy hincha de\s+(.+)$/i
    ],
    [
        'equipo',
        /^(?:mi equipo|mi cuadro) (?:favorito )?es\s+(.+)$/i
    ],
    [
        'color',
        /^mi color favorito (?:ahora )?es\s+(.+)$/i
    ],
    [
        'comida',
        /^mi comida favorita (?:ahora )?es\s+(.+)$/i
    ],
    [
        'juego',
        /^mi juego favorito (?:ahora )?es\s+(.+)$/i
    ],
    [
        'artista',
        /^mi (?:artista|cantante|banda) favorit[oa] es\s+(.+)$/i
    ],
    [
        'musica',
        /^mi m[uú]sica favorita es\s+(.+)$/i
    ],
    [
        'pelicula',
        /^mi pel[ií]cula favorita es\s+(.+)$/i
    ],
    [
        'serie',
        /^mi serie favorita es\s+(.+)$/i
    ],
    [
        'deporte',
        /^mi deporte favorito es\s+(.+)$/i
    ],
    [
        'mascota',
        /^mi mascota se llama\s+(.+)$/i
    ],
    [
        'estudio',
        /^(?:estudio|estoy estudiando)\s+(.+)$/i
    ],
    [
        'proyecto',
        /^(?:estoy desarrollando|mi proyecto es|estoy creando)\s+(.+)$/i
    ],
    [
        'objetivo',
        /^(?:mi objetivo es|mi meta es)\s+(.+)$/i
    ],
    [
        'hobby',
        /^mi hobby es\s+(.+)$/i
    ],
    [
        'modo_juego',
        /^prefiero (?:jugar en|el modo)\s+(.+)$/i
    ]
]

const ETIQUETAS = {
    nombre: 'tu nombre',
    apodo: 'tu apodo',
    equipo: 'tu equipo',
    color: 'tu color favorito',
    comida: 'tu comida favorita',
    juego: 'tu juego favorito',
    artista: 'tu artista favorito',
    musica: 'tu música favorita',
    pelicula: 'tu película favorita',
    serie: 'tu serie favorita',
    deporte: 'tu deporte favorito',
    mascota: 'el nombre de tu mascota',
    estudio: 'lo que estudiás',
    proyecto: 'tu proyecto',
    objetivo: 'tu objetivo',
    hobby: 'tu hobby',
    modo_juego: 'tu modo de juego preferido'
}

// ============================================================
// 🧠 APRENDER DE CONVERSACIONES
// ============================================================

function aprenderLocal(usuario, mensaje) {
    if (!usuario.memoriaAutomatica) {
        return []
    }

    if (!seguro(mensaje)) return []

    if (/[¿?]/.test(mensaje)) return []

    if (
        /\b(supongamos|imagina|por ejemplo|si tuviera|estoy bromeando|es mentira|no es cierto)\b/
            .test(normalizar(mensaje))
    ) {
        return []
    }

    const aprendidos = []

    const frases = mensaje
        .split(
            /[;\n]+|,\s+|\s+y\s+(?=(?:yo |mi |me |prefiero |estoy |soy ))/i
        )
        .map(frase => frase.trim())
        .filter(Boolean)
        .slice(0, 8)

    for (const frase of frases) {
        let reconocido = false

        for (const [clave, regex] of PATRONES) {
            const match = frase.match(regex)

            if (!match) continue

            const valor = limpiar(
                match[1],
                180
            ).replace(/[.!?]+$/, '')

            if (
                guardarDato(
                    usuario,
                    clave,
                    valor
                )
            ) {
                aprendidos.push({
                    clave,
                    valor,
                    tipo: 'dato'
                })

                reconocido = true
                break
            }
        }

        if (reconocido) continue

        const disgusto = frase.match(
            /^(?:yo )?(?:ya no me gusta|no me gusta|no me gustan|odio|no soporto)\s+(.+)$/i
        )

        const gusto = frase.match(
            /^(?:yo )?(?:me gusta|me gustan|me encanta|me encantan|prefiero|soy fan de)\s+(.+)$/i
        )

        if (disgusto) {
            if (
                guardarPreferencia(
                    usuario,
                    disgusto[1],
                    'disgusto'
                )
            ) {
                aprendidos.push({
                    valor: disgusto[1],
                    tipo: 'disgusto'
                })
            }

            continue
        }

        if (gusto) {
            if (
                guardarPreferencia(
                    usuario,
                    gusto[1],
                    'gusto'
                )
            ) {
                aprendidos.push({
                    valor: gusto[1],
                    tipo: 'gusto'
                })
            }

            continue
        }

        if (
            /^(quiero aprender|estoy aprendiendo|tengo pensado|mi plan es|estoy trabajando en)\b/i
                .test(frase)
        ) {
            if (
                guardarRecuerdo(
                    usuario,
                    frase,
                    'proyecto'
                )
            ) {
                aprendidos.push({
                    valor: frase,
                    tipo: 'recuerdo'
                })
            }
        }
    }

    return aprendidos
}

// ============================================================
// 💬 RESPUESTAS AL APRENDIZAJE
// ============================================================

function responderAprendizaje(
    usuario,
    aprendidos
) {
    if (!aprendidos.length) return null

    if (aprendidos.length > 1) {
        return elegir([
            '🧠 Bien, voy a tener presente todo eso.',
            'Dale, guardé esos datos para nuestras próximas conversaciones.',
            'Perfecto, ahora conozco un poquito más de vos.'
        ])
    }

    const item = aprendidos[0]

    if (item.clave === 'nombre') {
        return elegir([
            `¡Un gusto, ${item.valor}!`,
            `Dale, ${item.valor}. Voy a recordar tu nombre.`,
            `Perfecto, ${item.valor}. 🫡`
        ])
    }

    if (item.clave === 'apodo') {
        return `Dale, de ahora en adelante te digo ${item.valor}.`
    }

    if (item.clave === 'equipo') {
        return elegir([
            `⚽ Así que sos de ${item.valor}. Lo voy a recordar.`,
            `¡Mirá vos! Hincha de ${item.valor}.`
        ])
    }

    if (item.tipo === 'gusto') {
        return elegir([
            `Así que te gusta ${item.valor}. Lo tendré presente.`,
            `Buena elección. Ahora sé que te gusta ${item.valor}.`,
            `Dale, voy conociendo tus gustos. 🧠`
        ])
    }

    if (item.tipo === 'disgusto') {
        return elegir([
            `Entiendo, no te gusta ${item.valor}.`,
            `Dale, tendré presente que preferís evitar ${item.valor}.`
        ])
    }

    if (item.tipo === 'recuerdo') {
        return elegir([
            'Interesante. Voy a recordar ese proyecto.',
            'Dale, tendré presente ese objetivo.',
            'Está bueno que tengas eso en mente. 🧠'
        ])
    }

    return elegir([
        `Perfecto, voy a recordar ${ETIQUETAS[item.clave] || 'ese dato'}: ${item.valor}.`,
        `🧠 Guardé ese dato: ${item.valor}.`,
        `Dale, ${nombreUsuario(usuario)}. Lo tendré presente.`
    ])
}

// ============================================================
// 📚 RECUPERAR MEMORIA
// ============================================================

function obtenerRecuerdos(usuario) {
    if (!usuario.memoriaAutomatica) {
        return []
    }

    const registros = []

    for (const [clave, valor] of
        Object.entries(usuario.datos)) {

        if (!seguro(clave + ' ' + valor)) {
            continue
        }

        registros.push({
            texto:
                (ETIQUETAS[clave] || clave) +
                ': ' + valor,

            categoria: 'dato'
        })
    }

    for (const item of usuario.recuerdos) {
        if (item.texto && seguro(item.texto)) {
            registros.push({
                texto: item.texto,
                categoria: 'recuerdo'
            })
        }
    }

    for (const item of usuario.preferencias) {
        if (item.valor && seguro(item.valor)) {
            registros.push({
                texto:
                    (
                        item.tipo === 'disgusto'
                            ? 'No te gusta: '
                            : 'Te gusta: '
                    ) + item.valor,

                categoria: 'preferencia'
            })
        }
    }

    return registros
}

function buscarMemoria(usuario, mensaje) {
    return obtenerRecuerdos(usuario)
        .map(item => ({
            ...item,
            puntuacion: similitud(
                mensaje,
                item.texto
            )
        }))
        .filter(
            item => item.puntuacion >= 0.45
        )
        .sort(
            (a, b) =>
                b.puntuacion - a.puntuacion
        )
        .slice(0, 4)
}

// ============================================================
// 📖 HISTORIAL DE CONVERSACIÓN
// ============================================================

function guardarConversacion(
    usuario,
    pregunta,
    respuesta
) {
    if (!usuario.memoriaAutomatica) {
        return
    }

    if (
        !seguro(pregunta) ||
        !seguro(respuesta)
    ) {
        return
    }

    usuario.historial.push({
        pregunta: limpiar(pregunta, 800),
        respuesta: limpiar(respuesta, 1000),
        fecha: fecha()
    })

    usuario.historial =
        usuario.historial.slice(
            -CONFIG.maxHistorial
        )

    usuario.mensajes++
    usuario.ultimaConversacion = fecha()
}

// ============================================================
// 🎓 APRENDIZAJE DE RESPUESTAS PERSONALIZADAS
// ============================================================

function guardarAprendizaje(
    usuario,
    pregunta,
    respuesta
) {
    if (!usuario.memoriaAutomatica) {
        return false
    }

    pregunta = limpiar(pregunta, 300)
    respuesta = limpiar(respuesta, 1000)

    if (
        !pregunta ||
        !respuesta ||
        !seguro(pregunta) ||
        !seguro(respuesta)
    ) {
        return false
    }

    const clave = corregir(pregunta)

    usuario.aprendizajes =
        usuario.aprendizajes.filter(
            item =>
                corregir(item.pregunta) !== clave
        )

    usuario.aprendizajes.push({
        clave,
        pregunta,
        respuesta,
        fecha: fecha()
    })

    usuario.aprendizajes =
        usuario.aprendizajes.slice(
            -CONFIG.maxAprendizajes
        )

    return true
}

function buscarAprendizaje(usuario, mensaje) {
    if (!usuario.memoriaAutomatica) {
        return null
    }

    let mejor = null
    let puntuacion = 0

    for (const item of usuario.aprendizajes) {
        if (
            !item.pregunta ||
            !item.respuesta ||
            !seguro(item.respuesta)
        ) {
            continue
        }

        const valor = similitud(
            mensaje,
            item.pregunta
        )

        if (valor > puntuacion) {
            puntuacion = valor
            mejor = item
        }
    }

    if (mejor && puntuacion >= 0.85) {
        return mejor.respuesta
    }

    return null
}

// ============================================================
// 🧮 CALCULADORA LOCAL SEGURA
// Sin eval ni ejecución de código.
// ============================================================

function calcular(mensaje) {
    const texto = limpiar(mensaje)
        .replace(
            /^(?:cuanto es|cuánto es|calcula|calculame|resolve)\s+/i,
            ''
        )
        .replace(/[¿?]/g, '')
        .replace(/×/g, '*')
        .replace(/÷/g, '/')
        .replace(/,/g, '.')
        .trim()

    const match = texto.match(
        /^(-?\d+(?:\.\d+)?)\s*([+\-*/x])\s*(-?\d+(?:\.\d+)?)$/i
    )

    if (!match) return null

    const a = Number(match[1])
    const b = Number(match[3])
    const operador = match[2]

    let resultado

    switch (operador) {
        case '+':
            resultado = a + b
            break

        case '-':
            resultado = a - b
            break

        case '*':
        case 'x':
        case 'X':
            resultado = a * b
            break

        case '/':
            if (b === 0) {
                return 'No se puede dividir entre cero.'
            }

            resultado = a / b
            break

        default:
            return null
    }

    if (!Number.isFinite(resultado)) {
        return 'El resultado supera el límite de cálculo.'
    }

    return `🧮 Resultado: *${Number(resultado.toPrecision(12))}*`
}

// ============================================================
// 📚 CONOCIMIENTO LOCAL INCORPORADO
// ============================================================

const CONOCIMIENTOS = [
    {
        preguntas: [
            'que es javascript',
            'para que sirve javascript',
            'explicame javascript'
        ],

        respuesta:
            'JavaScript es un lenguaje de programación utilizado para crear aplicaciones interactivas, páginas web y servidores mediante Node.js.'
    },
    {
        preguntas: [
            'que es node js',
            'para que sirve node js'
        ],

        respuesta:
            'Node.js permite ejecutar JavaScript fuera del navegador. Se utiliza para servidores, aplicaciones, automatizaciones y bots como yo.'
    },
    {
        preguntas: [
            'que es npm',
            'para que sirve npm'
        ],

        respuesta:
            'npm es un gestor de paquetes de JavaScript. Permite instalar, actualizar y administrar las dependencias de un proyecto.'
    },
    {
        preguntas: [
            'que es baileys',
            'para que sirve baileys'
        ],

        respuesta:
            'Baileys es una biblioteca de JavaScript que permite interactuar con WhatsApp mediante su protocolo web. Es utilizada para desarrollar bots y automatizaciones.'
    },
    {
        preguntas: [
            'que es github',
            'para que sirve github'
        ],

        respuesta:
            'GitHub es una plataforma para almacenar repositorios Git, gestionar versiones de código y colaborar en proyectos.'
    },
    {
        preguntas: [
            'que es una api',
            'para que sirve una api'
        ],

        respuesta:
            'Una API permite que diferentes aplicaciones intercambien información y utilicen funciones de otros sistemas.'
    },
    {
        preguntas: [
            'que es inteligencia artificial',
            'que es la ia'
        ],

        respuesta:
            'La inteligencia artificial reúne técnicas informáticas que permiten realizar tareas como reconocer patrones, interpretar información o generar contenido.'
    },
    {
        preguntas: [
            'que es minecraft',
            'explicame minecraft'
        ],

        respuesta:
            'Minecraft es un videojuego de construcción y exploración. Permite recolectar recursos, fabricar objetos, construir estructuras y jugar en diferentes modos.'
    },
    {
        preguntas: [
            'que es ram',
            'que es memoria ram'
        ],

        respuesta:
            'La RAM es la memoria temporal que utilizan los programas mientras están funcionando. No es lo mismo que el espacio de almacenamiento.'
    },
    {
        preguntas: [
            'que es enospc',
            'que significa enospc'
        ],

        respuesta:
            'ENOSPC indica que el sistema no dispone de espacio suficiente para completar una operación de escritura.'
    },
    {
        preguntas: [
            'que es err module not found',
            'que significa module not found'
        ],

        respuesta:
            'Ese error indica que Node.js no encuentra un módulo o paquete que el código está intentando importar.'
    },
    {
        preguntas: [
            'que es json',
            'para que sirve json'
        ],

        respuesta:
            'JSON es un formato de texto utilizado para almacenar e intercambiar datos estructurados. Mi memoria se guarda utilizando ese formato.'
    },
    {
        preguntas: [
            'que es python',
            'para que sirve python'
        ],

        respuesta:
            'Python es un lenguaje de programación utilizado en automatización, análisis de datos, inteligencia artificial y desarrollo de aplicaciones.'
    },
    {
        preguntas: [
            'que es linux',
            'para que sirve linux'
        ],

        respuesta:
            'Linux es un núcleo de sistema operativo utilizado en servidores, computadoras y dispositivos. Ubuntu es una distribución basada en Linux.'
    },
    {
        preguntas: [
            'que es ubuntu'
        ],

        respuesta:
            'Ubuntu es una distribución de Linux utilizada tanto en computadoras personales como en servidores.'
    }
]

function buscarConocimiento(mensaje) {
    let mejor = null
    let puntuacion = 0

    for (const item of CONOCIMIENTOS) {
        for (const pregunta of item.preguntas) {
            const valor = similitud(
                mensaje,
                pregunta
            )

            if (valor > puntuacion) {
                puntuacion = valor
                mejor = item
            }
        }
    }

    return mejor && puntuacion >= 0.85
        ? mejor.respuesta
        : null
}

// ============================================================
// 🧠 CONSULTAS SOBRE EL USUARIO
// ============================================================

const CONSULTAS = [
    [
        'nombre',
        /como me llamo|cual es mi nombre|recordas mi nombre/
    ],
    [
        'apodo',
        /cual es mi apodo|como me dicen/
    ],
    [
        'equipo',
        /de que cuadro soy|de que equipo soy|de quien soy hincha|que cuadro me gusta|mi equipo favorito/
    ],
    [
        'color',
        /mi color favorito|que color me gusta/
    ],
    [
        'comida',
        /mi comida favorita|que comida me gusta/
    ],
    [
        'juego',
        /mi juego favorito|que juego me gusta/
    ],
    [
        'artista',
        /mi artista favorito|mi cantante favorito|mi banda favorita/
    ],
    [
        'musica',
        /mi musica favorita|que musica me gusta/
    ],
    [
        'pelicula',
        /mi pelicula favorita/
    ],
    [
        'serie',
        /mi serie favorita/
    ],
    [
        'deporte',
        /mi deporte favorito/
    ],
    [
        'mascota',
        /como se llama mi mascota/
    ],
    [
        'estudio',
        /que estudio|que estoy estudiando/
    ],
    [
        'proyecto',
        /mi proyecto|que estoy desarrollando/
    ],
    [
        'objetivo',
        /mi objetivo|mi meta/
    ],
    [
        'hobby',
        /mi hobby|mi pasatiempo/
    ],
    [
        'modo_juego',
        /que modo prefiero|mi modo favorito|en que modo juego/
    ]
]

function consultarUsuario(usuario, mensaje) {
    if (!usuario.memoriaAutomatica) {
        return null
    }

    const texto = corregir(mensaje)

    for (const [clave, regex] of CONSULTAS) {
        if (!regex.test(texto)) continue

        const valor = usuario.datos[clave]

        if (valor && seguro(valor)) {
            return elegir([
                `🧠 Recuerdo que ${ETIQUETAS[clave]} es ${valor}.`,
                `¡Claro! Me habías contado: ${valor}.`,
                `Según lo que me dijiste, ${valor}.`
            ])
        }

        return `Todavía no tengo guardado ese dato sobre vos.`
    }

    if (
        /^(que me gusta|cuales son mis gustos|que cosas me gustan)$/
            .test(texto)
    ) {
        const gustos =
            usuario.preferencias.filter(
                item =>
                    item.tipo === 'gusto' &&
                    seguro(item.valor)
            )

        return gustos.length
            ? '❤️ *Tus gustos:*\n\n' +
              gustos.map(
                  item => '• ' + item.valor
              ).join('\n')
            : 'Todavía no conozco tus gustos.'
    }

    if (
        /^(que no me gusta|que cosas odio|cuales son mis disgustos)$/
            .test(texto)
    ) {
        const disgustos =
            usuario.preferencias.filter(
                item =>
                    item.tipo === 'disgusto' &&
                    seguro(item.valor)
            )

        return disgustos.length
            ? '🧠 *Cosas que no te gustan:*\n\n' +
              disgustos.map(
                  item => '• ' + item.valor
              ).join('\n')
            : 'Todavía no tengo esa información.'
    }

    const consultaGusto = texto.match(
        /^(?:me gusta|me gustan|recordas si me gusta)\s+(.+)$/
    )

    if (
        consultaGusto &&
        /[¿?]/.test(mensaje)
    ) {
        const tema = consultaGusto[1]

        const preferencia =
            usuario.preferencias.find(
                item =>
                    normalizar(item.valor) ===
                    normalizar(tema)
            )

        if (preferencia) {
            return preferencia.tipo === 'disgusto'
                ? `Me dijiste que no te gusta ${preferencia.valor}.`
                : `Sí, me contaste que te gusta ${preferencia.valor}.`
        }

        return 'No recuerdo que me hayas contado eso.'
    }

    return null
}

// ============================================================
// 🎭 PERSONALIDAD Y CONVERSACIÓN
// ============================================================

const INTENCIONES = [
    {
        frases: [
            'hola',
            'buenas',
            'hey',
            'que onda',
            'buen dia'
        ],

        respuestas: [
            '¡Buenas, {nombre}! 😎',
            'Acá estoy, ¿qué hacemos?',
            '¿Cómo andás, {nombre}?',
            '¡Buenas! Decime nomás.'
        ]
    },
    {
        frases: [
            'como estas',
            'como andas',
            'todo bien',
            'como va'
        ],

        respuestas: [
            'Todo joya por acá. ¿Y vos?',
            'Funcionando y aprendiendo. 😎',
            'Todo tranquilo, ¿cómo andás vos?'
        ]
    },
    {
        frases: [
            'gracias',
            'muchas gracias',
            'te agradezco'
        ],

        respuestas: [
            'De nada ❤️',
            'A las órdenes.',
            'Cuando quieras, {nombre}.'
        ]
    },
    {
        frases: [
            'te quiero',
            'te amo',
            'sos el mejor'
        ],

        respuestas: [
            '❤️ Gracias por el cariño.',
            'Siempre a las órdenes, {nombre}.',
            'Se aprecia, jefe. 🫡'
        ]
    },
    {
        frases: [
            'buenas noches',
            'hasta manana',
            'me voy a dormir'
        ],

        respuestas: [
            'Que descanses y duermas bien. 🌙',
            'Buenas noches, {nombre}.',
            'Descansá, mañana seguimos.'
        ]
    },
    {
        frases: [
            'chau',
            'hasta luego',
            'nos vemos'
        ],

        respuestas: [
            '¡Nos vemos!',
            'Dale, cuidate.',
            'Acá estaré cuando vuelvas.'
        ]
    },
    {
        frases: [
            'estoy aburrido',
            'me aburro',
            'no se que hacer'
        ],

        respuestas: [
            'Podríamos jugar una trivia o charlar un rato.',
            '¿Qué te parece jugar algo?',
            'Contame qué tenés ganas de hacer.'
        ]
    },
    {
        frases: [
            'estoy cansado',
            'tengo sueno',
            'estoy agotado'
        ],

        respuestas: [
            'Capaz te viene bien descansar un rato.',
            'Espero que puedas descansar pronto.',
            '¿Tuviste un día complicado?'
        ]
    },
    {
        frases: [
            'estoy triste',
            'estoy mal',
            'ando bajon'
        ],

        respuestas: [
            '¿Querés contarme qué pasó?',
            'Te leo. Contame si querés.',
            'Espero que las cosas mejoren. ❤️'
        ]
    },
    {
        frases: [
            'estoy feliz',
            'estoy contento',
            'ando feliz'
        ],

        respuestas: [
            '¡Qué bueno! ¿Qué pasó?',
            'Me alegra leer eso. 😄',
            '¡Bien ahí, {nombre}!'
        ]
    },
    {
        frases: [
            'contame un chiste',
            'decime un chiste',
            'haceme reir'
        ],

        respuestas: [
            '¿Por qué el programador confundió Halloween con Navidad? Porque OCT 31 = DEC 25. 😂',
            '¿Qué hace una computadora en el mar? Nada entre datos.',
            'Mi memoria es buena, pero mi sentido del humor todavía está en desarrollo. 😂'
        ]
    }
]

function detectarIntencion(usuario, mensaje) {
    const texto = corregir(mensaje)

    let mejor = null
    let puntuacion = 0

    for (const item of INTENCIONES) {
        for (const frase of item.frases) {
            const valor = similitud(
                texto,
                frase
            )

            if (valor > puntuacion) {
                puntuacion = valor
                mejor = item
            }
        }
    }

    if (mejor && puntuacion >= 0.85) {
        return elegir(mejor.respuestas)
            .replace(
                /\{nombre\}/g,
                nombreUsuario(usuario)
            )
    }

    return null
}

// ============================================================
// 🎮 CONVERSACIONES CONTEXTUALES
// ============================================================

function responderContexto(
    usuario,
    mensaje,
    contexto
) {
    if (
        !usuario.memoriaAutomatica ||
        !contexto ||
        contexto.expira < Date.now()
    ) {
        return null
    }

    const texto = corregir(mensaje)

    if (contexto.espera === 'modo_juego') {
        if (
            /^(supervivencia|survival|creativo|creative|hardcore|aventura)$/
                .test(texto)
        ) {
            guardarDato(
                usuario,
                'modo_juego',
                mensaje
            )

            return {
                respuesta:
                    `🎮 Dale, preferís jugar en ${mensaje}. Voy a recordarlo.`
            }
        }
    }

    if (contexto.espera === 'correccion') {
        const match = mensaje.match(
            /^(?:la respuesta es|se responde|tenes que decir|tenés que decir)\s+(.+)$/i
        )

        if (match && contexto.pregunta) {
            if (
                guardarAprendizaje(
                    usuario,
                    contexto.pregunta,
                    match[1]
                )
            ) {
                return {
                    respuesta:
                        '🧠 Aprendí esa respuesta para la próxima vez.'
                }
            }
        }
    }

    if (
        /^(repeti|repetilo|que dijiste|decilo de nuevo)$/
            .test(texto) &&
        contexto.ultimaRespuesta
    ) {
        return {
            respuesta:
                contexto.ultimaRespuesta
        }
    }

    return null
}

// ============================================================
// 🤖 MOTOR OFFLINE PRINCIPAL
// ============================================================

function generarRespuesta(
    usuario,
    mensaje,
    contexto
) {
    const texto = corregir(mensaje)

    if (!texto) {
        return {
            respuesta: elegir([
                '👀 Decime.',
                '🫡 Presente.',
                '¿Qué necesitás?',
                'Acá estoy, jefe.'
            ])
        }
    }

    // Continuación de conversaciones.

    const continuacion = responderContexto(
        usuario,
        mensaje,
        contexto
    )

    if (continuacion) {
        return continuacion
    }

    // Aprendizaje explícito de preguntas.

    const ensenar = mensaje.match(
        /^(?:aprende|aprendé|te enseño)\s+(.+?)\s*\|\s*(.+)$/i
    )

    if (ensenar) {
        const guardado =
            guardarAprendizaje(
                usuario,
                ensenar[1],
                ensenar[2]
            )

        return {
            respuesta: guardado
                ? '🧠 Aprendí esa pregunta y su respuesta.'
                : 'No pude guardar ese aprendizaje. Revisá que la memoria esté activada.'
        }
    }

    // Aprendizaje automático de declaraciones.

    const aprendidos =
        aprenderLocal(
            usuario,
            mensaje
        )

    if (aprendidos.length) {
        return {
            respuesta:
                responderAprendizaje(
                    usuario,
                    aprendidos
                )
        }
    }

    // Identidad.

    if (
        /^(quien sos|quien eres|como te llamas|cual es tu nombre)$/
            .test(texto)
    ) {
        return {
            respuesta:
                `Soy *${CONFIG.nombre}*, tu asistente local con memoria automática. 🧠`
        }
    }

    if (
        /quien te creo|quien es tu creador|quien te hizo/
            .test(texto)
    ) {
        return {
            respuesta:
                `👑 Mi creador es ${CONFIG.creador}.`
        }
    }

    if (
        /^(que hora es|decime la hora|hora)$/
            .test(texto)
    ) {
        return {
            respuesta:
                `🕒 Son las ${horaUruguay()} en Uruguay.`
        }
    }

    if (
        /^(que dia es|fecha de hoy|que fecha es|fecha)$/
            .test(texto)
    ) {
        return {
            respuesta:
                '📅 ' + fechaUruguay()
        }
    }

    // Calculadora.

    const resultado = calcular(mensaje)

    if (resultado) {
        return {
            respuesta: resultado
        }
    }

    // Memoria del usuario.

    const dato =
        consultarUsuario(
            usuario,
            mensaje
        )

    if (dato) {
        return {
            respuesta: dato
        }
    }

    // Respuestas aprendidas.

    const aprendizaje =
        buscarAprendizaje(
            usuario,
            mensaje
        )

    if (aprendizaje) {
        return {
            respuesta: aprendizaje
        }
    }

    // Conversación especial sobre Minecraft.

    if (
        /^(jugamos minecraft|hablemos de minecraft|quiero jugar minecraft)$/
            .test(texto)
    ) {
        return {
            respuesta:
                '🎮 ¿Preferís supervivencia, creativo o hardcore?',

            espera: 'modo_juego'
        }
    }

    // Conocimiento incorporado.

    const conocimiento =
        buscarConocimiento(mensaje)

    if (conocimiento) {
        return {
            respuesta: conocimiento
        }
    }

    // Personalidad.

    const intencion =
        detectarIntencion(
            usuario,
            mensaje
        )

    if (intencion) {
        return {
            respuesta: intencion
        }
    }

    // Búsqueda aproximada de recuerdos.

    if (
        /recordas|te acordas|te conte|te dije|sabes de mi/
            .test(texto)
    ) {
        const recuerdos =
            buscarMemoria(
                usuario,
                mensaje
            )

        if (recuerdos.length) {
            return {
                respuesta:
                    '🧠 Encontré estos recuerdos relacionados:\n\n' +
                    recuerdos.map(
                        item => '• ' + item.texto
                    ).join('\n')
            }
        }

        return {
            respuesta:
                'No encuentro un recuerdo que coincida con eso.'
        }
    }

    // Si desconoce una pregunta,
    // permite aprender la respuesta correcta.

    if (
        /[¿?]/.test(mensaje) ||
        /^(que|como|cuando|donde|quien|porque|explicame|cuanto)\b/
            .test(texto)
    ) {
        return {
            respuesta: elegir([
                'Todavía no sé responder eso. Si me enseñás la respuesta, podré recordarla.',
                'No tengo suficiente información sobre ese tema. Podés enseñarme.',
                'Esa pregunta todavía no está en mi conocimiento local.'
            ]),

            espera: 'correccion',
            pregunta: mensaje
        }
    }

    return {
        respuesta: elegir([
            'Contame un poco más.',
            '¿A qué te referís exactamente?',
            'Te leo, pero necesito un poco más de contexto.',
            'Todavía no sé interpretar bien ese mensaje.'
        ])
    }
}

// ============================================================
// ⚙️ COMANDOS DE CONTROL
// ============================================================

function comandoLocal(
    usuario,
    mensaje,
    id
) {
    const texto = corregir(mensaje)

    if (
        /^(menu|ayuda|comandos)$/.test(texto)
    ) {
        return {
            respuesta: `
╭━━〔 🧠 *NEURAL ENGINE V6* 〕━━╮
┃
┃ 🤖 WhatsApp-Bot
┃ 👑 ${CONFIG.creador}
┃ 🏷️ OFFLINE SMART
┃
┣━━〔 💬 CONVERSACIÓN 〕━━┫
┃ Hola bot
┃ Cómo andás bot
┃ Bot, contame un chiste
┃ Bot, cuánto es 25 x 4
┃ Bot, qué es JavaScript
┃
┣━━〔 🧠 MEMORIA 〕━━┫
┃ Bot memoria
┃ Bot historial
┃ Bot estadísticas
┃ Bot olvida <dato>
┃ Bot borrar memoria
┃
┣━━〔 🎓 APRENDIZAJE 〕━━┫
┃ Bot aprende pregunta | respuesta
┃
┣━━〔 ⚙️ SISTEMA 〕━━┫
┃ Bot estado
┃ Bot iniciar ia
┃ Bot memoria activar
┃ Bot memoria desactivar
┃
┣━━〔 🔐 SEGURIDAD 〕━━┫
┃ Solo owners
┃ Sin privados
┃ Sin API Key
┃ Sin paquetes adicionales
┃
╰━━〔 OFFLINE SYSTEM 〕━━╯
`.trim()
        }
    }

    if (
        /^(estado|status|iniciar ia)$/
            .test(texto)
    ) {
        const ram = (
            process.memoryUsage().rss /
            1024 /
            1024
        ).toFixed(0)

        return {
            respuesta: `
╭━━〔 ⚙️ *NEURAL STATUS* 〕━━╮
┃
┃ 🟢 Motor local activo
┃ 👑 Owner autorizado
┃ 🧠 Sistema: V6 OFFLINE
┃ 💾 Memoria: ${usuario.memoriaAutomatica ? 'ON' : 'OFF'}
┃ 📦 Node: ${process.version}
┃ 📊 RAM proceso: ${ram} MB
┃ 🔑 API Key: No requiere
┃ 🌐 Internet: No requiere
┃ 📥 Modelos: Ninguno
┃ 📦 Dependencias externas: 0
┃
╰━━━━━━━━━━━━━━━━━━━━╯
`.trim()
        }
    }

    if (texto === 'memoria activar') {
        usuario.memoriaAutomatica = true

        return {
            respuesta:
                '🧠 Memoria automática activada.'
        }
    }

    if (texto === 'memoria desactivar') {
        usuario.memoriaAutomatica = false

        contextos.delete(id)

        return {
            respuesta:
                '🔒 Memoria desactivada. No guardaré ni utilizaré recuerdos.'
        }
    }

    if (
        /^(memoria|recuerdos|que sabes de mi|que recordas de mi)$/
            .test(texto)
    ) {
        const recuerdos =
            obtenerRecuerdos(usuario)

        return {
            respuesta: recuerdos.length
                ? '🧠 *LO QUE SÉ DE VOS*\n\n' +
                  recuerdos.slice(-20)
                    .map(
                        item => '• ' + item.texto
                    )
                    .join('\n')
                : 'No tengo recuerdos disponibles.'
        }
    }

    if (
        /^(estadisticas|stats)$/
            .test(texto)
    ) {
        return {
            respuesta: `
╭━━〔 📊 *NEURAL MEMORY* 〕━━╮
┃
┃ 💬 Conversaciones: ${usuario.mensajes}
┃ 🧠 Datos: ${Object.keys(usuario.datos).length}
┃ ❤️ Preferencias: ${usuario.preferencias.length}
┃ 📚 Recuerdos: ${usuario.recuerdos.length}
┃ 🎓 Aprendizajes: ${usuario.aprendizajes.length}
┃ 📖 Historial: ${usuario.historial.length}
┃
╰━━━━━━━━━━━━━━━━━━━━╯
`.trim()
        }
    }

    if (texto === 'historial') {
        if (!usuario.memoriaAutomatica) {
            return {
                respuesta:
                    '🔒 La memoria está desactivada.'
            }
        }

        const historial =
            usuario.historial
                .filter(item =>
                    seguro(item.pregunta) &&
                    seguro(item.respuesta)
                )
                .slice(-4)
                .map(item =>
                    '👤 ' +
                    limpiar(item.pregunta, 300) +
                    '\n🤖 ' +
                    limpiar(item.respuesta, 400)
                )

        return {
            respuesta: historial.length
                ? '📖 *HISTORIAL*\n\n' +
                  historial.join('\n\n')
                : 'Todavía no hay conversaciones guardadas.'
        }
    }

    if (
        /^(borrar memoria|limpiar memoria|eliminar memoria)$/
            .test(texto)
    ) {
        confirmaciones.set(
            id,
            Date.now() + 60000
        )

        return {
            respuesta:
                '⚠️ Escribí *Bot confirmar borrado* dentro de 60 segundos.'
        }
    }

    if (texto === 'confirmar borrado') {
        const limite =
            confirmaciones.get(id) || 0

        confirmaciones.delete(id)

        if (limite < Date.now()) {
            return {
                respuesta:
                    'No hay una confirmación vigente.'
            }
        }

        usuario.datos = {}
        usuario.recuerdos = []
        usuario.preferencias = []
        usuario.aprendizajes = []
        usuario.historial = []
        usuario.nombre = 'Owner'
        usuario.mensajes = 0

        contextos.delete(id)

        return {
            respuesta:
                '🗑️ Eliminé la memoria de este perfil en el grupo.'
        }
    }

    const olvidar = texto.match(
        /^(?:olvida|olvidate de)\s+(.+)$/
    )

    if (olvidar) {
        const buscar = olvidar[1]

        let cantidad = 0

        for (const clave of
            Object.keys(usuario.datos)) {

            if (
                normalizar(clave)
                    .includes(buscar) ||

                normalizar(usuario.datos[clave])
                    .includes(buscar)
            ) {
                delete usuario.datos[clave]
                cantidad++
            }
        }

        for (const campo of [
            'recuerdos',
            'preferencias',
            'aprendizajes',
            'historial'
        ]) {
            const anterior =
                usuario[campo].length

            usuario[campo] =
                usuario[campo].filter(
                    item =>
                        !normalizar(
                            JSON.stringify(item)
                        ).includes(buscar)
                )

            cantidad += anterior -
                usuario[campo].length
        }

        if (
            buscar === 'nombre' ||
            normalizar(usuario.nombre)
                .includes(buscar)
        ) {
            usuario.nombre = 'Owner'
        }

        contextos.delete(id)

        return {
            respuesta:
                `🗑️ Eliminé ${cantidad} registros relacionados.`
        }
    }

    return null
}

// ============================================================
// 🛡️ CONTROL DE DUPLICADOS
// ============================================================

function duplicado(m) {
    const key = m.key || {}

    if (!key.id) return false

    const id = m.chat + '|' + key.id

    if (procesados.has(id)) {
        return true
    }

    procesados.add(id)

    while (
        procesados.size >
        CONFIG.maxProcesados
    ) {
        procesados.delete(
            procesados.values().next().value
        )
    }

    return false
}

// ============================================================
// 🧹 LIMPIEZA DE RECURSOS
// ============================================================

function limpiarRecursos() {
    const ahora = Date.now()

    for (const [id, contexto] of contextos) {
        if (contexto.expira < ahora) {
            contextos.delete(id)
        }
    }

    for (const [id, limite] of confirmaciones) {
        if (limite < ahora) {
            confirmaciones.delete(id)
        }
    }
}

// ============================================================
// 📤 ENVIAR RESPUESTA
// ============================================================

async function enviarRespuesta(
    conn,
    m,
    id,
    usuario,
    resultado,
    guardarContexto = true
) {
    const respuesta = limpiar(
        resultado.respuesta,
        4000
    )

    if (!respuesta) return

    const enviado = await conn.sendMessage(
        m.chat,
        {
            text: respuesta
        },
        {
            quoted: m
        }
    )

    if (
        guardarContexto &&
        usuario.memoriaAutomatica
    ) {
        const key = enviado
            ? enviado.key || {}
            : {}

        contextos.set(id, {
            mensajeBot: key.id || null,

            ultimaRespuesta: respuesta,

            espera:
                resultado.espera || null,

            pregunta:
                resultado.pregunta || null,

            expira:
                Date.now() +
                CONFIG.contextoTTL
        })
    }

    return enviado
}

// ============================================================
// 🚀 PROCESAMIENTO PRINCIPAL
// ============================================================

async function procesar(
    conn,
    m,
    identidad,
    mensaje
) {
    const id =
        m.chat + '|' + identidad

    if (ocupados.has(id)) return

    if (duplicado(m)) return

    ocupados.add(id)

    try {
        limpiarRecursos()

        const usuario =
            obtenerUsuario(
                id,
                identidad,
                m
            )

        const contexto =
            contextos.get(id)

        // Comandos administrativos.

        const comando = comandoLocal(
            usuario,
            mensaje,
            id
        )

        if (comando) {
            guardarBase()

            await enviarRespuesta(
                conn,
                m,
                id,
                usuario,
                comando,
                false
            )

            return
        }

        // Evitar guardar información sensible.

        if (!seguro(mensaje)) {
            await enviarRespuesta(
                conn,
                m,
                id,
                usuario,
                {
                    respuesta:
                        '🔒 Evitá compartir información sensible en el grupo.'
                },
                false
            )

            return
        }

        // Procesamiento completamente local.

        let resultado =
            generarRespuesta(
                usuario,
                mensaje,
                contexto
            )

        if (
            !resultado ||
            !resultado.respuesta
        ) {
            resultado = {
                respuesta:
                    'No pude interpretar ese mensaje.'
            }
        }

        if (!seguro(resultado.respuesta)) {
            resultado = {
                respuesta:
                    'Prefiero no mostrar información sensible en el grupo.'
            }
        }

        // Guardar aprendizaje e historial.

        guardarConversacion(
            usuario,
            mensaje || 'Bot',
            resultado.respuesta
        )

        guardarBase()

        // Una única respuesta por mensaje.

        await enviarRespuesta(
            conn,
            m,
            id,
            usuario,
            resultado
        )

        console.log(
            '[NEURAL V6] Owner atendido.'
        )

    } catch (error) {
        const codigo = error.output
            ? error.output.statusCode
            : 0

        if (codigo === 428) return

        console.error(
            '[NEURAL V6] ERROR:',
            limpiar(error.message, 300)
        )

    } finally {
        ocupados.delete(id)
    }
}

// ============================================================
// 👑 DETECTOR UNIVERSAL — SOLO OWNERS
// ============================================================

const handler = async () => {}

handler.before = async function (
    m,
    opciones = {}
) {
    const {
        conn,
        isOwner,
        isROwner
    } = opciones

    // Exclusivamente grupos.

    if (!conn || !m.isGroup) {
        return false
    }

    if (
        !String(m.chat || '')
            .endsWith('@g.us')
    ) {
        return false
    }

    // Solo owners y root owners.

    if (
        isOwner !== true &&
        isROwner !== true
    ) {
        return false
    }

    // Evitar bucles.

    const key = m.key || {}

    if (m.fromMe || key.fromMe) {
        return false
    }

    const texto =
        String(m.text || '').trim()

    if (
        !texto ||
        texto.length > CONFIG.maxTexto
    ) {
        return false
    }

    // No interferir con otros comandos.

    if (/^[.!/#]/.test(texto)) {
        return false
    }

    const llamado =
        BOT_REGEX.test(texto)

    if (!llamado && !m.quoted) {
        return false
    }

    const identidad =
        await obtenerIdentidad(
            conn,
            m
        )

    if (!identidad) return false

    const id =
        m.chat + '|' + identidad

    const contexto =
        contextos.get(id)

    const citado =
        m.quoted || {}

    const citadoKey =
        citado.key || {}

    const citadoId =
        citado.id ||
        citadoKey.id ||
        null

    const continuacion =
        contexto &&
        contexto.expira > Date.now() &&
        contexto.mensajeBot &&
        citadoId === contexto.mensajeBot

    if (!llamado && !continuacion) {
        return false
    }

    // Detectar BOT en cualquier posición.
    // Solo eliminar la primera aparición.

    const mensaje = llamado
        ? texto
            .replace(BOT_REGEX, ' ')
            .replace(/\s+/g, ' ')
            .replace(/^[\s,.:;!]+/, '')
            .replace(/[\s,.:;]+$/, '')
            .replace(/^che[\s,]+/i, '')
            .trim()
        : texto

    await procesar(
        conn,
        m,
        identidad,
        mensaje
    )

    return false
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.group = true
handler.owner = true
handler.admin = false
handler.botAdmin = false
handler.register = false
handler.limit = false

console.log(
    '[NEURAL V6] OFFLINE SMART cargado correctamente.'
)

export default handler
