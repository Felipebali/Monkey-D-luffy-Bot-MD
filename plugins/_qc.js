
/**
 * 📂 plugins/_qc.js
 * ============================================================
 * WHATSAPP-BOT — QUOTE STICKER ULTRA V4.4
 * Premium Edition
 * ============================================================
 * 10 estilos premium.
 * Avatares aleatorios.
 * Compatible con PN / LID.
 * Fuentes alternativas y emojis a color (método de fuentes compartido con TTP).
 * WebP transparente de 512x512.
 * Sin cooldown.
 * Independiente de .juegos.
 * Exclusivamente en grupos.
 * ============================================================
 */

import {
    createCanvas,
    loadImage,
    GlobalFonts
} from '@napi-rs/canvas'

import sharp from 'sharp'
import { createRequire } from 'node:module'
import { randomInt } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'
import path from 'node:path'

const require = createRequire(import.meta.url)

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const CONFIG = {
    maxLength: 500,
    maxConcurrent: 3,
    maxPhoto: 3 * 1024 * 1024,
    maxSticker: 100 * 1024,
    timeout: 5000,
    photoBudget: 12000
}

const processing = new Set()

const segmenter = new Intl.Segmenter('es', {
    granularity: 'grapheme'
})

const graphemes = text =>
    Array.from(
        segmenter.segment(String(text)),
        x => x.segment
    )

// ============================================================
// 🎨 10 ESTILOS PREMIUM
// ============================================================

const STYLES = {

    dark: [
        'WhatsApp Dark',
        '#202C33',
        '#202C33',
        '#FFFFFF',
        '#53BDEB'
    ],

    claro: [
        'WhatsApp Light',
        '#F1F5F9',
        '#E2E8F0',
        '#17212B',
        '#006B54'
    ],

    neon: [
        'Neon Edition',
        '#19102D',
        '#35215B',
        '#FFFFFF',
        '#D8A4FF'
    ],

    gold: [
        'Royal Gold',
        '#17130D',
        '#382B13',
        '#FFF4CF',
        '#FFD76A'
    ],

    love: [
        'Love Edition',
        '#542039',
        '#78294C',
        '#FFF0F6',
        '#FFB4D2'
    ],

    ocean: [
        'Ocean Edition',
        '#102C48',
        '#145D78',
        '#FFFFFF',
        '#7DD3FC'
    ],

    sunset: [
        'Sunset Edition',
        '#552235',
        '#843C25',
        '#FFF5E8',
        '#FFD09A'
    ],

    bosque: [
        'Forest Edition',
        '#13332B',
        '#205744',
        '#F0FFF4',
        '#A7F3D0'
    ],

    hielo: [
        'Ice Edition',
        '#E0F2FE',
        '#C7E7F7',
        '#163449',
        '#075985'
    ],

    galaxy: [
        'Galaxy Edition',
        '#120C2A',
        '#35214C',
        '#F5F3FF',
        '#C4B5FD'
    ]
}

// ============================================================
// 🎨 ALIAS DE ESTILOS
// ============================================================

const ALIASES = new Map([
    ['oscuro', 'dark'],
    ['light', 'claro'],
    ['oro', 'gold'],
    ['amor', 'love'],
    ['oceano', 'ocean'],
    ['forest', 'bosque'],
    ['ice', 'hielo'],
    ['galaxia', 'galaxy'],
    ['azar', 'random']
])

const COLORS = [
    '#53BDEB',
    '#82E0AA',
    '#FFCB6B',
    '#F48FB1',
    '#C792EA',
    '#FF7B7B'
]

const hasStyle = key =>
    Object.prototype.hasOwnProperty.call(
        STYLES,
        key
    )

// ============================================================
// 🔤 FUENTES ROBOTO
// ============================================================

function registerFont(file, family) {

    try {

        return GlobalFonts.registerFromPath(
            require.resolve(
                '@fontsource/roboto/files/' + file
            ),
            family
        )

    } catch {

        return false
    }
}

const regular = registerFont(
    'roboto-latin-400-normal.woff',
    'QCRobotoRegular'
)

const bold = registerFont(
    'roboto-latin-700-normal.woff',
    'QCRobotoBold'
)

// ============================================================
// 😂 EMOJIS A COLOR — COMPATIBLE CON TTP V2.4
// ============================================================
// Reutiliza TTPEmoji si TTP ya cargó la fuente. Si QC inicia antes,
// busca de manera independiente en las mismas rutas que TTP.
// También acepta la fuente de la edición QC anterior, si existe.

const EMOJI_ALIAS = 'TTPEmoji'
let emojiFamily = 'Noto Color Emoji'

function fontRegistered(family) {
    try {
        return typeof GlobalFonts.has === 'function' && GlobalFonts.has(family)
    } catch {
        return false
    }
}

function loadEmojiFont() {
    if (fontRegistered(EMOJI_ALIAS)) {
        emojiFamily = EMOJI_ALIAS
        console.log('[QC] Reutilizando fuente de emojis del TTP.')
        return true
    }

    const candidates = [
        path.resolve(process.cwd(), 'fonts/NotoColorEmoji.ttf'),
        path.resolve(process.cwd(), 'assets/fonts/NotoColorEmoji.ttf'),
        path.resolve(process.cwd(), 'media/fonts/NotoColorEmoji.ttf'),
        path.resolve(process.cwd(), 'src/fonts/NotoColorEmoji.ttf'),
        '/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf',
        '/usr/share/fonts/noto/NotoColorEmoji.ttf',
        '/usr/local/share/fonts/NotoColorEmoji.ttf',
        'C:/Windows/Fonts/seguiemj.ttf',
        path.resolve(process.cwd(), 'assets/qc/NotoColorEmoji.ttf'),
        fileURLToPath(new URL('../assets/qc/NotoColorEmoji.ttf', import.meta.url)),
        fileURLToPath(new URL('./qc-assets/NotoColorEmoji.ttf', import.meta.url))
    ]

    for (const fontFile of new Set(candidates)) {
        try {
            if (existsSync(fontFile) &&
                GlobalFonts.registerFromPath(fontFile, EMOJI_ALIAS)) {
                emojiFamily = EMOJI_ALIAS
                console.log('[QC] Fuente de emojis compatible con TTP cargada.')
                return true
            }
        } catch {}
    }

    console.warn('[QC] Usando las fuentes de emojis del sistema, igual que TTP.')
    return false
}

loadEmojiFont()

function fuenteEmoji(tam) {
    return `400 ${tam}px "${emojiFamily}", "Noto Color Emoji", "Segoe UI Emoji", "Apple Color Emoji", sans-serif`
}

function setFont(ctx, size, strong = false) {
    const family = strong && bold
        ? 'QCRobotoBold'
        : regular
            ? 'QCRobotoRegular'
            : 'sans-serif'

    // Los emojis se dibujan aparte: no poner su fuente en la cadena principal,
    // porque algunas versiones de Skia eligen la fuente de emojis para letras.
    ctx.font =
        `${strong && !bold ? 'bold ' : ''}${size}px ${family}`
}

// Separa por grafemas, no por unidades UTF-16. Así conserva los tonos de piel,
// banderas, corazones, teclas y secuencias unidas por ZWJ.
function isEmoji(part) {
    return !part.includes('\uFE0E') &&
        /[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}\u20E3\uFE0F]/u.test(part)
}

function richLayout(ctx, text) {
    const normalFont = ctx.font
    const size = Number(normalFont.match(/([\d.]+)px/)?.[1]) || 27
    const colorFont = fuenteEmoji(size)

    if (!text || !/[\p{Extended_Pictographic}\p{Emoji_Presentation}\p{Regional_Indicator}\u20E3\uFE0F]/u.test(text)) {
        return [{ text, font: normalFont, width: ctx.measureText(text).width }]
    }

    const runs = []
    let plain = ''
    const flush = () => {
        if (!plain) return
        runs.push({ text: plain, font: normalFont })
        plain = ''
    }

    for (const part of graphemes(text)) {
        if (isEmoji(part)) {
            flush()
            // Cada emoji se dibuja completo, incluso cuando tiene varios codepoints.
            runs.push({ text: part, font: colorFont })
        } else {
            plain += part
        }
    }
    flush()

    try {
        for (const run of runs) {
            ctx.font = run.font
            run.width = ctx.measureText(run.text).width
        }
        return runs
    } finally {
        ctx.font = normalFont
    }
}

function measureRichText(ctx, text) {
    return richLayout(ctx, text).reduce((sum, run) => sum + run.width, 0)
}

function drawRichText(ctx, text, x, y, maxWidth) {
    const runs = richLayout(ctx, text)
    const width = runs.reduce((sum, run) => sum + run.width, 0)
    if (!width) return

    ctx.save()
    try {
        ctx.translate(x, y)
        // Mismo criterio de ajuste horizontal que fillText(maxWidth).
        if (width > maxWidth) ctx.scale(maxWidth / width, 1)
        let offset = 0
        for (const run of runs) {
            ctx.font = run.font
            ctx.fillText(run.text, offset, 0)
            offset += run.width
        }
    } finally {
        ctx.restore()
    }
}

// ============================================================
// 📚 MENÚ DEL QC
// ============================================================

function menu(p) {

    return `╭━━〔 💬 *QC ULTRA V4.4* 〕━━╮
┃
┃ 📝 ${p}qc Hola mundo
┃ 💬 Citá un mensaje con ${p}qc
┃ 🎨 Elegí un estilo con --estilo
┃
╰━━━━━━━━━━━━━━━━━━╯

*🎨 ESTILOS DISPONIBLES*

${Object.entries(STYLES)
    .map(([k, v]) => `• --${k} — ${v[0]}`)
    .join('\n')}

• --random — Aleatorio

*💡 EJEMPLOS*

${p}qc --gold Hola mundo
${p}qc --love Te quiero
${p}qc --neon Buenas noches

También podés citar un mensaje y escribir:
${p}qc --random

📏 Máximo ${CONFIG.maxLength} caracteres.
📚 Menú: ${p}menuqc

> WHATSAPP-BOT • Premium Edition`
}

// ============================================================
// 🎨 IDENTIFICAR ESTILO Y TEXTO
// ============================================================

function parseInput(input) {

    const match = input.match(
        /^--([^\s]+)(?:\s+|$)/u
    )

    if (!match) {

        return {
            style: 'dark',
            text: input
        }
    }

    const raw = match[1].toLowerCase()

    const style =
        ALIASES.get(raw) || raw

    if (
        style !== 'random' &&
        !hasStyle(style)
    ) {

        return null
    }

    return {
        style,
        text: input.slice(match[0].length).trim()
    }
}

// ============================================================
// 👤 NORMALIZAR IDENTIDADES PN / LID
// ============================================================

function normalize(jid) {

    if (typeof jid !== 'string') return ''

    jid = jid
        .trim()
        .replace(/:\d+@/, '@')
        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?[\d -]+$/.test(jid)) {

        jid =
            jid.replace(/\D/g, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(lid|s\.whatsapp\.net)$/.test(jid)
        ? jid
        : ''
}

function addIds(set, values) {

    for (const value of values) {

        const id = normalize(value)

        if (id) set.add(id)
    }
}

// ============================================================
// ⏱️ CONTROL DE CONSULTAS LENTAS
// ============================================================

async function timed(
    fn,
    ms = CONFIG.timeout
) {

    if (ms <= 0) return null

    let timer

    try {

        return await Promise.race([

            Promise.resolve().then(fn),

            new Promise(resolve => {

                timer = setTimeout(
                    () => resolve(null),
                    ms
                )
            })
        ])

    } catch {

        return null

    } finally {

        clearTimeout(timer)
    }
}

// ============================================================
// 👥 IDENTIDADES DE PARTICIPANTES
// ============================================================

function participantIds(p) {

    return [
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber
    ]
        .map(normalize)
        .filter(Boolean)
}

// ============================================================
// 🔧 RESOLVER AUTOR DEL STICKER
// ============================================================

async function resolveIdentity(
    conn,
    m,
    source,
    values,
    groupMetadata,
    participants
) {

    const ids = new Set()

    addIds(ids, values)

    if (!ids.size) return null

    let name =
        source.pushName ||
        source.name ||
        ''

    const mapping =
        conn.signalRepository?.lidMapping

    // Resolver identidades simultáneamente.

    const mapped = await Promise.all(

        [...ids].slice(0, 4).map(async id => {

            const decode =
                typeof conn.decodeJid === 'function'

                    ? timed(
                        () => conn.decodeJid(id),
                        1500
                    )

                    : null

            const alternate = id.endsWith('@lid')

                ? typeof mapping?.getPNForLID === 'function'

                    ? timed(
                        () => mapping.getPNForLID(id),
                        1500
                    )

                    : null

                : typeof mapping?.getLIDForPN === 'function'

                    ? timed(
                        () => mapping.getLIDForPN(id),
                        1500
                    )

                    : null

            return Promise.all([
                decode,
                alternate
            ])
        })
    )

    addIds(ids, mapped.flat())

    // Reutilizar metadata del handler.

    let members =
        groupMetadata?.participants ||
        participants

    if (
        !Array.isArray(members) ||
        !members.length
    ) {

        const metadata =
            typeof conn.groupMetadata === 'function'

                ? await timed(
                    () => conn.groupMetadata(m.chat),
                    3000
                )

                : null

        members =
            metadata?.participants || []
    }

    const member = members.find(
        p => p &&
            participantIds(p).some(
                id => ids.has(id)
            )
    )

    if (member) {

        addIds(
            ids,
            participantIds(member)
        )

        // CORREGIDO V4.1
        // Compatible con analizadores antiguos.

        if (!name) {

            name =
                member.notify ||
                member.name ||
                ''
        }
    }

    const candidates =
        [...ids].slice(0, 4)

    // Evitar números e identificadores como nombre.

    const validName = value => {

        const s = String(
            value || ''
        ).trim()

        return s &&
            !/^\+?[\d\s-]+$/.test(s) &&
            !/@(?:lid|s\.whatsapp\.net)/i.test(s)
    }

    if (!validName(name)) {

        name = ''

        // Buscar en contactos locales.

        for (const id of candidates) {

            const contact =
                conn.contacts?.[id]

            const local =
                contact?.notify ||
                contact?.name

            if (validName(local)) {

                name = local

                break
            }
        }

        // Consultar nombres simultáneamente.

        if (
            !name &&
            typeof conn.getName === 'function'
        ) {

            const names = await Promise.all(

                candidates.map(id =>
                    timed(
                        () => conn.getName(id),
                        1500
                    )
                )
            )

            name =
                names.find(validName) ||
                ''
        }
    }

    // Limpiar nombre.

    name = graphemes(

        String(name || 'Usuario')

            .replace(
                /[\r\n\t\u0000-\u001f]/g,
                ' '
            )

            .trim()

    )
        .slice(0, 60)
        .join('') || 'Usuario'

    const jid = candidates.find(
        id => id.endsWith('@s.whatsapp.net')
    ) || candidates[0]

    return {
        name,
        jid,
        candidates
    }
}

// ============================================================
// 🔐 VALIDAR URL DE FOTO DE PERFIL
// ============================================================

function allowedUrl(value) {

    try {

        const url = new URL(value)

        return url.protocol === 'https:' &&

            !url.username &&
            !url.password &&
            !url.port &&

            [
                'whatsapp.net',
                'whatsapp.com',
                'fbcdn.net'
            ].some(d =>
                url.hostname === d ||
                url.hostname.endsWith('.' + d)
            )

    } catch {

        return false
    }
}

// ============================================================
// 📥 DESCARGAR FOTO CON LÍMITE
// ============================================================

async function downloadPhoto(url, ms) {

    if (
        !allowedUrl(url) ||
        ms <= 0
    ) {

        return null
    }

    const response = await fetch(url, {

        redirect: 'error',

        signal: AbortSignal.timeout(ms)
    })

    if (
        !response.ok ||
        !response.body
    ) {

        await response.body?.cancel().catch(() => {})

        return null
    }

    if (
        Number(
            response.headers.get('content-length')
        ) > CONFIG.maxPhoto
    ) {

        await response.body.cancel().catch(() => {})

        return null
    }

    const reader =
        response.body.getReader()

    const chunks = []

    let total = 0

    try {

        while (true) {

            const {
                done,
                value
            } = await reader.read()

            if (done) break

            total += value.byteLength

            if (total > CONFIG.maxPhoto) {

                return null
            }

            chunks.push(
                Buffer.from(value)
            )
        }

        return total

            ? Buffer.concat(chunks, total)

            : null

    } finally {

        await reader.cancel().catch(() => {})

        reader.releaseLock()
    }
}

// ============================================================
// 📸 OBTENER FOTO DE PERFIL
// ============================================================

async function getAvatar(conn, candidates) {

    if (
        typeof conn.profilePictureUrl !== 'function'
    ) {

        return null
    }

    const deadline =
        Date.now() + CONFIG.photoBudget

    for (const id of candidates) {

        if (Date.now() >= deadline) break

        try {

            const url = await timed(

                () => conn.profilePictureUrl(
                    id,
                    'image'
                ),

                Math.min(
                    CONFIG.timeout,
                    deadline - Date.now()
                )
            )

            if (!url) continue

            const buffer = await downloadPhoto(

                url,

                Math.min(
                    CONFIG.timeout,
                    deadline - Date.now()
                )
            )

            if (!buffer) continue

            const png = await sharp(
                buffer,
                {
                    limitInputPixels: 16000000
                }
            )

                .rotate()

                .resize(256, 256, {
                    fit: 'cover'
                })

                .png()

                .toBuffer()

            const avatar =
                await loadImage(png)

            if (
                avatar?.width &&
                avatar?.height
            ) {

                return avatar
            }

        } catch {}
    }

    return null
}

// ============================================================
// 🔲 RECTÁNGULO REDONDEADO
// ============================================================

function rounded(
    ctx,
    x,
    y,
    w,
    h,
    r
) {

    r = Math.min(
        r,
        w / 2,
        h / 2
    )

    ctx.beginPath()

    ctx.moveTo(x + r, y)

    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)

    ctx.closePath()
}

// ============================================================
// 🔵 CÍRCULO VECTORIAL
// ============================================================

function circle(ctx, x, y, r, color) {

    ctx.beginPath()

    ctx.arc(
        x,
        y,
        r,
        0,
        Math.PI * 2
    )

    ctx.fillStyle = color

    ctx.fill()
}

// ============================================================
// 🔷 POLÍGONO VECTORIAL
// ============================================================

function polygon(ctx, points, color) {

    ctx.beginPath()

    points.forEach(([x, y], i) =>

        i

            ? ctx.lineTo(x, y)

            : ctx.moveTo(x, y)
    )

    ctx.closePath()

    ctx.fillStyle = color

    ctx.fill()
}

// ============================================================
// 🤖 AVATARES ALEATORIOS
// Robot, gatito, corona y panda.
// ============================================================

function randomAvatar(ctx, x, y, size) {

    const palettes = [

        ['#172554', '#38BDF8', '#BAE6FD'],

        ['#3B0764', '#A855F7', '#F5D0FE'],

        ['#064E3B', '#10B981', '#A7F3D0'],

        ['#7C2D12', '#FB923C', '#FFEDD5'],

        ['#831843', '#F472B6', '#FCE7F3'],

        ['#1E293B', '#64748B', '#E2E8F0']
    ]

    const [
        dark,
        accent,
        light
    ] = palettes[randomInt(palettes.length)]

    const type = randomInt(4)

    ctx.save()

    try {

        ctx.translate(x, y)

        ctx.scale(
            size / 100,
            size / 100
        )

        // Fondo degradado.

        const bg = ctx.createLinearGradient(
            0, 0,
            100, 100
        )

        bg.addColorStop(0, dark)
        bg.addColorStop(1, accent)

        ctx.fillStyle = bg

        ctx.fillRect(
            0, 0,
            100, 100
        )

        // ====================================================
        // 🤖 ROBOT
        // ====================================================

        if (type === 0) {

            ctx.fillStyle = light

            ctx.fillRect(
                47, 12,
                6, 24
            )

            circle(
                ctx,
                50, 12,
                6,
                light
            )

        // ====================================================
        // 🐱 GATITO
        // ====================================================

        } else if (type === 1) {

            polygon(
                ctx,
                [
                    [23, 43],
                    [18, 14],
                    [43, 32]
                ],
                light
            )

            polygon(
                ctx,
                [
                    [77, 43],
                    [82, 14],
                    [57, 32]
                ],
                light
            )

        // ====================================================
        // 👑 ROYAL
        // ====================================================

        } else if (type === 2) {

            polygon(
                ctx,
                [
                    [24, 34],
                    [20, 12],
                    [39, 23],
                    [50, 7],
                    [61, 23],
                    [80, 12],
                    [76, 34]
                ],
                '#FFD700'
            )

        // ====================================================
        // 🐼 PANDA
        // ====================================================

        } else {

            circle(
                ctx,
                26, 30,
                12,
                '#17212B'
            )

            circle(
                ctx,
                74, 30,
                12,
                '#17212B'
            )
        }

        // Cabeza.

        rounded(
            ctx,
            23, 30,
            54, 47,
            type === 0 ? 10 : 23
        )

        ctx.fillStyle =
            type === 3
                ? '#FFFFFF'
                : light

        ctx.fill()

        // Cara.

        rounded(
            ctx,
            30, 42,
            40, 19,
            8
        )

        ctx.fillStyle = dark

        ctx.fill()

        // Ojos.

        circle(
            ctx,
            40, 51,
            4,
            '#FFFFFF'
        )

        circle(
            ctx,
            60, 51,
            4,
            '#FFFFFF'
        )

        // Sonrisa.

        ctx.beginPath()

        ctx.arc(
            50, 64,
            6,
            0,
            Math.PI
        )

        ctx.strokeStyle = dark

        ctx.lineWidth = 2.5

        ctx.stroke()

        // Cuerpo.

        rounded(
            ctx,
            28, 79,
            44, 27,
            12
        )

        ctx.fillStyle = light

        ctx.fill()

    } finally {

        ctx.restore()
    }
}

// ============================================================
// 👤 FOTO O AVATAR CIRCULAR
// ============================================================

function drawAvatar(
    ctx,
    avatar,
    x,
    y,
    size,
    accent
) {

    ctx.save()

    try {

        ctx.beginPath()

        ctx.arc(
            x + size / 2,
            y + size / 2,
            size / 2,
            0,
            Math.PI * 2
        )

        ctx.clip()

        let drawn = false

        if (
            avatar?.width &&
            avatar?.height
        ) {

            try {

                ctx.drawImage(
                    avatar,
                    x,
                    y,
                    size,
                    size
                )

                drawn = true

            } catch {}
        }

        // Si no hay foto, avatar aleatorio.

        if (!drawn) {

            randomAvatar(
                ctx,
                x,
                y,
                size
            )
        }

    } finally {

        ctx.restore()
    }

    // Borde circular.

    ctx.beginPath()

    ctx.arc(
        x + size / 2,
        y + size / 2,
        size / 2 - 1,
        0,
        Math.PI * 2
    )

    ctx.strokeStyle = accent

    ctx.lineWidth = 2

    ctx.stroke()
}

// ============================================================
// 📝 DIVIDIR TEXTO AUTOMÁTICAMENTE
// ============================================================

function wrapText(ctx, text, maxWidth) {

    const lines = []

    for (const paragraph of text.split('\n')) {

        if (!paragraph.trim()) {

            lines.push('')

            continue
        }

        let line = ''

        for (
            const word of paragraph.trim().split(/\s+/u)
        ) {

            const test = line

                ? `${line} ${word}`

                : word

            if (
                measureRichText(ctx, test) <= maxWidth
            ) {

                line = test

                continue
            }

            if (line) {

                lines.push(line)

                line = ''
            }

            // Respetar emojis y caracteres Unicode.

            for (const part of graphemes(word)) {

                if (
                    line &&
                    measureRichText(ctx, line + part) >
                    maxWidth
                ) {

                    lines.push(line)

                    line = ''
                }

                line += part
            }
        }

        if (line) {

            lines.push(line)
        }
    }

    return lines.length

        ? lines

        : ['']
}

// ============================================================
// ✂️ AJUSTAR NOMBRES LARGOS
// ============================================================

function truncate(ctx, text, maxWidth) {

    if (
        measureRichText(ctx, text) <= maxWidth
    ) {

        return text
    }

    const parts = graphemes(text)

    while (
        parts.length &&
        measureRichText(ctx, parts.join('') + '…') > maxWidth
    ) {

        parts.pop()
    }

    return parts.join('') + '…'
}

// ============================================================
// 🎨 COLOR PERSONAL
// ============================================================

function getColor(value) {

    let hash = 0

    for (const c of value) {

        hash = (
            hash * 31 +
            c.codePointAt(0)
        ) | 0
    }

    return COLORS[
        (hash >>> 0) % COLORS.length
    ]
}

// ============================================================
// 💬 GENERADOR DE QUOTE STICKER
// ============================================================

function generateQuote({
    name,
    text,
    avatar,
    jid,
    style
}) {

    const canvas = createCanvas(
        512,
        512
    )

    const ctx = canvas.getContext('2d')

    // Fondo transparente.

    ctx.clearRect(
        0, 0,
        512, 512
    )

    const [
        ,
        bg1,
        bg2,
        fg,
        accent
    ] = STYLES[style]

    const color = style === 'dark'

        ? getColor(jid)

        : accent

    const A = 82
    const GAP = 16
    const PAD = 20
    const MAX_W = 386

    const textWidth =
        MAX_W - PAD * 2

    let size = 34

    let lines

    let lineHeight

    let height

    // ========================================================
    // 📐 AJUSTAR TAMAÑO DEL TEXTO
    // ========================================================

    for (; size >= 12; size--) {

        setFont(ctx, size)

        lines = wrapText(
            ctx,
            text,
            textWidth
        )

        lineHeight = Math.ceil(
            size * 1.32
        )

        height =
            66 +
            lines.length * lineHeight

        if (height <= 480) break
    }

    if (size < 12) {

        throw new Error('TEXT_LAYOUT')
    }

    const longest = Math.max(

        ...lines.map(
            s => measureRichText(ctx, s)
        ),

        0
    )

    // ========================================================
    // 📛 NOMBRE DEL AUTOR
    // ========================================================

    setFont(ctx, 27, true)

    const displayName = truncate(
        ctx,
        name,
        textWidth
    )

    const width = Math.min(

        MAX_W,

        Math.max(

            160,

            longest + PAD * 2,

            measureRichText(ctx, displayName) +
            PAD * 2
        )
    )

    // ========================================================
    // 📍 CENTRAR STICKER
    // ========================================================

    const ax = Math.round(
        (512 - A - GAP - width) / 2
    )

    const y = Math.round(

        (
            512 -
            Math.max(A + 4, height)
        ) / 2
    )

    const x =
        ax + A + GAP

    // ========================================================
    // 🎨 FONDO SEGÚN ESTILO
    // ========================================================

    const bg = ctx.createLinearGradient(
        x,
        y,
        x + width,
        y + height
    )

    bg.addColorStop(0, bg1)

    bg.addColorStop(1, bg2)

    rounded(
        ctx,
        x,
        y,
        width,
        height,
        25
    )

    ctx.fillStyle = bg

    ctx.fill()

    // Borde premium.

    if (
        style !== 'dark' &&
        style !== 'claro'
    ) {

        ctx.strokeStyle =
            accent + '88'

        ctx.lineWidth = 2

        ctx.stroke()
    }

    // Punta de burbuja.

    polygon(
        ctx,
        [
            [x + 12, y + 12],
            [x - 12, y + 12],
            [x + 12, y + 38]
        ],
        bg1
    )

    // ========================================================
    // 👤 FOTO O AVATAR ALEATORIO
    // ========================================================

    drawAvatar(
        ctx,
        avatar,
        ax,
        y + 4,
        A,
        color
    )

    // ========================================================
    // 📛 DIBUJAR NOMBRE
    // ========================================================

    ctx.textAlign = 'left'

    ctx.textBaseline = 'alphabetic'

    setFont(
        ctx,
        27,
        true
    )

    ctx.fillStyle = color

    drawRichText(
        ctx,
        displayName,
        x + PAD,
        y + 37,
        textWidth
    )

    // ========================================================
    // 📝 DIBUJAR MENSAJE
    // ========================================================

    setFont(ctx, size)

    ctx.fillStyle = fg

    let ty =
        y + 50 + size

    for (const line of lines) {

        drawRichText(
            ctx,
            line,
            x + PAD,
            ty,
            textWidth
        )

        ty += lineHeight
    }

    return canvas.toBuffer(
        'image/png'
    )
}

// ============================================================
// 🧩 CONVERTIR A WEBP
// ============================================================

async function encodeSticker(png) {

    for (const quality of [
        90,
        75,
        55,
        35,
        20,
        10
    ]) {

        const webp = await sharp(png)

            .webp({
                quality,
                alphaQuality: 100,
                effort: 4
            })

            .toBuffer()

        if (
            webp.length &&
            webp.length <= CONFIG.maxSticker
        ) {

            return webp
        }
    }

    throw new Error('STICKER_SIZE')
}

// ============================================================
// 🎭 REACCIONES
// ============================================================

async function react(conn, m, emoji) {

    if (!m.key) return

    try {

        await conn.sendMessage(

            m.chat,

            {
                react: {
                    text: emoji,
                    key: m.key
                }
            }
        )

    } catch {}
}

// ============================================================
// 💬 EXTRAER MENSAJE CITADO
// ============================================================

function quotedText(q) {

    return String(

        q?.text ||

        q?.caption ||

        q?.msg?.text ||

        q?.msg?.caption ||

        q?.message?.conversation ||

        q?.message?.extendedTextMessage?.text ||

        q?.message?.imageMessage?.caption ||

        q?.message?.videoMessage?.caption ||

        (
            typeof q?.msg === 'string'

                ? q.msg

                : ''
        )

    ).trim()
}

// ============================================================
// ⚙️ HANDLER PRINCIPAL
// ============================================================

const handler = async (
    m,
    {
        conn,
        text = '',
        args = [],
        command,
        usedPrefix,
        groupMetadata,
        participants
    } = {}
) => {

    // ========================================================
    // 👥 EXCLUSIVAMENTE EN GRUPOS
    // ========================================================

    if (
        !conn ||
        !m.isGroup ||
        !m.sender ||
        !String(m.chat || '').endsWith('@g.us')
    ) {

        return
    }

    const p = usedPrefix || '.'

    const reply = text => conn.sendMessage(

        m.chat,

        {
            text
        },

        {
            quoted: m
        }
    )

    const input = String(

        text ||
        args.join(' ') ||
        ''

    ).trim()

    // ========================================================
    // 📚 MENÚ DE ESTILOS
    // ========================================================

    if (
        String(command || '').toLowerCase() === 'menuqc' ||

        /^(menu|menú|ayuda|help|estilos)$/i.test(input)
    ) {

        return reply(
            menu(p)
        )
    }

    // ========================================================
    // 🎨 INTERPRETAR ESTILO
    // ========================================================

    const parsed = parseInput(input)

    if (!parsed) {

        return reply(
            `⚠️ Estilo desconocido. Consultá *${p}menuqc*.`
        )
    }

    // ========================================================
    // 📝 TEXTO ESCRITO O CITADO
    // ========================================================

    const q = parsed.text

        ? null

        : m.quoted

    const quoteText = (

        parsed.text ||
        quotedText(q)

    )

        .replace(/\r\n?/g, '\n')

        .replace(/\n{3,}/g, '\n\n')

        .trim()

    if (!quoteText) {

        return reply(
            menu(p)
        )
    }

    // ========================================================
    // 📏 LÍMITE DE CARACTERES
    // ========================================================

    if (

        graphemes(quoteText).length >
        CONFIG.maxLength ||

        quoteText.length > 4000
    ) {

        return reply(
            `⚠️ Máximo ${CONFIG.maxLength} caracteres.`
        )
    }

    // ========================================================
    // 👤 IDENTIFICAR AUTOR REAL
    // ========================================================

    const source = q || m

    const values = q

        ? [
            q.sender,
            q.participant,
            q.participantAlt,
            q.key?.participant,
            q.key?.participantAlt
        ]

        : [
            m.sender,
            m.key?.participant,
            m.key?.participantAlt
        ]

    const sender =
        normalize(m.sender)

    if (
        !sender ||
        !values.some(normalize)
    ) {

        return reply(
            '❌ No se pudo identificar al autor.'
        )
    }

    // ========================================================
    // 🛡️ PROTECCIÓN DE GENERACIONES SIMULTÁNEAS
    // ========================================================

    if (processing.has(sender)) {

        return
    }

    if (
        processing.size >= CONFIG.maxConcurrent
    ) {

        return react(
            conn,
            m,
            '⏳'
        )
    }

    processing.add(sender)

    try {

        // Reacción de procesamiento.

        await react(
            conn,
            m,
            '💬'
        )

        // ====================================================
        // 👤 RESOLVER IDENTIDADES
        // ====================================================

        const identity = await resolveIdentity(

            conn,
            m,
            source,
            values,
            groupMetadata,
            participants
        )

        if (!identity) {

            throw new Error('IDENTITY')
        }

        // ====================================================
        // 📸 BUSCAR FOTO DE PERFIL
        // ====================================================

        const avatar = await getAvatar(

            conn,

            identity.candidates
        )

        // ====================================================
        // 🎲 SELECCIONAR ESTILO
        // ====================================================

        const keys = Object.keys(STYLES)

        const style = parsed.style === 'random'

            ? keys[randomInt(keys.length)]

            : parsed.style

        // ====================================================
        // 🎨 GENERAR IMAGEN
        // ====================================================

        // TTP puede haberse cargado después de QC.
        if (emojiFamily !== EMOJI_ALIAS && fontRegistered(EMOJI_ALIAS)) {
            emojiFamily = EMOJI_ALIAS
        }

        const png = generateQuote({

            ...identity,

            text: quoteText,

            avatar,

            style
        })

        // ====================================================
        // 🧩 CONVERTIR A WEBP
        // ====================================================

        const sticker =
            await encodeSticker(png)

        // ====================================================
        // 📤 ENVIAR STICKER
        // ====================================================

        await conn.sendMessage(

            m.chat,

            {
                sticker
            },

            {
                quoted: m
            }
        )

        // Confirmación.

        await react(
            conn,
            m,
            '✅'
        )

    } catch (error) {

        await react(
            conn,
            m,
            '❌'
        )

        try {

            await reply(

                error?.message === 'TEXT_LAYOUT'

                    ? '⚠️ El texto tiene demasiadas líneas. Acortalo para que se lea bien.'

                    : error?.message === 'STICKER_SIZE'

                        ? '⚠️ El sticker supera el límite de 100 KB. Probá con un texto más corto.'

                        : '❌ No se pudo generar el sticker QC.'
            )

        } catch {}

    } finally {

        processing.delete(sender)
    }
}

// ============================================================
// 📚 CONFIGURACIÓN DEL PLUGIN
// ============================================================

handler.help = [
    'qc <texto>',
    'qc',
    'qc --gold <texto>',
    'menuqc'
]

handler.tags = ['sticker']

handler.command =
    /^(qc|quote|quotesticker|menuqc)$/i

handler.group = true
handler.register = false
handler.limit = false

export default handler
