/**
 * ALERTA V3.1 — COMUNICADOS SORPRESA
 * WhatsApp-Bot | Node.js 24 | Baileys ESM
 * .alerta / .alerta sorpresa / .alerta <mensaje> · Solo propietarios.
 * Distribución a los siete grupos configurados, sin envíos al cargar el plugin.
 */
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import pTimeout from 'p-timeout'
import { z } from 'zod'
import { createHash, randomBytes, randomInt } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

const GRUPOS = Object.freeze([
    '120363416936369807@g.us',
    '120363407332966093@g.us',
    '120363411879032168@g.us',
    '120363431552029002@g.us',
    '120363414746978056@g.us',
    '120363433317962849@g.us',
    '120363415358827674@g.us'
])

const CFG = Object.freeze({
    minInterval: 1500,
    metadataTimeout: 8000,
    identityTimeout: 1500,
    sendTimeout: 15000,
    reactionTimeout: 4000,
    repeatTTL: 10 * 60 * 1000,
    maxMessage: 3000,
    maxMentions: 1024,
    timeZone: 'America/Montevideo'
})

const configSchema = z.array(z.string().regex(/^\d+@g\.us$/)).min(1).max(20)
const destinations = Object.freeze([...new Set(configSchema.parse([...GRUPOS]))])
const jidSchema = z.string().regex(/^\d+@(lid|s\.whatsapp\.net)$/)
const metaSchema = z.object({
    participants: z.array(z.object({}).passthrough()).min(1)
}).passthrough()

// Comunicados originales, centrados en convivencia y prevención.
// No inventan amenazas, infracciones detectadas ni avisos oficiales de WhatsApp.
const CATALOGO = z.array(z.object({
    id: z.string().min(1),
    asunto: z.string().min(1).max(90),
    prioridad: z.enum(['Alta', 'Normal', 'Informativa']),
    texto: z.string().min(1).max(CFG.maxMessage)
})).min(1).parse([
    {
        id: 'convivencia', asunto: 'Convivencia y respeto entre participantes', prioridad: 'Normal',
        texto: 'Se solicita a todos los integrantes mantener un trato respetuoso dentro del grupo. Las diferencias de opinión pueden plantearse con libertad, siempre que no se conviertan en ataques personales.\n\nLa convivencia es responsabilidad de todos.'
    },
    {
        id: 'privacidad', asunto: 'Protección de la privacidad de la comunidad', prioridad: 'Alta',
        texto: 'Por respeto a la privacidad de los integrantes, evitá compartir capturas de conversaciones, datos de contacto o contenido personal sin autorización de la persona involucrada.\n\nAntes de publicar información ajena, consultá si corresponde difundirla.'
    },
    {
        id: 'enlaces', asunto: 'Precaución con enlaces y archivos desconocidos', prioridad: 'Alta',
        texto: 'Se recomienda verificar el origen de los enlaces y archivos antes de abrirlos o compartirlos. No ingreses contraseñas ni códigos de verificación en páginas recibidas por mensajes de procedencia desconocida.'
    },
    {
        id: 'reportes', asunto: 'Canal de comunicación con la administración', prioridad: 'Normal',
        texto: 'Ante un inconveniente dentro del grupo, podés responder al mensaje correspondiente con *.reportar* e indicar el motivo.\n\nEvitá escalar el conflicto mientras la situación es revisada por quienes administran la comunidad.'
    },
    {
        id: 'menciones', asunto: 'Uso responsable de las menciones', prioridad: 'Normal',
        texto: 'Se solicita utilizar las menciones únicamente cuando sea necesario. Evitá etiquetar repetidamente a participantes que no han respondido o que prefieren no intervenir en una conversación.'
    },
    {
        id: 'ingresos', asunto: 'Recepción de nuevos integrantes', prioridad: 'Informativa',
        texto: 'Damos la bienvenida a quienes se incorporen a la comunidad. Presentarse no es obligatorio: cada persona puede participar a su ritmo.\n\nAgradecemos que los integrantes habituales hagan del grupo un espacio agradable para quienes recién llegan.'
    },
    {
        id: 'discusion', asunto: 'Prevención de conflictos personales', prioridad: 'Normal',
        texto: 'Las diferencias personales no deben convertirse en enfrentamientos que involucren a todo el grupo. Si una conversación empieza a generar tensión, se recomienda finalizarla o continuarla de manera respetuosa entre las personas involucradas.'
    },
    {
        id: 'spam', asunto: 'Organización del chat y contenido repetitivo', prioridad: 'Normal',
        texto: 'Para mantener el chat cómodo para todos, evitá enviar cadenas, mensajes repetidos o publicaciones en exceso.\n\nLa participación es bienvenida; lo importante es no dificultar las conversaciones de los demás.'
    },
    {
        id: 'cuentas', asunto: 'Solicitudes de dinero y códigos de verificación', prioridad: 'Alta',
        texto: 'Recordamos que nadie debería solicitarte códigos de acceso, contraseñas o transferencias inesperadas a través del grupo. Si recibís una solicitud sospechosa, verificá la identidad de la persona por un canal de confianza antes de responder.'
    },
    {
        id: 'descanso', asunto: 'Respeto por los tiempos de cada integrante', prioridad: 'Informativa',
        texto: 'La actividad del grupo no implica que todos deban estar disponibles permanentemente. Respetá los horarios de descanso, trabajo y estudio de los demás.\n\nNo responder de inmediato no significa faltar el respeto.'
    },
    {
        id: 'audios', asunto: 'Uso de audios y llamadas grupales', prioridad: 'Normal',
        texto: 'Antes de iniciar una llamada grupal o enviar notificaciones reiteradas, considerá si los demás participantes están disponibles. Las llamadas y los audios deben utilizarse de manera razonable para evitar interrupciones innecesarias.'
    },
    {
        id: 'normas', asunto: 'Consulta del reglamento vigente', prioridad: 'Informativa',
        texto: 'Se recomienda consultar la descripción y las reglas del grupo antes de iniciar nuevas actividades. Cualquier modificación del reglamento será comunicada por la administración cuando corresponda.'
    },
    {
        id: 'publicidad', asunto: 'Difusión de contenido promocional', prioridad: 'Normal',
        texto: 'Antes de publicar publicidad, invitaciones externas o promociones, consultá si su difusión está permitida en el grupo. Evitá enviar material comercial repetido o sin relación con la conversación.'
    },
    {
        id: 'informacion', asunto: 'Verificación de información compartida', prioridad: 'Normal',
        texto: 'Antes de reenviar noticias, rumores o afirmaciones sobre otras personas, procurá verificar su procedencia.\n\nCompartir información sin confirmar puede provocar malentendidos y conflictos innecesarios.'
    },
    {
        id: 'humor', asunto: 'Humor y límites de la confianza', prioridad: 'Normal',
        texto: 'Las bromas forman parte de la convivencia, pero no todas las personas interpretan el humor de la misma manera. Si alguien expresa incomodidad, respetá su límite y evitá insistir.'
    },
    {
        id: 'participacion', asunto: 'Participación libre en la comunidad', prioridad: 'Informativa',
        texto: 'Cada integrante puede conversar, participar en las actividades del bot o simplemente acompañar el grupo. No existe obligación de intervenir en todas las conversaciones.\n\nLo importante es que cada persona se sienta cómoda.'
    },
    {
        id: 'moderacion', asunto: 'Comunicación sobre situaciones de moderación', prioridad: 'Normal',
        texto: 'Si considerás que una situación requiere atención administrativa, describí lo ocurrido con claridad y evitá señalar públicamente a otras personas sin contexto.\n\nLos reportes sirven para informar, no para determinar por sí solos una sanción.'
    },
    {
        id: 'multimedia', asunto: 'Publicación responsable de contenido multimedia', prioridad: 'Normal',
        texto: 'Antes de enviar imágenes, videos o audios, considerá si el contenido es adecuado para una conversación grupal. Evitá compartir material privado o invasivo sin consentimiento.'
    },
    {
        id: 'accesos', asunto: 'Seguridad de las cuentas personales', prioridad: 'Alta',
        texto: 'Como medida de prevención, revisá los dispositivos vinculados a tu cuenta de WhatsApp y activá la verificación en dos pasos si todavía no lo hiciste.\n\nSi alguien solicita tus códigos de acceso, no los compartas.'
    },
    {
        id: 'bot', asunto: 'Uso responsable de los servicios del bot', prioridad: 'Normal',
        texto: 'Los comandos del bot están disponibles según la configuración de cada grupo. Se solicita evitar ejecutar comandos repetidamente cuando una respuesta demora o una función no está disponible.\n\nAnte un inconveniente, avisá a la administración.'
    },
    {
        id: 'ideas', asunto: 'Espacio para propuestas y mejoras', prioridad: 'Informativa',
        texto: 'Las sugerencias para mejorar la experiencia del grupo son bienvenidas. Si tenés una idea para una dinámica, juego o actividad, podés compartirla con la comunidad de forma respetuosa.'
    },
    {
        id: 'impersonacion', asunto: 'Prevención de suplantaciones', prioridad: 'Alta',
        texto: 'No todos los perfiles con nombres o fotografías conocidas pertenecen necesariamente a la persona que aparentan ser. Si una cuenta nueva solicita información personal o favores inesperados, verificá su identidad antes de actuar.'
    },
    {
        id: 'debates', asunto: 'Intercambio de opiniones y conversaciones', prioridad: 'Normal',
        texto: 'La comunidad admite opiniones diferentes. Se recomienda debatir las ideas sin descalificar a quien las expresa y evitar prolongar conversaciones que ya no aportan al tema.'
    },
    {
        id: 'general', asunto: 'Cuidado del espacio compartido', prioridad: 'Informativa',
        texto: 'Este grupo es un espacio compartido. Una conversación respetuosa, un mensaje oportuno y una buena disposición hacia los demás contribuyen a que todos puedan disfrutar de la comunidad.\n\nGracias por formar parte.'
    }
])
Object.freeze(CATALOGO)

const KEY = Symbol.for('whatsapp-bot.alerta.v3')
if (!globalThis[KEY]) globalThis[KEY] = {
    active: false,
    generation: 0,
    history: new LRUCache({ max: 5000, ttl: CFG.repeatTTL }),
    refs: new LRUCache({ max: 500, ttl: CFG.repeatTTL }),
    surpriseUsed: new Set(),
    lastSurprise: '',
    commands: new LRUCache({ max: 2000, ttl: CFG.repeatTTL }),
    logs: new LRUCache({ max: 100, ttl: 60000 }),
    pauseUntil: 0,
    strikes: 0,
    queue: new PQueue({ concurrency: 1, intervalCap: 1, interval: CFG.minInterval })
}
const memory = globalThis[KEY]
const generation = ++memory.generation
const running = () => memory.generation === generation

function normalize(value, domain = 's.whatsapp.net') {
    if (typeof value !== 'string' && typeof value !== 'number') return ''
    let id = String(value).trim().toLowerCase().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    if (/^\+?\d+$/.test(id)) id = id.replace(/^\+/, '') + '@' + domain
    return jidSchema.safeParse(id).success ? id : ''
}
const unique = list => [...new Set(list.filter(Boolean))]
const lid = id => String(id).endsWith('@lid')
const coherent = list => list.length > 0 && list.filter(lid).length <= 1 && list.filter(id => !lid(id)).length <= 1
const overlaps = (a, b) => a.some(x => b.includes(x))
function ids(p) {
    if (!p) return []
    return unique([
        p.id, p.jid, p.pn, p.phoneNumber, normalize(p.lid, 'lid'), p.participant
    ].map(x => normalize(x)))
}
function isAdmin(p) {
    return Boolean(p && (p.admin === 'admin' || p.admin === 'superadmin' || p.admin === true || p.isAdmin === true || p.isSuperAdmin === true))
}
const bounded = (fn, milliseconds) => pTimeout(Promise.resolve().then(fn), { milliseconds })

function statusCode(e) {
    return Number(e?.output?.statusCode || e?.statusCode || e?.status || 0)
}
function limited(e) {
    return statusCode(e) === 429 || /rate.overlimit|too many requests|rate.limit|\b429\b/i.test(String(e?.message || ''))
}
function transient(e) {
    return [408, 500, 502, 503, 504].includes(statusCode(e)) ||
        /ECONNRESET|ETIMEDOUT|EAI_AGAIN|connection closed|socket hang up/i.test(String(e?.code || '') + ' ' + String(e?.message || ''))
}
function log(label, e) {
    if (limited(e)) {
        const now = Date.now()
        if (memory.pauseUntil <= now) memory.strikes = Math.min(5, memory.strikes + 1)
        const header = e?.output?.headers?.['retry-after'] ?? e?.headers?.['retry-after']
        const number = Number(header)
        const wait = header == null ? 0 : Number.isFinite(number) ? Math.max(0, number * 1000) : Math.max(0, Date.parse(header) - now) || 0
        memory.pauseUntil = Math.max(memory.pauseUntil, now + Math.max(wait, Math.min(900000, 60000 * 2 ** (Math.max(1, memory.strikes) - 1))))
        label = 'Rate limit'
        e = new Error('Pausa de ' + Math.ceil((memory.pauseUntil - now) / 1000) + ' s.')
    }
    const message = String(e?.message || e || '').replace(/[\r\n]+/g, ' ').slice(0, 180)
    const key = label + ':' + message
    if (!memory.logs.has(key)) {
        memory.logs.set(key, true)
        console.warn('[ALERTA V3]', label + ':', message)
    }
}

function clean(value) {
    if (typeof value !== 'string') return ''
    return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
        .replace(/\r\n?/g, '\n').trim()
}
function name(value) {
    return Array.from(clean(value).replace(/\s+/g, ' ').replace(/[*_`~]/g, '')).slice(0, 70).join('')
}
const date = () => new Intl.DateTimeFormat('es-UY', {
    timeZone: CFG.timeZone, day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false
}).format(new Date())
const reference = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: CFG.timeZone, year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date())
    const value = type => parts.find(p => p.type === type)?.value || ''
    return 'AV-' + value('year') + value('month') + value('day') + '-' + randomBytes(3).toString('hex').toUpperCase()
}
const hash = text => createHash('sha256').update(text.normalize('NFC')).digest('hex')
function chooseSurprise() {
    if (!(memory.surpriseUsed instanceof Set)) memory.surpriseUsed = new Set()
    // Respeta la protección de diez minutos del envío anterior, incluso al agotar el catálogo.
    const eligible = CATALOGO.filter(item => !memory.refs?.has(hash(item.texto)))
    if (!eligible.length) return null
    let pool = eligible.filter(item => !memory.surpriseUsed.has(item.id))
    if (!pool.length) {
        memory.surpriseUsed.clear()
        pool = eligible
    }
    if (pool.length > 1) pool = pool.filter(item => item.id !== memory.lastSurprise)
    const selected = pool[randomInt(pool.length)]
    memory.surpriseUsed.add(selected.id)
    memory.lastSurprise = selected.id
    return selected
}
const tag = id => '@' + id.split('@')[0]

async function reply(conn, chat, text) {
    if (!chat) return
    try { await bounded(() => conn.sendMessage(chat, { text }), CFG.reactionTimeout) }
    catch (e) { log('Confirmación', e) }
}
async function react(conn, m, emoji) {
    if (!m.key?.id || !m.chat) return
    try {
        await bounded(() => conn.sendMessage(m.chat, { react: { text: emoji, key: m.key } }), CFG.reactionTimeout)
    } catch (e) { log('Reacción', e) }
}

async function metadata(conn, chat) {
    // Reintenta solo consultas, no envíos de mensajes.
    for (let i = 0; i < 2; i++) {
        try {
            const raw = await bounded(() => conn.groupMetadata(chat), CFG.metadataTimeout)
            if (!metaSchema.safeParse(raw).success) throw new Error('No se pudo verificar la lista de participantes.')
            return raw
        } catch (e) {
            if (i || limited(e) || (!transient(e) && e?.name !== 'TimeoutError')) throw e
            await sleep(400)
        }
    }
}
async function findBot(conn, members) {
    let candidates = ids(conn.user)
    if (!coherent(candidates)) return null
    let found = members.filter(p => overlaps(ids(p), candidates))
    if (!found.length && candidates.length === 1) {
        const raw = candidates[0]
        const store = conn.signalRepository?.lidMapping
        const method = lid(raw) ? 'getPNForLID' : 'getLIDForPN'
        if (typeof store?.[method] === 'function') {
            try {
                const alternate = normalize(await bounded(() => store[method](raw), CFG.identityTimeout), lid(raw) ? 's.whatsapp.net' : 'lid')
                if (alternate && lid(alternate) !== lid(raw)) candidates = unique([...candidates, alternate])
            } catch (e) {
                if (limited(e)) throw e
            }
        }
        found = members.filter(p => overlaps(ids(p), candidates))
    }
    if (found.length !== 1) return null
    const all = unique([...candidates, ...ids(found[0])])
    return coherent(all) ? { member: found[0], ids: all } : null
}
function recipients(meta, bot) {
    const mode = String(meta.addressingMode || '').toLowerCase()
    const used = new Set()
    const result = []
    let unresolved = 0
    for (const p of meta.participants) {
        const aliases = ids(p)
        if (p === bot.member || overlaps(aliases, bot.ids)) continue
        if (!coherent(aliases)) { unresolved++; continue }
        if (aliases.some(id => used.has(id))) {
            // Un PN/LID ya contado: no volver a notificarlo.
            for (const id of aliases) used.add(id)
            continue
        }
        const id = mode === 'lid' ? aliases.find(lid) :
            mode === 'pn' ? aliases.find(x => !lid(x)) : normalize(p.id)
        const chosen = id || normalize(p.id) || aliases[0]
        if (!chosen) { unresolved++; continue }
        for (const alias of aliases) used.add(alias)
        result.push(chosen)
    }
    return { mentions: result, unresolved }
}
function notice(content, ref, issued, groupName, mentions, batch) {
    // Menciones visibles agrupadas al final, con un solo mensaje por grupo.
    const rows = []
    for (let i = 0; i < mentions.length; i += 8) rows.push(mentions.slice(i, i + 8).map(tag).join(' '))
    return [
        '📢 *COMUNICADO ADMINISTRATIVO*',
        '',
        '*Referencia:* ' + ref,
        '*Emitido:* ' + issued + ' hs. (UY)',
        '*Grupo:* ' + groupName,
        '*Asunto:* ' + batch.asunto,
        (batch.prioridad === 'Alta' ? '🔴' : batch.prioridad === 'Normal' ? '🟡' : '🔵') + ' *Prioridad:* ' + batch.prioridad,
        '',
        '━━━━━━━━━━━━━━━━━━━━',
        '',
        content,
        '',
        '━━━━━━━━━━━━━━━━━━━━',
        '_Administración · WhatsApp-Bot_',
        '',
        '🔔 *Participantes mencionados (' + mentions.length + '):*',
        ...rows
    ].join('\n')
}
function historyKey(chat, fingerprint) { return chat + ':' + fingerprint }

async function sendTo(conn, chat, content, fingerprint, ref, issued, batch) {
    const base = { chat, group: chat, mentions: 0, unresolved: 0 }
    const previous = memory.history.get(historyKey(chat, fingerprint))
    if (previous) return { ...base, ...previous, status: previous.status === 'sent' ? 'duplicate' : 'uncertain', reason: previous.status === 'sent' ? 'Ya enviado recientemente.' : 'Envío anterior sin confirmar.' }
    if (!running()) return { ...base, status: 'skipped', reason: 'Plugin recargado.' }
    if (Date.now() < memory.pauseUntil) return { ...base, status: 'skipped', reason: 'Límite temporal de WhatsApp.' }
    let info
    try {
        const meta = await metadata(conn, chat)
        base.group = name(meta.subject) || chat
        const bot = await findBot(conn, meta.participants)
        if (!bot) return { ...base, status: 'failed', reason: 'No se pudo comprobar la pertenencia del bot.' }
        if (meta.announce === true && !isAdmin(bot.member)) return { ...base, status: 'failed', reason: 'Grupo restringido; bot sin permisos.' }
        info = recipients(meta, bot)
        base.mentions = info.mentions.length
        base.unresolved = info.unresolved
        if (!info.mentions.length) return { ...base, status: 'failed', reason: 'No hay destinatarios verificables.' }
        if (info.mentions.length > CFG.maxMentions) return { ...base, status: 'failed', reason: 'Demasiados destinatarios para un solo aviso.' }
    } catch (e) {
        log('Preparación ' + chat, e)
        return { ...base, status: limited(e) ? 'skipped' : 'failed', reason: limited(e) ? 'Límite temporal de WhatsApp.' : 'No se pudo consultar el grupo.' }
    }
    if (!running() || Date.now() < memory.pauseUntil) return { ...base, status: 'skipped', reason: 'Envío interrumpido antes de comenzar.' }

    const key = historyKey(chat, fingerprint)
    // Si se corta la red durante sendMessage, no sabemos si WhatsApp lo recibió.
    // Reservar como incierto hasta contar con respuesta; nunca reenviar a ciegas.
    memory.history.set(key, { ...base, status: 'uncertain', ref })
    try {
        const result = await bounded(() => conn.sendMessage(chat, {
            text: notice(content, ref, issued, base.group, info.mentions, batch),
            mentions: info.mentions
        }), CFG.sendTimeout)
        if (!result?.key?.id) return { ...base, status: 'uncertain', reason: 'WhatsApp no devolvió identificador de mensaje.' }
        memory.history.set(key, { ...base, status: 'sent', ref })
        memory.strikes = 0
        return { ...base, status: 'sent' }
    } catch (e) {
        log('Envío ' + chat, e)
        if (limited(e) || [400, 401, 403, 404, 405, 406].includes(statusCode(e))) {
            memory.history.delete(key)
            return { ...base, status: limited(e) ? 'skipped' : 'failed', reason: limited(e) ? 'Límite temporal de WhatsApp.' : 'WhatsApp rechazó el envío.' }
        }
        return { ...base, status: 'uncertain', reason: 'No se pudo confirmar el envío; no se reenviará automáticamente.' }
    }
}
function summary(ref, results, issued, asunto) {
    const sent = results.filter(r => r.status === 'sent')
    const dup = results.filter(r => r.status === 'duplicate')
    const pending = results.filter(r => r.status === 'skipped')
    const uncertain = results.filter(r => r.status === 'uncertain')
    const failed = results.filter(r => r.status === 'failed')
    const total = sent.reduce((a, r) => a + r.mentions, 0)
    const icons = { sent: '✅', duplicate: '☑️', skipped: '⏳', uncertain: '❔', failed: '❌' }
    const statuses = { sent: 'Enviado', duplicate: 'Ya enviado', skipped: 'Omitido', uncertain: 'Sin confirmar', failed: 'Falló' }
    const lines = [
        '📡 *DISTRIBUCIÓN DEL COMUNICADO*',
        '',
        '*Referencia:* ' + ref,
        '*Asunto:* ' + asunto,
        '🟢 *Enviados:* ' + sent.length + '/' + results.length,
        '👥 *Menciones incluidas:* ' + total
    ]
    if (dup.length) lines.push('☑️ *Ya enviados:* ' + dup.length)
    if (failed.length) lines.push('❌ *Fallidos:* ' + failed.length)
    if (pending.length) lines.push('⏳ *Omitidos:* ' + pending.length)
    if (uncertain.length) lines.push('❔ *Sin confirmar:* ' + uncertain.length)
    lines.push('', '━━━━━━━━━━━━━━━━━━━━')
    for (const r of results) {
        lines.push(icons[r.status] + ' *' + r.group + '*')
        lines.push(statuses[r.status] + (r.status === 'sent' ? ' · ' + r.mentions + ' menciones' + (r.unresolved ? ' · ' + r.unresolved + ' sin identificar' : '') : ' · ' + r.reason))
    }
    lines.push('', '_' + issued + ' hs. · WhatsApp-Bot_')
    return lines.join('\n')
}

const handler = async (m, ctx = {}) => {
    const conn = ctx.conn
    const chat = m.chat || m.key?.remoteJid
    if (!conn || !chat || !running()) return
    // Comprobación adicional al flag del dispatcher: no alcanza con ser admin.
    if (!(ctx.isOwner || ctx.isROwner || m.key?.fromMe || m.fromMe)) return
    const input = clean(ctx.text)
    const automatic = !input || /^sorpresa$/i.test(input)
    if (Array.from(input).length > CFG.maxMessage) return reply(conn, chat, '⚠️ El comunicado admite hasta ' + CFG.maxMessage + ' caracteres.')
    if (memory.active) return reply(conn, chat, '⏳ Ya se está distribuyendo un comunicado.')
    if (Date.now() < memory.pauseUntil) return reply(conn, chat, '⏳ WhatsApp limitó temporalmente los envíos. Intentá en ' + Math.ceil((memory.pauseUntil - Date.now()) / 1000) + ' s.')
    const commandId = m.key?.id ? chat + ':' + m.key.id : ''
    if (commandId && memory.commands.has(commandId)) return
    if (commandId) memory.commands.set(commandId, true)
    if (!memory.refs) memory.refs = new LRUCache({ max: 500, ttl: CFG.repeatTTL })
    const surprise = automatic ? chooseSurprise() : null
    if (automatic && !surprise) return reply(conn, chat, '⏳ Los comunicados sorpresa se utilizaron recientemente. Esperá unos minutos para evitar repetirlos.')
    const content = surprise?.texto || input
    memory.active = true
    const fingerprint = hash(content)
    const previous = memory.refs.get(fingerprint)
    const batch = {
        ref: previous?.ref || reference(),
        issued: previous?.issued || date(),
        asunto: previous?.asunto || surprise?.asunto || 'Comunicado general',
        prioridad: previous?.prioridad || surprise?.prioridad || 'Alta'
    }
    memory.refs.set(fingerprint, batch)
    const { ref, issued } = batch
    try {
        await react(conn, m, '📡')
        const results = []
        for (const destination of destinations) {
            const result = await memory.queue.add(() => sendTo(conn, destination, content, fingerprint, ref, issued, batch))
            results.push(result)
        }
        const allSent = results.every(r => r.status === 'sent' || r.status === 'duplicate')
        if (Date.now() >= memory.pauseUntil) await react(conn, m, allSent ? '✅' : '⚠️')
        await reply(conn, chat, summary(ref, results, issued, batch.asunto))
    } catch (e) {
        log('Distribución', e)
        await reply(conn, chat, '⚠️ La distribución fue interrumpida. Revisá la consola antes de repetir el comunicado.')
    } finally {
        memory.active = false
    }
}

handler.help = ['alerta [mensaje]']
handler.tags = ['owner']
handler.command = ['alerta']
handler.owner = true
export default handler
