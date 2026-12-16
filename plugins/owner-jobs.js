// WORK ULTRA V4.0 REAL LIFE EDITION · UYU virtual · Node 24 ESM
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
const FILE=path.resolve('database/work-ultra.json'), SHIFT=28800000, LEGACY=86400000
const KEY=Symbol.for('whatsapp-bot.work-ultra.v1')
if(!globalThis[KEY]) globalThis[KEY]={busy:false,avisos:new Map()}
const mem=globalThis[KEY]
const money=n=>'$ '+n.toLocaleString('es-UY')+' UYU'
const norm=v=>{let s=String(v||'').trim().toLowerCase().replace(/:\d+@/,'@').replace(/@c\.us$/,'@s.whatsapp.net');if(/^\+?\d+$/.test(s))s=s.replace('+','')+'@s.whatsapp.net';return /^\d+@(lid|s\.whatsapp\.net)$/.test(s)?s:''}
async function ids(conn,...vs){const a=[...new Set(vs.map(norm).filter(Boolean))];if(!a.length)throw Error('No pude identificar al usuario.');if(a.length===1){const j=a[0], map=conn.signalRepository?.lidMapping;let t;try{const x=await Promise.race([Promise.resolve(j.endsWith('@lid')?map?.getPNForLID?.(j):map?.getLIDForPN?.(j)),new Promise(r=>{t=setTimeout(()=>r(null),1500)})]);if(norm(x))a.push(norm(x))}finally{clearTimeout(t)}}const b=[...new Set(a)];if(b.filter(x=>x.endsWith('@lid')).length>1||b.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.');return b}
// Resolver PN/LID con los datos del participante antes de consultar la cuenta.
async function participantes(conn,m){
 let t;try{const meta=await Promise.race([conn.groupMetadata(m.chat),new Promise(r=>{t=setTimeout(()=>r(null),5000)})]);return meta?.participants||[]}catch{return []}finally{clearTimeout(t)}
}
async function identidadGrupo(conn,ps,...values){
 const initial=[...new Set(values.map(norm).filter(Boolean))];
 const matches=ps.map(p=>[p.id,p.jid,p.lid,p.phoneNumber,p.pn].map(norm).filter(Boolean)).filter(a=>a.some(x=>initial.includes(x)));
 if(matches.length>1)throw Error('Identidad ambigua en el grupo.');
 return ids(conn,...initial,...(matches[0]||[]));
}
// Unificar únicamente cuentas cuya equivalencia PN/LID está comprobada.
function reconciliar(d,a){
 const keys=Object.keys(d.users).filter(k=>[k,...d.users[k].ids].some(x=>a.includes(x)));
 if(keys.length<2)return account(d,a);
 const aliases=[...new Set([...a,...keys.flatMap(k=>[k,...d.users[k].ids])])];
 if(aliases.filter(x=>x.endsWith('@lid')).length>1||aliases.filter(x=>x.endsWith('@s.whatsapp.net')).length>1)throw Error('Identidad contradictoria.');
 if(keys.filter(k=>d.offers[k]).length>1||d.contracts.filter(c=>keys.includes(c.worker)&&!c.closed&&Date.now()<c.end).length>1)throw Error('Hay contratos u ofertas duplicados. Se requiere revisión del owner.');
 const k=keys.find(x=>d.offers[x])||keys[0];
 for(const old of keys){if(old===k)continue;const u=d.users[old],v=d.users[k];v.balance=add(v.balance,u.balance);v.earned=add(v.earned,u.earned);v.owner=Boolean(v.owner||u.owner);if(d.offers[old]){d.offers[k]=d.offers[old];delete d.offers[old]}for(const c of d.contracts){if(c.worker===old)c.worker=k;if(c.boss===old)c.boss=k}for(const o of Object.values(d.offers))if(o.boss===old)o.boss=k;for(const r of (d.movements||[])){if(r.actor===old)r.actor=k;if(r.target===old)r.target=k}delete d.users[old]}
 d.users[k].ids=aliases;return k;
}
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
const unit=c=>c.shiftMs===SHIFT?SHIFT:LEGACY
const days=c=>Math.max(0,Math.min(c.days,Math.floor((Math.min(Date.now(),c.closed||c.end,c.end)-c.start)/unit(c))))
const due=c=>Math.max(0,Math.max(0,days(c)-c.paid)*c.salary-(c.advance||0))
function record(d,type,actor,target,amount){if(!d.movements)d.movements=[];const r={id:randomUUID(),time:Date.now(),type,actor,target,amount};d.movements.push(r);return ref('OP',r.id)}
function settle(d,x,actor){const gross=Math.max(0,days(x)-x.paid)*x.salary;const offset=Math.min(gross,x.advance||0);const n=gross-offset;x.advance=(x.advance||0)-offset;x.paid=Math.max(x.paid,days(x));const u=d.users[x.worker];u.balance=add(u.balance,n);u.earned=add(u.earned,n);d.expenses=add(d.expenses,n);if(n)record(d,'Salario',actor,x.worker,n);return n}

const ownerCmd=new Set('ofrecercontrato aceptarnegociacion rechazarnegociacion aumento ascender despedir renovarcontrato bono emitirdinero empleados contratos nomina pagarnomina pagarsueldo adelanto retirardinero economia auditoria'.split(' '))
const fechaHora=t=>new Intl.DateTimeFormat('es-UY',{timeZone:'America/Montevideo',dateStyle:'short',timeStyle:'short'}).format(t)
const proxima=c=>{const ms=Math.max(0,c.start+(days(c)+1)*unit(c)-Date.now());const mins=Math.ceil(ms/60000);return `Próxima jornada: ${Math.floor(mins/60)} h ${mins%60} min\nPróximo haber: ${money(c.salary)}\nHorario: ${fechaHora(c.start+(days(c)+1)*unit(c))}`};
const fecha=t=>new Intl.DateTimeFormat('es-UY',{timeZone:'America/Montevideo',day:'2-digit',month:'2-digit',year:'numeric'}).format(t||Date.now())
const ref=(prefix,id=randomUUID())=>prefix+'-'+id.slice(0,8).toUpperCase()
const panel=(icon,title,body,footer='WORK ULTRA S.A. | Simulación virtual')=>`╭━━〔 ${icon} *WORK ULTRA* 〕━━╮\n*${title}*\n╰━━━━━━━━━━━━━━━━━━━━╯\nFecha: ${fecha()}\n\n${body}\n\n────────────────────\n${footer}`
const resumen=c=>`Documento: ${ref('CT',c.id)}\nEmpleador: ${tag(c.boss)}\nTrabajador: ${tag(c.worker)}\nCargo: ${c.job}\nIngreso: ${fechaHora(c.start)}\nVencimiento: ${fechaHora(c.end)}\nSalario por jornada: ${money(c.salary)}\nDuración: ${c.days} jornadas de ${unit(c)/3600000} horas\nHoras contratadas: ${c.days*unit(c)/3600000}\nValor por hora: ${money(c.salary/(unit(c)/3600000))}\nValor contractual: ${money(c.salary*c.days)}`
const MENU=`╭━━━〔 🇺🇾 〕━━━╮
     *𝑾𝑶𝑹𝑲 𝑼𝑳𝑻𝑹𝑨*
   𝑹𝒆𝒂𝒍 𝑾𝒐𝒓𝒌 𝑺𝒊𝒎𝒖𝒍𝒂𝒕𝒐𝒓
╰━━━━━━━━━━━━━━╯

🏦 *SISTEMA ECONÓMICO*
│ Moneda: UYU virtual
│ Jornada nueva: 8 horas reales\n│ Mercado: Global
│ Estado: 🟢 Operativo
╰───────────────

╭─〔 📑 *CONTRATOS* 〕
│ .contrato — Condiciones
│ .aceptarcontrato [@empleador]
│ .rechazarcontrato [@empleador]
│ .negociarcontrato [@empleador] <sueldo>
│ También podés citar al empleador.
│ .renunciar — Finalizar empleo
╰───────────────

╭─〔 💳 *BANCA PERSONAL* 〕
│ .movimientos — Historial bancario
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
│ .ofrecercontrato @usuario Cargo | sueldo | jornadas
│ .aceptarnegociacion @usuario
│ .rechazarnegociacion @usuario
│ .renovarcontrato @usuario jornadas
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
│ .nomina — Informe salarial
│ .pagarnomina — Pagar todos
│ .pagarsueldo @usuario
│ .adelanto @usuario monto
│ .retirardinero @usuario monto
│ .economia — Circulación
│ .auditoria — Operaciones
│ ♾️ Capital ilimitado · Owners
╰───────────────

━━━━━━━━━━━━━━━━
*WHATSAPP-BOT · V4.0*
🇺🇾 Dinero virtual sin valor real`
// Respuestas institucionales para autoridades monetarias.
const avisosOwner={
 cobrar:['TESORERÍA GENERAL','Su solicitud de cobro es innecesaria. Usted no percibe salarios: financia los salarios de los demás.','Usted no trabaja por dinero. El dinero trabaja para usted.'],
 sueldo:['DIRECCIÓN GENERAL','Salario por jornada: No aplicable\nPatrimonio: ♾️ Ilimitado\nSuperior jerárquico: Ninguno','¿Para qué cobrar un sueldo si puede emitir dinero?'],
 contrato:['REGISTRO DE AUTORIDADES','Cargo: Autoridad monetaria\nModalidad: Dirección soberana\nContrato laboral: No requerido','Usted firma contratos, no necesita uno.'],
 aceptarcontrato:['RECURSOS HUMANOS','No necesita aceptar una contratación. Su categoría es empresarial.','La dirección no necesita postularse.'],
 rechazarcontrato:['RECURSOS HUMANOS','Su cargo soberano no requiere ofertas laborales.','La autoridad está por encima de la nómina.'],
 negociarcontrato:['DIRECCIÓN GENERAL','No corresponde negociar su remuneración: dispone de fondos ilimitados.','No negocia su sueldo; establece el de sus empleados.'],
 renunciar:['DIRECCIÓN GENERAL','No corresponde presentar una renuncia laboral desde una cuenta soberana.','Su autoridad no depende de un contrato.'],
 historiallaboral:['REGISTRO INSTITUCIONAL','Categoría: OWNER\nTrayectoria: Dirección empresarial\nDependencia salarial: Ninguna','Su trayectoria se mide en decisiones, no en jornales.']
}
// Una oferta pertenece al trabajador; la referencia al empleador solo la valida.
async function validarRespuesta(conn,m,d,o,rest,cmd){
 if(!o)throw Error('No encontré una oferta vinculada a tu identidad. Pedile al empleador que revise .contratos o vuelva a ofrecerte el contrato citando un mensaje tuyo.');
 const menciones=[...new Set((m.mentionedJid||[]).map(norm).filter(Boolean))];
 if(menciones.length>1)throw Error('Mencioná únicamente al empleador.');
 const boss=new Set([o.boss,...(d.users[o.boss]?.ids||[])].map(norm).filter(Boolean));
 const q=m.quoted;
 const citado=norm(q?.sender||q?.key?.participant);
 const botIds=[conn.user?.id,conn.user?.lid,conn.user?.jid].map(norm).filter(Boolean);
 // Citar la oferta del bot también es válido: la oferta se busca por trabajador.
 const citaBot=q?.fromMe===true||q?.key?.fromMe===true||botIds.includes(citado);
 const j=menciones[0]||(!citaBot?citado:'');
 if(j){
  const a=await identidadGrupo(conn,await participantes(conn,m),j,menciones.length?null:q?.key?.participantAlt);
  if(!a.some(x=>boss.has(x))){
   let t;let ps=[];
   try{const meta=await Promise.race([conn.groupMetadata(m.chat),new Promise(r=>{t=setTimeout(()=>r(null),5000)})]);ps=meta?.participants||[]}catch{}finally{clearTimeout(t)}
   const matches=ps.map(p=>[p.id,p.jid,p.lid,p.phoneNumber,p.pn].map(norm).filter(Boolean)).filter(p=>p.some(x=>a.includes(x)));
   if(matches.length!==1||!matches[0].some(x=>boss.has(x)))throw Error('La persona indicada no es el empleador de tu oferta pendiente.');
  }
 }
 const tokens=rest.split(/\s+/).filter(Boolean);
 const etiquetas=tokens.filter(x=>/^@\d+$/.test(x));
 if(etiquetas.length){
  if(!menciones.length||etiquetas.length!==1||!etiquetas.every(x=>[...boss,...menciones].some(id=>id.split('@')[0]===x.slice(1))))throw Error('Usá una mención válida al empleador.');
 }
 const limpio=tokens.filter(x=>!/^@\d+$/.test(x)).join(' ');
 if(cmd!=='negociarcontrato'&&limpio)throw Error('Usá el comando solo, citando o mencionando al empleador.');
 return limpio;
}
const handler=async(m,{conn,command,text='',args=[],isOwner,isROwner})=>{if(!m.isGroup||!m.chat?.endsWith('@g.us'))return;const cmd=String(command).toLowerCase(),owner=isOwner===true||isROwner===true;if(ownerCmd.has(cmd)&&!owner)return;const chat=global.db?.data?.chats?.[m.chat];if(!chat?.games||chat.juegos===false){const now=Date.now();if(now-(mem.avisos.get(m.chat)||0)>=15000){mem.avisos.set(m.chat,now);if(mem.avisos.size>1000)mem.avisos.delete(mem.avisos.keys().next().value);await m.reply('🎮 *Los minijuegos están desactivados.*\n\n💡 Usá *.juegos* para activarlos.')}return}if(cmd==='menutrabajo')return m.reply(MENU);if(cmd==='trabajos')return m.reply(panel('👷','CATÁLOGO LABORAL','🚕 Taxista\n🚛 Camionero\n🧱 Albañil\n🏭 Operario\n💻 Programador\n🍔 Cocinero\n🔧 Mecánico\n👔 Gerente\n\nEl owner puede crear cualquier cargo.'));if(owner&&Object.hasOwn(avisosOwner,cmd)){const [titulo,cuerpo,frase]=avisosOwner[cmd];const jid=norm(m.key?.participant)||norm(m.sender);const mensaje=panel('🏛️',titulo,`Estimado/a ${jid?tag(jid):'Owner'}:\n\n${cuerpo}\n\n*ESTADO INSTITUCIONAL*\nCapital: ♾️ Ilimitado\nCategoría: Autoridad monetaria\n\n> ${frase}`,'WORK ULTRA | Dirección General · Juego virtual');return enviarMenciones(conn,m,{users:{}},mensaje)}if(mem.busy)return m.reply('⏳ Hay una operación en curso. Probá nuevamente.');mem.busy=true;let reply,d;try{d=load();const ps=await participantes(conn,m);const a=await identidadGrupo(conn,ps,m.sender,m.key?.participant,m.key?.participantAlt),me=reconciliar(d,a);let target,rest=String(text||args.join(' ')).trim();const targets=['ofrecercontrato','aceptarnegociacion','rechazarnegociacion','aumento','ascender','despedir','renovarcontrato','bono','transferir','emitirdinero','pagarsueldo','adelanto','retirardinero'];if(targets.includes(cmd)){const mention=m.mentionedJid||[];if(mention.length>1)throw Error('Elegí un solo usuario.');const j=mention[0]||m.quoted?.sender;if(!j)throw Error('Mencioná al usuario o citá su mensaje.');target=reconciliar(d,await identidadGrupo(conn,ps,j,mention.length?null:m.quoted?.key?.participantAlt));if(target===me)throw Error('No podés operar contigo mismo.');rest=rest.replace(/^@\d+\s*/,'').trim()}
if(owner)d.users[me].owner=true;const u=d.users[me], c=active(d,me),o=d.offers[me],tc=target&&active(d,target);const offer=(job,salary,n,kind='nuevo',base=null)=>{if(d.offers[target])throw Error('Ya existe una propuesta pendiente.');d.offers[target]={id:randomUUID(),boss:me,job,salary,days:n,shiftMs:SHIFT,kind,base,created:Date.now(),counter:null};reply=panel('📄','PROPUESTA DE CONTRATACIÓN',`Expediente: ${ref('RH',d.offers[target].id)}\n\nEstimado/a ${tag(target)}:\nLa dirección presenta la siguiente propuesta laboral.\n\n*CONDICIONES LABORALES*\nEmpleador: ${tag(me)}\nCargo: ${job}\nModalidad: Contrato a término\nDuración: ${n} jornadas de 8 horas\nRemuneración por jornada: ${money(salary)}\nHoras contratadas: ${n*8}\nValor por hora: ${money(salary/8)}\nValor contractual: ${money(salary*n)}\n\nEstado: Pendiente de consentimiento\n\n.aceptarcontrato\n.rechazarcontrato\n.negociarcontrato <sueldo>`, 'Departamento de Recursos Humanos | Juego virtual')};
if(['aceptarcontrato','rechazarcontrato','negociarcontrato'].includes(cmd))rest=await validarRespuesta(conn,m,d,o,rest,cmd);
switch(cmd){case 'ofrecercontrato':{if(tc)throw Error('El usuario ya tiene contrato activo.');const [job,s,n,...extra]=rest.split('|').map(x=>x.trim());if(!clean(job)||extra.length)throw Error('Uso: .ofrecercontrato @usuario Taxista | 1500 | 30');offer(clean(job),integer(s),integer(n,365));break}
case 'negociarcontrato':if(!o)throw Error('No tenés oferta pendiente.');o.counter=integer(rest);reply=panel('🤝','REVISIÓN SALARIAL',`Expediente: ${ref('RH',o.id)}\nEmpleador: ${tag(o.boss)}\nPostulante: ${tag(me)}\n\nOferta original: ${money(o.salary)}\nContrapropuesta: ${money(o.counter)}\nVariación: ${((o.counter/o.salary-1)*100).toFixed(2)}%\nJornada: ${o.shiftMs===SHIFT?8:24} horas\nNuevo valor contractual: ${money(o.counter*o.days)}\n\nPendiente de resolución empresarial.\n.aceptarnegociacion\n.rechazarnegociacion`);break;
case 'aceptarnegociacion':case 'rechazarnegociacion':{const p=d.offers[target];if(!p||p.boss!==me||!p.counter)throw Error('No hay negociación tuya pendiente.');if(cmd==='aceptarnegociacion')p.salary=p.counter;p.counter=null;reply='🤝 '+(cmd==='aceptarnegociacion'?'Negociación aceptada.':'Contrapropuesta rechazada; se mantiene la oferta original.')+`\nTrabajador: ${tag(target)}\nEmpleador: ${tag(me)}\nEl trabajador puede aceptar o rechazar.`;break}
case 'aceptarcontrato':{if(!o||o.counter)throw Error('No hay oferta lista para firmar.');if(o.kind==='nuevo'&&c)throw Error('Ya tenés empleo.');if(o.kind!=='nuevo'&&(!c||c.id!==o.base))throw Error('La propuesta ya no corresponde al contrato vigente.');const now=Date.now();if(c)c.closed=now;d.contracts.push({id:o.id,worker:me,boss:o.boss,job:o.job,salary:o.salary,days:o.days,start:now,shiftMs:o.shiftMs===SHIFT?SHIFT:LEGACY,end:now+o.days*(o.shiftMs===SHIFT?SHIFT:LEGACY),paid:0,closed:null});delete d.offers[me];reply=panel('📄','CONTRATO DE TRABAJO',resumen(d.contracts.at(-1))+`\n\nEstado: VIGENTE\n\n*CONDICIONES ACORDADAS*\nCada jornada corresponde a ${unit(d.contracts.at(-1))/3600000} horas completas. Los haberes se retiran mediante .cobrar. Las modificaciones requieren consentimiento.\n\nFirmas virtuales: empleador y trabajador conformes.`, 'Documento de juego sin validez jurídica');break}
case 'rechazarcontrato':if(!o)throw Error('No tenés oferta.');delete d.offers[me];reply=panel('📄','RESOLUCIÓN DE OFERTA',`Expediente: ${ref('RH',o.id)}\nPostulante: ${tag(me)}\nEmpleador: ${tag(o.boss)}\nEstado: RECHAZADA\nNo se formalizó la contratación.`);break;
case 'aumento':case 'ascender':case 'renovarcontrato':if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.');offer(cmd==='ascender'?clean(rest)||tc.job:tc.job,cmd==='aumento'?integer(rest):tc.salary,cmd==='renovarcontrato'?integer(rest,365):Math.max(1,tc.days-days(tc)),cmd,tc.id);break;
case 'despedir':case 'renunciar':{const x=cmd==='despedir'?tc:c;if(!x||(cmd==='despedir'&&x.boss!==me))throw Error('No hay contrato válido.');x.closed=Date.now();delete d.offers[x.worker];reply=panel('📩','COMUNICACIÓN DE CESE',resumen(x)+`\n\nFecha de egreso: ${fecha(x.closed)}\nMotivo: ${cmd==='despedir'?'Decisión empresarial':'Renuncia voluntaria'}\nJornadas cumplidas: ${days(x)}\nHaberes pendientes: ${money(due(x))}\n\nLos haberes siguen disponibles mediante .cobrar. Agradecemos los servicios prestados.`);break}
case 'cobrar':{let n=0,jornadas=0,horas=0,descuentos=0;const detalle=[];for(const x of d.contracts.filter(x=>x.worker===me)){const j=Math.max(0,days(x)-x.paid);if(j){jornadas+=j;horas+=j*unit(x)/3600000;descuentos+=Math.min(j*x.salary,x.advance||0);detalle.push(`${x.job}: ${j} jornadas × ${money(x.salary)} = ${money(j*x.salary)}`)}n=add(n,settle(d,x,me))}reply=jornadas?panel('💸','LIQUIDACIÓN DE HABERES',`Recibo: ${ref('RH')}\nTitular: ${tag(me)}\nEstado: ACREDITADO\n\nJornadas liquidadas: ${jornadas}\nHoras liquidadas: ${horas}\n${detalle.join('\n')}\nAdelantos descontados: ${money(descuentos)}\n\n💵 Total cobrado: *${money(n)}*\n🏦 Saldo anterior: ${money(u.balance-n)}\n💳 Saldo actual: *${money(u.balance)}*\n\n🔒 Operación registrada.`):panel('⏳','NÓMINA', c?'No tenés haberes disponibles.\n\n'+proxima(c):'No tenés haberes pendientes ni contrato vigente.');break}
case 'saldo':reply=owner?panel('🏛️','BANCO CENTRAL',`👑 *CUENTA SOBERANA*\nTitular: ${tag(me)}\n💳 Categoría: OWNER\n\n━━━━━━━━━━━━━━━━\n      *♾️ ILIMITADO*\n━━━━━━━━━━━━━━━━\n\n🟢 Fondos permanentes\n🟢 Emisión monetaria autorizada`):panel('💳','BANCA PERSONAL',`👤 Titular: ${tag(me)}\n\n💰 *SALDO DISPONIBLE*\n${money(u.balance)}\n\n📈 Salarios cobrados: ${money(u.earned)}`);break;
case 'sueldo':case 'contrato':{const pendientes=d.contracts.filter(x=>x.worker===me).reduce((s,x)=>s+due(x),0);reply=panel('📋','EXPEDIENTE LABORAL',`Titular: ${tag(me)}\n\n`+(c?resumen(c)+`\nEstado: VIGENTE\nJornadas cumplidas: ${days(c)}/${c.days}\nHoras liquidadas por tiempo: ${days(c)*unit(c)/3600000}\n${proxima(c)}\nHaberes generados: ${money(days(c)*c.salary)}\nHaberes abonados: ${money(c.paid*c.salary)}\nProgreso: ${'█'.repeat(Math.floor(days(c)/c.days*10))}${'░'.repeat(10-Math.floor(days(c)/c.days*10))} ${Math.floor(days(c)/c.days*100)}%`:'Sin contrato vigente.')+`\n\n*Pendiente de cobro: ${money(pendientes)}*`+(o?`\nOferta pendiente: ${o.job} · ${money(o.salary)} por jornada de ${o.shiftMs===SHIFT?8:24} h`:'')+'\n\nUtilice .cobrar para retirar sus haberes.');break}
case 'emitirdinero':case 'bono':case 'transferir':{const n=integer(rest);if(cmd==='transferir'){if(!owner){if(u.balance<n)throw Error('Saldo insuficiente.');u.balance-=n}}else if(cmd==='bono'){if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.');d.expenses=add(d.expenses,n)}d.users[target].balance=add(d.users[target].balance,n);const operation=record(d,cmd,me,target,n);reply=panel('💸','COMPROBANTE BANCARIO',`Operación: ${operation}\nEstado: PROCESADA\nOrdenante: ${tag(me)}\nBeneficiario: ${tag(target)}\nConcepto: ${cmd==='bono'?'Bonificación laboral':cmd==='emitirdinero'?'Emisión monetaria':'Transferencia de fondos'}\n\n*IMPORTE ACREDITADO*\n${money(n)}\nComisión: $0\n\nFondos acreditados en la cuenta del beneficiario.`+(owner?'\n♾️ Fondos ilimitados':''));break}
case 'historiallaboral':reply='📚 *HISTORIAL*\n'+(d.contracts.filter(x=>x.worker===me).slice(-15).map(x=>`${x.job} · ${money(x.salary)}/jornada · ${days(x)} jornadas`).join('\n')||'Sin historial.');break;
case 'topricos':{const protectedIds=new Set();for(const entry of (Array.isArray(global.owner)?global.owner:[])){const v=Array.isArray(entry)?entry[0]:entry;for(const id of await ids(conn,v))protectedIds.add(id)}reply='🏆 *TOP RIQUEZA*\n'+Object.entries(d.users).filter(([k,x])=>x.balance>0&&!x.owner&&!x.ids.some(id=>protectedIds.has(id))).sort((a,b)=>b[1].balance-a[1].balance).slice(0,10).map(([k,x],i)=>`${i+1}. ${tag(k)} · ${money(x.balance)}`).join('\n');break;}
case 'empleados':case 'contratos':reply='💼 *GESTIÓN EMPRESARIAL*\n'+(d.contracts.filter(x=>x.boss===me&&(cmd==='contratos'||active(d,x.worker)?.id===x.id)).slice(-20).map(x=>`${x.job} · ${tag(x.worker)} · ${money(x.salary)}/jornada · ${active(d,x.worker)?.id===x.id?'Activo':'Finalizado'}`).join('\n')||'Sin contratos.')+'\nOfertas pendientes: '+Object.values(d.offers).filter(x=>x.boss===me).length+'\n'+Object.entries(d.offers).filter(([k,x])=>x.boss===me).map(([k,x])=>`${tag(k)} · ${x.job} · ${money(x.salary)}/jornada · ${ref('RH',x.id)}`).join('\n');break;
case 'nomina':{const list=d.contracts.filter(x=>x.boss===me&&(due(x)>0||active(d,x.worker)?.id===x.id));reply=panel('📊','NÓMINA EMPRESARIAL',list.map(x=>`${tag(x.worker)} · ${x.job}\nJornadas: ${days(x)}/${x.days} (${unit(x)/3600000} h) · Pendiente: ${money(due(x))}`).join('\n\n')+'\n\nTotal pendiente: '+money(list.reduce((n,x)=>add(n,due(x)),0))+'\nPagos globales: '+money(d.expenses)+'\n.pagarnomina — Liquidar haberes');break}
case 'pagarnomina':case 'pagarsueldo':{const list=d.contracts.filter(x=>x.boss===me&&(cmd==='pagarnomina'||x.worker===target));let total=0;const lines=[];for(const x of list){const n=settle(d,x,me);total=add(total,n);if(n)lines.push(`${tag(x.worker)} · ${money(n)}`)}reply=panel('🧾','LIQUIDACIÓN EMPRESARIAL',total?lines.join('\n')+'\n\nTotal acreditado: '+money(total):'No hay haberes pendientes de pago.');break}
case 'adelanto':{if(!tc||tc.boss!==me)throw Error('No es un empleado tuyo activo.');const n=integer(rest);const max=(tc.days-tc.paid)*tc.salary-(tc.advance||0);if(n>max)throw Error('El adelanto supera los haberes restantes del contrato.');tc.advance=add(tc.advance||0,n);d.users[target].balance=add(d.users[target].balance,n);d.users[target].earned=add(d.users[target].earned,n);d.expenses=add(d.expenses,n);const id=record(d,'Adelanto',me,target,n);reply=panel('💵','ADELANTO SALARIAL',`Operación: ${id}\nBeneficiario: ${tag(target)}\nImporte: ${money(n)}\nSe descontará de futuras liquidaciones de este contrato.`);break}
case 'retirardinero':{const n=integer(rest);if(d.users[target].owner)throw Error('No corresponde retirar fondos de una cuenta soberana.');if(d.users[target].balance<n)throw Error('Saldo insuficiente.');d.users[target].balance-=n;const id=record(d,'Retiro monetario',me,target,n);reply=panel('🏛️','RETIRO DE CIRCULACIÓN',`Operación: ${id}\nCuenta: ${tag(target)}\nImporte retirado: ${money(n)}\nSaldo restante: ${money(d.users[target].balance)}`);break}
case 'economia':reply=panel('🏛️','INFORME MONETARIO','Saldos registrados: '+money(Object.values(d.users).reduce((n,x)=>add(n,x.balance),0))+'\nHaberes pendientes: '+money(d.contracts.reduce((n,x)=>add(n,due(x)),0))+'\nCapital soberano: ♾️ Ilimitado');break;
case 'movimientos':case 'auditoria':{const list=(d.movements||[]).filter(x=>cmd==='auditoria'||x.actor===me||x.target===me).slice(-15).reverse();reply=panel('📒',cmd==='auditoria'?'AUDITORÍA MONETARIA':'MOVIMIENTOS BANCARIOS',list.map(x=>`${ref('OP',x.id)} · ${fecha(x.time)}\n${x.type} · ${money(x.amount)}\nOrdenante: ${tag(x.actor)}\nDestino: ${tag(x.target)}`).join('\n\n')||'Sin movimientos registrados desde V4.0.');break}
default:return}save(d)}catch(e){reply='⚠️ '+(e.message||'Operación fallida.')}finally{mem.busy=false}if(reply){if(!reply.startsWith('╭')){const titles={negociarcontrato:'CONTRAPROPUESTA',aceptarnegociacion:'NEGOCIACIÓN',rechazarnegociacion:'NEGOCIACIÓN',aceptarcontrato:'CONTRATO FIRMADO',rechazarcontrato:'OFERTA RECHAZADA',despedir:'FIN DE CONTRATO',renunciar:'FIN DE CONTRATO',contrato:'CONTRATO LABORAL',sueldo:'INGRESOS',historiallaboral:'TRAYECTORIA LABORAL',topricos:'RANKING DE FORTUNAS',empleados:'PLANTILLA EMPRESARIAL',contratos:'GESTIÓN DE CONTRATOS',nomina:'NÓMINA EMPRESARIAL'};reply=panel('💼',reply.startsWith('⚠️')?'AVISO':titles[cmd]||'WORK ULTRA',reply)}await enviarMenciones(conn,m,d,reply)}}
handler.help=['menutrabajo','ofrecercontrato','aceptarcontrato','rechazarcontrato','negociarcontrato','contrato','cobrar','sueldo','saldo','renunciar','historiallaboral','topricos','transferir','trabajos','aceptarnegociacion','rechazarnegociacion','aumento','ascender','despedir','renovarcontrato','bono','emitirdinero','empleados','contratos','nomina','pagarnomina','pagarsueldo','adelanto','retirardinero','economia','movimientos','auditoria']
handler.tags=['juego'];handler.command=new RegExp('^('+handler.help.join('|')+')$','i');handler.group=true
export default handler
