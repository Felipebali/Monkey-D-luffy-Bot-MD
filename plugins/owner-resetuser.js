
// ============================================================
// ♻️ WHATSAPP-BOT — RESET ABSOLUTO V2.1
// 💎 PN / LID + ADMIN WARNS
//
// ✅ Advertencias normales
// ✅ Advertencias administrativas
// ✅ Perfiles, parejas y hermandades
// ✅ Base de datos global
// ✅ Compatible con PN/LID
// ✅ Exclusivo para owners
// 🚫 Sin privados
// ============================================================

import fs from 'node:fs'

// ============================================================
// 📁 ARCHIVOS
// ============================================================

const WARN_FILE = './data/warns.json'
const ADMIN_WARN_FILE = './data/admin_warns.json'
const PAREJAS_FILE = './database/parejas.json'
const HERMANOS_FILE = './database/hermanos.json'
const PERFILES_FILE = './database/perfiles.json'

const locks = new Set()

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
  const temp = file + '.tmp'

  fs.writeFileSync(
    temp,
    JSON.stringify(data, null, 2),
    'utf8'
  )

  fs.renameSync(temp, file)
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

async function getTarget(
  m,
  conn,
  text,
  mentionedJid
) {
  const ctx =
    m.msg?.contextInfo ||
    m.message?.extendedTextMessage?.contextInfo ||
    m.contextInfo

  // Prioridad a la mención.

  const mentions = uniqueIds(
    m.mentionedJid || [],
    mentionedJid || [],
    ctx?.mentionedJid || []
  )

  let refs = []

  if (mentions.length) {

    refs = mentions

  } else if (
    m.quoted ||
    ctx?.stanzaId ||
    ctx?.quotedMessage
  ) {

    // Usuario citado.

    refs = uniqueIds(
      ctx?.participant ||
      m.quoted?.key?.participant ||
      m.quoted?.sender
    )

  } else {

    // Número escrito.

    const input = String(text || '').trim()

    if (
      /^\+?\d{5,20}(?:@lid|@s\.whatsapp\.net)?$/.test(input)
    ) {
      refs = uniqueIds(input)
    }
  }

  if (!validIds(refs)) return null

  let meta

  try {

    meta = await conn.groupMetadata(m.chat)

  } catch {

    throw new Error(
      'No pude comprobar los participantes del grupo.'
    )
  }

  if (!Array.isArray(meta?.participants)) {
    throw new Error(
      'No pude consultar los participantes.'
    )
  }

  // Buscar PN y LID reales.

  const encontrados = meta.participants.filter(
    p => participantIds(p).some(
      id => refs.includes(id)
    )
  )

  if (encontrados.length > 1) {
    throw new Error(
      'Se encontraron varias identidades. Operación cancelada.'
    )
  }

  const participante = encontrados[0]

  const aliases = uniqueIds(
    refs,
    participantIds(participante)
  )

  if (
    !validIds(aliases) ||
    (
      refs.length > 1 &&
      (
        !participante ||
        !refs.every(
          j => participantIds(participante).includes(j)
        )
      )
    )
  ) {
    throw new Error(
      'No pude vincular los identificadores del usuario.'
    )
  }

  const mention =
    normalizeJid(participante?.id) ||
    normalizeJid(participante?.jid) ||
    refs[0]

  return {
    mention,
    aliases
  }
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

const handler = async (
  m,
  {
    conn,
    text = '',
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

  try {

    // ========================================================
    // 👤 IDENTIFICAR USUARIO
    // ========================================================

    const target = await getTarget(
      m,
      conn,
      text,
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
*${usedPrefix}re @usuario*`

        ),

        m
      )
    }

    const { mention, aliases } = target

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
      global: 0
    }

    // Leer todas las bases antes de guardar cambios.

    const warns = loadJson(WARN_FILE)

    const adminWarns = loadJson(ADMIN_WARN_FILE)

    const perfiles = loadJson(PERFILES_FILE)

    const parejas = loadJson(PAREJAS_FILE)

    const hermanos = loadJson(HERMANOS_FILE)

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

        saveJson(WARN_FILE, warns)

        removed = true
      }
    }

    // ========================================================
    // 🛡️ BORRAR ADVERTENCIAS ADMINISTRATIVAS
    // ========================================================

    if (resultados.adminWarns > 0) {

      saveJson(
        ADMIN_WARN_FILE,
        adminWarns
      )

      removed = true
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

        saveJson(
          PERFILES_FILE,
          perfiles
        )

        removed = true
      }
    }

    // ========================================================
    // 💔 BORRAR PAREJAS
    // ========================================================

    if (parejas) {

      for (const id of Object.keys(parejas)) {

        if (
          matches(id) ||
          matches(parejas[id]?.pareja)
        ) {

          delete parejas[id]

          resultados.parejas++
        }
      }

      if (resultados.parejas > 0) {

        saveJson(
          PAREJAS_FILE,
          parejas
        )

        removed = true
      }
    }

    // ========================================================
    // 🤝 BORRAR HERMANDADES
    // ========================================================

    if (hermanos) {

      for (const id of Object.keys(hermanos)) {

        if (
          matches(id) ||
          matches(hermanos[id]?.hermano)
        ) {

          delete hermanos[id]

          resultados.hermanos++
        }
      }

      if (resultados.hermanos > 0) {

        saveJson(
          HERMANOS_FILE,
          hermanos
        )

        removed = true
      }
    }

    // ========================================================
    // 🌐 BORRAR GLOBAL.DB
    // ========================================================

    const usuarios = global.db?.data?.users

    if (
      usuarios &&
      typeof usuarios === 'object' &&
      !Array.isArray(usuarios)
    ) {

      for (const key of Object.keys(usuarios)) {

        if (!matches(key)) continue

        delete usuarios[key]

        resultados.global++

        removed = true
      }

      if (
        resultados.global > 0 &&
        typeof global.db.write === 'function'
      ) {

        await global.db.write()
      }
    }

    // ========================================================
    // 📢 SIN REGISTROS
    // ========================================================

    if (!removed) {

      return await conn.sendMessage(

        m.chat,

        {
          text: panel(
            '♻️',
            'RESET DE USUARIO',

`ℹ️ *SIN REGISTROS ENCONTRADOS*

👤 *Usuario:* @${mention.split('@')[0]}

No se encontraron datos asociados a los identificadores disponibles.`

          ),

          mentions: [mention]
        },

        { quoted: m }
      )
    }

    // ========================================================
    // 📅 FECHA Y HORA DE URUGUAY
    // ========================================================

    const fecha = new Date().toLocaleString(
      'es-UY',
      {
        timeZone: 'America/Montevideo'
      }
    )

    const estado = cantidad =>
      cantidad > 0
        ? `✅ Eliminados: ${cantidad}`
        : '➖ Sin registros'

    // ========================================================
    // ♻️ MENSAJE FINAL
    // ========================================================

    await conn.sendMessage(

      m.chat,

      {
        text: panel(
          '♻️',
          'RESET COMPLETADO',

`✅ *USUARIO REINICIALIZADO*

👤 *Usuario:* @${mention.split('@')[0]}
📅 *Fecha:* ${fecha}

━━━━━━━━━━━━━━━━━━

📊 *REGISTROS PROCESADOS*

⚠️ Advertencias
↳ ${estado(resultados.warns)}

🛡️ Advertencias administrativas
↳ ${estado(resultados.adminWarns)}

👤 Perfil
↳ ${estado(resultados.perfiles)}

💔 Parejas
↳ ${estado(resultados.parejas)}

🤝 Hermandades
↳ ${estado(resultados.hermanos)}

🌐 Base global
↳ ${estado(resultados.global)}

━━━━━━━━━━━━━━━━━━

💾 Registros actualizados.
🛡️ *Operación finalizada.*`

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

    if (!rateLimited) {

      try {

        await conn.reply(

          m.chat,

          panel(
            '⚠️',
            'RESET INCOMPLETO',

            removed
              ? 'Algunos registros pudieron eliminarse antes del error. Revisá las bases de datos.'
              : 'No se pudo completar la operación.'
          ),

          m
        )

      } catch {}
    }

  } finally {

    locks.delete(m.chat)
  }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.command = [
  'resetabsoluto',
  're',
  'resetuser',
  'borrardatos'
]

handler.help = [
  're @usuario',
  'resetabsoluto @usuario'
]

handler.rowner = true
handler.group = true
handler.tags = ['owner']

export default handler
