/**
 * REPORTES V3.0 — GUARDIAN PRO
 * WhatsApp-Bot · Node.js 24 · ESM
 * .avisar / .reportar
 *
 * Un solo aviso en el grupo, con menciones visibles.
 * No sanciona, no reenvía multimedia ni abre visualización única.
 */
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import pTimeout from 'p-timeout'
import { z } from 'zod'
import { setTimeout as sleep } from 'node:timers/promises'

const CFG = Object.freeze({
    userCooldown: 60000,
    groupCooldown: 8000,
    duplicateTTL: 300000,
    helperTTL: 15000,
    identityTTL: 300000,
    metadataTTL: 15000,
    maxQueue: 60,
    maxAge: 45000,
    metadataTimeout: 6000,
    mappingTimeout: 1500,
    sendTimeout: 10000
})

const KEY = Symbol.for('whatsapp-bot.reportes.v3')
if (!globalThis[KEY]) globalThis[KEY] = { sockets: new WeakMap(), generation: 0 }
const root = globalThis[KEY]
const generation = ++root.generation
const active = () => root.generation === generation

function cache(max, ttl) { return new LRUCache({ max, ttl }) }
function state(conn) {
    let s = root.sockets.get(conn)
    if (!s) {
        s = {
            queue: new PQueue({ concurrency: 1, intervalCap: 4, interval: 1000 }),
            users: cache(12000, CFG.userCooldown),
            groups: cache(2000, CFG.groupCooldown),
            duplicates: cache(12000, CFG.duplicateTTL),
            commands: cache(16000, CFG.duplicateTTL),
            helpers: cache(2000, CFG.helperTTL),
            identities: cache(16000, CFG.identityTTL),
            negatives: cache(8000, 20000),
            metadata: cache(300, CFG.metadataTTL),
            log: cache(100, 60000),
            revision: cache(500, 300000),
            invalidated: cache(500, 300000),
            pauseUntil: 0,
            strikes: 0
        }
        root.sockets.set(conn, s)
        if (typeof conn.ev?.on === 'function') {
            const invalidate = update => {
                const chat = update?.id
                if (!String(chat || '').endsWith('@g.us')) return
                s.metadata.delete(chat)
                s.invalidated.set(chat, Date.now())
                s.revision.set(chat, (s.revision.get(chat) || 0) + 1)
            }
            conn.ev.on('group-participants.update', invalidate)
            conn.ev.on('groups.update', updates => {
                for (const update of Array.isArray(updates) ? updates : [updates]) invalidate(update)
            })
        }
    }
    return s
}

const jidSchema = z.string().regex(/^\d+@(s\.whatsapp\.net|lid)$/)
const listSchema = z.array(z.object({}).passthrough()).min(1)
const uniq = a => [...new Set(a.filter(Boolean))]
const isLid = jid => String(jid).endsWith('@lid')
const isPN = jid => String(jid).endsWith('@s.whatsapp.net')
const coherent = list => list.length > 0 && list.filter(isLid).length <= 1 && list.filter(isPN).length <= 1
const overlap = (a, b) => a.some(id => b.includes(id))

function normalize(value, domain = 's.whatsapp.net') {
    if (typeof value !== 'string' && typeof value !== 'number') return ''
    let id = String(value).trim().toLowerCase().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    if (/^\+?\d+$/.test(id)) id = id.replace(/^\+/, '') + '@' + domain
    return jidSchema.safeParse(id).success ? id : ''
}
const ids = list => uniq(list.map(x => normalize(x)))
function memberIds(p) {
    if (!p) return []
    return ids([p.id, p.jid, p.pn, p.phoneNumber, normalize(p.lid, 'lid'), p.participant, p.participantAlt])
}
function actorIds(m) {
    return ids([m.key?.participant, m.key?.participantAlt, m.sender, m.senderAlt, m.senderPn, normalize(m.senderLid, 'lid'), m.participant])
}
function quotedIds(q) {
    return ids([q.key?.participant, q.key?.participantAlt, q.sender, q.senderAlt, q.participant, q.participantPn, q.senderPn, normalize(q.senderLid, 'lid')])
}
function admin(p) {
    return Boolean(p && (p.admin === 'admin' || p.admin === 'superadmin' || p.admin === true || p.isAdmin === true || p.isSuperAdmin === true))
}
function owners() {
    const raw = Array.isArray(global.owner) ? global.owner : [global.owner]
    return uniq(raw.map(entry => {
        const value = Array.isArray(entry) ? entry[0] : entry
        const text = String(value || '').trim()
        return normalize(/^\+?[\d .()-]+$/.test(text) ? text.replace(/\D/g, '') : text)
    }))
}
function makeIndex(members) {
    const byId = new Map()
    for (const member of members) {
        for (const id of memberIds(member)) {
            if (!byId.has(id)) byId.set(id, new Set())
            byId.get(id).add(member)
        }
    }
    return byId
}
function storePair(s, chat, list) {
    if (!coherent(list) || list.length !== 2) return
    for (const id of list) s.identities.set(chat + ':' + id, list)
}
function local(s, chat, index, input) {
    if (!coherent(input)) return { list: [], member: null, conflict: true }
    const expanded = uniq([...input, ...input.flatMap(id => s.identities.get(chat + ':' + id) || [])])
    if (!coherent(expanded)) return { list: [], member: null, conflict: true }
    const found = uniq(expanded.flatMap(id => [...(index.get(id) || [])]))
    if (found.length > 1) return { list: [], member: null, conflict: true }
    const member = found[0] || null
    const list = uniq([...expanded, ...memberIds(member)])
    if (!coherent(list)) return { list: [], member: null, conflict: true }
    if (member) storePair(s, chat, list)
    return { list, member, conflict: false }
}
const bounded = (fn, milliseconds) => pTimeout(Promise.resolve().then(fn), { milliseconds })
function rateLimit(e) {
    const status = Number(e?.output?.statusCode || e?.statusCode || e?.status)
    return status === 429 || /too many requests|rate.overlimit|rate.limit|\b429\b/i.test(String(e?.message || ''))
}
function transient(e) {
    const status = Number(e?.output?.statusCode || e?.statusCode || e?.status)
    return [408, 500, 502, 503, 504].includes(status) ||
        /ECONNRESET|ETIMEDOUT|EAI_AGAIN|connection closed|socket hang up/i.test(String(e?.code || '') + ' ' + String(e?.message || ''))
}
function log(s, label, e) {
    if (rateLimit(e)) {
        const now = Date.now()
        if (s.pauseUntil <= now) s.strikes = Math.min(5, s.strikes + 1)
        const header = e?.output?.headers?.['retry-after'] ?? e?.headers?.['retry-after']
        const number = Number(header)
        const wait = header == null ? 0 : Number.isFinite(number) ? Math.max(0, number * 1000) : Math.max(0, Date.parse(header) - now) || 0
        s.pauseUntil = Math.max(s.pauseUntil, now + Math.max(wait, Math.min(900000, 30000 * 2 ** (Math.max(1, s.strikes) - 1))))
        label = 'Rate limit'
        e = new Error('Pausa temporal de ' + Math.ceil((s.pauseUntil - now) / 1000) + ' s.')
    }
    const message = String(e?.message || e || '').replace(/[\r\n]+/g, ' ').slice(0, 150)
    const key = label + ':' + message
    if (!s.log.has(key)) {
        s.log.set(key, true)
        console.warn('[REPORTES V3]', label + ':', message)
    }
}
async function resolve(conn, s, chat, index, input) {
    const result = local(s, chat, index, input)
    if (result.conflict || result.list.length !== 1) return result
    const id = result.list[0]
    const key = chat + ':' + id
    if (s.negatives.has(key) || Date.now() < s.pauseUntil) return result
    const mapping = conn.signalRepository?.lidMapping
    const method = isLid(id) ? 'getPNForLID' : 'getLIDForPN'
    if (typeof mapping?.[method] !== 'function') return result
    try {
        const alias = normalize(await bounded(() => mapping[method](id), CFG.mappingTimeout), isLid(id) ? 's.whatsapp.net' : 'lid')
        if (alias && isLid(alias) !== isLid(id)) return local(s, chat, index, [id, alias])
    } catch (e) {
        if (rateLimit(e)) log(s, 'Identidad', e)
    }
    s.negatives.set(key, true)
    return result
}

async function metadata(conn, s, chat, ctx, received) {
    // Si el dispatcher entregó metadata válida, evitar una llamada extra.
    const supplied = ctx.groupMetadata
    const upstream = conn.chats?.[chat]
    const updated = Number(upstream?.metadataUpdatedAt || 0)
    const invalidated = s.invalidated.get(chat)
    const trustworthy = (!invalidated || updated > invalidated) && Date.now() - received < CFG.metadataTTL &&
        (!upstream?.metadata || !updated || Date.now() - updated < CFG.metadataTTL)
    if (trustworthy && listSchema.safeParse(supplied?.participants).success) return supplied
    if (trustworthy && listSchema.safeParse(ctx.participants).success) return { ...supplied, participants: ctx.participants }
    const cached = s.metadata.get(chat)
    if (cached) return cached
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const rev = s.revision.get(chat) || 0
            const data = await bounded(() => conn.groupMetadata(chat), CFG.metadataTimeout)
            if (!listSchema.safeParse(data?.participants).success) throw new Error('Metadata de participantes inválida.')
            if ((s.revision.get(chat) || 0) !== rev) throw new Error('Los participantes cambiaron durante la consulta.')
            s.metadata.set(chat, data)
            return data
        } catch (e) {
            if (attempt || rateLimit(e) || (!transient(e) && e?.name !== 'TimeoutError')) throw e
            await sleep(350)
        }
    }
}

function clean(value, max) {
    if (typeof value !== 'string') return ''
    // Quitar controles invisibles y caracteres de dirección, no los emojis.
    const text = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/\r\n?/g, '\n').trim()
    const chars = Array.from(text)
    return chars.length > max ? chars.slice(0, max).join('') + '…' : text
}
function oneLine(value, max) {
    return clean(value, max).replace(/\s+/g, ' ').replace(/[*_`~]/g, '')
}
function block(value) {
    // Un texto ajeno no debe simular los campos oficiales del aviso.
    return String(value || '').replace(/\u0000/g, '').split('\n').map(line => '> ' + line.replace(/```/g, 'ʼʼʼ')).join('\n')
}
function contextInfo(m) {
    const base = m.message || {}
    return m.msg?.contextInfo || base.extendedTextMessage?.contextInfo || base.imageMessage?.contextInfo ||
        base.videoMessage?.contextInfo || base.documentMessage?.contextInfo || {}
}
function quotedMessage(m) {
    const ctx = contextInfo(m)
    // Priorizar el protobuf original: conserva envoltorios de visualización única.
    if (ctx.stanzaId && ctx.quotedMessage) {
        return { id: ctx.stanzaId, sender: ctx.participant, senderAlt: ctx.participantAlt,
            chat: ctx.remoteJid || m.chat, message: ctx.quotedMessage }
    }
    return m.quoted || null
}
const TYPE = {
    conversation: 'Texto', extendedTextMessage: 'Texto',
    imageMessage: 'Imagen', videoMessage: 'Video', audioMessage: 'Audio',
    documentMessage: 'Documento', stickerMessage: 'Sticker', contactMessage: 'Contacto',
    contactsArrayMessage: 'Contactos', locationMessage: 'Ubicación', liveLocationMessage: 'Ubicación en tiempo real',
    pollCreationMessage: 'Encuesta', pollCreationMessageV2: 'Encuesta', pollCreationMessageV3: 'Encuesta',
    pollCreationMessageV4: 'Encuesta', pollCreationMessageV5: 'Encuesta', groupInviteMessage: 'Invitación de grupo',
    eventMessage: 'Evento', ptvMessage: 'Videomensaje', reactionMessage: 'Reacción',
    protocolMessage: 'Mensaje de sistema'
}
function analyze(q) {
    if (!q) return null
    const privateContent = { type: 'Visualización única', text: '🔒 Contenido protegido. No se abre ni se reenvía.' }
    const wrappers = ['ephemeralMessage', 'documentWithCaptionMessage', 'deviceSentMessage']
    let msg = q.message || (q.mtype ? { [q.mtype]: q.msg || q } : {})
    let type = q.mtype || ''
    if (q.isViewOnce || q.viewOnce || q.key?.isViewOnce || /^viewOnceMessage/.test(type)) return privateContent
    for (let i = 0; i < 12; i++) {
        if (!msg || typeof msg !== 'object') break
        if (Object.keys(msg).some(k => /^viewOnceMessage/.test(k))) return privateContent
        if (Object.values(msg).some(v => v && typeof v === 'object' && v.viewOnce === true)) return privateContent
        const wrap = wrappers.find(k => msg[k]?.message)
        if (!wrap) break
        msg = msg[wrap].message
        if (i === 11) return {type:'Mensaje',text:'[Contenido no disponible]'}
    }
    const detected = Object.keys(msg || {}).find(k => Object.hasOwn(TYPE, k))
    if (detected) type = detected
    const content = detected ? msg[detected] : q.msg
    if (content?.viewOnce || /^viewOnceMessage/.test(type)) return privateContent
    // Solo texto o pie de foto; nunca contactos, coordenadas, audio ni archivos.
    let text = ''
    if (['conversation','extendedTextMessage','imageMessage','videoMessage','documentMessage','ptvMessage'].includes(type) || !type) {
        text = clean([typeof content === 'string' ? content : '', content?.text, content?.caption, q.text, q.caption, q.body]
            .find(v => typeof v === 'string' && v.trim()), 700)
    }
    return { type: TYPE[type] || 'Mensaje', text: text || '[Sin texto visible]' }
}
function tag(id) { return '@' + id.split('@')[0] }
function mention(record, mode) {
    if (!record?.member || record.conflict || !coherent(record.list)) return ''
    const preferred = record.list.find(mode === 'lid' ? isLid : isPN)
    return preferred || normalize(record.member.id) || record.list[0] || ''
}
function addressMode(meta, m) {
    const mode = String(meta.addressingMode || m.key?.addressingMode || '').toLowerCase()
    if (mode === 'lid' || mode === 'pn') return mode
    return isLid(normalize(m.key?.participant || m.sender)) ? 'lid' : 'pn'
}
const date = () => new Intl.DateTimeFormat('es-UY', {
    timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'short', hour12: false
}).format(new Date())
function usage(p) {
    return '🚨 *Reportar a la administración*\n\n' +
        'Respondé al mensaje con *' + p + 'reportar* o *' + p + 'avisar*.\n' +
        'También: *' + p + 'reportar @usuario motivo*\n' +
        'Podés indicar únicamente el motivo.'
}
async function helper(conn, s, chat, text) {
    if (!active() || Date.now() < s.pauseUntil || s.helpers.has(chat)) return
    s.helpers.set(chat, true)
    try { await bounded(() => conn.sendMessage(chat, { text }), CFG.sendTimeout) }
    catch (e) { log(s, 'Ayuda', e) }
}

async function process(conn, s, job) {
    const { m, ctx, chat, received } = job
    if (!active() || Date.now() - received > CFG.maxAge || Date.now() < s.pauseUntil) return
    const q = quotedMessage(m)
    const list = value => Array.isArray(value) ? value : []
    const mentionsInput = ids([...list(m.mentionedJid), ...list(contextInfo(m).mentionedJid)])
    const explicit = mentionsInput[0] || ''
    let reason = clean(typeof ctx.text === 'string' ? ctx.text : Array.isArray(ctx.args) ? ctx.args.join(' ') : '', 500)
    // Eliminar la primera etiqueta usada para seleccionar al usuario, no otras palabras del motivo.
    if (!q && explicit) {
        const visible = tag(explicit)
        if (reason.startsWith(visible) && (reason.length === visible.length || /\s/.test(reason[visible.length]))) reason = reason.slice(visible.length).trim()
    }
    if (!q && !explicit && !reason) return helper(conn, s, chat, usage(ctx.usedPrefix || '.'))
    const quotedChat = q && (q.key?.remoteJid || q.chat)
    if (quotedChat && quotedChat !== chat) return helper(conn, s, chat, '⚠️ Solo podés reportar mensajes de este grupo.')
    const rev = s.revision.get(chat) || 0
    const meta = await metadata(conn, s, chat, ctx, received)
    const members = meta.participants.filter(Boolean)
    const index = makeIndex(members)
    const mode = addressMode(meta, m)
    const reporter = await resolve(conn, s, chat, index, actorIds(m))
    const reporterTag = mention(reporter, mode)
    if (!reporterTag) return helper(conn, s, chat, '⚠️ No pude identificar quién reporta.')

    // Buscar propietarios configurados solo entre los miembros del grupo.
    const configuredOwners = owners()
    const ownerRecords = await Promise.all(configuredOwners.map(id => resolve(conn, s, chat, index, [id])))
    const ownerMembers = new Set(ownerRecords.filter(r => !r.conflict && r.member).map(r => r.member))
    const privileged = Boolean(ctx.isAdmin || ctx.isOwner || ctx.isROwner || m.fromMe || admin(reporter.member) || ownerMembers.has(reporter.member))
    const userKeys = reporter.list.map(id => chat + ':' + id)
    if (!privileged && (s.groups.has(chat) || userKeys.some(key => s.users.has(key)))) return

    const target = q ? await resolve(conn, s, chat, index, quotedIds(q))
        : explicit ? await resolve(conn, s, chat, index, [explicit]) : null
    if (!q && explicit && !mention(target, mode)) return helper(conn, s, chat, '⚠️ No pude identificar al usuario mencionado.')
    const targetTag = mention(target, mode)
    if (!q && explicit && targetTag) {
        const initialTag = reason.match(/^@\d+(?=\s|$)/)?.[0]
        if (initialTag && target.list.map(tag).includes(initialTag)) reason = reason.slice(initialTag.length).trim()
    }
    const quotedId = q?.key?.id || q?.id || q?.stanzaId
    const keys = quotedId ? [chat + ':quoted:' + quotedId] : []
    if (!quotedId) {
        const normalizedReason = reason.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
        const targetKeys = target?.list?.length ? target.list : ['sin-usuario']
        if (targetTag || normalizedReason) for (const id of targetKeys) keys.push(chat + ':reason:' + id + ':' + normalizedReason)
    }
    if (keys.some(key => s.duplicates.has(key))) return

    // Excluir todos los JID que corresponden al bot actual y el principal.
    const bots = await Promise.all([conn.user, global.conn?.user].filter(Boolean).map(p => resolve(conn, s, chat, index, memberIds(p))))
    const botIds = uniq(bots.flatMap(b => b.list))
    const botMembers = new Set(bots.map(b => b.member).filter(Boolean))
    const recipients = []
    const seen = new Set()
    for (const member of members) {
        if (!admin(member) && !ownerMembers.has(member)) continue
        if (botMembers.has(member) || overlap(memberIds(member), botIds)) continue
        const record = local(s, chat, index, memberIds(member))
        const id = mention(record, mode)
        if (!id || record.list.some(alias => seen.has(alias))) continue
        // Si el bot solo expone PN y el admin solo LID, resolver antes de mencionarlo.
        let resolved = record
        if (botIds.length && !record.list.some(x => botIds.some(b => isLid(b) === isLid(x)))) {
            resolved = await resolve(conn, s, chat, index, record.list)
            if (resolved.conflict || overlap(resolved.list, botIds) || botMembers.has(resolved.member)) continue
            if (!resolved.list.some(x => botIds.some(b => isLid(b) === isLid(x)))) continue
        }
        const chosen = mention(resolved, mode)
        if (!chosen || resolved.list.some(alias => seen.has(alias))) continue
        for (const alias of resolved.list) seen.add(alias)
        recipients.push(chosen)
    }
    if (!recipients.length) return helper(conn, s, chat, '⚠️ No encontré administradores u owners presentes para avisar.')

    const content = analyze(q)
    const lines = ['🚨 *Reporte a administración*', '', '👤 *Reporta:* ' + tag(reporterTag)]
    if (targetTag) lines.push('👥 *Reportado:* ' + tag(targetTag))
    else if (q) lines.push('👥 *Reportado:* Autor no identificado en el grupo')
    if (reason) lines.push('', '📝 *Motivo:*', block(reason))
    if (content) lines.push('', '💬 *Mensaje (' + content.type + '):*', block(content.text))
    lines.push('', '🔔 *Administración*', recipients.map(tag).join(' '), '', '_' + date() + ' hs._')
    const visible = uniq([reporterTag, targetTag, ...recipients])
    if (!active() || Date.now() - received > CFG.maxAge || Date.now() < s.pauseUntil) return
    if ((s.revision.get(chat) || 0) !== rev) {
        // No alertar a una lista desactualizada después de un cambio de administradores.
        log(s, 'Grupo', 'Los permisos cambiaron mientras se preparaba el reporte.')
        return
    }
    // Reservar claves antes del envío. Un timeout es ambiguo: no reenviar el mismo reporte.
    for (const key of keys) s.duplicates.set(key, true)
    for (const key of userKeys) s.users.set(key, true)
    s.groups.set(chat, true)
    try {
        await bounded(() => conn.sendMessage(chat, { text: lines.join('\n'), mentions: visible }), CFG.sendTimeout)
        s.strikes = 0
    } catch (e) {
        // Un 429 rechaza la solicitud: se podrá volver a reportar después de la pausa.
        // Ante estados ambiguos, conservar protección contra duplicados y no reintentar.
        if (rateLimit(e)) {
            for (const key of keys) s.duplicates.delete(key)
            for (const key of userKeys) s.users.delete(key)
            s.groups.delete(chat)
        }
        log(s, 'Envío', e)
    }
}

const handler = async (m, ctx = {}) => {
    const conn = ctx.conn
    const chat = m.chat || m.key?.remoteJid
    if (!active() || !conn || !String(chat || '').endsWith('@g.us')) return
    const s = state(conn)
    if (Date.now() < s.pauseUntil) return
    if (s.queue.size + s.queue.pending >= CFG.maxQueue) {
        log(s, 'Cola', 'Límite de reportes en espera alcanzado.')
        return
    }
    const id = m.key?.id ? chat + ':' + m.key.id : ''
    if (id && s.commands.has(id)) return
    if (id) s.commands.set(id, true)
    // Se encola sin bloquear el dispatcher de mensajes; mantiene el orden de reportes.
    const job = { m, ctx, chat, received: Date.now() }
    s.queue.add(async () => {
        try { await process(conn, s, job) }
        catch (e) { log(s, 'Reporte', e) }
    }).catch(e => log(s, 'Cola', e))
}
handler.help = ['avisar', 'reportar']
handler.tags = ['group']
handler.command = /^(avisar|reportar)$/i
handler.group = true
export default handler
