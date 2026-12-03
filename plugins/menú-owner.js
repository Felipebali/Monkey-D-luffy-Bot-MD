
/**
 * 📂 plugins/menu-owner.js
 * ============================================================
 * WHATSAPP-BOT — OWNER PANEL ULTRA V3.1
 * Royal Gold Edition
 * ============================================================
 * Imagen y menú en un único mensaje.
 * Diseño negro y dorado.
 * Fecha y hora de Uruguay.
 * Prefijo automático.
 * Exclusivo para owners.
 * Sin API externa.
 * ============================================================
 */

import { randomInt } from 'node:crypto'

const procesando = new Set()

const CONFIG = {
    nombre: 'WHATSAPP-BOT',
    version: '11.0 ULTRA',
    creador: 'Anónimo🐼',
    zonaHoraria: 'America/Montevideo'
}

// ============================================================
// 🔲 RECTÁNGULO REDONDEADO
// ============================================================

function rectangulo(ctx, x, y, w, h, r) {

    r = Math.min(r, w / 2, h / 2)

    ctx.beginPath()
    ctx.moveTo(x + r, y)

    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)

    ctx.closePath()
}

// ============================================================
// 🔤 TEXTO ADAPTABLE
// ============================================================

function texto(
    ctx,
    valor,
    x,
    y,
    size,
    color,
    ancho = 850
) {

    valor = String(valor)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `bold ${size}px sans-serif`

    while (
        ctx.measureText(valor).width > ancho &&
        size > 12
    ) {

        size -= 2
        ctx.font = `bold ${size}px sans-serif`
    }

    ctx.fillStyle = color
    ctx.fillText(valor, x, y, ancho)
}

// ============================================================
// ⭐ ESTRELLAS DORADAS
// ============================================================

function estrella(ctx, x, y, radio, color) {

    ctx.save()
    ctx.translate(x, y)
    ctx.beginPath()

    for (let i = 0; i < 10; i++) {

        const angulo =
            i * Math.PI / 5 - Math.PI / 2

        const r =
            i % 2 === 0
                ? radio
                : radio * 0.40

        const px = Math.cos(angulo) * r
        const py = Math.sin(angulo) * r

        if (i === 0) {
            ctx.moveTo(px, py)
        } else {
            ctx.lineTo(px, py)
        }
    }

    ctx.closePath()
    ctx.fillStyle = color
    ctx.fill()

    ctx.restore()
}

// ============================================================
// 👑 CORONA DORADA
// ============================================================

function dibujarCorona(ctx, x, y, size) {

    ctx.save()

    ctx.translate(x, y)
    ctx.scale(size / 100, size / 100)

    const oro = ctx.createLinearGradient(
        -100, -80,
        100, 80
    )

    oro.addColorStop(0, '#FFF4B8')
    oro.addColorStop(0.35, '#FFD700')
    oro.addColorStop(0.65, '#B8860B')
    oro.addColorStop(1, '#FDE68A')

    // Cuerpo de la corona.

    ctx.beginPath()

    ctx.moveTo(-90, -45)
    ctx.lineTo(-43, -12)
    ctx.lineTo(0, -78)
    ctx.lineTo(43, -12)
    ctx.lineTo(90, -45)
    ctx.lineTo(68, 55)
    ctx.lineTo(-68, 55)

    ctx.closePath()

    ctx.fillStyle = oro
    ctx.shadowColor = '#FFD700'
    ctx.shadowBlur = 30

    ctx.fill()

    ctx.shadowBlur = 0
    ctx.strokeStyle = '#FFF4B8'
    ctx.lineWidth = 3

    ctx.stroke()

    // Base de la corona.

    rectangulo(
        ctx,
        -70, 62,
        140, 15,
        5
    )

    ctx.fillStyle = oro
    ctx.fill()

    // Joyas superiores.

    for (const [px, py] of [
        [-90, -45],
        [0, -78],
        [90, -45]
    ]) {

        ctx.beginPath()

        ctx.arc(
            px,
            py,
            10,
            0,
            Math.PI * 2
        )

        ctx.fillStyle = '#FFF8D6'
        ctx.fill()
    }

    // Diamante central.

    ctx.beginPath()

    ctx.moveTo(0, -10)
    ctx.lineTo(19, 13)
    ctx.lineTo(0, 36)
    ctx.lineTo(-19, 13)

    ctx.closePath()

    ctx.fillStyle = '#613B08'
    ctx.fill()

    ctx.strokeStyle = '#FFF4B8'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.restore()
}

// ============================================================
// 🎨 GENERAR IMAGEN OWNER PANEL
// ============================================================

async function crearImagen(fecha) {

    // Importación dinámica.
    // Si Canvas falla, se envía el menú en texto.

    const { createCanvas } = await import(
        '@napi-rs/canvas'
    )

    const W = 1000
    const H = 700

    const canvas = createCanvas(W, H)
    const ctx = canvas.getContext('2d')

    // ========================================================
    // 🎨 FONDO NEGRO Y DORADO
    // ========================================================

    const fondo = ctx.createLinearGradient(
        0, 0,
        W, H
    )

    fondo.addColorStop(0, '#080809')
    fondo.addColorStop(0.5, '#302109')
    fondo.addColorStop(1, '#080809')

    ctx.fillStyle = fondo
    ctx.fillRect(0, 0, W, H)

    // Resplandor central.

    const brillo = ctx.createRadialGradient(
        500, 200, 0,
        500, 200, 500
    )

    brillo.addColorStop(0, '#FFD70030')
    brillo.addColorStop(1, '#FFD70000')

    ctx.fillStyle = brillo
    ctx.fillRect(0, 0, W, H)

    // ========================================================
    // ✨ PARTÍCULAS DORADAS
    // ========================================================

    const colores = [
        '#FFD700',
        '#FDE68A',
        '#D4AF37',
        '#FFFFFF',
        '#B8860B'
    ]

    for (let i = 0; i < 130; i++) {

        ctx.globalAlpha =
            randomInt(10, 45) / 100

        ctx.fillStyle =
            colores[randomInt(colores.length)]

        ctx.beginPath()

        ctx.arc(
            randomInt(W),
            randomInt(H),
            randomInt(1, 5),
            0,
            Math.PI * 2
        )

        ctx.fill()
    }

    ctx.globalAlpha = 1

    // Estrellas decorativas.

    for (let i = 0; i < 20; i++) {

        estrella(
            ctx,
            randomInt(W),
            randomInt(H),
            randomInt(4, 12),
            '#FFD70035'
        )
    }

    // ========================================================
    // 💎 MARCO EXTERIOR
    // ========================================================

    rectangulo(
        ctx,
        24, 24,
        W - 48,
        H - 48,
        30
    )

    ctx.strokeStyle = '#D4AF37'
    ctx.lineWidth = 4
    ctx.shadowColor = '#FFD700'
    ctx.shadowBlur = 15

    ctx.stroke()

    ctx.shadowBlur = 0

    // Marco interior.

    rectangulo(
        ctx,
        40, 40,
        W - 80,
        H - 80,
        24
    )

    ctx.strokeStyle = '#FFD70035'
    ctx.lineWidth = 2
    ctx.stroke()

    // ========================================================
    // 📱 ENCABEZADO
    // ========================================================

    texto(
        ctx,
        CONFIG.nombre,
        500, 72,
        30,
        '#FDE68A'
    )

    // ========================================================
    // 👑 CORONA PRINCIPAL
    // ========================================================

    dibujarCorona(
        ctx,
        500, 182,
        110
    )

    estrella(
        ctx,
        330, 180,
        18,
        '#FFD700'
    )

    estrella(
        ctx,
        670, 180,
        18,
        '#FFD700'
    )

    // ========================================================
    // 👑 TÍTULO PRINCIPAL
    // ========================================================

    texto(
        ctx,
        'OWNER PANEL',
        500, 326,
        76,
        '#FFD700'
    )

    texto(
        ctx,
        'ROYAL GOLD EDITION',
        500, 380,
        28,
        '#FDE68A'
    )

    // ========================================================
    // 🔐 ACCESO AUTORIZADO
    // ========================================================

    rectangulo(
        ctx,
        315, 410,
        370, 48,
        24
    )

    ctx.fillStyle = '#FFD70018'
    ctx.fill()

    ctx.strokeStyle = '#D4AF37'
    ctx.lineWidth = 2
    ctx.stroke()

    texto(
        ctx,
        'ACCESO AUTORIZADO',
        500, 434,
        22,
        '#FDE68A'
    )

    // ========================================================
    // 📚 SECCIONES DEL PANEL
    // ========================================================

    const categorias = [
        'GRUPOS',
        'SEGURIDAD',
        'OWNERS',
        'SUGERENCIAS',
        'ARCHIVOS',
        'CONFIGURACIÓN'
    ]

    categorias.forEach((categoria, i) => {

        const columna = i % 3
        const fila = Math.floor(i / 3)

        const x = 70 + columna * 292
        const y = 485 + fila * 60

        rectangulo(
            ctx,
            x, y,
            276, 48,
            12
        )

        ctx.fillStyle = '#FFD7000D'
        ctx.fill()

        ctx.strokeStyle = '#D4AF3760'
        ctx.lineWidth = 2
        ctx.stroke()

        texto(
            ctx,
            categoria,
            x + 138,
            y + 24,
            22,
            '#FDE68A',
            250
        )
    })

    // ========================================================
    // 📅 FECHA Y HORA
    // ========================================================

    texto(
        ctx,
        `${fecha} • ${CONFIG.version}`,
        500, 625,
        20,
        '#CBD5E1'
    )

    texto(
        ctx,
        'CONTROL TOTAL • EXCLUSIVO PARA OWNERS',
        500, 654,
        16,
        '#D4AF37'
    )

    return canvas.toBuffer('image/png')
}

// ============================================================
// 📋 CREAR MENÚ DE COMANDOS
// ============================================================

function crearMenu(p, fecha) {

    return `╭━━〔 👑 *OWNER PANEL* 〕━━╮
┃
┃ 🤖 *WHATSAPP-BOT*
┃ ⚡ ${CONFIG.version}
┃ 👤 ${CONFIG.creador}
┃ 📅 ${fecha}
┃ 🔐 Acceso autorizado.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 💡 *SUGERENCIAS* 〕━━╮
┃
┃ 📋 ${p}suglist
┃ └ Sugerencias pendientes.
┃
┃ 🔎 ${p}suginfo <ID>
┃ └ Consultar sugerencia.
┃
┃ 📊 ${p}sugs
┃ └ Estadísticas.
┃
┃ 🟢 ${p}sugaceptar <ID>
┃ 🔴 ${p}sugrechazar <ID>
┃ 🔵 ${p}sugdesarrollo <ID>
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👥 *GRUPOS* 〕━━╮
┃
┃ ✏️ ${p}name <nombre>
┃ ✏️ ${p}nombre <nombre>
┃ 🖼️ ${p}setpg — Cambiar foto
┃ 🔗 ${p}resetlink — Nuevo enlace
┃ 📥 ${p}join <link> — Unirse
┃ 📋 ${p}grouplist — Ver grupos
┃ 🛡️ ${p}autoadmin — Auto admin
┃ 🎮 ${p}juegos — Activar/desactivar
┃ 📊 ${p}juegos estado — Consultar
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 👑 *GESTIÓN DE OWNERS* 〕━━╮
┃
┃ ➕ ${p}adowner @usuario
┃ └ Agregar owner.
┃
┃ ➖ ${p}rowner @usuario
┃ └ Quitar owner agregado.
┃
┃ 📋 ${p}owners
┃ └ Ver owners.
┃
┃ 🧹 ${p}clearowner
┃ └ Eliminar owners agregados.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🚫 *LISTA NEGRA* 〕━━╮
┃
┃ 🚫 ${p}ln @usuario — Agregar
┃ ✅ ${p}unln @usuario — Quitar
┃ 📋 ${p}vln — Ver lista negra
┃ 🗑️ ${p}clrn — Limpiar lista
┃ 🔄 ${p}resetuser @usuario
┃ └ Reiniciar datos del usuario.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🚨 *CONTROL DE ADMINS* 〕━━╮
┃
┃ ⚠️ ${p}admad @admin <motivo>
┃ └ Dar advertencia.
┃
┃ ✅ ${p}unadmad @admin
┃ └ Quitar advertencia.
┃
┃ 📋 ${p}listadmad
┃ └ Administradores advertidos.
┃
┃ 🔎 ${p}veradmad @admin
┃ └ Historial de advertencias.
┃
┃ 🧹 ${p}clearadmad
┃ └ Limpiar advertencias.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎖️ *INSIGNIAS* 〕━━╮
┃
┃ 🏅 ${p}otorgar @usuario <insignia>
┃ └ Otorgar insignia.
┃
┃ ❌ ${p}quitar @usuario <número>
┃ └ Quitar insignia.
┃
┃ 📋 ${p}verinsignias @usuario
┃ └ Consultar insignias.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🖼️ *MULTIMEDIA* 〕━━╮
┃
┃ 👤 ${p}gpu @usuario
┃ └ Ver foto de perfil disponible.
┃
┃ 👥 ${p}gpo
┃ └ Ver foto del grupo.
┃
┃ 🤖 ${p}setpp
┃ └ Cambiar foto del bot.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📦 *ARCHIVOS* 〕━━╮
┃
┃ 📥 ${p}ver / ${p}r
┃ └ Recuperar archivo citado.
┃
┃ 📋 ${p}recovered
┃ 📂 ${p}recoveredlist
┃ └ Listar archivos recuperados.
┃
┃ 📤 ${p}recovered <ID>
┃ └ Consultar archivo por ID.
┃
┃ ℹ️ ${p}recovered ayuda
┃ └ Ayuda del sistema.
┃
┃ 🗑️ ${p}recovered borrar <ID>
┃ 🗑️ ${p}recovered papelera
┃ ♻️ ${p}recovered restaurar <ID>
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 🎁 *SORTEOS* 〕━━╮
┃
┃ 🎉 ${p}sortear <premio>
┃ └ Sorteo individual.
┃
┃ 🏆 ${p}sortear 3 | <premio>
┃ └ Sorteo múltiple.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 ⚙️ *CONFIGURACIÓN* 〕━━╮
┃
┃ ⚙️ ${p}setcmd — Comandos
┃ ✏️ ${p}setprefix — Prefijo
┃ 🧹 ${p}resetprefix — Restaurar
┃ 🔄 ${p}restart — Reiniciar bot
┃ 🆙 ${p}update — Actualizar bot
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 💻 *CONTROL AVANZADO* 〕━━╮
┃
┃ 💻 ${p}exec
┃ 💻 ${p}exec2
┃
┃ ⚠️ Herramientas de ejecución.
┃ Utilizalas con precaución.
┃
┃ 📢 t
┃ └ Mención exclusiva del owner.
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━〔 📚 *ACCESOS RÁPIDOS* 〕━━╮
┃
┃ 👑 ${p}menuowner
┃ 👑 ${p}menuow
┃ 👑 ${p}mw
┃
┃ 👥 ${p}menugp — Grupos
┃ 🎮 ${p}menuj — Minijuegos
┃ 📱 ${p}menu — Menú principal
┃
╰━━━━━━━━━━━━━━━━━━╯

╭━━━━━━━━━━━━━━━━━━━━╮
┃ 👑 *WHATSAPP-BOT*
┃ 💎 *ROYAL GOLD EDITION*
┃ 🔐 *CONTROL TOTAL*
╰━━━━━━━━━━━━━━━━━━━━╯

> Exclusivo para owners autorizados.`
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        isOwner,
        isROwner,
        usedPrefix
    } = {}
) => {

    if (!conn || !m.chat) return

    // ========================================================
    // 🔐 EXCLUSIVO PARA OWNERS
    // ========================================================

    if (!isOwner && !isROwner) return

    // ========================================================
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (procesando.has(m.chat)) return

    procesando.add(m.chat)

    const p = usedPrefix || '.'

    try {

        // ====================================================
        // 📅 FECHA Y HORA DE URUGUAY
        // ====================================================

        const fecha = new Date().toLocaleString(
            'es-UY',
            {
                timeZone: CONFIG.zonaHoraria,
                hour12: false,
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            }
        )

        // ====================================================
        // 📋 GENERAR MENÚ COMPLETO
        // ====================================================

        const menu = crearMenu(p, fecha)

        let image = null

        // ====================================================
        // 🎨 GENERAR IMAGEN CON CANVAS
        // ====================================================

        try {

            image = await crearImagen(fecha)

        } catch {

            // Si falla Canvas, continuar en texto.
        }

        // ====================================================
        // 📤 ENVIAR IMAGEN Y MENÚ JUNTOS
        // Un único mensaje de WhatsApp.
        // ====================================================

        if (image) {

            try {

                await conn.sendMessage(
                    m.chat,
                    {
                        image,

                        caption: menu
                    },
                    {
                        quoted: m
                    }
                )

                return

            } catch {

                // Si falla el envío de imagen,
                // utilizar el menú de texto.
            }
        }

        // ====================================================
        // 📋 RESPALDO EN TEXTO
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
                    text:
                        '❌ No se pudo mostrar el panel del dueño.'
                },
                {
                    quoted: m
                }
            )

        } catch {}

    } finally {

        procesando.delete(m.chat)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(menuowner|menuow|mw)$/i

handler.help = [
    'menuowner',
    'menuow',
    'mw'
]

handler.tags = ['owner']

handler.owner = true
handler.rowner = false

handler.register = false
handler.limit = false
handler.admin = false
handler.botAdmin = false

export default handler
