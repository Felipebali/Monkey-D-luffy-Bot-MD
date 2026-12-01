
/**
 * 📂 plugins/imagen.js
 *
 * GOOGLE IMAGES ULTRA V3
 * Shared Search Edition
 *
 * Proyecto original: FelixCat_Bot
 * Actualizado para WHATSAPP-BOT
 *
 * ✓ Motor compartido
 * ✓ Google Imágenes
 * ✓ Fuentes alternativas
 * ✓ Búsqueda libre
 * ✓ Imágenes aleatorias
 * ✓ Historial compartido
 * ✓ Sin cooldown
 * ✓ Sin mensajes privados
 */

// ============================================================
// IMPORTAR MOTOR DE BÚSQUEDA
// ============================================================

import { ejecutarImagen } from './toimg.js'

// ============================================================
// HANDLER PRINCIPAL
// ============================================================

const handler = async (m, contexto) => {

    if (!m.isGroup) return

    if (
        typeof m.chat !== 'string' ||
        !m.chat.endsWith('@g.us')
    ) return

    return ejecutarImagen(
        m,
        contexto,
        'google'
    )
}

// ============================================================
// CONFIGURACIÓN
// ============================================================

handler.help = [
    'imagen <texto>',
    'imagen random',
    'imagen otra',
    'foto <texto>',
    'googleimg <texto>',
    'gimg <texto>'
]

handler.tags = [
    'tools',
    'internet'
]

handler.command =
    /^(imagen|imágen|imagenes|imágenes|foto|googleimg|gimg)$/i

handler.group = true
handler.admin = false
handler.botAdmin = false
handler.owner = false
handler.rowner = false
handler.register = false
handler.limit = false

export default handler
