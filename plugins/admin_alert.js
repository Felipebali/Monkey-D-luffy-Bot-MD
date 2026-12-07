
// 📂 plugins/admin-warn.js
// ============================================================
// 🤖 WHATSAPP-BOT — ADMIN WARN V2.1 OWNER ONLY
//
// ✅ Exclusivo para owners del bot
// ✅ Compatibilidad PN / LID
// ✅ Advertencias por grupo
// ✅ Advertir citando o mencionando
// ✅ Retirar advertencias mencionando
// ✅ Despromoción automática al llegar a 3/3
// ✅ Protección de owners, bot y creador
// ✅ Conserva las advertencias si falla la despromoción
// 🚫 Sin acceso para administradores comunes
// 🚫 Sin privados
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve('data/admin_warns.json')

const MAX = 3

const locks = new Set()

const now = () => new Date().toLocaleString(
    'es-UY',
    { timeZone: 'America/Montevideo' }
)

const obj = x =>
    x &&
    typeof x === 'object' &&
    !Array.isArray(x)

const fail = s => {
    throw new Error(s)
}

// ============================================================
// 💾 BASE DE DATOS
// ============================================================

function read() {

    let d

    try {

        d = JSON.parse(
            fs.readFileSync(FILE, 'utf8')
        )

    } catch (e) {

        if (e.code === 'ENOENT') return {}

        throw e
    }

    if (
        !obj(d) ||
        Object.values(d).some(g =>
            !obj(g) ||
            Object.values(g).some(r => !obj(r))
        )
    ) {

        fail('Base de advertencias inválida.')
    }

    return d
}

function save(d) {

    fs.mkdirSync(path.dirname(FILE), {
        recursive: true
    })

    fs.writeFileSync(
        FILE + '.tmp',
        JSON.stringify(d, null, 2),
        { mode: 0o600 }
    )

    fs.renameSync(
        FILE + '.tmp',
        FILE
    )
}

// ============================================================
// 🆔 IDENTIFICADORES PN / LID
// ============================================================

function jid(x, domain = 's.whatsapp.net') {

    if (x == null) return ''

    let s = String(x)
        .trim()
        .toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(s)) {

        s = s.replace(/^\+/, '') +
            '@' + domain
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(s)
        ? s
        : ''
}

const ids = (...x) => [

    ...new Set(

        x.flat(Infinity)
            .map(v => jid(v))
            .filter(Boolean)
    )
]

const part = p => ids(

    p?.id,

    p?.jid,

    jid(p?.lid, 'lid'),

    p?.phoneNumber,

    p?.pn
)

const same = (a, b) =>
    a.some(j => b.includes(j))

const valid = a =>

    a.length &&

    a.filter(
        j => j.endsWith('@lid')
    ).length <= 1 &&

    a.filter(
        j => j.endsWith('@s.whatsapp.net')
    ).length <= 1

const tag = j =>
    '@' + j.split('@')[0]

// ============================================================
// 🔎 BUSCAR PARTICIPANTE
// ============================================================

function find(meta, refs) {

    if (!Array.isArray(meta?.participants)) {

        fail(
            'No pude consultar los participantes.'
        )
    }

    const list = meta.participants.filter(

        p => same(part(p), refs)
    )

    if (list.length > 1) {

        fail(
            'Identidad ambigua. No se aplicaron cambios.'
        )
    }

    return list[0] || null
}

// ============================================================
// 🔄 RESOLVER IDENTIDAD PN / LID
// ============================================================

async function resolve(conn, meta, refs) {

    if (!valid(refs)) {

        fail(
            'Identidad inválida o contradictoria.'
        )
    }

    const initialRefs = refs

    let p = find(meta, refs)

    if (!p && refs.length === 1) {

        const j = refs[0]

        const lid = j.endsWith('@lid')

        const map =
            conn.signalRepository?.lidMapping

        const method = lid
            ? 'getPNForLID'
            : 'getLIDForPN'

        if (typeof map?.[method] === 'function') {

            const alt = jid(

                await map[method](j),

                lid
                    ? 's.whatsapp.net'
                    : 'lid'
            )

            refs = ids(refs, alt)

            p = find(meta, refs)
        }
    }

    if (!p) return null

    const a = ids(refs, part(p))

    if (

        !valid(a) ||

        find(meta, a) !== p ||

        (
            initialRefs.length > 1 &&
            !initialRefs.every(
                j => part(p).includes(j)
            )
        )

    ) {

        fail('Identidad contradictoria.')
    }

    return {

        p,

        a,

        j: jid(p.id || p.jid) || part(p)[0]
    }
}

// ============================================================
// 🎯 SELECCIONAR USUARIO
//
// .admad: prioridad al mensaje citado.
// .unadmad: prioridad al mencionado.
// ============================================================

function selection(m, cmd) {

    const ctx =

        m.msg?.contextInfo ||

        m.message?.extendedTextMessage?.contextInfo ||

        m.contextInfo

    const q = m.quoted

    const mentions = ids(

        m.mentionedJid || [],

        ctx?.mentionedJid || []
    )

    // 🟢 Retirar advertencia mediante mención.

    if (
        cmd === 'unadmad' &&
        mentions.length
    ) {

        return mentions
    }

    // 💬 Dar advertencia mediante cita.

    if (
        q ||
        ctx?.stanzaId ||
        ctx?.quotedMessage
    ) {

        if (

            [
                ctx?.remoteJid,
                q?.chat,
                q?.key?.remoteJid
            ]

                .filter(Boolean)

                .some(j => j !== m.chat)

        ) {

            fail(
                'Citá un mensaje de este grupo.'
            )
        }

        const qid =
            q?.key?.id || q?.id

        if (
            ctx?.stanzaId &&
            qid &&
            ctx.stanzaId !== qid
        ) {

            fail('Cita contradictoria.')
        }

        return ids(

            ctx?.participant ||

            q?.key?.participant ||

            q?.sender ||

            q?.participant
        )
    }

    return mentions
}

// ============================================================
// 👑 OBTENER OWNERS
// ============================================================

function owners() {

    const o = global.owner || []

    return (

        Array.isArray(o)
            ? o
            : [o]

    ).map(v => {

        const x = Array.isArray(v)
            ? v[0]
            : v

        return obj(x)

            ? ids(
                part(x),
                x.number,
                x.numero
            )

            : ids(x)

    }).filter(a => a.length)
}

// ============================================================
// 🛡️ PROTEGER OWNERS, BOT Y CREADOR
// ============================================================

function protectedTarget(
    conn,
    meta,
    t,
    strict = false
) {

    if (

        t.p.admin === 'superadmin' ||

        t.p.isSuperAdmin === true

    ) {

        return true
    }

    const refs = [

        part(conn.user),

        ids(
            meta.owner,
            meta.ownerPn
        ),

        ...owners()

    ].filter(a => a.length)

    if (
        strict &&
        (
            !owners().length ||
            !part(conn.user).length
        )
    ) {

        return true
    }

    for (const ref of refs) {

        const p = find(meta, ref)

        const a = ids(ref, part(p))

        if (
            p === t.p ||
            same(a, t.a)
        ) {

            return true
        }

        if (

            strict &&

            !p &&

            !a.some(j =>

                t.a.some(k =>

                    j.split('@')[1] ===
                    k.split('@')[1]
                )
            )

        ) {

            return true
        }
    }

    return false
}

// ============================================================
// 📋 BUSCAR REGISTROS PN / LID
// ============================================================

function records(g, refs) {

    const a = ids(refs)

    const hits = []

    let changed = true

    while (changed) {

        changed = false

        for (const [j, r] of Object.entries(g)) {

            if (
                hits.some(([k]) => k === j)
            ) continue

            const b = ids(

                j,

                Array.isArray(r.aliases)
                    ? r.aliases
                    : []
            )

            if (!same(a, b)) continue

            hits.push([j, r])

            a.push(
                ...b.filter(k => !a.includes(k))
            )

            changed = true
        }
    }

    if (!valid(a)) {

        fail(
            'Registros PN/LID contradictorios.'
        )
    }

    return {
        a,
        hits
    }
}

// ============================================================
// 📊 CONSTRUIR REGISTRO
// ============================================================

function record(f) {

    const motivos = f.hits.flatMap(

        ([, r]) =>

            Array.isArray(r.motivos)

                ? r.motivos

                : []
    )

    const count = f.hits.reduce(

        (n, [, r]) => n + (

            Number.isSafeInteger(r.count) &&
            r.count >= 0

                ? r.count

                : Array.isArray(r.motivos)

                    ? r.motivos.length

                    : 0
        ),

        0
    )

    return {

        count,

        motivos,

        aliases: f.a,

        updatedAt: now()
    }
}

// ============================================================
// 👮 COMPROBAR ADMINISTRADOR
// ============================================================

const admin = p =>

    ['admin', 'superadmin'].includes(p?.admin) ||

    p?.isAdmin === true ||

    p?.isSuperAdmin === true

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

    // 🚫 Sin privados.

    if (

        !m.isGroup ||

        !String(m.chat).endsWith('@g.us')

    ) return

    // 👑 El permiso de owner principal se comprueba
    // mediante handler.rowner en el handler principal.

    const cmd =
        String(command).toLowerCase()

    // Evitar operaciones simultáneas.

    if (locks.has(m.chat)) return

    locks.add(m.chat)

    const send = (text, mentions = []) =>

        conn.sendMessage(

            m.chat,

            { text, mentions },

            { quoted: m }
        )

    try {

        // ====================================================
        // 📋 LISTAR / LIMPIAR ADVERTENCIAS
        // ====================================================

        if (
            cmd === 'listadmad' ||
            cmd === 'clearadmad'
        ) {

            const db = read()

            const g = db[m.chat] || {}

            const entries = Object.entries(g)

                .filter(
                    ([, r]) => Number(r.count) > 0
                )

            // 🧹 Limpiar todas.

            if (cmd === 'clearadmad') {

                db[m.chat] = {}

                save(db)

                return await send(

`🧹 *ADVERTENCIAS LIMPIADAS*

📊 Registros eliminados: *${entries.length}*`
                )
            }

            if (!entries.length) {

                return await send(

                    '✅ No hay administradores con advertencias activas.'
                )
            }

            return await send(

                '╭━━〔 ⚠️ ADVERTENCIAS DE ADMINS 〕━━⬣\n\n' +

                entries.map(([j, r], i) =>

`┃ ${i + 1}. 👤 ${tag(j)}
┃ ⚠️ ${r.count}/${MAX}
┃ 📝 ${r.motivos?.at(-1)?.motivo || 'Sin motivo'}`

                ).join('\n\n') +

                '\n╰━━━━━━━━━━━━━━━━━━⬣',

                ids(entries.map(([j]) => j))
            )
        }

        // ====================================================
        // 🎯 IDENTIFICAR AL DESTINATARIO
        // ====================================================

        const refs = selection(m, cmd)

        if (!valid(refs)) {

            fail(
                'Citá o mencioná a un solo administrador.'
            )
        }

        const meta =
            await conn.groupMetadata(m.chat)

        const t = await resolve(

            conn,

            meta,

            refs
        )

        if (!t && cmd === 'admad') {

            fail(

                'No encontré al administrador citado o mencionado en el grupo.'
            )
        }

        const db = read()

        const g = db[m.chat] ||
            (db[m.chat] = {})

        const f = records(

            g,

            t ? t.a : refs
        )

        const r = record(f)

        const j =

            t?.j ||

            f.hits[0]?.[0] ||

            refs[0]

        // Guardar un único registro PN/LID.

        const put = () => {

            for (const [k] of f.hits) {

                delete g[k]
            }

            if (r.count > 0) {

                g[j] = r
            }

            save(db)
        }

        // ====================================================
        // 📜 VER HISTORIAL
        // ====================================================

        if (cmd === 'veradmad') {

            if (!r.count) {

                return await send(

                    `✅ ${tag(j)} no tiene advertencias activas.`,

                    [j]
                )
            }

            return await send(

`╭━━〔 📜 HISTORIAL DE ADVERTENCIAS 〕━━⬣
👤 ${tag(j)}
📊 Total: *${r.count}/${MAX}*

` +

                r.motivos.map((v, i) =>

`⚠️ *Advertencia ${i + 1}*
📝 ${v.motivo}
🕒 ${v.fecha || 'Fecha desconocida'}
👮 Por: ${tag(jid(v.otorgadaPor) || 'desconocido')}`

                ).join('\n\n') +

                '\n╰━━━━━━━━━━━━━━━━━━⬣',

                ids(
                    j,
                    r.motivos.map(
                        v => v.otorgadaPor
                    )
                )
            )
        }

        // ====================================================
        // 🟢 RETIRAR UNA ADVERTENCIA
        // ====================================================

        if (cmd === 'unadmad') {

            if (!r.count) {

                return await send(

                    `✅ ${tag(j)} no tiene advertencias.`,

                    [j]
                )
            }

            r.count--

            r.motivos.pop()

            put()

            return await send(

`🟢 *ADVERTENCIA RETIRADA*

👤 ${tag(j)}
📋 Advertencias: *${r.count}/${MAX}*`,

                [j]
            )
        }

        // ====================================================
        // ⚠️ DAR ADVERTENCIA
        // ====================================================

        if (cmd !== 'admad') return

        if (!admin(t.p)) {

            fail(

                'Este sistema está destinado únicamente a administradores.'
            )
        }

        // ====================================================
        // 🚫 PROTEGER AL EJECUTOR
        // ====================================================

        const actor = ids(

            m.sender,

            m.senderAlt,

            m.key?.participant,

            m.key?.participantAlt,

            m.participant
        )

        if (

            same(actor, t.a) ||

            find(meta, actor) === t.p

        ) {

            fail(
                'No podés advertirte a vos mismo.'
            )
        }

        // ====================================================
        // 👑 PROTEGER OWNERS
        // ====================================================

        if (protectedTarget(conn, meta, t)) {

            fail(

                '👑 Usuario protegido: owner, bot o creador del grupo.'
            )
        }

        // ====================================================
        // 📝 MOTIVO
        // ====================================================

        const reason = String(text)

            .replace(/@\S+/g, '')

            .trim()

            .slice(0, 300) ||

            'Sin motivo especificado.'

        // ====================================================
        // 📊 GUARDAR ADVERTENCIA
        // ====================================================

        if (r.count < MAX) {

            r.count++

            r.motivos.push({

                motivo: reason,

                fecha: now(),

                otorgadaPor: jid(m.sender)
            })

            put()
        }

        // ====================================================
        // ⚠️ ADVERTENCIA NORMAL
        // ====================================================

        if (r.count < MAX) {

            return await send(

`⚠️ *ADVERTENCIA DE ADMINISTRADOR*

👤 ${tag(j)}
📝 Motivo: ${reason}
📋 Advertencias: *${r.count}/${MAX}*
⏳ Restantes: *${MAX - r.count}*

${r.count === MAX - 1

    ? '🚨 ¡La próxima advertencia provocará la despromoción!'

    : 'Al alcanzar 3 advertencias será despromovido.'}`,

                [j]
            )
        }

        // ====================================================
        // 🚨 LÍMITE DE TRES ADVERTENCIAS
        // ====================================================

        if (protectedTarget(conn, meta, t, true)) {

            fail(

                'Límite alcanzado. Advertencias guardadas; no pude descartar una identidad protegida PN/LID.'
            )
        }

        // Comprobar que el bot sea administrador.

        if (!admin(find(meta, part(conn.user)))) {

            fail(

                'Límite alcanzado. Advertencias guardadas; el bot debe ser administrador.'
            )
        }

        // ====================================================
        // 🔥 QUITAR ADMINISTRADOR
        //
        // No expulsa al usuario.
        // ====================================================

        const result = await conn.groupParticipantsUpdate(

            m.chat,

            [t.j],

            'demote'
        )

        const status = Array.isArray(result)

            ? result[0]?.status

            : result?.status

        // No eliminar advertencias si falla.

        if (

            status != null &&

            Number(status) !== 200

        ) {

            fail(

                `WhatsApp rechazó la despromoción (${status}). Advertencias conservadas.`
            )
        }

        // Confirmar si no devuelve estado.

        if (status == null) {

            const fresh =
                await conn.groupMetadata(m.chat)

            const p = find(fresh, t.a)

            if (!p || admin(p)) {

                fail(

                    'Despromoción sin confirmar. Advertencias conservadas.'
                )
            }
        }

        // ====================================================
        // 🧹 REINICIAR ADVERTENCIAS
        //
        // Solo después de confirmar la operación.
        // ====================================================

        const freshDB = read()

        const group =
            freshDB[m.chat] || {}

        for (

            const [k]

            of records(group, t.a).hits

        ) {

            delete group[k]
        }

        save(freshDB)

        // ====================================================
        // 📢 AVISO DE DESPROMOCIÓN
        // ====================================================

        return await send(

`🚫 *ADMINISTRADOR DESPROMOVIDO*

👤 ${tag(j)}
⚠️ Motivo final: ${r.motivos.at(-1)?.motivo || reason}
📋 Alcanzó *${MAX}/${MAX}* advertencias.
🧹 Advertencias reiniciadas.`,

            [j]
        )

    } catch (e) {

        console.warn(

            '[ADMIN-WARN]',

            e?.message || 'Error desconocido'
        )

        // No insistir si WhatsApp devuelve 429.

        if (

            !/rate[-_ ]?overlimit|too many requests|rate limit|\b429\b/i

                .test(String(e?.message)) &&

            Number(e?.data) !== 429 &&

            Number(e?.output?.statusCode) !== 429

        ) {

            try {

                await send(

                    '⚠️ ' +

                    String(

                        e?.message ||

                        'No se pudo completar la operación.'

                    ).slice(0, 220)
                )

            } catch {}
        }

    } finally {

        locks.delete(m.chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = [

    'admad',

    'unadmad',

    'listadmad',

    'veradmad',

    'clearadmad'
]

// 👥 Exclusivamente grupos.

handler.group = true

// 🚫 Los administradores comunes no tienen acceso.

handler.admin = false

// 👑 Exclusivamente owners principales del bot.

handler.rowner = true

// ============================================================
// 📖 AYUDA
// ============================================================

handler.help = [

    'admad @usuario <motivo>',

    'unadmad @usuario',

    'listadmad',

    'veradmad @usuario',

    'clearadmad'
]

handler.tags = ['admin']

export default handler
