/**
 * WHATSAPP-BOT | MINIJUEGOS ULTRA V6.0
 * Catálogo completo de los juegos originales y actualizados.
 * Node.js 24 · ESM · Baileys
 * .menuj / .mj
 *
 * No instala los juegos ni altera sus permisos, puntos o estadísticas.
 * Mantiene la configuración por grupo: games && juegos !== false.
 */

const SECCIONES = [
    {
        title: '🏆 *COMPETITIVOS*',
        rows: p => [
            '🌍 ' + p + 'bandera — Banderas',
            '🏛️ ' + p + 'capital — Capitales',
            '🧠 ' + p + 'trivia — Cultura general',
            '🧩 ' + p + 'adivinanza — Enigmas',
            '🎲 ' + p + 'opcion — Adiviná por emojis',
            '🔢 ' + p + 'mayormenor — Mayor o menor',
            '✊ ' + p + 'ppt — Piedra, papel o tijera',
            '',
            '*Menús de cada juego*',
            p + 'menubandera · ' + p + 'menucapital',
            p + 'menutrivia · ' + p + 'menuadivinanza',
            p + 'menuopciones · ' + p + 'menumayormenor',
            p + 'menuppt'
        ]
    },
    {
        title: '🎭 *VERDAD O RETO*',
        rows: p => [
            '💬 ' + p + 'verdad [categoría]',
            '🔥 ' + p + 'reto [categoría]',
            '🎲 ' + p + 'vor sorpresa [categoría]',
            '👥 ' + p + 'vor entrar / salir',
            '🎯 ' + p + 'vor jugar',
            '📋 ' + p + 'vor jugadores / ronda',
            '⏭️ ' + p + 'vor hecho / pasar',
            '⏳ ' + p + 'vor estado',
            '🛑 ' + p + 'vor cancelar (admin/owner)',
            '📚 ' + p + 'menuvor · ' + p + 'vor categorias',
            '',
            'Coqueteo · confesiones · amor · citas',
            'Indirectas · atrevimiento · besos · secretos',
            'Participación voluntaria; podés pasar.'
        ]
    },
    {
        title: '🔮 *AZAR Y ENTRETENIMIENTO*',
        rows: p => [
            '🌌 ' + p + 'aura — Resultado aleatorio',
            '📜 ' + p + 'aura historial',
            '🔮 ' + p + 'pensar <pregunta>',
            '❓ ' + p + 'pregunta <pregunta>',
            '🥠 ' + p + 'fortuna',
            '🔢 ' + p + 'numero — Del 1 al 100',
            '💡 ' + p + 'consejo [categoría]',
            '📚 ' + p + 'menuconsejo'
        ]
    },
    {
        title: '💞 *SOCIALES Y GRUPALES*',
        rows: p => [
            '💘 ' + p + 'match — Pareja al azar',
            '❤️ ' + p + 'match @usuario',
            '💞 ' + p + 'match all — Todo el grupo',
            '⚔️ ' + p + 'enemigos — Rivalidad al azar',
            '💢 ' + p + 'duelo @usuario',
            '💃 ' + p + 'dance / ' + p + 'dance @usuario',
            '📚 ' + p + 'menudance',
            '🏅 ' + p + 'top10 <categoría> — Aleatorio',
            '',
            'Match y duelo también admiten citas.',
            'Ej.: ' + p + 'top10 más divertidos'
        ]
    },
    {
        title: '🎯 *TESTS ALEATORIOS*',
        rows: p => [
            '😻 ' + p + 'lindo / ' + p + 'linda',
            '😹 ' + p + 'feo / ' + p + 'fea',
            '🧢 ' + p + 'cornudo / ' + p + 'cornuda',
            '💚 ' + p + 'fiel / ' + p + 'fidelidad',
            '💔 ' + p + 'infiel',
            '🦊 ' + p + 'zorro / ' + p + 'zorra',
            '🌈 ' + p + 'gay / ' + p + 'trolo',
            '🎭 ' + p + 'puto / ' + p + 'puta',
            '',
            'Resultados al azar; no son rasgos reales.',
            'Los cuatro últimos están sugeridos para uso personal.'
        ]
    },
    {
        title: '🏅 *PROGRESO Y ESTADÍSTICAS*',
        rows: p => [
            ...['bandera','capital','trivia','adivinanza','mayormenor','opcion','vor'].map(j => p + j + ' ranking / perfil'),
            '✊ ' + p + 'ppt perfil',
            '🏅 ' + p + 'logros · ' + p + 'insignias',
            '👤 ' + p + 'perfil · ' + p + 'menuperfil',
            '',
            'Los rankings competitivos registran los puntos que ganás jugando.'
        ]
    },
    {
        title: '🎁 *SORTEOS*',
        rows: p => [
            '🎉 ' + p + 'sortear <premio>',
            '🏆 ' + p + 'sortear 3 | <premio> (owner)',
            '📋 ' + p + 'ultimosorteo'
        ]
    },
    {
        title: '🌟 *OTROS SISTEMAS*',
        rows: p => [
            '🎌 ' + p + 'menupj — Personajes',
            '💗 ' + p + 'menuparejas — Parejas',
            '🤝 ' + p + 'hermano @usuario — Hermandad',
            '💼 ' + p + 'menutrabajo — Trabajos',
            '🎭 ' + p + 'menuacciones — Interacciones',
            '',
            'Cada sistema tiene sus propios permisos y reglas.'
        ]
    },
    {
        title: '💡 *CÓMO JUGAR*',
        rows: p => [
            '*Dificultad y categoría*',
            p + 'bandera europa dificil',
            p + 'capital america normal',
            p + 'trivia uruguay',
            p + 'adivinanza animales dificil',
            p + 'opcion peliculas facil',
            '',
            '*Durante la partida*',
            p + 'mayor / ' + p + 'menor',
            p + 'ppt piedra / papel / tijera / azar',
            'Citá la pregunta en los juegos que lo pidan.',
            'Usá el menú del juego para pistas y controles.'
        ]
    }
]

const ALIASES = [
    ['bandera', ['banderas','flag','flags','mundialbandera']],
    ['capital', ['capitales','mundialcapital']],
    ['trivia', ['quiz','trivias','mundialtrivia']],
    ['adivinanza', ['adivinanzas','riddle','enigma','enigmas']],
    ['mayormenor', ['mm','higherlower','higher','lower']],
    ['opcion', ['plato','varios','menuopcion']],
    ['vor', ['verdadoreto','menuverdadoreto']],
    ['aura', ['aurapro','testaura','energia','energy']],
    ['pregunta', ['preguntar','quien','quién']],
    ['numero', ['número','num']],
    ['fortuna', ['galleta','galletafortuna','fortunacookie']],
    ['consejo', ['consejos','sabiduria','sabiduría','tip']],
    ['top10', ['top','ranking']],
    ['dance', ['bailar']],
    ['match', ['macht']],
    ['enemigos', ['enemigo','rival','rivales']],
    ['fiel', ['testfiel']],
    ['sortear', ['sorteo','rifar']]
]

function bloque(titulo, filas) {
    return ['╭─〔 ' + titulo + ' 〕', ...filas.map(fila => fila ? '│ ' + fila : '│'), '╰──────────────'].join('\n')
}

function activo(chat) {
    const c = global.db?.data?.chats?.[chat]
    return Boolean(c?.games && c.juegos !== false)
}

// El menú se genera en una única respuesta. El registro solo evita duplicados
// del mismo mensaje reentregado, nunca cobra ni aplica cooldown por jugador.
const KEY = Symbol.for('whatsapp-bot.menuj.v6')
if (!(globalThis[KEY] instanceof Map)) globalThis[KEY] = new Map()
const vistos = globalThis[KEY]
function duplicado(m) {
    const id = m.key?.id || m.id
    if (!id) return false
    const k = m.chat + '|' + id
    const now = Date.now()
    const ultimo = vistos.get(k)
    if (ultimo && now - ultimo < 60000) return true
    vistos.delete(k)
    vistos.set(k, now)
    while (vistos.size > 2500) vistos.delete(vistos.keys().next().value)
    return false
}

const handler = async (m, { conn, usedPrefix } = {}) => {
    if (!conn || !m?.isGroup || !String(m.chat || '').endsWith('@g.us') || duplicado(m)) return
    const p = typeof usedPrefix === 'string' && usedPrefix.length <= 10 ? usedPrefix || '.' : '.'
    const enabled = activo(m.chat)
    const encabezado = bloque('🎮 *MINIJUEGOS ULTRA*', [
        '⚡ Ultimate Collection V6.0',
        'Estado: ' + (enabled ? '🟢 Activados' : '🔴 Desactivados')
    ])
    const partes = [encabezado]
    if (!enabled) {
        partes.push('🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.\n\n' +
            '📊 ' + p + 'juegos estado\n_Solo administradores y owners pueden cambiar el estado._')
    } else {
        for (const seccion of SECCIONES) partes.push(bloque(seccion.title, seccion.rows(p)))
        // Conservar los alias útiles agrupados para no duplicar fichas de juegos.
        partes.push(bloque('🔗 *ATAJOS Y ALIAS*', ALIASES.map(([base, alias]) =>
            p + base + ' → ' + alias.map(a => p + a).join(' / '))))
        partes.push(bloque('⚙️ *CONFIGURACIÓN*', [
            p + 'juegos — Activar/desactivar',
            p + 'juegos estado — Consultar estado',
            p + 'menuj / ' + p + 'mj — Este menú',
            p + 'menu — Menú principal',
            p + 'sug <sugerencia> — Ideas para el bot'
        ]))
    }
    partes.push('> WHATSAPP-BOT • 11.0 ULTRA\n> Creado por Anónimo🐼')
    try {
        await conn.sendMessage(m.chat, { text: partes.join('\n\n') }, { quoted: m })
    } catch (error) {
        // No reenviar automáticamente ante un resultado de red incierto.
        console.error('[MENUJ]', error?.message || error)
    }
}

handler.command = /^(menuj|mj)$/i
handler.help = ['menuj', 'mj']
handler.tags = ['main', 'juegos']
handler.group = true
export default handler
