
// 📂 plugins/menuj.js
// WHATSAPP-BOT — MINI-JUEGOS V3.1
// Menú simplificado

const handler = async (m, { conn, usedPrefix } = {}) => {

    if (!conn || !m.isGroup) return
    if (!String(m.chat || '').endsWith('@g.us')) return

    const p = usedPrefix || '.'

    try {

        const chat = global.db?.data?.chats?.[m.chat]

        const gamesEnabled = Boolean(
            chat && chat.games && chat.juegos !== false
        )

        // 🎮 Encabezado

        let menu = `╭━━〔 🎮 *MINI-JUEGOS* 〕━━╮
┃
┃ 📱 *WHATSAPP-BOT*
┃ ⚙️ Estado: ${gamesEnabled ? '🟢 Activados' : '🔴 Desactivados'}
┃
╰━━━━━━━━━━━━━━━━━━╯`

        // 🔴 Juegos desactivados

        if (!gamesEnabled) {

            menu += `

🎮 *Los minijuegos están desactivados.*

💡 Usá *${p}juegos* para activarlos.

> Solo administradores y owners.`

        } else {

            // 🟢 Juegos activados

            menu += `

╭━━〔 🏆 *COMPETITIVOS* 〕━━╮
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
┃ 📌 Cada menú incluye sus modos,
┃ reglas, rankings y perfiles.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎲 *ENTRETENIMIENTO* 〕━━╮
┃
┃ 🔮 *${p}aura*
┃ └ Descubrí tu aura.
┃
┃ 💡 *${p}consejo*
┃ └ Recibí un consejo.
┃
┃ 📚 *${p}menuconsejo*
┃ └ Menú de categorías.
┃
┃ 🔮 *${p}pensar <pregunta>*
┃ └ Consultá la bola mágica.
┃
┃ ❓ *${p}pregunta <pregunta>*
┃ └ Menciona a alguien al azar.
┃
┃ 🥠 *${p}fortuna*
┃ └ Descubrí tu fortuna.
┃
┃ 🔢 *${p}numero*
┃ └ Número aleatorio del 1 al 100.
┃
┃ ✊ *${p}ppt @usuario*
┃ └ Piedra, papel o tijera.
┃
┃ 💃 *${p}dance @usuario*
┃ └ Bailá con alguien.
┃
┃ 🍽️ *${p}plato*
┃ └ Adiviná la opción correcta.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👥 *JUEGOS GRUPALES* 〕━━╮
┃
┃ 🏆 *${p}top10 <categoría>*
┃ └ Ranking aleatorio con podio.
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
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 💯 *TESTS* 〕━━╮
┃
┃ 🌈 *${p}gay*
┃ 💅 *${p}trolo*
┃ 😻 *${p}lindo*
┃ 💋 *${p}linda*
┃ 😹 *${p}feo*
┃ 🙈 *${p}fea*
┃ 🧢 *${p}cornudo*
┃ 🧢 *${p}cornuda*
┃ 💚 *${p}fiel*
┃ 💔 *${p}infiel*
┃ 🦊 *${p}zorro*
┃ 🦊 *${p}zorra*
┃ 😈 *${p}puta*
┃ 😂 *${p}puto*
┃
┃ 📌 Mencioná a alguien o citá
┃ su mensaje para hacerle un test.
┃
┃ 🎲 Resultados aleatorios.
┃ Solo para divertirse.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎁 *SORTEOS* 〕━━╮
┃
┃ 🎉 *${p}sortear <premio>*
┃ └ Sorteá un ganador.
┃
┃ 🏆 *${p}sortear 3 | <premio>*
┃ └ Varios ganadores.
┃    Exclusivo para owners.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 💡 *EJEMPLOS* 〕━━╮
┃
┃ ${p}bandera europa dificil
┃ ${p}trivia uruguay
┃ ${p}capital america
┃ ${p}adivinanza animales
┃ ${p}consejo amor
┃ ${p}top10 más divertidos
┃ ${p}pensar ¿Tendré suerte?
┃ ${p}pregunta ¿Quién invita el mate?
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 ⚙️ *CONFIGURACIÓN* 〕━━╮
┃
┃ 🎮 *${p}juegos*
┃ └ Activa o desactiva los juegos.
┃
┃ 📋 *${p}menuj* / *${p}mj*
┃ └ Abre este menú.
┃
╰━━━━━━━━━━━━━━━━━━╯

> 🎮 WHATSAPP-BOT • ¡Elegí y jugá!`
        }

        await conn.sendMessage(
            m.chat,
            { text: menu },
            { quoted: m }
        )

    } catch {

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text: '❌ No se pudo mostrar el menú de mini-juegos.'
                },
                { quoted: m }
            )

        } catch {}
    }
}

// 📌 Configuración del plugin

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
