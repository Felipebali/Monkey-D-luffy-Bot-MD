/**
 * GRUPO ANALISIS V1.0
 * ULTRA AUDIT EDITION
 * WHATSAPP-BOT
 */

import fs from 'node:fs'
import path from 'node:path'

const CONFIG = {
    maxWarns: 3,
    maxConcurrent: 3,
    pausa429: 15 * 60 * 1000,
    timeout: 8000,
    timeoutLid: 1500,
    maxArchivo: 15 * 1024 * 1024,
    maxArchivos: 150,
    maxListado: 40,
    maxProfundidad: 4,
    maxIdentidades: 30
}

const KEY = Symbol.for('whatsapp-bot.analisis.v10')

if (!globalThis[KEY]) {
    globalThis[KEY] = {
        procesando: new Set(),
        pausaHasta: 0
    }
}

const memoria = globalThis[KEY]

const CARPETAS = [
    path.resolve('./database'),
    path.resolve('./data')
]

function objeto(valor) {
    return valor !== null &&
        typeof valor === 'object' &&
        !Array.isArray(valor)
}

function propio(obj, clave) {
    return objeto(obj) &&
        Object.prototype.hasOwnProperty.call(obj, clave)
}

function limpiar(valor, max = 100) {
    return String(valor ?? '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .replace(/[@*_~`]/g, '')
        .trim()
        .slice(0, max)
}

function es429(error) {
    return [
        error,
        error?.message,
        error?.status,
        error?.statusCode,
        error?.output?.statusCode,
        error?.data?.statusCode
    ].some(valor =>
        /\b429\b|rate[-_ ]?overlimit|rate limit|too many requests/i
            .test(String(valor ?? ''))
    )
}

function pausado() {
    return Date.now() < memoria.pausaHasta
}

function activarPausa() {
    memoria.pausaHasta = Date.now() + CONFIG.pausa429
}

function conTimeout(promesa, ms = CONFIG.timeout) {
    let timer

    return Promise.race([
        Promise.resolve(promesa),
        new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new Error('Timeout'))
            }, ms)
        })
    ]).finally(() => clearTimeout(timer))
}

// Identidades PN / LID

function normalizarJid(valor, dominio = 's.whatsapp.net') {
    if (
        typeof valor !== 'string' &&
        typeof valor !== 'number'
    ) return ''

    let jid = String(valor)
        .trim()
        .toLowerCase()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/\D/g, '') + '@' + dominio
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function ids(...valores) {
    return [...new Set(
        valores
            .flat(Infinity)
            .map(valor => normalizarJid(valor))
            .filter(Boolean)
    )]
}

function validos(valores) {
    return valores.length > 0 &&
        valores.filter(jid =>
            jid.endsWith('@lid')
        ).length <= 1 &&
        valores.filter(jid =>
            jid.endsWith('@s.whatsapp.net')
        ).length <= 1
}

function coinciden(a, b) {
    return a.some(jid => b.includes(jid))
}

function comparables(a, b) {
    return a.some(x =>
        b.some(y =>
            x.split('@')[1] === y.split('@')[1]
        )
    )
}

function idsParticipante(p) {
    return ids(
        p?.id,
        p?.jid,
        p?.phoneNumber,
        p?.pn,
        normalizarJid(p?.lid, 'lid')
    )
}

function idsRemitente(m) {
    return ids(
        m.sender,
        m.senderAlt,
        m.senderPn,
        normalizarJid(m.senderLid, 'lid'),
        m.key?.participant,
        m.key?.participantAlt,
        m.key?.participantPn,
        normalizarJid(m.key?.participantLid, 'lid')
    )
}

async function resolverIdentidad(conn, referencias, cache) {
    const base = ids(referencias)

    if (!validos(base)) return []

    if (base.length === 2) return base

    const jid = base[0]

    if (cache.has(jid)) {
        return cache.get(jid)
    }

    const mapping = conn?.signalRepository?.lidMapping

    if (!mapping || pausado()) return base

    const lid = jid.endsWith('@lid')

    const metodo = lid
        ? 'getPNForLID'
        : 'getLIDForPN'

    if (typeof mapping[metodo] !== 'function') {
        return base
    }

    try {
        const valor = await conTimeout(
            mapping[metodo](jid),
            CONFIG.timeoutLid
        )

        const nuevo = normalizarJid(
            valor,
            lid ? 's.whatsapp.net' : 'lid'
        )

        if (
            nuevo &&
            nuevo.endsWith(
                lid ? '@s.whatsapp.net' : '@lid'
            )
        ) {
            const resultado = ids(base, nuevo)

            if (!validos(resultado)) return []

            cache.set(jid, resultado)
            cache.set(nuevo, resultado)

            return resultado
        }

    } catch (error) {
        if (es429(error)) {
            activarPausa()
            throw error
        }
    }

    cache.set(jid, base)

    return base
}

function obtenerOwners() {
    if (!Array.isArray(global.owner)) return []

    return global.owner.map(owner => {
        if (Array.isArray(owner)) {
            return ids(owner[0])
        }

        if (objeto(owner)) {
            return ids(
                owner.id,
                owner.jid,
                owner.number,
                owner.numero,
                owner.pn,
                normalizarJid(owner.lid, 'lid')
            )
        }

        return ids(owner)
    }).filter(validos)
}

async function comprobarOwner(conn, m, contexto, cache) {
    const identidad = await resolverIdentidad(
        conn,
        idsRemitente(m),
        cache
    )

    if (!identidad.length) return null

    if (
        contexto.isOwner === true ||
        contexto.isROwner === true
    ) return identidad

    for (const owner of obtenerOwners()) {
        if (coinciden(owner, identidad)) {
            return identidad
        }
    }

    return null
}

// Lectura de archivos JSON

function tipoArchivo(nombre) {
    nombre = nombre.toLowerCase()

    if (
        /blacklist|listanegra|lista.negra|banlist/
            .test(nombre)
    ) return 'blacklist'

    if (
        /warn|advertencia|warning/
            .test(nombre)
    ) return 'warn'

    if (
        /mute|silencio|silenciado/
            .test(nombre)
    ) return 'mute'

    if (
        /historial|history|moderacion|moderation|audit|expulsion|kick|event|registro/
            .test(nombre)
    ) return 'historial'

    if (
        /^(database|db|data|groups|grupos|chats)\.json$/
            .test(nombre)
    ) return 'general'

    return null
}

async function buscarArchivos(
    carpeta,
    resultado,
    profundidad = 0
) {
    if (
        profundidad > CONFIG.maxProfundidad ||
        resultado.length >= CONFIG.maxArchivos
    ) return

    let archivos

    try {
        archivos = await fs.promises.readdir(
            carpeta,
            { withFileTypes: true }
        )
    } catch {
        return
    }

    for (const archivo of archivos) {
        if (resultado.length >= CONFIG.maxArchivos) {
            break
        }

        const ruta = path.join(carpeta, archivo.name)

        if (archivo.isSymbolicLink()) continue

        if (
            /session|credential|auth|token|secret|backup|cache/i
                .test(archivo.name)
        ) continue

        if (archivo.isDirectory()) {
            await buscarArchivos(
                ruta,
                resultado,
                profundidad + 1
            )

            continue
        }

        if (!archivo.isFile()) continue
        if (!archivo.name.endsWith('.json')) continue

        const tipo = tipoArchivo(archivo.name)

        if (!tipo) continue

        resultado.push({
            ruta,
            nombre: archivo.name,
            tipo
        })
    }
}

async function leerJSON(ruta) {
    try {
        const stat = await fs.promises.stat(ruta)

        if (
            !stat.isFile() ||
            stat.size > CONFIG.maxArchivo
        ) return null

        const contenido = await fs.promises.readFile(
            ruta,
            'utf8'
        )

        return JSON.parse(
            contenido.replace(/^\uFEFF/, '')
        )

    } catch {
        return null
    }
}

async function cargarFuentes() {
    const archivos = []

    for (const carpeta of CARPETAS) {
        await buscarArchivos(carpeta, archivos)
    }

    const fuentes = []

    let errores = 0

    if (objeto(global.db?.data)) {
        fuentes.push({
            nombre: 'global.db.data',
            tipo: 'general',
            datos: global.db.data
        })
    }

    for (const archivo of archivos) {
        const datos = await leerJSON(archivo.ruta)

        if (!datos || typeof datos !== 'object') {
            errores++
            continue
        }

        fuentes.push({
            nombre: path.relative(
                process.cwd(),
                archivo.ruta
            ),
            tipo: archivo.tipo,
            datos
        })
    }

    return {
        fuentes,
        archivos: archivos.length,
        errores
    }
}

// Datos específicos del grupo

function obtenerBloquesGrupo(datos, grupo) {
    if (!objeto(datos)) return []

    const bloques = [
        datos[grupo],
        datos.chats?.[grupo],
        datos.groups?.[grupo],
        datos.grupos?.[grupo],
        datos.data?.chats?.[grupo],
        datos.data?.groups?.[grupo],
        datos.data?.grupos?.[grupo],
        datos.data?.[grupo]
    ]

    return [...new Set(
        bloques.filter(valor =>
            objeto(valor) || Array.isArray(valor)
        )
    )]
}

function grupoRegistro(registro) {
    if (!objeto(registro)) return ''

    const grupo =
        registro.chat ??
        registro.groupId ??
        registro.grupo ??
        registro.group ??
        registro.chatId ??
        registro.remoteJid

    return typeof grupo === 'string'
        ? grupo
        : ''
}

function convertirRegistros(datos, grupo = null) {
    if (Array.isArray(datos)) {
        return datos.map(valor => {
            if (typeof valor === 'string') {
                return {
                    ids: ids(valor),
                    valor: true
                }
            }

            if (
                grupo &&
                grupoRegistro(valor) &&
                grupoRegistro(valor) !== grupo
            ) return null

            return {
                ids: ids(
                    valor?.id,
                    valor?.jid,
                    valor?.usuario,
                    valor?.user,
                    valor?.number,
                    valor?.phoneNumber,
                    valor?.pn,
                    valor?.ids,
                    valor?.aliases,
                    normalizarJid(valor?.lid, 'lid')
                ),
                valor
            }

        }).filter(registro =>
            registro && validos(registro.ids)
        )
    }

    if (!objeto(datos)) return []

    return Object.entries(datos).map(([jid, valor]) => {
        if (
            grupo &&
            grupoRegistro(valor) &&
            grupoRegistro(valor) !== grupo
        ) return null

        return {
            ids: ids(
                jid,
                valor?.id,
                valor?.jid,
                valor?.pn,
                valor?.ids,
                valor?.aliases,
                normalizarJid(valor?.lid, 'lid')
            ),
            valor
        }

    }).filter(registro =>
        registro && validos(registro.ids)
    )
}

function cantidadWarns(valor) {
    if (
        Number.isSafeInteger(valor) &&
        valor >= 0
    ) return valor

    if (!objeto(valor)) return null

    for (const clave of [
        'warn',
        'warns',
        'warnings',
        'advertencias',
        'count',
        'cantidad',
        'total'
    ]) {
        if (
            Number.isSafeInteger(valor[clave]) &&
            valor[clave] >= 0
        ) return valor[clave]
    }

    return null
}

function estadoMute(valor) {
    if (typeof valor === 'boolean') return valor

    if (!objeto(valor)) return null

    for (const clave of [
        'mute',
        'muted',
        'silenciado',
        'active',
        'activo'
    ]) {
        if (typeof valor[clave] !== 'boolean') {
            continue
        }

        const hasta = valor.hasta ??
            valor.until ??
            valor.expiresAt

        if (
            valor[clave] &&
            typeof hasta === 'number' &&
            hasta > 0
        ) {
            return hasta > Date.now()
        }

        return valor[clave]
    }

    return null
}

function estadoBlacklist(valor) {
    if (typeof valor === 'boolean') return valor

    if (!objeto(valor)) return null

    if (
        valor.banned === false ||
        valor.active === false ||
        valor.activo === false
    ) return false

    if (
        valor.banned === true ||
        valor.active === true ||
        valor.activo === true ||
        valor.blacklisted === true
    ) return true

    return null
}

function agregarRegistros(destino, datos, grupo) {
    if (!objeto(datos) && !Array.isArray(datos)) {
        return
    }

    destino.disponible = true

    destino.registros.push(
        ...convertirRegistros(datos, grupo)
    )
}

function extraerModeracion(fuentes, grupo) {
    const resultado = {
        warns: {
            disponible: false,
            registros: []
        },
        mutes: {
            disponible: false,
            registros: []
        },
        blacklist: {
            disponible: false,
            registros: []
        }
    }

    for (const fuente of fuentes) {
        const datos = fuente.datos

        const bloques = obtenerBloquesGrupo(
            datos,
            grupo
        )

        for (const bloque of bloques) {
            if (fuente.tipo === 'warn') {
                agregarRegistros(
                    resultado.warns,
                    bloque.warns ??
                    bloque.warnings ??
                    bloque.usuarios ??
                    bloque.users ??
                    bloque,
                    grupo
                )
            }

            if (fuente.tipo === 'mute') {
                agregarRegistros(
                    resultado.mutes,
                    bloque.mutes ??
                    bloque.muted ??
                    bloque.usuarios ??
                    bloque.users ??
                    bloque,
                    grupo
                )
            }

            for (const clave of [
                'warns',
                'warnings',
                'advertencias'
            ]) {
                agregarRegistros(
                    resultado.warns,
                    bloque?.[clave],
                    grupo
                )
            }

            for (const clave of [
                'mutes',
                'muted',
                'silenciados'
            ]) {
                agregarRegistros(
                    resultado.mutes,
                    bloque?.[clave],
                    grupo
                )
            }

            if (objeto(bloque.users)) {
                const registros = convertirRegistros(
                    bloque.users,
                    grupo
                )

                for (const registro of registros) {
                    if (
                        cantidadWarns(registro.valor) !== null
                    ) {
                        resultado.warns.disponible = true
                        resultado.warns.registros.push(registro)
                    }

                    if (
                        estadoMute(registro.valor) !== null
                    ) {
                        resultado.mutes.disponible = true
                        resultado.mutes.registros.push(registro)
                    }
                }
            }
        }

        for (const raiz of [
            datos,
            datos?.data
        ].filter(objeto)) {
            for (const clave of [
                'warns',
                'warnings',
                'advertencias'
            ]) {
                agregarRegistros(
                    resultado.warns,
                    raiz[clave]?.[grupo],
                    grupo
                )
            }

            for (const clave of [
                'mutes',
                'muted',
                'silenciados'
            ]) {
                agregarRegistros(
                    resultado.mutes,
                    raiz[clave]?.[grupo],
                    grupo
                )
            }

            agregarRegistros(
                resultado.blacklist,
                raiz.blacklist,
                null
            )

            if (objeto(raiz.users)) {
                for (const [jid, usuario] of Object.entries(
                    raiz.users
                )) {
                    const identidad = ids(jid)

                    if (!validos(identidad)) continue

                    const datosGrupo =
                        usuario?.chats?.[grupo] ??
                        usuario?.groups?.[grupo] ??
                        usuario?.grupos?.[grupo]

                    const warn =
                        usuario?.warns?.[grupo] ??
                        usuario?.warnings?.[grupo] ??
                        usuario?.warn?.[grupo] ??
                        datosGrupo

                    if (cantidadWarns(warn) !== null) {
                        resultado.warns.disponible = true

                        resultado.warns.registros.push({
                            ids: identidad,
                            valor: warn
                        })
                    }

                    const mute =
                        usuario?.mutes?.[grupo] ??
                        usuario?.muted?.[grupo] ??
                        datosGrupo

                    if (estadoMute(mute) !== null) {
                        resultado.mutes.disponible = true

                        resultado.mutes.registros.push({
                            ids: identidad,
                            valor: mute
                        })
                    }
                }
            }
        }

        if (fuente.tipo === 'blacklist') {
            agregarRegistros(
                resultado.blacklist,
                datos.blacklist ??
                datos.usuarios ??
                datos.registros ??
                datos.users ??
                datos,
                null
            )
        }

        if (
            fuente.tipo === 'warn' ||
            fuente.tipo === 'mute'
        ) {
            const destino = fuente.tipo === 'warn'
                ? resultado.warns
                : resultado.mutes

            for (const lista of [
                datos,
                datos.usuarios,
                datos.registros,
                datos.users
            ]) {
                if (!Array.isArray(lista)) continue

                const registrosGrupo = lista.filter(
                    registro => grupoRegistro(registro) === grupo
                )

                if (registrosGrupo.length) {
                    agregarRegistros(
                        destino,
                        registrosGrupo,
                        grupo
                    )
                }
            }
        }
    }

    return resultado
}

// Historial de moderación

function clasificarEvento(evento) {
    const accion = String(
        evento?.accion ??
        evento?.action ??
        evento?.tipo ??
        evento?.type ??
        evento?.evento ??
        ''
    ).toLowerCase()

    const motivo = String(
        evento?.motivo ??
        evento?.reason ??
        evento?.causa ??
        evento?.source ??
        ''
    ).toLowerCase()

    const texto = `${accion} ${motivo}`

    if (
        /^(join|add|ingreso|entrada|ingresado)$/
            .test(accion)
    ) return 'ingresos'

    if (
        /^(leave|salida|abandono|left)$/
            .test(accion)
    ) return 'salidas'

    if (
        !/kick|expuls|remove|eliminado/
            .test(accion)
    ) return null

    if (
        /blacklist|lista.negra|\bln\b/
            .test(texto)
    ) return 'expulsadosLN'

    if (
        /warn|advertencia/
            .test(texto)
    ) return 'expulsadosWarn'

    if (
        /manual|admin|owner/
            .test(texto)
    ) return 'expulsadosManual'

    return 'otrasExpulsiones'
}

function eventoConfirmado(evento) {
    if (
        evento.success === false ||
        evento.exito === false ||
        evento.confirmado === false
    ) return false

    const estado = String(
        evento.status ??
        evento.estado ??
        ''
    ).toLowerCase()

    if (
        /failed|error|pendiente|pending|cancel/
            .test(estado)
    ) return false

    return evento.success === true ||
        evento.exito === true ||
        evento.confirmado === true ||
        /^(200|ok|success|completed|confirmado|expulsado|realizado)$/
            .test(estado)
}

function extraerHistorial(fuentes, grupo) {
    const resultado = {
        expulsadosLN: 0,
        expulsadosWarn: 0,
        expulsadosManual: 0,
        otrasExpulsiones: 0,
        ingresos: 0,
        salidas: 0,
        disponibles: new Set(),
        sinConfirmar: 0
    }

    const vistos = new Set()

    const clavesHistorial = [
        'historial',
        'history',
        'logs',
        'eventos',
        'events',
        'expulsiones',
        'moderacion',
        'moderation',
        'acciones',
        'actions',
        'audit'
    ]

    function revisar(lista, grupoImplicito = '') {
        if (!Array.isArray(lista)) return

        for (const evento of lista) {
            if (!objeto(evento)) continue

            const chat = grupoRegistro(evento) ||
                grupoImplicito

            if (chat !== grupo) continue

            const tipo = clasificarEvento(evento)

            if (!tipo) continue

            const fecha =
                evento.fecha ??
                evento.timestamp ??
                evento.time ??
                evento.createdAt ??
                evento.expulsadoAt

            const objetivo = ids(
                evento.target,
                evento.usuario,
                evento.user,
                evento.jid,
                evento.participant,
                evento.ids
            ).sort().join(',')

            const id = evento.eventId ??
                evento.logId ??
                evento.id

            const clave = fecha && objetivo
                ? `${grupo}|${tipo}|${objetivo}|${fecha}`
                : id && !normalizarJid(id)
                    ? `${grupo}|${tipo}|${id}`
                    : ''

            if (!clave) continue

            if (vistos.has(clave)) continue

            vistos.add(clave)

            if (
                tipo.startsWith('expulsados') ||
                tipo === 'otrasExpulsiones'
            ) {
                if (!eventoConfirmado(evento)) {
                    resultado.sinConfirmar++
                    continue
                }
            }

            resultado.disponibles.add(tipo)
            resultado[tipo]++
        }
    }

    for (const fuente of fuentes) {
        const datos = fuente.datos

        if (Array.isArray(datos)) {
            revisar(datos)
        }

        for (const clave of clavesHistorial) {
            revisar(datos?.[clave])
            revisar(datos?.[clave]?.[grupo], grupo)
            revisar(datos?.data?.[clave])
        }

        for (const bloque of obtenerBloquesGrupo(
            datos,
            grupo
        )) {
            if (fuente.tipo === 'historial') {
                revisar(bloque, grupo)
            }

            for (const clave of clavesHistorial) {
                revisar(bloque?.[clave], grupo)
            }
        }
    }

    return resultado
}

// Comparación de registros

function buscarDato(fuente, identidad, convertir) {
    const valores = []

    let pendiente = false

    for (const registro of fuente.registros) {
        const valor = convertir(registro.valor)

        if (valor === null) continue

        if (coinciden(registro.ids, identidad)) {
            if (!validos(ids(registro.ids, identidad))) {
                pendiente = true
                continue
            }

            valores.push(valor)

        } else if (
            !comparables(registro.ids, identidad) &&
            Boolean(valor)
        ) {
            pendiente = true
        }
    }

    const unicos = [...new Set(valores)]

    return {
        valor: unicos.length === 1
            ? unicos[0]
            : null,
        conflicto: unicos.length > 1,
        pendiente
    }
}

function etiqueta(jid) {
    return '@' + jid.split('@')[0]
}

function cantidad(valor, disponible) {
    return disponible
        ? String(valor)
        : 'N/D'
}

function cantidadHistorial(historial, clave) {
    return historial.disponibles.has(clave)
        ? String(historial[clave])
        : 'N/D'
}

async function enviar(conn, m, contenido) {
    if (pausado()) return

    if (
        !m.isGroup ||
        !m.chat?.endsWith('@g.us')
    ) return

    await conn.sendMessage(
        m.chat,
        contenido,
        { quoted: m }
    )
}

// Comando principal

const handler = async (m, contexto) => {
    const { conn } = contexto

    if (!m.isGroup) return
    if (!m.chat?.endsWith('@g.us')) return
    if (pausado()) return

    if (memoria.procesando.has(m.chat)) return

    if (
        memoria.procesando.size >= CONFIG.maxConcurrent
    ) return

    memoria.procesando.add(m.chat)

    let autorizado = false

    try {
        const cache = new Map()

        const identidadOwner = await comprobarOwner(
            conn,
            m,
            contexto,
            cache
        )

        if (!identidadOwner || pausado()) return

        autorizado = true

        if (m.key?.id) {
            try {
                await conn.sendMessage(m.chat, {
                    react: {
                        text: '📊',
                        key: m.key
                    }
                })
            } catch (error) {
                if (es429(error)) {
                    activarPausa()
                    return
                }
            }
        }

        const metadata = await conTimeout(
            conn.groupMetadata(m.chat)
        )

        if (!Array.isArray(metadata?.participants)) {
            throw new Error('Participantes no disponibles')
        }

        const lectura = await cargarFuentes()

        const moderacion = extraerModeracion(
            lectura.fuentes,
            m.chat
        )

        const historial = extraerHistorial(
            lectura.fuentes,
            m.chat
        )

        const owners = []

        for (const owner of obtenerOwners()) {
            const identidad = await resolverIdentidad(
                conn,
                owner,
                cache
            )

            if (identidad.length) {
                owners.push(identidad)
            }
        }

        owners.push(identidadOwner)

        const botIds = await resolverIdentidad(
            conn,
            ids(
                conn.user?.id,
                conn.user?.phoneNumber,
                normalizarJid(conn.user?.lid, 'lid')
            ),
            cache
        )

        const participantes = metadata.participants

        const advertidos = []
        const silenciados = []
        const bloqueados = []

        const menciones = new Set()

        let ownerMencion =
            normalizarJid(m.sender) ||
            identidadOwner[0]

        let administradores = 0
        let ownersPresentes = 0
        let usuariosNormales = 0
        let usuariosSinAdmin = 0

        let botAdmin = null

        let totalWarns = 0
        let warnUno = 0
        let warnDos = 0
        let warnLimite = 0

        let identidadesVerificadas = 0
        let identidadesPendientes = 0
        let moderacionPendiente = 0
        let consultasIdentidad = 0

        for (const participante of participantes) {
            if (pausado()) return

            const admin = [
                'admin',
                'superadmin'
            ].includes(participante.admin)

            if (admin) {
                administradores++
            } else {
                usuariosSinAdmin++
            }

            let identidad = idsParticipante(
                participante
            )

            if (!validos(identidad)) {
                identidadesPendientes++
                continue
            }

            const referencias = [
                ...owners,
                botIds,
                ...moderacion.warns.registros.map(
                    registro => registro.ids
                ),
                ...moderacion.mutes.registros.map(
                    registro => registro.ids
                ),
                ...moderacion.blacklist.registros.map(
                    registro => registro.ids
                )
            ].filter(item => item.length)

            const necesitaResolver = referencias.some(
                referencia =>
                    !coinciden(identidad, referencia) &&
                    !comparables(identidad, referencia)
            )

            if (
                necesitaResolver &&
                identidad.length === 1 &&
                consultasIdentidad < CONFIG.maxIdentidades
            ) {
                consultasIdentidad++

                identidad = await resolverIdentidad(
                    conn,
                    identidad,
                    cache
                )
            }

            if (!validos(identidad)) {
                identidadesPendientes++
                continue
            }

            const jid = normalizarJid(
                participante.id
            ) || identidad[0]

            const esBot = coinciden(
                identidad,
                botIds
            )

            const esOwner = owners.some(owner =>
                coinciden(identidad, owner) &&
                validos(ids(identidad, owner))
            )

            if (coinciden(identidad, identidadOwner)) {
                ownerMencion = jid
            }

            if (esBot) botAdmin = admin
            if (esOwner) ownersPresentes++

            const rolesConfirmados =
                botIds.length > 0 &&
                [botIds, ...owners].every(
                    referencia =>
                        coinciden(identidad, referencia) ||
                        comparables(identidad, referencia)
                )

            if (
                !esBot &&
                !esOwner &&
                !admin &&
                rolesConfirmados
            ) {
                usuariosNormales++
            }

            const warn = buscarDato(
                moderacion.warns,
                identidad,
                cantidadWarns
            )

            const mute = buscarDato(
                moderacion.mutes,
                identidad,
                estadoMute
            )

            const blacklist = buscarDato(
                moderacion.blacklist,
                identidad,
                estadoBlacklist
            )

            if (
                warn.conflicto ||
                mute.conflicto ||
                blacklist.conflicto ||
                warn.pendiente ||
                mute.pendiente ||
                blacklist.pendiente
            ) {
                moderacionPendiente++
            }

            if (
                rolesConfirmados &&
                !warn.pendiente &&
                !mute.pendiente &&
                !blacklist.pendiente &&
                !warn.conflicto &&
                !mute.conflicto &&
                !blacklist.conflicto
            ) {
                identidadesVerificadas++
            } else {
                identidadesPendientes++
            }

            if (
                !warn.conflicto &&
                typeof warn.valor === 'number' &&
                warn.valor > 0
            ) {
                totalWarns += warn.valor

                advertidos.push({
                    jid,
                    warns: warn.valor
                })

                if (warn.valor === 1) warnUno++

                if (
                    warn.valor === CONFIG.maxWarns - 1
                ) warnDos++

                if (
                    warn.valor >= CONFIG.maxWarns
                ) warnLimite++
            }

            if (
                !mute.conflicto &&
                mute.valor === true
            ) {
                silenciados.push(jid)
            }

            if (
                !blacklist.conflicto &&
                blacklist.valor === true
            ) {
                bloqueados.push(jid)
            }
        }

        menciones.add(ownerMencion)

        advertidos.sort(
            (a, b) => b.warns - a.warns
        )

        const listaWarns = []

        if (!moderacion.warns.disponible) {
            listaWarns.push(
                '┃ ⚪ Datos no disponibles.'
            )

        } else if (!advertidos.length) {
            listaWarns.push(
                '┃ Sin advertidos confirmados.'
            )

        } else {
            for (const usuario of advertidos.slice(
                0,
                CONFIG.maxListado
            )) {
                menciones.add(usuario.jid)

                const icono =
                    usuario.warns >= CONFIG.maxWarns
                        ? '🚨'
                        : usuario.warns === CONFIG.maxWarns - 1
                            ? '🔴'
                            : '🟡'

                listaWarns.push(
                    `┃ ${icono} ${etiqueta(usuario.jid)} — ${usuario.warns}/${CONFIG.maxWarns}`
                )
            }

            if (
                advertidos.length > CONFIG.maxListado
            ) {
                listaWarns.push(
                    `┃ … y ${advertidos.length - CONFIG.maxListado} más.`
                )
            }
        }

        function crearListado(lista, disponible, icono) {
            if (!disponible) {
                return '┃ ⚪ Datos no disponibles.'
            }

            if (!lista.length) {
                return '┃ Sin coincidencias confirmadas.'
            }

            const lineas = lista.slice(
                0,
                CONFIG.maxListado
            ).map(jid => {
                menciones.add(jid)

                return `┃ ${icono} ${etiqueta(jid)}`
            })

            if (lista.length > CONFIG.maxListado) {
                lineas.push(
                    `┃ … y ${lista.length - CONFIG.maxListado} más.`
                )
            }

            return lineas.join('\n')
        }

        const listaMute = crearListado(
            silenciados,
            moderacion.mutes.disponible,
            '🔇'
        )

        const listaBlacklist = crearListado(
            bloqueados,
            moderacion.blacklist.disponible,
            '🚫'
        )

        const fecha = new Intl.DateTimeFormat('es-UY', {
            timeZone: 'America/Montevideo',
            dateStyle: 'short',
            timeStyle: 'short'
        }).format(new Date())

        const porcentaje = participantes.length
            ? (
                identidadesVerificadas /
                participantes.length * 100
            ).toFixed(2)
            : '0.00'

        const diagnostico = []

        if (warnDos > 0) {
            diagnostico.push(
                `┃ ⚠️ ${warnDos} usuarios próximos al límite.`
            )
        }

        if (warnLimite > 0) {
            diagnostico.push(
                `┃ 🚨 ${warnLimite} usuarios alcanzaron el límite.`
            )
        }

        if (bloqueados.length > 0) {
            diagnostico.push(
                `┃ 🚫 ${bloqueados.length} bloqueados presentes.`
            )
        }

        if (botAdmin === false) {
            diagnostico.push(
                '┃ ⚠️ El bot no es administrador.'
            )
        }

        if (moderacionPendiente > 0) {
            diagnostico.push(
                `┃ 🆔 ${moderacionPendiente} revisiones pendientes.`
            )
        }

        if (historial.sinConfirmar > 0) {
            diagnostico.push(
                `┃ 📋 ${historial.sinConfirmar} expulsiones sin confirmar.`
            )
        }

        if (!diagnostico.length) {
            diagnostico.push(
                '┃ Sin incidencias confirmadas.'
            )
        }

        const informe = `
╭━━〔 📊 *ANÁLISIS ULTRA* 〕━━╮
┃
┃ 🏷️ *Grupo:* ${limpiar(metadata.subject)}
┃ 👑 *Owner:* ${etiqueta(ownerMencion)}
┃ 📅 *Fecha:* ${fecha}
┃
┣━━〔 👥 *PARTICIPANTES* 〕
┃
┃ 👥 Integrantes: *${participantes.length}*
┃ 👑 Owners identificados: *${ownersPresentes}*
┃ 🛡️ Administradores: *${administradores}*
┃ 👤 Sin permisos admin: *${usuariosSinAdmin}*
┃ 👤 Usuarios normales confirmados: *${usuariosNormales}*
┃ 🤖 Bot admin: *${botAdmin === null ? 'N/D' : botAdmin ? 'Sí' : 'No'}*
┃
┣━━〔 ⚠️ *ADVERTENCIAS* 〕
┃
┃ 👤 Advertidos: *${cantidad(advertidos.length, moderacion.warns.disponible)}*
┃ 📋 Warns acumulados: *${cantidad(totalWarns, moderacion.warns.disponible)}*
┃ 🟡 Usuarios con 1/3: *${cantidad(warnUno, moderacion.warns.disponible)}*
┃ 🔴 Usuarios con 2/3: *${cantidad(warnDos, moderacion.warns.disponible)}*
┃ 🚨 Límite alcanzado: *${cantidad(warnLimite, moderacion.warns.disponible)}*
┃
┣━━〔 🔨 *MODERACIÓN* 〕
┃
┃ 🚫 Expulsiones por LN: *${cantidadHistorial(historial, 'expulsadosLN')}*
┃ ⚠️ Expulsiones por warns: *${cantidadHistorial(historial, 'expulsadosWarn')}*
┃ 🔨 Expulsiones manuales: *${cantidadHistorial(historial, 'expulsadosManual')}*
┃ 📋 Otras expulsiones: *${cantidadHistorial(historial, 'otrasExpulsiones')}*
┃ 🔇 Silenciados actuales: *${cantidad(silenciados.length, moderacion.mutes.disponible)}*
┃ 🚫 Bloqueados presentes: *${cantidad(bloqueados.length, moderacion.blacklist.disponible)}*
┃
┣━━〔 📥 *MOVIMIENTOS* 〕
┃
┃ 📥 Ingresos registrados: *${cantidadHistorial(historial, 'ingresos')}*
┃ 📤 Salidas registradas: *${cantidadHistorial(historial, 'salidas')}*
┃
┣━━〔 ⚠️ *USUARIOS ADVERTIDOS* 〕
┃
${listaWarns.join('\n')}
┃
┣━━〔 🔇 *SILENCIADOS* 〕
┃
${listaMute}
┃
┣━━〔 🚫 *LISTA NEGRA PRESENTE* 〕
┃
${listaBlacklist}
┃
┣━━〔 🆔 *IDENTIFICACIÓN* 〕
┃
┃ ✅ Verificados: ${identidadesVerificadas}/${participantes.length}
┃ 🔄 Pendientes: ${identidadesPendientes}
┃ 📊 Cobertura: ${porcentaje}%
┃
┣━━〔 💾 *BASE DE DATOS* 〕
┃
┃ 📂 JSON encontrados: ${lectura.archivos}
┃ 📋 Fuentes consultadas: ${lectura.fuentes.length}
┃ ⚠️ Archivos no legibles: ${lectura.errores}
┃
┣━━〔 📋 *DIAGNÓSTICO* 〕
┃
${diagnostico.join('\n')}
┃
┃ ℹ️ N/D: dato no disponible.
┃ _Estadísticas del grupo actual._
┃
╰━━〔 *WHATSAPP-BOT* 〕━━╯
`.trim()

        await enviar(conn, m, {
            text: informe,
            mentions: [...menciones]
        })

    } catch (error) {
        if (es429(error)) {
            activarPausa()
            return
        }

        if (!autorizado) return

        try {
            await enviar(conn, m, {
                text: '⚠️ No se pudo completar el análisis del grupo.'
            })
        } catch (errorEnvio) {
            if (es429(errorEnvio)) {
                activarPausa()
            }
        }

    } finally {
        memoria.procesando.delete(m.chat)
    }
}

handler.command = /^(analisis|análisis|diagnostico|auditoria)$/i

handler.help = ['analisis']
handler.tags = ['owner']
handler.group = true

export default handler
