
// 📂 plugins/main-menu.js
// ============================================================
// 🤖 WHATSAPP-BOT — MAIN MENU V14.2
// 👑 ROYAL FRAME EDITION
//
// ✅ Menús originales y Perfil Ultra V3.1 actualizado
// ✅ Menús de stickers completos
// ✅ Sugerencias arriba de menús
// ✅ Información dinámica
// ✅ Estado de las protecciones
// ✅ Fecha y hora de Uruguay
// ✅ Tiempo activo del bot
// ✅ Rango del usuario
// ✅ Contador de plugins
// ✅ Protección antispam
// ✅ Sin nuevas dependencias (lru-cache ya instalado)
// ✅ Identidad PN/LID y contador de mensajes
// ✅ Estado real de AntiLink y AntiLink2
// ============================================================

import fs from 'node:fs/promises'
import { LRUCache } from 'lru-cache'

const botname = 'WhatsApp-Bot'
const creador = 'Anónimo🐼'
const versionBot = '14.2 ULTRA'
const edicion = 'ROYAL FRAME'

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
    'whatsapp-bot.main-menu.v14.2'
)

if (!global[REGISTRO]) {
    global[REGISTRO] = {
        cooldowns: new LRUCache({
            max: CONFIG.maxMemoria,
            ttl: CONFIG.cooldown
        }),
        activos: new Set()
    }
}

const memoria = global[REGISTRO]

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

function normalizarJid(valor, dominio = 's.whatsapp.net') {
    let id = String(valor ?? '').trim().toLowerCase()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(id)) {
        id = id.replace(/^\+/, '') + '@' + dominio
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(id) ? id : ''
}

function idsParticipante(p) {
    return [
        normalizarJid(p?.id),
        normalizarJid(p?.jid),
        normalizarJid(p?.phoneNumber),
        normalizarJid(p?.pn),
        normalizarJid(p?.lid, 'lid')
    ].filter(Boolean)
}

function obtenerRol(m, contexto) {
    if (contexto.isROwner || m.fromMe || m.key?.fromMe) {
        return { rango: '👑 Owner principal', owner: true, principal: true, admin: false }
    }

    const ids = new Set([
        m.sender,
        m.senderAlt,
        m.key?.participant,
        m.key?.participantAlt
    ].map(id => normalizarJid(id)).filter(Boolean))

    // Vincular PN y LID únicamente mediante datos del participante.
    const participantes = contexto.groupMetadata?.participants
    const coincidencias = Array.isArray(participantes)
        ? participantes.filter(p => idsParticipante(p).some(id => ids.has(id)))
        : []
    const miembro = coincidencias.length === 1 ? coincidencias[0] : null

    if (miembro) {
        for (const id of idsParticipante(miembro)) ids.add(id)
    }

    const owners = Array.isArray(global.owner) ? global.owner : []
    const owner = contexto.isOwner || owners.some(entry => {
        const raw = Array.isArray(entry) ? entry[0] : entry
        const id = normalizarJid(
            typeof raw === 'string' && !raw.includes('@')
                ? raw.replace(/[\s()+-]/g, '') : raw
        )
        return id && ids.has(id)
    })

    if (owner) {
        return { rango: '💎 Owner del bot', owner: true, principal: false, admin: false }
    }

    if (contexto.isAdmin || ['admin', 'superadmin'].includes(miembro?.admin)) {
        return { rango: '🛡️ Administrador', owner: false, principal: false, admin: true }
    }

    return { rango: '👤 Participante', owner: false, principal: false, admin: false }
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

// AntiLink y AntiLink2 guardan su configuración por separado.
async function estadoAntilink(chat, propiedad) {
    try {
        const config = JSON.parse(
            await fs.readFile('./database/' + propiedad + '.json', 'utf8')
        )
        const grupos = config?.grupos
        if (!grupos || typeof grupos !== 'object' || Array.isArray(grupos)) {
            return '⚪ No disponible'
        }
        // Los plugins activan la moderación únicamente con true literal.
        return estado(grupos[chat] === true)
    } catch (error) {
        if (error?.code === 'ENOENT') return '⚪ Sin configurar'
        console.warn('[MENU] No se pudo leer ' + propiedad + ':', error?.message)
        return '⚪ No disponible'
    }
}

// ============================================================
// 🛡️ PANEL DE ESTADO DEL GRUPO
// ============================================================

async function panelGrupo(m) {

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
┃ ──────────────
┃ 🔗 Antilink: ${await estadoAntilink(m.chat, 'antilink')}
┃ 📵 Antilink2: ${await estadoAntilink(m.chat, 'antilink2')}
┃ 📊 Contador: ${estado(chat.contador === true)}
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

    if (!conn || !m.isGroup || !String(m.chat || '').endsWith('@g.us')) return

    const inicio = process.hrtime.bigint()

    const p = contexto.usedPrefix || '.'

    const chat = m.chat

    const rol = obtenerRol(m, contexto)
    const privilegiado = rol.owner || rol.admin

    // ========================================================
    // 🛡️ PROTECCIÓN ANTISPAM
    // ========================================================

    if (memoria.activos.has(chat)) {

        return
    }

    if (
        !privilegiado &&
        memoria.cooldowns.has(chat)
    ) {

        return
    }

    memoria.activos.add(chat)

    if (!privilegiado) {

        memoria.cooldowns.set(chat, true)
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

        const rango = rol.rango

        const activo = tiempoActivo()

        const plugins = contarPlugins()

        const { fecha, hora } = fechaHora()

        const panel = await panelGrupo(m)

        const herramientasOwner = rol.owner && m.isGroup ? `
╭━━〔 👑 *HERRAMIENTAS OWNER* 〕━━╮
┃
┃ 📊 ${p}contador — Activar/desactivar
┃ 🏆 ${p}topmensajes — Ranking
┃ 👤 ${p}masactivo — Mayor actividad
┃ ♻️ ${p}resetcontador — Reiniciar conteo
┃
┃ 🏅 ${p}otorgar — Dar insignia
┃ 🗑️ ${p}quitar — Quitar insignia
┃ ♻️ ${p}clearinsignias — Limpiar insignias
${rol.principal ? '┃ ♻️ ' + p + 're @usuario — Reset de usuario\n' : ''}┃
╰━━━━━━━━━━━━━━━━━━╯
` : ''

        // ====================================================
        // 📋 MENÚ PRINCIPAL V14.2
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
┃ ──────────────
┃ 🐼 Creador: ${creador}
┃ 💎 Versión: ${versionBot}
┃ 🟢 Estado: Online
┃ ⏳ Activo: ${activo}
┃ 🧩 Plugins con comandos: ${plugins}
┃ ──────────────
┃ 📅 Fecha: ${fecha}
┃ 🕐 Hora: ${hora}
┃ 🇺🇾 Uruguay
┃ ⚡ Preparación: __TIEMPO_MENU__ ms
┃
╰━━━━━━━━━━━━━━━━━━╯

${panel}

╭━━〔 💌 *SUGERENCIAS* 〕━━╮
┃
┃ 💡 *${p}sug <sugerencia>*
┃ └ Enviá tu idea al creador.
┃
┃ 📌 Ejemplo:
┃ ${p}sug Agregar nuevos juegos
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📚 *MENÚS PRINCIPALES* 〕━━╮
┃
┃ 👥 *${p}menugp*
┃ └ Administración de grupos.
┃
┃ 🎮 *${p}menuj* | *${p}mj*
┃ └ Ultimate Collection V5.0.
┃
┃ 🎭 *${p}menuacciones* | *${p}menua*
┃ └ Acciones, bromas y venganzas.
┃
┃ 👤 *${p}menuperfil*
┃ └ Tu tarjeta de perfil y ajustes.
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

╭━━〔 👤 *PERFIL ULTRA V3.1* 〕━━╮
┃
┃ 🪪 ${p}perfil — Tarjeta de perfil
┃ 📄 ${p}perfil texto — Perfil sin imagen
┃ 🎂 ${p}setbr — Cumpleaños
┃ 📝 ${p}bio — Biografía
┃ 🚻 ${p}genero — Género
┃ 🔐 ${p}privacidad — Privacidad
┃ 🏆 ${p}logros — Estadísticas
┃ 🏅 ${p}insignias — Insignias
┃
┃ 📌 *Ejemplos:*
┃ ${p}setbr 31/12/1998
┃ ${p}bio Disfrutando la vida
┃ ${p}genero Masculino
┃ ${p}privacidad ocultar edad
┃
┃ 🎨 Diseño automático de tarjeta:
┃ 🟢 Usuario · 🔵 Administrador
┃ 🟡 Owner del bot
┃ ❤️ Parejas y hermanos.
┃ 🎮 Estadísticas de minijuegos.
┃ 🖼️ Foto de perfil en la tarjeta.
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
┃ 🔢 ${p}menumayormenor
┃ 💡 ${p}menuconsejo
┃ 🎭 ${p}menuvor
┃ 🎯 ${p}menuopciones
┃ ✊ ${p}menuppt
┃ ──────────────
┃ 🔮 ${p}aura / ${p}pensar
┃ 💘 ${p}match / ${p}enemigos
┃ 🔢 ${p}numero / ${p}top10
┃ ✨ ${p}gay / ${p}trolo
┃ 🔥 ${p}puto / ${p}puta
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
┃ 📊 ${p}juegos estado — Consultar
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

${herramientasOwner}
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
            .replace(/^╭━━〔 (.*?) 〕━━╮$/gm, '╭─〔 $1 〕')
            .replace(/^╰━+╯$/gm, '╰────────────────')
            .replace(/^┃/gm, '│')
            .replace(/^│[ \t]*\n(?=│[ \t]*\n)/gm, '')
            .replace(/\n{3,}/g, '\n\n')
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

    } catch (error) {
        console.error('[MENU]', error?.message || error)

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

handler.group = true
handler.tags = ['main']

handler.command = /^(menu|menú|help)$/i

export default handler
