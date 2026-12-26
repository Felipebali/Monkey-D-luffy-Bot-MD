// ============================================================
// ♻️ WHATSAPP-BOT — RESET ABSOLUTO V3.3 — PHONE & SOCIAL RESET
// 💎 PN / LID + ADMIN WARNS
//
// ✅ Advertencias normales
// ✅ Advertencias administrativas
// ✅ Perfiles, parejas y hermandades
// ✅ Contador de mensajes (todos los grupos)
// ✅ Base de datos global
// ✅ Compatible con PN/LID
// ✅ Exclusivo para owners
// 🚫 Sin privados
// ============================================================

import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { parsePhoneNumberFromString } from 'libphonenumber-js'
import { withTimeout } from 'async-mutex'
import writeFileAtomic from 'write-file-atomic'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import pTimeout from 'p-timeout'
import dayjs from 'dayjs'
import utc from 'dayjs/plugin/utc.js'
import timezone from 'dayjs/plugin/timezone.js'
dayjs.extend(utc)
dayjs.extend(timezone)

// ============================================================
// 📁 ARCHIVOS
// ============================================================

const WARN_FILE = './data/warns.json'
const ADMIN_WARN_FILE = './data/admin_warns.json'
const PAREJAS_FILE = './database/parejas.json'
const HERMANOS_FILE = './database/hermanos.json'
const PERFILES_FILE = './database/perfiles.json'
const COUNTER_FILE = './database/contador-mensajes.json'
const COUNTER_KEY = Symbol.for('whatsapp-bot.contador.v10')

const KEY = Symbol.for('whatsapp-bot.reset.v3')
if (!globalThis[KEY]) globalThis[KEY] = {
  queue: new PQueue({ concurrency: 1 }),
  seen: new LRUCache({ max: 2000, ttl: 600000 }),
  pause: 0
}
const state = globalThis[KEY]
const locks = new Set()
const objectSchema = z.record(z.string(), z.unknown())
const groupedSchema = z.record(z.string(), z.record(z.string(), objectSchema))
const files = [WARN_FILE, ADMIN_WARN_FILE, PERFILES_FILE, PAREJAS_FILE, HERMANOS_FILE]


// ============================================================
// 🆔 NORMALIZAR IDENTIFICADORES
// ============================================================

function normalizeJid(
  value,
  domain = 's.whatsapp.net'
) {
  if (value == null) return ''

  let jid = String(value)
    .trim()
    .toLowerCase()
    .replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/:\d+(?=@)/g, '')
    .replace(/@c\.us$/, '@s.whatsapp.net')

  if (/^\+?\d+$/.test(jid)) {
    jid = jid.replace(/^\+/, '') + '@' + domain
  }

  return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
    ? jid
    : ''
}

function uniqueIds(...values) {
  return [...new Set(
    values
      .flat(Infinity)
      .map(value => normalizeJid(value))
      .filter(Boolean)
  )]
}

// ============================================================
// 👤 IDENTIFICADORES DEL PARTICIPANTE
// ============================================================

function participantIds(p) {
  return uniqueIds(
    p?.id,
    p?.jid,
    normalizeJid(p?.lid, 'lid'),
    p?.phoneNumber,
    p?.pn
  )
}

function validIds(ids) {
  return (
    ids.length > 0 &&
    ids.filter(
      j => j.endsWith('@lid')
    ).length <= 1 &&
    ids.filter(
      j => j.endsWith('@s.whatsapp.net')
    ).length <= 1
  )
}

// ============================================================
// 💾 BASES DE DATOS
// ============================================================

function loadJson(file) {
  if (!fs.existsSync(file)) return null

  const data = JSON.parse(
    fs.readFileSync(file, 'utf8')
  )

  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data)
  ) {
    throw new Error(
      `Base de datos inválida: ${file}`
    )
  }

  return data
}

function saveJson(file, data) {
  writeFileAtomic.sync(file, JSON.stringify(data, null, 2), { mode: 0o600 })
}

function backup(files, users) {
  const dir = path.resolve('database/reset-backups', randomUUID())
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  for (const file of files) {
    if (fs.existsSync(file)) {
      writeFileAtomic.sync(path.join(dir, path.basename(file)), fs.readFileSync(file), { mode: 0o600 })
    }
  }
  if (users) saveJson(path.join(dir, 'global-users-selected.json'), users)
  return dir
}

// ============================================================
// 📨 CONTADOR DE MENSAJES V2.0 — MEMORIA Y DISCO
// ============================================================

function isPlainRecord(value) {
  return value !== null && typeof value === 'object' &&
    !Array.isArray(value)
}

function readCounter() {
  const live = globalThis[COUNTER_KEY]
  // El contador guarda cada 15 segundos: la memoria tiene prioridad.
  const source = live?.db ?? loadJson(COUNTER_FILE)
  if (!source) return null

  if (!isPlainRecord(source) || !isPlainRecord(source.grupos)) {
    throw Error('Base contador-mensajes.json inválida')
  }

  if (live && !(live.generaciones instanceof Map)) {
    throw Error('Versión del contador en memoria incompatible')
  }

  for (const group of Object.values(source.grupos)) {
    if (!isPlainRecord(group) || !isPlainRecord(group.usuarios)) {
      throw Error('Grupo inválido en contador-mensajes.json')
    }

    for (const record of Object.values(group.usuarios)) {
      if (!isPlainRecord(record) ||
          !Number.isSafeInteger(record.mensajes) ||
          record.mensajes < 0 ||
          (record.ids !== undefined && !Array.isArray(record.ids))) {
        throw Error('Registro inválido en contador-mensajes.json')
      }
    }
  }

  return { live, source }
}

function planCounterReset(counter, aliases) {
  if (!counter) return { registros: 0, mensajes: 0, chats: [], data: null }

  const data = structuredClone(counter.source)
  let registros = 0
  let mensajes = 0
  const chats = []

  for (const [chat, group] of Object.entries(data.grupos)) {
    let affected = false

    for (const [jid, record] of Object.entries(group.usuarios)) {
      const refs = uniqueIds(jid, record.ids || [])
      if (!refs.some(id => aliases.includes(id))) continue

      // No borrar registros con un PN/LID distinto del usuario resuelto.
      const linked = uniqueIds(aliases, refs)
      if (!validIds(linked) || linked.some(id => !aliases.includes(id))) {
        throw Error('Identidad del contador cambió durante el reset')
      }

      mensajes += record.mensajes
      if (!Number.isSafeInteger(mensajes)) {
        throw Error('Total de mensajes fuera del rango seguro')
      }

      delete group.usuarios[jid]
      registros++
      affected = true
    }

    if (affected) chats.push(chat)
  }

  return { registros, mensajes, chats, data }
}

function commitCounterReset(aliases, backupDir) {
  // Releer justo antes de escribir para conservar mensajes nuevos de otros.
  const counter = readCounter()
  const plan = planCounterReset(counter, aliases)

  if (!plan.registros) return plan

  // La copia incluye los mensajes pendientes de guardado.
  saveJson(path.join(backupDir, path.basename(COUNTER_FILE)), counter.source)

  // No hay await entre el guardado y la sincronización de la memoria.
  saveJson(COUNTER_FILE, plan.data)

  if (counter.live) {
    const live = counter.live
    live.db = plan.data
    live.modificado = false

    // Cancelar registros iniciados antes del reset en los grupos afectados.
    for (const chat of plan.chats) {
      live.generaciones.set(chat, (live.generaciones.get(chat) || 0) + 1)
    }
    // El temporizador existente puede seguir: verá la base actualizada.
    // No se cambia la activación de .contador ni su protección antispam.
  }

  return plan
}

// ============================================================
// 🛡️ ADVERTENCIAS ADMINISTRATIVAS PN/LID
// ============================================================

function resetAdminWarns(db, refs) {
  if (!db) return 0

  const isObject = v =>
    v &&
    typeof v === 'object' &&
    !Array.isArray(v)

  const entries = []

  // Validar todos los grupos y registros.

  for (const group of Object.values(db)) {

    if (!isObject(group)) {
      throw Error(
        'Base admin_warns.json inválida'
      )
    }

    for (const [key, record] of Object.entries(group)) {

      if (!isObject(record)) {
        throw Error(
          'Registro administrativo inválido'
        )
      }

      entries.push({
        group,
        key,
        ids: uniqueIds(
          key,
          Array.isArray(record.aliases)
            ? record.aliases
            : []
        )
      })
    }
  }

  // Buscar coincidencias PN/LID almacenadas.

  let linked = uniqueIds(refs)

  const hits = new Set()

  let changed = true

  while (changed) {

    changed = false

    for (const entry of entries) {

      if (hits.has(entry)) continue

      if (
        !entry.ids.some(
          id => linked.includes(id)
        )
      ) continue

      linked = uniqueIds(
        linked,
        entry.ids
      )

      // Evitar eliminar registros de otro usuario.

      if (!validIds(linked)) {
        throw Error(
          'Identidades contradictorias en admin_warns.json'
        )
      }

      hits.add(entry)

      changed = true
    }
  }

  // Eliminar solamente los registros del usuario.

  for (const { group, key } of hits) {
    delete group[key]
  }

  return hits.size
}

// ============================================================
// 🎯 DETECTAR USUARIO
// ============================================================

// Un número escrito es un teléfono internacional, nunca un LID implícito.
function phoneTarget(text) {
  const input = String(text || '').trim()
  if (/^\d+(?::\d+)?@lid$/i.test(input)) return normalizeJid(input)
  const exact = input.match(/^\+?(\d{7,15})(?:@s\.whatsapp\.net|@c\.us)$/i)
  if (exact) return normalizeJid(exact[1])
  if (!/^\+?[\d ()-]+$/.test(input)) return ''
  const digits = input.replace(/\D/g, '')
  if (digits.length < 7 || digits.length > 15 || digits.startsWith('0')) return ''
  const phone = parsePhoneNumberFromString('+' + digits, { extract: false })
  // Aceptar números posibles, incluso si el rango aún no figura como válido.
  if (!phone?.isPossible()) return ''
  return normalizeJid(phone.number)
}

async function getTarget(m, conn, text, mentionedJid) {
  let node = m.message || {}
  for (let i = 0; i < 5; i++) {
    const next = node.ephemeralMessage?.message || node.viewOnceMessage?.message ||
      node.viewOnceMessageV2?.message || node.viewOnceMessageV2Extension?.message ||
      node.documentWithCaptionMessage?.message
    if (!next) break
    node = next
  }
  const contexts = [m.msg?.contextInfo, node.extendedTextMessage?.contextInfo,
    node.imageMessage?.contextInfo, node.videoMessage?.contextInfo,
    node.documentMessage?.contextInfo, m.contextInfo].filter(Boolean)
  const rawMentions = uniqueIds(contexts.flatMap(c => c.mentionedJid || []))
  const mentions = rawMentions.length ? rawMentions : uniqueIds(m.mentionedJid || [], mentionedJid || [])
  const input = String(text || '').trim()
  const explicit = phoneTarget(input)
  let refs = []

  if (explicit) {
    // Si hay un número explícito, nunca elegir una cita diferente por accidente.
    refs = uniqueIds(explicit, mentions)
  } else if (input && /^[+\d]/.test(input)) {
    // Un teléfono mal escrito no debe resetear accidentalmente al usuario citado.
    return null
  } else if (mentions.length) {
    refs = mentions
  } else {
    const ctx = contexts.find(c => c.stanzaId || c.quotedMessage)
    const q = m.quoted
    if (q || ctx) {
      const chat = String(m.chat)
      if ([q?.chat, q?.key?.remoteJid, ctx?.remoteJid].filter(v => String(v || '').endsWith('@g.us')).some(v => v !== chat)) {
        throw Error('Cita de otro grupo')
      }
      const qid = q?.key?.id || q?.id
      if (ctx?.stanzaId && qid && ctx.stanzaId !== qid) throw Error('Cita contradictoria')
      const primary = normalizeJid(ctx?.participant || q?.key?.participant || q?.sender)
      if (primary) refs = uniqueIds(primary,
        normalizeJid(ctx?.participant) === primary ? ctx?.participantAlt : null,
        normalizeJid(q?.key?.participant) === primary ? q?.key?.participantAlt : null,
        normalizeJid(q?.sender) === primary ? q?.senderAlt : null)
    }
  }

  if (!refs.length) return null
  if (!validIds(refs)) throw Error('Identidades contradictorias o varios usuarios')

  // Los metadatos ayudan, pero no son obligatorios si el teléfono escrito
  // corresponde a una identidad almacenada, incluso fuera del grupo.
  let members = []
  if (typeof conn.groupMetadata === 'function') {
    try {
      const meta = await pTimeout(Promise.resolve().then(() => conn.groupMetadata(m.chat)), { milliseconds: 5000 })
      if (Array.isArray(meta?.participants)) members = meta.participants
    } catch { /* El reset sigue limitado a identificadores comprobables. */ }
  }
  const initial = members.filter(p => participantIds(p).includes(refs[0]))
  if (initial.length > 1) throw Error('Se encontraron varias identidades')
  const matched = initial[0]

  // Si se pasaron dos referencias de distinto dominio, verificar que realmente
  // apuntan a la misma persona antes de usar ambas para borrar datos.
  let aliases = uniqueIds(refs[0], participantIds(matched))
  if (!validIds(aliases)) throw Error('Identidades contradictorias en el grupo')
  const map = conn.signalRepository?.lidMapping
  if (aliases.length === 1) {
    const id = aliases[0], isLid = id.endsWith('@lid')
    const method = isLid ? 'getPNForLID' : 'getLIDForPN'
    const domain = isLid ? 's.whatsapp.net' : 'lid'
    if (typeof map?.[method] === 'function') {
      let found
      try { found = await pTimeout(Promise.resolve().then(() => map[method](id)), { milliseconds: 1800 }) } catch {}
      const alt = normalizeJid(found, domain)
      if (alt.endsWith('@'+domain)) aliases = uniqueIds(aliases, alt)
    }
  }
  if (!validIds(aliases)) throw Error('Identidades contradictorias en el mapeo')
  const matches = members.filter(p => participantIds(p).some(id => aliases.includes(id)))
  if (matches.length > 1) throw Error('Identidad ambigua en el grupo')
  const member = matches[0] || matched
  aliases = uniqueIds(aliases, participantIds(member))
  if (!validIds(aliases)) throw Error('Identidades contradictorias')
  // Una cita puede declarar su propio participante alternativo. No aceptar
  // menciones o números combinados sin evidencia independiente.
  if (!explicit && !mentions.length) aliases = uniqueIds(aliases, refs)
  if (!validIds(aliases)) throw Error('Identidades contradictorias')
  return {
    mention: normalizeJid(member?.id || member?.jid) || refs[0],
    aliases,
    requiredRefs: refs
  }
}

// Las versiones sociales actuales comparten estos mutex por proceso.
// Se adquieren antes de la lectura y se liberan antes de enviar el aviso.
async function acquireSocialLocks() {
  const mutexes = [...new Set([
    globalThis[Symbol.for('whatsapp-bot.parejas.v3.runtime')]?.dbMutex,
    globalThis[Symbol.for('whatsapp-bot.hermanos.v3.runtime')]?.dbMutex,
    globalThis[Symbol.for('whatsapp-bot.perfil.v36.runtime')]?.mutationMutex
  ].filter(mutex => typeof mutex?.acquire === 'function'))]
  const releases = []
  try {
    for (const mutex of mutexes) releases.push(await withTimeout(mutex, 10000).acquire())
  } catch (error) {
    for (const release of releases.reverse()) release()
    throw error
  }
  return () => { for (const release of releases.splice(0).reverse()) release() }
}

function ownAliases(key, row) {
  return uniqueIds(key, Array.isArray(row?.aliases) ? row.aliases : [],
    Array.isArray(row?.privacyAliases) ? row.privacyAliases : [],
    Array.isArray(row?.ids) ? row.ids : [])
}
function relationshipRef(value) {
  return value && typeof value === 'object'
    ? value.jid || value.id || value.hermano || value.usuario || value.de
    : value
}
function clearPartnerProposal(row, field) {
  for (const suffix of ['', 'Fecha', 'Grupo', 'Id', 'MensajeId']) row[field+suffix] = null
}
function unlinkPartner(row) {
  Object.assign(row, {
    pareja:null, estado:'soltero', relacionFecha:null, matrimonioFecha:null,
    grupoRelacion:null, avisoCasarseEnviado:false, avisoCasarseEnviadoEn:null,
    avisosCasarseDia:null, avisosCasarseTurnos:[], amor:0,
    interaccionesPersonales:0, interaccionesPareja:0, accionesRomanticas:{},
    rachaPareja:0, mejorRachaPareja:0, ultimaActividadDia:null,
    ultimoRomantico:0, logrosPareja:[], historialPareja:[], aniversarioAvisado:null
  })
  clearPartnerProposal(row,'propuesta')
  clearPartnerProposal(row,'propuestaMatrimonio')
}
function detachBrother(row, matches) {
  let changed = false
  if (matches(relationshipRef(row.hermano))) { delete row.hermano; changed = true }
  if (Array.isArray(row.hermanos)) {
    const next = row.hermanos.filter(ref => !matches(relationshipRef(ref)))
    if (next.length !== row.hermanos.length) {
      row.hermanos = next
      if (!next.length && !row.hermano) row.hermandadFecha = null
      changed = true
    }
  }
  if (isPlainRecord(row.vinculos)) {
    for (const key of Object.keys(row.vinculos)) {
      if (matches(key)) { delete row.vinculos[key]; changed = true }
    }
  }
  if (Array.isArray(row.propuestas)) {
    const next = row.propuestas.filter(ref => !matches(relationshipRef(ref)))
    if (next.length !== row.propuestas.length) { row.propuestas = next; changed = true }
  }
  if (matches(relationshipRef(row.propuesta))) {
    delete row.propuesta; delete row.propuestaFecha; changed = true
  }
  if (changed && !row.hermano && (!Array.isArray(row.hermanos) || !row.hermanos.length)) row.hermandadFecha = null
  return changed
}

// ============================================================
// 🎨 FORMATO VISUAL
// ============================================================

function panel(icon, title, body) {
  return `╭━━〔 ${icon} *${title}* 〕━━╮

${body}

╰━━━━━━━━━━━━━━━━╯
      ⚙️ *WHATSAPP-BOT*`
}

// ============================================================
// 🚀 HANDLER PRINCIPAL
// ============================================================

const ejecutar = async (
  m,
  {
    conn,
    text = '',
    args = [],
    mentionedJid,
    usedPrefix = '.'
  }
) => {

  // Solo grupos.

  if (
    !m.isGroup ||
    !String(m.chat).endsWith('@g.us')
  ) return

  // Evitar resets simultáneos.

  if (locks.size) return

  locks.add(m.chat)

  let removed = false
  const changes = new Map()
  const originals = new Map()
  const committed = []
  let backupDir
  let globalAttempted = false
  let globalOriginals = {}
  let releaseSocial = () => {}

  try {

    // ========================================================
    // 👤 IDENTIFICAR USUARIO
    // ========================================================

    const target = await getTarget(
      m,
      conn,
      text || (Array.isArray(args) ? args.join(' ') : ''),
      mentionedJid
    )

    if (!target) {

      return await conn.reply(
        m.chat,

        panel(
          '♻️',
          'RESET DE USUARIO',

`⚠️ *FALTA UN USUARIO VÁLIDO*

Mencioná, citá o escribí el número.

📌 Ejemplo:
*${usedPrefix}re @usuario*
*${usedPrefix}re +598 9XXXXXXX*`

        ),

        m
      )
    }

    let { mention, aliases } = target
    releaseSocial = await acquireSocialLocks()

    const matches = jid =>
      aliases.includes(
        normalizeJid(jid)
      )

    // ========================================================
    // 📊 CONTADORES
    // ========================================================

    const resultados = {
      warns: 0,
      adminWarns: 0,
      perfiles: 0,
      parejas: 0,
      hermanos: 0,
      parejasDesvinculadas: 0,
      hermanosDesvinculados: 0,
      contadorRegistros: 0,
      contadorMensajes: 0,
      contadorGrupos: 0,
      global: 0
    }

    // Leer todas las bases antes de guardar cambios.

    const warns = loadJson(WARN_FILE)

    const adminWarns = loadJson(ADMIN_WARN_FILE)

    const perfiles = loadJson(PERFILES_FILE)

    const parejas = loadJson(PAREJAS_FILE)

    const hermanos = loadJson(HERMANOS_FILE)
    const counter = readCounter()
    const counterGroups = Object.fromEntries(
      Object.entries(counter?.source.grupos || {})
        .map(([chat, group]) => [chat, group.usuarios])
    )

    for (const [file, data] of [[WARN_FILE, warns], [ADMIN_WARN_FILE, adminWarns], [PERFILES_FILE, perfiles], [PAREJAS_FILE, parejas], [HERMANOS_FILE, hermanos]]) {
      if (!data) continue
      const schema = file === WARN_FILE || file === ADMIN_WARN_FILE ? groupedSchema : z.record(z.string(), objectSchema)
      schema.parse(data)
      originals.set(file, fs.readFileSync(file))
    }
    // Resolver alias de todas las bases modernas, incluso con el usuario ausente.
    // Solo campos de identidad propia; jamás pareja, hermanos o propuestas.
    const identityRows = []
    for (const db of [warns, adminWarns, counterGroups]) {
      for (const group of Object.values(db || {})) {
        for (const [key, record] of Object.entries(group)) identityRows.push(ownAliases(key,record))
      }
    }
    for (const db of [perfiles, parejas, hermanos]) {
      for (const [key, record] of Object.entries(db || {})) identityRows.push(ownAliases(key,record))
    }
    let changed = true
    while (changed) {
      changed = false
      for (const refs of identityRows) {
        if (!refs.some(id => aliases.includes(id))) continue
        const linked = uniqueIds(aliases, refs)
        if (!validIds(linked)) throw Error('Identidades contradictorias en las bases')
        if (linked.length !== aliases.length) { aliases.splice(0, aliases.length, ...linked); changed = true }
      }
    }
    if (!target.requiredRefs.every(id => aliases.includes(id))) throw Error('No pude vincular los identificadores solicitados')
    // Si no queda una referencia real del grupo, preferir el PN ya comprobado.
    if (!mention || !aliases.includes(mention)) mention = aliases.find(id => id.endsWith('@s.whatsapp.net')) || aliases[0]

    // Validar el plan del contador antes de guardar otras bases.
    const counterPlan = planCounterReset(counter, aliases)

    // Verificar los registros administrativos antes
    // de modificar los archivos.

    resultados.adminWarns = resetAdminWarns(
      adminWarns,
      aliases
    )

    // ========================================================
    // ⚠️ BORRAR ADVERTENCIAS NORMALES
    // ========================================================

    if (warns) {

      for (const chatId of Object.keys(warns)) {

        const usuarios = warns[chatId]

        if (
          !usuarios ||
          typeof usuarios !== 'object' ||
          Array.isArray(usuarios)
        ) continue

        for (const key of Object.keys(usuarios)) {

          if (!matches(key)) continue

          delete usuarios[key]

          resultados.warns++
        }
      }

      if (resultados.warns > 0) {

        changes.set(WARN_FILE, warns)

      }
    }

    // ========================================================
    // 🛡️ BORRAR ADVERTENCIAS ADMINISTRATIVAS
    // ========================================================

    if (resultados.adminWarns > 0) {

      changes.set(ADMIN_WARN_FILE, adminWarns)

    }

    // ========================================================
    // 👤 BORRAR PERFILES
    // ========================================================

    if (perfiles) {

      for (const key of Object.keys(perfiles)) {

        if (!matches(key)) continue

        delete perfiles[key]

        resultados.perfiles++
      }

      if (resultados.perfiles > 0) {

        changes.set(PERFILES_FILE, perfiles)

      }
    }

    // ========================================================
    // 💔 BORRAR PAREJAS
    // ========================================================

    if (parejas) {
      for (const [id, row] of Object.entries(parejas)) {
        if (matches(id)) {
          delete parejas[id]
          resultados.parejas++
          continue
        }
        // Cortar el vínculo, pero conservar los aliases y campos ajenos
        // de la otra persona. Retirar propuestas que involucren al objetivo.
        if (matches(relationshipRef(row.pareja))) {
          unlinkPartner(row)
          resultados.parejasDesvinculadas++
        } else {
          let dirty = false
          for (const field of ['propuesta', 'propuestaMatrimonio']) {
            if (matches(relationshipRef(row[field]))) { clearPartnerProposal(row,field); dirty = true }
          }
          if (dirty) resultados.parejasDesvinculadas++
        }
      }
      if (resultados.parejas || resultados.parejasDesvinculadas) changes.set(PAREJAS_FILE, parejas)
    }

    // ========================================================
    // 🤝 BORRAR HERMANDADES
    // ========================================================

    if (hermanos) {
      for (const [id,row] of Object.entries(hermanos)) {
        if (matches(id)) {
          delete hermanos[id]
          resultados.hermanos++
        } else if (detachBrother(row,matches)) {
          // No borrar el nivel personal ni otros vínculos del hermano.
          resultados.hermanosDesvinculados++
        }
      }
      if (resultados.hermanos || resultados.hermanosDesvinculados) changes.set(HERMANOS_FILE, hermanos)
    }

    // ========================================================
    // 🌐 BORRAR GLOBAL.DB
    // ========================================================

    const usuarios = global.db?.data?.users
    if (usuarios != null) objectSchema.parse(usuarios)
    if (usuarios) {
      globalOriginals = Object.fromEntries(Object.entries(usuarios).filter(([key]) => matches(key)))
      resultados.global = Object.keys(globalOriginals).length
    }
    if (resultados.global && typeof global.db.write !== 'function') throw Error('Persistencia global no disponible')
    if (changes.size || resultados.global || counterPlan.registros) {
      backupDir = backup([...changes.keys()], globalOriginals)
      try {
        for (const [file, data] of changes) {
          if (!fs.readFileSync(file).equals(originals.get(file))) throw Error('Base modificada durante el reset')
          saveJson(file, data)
          committed.push(file)
        }
        if (resultados.global) {
          globalAttempted = true
          for (const key of Object.keys(globalOriginals)) delete usuarios[key]
          await global.db.write()
        }
        // El contador se confirma al final, tras la persistencia global.
        // Si falla antes de escribir, el rollback anterior sigue vigente.
        const counterResult = commitCounterReset(aliases, backupDir)
        resultados.contadorRegistros = counterResult.registros
        resultados.contadorMensajes = counterResult.mensajes
        resultados.contadorGrupos = counterResult.chats.length
        removed = true
      } catch (error) {
        let rollbackFailed = false
        for (const file of committed.reverse()) {
          try {
            if (fs.readFileSync(file, 'utf8') !== JSON.stringify(changes.get(file), null, 2)) throw Error('Cambio concurrente')
            writeFileAtomic.sync(file, originals.get(file), { mode: 0o600 })
          } catch { rollbackFailed = true }
        }
        if (globalAttempted) {
          try {
            for (const [key, value] of Object.entries(globalOriginals)) {
              if (Object.hasOwn(usuarios, key)) { rollbackFailed = true; continue }
              usuarios[key] = value
            }
            await global.db.write()
          } catch { rollbackFailed = true }
        }
        removed = rollbackFailed
        throw error
      }
    }

    // ========================================================
    // 📢 SIN REGISTROS
    // ========================================================

    releaseSocial()
    if (!removed) {

      return await conn.sendMessage(

        m.chat,

        {
          text: panel(
            '♻️',
            'RESET DE USUARIO',

`ℹ️ *SIN REGISTROS ENCONTRADOS*

👤 *Usuario:* @${mention.split('@')[0]}

No encontré datos guardados para este usuario. No se hizo ningún cambio.`

          ),

          mentions: [mention]
        },

        { quoted: m }
      )
    }

    // ========================================================
    // 📅 FECHA Y HORA DE URUGUAY
    // ========================================================

    const fecha = dayjs().tz('America/Montevideo').format('DD/MM/YYYY HH:mm:ss')

    const cantidad = numero => Number(numero).toLocaleString('es-UY')

    const estado = numero =>
      numero > 0 ? `*${cantidad(numero)}*` : 'Sin registros'

    const resumenContador = resultados.contadorRegistros
      ? [
          'Mensajes contabilizados antes: *' + cantidad(resultados.contadorMensajes) + '*',
          'Contador después del reinicio: *0*',
          'Grupos actualizados: *' + cantidad(resultados.contadorGrupos) + '*'
        ].join('\n')
      : 'Sin actividad registrada.'

    // ========================================================
    // ♻️ MENSAJE FINAL
    // ========================================================

    await conn.sendMessage(

      m.chat,

      {
        text: panel(
          '♻️',
          'RESET COMPLETADO',

`👤 *Usuario:* @${mention.split('@')[0]}
📅 *Fecha:* ${fecha}

📋 *Registros eliminados*
• Advertencias: ${estado(resultados.warns)}
• Advertencias admin.: ${estado(resultados.adminWarns)}
• Perfiles: ${estado(resultados.perfiles)}
• Parejas: ${estado(resultados.parejas)}
• Hermandades: ${estado(resultados.hermanos)}
• Vínculos retirados: ${cantidad(resultados.parejasDesvinculadas + resultados.hermanosDesvinculados)}
• Base de usuarios: ${estado(resultados.global)}

💬 *Contador de mensajes*
${resumenContador}

✅ Datos reiniciados correctamente.
💾 Copia de seguridad creada.

_El reinicio del contador no borra los mensajes del chat._`

        ),

        mentions: [mention]
      },

      { quoted: m }
    )

    // ========================================================
    // ♻️ REACCIÓN FINAL
    // ========================================================

    try {

      await m.react('♻️')

    } catch {}

  } catch (error) {

    console.warn(
      '[RESET]',
      error?.message || 'Error desconocido'
    )

    const rateLimited =
      Number(error?.data) === 429 ||
      Number(error?.output?.statusCode) === 429 ||
      /rate[-_ ]?overlimit|too many requests|\b429\b/i
        .test(String(error?.message || ''))

    if (rateLimited) state.pause = Date.now() + 900000
    if (!rateLimited) {

      try {

        await conn.reply(

          m.chat,

          panel(
            '⚠️',
            'RESET INCOMPLETO',

            removed
              ? 'Revisá las bases de datos y la copia de seguridad: hubo un error durante la operación o su confirmación.'
              : /identidad|identificadores|cita|varios usuarios/i.test(String(error?.message || ''))
                ? 'No pude verificar una identidad única. No se modificaron los registros.'
                : 'No se pudo completar la operación.'
          ),

          m
        )

      } catch {}
    }

  } finally {

    releaseSocial()
    locks.delete(m.chat)
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const handler = async (m, context = {}) => {
  if (!context.isROwner && !m.key?.fromMe && !m.fromMe) return
  if (!m.isGroup || !String(m.chat).endsWith('@g.us')) return
  if (Date.now() < state.pause) return
  const id = m.key?.id || m.id
  const key = id ? `${m.chat}:${id}` : null
  if (key && state.seen.has(key)) return
  if (state.queue.pending || state.queue.size) return
  if (key) state.seen.set(key, true)
  return state.queue.add(() => ejecutar(m, context))
}

handler.command = [
  'resetabsoluto',
  're',
  'resetuser',
  'borrardatos'
]

handler.help = [
  're @usuario',
  're +598XXXXXXXX',
  'resetabsoluto @usuario',
  'resetuser +598XXXXXXXX'
]

handler.rowner = true
handler.group = true
handler.tags = ['owner']

export default handler
