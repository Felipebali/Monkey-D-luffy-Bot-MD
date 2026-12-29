// 📂 plugins/_respaldo.js
// 🔗 RESPALDO V1.4 — Interruptor único y avisos automáticos
// Node.js 24 · Baileys ESM
// .respaldo — activa o desactiva ambos avisos en el grupo actual.
// Un ingreso activa un aviso agrupado tras 4 segundos. Independientemente,
// cada 30 minutos se vuelve a consultar a todo el grupo habilitado.
// Sin mensajes privados, sin aprobaciones ni uniones automáticas.

import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'

const ENLACE = 'https://chat.whatsapp.com/CQPGIUDVrXz2LcZM2SmDoh'
const CODIGO = new URL(ENLACE).pathname.slice(1)
const CONFIG = {
  esperaIngreso: 4000,
  intervaloAviso: 30 * 60_000,
  separacionMinima: 30_000,
  pausa429: 15 * 60_000,
  cooldownComando: 60_000,
  timeoutConsulta: 12_000,
  maxPendientes: 30,
  maxParticipantes: 512
}

const KEY = Symbol.for('whatsapp-bot.respaldo.v1')
const previo = globalThis[KEY]
// Conservar los lotes pendientes durante las recargas del plugin.
const pendientesPrevios = new Map()
for (const [chat, task] of previo?.tareas || []) {
  if (Array.isArray(task.entradas) && task.entradas.length) {
    pendientesPrevios.set(chat, {
      entradas: task.entradas.map(ids => [...ids]),
      vence: Math.min(Number.isFinite(task.vence) ? task.vence : Infinity, Date.now() + CONFIG.esperaIngreso)
    })
  }
}
previo?.stop?.()
const rt = {
  queue: new PQueue({ concurrency: 1, intervalCap: 1, interval: 2500 }),
  ultimoEnvio: previo?.ultimoEnvio || new LRUCache({ max: 1000, ttl: CONFIG.separacionMinima }),
  eventos: previo?.eventos || new LRUCache({ max: 10000, ttl: 60_000 }),
  comandos: previo?.comandos || new LRUCache({ max: 500, ttl: CONFIG.cooldownComando }),
  tareas: pendientesPrevios, enCurso: new Set(), generaciones: new Map(), listener: null, conn: null, timer: null,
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

async function verificarAviso(conn, chat, entradas, periodico, generacion) {
  // Una desactivación invalida los trabajos pendientes, incluso si luego se reactiva.
  const vigente = () => activo() && habilitado(chat) && rt.generaciones.get(chat) === generacion
  if (!vigente() || !principal(conn) || pausa() || !conexion(conn)) return
  try {
    const respaldo = await destino(conn)
    if (chat === respaldo.id || !vigente()) return
    const meta = await consulta(() => conn.groupMetadata(chat))
    if (!vigente()) return
    const miembros = filasDe(meta?.participants)
    const excluidos = [...respaldo.miembros, ...respaldo.solicitudes]
    const index = indice(conn, [
      ...miembros.map(x => x.ids), ...excluidos.map(x => x.ids),
      ...entradas, respaldo.bot
    ])

    // El disparador debe corresponder a un ingreso real de alguien que
    // todavía está en el grupo. No activar por solicitudes no aceptadas.
    // El recordatorio periódico no depende de que hayan entrado personas.
    if (!periodico) {
      let ingresoConfirmado = false
      for (const entrada of entradas) {
        const ids = await index.resolver(entrada)
        const p = participante(miembros, ids, index)
        if (p && !compatibles(index.expandir(p.ids), respaldo.bot)) {
          ingresoConfirmado = true
          break
        }
      }
      if (!ingresoConfirmado) return
    }
    if (!vigente() || pausa()) return

    // Resolver un número acotado de equivalencias locales cuando falte
    // un dominio común. Si queda incertidumbre, omitir esa mención.
    let presupuesto = 30
    async function expandirSeguro(ids, contra) {
      let propios = index.expandir(ids)
      if (contra.some(row => !comparables(propios, index.expandir(row.ids))) &&
          propios.length === 1 && presupuesto > 0) {
        presupuesto--
        propios = await index.resolver(propios)
      }
      for (const row of contra) {
        if (presupuesto <= 0) break
        const otros = index.expandir(row.ids)
        if (!comparables(propios, otros) && otros.length === 1) {
          presupuesto--
          await index.resolver(otros)
        }
      }
      return index.expandir(propios)
    }

    const candidatos = []
    const vistos = new Set()
    const contra = [...excluidos, { ids: respaldo.bot }]
    for (const p of miembros) {
      if (!vigente() || pausa()) return
      const ids = await expandirSeguro(p.ids, contra)
      if (contra.some(row => {
        const otros = index.expandir(row.ids)
        return compatibles(ids, otros) || !comparables(ids, otros)
      })) continue
      if (ids.some(id => vistos.has(id))) continue
      const mention = idPrincipal(p.raw)
      if (!mention || !ids.includes(mention)) continue
      for (const id of ids) vistos.add(id)
      candidatos.push({ ids, mention })
    }
    if (!candidatos.length || !vigente() || pausa()) return

    // Renovar integrantes del respaldo y solicitudes antes de publicar.
    // Así tampoco se menciona a quienes solicitaron ingreso durante la espera.
    const recientes = filasDe(await consulta(() => conn.groupRequestParticipantsList(respaldo.id)))
    if (!vigente()) return
    const miembrosActuales = filasDe((await consulta(() => conn.groupMetadata(respaldo.id)))?.participants)
    if (!vigente()) return
    const miembrosOrigen = filasDe((await consulta(() => conn.groupMetadata(chat)))?.participants)
    const ultimaLista = [...recientes, ...miembrosActuales, { ids: respaldo.bot }]
    const finalIndex = indice(conn, [
      ...candidatos.map(x => x.ids), ...ultimaLista.map(x => x.ids),
      ...miembrosOrigen.map(x => x.ids), ...excluidos.map(x => index.expandir(x.ids))
    ])
    const menciones = []
    const finales = new Set()
    for (const candidato of candidatos) {
      const ids = finalIndex.expandir(candidato.ids)
      const p = participante(miembrosOrigen, ids, finalIndex)
      if (!p) continue
      const propios = finalIndex.expandir([...ids, ...p.ids])
      if (ultimaLista.some(row => {
        const otros = finalIndex.expandir(row.ids)
        return compatibles(propios, otros) || !comparables(propios, otros)
      })) continue
      if (propios.some(id => finales.has(id))) continue
      const mention = idPrincipal(p.raw)
      if (!mention || !propios.includes(mention)) continue
      for (const id of propios) finales.add(id)
      menciones.push(mention)
    }
    if (!menciones.length || !vigente() || pausa() ||
        rt.ultimoEnvio.has(chat)) return
    // Una sola publicación por grupo. Nunca repetir un envío ambiguo.
    rt.ultimoEnvio.set(chat, true)
    await enviar(conn, chat, textoAviso(), unicos(menciones))
  } catch (e) { reportar(e) }
}

function programar(conn, chat, lista) {
  if (!activo() || !principal(conn) || !grupo(chat) || !habilitado(chat) ||
      chat === rt.respaldo || !Array.isArray(lista)) return
  let task = rt.tareas.get(chat)
  if (!task) {
    if (rt.tareas.size >= CONFIG.maxPendientes) return
    task = { entradas: [], vence: ahora() + CONFIG.esperaIngreso }
  }
  for (const item of lista) {
    try {
      const ids = refs(item)
      if (!ids.length) continue
      // Los forks pueden entregar el mismo ingreso por evento y stub.
      const keys = ids.map(id => chat + '|' + id)
      if (keys.some(key => rt.eventos.has(key))) continue
      for (const key of keys) rt.eventos.set(key, true)
      const pos = task.entradas.findIndex(x => compatibles(x, ids))
      if (pos >= 0) task.entradas[pos] = validar([...task.entradas[pos], ...ids])
      else if (task.entradas.length < CONFIG.maxParticipantes) task.entradas.push(ids)
    } catch (e) { reportar(e) }
  }
  if (task.entradas.length) rt.tareas.set(chat, task)
}

// Guardar el próximo turno en la configuración existente del grupo.
// El reloj no depende de mensajes, nuevos ingresos ni comandos repetidos.
function proximoAviso(chat) {
  const data = global.db?.data?.chats?.[chat]
  if (!data || data.respaldo !== true) return Infinity
  const value = data.respaldoProximoAviso
  if (!Number.isSafeInteger(value) || value <= 0 ||
      value > ahora() + CONFIG.intervaloAviso + 60_000) {
    data.respaldoProximoAviso = ahora() + CONFIG.intervaloAviso
  }
  return data.respaldoProximoAviso
}
function avanzarPeriodo(chat) {
  const data = global.db?.data?.chats?.[chat]
  if (data?.respaldo === true) {
    // Si el bot estuvo desconectado, no intentar recuperar turnos viejos.
    data.respaldoProximoAviso = ahora() + CONFIG.intervaloAviso
  }
}

function procesarPendientes() {
  const conn = global.conn?.ev ? global.conn : rt.conn
  if (!activo() || !conexion(conn) || pausa()) return
  for (const chat of rt.tareas.keys()) {
    if (!habilitado(chat) || chat === rt.respaldo) rt.tareas.delete(chat)
  }

  const grupos = Object.keys(global.db?.data?.chats || {})
    .filter(chat => grupo(chat) && habilitado(chat) && chat !== rt.respaldo)
  for (const chat of grupos) {
    const task = rt.tareas.get(chat)
    const ingresoListo = Boolean(task && task.vence <= ahora())
    const periodico = proximoAviso(chat) <= ahora()
    if ((!ingresoListo && !periodico) || rt.enCurso.has(chat)) continue

    // Si un aviso de ingreso acaba de salir y coincide con el turno
    // periódico, contarlo como el recordatorio de ese turno.
    if (rt.ultimoEnvio.has(chat)) {
      if (periodico && !ingresoListo) avanzarPeriodo(chat)
      continue
    }
    if (rt.queue.size >= CONFIG.maxPendientes) break
    rt.enCurso.add(chat)
    const generacion = rt.generaciones.get(chat)
    void rt.queue.add(async () => {
      const socket = global.conn?.ev ? global.conn : rt.conn
      if (!activo() || !conexion(socket) || pausa() || !habilitado(chat) ||
          rt.generaciones.get(chat) !== generacion) return
      const actual = rt.tareas.get(chat)
      const porIngreso = Boolean(actual && actual.vence <= ahora())
      const porHora = proximoAviso(chat) <= ahora()
      if ((!porIngreso && !porHora) || rt.ultimoEnvio.has(chat)) return
      // Consumo antes del trabajo: no repetir por reconexión o recarga.
      if (porHora) avanzarPeriodo(chat)
      if (porIngreso) rt.tareas.delete(chat)
      await verificarAviso(socket, chat, porIngreso ? actual.entradas : [], porHora, generacion)
    }).catch(reportar).finally(() => rt.enCurso.delete(chat))
  }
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
}
rt.stop = () => {
  rt.detenido = true
  clearInterval(rt.timer)
  desvincular()
  rt.tareas.clear()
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

  // Apagar inmediatamente, sin enfriamiento, consultas ni depender de la cola.
  if (chat.respaldo === true) {
    chat.respaldo = false
    delete chat.respaldoProximoAviso
    rt.generaciones.set(m.chat, Symbol('desactivado'))
    rt.tareas.delete(m.chat)
    rt.ultimoEnvio.delete(m.chat)
    rt.comandos.delete(m.chat)
    return m.reply('🔕 *Respaldo desactivado*\n\nSe detuvieron los avisos por ingreso y los de cada 30 minutos.')
  }

  if (rt.comandos.has(m.chat)) return m.reply('⏳ El enlace ya se publicó hace poco.')
  if (rt.queue.size >= CONFIG.maxPendientes || pausa()) return m.reply('⏳ Las consultas están ocupadas. Probá más tarde.')
  rt.comandos.set(m.chat, true)
  try {
    await rt.queue.add(async () => {
      if (!activo()) return
      const backup = await destino(conn)
      if (m.chat === backup.id) throw Error('Este ya es el grupo de respaldo.')
      if (!activo()) return
      const enviado = await enviar(conn, m.chat, textoAviso() + '\n\n🔔 Avisos automáticos activados: por ingreso y cada 30 minutos.', [])
      if (!enviado) throw Error('No pude enviar el aviso.')
      chat.respaldo = true
      avanzarPeriodo(m.chat)
      console.log('[RESPALDO] Aviso de ingreso y recordatorio de 30 minutos activados.')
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
  procesarPendientes()
}, 2000)
rt.timer.unref?.()

export default handler
