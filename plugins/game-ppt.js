
/**
 * 📂 plugins/juegos-ppt.js
 * ============================================================
 * WHATSAPP-BOT — PPT ULTRA V2
 * Battle Edition
 * ============================================================
 * Piedra, papel o tijera contra el bot.
 * Sistema de galletas.
 * Estadísticas personales.
 * Aviso de juegos desactivados cada 15 segundos.
 * Admins y owners sin cooldown.
 * Exclusivamente en grupos.
 * Sin registro obligatorio.
 * ============================================================
 */

import { randomInt } from 'node:crypto'

const CONFIG = {
    cooldown: 10000,
    cooldownAviso: 15000,
    victoria: 50,
    derrota: 30,
    empate: 10
}

const avisos = new Map()
const procesando = new Set()

const OPCIONES = [
    'piedra',
    'papel',
    'tijera'
]

const EMOJIS = {
    piedra: '🪨',
    papel: '📄',
    tijera: '✂️'
}

const VICTORIAS = {
    piedra: 'tijera',
    papel: 'piedra',
    tijera: 'papel'
}

// ============================================================
// 🎮 COMPROBAR ESTADO DE LOS JUEGOS
// ============================================================

function juegosActivos(chatId) {

    const db = global.db

    const chat =
        db &&
        db.data &&
        db.data.chats &&
        db.data.chats[chatId]

    return Boolean(
        chat &&
        chat.games &&
        chat.juegos !== false
    )
}

// ============================================================
// ⚠️ AVISO DE JUEGOS DESACTIVADOS
// ============================================================

async function avisarDesactivados(m, conn, p) {

    const ahora = Date.now()

    for (const [chat, tiempo] of avisos) {

        if (ahora - tiempo >= CONFIG.cooldownAviso) {
            avisos.delete(chat)
        }
    }

    if (avisos.has(m.chat)) return

    avisos.set(m.chat, ahora)

    try {

        await conn.sendMessage(
            m.chat,
            {
                text: `🎮 *Los minijuegos están desactivados.*

💡 Usá *${p}juegos* para activarlos.`
            },
            { quoted: m }
        )

    } catch {}
}

// ============================================================
// 📚 MENÚ DEL JUEGO
// ============================================================

function crearMenu(p) {

    return `╭━━〔 ✊ *PPT ULTRA* 〕━━╮
┃
┃ 🎮 Piedra, papel o tijera.
┃ ⚔️ Jugá contra el bot.
┃
┃ 🪨 *${p}ppt piedra*
┃ 📄 *${p}ppt papel*
┃ ✂️ *${p}ppt tijera*
┃
┃ 🎲 *${p}ppt azar*
┃ └ Elección aleatoria.
┃
┃ 📊 *${p}ppt perfil*
┃ └ Tus estadísticas.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🍪 *RECOMPENSAS* 〕━━╮
┃
┃ 🏆 Victoria: +50 galletas
┃ 🤝 Empate: +10 galletas
┃ 💔 Derrota: -30 galletas
┃
┃ ⏳ Espera: 10 segundos.
┃ 👑 Admins y owners sin espera.
┃
╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Battle Edition`
}

// ============================================================
// 👤 DATOS DEL JUGADOR
// ============================================================

function obtenerUsuario(sender) {

    const db = global.db

    if (!db || !db.data) {
        throw new Error('DB no disponible')
    }

    if (!db.data.users) {
        db.data.users = {}
    }

    if (!db.data.users[sender]) {
        db.data.users[sender] = {}
    }

    const user = db.data.users[sender]

    if (!Number.isFinite(user.cookies)) {
        user.cookies = 0
    }

    if (!Number.isFinite(user.pptWait)) {
        user.pptWait = 0
    }

    if (!user.pptStats || typeof user.pptStats !== 'object') {

        user.pptStats = {
            partidas: 0,
            victorias: 0,
            derrotas: 0,
            empates: 0,
            racha: 0,
            mejorRacha: 0
        }
    }

    for (const clave of [
        'partidas',
        'victorias',
        'derrotas',
        'empates',
        'racha',
        'mejorRacha'
    ]) {

        if (
            !Number.isFinite(user.pptStats[clave]) ||
            user.pptStats[clave] < 0
        ) {
            user.pptStats[clave] = 0
        }
    }

    return user
}

// ============================================================
// 📊 PERFIL DEL JUGADOR
// ============================================================

function crearPerfil(user) {

    const stats = user.pptStats

    const porcentaje = stats.partidas
        ? Math.round(
            stats.victorias /
            stats.partidas * 100
        )
        : 0

    return `╭━━〔 📊 *PERFIL PPT* 〕━━╮
┃
┃ 🎮 Partidas: ${stats.partidas}
┃ 🏆 Victorias: ${stats.victorias}
┃ 💔 Derrotas: ${stats.derrotas}
┃ 🤝 Empates: ${stats.empates}
┃
┃ 🔥 Racha actual: ${stats.racha}
┃ 👑 Mejor racha: ${stats.mejorRacha}
┃ 🎯 Victorias: ${porcentaje}%
┃
┃ 🍪 Galletas: ${user.cookies}
┃
╰━━━━━━━━━━━━━━━━━━╯

> WHATSAPP-BOT • Battle Edition`
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        args,
        text,
        usedPrefix,
        isAdmin,
        isOwner,
        isROwner
    } = {}
) => {

    if (!conn || !m.isGroup || !m.sender) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const p = usedPrefix || '.'

    // 🎮 Comprobar juegos.

    if (!juegosActivos(m.chat)) {

        return avisarDesactivados(
            m,
            conn,
            p
        )
    }

    const opcion = String(
        (args && args[0]) || text || ''
    ).trim().toLowerCase()

    // 📚 Mostrar menú.

    if (
        !opcion ||
        /^(menu|menú|ayuda|help|reglas)$/.test(opcion)
    ) {

        return conn.sendMessage(
            m.chat,
            {
                text: crearMenu(p)
            },
            { quoted: m }
        )
    }

    // 🛡️ Evitar partidas simultáneas.

    const jugador = m.sender

    if (procesando.has(jugador)) return

    procesando.add(jugador)

    try {

        const user = obtenerUsuario(jugador)

        const stats = user.pptStats

        // 📊 Consultar estadísticas.

        if (/^(perfil|stats|estadisticas|estadísticas)$/.test(opcion)) {

            return await conn.sendMessage(
                m.chat,
                {
                    text: crearPerfil(user)
                },
                { quoted: m }
            )
        }

        // 🎲 Elección del jugador.

        let eleccion = opcion

        if (/^(azar|random|aleatorio)$/.test(opcion)) {

            eleccion = OPCIONES[
                randomInt(OPCIONES.length)
            ]
        }

        // ❌ Validar opción.

        if (!OPCIONES.includes(eleccion)) {

            return await conn.sendMessage(
                m.chat,
                {
                    text: `⚠️ *Opción incorrecta.*

Usá alguno de estos comandos:

🪨 ${p}ppt piedra
📄 ${p}ppt papel
✂️ ${p}ppt tijera

📚 Menú: *${p}ppt*`
                },
                { quoted: m }
            )
        }

        // ⏳ Cooldown independiente.

        const ahora = Date.now()

        const privilegiado = Boolean(
            isAdmin || isOwner || isROwner
        )

        if (!privilegiado) {

            const restante =
                CONFIG.cooldown -
                (ahora - user.pptWait)

            if (restante > 0) {

                return await conn.sendMessage(
                    m.chat,
                    {
                        text: `⏳ Esperá *${Math.ceil(restante / 1000)} segundos* para volver a jugar.`
                    },
                    { quoted: m }
                )
            }
        }

        // 🤖 Elección aleatoria del bot.
        // Las tres opciones tienen la misma probabilidad.

        const bot = OPCIONES[
            randomInt(OPCIONES.length)
        ]

        // Última comprobación antes de modificar datos.

        if (!juegosActivos(m.chat)) {

            return await avisarDesactivados(
                m,
                conn,
                p
            )
        }

        let resultado
        let recompensa
        let emoji
        let frase

        stats.partidas++

        // 🤝 EMPATE

        if (eleccion === bot) {

            resultado = '¡EMPATE!'
            emoji = '🤝'
            recompensa = CONFIG.empate

            frase = '¡Estuvieron muy igualados!'

            user.cookies += recompensa

            stats.empates++
            stats.racha = 0

        // 🏆 VICTORIA

        } else if (VICTORIAS[eleccion] === bot) {

            resultado = '¡GANASTE!'
            emoji = '🏆'
            recompensa = CONFIG.victoria

            frase = '¡Derrotaste al bot!'

            user.cookies += recompensa

            stats.victorias++
            stats.racha++

            stats.mejorRacha = Math.max(
                stats.mejorRacha,
                stats.racha
            )

        // 💔 DERROTA

        } else {

            resultado = '¡PERDISTE!'
            emoji = '💔'

            recompensa = -Math.min(
                Math.max(0, user.cookies),
                CONFIG.derrota
            )

            frase = '¡El bot ganó esta ronda!'

            user.cookies += recompensa

            stats.derrotas++
            stats.racha = 0
        }

        // Guardar tiempo de la partida.

        user.pptWait = ahora

        const premio = recompensa >= 0
            ? `+${recompensa}`
            : String(recompensa)

        // ====================================================
        // 🎨 RESULTADO
        // ====================================================

        const mensaje = `╭━━〔 ⚔️ *PPT ULTRA* 〕━━╮
┃
┃ ${emoji} *${resultado}*
┃
┃ 👤 Vos: ${EMOJIS[eleccion]} ${eleccion.toUpperCase()}
┃
┃ 🤖 Bot: ${EMOJIS[bot]} ${bot.toUpperCase()}
┃
┃ 🍪 Galletas: ${premio}
┃ 💰 Saldo: ${user.cookies}
┃
┃ 🔥 Racha: ${stats.racha}
┃
┃ 💬 ${frase}
┃
╰━━━━━━━━━━━━━━━━━━╯

> 📊 Consultá tus estadísticas con ${p}ppt perfil`

        await conn.sendMessage(
            m.chat,
            {
                text: mensaje
            },
            { quoted: m }
        )

    } catch {

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text: '❌ No se pudo completar la partida.'
                },
                { quoted: m }
            )

        } catch {}

    } finally {

        procesando.delete(jugador)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(ppt|menuppt)$/i

handler.help = [
    'ppt',
    'ppt piedra',
    'ppt papel',
    'ppt tijera',
    'ppt azar',
    'ppt perfil',
    'menuppt'
]

handler.tags = ['game']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
