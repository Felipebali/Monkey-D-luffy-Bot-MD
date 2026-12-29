// 📂 plugins/_insignias.js
// 🏅 INSIGNIAS V2.2 — LISTA GLOBAL
// Node.js 24 · ESM · PERFIL ULTRA V4.1
// Los avisos, comandos y reglas de insignias viven aquí.
// Handler propio; comparte perfiles.json y el bloqueo de escritura de Perfil.

import fs from 'node:fs'
import path from 'node:path'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { Mutex } from 'async-mutex'
import { z } from 'zod'
import pino from 'pino'

const logger = pino({name:'INSIGNIAS V2.2'})
const logError = (scope, error) => logger.warn({scope, code:error?.code, kind:error?.name,
    detail:String(error?.message || '').replace(/\d{5,}(?::\d+)?@(lid|s\.whatsapp\.net|g\.us)/gi,'[JID]').slice(0,180)}, 'Incidencia')
const COMMANDS = ['insignias', 'otorgar', 'quitar', 'clearinsignias', 'listainsignias']
const MUTATIONS = new Set(['otorgar', 'quitar', 'clearinsignias'])

const CONFIG = Object.freeze({
    maxInsignias: 30,
    maxCaracteres: 100,
    maxBytes: 800,
    maxPagina: 3500
})

const segmenter = new Intl.Segmenter('es', { granularity: 'grapheme' })
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const normalizar = value => {
    const raw = String(value ?? '').trim().toLowerCase()
        .replace(/@c\.us$/, '@s.whatsapp.net')
        .replace(/:\d+(?=@)/, '')
    if (/^\+?\d+$/.test(raw)) return raw.replace(/^\+/, '') + '@s.whatsapp.net'
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(raw) ? raw : ''
}

// No eliminar ZWJ, selectores de variación ni tonos de piel de los emojis.
// Quitar controles que pueden deformar una respuesta o introducir saltos.
const limpiar = value => String(value ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ').trim()

const clave = value => limpiar(value).normalize('NFKC')
    .replace(/[\uFE0E\uFE0F]/g, '')
    .toLocaleLowerCase('es')

function textoVisible(value) {
    const str = limpiar(value)
    if (str.length <= 350) return str || 'Insignia sin nombre'
    const parts = []
    let length = 0
    for (const { segment } of segmenter.segment(str)) {
        if (length + segment.length > 340) break
        parts.push(segment)
        length += segment.length
    }
    return parts.join('') + '…'
}

// ────────────────────────────────────────────────────────────
// IDENTIDAD: utilizar únicamente alias que el núcleo del perfil verificó.
// ────────────────────────────────────────────────────────────

function identidades(conn, id) {
    const ids = new Set([normalizar(id)].filter(Boolean))
    for (const principal of ids) {
        for (const ref of conn.profileAliases?.get(principal) || []) {
            const alias = normalizar(ref)
            if (alias) ids.add(alias)
        }
        if (typeof conn.socialExpand === 'function') {
            for (const ref of conn.socialExpand([...ids])) {
                const alias = normalizar(ref)
                if (alias) ids.add(alias)
            }
        }
        const lista = [...ids]
        if (lista.filter(jid => jid.endsWith('@lid')).length > 1 ||
            lista.filter(jid => jid.endsWith('@s.whatsapp.net')).length > 1) {
            throw new Error('Identidades PN/LID contradictorias')
        }
    }
    return ids
}

// Misma prioridad de selección que PERFIL: mención, luego cita.
// Si el mensaje trae referencias a más de una persona, no adivinar.
// Prioridad del sobre original de WhatsApp, como KISS V3.0.
function contextos(m) {
    let node = m.message || {}
    for (let i = 0; i < 6; i++) {
        const next = node.ephemeralMessage?.message || node.viewOnceMessage?.message ||
            node.viewOnceMessageV2?.message || node.viewOnceMessageV2Extension?.message ||
            node.documentWithCaptionMessage?.message
        if (!next) break
        node = next
    }
    const direct = [node.extendedTextMessage?.contextInfo,
        node.imageMessage?.contextInfo, node.videoMessage?.contextInfo,
        node.documentMessage?.contextInfo, node.stickerMessage?.contextInfo,
        node.audioMessage?.contextInfo].filter(Boolean)
    return direct.length ? direct : [m.msg?.contextInfo, m.contextInfo].filter(Boolean)
}

function idsUnicos(...values) {
    return [...new Set(values.flat(Infinity).map(normalizar).filter(Boolean))]
}

function comprobar(values) {
    const ids = idsUnicos(values)
    if (ids.filter(id=>id.endsWith('@lid')).length>1 ||
        ids.filter(id=>id.endsWith('@s.whatsapp.net')).length>1) {
        throw Error('Identidades PN/LID contradictorias')
    }
    return ids
}

function mencionesExplicitas(m) {
    const contexts = contextos(m)
    const raw = idsUnicos(contexts.flatMap(c=>c.mentionedJid || []))
    if (raw.length) return raw
    if (m.quoted || contexts.some(c=>c.quotedMessage || c.stanzaId)) return []
    return idsUnicos(m.mentionedJid || [], m.mentions || [])
}

function citar(m) {
    const q=m.quoted
    const c=contextos(m).find(x=>x.quotedMessage || x.stanzaId)
    if (!q && !c) return []
    if ([q?.chat,q?.key?.remoteJid,c?.remoteJid].filter(x=>String(x || '').endsWith('@g.us')).some(x=>x!==m.chat)) {
        throw Error('Cita de otro grupo')
    }
    const quoteId=q?.key?.id || q?.id
    if (c?.stanzaId && quoteId && c.stanzaId!==quoteId) throw Error('Cita contradictoria')
    // La carga original prevalece sobre campos heredados del serializador.
    const primary=normalizar(c?.participant) || normalizar(q?.key?.participant) ||
        normalizar(q?.sender) || normalizar(q?.participant)
    if (!primary) return []
    return comprobar([primary,
        normalizar(c?.participant)===primary ? c?.participantAlt : null,
        normalizar(q?.key?.participant)===primary ? q?.key?.participantAlt : null,
        normalizar(q?.sender)===primary ? q?.senderAlt : null
    ])
}

// KISS admite una representación alternativa de una misma mención o cita.
// Nunca inferir un PN copiando los dígitos de un LID. Si el primer
// identificador ya pudo resolverse, los metadatos/mapeo tienen prioridad.
function complemento(primary, candidates) {
    const first=normalizar(primary)
    if(!first)return ''
    const [digits,domain]=first.split('@')
    const list=idsUnicos(candidates).filter(id=>
        id.split('@')[1]!==domain && id.split('@')[0]!==digits)
    return list.length===1?list[0]:''
}
function aliasSerializado(m, primary, ms) {
    const contexts=contextos(m)
    if(ms.length){
        const original=idsUnicos(contexts.flatMap(c=>c.mentionedJid || []))
        // No usar menciones serializadas cuando la cita puede heredarlas.
        if(original.length!==1 || m.quoted || contexts.some(c=>c.quotedMessage||c.stanzaId))return ''
        const serialized=idsUnicos(m.mentionedJid||[],m.mentions||[])
        if(serialized.length===1 || (serialized.length===2&&serialized.includes(normalizar(primary)))) {
            return complemento(primary,serialized)
        }
        return ''
    }
    const q=m.quoted,c=contexts.find(x=>x.quotedMessage||x.stanzaId)
    const qid=q?.key?.id||q?.id
    // Una referencia alternativa del mismo ID de mensaje citado, no de
    // otra persona mencionada en su contenido.
    if(c?.stanzaId&&qid&&c.stanzaId===qid&&normalizar(c.participant)===normalizar(primary)){
        return complemento(primary,[q?.key?.participant,q?.sender,q?.participant])
    }
    return ''
}

function refsAutor(m) {
    const primary=normalizar(m.key?.participant) || normalizar(m.sender) ||
        normalizar(m.participant) || (!String(m.chat||'').endsWith('@g.us')?normalizar(m.chat):'')
    if (!primary) return []
    return comprobar([primary,
        normalizar(m.key?.participant)===primary ? m.key?.participantAlt : null,
        normalizar(m.sender)===primary ? m.senderAlt : null])
}

function retirarMencion(text, ids) {
    // Quitar solamente el @ de la persona seleccionada, no cualquier número.
    const visibles = new Set([...ids].map(jid => jid.split('@')[0]))
    const str = String(text || '').replace(/@([0-9]+)(?::\d+)?(?:@(?:s\.whatsapp\.net|c\.us|lid))?(?![\d@])/gi,
        (match, number) => visibles.has(number) ? ' ' : match)
    return limpiar(str)
}

// Unificar la colección de filas realmente vinculadas, sin tocar biografía,
// cumpleaños, privacidad ni otros datos. Sólo se escribe en una mutación exitosa.
// La posición original del registro preferido por PERFIL tiene prioridad.
function coleccion(ctx, data, target) {
    const { conn, profileKey, badgesOf } = ctx
    const key = profileKey(data, target, conn)
    if (!key || !normalizar(key)) throw new Error('No pude verificar al usuario')
    const ids = identidades(conn, target)
    const canonical = normalizar(key)
    ids.add(canonical)
    if ([...ids].filter(j => j.endsWith('@lid')).length > 1 ||
        [...ids].filter(j => j.endsWith('@s.whatsapp.net')).length > 1) {
        throw new Error('Identidades PN/LID contradictorias')
    }
    const extras = Object.keys(data).filter(k => k !== key &&
        ids.has(normalizar(k)) && profileKey(data, k, conn) === key)
    const list = badgesOf(data[key])
    const known = new Set(list.map(clave))
    let porSincronizar = false
    for (const alias of extras) {
        const badges = badgesOf(data[alias])
        if (badges.length) porSincronizar = true
        for (const badge of badges) {
            const k = clave(badge)
            if (!known.has(k)) {
                list.push(badge)
                known.add(k)
            }
        }
    }
    return { key, ids, extras, list, porSincronizar }
}

function guardarColeccion(ctx, data, collection, target) {
    const { key, list, extras } = collection
    data[key] = ctx.stamp(data[key] || {})
    data[key].insignias = list
    ctx.rememberProfileAliases(data, key, target, ctx.conn)
    for (const alias of extras) {
        if (own(data, alias) && Array.isArray(data[alias].insignias)) {
            data[alias].insignias = []
        }
    }
}

// ────────────────────────────────────────────────────────────
// PRESENTACIÓN: conservar numeración completa, incluso en varias páginas.
// ────────────────────────────────────────────────────────────

function listaPaginas(list) {
    const pages = []
    let page = []
    let size = 0
    for (let i = 0; i < list.length; i++) {
        const line = `${i + 1}. ${textoVisible(list[i])}`
        if (size + line.length + 1 > CONFIG.maxPagina && page.length) {
            pages.push(page.join('\n'))
            page = []
            size = 0
        }
        page.push(line)
        size += line.length + 1
    }
    if (page.length) pages.push(page.join('\n'))
    return pages.length ? pages : ['Todavía no tiene insignias.']
}

const ocultas = (ctx, data, target) => ctx.effectivePrivacy(data, target, ctx.conn).insignias === true

async function datosFrescos(ctx) {
    const fresh = await ctx.socialIndex()
    ctx.conn.socialExpand = fresh.expand
    const data = fresh.data.get(ctx.PERFIL_FILE)
    if (!data) throw new Error('Perfil no disponible')
    return data
}

async function mostrar(ctx, target, { title, change = '', privada = false, action = false } = {}) {
    const { m, conn, replyMention, tag, mentionId, p } = ctx

    // Leer de nuevo antes de mostrar, también después de guardar.
    let data
    let collection
    try {
        data = await datosFrescos(ctx)
        if (privada || ocultas(ctx, data, target)) {
            return replyMention(conn, m, action
                ? `${title}\n\n🔒 Las insignias de esta persona son privadas.`
                : '🔒 *Insignias privadas*\n\nEsta persona eligió mantenerlas en privado.')
        }
        collection = coleccion(ctx, data, target)
    } catch (error) {
        if (action) return replyMention(conn, m,
            `${title}\n\n🔒 No pude verificar la privacidad de la lista actualizada.`)
        throw error
    }

    const { list, porSincronizar } = collection
    const mention = mentionId(target, conn)
    const pages = listaPaginas(list)
    for (let i = 0; i < pages.length; i++) {
        // Una lista multipartes nunca debe seguir publicándose si cambió la privacidad.
        if (i > 0) {
            const latest = await datosFrescos(ctx)
            if (ocultas(ctx, latest, target)) return
            const now = coleccion(ctx, latest, target)
            if (JSON.stringify(now.list) !== JSON.stringify(list)) {
                return replyMention(conn, m, `ℹ️ La colección cambió. Consultá de nuevo con *${p}insignias*.`)
            }
        }
        const parts = [
            `*${title.replace(/\*/g, '')}*${pages.length > 1 ? ' · ' + (i + 1) + '/' + pages.length : ''}`,
            `👤 ${tag(mention)}`,
            ...(change && i === 0 ? ['', change] : []),
            '',
            '───────────────',
            i === 0 && action ? '*Colección actualizada*' : '*Colección*',
            pages[i],
            '───────────────',
            `🏅 Total: *${list.length}*`,
            ...(porSincronizar && i === pages.length - 1 ? ['', '_Se sincronizará con el perfil al modificar la colección._'] : [])
        ]
        await replyMention(conn, m, parts.join('\n'), [mention])
    }
}

// ────────────────────────────────────────────────────────────
// LISTA GLOBAL — sólo lectura, sin consultas por participante.
// Agrupar aliases por componentes, sin comparar dígitos entre dominios.
// ────────────────────────────────────────────────────────────
function coleccionesGlobales(ctx, fresh) {
    const { conn, PERFIL_FILE } = ctx
    const perfiles = fresh.data.get(PERFIL_FILE)
    if (!perfiles) throw Error('Perfil no disponible')
    const parent = new Map(), rank = new Map()
    function root(id) {
        if (!parent.has(id)) { parent.set(id, id); rank.set(id, 0) }
        let r = id
        while (parent.get(r) !== r) r = parent.get(r)
        while (parent.get(id) !== id) {
            const next = parent.get(id)
            parent.set(id, r)
            id = next
        }
        return r
    }
    function connect(ids) {
        if (!ids.length) return
        let a = root(ids[0])
        for (const id of ids.slice(1)) {
            let b = root(id)
            if (a === b) continue
            if (rank.get(a) < rank.get(b)) [a, b] = [b, a]
            parent.set(b, a)
            if (rank.get(a) === rank.get(b)) rank.set(a, rank.get(a) + 1)
        }
    }
    const profileId = v => normalizeJid(v, conn) || ''
    for (const [file, field] of [['parejas.json', 'aliases'], ['hermanos.json', 'aliases'], ['perfiles.json', 'privacyAliases']]) {
        const data = fresh.data.get(path.join(DIR, file)) || {}
        const norm = file === 'perfiles.json' ? profileId : normalizar
        for (const [key, row] of Object.entries(data)) {
            const id = norm(key)
            if (!id) continue
            const aliases = Array.isArray(row?.[field]) ? row[field] : []
            connect([...new Set([id, ...aliases.map(norm)].filter(Boolean))])
        }
    }
    const members = conn.profileMetadata?.participants || []
    for (const member of members) connect(participantIds(member, conn))
    // Alias del autor verificados durante esta misma ejecución.
    for (const [id, refs] of conn.profileAliases || []) connect(idsUnicos(id, [...refs]))

    const groups = new Map()
    const group = id => {
        const k = root(id)
        if (!groups.has(k)) groups.set(k, { ids: [], rows: [], members: [] })
        return groups.get(k)
    }
    for (const id of parent.keys()) group(id).ids.push(id)
    for (const [key, row] of Object.entries(perfiles)) {
        const id = profileId(key)
        if (id) group(id).rows.push({ id, row })
    }
    for (const member of members) {
        const ids = participantIds(member, conn)
        if (ids.length) group(ids[0]).members.push(member)
    }

    const rows = []
    for (const g of groups.values()) {
        if (!g.rows.length || !compatibleIds(g.ids) || g.members.length > 1) continue
        // Cualquier registro privado del mismo usuario protege toda la colección,
        // aunque ese registro no contenga insignias.
        if (g.rows.some(({ row }) => privateField(row, 'insignias'))) continue
        // Misma prioridad de colección que el comando individual.
        const canonical = g.rows.find(({ id }) => id.endsWith('@s.whatsapp.net')) || g.rows[0]
        const orden = [canonical, ...g.rows.filter(row => row !== canonical)]
        const seen = new Set(), list = []
        for (const { row } of orden) {
            for (const badge of badgesOf(row)) {
                const k = clave(badge)
                if (!k || seen.has(k)) continue
                seen.add(k)
                list.push(badge)
            }
        }
        if (!list.length) continue
        const mention = jidParticipante(g.members[0], conn) ||
            g.ids.find(id => id.endsWith('@s.whatsapp.net')) ||
            g.ids.find(id => id.endsWith('@lid'))
        if (mention) rows.push({ mention, list })
    }
    return rows.sort((a, b) => b.list.length - a.list.length ||
        a.mention.localeCompare(b.mention))
}

function paginasGlobales(rows) {
    const pages = []
    // Reservar espacio para título, resumen, pie y comando siguiente.
    const cap = CONFIG.maxPagina - 300
    let page = { lines: [], mentions: new Set(), size: 0 }
    function append(line) { page.lines.push(line); page.size += line.length + 1 }
    function flush() {
        if (page.lines.length) pages.push(page)
        page = { lines: [], mentions: new Set(), size: 0 }
    }
    for (let i = 0; i < rows.length; i++) {
        const { mention, list } = rows[i]
        const count = list.length
        const heading = `*${i + 1}. ${tag(mention)}* · ${count} ${count === 1 ? 'insignia' : 'insignias'}`
        const badgeLines = list.map(badge => '• ' + textoVisible(badge))
        const full = heading.length + 2 + badgeLines.reduce((sum, line) => sum + line.length + 1, 0)
        // Mantener junta una colección si cabe en una sola página.
        if (page.size && page.size + Math.min(full, cap) > cap) flush()
        if (page.size) append('')
        append(heading)
        page.mentions.add(mention)
        for (const line of badgeLines) {
            if (page.size + line.length + 1 > cap) {
                flush()
                append(`*${i + 1}. ${tag(mention)}* · continuación`)
                page.mentions.add(mention)
            }
            append(line)
        }
    }
    flush()
    return pages.length ? pages : [{lines: ['Todavía no hay colecciones visibles.'], mentions: new Set()}]
}

async function mostrarListado(ctx) {
    const { m, conn, text, p } = ctx
    const requested = text ? (/^[1-9]\d*$/.test(text) ? Number(text) : NaN) : 1
    if (!Number.isSafeInteger(requested)) {
        return ctx.replyMention(conn, m, `🏅 Usá *${p}listainsignias* o *${p}listainsignias 2* para ver otra página.`)
    }
    // Un snapshot nuevo protege las preferencias de privacidad más recientes.
    const fresh = await ctx.socialIndex()
    const rows = coleccionesGlobales(ctx, fresh)
    const pages = paginasGlobales(rows)
    if (requested > pages.length) {
        return ctx.replyMention(conn, m, `🏅 Hay ${pages.length} ${pages.length === 1 ? 'página disponible' : 'páginas disponibles'}.`)
    }
    const part = pages[requested - 1]
    const total = rows.reduce((n, row) => n + row.list.length, 0)
    const lines = [
        '🏅 *INSIGNIAS DE LA COMUNIDAD*',
        '',
        `👥 Personas: *${rows.length}* · Insignias: *${total}*`,
        '━━━━━━━━━━━━━━━━━━',
        '',
        ...part.lines,
        '',
        '━━━━━━━━━━━━━━━━━━',
        ...(pages.length > 1 ? [`Página ${requested}/${pages.length}`, ...(requested < pages.length ? [`Siguiente: *${p}listainsignias ${requested + 1}*`] : [])] : [])
    ]
    // Ya se eligieron los JID exactos usando metadatos o aliases verificados.
    // No intentar convertir LID a PN ni volver a resolver cada mención.
    return conn.sendMessage(m.chat, { text: lines.join('\n'), mentions: [...part.mentions] }, { quoted: m })
}

// ────────────────────────────────────────────────────────────
// COMANDOS
// ────────────────────────────────────────────────────────────

async function ejecutarInsignias(ctx) {
    const { m, extra, conn, cmd, text, p, perfiles, selected, target,
        PERFIL_FILE, ownerAllowed, replyMention, badgesOf, saveJSON } = ctx

    const reply = message => replyMention(conn, m, message)
    if (MUTATIONS.has(cmd) && !ownerAllowed(m, conn, extra)) {
        return reply('🔒 Solo los dueños pueden administrar insignias.')
    }

    if (cmd === 'listainsignias') {
        if (!ownerAllowed(m, conn, extra)) return reply('🔒 Solo los dueños pueden consultar la lista global de insignias.')
        return mostrarListado(ctx)
    }

    if (cmd === 'clearinsignias') {
        if (String(text).trim().toLowerCase() !== 'confirmar') {
            return reply(`⚠️ *Limpiar insignias*\n\nSe eliminarán todas las insignias registradas. Los perfiles y demás datos quedarán intactos.\n\nConfirmá con *${p}clearinsignias confirmar*.`)
        }

        let total = 0
        let afectados = 0
        for (const profile of Object.values(perfiles)) {
            if (!profile || typeof profile !== 'object' || Array.isArray(profile)) continue
            const list = badgesOf(profile)
            if (!list.length) continue
            total += list.length
            afectados++
            profile.insignias = []
        }
        if (!total) return reply('🏅 No hay insignias para eliminar.')
        await saveJSON(PERFIL_FILE, perfiles)
        return reply(`🧹 *Insignias eliminadas*\n\n🏅 Total: ${total}\n👥 Registros actualizados: ${afectados}\n\n_Los demás datos permanecen intactos._`)
    }

    if (MUTATIONS.has(cmd) && !selected) {
        const example = cmd === 'otorgar' ? '🏆 Mejor administrador' : '1'
        return reply(`👤 Mencioná a una persona o citá su mensaje.\n\n*${p}${cmd} @usuario ${example}*\nO citá su mensaje y escribí *${p}${cmd} ${example}*.`)
    }

    const who = selected || target
    if (!who) return reply('❕ No pude identificar a la persona.')
    const collection = coleccion(ctx, perfiles, who)
    const { ids, list } = collection
    if (mencionesExplicitas(m).some(jid => !ids.has(jid))) {
        return reply('⚠️ Elegí una sola persona. No se modificó ninguna insignia.')
    }
    const content = retirarMencion(text, ids)
    if (cmd === 'insignias') {
        if (content) return reply(`🏅 Consultá con *${p}insignias*, mencioná a alguien o citá su mensaje.`)
        if (ocultas(ctx, perfiles, who)) {
            return reply('🔒 *Insignias privadas*\n\nEsta persona eligió mantenerlas en privado.')
        }
        return mostrar(ctx, who, { title: '🏅 Insignias' })
    }

    const privada = ocultas(ctx, perfiles, who)

    if (cmd === 'otorgar') {
        const letras = [...segmenter.segment(content)].length
        if (!content || !/[\p{L}\p{N}\p{S}\p{P}]/u.test(content) ||
            letras > CONFIG.maxCaracteres || Buffer.byteLength(content, 'utf8') > CONFIG.maxBytes) {
            return reply(`🏅 Escribí el nombre de la insignia (hasta ${CONFIG.maxCaracteres} caracteres visibles).\n\nEjemplo: *${p}otorgar 🏆 Mejor administrador @usuario*.`)
        }
        if (/@\d{5,}/.test(content)) {
            return reply('⚠️ Hay una mención que no pude verificar. Citá o mencioná solo a la persona elegida.')
        }
        if (list.some(badge => clave(badge) === clave(content))) {
            return reply(privada ? 'ℹ️ No se agregó otra insignia.' : '🏅 Esta persona ya tiene esa insignia.')
        }
        if (list.length >= CONFIG.maxInsignias) {
            return reply(privada ? 'ℹ️ No se agregó otra insignia.' : `🏅 Esta colección alcanzó el máximo de ${CONFIG.maxInsignias} insignias.`)
        }

        list.push(content)
        guardarColeccion(ctx, perfiles, collection, who)
        await saveJSON(PERFIL_FILE, perfiles)
        return mostrar(ctx, who, {
            title: '✨ Insignia otorgada',
            change: `+ ${textoVisible(content)}`,
            privada,
            action: true
        })
    }

    if (cmd === 'quitar') {
        // Nunca interpretar 1e1, +1, decimales o números de teléfono como índices.
        const number = /^[1-9]\d*$/.test(content) ? Number(content) : NaN
        if (!Number.isSafeInteger(number) || number > list.length) {
            if (privada) return reply('🔒 Indicá un número de insignia válido. La colección es privada.')
            if (!list.length) return reply('🏅 Esta persona todavía no tiene insignias.')
            return mostrar(ctx, who, {
                title: '🗑️ Elegí una insignia',
                change: `Usá *${p}quitar número* citando o mencionando a la persona.`
            })
        }
        const [removed] = list.splice(number - 1, 1)
        guardarColeccion(ctx, perfiles, collection, who)
        await saveJSON(PERFIL_FILE, perfiles)
        return mostrar(ctx, who, {
            title: '🗑️ Insignia retirada',
            change: `− ${textoVisible(removed)}`,
            privada,
            action: true
        })
    }
}



// ============================================================
// NÚCLEO COMPARTIDO — misma clave y mutex que Perfil Ultra V4.1
// ============================================================
const PROFILE_KEY = Symbol.for('whatsapp-bot.perfil.v36.runtime')
function profileRuntime() {
    if (!globalThis[PROFILE_KEY]) globalThis[PROFILE_KEY] = {
        processing:new Set(), queue:new PQueue({concurrency:3}),
        mutationMutex:new Mutex(), identityCaches:new WeakMap(), pendingWrites:0
    }
    const shared=globalThis[PROFILE_KEY]
    if (!shared.mutationMutex?.runExclusive) throw Error('Mutex del perfil no disponible')
    if (!Number.isSafeInteger(shared.pendingWrites)) shared.pendingWrites=0
    return shared
}
const KEY=Symbol.for('whatsapp-bot.insignias.direct.v21')
const runtime=globalThis[KEY] || (globalThis[KEY]={
    queue:new PQueue({concurrency:3}), mapping:new WeakMap(),
    messages:new LRUCache({max:10000,ttl:600000})
})
const DIR='./database'
const PERFIL_FILE=path.join(DIR,'perfiles.json')
const PRIVATE_FIELDS=['foto','bio','edad','genero','cumple','relaciones','insignias','juegos','registro']
const snapshots=new WeakMap()
const jsonSchema=z.record(z.string(),z.unknown())

async function asegurarBase() {
    await fs.promises.mkdir(DIR,{recursive:true})
    try {
        await fs.promises.access(PERFIL_FILE)
    } catch(e) {
        if(e.code!=='ENOENT')throw e
        try { await fs.promises.writeFile(PERFIL_FILE,'{}',{encoding:'utf8',mode:0o600,flag:'wx'}) }
        catch(error){if(error.code!=='EEXIST')throw error}
    }
}
function parseDatabase(raw, file) {
    const data = JSON.parse(raw)
    if (!jsonSchema.safeParse(data).success) throw new Error('JSON inválido: ' + file)
    if (file === PERFIL_FILE && !Object.entries(data).every(([key, value]) =>
        !['__proto__', 'constructor', 'prototype'].includes(key) &&
        value && typeof value === 'object' && !Array.isArray(value)
    )) throw new Error('Registros de perfil inválidos: ' + file)
    if (file === PERFIL_FILE) snapshots.set(data, raw)
    return data
}

async function loadJSON(file) {
    return parseDatabase(await fs.promises.readFile(file, 'utf8'), file)
}

async function saveJSON(file, data) {
    // El mutex cubre la lectura y la escritura de cada mutación. Si otro
    // proceso alteró la base, abortar antes de sobrescribir sus cambios.
    const previous = await fs.promises.readFile(file, 'utf8')
    parseDatabase(previous, file)
    if (snapshots.get(data) !== previous) {
        const error = new Error('La base cambió durante la operación')
        error.code = 'PROFILE_CONFLICT'
        throw error
    }
    await writeFileAtomic(file + '.bak', previous, { mode: 0o600 })
    const latest = await fs.promises.readFile(file, 'utf8')
    if (latest !== previous) {
        const error = new Error('La base cambió durante la operación')
        error.code = 'PROFILE_CONFLICT'
        throw error
    }
    const content = JSON.stringify(data, null, 2)
    await writeFileAtomic(file, content, { mode: 0o600 })
    snapshots.set(data, content)
}

function stamp(profile) {

    if (!profile.registered && !profile.joinGroup) {

        profile.registered = new Date().toISOString()
    }

    return profile
}

function timed(fn, ms = 3000) {

    let timer

    if (ms <= 0) {
        return Promise.resolve(null)
    }

    return Promise.race([

        Promise.resolve()
            .then(fn)
            .catch(() => null),

        new Promise(resolve => {

            timer = setTimeout(
                () => resolve(null),
                ms
            )
        })

    ]).finally(() => {
        clearTimeout(timer)
    })
}

function normalizeJid(value, conn) {

    if (!value) return null

    if (typeof value === 'object') {

        value =
            value.jid ||
            value.id ||
            value.user ||
            value.hermano ||
            value.usuario ||
            value.numero ||
            value.number ||
            value.phone ||
            value.pareja ||
            value.partner ||
            value.partnerJid
    }

    if (!value) return null

    let result = String(value)
        .trim()
        .replace(/^@/, '')

    if (result.includes('@')) {

        const parts = result.split('@')
        if (parts.length !== 2 || !/^\d+(?::\d+)?$/.test(parts[0])) return null
        const user = parts[0].split(':')[0]

        const domain = parts[1] === 'c.us'
            ? 's.whatsapp.net'
            : parts[1]

        if (
            !/^\d+$/.test(user) ||
            !['lid', 's.whatsapp.net'].includes(domain)
        ) {
            return null
        }

        return user + '@' + domain
    }

    if (!/^\+?[\d\s-]+$/.test(result)) {
        return null
    }

    const number = result.replace(/\D/g, '')

    return number
        ? number + '@s.whatsapp.net'
        : null
}

function sameUser(a, b, conn) {

    const A = normalizeJid(a, conn)
    const B = normalizeJid(b, conn)

    return Boolean(
        A &&
        B &&
        (
            A === B ||
            (
                conn &&
                conn.profileAliases &&
                conn.profileAliases.get(A) &&
                conn.profileAliases.get(A).has(B)
            )
        )
    )
}



function tag(user) {

    if (!user) return '@usuario'

    return '@' + String(user)
        .split('@')[0]
        .split(':')[0]
}

function senderId(m, conn) {
    return conn.verifiedSender || normalizeJid(m.key?.participant, conn) ||
        normalizeJid(m.sender, conn)
}

async function socialIndex() {
  const graph = new Map()
  const normalize = value => {
    const s = String(value || '').trim().toLowerCase()
      .replace(/@c\.us$/, '@s.whatsapp.net')
    if (/^\+?\d+$/.test(s)) return s.replace(/^\+/, '') + '@s.whatsapp.net'
    if (!/^\d+(?::\d+)?@(lid|s\.whatsapp\.net)$/.test(s)) return ''
    return s.replace(/:\d+@/, '@')
  }
  const unique = values => [...new Set(values.flat(Infinity).map(normalize).filter(Boolean))]
  const dataByFile = new Map()
  for (const [file, field] of [['parejas.json','aliases'],['hermanos.json','aliases'],['perfiles.json','privacyAliases']]) {
    try {
      const location = path.join(DIR, file)
      const data = await loadJSON(location)
      dataByFile.set(location, data)
      for (const [key,row] of Object.entries(data)) {
        if (!row || !Array.isArray(row[field])) continue
        const ids = unique([key,row[field]])
        if (!normalize(key) || ids.length<2) continue
        for (const id of ids) {
          if(!graph.has(id))graph.set(id,new Set())
          for(const alias of ids)graph.get(id).add(alias)
        }
      }
    } catch(e) {
      if (e.code !== 'ENOENT' || file === 'perfiles.json') {
        logError('snapshot social', e)
        throw e // No revelar datos si no podemos verificar su privacidad.
      }
    }
  }
  const expand = refs => {
    const all = new Set(unique([refs]))
    for (const id of all) {
      for (const alias of graph.get(id)||[]) all.add(alias)
      if ([...all].filter(x=>x.endsWith('@lid')).length>1 ||
          [...all].filter(x=>x.endsWith('@s.whatsapp.net')).length>1) {
        throw new Error('Identidades PN/LID contradictorias entre sistemas sociales')
      }
    }
    return [...all]
  }
  return { expand, data: dataByFile }
}

function aliases(id, conn) {

    const normalized = normalizeJid(id, conn)

    if (!normalized) return []

    const linked =
        conn.profileAliases &&
        conn.profileAliases.get(normalized)

    return [...(linked || [normalized])]
        .filter(Boolean)
}

function mentionId(id, conn) {

    if (!id) return null

    const members =
        conn.profileMetadata &&
        conn.profileMetadata.participants || []

    const member = members.find(p =>

        participantIds(p, conn).some(v =>
            sameUser(v, id, conn)
        )
    )

    return member

        ? normalizeJid(
            jidParticipante(member, conn),
            conn
        ) || id

        : normalizeJid(id, conn)
}

function ownerAllowed(m, conn, extra) {

    if (
        extra.isOwner ||
        extra.isROwner ||
        m.fromMe || m.key?.fromMe
    ) {
        return true
    }

    const owners = Array.isArray(global.owner)
        ? global.owner
        : []

    return owners.some(owner => {

        const value = Array.isArray(owner)
            ? owner[0]
            : owner

        return sameUser(value, senderId(m, conn), conn)
    })
}

function privateField(profile, field) {

    return Boolean(
        profile &&
        profile.privacidad &&
        profile.privacidad[field] === true
    )
}

// Reconocer registros PN y LID vinculados.

function privacyKeys(data, id, conn) {

    const known = new Set(conn.socialExpand ? conn.socialExpand(aliases(id, conn)) : aliases(id,conn))
    const keys = new Set()

    let changed = true

    while (changed) {

        changed = false

        for (const [key, record] of Object.entries(data)) {

            if (
                !record ||
                typeof record !== 'object' ||
                Array.isArray(record)
            ) {
                continue
            }

            const saved = Array.isArray(record.privacyAliases)
                ? record.privacyAliases
                : []

            const ids = [key, ...saved]
                .map(v => normalizeJid(v, conn))
                .filter(Boolean)

            if (!ids.some(v => known.has(v))) {

                continue
            }

            const merged = [...known, ...ids.flatMap(v => aliases(v, conn))]
            if (!compatibleIds(merged)) {
                throw new Error('Privacidad con identidades contradictorias')
            }
            keys.add(key)
            for (const v of ids) {

                for (const alias of aliases(v, conn)) {

                    if (!known.has(alias)) {

                        known.add(alias)
                        changed = true
                    }
                }
            }
        }
    }

    return {
        keys: [...keys],
        ids: [...known]
    }
}

// No fusionar ni borrar perfiles antiguos: elegir el existente, priorizando PN.
function profileKey(data, id, conn) {
    const linked = privacyKeys(data, id, conn)
    return linked.keys.find(k => normalizeJid(k, conn)?.endsWith('@s.whatsapp.net')) ||
        linked.keys[0] || linked.ids.find(k => k.endsWith('@s.whatsapp.net')) ||
        normalizeJid(id, conn)
}

function rememberProfileAliases(data, key, id, conn) {
    const linked = privacyKeys(data, id, conn)
    data[key].privacyAliases = [...new Set([...linked.ids, normalizeJid(key, conn)].filter(Boolean))]
}

function effectivePrivacy(data, id, conn) {

    const result = {}

    const linked = privacyKeys(data, id, conn)

    for (const field of PRIVATE_FIELDS) {

        result[field] = linked.keys.some(key =>
            privateField(data[key], field)
        )
    }

    return result
}

function badgesOf(profile) {

    if (
        !profile ||
        !Array.isArray(profile.insignias)
    ) {
        return []
    }

    return profile.insignias
        .map(x => String(x || '').trim())
        .filter(Boolean)
}

function visibleMentions(conn, text, mentions = []) {
    return [...new Set(mentions.map(id => mentionId(id, conn))
        .filter(id => id && new RegExp('@' + id.split('@')[0] + '(?!\\d)').test(text)))]
}

async function replyMention(conn, m, text, mentions = []) {
    return conn.sendMessage(m.chat, {
        text,
        mentions: visibleMentions(conn, text, mentions)
    }, { quoted: m })
}



// ============================================================
// RESOLUCIÓN DIRECTA — KISS V3.0: metadata, mapeo local y alias sociales
// ============================================================
function participantIds(p, conn) {
    if (!p) return []
    if (typeof p === 'string') return idsUnicos(p)
    const lid = /^\d+$/.test(String(p.lid || '')) ? String(p.lid)+'@lid' : p.lid
    return idsUnicos(p.id,p.jid,lid,p.phoneNumber,p.pn,p.phoneJid)
}
function compatibleIds(ids) {
    const list=[...new Set(ids)]
    return list.filter(id=>id.endsWith('@lid')).length<=1 &&
        list.filter(id=>id.endsWith('@s.whatsapp.net')).length<=1
}
function jidParticipante(p, conn) {
    return normalizar(typeof p==='string'?p:p?.id) ||
        normalizar(p?.jid) || participantIds(p,conn)[0] || ''
}
function participante(members, ids, conn) {
    const found=members.filter(p=>participantIds(p,conn).some(jid=>ids.includes(jid)))
    if(found.length>1)throw Error('Identidad ambigua en el grupo')
    return found[0] || null
}
async function miembrosDe(raw,m,extra) {
    if (!String(m.chat||'').endsWith('@g.us') && !m.isGroup) return []
    // El handler real ya entrega participants y groupMetadata: no repetir consultas.
    if (Array.isArray(extra.participants) && extra.participants.length) return extra.participants
    if (Array.isArray(extra.groupMetadata?.participants) && extra.groupMetadata.participants.length) return extra.groupMetadata.participants
    if (typeof raw.groupMetadata !== 'function')return []
    const meta=await timed(()=>raw.groupMetadata(m.chat),3500)
    return Array.isArray(meta?.participants)?meta.participants:[]
}

function mappingCache(raw) {
    if(!runtime.mapping.has(raw))runtime.mapping.set(raw,new LRUCache({max:5000,ttl:60000}))
    return runtime.mapping.get(raw)
}
function cacheVinculo(cache,ids) {
    const pn=ids.find(j=>j.endsWith('@s.whatsapp.net')),lid=ids.find(j=>j.endsWith('@lid'))
    if(pn&&lid){cache.set(pn,lid);cache.set(lid,pn)}
}
async function resolver(raw, members, social, refs) {
    let ids=comprobar(refs)
    if(!ids.length)return {ids:[],jid:null}
    let member=participante(members,ids,raw)
    const metadataIds=comprobar(participantIds(member,raw))
    ids=comprobar([ids,metadataIds])
    const cache=mappingCache(raw)
    if(metadataIds.length===2)cacheVinculo(cache,metadataIds)
    else {
        for(const id of [...ids]) {
            const lid=id.endsWith('@lid'), domain=lid?'s.whatsapp.net':'lid'
            let alt=cache.get(id)
            const map=raw.signalRepository?.lidMapping, method=lid?'getPNForLID':'getLIDForPN'
            if(!alt&&typeof map?.[method]==='function'){
                const value=await timed(()=>map[method](id),1500)
                alt=normalizar(/^(?:\d+)$/.test(String(value ?? ''))?String(value)+'@'+domain:value)
            }
            if(alt?.endsWith('@'+domain)){
                ids=comprobar([ids,alt])
                cacheVinculo(cache,[id,alt])
                break
            }
        }
    }
    ids=comprobar(social.expand(ids))
    member=participante(members,ids,raw) || member
    const verified=comprobar(participantIds(member,raw))
    ids=comprobar([ids,verified])
    if(verified.length===2)cacheVinculo(cache,verified)
    return {ids,jid:jidParticipante(member,raw) || ids[0]}
}

async function preparar(m,extra) {
    const raw=extra.conn
    await asegurarBase()
    const social=await socialIndex()
    const members=await miembrosDe(raw,m,extra)
    const cmd=String(extra.command||'').replace(/^[.!#/]/,'').trim().toLowerCase()
    const ms=cmd==='listainsignias'?[]:mencionesExplicitas(m)
    // Un objetivo explícito tiene prioridad. Una cita no arrastra menciones
    // heredadas de terceros. No combinar PN/LID usando sólo dígitos.
    const selectedRefs=cmd==='listainsignias'?[]:ms.length?[ms[0]]:citar(m)
    const [author,initialChosen]=await Promise.all([
        resolver(raw,members,social,refsAutor(m)),
        selectedRefs.length?resolver(raw,members,social,selectedRefs):Promise.resolve(null)
    ])
    if(!author.jid)throw Error('Identidad del autor no disponible')
    let chosen=initialChosen
    if(chosen?.ids.length===1) {
        const alternate=aliasSerializado(m,selectedRefs[0],ms)
        if(alternate)chosen=await resolver(raw,members,social,[chosen.ids,alternate])
    }
    const conn=Object.create(raw)
    for(const name of ['sendMessage','decodeJid','getName']){
        if(typeof raw[name]==='function')Object.defineProperty(conn,name,{value:raw[name].bind(raw)})
    }
    conn.profileAliases=new Map()
    conn.socialExpand=social.expand
    conn.profileMetadata={participants:members}
    conn.verifiedSender=author.jid
    for(const who of [author,chosen]){
        if(!who)continue
        const linked=new Set(who.ids)
        for(const id of linked){
            const old=conn.profileAliases.get(id)
            if(old)for(const other of old)linked.add(other)
        }
        comprobar([...linked])
        for(const id of linked)conn.profileAliases.set(id,linked)
    }
    const selected=chosen?.jid || null
    const target=selected || author.jid
    const perfiles=social.data.get(PERFIL_FILE)
    const text=String(extra.text ?? (Array.isArray(extra.args)?extra.args.join(' '):'')).trim()
    return {m,extra,conn,cmd,text,p:extra.usedPrefix||'.',perfiles,selected,target,
        PERFIL_FILE,ownerAllowed,replyMention,badgesOf,profileKey,stamp,
        rememberProfileAliases,saveJSON,tag,mentionId,socialIndex,effectivePrivacy}
}

const handler=async(m,extra={})=>{
    const conn=extra.conn
    const cmd=String(extra.command||'').replace(/^[.!#/]/,'').trim().toLowerCase()
    if(!conn?.sendMessage || !String(m?.chat||'').endsWith('@g.us') || !COMMANDS.includes(cmd))return
    const id=m.key?.id || m.id
    const key=id?m.chat+'|'+id+'|'+cmd:null
    if(key&&runtime.messages.has(key))return
    if(runtime.queue.size+runtime.queue.pending>=40){
        return conn.sendMessage(m.chat,{text:'⏳ Hay varias operaciones pendientes. Probá de nuevo en unos segundos.'},{quoted:m})
    }
    if(key)runtime.messages.set(key,true)
    try{
        return await runtime.queue.add(async()=>{
            // El mismo bloqueo que Perfil: leer, modificar y escribir juntos.
            if(!MUTATIONS.has(cmd))return ejecutarInsignias(await preparar(m,extra))
            const shared=profileRuntime()
            if(shared.pendingWrites>=15)return conn.sendMessage(m.chat,{text:'⏳ Hay varias operaciones pendientes. Probá en unos segundos.'},{quoted:m})
            shared.pendingWrites++
            try{
                return await shared.mutationMutex.runExclusive(async()=>ejecutarInsignias(await preparar(m,extra)))
            }finally{shared.pendingWrites--}
        })
    }catch(error){
        logError(cmd,error)
        const identity=/identidad|cita|PN\/LID/i.test(String(error?.message||''))
        return conn.sendMessage(m.chat,{text:identity
            ? '⚠️ No pude verificar a esa persona. Probá mencionándola o citando su mensaje nuevamente.'
            : '⚠️ No pude completar la operación. Revisá la consola.'},{quoted:m}).catch(e=>logError('respuesta',e))
    }
}
handler.help=COMMANDS
handler.tags=['perfil','owner']
handler.command=/^(insignias|otorgar|quitar|clearinsignias|listainsignias)$/i
handler.group=true
logger.info('INSIGNIAS V2.2 — LISTA GLOBAL cargada')
export default handler
