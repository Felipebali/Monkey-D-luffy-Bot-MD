/**
 * WHATSAPP-BOT — MAYOR O MENOR V4.0 | RISK ARENA
 * Node.js 24 · Baileys ESM · lru-cache
 * Conserva global.db.data.mayorMenorWorld y sus campos originales.
 * Puntos virtuales, sin apuestas ni dinero.
 */
import { randomInt } from 'node:crypto'
import { LRUCache } from 'lru-cache'

const CFG = Object.freeze({
    inactivity: 90000, cooldown: 1500, notice: 15000,
    top: 10, bonus: 20, maxSessions: 1500
})
const cache = (max, ttl) => new LRUCache({ max, ttl })
const KEY = Symbol.for('whatsapp-bot.mayormenor.v4')
if (!globalThis[KEY]) {
    // Los temporizadores de V3 dejan de actuar al cerrar sus partidas.
    const legacy = global.mayorMenorWorld
    if (legacy?.partidas instanceof Map) {
        for (const p of legacy.partidas.values()) clearTimeout(p?.timeout)
        legacy.partidas.clear()
    }
    globalThis[KEY] = {
        games: new Map(), busy: new Set(), cooldowns: cache(16000, CFG.cooldown),
        notices: cache(6000, CFG.notice), seen: cache(24000, 600000),
        last: cache(6000, 180000), sockets: new WeakMap()
    }
}
const mem = globalThis[KEY]
const statsFields = ['puntos','partidas','victorias','derrotas','empates','mejorRacha','mayorPuntuacion','canceladas','expiradas']
const maximumFields = new Set(['mejorRacha','mayorPuntuacion'])
const n = value => Number.isSafeInteger(value) && value >= 0 ? value : 0
const add = (a, b) => Math.min(Number.MAX_SAFE_INTEGER, n(a) + n(b))
const integer = x => n(x).toLocaleString('es-UY')
const key = (chat, id) => chat + '|' + id
const plain = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const pick = values => values[randomInt(values.length)]
const roll = () => randomInt(1, 101)
const mention = id => '@' + id.split('@')[0]
const bar = p => {
    const count = Math.min(10, Math.max(0, Math.round(p / 10)))
    return '█'.repeat(count) + '░'.repeat(10 - count)
}
const pct = p => Math.round(p) + '%'
const rank = points => [
    [10000,'🌌 Leyenda del Azar'],[5000,'👑 Rey de las Predicciones'],
    [2500,'💎 Maestro del Riesgo'],[1000,'🏆 Estratega Supremo'],
    [500,'🥇 Experto Élite'],[250,'🥈 Jugador Avanzado'],
    [100,'🥉 Aprendiz del Azar'],[0,'🌱 Principiante']
].find(([floor]) => points >= floor)[1]

function flags(chat) {
    const c = global.db?.data?.chats?.[chat]
    return Boolean(c?.games && c.juegos !== false)
}
function object(v) { return Boolean(v && typeof v === 'object' && !Array.isArray(v)) }
function group(chat) {
    const db = global.db?.data
    if (!object(db)) throw new Error('Base de datos no disponible')
    if (db.mayorMenorWorld == null) db.mayorMenorWorld = {}
    if (!object(db.mayorMenorWorld)) throw new Error('Base mayorMenorWorld inválida')
    if (db.mayorMenorWorld[chat] == null) db.mayorMenorWorld[chat] = {partidas:0,predicciones:0,acertadas:0,usuarios:{}}
    const g = db.mayorMenorWorld[chat]
    if (!object(g)) throw new Error('Datos de grupo inválidos')
    if (g.usuarios == null) g.usuarios = {}
    if (g.identidades == null) g.identidades = {}
    if (!object(g.usuarios) || !object(g.identidades)) throw new Error('Datos de jugadores inválidos')
    for (const f of ['partidas','predicciones','acertadas']) g[f] = n(g[f])
    return g
}
function user(g, id) {
    if (g.usuarios[id] == null) g.usuarios[id] = {}
    const u = g.usuarios[id]
    if (!object(u)) throw new Error('Estadísticas inválidas')
    for (const f of statsFields) u[f] = n(u[f])
    return u
}

// No se considera que un LID sea un teléfono por tener los mismos dígitos.
function jid(v, domain) {
    if (typeof v !== 'string') return ''
    let s = v.trim().replace(/:\d+@/, '@').replace(/@c\.us$/, '@s.whatsapp.net')
    if (domain && /^\+?\d+$/.test(s)) s = s.replace(/^\+/, '') + '@' + domain
    return /^\d+@(s\.whatsapp\.net|lid)$/.test(s) ? s : ''
}
const isLid = v => v.endsWith('@lid')
const ids = (...values) => [...new Set(values.flat(Infinity).map(v => jid(v)).filter(Boolean))]
function aliases(p) {
    return typeof p === 'string' ? ids(p) : ids(p?.id, p?.jid, jid(p?.lid,'lid'),
        jid(p?.phoneNumber,'s.whatsapp.net'), jid(p?.pn,'s.whatsapp.net'))
}
const valid = values => values.length > 0 && values.length <= 2 &&
    values.filter(isLid).length <= 1 && values.filter(v => !isLid(v)).length <= 1

function bounded(fn, ms) {
    let timer
    return Promise.race([
        Promise.resolve().then(fn),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Timeout')), ms) })
    ]).finally(() => clearTimeout(timer))
}
function socket(conn) {
    let s = mem.sockets.get(conn)
    if (!s) {
        s = {groups:cache(200,30000), pending:new Map(), mapping:cache(5000,300000)}
        mem.sockets.set(conn,s)
    }
    return s
}
async function metadata(conn, chat, ctx) {
    if (Array.isArray(ctx.groupMetadata?.participants) && ctx.groupMetadata.participants.length) return ctx.groupMetadata
    if (Array.isArray(ctx.participants) && ctx.participants.length) return {participants:ctx.participants}
    const s = socket(conn)
    const hit = s.groups.get(chat)
    if (hit) return hit
    if (s.pending.has(chat)) return s.pending.get(chat)
    if (typeof conn.groupMetadata !== 'function' || s.pending.size >= 100) return {}
    const pending = bounded(() => conn.groupMetadata(chat),3500).then(v => {
        if (Array.isArray(v?.participants)) s.groups.set(chat,v)
        return v || {}
    }).catch(() => ({}))
    s.pending.set(chat,pending)
    try { return await pending } finally { s.pending.delete(chat) }
}
function locate(refs, meta) {
    const members = Array.isArray(meta?.participants) ? meta.participants : []
    const found = members.filter(p => aliases(p).some(v => refs.includes(v)))
    if (found.length > 1) return null
    const all = ids(refs, aliases(found[0]))
    return valid(all) ? {all,member:found[0]} : null
}
function stored(g, refs) {
    const known = []
    for (const id of refs) {
        if (isLid(id)) {
            const pn = jid(g.identidades[id])
            if (pn && !isLid(pn)) known.push(pn)
        } else {
            for (const [lid, pn] of Object.entries(g.identidades)) {
                if (pn === id && jid(lid) && isLid(lid)) known.push(lid)
            }
        }
    }
    return ids(refs, known)
}
async function resolve(conn, m, meta, g) {
    // El identificador real del paquete tiene prioridad frente a un serializer
    // que podría haber reemplazado @lid por @s.whatsapp.net.
    const raw = jid(m.key?.participant)
    const sender = jid(m.sender)
    const refs = raw ? ids(raw, m.key?.participantAlt,
        raw === sender ? m.senderAlt : '',
        raw === sender ? jid(m.senderPn,'s.whatsapp.net') : '',
        raw === sender ? jid(m.senderLid,'lid') : '') :
        ids(sender, m.senderAlt, jid(m.senderPn,'s.whatsapp.net'), jid(m.senderLid,'lid'))
    if (!valid(refs)) return null
    let match = locate(refs,meta)
    if (!match) return null
    const persisted = stored(g,match.all)
    if (valid(persisted)) {
        const resolved = locate(persisted,meta)
        if (resolved) match = resolved
    }
    if (match.all.length === 1) {
        const ref = match.all[0]
        const repo = conn.signalRepository?.lidMapping
        const fn = isLid(ref) ? repo?.getPNForLID : repo?.getLIDForPN
        const s = socket(conn)
        let other = s.mapping.get(ref)
        if (other === undefined && typeof fn === 'function') {
            try {
                other = jid(await bounded(() => fn.call(repo,ref),1200),isLid(ref)?'s.whatsapp.net':'lid')
                s.mapping.set(ref,other || '')
            } catch {}
        }
        if (other && isLid(other) !== isLid(ref)) {
            const resolved = locate(ids(match.all,other),meta)
            if (resolved) match = resolved
        }
    }
    const all = match.all
    const id = all.find(v => !isLid(v)) || all[0]
    const preferred = meta?.addressingMode === 'lid' ? all.find(isLid) : meta?.addressingMode === 'pn' ? all.find(v=>!isLid(v)) : ''
    const who = preferred || jid(typeof match.member === 'string' ? match.member : match.member?.id) || refs[0]
    return {id,who,all}
}

function close(k, p) {
    if (mem.games.get(k) !== p) return false
    clearTimeout(p.timer)
    mem.games.delete(k)
    return true
}
function expire(k,p) {
    if (!close(k,p)) return
    try {
        const u = user(group(p.chat),p.id)
        u.expiradas = add(u.expiradas,1)
        mem.last.set(k,{p:{...p,timer:null},heading:'⏱️ *ÚLTIMA PARTIDA EXPIRADA*',detail:''})
    } catch (e) { console.error('[MAYORMENOR] Expiración:',e?.message || e) }
}
function arm(k,p,reset=true) {
    clearTimeout(p.timer)
    if (reset) p.end = Date.now()+CFG.inactivity
    const timer = setTimeout(() => {
        if (p.timer === timer) expire(k,p)
    },Math.max(1,p.end-Date.now()))
    p.timer = timer
    timer.unref?.()
}
function current(k) {
    const p = mem.games.get(k)
    if (p && Date.now()>=p.end) { expire(k,p); return null }
    return p || null
}
function closeGroup(chat) {
    for (const [k,p] of mem.games) {
        if (p.chat !== chat || !close(k,p)) continue
        try {
            const u = user(group(chat),p.id)
            u.canceladas = add(u.canceladas,1)
        } catch {}
    }
}

// Al comprobar ambas identidades, unifica partidas/estadísticas sin convertir números por semejanza.
function reconcile(g,chat,person) {
    const {id,all} = person
    const canonical = key(chat,id)
    const lid = all.find(isLid)
    if (lid && !isLid(id)) {
        const old = jid(g.identidades[lid])
        if (old && old !== id) return false
        if (Object.entries(g.identidades).some(([l,p])=>l!==lid && p===id)) return false
        g.identidades[lid] = id
    }
    if (all.some(v=>mem.busy.has(key(chat,v)))) return false
    for (const alias of all) {
        if (alias===id) continue
        const otherKey = key(chat,alias)
        // Expirar antes de trasladar estadísticas, para no recrear la ficha antigua.
        const other = current(otherKey)
        const primary = current(canonical)
        if (other) {
            if (primary) {
                const older = other.end < primary.end ? other : primary
                const olderKey = older===other ? otherKey : canonical
                close(olderKey,older)
                const u = user(g,older.id)
                u.canceladas = add(u.canceladas,1)
            }
            if (mem.games.get(otherKey)===other) {
                close(otherKey,other)
                other.id=id
                mem.games.set(canonical,other)
                arm(canonical,other,false)
            }
        }
        if (Object.prototype.hasOwnProperty.call(g.usuarios,alias)) {
            const source=user(g,alias), target=user(g,id)
            for (const field of statsFields) target[field]=maximumFields.has(field) ?
                Math.max(target[field],source[field]) : add(target[field],source[field])
            delete g.usuarios[alias]
        }
        if (mem.cooldowns.has(otherKey)) mem.cooldowns.set(canonical,true)
        const remembered=mem.last.get(otherKey)
        if (remembered && !mem.last.has(canonical)) mem.last.set(canonical,remembered)
        mem.cooldowns.delete(otherKey)
        mem.last.delete(otherKey)
    }
    return true
}
function reconcileMembers(g,chat,meta) {
    for (const p of Array.isArray(meta?.participants)?meta.participants:[]) {
        const all=aliases(p)
        if (!valid(all) || all.length!==2 || !locate(all,meta)) continue
        const id=all.find(v=>!isLid(v))
        if (!all.some(v=>g.usuarios[v] || mem.games.has(key(chat,v)))) continue
        reconcile(g,chat,{id,all})
    }
}
function visible(id,g,meta) {
    const refs=stored(g,[id])
    const match=valid(refs)?locate(refs,meta):null
    const all=match?.all || [id]
    return (meta?.addressingMode==='lid' && all.find(isLid)) ||
        (meta?.addressingMode==='pn' && all.find(v=>!isLid(v))) ||
        jid(typeof match?.member==='string'?match.member:match?.member?.id) || id
}
function standings(g) {
    return Object.entries(g.usuarios).filter(([id,u])=>jid(id) && object(u) && n(u.puntos)>0)
        .sort((a,b)=>n(b[1].puntos)-n(a[1].puntos)||n(b[1].mejorRacha)-n(a[1].mejorRacha)||
            n(b[1].victorias)-n(a[1].victorias)||n(a[1].derrotas)-n(b[1].derrotas)||a[0].localeCompare(b[0]))
}
function probabilities(x) { return {mayor:100-x,menor:x-1,empate:1} }
function base(p) { return p<=0?0:p<=25?15:p<=50?10:p<=75?5:2 }
function risk(p) { return p===0?'⛔ Imposible':p<=25?'🔴 Extremo':p<=50?'🟠 Alto':p<=75?'🟡 Moderado':'🟢 Bajo' }
function reward(p,streak) { return base(p)+(streak>=3?Math.min(streak*2,CFG.bonus):0) }
function choice(label,p,streak) {
    return p===0 ? label+' · 0% · imposible' :
        label+' · *'+pct(p)+'* · +'+reward(p,streak)+' pts\n'+bar(p)+'  '+risk(p)
}
function panel(p,who,prefix,heading='🎲 *MAYOR O MENOR*',detail='') {
    const prob=probabilities(p.numero)
    return [
        heading+' · _Risk Arena_',mention(who),detail,
        '╭─ *NÚMERO ACTUAL* ─╮','             *'+p.numero+'*','╰────────────────╯',
        choice('⬆️ Mayor',prob.mayor,p.racha+1),
        choice('⬇️ Menor',prob.menor,p.racha+1),
        '🤝 Empate: 1% · conserva la racha',
        '🔥 Racha: *'+p.racha+'*    💎 Puntos: *'+integer(p.puntos)+'*',
        '🤝 Empates: '+p.empates+'    ⏱️ '+Math.max(0,Math.ceil((p.end-Date.now())/1000))+'s',
        '🎮 *'+prefix+'mayor*  |  *'+prefix+'menor*',
        '_'+prefix+'mayormenor cancelar_'
    ].filter(Boolean).join('\n')
}
function menu(prefix) {
    return '🎲 *MAYOR O MENOR* · _Risk Arena_\n\n'+
        '🎮 '+prefix+'mayormenor — jugar\n⬆️ '+prefix+'mayor\n⬇️ '+prefix+'menor\n\n'+
        '🏆 '+prefix+'mayormenor ranking\n👤 '+prefix+'mayormenor perfil\n📊 '+prefix+'mayormenor estado\n📚 '+prefix+'mayormenor reglas\n🛑 '+prefix+'mayormenor cancelar'
}
function rules(prefix) {
    return '📖 *REGLAS · RISK ARENA*\n\n'+
        '• Cada número se sortea del 1 al 100, de forma independiente.\n'+
        '• Acertá si el siguiente será mayor o menor. Si fallás, termina la partida.\n'+
        '• Si se repite, mantenés la racha.\n• Las opciones con 0% no se pueden elegir.\n\n'+
        '*Puntos base por acierto*\n🔴 1–25% → 15\n🟠 26–50% → 10\n🟡 51–75% → 5\n🟢 76–99% → 2\n\n'+
        '🔥 A partir del tercer acierto: +2 por cada punto de racha (máximo +20 por ronda).\n'+
        '⏱️ 90 segundos de inactividad. Los puntos ganados siempre se conservan.\n\n🎮 '+prefix+'mayormenor'
}
async function send(conn,m,text,mentions=[]) {
    return conn.sendMessage(m.chat,{text,mentions:[...new Set(mentions.filter(Boolean))]})
}
async function disabled(conn,m) {
    closeGroup(m.chat)
    if (mem.notices.has(m.chat)) return
    mem.notices.set(m.chat,true)
    try { await send(conn,m,'🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.') } catch {}
}
function profile(g,id,who,p) {
    const u=user(g,id)
    const total=u.victorias+u.derrotas
    const accuracy=total?Math.round(u.victorias/total*100):0
    const position=standings(g).findIndex(([k])=>k===id)+1
    return '👤 *PERFIL · RISK ARENA*\n'+mention(who)+'\n'+rank(u.puntos)+'\n\n'+
        '💎 *'+integer(u.puntos)+' puntos*  ·  '+(position?'#'+position:'Sin posición')+'\n\n'+
        '🎮 Partidas: '+integer(u.partidas)+'\n✅ Aciertos: '+integer(u.victorias)+'\n❌ Fallos: '+integer(u.derrotas)+'\n🤝 Empates: '+integer(u.empates)+'\n\n'+
        '🎯 Precisión: *'+pct(accuracy)+'*\n'+bar(accuracy)+'\n\n'+
        '🔥 Racha actual: '+(p?.racha||0)+'\n⚡ Récord: '+integer(u.mejorRacha)+'\n🏆 Mejor partida: '+integer(u.mayorPuntuacion)+' pts\n'+
        '🛑 Canceladas: '+integer(u.canceladas)+' · ⏱️ Expiradas: '+integer(u.expiradas)
}
function finalText(who,heading,p,u,detail,prefix) {
    return heading+'\n'+mention(who)+'\n\n'+(detail?detail+'\n\n':'')+
        '🔥 Racha final: *'+p.racha+'*\n🤝 Empates: '+p.empates+'\n💎 Ganaste: *'+integer(p.puntos)+' pts*\n'+
        '🏆 Acumulado: *'+integer(u.puntos)+' pts*\n⚡ Récord: '+u.mejorRacha+'\n'+rank(u.puntos)+
        '\n\n✅ Conservaste tus puntos.\n🎮 '+prefix+'mayormenor para volver a jugar.'
}

async function play(conn,m,g,person,k,decision,prefix) {
    const {id,who}=person
    const p=current(k)
    if (!p) return send(conn,m,'🎲 '+mention(who)+', empezá una partida con *'+prefix+'mayormenor*.',[who])
    const old=p.numero, prob=probabilities(old)[decision]
    if (prob===0) return send(conn,m,'⚠️ Con *'+old+'* esa opción es imposible.\nProbá *'+prefix+(decision==='mayor'?'menor':'mayor')+'*.',[])
    const u=user(g,id)
    const next=roll()
    const arrow=decision==='mayor'?'⬆️ Mayor':'⬇️ Menor'
    g.predicciones=add(g.predicciones,1)
    if (next===old) {
        p.empates=add(p.empates,1)
        u.empates=add(u.empates,1)
        arm(k,p)
        return send(conn,m,panel(p,who,prefix,'🤝 *NÚMEROS IGUALES*',old+' → '+next+' · Tu racha sigue intacta.'),[who])
    }
    const ok=(decision==='mayor'?next>old:next<old)
    if (!ok) {
        if (!close(k,p)) return
        u.derrotas=add(u.derrotas,1)
        const result=finalText(who,'💥 *FIN DE LA RACHA*',p,u,'🔢 *'+old+' → '+next+'*\nElegiste '+arrow+' · ❌',prefix)
        mem.last.set(k,{p:{...p,timer:null},heading:'💥 *ÚLTIMA PARTIDA*',detail:'🔢 *'+old+' → '+next+'*\nElegiste '+arrow+' · ❌'})
        return send(conn,m,result,[who])
    }
    const before=rank(u.puntos), record=u.mejorRacha
    p.numero=next
    p.racha=add(p.racha,1)
    const points=reward(prob,p.racha), bonus=points-base(prob)
    p.puntos=add(p.puntos,points)
    u.puntos=add(u.puntos,points)
    u.victorias=add(u.victorias,1)
    g.acertadas=add(g.acertadas,1)
    u.mejorRacha=Math.max(u.mejorRacha,p.racha)
    u.mayorPuntuacion=Math.max(u.mayorPuntuacion,p.puntos)
    const detail=[
        '🔢 *'+old+' → '+next+'* · '+arrow,
        '💎 *+'+points+' pts* ('+base(prob)+' base'+(bonus?' + '+bonus+' racha':'')+') · '+pct(prob)+' de probabilidad',
        p.racha>record?'⚡ ¡Nuevo récord personal!':'',
        before!==rank(u.puntos)?'🎊 ¡Nuevo rango! '+rank(u.puntos):''
    ].filter(Boolean).join('\n')
    arm(k,p)
    return send(conn,m,panel(p,who,prefix,pick(['✅ *¡ACERTASTE!*','🎯 *¡BUENA JUGADA!*','🔥 *¡LA RACHA CONTINÚA!*']),detail),[who])
}

const handler = async (m,ctx={}) => {
    const {conn}=ctx
    if (!conn || !m?.isGroup || !String(m.chat||'').endsWith('@g.us')) return
    const prefix=typeof ctx.usedPrefix==='string' && ctx.usedPrefix.length<=10 ? ctx.usedPrefix || '.' : '.'
    if (!flags(m.chat)) return disabled(conn,m)
    let k, locked=false
    try {
        const g=group(m.chat)
        const meta=await metadata(conn,m.chat,ctx)
        if (!flags(m.chat)) return disabled(conn,m)
        const person=await resolve(conn,m,meta,g)
        if (!flags(m.chat)) return disabled(conn,m)
        if (!person) return send(conn,m,'⚠️ No pude comprobar tu identidad. Probá nuevamente.')
        const {id,who}=person
        k=key(m.chat,id)
        if (person.all.some(v=>mem.busy.has(key(m.chat,v)))) return
        if (!reconcile(g,m.chat,person)) return await send(conn,m,'⚠️ No pude unificar tus identificadores con seguridad. Probá nuevamente.')
        const msgId=typeof m.key?.id==='string'?m.key.id:''
        const eventKey=msgId?m.chat+'|'+msgId:''
        if (eventKey && mem.seen.has(eventKey)) return
        if (!(ctx.isAdmin||ctx.isOwner||ctx.isROwner) && mem.cooldowns.has(k)) return
        mem.cooldowns.set(k,true)
        if (eventKey) mem.seen.set(eventKey,true)
        mem.busy.add(k); locked=true
        const cmd=plain(ctx.command), opt=plain(ctx.text)
        if (['mayor','higher'].includes(cmd)) return await play(conn,m,g,person,k,'mayor',prefix)
        if (['menor','lower'].includes(cmd)) return await play(conn,m,g,person,k,'menor',prefix)
        if (['mayor','higher','sube'].includes(opt)) return await play(conn,m,g,person,k,'mayor',prefix)
        if (['menor','lower','baja'].includes(opt)) return await play(conn,m,g,person,k,'menor',prefix)
        if (cmd==='menumayormenor'||['menu','ayuda','help'].includes(opt)) return await send(conn,m,menu(prefix))
        if (['reglas','rules','info'].includes(opt)) return await send(conn,m,rules(prefix))
        if (['ranking','top','tabla'].includes(opt)) {
            reconcileMembers(g,m.chat,meta)
            const top=standings(g).slice(0,CFG.top)
            if (!top.length) return await send(conn,m,'🏆 *RANKING · RISK ARENA*\n\nTodavía no hay puntos registrados.\n🎮 '+prefix+'mayormenor')
            const mentions=[]
            const rows=top.map(([player,u],i)=>{
                const address=visible(player,g,meta)
                mentions.push(address)
                return (['🥇','🥈','🥉'][i]||String(i+1)+'.')+' '+mention(address)+' · *'+integer(u.puntos)+' pts*\n   ✅ '+integer(u.victorias)+' aciertos · 🔥 '+integer(u.mejorRacha)+' récord'
            })
            return await send(conn,m,'🏆 *RANKING · RISK ARENA*\n\n'+rows.join('\n\n')+'\n\n👥 '+Object.keys(g.usuarios).length+(Object.keys(g.usuarios).length===1?' jugador':' jugadores')+' · 🎮 '+integer(g.partidas)+' partidas\n🎯 '+integer(g.acertadas)+' / '+integer(g.predicciones)+' predicciones acertadas',mentions)
        }
        const p=current(k)
        if (['perfil','stats','puntos'].includes(opt)) return await send(conn,m,profile(g,id,who,p),[who])
        if (['estado','partida'].includes(opt)) {
            const last=mem.last.get(k)
            const message=p?panel(p,who,prefix):last?finalText(who,last.heading,last.p,user(g,id),last.detail,prefix):
                '🎲 No tenés una partida activa.\nUsá *'+prefix+'mayormenor*.'
            return await send(conn,m,message,p||last?[who]:[])
        }
        if (['cancelar','stop','salir','terminar'].includes(opt)) {
            if (!p) return await send(conn,m,'🎲 No tenés una partida activa.')
            if (!close(k,p)) return
            const u=user(g,id)
            u.canceladas=add(u.canceladas,1)
            mem.last.set(k,{p:{...p,timer:null},heading:'🛑 *ÚLTIMA PARTIDA CANCELADA*',detail:''})
            return await send(conn,m,finalText(who,'🛑 *PARTIDA CANCELADA*',p,u,'',prefix),[who])
        }
        if (opt && !['jugar','iniciar','start','continuar'].includes(opt)) return await send(conn,m,menu(prefix))
        if (p) return await send(conn,m,panel(p,who,prefix),[who])
        if (mem.games.size>=CFG.maxSessions) return await send(conn,m,'⏳ El juego está ocupado. Probá en un momento.')
        const session={chat:m.chat,id,numero:roll(),racha:0,puntos:0,empates:0,end:Date.now()+CFG.inactivity,timer:null}
        const u=user(g,id)
        // Registrar la partida solamente si se envió su panel inicial.
        await send(conn,m,panel(session,who,prefix),[who])
        if (!flags(m.chat)) return
        g.partidas=add(g.partidas,1)
        u.partidas=add(u.partidas,1)
        mem.last.delete(k)
        mem.games.set(k,session)
        arm(k,session)
    } catch (e) {
        console.error('[MAYORMENOR V4]',e?.message||e)
        // No repetir automáticamente; la predicción puede haber sido contabilizada.
    } finally {
        if (locked) mem.busy.delete(k)
    }
}

handler.help=['mayormenor','mayor','menor','mayormenor menu','mayormenor reglas','mayormenor ranking','mayormenor perfil','mayormenor estado','mayormenor cancelar']
handler.tags=['juegos']
handler.command=/^(mayormenor|mayor|menor|mm|higher|lower|higherlower|menumayormenor)$/i
handler.group=true
export default handler
