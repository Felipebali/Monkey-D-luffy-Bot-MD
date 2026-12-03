
// 📂 plugins/menuj.js
// ============================================================
// WHATSAPP-BOT — MINI-JUEGOS ULTRA V3.2
// ============================================================
// Menú simplificado y actualizado.
// Prefijo automático.
// Estado real de los juegos.
// Exclusivamente en grupos.
// ============================================================

const handler = async (m, { conn, usedPrefix } = {}) => {

    if (!conn || !m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) return

    const p = usedPrefix || '.'

    try {

        const chat = global.db?.data?.chats?.[m.chat]

        const gamesEnabled = Boolean(
            chat && chat.games && chat.juegos !== false
        )

        // 🎮 Encabezado principal.

        let menu = `╭━━〔 🎮 *MINI-JUEGOS ULTRA* 〕━━╮
┃
┃ 📱 *WHATSAPP-BOT*
┃ ⚡ Versión: 11.0 ULTRA
┃ ⚙️ Estado: ${gamesEnabled ? '🟢 Activados' : '🔴 Desactivados'}
┃
╰━━━━━━━━━━━━━━━━━━━━╯`

        // ====================================================
        // 🔴 JUEGOS DESACTIVADOS
        // ====================================================

        if (!gamesEnabled) {

            menu += `

🎮 *Los minijuegos están desactivados.*

💡 Usá *${p}juegos* para activarlos.

📊 Consultá su estado con:
*${p}juegos estado*

> Solo administradores y owners pueden activarlos.`

        } else {

            // =================================================
            // 🟢 JUEGOS ACTIVADOS
            // =================================================

            menu += `

╭━━〔 🏆 *JUEGOS COMPETITIVOS* 〕━━╮
┃
┃ 🌍 *${p}menubandera*
┃ └ Adiviná las banderas.
┃
┃ 🏛️ *${p}menucapital*
┃ └ Adiviná las capitales.
┃
┃ 🧠 *${p}menutrivia*
┃ └ Preguntas de cultura general.
┃
┃ 🧩 *${p}menuadivinanza*
┃ └ Resolvé adivinanzas.
┃
┃ 🔢 *${p}menumayormenor*
┃ └ Adiviná el siguiente número.
┃
┃ ✊ *${p}menuppt*
┃ └ Piedra, papel o tijera.
┃
┃ 📌 Abrí cada menú para conocer
┃ sus modos, reglas y estadísticas.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎲 *ENTRETENIMIENTO* 〕━━╮
┃
┃ 🔮 ${p}aura — Descubrí tu aura.
┃ 💡 ${p}consejo — Consejo aleatorio.
┃ 📚 ${p}menuconsejo — Categorías.
┃ 🔮 ${p}pensar — Bola mágica.
┃ ❓ ${p}pregunta — Pregunta al azar.
┃ 🥠 ${p}fortuna — Tu fortuna.
┃ 🔢 ${p}numero — Número del 1 al 100.
┃ 🍽️ ${p}plato — Adiviná el plato.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 👥 *JUEGOS GRUPALES* 〕━━╮
┃
┃ 🏆 *${p}top10 <categoría>*
┃ └ Ranking aleatorio con podio.
┃
┃ 💃 *${p}dance*
┃ └ Bailá con alguien al azar.
┃
┃ 🕺 *${p}dance @usuario*
┃ └ Elegí con quién bailar.
┃
┃ 📚 *${p}menudance*
┃ └ Instrucciones de baile.
┃
┃ 💘 *${p}match*
┃ └ Empareja a dos personas.
┃
┃ ❤️ *${p}match @usuario*
┃ └ Match personalizado.
┃
┃ 💞 *${p}match all*
┃ └ Empareja a todo el grupo.
┃
┃ ⚔️ *${p}enemigos*
┃ └ Enfrenta a dos personas.
┃
┃ 💢 *${p}duelo @usuario*
┃ └ Enfrentate a alguien.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 💯 *TESTS ALEATORIOS* 〕━━╮
┃
┃ 😻 ${p}lindo / ${p}linda
┃ 😹 ${p}feo / ${p}fea
┃ 🧢 ${p}cornudo / ${p}cornuda
┃ 💚 ${p}fiel
┃ 💔 ${p}infiel
┃ 🦊 ${p}zorro / ${p}zorra
┃ 🌈 ${p}gay
┃ 💅 ${p}trolo
┃ 😂 ${p}puto / ${p}puta
┃
┃ 📌 Podés mencionar a alguien
┃ o citar su mensaje.
┃
┃ 🎲 Resultados aleatorios.
┃ No representan características reales.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎁 *SORTEOS* 〕━━╮
┃
┃ 🎉 *${p}sortear <premio>*
┃ └ Sorteá un ganador.
┃
┃ 🏆 *${p}sortear 3 | <premio>*
┃ └ Sorteá varios ganadores.
┃    Exclusivo para owners.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 💡 *EJEMPLOS PARA JUGAR* 〕━━╮
┃
┃ 🌍 ${p}bandera europa dificil
┃ 🧠 ${p}trivia uruguay
┃ 🏛️ ${p}capital america
┃ 🧩 ${p}adivinanza animales
┃ ✊ ${p}ppt piedra
┃ 🎲 ${p}ppt azar
┃ 📊 ${p}ppt perfil
┃ 💃 ${p}dance @usuario
┃ 💡 ${p}consejo amor
┃ 🏆 ${p}top10 más divertidos
┃ 🔮 ${p}pensar ¿Tendré suerte?
┃ ❓ ${p}pregunta ¿Quién invita el mate?
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 ⚙️ *CONFIGURACIÓN* 〕━━╮
┃
┃ 🎮 *${p}juegos*
┃ └ Activa o desactiva los juegos.
┃    Solo admins y owners.
┃
┃ 📊 *${p}juegos estado*
┃ └ Consultá el estado actual.
┃
┃ 📋 *${p}menuj* / *${p}mj*
┃ └ Abre este menú.
┃
┃ 📱 *${p}menu*
┃ └ Volvé al menú principal.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭━━〔 💌 *SUGERENCIAS* 〕━━╮
┃
┃ ¿Querés un nuevo minijuego?
┃
┃ 💡 *${p}sug <sugerencia>*
┃ └ Enviá tu idea al creador.
┃
╰━━━━━━━━━━━━━━━━━━━━╯

> 🎮 WHATSAPP-BOT • ¡Elegí y jugá!`
        }

        // ====================================================
        // 📤 ENVIAR MENÚ
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                text: menu
            },
            {
                quoted: m
            }
        )

    } catch {

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text: '❌ No se pudo mostrar el menú de mini-juegos.'
                },
                {
                    quoted: m
                }
            )

        } catch {}
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(menuj|mj)$/i

handler.help = ['menuj', 'mj']

handler.tags = ['main', 'juegos']

handler.group = true
handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
