
// 📂 plugins/propietario-listanegra.js
// ============================================================
// 🤖 WHATSAPP-BOT — LISTA NEGRA V2.0 ULTRA
// 🛡️ SAFE IDENTITY EDITION
//
// ✅ Identificación PN / LID
// ✅ Prioridad al mensaje citado
// ✅ Liberar mediante menciones
// ✅ Base de datos compatible
// ✅ Expulsiones individuales
// ✅ Protección ante error 429
// ✅ Autoexpulsión al hablar o ingresar
// ✅ Protección de owners
// 🚫 Sin privados
// 🚫 Sin spam en consola
// ============================================================

import fs from 'node:fs'
import path from 'node:path'

const FILE = path.resolve('./database/blacklist.json')

const CONFIG = {
    intervalo: 2000,
    pausa429: 15 * 60 * 1000,
    autoIntervalo: 60000,
    maxAuto: 2000,
    maxLista: 20,
    avisosExpulsion: true
}

// ============================================================
// 🧠 MEMORIA GLOBAL
// ============================================================

const KEY = Symbol.for('whatsapp-bot.blacklist.v2')

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        ocupado: false,
        pausa: 0,
        ultima: 0,
        auto: new Map()
    }
}

const memoria = globalThis[KEY]

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

const grupo = jid =>
    typeof jid === 'string' && jid.endsWith('@g.us')

const objeto = v =>
    v && typeof v === 'object' && !Array.isArray(v)

const fallo = mensaje => {
    throw new Error(mensaje)
}

// ============================================================
// 🆔 IDENTIFICADORES PN / LID
// ============================================================

function normalize(value, domain = 's.whatsapp.net') {

    if (typeof value !== 'string') return ''

    let jid = value.trim().toLowerCase()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d ()-]+$/.test(jid)) {

        jid = jid.replace(/\D/g, '') + '@' + domain
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)
        ? jid
        : ''
}

const ids = (...v) => [

    ...new Set(
        v.flat(Infinity)
            .map(x => normalize(x))
            .filter(Boolean)
    )
]

const coincide = (a, b) =>
    a.some(x => b.includes(x))

const comparable = (a, b) =>
    a.some(x =>
        b.some(y =>
            x.split('@')[1] === y.split('@')[1]
        )
    )

// ============================================================
// 🛡️ VERIFICAR IDENTIDADES
// ============================================================

function verificar(a) {

    if (
        !a.length ||
        a.filter(x => x.endsWith('@lid')).length > 1 ||
        a.filter(x => x.endsWith('@s.whatsapp.net')).length > 1
    ) {

        fallo('Identidad incompleta o contradictoria.')
    }

    return a
}

// ============================================================
// 👤 IDENTIDADES DEL PARTICIPANTE
// ============================================================

function participantIds(p = {}) {

    return ids(
        p.id,
        p.jid,
        normalize(p.lid, 'lid'),
        p.phoneNumber,
        p.phone,
        p.pn,
        p.participant,
        p.participantAlt
    )
}

function recordIds(jid, data = {}) {

    return ids(
        jid,
        normalize(data.lid, 'lid'),
        data.phoneNumber,
        Array.isArray(data.aliases)
            ? data.aliases
            : []
    )
}

// ============================================================
// 🔎 ENCONTRAR PARTICIPANTE
// ============================================================

function findParticipant(meta, refs) {

    const members = meta?.participants

    if (!Array.isArray(members)) {

        fallo('Participantes no disponibles.')
    }

    const found = members.filter(p =>
        coincide(participantIds(p), refs)
    )

    if (found.length > 1) {

        fallo('Más de una identidad coincide.')
    }

    if (!found.length) return null

    verificar(
        ids(refs, participantIds(found[0]))
    )

    return found[0]
}

function expandir(meta, refs) {

    verificar(refs)

    const p = findParticipant(meta, refs)

    return verificar(
        ids(refs, p ? participantIds(p) : [])
    )
}

// ============================================================
// 👑 OWNERS DEL BOT
// ============================================================

function owners() {

    const list = global.owner

    if (!Array.isArray(list) || !list.length) {

        fallo('Owners no configurados.')
    }

    return list.map(v => {

        const x = Array.isArray(v)
            ? v[0]
            : v

        return verificar(

            typeof x === 'object' && x

                ? ids(
                    participantIds(x),
                    x.number,
                    x.numero
                )

                : ids(x)
        )
    })
}

// ============================================================
// 🛡️ PROTECCIÓN DE USUARIOS
// ============================================================

function protegido(conn, meta, refs, p) {

    if (
        p?.admin === 'superadmin' ||
        p?.isSuperAdmin === true
    ) {

        return true
    }

    const bot = verificar(
        participantIds(conn.user || {})
    )

    const creador = ids(
        meta.owner,
        meta.ownerPn
    )

    const protegidos = [
        bot,
        ...owners()
    ]

    if (creador.length) {

        protegidos.push(creador)
    }

    return protegidos.some(x => {

        const a = expandir(meta, x)

        return coincide(refs, a) ||
            !comparable(refs, a)
    })
}

// ============================================================
// 💾 BASE DE DATOS ORIGINAL
//
// Conserva database/blacklist.json.
// No sobrescribe una base dañada.
// ============================================================

function readDB() {

    let data

    try {

        data = JSON.parse(
            fs.readFileSync(FILE, 'utf8')
        )

    } catch (e) {

        if (e.code === 'ENOENT') return {}

        throw e
    }

    if (
        !objeto(data) ||
        Object.values(data).some(x => !objeto(x))
    ) {

        fallo('Base de lista negra inválida.')
    }

    return data
}

function saveDB(db) {

    fs.mkdirSync(path.dirname(FILE), {
        recursive: true
    })

    fs.writeFileSync(
        FILE + '.tmp',
        JSON.stringify(db, null, 2),
        {
            mode: 0o600
        }
    )

    fs.renameSync(
        FILE + '.tmp',
        FILE
    )
}

// ============================================================
// 📋 OBTENER USUARIOS BLOQUEADOS
// ============================================================

function lista(db) {

    return Object.entries(db)

        .filter(([, d]) => d.banned === true)

        .sort((a, b) =>
            Number(a[1].addedAt || 0) -
            Number(b[1].addedAt || 0)
        )
}

// ============================================================
// 🔄 BUSCAR REGISTROS MEDIANTE PN / LID
// ============================================================

function buscar(db, refs) {

    let aliases = verificar(ids(refs))

    const found = new Map()

    let cambio = true

    while (cambio) {

        cambio = false

        for (const [jid, data] of lista(db)) {

            if (found.has(jid)) continue

            const a = recordIds(jid, data)

            if (!coincide(aliases, a)) continue

            aliases = verificar(
                ids(aliases, a)
            )

            found.set(jid, data)

            cambio = true
        }
    }

    return {
        registros: [...found],
        aliases
    }
}

// ============================================================
// 📝 UTILIDADES
// ============================================================

const safe = (v, max = 120) =>

    String(v || 'Sin motivo especificado')

        .replace(
            /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,
            ' '
        )

        .trim()

        .slice(0, max) ||

    'Sin motivo especificado'

function fecha(v) {

    const d = new Date(Number(v))

    return v && !isNaN(d.getTime())

        ? d.toLocaleDateString('es-UY', {

            timeZone: 'America/Montevideo'
        })

        : 'Sin fecha'
}

// ============================================================
// 🚨 PROTECCIÓN CONTRA RATE-OVERLIMIT
// ============================================================

function es429(e) {

    return [
        e,
        e?.data,
        e?.status,
        e?.statusCode,
        e?.output?.statusCode,
        e?.data?.statusCode,
        e?.message
    ].some(v =>

        /(?:^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i

            .test(String(v || ''))
    )
}

function pausar() {

    if (Date.now() >= memoria.pausa) {

        console.warn(
            '[BLACKLIST] WhatsApp limitó las solicitudes (429). Operaciones pausadas.'
        )
    }

    memoria.pausa = Math.max(

        memoria.pausa,

        Date.now() + CONFIG.pausa429
    )
}

const pausado = () =>
    Date.now() < memoria.pausa

// ============================================================
// ⏱️ CONTROLAR SOLICITUDES
// ============================================================

async function api(fn) {

    if (pausado()) fallo('PAUSA_429')

    await sleep(

        Math.max(
            0,
            memoria.ultima +
            CONFIG.intervalo -
            Date.now()
        )
    )

    if (pausado()) fallo('PAUSA_429')

    try {

        return await fn()

    } catch (e) {

        if (es429(e)) pausar()

        throw e

    } finally {

        memoria.ultima = Date.now()
    }
}

// ============================================================
// 📤 ENVÍO SEGURO SIN REINTENTOS
// ============================================================

async function enviar(
    conn,
    chat,
    text,
    mentions = []
) {

    if (pausado()) return false

    try {

        await api(() =>
            conn.sendMessage(chat, {
                text,
                mentions
            })
        )

        return true

    } catch {

        return false
    }
}

// ============================================================
// 🎯 DETECTAR DESTINATARIO
//
// 1. Mensaje citado.
// 2. Usuario mencionado.
// 3. Número explícito.
//
// Nunca seleccionar automáticamente m.sender.
// ============================================================

function contextos(m) {

    return [
        m.msg?.contextInfo,
        m.contextInfo,
        m.message?.extendedTextMessage?.contextInfo
    ]
}

function objetivo(m, text) {

    const contexts = contextos(m)

    const ctx = contexts.find(c =>
        c?.stanzaId || c?.quotedMessage
    )

    const q = m.quoted

    // ========================================================
    // 💬 PRIORIDAD ABSOLUTA AL CITADO
    // ========================================================

    if (q || ctx) {

        if (
            [
                ctx?.remoteJid,
                q?.chat,
                q?.key?.remoteJid
            ]
                .filter(Boolean)
                .some(x => x !== m.chat)
        ) {

            fallo('Citá un mensaje de este grupo.')
        }

        const qid = q?.key?.id || q?.id

        if (
            ctx?.stanzaId &&
            qid &&
            ctx.stanzaId !== qid
        ) {

            fallo('Cita contradictoria.')
        }

        return {

            refs: verificar(

                ids(
                    ctx?.participant,
                    q?.sender,
                    q?.participant,
                    q?.key?.participant,
                    q?.key?.participantAlt
                )
            ),

            numero: false
        }
    }

    // ========================================================
    // 👤 USUARIO MENCIONADO
    // ========================================================

    const refs = ids(

        m.mentionedJid || [],

        contexts.flatMap(c =>
            c?.mentionedJid || []
        )
    )

    if (refs.length > 1) {

        fallo('Mencioná solamente a un usuario.')
    }

    if (refs.length) {

        return {
            refs: verificar(refs),
            numero: false
        }
    }

    // ========================================================
    // 📱 NÚMERO O LID EXPLÍCITO
    // ========================================================

    const n = text.match(
        /^(\+?\d{7,15}(?:@s\.whatsapp\.net|@lid)?)(?:\s|$)/i
    )

    if (n) {

        return {
            refs: verificar(ids(n[1])),
            numero: true
        }
    }

    fallo('Mencioná al usuario o citá su mensaje.')
}

// ============================================================
// 🚫 EXPULSIÓN INDIVIDUAL
// ============================================================

async function expulsar(conn, chat, refs) {

    if (pausado()) return 'pausa'

    try {

        const meta = await api(() =>
            conn.groupMetadata(chat)
        )

        const p = findParticipant(meta, refs)

        if (!p) return 'ausente'

        const a = verificar(
            ids(refs, participantIds(p))
        )

        // 👑 Usuarios protegidos.

        if (protegido(conn, meta, a, p)) {

            return 'protegido'
        }

        // 🤖 Verificar que el bot sea admin.

        const bot = findParticipant(
            meta,
            participantIds(conn.user || {})
        )

        if (
            !bot ||
            !['admin', 'superadmin'].includes(bot.admin)
        ) {

            return 'sinAdmin'
        }

        const jid = normalize(p.id)

        if (!jid) return 'identidad'

        // Verificar que el usuario siga bloqueado.

        const actual = buscar(
            readDB(),
            a
        )

        if (!actual.registros.length) {

            return 'liberado'
        }

        // ====================================================
        // 🚫 EXPULSAR
        // ====================================================

        const result = await api(() => {

            if (
                !buscar(readDB(), a).registros.length
            ) {

                fallo('LIBERADO')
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

        // Detener operaciones ante un 429.

        if (es429(status)) {

            pausar()

            return 'pausa'
        }

        if (Number(status) !== 200) {

            return 'sinConfirmar'
        }

        // ====================================================
        // 📢 AVISO DE EXPULSIÓN
        //
        // Un único aviso, sin reintentos.
        // ====================================================

        if (CONFIG.avisosExpulsion) {

            const reason =
                actual.registros[0][1].reason

            const ok = await enviar(

                conn,

                chat,

                `╭━━〔 🛡️ *WHATSAPP-BOT* 〕━━⬣
┃ ⛔ *USUARIO EXPULSADO*
┃
┃ 👤 @${jid.split('@')[0]}
┃ 📝 Motivo: ${safe(reason)}
┃ 🛡️ Lista negra global
╰━━━━━━━━━━━━━━━━━━⬣`,

                [jid]
            )

            return ok
                ? 'avisado'
                : 'expulsado'
        }

        return 'expulsado'

    } catch (e) {

        if (es429(e)) pausar()

        return pausado()

            ? 'pausa'

            : e.message === 'LIBERADO'

                ? 'liberado'

                : 'error'
    }
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        command,
        text = '',
        isROwner
    } = {}
) => {

    // Exclusivamente grupos.

    if (
        !conn ||
        !m.isGroup ||
        !grupo(m.chat)
    ) return

    // Exclusivamente owners principales.

    if (
        !isROwner &&
        !m.fromMe &&
        !m.key?.fromMe
    ) return

    // Evitar operaciones simultáneas.

    if (memoria.ocupado) return

    const cmd = String(command || '')
        .toLowerCase()

    if (
        !['ln', 'unln', 'vln', 'clrn'].includes(cmd)
    ) return

    memoria.ocupado = true

    const reply = (msg, mentions = []) =>
        enviar(conn, m.chat, msg, mentions)

    try {

        const db = readDB()

        const entries = lista(db)

        // ====================================================
        // 📋 VER LISTA NEGRA
        // ====================================================

        if (cmd === 'vln') {

            return await reply(

                `╭━━〔 🛡️ *LISTA NEGRA GLOBAL* 〕━━⬣
┃ 👥 Total: ${entries.length}
` +

                entries
                    .slice(0, CONFIG.maxLista)
                    .map(([jid, d], i) =>

                        `┃ ${i + 1}. @${jid.split('@')[0]}
┃ 📝 ${safe(d.reason, 90)}
┃ 📅 ${fecha(d.addedAt)}`

                    )
                    .join('\n') +

                `\n╰━━━━━━━━━━━━━━━━━━⬣
${entries.length > CONFIG.maxLista
    ? 'Se muestran los primeros 20.\n'
    : ''}Usá .unln <posición> o mencioná al usuario.`,

                entries
                    .slice(0, CONFIG.maxLista)
                    .map(([jid]) => normalize(jid))
                    .filter(Boolean)
            )
        }

        // ====================================================
        // 🧹 LIMPIAR LISTA NEGRA
        // ====================================================

        if (cmd === 'clrn') {

            for (const [, d] of entries) {

                d.banned = false
            }

            saveDB(db)

            if (pausado()) {

                console.log(
                    '[BLACKLIST] Lista limpiada localmente; sin aviso por 429.'
                )
            }

            return await reply(

                `🧹 Lista negra limpiada. Registros liberados: ${entries.length}.`
            )
        }

        // ====================================================
        // 👤 DETECTAR USUARIO
        // ====================================================

        const input = String(text).trim()

        let seleccion

        // Liberar mediante posición de .vln.

        if (
            cmd === 'unln' &&
            !m.quoted &&
            !m.mentionedJid?.length &&
            !contextos(m).some(c =>
                c?.stanzaId ||
                c?.quotedMessage ||
                c?.mentionedJid?.length
            ) &&
            /^\d{1,6}$/.test(input)
        ) {

            const item =
                entries[Number(input) - 1]

            if (!item) {

                return await reply(
                    '⚠️ Posición inválida. Usá .vln.'
                )
            }

            seleccion = {

                refs: verificar(
                    recordIds(...item)
                ),

                numero: false
            }

        } else {

            seleccion = objetivo(m, input)
        }

        let refs = seleccion.refs

        // ====================================================
        // 🕊️ LIBERAR USUARIO
        //
        // Busca todos los identificadores guardados.
        // Funciona aunque ya no esté en el grupo,
        // siempre que el alias esté registrado.
        // ====================================================

        if (cmd === 'unln') {

            let encontrado = buscar(
                db,
                refs
            )

            // Consultar metadata solamente si es necesario.

            if (
                !encontrado.registros.length &&
                !pausado()
            ) {

                const meta = await api(() =>
                    conn.groupMetadata(m.chat)
                )

                refs = expandir(
                    meta,
                    refs
                )

                encontrado = buscar(
                    db,
                    refs
                )
            }

            if (!encontrado.registros.length) {

                return await reply(

                    'ℹ️ No encontré ese usuario en la lista negra.'
                )
            }

            // Liberar todos los registros coincidentes.

            for (const [jid, d] of encontrado.registros) {

                db[jid] = {

                    ...d,

                    banned: false,

                    removedAt: Date.now(),

                    removedBy: m.sender
                }
            }

            saveDB(db)

            if (pausado()) {

                console.log(
                    '[BLACKLIST] Usuario liberado localmente; sin aviso por 429.'
                )
            }

            return await reply(

                '🕊️ Usuario liberado de la lista negra global.'
            )
        }

        // ====================================================
        // 🚫 AGREGAR A LISTA NEGRA
        // ====================================================

        if (pausado()) return

        const meta = await api(() =>
            conn.groupMetadata(m.chat)
        )

        let p = findParticipant(
            meta,
            refs
        )

        if (!p && !seleccion.numero) {

            return await reply(

                '⚠️ No encontré al usuario citado o mencionado en el grupo.'
            )
        }

        // Verificar que la cita corresponda
        // a un único participante.

        if (
            p &&
            !refs.every(j =>
                participantIds(p).includes(j)
            )
        ) {

            return await reply(

                '⚠️ La cita contiene identidades que no pude vincular. No se agregó a nadie.'
            )
        }

        // Guardar PN y LID disponibles,
        // utilizando la metadata igual que mute.

        refs = expandir(
            meta,
            refs
        )

        const anterior = buscar(
            db,
            refs
        )

        refs = expandir(
            meta,
            anterior.aliases
        )

        p = findParticipant(
            meta,
            refs
        )

        // ====================================================
        // 🛡️ PROTEGER AL EJECUTOR
        // ====================================================

        const autor = expandir(

            meta,

            verificar(

                ids(
                    m.sender,
                    m.senderAlt,
                    m.key?.participant,
                    m.key?.participantAlt
                )
            )
        )

        if (

            coincide(refs, autor) ||

            !comparable(refs, autor) ||

            protegido(conn, meta, refs, p)

        ) {

            return await reply(

                '⛔ Usuario protegido o identidad no verificable. No se agregó a la lista.'
            )
        }

        // ====================================================
        // 💾 REGISTRAR USUARIO
        // ====================================================

        const jid =

            anterior.registros[0]?.[0] ||

            normalize(p?.id) ||

            refs[0]

        const reason = safe(

            (
                seleccion.numero

                    ? input.replace(/^\S+\s*/, '')

                    : input
            )

                .replace(/@\S+/g, '')
        )

        db[jid] = {

            ...db[jid],

            banned: true,

            reason,

            addedBy: m.sender,

            addedAt:
                db[jid]?.addedAt || Date.now(),

            aliases: refs
        }

        // Evitar registros activos duplicados.

        for (const [other] of anterior.registros) {

            if (other !== jid) {

                db[other].banned = false
            }
        }

        saveDB(db)

        // ====================================================
        // 🌐 EXPULSIÓN GLOBAL CONTROLADA
        //
        // Obtener todos los grupos una sola vez.
        // Consultar únicamente grupos candidatos.
        // Una operación a la vez.
        // ====================================================

        const groups = await api(() =>
            conn.groupFetchAllParticipating()
        )

        if (!objeto(groups)) {

            fallo(
                'Registro guardado; no pude obtener los grupos.'
            )
        }

        let revisados = 0

        let expulsados = 0

        let avisos = 0

        let ausentes = 0

        let fallidos = 0

        const pendientes = Object.entries(groups)

            .filter(([g]) => grupo(g))

        for (const [g, info] of pendientes) {

            // Detener inmediatamente si hay un 429.

            if (pausado()) break

            revisados++

            let r

            try {

                if (

                    Array.isArray(info?.participants) &&

                    info.participants.length &&

                    !findParticipant(info, refs)

                ) {

                    ausentes++

                    continue
                }

                r = await expulsar(
                    conn,
                    g,
                    refs
                )

            } catch {

                r = 'error'
            }

            if (
                r === 'avisado' ||
                r === 'expulsado'
            ) {

                expulsados++

                if (r === 'avisado') {

                    avisos++
                }

            } else if (r === 'ausente') {

                ausentes++

            } else {

                fallidos++
            }
        }

        // No enviar más solicitudes si WhatsApp
        // está limitando las operaciones.

        if (pausado()) return

        // ====================================================
        // 📊 INFORME FINAL
        // ====================================================

        await reply(

            `╭━━〔 🛡️ *LISTA NEGRA GLOBAL* 〕━━⬣
┃
┃ 🚫 *USUARIO REGISTRADO*
┃ 👤 @${jid.split('@')[0]}
┃ 📝 ${reason}
┃
┣━━〔 📊 *RESULTADO GLOBAL* 〕
┃
┃ 🌐 Grupos revisados: ${revisados}
┃ ✅ Expulsiones aceptadas: ${expulsados}
┃ 📢 Avisos: ${avisos}
┃ 👤 Ausente / sin coincidencia: ${ausentes}
┃ ⚠️ No completadas: ${fallidos}
┃
┃ 💾 Registro guardado
┃
╰━━━━━━━━━━━━━━━━━━⬣`,

            [normalize(jid)]
        )

    } catch (e) {

        if (es429(e)) pausar()

        if (!pausado()) {

            const mensajes = [

                'Mencioná al usuario o citá su mensaje.',

                'Mencioná solamente a un usuario.',

                'Citá un mensaje de este grupo.',

                'Cita contradictoria.',

                'Identidad incompleta o contradictoria.',

                'Más de una identidad coincide.',

                'Base de lista negra inválida.',

                'Owners no configurados.',

                'Registro guardado; no pude obtener los grupos.',

                'Participantes no disponibles.'
            ]

            await reply(

                '⚠️ ' +

                (
                    mensajes.includes(e.message)

                        ? e.message

                        : 'No se pudo completar la operación. Revisá .vln antes de repetirla.'
                )
            )
        }

    } finally {

        memoria.ocupado = false
    }
}

// ============================================================
// 🚨 AUTOEXPULSIÓN CONTROLADA
//
// Máximo un intento por usuario y grupo
// cada 60 segundos.
// ============================================================

async function auto(conn, m, refs) {

    if (
        !conn ||
        !grupo(m?.chat) ||
        memoria.ocupado ||
        pausado() ||
        !refs.length
    ) return

    memoria.ocupado = true

    try {

        const found = buscar(
            readDB(),
            refs
        )

        // No consultar metadata por cada mensaje
        // de usuarios que no están bloqueados.

        if (!found.registros.length) return

        const key =
            `${m.chat}:${found.registros[0][0]}`

        const now = Date.now()

        // Limpiar memoria vencida.

        for (const [k, vence] of memoria.auto) {

            if (vence <= now) {

                memoria.auto.delete(k)
            }
        }

        if (
            memoria.auto.has(key) ||
            memoria.auto.size >= CONFIG.maxAuto
        ) return

        memoria.auto.set(

            key,

            now + CONFIG.autoIntervalo
        )

        await expulsar(

            conn,

            m.chat,

            found.aliases
        )

    } catch {

        // Sin spam en consola.

    } finally {

        memoria.ocupado = false
    }
}

// ============================================================
// 🚫 AUTOEXPULSIÓN AL HABLAR
// ============================================================

handler.all = async function (m) {

    if (
        !m?.isGroup ||
        m.fromMe ||
        m.key?.fromMe ||
        m.messageStubType ||
        !m.message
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
// 🚨 AUTOEXPULSIÓN AL INGRESAR
// ============================================================

handler.before = async function (
    m,
    { conn } = {}
) {

    if (
        !m?.isGroup ||
        ![27, 31].includes(m.messageStubType)
    ) return false

    for (const user of m.messageStubParameters || []) {

        if (pausado()) break

        await auto(

            conn || this,

            m,

            typeof user === 'string'

                ? ids(user)

                : participantIds(user || {})
        )
    }

    return false
}

// ============================================================
// ⚙️ CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.command = /^(ln|unln|vln|clrn)$/i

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
