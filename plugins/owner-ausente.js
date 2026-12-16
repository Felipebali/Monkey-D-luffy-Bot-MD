
/**
 * WHATSAPP-BOT
 * OWNER AUSENTE V1.0
 * Disponibilidad independiente por propietario.
 */

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve('database/owners-ausentes.json')
const ANTISPAM = 30000

const KEY = Symbol.for('whatsapp-bot.owners-ausentes.v1')

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        avisos: new Map()
    }
}

const memoria = globalThis[KEY]

// ============================================================
// BASE DE DATOS
// ============================================================

function cargar() {
    try {
        return JSON.parse(fs.readFileSync(FILE, 'utf8'))
    } catch (error) {
        if (error.code === 'ENOENT') return {}
        throw error
    }
}

function guardar(data) {
    fs.mkdirSync(path.dirname(FILE), {
        recursive: true
    })

    const temporal = FILE + '.tmp'

    fs.writeFileSync(
        temporal,
        JSON.stringify(data, null, 2),
        { mode: 0o600 }
    )

    fs.renameSync(temporal, FILE)
}

// ============================================================
// IDENTIDADES PN / LID
// ============================================================

function normalizar(valor) {
    if (!valor) return ''

    let jid = String(valor)
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

async function conTimeout(promesa) {
    let timer

    try {
        return await Promise.race([
            promesa,
            new Promise(resolve => {
                timer = setTimeout(
                    () => resolve(null),
                    1500
                )
            })
        ])
    } finally {
        clearTimeout(timer)
    }
}

async function identidades(conn, ...valores) {
    const ids = new Set(
        valores.map(normalizar).filter(Boolean)
    )

    const mapping = conn.signalRepository?.lidMapping

    if (!mapping) return [...ids]

    await Promise.all([...ids].map(async jid => {
        try {
            let resultado

            if (jid.endsWith('@lid')) {
                if (typeof mapping.getPNForLID === 'function') {
                    resultado = await conTimeout(
                        mapping.getPNForLID(jid)
                    )
                }
            } else {
                if (typeof mapping.getLIDForPN === 'function') {
                    resultado = await conTimeout(
                        mapping.getLIDForPN(jid)
                    )
                }
            }

            const alias = normalizar(resultado)

            if (alias) ids.add(alias)

        } catch {}
    }))

    return [...ids]
}

function coincide(a, b) {
    return a.some(id => b.includes(id))
}

async function obtenerOwners(conn) {
    const lista = Array.isArray(global.owner)
        ? global.owner
        : []

    const owners = await Promise.all(
        lista.map(async entrada => {
            const numero = Array.isArray(entrada)
                ? entrada[0]
                : entrada

            const jid = normalizar(numero)

            if (!jid) return null

            return {
                jid,
                ids: await identidades(conn, jid)
            }
        })
    )

    return owners.filter(Boolean)
}

// ============================================================
// TIEMPO DE AUSENCIA
// ============================================================

function tiempo(inicio) {
    const minutos = Math.max(
        0,
        Math.floor((Date.now() - inicio) / 60000)
    )

    const dias = Math.floor(minutos / 1440)
    const horas = Math.floor((minutos % 1440) / 60)
    const mins = minutos % 60

    const partes = []

    if (dias) partes.push(`${dias} d`)
    if (horas) partes.push(`${horas} h`)
    if (mins) partes.push(`${mins} min`)

    return partes.join(' ') || 'Menos de un minuto'
}

// ============================================================
// CONTROL ANTISPAM
// ============================================================

function permitido(clave) {
    const ahora = Date.now()
    const anterior = memoria.avisos.get(clave) || 0

    return ahora - anterior >= ANTISPAM
}

function registrarAviso(clave) {
    memoria.avisos.set(clave, Date.now())

    for (const [id, fecha] of memoria.avisos) {
        if (Date.now() - fecha > ANTISPAM * 2) {
            memoria.avisos.delete(id)
        }
    }

    while (memoria.avisos.size > 5000) {
        memoria.avisos.delete(
            memoria.avisos.keys().next().value
        )
    }
}

// ============================================================
// REACCIONES
// ============================================================

async function reaccion(conn, m, emoji) {
    try {
        await conn.sendMessage(m.chat, {
            react: {
                text: emoji,
                key: m.key
            }
        })
    } catch {}
}

// ============================================================
// COMANDOS
// ============================================================

const handler = async (m, {
    conn,
    command,
    text = '',
    isOwner,
    isROwner
}) => {

    if (!m.isGroup) return

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    if (!isOwner && !isROwner) return

    try {
        const owners = await obtenerOwners(conn)

        const sender = await identidades(
            conn,
            m.sender,
            m.key?.participant,
            m.key?.participantAlt
        )

        const encontrados = owners.filter(owner =>
            coincide(owner.ids, sender)
        )

        if (encontrados.length !== 1) {
            return m.reply(
                '⚠️ No pude verificar tu identidad de propietario.'
            )
        }

        const owner = encontrados[0]
        const data = cargar()

        // ====================================================
        // CONSULTAR DISPONIBILIDAD
        // ====================================================

        if (command === 'disponibles') {

            const lineas = owners.map((o, i) => {
                const estado = data[o.jid]

                return [
                    `👑 *Propietario ${i + 1}*`,
                    estado?.activo
                        ? '🔴 No disponible'
                        : '🟢 Disponible',
                    estado?.activo
                        ? `📝 Motivo: ${estado.motivo}`
                        : '',
                    estado?.activo
                        ? `⏳ Tiempo: ${tiempo(estado.desde)}`
                        : ''
                ].filter(Boolean).join('\n')
            })

            return m.reply(
                '╭━━〔 👑 DISPONIBILIDAD 〕━━╮\n\n' +
                lineas.join('\n\n') +
                '\n\n╰━━〔 WHATSAPP-BOT 〕━━╯'
            )
        }

        // ====================================================
        // ACTIVAR / DESACTIVAR
        // ====================================================

        const motivo = String(text || '')
            .replace(/[\r\n\t]+/g, ' ')
            .trim()
            .slice(0, 150)

        const anterior = data[owner.jid]

        if (anterior?.activo && !motivo) {

            delete data[owner.jid]

            guardar(data)

            await reaccion(conn, m, '🟢')

            return m.reply(
                '🟢 *OWNER DISPONIBLE*\n\n' +
                'Tu estado de ausencia fue desactivado.\n\n' +
                'Ya no se enviarán avisos cuando te mencionen.'
            )
        }

        data[owner.jid] = {
            activo: true,
            motivo: motivo || 'No disponible temporalmente.',
            desde: anterior?.activo
                ? anterior.desde
                : Date.now()
        }

        guardar(data)

        await reaccion(conn, m, '🌙')

        return m.reply(
            '🌙 *OWNER AUSENTE*\n\n' +
            '🔴 Estado: No disponible\n' +
            `📝 Motivo: ${data[owner.jid].motivo}\n\n` +
            'Se avisará automáticamente cuando te mencionen.'
        )

    } catch (error) {
        console.error(
            '[OWNER AUSENTE]',
            error.message
        )
    }
}

// ============================================================
// DETECCIÓN AUTOMÁTICA DE MENCIONES
// ============================================================

handler.before = async function (m) {

    const conn = this

    if (!m.isGroup || m.fromMe || m.isBaileys) {
        return
    }

    if (!String(m.chat || '').endsWith('@g.us')) {
        return
    }

    const menciones = [
        ...new Set([
            ...(Array.isArray(m.mentionedJid)
                ? m.mentionedJid
                : []),

            ...(Array.isArray(m.msg?.contextInfo?.mentionedJid)
                ? m.msg.contextInfo.mentionedJid
                : [])
        ].map(normalizar).filter(Boolean))
    ]

    if (!menciones.length) return

    try {
        const data = cargar()

        if (!Object.values(data).some(o => o?.activo)) {
            return
        }

        const owners = await obtenerOwners(conn)

        const sender = await identidades(
            conn,
            m.sender,
            m.key?.participantAlt
        )

        // Los propietarios no reciben avisos entre ellos.

        if (owners.some(o => coincide(o.ids, sender))) {
            return
        }

        const mencionados = await Promise.all(
            menciones.map(async jid => ({
                jid,
                ids: await identidades(conn, jid)
            }))
        )

        const ausentes = []

        for (const owner of owners) {

            const estado = data[owner.jid]

            if (!estado?.activo) continue

            const mencionado = mencionados.find(item =>
                coincide(item.ids, owner.ids)
            )

            if (!mencionado) continue

            const clave = `${m.chat}:${owner.jid}`

            if (!permitido(clave)) continue

            ausentes.push({
                jid: mencionado.jid,
                estado,
                clave
            })
        }

        if (!ausentes.length) return

        const plural = ausentes.length > 1

        const bloques = ausentes.map(({ jid, estado }) => {

            const tag = '@' + jid.split('@')[0]

            return [
                `👤 Propietario: ${tag}`,
                '🔴 Estado: No disponible',
                `📝 Motivo: ${estado.motivo}`,
                `⏳ Ausente desde hace: ${tiempo(estado.desde)}`
            ].join('\n')
        })

        const mensaje =
            `🌙 *${plural ? 'OWNERS NO DISPONIBLES' : 'OWNER NO DISPONIBLE'}*\n\n` +
            bloques.join('\n\n') +
            '\n\n' +
            (plural
                ? '_Por favor, esperá a que vuelvan a estar disponibles._'
                : '_Por favor, esperá a que vuelva a estar disponible._')

        // Reservar los avisos antes de enviar para evitar duplicados.

        for (const item of ausentes) {
            registrarAviso(item.clave)
        }

        try {
            await conn.sendMessage(
                m.chat,
                {
                    text: mensaje,
                    mentions: ausentes.map(item => item.jid)
                },
                {
                    quoted: m
                }
            )
        } catch (error) {

            const status = error.output?.statusCode ||
                error.statusCode

            if (status === 429) {
                for (const item of ausentes) {
                    memoria.avisos.set(
                        item.clave,
                        Date.now() + 15 * 60 * 1000
                    )
                }
            }
        }

    } catch (error) {
        console.error(
            '[OWNER AUSENTE]',
            error.message
        )
    }
}

// ============================================================
// REGISTRO
// ============================================================

handler.help = [
    'ausente',
    'ausente <motivo>',
    'disponibles'
]

handler.tags = ['owner']

handler.command = /^(ausente|disponibles)$/i

handler.group = true

export default handler
