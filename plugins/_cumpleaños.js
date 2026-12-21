// 🎂 WHATSAPP-BOT — CUMPLEAÑOS V3.1 — Smart Mentions
// Node.js 24 · Baileys ESM · Sin dependencias adicionales
// .cumple 31/12 | .cumpleaños 31/12 | .cumple | .cumples | .cumple borrar

import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const ARCHIVO = path.resolve('database/cumpleanos.json')
const ZONA = 'America/Montevideo'
const CLAVE = Symbol.for('whatsapp-bot.cumpleanos.v1')
const estado = globalThis[CLAVE] || {
    timer: null, ejecutando: false, conn: null,
    db: null, reintentar: new Map(), recibos: new Map()
}
globalThis[CLAVE] = estado
if (!(estado.recibos instanceof Map)) estado.recibos = new Map()
if (estado.timer) clearInterval(estado.timer)
const instancia = Symbol('cumpleanos')
estado.instancia = instancia

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA, year: 'numeric', month: 'numeric', day: 'numeric'
})
const grupo = jid => typeof jid === 'string' && jid.endsWith('@g.us')
const dos = n => String(n).padStart(2, '0')
const fechaTexto = r => r.dia + ' de ' + MESES[r.mes - 1]
const tag = jid => '@' + jid.split('@')[0]

function hoy() {
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value]))
    return { anio: Number(p.year), mes: Number(p.month), dia: Number(p.day),
        clave: p.year + '-' + dos(p.month) + '-' + dos(p.day) }
}

function fechaValida(d, m) {
    if (!Number.isInteger(d) || !Number.isInteger(m) || d < 1 || m < 1 || m > 12) return false
    return d <= new Date(Date.UTC(2000, m, 0)).getUTCDate()
}

function leerFecha(texto) {
    const match = /^(\d{1,2})[\/\-.](\d{1,2})$/.exec(texto.trim())
    if (!match) return null
    const dia = Number(match[1]), mes = Number(match[2])
    return fechaValida(dia, mes) ? { dia, mes } : null
}

function diaAnual(r, anio) {
    // Nacimientos del 29/02: se celebra el 28/02 en años no bisiestos.
    const max = new Date(Date.UTC(anio, r.mes, 0)).getUTCDate()
    return Date.UTC(anio, r.mes - 1, Math.min(r.dia, max))
}

function faltan(r, h) {
    const desde = Date.UTC(h.anio, h.mes - 1, h.dia)
    let destino = diaAnual(r, h.anio)
    if (destino < desde) destino = diaAnual(r, h.anio + 1)
    return (destino - desde) / 86400000
}

function normalizar(v, dominio) {
    let s = String(v || '').trim().toLowerCase().replace(/:\d+(?=@)/, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')
    if (dominio && /^\+?\d+$/.test(s)) s = s.replace(/^\+/, '') + '@' + dominio
    return /^\d+@(lid|s\.whatsapp\.net)$/.test(s) ? s : ''
}

function ids(...valores) {
    return [...new Set(valores.flat(Infinity).map(x => normalizar(x)).filter(Boolean))]
}
function pids(p) {
    if (typeof p === 'string') return ids(p)
    return ids(p?.id, p?.jid, normalizar(p?.lid, 'lid'),
        normalizar(p?.phoneNumber, 's.whatsapp.net'), normalizar(p?.pn, 's.whatsapp.net'))
}
function compatibles(refs) {
    return refs.length > 0 && refs.filter(x => x.endsWith('@lid')).length <= 1 &&
        refs.filter(x => x.endsWith('@s.whatsapp.net')).length <= 1
}
const coinciden = (a, b) => a.some(x => b.includes(x))

async function identidad(m, conn) {
    const principal = normalizar(m.key?.participant || m.sender)
    if (!principal) return []
    const alternos = ids(m.key?.participantAlt, m.key?.participantPn,
        normalizar(m.key?.participantLid, 'lid'), m.senderAlt, m.senderPn,
        normalizar(m.senderLid, 'lid'))
    let refs = ids(principal, alternos)
    if (!compatibles(refs)) refs = [principal]
    try {
        const meta = await conn.groupMetadata(m.chat)
        const encontrados = (meta?.participants || []).filter(p => coinciden(pids(p), refs))
        if (encontrados.length === 1) {
            const nuevos = ids(refs, pids(encontrados[0]))
            if (compatibles(nuevos)) refs = nuevos
        }
    } catch {}
    // La metadata puede no incluir el número; aprovechar un mapeo auténtico de Baileys.
    if (refs.length === 1) {
        const mapping = conn.signalRepository?.lidMapping
        const esLid = principal.endsWith('@lid')
        const metodo = esLid ? mapping?.getPNForLID : mapping?.getLIDForPN
        if (typeof metodo === 'function') {
            let timer
            try {
                const valor = await Promise.race([
                    Promise.resolve().then(() => metodo.call(mapping, principal)),
                    new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500) })
                ])
                const otros = ids(refs, normalizar(valor, esLid ? 's.whatsapp.net' : 'lid'))
                if (compatibles(otros)) refs = otros
            } catch {} finally { clearTimeout(timer) }
        }
    }
    return refs
}

async function resolverRefs(conn, refs) {
    if (refs.length !== 1) return refs
    const principal = refs[0]
    const lid = principal.endsWith('@lid')
    const mapping = conn.signalRepository?.lidMapping
    const metodo = lid ? mapping?.getPNForLID : mapping?.getLIDForPN
    if (typeof metodo !== 'function') return refs
    let timer
    try {
        const valor = await Promise.race([
            Promise.resolve().then(() => metodo.call(mapping, principal)),
            new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500) })
        ])
        const nuevos = ids(refs, normalizar(valor, lid ? 's.whatsapp.net' : 'lid'))
        return compatibles(nuevos) ? nuevos : refs
    } catch { return refs } finally { clearTimeout(timer) }
}

function participante(meta, refs) {
    const encontrados = (meta?.participants || []).filter(p => coinciden(pids(p), refs))
    if (encontrados.length !== 1) return null
    const p = encontrados[0]
    const combinados = ids(pids(p), refs)
    if (!compatibles(combinados)) return null
    const modo = String(meta.addressingMode || '').toLowerCase()
    const preferido = modo === 'lid' ? pids(p).find(x => x.endsWith('@lid')) :
        modo === 'pn' ? pids(p).find(x => x.endsWith('@s.whatsapp.net')) : null
    const jid = preferido || normalizar(typeof p === 'string' ? p : p.id || p.jid) || pids(p)[0]
    return jid ? { jid, refs: combinados } : null
}

function cargar() {
    if (estado.db) return estado.db
    try {
        const db = JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'))
        if (db?.version !== 1 || !db.grupos || typeof db.grupos !== 'object' || Array.isArray(db.grupos)) {
            throw Error('Formato inválido; no se sobrescribirá el archivo.')
        }
        estado.db = db
    } catch (e) {
        if (e.code !== 'ENOENT') throw e
        estado.db = { version: 1, grupos: {} }
    }
    return estado.db
}

function guardar(db) {
    fs.mkdirSync(path.dirname(ARCHIVO), { recursive: true })
    const tmp = ARCHIVO + '.' + process.pid + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2), { mode: 0o600 })
    fs.renameSync(tmp, ARCHIVO)
    estado.db = db
}

function nombre(m, refs) {
    return String(m.pushName || m.name || ('Integrante ' + refs[0].split('@')[0].slice(-4)))
        .replace(/[\r\n\u0000-\u001f*_~`]/g, ' ').trim().slice(0, 45) || 'Integrante'
}
const registros = (db, chat) => Array.isArray(db.grupos[chat]) ? db.grupos[chat] : []
const globales = db => Array.isArray(db.globales) ? db.globales : []
const candidatos = (db, chat) => [...globales(db), ...registros(db, chat).filter(r =>
    !globales(db).some(g => registroValido(g) && coinciden(g.refs, r.refs)))]
const registroValido = r => r && typeof r.id === 'string' && Array.isArray(r.refs) &&
    compatibles(r.refs) && fechaValida(r.dia, r.mes)

const saludos = [
    'Que este nuevo año de vida te encuentre rodeado de cariño, risas sinceras y momentos que nunca quieras olvidar. Que la vida te regale todo eso bonito que merecés. 💖',
    'Que hoy sobren los abrazos, las sonrisas y las ganas de celebrar. Ojalá cada sueño que guardás en tu corazón encuentre su camino. ✨',
    'Que nunca te falten motivos para sonreír, personas que te hagan bien y aventuras que te llenen el alma. ¡Que tengas un día inolvidable! 💫',
    'Hoy celebramos tu vida y todo lo lindo que aportás a quienes te rodean. Que lleguen nuevos sueños, mucha felicidad y miles de buenos momentos. 🫶'
]
saludos.push(
    'Que la vida te sorprenda con momentos hermosos, personas sinceras y miles de razones para sonreír. Que nunca te falten sueños por cumplir ni abrazos que se sientan como hogar. 🤍',
    'Que este nuevo capítulo esté lleno de paz, aventuras y pequeñas alegrías que se conviertan en grandes recuerdos. ✨'
)
const espera = ms => new Promise(resolve => setTimeout(resolve, ms))
const cuenta = n => n === 0 ? '¡Hoy es tu cumpleaños!' : n === 1 ? 'Falta 1 día' : 'Faltan ' + n + ' días'
const linea = '──────────────'
const elegirSaludo = () => saludos[Math.floor(Math.random() * saludos.length)]

async function felicitar() {
    if (estado.instancia !== instancia || estado.ejecutando) return
    const conn = global.conn || estado.conn
    if (!conn?.sendMessage || !conn?.groupMetadata || conn.ws?.isOpen === false) return
    estado.ejecutando = true
    try {
        const h = hoy()
        for (const [chat, recibo] of estado.recibos) {
            if (recibo.fecha !== h.clave) estado.recibos.delete(chat)
        }
        const chats = new Set(Object.keys(cargar().grupos))
        const metadata = new Map()
        if (globales(cargar()).some(r => registroValido(r) && faltan(r, h) === 0)) {
            try {
                const grupos = await conn.groupFetchAllParticipating()
                for (const [chat, meta] of Object.entries(grupos || {})) if (grupo(chat)) {
                    chats.add(chat)
                    if (Array.isArray(meta?.participants)) metadata.set(chat, meta)
                }
            } catch (e) {
                console.warn('[CUMPLEAÑOS] No pude consultar todos los grupos:', e?.message || e)
            }
        }
        for (const chat of chats) {
            if (estado.instancia !== instancia) break
            if (!grupo(chat)) continue
            const previo = cargar().enviados?.[chat]
            const hay = candidatos(cargar(), chat).some(r =>
                !(previo?.fecha === h.clave && previo.refs?.some(a => Array.isArray(a) && coinciden(a, r.refs))) &&
                registroValido(r) && faltan(r, h) === 0 && (globales(cargar()).includes(r) || r.saludado !== h.clave))
            if (!hay || (estado.reintentar.get(chat) || 0) > Date.now()) continue
            try {
                const meta = metadata.get(chat) || await conn.groupMetadata(chat)
                if (!Array.isArray(meta?.participants)) throw Error('Participantes no disponibles')
                
                const elegidos = []
                const menciones = []
                const dbActual = cargar()
                const anterior = dbActual.enviados?.[chat]
                const recibo = estado.recibos.get(chat)
                const entregados = [
                    ...(anterior?.fecha === h.clave && Array.isArray(anterior.refs) ? anterior.refs : []),
                    ...(recibo?.fecha === h.clave ? recibo.refs : [])
                ]
                const nuevasRefs = []
                for (const r of candidatos(cargar(), chat)) {
                    if (!registroValido(r) || faltan(r, h) !== 0 || (!globales(cargar()).includes(r) && r.saludado === h.clave)) continue
                    const encontrado = participante(meta, await resolverRefs(conn, r.refs))
                    if (!encontrado) continue
                    const { jid, refs: combinados } = encontrado
                    elegidos.push(r.id)
                    if (entregados.some(a => Array.isArray(a) && coinciden(a, combinados))) continue
                    nuevasRefs.push(combinados)
                    if (!menciones.includes(jid)) menciones.push(jid)
                }
                if (!menciones.length) {
                    if (elegidos.some(id => registros(cargar(), chat).some(r => r.id === id && r.saludado !== h.clave))) {
                        const nuevo = structuredClone(cargar())
                        for (const r of registros(nuevo, chat)) {
                            if (elegidos.includes(r.id)) r.saludado = h.clave
                        }
                        guardar(nuevo)
                    }
                    estado.reintentar.set(chat, Date.now() + 300000)
                    continue
                }
                if (estado.instancia !== instancia || hoy().clave !== h.clave) continue
                const mensaje = '✨ *Hoy es un día especial*\n\n' +
                    (menciones.length === 1 ? '¡Feliz cumpleaños, ' : '¡Felices cumpleaños, ') +
                    menciones.map(tag).join(' · ') + '! 🎂\n\n' + elegirSaludo() +
                    '\n\n_Disfruten de cada instante de este día. 🤍_\n\n' + linea + '\n_WhatsApp-Bot • Birthday_'
                await conn.sendMessage(chat, { text: mensaje, mentions: menciones })
                const reciboNuevo = { fecha: h.clave, refs: [...entregados, ...nuevasRefs] }
                estado.recibos.set(chat, reciboNuevo)
                // Leer el estado actual: no restaurar registros borrados durante el envío.
                const nuevo = structuredClone(cargar())
                for (const r of registros(nuevo, chat)) {
                    if (elegidos.includes(r.id) && faltan(r, h) === 0) r.saludado = h.clave
                }
                if (!nuevo.enviados) nuevo.enviados = {}
                for (const [g, dato] of Object.entries(nuevo.enviados)) {
                    if (dato?.fecha !== h.clave) delete nuevo.enviados[g]
                }
                nuevo.enviados[chat] = reciboNuevo
                guardar(nuevo)
                estado.reintentar.delete(chat)
                console.log('[CUMPLEAÑOS] Saludo enviado:', chat, menciones.length)
                await espera(1200)
            } catch (e) {
                estado.reintentar.set(chat, Date.now() + 300000)
                console.warn('[CUMPLEAÑOS] Reintento en 5 min:', e?.message || e)
            }
        }
    } catch (e) {
        console.error('[CUMPLEAÑOS]', e?.message || e)
    } finally {
        estado.ejecutando = false
    }
}

const handler = async (m, { conn, command, text = '', usedPrefix = '.' }) => {
    if (!grupo(m.chat)) return
    estado.conn = conn
    const prefijo = usedPrefix || '.'
    const cmd = String(command).toLowerCase()
    const input = String(text).trim()
    let autor = normalizar(m.key?.participant || m.sender)
    const enviar = (texto, menciones = autor ? [autor] : []) => conn.sendMessage(m.chat, {
        text: (autor && menciones.includes(autor) && !texto.includes(tag(autor)) ? tag(autor) + '\n\n' : '') + texto,
        mentions: ids(menciones)
    })

    try {
        if (['cumples', 'cumplelista', 'listacumple'].includes(cmd)) {
            const h = hoy()
            const meta = await conn.groupMetadata(m.chat)
            const lista = []
            const vistos = new Set()
            for (const r of candidatos(cargar(), m.chat).filter(registroValido)) {
                const p = participante(meta, await resolverRefs(conn, r.refs))
                if (!p || vistos.has(p.jid)) continue
                vistos.add(p.jid)
                lista.push({ ...r, jid: p.jid, dias: faltan(r, h) })
            }
            lista.sort((a, b) => a.dias - b.dias || a.nombre.localeCompare(b.nombre, 'es'))
            if (!lista.length) return enviar('🎂 Todavía no hay cumpleaños registrados.\n\nUsá *' + prefijo + 'cumple 31/12* para agregar el tuyo.')
            const porPagina = 20
            const paginas = Math.ceil(lista.length / porPagina)
            const pagina = input ? Number(input) : 1
            if (!Number.isInteger(pagina) || pagina < 1 || pagina > paginas) return enviar('📅 Elegí una página del 1 al ' + paginas + '.')
            const visibles = lista.slice((pagina - 1) * porPagina, pagina * porPagina)
            const lineas = visibles.map(r =>
                (r.dias === 0 ? '🎉 ' : '🎂 ') + tag(r.jid) + '\n📅 ' + fechaTexto(r) + '\n_' + (r.dias === 0 ? '¡Hoy es su cumpleaños!' : cuenta(r.dias)) + '_')
            return enviar('🗓️ *Próximos cumpleaños*\n\n' + linea + '\n\n' + lineas.join('\n\n') +
                '\n\n' + linea + '\n👥 Registrados: ' + lista.length +
                (paginas > 1 ? '\n📄 Página ' + pagina + '/' + paginas + '\n' + prefijo + 'cumples ' + (pagina < paginas ? pagina + 1 : 1) : '') +
                '\n_WhatsApp-Bot • Birthday_', visibles.map(r => r.jid))
        }

        const refs = await identidad(m, conn)
        try { autor = participante(await conn.groupMetadata(m.chat), refs)?.jid || autor } catch {}
        if (!compatibles(refs)) return enviar('⚠️ No pude confirmar tu identidad. Probá nuevamente.')
        const db = structuredClone(cargar())
        const todos = globales(db)
        const propios = [...todos, ...Object.values(db.grupos).flat()].filter(r => registroValido(r) && coinciden(r.refs, refs))
        const combinados = ids(refs, propios.flatMap(r => r.refs))
        if (!compatibles(combinados)) return enviar('⚠️ Hay identificadores contradictorios. No se modificó tu registro.')

        if (/^borrar$/i.test(input)) {
            if (!propios.length) return enviar('🎂 Todavía no tenés un cumpleaños registrado.')
            db.globales = todos.filter(r => !propios.includes(r))
            for (const chat of Object.keys(db.grupos)) db.grupos[chat] = registros(db, chat).filter(r => !propios.includes(r))
            guardar(db)
            return enviar('🗑️ Tu cumpleaños fue eliminado de todos los registros.')
        }

        if (!input) {
            const r = propios[0]
            return enviar(r
                ? '🎂 *Tu día especial*\n\n' + (autor ? tag(autor) + '\n\n' : '') + '📅 ' + fechaTexto(r) + '\n⏳ ' + cuenta(faltan(r, hoy())) + '\n\n_Cada día queda un poquito menos. ✨_' +
                  '\n\n_Para cambiarlo: ' + prefijo + 'cumple DD/MM_\n_Para eliminarlo: ' + prefijo + 'cumple borrar_'
                : '🎂 *REGISTRÁ TU CUMPLEAÑOS*\n\nUsá *' + prefijo + 'cumple 31/12*\nSolo día y mes. Al registrar tu fecha aceptás que el bot te felicite en todos los grupos que compartan. Para quitarla: .cumple borrar.')
        }

        const fecha = leerFecha(input)
        if (!fecha) return enviar('⚠️ Escribí una fecha válida.\nEjemplo: *' + prefijo + 'cumple 31/12*')
        const r = {
            id: propios[0]?.id || randomUUID(), refs: combinados,
            nombre: nombre(m, refs), ...fecha,
            saludado: propios.map(x => x.saludado).filter(Boolean).sort().at(-1) || ''
        }
        db.globales = [...todos.filter(x => !propios.includes(x)), r]
        for (const chat of Object.keys(db.grupos)) db.grupos[chat] = registros(db, chat).filter(x => !propios.includes(x))
        guardar(db)
        estado.reintentar.clear()
        await enviar('🎂 *Cumpleaños ' + (propios.length ? 'actualizado' : 'registrado') + '*\n\n' + linea + '\n\n' +
            '👤 ' + (autor ? tag(autor) : r.nombre) + '\n📅 ' + fechaTexto(r) + '\n⏳ ' + cuenta(faltan(r, hoy())) + '\n\n' + linea + '\n\n_Hay días que merecen ser recordados. El tuyo ya está guardado. 🤍_\n\n💖 _¡Te felicitaré en todos los grupos que compartamos! Para quitar tu registro: .cumple borrar._')
        void felicitar()
    } catch (e) {
        console.error('[CUMPLEAÑOS COMANDO]', e?.message || e)
        await enviar('⚠️ No pude completar el registro. Probá más tarde.').catch(() => {})
    }
}

handler.command = /^(cumple|cumpleaños|cumpleanos|cumples|cumplelista|listacumple)$/i
handler.help = ['cumple DD/MM', 'cumple', 'cumples', 'cumple borrar']
handler.tags = ['group']
handler.group = true
handler.all = function () {
    if (this?.sendMessage && this?.groupMetadata) estado.conn = this
}

let vistoEnPlugins = false
estado.timer = setInterval(() => {
    if (estado.instancia !== instancia) return
    if (global.plugins && typeof global.plugins === 'object') {
        const activo = Object.values(global.plugins).includes(handler)
        if (activo) vistoEnPlugins = true
        else if (vistoEnPlugins) {
            clearInterval(estado.timer)
            estado.timer = null
            estado.instancia = null
            return
        }
    }
    void felicitar()
}, 30000)
estado.timer.unref?.()

export default handler
