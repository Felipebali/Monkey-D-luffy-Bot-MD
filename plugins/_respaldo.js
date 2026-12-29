// 📂 plugins/_respaldo.js
// 🔗 RESPALDO V1.1 — Comando único, avisos para nuevos ingresos
// Node.js 24 · Baileys ESM
// .respaldo — publica el enlace y registra el grupo para avisos de ingreso.
// Sin mensajes privados, sin aprobaciones ni uniones automáticas.

import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'

const ENLACE = 'https://chat.whatsapp.com/CQPGIUDVrXz2LcZM2SmDoh'
const CODIGO = new URL(ENLACE).pathname.slice(1)
const CONFIG = {
  esperaIngreso: 4000,
  pausa429: 15 * 60_000,
  cooldownAviso: 12 * 60 * 60_000,
  cooldownComando: 60_000,
  timeoutConsulta: 12_000,
  maxPendientes: 30,
  maxParticipantes: 512
}

const KEY = Symbol.for('whatsapp-bot.respaldo.v1')
const previo = globalThis[KEY]
previo?.stop?.()
const rt = {
  queue: new PQueue({ concurrency: 1, intervalCap: 1, interval: 2500 }),
  avisados: previo?.avisados || new LRUCache({ max: 20000, ttl: CONFIG.cooldownAviso }),
  comandos: previo?.comandos || new LRUCache({ max: 500, ttl: CONFIG.cooldownComando }),
  tareas: new Map(), listener: null, conn: null, timer: null,
  respaldo: null, expiracion: 0, ultimaConsulta: 0, pausaHasta: previo?.pausaHasta || 0,
  detenido: false, visto: false, ultimoError: 0
}
globalThis[KEY] = rt
const activo = () => globalThis[KEY] === rt && !rt.detenido
const grupo = jid => /^\d+(?:-\d+)?@g\.us$/.test(String(jid || ''))
const ahora = () => Date.now()
const conexion = conn => Boolean(conn?.user && conn?.ev &&
  conn.ws?.isOpen !== false &&
  (typeof conn.ws?.readyState !== 'number' || conn.ws.readyState === 1))
const habilitado = chat => global.db?.data?.chats?.[chat]?.respaldo === true
const pausa = () => ahora() < rt.pausaHasta
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const principal = conn => !global.conn?.ev || global.conn.ev === conn?.ev

function rate(e) {
  return [e?.message, e?.status, e?.statusCode, e?.output?.statusCode]
    .some(v => /(^429$|rate[-_ ]?overlimit|rate limit|too many requests)/i.test(String(v || '')))
}
function reportar(e) {
  if (rate(e)) rt.pausaHasta = Math.max(rt.pausaHasta, ahora() + CONFIG.pausa429)
  if (ahora() - rt.ultimoError < 30000) return
  rt.ultimoError = ahora()
  console.warn('[RESPALDO]', String(e?.message || e).replace(/https?:\/\/\S+/g, '[URL]').slice(0, 180))
}
async function lectura(fn, ms = CONFIG.timeoutConsulta) {
  if (pausa()) throw Error('Consultas pausadas por límite de WhatsApp.')
  let timer
  try {
    return await Promise.race([
      Promise.resolve().then(fn),
      new Promise((_, reject) => { timer = setTimeout(() => reject(Error('Consulta sin respuesta.')), ms) })
    ])
  } catch (e) {
    if (rate(e)) rt.pausaHasta = Math.max(rt.pausaHasta, ahora() + CONFIG.pausa429)
    throw e
  } finally { clearTimeout(timer) }
}

async function consulta(fn) {
  const espera = Math.max(0, rt.ultimaConsulta + 700 - ahora())
  if (espera) await sleep(espera)
  if (!activo()) throw Error('Plugin reemplazado.')
  try { return await lectura(fn) }
  finally { rt.ultimaConsulta = ahora() }
}

// PN y LID no se comparan por sus dígitos. Sólo se incorporan aliases que
// pertenecen a la misma fila de metadata, solicitud o mapeo local de Baileys.
function jid(value, dominio = '') {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  let s = String(value).trim().toLowerCase()
    .replace(/@c\.us$/, '@s.whatsapp.net').replace(/:\d+(?=@)/g, '')
  if (dominio && /^\+?\d+$/.test(s)) s = s.replace(/^\+/, '') + '@' + dominio
  return /^\d+@(lid|s\.whatsapp\.net)$/.test(s) ? s : ''
}
const unicos = values => [...new Set(values.flat(Infinity).filter(Boolean))]
const dominio = id => id.split('@')[1]
const compatibles = (a, b) => a.some(id => b.includes(id))
const comparables = (a, b) => a.some(x => b.some(y => dominio(x) === dominio(y)))
function validar(values) {
  const ids = unicos(values)
  if (ids.filter(x => x.endsWith('@lid')).length > 1 ||
      ids.filter(x => x.endsWith('@s.whatsapp.net')).length > 1) throw Error('Identidad PN/LID contradictoria.')
  return ids
}
function refs(raw) {
  let p = raw
  if (typeof p === 'string' && p.trim().startsWith('{')) {
    try { p = JSON.parse(p) } catch { return [] }
  }
  if (typeof p === 'string') return [jid(p)].filter(Boolean)
  if (!p || typeof p !== 'object' || Array.isArray(p)) return []
  return validar([
    jid(p.id), jid(p.jid), jid(p.participant), jid(p.requester),
    jid(p.lid, 'lid'), jid(p.participantLid, 'lid'), jid(p.requester_lid, 'lid'),
    jid(p.phoneNumber, 's.whatsapp.net'), jid(p.phone_number, 's.whatsapp.net'),
    jid(p.pn, 's.whatsapp.net'), jid(p.participantPn, 's.whatsapp.net'),
    jid(p.requester_pn, 's.whatsapp.net'), jid(p.participantAlt),
    jid(p.jidAlt)
  ])
}
function indice(conn, filas) {
  const links = new Map()
  const cache = new Map()
  const guardar = ids => {
    ids = validar(ids)
    if (ids.length !== 2) return
    for (const id of ids) {
      const alt = ids.find(x => x !== id)
      if (links.has(id) && links.get(id) !== alt) throw Error('Correspondencias de identidad contradictorias.')
    }
    links.set(ids[0], ids[1]); links.set(ids[1], ids[0])
  }
  for (const line of filas) guardar(line)
  const expandir = ids => validar([...ids, ...ids.map(x => links.get(x))])
  async function resolver(ids) {
    ids = expandir(ids)
    if (ids.length !== 1) return ids
    const original = ids[0]
    if (!cache.has(original)) {
      const map = conn.signalRepository?.lidMapping
      const esLid = original.endsWith('@lid')
      const metodo = esLid ? 'getPNForLID' : 'getLIDForPN'
      cache.set(original, (async () => {
        if (typeof map?.[metodo] !== 'function') return ''
        try {
          const alt = jid(await lectura(() => map[metodo](original), 1500), esLid ? 's.whatsapp.net' : 'lid')
          return alt && dominio(alt) !== dominio(original) ? alt : ''
        } catch (e) { if (rate(e)) throw e; return '' }
      })())
    }
    const alt = await cache.get(original)
    if (alt) guardar([original, alt])
    return expandir(ids)
  }
  return { expandir, resolver }
}
const admin = p => ['admin', 'superadmin', 'creator', true].includes(p?.admin) || p?.isAdmin === true || p?.isSuperAdmin === true
function participante(filas, ids, index) {
  const match = filas.filter(row => compatibles(index.expandir(row.ids), ids))
  if (match.length > 1) throw Error('Participante ambiguo.')
  return match[0] || null
}
function filasDe(list) {
  if (!Array.isArray(list)) throw Error('No pude verificar la lista de participantes o solicitudes.')
  return list.map(raw => {
    const ids = refs(raw)
    if (!ids.length) throw Error('Hay una identidad que no se pudo verificar.')
    return { raw, ids }
  })
}
function idPrincipal(raw) {
  if (typeof raw === 'string') return jid(raw)
  return jid(raw?.id) || jid(raw?.jid) || jid(raw?.participant) || refs(raw)[0] || ''
}

// Confirmar el grupo destino y verificar que el bot tenga permiso para
// consultar sus solicitudes. No se acepta ni se rechaza ninguna.
async function destino(conn) {
  if (!activo() || !conexion(conn)) throw Error('El bot todavía no está conectado.')
  if (typeof conn.groupGetInviteInfo !== 'function' ||
      typeof conn.groupMetadata !== 'function' ||
      typeof conn.groupRequestParticipantsList !== 'function') {
    throw Error('Esta versión de Baileys no permite verificar las solicitudes.')
  }
  if (!rt.respaldo || ahora() >= rt.expiracion) {
    const invitacion = await consulta(() => conn.groupGetInviteInfo(CODIGO))
    if (!grupo(invitacion?.id)) throw Error('El enlace del respaldo no devolvió un grupo válido.')
    rt.respaldo = invitacion.id
    rt.expiracion = ahora() + 10 * 60_000
  }
  const meta = await consulta(() => conn.groupMetadata(rt.respaldo))
  const miembros = filasDe(meta?.participants)
  const bot = validar([...refs(conn.user), ...refs(conn.authState?.creds?.me)])
  if (!bot.length) throw Error('No pude identificar al bot.')
  const index = indice(conn, [...miembros.map(x => x.ids), bot])
  const yo = participante(miembros, await index.resolver(bot), index)
  if (!yo || !admin(yo.raw)) throw Error('El bot debe ser administrador del grupo de respaldo.')
  const solicitudes = filasDe(await consulta(() => conn.groupRequestParticipantsList(rt.respaldo)))
  return { id: rt.respaldo, miembros, solicitudes, bot: await index.resolver(bot) }
}

function textoAviso(nuevo = false) {
  return [
    nuevo ? '🔗 *Grupo de respaldo*' : '🔗 *Nuestro grupo de respaldo*',
    '',
    nuevo ? '¡Qué bueno que estés acá! 🤍' : 'Para que no perdamos el contacto, tenemos un grupo de respaldo.',
    nuevo ? 'Si todavía no te uniste, te dejamos el enlace para seguir en contacto por si pasa algo con este grupo.' : 'Si todavía no estás, podés mandar tu solicitud desde este enlace.',
    '',
    ENLACE
  ].join('\n')
}
async function enviar(conn, chat, text, mentions = []) {
  // Mención oculta: únicamente en el contexto del mensaje. No se escribe
  // ningún @usuario, número, nombre ni carácter invisible en el texto.
  // No reintentar un envío ambiguo.
  if (!activo() || !principal(conn) || pausa() || !conexion(conn)) return false
  await conn.sendMessage(chat, { text, mentions })
  return true
}

function clavesAviso(chat, ids) { return ids.map(id => chat + '|' + id) }
async function verificarIngresos(conn, chat, entradas) {
  if (!activo() || !principal(conn) || pausa() || !conexion(conn) || !habilitado(chat)) return
  let respaldo
  try {
    respaldo = await destino(conn)
    if (chat === respaldo.id || !activo() || !habilitado(chat)) return
    const meta = await consulta(() => conn.groupMetadata(chat))
    const miembros = filasDe(meta?.participants)
    const excluidos = [...respaldo.miembros, ...respaldo.solicitudes]
    const index = indice(conn, [
      ...miembros.map(x => x.ids), ...excluidos.map(x => x.ids),
      ...entradas, respaldo.bot
    ])
    const pendientes = []
    for (const inicial of entradas) {
      if (!activo() || pausa()) return
      const evento = await index.resolver(inicial)
      const p = participante(miembros, evento, index)
      if (!p) continue // salida o metadata incompleta: no mencionar.
      let ids = await index.resolver(validar([...evento, ...p.ids]))
      if (compatibles(ids, respaldo.bot) || !comparables(ids, respaldo.bot)) continue
      if (clavesAviso(chat, ids).some(key => rt.avisados.has(key))) continue
      if (pendientes.some(x => compatibles(x.ids, ids))) continue
      // Si no hay un dominio común, intentar resolver únicamente algunas
      // filas incompatibles. Si sigue habiendo incertidumbre, no etiquetar.
      const sinComparar = excluidos.filter(row => !comparables(ids, index.expandir(row.ids)))
      for (const row of sinComparar.slice(0, 20)) await index.resolver(row.ids)
      ids = index.expandir(ids)
      let excluir = false
      for (const row of excluidos) {
        const otros = index.expandir(row.ids)
        if (compatibles(ids, otros) || !comparables(ids, otros)) { excluir = true; break }
      }
      if (excluir) continue
      const mention = idPrincipal(p.raw)
      if (!mention || !ids.includes(mention)) continue
      pendientes.push({ ids, mention })
    }
    if (!pendientes.length || !activo() || !habilitado(chat) || pausa()) return
    // Reconsultar solicitudes justo antes de mandar, evitando notificar a
    // alguien que solicitó el ingreso mientras se verificaba el lote.
    const recientes = filasDe(await consulta(() => conn.groupRequestParticipantsList(respaldo.id)))
    const miembrosActuales = filasDe((await consulta(() => conn.groupMetadata(respaldo.id)))?.participants)
    const finalIndex = indice(conn, [
      ...pendientes.map(x => x.ids), ...recientes.map(x => x.ids),
      ...miembrosActuales.map(x => x.ids), ...excluidos.map(x => index.expandir(x.ids))
    ])
    const ultimaLista = [...recientes, ...miembrosActuales]
    const eligibles = []
    for (const p of pendientes) {
      const ids = await finalIndex.resolver(p.ids)
      if (ultimaLista.some(row => {
        const otros = finalIndex.expandir(row.ids)
        return compatibles(ids, otros) || !comparables(ids, otros)
      })) continue
      if (!clavesAviso(chat, ids).some(key => rt.avisados.has(key))) eligibles.push({ ...p, ids })
    }
    if (!eligibles.length || !activo() || !habilitado(chat) || pausa()) return
    // Un solo aviso agrupado, aunque se incorporen varias personas a la vez.
    const ids = unicos(eligibles.map(p => p.mention))
    if (!ids.length) return
    // Registrar el intento para evitar duplicar una notificación ambigua.
    for (const p of eligibles) for (const key of clavesAviso(chat, p.ids)) rt.avisados.set(key, true)
    await enviar(conn, chat, textoAviso(true), ids)
  } catch (e) { reportar(e) }
}

function programar(conn, chat, lista) {
  if (!activo() || !principal(conn) || !grupo(chat) || !habilitado(chat) || chat === rt.respaldo ||
      !Array.isArray(lista) || pausa()) return
  let task = rt.tareas.get(chat)
  if (!task && (rt.tareas.size >= CONFIG.maxPendientes || rt.queue.size >= CONFIG.maxPendientes)) return
  if (!task) {
    task = { conn, entradas: [], timer: null }
    rt.tareas.set(chat, task)
    task.timer = setTimeout(() => {
      if (rt.tareas.get(chat) !== task) return
      rt.tareas.delete(chat)
      if (!task.entradas.length || !activo() || !habilitado(chat)) return
      void rt.queue.add(() => verificarIngresos(task.conn, chat, task.entradas)).catch(reportar)
    }, CONFIG.esperaIngreso)
    task.timer.unref?.()
  }
  for (const item of lista) {
    try {
      const ids = refs(item)
      if (!ids.length) continue
      const pos = task.entradas.findIndex(x => compatibles(x, ids))
      if (pos >= 0) task.entradas[pos] = validar([...task.entradas[pos], ...ids])
      else if (task.entradas.length < CONFIG.maxParticipantes) task.entradas.push(ids)
    } catch (e) { reportar(e) }
  }
}
function cancelar(chat) {
  const task = rt.tareas.get(chat)
  if (task) clearTimeout(task.timer)
  rt.tareas.delete(chat)
}
function vincular(conn) {
  if (!activo() || !principal(conn) || !conn?.ev?.on || rt.conn?.ev === conn.ev) return
  desvincular()
  rt.conn = conn
  const listener = data => {
    if (activo() && rt.conn?.ev === conn.ev && data?.action === 'add') programar(conn, data.id, data.participants)
  }
  conn.ev.on('group-participants.update', listener)
  rt.listener = { ev: conn.ev, fn: listener }
}
function desvincular() {
  if (rt.listener) {
    const { ev, fn } = rt.listener
    const remove = ev.off || ev.removeListener
    if (typeof remove === 'function') remove.call(ev, 'group-participants.update', fn)
  }
  rt.listener = null
  rt.conn = null
  for (const chat of rt.tareas.keys()) cancelar(chat)
}
rt.stop = () => {
  rt.detenido = true
  clearInterval(rt.timer)
  desvincular()
  // Los trabajos ya en cola comprueban la instancia antes de enviar.
}

const handler = async (m, { conn, isROwner, isOwner, isAdmin, text = '' } = {}) => {
  if (!m.isGroup || !grupo(m.chat) || !conn) return
  if (!isROwner && !isOwner && !isAdmin && !m.key?.fromMe) {
    return m.reply('🔒 Solo la administración del grupo puede usar este comando.')
  }
  if (!global.db?.data?.chats) return m.reply('⚠️ La configuración todavía no está disponible.')
  vincular(conn)
  const chat = global.db.data.chats[m.chat] || (global.db.data.chats[m.chat] = {})
  if (String(text || '').trim()) return m.reply('Usá *.respaldo*.')
  if (rt.comandos.has(m.chat)) return m.reply('⏳ El enlace ya se publicó hace poco.')
  if (rt.queue.size >= CONFIG.maxPendientes || pausa()) return m.reply('⏳ Las consultas están ocupadas. Probá más tarde.')
  rt.comandos.set(m.chat, true)
  try {
    await rt.queue.add(async () => {
      if (!activo()) return
      const backup = await destino(conn)
      if (m.chat === backup.id) throw Error('Este ya es el grupo de respaldo.')
      if (!activo()) return
      const enviado = await enviar(conn, m.chat, textoAviso(), [])
      if (!enviado) throw Error('No pude enviar el aviso.')
      chat.respaldo = true
      console.log('[RESPALDO] Avisos para nuevos ingresos activados.')
    })
  } catch (e) {
    rt.comandos.delete(m.chat)
    reportar(e)
    return m.reply('⚠️ No pude activar o publicar el respaldo. El bot debe estar dentro del grupo de respaldo como administrador y poder consultar sus solicitudes.')
  }
}
handler.before = async function (m, { conn, chatUpdate } = {}) {
  const socket = conn || this
  vincular(socket)
  // Respaldo en forks que entregan únicamente los stubs de ingreso.
  // Ignorar historial viejo, mensajes normales y solicitudes no aceptadas.
  if (!m?.isGroup || ![27, 31, 71].includes(Number(m.messageStubType)) ||
      chatUpdate?.type === 'append') return false
  const t = Number(m.messageTimestamp)
  if (Number.isFinite(t) && t > 0) {
    const ms = t < 1e12 ? t * 1000 : t
    if (ahora() - ms > 5 * 60_000) return false
  }
  programar(socket, m.chat, m.messageStubParameters || [])
  return false
}
handler.help = ['respaldo']
handler.tags = ['group']
handler.command = /^respaldo$/i
handler.group = true
if (global.conn?.ev) vincular(global.conn)
rt.timer = setInterval(() => {
  if (!activo()) return rt.stop()
  if (global.plugins && typeof global.plugins === 'object') {
    const presente = Object.values(global.plugins).includes(handler)
    if (presente) rt.visto = true
    else if (rt.visto) return rt.stop()
  }
  if (global.conn?.ev) vincular(global.conn)
}, 2000)
rt.timer.unref?.()

export default handler
