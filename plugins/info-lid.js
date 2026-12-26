// 📂 plugins/id-lid-owner.js
// 🧠 ID / LID V2.0 — GLOBAL IDENTITY
// WHATSAPP-BOT · Node.js 24 · Baileys ESM
// .id [@usuario | número | JID | LID] | .lid [usuario]
// Solo owners configurados. Sin cambios en la lista negra.

import { parsePhoneNumberFromString } from 'libphonenumber-js'
import PQueue from 'p-queue'
import { LRUCache } from 'lru-cache'

const GRUPOS = [
    '120363416936369807@g.us',
    '120363411879032168@g.us',
    '120363431552029002@g.us',
    '120363414746978056@g.us',
    '120363433317962849@g.us',
    '120363415358827674@g.us'
]

const CONFIG = {
    metadataTimeout: 8000,
    mapaTimeout: 4000,
    intervalo: 750,
    pausa429: 15 * 60 * 1000,
    maxCola: 6,
    maxTexto: 3500
}

const KEY = Symbol.for('whatsapp-bot.id-lid.v2')
if (!(globalThis[KEY] instanceof WeakMap)) globalThis[KEY] = new WeakMap()
const memorias = globalThis[KEY]

function memoria(conn) {
    let estado = memorias.get(conn)
    if (!estado) {
        estado = {
            cola: new PQueue({ concurrency: 1 }),
            pendientes: new Set(),
            // Solo para la comprobación del remitente si el handler no
            // entrega metadatos. No almacena identidades en disco.
            authMeta: new LRUCache({ max: GRUPOS.length, ttl: 15000 }),
            authCola: new PQueue({ concurrency: 1, intervalCap: 1, interval: 750 }),
            pausa: 0
        }
        memorias.set(conn, estado)
    }
    return estado
}

const grupo = chat => /^\d+(?:-\d+)?@g\.us$/.test(String(chat || ''))
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const esPN = id => String(id).endsWith('@s.whatsapp.net')
const esLID = id => String(id).endsWith('@lid')

// Nunca transformar los dígitos de un LID en un número telefónico.
function normalizar(valor, dominio = '') {
    if (typeof valor === 'number' && !Number.isSafeInteger(valor)) return ''
    if (typeof valor !== 'string' && typeof valor !== 'number') return ''

    let id = String(valor).trim().toLowerCase()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (dominio && /^\+?\d+$/.test(id)) {
        id = id.replace(/^\+/, '') + '@' + dominio
    }

    if (!/^\d{1,25}@(lid|s\.whatsapp\.net)$/.test(id)) return ''
    if (dominio && !id.endsWith('@' + dominio)) return ''
    return id
}

function ids(...valores) {
    return [...new Set(valores.flat(Infinity).map(v => normalizar(v)).filter(Boolean))]
}

function idsPersona(p) {
    if (!p) return []
    return ids(
        p.id, p.jid,
        normalizar(p.lid, 'lid'),
        normalizar(p.phoneNumber, 's.whatsapp.net'),
        normalizar(p.pn, 's.whatsapp.net')
    )
}

function coherentes(refs) {
    return refs.length > 0 &&
        refs.filter(esPN).length <= 1 &&
        refs.filter(esLID).length <= 1
}

const coincide = (a, b) => a.some(id => b.includes(id))

function comprobar(refs) {
    if (!coherentes(refs)) throw Error('IDENTIDAD_CONTRADICTORIA')
    return refs
}

function limpio(valor, defecto = 'Sin nombre') {
    return String(valor || defecto)
        .replace(/[\x00-\x1f\u202A-\u202E\u2066-\u2069*_~`]/g, ' ')
        .trim().slice(0, 90) || defecto
}

function rate(error) {
    const status = Number(error?.output?.statusCode || error?.statusCode || error?.status)
    return status === 429 ||
        /rate[-_ ]?overlimit|rate limit|too many requests|\b429\b/i.test(String(error?.message || ''))
}

function marcarPausa(estado) {
    estado.pausa = Math.max(estado.pausa, Date.now() + CONFIG.pausa429)
}

async function timeout(fn, ms) {
    let timer
    try {
        return await Promise.race([
            Promise.resolve().then(fn),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(Error('TIEMPO_AGOTADO')), ms)
            })
        ])
    } finally {
        clearTimeout(timer)
    }
}

// ============================================================
// 🛡️ OWNER: identidad real, sin comparar últimos 8 dígitos.
// ============================================================

function propietarios() {
    const lista = Array.isArray(global.owner) ? global.owner : [global.owner]
    return new Set(lista.flatMap(entry => {
        const valor = Array.isArray(entry) ? entry[0] : entry
        if (valor && typeof valor === 'object') {
            return ids(idsPersona(valor), normalizar(valor.number, 's.whatsapp.net'))
        }
        const raw = String(valor ?? '').trim()
        const telefono = /^\+?[\d\s().-]+$/.test(raw)
            ? normalizar(raw.replace(/\D/g, ''), 's.whatsapp.net')
            : ''
        return ids(normalizar(valor), telefono)
    }))
}

function idsAutor(m, conn) {
    const key = m.key || {}
    if (key.fromMe === true) return idsPersona(conn.user)

    const esGrupo = grupo(m.chat || key.remoteJid)
    const principal = normalizar(esGrupo ? key.participant : key.remoteJid)
    const alt = normalizar(esGrupo ? key.participantAlt : key.remoteJidAlt)

    return ids(principal || normalizar(m.sender), alt)
}

function buscarParticipante(meta, refs) {
    const encontrados = (Array.isArray(meta?.participants) ? meta.participants : [])
        .filter(p => coincide(idsPersona(p), refs))

    if (encontrados.length > 1) throw Error('IDENTIDAD_CONTRADICTORIA')
    const participante = encontrados[0] || null
    if (participante) comprobar(ids(refs, idsPersona(participante)))
    return participante
}

async function mapear(conn, refs, estado) {
    if (refs.length !== 1 || estado.pausa > Date.now()) return refs
    const mapping = conn.signalRepository?.lidMapping
    const origen = refs[0]
    const metodo = esLID(origen) ? mapping?.getPNForLID : mapping?.getLIDForPN
    if (typeof metodo !== 'function') return refs

    try {
        const valor = await timeout(() => metodo.call(mapping, origen), CONFIG.mapaTimeout)
        const alias = normalizar(valor, esLID(origen) ? 's.whatsapp.net' : 'lid')
        return alias ? comprobar(ids(refs, alias)) : refs
    } catch (error) {
        if (rate(error)) marcarPausa(estado)
        if (error?.message === 'IDENTIDAD_CONTRADICTORIA') throw error
        return refs
    }
}

async function esOwner(m, conn, meta, estado) {
    const owners = propietarios()
    let refs = idsAutor(m, conn)

    if (!owners.size || !coherentes(refs)) return false

    try {
        const p = buscarParticipante(meta, refs)
        if (p) refs = comprobar(ids(refs, idsPersona(p)))
        if (refs.some(ref => owners.has(ref))) return true

        // Solo intentar resolver el propio remitente, no otros miembros.
        if (refs.length === 1 &&
            (esLID(refs[0]) || [...owners].some(esLID))) {
            // Si el dispatcher no proporcionó metadata, intentar solo
            // el grupo actual (si está en la lista autorizada), con una
            // caché breve y una cola que evita consultas duplicadas.
            if (!Array.isArray(meta?.participants) &&
                GRUPOS.includes(m.chat) && estado.pausa <= Date.now()) {
                let consulta = estado.authMeta.get(m.chat)
                if (!consulta) {
                    if (estado.authCola.size + estado.authCola.pending >= GRUPOS.length) return false
                    consulta = estado.authCola.add(() => metadata(conn, m.chat, estado))
                    estado.authMeta.set(m.chat, consulta)
                }
                meta = await consulta
                const autor = buscarParticipante(meta, refs)
                if (autor) refs = comprobar(ids(refs, idsPersona(autor)))
                if (refs.some(ref => owners.has(ref))) return true
            }

            refs = await mapear(conn, refs, estado)
            const encontrado = buscarParticipante(meta, refs)
            if (encontrado) refs = comprobar(ids(refs, idsPersona(encontrado)))
            return refs.some(ref => owners.has(ref))
        }

        return false
    } catch {
        return false
    }
}

// ============================================================
// 🎯 SELECCIÓN: cita, mención, número o identificador literal.
// ============================================================

function objetivo(m, conn, text, args, command) {
    const quoted = m.quoted

    if (quoted) {
        const citado = quoted.key?.fromMe === true
            ? idsPersona(conn.user)[0]
            : normalizar(quoted.key?.participant) ||
              normalizar(quoted.sender) ||
              normalizar(quoted.participant)
        if (citado) return { id: citado }
    }

    const mencionado = m.mentionedJid?.[0] ||
        m.msg?.contextInfo?.mentionedJid?.[0]

    if (mencionado) return { id: normalizar(mencionado) }

    const entrada = String(
        text || (Array.isArray(args) ? args.join(' ') : '') ||
        String(m.text || '').replace(/^[.!/#]?\s*(id|lid)(?=\s|$)/i, '')
    ).trim()

    if (!entrada) return null
    if (entrada.length > 80) return { id: '' }

    const literal = normalizar(entrada)
    if (literal) return { id: literal }

    if (!/^\+?[\d\s().-]+$/.test(entrada)) return { id: '' }
    const numero = entrada.replace(/\D/g, '')
    const phone = parsePhoneNumberFromString('+' + numero, { extract: false })
    return { id: phone?.isPossible() ? phone.number.slice(1) + '@s.whatsapp.net' : '' }
}

// ============================================================
// 🔎 METADATOS Y RESOLUCIÓN ENTRE LOS SEIS GRUPOS
// ============================================================

async function metadata(conn, chat, estado) {
    if (estado.pausa > Date.now()) return null
    try {
        const meta = await timeout(() => conn.groupMetadata(chat), CONFIG.metadataTimeout)
        return Array.isArray(meta?.participants) ? meta : null
    } catch (error) {
        if (rate(error)) marcarPausa(estado)
        console.warn('[ID/LID] No se pudo consultar un grupo.')
        return null
    }
}

async function revisarGrupos(conn, estado) {
    const grupos = GRUPOS.map(chat => ({ chat, meta: null, intentado: false }))
    for (const item of grupos) {
        if (estado.pausa > Date.now()) break
        item.intentado = true
        item.meta = await metadata(conn, item.chat, estado)
        if (estado.pausa > Date.now()) break
        if (item !== grupos[grupos.length - 1]) await sleep(CONFIG.intervalo)
    }
    return grupos
}

// Se permite combinar PN/LID únicamente si una relación confirmada los une.
// Recorrer dos veces por si un grupo posterior proporciona el alias que
// permite reconocer al usuario en un grupo anterior.
function integrarGrupos(grupos, inicial) {
    let refs = comprobar(ids(inicial))
    let cambio = true

    while (cambio) {
        cambio = false
        for (const g of grupos) {
            if (!g.meta) continue
            const participante = buscarParticipante(g.meta, refs)
            if (!participante) continue
            const nuevos = comprobar(ids(refs, idsPersona(participante)))
            if (nuevos.length > refs.length) cambio = true
            refs = nuevos
        }
    }

    return refs
}

async function identidadGlobal(conn, inicial, estado, grupos) {
    let refs = integrarGrupos(grupos, [inicial])
    let fuente = refs.length === 2 ? 'Metadatos de los grupos' : 'Identificador consultado'

    // Misma estrategia de PN/LID que la lista negra. No recorrer las
    // identidades de otros usuarios haciendo peticiones de red.
    if (refs.length === 1) {
        const nuevos = await mapear(conn, refs, estado)
        if (nuevos.length > refs.length) fuente = 'Mapeo PN/LID de Baileys'
        refs = integrarGrupos(grupos, nuevos)
    }

    const encontrados = []
    for (const g of grupos) {
        if (!g.meta) continue
        const participante = buscarParticipante(g.meta, refs)
        if (participante) {
            encontrados.push({ chat: g.chat, nombre: limpio(g.meta.subject), participante })
        }
    }

    if (encontrados.length && fuente === 'Identificador consultado') fuente = 'Metadatos de los grupos'

    let nombre = encontrados.map(g =>
        g.participante.name || g.participante.notify || g.participante.verifiedName
    ).find(Boolean)

    if (!nombre && encontrados.length && typeof conn.getName === 'function' && estado.pausa <= Date.now()) {
        try {
            nombre = await timeout(() => conn.getName(refs.find(esPN) || inicial), 2000)
        } catch (error) {
            if (rate(error)) marcarPausa(estado)
        }
    }

    return { refs, fuente, nombre: limpio(nombre, 'Usuario'), encontrados, grupos }
}

// ============================================================
// 📝 PRESENTACIÓN
// ============================================================

function numeroVisible(pn) {
    if (!pn) return 'No disponible'
    const numero = pn.split('@')[0]
    try {
        const phone = parsePhoneNumberFromString('+' + numero)
        return phone?.isPossible() ? phone.formatInternational() : '+' + numero
    } catch {
        return '+' + numero
    }
}

function rol(p) {
    if (p?.admin === 'superadmin' || p?.isSuperAdmin === true) return 'Creador del grupo'
    if (p?.admin === 'admin' || p?.admin === true || p?.isAdmin === true) return 'Administrador'
    return 'Miembro'
}

function formatoIdentidad(data) {
    const pn = data.refs.find(esPN)
    const lid = data.refs.find(esLID)
    const revisados = data.grupos.filter(g => g.meta).length
    const lineas = [
        '╭─〔 🆔 *IDENTIDAD DEL USUARIO* 〕',
        '│ 👤 ' + data.nombre,
        '│ 📞 ' + numeroVisible(pn),
        '│ 🔹 *PN:* ' + (pn ? '`' + pn + '`' : 'No disponible'),
        '│ 🪪 *LID:* ' + (lid ? '`' + lid + '`' : 'No disponible'),
        '│ 🔎 Fuente: ' + data.fuente,
        '╰────────────────────',
        '',
        '📋 *BÚSQUEDA GLOBAL*',
        `👥 Grupos revisados: ${revisados}/${GRUPOS.length}`,
        `📍 Coincidencias confirmadas: ${data.encontrados.length}`
    ]

    for (const [i, g] of data.encontrados.entries()) {
        lineas.push('', `🟢 *${i + 1}. ${g.nombre}*`,
            '`' + g.chat + '`', '🏷️ ' + rol(g.participante))
    }

    if (!data.encontrados.length) {
        lineas.push('', '⚠️ No se confirmó su presencia en los grupos revisados.')
    }

    const noConsultados = data.grupos.filter(g => !g.meta)
    if (noConsultados.length) {
        lineas.push('', '⚪ *Grupos no verificados:*',
            ...noConsultados.map(g => '• `' + g.chat + '`'))
    }

    if (data.refs.length !== 2) {
        lineas.push('', 'ℹ️ WhatsApp no proporcionó la relación PN/LID completa. No se inventaron identificadores.')
    } else {
        lineas.push('', '✅ Relación PN/LID disponible.')
    }

    return lineas.join('\n')
}

async function enviar(conn, m, mensaje) {
    return conn.sendMessage(m.chat, { text: mensaje })
}

async function listarGrupo(conn, m, meta) {
    const miembros = meta?.participants || []
    if (!miembros.length) return enviar(conn, m, '⚠️ No se pudieron obtener los participantes.')

    let conLid = 0, conPN = 0
    const filas = miembros.map((p, i) => {
        const refs = idsPersona(p)
        if (!coherentes(refs)) return `${i + 1}. Identidad sin confirmar · ${rol(p)}`

        const pn = refs.find(esPN)
        const lid = refs.find(esLID)
        if (pn) conPN++
        if (lid) conLid++

        return [
            `${i + 1}. ${rol(p)}`,
            'PN: ' + (pn || 'No disponible'),
            'LID: ' + (lid || 'No disponible')
        ].join('\n')
    })

    const cabecera = [
        '📋 *IDENTIDADES DEL GRUPO*',
        '👥 ' + limpio(meta.subject),
        '🆔 `' + m.chat + '`',
        `Total: ${miembros.length} | PN: ${conPN} | LID: ${conLid}`,
        'Solo datos disponibles en los metadatos.'
    ].join('\n')
    const cuerpo = cabecera + '\n\n' + filas.join('\n\n')

    if (cuerpo.length <= CONFIG.maxTexto) return enviar(conn, m, cuerpo)

    // Una sola entrega, sin spam de mensajes ni archivos en disco.
    return conn.sendMessage(m.chat, {
        document: Buffer.from(cuerpo, 'utf8'),
        mimetype: 'text/plain',
        fileName: 'identidades-grupo.txt',
        caption: cabecera
    })
}

// ============================================================
// ⚙️ ÚNICO HANDLER: ambos comandos se cargan correctamente.
// ============================================================

const handler = async (m, { conn, command, text, args, groupMetadata } = {}) => {
    if (!conn || !m.chat) return
    const cmd = String(command || '').toLowerCase()
    if (!['id', 'lid'].includes(cmd)) return

    const estado = memoria(conn)

    if (!(await esOwner(m, conn, groupMetadata, estado))) {
        return enviar(conn, m, '🔒 *Acceso denegado.* Identidad de owner no verificada.')
    }

    const esGrupo = grupo(m.chat)
    if (cmd === 'lid' && !esGrupo) {
        return enviar(conn, m, '⚠️ El comando .lid funciona en grupos.')
    }

    const target = objetivo(m, conn, text, args, cmd)

    if (target && !target.id) {
        return enviar(conn, m, '⚠️ Número o identificador inválido.\nEjemplo: .id +59899123456')
    }

    if (estado.pausa > Date.now()) {
        return enviar(conn, m, '⏳ WhatsApp limitó las consultas. Probá más tarde.')
    }

    const clave = target?.id ? 'buscar:' + target.id : cmd + ':' + m.chat
    if (estado.pendientes.has(clave)) return enviar(conn, m, '⏳ Esa consulta ya está en curso.')
    if (estado.cola.size + estado.cola.pending >= CONFIG.maxCola) {
        return enviar(conn, m, '⏳ Hay varias consultas en espera. Probá más tarde.')
    }

    estado.pendientes.add(clave)
    try {
        await estado.cola.add(async () => {
            if (!(await esOwner(m, conn, groupMetadata, estado))) {
                return enviar(conn, m, '🔒 Acceso denegado.')
            }
            if (estado.pausa > Date.now()) {
                return enviar(conn, m, '⏳ WhatsApp limitó las consultas. Probá más tarde.')
            }

            if (target?.id) {
                try {
                    await m.react?.('🔎')
                } catch {}
                const grupos = await revisarGrupos(conn, estado)
                try {
                    const data = await identidadGlobal(conn, target.id, estado, grupos)
                    await enviar(conn, m, formatoIdentidad(data))
                    try { await m.react?.(data.refs.length === 2 ? '✅' : '⚠️') } catch {}
                } catch (error) {
                    if (error.message === 'IDENTIDAD_CONTRADICTORIA') {
                        return enviar(conn, m, '⚠️ Los datos PN/LID son contradictorios. No se confirmó ninguna equivalencia.')
                    }
                    throw error
                }
                return
            }

            if (!esGrupo) {
                return enviar(conn, m, '🆔 *ID / LID*\n• .id +59899123456\n• .id @usuario\n• Respondé un mensaje con .id')
            }

            const meta = Array.isArray(groupMetadata?.participants)
                ? groupMetadata
                : await metadata(conn, m.chat, estado)

            if (cmd === 'lid') return listarGrupo(conn, m, meta)

            return enviar(conn, m, [
                '╭─〔 👥 *ID DEL GRUPO* 〕',
                '│ 🏢 ' + limpio(meta?.subject),
                '│ 🆔 `' + m.chat + '`',
                '│ 👥 Participantes: ' + (meta?.participants?.length ?? 'Sin verificar'),
                '╰─────────────────'
            ].join('\n'))
        })
    } catch (error) {
        if (rate(error)) marcarPausa(estado)
        console.warn('[ID/LID V2] Consulta no completada.')
        await enviar(conn, m, '⚠️ No se pudo completar la consulta.')
    } finally {
        estado.pendientes.delete(clave)
    }
}

handler.command = /^(id|lid)$/i
handler.help = ['id', 'id @usuario', 'id +número', 'lid']
handler.tags = ['owner', 'info']
// Validación de owners exactos dentro del handler para admitir LID sin
// depender de coincidencias parciales del dispatcher.
export default handler
