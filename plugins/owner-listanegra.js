
// 📂 plugins/propietario-listanegra.js
// 🤖 WHATSAPP-BOT — LISTA NEGRA | AVISO FIX

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve('./database/blacklist.json')

const CONFIG = {
    intervalo: 1800,
    pausa429: 15 * 60 * 1000,
    aviso: true
}

const KEY = Symbol.for('whatsapp-bot.blacklist.aviso')

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        busy: false,
        pausa: 0,
        ultima: 0
    }
}

const mem = globalThis[KEY]

if (!mem.auto) mem.auto = new Map()

const sleep = ms =>
    new Promise(r => setTimeout(r, ms))

const grupo = j =>
    typeof j === 'string' && j.endsWith('@g.us')

const SEP = '━━━━━━━━━━━━━━━━━━━━'

// ============================================================
// 🆔 IDENTIFICADORES
// ============================================================

function normalize(v, domain = 's.whatsapp.net') {

    if (v == null) return ''

    let j = String(v)
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(j)) {
        j = j.replace(/^\+/, '') + '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(j)
        ? j
        : ''
}

const ids = (...v) => [
    ...new Set(
        v.flat(Infinity)
            .map(x => normalize(x))
            .filter(Boolean)
    )
]

const pids = p => ids(
    p?.id,
    p?.jid,
    normalize(p?.lid, 'lid'),
    p?.phoneNumber,
    p?.pn
)

const same = (a, b) =>
    a.some(x => b.includes(x))

const valid = a =>
    a.length &&
    a.filter(j => j.endsWith('@lid')).length <= 1 &&
    a.filter(j => j.endsWith('@s.whatsapp.net')).length <= 1

const rids = (j, d) => ids(
    j,
    normalize(d?.lid, 'lid'),
    d?.phoneNumber,
    Array.isArray(d?.aliases) ? d.aliases : []
)

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function readDB() {

    try {

        const d = JSON.parse(
            fs.readFileSync(FILE, 'utf8')
        )

        if (
            !d ||
            typeof d !== 'object' ||
            Array.isArray(d) ||
            Object.values(d).some(x =>
                !x ||
                typeof x !== 'object' ||
                Array.isArray(x)
            )
        ) {
            throw Error('Base inválida')
        }

        return d

    } catch (e) {

        if (e.code === 'ENOENT') return {}

        throw e
    }
}

function saveDB(d) {

    fs.mkdirSync(path.dirname(FILE), {
        recursive: true
    })

    fs.writeFileSync(
        FILE + '.tmp',
        JSON.stringify(d, null, 2),
        { mode: 0o600 }
    )

    fs.renameSync(FILE + '.tmp', FILE)
}

const lista = d =>
    Object.entries(d).filter(
        ([, v]) => v.banned === true
    )

// ============================================================
// 🔎 BUSCAR USUARIO BLOQUEADO
// ============================================================

function buscar(d, refs) {

    let a = ids(refs)
    const hits = []

    for (let changed = true; changed;) {

        changed = false

        for (const [j, v] of lista(d)) {

            if (
                hits.some(([k]) => k === j) ||
                !same(a, rids(j, v))
            ) continue

            a = ids(a, rids(j, v))

            hits.push([j, v])

            changed = true
        }
    }

    if (!valid(a)) {
        throw Error('Identidad ambigua')
    }

    return { a, hits }
}

// ============================================================
// 👤 BUSCAR PARTICIPANTE
// ============================================================

function persona(meta, refs) {

    if (!Array.isArray(meta?.participants)) {
        throw Error('Participantes no disponibles')
    }

    const found = meta.participants.filter(
        p => same(pids(p), refs)
    )

    if (found.length > 1) {
        throw Error('Identidad ambigua')
    }

    if (
        found.length &&
        !valid(ids(refs, pids(found[0])))
    ) {
        throw Error('Identidad contradictoria')
    }

    return found[0] || null
}

// ============================================================
// 👑 PROTEGER OWNERS, BOT Y CREADOR
// ============================================================

function protegido(conn, meta, p, a) {

    const owners = Array.isArray(global.owner)
        ? global.owner
        : global.owner
            ? [global.owner]
            : []

    const refs = [

        pids(conn.user),

        ...owners.map(o => ids(

            Array.isArray(o)
                ? o[0]
                : typeof o === 'object' && o
                    ? [pids(o), o.number, o.numero]
                    : o
        )),

        ids(meta.owner, meta.ownerPn)
    ]

    return p?.admin === 'superadmin' ||

        refs.some(r =>

            r.length &&
            same(
                a,
                ids(r, pids(persona(meta, r)))
            )
        )
}

// ============================================================
// 🚨 PROTECCIÓN CONTRA ERROR 429
// ============================================================

function rate(e) {

    return [

        e,
        e?.message,
        e?.data,
        e?.status,
        e?.statusCode,
        e?.output?.statusCode

    ].some(x =>

        /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i
            .test(String(x || ''))
    )
}

const paused = () =>
    Date.now() < mem.pausa

function pause() {

    if (!paused()) {

        console.warn(
            '[BLACKLIST] 429: operaciones detenidas temporalmente.'
        )
    }

    mem.pausa = Math.max(
        mem.pausa,
        Date.now() + CONFIG.pausa429
    )
}

async function api(fn) {

    if (paused()) throw Error('PAUSA_429')

    await sleep(
        Math.max(
            0,
            mem.ultima +
            CONFIG.intervalo -
            Date.now()
        )
    )

    if (paused()) throw Error('PAUSA_429')

    try {

        return await fn()

    } catch (e) {

        if (rate(e)) pause()

        throw e

    } finally {

        mem.ultima = Date.now()
    }
}

// ============================================================
// 📢 ENVÍO SEGURO DE AVISOS
// ============================================================

async function enviar(conn, chat, text, mentions) {

    if (paused()) return false

    try {

        await api(() =>

            conn.sendMessage(

                chat,

                mentions?.length
                    ? { text, mentions }
                    : { text }
            )
        )

        return true

    } catch (e) {

        if (!paused()) {

            console.warn(
                '[BLACKLIST] Aviso no enviado:',
                e.message
            )
        }

        return false
    }
}

const motivo = t =>

    String(t || '')
        .replace(/[\x00-\x1f]/g, ' ')
        .trim()
        .slice(0, 160) ||

    'No especificado'

// ============================================================
// 🚫 EXPULSAR Y ENVIAR AVISO
// ============================================================

async function kickUser(conn, chat, refs, meta) {

    if (paused()) return false

    try {

        meta = meta || await api(
            () => conn.groupMetadata(chat)
        )

        const p = persona(meta, refs)

        if (!p) return false

        const a = ids(refs, pids(p))

        if (protegido(conn, meta, p, a)) {
            return false
        }

        const bot = persona(
            meta,
            pids(conn.user)
        )

        if (!bot?.admin) return false

        const jid = p.id || p.jid

        if (!normalize(jid)) return false

        // ====================================================
        // 🚫 EXPULSAR
        // ====================================================

        const result = await api(() => {

            if (!buscar(readDB(), a).hits.length) {
                throw Error('Usuario liberado')
            }

            return conn.groupParticipantsUpdate(
                chat,
                [jid],
                'remove'
            )
        })

        const status = Array.isArray(result)
            ? result[0]?.status
            : result?.status

        if (rate(status)) {

            pause()

            return false
        }

        if (
            status != null &&
            Number(status) !== 200
        ) {
            return false
        }

        // Confirmar salida si no hay estado disponible.

        if (status == null) {

            const fresh = await api(
                () => conn.groupMetadata(chat)
            )

            if (persona(fresh, a)) return false

            if (
                fresh.participants.some(p =>
                    !pids(p).some(j =>
                        a.some(k =>
                            k.split('@')[1] === j.split('@')[1]
                        )
                    )
                )
            ) return false
        }

        console.log(
            '[BLACKLIST] Expulsión aceptada.'
        )

        // ====================================================
        // 📢 AVISO DESPUÉS DE EXPULSAR
        //
        // Sin volver a mencionar al usuario expulsado.
        // Un único mensaje por expulsión.
        // ====================================================

        if (CONFIG.aviso) {

            const record =
                buscar(readDB(), a).hits[0]

            if (record) {

                await enviar(

                    conn,

                    chat,

`🚫 *USUARIO BLOQUEADO — LISTA NEGRA*
${SEP}
👤 @${normalize(jid).split('@')[0]}
📝 *Motivo:* ${motivo(record[1].reason)}
🚷 *Expulsión automática*
${SEP}`
                )
            }
        }

        return true

    } catch (e) {

        if (rate(e)) pause()

        if (!paused()) {

            console.warn(
                '[BLACKLIST] Expulsión:',
                e.message
            )
        }

        return false
    }
}

// ============================================================
// 🎯 SELECCIONAR USUARIO
// ============================================================

function seleccionar(m, cmd, text) {

    const ctx =
        m.msg?.contextInfo ||
        m.message?.extendedTextMessage?.contextInfo ||
        m.contextInfo

    const q = m.quoted

    const menc = ids(
        m.mentionedJid || [],
        ctx?.mentionedJid || []
    )

    // .unln prioriza la mención.

    if (cmd === 'unln' && menc.length) {
        return menc
    }

    // .ln prioriza el mensaje citado.

    if (q || ctx?.stanzaId || ctx?.quotedMessage) {

        if (

            [
                ctx?.remoteJid,
                q?.chat,
                q?.key?.remoteJid
            ]

                .filter(Boolean)
                .some(j => j !== m.chat)

        ) {

            throw Error(
                'Citá un mensaje de este grupo'
            )
        }

        return ids(

            ctx?.participant ||

            q?.key?.participant ||

            q?.sender ||

            q?.participant
        )
    }

    return menc
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        command,
        text = ''
    }
) => {

    if (
        !m.isGroup ||
        !grupo(m.chat) ||
        !conn
    ) return

    const cmd = String(command)
        .toLowerCase()
        .replace(/^\./, '')

    if (

        !['ln', 'unln', 'vln', 'clrn'].includes(cmd) ||

        mem.busy

    ) return

    mem.busy = true

    const reply = (s, a) =>
        enviar(conn, m.chat, s, a)

    try {

        const db = readDB()

        const list = lista(db)

        const input = String(text).trim()

        // ====================================================
        // 📋 VER LISTA NEGRA
        // ====================================================

        if (cmd === 'vln') {

            return await reply(

                list.length

                    ? `🚫 *LISTA NEGRA — ${list.length} USUARIOS*
${SEP}
` +

                        list.map(([j, d], i) =>

`*${i + 1}.* 👤 @${j.split('@')[0]}
📝 ${motivo(d.reason)}`

                        ).join('\n\n') +

                        '\n' + SEP

                    : '✅ *La lista negra está vacía.*',

                list.map(([j]) => normalize(j))
                    .filter(Boolean)
            )
        }

        // ====================================================
        // 🧹 LIMPIAR LISTA NEGRA
        // ====================================================

        if (cmd === 'clrn') {

            for (const [, d] of list) {
                d.banned = false
            }

            saveDB(db)

            return await reply(
                '✅ *LISTA NEGRA VACIADA*'
            )
        }

        // ====================================================
        // 👤 SELECCIONAR PARTICIPANTE
        // ====================================================

        let refs = seleccionar(
            m,
            cmd,
            input
        )

        if (

            cmd === 'unln' &&

            !refs.length &&

            !m.quoted &&

            /^\d+$/.test(input)

        ) {

            const item =
                list[Number(input) - 1]

            if (!item) {

                return await reply(
                    '⚠️ Número de lista inválido.'
                )
            }

            refs = rids(...item)
        }

        if (!valid(refs)) {

            return await reply(
                '⚠️ Citá o mencioná a un solo usuario.'
            )
        }

        // ====================================================
        // 🕊️ LIBERAR USUARIO
        // ====================================================

        if (cmd === 'unln') {

            let f = buscar(db, refs)

            if (!f.hits.length && !paused()) {

                const meta = await api(
                    () => conn.groupMetadata(m.chat)
                )

                const p = persona(meta, refs)

                if (p) {

                    f = buscar(
                        db,
                        ids(refs, pids(p))
                    )
                }
            }

            if (!f.hits.length) {

                return await reply(
                    '⚠️ El usuario no está en la lista negra.'
                )
            }

            for (const [j, d] of f.hits) {

                db[j] = {

                    ...d,

                    banned: false,

                    removedAt: Date.now()
                }
            }

            saveDB(db)

            return await reply(

`✅ *USUARIO LIBERADO*
${SEP}
👤 @${f.hits[0][0].split('@')[0]}
${SEP}`
            )
        }

        // ====================================================
        // 🚫 AGREGAR A LISTA NEGRA
        // ====================================================

        if (paused()) {

            console.warn(
                '[BLACKLIST] Pausa 429 activa.'
            )

            return
        }

        const meta = await api(
            () => conn.groupMetadata(m.chat)
        )

        const p = persona(meta, refs)

        if (!p) {

            return await reply(
                '⚠️ No encontré al participante citado o mencionado.'
            )
        }

        if (
            refs.length > 1 &&
            !refs.every(j => pids(p).includes(j))
        ) {

            return await reply(
                '⚠️ Mencioná a un solo usuario.'
            )
        }

        const a = buscar(
            db,
            ids(refs, pids(p))
        ).a

        // ====================================================
        // 🛡️ EVITAR AUTOEXPULSIONES
        // ====================================================

        const actor = ids(

            m.sender,

            m.key?.participant,

            m.key?.participantAlt,

            m.senderAlt
        )

        const actorP = persona(meta, actor)

        if (

            same(a, ids(actor, pids(actorP))) ||

            protegido(conn, meta, p, a)

        ) {

            return await reply(
                '⛔ Usuario protegido o autoexpulsión.'
            )
        }

        // ====================================================
        // 💾 GUARDAR REGISTRO
        // ====================================================

        const old = buscar(db, a)

        const jid =

            old.hits[0]?.[0] ||

            normalize(p.id || p.jid) ||

            a[0]

        db[jid] = {

            ...db[jid],

            banned: true,

            reason: motivo(
                input.replace(/@\S+/g, '')
            ),

            addedBy: m.sender,

            addedAt: Date.now(),

            aliases: a
        }

        for (const [j] of old.hits) {

            if (j !== jid) {
                db[j].banned = false
            }
        }

        saveDB(db)

        // ====================================================
        // 🔪 EXPULSAR PRIMERO DEL GRUPO ACTUAL
        // ====================================================

        await kickUser(
            conn,
            m.chat,
            a,
            meta
        )

        if (paused()) return

        // ====================================================
        // 🌎 EXPULSIÓN GLOBAL
        // ====================================================

        const groups = await api(
            () => conn.groupFetchAllParticipating()
        )

        for (
            const [g, info]
            of Object.entries(groups || {})
        ) {

            if (paused()) break

            if (!grupo(g) || g === m.chat) {
                continue
            }

            if (

                Array.isArray(info?.participants) &&

                info.participants.length &&

                !persona(info, a)

            ) continue

            await kickUser(conn, g, a)
        }

        // Sin informe global adicional.

    } catch (e) {

        if (rate(e)) pause()

        if (!paused()) {

            console.warn(
                '[BLACKLIST]',
                e.message
            )

            await reply(
                '⚠️ No se completó la operación. Revisá .vln.'
            )
        }

    } finally {

        mem.busy = false
    }
}

// ============================================================
// 🚨 AUTOEXPULSIÓN
// ============================================================

async function auto(conn, m, refs) {

    if (

        !conn ||

        !grupo(m?.chat) ||

        mem.busy ||

        paused() ||

        !refs.length

    ) return

    mem.busy = true

    try {

        const f = buscar(
            readDB(),
            refs
        )

        if (!f.hits.length) return

        const now = Date.now()

        const key =
            m.chat + ':' + f.hits[0][0]

        for (const [k, v] of mem.auto) {

            if (v <= now) {
                mem.auto.delete(k)
            }
        }

        if (

            mem.auto.has(key) ||

            mem.auto.size >= 2000

        ) return

        mem.auto.set(
            key,
            now + 60000
        )

        await kickUser(
            conn,
            m.chat,
            f.a
        )

    } catch (e) {

        if (rate(e)) pause()

    } finally {

        mem.busy = false
    }
}

// ============================================================
// 🚫 EXPULSAR AL HABLAR
// ============================================================

handler.all = async function (m) {

    if (

        !m?.isGroup ||

        m.fromMe ||

        m.key?.fromMe ||

        m.messageStubType

    ) return

    await auto(

        this,

        m,

        ids(

            m.sender,

            m.senderAlt,

            m.key?.participant,

            m.key?.participantAlt
        )
    )
}

// ============================================================
// 🚨 EXPULSAR AL INGRESAR
// ============================================================

handler.before = async function (
    m,
    { conn } = {}
) {

    if (

        !m?.isGroup ||

        ![27, 31].includes(m.messageStubType)

    ) return false

    for (const u of m.messageStubParameters || []) {

        if (paused()) break

        await auto(

            conn || this,

            m,

            typeof u === 'string'
                ? ids(u)
                : pids(u)
        )
    }

    return false
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.command =
    /^(ln|unln|vln|clrn)$/i

handler.help = [
    'ln @usuario [motivo]',
    'unln @usuario',
    'unln número',
    'vln',
    'clrn'
]

handler.tags = ['owner']
handler.rowner = true
handler.group = true

export default handler
