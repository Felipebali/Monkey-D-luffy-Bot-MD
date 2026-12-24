// 📂 plugins/update.js
// WHATSAPP-BOT · UPDATE EXECA EDITION · Node 24 ESM
// Solo root owners. Nunca reset --hard ni actualización de dependencias automática.
import * as execaModule from 'execa'
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { Mutex } from 'async-mutex'
import writeFileAtomic from 'write-file-atomic'

const execa = execaModule.execa || execaModule.default
const REPO = 'https://github.com/Felipebali/Monkey-D-luffy-Bot-MD.git'
const SNAPSHOT = '.last_update_snapshot.json'
const KEY = Symbol.for('whatsapp-bot.update.execa.v1')
const mutex = globalThis[KEY] || (globalThis[KEY] = new Mutex())

// No aplicar automáticamente cambios remotos que afecten datos locales sensibles.
function protegido(file) {
  const f = String(file).replace(/\\/g,'/').toLowerCase()
  return /^(?:database|luffysessions|sessions?|auth(?:_info_baileys)?|baileys_auth_info|creds|cookies|tmp)(?:\/|$)/.test(f) ||
    /(?:^|\/)(?:\.env(?:\.[^/]+)?|config\.js|settings\.js|creds\.json|cookies\.txt|owner-ban\.js|grupo-warn\.js|\.last_update_snapshot\.json)$/.test(f)
}
function errorSeguro(err) {
  return String(err?.stderr || err?.shortMessage || err?.message || err || 'Error desconocido')
    .replace(/https?:\/\/[^\s]+/gi,'[URL]')
    .replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,300)
}
async function git(args, {timeout=30000, cwd=process.cwd(), ...options}={}) {
  if(typeof execa!=='function')throw new Error('Execa no disponible')
  return execa('git',args,{cwd,shell:false,stdin:'ignore',timeout,maxBuffer:8*1024*1024,
    killSignal:'SIGKILL',stripFinalNewline:false,env:{GIT_TERMINAL_PROMPT:'0',GIT_EDITOR:'true'},...options})
}
const value = r=>r.stdout.trim()
const clean = u=>String(u||'').trim().replace(/\/$/,'').replace(/\.git$/i,'')
async function scanPlugins(cwd) {
  const dir=path.join(cwd,'plugins')
  let entries
  try{entries=await fs.readdir(dir,{withFileTypes:true})}
  catch(err){if(err.code==='ENOENT')return new Map();throw err}
  const map=new Map()
  for(const entry of entries.filter(e=>e.isFile()&&e.name.endsWith('.js')).sort((a,b)=>a.name.localeCompare(b.name))){
    try {
      const content=await fs.readFile(path.join(dir,entry.name))
      map.set(entry.name,createHash('sha256').update(content).digest('hex'))
    }catch(err){if(err.code!=='ENOENT')throw err}
  }
  return map
}
function diffPlugins(before,after){
  return {
    added:[...after.keys()].filter(k=>!before.has(k)),
    removed:[...before.keys()].filter(k=>!after.has(k)),
    modified:[...after.keys()].filter(k=>before.has(k)&&before.get(k)!==after.get(k))
  }
}
async function runUpdate(cwd=process.cwd(),expectedRepo=REPO){
  const root=value(await git(['rev-parse','--show-toplevel'],{cwd}))
  if(await fs.realpath(root)!==await fs.realpath(cwd))throw new Error('El directorio del bot no es la raíz del repositorio.')
  const remote=await git(['remote','get-url','origin'],{cwd,reject:false})
  if(remote.exitCode!==0)throw new Error('Falta el remoto origin. Configuralo antes de usar .update.')
  if(clean(value(remote))!==clean(expectedRepo))throw new Error('El remoto origin no coincide con el repositorio configurado.')
  // Solo se consulta la rama main configurada. No crear un repo ni ejecutar hooks remotos.
  await git(['fetch','--no-tags','origin','refs/heads/main:refs/remotes/origin/main'],{cwd,timeout:120000})
  const old=value(await git(['rev-parse','HEAD'],{cwd}))
  const target=value(await git(['rev-parse','refs/remotes/origin/main'],{cwd}))
  const remoteCommit=value(await git(['log','-1','--format=%h - %s',target],{cwd}))
  const before=await scanPlugins(cwd)
  const empty={added:[],removed:[],modified:[]}
  if(old===target)return {status:'same',remoteCommit,changes:empty,count:before.size}
  const forward=await git(['merge-base','--is-ancestor',old,target],{cwd,reject:false})
  if(forward.exitCode===1){
    const ahead=await git(['merge-base','--is-ancestor',target,old],{cwd,reject:false})
    if(ahead.exitCode===0)return {status:'ahead',remoteCommit,changes:empty,count:before.size}
    throw new Error('El código local y el remoto tienen cambios divergentes. No se sobrescribió nada.')
  }
  if(forward.exitCode!==0)throw new Error('No se pudo verificar el historial del repositorio.')
  const changed=(await git(['diff','--name-only','--no-renames','-z',old,target],{cwd})).stdout.split('\0').filter(Boolean)
  if(changed.some(protegido))throw new Error('La actualización toca configuración, sesiones o datos protegidos. Revisala manualmente.')
  // Fast-forward conservador: Git rechaza archivos locales que se sobrescribirían.
  await git(['-c','core.hooksPath=/dev/null','merge','--ff-only','--no-overwrite-ignore','--no-edit',target],{cwd,timeout:90000})
  const current=value(await git(['rev-parse','HEAD'],{cwd}))
  if(current!==target)throw new Error('No pude verificar el commit aplicado.')
  const after=await scanPlugins(cwd)
  const changes=diffPlugins(before,after)
  let snapshotSaved=true
  try{
    await writeFileAtomic(path.join(cwd,SNAPSHOT),JSON.stringify([...after].map(([name,hash])=>({name,hash})),null,2))
  }catch{snapshotSaved=false}
  return {status:'updated',remoteCommit,changes,count:after.size,snapshotSaved}
}
const handler=async(m,{conn})=>{
  if(mutex.isLocked())return conn.reply(m.chat,'⏳ Ya hay una actualización en curso.',m)
  await mutex.runExclusive(async()=>{
    const inicio=Date.now()
    let message='🔄 *ACTUALIZADOR*\n━━━━━━━━━━━━━━━━━━'
    try{
      const result=await runUpdate()
      message+='\n📦 '+result.remoteCommit
      message+='\n\n'+({same:'✅ El bot ya está actualizado.',ahead:'ℹ️ El código local está por delante del remoto.',updated:'✅ Actualización aplicada.'})[result.status]
      const {added,removed,modified}=result.changes
      message+='\n\n🧩 *Cambios en plugins*\n➕ Añadidos: '+added.length+'\n✏️ Modificados: '+modified.length+'\n➖ Eliminados: '+removed.length
      for(const [title,items] of [['Añadidos',added],['Modificados',modified],['Eliminados',removed]]){
        if(items.length)message+='\n\n*'+title+'*\n'+items.slice(0,15).map(x=>'• '+x).join('\n')+(items.length>15?'\n… y '+(items.length-15)+' más':'')
      }
      message+='\n\n📁 Plugins actuales: '+result.count
      if(result.status==='updated')message+='\n🛡️ Sin cambios en las rutas protegidas.\n🔄 Reiniciá el bot si corresponde.'
      if(result.snapshotSaved===false)message+='\n⚠️ No se pudo guardar el registro de cambios.'
    }catch(err){
      const why=errorSeguro(err)
      console.warn('[UPDATE EXECA]',why)
      message+='\n\n⚠️ No se pudo completar la actualización.\n'+why+'\nNo se ejecutó un reset forzado.'
    }
    message+='\n\n⏱️ '+((Date.now()-inicio)/1000).toFixed(2)+' s'
    await conn.reply(m.chat,message,m)
  })
}

handler.command=['update','up']
handler.rowner=true
export default handler
