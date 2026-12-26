// 📂 plugins/id-lid-owner.js
// 🧠 ID / LID V2.3 — PRIVATE DELIVERY FIX
// WHATSAPP-BOT · Node.js 24 · Baileys ESM
// .id [@usuario | número | JID | LID] | .lid [usuario] | .ids <ID de grupo>
// Solo owners configurados. Sin cambios en la lista negra.
// Memoria limitada a identidades consultadas y relaciones comprobadas.

import { parsePhoneNumberFromString } from 'libphonenumber-js'
import PQueue from 'p-queue'
import { LRUCache } from 'lru-cache'
import fs from 'node:fs/promises'
import path from 'node:path'
import { Mutex } from 'async-mutex'
import writeFileAtomic from 'write-file-atomic'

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
    maxTexto: 3500,
    retencionPendientes: 7 * 24 * 60 * 60 * 1000,
    retencionPares: 30 * 24 * 60 * 60 * 1000,
    maxRegistros: 300,
    cooldownEvento: 60000
}

const KEY = Symbol.for('whatsapp-bot.id-lid.v21')
if (!(globalThis[KEY] instanceof WeakMap)) globalThis[KEY] = new WeakMap()
const memorias = globalThis[KEY]

function memoria(conn) {
    let estado = memorias.get(conn)
    if (!estado) {
        estado = {
            cola: new PQueue({ concurrency: 1 }),
            pendientes: new Set(),
            // Solo para la comprobación del remitente si el handler no
            // entrega metadatos. Caché breve, solo de autorización.
            authMeta: new LRUCache({ max: GRUPOS.length, ttl: 15000 }),
            authCola: new PQueue({ concurrency: 1, intervalCap: 1, interval: 750 }),
            pausa: 0,
            eventosConsulta: new LRUCache({ max: CONFIG.maxRegistros, ttl: CONFIG.cooldownEvento })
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
// 💾 MEMORIA LOCAL: solo objetivos consultados y pares explícitos.
// ============================================================

const REG_FILE = path.resolve('./database/id-lid-consultas.json')
const REG_KEY = Symbol.for('whatsapp-bot.id-lid.v21.registro')

if (!globalThis[REG_KEY]) {
    globalThis[REG_KEY] = {
        mutex: new Mutex(), cargado: false, habilitado: true,
        pendientes: [], pares: [], listeners: new WeakMap(),
        procesando: new Set()
    }
}

const registro = globalThis[REG_KEY]
const INSTANCIA = Symbol('id-lid.v21')
registro.instancia = INSTANCIA

function cuenta(conn) {
    const refs = idsPersona(conn?.user)
    return coherentes(refs) ? refs.find(esPN) || refs.find(esLID) || '' : ''
}

function limpiarRegistros() {
    const ahora = Date.now()
    const antes = registro.pendientes.length + registro.pares.length
    registro.pendientes = registro.pendientes.filter(p => p.vence > ahora)
    registro.pares = registro.pares.filter(p => p.vence > ahora)
    return antes !== registro.pendientes.length + registro.pares.length
}

async function cargarRegistro() {
    if (registro.cargado) return

    try {
        const stat = await fs.stat(REG_FILE)
        if (stat.size > 1024 * 1024) throw Error('REGISTRO_DEMASIADO_GRANDE')
        const data = JSON.parse(await fs.readFile(REG_FILE, 'utf8'))

        if (data?.version !== 1 || !Array.isArray(data.pendientes) ||
            !Array.isArray(data.pares) ||
            data.pendientes.length > CONFIG.maxRegistros ||
            data.pares.length > CONFIG.maxRegistros) {
            throw Error('REGISTRO_INVALIDO')
        }

        const ahora = Date.now()
        const pendienteValido = p => p && normalizar(p.cuenta) === p.cuenta &&
            normalizar(p.ref) === p.ref && GRUPOS.includes(p.grupo) &&
            Number.isFinite(p.vence) && p.vence <= ahora + CONFIG.retencionPendientes
        const parValido = p => p && normalizar(p.cuenta) === p.cuenta &&
            normalizar(p.pn, 's.whatsapp.net') === p.pn &&
            normalizar(p.lid, 'lid') === p.lid && GRUPOS.includes(p.grupo) &&
            Number.isFinite(p.vence) && p.vence <= ahora + CONFIG.retencionPares &&
            Number.isFinite(p.confirmado) && p.confirmado <= ahora &&
            ['Metadatos de los grupos','Mapeo PN/LID de Baileys','Mensaje entrante','Ingreso al grupo','Evento corroborado'].includes(p.fuente)

        if (!data.pendientes.every(pendienteValido) || !data.pares.every(parValido)) {
            throw Error('REGISTRO_INVALIDO')
        }

        // Una base de datos local contradictoria no puede confirmar identidades.
        const vistos = new Set()
        for (const p of data.pares) {
            const claves = [p.cuenta + ':' + p.pn, p.cuenta + ':' + p.lid]
            if (claves.some(k => vistos.has(k))) throw Error('REGISTRO_CONTRADICTORIO')
            for (const k of claves) vistos.add(k)
        }

        registro.pendientes = data.pendientes
        registro.pares = data.pares
    } catch (error) {
        if (error?.code !== 'ENOENT') {
            registro.habilitado = false
            console.warn('[ID/LID V2.1] Registro local inválido o inaccesible. Se conserva el archivo y se usan consultas en vivo.')
        }
    } finally {
        registro.cargado = true
    }
}

async function guardarRegistro() {
    if (!registro.habilitado) return false
    try {
        await fs.mkdir(path.dirname(REG_FILE), { recursive: true })
        await writeFileAtomic(REG_FILE, JSON.stringify({
            version: 1,
            pendientes: registro.pendientes,
            pares: registro.pares
        }, null, 2), { mode: 0o600, fsync: true })
        return true
    } catch {
        console.warn('[ID/LID V2.1] No se pudo guardar el registro local.')
        return false
    }
}

async function transaccion(fn) {
    return registro.mutex.runExclusive(async () => {
        await cargarRegistro()
        if (!registro.habilitado) return null
        const eliminado = limpiarRegistros()
        const resultado = fn()
        if (eliminado || resultado?.cambio || registro.sucio) {
            // Si falla el disco, los datos válidos permanecen en memoria;
            // se reintenta al consultar de nuevo, sin inventar persistencia.
            registro.sucio = !await guardarRegistro()
            if (registro.sucio) return null
        }
        return resultado?.valor ?? null
    })
}

function coincidePar(par, refs) {
    return refs.includes(par.pn) || refs.includes(par.lid)
}

function pendientesDe(c, refs) {
    return registro.pendientes.filter(p =>
        p.cuenta === c && p.vence > Date.now() && refs.includes(p.ref)
    )
}

async function pendienteConsulta(conn, ref, grupoId) {
    const c = cuenta(conn)
    if (!c || !normalizar(ref) || !GRUPOS.includes(grupoId)) return false

    return Boolean(await transaccion(() => {
        registro.pendientes = registro.pendientes.filter(p => p.cuenta !== c || p.ref !== ref)
        registro.pendientes.push({
            cuenta: c, ref, grupo: grupoId,
            vence: Date.now() + CONFIG.retencionPendientes
        })
        if (registro.pendientes.length > CONFIG.maxRegistros) registro.pendientes.shift()
        return { cambio: true, valor: true }
    }))
}

async function obtenerParLocal(conn, ref) {
    const c = cuenta(conn)
    if (!c) return null
    return transaccion(() => {
        const par = registro.pares.find(p => p.cuenta === c && coincidePar(p, [ref]))
        return { valor: par ? { ...par } : null }
    })
}

async function invalidarPar(conn, refs) {
    const c = cuenta(conn)
    if (!c) return
    await transaccion(() => {
        const antes = registro.pares.length
        registro.pares = registro.pares.filter(p => p.cuenta !== c || !coincidePar(p, refs))
        return { cambio: antes !== registro.pares.length, valor: true }
    })
}

// Solo persiste una pareja proporcionada por una fuente comprobada.
// Una señal contradictoria elimina el dato anterior; no lo reemplaza a
// espaldas del propietario. La consulta en vivo posterior puede confirmarlo.
async function confirmarPar(conn, grupoId, refs, fuente, consulta = false) {
    const c = cuenta(conn)
    const par = ids(refs)

    if (!c || !GRUPOS.includes(grupoId) || par.length !== 2 || !coherentes(par)) return false

    return Boolean(await transaccion(() => {
        const pn = par.find(esPN)
        const lid = par.find(esLID)
        const encontrados = registro.pares.filter(p => p.cuenta === c && coincidePar(p, par))
        const pendientes = pendientesDe(c, par)
        const conflicto = encontrados.some(p => p.pn !== pn || p.lid !== lid)

        if (conflicto) {
            registro.pares = registro.pares.filter(p => p.cuenta !== c || !coincidePar(p, par))
            if (!consulta) return { cambio: true, valor: false }
        }

        // No construir un directorio de todos los participantes.
        // Las señales pasivas solo resuelven una consulta pendiente.
        if (!consulta && !pendientes.length) return { valor: false }

        registro.pares = registro.pares.filter(p => p.cuenta !== c || !coincidePar(p, par))
        registro.pares.push({
            cuenta: c, pn, lid, grupo: grupoId, fuente,
            confirmado: Date.now(), vence: Date.now() + CONFIG.retencionPares
        })
        if (registro.pares.length > CONFIG.maxRegistros) registro.pares.shift()

        registro.pendientes = registro.pendientes.filter(p =>
            p.cuenta !== c || !par.includes(p.ref)
        )

        return { cambio: true, valor: true }
    }))
}

// No espera la red ni el disco dentro del dispatcher. La cola de disco
// queda limitada y deduplicada incluso cuando llegan muchos mensajes.
function observarPar(conn, chat, refs, fuente) {
    const c = cuenta(conn)
    const par = ids(refs)
    if (!c || !GRUPOS.includes(chat) || par.length !== 2 || !coherentes(par)) return
    if (registro.cargado && !registro.habilitado) return

    if (registro.cargado && !pendientesDe(c, par).length &&
        !registro.pares.some(p => p.cuenta === c && coincidePar(p, par) &&
            (p.pn !== par.find(esPN) || p.lid !== par.find(esLID)))) return

    const clave = c + ':' + par.slice().sort().join('|')
    if (registro.procesando.has(clave) || registro.procesando.size >= 100) return

    registro.procesando.add(clave)
    confirmarPar(conn, chat, par, fuente).catch(() => {}).finally(() => {
        registro.procesando.delete(clave)
    })
}

function observarMensaje(conn, m) {
    const key = m?.key
    if (!key || key.fromMe || !GRUPOS.includes(key.remoteJid || m.chat)) return
    if (key.remoteJid && m.chat && key.remoteJid !== m.chat) return

    // Únicamente datos del remitente real entregados por Baileys.
    // No se interpreta texto, menciones, mensajes citados ni números parecidos.
    if (!normalizar(key.participant)) return
    const par = ids(
        key.participant,
        key.participantAlt,
        normalizar(key.participantPn, 's.whatsapp.net'),
        normalizar(key.participantLid, 'lid')
    )
    observarPar(conn, key.remoteJid || m.chat, par, 'Mensaje entrante')
}

function observarIngreso(conn, evento) {
    const chat = evento?.id
    if (evento?.action !== 'add' || !GRUPOS.includes(chat)) return

    for (const miembro of (Array.isArray(evento.participants) ? evento.participants : [])) {
        if (!miembro || typeof miembro !== 'object') continue
        observarPar(conn, chat, idsPersona(miembro), 'Ingreso al grupo')
    }
}

// El evento de mapeo es solo una señal. Para persistirlo se corrobora
// el par completo en metadatos frescos del grupo de la consulta pendiente.
async function observarMapeo(conn, evento) {
    const c = cuenta(conn)
    if (!c) return
    const estado = memoria(conn)
    if (estado.pausa > Date.now()) return

    for (const dato of (Array.isArray(evento) ? evento : [evento]).slice(0, CONFIG.maxRegistros)) {
        const refs = ids(normalizar(dato?.lid, 'lid'), normalizar(dato?.pn, 's.whatsapp.net'))
        if (refs.length !== 2 || !coherentes(refs)) continue
        // La mayoría de eventos no guarda relación con una consulta
        // del owner; descartarlos sin siquiera entrar al mutex.
        if (registro.cargado && !pendientesDe(c, refs).length &&
            !registro.pares.some(p => p.cuenta === c && coincidePar(p, refs) &&
                (!refs.includes(p.pn) || !refs.includes(p.lid)))) continue

        const pendientes = await transaccion(() => {
            const antes = registro.pares.length
            registro.pares = registro.pares.filter(p =>
                p.cuenta !== c || !coincidePar(p, refs) ||
                (refs.includes(p.pn) && refs.includes(p.lid))
            )
            return {
                cambio: antes !== registro.pares.length,
                valor: pendientesDe(c, refs).map(p => ({ ...p }))
            }
        })
        if (!pendientes?.length) continue

        for (const p of pendientes) {
            const clave = p.ref + ':' + p.grupo
            if (estado.eventosConsulta.has(clave) || estado.cola.size + estado.cola.pending >= CONFIG.maxCola) continue
            estado.eventosConsulta.set(clave, true)

            estado.cola.add(async () => {
                if (estado.pausa > Date.now()) return
                const meta = await metadata(conn, p.grupo, estado)
                if (!meta) return

                const confirmados = meta.participants.filter(miembro => {
                    const par = idsPersona(miembro)
                    return par.length === 2 && coherentes(par) && refs.every(ref => par.includes(ref))
                })

                // Rechazar alias contradictorios dentro del grupo también.
                const miembro = buscarParticipante(meta, refs)

                if (confirmados.length === 1 && miembro === confirmados[0]) {
                    await confirmarPar(conn, p.grupo, refs, 'Evento corroborado')
                }
            }).catch(() => {})
        }
    }
}

function activarEventos(conn) {
    const ev = conn?.ev
    if (!ev || typeof ev.on !== 'function') return
    const previo = registro.listeners.get(ev)

    if (previo?.instancia === INSTANCIA) return
    if (previo) {
        const off = ev.off || ev.removeListener
        if (typeof off !== 'function') return
        off.call(ev, 'group-participants.update', previo.ingreso)
        off.call(ev, 'lid-mapping.update', previo.mapeo)
    }

    const ingreso = dato => {
        if (registro.instancia === INSTANCIA) observarIngreso(conn, dato)
    }
    const mapeo = dato => {
        if (registro.instancia === INSTANCIA) observarMapeo(conn, dato).catch(() => {})
    }

    ev.on('group-participants.update', ingreso)
    ev.on('lid-mapping.update', mapeo)
    registro.listeners.set(ev, { instancia: INSTANCIA, ingreso, mapeo })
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

    let desdeRegistro = false

    // Primero metadatos y mapeo en vivo. Solo si no resuelven la
    // equivalencia se consulta el registro, limitado a estos seis grupos.
    if (refs.length === 1) {
        const local = await obtenerParLocal(conn, inicial)

        if (local) {
            try {
                const candidatos = integrarGrupos(grupos, ids(refs, local.pn, local.lid))
                const presente = grupos.some(g => g.meta && buscarParticipante(g.meta, candidatos))

                if (presente) {
                    refs = candidatos
                    fuente = 'Registro local verificado (' + local.fuente + ')'
                    desdeRegistro = true
                }
            } catch (error) {
                if (error.message === 'IDENTIDAD_CONTRADICTORIA') {
                    await invalidarPar(conn, ids(refs, local.pn, local.lid))
                    throw error
                }
                throw error
            }
        }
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

    let guardado = false
    let pendiente = false

    // No guardar objetivos que no estén confirmados en al menos un grupo.
    // No renovar indefinidamente un registro revelado por la propia memoria.
    if (encontrados.length) {
        if (refs.length === 2 && !desdeRegistro) {
            guardado = await confirmarPar(conn, encontrados[0].chat, refs, fuente, true)
        } else if (refs.length === 1) {
            pendiente = await pendienteConsulta(conn, inicial, encontrados[0].chat)
        }
    }

    return {
        refs, fuente, nombre: limpio(nombre, 'Usuario'), encontrados, grupos,
        desdeRegistro, guardado, pendiente
    }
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
        lineas.push('', 'ℹ️ WhatsApp no proporcionó la relación PN/LID completa.')
        if (data.pendiente) {
            lineas.push('⏳ Consulta registrada por 7 días. Se resolverá si WhatsApp facilita un par verificable.')
        }
    } else {
        lineas.push('', data.desdeRegistro
            ? '✅ Relación recuperada del registro local; presencia corroborada.'
            : '✅ Relación PN/LID disponible.')
        if (data.guardado) lineas.push('💾 Relación guardada durante 30 días.')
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
// 📋 .IDS — LISTA DEL GRUPO ELEGIDO (SOLO METADATOS DISPONIBLES)
// ============================================================

function objetivoGrupo(m, text, args) {
    const entrada = String(
        text || (Array.isArray(args) ? args.join(' ') : '') ||
        String(m.text || '').replace(/^[.!/#]?\s*ids(?=\s|$)/i, '')
    ).trim().toLowerCase()

    // El JID de grupo no es un LID. Permitir el número exacto del
    // grupo por comodidad, sin convertir un identificador @lid.
    const chat = !entrada
        ? m.chat
        : /^\d+(?:-\d+)?$/.test(entrada)
            ? entrada + '@g.us'
            : entrada

    return grupo(chat) && GRUPOS.includes(chat) ? chat : ''
}

function autorPrivado(m, conn) {
    const key = m.key || {}

    if (key.fromMe === true) {
        const refs = idsPersona(conn.user)
        return coherentes(refs)
            ? normalizar(conn.user?.id) || refs.find(esPN) || refs.find(esLID) || ''
            : ''
    }

    const principal = normalizar(key.participant)
    const refs = ids(
        principal, key.participantAlt,
        normalizar(key.participantPn, 's.whatsapp.net'),
        normalizar(key.participantLid, 'lid')
    )

    // La dirección original del remitente es preferible a forzar PN.
    // Solo se utilizan identificadores de la clave real del mensaje.
    return coherentes(refs) ? (principal || refs[0]) : ''
}

function refsEntrega(m, conn, groupMetadata) {
    const key = m.key || {}
    const principal = autorPrivado(m, conn)
    if (!principal) return []

    try {
        let refs = key.fromMe === true
            ? idsPersona(conn.user)
            : ids(principal, key.participantAlt,
                normalizar(key.participantPn, 's.whatsapp.net'),
                normalizar(key.participantLid, 'lid'))

        comprobar(refs)
        const meta = !groupMetadata?.id || groupMetadata.id === m.chat
            ? groupMetadata : null
        const p = buscarParticipante(meta, refs)
        if (p) refs = comprobar(ids(refs, idsPersona(p)))
        return refs
    } catch {
        return []
    }
}

function clasificarEntrega(error) {
    const estado = Number(error?.output?.statusCode || error?.response?.status ||
        error?.statusCode || error?.status || error?.data?.statusCode) || 0
    const mensaje = String(error?.message || '')
    const codigo = String(error?.code || '').slice(0, 50)

    const limitado = rate(error) || estado === 429
    const denegado = [401, 403].includes(estado) ||
        /forbidden|not.authorized|not.allowed|permission|privacy|blocked|bloquead/i.test(mensaje)
    const incierto = /timeout|timed.out|tiempo.agotado|connection.closed|network|econnreset|econnrefused|socket.hang.up/i.test(mensaje + ' ' + codigo)

    // Una falla confirmada en la preparación/subida de media permite
    // cambiar a texto privado, sin repetir una entrega incierta.
    const media = !limitado && !denegado && !incierto && (
        [413, 415].includes(estado) ||
        /media upload failed|failed to upload media|upload failed on all hosts|unsupported.(?:media|mime|document)|invalid.(?:media|mime|document)|document too large/i.test(mensaje)
    )

    // Reintento exclusivo con una segunda dirección verificada del mismo
    // owner, ante rechazo de dirección/solicitud explícito.
    const direccion = !limitado && !denegado && !incierto && !media && (
        [400, 404].includes(estado) ||
        /bad.request|item.not.found|invalid.(?:jid|recipient|address)|not.registered|no.session.for/i.test(mensaje)
    )

    return {
        estado, codigo, mensaje, limitado, denegado, incierto, media, direccion
    }
}

function logEntrega(info, destino, formato, intento) {
    // Nunca escribir el roster, JID completo, tokens ni URLs en consola.
    const sanitizar = valor => String(valor || '')
        .replace(/https?:\/\/[^\s]+/gi, '[URL]')
        .replace(/\d+(?::\d+)?@(?:s\.whatsapp\.net|lid|g\.us)/gi, '[JID]')
        .replace(/\d{7,}/g, '[NÚMERO]')
        .replace(/(?:Bearer\s+|(?:token|auth|cookie|secret|api[-_]?key)\s*[:=]\s*)[^\s,;]+/gi, '[CREDENCIAL]')
        .replace(/[a-z0-9_+/=-]{40,}/gi, '[VALOR]')
        .replace(/[\r\n\x00-\x1f]/g, ' ')
        .slice(0, 180)
    const tipo = esLID(destino) ? 'LID' : 'PN'
    console.warn(
        '[ID/LID V2.3] Entrega privada | intento: ' + intento +
        ' | destino: ' + tipo + ' | formato: ' + formato +
        ' | estado: ' + (info.estado || 'sin código HTTP') +
        (info.codigo ? ' | código: ' + sanitizar(info.codigo) : '') +
        ' | error: ' + (sanitizar(info.mensaje) || 'No especificado')
    )
}

async function enviarDirectorioPrivado(conn, m, metaActual, estado, informe, chat, caption) {
    let destino = autorPrivado(m, conn)
    let refs = refsEntrega(m, conn, metaActual)

    if (!destino || !refs.includes(destino)) {
        console.warn('[ID/LID V2.3] Entrega privada | destinatario no verificable o contradictorio.')
        return false
    }

    let formato = 'documento'
    let alternativoUsado = false
    let textoUsado = false

    // Máximo tres intentos: documento, posible alias confirmado y
    // posible texto si la subida de media fue explícitamente rechazada.
    for (let intento = 1; intento <= 3; intento++) {
        if (estado.pausa > Date.now()) return false

        // Confirmar permisos nuevamente antes de cada intento.
        if (!(await esOwner(m, conn, metaActual, estado))) return false
        if (estado.pausa > Date.now()) return false

        try {
            if (formato === 'documento') {
                await conn.sendMessage(destino, {
                    document: informe.buffer,
                    mimetype: 'text/plain',
                    fileName: 'identidades-' + chat.split('@')[0] + '.txt',
                    caption
                })
            } else {
                await conn.sendMessage(destino, {
                    text: informe.buffer.toString('utf8')
                })
            }
            return true
        } catch (error) {
            const info = clasificarEntrega(error)
            logEntrega(info, destino, formato, intento)

            if (info.limitado) {
                marcarPausa(estado)
                return false
            }

            // No evadir restricciones ni repetir estados no concluyentes.
            if (info.denegado || info.incierto) return false

            if (intento < 3 && info.media && !textoUsado && formato === 'documento' &&
                informe.buffer.length <= 24000) {
                textoUsado = true
                formato = 'texto'
                continue
            }

            if (intento < 3 && info.direccion && !alternativoUsado) {
                alternativoUsado = true

                try {
                    if (refs.length === 1) {
                        // Solamente se solicita un alias del owner real,
                        // jamás se busca a otros miembros del grupo.
                        refs = comprobar(await mapear(conn, refs, estado))
                        const p = buscarParticipante(metaActual, refs)
                        if (p) refs = comprobar(ids(refs, idsPersona(p)))
                    }

                    const otro = refs.find(ref =>
                        ref !== destino && esLID(ref) !== esLID(destino)
                    )

                    if (!otro || estado.pausa > Date.now()) return false
                    destino = otro
                    continue
                } catch {
                    return false
                }
            }

            return false
        }
    }

    return false
}

function generarDirectorio(meta, chat) {
    const miembros = meta.participants
    const entradas = miembros.map(p => ({ p, refs: idsPersona(p) }))
    const apariciones = new Map()

    for (const { refs } of entradas) {
        for (const ref of refs) {
            apariciones.set(ref, (apariciones.get(ref) || 0) + 1)
        }
    }

    const totales = { pn: 0, lid: 0, ambos: 0, ambiguos: 0 }

    const filas = entradas.map(({ p, refs }, i) => {
        // No atribuir pares contradictorios a un participante.
        const conflicto = !coherentes(refs) ||
            refs.some(id => apariciones.get(id) > 1)

        const pn = conflicto ? '' : refs.find(esPN)
        const lid = conflicto ? '' : refs.find(esLID)

        if (conflicto) totales.ambiguos++
        if (pn) totales.pn++
        if (lid) totales.lid++
        if (pn && lid) totales.ambos++

        return [
            `${i + 1}. ${rol(p)}`,
            'Número: ' + numeroVisible(pn),
            'PN: ' + (pn || 'No disponible'),
            'LID: ' + (lid || 'No disponible'),
            ...(conflicto ? ['Estado: Identidad insuficiente o contradictoria.'] : [])
        ].join('\n')
    })

    const fecha = new Date().toLocaleString('es-UY', {
        timeZone: 'America/Montevideo',
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false
    })

    const resumen = [
        'WHATSAPP-BOT | IDENTIDADES DEL GRUPO',
        '==================================',
        'Grupo: ' + limpio(meta.subject),
        'ID: ' + chat,
        'Fecha: ' + fecha + ' (Uruguay)',
        '',
        'Participantes: ' + miembros.length,
        'PN disponibles: ' + totales.pn,
        'LID disponibles: ' + totales.lid,
        'PN y LID disponibles: ' + totales.ambos,
        'Registros insuficientes o contradictorios: ' + totales.ambiguos,
        '',
        'Fuente: metadatos actuales del grupo.',
        'No se consultaron mapeos individuales ni se usaron registros privados de otras consultas.',
        '----------------------------------'
    ].join('\n')

    return {
        buffer: Buffer.from(resumen + '\n\n' + filas.join('\n\n'), 'utf8'),
        totales,
        total: miembros.length
    }
}

async function exportarGrupo(conn, m, chat, estado, groupMetadata) {
    // El listado se envía únicamente al owner que ejecutó el comando.
    // No se publica una nómina de miembros en un chat diferente.
    const destino = autorPrivado(m, conn)
    if (!destino) return enviar(conn, m, '🔒 No pude confirmar el destinatario privado del informe.')

    const meta = await metadata(conn, chat, estado)

    if (!meta || (meta.id && meta.id !== chat)) {
        return enviar(conn, m, '⚠️ No se pudieron verificar los participantes del grupo solicitado.')
    }

    // Volver a comprobar la autorización antes de enviar los datos.
    if (!(await esOwner(m, conn, groupMetadata, estado))) {
        return enviar(conn, m, '🔒 Acceso denegado.')
    }

    const informe = generarDirectorio(meta, chat)
    const caption = [
        '📋 *IDENTIDADES DEL GRUPO*',
        '👥 ' + limpio(meta.subject),
        '🆔 ' + '`' + chat + '`',
        '',
        'Participantes: ' + informe.total,
        'PN disponibles: ' + informe.totales.pn,
        'LID disponibles: ' + informe.totales.lid,
        'PN + LID: ' + informe.totales.ambos,
        '',
        '🔒 Informe privado. Solo datos disponibles en el grupo.'
    ].join('\n')

    const enviado = await enviarDirectorioPrivado(
        conn, m, groupMetadata, estado, informe, chat, caption
    )

    if (!enviado) {
        return enviar(conn, m,
            '⚠️ No pude enviarte el informe por privado. No se publicó ningún dato en el grupo.\n' +
            '🔎 Revisá la línea [ID/LID V2.3] de la consola.')
    }

    // Nunca repetir la entrega si solamente falla la confirmación.
    if (destino !== m.chat) {
        try {
            await enviar(conn, m, '✅ Lista de participantes enviada por privado.')
        } catch (error) {
            if (rate(error)) marcarPausa(estado)
        }
    }
}

// ============================================================
// ⚙️ ÚNICO HANDLER: ambos comandos se cargan correctamente.
// ============================================================

const handler = async (m, { conn, command, text, args, groupMetadata } = {}) => {
    if (!conn || !m.chat) return
    activarEventos(conn)
    const cmd = String(command || '').toLowerCase()
    // Los metadatos del dispatcher deben pertenecer al chat de origen.
    if (groupMetadata?.id && groupMetadata.id !== m.chat) groupMetadata = null
    if (!['id', 'lid', 'ids'].includes(cmd)) return

    const estado = memoria(conn)

    if (!(await esOwner(m, conn, groupMetadata, estado))) {
        return enviar(conn, m, '🔒 *Acceso denegado.* Identidad de owner no verificada.')
    }

    const esGrupo = grupo(m.chat)
    if (['lid', 'ids'].includes(cmd) && !esGrupo) {
        return enviar(conn, m, '⚠️ Este comando funciona en grupos.')
    }

    const chatIds = cmd === 'ids' ? objetivoGrupo(m, text, args) : ''

    if (cmd === 'ids' && !chatIds) {
        return enviar(conn, m,
            '⚠️ El ID debe corresponder a uno de los seis grupos autorizados.\n' +
            'Ejemplo: .ids ' + GRUPOS[0] + '\n' +
            'Los grupos usan @g.us, no @lid.')
    }

    const target = cmd === 'ids' ? null : objetivo(m, conn, text, args, cmd)

    if (target && !target.id) {
        return enviar(conn, m, '⚠️ Número o identificador inválido.\nEjemplo: .id +59899123456')
    }

    if (estado.pausa > Date.now()) {
        return enviar(conn, m, '⏳ WhatsApp limitó las consultas. Probá más tarde.')
    }

    const clave = cmd === 'ids'
        ? 'ids:' + chatIds + ':' + autorPrivado(m, conn)
        : target?.id ? 'buscar:' + target.id : cmd + ':' + m.chat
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

            if (cmd === 'ids') {
                return exportarGrupo(conn, m, chatIds, estado, groupMetadata)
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
        console.warn('[ID/LID V2.3] Consulta no completada.')
        await enviar(conn, m, '⚠️ No se pudo completar la consulta.')
    } finally {
        estado.pendientes.delete(clave)
    }
}

handler.before = function (m, { conn } = {}) {
    const conexion = conn || this
    if (!conexion) return false
    activarEventos(conexion)
    observarMensaje(conexion, m)
    return false
}

handler.command = /^(id|lid|ids)$/i
handler.help = ['id', 'id @usuario', 'id +número', 'lid', 'ids ID del grupo']
handler.tags = ['owner', 'info']
// Validación de owners exactos dentro del handler para admitir LID sin
// depender de coincidencias parciales del dispatcher.
if (global.conn?.ev) activarEventos(global.conn)
transaccion(() => ({ valor: true })).catch(() => {})

export default handler
