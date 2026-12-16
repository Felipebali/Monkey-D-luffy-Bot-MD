// WORK ULTRA V2.2 PREMIUM BANKING · UYU virtual · Node 24 ESM
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
const FILE=path.resolve('database/work-ultra.json'), DAY=86400000
const KEY=Symbol.for('whatsapp-bot.work-ultra.v1')
if(!globalThis[KEY]) globalThis[KEY]={busy:false,avisos:new Map()}
const mem=globalThis[KEY]
const money=n=>'$ '+n.toLocaleString('es-UY')+' UYU'
const norm=v=>{let s=String(v||'').trim().toLowerCase().replace(/:\d+@/,'@').replace(/@c\.us$/,'@s.whatsapp.net');if(/^\+?\d+$/.test(s))s=s.replace('+','')+'@s.whatsapp.net';return /^\d+@(lid|s\.whatsapp\.net)$/.test(s)?s:''}
async function ids(conn,...vs){const a=[...new Set(vs.map(norm).filter(Boolean))];if(!a.length)throw Error('No pude identificar al usuario.');if(a.length===1){const j=a[0], map=conn.signalRepository?.lidMapping;let t;try{const x=await Promise.race([Promise.resolve(j.endsWith('@lid')?map?.getPNForLID?.(j):map?.getLIDForPN?.(j)),new Promise(r=>{t=setTimeout(()=>r(null),1500)})]);if(norm(x))a.push(norm(x))}finally{clearTimeout(t)}}const b=[...new Set(a)];if(b.filter(x=>x.endsWith('@lid')).length>1||b.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.');return b}
// Las etiquetas internas se resuelven únicamente al enviar el mensaje.
const tag=k=>`\uE000${k}\uE001`
async function enviarMenciones(conn,m,d,reply){
 const keys=[...new Set([...reply.matchAll(/\uE000([^\uE001]+)\uE001/g)].map(x=>x[1]))];
 if(!keys.length)return m.reply(reply);
 let participants=[];let timer;
 try{const meta=await Promise.race([conn.groupMetadata(m.chat),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('metadata timeout')),5000)})]);participants=meta?.participants||[]}catch{}finally{clearTimeout(timer)}
 const labels=new Map(),mentions=new Set();
 for(const k of keys){
  const aliases=new Set([k,...(d.users[k]?.ids||[])].map(norm).filter(Boolean));
  const matches=participants.filter(p=>[p.id,p.jid,p.lid,p.phoneNumber,p.pn].map(norm).some(j=>aliases.has(j)));
  let jid=matches.length===1?norm(matches[0].id||matches[0].jid):'';
  if(!jid&&[m.sender,m.key?.participant,m.key?.participantAlt].map(norm).some(j=>aliases.has(j)))jid=norm(m.key?.participant||m.sender);
  if(jid){mentions.add(jid);labels.set(k,'@'+jid.split('@')[0])}else labels.set(k,'Usuario (sin mención disponible)');
 }
 const text=reply.replace(/\uE000([^\uE001]+)\uE001/g,(_,k)=>labels.get(k)||'Usuario');
 return conn.sendMessage(m.chat,{text,mentions:[...mentions]},{quoted:m});
}
function load(){if(!fs.existsSync(FILE))return {version:1,users:{},contracts:[],offers:{},expenses:0};const d=JSON.parse(fs.readFileSync(FILE,'utf8'));if(d.version!==1||!d.users||!Array.isArray(d.contracts)||!d.offers)throw Error('Base de datos inválida.');return d}
function save(d){fs.mkdirSync(path.dirname(FILE),{recursive:true});fs.writeFileSync(FILE+'.tmp',JSON.stringify(d,null,2),{mode:0o600});fs.renameSync(FILE+'.tmp',FILE)}
function account(d,a){const matches=Object.entries(d.users).filter(([k,u])=>u.ids.some(x=>a.includes(x)));if(matches.length>1)throw Error('Identidades duplicadas: requiere revisión.');if(matches.length){const [k,u]=matches[0];const all=[...new Set([...u.ids,...a])];if(all.filter(x=>x.endsWith('@lid')).length>1||all.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.');u.ids=all;return k}const k=a.find(x=>x.endsWith('@s.whatsapp.net'))||a[0];d.users[k]={ids:a,balance:0,earned:0};return k}
const integer=(v,max=100000000)=>{if(!/^\d+$/.test(String(v))||!Number.isSafeInteger(Number(v))||Number(v)<1||Number(v)>max)throw Error('Ingresá un número entero válido entre 1 y '+max+'.');return Number(v)}
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)throw Error('Límite de saldo alcanzado.');return n}
const clean=v=>String(v||'').replace(/[\r\n\x00-\x1f\uE000\uE001]/g,' ').trim().slice(0,80)
const active=(d,k)=>d.contracts.find(c=>c.worker===k&&!c.closed&&Date.now()<c.end)
const days=c=>Math.max(0,Math.min(c.days,Math.floor((Math.min(Date.now(),c.closed||c.end,c.end)-c.start)/DAY)))
const due=c=>Math.max(0,days(c)-c.paid)*c.salary
const ownerCmd=new Set('ofrecercontrato aceptarnegociacion rechazarnegociacion aumento ascender despedir renovarcontrato bono emitirdinero empleados contratos nomina'.split(' '))
const panel=(icon,title,body,footer='🇺🇾 UYU virtual · WHATSAPP-BOT')=>`╭━━━〔 ${icon} 〕━━━╮\n   *${title}*\n╰━━━━━━━━━━━━━━╯\n\n${body}\n\n━━━━━━━━━━━━━━━━\n${footer}`
const MENU=`╭━━━〔 🇺🇾 〕━━━╮
     *𝑾𝑶𝑹𝑲 𝑼𝑳𝑻𝑹𝑨*
   𝑷𝒓𝒆𝒎𝒊𝒖𝒎 𝑩𝒂𝒏𝒌𝒊𝒏𝒈
╰━━━━━━━━━━━━━━╯

🏦 *SISTEMA ECONÓMICO*
│ Moneda: UYU virtual
│ Mercado: Global
│ Estado: 🟢 Operativo
╰───────────────

╭─〔 📑 *CONTRATOS* 〕
│ .contrato — Condiciones
│ .aceptarcontrato — Firmar
│ .rechazarcontrato — Rechazar
│ .negociarcontrato <sueldo>
│ .renunciar — Finalizar empleo
╰───────────────

╭─〔 💳 *BANCA PERSONAL* 〕
│ .saldo — Patrimonio
│ .cobrar — Retirar salarios
│ .sueldo — Ingresos
│ .transferir @usuario <monto>
│ .topricos — Ranking
╰───────────────

╭─〔 💼 *CARRERA LABORAL* 〕
│ .trabajos — Profesiones
│ .historiallaboral — Trayectoria
╰───────────────

╭─〔 👑 *PODER EMPRESARIAL* 〕
│ .ofrecercontrato @usuario Cargo | sueldo | días
│ .aceptarnegociacion @usuario
│ .rechazarnegociacion @usuario
│ .renovarcontrato @usuario días
│ .ascender @usuario Cargo
│ .aumento @usuario sueldo
│ .despedir @usuario
│ .empleados
│ .contratos
│ 🔐 Solo owners
╰───────────────

╭─〔 🏛️ *BANCO CENTRAL* 〕
│ .emitirdinero @usuario monto
│ .bono @usuario monto
│ .nomina
│ ♾️ Capital ilimitado · Owners
╰───────────────

━━━━━━━━━━━━━━━━
*WHATSAPP-BOT · V2.2*
🇺🇾 Dinero virtual sin valor real`
const handler=async(m,{conn,command,text='',args=[],isOwner,isROwner})=>{if(!m.isGroup||!m.chat?.endsWith('@g.us'))return;const cmd=String(command).toLowerCase(),owner=isOwner===true||isROwner===true;if(ownerCmd.has(cmd)&&!owner)return;const chat=global.db?.data?.chats?.[m.chat];if(!chat?.games||chat.juegos===false){const now=Date.now();if(now-(mem.avisos.get(m.chat)||0)>=15000){mem.avisos.set(m.chat,now);if(mem.avisos.size>1000)mem.avisos.delete(mem.avisos.keys().next().value);await m.reply('🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.')}return}if(cmd==='menutrabajo')return m.reply(MENU);if(cmd==='trabajos')return m.reply(panel('👷','CATÁLOGO LABORAL','🚕 Taxista\n🚛 Camionero\n🧱 Albañil\n🏭 Operario\n💻 Programador\n🍔 Cocinero\n🔧 Mecánico\n👔 Gerente\n\nEl owner puede crear cualquier cargo.'));if(mem.busy)return m.reply('⏳ Hay una operación en curso. Probá nuevamente.');mem.busy=true;let reply,d;try{d=load();const a=await ids(conn,m.sender,m.key?.participant,m.key?.participantAlt),me=account(d,a);let target,rest=String(text||args.join(' ')).trim();const targets=['ofrecercontrato','aceptarnegociacion','rechazarnegociacion','aumento','ascender','despedir','renovarcontrato','bono','transferir','emitirdinero'];if(targets.includes(cmd)){const mention=m.mentionedJid||[];if(mention.length>1)throw Error('Elegí un solo usuario.');const j=mention[0]||m.quoted?.sender;if(!j)throw Error('Mencioná al usuario o citá su mensaje.');target=account(d,await ids(conn,j,mention.length?null:m.quoted?.key?.participantAlt));if(target===me)throw Error('No podés operar contigo mismo.');rest=rest.replace(/^@\d+\s*/,'').trim()}
if(owner)d.users[me].owner=true;const u=d.users[me], c=active(d,me),o=d.offers[me],tc=target&&active(d,target);const offer=(job,salary,n,kind='nuevo',base=null)=>{if(d.offers[target])throw Error('Ya existe una propuesta pendiente.');d.offers[target]={id:randomUUID(),boss:me,job,salary,days:n,kind,base,created:Date.now(),counter:null};reply=panel('📜','OFERTA LABORAL',`📋 Contrato: ${d.offers[target].id.slice(0,8)}\n👑 Empleador: ${tag(me)}\n👤 Trabajador: ${tag(target)}\n💼 Cargo: ${job}\n📌 Pendiente de firma\n\n╭─〔 💵 REMUNERACIÓN 〕\n│ Diario: ${money(salary)}\n│ Semanal: ${money(salary*7)}\n│ Duración: ${n} días\n│ Total: *${money(salary*n)}*\n╰───────────────\n\n✍️ .aceptarcontrato\n❌ .rechazarcontrato\n🤝 .negociarcontrato <sueldo>`)};
switch(cmd){case 'ofrecercontrato':{if(tc)throw Error('El usuario ya tiene contrato activo.');const [job,s,n,...extra]=rest.split('|').map(x=>x.trim());if(!clean(job)||extra.length)throw Error('Uso: .ofrecercontrato @usuario Taxista | 1500 | 30');offer(clean(job),integer(s),integer(n,365));break}
case 'negociarcontrato':if(!o)throw Error('No tenés oferta pendiente.');o.counter=integer(rest);reply='🤝 Contrapropuesta: '+money(o.counter)+' diarios. Esperando al empleador.';break;
case 'aceptarnegociacion':case 'rechazarnegociacion':{const p=d.offers[target];if(!p||p.boss!==me||!p.counter)throw Error('No hay negociación tuya pendiente.');if(cmd==='aceptarnegociacion')p.salary=p.counter;p.counter=null;reply='🤝 '+(cmd==='aceptarnegociacion'?'Negociación aceptada.':'Contrapropuesta rechazada; se mantiene la oferta original.')+' El trabajador puede aceptar o rechazar.';break}
case 'aceptarcontrato':{if(!o||o.counter)throw Error('No hay oferta lista para firmar.');if(o.kind==='nuevo'&&c)throw Error('Ya tenés empleo.');if(o.kind!=='nuevo'&&(!c||c.id!==o.base))throw Error('La propuesta ya no corresponde al contrato vigente.');const now=Date.now();if(c)c.closed=now;d.contracts.push({id:o.id,worker:me,boss:o.boss,job:o.job,salary:o.salary,days:o.days,start:now,end:now+o.days*DAY,paid:0,closed:null});delete d.offers[me];reply=`🎉 *CONTRATO FIRMADO*\n${o.job}\n${money(o.salary)} diarios\n${o.days} días`;break}
case 'rechazarcontrato':if(!o)throw Error('No tenés oferta.');delete d.offers[me];reply='❌ Oferta rechazada.';break;
case 'aumento':case 'ascender':case 'renovarcontrato':if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.');offer(cmd==='ascender'?clean(rest)||tc.job:tc.job,cmd==='aumento'?integer(rest):tc.salary,cmd==='renovarcontrato'?integer(rest,365):Math.max(1,Math.ceil((tc.end-Date.now())/DAY)),cmd,tc.id);break;
case 'despedir':case 'renunciar':{const x=cmd==='despedir'?tc:c;if(!x||(cmd==='despedir'&&x.boss!==me))throw Error('No hay contrato válido.');x.closed=Date.now();delete d.offers[x.worker];reply='📋 Contrato finalizado. Los salarios devengados siguen disponibles con .cobrar.';break}
case 'cobrar':{let n=0;for(const x of d.contracts.filter(x=>x.worker===me)){n=add(n,due(x));x.paid=days(x)}u.balance=add(u.balance,n);u.earned=add(u.earned,n);d.expenses=add(d.expenses,n);reply=n?panel('💸','RECIBO DE SALARIO',`🟢 *PAGO EXITOSO*\n\n💵 Total cobrado: *${money(n)}*\n🏦 Saldo anterior: ${money(u.balance-n)}\n💳 Saldo actual: *${money(u.balance)}*\n\n🔒 Operación registrada.`):panel('⏳','NÓMINA', 'No tenés salarios pendientes. Cada jornada equivale a 24 horas completas.');break}
case 'saldo':reply=owner?panel('🏛️','BANCO CENTRAL','👑 *CUENTA SOBERANA*\n💳 Categoría: OWNER\n\n━━━━━━━━━━━━━━━━\n      *♾️ ILIMITADO*\n━━━━━━━━━━━━━━━━\n\n🟢 Fondos permanentes\n🟢 Emisión monetaria autorizada'):panel('💳','BANCA PERSONAL',`👤 Titular: ${tag(me)}\n\n💰 *SALDO DISPONIBLE*\n${money(u.balance)}\n\n📈 Salarios cobrados: ${money(u.earned)}`);break;
case 'sueldo':case 'contrato':reply=(c?`💼 ${c.job}\nDiario: ${money(c.salary)}\nJornadas: ${days(c)}/${c.days}\nTotal contractual: ${money(c.salary*c.days)}`:'📋 Sin contrato activo.')+'\nPendiente de cobrar: '+money(d.contracts.filter(x=>x.worker===me).reduce((s,x)=>s+due(x),0))+(o?'\nOferta pendiente: '+o.job+' · '+money(o.salary):'');break;
case 'emitirdinero':case 'bono':case 'transferir':{const n=integer(rest);if(cmd==='transferir'){if(!owner){if(u.balance<n)throw Error('Saldo insuficiente.');u.balance-=n}}else if(cmd==='bono'){if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.');d.expenses=add(d.expenses,n)}d.users[target].balance=add(d.users[target].balance,n);reply=panel('💸','TRANSFERENCIA EXITOSA',`🟢 Operación registrada\n👤 Destino: ${tag(target)}\n💵 Importe: *${money(n)}*`+(owner?'\n♾️ Fondos ilimitados':''));break}
case 'historiallaboral':reply='📚 *HISTORIAL*\n'+(d.contracts.filter(x=>x.worker===me).slice(-15).map(x=>`${x.job} · ${money(x.salary)}/día · ${days(x)} jornadas`).join('\n')||'Sin historial.');break;
case 'topricos':{const protectedIds=new Set();for(const entry of (Array.isArray(global.owner)?global.owner:[])){const v=Array.isArray(entry)?entry[0]:entry;for(const id of await ids(conn,v))protectedIds.add(id)}reply='🏆 *TOP RIQUEZA*\n'+Object.entries(d.users).filter(([k,x])=>x.balance>0&&!x.owner&&!x.ids.some(id=>protectedIds.has(id))).sort((a,b)=>b[1].balance-a[1].balance).slice(0,10).map(([k,x],i)=>`${i+1}. ${tag(k)} · ${money(x.balance)}`).join('\n');break;}
case 'empleados':case 'contratos':reply='💼 *GESTIÓN EMPRESARIAL*\n'+(d.contracts.filter(x=>x.boss===me&&(cmd==='contratos'||active(d,x.worker)?.id===x.id)).slice(-20).map(x=>`${x.job} · ${tag(x.worker)} · ${money(x.salary)}/día · ${active(d,x.worker)?.id===x.id?'Activo':'Finalizado'}`).join('\n')||'Sin contratos.')+'\nOfertas pendientes: '+Object.values(d.offers).filter(x=>x.boss===me).length;break;
case 'nomina':reply='📊 Nómina pendiente propia: '+money(d.contracts.filter(x=>x.boss===me).reduce((s,x)=>s+due(x),0))+'\nPagos globales: '+money(d.expenses);break;
default:return}save(d)}catch(e){reply='⚠️ '+(e.message||'Operación fallida.')}finally{mem.busy=false}if(reply){if(!reply.startsWith('╭')){const titles={negociarcontrato:'CONTRAPROPUESTA',aceptarnegociacion:'NEGOCIACIÓN',rechazarnegociacion:'NEGOCIACIÓN',aceptarcontrato:'CONTRATO FIRMADO',rechazarcontrato:'OFERTA RECHAZADA',despedir:'FIN DE CONTRATO',renunciar:'FIN DE CONTRATO',contrato:'CONTRATO LABORAL',sueldo:'INGRESOS',historiallaboral:'TRAYECTORIA LABORAL',topricos:'RANKING DE FORTUNAS',empleados:'PLANTILLA EMPRESARIAL',contratos:'GESTIÓN DE CONTRATOS',nomina:'NÓMINA EMPRESARIAL'};reply=panel('💼',reply.startsWith('⚠️')?'AVISO':titles[cmd]||'WORK ULTRA',reply)}await enviarMenciones(conn,m,d,reply)}}
handler.help=['menutrabajo','ofrecercontrato','aceptarcontrato','rechazarcontrato','negociarcontrato','contrato','cobrar','sueldo','saldo','renunciar','historiallaboral','topricos','transferir','trabajos','aceptarnegociacion','rechazarnegociacion','aumento','ascender','despedir','renovarcontrato','bono','emitirdinero','empleados','contratos','nomina']
handler.tags=['juego'];handler.command=new RegExp('^('+handler.help.join('|')+')$','i');handler.group=true
export default handler
