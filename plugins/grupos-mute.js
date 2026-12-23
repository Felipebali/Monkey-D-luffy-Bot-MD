/**
 * MUTE V3.0 — INTELLIGENT MODERATION
 * WhatsApp-Bot | Baileys ESM | Node.js 24
 * .mute / .silenciar / .unmute / .desilenciar
 * Conserva database.chats[grupo].mutedUsers.
 */
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import pTimeout from 'p-timeout'
import { z } from 'zod'
import { parsePhoneNumberFromString } from 'libphonenumber-js'
import { setTimeout as sleep } from 'node:timers/promises'

const CFG = Object.freeze({
    metadataTTL: 12000,
    identityTTL: 300000,
    negativeTTL: 20000,
    maxAge: 120000,
    maxDelete: 300,
    maxResolve: 80,
    metadataTimeout: 8000,
    mappingTimeout: 1500,
    deleteTimeout: 10000
})

const KEY = Symbol.for('whatsapp-bot.mute.v3')
if (!globalThis[KEY]) globalThis[KEY] = { sockets: new WeakMap(), generation: 0 }
const root = globalThis[KEY]
const generation = ++root.generation
const active = () => root.generation === generation

function state(conn) {
    let s = root.sockets.get(conn)
    if (!s) {
        s = {
            meta: new LRUCache({ max: 300, ttl: CFG.metadataTTL }),
            index: new WeakMap(),
            accepted: new WeakMap(),
            invalidated: new LRUCache({ max: 500, ttl: 300000 }),
            identities: new LRUCache({ max: 15000, ttl: CFG.identityTTL }),
            negative: new LRUCache({ max: 10000, ttl: CFG.negativeTTL }),
            done: new LRUCache({ max: 30000, ttl: 600000 }),
            logs: new LRUCache({ max: 200, ttl: 60000 }),
            fetching: new Map(),
            revision: new LRUCache({ max: 500, ttl: 300000 }),
            resolving: new Map(),
            pending: new Set(),
            deletes: new PQueue({ concurrency: 2, intervalCap: 4, interval: 1000 }),
            checks: new PQueue({ concurrency: 2, intervalCap: 4, interval: 1000 }),
            pauseUntil: 0,
            strikes: 0
        }
        root.sockets.set(conn, s)
        // Un solo conjunto de listeners por conexión, incluso tras recargas.
        if (typeof conn.ev?.on === 'function') {
            const invalidate = update => {
                const chat = update?.id
                if (!String(chat || '').endsWith('@g.us')) return
                s.meta.delete(chat)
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

const recordSchema = z.record(z.string(), z.unknown())
const boolSchema = z.boolean()
const unique = list => [...new Set(list.filter(Boolean))]
const lid = id => String(id).endsWith('@lid')
const pn = id => String(id).endsWith('@s.whatsapp.net')

function normalize(value, domain = 's.whatsapp.net') {
    if (typeof value !== 'string' && typeof value !== 'number') return ''
    let id = String(value).trim().toLowerCase().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    if (/^\+?\d+$/.test(id)) id = id.replace(/^\+/, '') + '@' + domain
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(id) ? id : ''
}
const ids = list => unique(list.map(x => normalize(x)))
const overlap = (a, b) => a.some(x => b.includes(x))
const coherent = a => a.length > 0 && a.filter(pn).length <= 1 && a.filter(lid).length <= 1
function participantIds(p) {
    if (!p) return []
    return ids([p.id, p.jid, p.pn, p.phoneNumber, normalize(p.lid, 'lid')])
}
function isAdmin(p) {
    return Boolean(p && (p.admin === 'admin' || p.admin === 'superadmin' || p.isAdmin === true || p.isSuperAdmin === true))
}
function senderIds(m) {
    return ids([m.key?.participant, m.key?.participantAlt, m.sender, m.senderAlt, m.participant])
}
function ownerIds(conn) {
    const entries = Array.isArray(global.owner) ? global.owner : [global.owner]
    return unique([
        ...entries.map(entry => {
            const value = Array.isArray(entry) ? entry[0] : entry
            const raw = String(value || '').trim()
            return normalize(/^\+?[\d .()-]+$/.test(raw) ? raw.replace(/\D/g, '') : raw)
        }),
        ...participantIds(global.conn?.user), ...participantIds(conn.user)
    ])
}

function group(chat, create = false) {
    const data = global.db?.data
    if (!data || typeof data !== 'object') throw new Error('Base de datos no disponible.')
    if (!data.chats && create) data.chats = {}
    if (!data.chats) return null
    if (!data.chats[chat] && create) data.chats[chat] = {}
    const g = data.chats[chat]
    if (!g) return null
    if (g.mutedUsers == null && create) g.mutedUsers = {}
    if (g.mutedUsers == null) return null
    // Un registro roto no borra los registros sanos ni se reinicia automáticamente.
    if (!recordSchema.safeParse(g.mutedUsers).success) throw new Error('mutedUsers tiene un formato inválido.')
    return g
}
function mutedSet(g) {
    return new Set(Object.entries(g?.mutedUsers || {})
        .filter(([, value]) => boolSchema.safeParse(value).success && value === true)
        .map(([key]) => normalize(key)).filter(Boolean))
}
function hasMute(g, list) {
    const set = mutedSet(g)
    return list.some(id => set.has(id))
}
function remembered(g, list) {
    const saved = g?.muteAliasesV3
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return list
    const links = Object.entries(saved).filter(([a, b]) => pn(normalize(a)) && lid(normalize(b)))
    const result = unique([...list, ...links.filter(([a, b]) => overlap(list, [normalize(a), normalize(b)]))
        .flatMap(([a, b]) => [normalize(a), normalize(b)])])
    return coherent(result) ? result : list
}
function savePair(g, list) {
    if (!coherent(list) || list.length !== 2) return
    const phone = list.find(pn), alias = list.find(lid)
    if (!phone || !alias) return
    if (!g.muteAliasesV3 || typeof g.muteAliasesV3 !== 'object' || Array.isArray(g.muteAliasesV3)) g.muteAliasesV3 = {}
    if (g.muteAliasesV3[phone] === alias) return
    for (const [a, b] of Object.entries(g.muteAliasesV3)) {
        if (a === phone || b === alias) delete g.muteAliasesV3[a]
    }
    g.muteAliasesV3[phone] = alias
}
function setMute(g, list, value) {
    const target = value ? list : remembered(g, list)
    // Reconoce también claves de dispositivo provenientes de versiones viejas.
    for (const key of Object.keys(g.mutedUsers)) {
        if (target.includes(normalize(key))) delete g.mutedUsers[key]
    }
    if (value) {
        for (const id of target) g.mutedUsers[id] = true
        savePair(g, target)
    } else if (g.muteAliasesV3 && typeof g.muteAliasesV3 === 'object') {
        for (const [a, b] of Object.entries(g.muteAliasesV3)) {
            if (overlap(target, [normalize(a), normalize(b)])) delete g.muteAliasesV3[a]
        }
    }
}

function code(error) {
    return Number(error?.output?.statusCode || error?.statusCode || error?.status || 0)
}
function is429(e) {
    return code(e) === 429 || /rate.overlimit|too many requests|rate.limit|\b429\b/i.test(String(e?.message || ''))
}
function transient(e) {
    return [408, 500, 502, 503, 504].includes(code(e)) ||
        /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|service unavailable|connection closed/i.test(String(e?.code || '') + ' ' + String(e?.message || ''))
}
function log(s, place, e) {
    if (is429(e)) {
        const now = Date.now()
        if (s.pauseUntil <= now) s.strikes = Math.min(5, s.strikes + 1)
        const header = e?.output?.headers?.['retry-after'] ?? e?.headers?.['retry-after']
        const n = Number(header)
        const retryAfter = header == null ? 0 : Number.isFinite(n) ? Math.max(0, n * 1000) : Math.max(0, Date.parse(header) - now) || 0
        const delay = Math.max(retryAfter, Math.min(900000, 30000 * (2 ** (Math.max(1, s.strikes) - 1))))
        s.pauseUntil = Math.max(s.pauseUntil, now + delay)
        place = 'Rate limit'
        e = new Error('Pausa de ' + Math.ceil((s.pauseUntil - now) / 1000) + ' s.')
    }
    const msg = String(e?.message || e || '').replace(/[\r\n]+/g, ' ').slice(0, 200)
    const k = place + ':' + msg
    if (!s.logs.has(k)) {
        s.logs.set(k, true)
        console.warn('[MUTE V3]', place + ':', msg)
    }
}
const bounded = (fn, milliseconds) => pTimeout(Promise.resolve().then(fn), { milliseconds })

function validMeta(meta) {
    return Array.isArray(meta?.participants) && meta.participants.length > 0
}
function index(s, meta) {
    let idx = s.index.get(meta)
    if (idx) return idx
    idx = new Map()
    for (const p of meta.participants) {
        for (const id of participantIds(p)) {
            if (!idx.has(id)) idx.set(id, new Set())
            idx.get(id).add(p)
        }
    }
    s.index.set(meta, idx)
    return idx
}
function matching(s, meta, list) {
    const idx = index(s, meta)
    return unique(list.flatMap(id => [...(idx.get(id) || [])]))
}
function acceptSupplied(conn, s, chat, supplied) {
    if (!validMeta(supplied)) return null
    const upstream = conn.chats?.[chat]
    const upstreamTime = Number(upstream?.metadataUpdatedAt || 0)
    const seen = s.accepted.get(supplied)
    const now = Date.now()
    const lastInvalidation = s.invalidated.get(chat)
    if (lastInvalidation && (!upstreamTime || upstreamTime <= lastInvalidation)) return null
    if (upstream?.metadata && upstreamTime && now - upstreamTime >= CFG.metadataTTL) return null
    if (seen && now - seen >= CFG.metadataTTL) return null
    if (!seen) s.accepted.set(supplied, now)
    if (s.meta.get(chat) !== supplied) s.meta.set(chat, supplied, { ttl: Math.max(1, CFG.metadataTTL - (now - (seen || now))) })
    return supplied
}
async function metadata(conn, s, chat, supplied) {
    const accepted = acceptSupplied(conn, s, chat, supplied)
    if (accepted) return accepted
    const cached = s.meta.get(chat)
    if (cached) return cached
    if (s.fetching.has(chat)) return s.fetching.get(chat)
    const promise = (async () => {
        const rev = s.revision.get(chat) || 0
        const meta = await bounded(() => conn.groupMetadata(chat), CFG.metadataTimeout)
        if (!validMeta(meta)) throw new Error('No pude verificar los participantes.')
        if ((s.revision.get(chat) || 0) !== rev) throw new Error('La metadata cambió durante la consulta.')
        s.meta.set(chat, meta)
        return meta
    })()
    s.fetching.set(chat, promise)
    try { return await promise } finally { s.fetching.delete(chat) }
}
function cachePair(s, chat, list) {
    if (!coherent(list) || list.length !== 2) return
    for (const id of list) s.identities.set(chat + ':' + id, list)
}
function localIdentity(s, chat, meta, input) {
    if (!coherent(input)) return { list: [], member: null, conflict: true }
    const withCache = unique([...input, ...input.flatMap(id => s.identities.get(chat + ':' + id) || [])])
    if (!coherent(withCache)) return { list: [], member: null, conflict: true }
    const matches = matching(s, meta, withCache)
    if (matches.length > 1) return { list: [], member: null, conflict: true }
    const member = matches[0] || null
    const result = unique([...withCache, ...participantIds(member)])
    if (!coherent(result)) return { list: [], member: null, conflict: true }
    cachePair(s, chat, result)
    return { list: result, member, conflict: false }
}
async function mapped(conn, s, chat, id) {
    const key = chat + ':' + id
    if (s.negative.has(key)) return ''
    if (s.resolving.has(key)) return s.resolving.get(key)
    const store = conn.signalRepository?.lidMapping
    const method = lid(id) ? 'getPNForLID' : 'getLIDForPN'
    if (typeof store?.[method] !== 'function') return ''
    const task = (async () => {
        try {
            const result = normalize(await bounded(() => store[method](id), CFG.mappingTimeout), lid(id) ? 's.whatsapp.net' : 'lid')
            if (result && lid(result) !== lid(id)) return result
            s.negative.set(key, true)
        } catch (e) {
            if (is429(e)) log(s, 'Identidad', e)
            else s.negative.set(key, true)
        }
        return ''
    })()
    s.resolving.set(key, task)
    try { return await task } finally { s.resolving.delete(key) }
}
async function resolve(conn, s, chat, meta, input) {
    const first = localIdentity(s, chat, meta, input)
    if (first.conflict || first.list.length !== 1) return first
    const alias = await mapped(conn, s, chat, first.list[0])
    return alias ? localIdentity(s, chat, meta, unique([...first.list, alias])) : first
}
async function protection(conn, s, chat, meta, target) {
    if (!target.member || target.conflict || !coherent(target.list)) return 'unverified'
    if (isAdmin(target.member) || overlap(target.list, ids([meta.owner, meta.ownerPn]))) return 'protected'
    const owners = ownerIds(conn)
    if (!owners.length) return 'unverified'
    for (const id of owners) {
        if (target.list.includes(id)) return 'protected'
        // A PN never proves that a numerically identical LID is the same person.
        if (target.list.some(t => lid(t) === lid(id))) continue
        const resolved = await resolve(conn, s, chat, meta, [id])
        if (resolved.conflict) return 'unverified'
        if (overlap(target.list, resolved.list)) return 'protected'
        if (!resolved.list.some(x => target.list.some(t => lid(t) === lid(x)))) return 'unverified'
    }
    return ''
}
async function botAdmin(conn, s, chat, meta) {
    const bot = await resolve(conn, s, chat, meta, participantIds(conn.user))
    return isAdmin(bot.member)
}
function objective(m, ctx) {
    const quoted = m.quoted
    const mention = m.mentionedJid?.[0] || m.msg?.contextInfo?.mentionedJid?.[0] || m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0]
    if (mention) return ids([mention])
    if (quoted) return ids([quoted.sender, quoted.senderAlt, quoted.key?.participant, quoted.key?.participantAlt, quoted.participant])
    const raw = String(ctx.text || '').trim()
    if (!/^\+?[\d\s().-]+$/.test(raw)) return []
    const phone = parsePhoneNumberFromString('+' + raw.replace(/\D/g, ''))
    return phone?.isPossible() ? [normalize(phone.number)] : []
}
async function say(conn, chat, text) {
    return conn.sendMessage(chat, { text })
}
async function react(m, emoji) {
    try { if (typeof m.react === 'function') await m.react(emoji) } catch {}
}

const handler = async (m, ctx = {}) => {
    const conn = ctx.conn
    const chat = m.chat || m.key?.remoteJid
    if (!conn || !String(chat).endsWith('@g.us') || !active()) return
    const s = state(conn)
    const unmute = ['unmute', 'desilenciar'].includes(String(ctx.command || '').toLowerCase())
    try {
        const meta = await metadata(conn, s, chat, ctx.groupMetadata)
        const actor = await resolve(conn, s, chat, meta, senderIds(m))
        const authorized = ctx.isOwner || ctx.isROwner || ctx.isAdmin || isAdmin(actor.member) || overlap(actor.list, ownerIds(conn))
        if (!authorized) return say(conn, chat, '⛔ Solo los administradores pueden usar este comando.')
        const input = objective(m, ctx)
        if (!input.length) return say(conn, chat, '✏️ Usá ' + (ctx.usedPrefix || '.') + (ctx.command || 'mute') + ' @usuario, citá un mensaje o indicá su número internacional.')
        const target = await resolve(conn, s, chat, meta, input)
        if (target.conflict || !target.list.length) return say(conn, chat, '⚠️ No pude verificar la identidad.')
        if (!unmute && !target.member) return say(conn, chat, '❌ No encontré al usuario en el grupo.')
        // Permite liberar un registro aunque el bot haya perdido permisos o el usuario ya no esté.
        if (!unmute) {
            const protectedReason = await protection(conn, s, chat, meta, target)
            if (protectedReason) return say(conn, chat, protectedReason === 'protected' ? '🛡️ No podés silenciar a este usuario.' : '⚠️ No pude verificar la identidad con seguridad.')
            if (!(await botAdmin(conn, s, chat, meta))) return say(conn, chat, '⚠️ Necesito ser administrador.')
        }
        if (!active()) return
        const g = group(chat, !unmute)
        const known = g ? remembered(g, target.list) : target.list
        const already = g && hasMute(g, known)
        if (unmute && !already) return say(conn, chat, '🔊 Este usuario no está silenciado.')
        if (!unmute && already) {
            setMute(g, target.list, true)
            return say(conn, chat, '🔇 Este usuario ya está silenciado.')
        }
        setMute(g, target.list, !unmute)
        await react(m, '✅')
        return say(conn, chat, unmute
            ? '🔊 *Usuario desilenciado*\nYa puede participar con normalidad.'
            : '🔇 *Usuario silenciado*\nSus mensajes serán eliminados automáticamente.')
    } catch (e) {
        log(s, 'Comando', e)
        return say(conn, chat, '❌ No pude actualizar el mute.').catch(() => {})
    }
}

function fresh(job) {
    return active() && Date.now() - job.received < CFG.maxAge
}
async function waitRate(s, job) {
    while (fresh(job) && Date.now() < s.pauseUntil) {
        await sleep(Math.min(1000, s.pauseUntil - Date.now()))
    }
    return fresh(job)
}
function capacity(queue, max) {
    return queue.size + queue.pending < max
}
function finish(s, job) {
    s.pending.delete(job.id)
}
async function remove(conn, s, job) {
    // Reintentos limitados, solo para fallos temporales y respetando los 429.
    for (let attempt = 0; attempt < 3; attempt++) {
        if (!(await waitRate(s, job))) return
        try {
            const g = group(job.chat)
            if (!g || !mutedSet(g).size) return
            const rev = s.revision.get(job.chat) || 0
            const meta = await metadata(conn, s, job.chat)
            const target = await resolve(conn, s, job.chat, meta, job.input)
            if (!target.member || target.conflict || !hasMute(g, target.list)) return
            if (await protection(conn, s, job.chat, meta, target)) return
            if (!(await botAdmin(conn, s, job.chat, meta))) return
            const participant = job.key.participant || job.input[0] || target.member.id
            if (!participant || !target.list.includes(normalize(participant))) return
            if (!fresh(job)) return
            if ((s.revision.get(job.chat) || 0) !== rev) continue
            if (Date.now() < s.pauseUntil) { attempt--; continue }
            // Un unmute realizado durante la espera cancela el borrado.
            const current = group(job.chat)
            if (!current || !hasMute(current, target.list)) return
            savePair(current, target.list)
            for (const id of target.list) current.mutedUsers[id] = true
            await bounded(() => conn.sendMessage(job.chat, {
                delete: { ...job.key, remoteJid: job.chat, fromMe: false, id: job.key.id, participant }
            }), CFG.deleteTimeout)
            s.done.set(job.id, true)
            s.strikes = 0
            return
        } catch (e) {
            log(s, 'Borrado', e)
            // Un timeout de envío no confirma si WhatsApp procesó el borrado.
            // No duplicar una solicitud cuyo resultado es desconocido.
            if (e?.name === 'TimeoutError' || (!is429(e) && !transient(e)) || attempt === 2) return
            if (!is429(e)) await sleep(500 * (2 ** attempt))
            s.meta.delete(job.chat)
        }
    }
}
function enqueueDelete(conn, s, job) {
    if (!fresh(job) || !capacity(s.deletes, CFG.maxDelete)) {
        finish(s, job)
        if (fresh(job)) log(s, 'Cola', 'Cola de borrado llena; no se pudo programar un mensaje.')
        return
    }
    s.deletes.add(() => remove(conn, s, job), { priority: 10 })
        .catch(e => log(s, 'Cola de borrado', e))
        .finally(() => finish(s, job))
}
function needsResolution(set, list) {
    if (list.length !== 1) return false
    return [...set].some(x => lid(x) !== lid(list[0]))
}

handler.before = async function (m, ctx = {}) {
    const conn = ctx.conn || this
    const chat = m.chat || m.key?.remoteJid
    if (!active() || !conn || !String(chat).endsWith('@g.us') || !m.message || !m.key?.id || m.key.fromMe || m.fromMe) return
    if (ctx.isOwner || ctx.isROwner || ctx.isAdmin || ctx.isRAdmin) return
    // No borrar al recibir mensajes antiguos reinyectados durante una reconexión.
    const timestamp = Number(m.messageTimestamp || 0)
    const sentAt = timestamp > 1e12 ? timestamp : timestamp * 1000
    if (sentAt > 0 && Date.now() - sentAt > CFG.maxAge) return
    const s = state(conn)
    try {
        const g = group(chat)
        if (!g) return
        const set = mutedSet(g)
        if (!set.size) return
        const input = senderIds(m)
        if (!coherent(input)) return
        const id = chat + ':' + m.key.id
        if (s.done.has(id) || s.pending.has(id)) return
        const supplied = ctx.groupMetadata
        const meta = acceptSupplied(conn, s, chat, supplied) || s.meta.get(chat)
        const local = meta ? localIdentity(s, chat, meta, input) : { list: input, member: null, conflict: false }
        if (local.conflict || isAdmin(local.member)) return
        const direct = remembered(g, local.list).some(x => set.has(x))
        if (!direct && !needsResolution(set, local.list) && meta) return
        const job = { chat, id, input, key: { ...m.key }, received: Date.now() }
        s.pending.add(id)
        if (direct) {
            enqueueDelete(conn, s, job)
            return
        }
        // Mensajes sin coincidencia NO ocupan la cola de borrado.
        if (!capacity(s.checks, CFG.maxResolve)) { finish(s, job); return }
        s.checks.add(async () => {
            let forwarded = false
            try {
                if (!(await waitRate(s, job))) return
                const current = group(chat)
                if (!current || !mutedSet(current).size) return
                const meta = await metadata(conn, s, chat)
                const target = await resolve(conn, s, chat, meta, input)
                if (target.conflict || !target.member || !hasMute(current, target.list)) return
                forwarded = true
                enqueueDelete(conn, s, job)
            } catch (e) {
                log(s, 'Verificación', e)
            } finally {
                if (!forwarded) finish(s, job)
            }
        }).catch(e => { finish(s, job); log(s, 'Cola de identidad', e) })
    } catch (e) {
        log(s, 'Detección', e)
    }
}

handler.help = ['mute', 'silenciar', 'unmute', 'desilenciar']
handler.tags = ['group']
handler.command = /^(mute|silenciar|unmute|desilenciar)$/i
handler.group = true
export default handler
