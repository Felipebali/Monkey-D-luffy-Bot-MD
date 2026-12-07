
// 📂 plugins/owner-grouplist.js
// ============================================================
// 🤖 WHATSAPP-BOT — GROUPLIST V4.1 ULTRA
// 👑 PN/LID FIX + ANTI 429
// ============================================================

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {

    botNumero: '59898719147@s.whatsapp.net',

    botLid: '119069730668723@lid',

    reacciones: true,

    intervalo: 1800,

    cacheLinks: 24 * 60 * 60 * 1000,

    pausa429: 15 * 60 * 1000,

    maxMensaje: 3500
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for('whatsapp-bot.grouplist.v4')

if (!globalThis[KEY]) {

    globalThis[KEY] = {

        activo: false,

        pausa: 0,

        pausaLinks: 0,

        links: new Map()
    }
}

const memoria = globalThis[KEY]

if (!(memoria.links instanceof Map)) {
    memoria.links = new Map()
}

if (!Number.isFinite(memoria.pausaLinks)) {
    memoria.pausaLinks = 0
}

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizeJid(value, domain = 's.whatsapp.net') {

    let jid = String(value || '')
        .trim()
        .toLowerCase()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid = jid.replace(/^\+/, '') + '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

// ============================================================
// 👤 OBTENER IDENTIFICADORES
// ============================================================

function obtenerIds(p) {

    return [...new Set([

        normalizeJid(p?.id),

        normalizeJid(p?.jid),

        normalizeJid(p?.lid, 'lid'),

        normalizeJid(p?.phoneNumber),

        normalizeJid(p?.pn)

    ].filter(Boolean))]
}

// ============================================================
// 🤖 IDENTIDAD FIJA Y AUTOMÁTICA DEL BOT
// ============================================================

function obtenerBotIds(conn) {

    return [...new Set([

        normalizeJid(CONFIG.botNumero),

        normalizeJid(CONFIG.botLid, 'lid'),

        ...obtenerIds(conn.user),

        ...obtenerIds(conn.authState?.creds?.me)

    ].filter(Boolean))]
}

// ============================================================
// 🛡️ DETECTAR ADMINISTRADORES
// ============================================================

function esAdmin(p) {

    return Boolean(

        p?.admin === 'admin' ||

        p?.admin === 'superadmin' ||

        p?.isAdmin === true ||

        p?.isSuperAdmin === true
    )
}

// ============================================================
// 🚨 DETECTAR ERROR 429
//
// También detecta:
// data: 429
// output.statusCode: 500
// message: rate-overlimit
// ============================================================

function es429(error) {

    return [

        error,

        error?.message,

        error?.data,

        error?.status,

        error?.statusCode,

        error?.output?.statusCode

    ].some(value =>

        /rate[-_ ]?overlimit|rate limit|too many requests|^429$/i

            .test(String(value || ''))
    )
}

// ============================================================
// ⏸️ PAUSAS DE SEGURIDAD
// ============================================================

function pausar() {

    memoria.pausa = Date.now() + CONFIG.pausa429

    console.warn(
        '[GROUPLIST] Consultas limitadas por WhatsApp.'
    )
}

function pausarLinks() {

    memoria.pausaLinks = Date.now() + CONFIG.pausa429

    console.warn(
        '[GROUPLIST] Enlaces pausados durante 15 minutos.'
    )
}

const pausado = () =>
    Date.now() < memoria.pausa

const linksPausados = () =>
    Date.now() < memoria.pausaLinks

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    if (!CONFIG.reacciones || pausado()) return

    try {

        if (typeof m.react === 'function') {

            await m.react(emoji)

        } else if (m.key?.id) {

            await conn.sendMessage(m.chat, {

                react: {
                    text: emoji,
                    key: m.key
                }
            })
        }

    } catch (error) {

        if (es429(error)) {

            pausar()

        } else {

            console.warn(
                '[GROUPLIST] No se pudo reaccionar.'
            )
        }
    }
}

// ============================================================
// 🔗 OBTENER ENLACES DE INVITACIÓN
// ============================================================

async function obtenerLink(conn, jid, consultarLinks) {

    // No mostrar enlaces si no se solicitaron.

    if (!consultarLinks) {

        return '📌 Usá .listgroup links'
    }

    // Utilizar un enlace guardado.

    const guardado = memoria.links.get(jid)

    if (

        guardado &&

        Date.now() - guardado.fecha < CONFIG.cacheLinks

    ) {

        return guardado.link + ' (caché)'
    }

    // Respetar las limitaciones de WhatsApp.

    if (pausado() || linksPausados()) {

        return '⏸️ Consulta temporalmente limitada'
    }

    try {

        await sleep(CONFIG.intervalo)

        const code = await conn.groupInviteCode(jid)

        if (

            typeof code !== 'string' ||

            !/^[A-Za-z0-9_-]+$/.test(code)

        ) {

            return '⚠️ Código no disponible'
        }

        const link = `https://chat.whatsapp.com/${code}`

        memoria.links.set(jid, {

            link,

            fecha: Date.now()
        })

        return link

    } catch (error) {

        if (es429(error)) {

            pausarLinks()

            return '⏸️ WhatsApp limitó los enlaces'
        }

        return '⚠️ Enlace no disponible'
    }
}

// ============================================================
// 🎨 LIMPIAR NOMBRES
// ============================================================

function limpiarNombre(value) {

    return String(value || 'Sin nombre')

        .replace(/[\x00-\x1f]/g, ' ')

        .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')

        .replace(/[*_~`]/g, '')

        .trim()

        .slice(0, 100) || 'Sin nombre'
}

// ============================================================
// 📄 DIVIDIR MENSAJES LARGOS
// ============================================================

function dividirMensajes(resumen, bloques) {

    const paginas = []

    let actual = resumen

    for (const bloque of bloques) {

        if (

            actual &&

            actual.length + bloque.length + 2 >
                CONFIG.maxMensaje

        ) {

            paginas.push(actual.trim())

            actual = ''
        }

        actual += '\n\n' + bloque
    }

    if (actual.trim()) {

        paginas.push(actual.trim())
    }

    return paginas
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text = ''
    }
) => {

    if (!conn) return

    // Evitar consultas simultáneas.

    if (memoria.activo) {

        return m.reply(
            '⏳ Ya hay una consulta de grupos en proceso.'
        )
    }

    memoria.activo = true

    try {

        // ====================================================
        // 🎭 REACCIÓN INICIAL
        // ====================================================

        await reaccionar(conn, m, '📋')

        // ====================================================
        // ⚙️ OPCIONES DEL COMANDO
        // ====================================================

        const consultarLinks =

            String(text)
                .trim()
                .toLowerCase() === 'links'

        // ====================================================
        // 🧹 LIMPIAR ENLACES VENCIDOS
        // ====================================================

        for (const [jid, data] of memoria.links) {

            if (

                Date.now() - data.fecha >= CONFIG.cacheLinks

            ) {

                memoria.links.delete(jid)
            }
        }

        // ====================================================
        // 🤖 OBTENER NÚMERO Y LID
        // ====================================================

        const botIds = obtenerBotIds(conn)

        if (!botIds.length) {

            return m.reply(
                '⚠️ No pude identificar al bot.'
            )
        }

        // ====================================================
        // 🌐 OBTENER GRUPOS
        //
        // Utiliza conn.chats como el plugin original.
        // ====================================================

        const groups = Object.entries(conn.chats || {})

            .filter(([jid, chat]) =>

                jid.endsWith('@g.us') &&

                chat?.isChats
            )

        if (!groups.length) {

            return m.reply(
                '📭 No se encontraron grupos registrados.'
            )
        }

        // ====================================================
        // 📊 ESTADÍSTICAS
        // ====================================================

        let totalAdmin = 0

        let totalNoAdmin = 0

        let totalDesconocido = 0

        let totalParticipantes = 0

        let totalSinDatos = 0

        let totalLinks = 0

        const registros = []

        // ====================================================
        // 🔎 CONSULTAR GRUPOS
        // ====================================================

        for (let i = 0; i < groups.length; i++) {

            const [jid, chat] = groups[i]

            // Recuperar información disponible.

            let metadata = chat?.metadata || chat || {}

            let fuente = 'Caché'

            // Consultar metadata actualizada cuando sea posible.

            if (!pausado()) {

                try {

                    await sleep(CONFIG.intervalo)

                    const datos = await conn.groupMetadata(jid)

                    if (datos) {

                        metadata = datos

                        fuente = 'Actualizada'
                    }

                } catch (error) {

                    if (es429(error)) {

                        pausar()
                    }
                }
            }

            // =================================================
            // 👥 PARTICIPANTES
            // =================================================

            const tieneParticipantes = Array.isArray(
                metadata?.participants
            )

            const participants = tieneParticipantes

                ? metadata.participants

                : []

            // =================================================
            // 🤖 IDENTIFICAR AL BOT POR NÚMERO O LID
            // =================================================

            const encontrados = participants.filter(p =>

                obtenerIds(p).some(

                    id => botIds.includes(id)
                )
            )

            const bot = encontrados.length === 1

                ? encontrados[0]

                : null

            const isBotAdmin = bot

                ? esAdmin(bot)

                : null

            // =================================================
            // 📊 CONTAR ADMINISTRADORES
            // =================================================

            const admins = tieneParticipantes

                ? participants.filter(esAdmin).length

                : null

            if (isBotAdmin === true) {

                totalAdmin++

            } else if (isBotAdmin === false) {

                totalNoAdmin++

            } else {

                totalDesconocido++
            }

            // =================================================
            // 👥 CANTIDAD DE PARTICIPANTES
            // =================================================

            const cantidad = tieneParticipantes

                ? participants.length

                : Number.isInteger(metadata?.size) &&
                  metadata.size >= 0

                    ? metadata.size

                    : null

            if (cantidad !== null) {

                totalParticipantes += cantidad

            } else {

                totalSinDatos++
            }

            // =================================================
            // 🔎 IDENTIFICACIÓN DETECTADA
            // =================================================

            const coincidencias = bot

                ? obtenerIds(bot).filter(
                    id => botIds.includes(id)
                )

                : []

            const detectadoPN = coincidencias.some(

                id => id.endsWith('@s.whatsapp.net')
            )

            const detectadoLID = coincidencias.some(

                id => id.endsWith('@lid')
            )

            const identidad =

                detectadoPN && detectadoLID

                    ? '✅ Número + LID'

                    : detectadoLID

                        ? '✅ LID'

                        : detectadoPN

                            ? '✅ Número'

                            : '❔ Sin verificar'

            // =================================================
            // 👑 RANGO DEL BOT
            // =================================================

            const rango =

                bot?.admin === 'superadmin' ||

                bot?.isSuperAdmin === true

                    ? '👑 Superadministrador'

                    : isBotAdmin === true

                        ? '🛡️ Administrador'

                        : isBotAdmin === false

                            ? '👤 Participante'

                            : '❔ Sin verificar'

            // =================================================
            // 📡 ESTADO DEL BOT
            // =================================================

            const estado = bot

                ? '🟢 Participando'

                : '🟡 Sin verificar'

            // =================================================
            // 🔗 OBTENER ENLACE
            // =================================================

            let inviteLink = '❔ Permisos sin verificar'

            if (isBotAdmin === true) {

                inviteLink = await obtenerLink(

                    conn,

                    jid,

                    consultarLinks
                )

            } else if (isBotAdmin === false) {

                inviteLink = '🔒 Bot sin administrador'
            }

            if (
                inviteLink.startsWith(
                    'https://chat.whatsapp.com/'
                )
            ) {

                totalLinks++
            }

            // =================================================
            // 💾 GUARDAR RESULTADO
            // =================================================

            registros.push({

                jid,

                nombre: limpiarNombre(

                    metadata?.subject ||

                    chat?.subject ||

                    chat?.name
                ),

                cantidad,

                admins,

                isBotAdmin,

                rango,

                estado,

                identidad,

                fuente,

                inviteLink
            })
        }

        // ====================================================
        // 🏆 ORDENAR GRUPOS
        //
        // Primero donde el bot es administrador.
        // ====================================================

        const prioridad = g =>

            g.isBotAdmin === true

                ? 0

                : g.isBotAdmin === false

                    ? 1

                    : 2

        registros.sort((a, b) =>

            prioridad(a) - prioridad(b) ||

            (b.cantidad ?? -1) - (a.cantidad ?? -1) ||

            a.nombre.localeCompare(b.nombre, 'es')
        )

        // ====================================================
        // 🎨 DISEÑO DE LOS GRUPOS
        // ====================================================

        const bloques = registros.map((g, i) =>

`╭━━〔 🌐 *GRUPO ${String(i + 1).padStart(2, '0')}* 〕━━╮

🏷️ *Nombre:* ${g.nombre}

🆔 *ID:*
${g.jid}

👥 *Participantes:* ${g.cantidad ?? 'Sin datos'}
🛡️ *Administradores:* ${g.admins ?? 'Sin datos'}

🤖 *Rango del bot:* ${g.rango}
📡 *Estado:* ${g.estado}
🔎 *Identificación:* ${g.identidad}
📊 *Datos:* ${g.fuente}

🔗 *Enlace de invitación:*
${g.inviteLink}

╰━━━━━━━━━━━━━━━━╯`
        )

        // ====================================================
        // 📅 FECHA Y HORA DE URUGUAY
        // ====================================================

        const fecha = new Date().toLocaleString(

            'es-UY',

            {

                timeZone: 'America/Montevideo',

                hour12: false
            }
        )

        // ====================================================
        // 📊 RESUMEN GENERAL
        // ====================================================

        const resumen =

`╭━━〔 🤖 *WHATSAPP-BOT* 〕━━╮

📋 *LISTA GENERAL DE GRUPOS*

━━━━━━━━━━━━━━━━━━

🆔 *IDENTIDAD DEL BOT*

📱 *Número:* ${CONFIG.botNumero.split('@')[0]}
🔐 *LID:* ${CONFIG.botLid.split('@')[0]}

━━━━━━━━━━━━━━━━━━

📊 *ESTADÍSTICAS GENERALES*

🌐 Grupos totales: *${groups.length}*
👑 Bot administrador: *${totalAdmin}*
👤 Bot participante: *${totalNoAdmin}*
❔ Sin verificar: *${totalDesconocido}*

👥 Participaciones registradas: *${totalParticipantes}*
📊 Grupos sin cantidad: *${totalSinDatos}*
🔗 Enlaces disponibles: *${totalLinks}*

━━━━━━━━━━━━━━━━━━

📡 *ESTADO DE CONSULTAS*

${pausado()
    ? '🟡 Metadata temporalmente limitada'
    : '🟢 Consultas de grupos habilitadas'}

${linksPausados()
    ? '⏸️ Enlaces temporalmente limitados'
    : consultarLinks
        ? '🟢 Consulta de enlaces habilitada'
        : '🔒 Consulta de enlaces desactivada'}

━━━━━━━━━━━━━━━━━━

📅 *Actualizado:* ${fecha}
👑 *Acceso:* Owner exclusivo

💡 *.listgroup links* para solicitar enlaces.

╰━━━━━━━━━━━━━━━━╯`

        // ====================================================
        // 📄 DIVIDIR MENSAJES
        // ====================================================

        const paginas = dividirMensajes(

            resumen,

            bloques
        )

        // ====================================================
        // 📢 ENVIAR RESULTADOS
        // ====================================================

        for (let i = 0; i < paginas.length; i++) {

            if (i > 0) {

                await sleep(CONFIG.intervalo)
            }

            await m.reply(

                paginas[i] +

                `\n\n📄 *Página ${i + 1}/${paginas.length}*` +

                '\n⚙️ *WHATSAPP-BOT*'
            )
        }

    } catch (error) {

        if (es429(error)) {

            pausar()

            return
        }

        console.warn(

            '[GROUPLIST]',

            error?.message || 'Error desconocido'
        )

        try {

            await m.reply(

                '❌ No se pudo completar la consulta de grupos.'
            )

        } catch {}

    } finally {

        memoria.activo = false
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['listgroup']

handler.tags = ['owner']

handler.command =
    /^(listgroup|gruposlista|grouplist|listagrupos|groups)$/i

handler.rowner = true

export default handler
