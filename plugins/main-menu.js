
// 📂 plugins/main-menu.js
// ============================================================
// 🤖 WHATSAPP-BOT — MAIN MENU V12.1
// 👑 NEXT GENERATION FULL EDITION
//
// ✅ Todos los comandos originales
// ✅ Menús de stickers completos
// ✅ Sugerencias arriba de menús
// ✅ Información dinámica
// ✅ Estado de las protecciones
// ✅ Fecha y hora de Uruguay
// ✅ Tiempo activo del bot
// ✅ Rango del usuario
// ✅ Contador de plugins
// ✅ Protección antispam
// ✅ Sin nuevas dependencias
// ============================================================

const botname = 'WhatsApp-Bot'
const creador = 'Anónimo🐼'
const versionBot = '12.1 ULTRA'
const edicion = 'NEXT GENERATION'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    cooldown: 10000,
    maxMemoria: 2000,
    zonaHoraria: 'America/Montevideo',
    reaccion: true
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const REGISTRO = Symbol.for(
    'whatsapp-bot.main-menu.v12'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        cooldowns: new Map(),
        activos: new Set()
    }
}

const memoria = global[REGISTRO]

// ============================================================
// 🧹 LIMPIAR MEMORIA
// ============================================================

function limpiarMemoria() {

    const ahora = Date.now()

    for (const [chat, vence] of memoria.cooldowns) {

        if (vence <= ahora) {

            memoria.cooldowns.delete(chat)
        }
    }

    while (
        memoria.cooldowns.size >
        CONFIG.maxMemoria
    ) {

        memoria.cooldowns.delete(
            memoria.cooldowns.keys().next().value
        )
    }
}

// ============================================================
// 👤 LIMPIAR NOMBRE DEL USUARIO
// ============================================================

function limpiarNombre(nombre) {

    return String(nombre || 'Participante')

        .replace(/[\x00-\x1F\x7F]/g, ' ')

        .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')

        .replace(/[*_~`@]/g, '')

        .replace(/\s+/g, ' ')

        .trim()

        .slice(0, 45) || 'Participante'
}

// ============================================================
// 👑 IDENTIFICAR RANGO
// ============================================================

function obtenerRango(m, contexto) {

    if (
        contexto.isROwner ||
        m.fromMe ||
        (m.key && m.key.fromMe)
    ) {

        return '👑 Owner principal'
    }

    if (contexto.isOwner) {

        return '💎 Owner'
    }

    if (contexto.isAdmin) {

        return '🛡️ Administrador'
    }

    return '👤 Participante'
}

// ============================================================
// 👑 EXENCIÓN DE COOLDOWN
// ============================================================

function esPrivilegiado(m, contexto) {

    return Boolean(
        contexto.isROwner ||
        contexto.isOwner ||
        contexto.isAdmin ||
        m.fromMe ||
        (m.key && m.key.fromMe)
    )
}

// ============================================================
// ⏳ TIEMPO ACTIVO DEL BOT
// ============================================================

function tiempoActivo() {

    const total = Math.floor(
        process.uptime()
    )

    const dias = Math.floor(
        total / 86400
    )

    const horas = Math.floor(
        (total % 86400) / 3600
    )

    const minutos = Math.floor(
        (total % 3600) / 60
    )

    const segundos = total % 60

    const partes = []

    if (dias) {
        partes.push(`${dias}d`)
    }

    if (horas) {
        partes.push(`${horas}h`)
    }

    if (minutos) {
        partes.push(`${minutos}m`)
    }

    partes.push(`${segundos}s`)

    return partes.join(' ')
}

// ============================================================
// 🇺🇾 FECHA Y HORA DE URUGUAY
// ============================================================

function fechaHora() {

    const ahora = new Date()

    const fecha = new Intl.DateTimeFormat(
        'es-UY',
        {
            timeZone: CONFIG.zonaHoraria,
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
        }
    ).format(ahora)

    const hora = new Intl.DateTimeFormat(
        'es-UY',
        {
            timeZone: CONFIG.zonaHoraria,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23'
        }
    ).format(ahora)

    return {
        fecha,
        hora
    }
}

// ============================================================
// 📊 CONTADOR DE PLUGINS ACTIVOS
// ============================================================

function contarPlugins() {

    const plugins = global.plugins

    if (!plugins) {

        return 'No disponible'
    }

    const lista = plugins instanceof Map

        ? [...plugins.values()]

        : Object.values(plugins)

    const activos = lista.filter(plugin =>

        plugin &&
        plugin.command &&
        !plugin.disabled
    )

    return new Set(activos).size
}

// ============================================================
// ⚙️ OBTENER CONFIGURACIÓN DEL GRUPO
// ============================================================

function obtenerChat(chat) {

    const db =
        global.db &&
        global.db.data

    const chats =
        db &&
        db.chats

    return (
        chats &&
        chats[chat]
    ) || {}
}

// ============================================================
// 🟢 FORMATO DE ESTADO
// ============================================================

function estado(activo) {

    return activo

        ? '🟢 Activado'

        : '🔴 Desactivado'
}

function estadoFlag(chat, propiedad) {

    if (chat[propiedad] === undefined) {

        return '⚪ Sin configurar'
    }

    return estado(
        Boolean(chat[propiedad])
    )
}

// ============================================================
// 🛡️ PANEL DE ESTADO DEL GRUPO
// ============================================================

function panelGrupo(m) {

    if (!m.isGroup) {

        return `╭━━〔 ⚙️ *ESTADO DEL CHAT* 〕━━╮
┃ 💬 Conversación privada
┃ 👥 Las funciones grupales
┃ requieren un grupo.
╰━━━━━━━━━━━━━━━━━━╯`
    }

    const chat = obtenerChat(m.chat)

    const juegos = Boolean(
        chat.games &&
        chat.juegos !== false
    )

    const nsfw = chat.nsfw === true

    return `╭━━〔 ⚙️ *ESTADO DEL GRUPO* 〕━━╮
┃
┃ 🎮 Minijuegos: ${estado(juegos)}
┃ 🎭 Acciones: ${estado(juegos)}
┃ 🔞 Contenido +18: ${estado(nsfw)}
┃ 🔗 Antilink: ${estadoFlag(chat, 'antilink')}
┃ 🛡️ Antifake: ${estadoFlag(chat, 'antifake')}
┃ 🚫 Antispam: ${estadoFlag(chat, 'antispam')}
┃ 👋 Bienvenida: ${estadoFlag(chat, 'welcome')}
┃ 📢 Antitagall: ${estadoFlag(chat, 'antitagall')}
┃
╰━━━━━━━━━━━━━━━━━━╯`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (m, contexto = {}) => {

    const conn = contexto.conn

    if (!conn || !m.chat) return

    const inicio = process.hrtime.bigint()

    const p = contexto.usedPrefix || '.'

    const chat = m.chat

    limpiarMemoria()

    const privilegiado =
        esPrivilegiado(m, contexto)

    // ========================================================
    // 🛡️ PROTECCIÓN ANTISPAM
    // ========================================================

    if (memoria.activos.has(chat)) {

        return
    }

    if (
        !privilegiado &&
        (memoria.cooldowns.get(chat) || 0) >
        Date.now()
    ) {

        return
    }

    memoria.activos.add(chat)

    if (!privilegiado) {

        memoria.cooldowns.set(
            chat,
            Date.now() + CONFIG.cooldown
        )
    }

    let enviado = false
    let envioIniciado = false

    try {

        // ====================================================
        // 📊 INFORMACIÓN DINÁMICA
        // ====================================================

        const usuario = limpiarNombre(
            m.pushName || m.name
        )

        const rango = obtenerRango(
            m,
            contexto
        )

        const activo = tiempoActivo()

        const plugins = contarPlugins()

        const { fecha, hora } = fechaHora()

        const panel = panelGrupo(m)

        // ====================================================
        // 📋 MENÚ PRINCIPAL V12.1
        // ====================================================

        const menu = `
╔═══════『 👑 』═══════╗

      *𝐖𝐇𝐀𝐓𝐒𝐀𝐏𝐏-𝐁𝐎𝐓*

     ⚡ *${edicion}* ⚡

╚════════════════════╝

╭━━〔 👤 *INFORMACIÓN* 〕━━╮
┃
┃ 👋 Hola, *${usuario}*
┃ ${rango}
┃ 🐼 Creador: ${creador}
┃ 💎 Versión: ${versionBot}
┃ 🟢 Estado: Online
┃ ⏳ Activo: ${activo}
┃ 🧩 Plugins activos: ${plugins}
┃ 📅 Fecha: ${fecha}
┃ 🕐 Hora: ${hora}
┃ 🇺🇾 Uruguay
┃ ⚡ Preparación: __TIEMPO_MENU__ ms
┃
╰━━━━━━━━━━━━━━━━━━╯

${panel}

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
┃ ✨ ¡Tu opinión también ayuda
┃ a mejorar WhatsApp-Bot!
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📚 *MENÚS PRINCIPALES* 〕━━╮
┃
┃ 👥 *${p}menugp*
┃ └ Administración de grupos.
┃
┃ 🎮 *${p}menuj* | *${p}mj*
┃ └ Todos los minijuegos.
┃
┃ 🎭 *${p}menuacciones* | *${p}menua*
┃ └ Acciones, bromas y venganzas.
┃
┃ 👤 *${p}menuperfil*
┃ └ Personalizá tu perfil ULTRA.
┃
┃ 🌟 *${p}menupj*
┃ └ Menú de personajes.
┃
┃ 🔞 *${p}menuhot*
┃ └ Menú +18.
┃
┃ 👑 *${p}menuowner*
┃ └ Herramientas del dueño.
┃
┃ 🎨 *${p}ss*
┃ └ Menú general de stickers.
┃
┃ 🪧 *${p}ttp*
┃ └ Menú de stickers con texto.
┃
┃ 🌈 *${p}ttp2*
┃ └ Menú de texto con efectos.
┃
┃ 🎬 *${p}ttp3*
┃ └ Menú de stickers animados.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🌐 *GENERAL* 〕━━╮
┃
┃ 🔮 ${p}horoscopo — Horóscopo
┃ 🌦️ ${p}clima — Clima
┃ 🕐 ${p}hora — Hora actual
┃ 🌍 ${p}traducir — Traducción
┃ 🚨 ${p}reportar — Enviar reporte
┃ 💡 ${p}sug — Enviar sugerencia
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👤 *PERFIL ULTRA V2* 〕━━╮
┃
┃ 🪪 ${p}perfil — Tarjeta de perfil
┃ 📄 ${p}perfil texto — Perfil sin imagen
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
┃ 📚 Menú completo:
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
┃ 🎭 ${p}menuvor
┃ 🎯 ${p}menuopciones
┃
┃ 📚 Todos los demás juegos:
┃ *${p}menuj* | *${p}mj*
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎭 *ACCIONES ULTRA V8.5* 〕━━╮
┃
┃ 👊 ${p}pegar
┃ 🖐️ ${p}cachetear
┃ 😂 ${p}nalgear
┃ 👉 ${p}empujar
┃ 🦷 ${p}morder
┃ 🦵 ${p}patear
┃ 👻 ${p}asustar
┃ 🤣 ${p}cosquillas
┃ 🏃 ${p}perseguir
┃ 💨 ${p}esquivar
┃ 👏 ${p}aplaudir
┃ 😜 ${p}trolear
┃ 🔥 ${p}venganza
┃
┃ 🎯 Mencioná o citá a un usuario.
┃ 🎲 480 frases diferentes.
┃ 💎 5 niveles de rareza.
┃ 🔥 Venganza durante 60 segundos.
┃
┃ 📚 Menú completo:
┃ *${p}menuacciones* | *${p}menua*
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
┃ 📂 ${p}mediafire — Archivos
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👤 *USUARIOS* 〕━━╮
┃
┃ 📸 ${p}ig — Perfil de Instagram
┃ 🎵 ${p}tt — Perfil de TikTok
┃
┃ 💾 ${p}setig — Registrar Instagram
┃ 💾 ${p}settt — Registrar TikTok
┃
┃ 🗑️ ${p}delig — Eliminar Instagram
┃ 🗑️ ${p}deltt — Eliminar TikTok
┃
┃ 🎨 ${p}ig estilos — Diseños de IG
┃ 🎨 ${p}tt estilos — Diseños de TT
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎨 *STICKERS* 〕━━╮
┃
┃ ✂️ ${p}s — Crear sticker
┃ 💬 ${p}qc — Mensaje a sticker
┃ 📝 ${p}st — Sticker con texto
┃ 🔊 ${p}su — Sticker con audio
┃
┃ 📚 *MENÚS DE STICKERS*
┃
┃ 🎨 ${p}ss — Menú general
┃ 🪧 ${p}ttp — Texto a sticker
┃ 🌈 ${p}ttp2 — Texto con efectos
┃ 🎬 ${p}ttp3 — Sticker animado
┃
┃ 💡 Escribí cualquiera de estos
┃ comandos para abrir su menú.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🖼️ *MULTIMEDIA* 〕━━╮
┃
┃ 🖼️ ${p}imagen — Buscar imágenes
┃ 🌐 ${p}google — Buscar información
┃ 💎 ${p}hd — Mejorar calidad
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎁 *SORTEOS ULTRA* 〕━━╮
┃
┃ 🎉 *${p}sortear <premio>*
┃ └ Sorteá un ganador.
┃
┃ 🏆 *${p}sortear 3 | <premio>*
┃ └ Sorteá varios ganadores.
┃
┃ 📋 ${p}ultimosorteo
┃ └ Consultar el último sorteo.
┃
┃ 👑 Exclusivo para owners.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🔔 *MENCIONES* 〕━━╮
┃
┃ 📢 ${p}tagall — Mencionar a todos
┃ 👥 ${p}tag — Etiquetar participantes
┃ 👻 ${p}ht — Mención oculta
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

╭━━〔 📌 *INFORMACIÓN IMPORTANTE* 〕━━╮
┃
┃ 🎮 Los juegos y las acciones
┃ deben estar activados en el grupo.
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
┃ 🛡️ Evitá el uso excesivo
┃ de los comandos.
┃
┃ 🤝 Respetá a los participantes.
┃
╰━━━━━━━━━━━━━━━━━━╯

╔════════════════════╗
┃
┃ 👑 *${botname}*
┃ 💎 *${versionBot}*
┃ ⚡ *${edicion}*
┃ 🟢 *ONLINE*
┃
╚════════════════════╝

> 🐼 POWERED BY ${creador}
> Gracias por utilizar WhatsApp-Bot.
`

        // ====================================================
        // ⚡ MEDIR TIEMPO DE PREPARACIÓN
        // ====================================================

        const tiempo = (
            Number(
                process.hrtime.bigint() - inicio
            ) / 1000000
        ).toFixed(2)

        const mensajeFinal = menu

            .replace(
                '__TIEMPO_MENU__',
                tiempo
            )

            .trim()

        // ====================================================
        // 📤 ENVIAR MENÚ PRINCIPAL
        // ====================================================

        envioIniciado = true

        await conn.sendMessage(
            chat,
            {
                text: mensajeFinal
            },
            {
                quoted: m
            }
        )

        enviado = true

        // ====================================================
        // 🐾 REACCIÓN AL COMANDO
        // ====================================================

        if (
            CONFIG.reaccion &&
            m.key
        ) {

            try {

                await conn.sendMessage(
                    chat,
                    {
                        react: {
                            text: '🐾',
                            key: m.key
                        }
                    }
                )

            } catch {}
        }

    } catch {

        // ====================================================
        // ❌ ERROR CONTROLADO SIN SPAM
        // ====================================================

        if (
            !enviado &&
            !envioIniciado
        ) {

            try {

                await conn.sendMessage(
                    chat,
                    {
                        text:
                            '❌ No se pudo mostrar el menú principal.'
                    },
                    {
                        quoted: m
                    }
                )

            } catch {}
        }

    } finally {

        // ====================================================
        // 🧹 LIBERAR EL CHAT
        // ====================================================

        memoria.activos.delete(chat)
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

export default handler
