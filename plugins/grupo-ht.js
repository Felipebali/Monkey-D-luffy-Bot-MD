
// 📂 plugins/grupos-ht.js
// ============================================================
// 🤖 WHATSAPP-BOT
// 👻 HT V2.0 — NOTAGALL SYNC
//
// ✅ Vinculado a .notagall
// ✅ Compatible con .tagall y .tag
// ✅ Identidades PN / LID
// ✅ Base de datos compartida
// ✅ Sin menciones duplicadas
// ✅ Sin cooldown
// ✅ Sin privados
// ✅ Sin spam en consola
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const DB_FILE = path.join(
    './database',
    'notagall.json'
)

const activos = new Set()

const CONFIG = {
    timeoutMetadata: 5000,
    timeoutIdentidad: 1200,
    tiempoMaxIdentidades: 12000,
    timeoutEnvio: 60000,
    workers: 8
}

// ============================================================
// ⏱️ CONTROL DE TIEMPO
// ============================================================

async function conTimeout(tarea, ms) {

    let timer

    try {

        return await Promise.race([

            Promise.resolve().then(tarea),

            new Promise((_, reject) => {

                timer = setTimeout(
                    () => reject(new Error('Timeout')),
                    ms
                )
            })
        ])

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalizar(
    valor,
    tipo = 's.whatsapp.net'
) {

    if (typeof valor !== 'string') return ''

    let jid = valor.trim().toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid = jid.replace(/^\+/, '') +
            '@' + tipo
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)

        ? jid

        : ''
}

// ============================================================
// 👥 ELIMINAR DUPLICADOS
// ============================================================

function unicos(...valores) {

    return [...new Set(

        valores
            .flat(Infinity)
            .map(j => normalizar(j))
            .filter(Boolean)
    )]
}

// ============================================================
// 👤 IDENTIDADES DEL PARTICIPANTE
// ============================================================

function idsParticipante(p = {}) {

    return unicos(
        p.id,
        p.jid,
        normalizar(p.lid, 'lid'),
        p.phoneNumber,
        p.pn,
        p.participant,
        p.participantAlt
    )
}

const tienePN = lista => lista.some(
    j => j.endsWith('@s.whatsapp.net')
)

const tieneLID = lista => lista.some(
    j => j.endsWith('@lid')
)

// ============================================================
// 🔕 BASE DE DATOS COMPARTIDA CON NOTAGALL
//
// No crea una nueva base de datos.
// No modifica las preferencias existentes.
// ============================================================

function leerNoTagAll() {

    const raw = fs.readFileSync(
        DB_FILE,
        'utf8'
    )

    const data = JSON.parse(raw)

    if (
        !data ||
        !Array.isArray(data.usuarios)
    ) {

        throw new Error(
            'NoTagAll inválido'
        )
    }

    const excluidos = data.usuarios.map(u => {

        if (

            !u ||

            !Array.isArray(u.ids) ||

            !u.ids.length ||

            u.ids.some(j => !normalizar(j))

        ) {

            throw new Error(
                'Identidades inválidas'
            )
        }

        return unicos(u.ids)
    })

    return {
        raw,
        excluidos
    }
}

// ============================================================
// 🔄 RESOLVER IDENTIDADES ALTERNATIVAS
// ============================================================

async function resolverIds(
    conn,
    lista,
    limite
) {

    if (

        !lista.length ||

        (
            tienePN(lista) &&
            tieneLID(lista)
        )

    ) {

        return lista
    }

    const jid = lista[0]

    const lid = jid.endsWith('@lid')

    const metodo = lid

        ? 'getPNForLID'

        : 'getLIDForPN'

    const mapping =
        conn.signalRepository?.lidMapping

    const ms = Math.min(

        CONFIG.timeoutIdentidad,

        limite - Date.now()
    )

    if (

        !mapping ||

        typeof mapping[metodo] !== 'function' ||

        ms <= 0

    ) {

        return lista
    }

    try {

        const alt = await conTimeout(

            () => mapping[metodo](jid),

            ms
        )

        return unicos(

            lista,

            normalizar(
                alt,
                lid ? 's.whatsapp.net' : 'lid'
            )
        )

    } catch {

        return lista
    }
}

// ============================================================
// ⚡ PROCESAMIENTO EN PARALELO
// Evita saturar el servidor.
// ============================================================

async function procesar(lista, fn) {

    let cursor = 0

    const resultados =
        new Array(lista.length)

    await Promise.all(

        Array.from(

            {
                length: Math.min(
                    CONFIG.workers,
                    lista.length
                )
            },

            async () => {

                while (cursor < lista.length) {

                    const i = cursor++

                    resultados[i] =
                        await fn(lista[i])
                }
            }
        )
    )

    return resultados
}

// ============================================================
// 🛡️ FILTRAR USUARIOS RESPETANDO NOTAGALL
// ============================================================

async function filtrarUsuarios(
    conn,
    participantes,
    excluidos
) {

    const limite =
        Date.now() +
        CONFIG.tiempoMaxIdentidades

    const miembros =
        participantes.filter(Boolean)

    const listas = [

        idsParticipante(
            conn.user || {}
        ),

        ...excluidos,

        ...miembros.map(idsParticipante)
    ]

    const resueltas = await procesar(

        listas,

        lista => resolverIds(
            conn,
            lista,
            limite
        )
    )

    // ========================================================
    // 🔗 VINCULAR IDENTIDADES PN / LID
    // ========================================================

    const enlaces = new Map()

    for (const lista of resueltas) {

        for (const jid of lista) {

            if (!enlaces.has(jid)) {

                enlaces.set(
                    jid,
                    new Set()
                )
            }

            for (const otro of lista) {

                enlaces.get(jid).add(otro)
            }
        }
    }

    function ampliar(lista) {

        const conjunto =
            new Set(lista)

        for (const jid of conjunto) {

            for (
                const otro of
                enlaces.get(jid) || []
            ) {

                conjunto.add(otro)
            }
        }

        return [...conjunto]
    }

    // ========================================================
    // 🤖 IDENTIFICAR AL PROPIO BOT
    // ========================================================

    const bot = ampliar(
        resueltas[0]
    )

    if (!bot.length) {

        throw new Error(
            'Identidad del bot no disponible'
        )
    }

    // ========================================================
    // 🔕 IDENTIFICAR USUARIOS CON NOTAGALL
    // ========================================================

    const protegidos = resueltas

        .slice(
            1,
            1 + excluidos.length
        )

        .map(ampliar)

    const bloqueados = new Set([

        ...bot,

        ...protegidos.flat()
    ])

    // Si una identidad no puede comprobarse,
    // se evita mencionar al participante.

    const referencias = [
        bot,
        ...protegidos
    ]

    const requierePN = referencias.some(
        lista => !tieneLID(lista)
    )

    const requiereLID = referencias.some(
        lista => !tienePN(lista)
    )

    const vistos = new Set()

    const menciones = []

    // ========================================================
    // 👥 FILTRAR MENCIONES
    // ========================================================

    for (
        let i = 0;
        i < miembros.length;
        i++
    ) {

        const lista = ampliar(

            resueltas[
                1 + excluidos.length + i
            ]
        )

        const jid =

            normalizar(miembros[i].id) ||

            lista[0]

        if (!jid) continue

        // Excluir al bot, usuarios protegidos
        // y participantes duplicados.

        if (

            lista.some(

                j =>
                    bloqueados.has(j) ||
                    vistos.has(j)
            )

        ) continue

        // Protección de identidades incompletas.

        if (

            (requierePN && !tienePN(lista)) ||

            (requiereLID && !tieneLID(lista))

        ) continue

        lista.forEach(
            j => vistos.add(j)
        )

        menciones.push(jid)
    }

    return menciones
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        args = [],
        usedPrefix
    } = {}
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE GRUPOS
    // ========================================================

    if (

        !conn ||

        !m.isGroup ||

        !String(m.chat || '').endsWith('@g.us')

    ) return

    const chat = m.chat

    // ========================================================
    // 🚫 EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (activos.has(chat)) return

    activos.add(chat)

    let envioIniciado = false

    const p = usedPrefix || '.'

    // ========================================================
    // 🔔 AVISOS SIN MENCIONES
    // ========================================================

    async function avisar(text) {

        envioIniciado = true

        await conTimeout(

            () => conn.sendMessage(
                chat,
                { text }
            ),

            15000
        )
    }

    try {

        // ====================================================
        // 💬 COMPROBAR MENSAJE
        // ====================================================

        const texto = Array.isArray(args)

            ? args.join(' ').trim()

            : ''

        if (!texto) {

            return await avisar(

                `⚠️ Usá *${p}ht <mensaje>*`
            )
        }

        // ====================================================
        // 🔕 CARGAR NOTAGALL
        // ====================================================

        const db = leerNoTagAll()

        // ====================================================
        // 👥 OBTENER PARTICIPANTES ACTUALES
        // ====================================================

        const metadata = await conTimeout(

            () => conn.groupMetadata(chat),

            CONFIG.timeoutMetadata
        )

        const participantes =
            metadata?.participants

        if (

            !Array.isArray(participantes) ||

            !participantes.length

        ) {

            return await avisar(

                '❌ No pude obtener los participantes.'
            )
        }

        // ====================================================
        // 🔕 EXCLUIR USUARIOS CON NOTAGALL
        // ====================================================

        const mentions = await filtrarUsuarios(

            conn,

            participantes,

            db.excluidos
        )

        if (!mentions.length) {

            return await avisar(

                '🔕 No hay participantes disponibles para mencionar de forma segura.'
            )
        }

        // ====================================================
        // 🔄 COMPROBAR CAMBIOS EN NOTAGALL
        // ====================================================

        if (

            fs.readFileSync(
                DB_FILE,
                'utf8'
            ) !== db.raw

        ) {

            return await avisar(

                '🔕 Las preferencias de NoTagAll cambiaron. Volvé a usar el comando.'
            )
        }

        // ====================================================
        // 📤 ENVIAR HIDETAG
        //
        // Sin lista visible de participantes.
        // Sin encabezados adicionales.
        // Sin mencionar usuarios protegidos.
        // ====================================================

        envioIniciado = true

        await conTimeout(

            () => {

                // Última comprobación de preferencias.

                if (

                    fs.readFileSync(
                        DB_FILE,
                        'utf8'
                    ) !== db.raw

                ) return

                return conn.sendMessage(

                    chat,

                    {
                        text: texto,

                        mentions
                    }
                )
            },

            CONFIG.timeoutEnvio
        )

    } catch {

        // ====================================================
        // ❌ ERROR CONTROLADO
        //
        // No repetir envíos.
        // No mostrar errores en consola.
        // ====================================================

        if (!envioIniciado) {

            try {

                await avisar(

                    '❌ No se pudo preparar el HT de forma segura. No se enviaron menciones.'
                )

            } catch {}
        }

    } finally {

        // ====================================================
        // 🧹 LIBERAR GRUPO
        // ====================================================

        activos.delete(chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = ['ht']

handler.help = ['ht <mensaje>']

handler.tags = ['group']

handler.group = true

handler.admin = true

export default handler
