
/**
 * ============================================================
 * WHATSAPP-BOT — HIGHER OR LOWER ULTRA V3.1
 * 📂 plugins/mayormenor.js
 * Risk Edition
 * ============================================================
 * Partidas individuales por grupo.
 * Probabilidades reales.
 * Puntos según riesgo.
 * Ranking y estadísticas persistentes.
 * Rachas y récords personales.
 * Menciones PN y LID.
 * Protección antispam.
 * Aviso de juegos desactivados cada 15 segundos.
 * Cierre automático por inactividad.
 * Exclusivamente grupos.
 * Sin dependencias externas.
 * ============================================================
 */

import { randomInt } from 'node:crypto'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    minimo: 1,
    maximo: 100,
    tiempoInactividad: 90000,
    cooldown: 1500,
    cooldownAviso: 15000,
    maxRanking: 10,
    bonusMaximo: 20
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

if (!global.mayorMenorWorld) {
    global.mayorMenorWorld = {
        partidas: new Map(),
        procesando: new Set(),
        cooldowns: new Map(),
        avisos: new Map(),
        ultimaLimpieza: 0
    }
}

const memoria = global.mayorMenorWorld

// Compatibilidad con la versión anterior.

if (!memoria.avisos) {
    memoria.avisos = new Map()
}

// ============================================================
// 🔧 FUNCIONES AUXILIARES
// ============================================================

function normalizar(texto = '') {
    return String(texto)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
}

function azar(lista) {
    return lista[randomInt(lista.length)]
}

function generarNumero() {
    return randomInt(
        CONFIG.minimo,
        CONFIG.maximo + 1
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
// 🎮 COMPROBAR JUEGOS
// ============================================================

function juegosActivos(chat) {
    const db = global.db

    const config =
        db &&
        db.data &&
        db.data.chats &&
        db.data.chats[chat]

    return Boolean(
        config &&
        config.games &&
        config.juegos !== false
    )
}

// ============================================================
// 👤 IDENTIDAD — COMPATIBLE CON PN Y LID
// ============================================================

async function obtenerJid(m, conn) {
    let jid =
        m.sender ||
        (m.key && m.key.participant) ||
        ''

    if (!jid) return ''

    try {
        if (typeof conn.decodeJid === 'function') {
            jid = await conn.decodeJid(jid) || jid
        }
    } catch (error) {}

    jid = String(jid)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (!/^\d+@(s\.whatsapp\.net|lid)$/.test(jid)) {
        return ''
    }

    return jid
}

function mencionar(jid) {
    return '@' + jid.split('@')[0]
}

// ============================================================
// 🔑 IDENTIFICADOR DE PARTIDA
// ============================================================

function obtenerClave(chat, jid) {
    return `${chat}|${jid}`
}

// ============================================================
// 📤 ENVIAR MENSAJES
// ============================================================

async function enviar(conn, m, text, mentions = []) {
    return conn.sendMessage(
        m.chat,
        {
            text,
            mentions
        },
        {
            quoted: m
        }
    )
}

async function reaccionar(conn, m, emoji) {
    try {
        if (!m.key) return

        await conn.sendMessage(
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
// 🛡️ PROTECCIÓN ANTISPAM
// Administradores y owners sin cooldown.
// ============================================================

function permitirComando(clave, exento) {
    const ahora = Date.now()

    // Limpiar cooldowns antiguos.

    if (ahora - memoria.ultimaLimpieza >= 60000) {
        for (const [id, tiempo] of memoria.cooldowns) {
            if (ahora - tiempo >= CONFIG.cooldown) {
                memoria.cooldowns.delete(id)
            }
        }

        memoria.ultimaLimpieza = ahora
    }

    if (exento) return true

    const ultimo =
        memoria.cooldowns.get(clave) || 0

    if (ahora - ultimo < CONFIG.cooldown) {
        return false
    }

    memoria.cooldowns.set(clave, ahora)

    return true
}

// ============================================================
// 💾 BASE DE DATOS PERSISTENTE
// ============================================================

function obtenerGrupo(chat) {
    const db = global.db

    if (!db || !db.data) {
        throw new Error('Base de datos no disponible')
    }

    if (!db.data.mayorMenorWorld) {
        db.data.mayorMenorWorld = {}
    }

    if (!db.data.mayorMenorWorld[chat]) {
        db.data.mayorMenorWorld[chat] = {
            partidas: 0,
            predicciones: 0,
            acertadas: 0,
            usuarios: {}
        }
    }

    return db.data.mayorMenorWorld[chat]
}

function obtenerUsuario(chat, jid) {
    const grupo = obtenerGrupo(chat)

    if (!grupo.usuarios[jid]) {
        grupo.usuarios[jid] = {
            puntos: 0,
            partidas: 0,
            victorias: 0,
            derrotas: 0,
            empates: 0,
            mejorRacha: 0,
            mayorPuntuacion: 0,
            canceladas: 0,
            expiradas: 0
        }
    }

    return grupo.usuarios[jid]
}

// ============================================================
// 🏅 SISTEMA DE RANGOS
// ============================================================

function obtenerRango(puntos) {
    if (puntos >= 10000)
        return '🌌 Leyenda del Azar'

    if (puntos >= 5000)
        return '👑 Rey de las Predicciones'

    if (puntos >= 2500)
        return '💎 Maestro del Riesgo'

    if (puntos >= 1000)
        return '🏆 Estratega Supremo'

    if (puntos >= 500)
        return '🥇 Experto Élite'

    if (puntos >= 250)
        return '🥈 Jugador Avanzado'

    if (puntos >= 100)
        return '🥉 Aprendiz del Azar'

    return '🌱 Principiante'
}

// ============================================================
// 📊 PROBABILIDADES REALES
// ============================================================

function obtenerProbabilidades(numero) {
    const total =
        CONFIG.maximo - CONFIG.minimo + 1

    return {
        mayor:
            (CONFIG.maximo - numero) /
            total * 100,

        menor:
            (numero - CONFIG.minimo) /
            total * 100,

        empate:
            100 / total
    }
}

function formatearPorcentaje(numero) {
    return Number(numero.toFixed(1)) + '%'
}

// ============================================================
// 📊 BARRA DE PROGRESO
// ============================================================

function crearBarra(porcentaje) {
    const total = 10

    const llenos = Math.max(
        0,
        Math.min(
            total,
            Math.round(porcentaje / 100 * total)
        )
    )

    return (
        '█'.repeat(llenos) +
        '░'.repeat(total - llenos)
    )
}

// ============================================================
// 💎 PUNTOS SEGÚN RIESGO
// ============================================================

function obtenerPuntosBase(probabilidad) {
    if (probabilidad <= 0) return 0
    if (probabilidad <= 25) return 15
    if (probabilidad <= 50) return 10
    if (probabilidad <= 75) return 5

    return 2
}

function obtenerNivelRiesgo(probabilidad) {
    if (probabilidad <= 0)
        return '⛔ Imposible'

    if (probabilidad <= 25)
        return '🔴 Riesgo extremo'

    if (probabilidad <= 50)
        return '🟠 Riesgo alto'

    if (probabilidad <= 75)
        return '🟡 Riesgo moderado'

    return '🟢 Riesgo bajo'
}

// ============================================================
// 🛑 CERRAR PARTIDA
// ============================================================

function cerrarPartida(clave, partida) {
    if (memoria.partidas.get(clave) !== partida) {
        return false
    }

    clearTimeout(partida.timeout)

    memoria.partidas.delete(clave)

    return true
}

// ============================================================
// 🎮 AVISO DE JUEGOS DESACTIVADOS
// Igual que Capital World.
// Máximo un aviso cada 15 segundos por grupo.
// ============================================================

async function avisarDesactivados(m, conn, prefijo) {

    // Cerrar todas las partidas de este grupo.

    for (const [clave, partida] of memoria.partidas) {
        if (partida.chat === m.chat) {
            cerrarPartida(clave, partida)
        }
    }

    const ahora = Date.now()

    // Limpiar avisos antiguos.

    for (const [chat, tiempo] of memoria.avisos) {
        if (ahora - tiempo >= CONFIG.cooldownAviso) {
            memoria.avisos.delete(chat)
        }
    }

    // Evitar spam de avisos.

    if (memoria.avisos.has(m.chat)) return

    memoria.avisos.set(m.chat, ahora)

    try {
        await enviar(
            conn,
            m,
            `🎮 *Los minijuegos están desactivados.*

💡 Usá *${prefijo}juegos* para activarlos.`
        )
    } catch (error) {}
}

// ============================================================
// ⏱️ TEMPORIZADOR DE INACTIVIDAD
// ============================================================

function reiniciarTiempo(clave, partida) {
    clearTimeout(partida.timeout)

    partida.fin =
        Date.now() + CONFIG.tiempoInactividad

    const timeout = setTimeout(() => {

        if (
            memoria.partidas.get(clave) !== partida ||
            partida.timeout !== timeout
        ) return

        if (!cerrarPartida(clave, partida)) return

        // Cierre silencioso.

        try {
            const usuario = obtenerUsuario(
                partida.chat,
                partida.jid
            )

            usuario.expiradas++

        } catch (error) {}

    }, CONFIG.tiempoInactividad)

    partida.timeout = timeout

    if (
        timeout &&
        typeof timeout.unref === 'function'
    ) {
        timeout.unref()
    }
}

// ============================================================
// 🔎 OBTENER PARTIDA ACTIVA
// ============================================================

function obtenerPartida(clave) {
    const partida = memoria.partidas.get(clave)

    if (!partida) return null

    if (Date.now() >= partida.fin) {

        if (cerrarPartida(clave, partida)) {
            try {
                obtenerUsuario(
                    partida.chat,
                    partida.jid
                ).expiradas++

            } catch (error) {}
        }

        return null
    }

    return partida
}

// ============================================================
// 🎲 PANEL PRINCIPAL
// ============================================================

function crearPanel(partida, prefijo = '.') {
    const prob =
        obtenerProbabilidades(partida.numero)

    return `╭━━〔 🎲 *HIGHER OR LOWER* 〕━━╮
┃
┃ 👤 ${mencionar(partida.jid)}
┃
┣━━〔 🔢 *NÚMERO ACTUAL* 〕
┃
┃          *${partida.numero}*
┃
┃ 🤔 ¿El próximo será mayor o menor?
┃
┣━━〔 📊 *PROBABILIDADES* 〕
┃
┃ ⬆️ Mayor: *${formatearPorcentaje(prob.mayor)}*
┃ ${crearBarra(prob.mayor)}
┃ 💎 Base: +${obtenerPuntosBase(prob.mayor)}
┃
┃ ⬇️ Menor: *${formatearPorcentaje(prob.menor)}*
┃ ${crearBarra(prob.menor)}
┃ 💎 Base: +${obtenerPuntosBase(prob.menor)}
┃
┃ 🤝 Empate: ${formatearPorcentaje(prob.empate)}
┃
┣━━〔 🔥 *TU PARTIDA* 〕
┃
┃ 🔥 Racha: *${partida.racha}*
┃ 💎 Puntos: *${partida.puntos}*
┃ 🤝 Empates: ${partida.empates}
┃
┣━━〔 🎮 *ELEGÍ* 〕
┃
┃ ⬆️ ${prefijo}mayor
┃ ⬇️ ${prefijo}menor
┃
┃ 🛑 ${prefijo}mayormenor cancelar
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`
}

// ============================================================
// 📋 MENÚ PRINCIPAL
// ============================================================

function crearMenu(prefijo = '.') {
    return `╭━━〔 🎲 *MAYOR O MENOR ULTRA* 〕━━╮
┃
┃ 🌌 *Risk Edition*
┃
┣━━〔 🎮 *COMANDOS* 〕
┃
┃ 🎲 ${prefijo}mayormenor
┃ ⬆️ ${prefijo}mayor
┃ ⬇️ ${prefijo}menor
┃
┃ 🏆 ${prefijo}mayormenor ranking
┃ 👤 ${prefijo}mayormenor perfil
┃ 📊 ${prefijo}mayormenor estado
┃ 📚 ${prefijo}mayormenor reglas
┃ 🛑 ${prefijo}mayormenor cancelar
┃
┣━━〔 💎 *PUNTOS POR RIESGO* 〕
┃
┃ 🟢 Más de 75%: +2 puntos
┃ 🟡 Más de 50%: +5 puntos
┃ 🟠 Más de 25%: +10 puntos
┃ 🔴 Hasta 25%: +15 puntos
┃
┃ 🔥 Bonus de racha: hasta +20
┃ 🤝 Empate: mantiene tu racha
┃ ⏱️ Inactividad: 90 segundos
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`
}

// ============================================================
// 📚 REGLAS
// ============================================================

function crearReglas(prefijo = '.') {
    return `╭━━〔 📚 *REGLAS DEL JUEGO* 〕━━╮
┃
┃ 1. Recibís un número del 1 al 100.
┃
┃ 2. Elegís si el siguiente número
┃ será mayor o menor.
┃
┃ 3. Si acertás, ganás puntos
┃ y aumenta tu racha.
┃
┃ 4. Las predicciones más difíciles
┃ otorgan más puntos.
┃
┃ 5. Si ambos números son iguales,
┃ tu racha continúa.
┃
┃ 6. Si fallás, termina la partida.
┃
┃ 7. Los puntos ganados se conservan,
┃ incluso si perdés o cancelás.
┃
┃ 8. Después de tres aciertos,
┃ desbloqueás el bonus de racha.
┃
┃ 9. La partida se cierra después
┃ de 90 segundos de inactividad.
┃
┃ 🎮 ${prefijo}mayormenor para jugar.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`
}

// ============================================================
// 🏆 CLASIFICACIÓN
// ============================================================

function clasificacion(chat) {
    const grupo = obtenerGrupo(chat)

    return Object.entries(grupo.usuarios)
        .filter(([, usuario]) => usuario.puntos > 0)
        .sort((a, b) =>
            b[1].puntos - a[1].puntos ||
            b[1].mejorRacha - a[1].mejorRacha ||
            b[1].victorias - a[1].victorias ||
            a[1].derrotas - b[1].derrotas
        )
}

// ============================================================
// 🏆 MOSTRAR RANKING
// ============================================================

async function mostrarRanking(m, conn) {
    const grupo = obtenerGrupo(m.chat)

    const top = clasificacion(m.chat)
        .slice(0, CONFIG.maxRanking)

    if (!top.length) {
        return enviar(
            conn,
            m,
            '🏆 Todavía no hay jugadores en el ranking.'
        )
    }

    const medallas = ['🥇', '🥈', '🥉']

    const lista = top.map(
        ([jid, usuario], i) =>

`${medallas[i] || (i + 1) + '.'} *${mencionar(jid)}*
   💎 Puntos: ${usuario.puntos}
   🎯 Aciertos: ${usuario.victorias}
   🔥 Récord: ${usuario.mejorRacha}
   🏅 ${obtenerRango(usuario.puntos)}`

    ).join('\n\n')

    return enviar(
        conn,
        m,
        `╭━━〔 🏆 *RANKING DEL RIESGO* 〕━━╮

${lista}

━━━━━━━━━━━━━━━━━━━━

🎮 Partidas: *${grupo.partidas}*
🎯 Predicciones: *${grupo.predicciones}*
✅ Aciertos: *${grupo.acertadas}*
👥 Jugadores: *${Object.keys(grupo.usuarios).length}*

╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`,
        top.map(([jid]) => jid)
    )
}

// ============================================================
// 👤 PERFIL PERSONAL
// ============================================================

async function mostrarPerfil(m, conn, jid, clave) {
    const usuario = obtenerUsuario(m.chat, jid)
    const partida = obtenerPartida(clave)

    const total =
        usuario.victorias + usuario.derrotas

    const precision = total
        ? Math.round(usuario.victorias / total * 100)
        : 0

    const posicion = clasificacion(m.chat)
        .findIndex(([id]) => id === jid) + 1

    return enviar(
        conn,
        m,
        `╭━━〔 👤 *PERFIL DEL JUGADOR* 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃ ${obtenerRango(usuario.puntos)}
┃
┣━━〔 📊 *ESTADÍSTICAS* 〕
┃
┃ 🏅 Posición: *${posicion || 'Sin posición'}*
┃ 💎 Puntos: *${usuario.puntos}*
┃ 🎮 Partidas: ${usuario.partidas}
┃
┃ ✅ Aciertos: ${usuario.victorias}
┃ ❌ Derrotas: ${usuario.derrotas}
┃ 🤝 Empates: ${usuario.empates}
┃
┃ 🎯 Precisión: *${precision}%*
┃ ${crearBarra(precision)}
┃
┣━━〔 🔥 *RÉCORDS* 〕
┃
┃ 🔥 Racha actual: ${partida ? partida.racha : 0}
┃ ⚡ Mejor racha: *${usuario.mejorRacha}*
┃ 💰 Mejor partida: ${usuario.mayorPuntuacion} pts.
┃
┃ 🛑 Canceladas: ${usuario.canceladas}
┃ ⏱️ Expiradas: ${usuario.expiradas}
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`,
        [jid]
    )
}

// ============================================================
// 🎮 INICIAR PARTIDA
// ============================================================

async function iniciarPartida(
    m,
    conn,
    jid,
    clave,
    prefijo
) {
    const existente = obtenerPartida(clave)

    if (existente) {
        return enviar(
            conn,
            m,
            crearPanel(existente, prefijo),
            [jid]
        )
    }

    const grupo = obtenerGrupo(m.chat)
    const usuario = obtenerUsuario(m.chat, jid)

    const partida = {
        chat: m.chat,
        jid,
        numero: generarNumero(),
        racha: 0,
        puntos: 0,
        empates: 0,
        inicio: Date.now(),
        fin: Date.now() + CONFIG.tiempoInactividad,
        timeout: null
    }

    memoria.partidas.set(clave, partida)

    try {
        await enviar(
            conn,
            m,
            crearPanel(partida, prefijo),
            [jid]
        )

        if (
            memoria.partidas.get(clave) !== partida ||
            !juegosActivos(m.chat)
        ) {
            cerrarPartida(clave, partida)
            return
        }

        grupo.partidas++
        usuario.partidas++

        reiniciarTiempo(clave, partida)

    } catch (error) {
        cerrarPartida(clave, partida)
    }
}

// ============================================================
// 📊 ESTADO DE LA PARTIDA
// ============================================================

async function mostrarEstado(
    m,
    conn,
    jid,
    clave,
    prefijo
) {
    const partida = obtenerPartida(clave)

    if (!partida) {
        return reaccionar(conn, m, '❌')
    }

    const segundos = Math.max(
        0,
        Math.ceil((partida.fin - Date.now()) / 1000)
    )

    return enviar(
        conn,
        m,
        `${crearPanel(partida, prefijo)}

⏱️ Tiempo restante: *${segundos}s*`,
        [jid]
    )
}

// ============================================================
// 🛑 CANCELAR PARTIDA PERSONAL
// ============================================================

async function cancelarPartida(m, conn, jid, clave) {
    const partida = obtenerPartida(clave)

    if (!partida) {
        return reaccionar(conn, m, '❌')
    }

    if (!cerrarPartida(clave, partida)) return

    const usuario = obtenerUsuario(m.chat, jid)

    usuario.canceladas++

    return enviar(
        conn,
        m,
        `╭━━〔 🛑 *PARTIDA CANCELADA* 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ 🔥 Racha final: *${partida.racha}*
┃ 💎 Puntos ganados: *${partida.puntos}*
┃ 💰 Total acumulado: *${usuario.puntos}*
┃
┃ ✅ Tus puntos fueron conservados.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`,
        [jid]
    )
}

// ============================================================
// 🎲 PROCESAR PREDICCIÓN
// ============================================================

async function procesarPrediccion(
    m,
    conn,
    jid,
    clave,
    decision,
    prefijo
) {
    const partida = obtenerPartida(clave)

    if (!partida) {
        return enviar(
            conn,
            m,
            `❌ ${mencionar(jid)}, no tenés una partida activa.

🎲 Usá *${prefijo}mayormenor* para comenzar.`,
            [jid]
        )
    }

    if (!juegosActivos(m.chat)) {
        cerrarPartida(clave, partida)
        return
    }

    const grupo = obtenerGrupo(m.chat)
    const usuario = obtenerUsuario(m.chat, jid)

    const anterior = partida.numero

    const probabilidades =
        obtenerProbabilidades(anterior)

    const eligioMayor = decision === 'mayor'

    const probabilidad = eligioMayor
        ? probabilidades.mayor
        : probabilidades.menor

    const nuevoNumero = generarNumero()

    const eleccion = eligioMayor
        ? '⬆️ MAYOR'
        : '⬇️ MENOR'

    grupo.predicciones++

    // ========================================================
    // 🤝 EMPATE
    // ========================================================

    if (nuevoNumero === anterior) {
        partida.empates++
        usuario.empates++

        reiniciarTiempo(clave, partida)

        return enviar(
            conn,
            m,
            `╭━━〔 🤝 *NÚMEROS IGUALES* 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ 🔢 *${anterior} → ${nuevoNumero}*
┃
┃ 🎲 ¡El número se repitió!
┃
┃ 🔥 Tu racha continúa: *${partida.racha}*
┃ 💎 Puntos: *${partida.puntos}*
┃ 🤝 Empates: ${partida.empates}
┃
┃ No ganaste ni perdiste puntos.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

${crearPanel(partida, prefijo)}`,
            [jid]
        )
    }

    // ========================================================
    // 🎯 COMPROBAR RESPUESTA
    // ========================================================

    const esMayor = nuevoNumero > anterior

    const correcto = eligioMayor === esMayor

    // ========================================================
    // 🏆 PREDICCIÓN CORRECTA
    // ========================================================

    if (correcto) {
        partida.numero = nuevoNumero
        partida.racha++

        usuario.victorias++
        grupo.acertadas++

        const recordAnterior = usuario.mejorRacha

        usuario.mejorRacha = Math.max(
            usuario.mejorRacha,
            partida.racha
        )

        // ====================================================
        // 💎 CALCULAR RECOMPENSAS
        // ====================================================

        const puntosBase =
            obtenerPuntosBase(probabilidad)

        const bonusRacha = partida.racha >= 3
            ? Math.min(
                partida.racha * 2,
                CONFIG.bonusMaximo
            )
            : 0

        const recompensa = puntosBase + bonusRacha

        partida.puntos += recompensa

        const rangoAnterior =
            obtenerRango(usuario.puntos)

        usuario.puntos += recompensa

        usuario.mayorPuntuacion = Math.max(
            usuario.mayorPuntuacion,
            partida.puntos
        )

        const rangoActual =
            obtenerRango(usuario.puntos)

        const nuevoRecord =
            partida.racha > recordAnterior

        const avisoRecord = nuevoRecord
            ? '\n┃ ⚡ ¡Nuevo récord personal!'
            : ''

        const avisoRango =
            rangoAnterior !== rangoActual
                ? `\n┃ 🎊 ¡NUEVO RANGO!\n┃ ${rangoActual}`
                : ''

        const titulo = azar([
            '🎉 ¡PREDICCIÓN CORRECTA!',
            '🏆 ¡EXCELENTE JUGADA!',
            '🔥 ¡RACHA IMPARABLE!',
            '💎 ¡RIESGO SUPERADO!',
            '🎲 ¡SOS UN CRACK!',
            '⚡ ¡PREDICCIÓN PERFECTA!',
            '👑 ¡EL AZAR ESTÁ DE TU LADO!'
        ])

        reiniciarTiempo(clave, partida)

        // ====================================================
        // 📤 RESULTADO Y SIGUIENTE RONDA
        // Todo dentro del mismo mensaje.
        // ====================================================

        return enviar(
            conn,
            m,
            `╭━━〔 ${titulo} 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ 🔢 *${anterior} → ${nuevoNumero}*
┃
┃ 🎯 Elegiste: *${eleccion}* ✅
┃ 📊 Probabilidad: ${formatearPorcentaje(probabilidad)}
┃ ${obtenerNivelRiesgo(probabilidad)}
┃
┣━━〔 💎 *RECOMPENSAS* 〕
┃
┃ 💎 Puntos base: +${puntosBase}
┃ 🔥 Bonus de racha: +${bonusRacha}
┃
┃ 🏆 Ganaste: *+${recompensa} puntos*
┃ 💰 Total acumulado: *${usuario.puntos}*
┃
┃ 🔥 Racha actual: *${partida.racha}*${avisoRecord}
┃${avisoRango}
┃
╰━━━━━━━━━━━━━━━━━━━━╯

${crearPanel(partida, prefijo)}`,
            [jid]
        )
    }

    // ========================================================
    // 💀 PREDICCIÓN INCORRECTA
    // ========================================================

    if (!cerrarPartida(clave, partida)) return

    usuario.derrotas++

    usuario.mejorRacha = Math.max(
        usuario.mejorRacha,
        partida.racha
    )

    usuario.mayorPuntuacion = Math.max(
        usuario.mayorPuntuacion,
        partida.puntos
    )

    const titulosDerrota = [
        '💀 ¡FIN DE LA RACHA!',
        '🎲 ¡EL AZAR TE GANÓ!',
        '🥀 ¡PREDICCIÓN INCORRECTA!',
        '⚡ ¡FIN DE LA PARTIDA!',
        '😵 ¡EL RIESGO NO SALIÓ BIEN!'
    ]

    const resultadoReal = esMayor
        ? '⬆️ MAYOR'
        : '⬇️ MENOR'

    return enviar(
        conn,
        m,
        `╭━━〔 ${azar(titulosDerrota)} 〕━━╮
┃
┃ 👤 ${mencionar(jid)}
┃
┃ 🔢 *${anterior} → ${nuevoNumero}*
┃
┃ 🎯 Elegiste: *${eleccion}* ❌
┃ ✅ Resultado: *${resultadoReal}*
┃
┣━━〔 📊 *RESULTADO FINAL* 〕
┃
┃ 🔥 Racha final: *${partida.racha}*
┃ 🤝 Empates: ${partida.empates}
┃ 💎 Puntos ganados: *${partida.puntos}*
┃ 💰 Total acumulado: *${usuario.puntos}*
┃
┃ ⚡ Récord personal: ${usuario.mejorRacha}
┃ ${obtenerRango(usuario.puntos)}
┃
┃ ✅ Conservaste todos tus puntos.
┃
┃ 🎮 ${prefijo}mayormenor
┃ para comenzar otra partida.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Risk Edition`,
        [jid]
    )
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (m, contexto = {}) => {

    const {
        conn,
        command,
        text,
        usedPrefix,
        isAdmin,
        isOwner,
        isROwner
    } = contexto

    // Exclusivamente grupos.

    if (!conn || !esGrupo(m)) return

    const prefijo = usedPrefix || '.'

    // ========================================================
    // 🎮 JUEGOS DESACTIVADOS
    // Aviso igual que Capital World.
    // ========================================================

    if (!juegosActivos(m.chat)) {
        return avisarDesactivados(
            m,
            conn,
            prefijo
        )
    }

    // ========================================================
    // 👤 IDENTIDAD DEL USUARIO
    // ========================================================

    const jid = await obtenerJid(m, conn)

    if (!jid) return

    const clave = obtenerClave(m.chat, jid)

    // ========================================================
    // 🛡️ BLOQUEAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (memoria.procesando.has(clave)) return

    const exento = Boolean(
        isAdmin ||
        isOwner ||
        isROwner
    )

    if (!permitirComando(clave, exento)) return

    memoria.procesando.add(clave)

    try {

        // Comprobar nuevamente la configuración.

        if (!juegosActivos(m.chat)) {
            return await avisarDesactivados(
                m,
                conn,
                prefijo
            )
        }

        const comando = normalizar(command || '')
        const opcion = normalizar(text || '')

        // ====================================================
        // ⬆️ MAYOR
        // ====================================================

        if (
            ['mayor', 'higher'].includes(comando) ||
            ['mayor', 'higher', 'sube'].includes(opcion)
        ) {
            return await procesarPrediccion(
                m,
                conn,
                jid,
                clave,
                'mayor',
                prefijo
            )
        }

        // ====================================================
        // ⬇️ MENOR
        // ====================================================

        if (
            ['menor', 'lower'].includes(comando) ||
            ['menor', 'lower', 'baja'].includes(opcion)
        ) {
            return await procesarPrediccion(
                m,
                conn,
                jid,
                clave,
                'menor',
                prefijo
            )
        }

        // ====================================================
        // 📋 MENÚ
        // ====================================================

        if (
            comando === 'menumayormenor' ||
            ['menu', 'ayuda', 'help'].includes(opcion)
        ) {
            return await enviar(
                conn,
                m,
                crearMenu(prefijo)
            )
        }

        // ====================================================
        // 📚 REGLAS
        // ====================================================

        if (
            ['reglas', 'rules', 'info'].includes(opcion)
        ) {
            return await enviar(
                conn,
                m,
                crearReglas(prefijo)
            )
        }

        // ====================================================
        // 🏆 RANKING
        // ====================================================

        if (
            ['ranking', 'top', 'tabla'].includes(opcion)
        ) {
            return await mostrarRanking(m, conn)
        }

        // ====================================================
        // 👤 PERFIL
        // ====================================================

        if (
            ['perfil', 'stats', 'puntos'].includes(opcion)
        ) {
            return await mostrarPerfil(
                m,
                conn,
                jid,
                clave
            )
        }

        // ====================================================
        // 📊 ESTADO
        // ====================================================

        if (
            ['estado', 'partida'].includes(opcion)
        ) {
            return await mostrarEstado(
                m,
                conn,
                jid,
                clave,
                prefijo
            )
        }

        // ====================================================
        // 🛑 CANCELAR PARTIDA
        // ====================================================

        if (
            [
                'cancelar',
                'stop',
                'salir',
                'terminar'
            ].includes(opcion)
        ) {
            return await cancelarPartida(
                m,
                conn,
                jid,
                clave
            )
        }

        // ====================================================
        // 🎮 INICIAR O CONTINUAR
        // ====================================================

        if (
            !opcion ||
            [
                'jugar',
                'iniciar',
                'start',
                'continuar'
            ].includes(opcion)
        ) {
            return await iniciarPartida(
                m,
                conn,
                jid,
                clave,
                prefijo
            )
        }

        // Opción desconocida: mostrar menú.

        return await enviar(
            conn,
            m,
            crearMenu(prefijo)
        )

    } catch (error) {

        // Sin registros de consola.
        // Sin mensajes de error adicionales.

    } finally {

        memoria.procesando.delete(clave)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'mayormenor',
    'mayor',
    'menor',
    'mayormenor menu',
    'mayormenor reglas',
    'mayormenor ranking',
    'mayormenor perfil',
    'mayormenor estado',
    'mayormenor cancelar'
]

handler.tags = ['juegos']

handler.command =
    /^(mayormenor|mayor|menor|mm|higher|lower|higherlower|menumayormenor)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
