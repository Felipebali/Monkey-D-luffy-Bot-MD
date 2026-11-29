/**
 * 📂 plugins/bot-reaccion.js
 * 🤖 WHATSAPP-BOT — AUTO MEMORY ULTRA
 *
 * 🧠 Memoria automática persistente
 * 📚 Reconocimiento de información
 * 🔄 Actualización automática de datos
 * 💬 Conversaciones contextuales
 * 👑 Exclusivo para owners
 * 👥 Solo grupos
 * 🔇 Sin spam
 * 🌐 Sin APIs externas
 * 🔑 Sin API Key
 * 📦 Sin paquetes adicionales
 */

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    database: './database/bot-memoria.json',

    maxHistorial: 100,
    maxRecuerdos: 200,
    maxAprendizajes: 200,
    maxUsuarios: 500,
    maxTexto: 1500,
    maxMensajesProcesados: 3000,

    contextoTTL: 3 * 60 * 1000,

    zonaHoraria: 'America/Montevideo'
}

const procesando = new Set()
const procesados = new Set()
const contextos = new Map()
const confirmaciones = new Map()

// ============================================================
// 💾 BASE DE DATOS AUTOMÁTICA
// ============================================================

fs.mkdirSync(
    path.dirname(CONFIG.database),
    { recursive: true }
)

function cargarBase() {
    if (!fs.existsSync(CONFIG.database)) {
        return {
            version: 2,
            usuarios: {}
        }
    }

    const data = JSON.parse(
        fs.readFileSync(CONFIG.database, 'utf8')
    )

    if (
        !data.usuarios ||
        typeof data.usuarios !== 'object' ||
        Array.isArray(data.usuarios)
    ) {
        throw new Error('Base de memoria inválida')
    }

    data.version = 2

    return data
}

const database = cargarBase()

function guardarBase() {
    const temporal = `${CONFIG.database}.tmp`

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
// 🛠️ UTILIDADES
// ============================================================

function normalizar(texto = '') {
    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[¿?¡!.,;:]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
}

function limpiar(texto, max = 1500) {
    return String(texto || '')
        .trim()
        .slice(0, max)
}

function elegir(lista) {
    return lista[
        Math.floor(Math.random() * lista.length)
    ]
}

function fecha() {
    return new Date().toISOString()
}

function horaLocal() {
    return new Intl.DateTimeFormat('es-UY', {
        timeZone: CONFIG.zonaHoraria,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }).format(new Date())
}

function fechaLocal() {
    return new Intl.DateTimeFormat('es-UY', {
        timeZone: CONFIG.zonaHoraria,
        dateStyle: 'full'
    }).format(new Date())
}

function contieneSecretos(texto) {
    const normal = normalizar(texto)

    return (
        /\b(contrasena|password|token|api\s*key|apikey|clave privada|codigo de verificacion|pin bancario|tarjeta de credito|cedula|documento de identidad)\b/i
            .test(normal) ||

        /\bAIza[0-9A-Za-z_-]{20,}\b/.test(texto) ||

        /\bgsk_[0-9A-Za-z_-]{15,}\b/.test(texto) ||

        /\bsk-[0-9A-Za-z_-]{15,}\b/.test(texto) ||

        /\b\d{13,19}\b/.test(texto)
    )
}

function contieneDatosSensibles(texto) {
    return /\b(diagnostico|enfermedad|medicacion|religion|orientacion sexual|direccion exacta|domicilio|ideologia politica|abuso|trauma)\b/i
        .test(normalizar(texto))
}

// ============================================================
// 👤 IDENTIFICACIÓN DEL OWNER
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

    const telefono = candidatos.find(id =>
        id.endsWith('@s.whatsapp.net')
    )

    if (telefono) return telefono

    const jid = candidatos[0]

    if (!jid) return null

    if (jid.endsWith('@lid')) {
        try {
            const repository = conn.signalRepository

            const mapping = repository
                ? repository.lidMapping
                : null

            if (
                mapping &&
                typeof mapping.getPNForLID === 'function'
            ) {
                const numero =
                    await mapping.getPNForLID(jid)

                if (numero) {
                    return String(numero)
                        .replace(/:\d+@/, '@')
                }
            }
        } catch {}
    }

    return jid
}

// ============================================================
// 🧠 PERFIL INDIVIDUAL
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
            ultimaConversacion: null,
            mensajes: 0,

            recuerdos: [],
            aprendizajes: [],
            historial: [],
            datos: {},
            preferencias: [],
            memoriaAutomatica: true
        }
    }

    const usuario = database.usuarios[id]

    // Compatibilidad con la base anterior.

    if (!usuario.datos) {
        usuario.datos = {}
    }

    for (const campo of [
        'recuerdos',
        'aprendizajes',
        'historial',
        'preferencias'
    ]) {
        if (!Array.isArray(usuario[campo])) {
            usuario[campo] = []
        }
    }

    if (
        typeof usuario.memoriaAutomatica !== 'boolean'
    ) {
        usuario.memoriaAutomatica = true
    }

    usuario.mensajes =
        Number(usuario.mensajes) || 0

    return usuario
}

// ============================================================
// 💾 GUARDAR INFORMACIÓN AUTOMÁTICAMENTE
// ============================================================

function guardarDato(usuario, clave, valor) {
    if (!usuario.memoriaAutomatica) {
        return false
    }

    valor = limpiar(valor, 120)
        .replace(/[.!?]+$/, '')
        .trim()

    if (
        !valor ||
        contieneSecretos(valor) ||
        contieneDatosSensibles(valor)
    ) {
        return false
    }

    const anterior = usuario.datos[clave]

    if (
        normalizar(anterior) === normalizar(valor)
    ) {
        return false
    }

    usuario.datos[clave] = valor

    if (clave === 'nombre') {
        usuario.nombre = valor
    }

    return true
}

function guardarRecuerdo(usuario, texto, categoria) {
    if (!usuario.memoriaAutomatica) {
        return false
    }

    texto = limpiar(texto, 300)

    if (
        !texto ||
        contieneSecretos(texto) ||
        contieneDatosSensibles(texto)
    ) {
        return false
    }

    const existe = usuario.recuerdos.some(item =>
        normalizar(item.texto) === normalizar(texto)
    )

    if (existe) return false

    usuario.recuerdos.push({
        texto,
        categoria,
        fecha: fecha()
    })

    usuario.recuerdos = usuario.recuerdos.slice(
        -CONFIG.maxRecuerdos
    )

    return true
}

// ============================================================
// 📚 RECONOCIMIENTO AUTOMÁTICO
// ============================================================

const PATRONES = [
    {
        clave: 'nombre',
        regex: /(?:^|[.!;,]\s*)(?:me llamo|mi nombre es)\s+([^.!?;\n]+)/i
    },
    {
        clave: 'apodo',
        regex: /(?:^|[.!;,]\s*)(?:mi apodo es|me dicen|llamame|llámame)\s+([^.!?;\n]+)/i
    },
    {
        clave: 'equipo',
        regex: /(?:^|[.!;,]\s*)(?:soy hincha de|mi equipo favorito es|soy del cuadro)\s+([^.!?;\n]+)/i
    },
    {
        clave: 'color',
        regex: /(?:^|[.!;,]\s*)mi color favorito (?:ahora )?es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'comida',
        regex: /(?:^|[.!;,]\s*)mi comida favorita (?:ahora )?es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'musica',
        regex: /(?:^|[.!;,]\s*)mi m[uú]sica favorita es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'artista',
        regex: /(?:^|[.!;,]\s*)mi (?:artista|cantante|banda) favorit[oa] es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'juego',
        regex: /(?:^|[.!;,]\s*)mi juego favorito (?:ahora )?es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'pelicula',
        regex: /(?:^|[.!;,]\s*)mi pel[ií]cula favorita es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'serie',
        regex: /(?:^|[.!;,]\s*)mi serie favorita es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'deporte',
        regex: /(?:^|[.!;,]\s*)mi deporte favorito es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'animal',
        regex: /(?:^|[.!;,]\s*)mi animal favorito es\s+([^.!?;\n]+)/i
    },
    {
        clave: 'hobby',
        regex: /(?:^|[.!;,]\s*)(?:mi hobby es|mi pasatiempo favorito es)\s+([^.!?;\n]+)/i
    },
    {
        clave: 'estudio',
        regex: /(?:^|[.!;,]\s*)(?:estoy estudiando|actualmente estudio|estudio)\s+([^.!?;\n]+)/i
    },
    {
        clave: 'proyecto',
        regex: /(?:^|[.!;,]\s*)(?:mi proyecto es|estoy desarrollando|estoy creando)\s+([^.!?;\n]+)/i
    }
]

const ETIQUETAS = {
    nombre: 'Nombre',
    apodo: 'Apodo',
    equipo: 'Equipo favorito',
    color: 'Color favorito',
    comida: 'Comida favorita',
    musica: 'Música favorita',
    artista: 'Artista favorito',
    juego: 'Juego favorito',
    modoJuego: 'Modo de juego preferido',
    pelicula: 'Película favorita',
    serie: 'Serie favorita',
    deporte: 'Deporte favorito',
    animal: 'Animal favorito',
    hobby: 'Pasatiempo',
    estudio: 'Estudios',
    proyecto: 'Proyecto'
}

// ============================================================
// 🔎 EXTRAER DATOS DE UNA CONVERSACIÓN
// ============================================================

function aprenderAutomaticamente(usuario, mensaje) {
    const aprendidos = []

    if (!usuario.memoriaAutomatica) {
        return aprendidos
    }

    if (
        contieneSecretos(mensaje) ||
        contieneDatosSensibles(mensaje)
    ) {
        return aprendidos
    }

    // Evitar guardar preguntas, hipótesis o ejemplos.

    if (
        /[¿?]/.test(mensaje) ||
        /\b(supongamos|imagina|imaginate|por ejemplo|si yo fuera|si tuviera|es mentira|estoy bromeando)\b/i
            .test(normalizar(mensaje))
    ) {
        return aprendidos
    }

    for (const patron of PATRONES) {
        const match = mensaje.match(patron.regex)

        if (!match) continue

        const valor = limpiar(match[1], 120)
            .replace(/\s+y\s+mi\s+.*$/i, '')
            .trim()

        if (!valor) continue

        if (
            guardarDato(
                usuario,
                patron.clave,
                valor
            )
        ) {
            aprendidos.push({
                clave: patron.clave,
                valor
            })
        }
    }

    // Detectar gustos y preferencias.

    const gusto = mensaje.match(
        /^(?:me gusta|me encanta|prefiero|disfruto)\s+(.+)$/i
    )

    if (gusto) {
        const valor = limpiar(gusto[1], 150)

        const clave = normalizar(valor)

        const existe = usuario.preferencias.some(
            item => normalizar(item.valor) === clave
        )

        if (!existe) {
            usuario.preferencias.push({
                valor,
                tipo: 'gusto',
                fecha: fecha()
            })

            aprendidos.push({
                clave: 'gusto',
                valor
            })
        }
    }

    // Detectar cuando deja de gustarle algo.

    const disgusto = mensaje.match(
        /^(?:ya no me gusta|no me gusta|dej[oé] de disfrutar)\s+(.+)$/i
    )

    if (disgusto) {
        const valor = limpiar(disgusto[1], 150)

        usuario.preferencias =
            usuario.preferencias.filter(item =>
                normalizar(item.valor) !==
                normalizar(valor)
            )

        usuario.preferencias.push({
            valor,
            tipo: 'disgusto',
            fecha: fecha()
        })

        aprendidos.push({
            clave: 'disgusto',
            valor
        })
    }

    usuario.preferencias =
        usuario.preferencias.slice(-100)

    return aprendidos
}

// ============================================================
// 🔄 CONTEXTO TEMPORAL
// ============================================================

function guardarContexto(id, datos) {
    const ahora = Date.now()

    for (const [clave, contexto] of contextos) {
        if (contexto.expira < ahora) {
            contextos.delete(clave)
        }
    }

    contextos.set(id, {
        ...datos,
        expira: ahora + CONFIG.contextoTTL
    })
}

function obtenerContexto(id) {
    const contexto = contextos.get(id)

    if (!contexto) return null

    if (contexto.expira < Date.now()) {
        contextos.delete(id)
        return null
    }

    return contexto
}

// ============================================================
// 📖 HISTORIAL AUTOMÁTICO
// ============================================================

function guardarConversacion(
    usuario,
    pregunta,
    respuesta
) {
    if (!usuario.memoriaAutomatica) return

    if (
        contieneSecretos(pregunta) ||
        contieneSecretos(respuesta) ||
        contieneDatosSensibles(pregunta)
    ) {
        return
    }

    usuario.historial.push({
        pregunta: limpiar(pregunta, 1000),
        respuesta: limpiar(respuesta, 1000),
        fecha: fecha()
    })

    usuario.historial = usuario.historial.slice(
        -CONFIG.maxHistorial
    )

    usuario.mensajes++

    usuario.ultimaConversacion = fecha()
}

// ============================================================
// 🔎 BÚSQUEDA DE INFORMACIÓN
// ============================================================

const PALABRAS_COMUNES = new Set([
    'bot', 'que', 'como', 'cual',
    'cuando', 'donde', 'quien',
    'para', 'con', 'por', 'del',
    'los', 'las', 'una', 'uno',
    'mis', 'tus', 'sobre',
    'decime', 'sabes', 'recuerdas',
    'acordas', 'tengo', 'tiene',
    'esto', 'eso', 'algo', 'antes',
    'dije', 'favorito', 'favorita'
])

function tokens(texto) {
    return [...new Set(
        normalizar(texto)
            .split(' ')
            .filter(p =>
                p.length >= 3 &&
                !PALABRAS_COMUNES.has(p)
            )
    )]
}

function similitud(a, b) {
    const x = tokens(a)
    const y = tokens(b)

    if (!x.length || !y.length) {
        return 0
    }

    const coincidencias = x.filter(
        palabra => y.includes(palabra)
    ).length

    return (
        2 * coincidencias /
        (x.length + y.length)
    )
}

function buscarRecuerdo(usuario, pregunta) {
    const resultados = usuario.recuerdos
        .map(item => ({
            texto: item.texto,
            puntuacion: similitud(
                pregunta,
                item.texto
            )
        }))
        .filter(item => item.puntuacion >= 0.5)
        .sort((a, b) =>
            b.puntuacion - a.puntuacion
        )

    return resultados[0] || null
}

// ============================================================
// 📋 MENÚ
// ============================================================

function menu() {
    return `
╭━━〔 🧠 *AUTO MEMORY ULTRA* 〕━━╮
┃
┃ 👑 Exclusivo para owners
┃ 🤖 Aprendizaje automático
┃ 💾 Memoria persistente
┃
┣━━〔 💬 CONVERSACIÓN 〕━━┫
┃
┃ Bot hola
┃ Bot cómo estás
┃ Bot qué hora es
┃ Bot qué día es
┃ Bot qué hablamos antes
┃
┣━━〔 🧠 MEMORIA 〕━━┫
┃
┃ Bot memoria
┃ Bot historial
┃ Bot estadísticas
┃ Bot qué sabes de mí
┃ Bot qué me gusta
┃ Bot olvida <dato>
┃ Bot borrar memoria
┃
┣━━〔 ⚙️ CONTROL 〕━━┫
┃
┃ Bot memoria activar
┃ Bot memoria desactivar
┃ Bot confirmar borrado
┃
┃ 📚 No necesitás enseñarme
┃ 💾 Guardado automático
┃ 🌐 Sin APIs externas
┃ 🔑 Sin API Key
┃ 👥 Solo grupos
┃
╰━━〔 WHATSAPP-BOT 〕━━╯

⚠️ Las respuestas y recuerdos que consultes se muestran en el grupo.
`.trim()
}

// ============================================================
// 🧠 CONSULTAR DATOS GUARDADOS
// ============================================================

const CONSULTAS = [
    {
        clave: 'nombre',
        regex: /como me llamo|cual es mi nombre|sabes mi nombre/,
        respuesta: v => `🤖 Te llamás ${v}.`
    },
    {
        clave: 'apodo',
        regex: /cual es mi apodo|como me dicen/,
        respuesta: v => `😎 Tu apodo es ${v}.`
    },
    {
        clave: 'equipo',
        regex: /de que cuadro soy|de que equipo soy|de quien soy hincha|mi equipo favorito/,
        respuesta: v => `⚽ Sos hincha de ${v}.`
    },
    {
        clave: 'color',
        regex: /mi color favorito/,
        respuesta: v => `🎨 Tu color favorito es ${v}.`
    },
    {
        clave: 'comida',
        regex: /mi comida favorita/,
        respuesta: v => `🍔 Tu comida favorita es ${v}.`
    },
    {
        clave: 'musica',
        regex: /mi musica favorita/,
        respuesta: v => `🎵 Tu música favorita es ${v}.`
    },
    {
        clave: 'artista',
        regex: /mi artista favorito|mi cantante favorito|mi banda favorita/,
        respuesta: v => `🎤 Tu artista favorito es ${v}.`
    },
    {
        clave: 'juego',
        regex: /mi juego favorito/,
        respuesta: v => `🎮 Tu juego favorito es ${v}.`
    },
    {
        clave: 'pelicula',
        regex: /mi pelicula favorita/,
        respuesta: v => `🎬 Tu película favorita es ${v}.`
    },
    {
        clave: 'serie',
        regex: /mi serie favorita/,
        respuesta: v => `📺 Tu serie favorita es ${v}.`
    },
    {
        clave: 'deporte',
        regex: /mi deporte favorito/,
        respuesta: v => `🏆 Tu deporte favorito es ${v}.`
    },
    {
        clave: 'animal',
        regex: /mi animal favorito/,
        respuesta: v => `🐾 Tu animal favorito es ${v}.`
    },
    {
        clave: 'hobby',
        regex: /mi hobby|mi pasatiempo/,
        respuesta: v => `🤖 Tu pasatiempo es ${v}.`
    },
    {
        clave: 'estudio',
        regex: /que estudio|que estoy estudiando/,
        respuesta: v => `📚 Estás estudiando ${v}.`
    },
    {
        clave: 'proyecto',
        regex: /mi proyecto|que estoy desarrollando/,
        respuesta: v => `💻 Tu proyecto es ${v}.`
    }
]

// ============================================================
// 🗑️ OLVIDAR INFORMACIÓN
// ============================================================

function olvidar(usuario, dato) {
    const clave = normalizar(dato)

    if (!clave) return 0

    let eliminados = 0

    const coincide = texto =>
        normalizar(texto).includes(clave)

    for (const campo of Object.keys(usuario.datos)) {
        if (
            coincide(campo) ||
            coincide(ETIQUETAS[campo]) ||
            coincide(usuario.datos[campo])
        ) {
            delete usuario.datos[campo]

            if (campo === 'nombre') {
                usuario.nombre = 'Owner'
            }

            eliminados++
        }
    }

    if (coincide(usuario.nombre)) {
        usuario.nombre = 'Owner'
    }

    for (const campo of [
        'recuerdos',
        'historial',
        'aprendizajes',
        'preferencias'
    ]) {
        const anterior = usuario[campo].length

        usuario[campo] = usuario[campo].filter(
            item => !coincide(
                [
                    item.texto,
                    item.valor,
                    item.pregunta,
                    item.respuesta,
                    item.categoria
                ].filter(Boolean).join(' ')
            )
        )

        eliminados +=
            anterior - usuario[campo].length
    }

    return eliminados
}

// ============================================================
// 💬 GENERAR RESPUESTA
// ============================================================

function responder(usuario, mensaje, id) {
    const original = limpiar(mensaje)

    const texto = normalizar(original)

    const nombre =
        usuario.datos.apodo ||
        usuario.datos.nombre ||
        usuario.nombre ||
        'Owner'

    // ========================================================
    // 🔒 SEGURIDAD
    // ========================================================

    if (contieneSecretos(original)) {
        return {
            respuesta:
                '🔒 Evitá compartir contraseñas, claves o datos de acceso.',
            guardar: false
        }
    }

    if (contieneDatosSensibles(original)) {
        return {
            respuesta:
                '🔒 Prefiero no guardar información personal sensible.',
            guardar: false
        }
    }

    // ========================================================
    // 📋 MENÚ
    // ========================================================

    if (/^(menu|ayuda|comandos)$/.test(texto)) {
        return {
            respuesta: menu(),
            guardar: false
        }
    }

    // ========================================================
    // ⚙️ CONTROL DE MEMORIA
    // ========================================================

    if (texto === 'memoria activar') {
        usuario.memoriaAutomatica = true

        return {
            respuesta:
                '🧠 Memoria automática activada.',
            guardar: false
        }
    }

    if (texto === 'memoria desactivar') {
        usuario.memoriaAutomatica = false

        contextos.delete(id)

        return {
            respuesta:
                '🔒 Memoria automática desactivada. Los datos anteriores se conservan.',
            guardar: false
        }
    }

    // ========================================================
    // 🗑️ BORRADO COMPLETO
    // ========================================================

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
                '⚠️ Escribí *Bot confirmar borrado* dentro de 60 segundos.',
            guardar: false
        }
    }

    if (texto === 'confirmar borrado') {
        const limite = confirmaciones.get(id)

        if (!limite || limite < Date.now()) {
            return {
                respuesta:
                    '⚠️ No hay una solicitud vigente.',
                guardar: false
            }
        }

        confirmaciones.delete(id)
        contextos.delete(id)

        return {
            respuesta:
                '🗑️ Eliminé tu memoria de este grupo.',
            borrar: true,
            guardar: false
        }
    }

    const olvida = original.match(
        /^(?:olvida|olvidá|olvidate de)\s+(.+)$/i
    )

    if (olvida) {
        const cantidad = olvidar(
            usuario,
            olvida[1]
        )

        contextos.delete(id)

        return {
            respuesta:
                `🗑️ Eliminé ${cantidad} registros relacionados.`,
            guardar: false
        }
    }

    // ========================================================
    // 📊 ESTADÍSTICAS
    // ========================================================

    if (
        /^(estadisticas|stats|informacion)$/
            .test(texto)
    ) {
        return {
            respuesta: `
╭━━〔 📊 *AUTO MEMORY* 〕━━╮
┃
┃ 👤 ${nombre}
┃ 💬 Conversaciones: ${usuario.mensajes}
┃ 🧠 Datos: ${Object.keys(usuario.datos).length}
┃ ❤️ Preferencias: ${usuario.preferencias.length}
┃ 📚 Recuerdos: ${usuario.recuerdos.length}
┃ 📖 Historial: ${usuario.historial.length}
┃ 💾 Automática: ${usuario.memoriaAutomatica ? 'Activada' : 'Desactivada'}
┃
╰━━━━━━━━━━━━━━━━━━╯
`.trim(),
            guardar: false
        }
    }

    // ========================================================
    // 🧠 MOSTRAR MEMORIA
    // ========================================================

    if (
        /^(memoria|recuerdos|que sabes de mi|que recuerdas de mi|que te acordas de mi)$/
            .test(texto)
    ) {
        const datos = Object.entries(usuario.datos)
            .map(([clave, valor]) =>
                `• ${ETIQUETAS[clave] || clave}: ${valor}`
            )

        const gustos = usuario.preferencias
            .slice(-10)
            .map(item =>
                `${item.tipo === 'gusto' ? '❤️' : '👎'} ${item.valor}`
            )

        const recuerdos = usuario.recuerdos
            .slice(-5)
            .map(item => `• ${item.texto}`)

        const lista = [
            ...datos,
            ...gustos,
            ...recuerdos
        ]

        return {
            respuesta: lista.length
                ? `🧠 *LO QUE SÉ DE VOS*\n\n${lista.join('\n')}`
                : '🤖 Todavía no tengo información suficiente sobre vos.',
            guardar: false
        }
    }

    // ========================================================
    // 📖 HISTORIAL
    // ========================================================

    if (texto === 'historial') {
        const lista = usuario.historial
            .slice(-5)
            .map(item =>
                `👤 ${item.pregunta}\n🤖 ${item.respuesta}`
            )

        return {
            respuesta: lista.length
                ? `📖 *ÚLTIMAS CONVERSACIONES*\n\n${lista.join('\n\n')}`
                : '📖 Todavía no tenemos historial.',
            guardar: false
        }
    }

    if (
        /que hablamos|ultima conversacion|que te dije antes/
            .test(texto)
    ) {
        const ultimo = usuario.historial[
            usuario.historial.length - 1
        ]

        return {
            respuesta: ultimo
                ? `🧠 Lo último que me dijiste fue: "${ultimo.pregunta}".`
                : '🤖 Todavía no tenemos conversaciones anteriores.',
            guardar: false
        }
    }

    // ========================================================
    // 📚 COMPATIBILIDAD CON APRENDIZAJES ANTERIORES
    // ========================================================

    const aprendizaje = usuario.aprendizajes.find(
        item =>
            normalizar(item.pregunta) === texto
    )

    if (
        aprendizaje &&
        aprendizaje.respuesta &&
        !contieneSecretos(aprendizaje.respuesta)
    ) {
        return {
            respuesta: aprendizaje.respuesta
        }
    }

    // ========================================================
    // 🧠 RESPUESTAS CONTEXTUALES
    // ========================================================

    const contexto = obtenerContexto(id)

    if (
        contexto &&
        contexto.tipo === 'modoJuego' &&
        /^(supervivencia|creativo|aventura|hardcore)$/i
            .test(texto)
    ) {
        guardarDato(
            usuario,
            'modoJuego',
            original
        )

        contextos.delete(id)

        return {
            respuesta:
                `🎮 ¡${original}! Tiene su encanto.`
        }
    }

    // ========================================================
    // 📚 APRENDER SIN COMANDOS
    // ========================================================

    const aprendidos = aprenderAutomaticamente(
        usuario,
        original
    )

    if (aprendidos.length) {
        const dato = aprendidos[0]

        if (aprendidos.length > 1) {
            return {
                respuesta:
                    `🤖 Interesante, ${nombre}. Voy conociendo mejor tus gustos.`
            }
        }

        switch (dato.clave) {
            case 'nombre':
                return {
                    respuesta:
                        `👋 ¡Un gusto, ${dato.valor}!`
                }

            case 'apodo':
                return {
                    respuesta:
                        `😎 Perfecto, ${dato.valor}.`
                }

            case 'equipo':
                return {
                    respuesta:
                        `⚽ ¡${dato.valor}! ¿Viste algún partido últimamente?`
                }

            case 'color':
                return {
                    respuesta:
                        `🎨 ${dato.valor}, buena elección.`
                }

            case 'comida':
                return {
                    respuesta:
                        `🍔 ¡${dato.valor}! Suena bien.`
                }

            case 'juego':
                if (
                    normalizar(dato.valor)
                        .includes('minecraft')
                ) {
                    guardarContexto(id, {
                        tipo: 'modoJuego'
                    })

                    return {
                        respuesta:
                            '🎮 ¡Minecraft! ¿Preferís supervivencia o creativo?'
                    }
                }

                return {
                    respuesta:
                        `🎮 ¡${dato.valor}! ¿Jugás seguido?`
                }

            case 'artista':
                return {
                    respuesta:
                        `🎵 ¡${dato.valor}! ¿Tenés alguna canción favorita?`
                }

            case 'proyecto':
                return {
                    respuesta:
                        `💻 Suena interesante ese proyecto: ${dato.valor}.`
                }

            case 'gusto':
                return {
                    respuesta: elegir([
                        `🤖 Interesante, ${nombre}.`,
                        `😎 ¡Qué bueno que te guste ${dato.valor}!`,
                        '👀 Cada vez voy conociendo mejor tus gustos.'
                    ])
                }

            case 'disgusto':
                return {
                    respuesta:
                        `🤖 Entiendo, tus gustos pueden cambiar.`
                }

            default:
                return {
                    respuesta:
                        `🤖 Interesante, ${nombre}. ${dato.valor}.`
                }
        }
    }

    // ========================================================
    // 🔎 CONSULTAR INFORMACIÓN PERSONAL
    // ========================================================

    for (const consulta of CONSULTAS) {
        if (!consulta.regex.test(texto)) {
            continue
        }

        const valor =
            usuario.datos[consulta.clave]

        if (!valor) {
            return {
                respuesta:
                    '🤖 Todavía no me contaste ese dato.',
                guardar: false
            }
        }

        let respuesta =
            consulta.respuesta(valor)

        if (
            consulta.clave === 'juego' &&
            usuario.datos.modoJuego &&
            normalizar(valor).includes('minecraft')
        ) {
            respuesta +=
                ` Y preferís jugar en ${usuario.datos.modoJuego}.`
        }

        return {
            respuesta,
            guardar: false
        }
    }

    if (
        /^(que me gusta|cuales son mis gustos|que cosas me gustan)$/
            .test(texto)
    ) {
        const gustos = usuario.preferencias
            .filter(item => item.tipo === 'gusto')
            .map(item => `❤️ ${item.valor}`)

        return {
            respuesta: gustos.length
                ? `🧠 Estos son tus gustos:\n\n${gustos.join('\n')}`
                : '🤖 Todavía no conozco muchos de tus gustos.',
            guardar: false
        }
    }

    // ========================================================
    // 🕒 FECHA Y HORA
    // ========================================================

    if (
        /que hora es|decime la hora|dime la hora/
            .test(texto)
    ) {
        return {
            respuesta:
                `🕒 Son las ${horaLocal()} en Uruguay.`
        }
    }

    if (
        /que dia es|que fecha es|fecha de hoy/
            .test(texto)
    ) {
        return {
            respuesta:
                `📅 Hoy es ${fechaLocal()}.`
        }
    }

    // ========================================================
    // 👋 SALUDOS
    // ========================================================

    if (
        /^(hola+|buenas|hey|ola|holis)$/
            .test(texto)
    ) {
        return {
            respuesta: elegir([
                `🤖 ¡Hola, ${nombre}!`,
                `👀 ¿Cómo andás, ${nombre}?`,
                `😎 ¿Todo bien, ${nombre}?`,
                '🫡 Presente, jefe.',
                '🐾 Acá estoy. ¿Qué hacemos hoy?'
            ])
        }
    }

    if (/^(buenos dias|buen dia)$/.test(texto)) {
        return {
            respuesta:
                `☀️ ¡Buen día, ${nombre}!`
        }
    }

    if (texto === 'buenas tardes') {
        return {
            respuesta:
                `🌤️ ¡Buenas tardes, ${nombre}!`
        }
    }

    if (texto === 'buenas noches') {
        return {
            respuesta:
                `🌙 ¡Buenas noches, ${nombre}!`
        }
    }

    // ========================================================
    // 💬 CONVERSACIÓN NATURAL
    // ========================================================

    if (
        /^(como estas|como andas|todo bien|que haces)$/
            .test(texto)
    ) {
        return {
            respuesta: elegir([
                `🤖 Todo bien, ${nombre}. ¿Y vos?`,
                '😎 Funcionando perfectamente.',
                '🫡 Acá, siempre disponible.',
                '🐾 Todo tranquilo por acá.'
            ])
        }
    }

    if (
        /^(bien|muy bien|todo tranquilo|todo joya)$/
            .test(texto)
    ) {
        return {
            respuesta:
                `😎 Me alegro, ${nombre}.`
        }
    }

    if (
        /^(mal|estoy mal|no muy bien|ando mal)$/
            .test(texto)
    ) {
        return {
            respuesta:
                '🤖 Qué bajón. Si querés hablar, te escucho.',
            guardar: false
        }
    }

    if (
        /quien sos|quien eres|como te llamas/
            .test(texto)
    ) {
        return {
            respuesta:
                '🤖 Soy whatsapp-bot, tu asistente local con memoria automática.'
        }
    }

    if (
        /quien es tu dueno|quien es tu owner/
            .test(texto)
    ) {
        return {
            respuesta:
                `👑 Te reconozco como uno de mis owners, ${nombre}.`
        }
    }

    if (
        /me reconoces|te acordas de mi|me recuerdas/
            .test(texto)
    ) {
        return {
            respuesta:
                `🧠 Claro, ${nombre}. Tenemos ${usuario.mensajes} conversaciones registradas.`
        }
    }

    if (
        /^(gracias|muchas gracias|genial|perfecto)$/
            .test(texto)
    ) {
        return {
            respuesta: elegir([
                `❤️ De nada, ${nombre}.`,
                '🫡 A tus órdenes.',
                '🐾 Para eso estoy.'
            ])
        }
    }

    if (
        /^(chau|adios|hasta luego|nos vemos)$/
            .test(texto)
    ) {
        return {
            respuesta:
                `👋 Nos vemos, ${nombre}.`
        }
    }

    // ========================================================
    // 🔎 RECUPERAR RECUERDOS ANTERIORES
    // ========================================================

    if (
        /recuerdas|acordas|te conte|te dije/
            .test(texto)
    ) {
        const recuerdo = buscarRecuerdo(
            usuario,
            original
        )

        if (recuerdo) {
            return {
                respuesta:
                    `🧠 Tengo este recuerdo relacionado:\n\n${recuerdo.texto}`,
                guardar: false
            }
        }
    }

    // ========================================================
    // 🤖 SOLO DICEN BOT
    // ========================================================

    if (!texto) {
        return {
            respuesta: elegir([
                `🤖 ¿Sí, ${nombre}?`,
                '👀 Decime.',
                '🫡 A tus órdenes.',
                '🐾 ¿Qué necesitás?',
                '😎 Acá estoy.'
            ])
        }
    }

    // ========================================================
    // ❓ MENSAJE DESCONOCIDO
    // ========================================================

    return {
        respuesta: elegir([
            '🤖 No tengo una respuesta para eso todavía.',
            '👀 No entendí del todo lo que me quisiste decir.',
            '🧠 Todavía no sé responder esa pregunta.'
        ]),
        guardar: false
    }
}

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {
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
// 🛡️ CONTROL DE DUPLICADOS
// ============================================================

function mensajeDuplicado(m) {
    const key = m.key || {}

    if (!key.id) return false

    const id = `${m.chat}|${key.id}`

    if (procesados.has(id)) {
        return true
    }

    procesados.add(id)

    while (
        procesados.size >
        CONFIG.maxMensajesProcesados
    ) {
        procesados.delete(
            procesados.values().next().value
        )
    }

    return false
}

// ============================================================
// 🧹 LIMITAR TAMAÑO DE LA BASE
// ============================================================

function limpiarBase(idActual) {
    const usuarios = Object.entries(
        database.usuarios
    )

    if (usuarios.length <= CONFIG.maxUsuarios) {
        return
    }

    usuarios.sort((a, b) =>
        String(
            a[1].ultimaConversacion ||
            a[1].creado ||
            ''
        ).localeCompare(
            String(
                b[1].ultimaConversacion ||
                b[1].creado ||
                ''
            )
        )
    )

    let cantidad = usuarios.length

    for (const [id] of usuarios) {
        if (cantidad <= CONFIG.maxUsuarios) {
            break
        }

        if (
            id === idActual ||
            procesando.has(id)
        ) {
            continue
        }

        delete database.usuarios[id]

        cantidad--
    }
}

// ============================================================
// 🚀 PROCESAR CONVERSACIÓN
// ============================================================

async function procesar(
    m,
    conn,
    identidad,
    mensaje
) {
    const id = `${m.chat}|${identidad}`

    if (procesando.has(id)) return

    if (mensajeDuplicado(m)) return

    procesando.add(id)

    try {
        const usuario = obtenerUsuario(
            id,
            identidad,
            m
        )

        const resultado = responder(
            usuario,
            mensaje,
            id
        )

        if (!resultado || !resultado.respuesta) {
            return
        }

        if (resultado.borrar) {
            delete database.usuarios[id]

        } else if (
            resultado.guardar !== false
        ) {
            guardarConversacion(
                usuario,
                mensaje || 'Bot',
                resultado.respuesta
            )
        }

        limpiarBase(id)

        guardarBase()

        const enviado = await conn.sendMessage(
            m.chat,
            {
                text: resultado.respuesta
            },
            {
                quoted: m
            }
        )

        // Permitir continuar citando al bot.

        if (!resultado.borrar) {
            const anterior =
                obtenerContexto(id) || {}

            const key = enviado
                ? enviado.key || {}
                : {}

            guardarContexto(id, {
                ...anterior,
                mensajeBot: key.id || null
            })
        }

        await reaccionar(
            conn,
            m,
            elegir([
                '🤖',
                '🧠',
                '🐾',
                '👀',
                '🫡'
            ])
        )

        console.log(
            '[AUTO-MEMORY] Conversación procesada.'
        )

    } catch (error) {
        console.error(
            '[AUTO-MEMORY] ERROR:',
            error.message
        )

        await reaccionar(conn, m, '❌')

    } finally {
        procesando.delete(id)
    }
}

// ============================================================
// 🤖 COMANDO SIN PREFIJO
// ============================================================

const handler = async (m, {
    conn,
    isOwner,
    isROwner
}) => {
    if (!m.isGroup) return

    const key = m.key || {}

    if (m.fromMe || key.fromMe) return

    if (!isOwner && !isROwner) return

    const texto = limpiar(
        m.text,
        CONFIG.maxTexto + 1
    )

    if (
        !texto ||
        texto.length > CONFIG.maxTexto
    ) {
        return
    }

    if (!/^bot(?:\s|[,.!?¿¡:]|$)/i.test(texto)) {
        return
    }

    const identidad = await obtenerIdentidad(
        conn,
        m
    )

    if (!identidad) return

    const mensaje = texto
        .replace(/^bot\b/i, '')
        .replace(/^[\s,.:;!?¿¡]+/, '')
        .trim()

    await procesar(
        m,
        conn,
        identidad,
        mensaje
    )
}

// ============================================================
// 💬 CONTINUAR CONVERSACIÓN SIN DECIR BOT
// ============================================================

handler.before = async function (m, {
    conn,
    isOwner,
    isROwner
}) {
    if (!m.isGroup) return false

    const key = m.key || {}

    if (m.fromMe || key.fromMe) {
        return false
    }

    if (!isOwner && !isROwner) {
        return false
    }

    const texto = limpiar(
        m.text,
        CONFIG.maxTexto + 1
    )

    if (
        !texto ||
        texto.length > CONFIG.maxTexto ||
        /^[.!/#]/.test(texto) ||
        /^bot\b/i.test(texto)
    ) {
        return false
    }

    const identidad = await obtenerIdentidad(
        conn,
        m
    )

    if (!identidad) return false

    const id = `${m.chat}|${identidad}`

    const contexto = obtenerContexto(id)

    if (!contexto) return false

    // Responder únicamente cuando cita
    // la última respuesta del asistente.

    const citado = m.quoted || {}
    const citadoKey = citado.key || {}

    const citadoId =
        citado.id ||
        citadoKey.id ||
        null

    const citaAlBot =
        contexto.mensajeBot &&
        citadoId === contexto.mensajeBot

    // Permitir respuestas cortas esperadas.

    const respuestaEsperada =
        contexto.tipo === 'modoJuego' &&
        /^(supervivencia|creativo|aventura|hardcore)$/i
            .test(normalizar(texto))

    if (
        !citaAlBot &&
        !respuestaEsperada
    ) {
        return false
    }

    await procesar(
        m,
        conn,
        identidad,
        texto
    )

    return false
}

// ============================================================
// ⚙️ REGISTRO
// ============================================================

handler.customPrefix =
    /^bot(?=\s|[,.!?¿¡:]|$)/i

handler.command = new RegExp()

handler.group = true
handler.owner = true
handler.register = false
handler.limit = false

export default handler
