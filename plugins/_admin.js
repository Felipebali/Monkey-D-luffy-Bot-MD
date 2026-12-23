/**
 * NOADMIN V3.0 — ROLE INTELLIGENCE
 * WhatsApp-Bot · Node.js 24 · Baileys ESM
 * Detector automático de las palabras relacionadas con admin.
 * Sin comandos nuevos, menciones ni modificaciones de permisos.
 */
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import pTimeout from 'p-timeout'
import { z } from 'zod'
import { randomInt } from 'node:crypto'

const CFG = Object.freeze({
    cooldown: 15000, cooldownGroup: 5000,
    metadataTTL: 15000, identityTTL: 300000,
    maxAge: 15000, maxQueue: 50,
    metadataTimeout: 5000, identityTimeout: 1200, sendTimeout: 8000
})
const KEY = Symbol.for('whatsapp-bot.noadmin.v3')
if (!globalThis[KEY]) globalThis[KEY] = { generation: 0, sockets: new WeakMap() }
const root = globalThis[KEY]
const generation = ++root.generation
const active = () => generation === root.generation
const cache = (max, ttl) => new LRUCache({max, ttl})
function state(conn) {
    let s = root.sockets.get(conn)
    if (!s) {
        s = {
            users: cache(10000, CFG.cooldown),
            groups: cache(2000, CFG.cooldownGroup),
            messages: cache(20000, 300000),
            metadata: cache(300, CFG.metadataTTL),
            identities: cache(12000, CFG.identityTTL),
            negative: cache(8000, 20000),
            last: cache(4000, 86400000),
            logs: cache(100, 60000),
            pendingGroups: new Set(),
            queue: new PQueue({ concurrency: 2, intervalCap: 4, interval: 1000 }),
            invalidated: cache(500, 300000),
            revision: cache(500, 300000),
            pauseUntil: 0,
            strikes: 0
        }
        root.sockets.set(conn, s)
        if (typeof conn.ev?.on === 'function') {
            const invalidate = update => {
                const chat = update?.id
                if (!String(chat || '').endsWith('@g.us')) return
                s.metadata.delete(chat)
                s.invalidated.set(chat, Date.now())
                s.revision.set(chat, (s.revision.get(chat) || 0) + 1)
            }
            conn.ev.on('group-participants.update', invalidate)
            conn.ev.on('groups.update', updates => {
                for (const u of Array.isArray(updates) ? updates : [updates]) invalidate(u)
            })
        }
    }
    return s
}
const RESPUESTAS = {

  // 👤 USUARIOS NORMALES

  usuario: [
    '😂 ¿Admin? Acá no se regalan coronas, mi rey.',
    '🤣 Seguí participando, capaz en el 2050.',
    '💀 La administración rechazó tu candidatura.',
    '🐒 Mucha ambición para tan pocos permisos.',
    '👑 La corona te queda grande todavía.',
    '😂 Admin no hay, admin no se da.',
    '🤡 Otro candidato sin votos.',
    '🚫 Solicitud de admin rechazada exitosamente.',
    '🤣 Primero ganate el respeto del grupo.',
    '😎 Disfrutá tu humilde vida de participante.',
    '💅 No estamos contratando administradores.',
    '🤖 Tu solicitud terminó en la papelera.',
    '😂 ¿Querés admin? Qué lindo es soñar.',
    '💀 Ni juntando firmas conseguís la corona.',
    '🐒 Tranquilo, futuro administrador imaginario.',
    '🤣 La fila para pedir admin empieza nunca.',
    '👀 Te vi mirando la coronita.',
    '😂 Participante del mes, administrador jamás.',
    '🤡 Campaña electoral cancelada.',
    '😴 Dormite y soñá que sos admin.',
    "😂 Tu solicitud pasó directo al departamento de sueños.",
    "👑 La corona está en mantenimiento, probá dentro de cincuenta años.",
    "💀 Tenés más ganas de administrar que el propio administrador.",
    "🤣 No te dieron ni el cargo de suplente de la suplencia.",
    "😎 Quedate tranqui, ser participante también tiene sus privilegios.",
    "📋 Expediente recibido: experiencia, cero; entusiasmo, diez.",
    "😂 No hay vacantes, pero te guardamos un asiento.",
    "🤖 El ascensor a la administración está fuera de servicio.",
    "🙃 Tu campaña tiene mucho discurso y poca urna.",
    "🫡 Aspirante a la corona, vuelva mañana. O pasado.",
    "🤣 La administración no entrega permisos por insistencia.",
    "🍿 Quedate mirando el espectáculo, que administrar no es tan divertido."
  ],

  // 🛡️ ADMINISTRADORES

  admin: [
    '🛡️ Ya sos admin, ¿qué más querés? 😂',
    '🤣 Administrador detectado, proceda a trabajar.',
    '👑 Tenés corona, pero también responsabilidades.',
    '😂 Mucho admin y poco orden en el grupo.',
    '🤖 Señor administrador, controle el zoológico.',
    '💀 Hasta los administradores vienen a romper las bolas.',
    '😎 Mirá quién apareció, el policía del grupo.',
    '🐒 Admin certificado en hacer quilombo.',
    '😂 Dejá de hablar de admin y administrá.',
    '🛡️ Permisos elevados, paciencia agotada.',
    '🤣 El administrador también necesita supervisión.',
    '👀 La autoridad del grupo se hizo presente.',
    '🤡 Admin de día, payaso de noche.',
    '😂 Tenés permisos, no poderes sobrenaturales.',
    '💅 Qué elegancia, llegó la administración.',
    '🤖 Administrador reconocido. Productividad pendiente.',
    '🤣 La corona no te hace inmortal.',
    '🚨 Atención, llegó el inspector del grupo.',
    '😴 El admin salió de su descanso eterno.',
    '😂 Administrá el grupo antes de administrar mi paciencia.',
    "😂 Ya tenés el cargo, ahora aparece el sueldo imaginario.",
    "🛡️ Administrador presente: el caos pidió día libre.",
    "💀 Tenés permisos hasta para complicarte la vida.",
    "🤣 Mucha autoridad para un grupo que no conoce el silencio.",
    "📋 Señor admin, su departamento de paciencia está en números rojos.",
    "👑 Corona confirmada. Descanso, no disponible.",
    "🤖 Ya sos admin: ahora toca fingir que todo está bajo control.",
    "😎 Administrador en línea, problemas en cola.",
    "😂 No te ascienden más, ya estás en el piso de arriba.",
    "🫡 Gracias por prestar servicio a esta patria de stickers.",
    "🤣 Un aplauso para el admin que todavía conserva la paciencia.",
    "☕ Tu cargo viene con café imaginario y notificaciones reales."
  ],

  // 💎 CREADORES DEL GRUPO

  creador: [
    '💎 Llegó el fundador de este hermoso quilombo.',
    '👑 Vos creaste el grupo, hacete cargo. 😂',
    '🤣 El arquitecto del desastre se hizo presente.',
    '💎 Mis respetos al creador del zoológico.',
    '😂 Fundaste el grupo y todavía hablás de admin.',
    '🤖 Creador reconocido. Responsabilidad desbloqueada.',
    '😎 Llegó el dueño de la casa.',
    '🐒 El fundador del circo volvió a aparecer.',
    '👑 Su majestad, creador del reino.',
    '🤣 Vos empezaste todo este quilombo.',
    '💀 El creador observando las consecuencias de sus actos.',
    '💎 Máxima autoridad del grupo detectada.',
    '😂 Fundador oficial de la república del desorden.',
    '🤡 El creador también tiene sus momentos.',
    '🫡 Saludos al fundador de esta comunidad.',
    '👀 Llegó quien puso la primera piedra.',
    '🤣 Creaste el grupo, pero el caos se creó solo.',
    '💅 El fundador reclamando protagonismo.',
    '🤖 Autor intelectual del grupo identificado.',
    '😂 Patrón del grupo, controle a sus criaturas.',
    "💎 Vos escribiste el prólogo de esta novela interminable.",
    "😂 Creaste el grupo y el grupo te creó problemas.",
    "👑 Señor fundador, su obra adquirió vida propia.",
    "🤣 El arquitecto sigue buscando el manual de mantenimiento.",
    "🫡 Gracias por fundar esta república independiente de mensajes.",
    "🤖 Fundador verificado. Responsabilidad no transferible.",
    "💀 La criatura creció y ahora ni vos la entendés.",
    "📋 Acta fundacional: entusiasmo. Acta actual: notificaciones.",
    "😎 Patrón de la comunidad, bienvenido a su propio invento.",
    "😂 La corona original trae garantía de paciencia limitada.",
    "🍿 El creador mirando la serie que él mismo produjo.",
    "👀 Quien creó el grupo tiene derecho a sorprenderse todos los días."
  ],

  // 👑 OWNERS DEL BOT

  owner: [
    '👑 Sos mi dueño, ¿qué más permisos querés? 😂',
    '🤣 Llegó el patrón a romper las bolas.',
    '🤖 Owner detectado. Activando paciencia infinita.',
    '😂 Jefe, dejame trabajar tranquilo.',
    '👑 Usted manda, pero también molesta.',
    '💀 Mi propio dueño hablando de admin.',
    '😎 Llegó el que paga el hosting.',
    '🤣 El patrón anda aburrido otra vez.',
    '🐒 Dueño del bot y presidente del quilombo.',
    '👑 Permisos máximos, paciencia mínima.',
    '😂 Jefe, no me reinicie por contestarle.',
    '🤖 Mi creador necesita entretenimiento.',
    '💅 Ni el owner se salva de mis respuestas.',
    '🤣 Patrón, vaya a actualizar los plugins.',
    '💀 El jefe vino a supervisar mis estupideces.',
    '👑 Su majestad del código JavaScript.',
    '😂 Mucho owner, pero seguís rompiendo las bolas.',
    '🫡 A sus órdenes, señor propietario.',
    '🤖 Dueño reconocido. Modo obediencia cuestionable.',
    '🤣 Jefe, dejá de molestar o me pongo en mantenimiento.',
    "👑 Jefe, vos tenés acceso hasta al enchufe del servidor.",
    "🤣 El patrón llegó a auditar mis chistes.",
    "🤖 Permisos infinitos, presupuesto de paciencia limitado.",
    "😂 Jefe, por lo menos invitame un café virtual.",
    "🫡 A sus órdenes, señor de los reinicios.",
    "💀 El dueño del código acaba de encontrar un bug con patas.",
    "😎 Llegó la persona que puede apagarme con un comando.",
    "📋 Owner identificado. Expediente de travesuras actualizado.",
    "🤣 Jefe, el hosting no incluye horas extra de paciencia.",
    "👑 Vos mandás, yo contesto y los logs nos juzgan.",
    "😂 Si me vas a reiniciar, por lo menos avisame.",
    "🤖 Autoridad máxima reconocida. Chistes en producción."
  ]
}

const roleSchema = z.enum(['usuario','admin','creador','owner'])
const phraseSchema = z.record(z.string(),z.array(z.string().min(1)).min(2))
phraseSchema.parse(RESPUESTAS)
const jidSchema = z.string().regex(/^\d+@(lid|s\.whatsapp\.net)$/)
const metadataSchema = z.object({participants:z.array(z.object({}).passthrough()).min(1)}).passthrough()
const unique = a => [...new Set(a.filter(Boolean))]
const lid = id => String(id).endsWith('@lid')
const coherent = ids => ids.length > 0 && ids.filter(lid).length <= 1 && ids.filter(x => !lid(x)).length <= 1
const overlap = (a,b) => a.some(x => b.includes(x))
function normalize(value, domain='s.whatsapp.net') {
    if (typeof value !== 'string' && typeof value !== 'number') return ''
    let id = String(value).trim().toLowerCase().replace(/:\d+@/,'@').replace(/@c\.us$/,'@s.whatsapp.net')
    if (/^\+?\d+$/.test(id)) id = id.replace(/^\+/,'') + '@' + domain
    return jidSchema.safeParse(id).success ? id : ''
}
function ids(p) {
    return unique([p?.id,p?.jid,p?.pn,p?.phoneNumber,normalize(p?.lid,'lid')].map(x=>normalize(x)))
}
function sender(m) {
    return unique([m.key?.participant,m.key?.participantAlt,m.key?.participantPn,normalize(m.key?.participantLid,'lid'),
        m.sender,m.senderAlt,m.senderPn,normalize(m.senderLid,'lid')].map(x=>normalize(x)))
}
function owners() {
    const array = x => Array.isArray(x) ? x : x == null ? [] : [x]
    const entries = [...array(global.owner),...array(global.owners)]
    return unique(entries.flatMap(entry=>{
        const value=Array.isArray(entry)?entry[0]:entry
        if (value && typeof value==='object') return [...ids(value),normalize(value.number||value.numero)]
        const raw=String(value||'').trim()
        return [normalize(/^\+?[\d .()-]+$/.test(raw)?raw.replace(/\D/g,''):raw)]
    }))
}
function creator(p,meta,refs) {
    return p?.admin==='superadmin' || p?.admin==='owner' || p?.isSuperAdmin===true ||
        overlap(refs,unique([meta?.owner,meta?.ownerPn,normalize(meta?.ownerLid,'lid')].map(x=>normalize(x))))
}
function admin(p) { return Boolean(p && (p.admin==='admin'||p.admin===true||p.isAdmin===true)) }
const bounded = (fn,milliseconds) => pTimeout(Promise.resolve().then(fn),{milliseconds})
function limited(e) {
    return Number(e?.output?.statusCode||e?.statusCode||e?.status)===429 ||
        /rate[-_ ]?overlimit|rate limit|too many requests|\b429\b/i.test(String(e?.message||''))
}
function log(s,stage,e) {
    if(limited(e)) {
        const now=Date.now()
        if(s.pauseUntil<=now) s.strikes=Math.min(5,s.strikes+1)
        const raw=e?.output?.headers?.['retry-after']??e?.headers?.['retry-after']
        const n=Number(raw)
        const wait=raw==null?0:Number.isFinite(n)?Math.max(0,n*1000):Math.max(0,Date.parse(raw)-now)||0
        s.pauseUntil=Math.max(s.pauseUntil,now+Math.max(wait,Math.min(900000,30000*2**(Math.max(1,s.strikes)-1))))
        stage='Rate limit'
        e=new Error('Pausa temporal de '+Math.ceil((s.pauseUntil-now)/1000)+' s.')
    }
    const message=String(e?.message||e||'').replace(/[\r\n]+/g,' ').slice(0,140)
    const key=stage+':'+message
    if(!s.logs.has(key)){s.logs.set(key,true);console.warn('[NOADMIN V3]',stage+':',message)}
}
async function metadata(conn,s,chat,ctx,received) {
    const now=Date.now(), invalidated=s.invalidated.get(chat)
    const upstream=conn.chats?.[chat], updated=Number(upstream?.metadataUpdatedAt||0)
    const fresh=now-received<CFG.metadataTTL && (!invalidated||updated>invalidated) &&
        (!upstream?.metadata||!updated||now-updated<CFG.metadataTTL)
    if(fresh && metadataSchema.safeParse(ctx.groupMetadata).success) return ctx.groupMetadata
    if(fresh && metadataSchema.safeParse({participants:ctx.participants}).success) return {...ctx.groupMetadata,participants:ctx.participants}
    const saved=s.metadata.get(chat)
    if(saved) return saved
    const rev=s.revision.get(chat)||0
    const meta=await bounded(()=>conn.groupMetadata(chat),CFG.metadataTimeout)
    if(!metadataSchema.safeParse(meta).success || (s.revision.get(chat)||0)!==rev) return null
    s.metadata.set(chat,meta)
    return meta
}
function local(s,chat,meta,input) {
    const expanded=unique([...input,...input.flatMap(id=>s.identities.get(chat+':'+id)||[])])
    if(!coherent(expanded)) return {refs:[],p:null,conflict:true}
    const found=(meta?.participants||[]).filter(p=>overlap(ids(p),expanded))
    if(found.length>1) return {refs:[],p:null,conflict:true}
    const p=found[0]||null
    const refs=unique([...expanded,...ids(p)])
    if(!coherent(refs)) return {refs:[],p:null,conflict:true}
    if(p&&refs.length===2) for(const id of refs) s.identities.set(chat+':'+id,refs)
    return {refs,p,conflict:false}
}
async function resolve(conn,s,chat,meta,input) {
    const initial=local(s,chat,meta,input)
    if(initial.conflict||initial.refs.length!==1) return initial
    const id=initial.refs[0], key=chat+':'+id
    if(s.negative.has(key)||Date.now()<s.pauseUntil) return initial
    const mapping=conn.signalRepository?.lidMapping
    const fn=lid(id)?'getPNForLID':'getLIDForPN'
    if(typeof mapping?.[fn]!=='function') return initial
    try{
        const alt=normalize(await bounded(()=>mapping[fn](id),CFG.identityTimeout),lid(id)?'s.whatsapp.net':'lid')
        if(alt&&lid(alt)!==lid(id)) return local(s,chat,meta,[id,alt])
    }catch(e){if(limited(e))log(s,'Identidad',e)}
    s.negative.set(key,true)
    return initial
}
async function detect(conn,s,job) {
    const {chat,m,ctx,input,received}=job
    const meta=await metadata(conn,s,chat,ctx,received)
    if(!meta)return null
    const result=await resolve(conn,s,chat,meta,input)
    if(result.conflict||!result.p) return null
    const {refs,p}=result
    const list=owners()
    // Owner precede creador y administrador; nunca se iguala un PN con un LID por sus dígitos.
    if(ctx.isOwner||ctx.isROwner||overlap(list,refs))return {role:'owner',refs}
    if(refs.length===1) {
        for(const owner of list) {
            if(lid(owner)===lid(refs[0]))continue
            const other=await resolve(conn,s,chat,meta,[owner])
            if(other.conflict)return null
            if(overlap(refs,other.refs))return {role:'owner',refs}
            // No clasificar como usuario si la identidad del owner es incierta.
            if(!other.refs.some(x=>lid(x)===lid(refs[0])))return null
        }
    }
    if(creator(p,meta,refs))return {role:'creador',refs}
    if(admin(p))return {role:'admin',refs}
    // Si el dispatcher indicó un rango que contradice metadata, no hacer una burla con rango falso.
    if(ctx.isAdmin||ctx.isRAdmin)return null
    return {role:'usuario',refs}
}
function text(m) {
    if(m.isViewOnce||m.viewOnce||m.key?.isViewOnce)return ''
    let node=m.message||{}
    for(let i=0;i<6;i++){
        if(node.viewOnceMessage||node.viewOnceMessageV2||node.viewOnceMessageV2Extension)return ''
        if(node.ephemeralMessage?.message){node=node.ephemeralMessage.message;continue}
        break
    }
    if(node.imageMessage?.viewOnce||node.videoMessage?.viewOnce||node.audioMessage?.viewOnce)return ''
    if(typeof m.text==='string'&&m.text.trim())return m.text.trim()
    return String(node.conversation||node.extendedTextMessage?.text||node.imageMessage?.caption||node.videoMessage?.caption||'').trim()
}
const WORDS=/(?:^|[^\p{L}\p{N}])(?:admin(?:s|es)?|admi|adm|administrador(?:a|es|as)?|administracion|administrativo(?:s|as)?|administrativa(?:s)?)(?=$|[^\p{L}\p{N}])/iu
const SERIOUS=/(?:^|[^\p{L}\p{N}])(?:ayuda|urgente|emergencia|acoso|amenaza(?:s|r|ndo)?|estafa(?:s|r)?|spam|denuncia(?:s|r)?|report(?:e|es|ar)|violencia|abuso|reportar|suplantacion|extorsion|antispam|insultos?|amenazando|abusando)(?=$|[^\p{L}\p{N}])/iu
function trigger(value,ctx) {
    if(!value||value.length>5000)return false
    // Ignora comandos reales, incluido el comando .admins.
    if(/^[./#!$]\s*[\p{L}\p{N}]/u.test(value)||ctx.match?.[0]?.index===0)return false
    const cleaned=value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    return WORDS.test(cleaned)&&!SERIOUS.test(cleaned)
}
function choose(s,chat,role) {
    if(!roleSchema.safeParse(role).success)return ''
    const list=RESPUESTAS[role]
    const key=chat+':'+role
    const old=s.last.get(key)||{last:'',used:[]}
    let available=list.filter(x=>!old.used.includes(x))
    let used=old.used
    if(!available.length){available=list.filter(x=>x!==old.last);used=[]}
    const selected=available[randomInt(available.length)]
    s.last.set(key,{last:selected,used:[...used,selected]})
    return selected
}
async function execute(conn,s,job) {
    const {chat,m,ctx,input,received}=job
    if(!active()||Date.now()-received>CFG.maxAge||Date.now()<s.pauseUntil)return
    const rev=s.revision.get(chat)||0
    const result=await detect(conn,s,job)
    if(!result||!active()||Date.now()-received>CFG.maxAge||Date.now()<s.pauseUntil)return
    if((s.revision.get(chat)||0)!==rev)return
    const keys=result.refs.map(id=>chat+':'+id)
    if(keys.some(key=>s.users.has(key))||s.groups.has(chat))return
    const response=choose(s,chat,result.role)
    if(!response)return
    for(const key of keys)s.users.set(key,true)
    s.groups.set(chat,true)
    // Mantiene respuesta citada, sin menciones ocultas ni cambios de permisos.
    await bounded(()=>conn.sendMessage(chat,{text:response}, {quoted:m}),CFG.sendTimeout)
    s.strikes=0
}
const handler=async()=>{}
handler.before=async function(m,ctx={}) {
    const conn=ctx.conn||this
    const chat=m.chat||m.key?.remoteJid
    if(!active()||!conn||!String(chat||'').endsWith('@g.us')||m.fromMe||m.key?.fromMe||!m.key?.id)return
    if(m.messageStubType&&!m.message)return
    const timestamp=Number(m.messageTimestamp||0)
    const sentAt=timestamp>1e12?timestamp:timestamp*1000
    if(sentAt>0&&Date.now()-sentAt>CFG.maxAge)return
    const value=text(m)
    if(!trigger(value,ctx))return
    const s=state(conn)
    if(Date.now()<s.pauseUntil||s.pendingGroups.has(chat)||s.groups.has(chat))return
    const input=sender(m)
    if(!coherent(input)||input.some(id=>s.users.has(chat+':'+id)))return
    const id=chat+':'+m.key.id
    if(s.messages.has(id)||s.queue.size+s.queue.pending>=CFG.maxQueue)return
    s.messages.set(id,true)
    s.pendingGroups.add(chat)
    const job={chat,m,ctx,input,received:Date.now()}
    s.queue.add(()=>execute(conn,s,job))
        .catch(e=>log(s,'Respuesta',e))
        .finally(()=>s.pendingGroups.delete(chat))
    // No devolver true: no interferir con el resto del dispatcher.
}
handler.group=true
export default handler
