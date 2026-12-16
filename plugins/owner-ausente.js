
/**
 * WHATSAPP-BOT
 * OWNER AUSENTE V2.0
 * SMART DETECTION EDITION
 */

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve('database/owners-ausentes.json')
const ANTISPAM = 30000
const KEY = Symbol.for('whatsapp-bot.owners-ausentes.v2')

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        avisos: new Map(),
        pausa: 0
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

    fs.writeFileSync(
        FILE + '.tmp',
        JSON.stringify(data, null, 2),
        { mode: 0o600 }
    )

    fs.renameSync(FILE + '.tmp', FILE)
}

// ============================================================
// IDENTIDADES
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

function unicos(valores) {
    return [...new Set(
        valores.map(normalizar).filter(Boolean)
    )]
}

function coincide(a, b) {
    return a.some(id => b.includes(id))
}

async function timeout(promesa, ms = 5000) {
    let timer

    try {
        return await Promise.race([
            promesa,
            new Promise(resolve => {
                timer = setTimeout(
                    () => resolve(null),
                    ms
                )
            })
        ])
    } finally {
        clearTimeout(timer)
    }
}

async function participantes(conn, m) {
    try {
        const metadata = await timeout(
            conn.groupMetadata(m.chat)
        )

        return metadata?.participants || []

    } catch {
        return []
    }
}

function idsParticipante(p) {
    return unicos([
        p.id,
        p.jid,
        p.lid,
        p.pn,
        p.phoneNumber
    ])
}

async function resolver(conn, miembros, ...valores) {
    const ids = new Set(unicos(valores))

    const mapping = conn.signalRepository?.lidMapping

    if (mapping) {
        await Promise.all([...ids].map(async jid => {
            try {
                let alias

                if (jid.endsWith('@lid')) {
                    if (typeof mapping.getPNForLID === 'function') {
                        alias = await timeout(
                            mapping.getPNForLID(jid),
                            1500
                        )
                    }
                } else {
                    if (typeof mapping.getLIDForPN === 'function') {
                        alias = await timeout(
                            mapping.getLIDForPN(jid),
                            1500
                        )
                    }
                }

                alias = normalizar(alias)

                if (alias) ids.add(alias)

            } catch {}
        }))
    }

    const encontrados = miembros.filter(p =>
        coincide(idsParticipante(p), [...ids])
    )

    if (encontrados.length === 1) {
        for (const id of idsParticipante(encontrados[0])) {
            ids.add(id)
        }
    }

    const resultado = [...ids]

    const pn = resultado.filter(id =>
        id.endsWith('@s.whatsapp.net')
    )

    const lid = resultado.filter(id =>
        id.endsWith('@lid')
    )

    if (pn.length > 1 || lid.length > 1) {
        return []
    }

    return resultado
}

async function obtenerOwners(conn, miembros) {
    const lista = Array.isArray(global.owner)
        ? global.owner
        : [global.owner]

    const numeros = unicos(lista.map(entrada =>
        Array.isArray(entrada)
            ? entrada[0]
            : entrada
    ))

    return Promise.all(numeros.map(async jid => ({
        jid,
        ids: await resolver(conn, miembros, jid)
    })))
}

// ============================================================
// DETECCIÓN DE CONTEXTOS
// ============================================================

function obtenerMenciones(m) {
    const encontrados = []

    function agregar(lista) {
        if (Array.isArray(lista)) {
            encontrados.push(...lista)
        }
    }

    function contexto(ctx) {
        if (!ctx || typeof ctx !== 'object') return

        agregar(ctx.mentionedJid)

        // Participante del mensaje citado.
        if (ctx.quotedMessage && ctx.participant) {
            encontrados.push(ctx.participant)
        }
    }

    function recorrer(obj, profundidad = 0) {
        if (!obj || typeof obj !== 'object') return
        if (profundidad > 6) return

        contexto(obj.contextInfo)

        for (const [clave, valor] of Object.entries(obj)) {
            if (
                clave === 'quotedMessage' ||
                clave === 'contextInfo' ||
                Buffer.isBuffer(valor) ||
                ArrayBuffer.isView(valor)
            ) {
                continue
            }

            if (
                valor &&
                typeof valor === 'object' &&
                !Array.isArray(valor)
            ) {
                recorrer(valor, profundidad + 1)
            }
        }
    }

    agregar(m.mentionedJid)
    agregar(m.mentions)

    contexto(m.msg?.contextInfo)
    contexto(m.message?.messageContextInfo)

    recorrer(m.msg)
    recorrer(m.message)
    recorrer(m.fakeObj?.message)

    if (m.quoted?.sender) {
        encontrados.push(m.quoted.sender)
    }

    if (m.quoted?.key?.participant) {
        encontrados.push(m.quoted.key.participant)
    }

    if (m.quoted?.key?.participantAlt) {
        encontrados.push(m.quoted.key.participantAlt)
    }

    return unicos(encontrados)
}

// ============================================================
// TIEMPO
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

function esGrupo(m) {
    return String(m.chat || '').endsWith('@g.us')
}

function limpiarAvisos() {
    const ahora = Date.now()

    for (const [clave, fecha] of memoria.avisos) {
        if (ahora - fecha >= ANTISPAM) {
            memoria.avisos.delete(clave)
        }
    }

    while (memoria.avisos.size > 5000) {
        memoria.avisos.delete(
            memoria.avisos.keys().next().value
        )
    }
}

function estadoOwner(data, owner) {
    return data[owner.jid] ||
        owner.ids.map(id => data[id]).find(e => e?.activo)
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

    if (!esGrupo(m)) return
    if (!isOwner && !isROwner) return

    try {
        const miembros = await participantes(conn, m)

        const owners = await obtenerOwners(
            conn,
            miembros
        )

        const sender = await resolver(
            conn,
            miembros,
            m.sender,
            m.key?.participant,
            m.key?.participantAlt
        )

        const encontrados = owners.filter(o =>
            coincide(o.ids, sender)
        )

        if (encontrados.length !== 1) {
            return m.reply(
                '⚠️ No pude verificar tu identidad de propietario.'
            )
        }

        const owner = encontrados[0]
        const data = cargar()

        if (command.toLowerCase() === 'disponibles') {
            const bloques = owners.map((o, i) => {
                const estado = estadoOwner(data, o)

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
                bloques.join('\n\n') +
                '\n\n╰━━〔 WHATSAPP-BOT 〕━━╯'
            )
        }

        const motivo = String(text || '')
            .replace(/[\r\n\t]+/g, ' ')
            .trim()
            .slice(0, 150)

        const anterior = estadoOwner(data, owner)

        // Eliminar registros anteriores de la misma identidad.
        for (const id of unicos([
            owner.jid,
            ...owner.ids
        ])) {
            delete data[id]
        }

        if (anterior?.activo && !motivo) {
            guardar(data)

            return m.reply(
                '🟢 *OWNER DISPONIBLE*\n\n' +
                'Tu estado de ausencia fue desactivado.'
            )
        }

        data[owner.jid] = {
            activo: true,
            motivo: motivo || 'No disponible temporalmente.',
            desde: anterior?.activo
                ? anterior.desde
                : Date.now(),
            ids: owner.ids
        }

        guardar(data)

        // Permitir un nuevo aviso al activar la ausencia.
        for (const clave of memoria.avisos.keys()) {
            if (clave.endsWith(':' + owner.jid)) {
                memoria.avisos.delete(clave)
            }
        }

        return m.reply(
            '🌙 *OWNER AUSENTE*\n\n' +
            '🔴 Estado: No disponible\n' +
            `📝 Motivo: ${data[owner.jid].motivo}\n\n` +
            'Se avisará cuando te mencionen o citen.'
        )

    } catch (error) {
        console.error(
            '[OWNER AUSENTE V2]',
            error.message
        )
    }
}

// ============================================================
// DETECCIÓN AUTOMÁTICA
// ============================================================

handler.all = async function (m) {
    const conn = this

    if (!esGrupo(m)) return
    if (m.fromMe || m.key?.fromMe || m.isBaileys) return
    if (Date.now() < memoria.pausa) return

    try {
        const menciones = obtenerMenciones(m)

        if (!menciones.length) return

        const data = cargar()

        if (!Object.values(data).some(e => e?.activo)) {
            return
        }

        const miembros = await participantes(conn, m)

        const owners = await obtenerOwners(
            conn,
            miembros
        )

        const sender = await resolver(
            conn,
            miembros,
            m.sender,
            m.key?.participant,
            m.key?.participantAlt
        )

        const mencionados = await Promise.all(
            menciones.map(async jid => ({
                jid,
                ids: await resolver(conn, miembros, jid)
            }))
        )

        limpiarAvisos()

        const actual = cargar()
        const ausentes = []

        for (const owner of owners) {
            const estado = estadoOwner(actual, owner)

            if (!estado?.activo) continue

            const ids = unicos([
                ...owner.ids,
                ...(Array.isArray(estado.ids)
                    ? estado.ids
                    : [])
            ])

            // No avisar si el propietario se menciona a sí mismo.
            if (coincide(ids, sender)) continue

            const mencionado = mencionados.find(item =>
                coincide(item.ids, ids)
            )

            if (!mencionado) continue

            const clave = `${m.chat}:${owner.jid}`

            if (memoria.avisos.has(clave)) continue

            const participante = miembros.find(p =>
                coincide(idsParticipante(p), ids)
            )

            const jid = normalizar(participante?.id) ||
                mencionado.jid

            ausentes.push({
                jid,
                clave,
                estado
            })
        }

        if (!ausentes.length) return

        const plural = ausentes.length > 1

        const bloques = ausentes.map(({ jid, estado }) => [
            `👤 Propietario: @${jid.split('@')[0]}`,
            '🔴 Estado: No disponible',
            `📝 Motivo: ${estado.motivo}`,
            `⏳ Ausente desde hace: ${tiempo(estado.desde)}`
        ].join('\n'))

        const mensaje =
            `🌙 *${plural
                ? 'OWNERS NO DISPONIBLES'
                : 'OWNER NO DISPONIBLE'}*\n\n` +
            bloques.join('\n\n') +
            '\n\n' +
            (plural
                ? '_Esperá a que vuelvan a estar disponibles._'
                : '_Esperá a que vuelva a estar disponible._')

        for (const item of ausentes) {
            memoria.avisos.set(item.clave, Date.now())
        }

        try {
            await conn.sendMessage(
                m.chat,
                {
                    text: mensaje,
                    mentions: ausentes.map(item => item.jid)
                },
                { quoted: m }
            )

            console.log(
                `[OWNER AUSENTE V2] Avisos enviados: ${ausentes.length}`
            )

        } catch (error) {
            for (const item of ausentes) {
                memoria.avisos.delete(item.clave)
            }

            const status = error.output?.statusCode ||
                error.statusCode

            if (Number(status) === 429) {
                memoria.pausa = Date.now() + 900000
            }

            console.error(
                '[OWNER AUSENTE V2] Error de envío:',
                error.message
            )
        }

    } catch (error) {
        console.error(
            '[OWNER AUSENTE V2]',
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
