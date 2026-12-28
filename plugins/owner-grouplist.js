// 📂 plugins/owner-grouplist.js
// WHATSAPP-BOT — GROUPLIST V4.2 MINIMALIST
// .listgroup | .listgroup links
// Node.js 24 · ESM · Baileys · Solo root owners

import { Mutex } from 'async-mutex'
import { LRUCache } from 'lru-cache'
import pino from 'pino'

const CONFIG = Object.freeze({
    // Equivalencia configurada en la versión anterior. Se utiliza solo
    // si coincide con la identidad de la sesión actual.
    botNumero: '59898719147@s.whatsapp.net',
    botLid: '119069730668723@lid',
    intervalo: 1800,
    cacheGrupos: 5 * 60 * 1000,
    cacheLinks: 5 * 60 * 1000,
    pausa429: 15 * 60 * 1000,
    maxMensaje: 3500
})

const logger = pino({ name: 'GROUPLIST V4.2', level: 'info' })
const KEY = Symbol.for('whatsapp-bot.grouplist.v42')
const runtime = globalThis[KEY] || (globalThis[KEY] = {
    mutex: new Mutex(),
    sesiones: new WeakMap(),
    ultimo: 0,
    pausaDatos: 0,
    pausaLinks: 0,
    pausaEnvios: 0
})
const anterior = globalThis[Symbol.for('whatsapp-bot.grouplist.v4')]
if (anterior) {
    runtime.pausaDatos = Math.max(runtime.pausaDatos, Number(anterior.pausa) || 0)
    runtime.pausaLinks = Math.max(runtime.pausaLinks, Number(anterior.pausaLinks) || 0)
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const esGrupo = jid => typeof jid === 'string' && /^\d+(?:-\d+)?@g\.us$/.test(jid)
const normalize = (value, domain = 's.whatsapp.net') => {
    let jid = String(value ?? '').trim().toLowerCase()
        .replace(/:\d+(?=@)/g, '').replace(/@c\.us$/, '@s.whatsapp.net')
    if (/^\+?\d+$/.test(jid)) jid = jid.replace(/^\+/, '') + '@' + domain
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid) ? jid : ''
}
const ids = (...values) => [...new Set(values.flat(Infinity).map(v => normalize(v)).filter(Boolean))]
const idsOf = p => ids(p?.id, p?.jid, normalize(p?.lid, 'lid'), p?.phoneNumber, p?.pn)
const conflict = refs => refs.filter(j => j.endsWith('@lid')).length > 1 ||
    refs.filter(j => j.endsWith('@s.whatsapp.net')).length > 1
const esSuper = p => ['superadmin', 'creator'].includes(p?.admin) || p?.isSuperAdmin === true
const esAdmin = p => esSuper(p) || p?.admin === 'admin' || p?.admin === true || p?.isAdmin === true
const es429 = e => [e?.message, e?.status, e?.statusCode, e?.data?.status,
    e?.data?.statusCode, e?.output?.statusCode, typeof e?.data === 'number' ? e.data : '',
    typeof e?.data === 'string' ? e.data : '', e]
    .some(v => /rate[-_ ]?overlimit|rate limit|too many requests|\b429\b/i.test(String(v ?? '')))

function advertir(operacion, error) {
    // No registrar teléfonos, enlaces de invitación ni datos de grupos.
    logger.warn({ operacion, tipo: error?.name || 'Error', limite: es429(error) }, 'Consulta no completada')
}

const pausa = tipo => Date.now() < runtime.pausaDatos ||
    (tipo === 'links' && Date.now() < runtime.pausaLinks)
const bloquear = tipo => {
    const hasta = Date.now() + CONFIG.pausa429
    if (tipo === 'links') runtime.pausaLinks = Math.max(runtime.pausaLinks, hasta)
    else if (tipo === 'envio') runtime.pausaEnvios = Math.max(runtime.pausaEnvios, hasta)
    else runtime.pausaDatos = Math.max(runtime.pausaDatos, hasta)
}
async function consulta(tipo, fn) {
    if (pausa(tipo)) throw new Error('Consulta temporalmente limitada')
    await sleep(Math.max(0, CONFIG.intervalo - (Date.now() - runtime.ultimo)))
    if (pausa(tipo)) throw new Error('Consulta temporalmente limitada')
    try { return await fn() }
    catch (e) {
        if (es429(e)) bloquear(tipo)
        throw e
    } finally { runtime.ultimo = Date.now() }
}
function sesion(conn) {
    if (!runtime.sesiones.has(conn)) runtime.sesiones.set(conn, {
        grupos: new LRUCache({ max: 1000, ttl: CONFIG.cacheGrupos }),
        links: new LRUCache({ max: 1000, ttl: CONFIG.cacheLinks }),
        inventario: null
    })
    return runtime.sesiones.get(conn)
}

async function identidadBot(conn) {
    let refs = ids(idsOf(conn.user), idsOf(conn.authState?.creds?.me))
    if (!refs.length || conflict(refs)) return []
    const configurados = ids(CONFIG.botNumero, CONFIG.botLid)
    if (refs.some(j => configurados.includes(j)) && !conflict(ids(refs, configurados))) {
        refs = ids(refs, configurados)
    }
    // El único mapeo consultado es el de la cuenta del propio bot.
    if (refs.length === 1) {
        const jid = refs[0], lid = jid.endsWith('@lid')
        const map = conn.signalRepository?.lidMapping
        const method = lid ? 'getPNForLID' : 'getLIDForPN'
        if (!pausa('datos') && typeof map?.[method] === 'function') {
            let timer
            try {
                const alt = await Promise.race([
                    Promise.resolve().then(() => map[method](jid)),
                    new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500) })
                ])
                const dominio = lid ? 's.whatsapp.net' : 'lid'
                const valid = normalize(alt, dominio)
                if (valid.endsWith('@' + dominio)) refs = ids(refs, valid)
            } catch (e) {
                if (es429(e)) bloquear('datos')
                advertir('identidad de sesión', e)
            }
            finally { clearTimeout(timer) }
        }
    }
    return conflict(refs) ? [] : refs
}

function entradas(raw) {
    if (raw instanceof Map) return [...raw]
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) return Object.entries(raw)
    return []
}
function nombre(value) {
    const text = String(value || 'Sin nombre').replace(/[\x00-\x1f\x7f]/g, ' ')
        .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069*_~`]/g, '')
        .trim()
    return [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(text)]
        .slice(0, 85).map(x => x.segment).join('') || 'Sin nombre'
}
function metadataValida(meta, jid) {
    return !!meta && typeof meta === 'object' && !Array.isArray(meta) &&
        (!meta.id || meta.id === jid)
}
function completa(meta) {
    return Array.isArray(meta?.participants) && meta.participants.length > 0
}
function candidatoCache(cache, jid, chat) {
    const guardado = cache.grupos.get(jid)
    if (guardado) return { meta: guardado, fuente: 'Caché', fresco: false, chat: chat || {} }
    const meta = chat?.metadata || chat
    return { meta: metadataValida(meta, jid) ? meta : {}, fuente: 'Caché', fresco: false, chat: chat || {} }
}
async function grupos(conn, cache) {
    // Una consulta global evita pedir los metadatos uno por uno.
    if (!pausa('datos') && typeof conn.groupFetchAllParticipating === 'function') {
        try {
            const raw = await consulta('datos', () => conn.groupFetchAllParticipating())
            if (!(raw instanceof Map) && (!raw || typeof raw !== 'object' || Array.isArray(raw))) {
                throw new Error('Inventario inválido')
            }
            const data = entradas(raw)
            if (!data.every(([jid, meta]) => esGrupo(jid) && metadataValida(meta, jid))) {
                throw new Error('Inventario incompleto')
            }
            const registros = new Map(data.map(([jid, meta]) => {
                cache.grupos.set(jid, meta)
                return [jid, { meta, fresco: true, fuente: 'Actualizado', chat: {} }]
            }))
            cache.inventario = { ids: [...registros.keys()], fecha: Date.now() }
            // Invalidar enlaces de grupos que ya no aparecen en inventario actual.
            for (const jid of cache.links.keys()) if (!registros.has(jid)) cache.links.delete(jid)
            return { registros, inventarioActual: true }
        } catch (e) { advertir('inventario global', e) }
    }
    // Si no hay inventario global, diferenciar claramente la información local.
    const chats = new Map(entradas(conn.chats).filter(([jid, chat]) =>
        esGrupo(jid) && chat && chat.isChats !== false))
    const previo = cache.inventario
    const reciente = previo && Date.now() - previo.fecha < CONFIG.cacheGrupos
    const keys = reciente ? previo.ids : [...chats.keys()]
    return {
        registros: new Map(keys.map(jid => [jid, candidatoCache(cache, jid, chats.get(jid))])),
        inventarioActual: false
    }
}
async function actualizarFaltantes(conn, cache, registros) {
    for (const [jid, row] of registros) {
        if (pausa('datos')) break
        if (row.fresco && completa(row.meta)) continue
        if (typeof conn.groupMetadata !== 'function') break
        try {
            const meta = await consulta('datos', () => conn.groupMetadata(jid))
            if (!metadataValida(meta, jid)) throw new Error('Metadatos inválidos')
            cache.grupos.set(jid, meta)
            registros.set(jid, { ...row, meta, fresco: true, fuente: 'Actualizado' })
        } catch (e) {
            advertir('metadatos', e)
            // Conservar caché, nunca convertir un error en ausencia confirmada.
        }
    }
}

function detalles(jid, row, refs) {
    const meta = row.meta
    const participantes = Array.isArray(meta?.participants) ? meta.participants : null
    const matches = refs.length && participantes ? participantes.filter(p => {
        const aliases = idsOf(p)
        return aliases.some(id => refs.includes(id)) && !conflict(ids(refs, aliases))
    }) : []
    // Si hay algún participante contradictorio que también coincide, no elegir
    // arbitrariamente otra fila como identidad correcta.
    const ambiguo = participantes?.filter(p => idsOf(p).some(id => refs.includes(id))).length !== matches.length
    const bot = matches.length === 1 && !ambiguo ? matches[0] : null
    const rango = bot ? (esSuper(bot) ? 'Superadministrador' : esAdmin(bot) ? 'Administrador' : 'Participante') : 'Sin verificar'
    const admin = bot ? esAdmin(bot) : null
    const estado = row.fresco ? admin : null
    const cuenta = participantes?.length || (Number.isSafeInteger(meta?.size) && meta.size >= 0 ? meta.size : null)
    return {
        jid, nombre: nombre(meta?.subject || row.chat?.subject || row.chat?.name),
        cantidad: cuenta, admins: participantes?.length ? participantes.filter(esAdmin).length : null,
        admin, estado, fresco: row.fresco, rango, enlace: null
    }
}

async function obtenerLink(conn, cache, g) {
    // No confiar en privilegios antiguos ni buscar enlaces para grupos dudosos.
    if (g.estado !== true) {
        cache.links.delete(g.jid)
        return g.estado === false ? '🔒 Sin permiso de administrador' : '❔ Permiso sin verificar'
    }
    if (pausa('links')) return '⏸️ Consulta limitada'
    const previo = cache.links.get(g.jid)
    if (previo) return previo + ' (caché reciente)'
    if (typeof conn.groupInviteCode !== 'function') return 'Enlace no disponible'
    try {
        const code = await consulta('links', () => conn.groupInviteCode(g.jid))
        if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(code)) return 'Enlace no disponible'
        const link = 'https://chat.whatsapp.com/' + code
        cache.links.set(g.jid, link)
        return link
    } catch (e) {
        advertir('invitación', e)
        return es429(e) ? '⏸️ Consulta limitada' : 'Enlace no disponible'
    }
}

function informe(registros, actual, links) {
    const total = registros.length
    const admins = registros.filter(g => g.estado === true).length
    const miembros = registros.filter(g => g.estado === false).length
    const pendientes = total - admins - miembros
    const participaciones = registros.reduce((n,g) => n + (g.cantidad ?? 0), 0)
    const sinCantidad = registros.filter(g => g.cantidad === null).length
    const cache = registros.filter(g => !g.fresco).length
    const linksOk = registros.filter(g => /^https:\/\/chat\.whatsapp\.com\//.test(g.enlace || '')).length
    const fecha = new Intl.DateTimeFormat('es-UY', {
        timeZone: 'America/Montevideo', dateStyle: 'short', timeStyle: 'short'
    }).format(new Date())
    const header = [
        '📋 *Lista de grupos*',
        '',
        '🌐 Grupos: *' + total + '*',
        '🟢 Administrador: ' + admins,
        '⚪ Participante: ' + miembros,
        ...(pendientes ? ['🟡 Sin verificar: ' + pendientes] : []),
        '👥 Participaciones: ' + participaciones,
        ...(sinCantidad ? ['❔ Grupos sin cantidad: ' + sinCantidad] : []),
        ...(cache ? ['📂 Grupos con datos previos: ' + cache] : []),
        ...(!actual ? ['ℹ️ Inventario local; puede estar incompleto.'] : []),
        ...(links ? ['🔗 Enlaces disponibles: ' + linksOk + '/' + total] : []),
        ...(pausa('datos') || (links && pausa('links')) ? ['⏸️ Consultas limitadas temporalmente.'] : []),
        '📅 ' + fecha
    ].join('\n')
    const bloques = registros.map((g,i) => [
        (g.estado === true ? '🟢' : g.estado === false ? '⚪' : '🟡') + ' *' + (i+1) + '. ' + g.nombre + '*',
        '🆔 ' + g.jid,
        '👥 ' + (g.cantidad ?? '—') + ' miembros · 🛡️ ' + (g.admins ?? '—') + ' admins',
        '🤖 ' + (g.fresco ? g.rango : 'Sin verificar' + (g.admin !== null ? ' (antes: ' + g.rango + ')' : '')) +
            (!g.fresco ? ' · Caché' : ''),
        ...(links ? ['🔗 ' + g.enlace] : [])
    ].join('\n'))
    return header + (bloques.length ? '\n\n' + bloques.join('\n\n') : '\n\n📭 No hay grupos disponibles.') +
        (links ? '' : '\n\n💡 *.listgroup links* — Invitaciones.')
}

function destinatarioPrivado(m) {
    // La ruta procede del remitente del mensaje, nunca de una mención,
    // argumento, número deducido de un LID ni usuario citado.
    const ruta = v => typeof v === 'string' && /@(lid|s\.whatsapp\.net|c\.us)$/i.test(v.trim()) ? normalize(v) : ''
    if (!esGrupo(m.chat)) return ruta(m.chat)
    return ruta(m.key?.participant) || ruta(m.sender)
}
async function enviar(conn, chat, contenido, documento = false) {
    if (Date.now() < runtime.pausaEnvios) return false
    try {
        const result = await conn.sendMessage(chat, documento ? {
            document: Buffer.from(contenido, 'utf8'),
            mimetype: 'text/plain',
            fileName: 'lista-de-grupos.txt',
            caption: '📋 *Lista de grupos*\nInforme completo.'
        } : { text: contenido })
        return Boolean(result?.key?.id)
    } catch (e) {
        if (es429(e)) bloquear('envio')
        advertir('envío de informe', e)
        return false
    }
}

const handler = async (m, { conn, text = '', isROwner } = {}) => {
    if (!conn?.sendMessage || !m?.chat || isROwner !== true) return
    if (Date.now() < runtime.pausaEnvios) return
    if (!esGrupo(m.chat) && !normalize(m.chat)) return
    const input = String(text || '').trim().toLowerCase()
    if (input && input !== 'links') return enviar(conn, m.chat, '💡 *.listgroup* · *.listgroup links*')
    const links = input === 'links'
    const destino = links ? destinatarioPrivado(m) : m.chat
    if (!destino) return enviar(conn, m.chat, '⚠️ No pude verificar dónde enviarte las invitaciones.')
    // El mutex se conserva entre recargas; no acumular consultas en espera.
    if (runtime.mutex.isLocked() || anterior?.activo) return
    await runtime.mutex.runExclusive(async () => {
        try {
            const cache = sesion(conn)
            const refs = await identidadBot(conn)
            const { registros, inventarioActual } = await grupos(conn, cache)
            await actualizarFaltantes(conn, cache, registros)
            const lista = [...registros].map(([jid,row]) => detalles(jid,row,refs))
            const orden = g => g.estado === true ? 0 : g.estado === false ? 1 : 2
            lista.sort((a,b) => orden(a)-orden(b) || (b.cantidad ?? -1)-(a.cantidad ?? -1) ||
                a.nombre.localeCompare(b.nombre, 'es') || a.jid.localeCompare(b.jid))
            if (links) for (const g of lista) g.enlace = await obtenerLink(conn,cache,g)
            const mensaje = informe(lista,inventarioActual,links)
            // Un informe largo equivale a un único documento: sin spam de páginas.
            const ok = await enviar(conn,destino,mensaje,mensaje.length > CONFIG.maxMensaje)
            if (links && esGrupo(m.chat)) {
                await enviar(conn,m.chat,ok
                    ? '✅ Te envié las invitaciones por privado.'
                    : '⚠️ No pude enviar el informe por privado. No se publicaron enlaces en el grupo.')
            }
        } catch (e) {
            advertir('comando',e)
            if (!es429(e)) await enviar(conn,m.chat,'⚠️ No pude completar la lista de grupos.')
        }
    })
}

handler.help = ['listgroup', 'listgroup links']
handler.tags = ['owner']
handler.command = /^(listgroup|gruposlista|grouplist|listagrupos|groups)$/i
handler.rowner = true
export default handler
