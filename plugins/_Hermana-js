
// 📂 plugins/_hermana.js
// ============================================================
// 🤖 WHATSAPP-BOT
// 🩷 HERMANA V1.0 — SPECIAL EDITION
//
// ✅ Identificación por número y LID
// ✅ 50 frases diferentes
// ✅ Reacciones aleatorias
// ✅ Mención exclusiva a la hermana
// ✅ Cooldown de 15 minutos por grupo
// ✅ Sin repetición de frases
// ✅ Protección contra mensajes duplicados
// ✅ Independiente de .juegos
// 🚫 Sin privados
// 🚫 Sin spam en consola
// 🚫 Sin dependencias adicionales
// ============================================================

// ============================================================
// ⚙️ CONFIGURACIÓN
// ============================================================

const HERMANA_NUMBER = '59892975182'

const HERMANA_JID =
    '59892975182@s.whatsapp.net'

const HERMANA_LID =
    '275483598016526@lid'

const CONFIG = {

    // Cambiar 15 por 10 si querés menos tiempo.

    cooldown: 15 * 60 * 1000,

    memoriaMensajes: 60 * 60 * 1000,

    maxMensajes: 3000,

    maxGrupos: 2000,

    reacciones: true,

    citarMensaje: true
}

// ============================================================
// 🩷 REACCIONES ALEATORIAS
// ============================================================

const REACCIONES = [

    '🩷',
    '❤️',
    '🧸',
    '🥹',
    '🫶',
    '👑',
    '🐼',
    '💖',
    '🌷',
    '💕',
    '🫂',
    '✨',
    '💗',
    '🤍',
    '🌸'
]

// ============================================================
// 💌 50 FRASES PARA LA HERMANA
// ============================================================

const FRASES = [

    // ========================================================
    // 🩷 CARIÑOSAS
    // ========================================================

    `🩷🧸 ¡Apareció mi hermanita hermosa, @HERMANA!

✨ Que nunca te falten motivos para sonreír.
🫂 Te mando un abrazo gigante.`,

    `👑💖 ¡Atención, grupo!

Acaba de aparecer @HERMANA, una hermana maravillosa que merece todas las cosas lindas del mundo. 🌷`,

    `🐼🩷 ¡Hola, hermanita @HERMANA!

No olvides lo especial que sos.
Que tengas siempre una sonrisa hermosa. 🧸`,

    `🌸💕 Tener una hermana como @HERMANA es tener un motivo más para agradecerle a la vida.

🫶 ¡Se te quiere muchísimo!`,

    `🧸❤️ Un abrazo enorme para @HERMANA.

Que nunca te falten cariño, tranquilidad y personas que te hagan feliz.`,

    `🥹🩷 @HERMANA, nunca olvides lo importante que sos.

✨ Tu presencia hace que los días sean un poquito más lindos.`,

    `🌷💗 Llegó la hermanita del corazón.

¡Qué alegría verte por acá, @HERMANA!

🫂 Te mando mucho cariño.`,

    `🤍🧸 @HERMANA merece una vida llena de sonrisas, abrazos sinceros y momentos hermosos.

🩷 ¡Que nunca te falten!`,

    `💖🌸 Hermosas personas hay muchas, pero hermanas como @HERMANA hay pocas.

🐼 ¡Sos única!`,

    `🫶💕 Un recordatorio para @HERMANA:

Sos especial, importante y merecés muchísimo cariño.

🧸 Nunca lo olvides.`,

    // ========================================================
    // 👑 REINA DEL GRUPO
    // ========================================================

    `🚨👑 ¡COMUNICADO OFICIAL!

@HERMANA acaba de aparecer en el grupo.

🩷 Procedan a recibirla con cariño.`,

    `👑✨ ¡Llegó la reina de las hermanas!

🏆 Nombre: @HERMANA
💖 Categoría: Única
🌟 Nivel: Legendario`,

    `💎👑 @HERMANA acaba de desbloquear una insignia especial.

🏅 Hermanita de oro.
🩷 Rareza: Legendaria.`,

    `📢🐼 ¡Atención a todos!

La presencia de @HERMANA ha aumentado oficialmente la buena energía del grupo.

✨ ¡Bienvenida, reina!`,

    `🏆💕 Premio a la hermana más especial del día:

👑 @HERMANA

🧸 Felicitaciones por ser tan maravillosa.`,

    `🌟👑 @HERMANA no necesita una corona para ser una reina.

💖 Su forma de ser ya la hace especial.`,

    `🚨💎 ¡PERSONAJE LEGENDARIO DETECTADO!

👤 @HERMANA
🏆 Clase: Hermanita
🩷 Poder especial: Repartir cariño.`,

    `📋👑 Informe oficial de WhatsApp-Bot:

Persona: @HERMANA
Carisma: 100%
Ternura: 100%
Rareza: Mítica 🩷`,

    `🐼✨ El grupo acaba de recibir una visita especial.

👑 @HERMANA está presente.

🌷 ¡Que comiencen las buenas vibras!`,

    `💖🏅 Reconocimiento especial para @HERMANA.

Por ser auténtica, única y una hermana de otro nivel.

👑 ¡Título bien merecido!`,

    // ========================================================
    // 😂 HERMANOS Y HUMOR
    // ========================================================

    `😂🩷 Llegó @HERMANA.

El grupo tiene oficialmente permiso para repartir cariño y hacer chistes malos.

🐼 ¡Que empiece el espectáculo!`,

    `🧸😂 @HERMANA ha iniciado sesión.

⚡ Modo hermanita activado.
💖 Nivel de cariño al máximo.
🐼 Nivel de paciencia: variable.`,

    `🚨🤣 ¡Alerta de hermanita detectada!

@HERMANA apareció por el grupo.

🩷 Se recomienda tener memes preparados.`,

    `🐼😂 Ser hermanos significa molestarnos, reírnos y compartir un montón de recuerdos.

🩷 ¡Un abrazo, @HERMANA!`,

    `👑🤣 @HERMANA acaba de llegar.

📋 El bot recomienda portarse bien.
🐼 Aunque tampoco hay que exagerar.`,

    `🧸💖 @HERMANA tiene un talento especial:

Hacer que cualquier conversación termine siendo más divertida. 😂`,

    `📢😂 ¡Último momento!

@HERMANA continúa siendo oficialmente una hermanita maravillosa.

📰 No hizo falta investigar demasiado.`,

    `🐼🌷 @HERMANA, el bot pasó a recordarte que sos especial.

😂 Y que los hermanos también estamos para molestarnos un poquito.`,

    `👑🧸 ¡Hermanita encontrada!

@HERMANA recibe automáticamente:

🩷 Un abrazo virtual.
😂 Un chiste malo.
✨ Mucha buena onda.`,

    `🎮😂 @HERMANA acaba de desbloquear el modo hermana premium.

💖 Incluye cariño ilimitado.
🐼 Y bromas de hermanos.`,

    // ========================================================
    // 🫂 APOYO Y CARIÑO
    // ========================================================

    `🫂🩷 @HERMANA, incluso en los días complicados, recordá que sos capaz de salir adelante.

🌷 Confía siempre en vos.`,

    `🤍✨ Que la vida te regale cosas hermosas, @HERMANA.

🧸 Merecés tranquilidad, felicidad y mucho cariño sincero.`,

    `💖🐼 Un recordatorio de hermano para @HERMANA:

No tenés que ser perfecta para ser maravillosa.

🩷 Sos suficiente siendo vos misma.`,

    `🌈🫶 @HERMANA, que nunca pierdas esas ganas de seguir adelante.

Cada pequeño paso también cuenta. ✨`,

    `🌷🩷 Espero que hoy tengas un motivo para sonreír, @HERMANA.

🧸 Y si el día viene complicado, que mañana sea mucho mejor.`,

    `🫂💕 Hermosa hermanita @HERMANA:

Nunca dejes de luchar por tus sueños.

👑 Tenés muchísimo por delante.`,

    `🤍🌸 @HERMANA, también merecés descansar y regalarte tiempo para vos.

🩷 Cuidate mucho, hermanita.`,

    `🧸💗 Un abrazo para @HERMANA, especialmente para esos días en los que todo parece difícil.

✨ Que nunca te falten fuerzas.`,

    `🐼🩷 @HERMANA, no olvides que tu felicidad también importa.

🌷 Rodeate siempre de personas que te hagan bien.`,

    `💎❤️ Que nadie te haga dudar de lo mucho que valés, @HERMANA.

👑 Seguí siendo esa persona única que sos.`,

    // ========================================================
    // 💕 MENSAJES ESPECIALES
    // ========================================================

    `🩷🧸 Tener una hermana como @HERMANA es compartir recuerdos que valen muchísimo.

✨ Que nunca nos falten momentos lindos.`,

    `🐼💖 Podrán pasar los años, cambiar muchas cosas y aparecer nuevos caminos.

Pero siempre será especial tenerte como hermana, @HERMANA.`,

    `🌷🫂 @HERMANA, gracias por ser parte de tantos momentos.

🩷 Los recuerdos de hermanos tienen un lugar especial en el corazón.`,

    `👑💕 Mi hermanita hermosa, @HERMANA.

Que la vida te cuide y te regale todo lo bonito que merecés. 🌸`,

    `💖🧸 No todos los tesoros brillan.

Algunos tienen nombre y una forma única de alegrarnos.

🩷 Un abrazo, @HERMANA.`,

    `✨🤍 @HERMANA, espero que nunca olvides que hay personas que disfrutan muchísimo tenerte en sus vidas.

🫶 ¡Se te quiere, hermanita!`,

    `🌸🐼 Que siempre tengas sueños por cumplir, razones para reír y recuerdos para guardar.

🩷 Todo lo lindo para vos, @HERMANA.`,

    `🧸💗 Las mejores cosas de la vida no siempre son materiales.

A veces son personas especiales como @HERMANA.

🫂 Un abrazo enorme.`,

    `👑🌷 ¡Un saludo especial para @HERMANA!

Que tu camino esté lleno de buenas noticias, amistades sinceras y aventuras hermosas. 🩷`,

    `🐼🩷 Mensaje oficial de WhatsApp-Bot:

@HERMANA tiene un lugar especial en esta historia.

🧸 Que nunca le falten sonrisas, cariño y felicidad.`
]

// ============================================================
// 🧠 MEMORIA GLOBAL
//
// Conserva los cooldowns si se recarga el plugin
// dentro del mismo proceso.
// ============================================================

const CLAVE = Symbol.for(
    'whatsapp-bot.hermana.v1'
)

if (!globalThis[CLAVE]) {

    globalThis[CLAVE] = {

        cooldowns: new Map(),

        procesados: new Map(),

        activos: new Set(),

        frases: [],

        ultimaFrase: null,

        ultimaReaccion: null
    }
}

const memoria = globalThis[CLAVE]

// ============================================================
// 🆔 NORMALIZAR IDENTIDADES
// ============================================================

function normalizarJid(valor) {

    if (typeof valor !== 'string') {

        return ''
    }

    let jid = valor

        .trim()

        .toLowerCase()

        .replace(/:\d+@/, '@')

        .replace(/@c\.us$/, '@s.whatsapp.net')

    if (/^\+?\d+$/.test(jid)) {

        jid = jid.replace(/^\+/, '') +
            '@s.whatsapp.net'
    }

    return /^\d+@(s\.whatsapp\.net|lid)$/.test(jid)

        ? jid

        : ''
}

// ============================================================
// 👤 IDENTIFICAR EXCLUSIVAMENTE A LA HERMANA
// ============================================================

function identificarHermana(m, conn) {

    const valores = [

        m.key?.participant,

        m.sender,

        m.key?.participantAlt
    ]

    const identidades = new Set()

    for (const valor of valores) {

        if (!valor) continue

        const normalizado =
            normalizarJid(valor)

        if (normalizado) {

            identidades.add(normalizado)
        }

        try {

            if (typeof conn.decodeJid === 'function') {

                const decoded = normalizarJid(

                    conn.decodeJid(valor)
                )

                if (decoded) {

                    identidades.add(decoded)
                }
            }

        } catch {}
    }

    // Utilizar la identidad real disponible
    // en el mensaje recibido.

    for (const jid of identidades) {

        if (

            jid === HERMANA_JID ||

            jid === HERMANA_LID

        ) {

            return jid
        }
    }

    return null
}

// ============================================================
// 🧹 LIMPIAR MEMORIA
// ============================================================

function limpiarMemoria() {

    const ahora = Date.now()

    for (const [chat, fecha] of memoria.cooldowns) {

        if (ahora - fecha >= CONFIG.cooldown) {

            memoria.cooldowns.delete(chat)
        }
    }

    for (const [id, fecha] of memoria.procesados) {

        if (

            ahora - fecha >=

            CONFIG.memoriaMensajes

        ) {

            memoria.procesados.delete(id)
        }
    }

    while (

        memoria.procesados.size >=

        CONFIG.maxMensajes

    ) {

        memoria.procesados.delete(

            memoria.procesados.keys().next().value
        )
    }
}

// ============================================================
// 🎲 MEZCLAR FRASES
// ============================================================

function mezclarFrases(lista) {

    const copia = [...lista]

    for (
        let i = copia.length - 1;
        i > 0;
        i--
    ) {

        const j = Math.floor(

            Math.random() * (i + 1)
        )

        const temporal = copia[i]

        copia[i] = copia[j]

        copia[j] = temporal
    }

    return copia
}

// ============================================================
// 💌 OBTENER FRASE SIN REPETIR
// ============================================================

function obtenerFrase(jid) {

    if (!memoria.frases.length) {

        memoria.frases = mezclarFrases(
            FRASES
        )

        // Evitar repetir la última frase
        // al comenzar un ciclo nuevo.

        if (

            memoria.frases.length > 1 &&

            memoria.frases[0] === memoria.ultimaFrase

        ) {

            const temporal =
                memoria.frases[0]

            memoria.frases[0] =
                memoria.frases[1]

            memoria.frases[1] =
                temporal
        }
    }

    const frase =
        memoria.frases.shift()

    memoria.ultimaFrase = frase

    const mencion = jid.split('@')[0]

    return frase.replace(

        /@HERMANA/g,

        `@${mencion}`
    )
}

// ============================================================
// 🩷 OBTENER REACCIÓN ALEATORIA
// ============================================================

function obtenerReaccion() {

    const disponibles = REACCIONES.filter(

        emoji => emoji !== memoria.ultimaReaccion
    )

    const reaccion = disponibles[

        Math.floor(

            Math.random() * disponibles.length
        )
    ]

    memoria.ultimaReaccion = reaccion

    return reaccion
}

// ============================================================
// 🚀 EJECUCIÓN AUTOMÁTICA
// ============================================================

async function ejecutarHermana(m, conn) {

    try {

        // ====================================================
        // 👥 SOLAMENTE EN GRUPOS
        // ====================================================

        if (!m || !conn) return

        if (!m.isGroup) return

        const chat = String(
            m.chat || ''
        )

        if (!chat.endsWith('@g.us')) {

            return
        }

        // ====================================================
        // 🤖 IGNORAR MENSAJES DEL BOT
        // ====================================================

        if (

            m.fromMe ||

            m.key?.fromMe ||

            m.isBaileys

        ) {

            return
        }

        // ====================================================
        // 👤 COMPROBAR IDENTIDAD
        // ====================================================

        const hermana = identificarHermana(

            m,

            conn
        )

        if (!hermana) return

        // ====================================================
        // 🛡️ PROTECCIÓN CONTRA DUPLICADOS
        // ====================================================

        const messageId = m.key?.id

        if (!messageId) return

        limpiarMemoria()

        const claveMensaje =
            `${chat}:${messageId}`

        if (

            memoria.procesados.has(claveMensaje)

        ) {

            return
        }

        memoria.procesados.set(

            claveMensaje,

            Date.now()
        )

        // ====================================================
        // ⏱️ COOLDOWN DE 15 MINUTOS POR GRUPO
        // ====================================================

        const ahora = Date.now()

        const ultimo =

            memoria.cooldowns.get(chat) || 0

        if (

            ahora - ultimo < CONFIG.cooldown

        ) {

            return
        }

        if (memoria.activos.has(chat)) {

            return
        }

        // No eliminar cooldowns vigentes
        // aunque se alcance el límite de memoria.

        if (

            !memoria.cooldowns.has(chat) &&

            memoria.cooldowns.size >= CONFIG.maxGrupos

        ) {

            return
        }

        // Registrar antes de enviar.
        // Así dos mensajes simultáneos no
        // generan dos respuestas.

        memoria.cooldowns.set(

            chat,

            ahora
        )

        memoria.activos.add(chat)

        try {

            // ================================================
            // 🩷 REACCIONAR AL MENSAJE DE LA HERMANA
            // ================================================

            if (CONFIG.reacciones && m.key) {

                try {

                    await conn.sendMessage(

                        chat,

                        {

                            react: {

                                text: obtenerReaccion(),

                                key: m.key
                            }
                        }
                    )

                } catch {}
            }

            // ================================================
            // 💌 PREPARAR MENSAJE CARIÑOSO
            // ================================================

            const contenido = {

                text: obtenerFrase(hermana),

                // Únicamente se menciona a la hermana.

                mentions: [hermana]
            }

            // ================================================
            // 📤 ENVIAR MENSAJE
            // ================================================

            if (CONFIG.citarMensaje) {

                await conn.sendMessage(

                    chat,

                    contenido,

                    {

                        quoted: m
                    }
                )

            } else {

                await conn.sendMessage(

                    chat,

                    contenido
                )
            }

        } finally {

            memoria.activos.delete(chat)
        }

    } catch {

        // Consola silenciosa.
        // No repetir envíos en caso de error.
    }
}

// ============================================================
// 🔄 HANDLER
// ============================================================

const handler = async (
    m,
    { conn } = {}
) => {

    await ejecutarHermana(

        m,

        conn
    )
}

// ============================================================
// 👀 DETECCIÓN AUTOMÁTICA DE MENSAJES
// ============================================================

handler.all = async function (m) {

    await ejecutarHermana(

        m,

        this
    )
}

// ============================================================
// ⚙️ REGISTRO DEL PLUGIN
// ============================================================

handler.help = []

handler.tags = ['owner']

handler.command = /^$/

handler.group = true

export default handler
