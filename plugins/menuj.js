// plugins/menuj.js — MINI-JUEGOS ULTRA V5.0
const handler = async (m, { conn, usedPrefix } = {}) => {
    if (!conn || !m.isGroup || !String(m.chat || '').endsWith('@g.us')) return
    const p = usedPrefix || '.'
    const chat = global.db?.data?.chats?.[m.chat]
    const activo = Boolean(chat?.games && chat.juegos !== false)
    const bloque = (titulo, lineas) => [`╭─〔 ${titulo} 〕`, ...lineas.map(l => `│ ${l}`), '╰──────────────'].join('\n')
    const cmd = (nombre, detalle) => `*${p}${nombre}*${detalle ? ' — ' + detalle : ''}`
    const partes = [bloque('🎮 *MINI-JUEGOS ULTRA*', ['📱 WHATSAPP-BOT • 11.0 ULTRA', '⚡ Ultimate Collection • V5.0', `Estado: ${activo ? '🟢 Activados' : '🔴 Desactivados'}`])]
    if (!activo) {
        partes.push(`🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.\n\n📊 ${cmd('juegos estado')}\n> Solo administradores y owners pueden activarlos.`)
    } else {
        partes.push(
            bloque('🏆 *COMPETITIVOS*', [
                '🌍 ' + cmd('menubandera', 'Banderas'),
                '🏛️ ' + cmd('menucapital', 'Capitales'),
                '🧠 ' + cmd('menutrivia', 'Cultura general'),
                '🧩 ' + cmd('menuadivinanza', 'Adivinanzas'),
                '🔢 ' + cmd('menumayormenor', 'Mayor o menor'),
                '🎲 ' + cmd('menuopciones', 'Emojis y opciones'),
                '✊ ' + cmd('menuppt', 'Piedra, papel o tijera'),
                `🎯 ${p}mayor / ${p}menor`,
                `🎯 ${p}opcion / ${p}plato / ${p}varios`,
                `↳ ${p}flag / ${p}flags / ${p}banderas`,
                `↳ ${p}capitales / ${p}mundialcapital`,
                `↳ ${p}quiz / ${p}trivias / ${p}mundialtrivia`,
                `↳ ${p}riddle / ${p}enigma / ${p}enigmas / ${p}adivinanzas`,
                `↳ ${p}mm / ${p}higher / ${p}lower / ${p}higherlower`,
                `↳ ${p}menuopcion / ${p}mundialbandera`,
                'Abrí cada menú para ver sus modos.'
            ]),
            bloque('✨ *ENTRETENIMIENTO*', [
                '🌌 ' + cmd('aura', 'Tu aura'),
                `↳ ${p}aurapro / ${p}testaura / ${p}energia / ${p}energy`,
                '💡 ' + cmd('consejo', 'Consejos'),
                '📚 ' + cmd('menuconsejo', 'Categorías'),
                '🔮 ' + cmd('pensar <pregunta>', 'Bola mágica'),
                '❓ ' + cmd('pregunta <pregunta>', 'Elegí alguien al azar'),
                `↳ Alias: ${p}quien`,
                '🥠 ' + cmd('fortuna', 'Tu fortuna'),
                '🔢 ' + cmd('numero', 'Número mágico del 1 al 100'),
                `↳ Alias: ${p}número / ${p}num`
            ]),
            bloque('💞 *SOCIALES Y GRUPALES*', [
                '🏆 ' + cmd('top10 <categoría>', 'Ranking aleatorio'),
                `↳ Alias: ${p}top / ${p}ranking`,
                '💃 ' + cmd('dance', 'Baile aleatorio'),
                '🕺 ' + cmd('dance @usuario'),
                '📚 ' + cmd('dance menu'),
                '💘 ' + cmd('match', 'Pareja aleatoria'),
                '❤️ ' + cmd('match @usuario'),
                '💞 ' + cmd('match all', 'Todo el grupo'),
                `↳ Alias: ${p}macht`,
                '⚔️ ' + cmd('enemigos', 'Rivalidad aleatoria'),
                '💢 ' + cmd('duelo @usuario'),
                `↳ Alias: ${p}enemigo / ${p}rival / ${p}rivales`,
                'Match y duelo también admiten mensajes citados.',
                'Resultados aleatorios, solo diversión.'
            ]),
            bloque('🎭 *VERDAD O RETO*', [
                '📚 ' + cmd('menuvor'),
                '💬 ' + cmd('verdad <categoría>'),
                '🔥 ' + cmd('reto <categoría>'),
                'Categorías: amistad, diversion, creatividad.',
                `👥 ${p}vor entrar / salir / jugadores`,
                `🎲 ${p}vor jugar / verdad / reto`,
                `✅ ${p}vor hecho / pasar`,
                `📊 ${p}vor estado / cancelar`,
                `↳ Alias: ${p}verdadoreto / ${p}menuverdadoreto`,
                'Podés pasar cualquier desafío sin penalización.'
            ]),
            bloque('💯 *TESTS ALEATORIOS*', [
                `😻 ${p}lindo / ${p}linda`,
                `😹 ${p}feo / ${p}fea`,
                `🧢 ${p}cornudo / ${p}cornuda`,
                `💚 ${p}fiel / ${p}fidelidad / ${p}testfiel`, `💔 ${p}infiel`,
                `🦊 ${p}zorro / ${p}zorra`,
                `🌈 ${p}gay — Brillo personal`,
                `💅 ${p}brillo / ${p}trolo`, `🔥 ${p}picardia / ${p}puta / ${p}puto`,
                'Mencioná o citá en los tests compatibles.',
                `${p}gay y ${p}picardia (y sus alias) son de uso personal.`,
                'No representan características reales.'
            ]),
            bloque('📊 *RANKINGS Y PERFILES*', [
                ...['bandera','capital','trivia','adivinanza','mayormenor','opcion','vor'].map(j => `${p}${j} ranking / perfil`),
                `✊ ${p}ppt perfil`,
                '🏅 ' + cmd('logros', 'Estadísticas generales'),
                '🪪 ' + cmd('perfil', 'Tarjeta personal'),
                '📚 ' + cmd('menuperfil', 'Configuración')
            ]),
            bloque('🎁 *SORTEOS*', [
                '🎉 ' + cmd('sortear <premio>'),
                '🏆 ' + cmd('sortear 3 | <premio>'),
                'Varios ganadores: exclusivo para owners.'
            ]),
            bloque('💡 *EJEMPLOS*', [
                `${p}bandera europa dificil`, `${p}capital america`, `${p}trivia uruguay`,
                `${p}adivinanza animales`, `${p}opcion peliculas dificil`,
                `${p}opcion comidas facil`, `${p}opcion animales normal`,
                `${p}verdad amistad`, `${p}reto diversion`, `${p}reto creatividad`,
                `${p}ppt piedra`, `${p}ppt azar`, `${p}consejo amor`,
                `${p}top10 más divertidos`, `${p}pensar ¿Tendré suerte?`,
                `${p}pregunta ¿Quién invita el mate?`
            ]),
            bloque('📌 *REGLAS*', ['Citá la pregunta cuando corresponda.', 'Sumá puntos y rachas en juegos compatibles.', 'Las pistas pueden reducir recompensas.', 'Evitá el spam de respuestas.']),
            bloque('⚙️ *CONFIGURACIÓN*', [
                cmd('juegos', 'Activar o desactivar (admins y owners)'),
                cmd('juegos estado', 'Consultar estado'),
                `${p}menuj / ${p}mj — Este menú`,
                cmd('menu', 'Menú principal'),
                cmd('sug <sugerencia>', 'Enviar una idea al creador')
            ])
        )
    }
    partes.push('> 🎮 WHATSAPP-BOT • V5.0\n> 👑 Creado por Anónimo🐼\n> ¡Elegí, competí y divertite!')
    try {
        await conn.sendMessage(m.chat, { text: partes.join('\n\n') }, { quoted: m })
    } catch {
        // Evitar reintentos y mensajes duplicados ante errores de envío.
    }
}
handler.command = /^(menuj|mj)$/i
handler.help = ['menuj', 'mj']
handler.tags = ['main', 'juegos']
handler.group = true
export default handler
