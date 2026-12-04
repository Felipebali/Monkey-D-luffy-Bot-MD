
// 📂 plugins/main-menu.js
// ============================================================
// WHATSAPP-BOT — MAIN MENU ULTRA
// ============================================================

const botname = 'WhatsApp-Bot'
const creador = 'Anónimo🐼'
const versionBot = '11.0 ULTRA'

const handler = async (m, { conn, usedPrefix } = {}) => {

    if (!conn) return

    const p = usedPrefix || '.'

    try {

        const menu = `
╭━━━━━━━━━━━━━━━━━━━━╮
┃   ✦ *WHATSAPP-BOT* ✦
╰━━━━━━━━━━━━━━━━━━━━╯

        ⚡ *ULTRA MODE* ⚡

👤 Creador: ${creador}
💎 Versión: ${versionBot}
🟢 Estado: Online

╭━━〔 💌 *SUGERENCIAS* 〕━━╮
┃
┃ ¿Tenés alguna idea para mejorar
┃ el bot o agregar nuevos comandos?
┃
┃ 💡 *${p}sug <sugerencia>*
┃ └ Enviá tu idea al creador.
┃
┃ 📌 Ejemplo:
┃ ${p}sug Agregar nuevos juegos
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📚 *MENÚS* 〕━━╮
┃
┃ 👥 *${p}menugp*
┃ └ Administración de grupos.
┃
┃ 🎮 *${p}menuj*
┃ └ Todos los minijuegos.
┃
┃ 👤 *${p}menuperfil*
┃ └ Personalizá tu perfil ULTRA.
┃
┃ 🎭 *${p}menupj*
┃ └ Menú de personajes.
┃
┃ 🔞 *${p}menuhot*
┃ └ Menú +18.
┃
┃ 👑 *${p}menuowner*
┃ └ Herramientas del dueño.
┃
┃ 🎨 *${p}ss*
┃ └ Menú de stickers.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🌐 *GENERAL* 〕━━╮
┃
┃ 🔮 ${p}horoscopo — Horóscopo
┃ 🌦️ ${p}clima — Clima
┃ 🕐 ${p}hora — Hora actual
┃ 🌍 ${p}traducir — Traducción
┃ 🚨 ${p}reportar — Enviar reporte
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👤 *PERFIL ULTRA V2* 〕━━╮
┃
┃ 🎨 Personalizá tu propia tarjeta
┃ con temas, avatares e insignias.
┃
┃ 📚 *${p}menuperfil*
┃ └ Abrir menú completo de perfil.
┃
┃ 🪪 ${p}perfil
┃ └ Ver tu tarjeta personalizada.
┃
┃ 📄 ${p}perfil texto
┃ └ Mostrar perfil sin imagen.
┃
┃ 🎂 ${p}setbr — Cumpleaños
┃ 📝 ${p}bio — Biografía
┃ 🚻 ${p}genero — Género
┃ 🎨 ${p}temaperfil — Diseños
┃ 🌈 ${p}setcolor — Cambiar tema
┃ 🤖 ${p}avatar — Avatares
┃ 🔐 ${p}privacidad — Privacidad
┃ 🏆 ${p}logros — Estadísticas
┃ 🏅 ${p}insignias — Insignias
┃
┃ 📌 *Ejemplos:*
┃ ${p}setbr 31/12/1998
┃ ${p}bio Disfrutando la vida
┃ ${p}genero Masculino
┃ ${p}temaperfil neon
┃ ${p}avatar panda
┃ ${p}privacidad ocultar edad
┃
┃ ✨ 8 temas premium.
┃ 🤖 40 combinaciones de avatares.
┃ ❤️ Parejas y hermanos.
┃ 🎮 Estadísticas de minijuegos.
┃
┃ 📚 Más información:
┃ *${p}menuperfil*
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎮 *MINIJUEGOS* 〕━━╮
┃
┃ 🌍 ${p}menubandera
┃ 🏛️ ${p}menucapital
┃ 🧠 ${p}menutrivia
┃ 🧩 ${p}menuadivinanza
┃ 🔢 ${p}mayormenor menu
┃ 💡 ${p}menuconsejo
┃
┃ 📌 Todos los demás juegos:
┃ *${p}menuj* o *${p}mj*
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 💕 *RELACIONES* 〕━━╮
┃
┃ 💘 ${p}pareja @usuario
┃ ✅ ${p}aceptar
┃ ❌ ${p}rechazar
┃ ❤️ ${p}relacion
┃ 💍 ${p}casarse
┃ ✔️ ${p}si / ${p}no
┃ 💔 ${p}terminar
┃ 🥀 ${p}divorciar
┃
┃ 💖 ${p}amor
┃ 💋 ${p}besar
┃ 🤗 ${p}abrazar
┃ 🌹 ${p}flores
┃ 🎁 ${p}regalo
┃ 🍷 ${p}cita
┃
┃ 📌 Para casarte necesitás
┃ 3 días de noviazgo.
┃ 👑 Owners sin espera.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🤝 *HERMANDAD* 〕━━╮
┃
┃ 🤝 ${p}hermano @usuario
┃ ✅ ${p}aceptarhermano
┃ ❌ ${p}rechazarhermano
┃ 📊 ${p}relacionhermano
┃ 💔 ${p}romperhermandad
┃
┃ 🤗 ${p}abrazohermano
┃ 🛡️ ${p}proteger
┃ ✋ ${p}chocarhermano
┃ 🥊 ${p}entrenarhermano
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎧 *MÚSICA Y VIDEOS* 〕━━╮
┃
┃ 🎵 ${p}play — Música
┃ 🎬 ${p}play2 — Video
┃ 📁 ${p}play4 — Video/documento
┃ 🎧 ${p}mp3 — Audio
┃ 🎶 ${p}ytaudio — Audio de YouTube
┃ 🎥 ${p}ytmp4 — Video de YouTube
┃
┃ 📌 Ejemplo:
┃ *${p}play Rammstein Sonne*
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📥 *DESCARGAS* 〕━━╮
┃
┃ 📲 ${p}apk — Aplicaciones
┃ 🎧 ${p}spotify — Spotify
┃ 📘 ${p}fb — Facebook
┃ 📸 ${p}ig — Instagram
┃ 📂 ${p}mediafire — Archivos
┃ 🎵 ${p}tiktok — TikTok
┃ 🎶 ${p}ttaudio — Audio de TikTok
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎨 *STICKERS* 〕━━╮
┃
┃ ✂️ ${p}s — Crear sticker
┃ 💬 ${p}qc — Mensaje a sticker
┃ 📝 ${p}st — Sticker con texto
┃ 🔊 ${p}su — Sticker con audio
┃ 🪧 ${p}ttp — Texto a sticker
┃ 🌈 ${p}ttp2 — Texto con efectos
┃ 🎬 ${p}ttp3 — Sticker animado
┃
┃ 📚 Menú completo: *${p}ss*
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🖼️ *MULTIMEDIA* 〕━━╮
┃
┃ 🖼️ ${p}imagen — Buscar imágenes
┃ 🌐 ${p}google — Buscar información
┃ 💎 ${p}hd — Mejorar calidad
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎁 *SORTEOS* 〕━━╮
┃
┃ 🎉 *${p}sortear <premio>*
┃ └ Sorteá un ganador.
┃
┃ 🏆 *${p}sortear 3 | <premio>*
┃ └ Sorteá varios ganadores.
┃    Exclusivo para owners.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🔔 *MENCIONES* 〕━━╮
┃
┃ 📢 ${p}tagall — Mencionar a todos
┃ 🔕 ${p}notagall — Evitar menciones
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🛡️ *ADMINISTRACIÓN* 〕━━╮
┃
┃ 🎮 ${p}juegos — Activar/desactivar
┃ 👢 ${p}k — Expulsar
┃ 🗑️ ${p}del — Eliminar mensaje
┃ ⬆️ ${p}p — Dar administrador
┃ ⬇️ ${p}d — Quitar administrador
┃ 🔇 ${p}mute — Silenciar
┃ 🔊 ${p}unmute — Quitar silencio
┃
┃ 📚 Más herramientas:
┃ *${p}menugp*
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📌 *INFORMACIÓN* 〕━━╮
┃
┃ 🎮 Los juegos deben estar
┃ activados en el grupo.
┃
┃ 👤 El sistema de perfiles funciona
┃ independientemente de los juegos.
┃
┃ 👥 En algunos comandos podés
┃ mencionar o citar a un usuario.
┃
┃ 👑 Algunos comandos son exclusivos
┃ para administradores y owners.
┃
┃ ⚠️ Evitá el uso excesivo
┃ de los comandos.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━━━━━━━━━━━━━━━━━━━╮
┃ 🐾 *${botname}*
┃ ⚡ *ULTRA MODE*
┃ 🟢 *ONLINE*
╰━━━━━━━━━━━━━━━━━━━━╯

> Gracias por utilizar WhatsApp-Bot.
`

        // ====================================================
        // 📤 ENVIAR MENÚ PRINCIPAL
        // ====================================================

        await conn.sendMessage(
            m.chat,
            {
                text: menu.trim()
            },
            {
                quoted: m
            }
        )

        // ====================================================
        // 🐾 REACCIÓN AL COMANDO
        // ====================================================

        try {

            if (m.key) {

                await conn.sendMessage(
                    m.chat,
                    {
                        react: {
                            text: '🐾',
                            key: m.key
                        }
                    }
                )
            }

        } catch {}

    } catch {

        try {

            await conn.sendMessage(
                m.chat,
                {
                    text: '❌ No se pudo mostrar el menú principal.'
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

handler.help = [
    'menu',
    'menú',
    'help'
]

handler.tags = ['main']

handler.command = /^(menu|menú|help)$/i

handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false

export default handler
