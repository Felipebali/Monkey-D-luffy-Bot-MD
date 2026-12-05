
// 📂 plugins/grupos-Tag.js
// ============================================================
// 🤖 WHATSAPP-BOT
// 📢 TAG V2.0 — NOTAGALL SYNC
//
// ✅ Vinculado al .notagall de TagAll
// ✅ Base de datos compartida
// ✅ Compatibilidad PN / LID
// ✅ Texto, imágenes, videos, audios y stickers
// ✅ Sin menciones duplicadas
// ✅ Sin privados
// ✅ Sin cooldown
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

const TIMEOUT_ID = 1200
const MAX_TIEMPO_IDS = 12000
const WORKERS = 8

const activos = new Set()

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

                    () => reject(
                        new Error('Tiempo agotado')
                    ),

                    ms
                )
            })
        ])

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES
// ============================================================

function normalizarJid(valor) {

    if (typeof valor !== 'string') return ''

    let jid = valor
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid =
            jid.replace(/^\+/, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)

        ? jid

        : ''
}

// ============================================================
// 👥 ELIMINAR IDENTIDADES DUPLICADAS
// ============================================================

function ids(...valores) {

    return [...new Set(

        valores
            .flat(Infinity)
            .map(normalizarJid)
            .filter(Boolean)
    )]
}

function comoLid(valor) {

    const v = String(valor || '').trim()

    return /^\d+$/.test(v)

        ? `${v}@lid`

        : v
}

// ============================================================
// 👤 IDENTIDADES DEL PARTICIPANTE
// ============================================================

function idsParticipante(p = {}) {

    return ids(
        p.id,
        p.jid,
        comoLid(p.lid),
        p.phoneNumber,
        p.pn,
        p.participant,
        p.participantAlt
    )
}

// ============================================================
// 🔕 LEER LA BASE DE DATOS DE NOTAGALL
//
// Usa exactamente la misma base de datos que TagAll.
// No crea otra base ni modifica las preferencias.
// ============================================================

function leerNoTagAll() {

    const raw = fs.readFileSync(
        DB_FILE,
        'utf8'
    )

    const data = JSON.parse(raw)

    if (!Array.isArray(data.usuarios)) {

        throw new Error(
            'NoTagAll inválido'
        )
    }

    const excluidos = data.usuarios.map(u => {

        if (
            !u ||
            !Array.isArray(u.ids)
        ) {

            throw new Error(
                'Registro inválido'
            )
        }

        const lista = ids(u.ids)

        if (
            !lista.length ||
            u.ids.some(j => !normalizarJid(j))
        ) {

            throw new Error(
                'Identidad inválida'
            )
        }

        return lista
    })

    return {
        raw,
        excluidos
    }
}

// ============================================================
// 📱 COMPROBAR TIPOS DE IDENTIDAD
// ============================================================

function tienePN(lista) {

    return lista.some(
        j => j.endsWith('@s.whatsapp.net')
    )
}

function tieneLID(lista) {

    return lista.some(
        j => j.endsWith('@lid')
    )
}

// ============================================================
// 🔄 RESOLVER PN / LID
// ============================================================

async function resolverIds(
    conn,
    lista,
    limite
) {

    lista = ids(lista)

    if (
        !lista.length ||
        (
            tienePN(lista) &&
            tieneLID(lista)
        )
    ) return lista

    const mapping =
        conn.signalRepository?.lidMapping

    const jid = lista[0]

    const lid = jid.endsWith('@lid')

    const metodo = lid

        ? 'getPNForLID'

        : 'getLIDForPN'

    const ms = Math.min(
        TIMEOUT_ID,
        limite - Date.now()
    )

    if (
        !mapping ||
        typeof mapping[metodo] !== 'function' ||
        ms <= 0
    ) return lista

    let timer

    try {

        const alt = await Promise.race([

            Promise.resolve().then(
                () => mapping[metodo](jid)
            ),

            new Promise(resolve => {

                timer = setTimeout(
                    () => resolve(null),
                    ms
                )
            })
        ])

        return ids(
            lista,
            lid ? alt : comoLid(alt)
        )

    } catch {

        return lista

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// ⚡ PROCESAMIENTO EN PARALELO
// Evita sobrecargar el servidor.
// ============================================================

async function procesar(lista, fn) {

    let cursor = 0

    const resultados =
        new Array(lista.length)

    await Promise.all(

        Array.from(
            {
                length: Math.min(
                    WORKERS,
                    lista.length
                )
            },

            async () => {

                while (cursor < lista.length) {

                    const i = cursor++

                    resultados[i] = await fn(
                        lista[i]
                    )
                }
            }
        )
    )

    return resultados
}

// ============================================================
// 🔕 FILTRAR PARTICIPANTES CON NOTAGALL
// ============================================================

async function filtrarUsuarios(
    conn,
    participantes,
    registros
) {

    const limite =
        Date.now() + MAX_TIEMPO_IDS

    const gruposIds = participantes

        .filter(Boolean)

        .map(p => ({
            p,
            ids: idsParticipante(p)
        }))

    // Resolver las identidades de los usuarios excluidos.

    const adicionales = await procesar(

        registros,

        lista => resolverIds(
            conn,
            lista,
            limite
        )
    )

    // Resolver participantes e identidad del bot.

    const [botIds, miembros] = await Promise.all([

        resolverIds(

            conn,

            idsParticipante(
                conn.user || {}
            ),

            limite
        ),

        procesar(

            gruposIds,

            async miembro => ({

                ...miembro,

                ids: await resolverIds(

                    conn,

                    miembro.ids,

                    limite
                )
            })
        )
    ])

    // ========================================================
    // 🔗 VINCULAR IDENTIDADES RELACIONADAS
    // ========================================================

    const enlaces = new Map()

    for (const lista of [

        ...adicionales,

        ...miembros.map(x => x.ids),

        botIds

    ]) {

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

        const resultado =
            new Set(lista)

        for (const jid of resultado) {

            for (
                const otro of
                enlaces.get(jid) || []
            ) {

                resultado.add(otro)
            }
        }

        return [...resultado]
    }

    // ========================================================
    // 🔕 IDENTIDADES PROTEGIDAS POR NOTAGALL
    // ========================================================

    const protegidos = adicionales.map(
        ampliar
    )

    const bloqueados = new Set(
        protegidos.flat()
    )

    const requierePN = protegidos.some(
        lista => !tieneLID(lista)
    )

    const requiereLID = protegidos.some(
        lista => !tienePN(lista)
    )

    const botCompleto = ampliar(botIds)

    const vistos = new Set()

    const users = []

    // ========================================================
    // 👥 FILTRAR MENCIONES
    // ========================================================

    for (const miembro of miembros) {

        const lista = ampliar(
            miembro.ids
        )

        const jid =
            normalizarJid(miembro.p.id) ||
            lista[0]

        if (!jid) continue

        // 🤖 Excluir al propio bot.

        if (
            lista.some(
                j => botCompleto.includes(j)
            )
        ) continue

        // 🔕 Excluir usuarios con .notagall.
        // 🚫 Evitar menciones duplicadas.

        if (

            lista.some(

                j =>
                    bloqueados.has(j) ||
                    vistos.has(j)
            )

        ) continue

        // Si no se puede comprobar correctamente
        // la identidad, no arriesgar una mención.

        if (

            (requierePN && !tienePN(lista)) ||

            (requiereLID && !tieneLID(lista))

        ) continue

        lista.forEach(
            j => vistos.add(j)
        )

        users.push(jid)
    }

    return users
}

// ============================================================
// 🖼️ PREPARAR EL MENSAJE
// Compatible con texto, imagen, video, audio y sticker.
// ============================================================

async function prepararMensaje(m, text) {

    const q = m.quoted || m

    const tipo = q.mtype || ''

    const msg = q.msg || {}

    // Respetar los archivos de visualización única.

    if (

        msg.viewOnce ||

        q.viewOnce ||

        /^viewOnceMessage/i.test(tipo)

    ) {

        throw new Error(
            'Contenido de visualización única'
        )
    }

    const texto =

        String(text || '').trim() ||

        (
            m.quoted

                ? String(
                    q.text ||
                    msg.caption ||
                    ''
                ).trim()

                : ''
        )

    // ========================================================
    // 💬 MENSAJE DE TEXTO
    // ========================================================

    if (![

        'imageMessage',

        'videoMessage',

        'audioMessage',

        'stickerMessage'

    ].includes(tipo)) {

        return texto

            ? { text: texto }

            : null
    }

    // ========================================================
    // 📦 OBTENER MULTIMEDIA
    // ========================================================

    if (typeof q.download !== 'function') {

        throw new Error(
            'No se puede obtener el archivo'
        )
    }

    const media = await conTimeout(

        () => q.download(),

        30000
    )

    if (
        !Buffer.isBuffer(media) ||
        !media.length
    ) {

        throw new Error(
            'Archivo inválido'
        )
    }

    switch (tipo) {

        // ====================================================
        // 🖼️ IMÁGENES
        // ====================================================

        case 'imageMessage':

            return {
                image: media,
                caption: texto
            }

        // ====================================================
        // 🎬 VIDEOS
        // ====================================================

        case 'videoMessage':

            return {

                video: media,

                caption: texto,

                mimetype:
                    msg.mimetype ||
                    'video/mp4'
            }

        // ====================================================
        // 🎧 AUDIOS
        // ====================================================

        case 'audioMessage':

            return {

                audio: media,

                mimetype:
                    msg.mimetype ||
                    'audio/mpeg',

                ptt: Boolean(msg.ptt)
            }

        // ====================================================
        // 🎨 STICKERS
        // ====================================================

        case 'stickerMessage':

            return {
                sticker: media
            }
    }
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text,
        participants,
        groupMetadata,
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

    // ========================================================
    // 🛡️ EVITAR EJECUCIONES SIMULTÁNEAS
    // ========================================================

    if (activos.has(m.chat)) return

    activos.add(m.chat)

    const p = usedPrefix || '.'

    let envioIniciado = false

    // ========================================================
    // 🔔 AVISOS SIN MENCIONES
    // ========================================================

    async function avisar(texto) {

        envioIniciado = true

        await conTimeout(

            () => conn.sendMessage(

                m.chat,

                {
                    text: texto
                }
            ),

            15000
        )
    }

    try {

        // ====================================================
        // 🔕 CARGAR PREFERENCIAS DE NOTAGALL
        // ====================================================

        const db = leerNoTagAll()

        // ====================================================
        // 👥 OBTENER PARTICIPANTES
        // ====================================================

        let miembros =

            Array.isArray(participants) &&
            participants.length

                ? participants

                : groupMetadata?.participants

        if (

            !Array.isArray(miembros) ||

            !miembros.length

        ) {

            miembros = (

                await conTimeout(

                    () => conn.groupMetadata(m.chat),

                    5000
                )

            ).participants || []
        }

        // ====================================================
        // 🔕 EXCLUIR A QUIENES TIENEN NOTAGALL
        // ====================================================

        const users = await filtrarUsuarios(

            conn,

            miembros,

            db.excluidos
        )

        if (!users.length) {

            return await avisar(

                '🔕 No hay participantes disponibles para mencionar de forma segura.'
            )
        }

        // ====================================================
        // 📨 PREPARAR CONTENIDO
        // ====================================================

        const contenido = await prepararMensaje(

            m,

            text
        )

        if (!contenido) {

            return await avisar(

                `🐉 Usá *${p}tag <texto>* o citá un mensaje.`
            )
        }

        // ====================================================
        // 🔄 COMPROBAR CAMBIOS EN NOTAGALL
        //
        // Si alguien cambia su preferencia mientras
        // se prepara el archivo, cancelar el envío.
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
        // 📤 ENVIAR TAG FILTRADO
        //
        // Se construye un mensaje nuevo.
        // No se copian menciones anteriores del mensaje citado.
        // ====================================================

        envioIniciado = true

        await conTimeout(

            () => {

                // Última comprobación antes del envío.

                if (

                    fs.readFileSync(
                        DB_FILE,
                        'utf8'
                    ) !== db.raw

                ) return

                return conn.sendMessage(

                    m.chat,

                    {

                        ...contenido,

                        mentions: users
                    }
                )
            },

            60000
        )

    } catch {

        // ====================================================
        // ❌ ERROR CONTROLADO
        // Sin repetir envíos ni mostrar datos en consola.
        // ====================================================

        if (!envioIniciado) {

            try {

                await avisar(

                    '❌ No se pudo preparar el Tag de forma segura. No se enviaron menciones.'
                )

            } catch {}
        }

    } finally {

        // ====================================================
        // 🧹 LIBERAR GRUPO
        // ====================================================

        activos.delete(m.chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = ['tag']

handler.tags = ['grupo']

handler.command = ['tag']

handler.group = true

handler.admin = true

export default handler
