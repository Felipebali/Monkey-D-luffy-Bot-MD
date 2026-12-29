// 📂 plugins/_insignias.js
// 🏅 INSIGNIAS V2.0 — COLECCIÓN PERSONAL
// Node.js 24 · ESM · PERFIL ULTRA V4.1
// Los avisos, comandos y reglas de insignias viven aquí.
// No crea otra base de datos ni otro mutex: usa el servicio de _perfil.js.

const SERVICE = Symbol.for('whatsapp-bot.perfil.insignias.v1')
const COMMANDS = ['insignias', 'otorgar', 'quitar', 'clearinsignias']
const MUTATIONS = new Set(['otorgar', 'quitar', 'clearinsignias'])

const CONFIG = Object.freeze({
    maxInsignias: 30,
    maxCaracteres: 100,
    maxBytes: 800,
    maxPagina: 3500
})

const segmenter = new Intl.Segmenter('es', { granularity: 'grapheme' })
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key)
const normalizar = value => {
    const raw = String(value ?? '').trim().toLowerCase()
        .replace(/@c\.us$/, '@s.whatsapp.net')
        .replace(/:\d+(?=@)/, '')
    if (/^\+?\d+$/.test(raw)) return raw.replace(/^\+/, '') + '@s.whatsapp.net'
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(raw) ? raw : ''
}

// No eliminar ZWJ, selectores de variación ni tonos de piel de los emojis.
// Quitar controles que pueden deformar una respuesta o introducir saltos.
const limpiar = value => String(value ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/gu, ' ').trim()

const clave = value => limpiar(value).normalize('NFKC')
    .replace(/[\uFE0E\uFE0F]/g, '')
    .toLocaleLowerCase('es')

function textoVisible(value) {
    const str = limpiar(value)
    if (str.length <= 350) return str || 'Insignia sin nombre'
    const parts = []
    let length = 0
    for (const { segment } of segmenter.segment(str)) {
        if (length + segment.length > 340) break
        parts.push(segment)
        length += segment.length
    }
    return parts.join('') + '…'
}

// ────────────────────────────────────────────────────────────
// IDENTIDAD: utilizar únicamente alias que el núcleo del perfil verificó.
// ────────────────────────────────────────────────────────────

function identidades(conn, id) {
    const ids = new Set([normalizar(id)].filter(Boolean))
    for (const principal of ids) {
        for (const ref of conn.profileAliases?.get(principal) || []) {
            const alias = normalizar(ref)
            if (alias) ids.add(alias)
        }
        if (typeof conn.socialExpand === 'function') {
            for (const ref of conn.socialExpand([...ids])) {
                const alias = normalizar(ref)
                if (alias) ids.add(alias)
            }
        }
        const lista = [...ids]
        if (lista.filter(jid => jid.endsWith('@lid')).length > 1 ||
            lista.filter(jid => jid.endsWith('@s.whatsapp.net')).length > 1) {
            throw new Error('Identidades PN/LID contradictorias')
        }
    }
    return ids
}

// Misma prioridad de selección que PERFIL: mención, luego cita.
// Si el mensaje trae referencias a más de una persona, no adivinar.
function mencionesExplicitas(m) {
    let node = m.message || {}
    for (let i = 0; i < 5; i++) {
        const next = node.ephemeralMessage?.message ||
            node.viewOnceMessage?.message || node.viewOnceMessageV2?.message ||
            node.viewOnceMessageV2Extension?.message || node.documentWithCaptionMessage?.message
        if (!next) break
        node = next
    }
    const contexts = [m.msg?.contextInfo, node.extendedTextMessage?.contextInfo,
        node.imageMessage?.contextInfo, node.videoMessage?.contextInfo,
        node.documentMessage?.contextInfo, m.contextInfo]
    return [...new Set([
        ...(Array.isArray(m.mentionedJid) ? m.mentionedJid : []),
        ...(Array.isArray(m.mentions) ? m.mentions : []),
        ...contexts.flatMap(ctx => Array.isArray(ctx?.mentionedJid) ? ctx.mentionedJid : [])
    ].map(normalizar).filter(Boolean))]
}

function retirarMencion(text, ids) {
    // Quitar solamente el @ de la persona seleccionada, no cualquier número.
    const visibles = new Set([...ids].map(jid => jid.split('@')[0]))
    const str = String(text || '').replace(/@([0-9]+)(?::\d+)?(?:@(?:s\.whatsapp\.net|c\.us|lid))?(?![\d@])/gi,
        (match, number) => visibles.has(number) ? ' ' : match)
    return limpiar(str)
}

// Unificar la colección de filas realmente vinculadas, sin tocar biografía,
// cumpleaños, privacidad ni otros datos. Sólo se escribe en una mutación exitosa.
// La posición original del registro preferido por PERFIL tiene prioridad.
function coleccion(ctx, data, target) {
    const { conn, profileKey, badgesOf } = ctx
    const key = profileKey(data, target, conn)
    if (!key || !normalizar(key)) throw new Error('No pude verificar al usuario')
    const ids = identidades(conn, target)
    const canonical = normalizar(key)
    ids.add(canonical)
    if ([...ids].filter(j => j.endsWith('@lid')).length > 1 ||
        [...ids].filter(j => j.endsWith('@s.whatsapp.net')).length > 1) {
        throw new Error('Identidades PN/LID contradictorias')
    }
    const extras = Object.keys(data).filter(k => k !== key &&
        ids.has(normalizar(k)) && profileKey(data, k, conn) === key)
    const list = badgesOf(data[key])
    const known = new Set(list.map(clave))
    let porSincronizar = false
    for (const alias of extras) {
        const badges = badgesOf(data[alias])
        if (badges.length) porSincronizar = true
        for (const badge of badges) {
            const k = clave(badge)
            if (!known.has(k)) {
                list.push(badge)
                known.add(k)
            }
        }
    }
    return { key, ids, extras, list, porSincronizar }
}

function guardarColeccion(ctx, data, collection, target) {
    const { key, list, extras } = collection
    data[key] = ctx.stamp(data[key] || {})
    data[key].insignias = list
    ctx.rememberProfileAliases(data, key, target, ctx.conn)
    for (const alias of extras) {
        if (own(data, alias) && Array.isArray(data[alias].insignias)) {
            data[alias].insignias = []
        }
    }
}

// ────────────────────────────────────────────────────────────
// PRESENTACIÓN: conservar numeración completa, incluso en varias páginas.
// ────────────────────────────────────────────────────────────

function listaPaginas(list) {
    const pages = []
    let page = []
    let size = 0
    for (let i = 0; i < list.length; i++) {
        const line = `${i + 1}. ${textoVisible(list[i])}`
        if (size + line.length + 1 > CONFIG.maxPagina && page.length) {
            pages.push(page.join('\n'))
            page = []
            size = 0
        }
        page.push(line)
        size += line.length + 1
    }
    if (page.length) pages.push(page.join('\n'))
    return pages.length ? pages : ['Todavía no tiene insignias.']
}

const ocultas = (ctx, data, target) => ctx.effectivePrivacy(data, target, ctx.conn).insignias === true

async function datosFrescos(ctx) {
    const fresh = await ctx.socialIndex()
    ctx.conn.socialExpand = fresh.expand
    const data = fresh.data.get(ctx.PERFIL_FILE)
    if (!data) throw new Error('Perfil no disponible')
    return data
}

async function mostrar(ctx, target, { title, change = '', privada = false, action = false } = {}) {
    const { m, conn, replyMention, tag, mentionId, p } = ctx

    // Leer de nuevo antes de mostrar, también después de guardar.
    let data
    let collection
    try {
        data = await datosFrescos(ctx)
        if (privada || ocultas(ctx, data, target)) {
            return replyMention(conn, m, action
                ? `${title}\n\n🔒 Las insignias de esta persona son privadas.`
                : '🔒 *Insignias privadas*\n\nEsta persona eligió mantenerlas en privado.')
        }
        collection = coleccion(ctx, data, target)
    } catch (error) {
        if (action) return replyMention(conn, m,
            `${title}\n\n🔒 No pude verificar la privacidad de la lista actualizada.`)
        throw error
    }

    const { list, porSincronizar } = collection
    const mention = mentionId(target, conn)
    const pages = listaPaginas(list)
    for (let i = 0; i < pages.length; i++) {
        // Una lista multipartes nunca debe seguir publicándose si cambió la privacidad.
        if (i > 0) {
            const latest = await datosFrescos(ctx)
            if (ocultas(ctx, latest, target)) return
            const now = coleccion(ctx, latest, target)
            if (JSON.stringify(now.list) !== JSON.stringify(list)) {
                return replyMention(conn, m, `ℹ️ La colección cambió. Consultá de nuevo con *${p}insignias*.`)
            }
        }
        const parts = [
            `*${title.replace(/\*/g, '')}*${pages.length > 1 ? ' · ' + (i + 1) + '/' + pages.length : ''}`,
            `👤 ${tag(mention)}`,
            ...(change && i === 0 ? ['', change] : []),
            '',
            '───────────────',
            i === 0 && action ? '*Colección actualizada*' : '*Colección*',
            pages[i],
            '───────────────',
            `🏅 Total: *${list.length}*`,
            ...(porSincronizar && i === pages.length - 1 ? ['', '_Se sincronizará con el perfil al modificar la colección._'] : [])
        ]
        await replyMention(conn, m, parts.join('\n'), [mention])
    }
}

// ────────────────────────────────────────────────────────────
// COMANDOS
// ────────────────────────────────────────────────────────────

async function ejecutarInsignias(ctx) {
    const { m, extra, conn, cmd, text, p, perfiles, selected, target,
        PERFIL_FILE, ownerAllowed, replyMention, badgesOf, saveJSON } = ctx

    const reply = message => replyMention(conn, m, message)
    if (MUTATIONS.has(cmd) && !ownerAllowed(m, conn, extra)) {
        return reply('🔒 Solo los dueños pueden administrar insignias.')
    }

    if (cmd === 'clearinsignias') {
        if (String(text).trim().toLowerCase() !== 'confirmar') {
            return reply(`⚠️ *Limpiar insignias*\n\nSe eliminarán todas las insignias registradas. Los perfiles y demás datos quedarán intactos.\n\nConfirmá con *${p}clearinsignias confirmar*.`)
        }

        let total = 0
        let afectados = 0
        for (const profile of Object.values(perfiles)) {
            if (!profile || typeof profile !== 'object' || Array.isArray(profile)) continue
            const list = badgesOf(profile)
            if (!list.length) continue
            total += list.length
            afectados++
            profile.insignias = []
        }
        if (!total) return reply('🏅 No hay insignias para eliminar.')
        await saveJSON(PERFIL_FILE, perfiles)
        return reply(`🧹 *Insignias eliminadas*\n\n🏅 Total: ${total}\n👥 Registros actualizados: ${afectados}\n\n_Los demás datos permanecen intactos._`)
    }

    if (MUTATIONS.has(cmd) && !selected) {
        const example = cmd === 'otorgar' ? '🏆 Mejor administrador' : '1'
        return reply(`👤 Mencioná a una persona o citá su mensaje.\n\n*${p}${cmd} @usuario ${example}*\nO citá su mensaje y escribí *${p}${cmd} ${example}*.`)
    }

    const who = selected || target
    if (!who) return reply('❕ No pude identificar a la persona.')
    const collection = coleccion(ctx, perfiles, who)
    const { ids, list } = collection
    if (mencionesExplicitas(m).some(jid => !ids.has(jid))) {
        return reply('⚠️ Elegí una sola persona. No se modificó ninguna insignia.')
    }
    const content = retirarMencion(text, ids)
    if (cmd === 'insignias') {
        if (content) return reply(`🏅 Consultá con *${p}insignias*, mencioná a alguien o citá su mensaje.`)
        if (ocultas(ctx, perfiles, who)) {
            return reply('🔒 *Insignias privadas*\n\nEsta persona eligió mantenerlas en privado.')
        }
        return mostrar(ctx, who, { title: '🏅 Insignias' })
    }

    const privada = ocultas(ctx, perfiles, who)

    if (cmd === 'otorgar') {
        const letras = [...segmenter.segment(content)].length
        if (!content || !/[\p{L}\p{N}\p{S}\p{P}]/u.test(content) ||
            letras > CONFIG.maxCaracteres || Buffer.byteLength(content, 'utf8') > CONFIG.maxBytes) {
            return reply(`🏅 Escribí el nombre de la insignia (hasta ${CONFIG.maxCaracteres} caracteres visibles).\n\nEjemplo: *${p}otorgar 🏆 Mejor administrador @usuario*.`)
        }
        if (/@\d{5,}/.test(content)) {
            return reply('⚠️ Hay una mención que no pude verificar. Citá o mencioná solo a la persona elegida.')
        }
        if (list.some(badge => clave(badge) === clave(content))) {
            return reply(privada ? 'ℹ️ No se agregó otra insignia.' : '🏅 Esta persona ya tiene esa insignia.')
        }
        if (list.length >= CONFIG.maxInsignias) {
            return reply(privada ? 'ℹ️ No se agregó otra insignia.' : `🏅 Esta colección alcanzó el máximo de ${CONFIG.maxInsignias} insignias.`)
        }

        list.push(content)
        guardarColeccion(ctx, perfiles, collection, who)
        await saveJSON(PERFIL_FILE, perfiles)
        return mostrar(ctx, who, {
            title: '✨ Insignia otorgada',
            change: `+ ${textoVisible(content)}`,
            privada,
            action: true
        })
    }

    if (cmd === 'quitar') {
        // Nunca interpretar 1e1, +1, decimales o números de teléfono como índices.
        const number = /^[1-9]\d*$/.test(content) ? Number(content) : NaN
        if (!Number.isSafeInteger(number) || number > list.length) {
            if (privada) return reply('🔒 Indicá un número de insignia válido. La colección es privada.')
            if (!list.length) return reply('🏅 Esta persona todavía no tiene insignias.')
            return mostrar(ctx, who, {
                title: '🗑️ Elegí una insignia',
                change: `Usá *${p}quitar número* citando o mencionando a la persona.`
            })
        }
        const [removed] = list.splice(number - 1, 1)
        guardarColeccion(ctx, perfiles, collection, who)
        await saveJSON(PERFIL_FILE, perfiles)
        return mostrar(ctx, who, {
            title: '🗑️ Insignia retirada',
            change: `− ${textoVisible(removed)}`,
            privada,
            action: true
        })
    }
}

const handler = async (m, extra = {}) => {
    const command = String(extra.command || '').replace(/^[.!#/]/, '').trim().toLowerCase()
    if (!COMMANDS.includes(command) || !extra.conn?.sendMessage) return

    // La instancia activa se resuelve en cada llamada; funciona tras recargar
    // cualquiera de los dos archivos sin importar el orden de carga.
    const providers = [...new Set(Object.values(global.plugins || {}).filter(
        plugin => typeof plugin === 'function' &&
            !plugin.disabled && typeof plugin[SERVICE] === 'function'
    ))]

    if (providers.length !== 1) {
        return extra.conn.sendMessage(m.chat, {
            text: '⚠️ Las insignias no están disponibles. Verificá que PERFIL ULTRA V4.1 esté instalado y habilitado una sola vez.'
        }, { quoted: m })
    }
    return providers[0][SERVICE](m, extra, {
        mutation: MUTATIONS.has(command),
        execute: ejecutarInsignias
    })
}

handler.help = COMMANDS
handler.tags = ['perfil', 'owner']
handler.command = /^(insignias|otorgar|quitar|clearinsignias)$/i

export default handler
