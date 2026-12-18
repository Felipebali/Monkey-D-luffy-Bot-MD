/**
 * ☠️ TROLL V2.1 — DESCANSO URUGUAYO
 * WHATSAPP-BOT | Node.js 24 | Baileys ESM
 *
 * • Con prefijo y sin prefijo.
 * • 30 respuestas aleatorias.
 * • Sin respuestas consecutivas repetidas.
 * • Menciones visibles.
 * • Protección antispam.
 * • Owners y administradores exentos.
 * • No expulsa ni sanciona usuarios.
 * • No requiere que el bot sea administrador.
 */

import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const COOLDOWN = 10_000

const ACTIVADORES =
  /^\s*\.?\s*te\s+(?:(?:elimino|baneo|expulso|saco|echo|rajo|borro|bloqueo)|voy\s+a\s+(?:eliminar|banear|expulsar|sacar|echar|rajar|borrar|bloquear)|vas)(?:\s+del\s+grupo)?[.!?]*\s*$/i

// ============================================================
// 🧠 MEMORIA Y PROTECCIÓN ANTISPAM
// ============================================================

const cooldowns = new LRUCache({
    max: 5000,
    ttl: COOLDOWN
})

const mensajesProcesados = new LRUCache({
    max: 10000,
    ttl: 600_000
})

const ultimasRespuestas = new LRUCache({
    max: 5000,
    ttl: 3_600_000
})

const procesando = new Set()

// ============================================================
// ☠️ RESPUESTAS TROLL
// ============================================================

const RESPUESTAS = [

    u => `¿A quién vas a eliminar, ${u}? JAJAJAJA. Bajá un cambio, administrador de Minecraft. 💀`,

    u => `🚨 *AMENAZA DETECTADA*\n\n${u} activó el modo protagonista.\n\nResultado: puro humo.`,

    u => `Pará un poquito, ${u}. Casi me da miedo. 😂`,

    u => `${u}, dejá de romper las bolas y andá a tomar unos mates.`,

    u => `¿Me vas a eliminar? Mirá vos, ${u}. Qué momento cinematográfico. 🍿`,

    u => `☠️ *PROCESANDO AMENAZA...*\n\nAutor: ${u}\nNivel de peligro: una lechuga.`,

    u => `${u}, guardá un poco de autoridad para cuando juegues al GTA.`,

    u => `JAJAJAJA, ${u}. Se levantó con ganas de administrar el planeta.`,

    u => `⚠️ *ERROR 403*\n\n${u} intentó hacerse el jefe.\n\nPermiso denegado por exceso de humo.`,

    u => `Uy, no. ${u} me va a eliminar. ¿Quién me presta un pañuelito? 😭`,

    u => `${u}, no hagas tanto escándalo que estamos tranquilos, carajo.`,

    u => `📋 *Informe de seguridad*\n\nSospechoso: ${u}\nAmenaza: dudosa.\nPresupuesto: dos caramelos.`,

    u => `Bueno, ${u}, cuando termines tu discurso de villano seguimos hablando.`,

    u => `${u}, mucho tráiler y poca película. 🎬`,

    u => `Mirá cómo tiemblo, ${u}.\n\n🫨\n\nListo, ya se me pasó.`,

    u => `📢 Atención: ${u} acaba de declarar una guerra contra un archivo JavaScript.`,

    u => `¿Y este quilombo, ${u}? ¿Quién te dio el micrófono? 😂`,

    u => `Tranqui, ${u}. Esto es WhatsApp, no una reunión de la mafia.`,

    u => `${u}, dejá algo de dramatismo para la novela de las nueve.`,

    u => `🖥️ *Analizando amenaza de ${u}...*\n\n██████████ 100%\n\nResultado: JAJAJAJA.`,

    u => `${u}, te falta la música de villano y ya tenemos la película completa.`,

    u => `No me rompas las pelotas, ${u}. Estoy trabajando. 🤖`,

    u => `🚨 *ALERTA NACIONAL*\n\n${u} amenazó a un bot.\n\nEl país continúa funcionando normalmente.`,

    u => `¿Terminaste, ${u}? Tengo otras estupideces que atender. 😂`,

    u => `${u}, semejante amenaza y ni siquiera hubo efectos especiales.`,

    u => `Dale, ${u}, eliminame. Pero primero dejame terminar el mate. 🧉`,

    u => `⚖️ *TRIBUNAL DEL GRUPO*\n\nAcusado: ${u}\nDelito: hacerse el misterioso.\nSentencia: contar un chiste mejor.`,

    u => `${u}, hoy amaneciste con el ego en modo avión.`,

    u => `Qué miedo, la puta madre. ${u} desbloqueó el modo villano. 💀`,

    u => `🥱 ${u}, avisame cuando empiece la parte interesante.`

]

// ============================================================
// 🎲 SELECCIONAR RESPUESTA SIN REPETICIÓN
// ============================================================

function elegirRespuesta(chat, usuario) {

    const anterior = ultimasRespuestas.get(chat)

    let indice

    if (typeof anterior === 'number') {

        indice = randomInt(RESPUESTAS.length - 1)

        if (indice >= anterior) {
            indice++
        }

    } else {

        indice = randomInt(RESPUESTAS.length)

    }

    ultimasRespuestas.set(chat, indice)

    return RESPUESTAS[indice](usuario)
}

// ============================================================
// 🤖 CONTROLADOR PRINCIPAL
// ============================================================

const handler = async (m, {
    conn,
    isAdmin,
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return

    if (
        isAdmin ||
        isOwner ||
        isROwner ||
        m.fromMe ||
        m.key?.fromMe
    ) return

    const texto = String(m.text || '').trim()

    if (!ACTIVADORES.test(texto)) return

    const chat = m.chat

    const jid = m.key?.participant || m.sender

    if (
        typeof jid !== 'string' ||
        !/^\d+(?::\d+)?@(lid|s\.whatsapp\.net)$/.test(jid)
    ) return

    const mensajeId = m.key?.id

    const claveMensaje = mensajeId
        ? `${chat}:${mensajeId}`
        : null

    if (
        claveMensaje &&
        mensajesProcesados.has(claveMensaje)
    ) return

    if (procesando.has(chat)) return

    if (cooldowns.has(chat)) return

    procesando.add(chat)

    cooldowns.set(chat, true)

    if (claveMensaje) {
        mensajesProcesados.set(claveMensaje, true)
    }

    try {

        const numero = jid
            .split('@')[0]
            .split(':')[0]

        const usuario = `@${numero}`

        const respuesta = elegirRespuesta(
            chat,
            usuario
        )

        await conn.sendMessage(chat, {
            text: respuesta,
            mentions: [jid]
        })

    } catch (error) {

        console.error(
            '[TROLL V2.1]',
            error?.message || error
        )

    } finally {

        procesando.delete(chat)

    }
}

// ============================================================
// 📌 ACTIVADORES CON PREFIJO Y SIN PREFIJO
// ============================================================

handler.customPrefix = ACTIVADORES
handler.command = new RegExp()
handler.group = true

export default handler
