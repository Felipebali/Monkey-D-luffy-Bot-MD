
// 📂 plugins/doxear.js
// ☠️ ANUBIS V7.0 — BLACK FILES / OMEGA PROTOCOL
// 🔐 ROOT OWNER EDITION
// 🧪 Laboratorio de simulación

import { randomInt, randomBytes, createHash } from 'node:crypto'
import { createCanvas } from '@napi-rs/canvas'
import sharp from 'sharp'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import { z } from 'zod'

const CONFIG = {
    version: '7.0 BLACK OPS',
    reacciones: true,
    cooldown: 15000
}

const activos = new Set()
const cooldowns = new LRUCache({ max: 2000, ttl: CONFIG.cooldown })
const vistos = new LRUCache({ max: 10000, ttl: 600000 })
const cola = new PQueue({ concurrency: 2 })
const esquema = z.object({ id: z.string(), ipv4: z.string().regex(/^(192\.0\.2|198\.51\.100|203\.0\.113)\.\d+$/), hostname: z.string().endsWith('.invalid'), latencia: z.number(), integridad: z.number().min(0).max(100) }).passthrough()

async function tarjeta(d, modo) {
    esquema.parse(d)
    const c = createCanvas(1000, 1260)
    const g = c.getContext('2d')
    g.fillStyle = '#090d12'; g.fillRect(0, 0, 1000, 1260)
    const txt = (s,x,y,size=28,color='#e2e8f0') => { g.font = `${size}px monospace`; g.fillStyle=color; g.fillText(String(s),x,y) }
    const line = y => { g.fillStyle='#263039'; g.fillRect(48,y,904,2) }
    const green='#4ade80', red='#ef4444'
    txt('ANUBIS / OMEGA PROTOCOL',48,70,36,red)
    txt(modo === 'terminal' ? 'ROOT TERMINAL' : modo === 'expediente' ? 'BLACK ARCHIVE' : 'BLACK FILES',48,140,62)
    txt('V7.0   /   INFORME FICTICIO',48,190,25,'#94a3b8')
    line(220)
    txt('CASE: '+d.id,48,265,30,green)
    txt('CLASS: '+d.clasificacion,48,310,26)
    txt(d.fecha,48,350,24)
    line(380)
    txt('01 / NETWORK INTELLIGENCE',48,425,29,red)
    const rows = ['IPv4: '+d.ipv4,'IPv6: '+d.ipv6,'HOST: '+d.hostname,'ASN: '+d.asn+'   PORT: '+d.puerto,'NODE: '+d.nodo+'   PROTOCOL: '+d.protocolo]
    rows.forEach((v,i)=>txt(v,48,475+i*42,27,green))
    line(670)
    txt('02 / DEVICE PROFILE',48,715,29,red)
    txt(d.sistema+' / '+d.arquitectura,48,765)
    txt('RAM: '+d.memoria+' GB   STORAGE: '+d.almacenamiento+' GB',48,810,26)
    line(840)
    txt('03 / NETWORK TELEMETRY',48,885,29,red)
    txt('RTT '+d.latencia+'ms   PKT '+d.paquetes+'   LOSS '+d.perdida+'%',48,930,25,green)
    for(let i=0;i<36;i++){const h=randomInt(8,65);g.fillStyle=green;g.fillRect(48+i*25,1020-h,13,h)}
    txt('INTEGRITY / '+d.integridad+'%',48,1070,26)
    g.fillStyle='#263039';g.fillRect(48,1090,904,12);g.fillStyle=green;g.fillRect(48,1090,904*d.integridad/100,12)
    txt('PROCESS COMPLETED',48,1150,30,green)
    txt('WHATSAPP-BOT / Datos ficticios, sin rastreo real',48,1210,23,'#94a3b8')
    return sharp(c.toBuffer('image/png')).jpeg({quality:88}).toBuffer()
}

const elegir = a => a[randomInt(a.length)]

const hex = n =>
    randomBytes(n).toString('hex').toUpperCase()

// ============================================================
// 🆔 IDENTIDADES PN / LID
// ============================================================

function normalizeJid(value) {

    let jid = String(value || '')
        .trim()
        .replace(/:\d+(?=@)/g, '')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {
        jid = jid.replace(/^\+/, '') + '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function obtenerUsuario(m) {

    const contextos = [
        m.msg?.contextInfo,
        m.contextInfo,
        m.message?.extendedTextMessage?.contextInfo
    ].filter(Boolean)

    const menciones = [
        ...(m.mentionedJid || []),
        ...contextos.flatMap(c => c.mentionedJid || [])
    ]

    const citado = contextos.find(
        c => c.stanzaId || c.quotedMessage
    )

    return normalizeJid(
        menciones[0] ||
        citado?.participant ||
        m.quoted?.key?.participant ||
        m.quoted?.sender ||
        m.key?.participant ||
        m.sender
    )
}

// ============================================================
// 🌐 INFRAESTRUCTURA VIRTUAL
// ============================================================

const REDES = [
    {
        nombre: 'Anubis Research Network',
        prefijo: '192.0.2',
        asn: 'AS64512',
        nodo: 'ANB-01'
    },
    {
        nombre: 'Phantom Virtual Systems',
        prefijo: '198.51.100',
        asn: 'AS64513',
        nodo: 'PHT-07'
    },
    {
        nombre: 'Black Operations Lab',
        prefijo: '203.0.113',
        asn: 'AS64514',
        nodo: 'BLK-09'
    }
]

const SECTORES = [
    'ALPHA',
    'OMEGA',
    'DELTA',
    'SIGMA',
    'PHANTOM',
    'ANUBIS',
    'BLACK',
    'ZERO'
]

const DISPOSITIVOS = [
    'Mobile Virtual Device',
    'Android Test Environment',
    'iOS Simulation Instance',
    'Linux Virtual Workstation',
    'Windows Virtual Machine'
]

const SISTEMAS = [
    'Android Virtual',
    'iOS Virtual',
    'Linux x86_64',
    'Windows Virtual',
    'Anubis Research OS'
]

const CLASIFICACIONES = [
    'RESTRICTED',
    'CONFIDENTIAL',
    'BLACK LEVEL',
    'OMEGA LEVEL',
    'LEVEL 05'
]

// ============================================================
// 📊 GENERAR INFORME SINTÉTICO
// ============================================================

function generarInforme() {

    const red = elegir(REDES)

    const informe = {

        id: `ANB-${hex(5)}`,
        operacion: `OP-${hex(3)}`,
        sesion: hex(8),

        fecha: new Date().toLocaleString('es-UY', {
            timeZone: 'America/Montevideo',
            hour12: false
        }),

        ipv4: `${red.prefijo}.${randomInt(1, 255)}`,

        ipv6: `2001:db8:${hex(2).toLowerCase()}::${hex(2).toLowerCase()}`,

        hostname: `node-${hex(3).toLowerCase()}.invalid`,

        dns: '192.0.2.53',

        asn: red.asn,

        proveedor: red.nombre,

        nodo: red.nodo,

        puerto: randomInt(49152, 65536),

        protocolo: elegir(['TCP', 'UDP', 'QUIC']),

        cifrado: elegir([
            'TLS 1.3 / AES-256-GCM',
            'TLS 1.3 / ChaCha20-Poly1305'
        ]),

        latencia: randomInt(15, 150),

        jitter: randomInt(1, 15),

        paquetes: randomInt(2000, 15000),

        saltos: randomInt(3, 15),

        perdida: (randomInt(0, 20) / 10).toFixed(1),

        dispositivo: elegir(DISPOSITIVOS),

        sistema: elegir(SISTEMAS),

        arquitectura: elegir([
            'ARM64',
            'x86_64'
        ]),

        memoria: elegir([4, 6, 8, 12, 16]),

        almacenamiento: elegir([
            64, 128, 256, 512
        ]),

        sector: elegir(SECTORES),

        cuadrante: `${elegir(['A', 'B', 'C', 'X'])}-${randomInt(10, 100)}`,

        clasificacion: elegir(CLASIFICACIONES),

        integridad: randomInt(95, 101)
    }

    informe.hash = createHash('sha256')
        .update(JSON.stringify(informe))
        .digest('hex')

    return informe
}

// ============================================================
// 📊 BARRA VISUAL
// ============================================================

function barra(n) {

    const bloques = Math.round(n / 10)

    return '█'.repeat(bloques) +
        '░'.repeat(10 - bloques)
}

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function reaccionar(conn, m, emoji) {

    if (!CONFIG.reacciones) return

    try {

        if (typeof m.react === 'function') {

            await m.react(emoji)

        } else if (m.key?.id) {

            await conn.sendMessage(m.chat, {
                react: {
                    text: emoji,
                    key: m.key
                }
            })
        }

    } catch {}
}

// ============================================================
// ☠️ INFORME BLACK OPS
// ============================================================

function blackOps(d, who) {

    return `╔══════════════════╗
     ☠️ *BLACK OPS*
   *ANUBIS PROTOCOL*
╚══════════════════╝

🧪 *SIMULACIÓN DE LABORATORIO*

\`\`\`
ACCESS LEVEL: ROOT
MODULE: NETWORK ANALYSIS
ENGINE: ANUBIS V7.0
STATUS: COMPLETED
MODE: SYNTHETIC DATA
\`\`\`

━━━━━━━━━━━━━━━━━━

📁 *REGISTRO DE OPERACIÓN*

• Participante: @${who.split('@')[0]}
• Expediente: ${d.id}
• Operación: ${d.operacion}
• Clasificación: ${d.clasificacion}
• Fecha: ${d.fecha}

━━━━━━━━━━━━━━━━━━

🌐 *INFRAESTRUCTURA VIRTUAL*

• IPv4: ${d.ipv4}
• IPv6: ${d.ipv6}
• ASN privado: ${d.asn}
• DNS: ${d.dns}
• Proveedor virtual: ${d.proveedor}
• Hostname: ${d.hostname}
• Puerto: ${d.puerto}

━━━━━━━━━━━━━━━━━━

📡 *ANÁLISIS DE RED SIMULADO*

• Protocolo: ${d.protocolo}
• Latencia: ${d.latencia} ms
• Jitter: ${d.jitter} ms
• Paquetes: ${d.paquetes}
• Saltos: ${d.saltos}
• Pérdida: ${d.perdida}%

━━━━━━━━━━━━━━━━━━

💻 *DISPOSITIVO DE PRUEBA*

• Modelo: ${d.dispositivo}
• Sistema: ${d.sistema}
• Arquitectura: ${d.arquitectura}
• RAM: ${d.memoria} GB
• Almacenamiento: ${d.almacenamiento} GB

━━━━━━━━━━━━━━━━━━

🛰️ *SECTOR VIRTUAL*

• Entorno: LABORATORIO
• Sector: ${d.sector}
• Cuadrante: ${d.cuadrante}
• Nodo: ${d.nodo}

━━━━━━━━━━━━━━━━━━

🔐 *SEGURIDAD DE SESIÓN*

• Cifrado: ${d.cifrado}
• Sesión: ${d.sesion}
• Firma SHA-256:

${d.hash}

━━━━━━━━━━━━━━━━━━

📊 *INTEGRIDAD*

${barra(d.integridad)} ${d.integridad}%

✅ Informe sintético generado.
🔒 Operación finalizada.

Todos los datos técnicos son ficticios y no describen al participante real.

╔══════════════════╗
    ☠️ *ANUBIS V7.0*
    *WHATSAPP-BOT*
╚══════════════════╝`
}

// ============================================================
// 🖥️ MODO TERMINAL
// ============================================================

function terminal(d, who) {

    return `╭━━〔 🖥️ *ANUBIS TERMINAL* 〕━━╮

🧪 *ENTORNO DE SIMULACIÓN*

👤 Participante: @${who.split('@')[0]}

\`\`\`
root@anubis-lab:~#

[OK] Initializing sandbox
[OK] Generating virtual host
[OK] Assigning test IPv4
[OK] Assigning test IPv6
[OK] Loading network profile
[OK] Creating device profile
[OK] Calculating checksum

CASE: ${d.id}
IPV4: ${d.ipv4}
ASN: ${d.asn}
PORT: ${d.puerto}
RTT: ${d.latencia}ms
NODE: ${d.nodo}
ZONE: ${d.cuadrante}

[██████████] 100%

EXIT CODE: 0
MODE: SIMULATION
\`\`\`

🔐 *Firma del informe:*

${d.hash}

No se realizó ninguna conexión ni rastreo real.

╰━━━━━━━━━━━━━━━━╯
      ☠️ *ANUBIS PROTOCOL*`
}

// ============================================================
// 📂 MODO EXPEDIENTE
// ============================================================

function expediente(d, who) {

    return `╭━━〔 📁 *BLACK ARCHIVE* 〕━━╮

🧪 *ARCHIVO FICTICIO DE PRUEBA*

🔒 Clasificación: ${d.clasificacion}

━━━━━━━━━━━━━━━━━━

👤 Participante: @${who.split('@')[0]}
🆔 Registro: ${d.id}
📅 Fecha: ${d.fecha}

🌐 *PERFIL VIRTUAL*

• IP: ${d.ipv4}
• ASN: ${d.asn}
• Red: ${d.proveedor}
• Nodo: ${d.nodo}
• Sistema: ${d.sistema}

🛰️ *SECTOR SIMULADO*

• Sector: ${d.sector}
• Cuadrante: ${d.cuadrante}

🔐 *VALIDACIÓN*

• Sesión: ${d.sesion}
• Integridad: ${d.integridad}%
• Estado: ARCHIVADO

━━━━━━━━━━━━━━━━━━

ℹ️ Datos generados aleatoriamente.
Sin información privada real.

╰━━━━━━━━━━━━━━━━╯
      ☠️ *BLACK OPS V7.0*`
}

// ============================================================
// 📋 MENÚ
// ============================================================

function menu(p) {

    return `╭━━〔 ☠️ *ANUBIS PROTOCOL* 〕━━╮

🔐 ROOT OWNER EDITION
🧪 Laboratorio de inteligencia informática

━━━━━━━━━━━━━━━━━━

📡 *BLACK OPS*
${p}doxear

🖥️ *TERMINAL*
${p}doxear terminal

📁 *EXPEDIENTE*
${p}doxear expediente

🎲 *ALEATORIO*
${p}doxear random

━━━━━━━━━━━━━━━━━━

💡 Informes ficticios generados localmente.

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
        usedPrefix = '.'
    }
) => {

    if (!conn || !m.isGroup || !String(m.chat).endsWith('@g.us')) return

    const key = m.key?.id ? `${m.chat}:${m.key.id}` : ''
    if (key && vistos.has(key)) return
    if (activos.has(m.chat) || cooldowns.has(m.chat)) return
    if (cola.size + cola.pending >= 12) return
    activos.add(m.chat)
    cooldowns.set(m.chat, true)
    if (key) vistos.set(key, true)

    try {

        let modo = String(text)
            .trim()
            .toLowerCase()
            .split(/\s+/)[0]

        if (
            ['menu', 'menú', 'help', 'ayuda']
                .includes(modo)
        ) {

            await reaccionar(conn, m, '📋')

            return await m.reply(
                menu(usedPrefix)
            )
        }

        const who = obtenerUsuario(m)

        if (!who) return

        if (modo === 'random') {

            modo = elegir([
                'black',
                'terminal',
                'expediente'
            ])
        }

        const emojis = {
            terminal: '🖥️',
            expediente: '📁',
            black: '☠️'
        }

        await reaccionar(
            conn,
            m,
            emojis[modo] || '☠️'
        )

        const datos = generarInforme()

        let mensaje

        switch (modo) {

            case 'terminal':

                mensaje = terminal(datos, who)

                break

            case 'expediente':
            case 'clasificado':

                mensaje = expediente(datos, who)

                break

            default:

                mensaje = blackOps(datos, who)
        }

        const imagen = await cola.add(() => tarjeta(datos, modo === 'clasificado' ? 'expediente' : modo))
        await conn.sendMessage(m.chat, {
            image: imagen,
            caption: modo === 'terminal' || modo === 'expediente' || modo === 'clasificado'
                ? mensaje.replace(/(?:👤 )?Participante: @[^\n]+\n/g, '')
                : `☠️ *ANUBIS V7.0 — BLACK FILES*\n📁 Expediente: ${datos.id}\n🔒 ${datos.clasificacion}\n\nInforme ficticio · Sin rastreo real.`
        })

    } catch (error) {

        console.warn(
            '[ANUBIS]',
            error?.message || 'Error desconocido'
        )

    } finally {

        activos.delete(m.chat)
    }
}

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

handler.help = ['doxear']

handler.tags = ['owner']

handler.command =
    /^(doxear|blackops|anubiscan|darkscan|osintfake)$/i

handler.rowner = true
handler.group = true

export default handler
