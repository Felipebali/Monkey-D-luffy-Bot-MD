// 📂 plugins/gpu.js
// 🖼️ GPU V2.1 — SECURE PROFILE
// WHATSAPP-BOT · Node.js 24 · Baileys ESM
// .gpu @usuario | .gpu número | citar + .gpu

import { parsePhoneNumberFromString } from 'libphonenumber-js'
import axios from 'axios'
import { fileTypeFromBuffer } from 'file-type'
import sharp from 'sharp'
import PQueue from 'p-queue'

const TIMEOUT = 10000
const PAUSA_429 = 60000
const TIMEOUT_IDENTIDAD = 2500
const MAX_BYTES = 8 * 1024 * 1024
const MAX_PIXELES = 16_000_000
const MAX_LADO = 2048
const MAX_COLA = 8
const HOSTS_PERMITIDOS = new Set(['pps.whatsapp.net', 'mmg.whatsapp.net'])
const FORMATOS = new Set(['image/jpeg', 'image/png', 'image/webp'])
const MEMORIA = Symbol.for('whatsapp-bot.gpu.v2.1')

if (!globalThis[MEMORIA]) {
  globalThis[MEMORIA] = {
    activas: new WeakMap(),
    pausas: new WeakMap(),
    colas: new WeakMap()
  }
}

const memoria = globalThis[MEMORIA]

// Identificadores PN y LID se mantienen separados.
function jid(valor) {
  if (valor && typeof valor === 'object') valor = valor.id || valor.jid
  if (typeof valor !== 'string') return ''
  const id = valor.trim().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
  return /^\d+@(s\.whatsapp\.net|lid)$/.test(id) ? id : ''
}

function pn(valor) {
  if (typeof valor !== 'string' && typeof valor !== 'number') return ''
  const limpio = String(valor).trim()
  if (!/^\+?[\d()\s.-]+$/.test(limpio)) return ''
  const numero = limpio.replace(/\D/g, '')
  return numero ? numero + '@s.whatsapp.net' : ''
}

function lid(valor) {
  const id = String(valor || '').trim()
  return /^\d+$/.test(id) ? id + '@lid' : jid(id)
}

const unicos = ids => [...new Set(ids.filter(Boolean))]

function idsPersona(p) {
  return unicos([
    jid(p?.id), jid(p?.jid), lid(p?.lid),
    jid(p?.pn) || pn(p?.pn),
    jid(p?.phoneNumber) || pn(p?.phoneNumber)
  ])
}

function ownersConfigurados() {
  const lista = Array.isArray(global.owner) ? global.owner : [global.owner]
  return new Set(lista.map(o => {
    const valor = Array.isArray(o) ? o[0] : o
    return jid(valor) || pn(valor)
  }).filter(Boolean))
}

function idsAutor(m, conn) {
  const key = m.key || {}
  if (key.fromMe === true) return idsPersona(conn.user)

  const esGrupo = m.isGroup || String(m.chat || key.remoteJid || '').endsWith('@g.us')
  const principal = jid(esGrupo ? key.participant : key.remoteJid)
  const alternativo = jid(esGrupo ? key.participantAlt : key.remoteJidAlt)
  return principal
    ? unicos([principal, alternativo])
    : unicos([jid(m.sender), alternativo])
}

function coherentes(ids) {
  return ids.filter(id => id.endsWith('@lid')).length <= 1 &&
    ids.filter(id => id.endsWith('@s.whatsapp.net')).length <= 1
}

async function esOwner(m, conn, groupMetadata) {
  const owners = ownersConfigurados()
  const ids = idsAutor(m, conn)

  if (!owners.size || !ids.length || !coherentes(ids)) return false
  if (ids.some(id => owners.has(id))) return true

  // Resolver únicamente relaciones de identidad verificadas.
  // No se autoriza a administradores ni por coincidencia de dígitos LID/PN.
  const miembros = groupMetadata?.participants || []
  const encontrados = miembros.filter(p => idsPersona(p).some(id => ids.includes(id)))

  if (encontrados.length > 1) return false

  if (encontrados.length === 1) {
    const aliases = unicos([...ids, ...idsPersona(encontrados[0])])
    if (!coherentes(aliases)) return false
    if (aliases.some(id => owners.has(id))) return true
  }

  const autorLid = ids.find(id => id.endsWith('@lid'))
  if (!autorLid) return false

  const mapping = conn.signalRepository?.lidMapping

  if (typeof mapping?.getPNForLID !== 'function') return false

  try {
    let timer
    let alias

    try {
      alias = await Promise.race([
        mapping.getPNForLID(autorLid),
        new Promise(resolve => {
          timer = setTimeout(() => resolve(null), TIMEOUT_IDENTIDAD)
        })
      ])
    } finally {
      clearTimeout(timer)
    }

    const confirmado = jid(alias) || pn(alias)
    if (!confirmado.endsWith('@s.whatsapp.net')) return false
    const aliases = unicos([...ids, confirmado])

    return coherentes(aliases) && owners.has(confirmado)
  } catch {
    return false
  }
}

function obtenerObjetivo(m, args, text) {
  const mencion = m.mentionedJid?.[0] ||
    m.msg?.contextInfo?.mentionedJid?.[0]

  if (mencion) return { id: jid(mencion) }

  if (m.quoted) {
    const citado = m.quoted.key?.participant ||
      m.quoted.sender ||
      m.quoted.participant
    if (citado) return { id: jid(citado) }
  }

  const entrada = String(text || (Array.isArray(args) ? args.join(' ') : '')).trim()

  if (!entrada) return null
  if (entrada.length > 64 || !/^\+?[\d()\s.-]+$/.test(entrada)) return { id: '' }

  const numero = entrada.replace(/\D/g, '')
  const telefono = parsePhoneNumberFromString('+' + numero, { extract: false })

  return {
    id: telefono?.isPossible()
      ? telefono.number.slice(1) + '@s.whatsapp.net'
      : ''
  }
}

function errorInfo(error) {
  const status = Number(error?.output?.statusCode || error?.response?.status || error?.statusCode || error?.status) || 0
  const mensaje = String(error?.message || '')
  const limitado = status === 429 || /rate[-_ ]?overlimit|rate limit|too many requests/i.test(mensaje)
  const privado = [401, 403, 404].includes(status) ||
    /forbidden|not.authorized|not.allowed|item.not.found|privacy/i.test(mensaje)
  const formato = !limitado && !privado && (
    status === 400 || /bad.request|invalid.type|unsupported.type/i.test(mensaje)
  )

  return { status, limitado, privado, formato }
}

async function obtenerFoto(conn, target) {
  try {
    const url = await conn.profilePictureUrl(target, 'image', TIMEOUT)
    if (url) return { url, calidad: 'Alta resolución' }
  } catch (error) {
    const info = errorInfo(error)
    // No usar alias ni otro intento para evadir privacidad o límites.
    if (!info.formato) throw error
  }

  // Solo una alternativa de resolución sobre la misma identidad.
  const url = await conn.profilePictureUrl(target, 'preview', TIMEOUT)
  return url ? { url, calidad: 'Vista previa' } : null
}

// ============================================================
// 🛡️ Descarga verificada: sin URLs arbitrarias ni redirecciones.
// ============================================================

function errorSeguro(codigo) {
  return Object.assign(new Error(codigo), { gpuCode: codigo })
}

function validarURL(valor) {
  if (typeof valor !== 'string' || valor.length > 8192) {
    throw errorSeguro('URL_INVALIDA')
  }

  let url

  try {
    url = new URL(valor)
  } catch {
    throw errorSeguro('URL_INVALIDA')
  }

  if (
    url.protocol !== 'https:' ||
    !HOSTS_PERMITIDOS.has(url.hostname) ||
    url.username || url.password ||
    url.port || url.hash
  ) {
    throw errorSeguro('ORIGEN_NO_PERMITIDO')
  }

  return url.href
}

async function validarImagen(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_BYTES) {
    throw errorSeguro('TAMANO_INVALIDO')
  }

  let tipo
  try {
    tipo = await fileTypeFromBuffer(bytes)
  } catch {
    throw errorSeguro('ARCHIVO_INVALIDO')
  }

  if (!tipo || !FORMATOS.has(tipo.mime)) {
    throw errorSeguro('FORMATO_NO_PERMITIDO')
  }

  try {
    const imagen = sharp(bytes, {
      limitInputPixels: MAX_PIXELES,
      failOn: 'error',
      animated: false
    })

    const meta = await imagen.metadata()

    if (
      !meta.width || !meta.height ||
      meta.width * meta.height > MAX_PIXELES ||
      (meta.pages || 1) > 1
    ) {
      throw errorSeguro('DIMENSIONES_INVALIDAS')
    }

    // Decodificar y volver a codificar: no se reenvía el archivo original
    // ni sus metadatos EXIF/ICC/XMP. No se escribe nada en disco.
    const resultado = await imagen
      .rotate()
      .resize(MAX_LADO, MAX_LADO, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 92, mozjpeg: true })
      .timeout({ seconds: 5 })
      .toBuffer({ resolveWithObject: true })

    if (!resultado.data.length || resultado.data.length > MAX_BYTES) {
      throw errorSeguro('SALIDA_INVALIDA')
    }

    return {
      buffer: resultado.data,
      ancho: resultado.info.width,
      alto: resultado.info.height
    }
  } catch (error) {
    if (error?.gpuCode) throw error
    throw errorSeguro('IMAGEN_DANADA_O_NO_COMPATIBLE')
  }
}

async function descargarImagen(valor) {
  const url = validarURL(valor)

  const respuesta = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: TIMEOUT,
    signal: AbortSignal.timeout(12000),
    maxContentLength: MAX_BYTES,
    maxBodyLength: MAX_BYTES,
    maxRedirects: 0,
    proxy: false,
    decompress: false,
    headers: {
      Accept: 'image/jpeg, image/png, image/webp',
      'Accept-Encoding': 'identity'
    }
  })

  const encoding = String(respuesta.headers?.['content-encoding'] || '').toLowerCase()
  const longitud = Number(respuesta.headers?.['content-length'])

  if ((encoding && encoding !== 'identity') || longitud > MAX_BYTES) {
    throw errorSeguro('RESPUESTA_NO_PERMITIDA')
  }

  return validarImagen(Buffer.from(respuesta.data))
}

async function reaccionar(m, emoji) {
  try { await m.react?.(emoji) } catch {}
}

const handler = async (m, { conn, args, text, groupMetadata }) => {
  if (!conn || !m.chat) return

  if (!(await esOwner(m, conn, groupMetadata))) {
    return m.reply('🚫 *Acceso denegado.*\nEste comando es exclusivo para los owners del bot.')
  }

  const objetivo = obtenerObjetivo(m, args, text)

  if (!objetivo) {
    return m.reply(
      '🖼️ *GPU · FOTO DE PERFIL*\n\n' +
      '• .gpu @usuario\n' +
      '• .gpu +59899123456\n' +
      '• Respondé un mensaje con .gpu'
    )
  }

  const target = objetivo.id

  if (!target) {
    return m.reply('⚠️ Usuario o número inválido. Incluí el código de país.')
  }

  if ((memoria.pausas.get(conn) || 0) > Date.now()) {
    return m.reply('⏳ WhatsApp limitó las consultas. Probá en un momento.')
  }

  let cola = memoria.colas.get(conn)

  if (!cola) {
    cola = new PQueue({ concurrency: 2, intervalCap: 2, interval: 1000 })
    memoria.colas.set(conn, cola)
  }

  let activas = memoria.activas.get(conn)

  if (!activas) {
    activas = new Set()
    memoria.activas.set(conn, activas)
  }

  if (activas.has(target)) {
    return reaccionar(m, '⏳')
  }

  if (cola.size + cola.pending >= MAX_COLA) {
    return m.reply('⏳ Hay varias consultas en curso. Probá en unos segundos.')
  }

  activas.add(target)

  try {
    return await cola.add(async () => {
      if ((memoria.pausas.get(conn) || 0) > Date.now()) {
        return m.reply('⏳ WhatsApp limitó las consultas. Probá en un momento.')
      }

      // Revisar también los permisos al comenzar una tarea en espera.
      if (!(await esOwner(m, conn, groupMetadata))) {
        return m.reply('🚫 *Acceso denegado.*')
      }

      if ((memoria.pausas.get(conn) || 0) > Date.now()) {
        return m.reply('⏳ WhatsApp limitó las consultas. Probá en un momento.')
      }

      return procesar(m, conn, target)
    })
  } finally {
    activas.delete(target)
  }
}

async function procesar(m, conn, target) {
  const etiqueta = '@' + target.split('@')[0]

  let etapa = 'consultar'

  try {
    await reaccionar(m, '🖼️')
    const foto = await obtenerFoto(conn, target)

    if (!foto) {
      etapa = 'enviar aviso'
      await reaccionar(m, '❌')
      return await conn.sendMessage(m.chat, {
        text: '🖼️ *FOTO DE PERFIL*\n\n👤 ' + etiqueta +
          '\n🔒 No hay una foto disponible para el bot.',
        mentions: [target]
      })
    }

    etapa = 'validar foto'
    const imagen = await descargarImagen(foto.url)

    etapa = 'enviar foto'

    await conn.sendMessage(m.chat, {
      image: imagen.buffer,
      caption: '╭─〔 🖼️ *FOTO DE PERFIL* 〕\n' +
        '│ 👤 ' + etiqueta + '\n' +
        '│ 📸 ' + foto.calidad + ' · ' + imagen.ancho + '×' + imagen.alto + '\n' +
        '╰─────────────────',
      mentions: [target]
    })

    await reaccionar(m, '📸')
  } catch (error) {
    const info = errorInfo(error)

    // Diagnóstico sin números, enlaces ni datos privados.
    console.warn('[GPU V2.1] Error al ' + etapa + ' | estado:', info.status || error?.gpuCode || 'sin código')

    if (info.limitado) {
      memoria.pausas.set(conn, Date.now() + PAUSA_429)
    }

    await reaccionar(m, '❌')

    if (info.limitado) {
      return m.reply('⏳ WhatsApp limitó las consultas. Probá más tarde.')
    }

    if (info.privado && ['consultar', 'validar foto'].includes(etapa)) {
      return conn.sendMessage(m.chat, {
        text: '🔒 ' + etiqueta + '\nSu foto no está disponible para el bot.',
        mentions: [target]
      })
    }

    if (error?.gpuCode) {
      return m.reply('🛡️ No pude enviar la foto porque no superó el control de seguridad.')
    }

    return m.reply('⚠️ No pude obtener o enviar la foto. Probá nuevamente más tarde.')
  }
}

handler.command = /^gpu$/i
handler.tags = ['owner', 'tools']
handler.help = ['gpu @usuario', 'gpu número', 'gpu respondiendo mensaje']

export default handler
