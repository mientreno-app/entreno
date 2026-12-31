import {parseShortcut} from './import-shortcut.js'
import {parseHevy} from './import-hevy.js'
import {merge} from './store.js'

const server='https://mcp.athletedata.health/mcp'
const issuer='https://www.athletedata.health'
const scope='mcp:read'
const redirect=()=>location.origin+location.pathname
const read=()=>JSON.parse(localStorage.getItem('athlete')||'{}')
export const connected=()=>Boolean(read().access_token)
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)))
async function request(url,options={}){
  if(![issuer,new URL(server).origin].includes(new URL(url).origin)) throw Error('Servidor de autorización desconocido.')
  const response=await fetch(url,{...options,redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000)})
  if(!response.ok) throw Error('AthleteData ha respondido con el código '+response.status+'.')
  return response
}
const metadata=async()=> (await request(issuer+'/.well-known/oauth-authorization-server')).json()
const post=(url,params)=>request(url,{method:'POST',body:new URLSearchParams(params)})
export async function connect(){
  const meta=await metadata()
  const {client_id}=await (await request(meta.registration_endpoint,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({client_name:'Entreno',
      redirect_uris:[redirect()],token_endpoint_auth_method:'none',grant_types:['authorization_code','refresh_token'],
      response_types:['code'],scope})})).json()
  if(!client_id) throw Error('No se pudo registrar la aplicación.')
  const verifier=random(),state=random()
  const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))))
  sessionStorage.setItem('pending',JSON.stringify({client_id,verifier,state,time:Date.now()}))
  const url=new URL(meta.authorization_endpoint)
  if(url.origin!==issuer) throw Error('Dirección de autorización inesperada.')
  url.search=new URLSearchParams({client_id,redirect_uri:redirect(),response_type:'code',scope,state,
    code_challenge_method:'S256',code_challenge:challenge,resource:server})
  location.assign(url)
}
async function exchange(client_id,params,previous){
  const meta=await metadata()
  const result=await (await post(meta.token_endpoint,{client_id,...params,resource:server})).json()
  if(!result.access_token || result.scope && result.scope!==scope) throw Error('Permisos de AthleteData incorrectos.')
  const auth={client_id,access_token:result.access_token,refresh_token:result.refresh_token||previous,
    expires:Date.now()+1000*(result.expires_in??3600)}
  localStorage.setItem('athlete',JSON.stringify(auth))
  return auth
}
export async function callback(){
  const q=new URLSearchParams(location.search)
  if(!q.has('code')&&!q.has('error')) return
  history.replaceState(null,'',redirect())
  const pending=JSON.parse(sessionStorage.getItem('pending')||'null')
  sessionStorage.removeItem('pending')
  if(!pending||pending.state!==q.get('state')||Date.now()-pending.time>900000)
    throw Error('No se pudo verificar la conexión. Vuelve a iniciarla.')
  if(q.has('error')||!q.get('code')) throw Error('No se ha autorizado la conexión.')
  await exchange(pending.client_id,{grant_type:'authorization_code',code:q.get('code'),
    redirect_uri:redirect(),code_verifier:pending.verifier})
}
async function access(force=false){
  const auth=read()
  if(!force&&auth.expires>Date.now()+60000) return auth.access_token
  if(!auth.refresh_token) throw Error('Vuelve a conectar AthleteData.')
  return (await exchange(auth.client_id,{grant_type:'refresh_token',refresh_token:auth.refresh_token,scope},auth.refresh_token)).access_token
}
export async function disconnect(){
  const auth=read()
  localStorage.removeItem('athlete')
  sessionStorage.removeItem('pending')
  try{
    const meta=await metadata()
    const results=await Promise.allSettled(['refresh_token','access_token'].filter(k=>auth[k]).map(k=>
      post(meta.revocation_endpoint,{client_id:auth.client_id,token:auth[k],token_type_hint:k})))
    if(results.some(r=>r.status==='rejected')) throw Error()
  }catch{throw Error('Conexión borrada del dispositivo. No se pudo confirmar la revocación en AthleteData. Revísala en tu cuenta.')}
}
export async function rpcResponse(response,id){
  const match=value=>[value].flat().find(x=>x?.id===id)
  if(!response.headers.get('content-type')?.includes('text/event-stream')) return match(await response.json())
  const reader=response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer=''
  try{
    while(true){
      const {value,done}=await reader.read()
      buffer+=(value||'')+(done?'\n\n':'')
      const blocks=buffer.split(/\r?\n\r?\n/)
      buffer=blocks.pop()
      for(const block of blocks){
        const data=block.split(/\r?\n/).filter(s=>s.startsWith('data:')).map(s=>s.slice(5).trimStart()).join('\n')
        if(data){
          const message=match(JSON.parse(data))
          if(message) return message
        }
      }
      if(done) return
    }
  }finally{await reader.cancel()}
}
async function client(){
  let version='2025-06-18',session,sequence=0
  async function rpc(method,params={},notification=false){
    const id=notification?undefined:++sequence
    // El CORS de AthleteData no admite la cabecera MCP-Protocol-Version: enviarla bloquea la petición.
    const headers={'Content-Type':'application/json',Accept:'application/json, text/event-stream'}
    if(session) headers['Mcp-Session-Id']=session
    const send=async force=>{
      headers.Authorization='Bearer '+await access(force)
      return request(server,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id,method,params})})
    }
    const response=await send(false).catch(e=>{
      if(e.message.includes('401')) return send(true)
      throw e
    })
    session=response.headers.get('Mcp-Session-Id')||session
    if(notification) return
    const message=await rpcResponse(response,id)
    if(!message?.result || message.error) throw Error('Respuesta MCP inesperada en '+method+'.')
    return message.result
  }
  const init=await rpc('initialize',{protocolVersion:version,capabilities:{},clientInfo:{name:'Entreno',version:'1.0'}})
  version=init.protocolVersion||version
  await rpc('notifications/initialized',{},true)
  const tools=[],seen=new Set()
  let cursor
  do{
    const page=await rpc('tools/list',cursor?{cursor}:{})
    tools.push(...page.tools)
    cursor=page.nextCursor
    if(cursor&&seen.has(cursor)) throw Error('Paginación MCP repetida.')
    seen.add(cursor)
  }while(cursor)
  return {tools,call:tool=>{
    if(!tools.includes(tool)||!eligible(tool)) throw Error('Herramienta no permitida.')
    return rpc('tools/call',{name:tool.name,arguments:{}})
  }}
}
// La app solo pide lo que usa: entrenos de Hevy y carreras y sueño de Salud.
const wanted=['hevy_get_workouts','apple_health_get_workouts','apple_health_get_sleep']
const noPlan=response=>response.content?.some(c=>/needs an active athletedata plan/i.test(c.text||''))
export function eligible(t){
  const schema=t.inputSchema
  return t.annotations?.readOnlyHint===true && t.annotations?.destructiveHint!==true &&
    !/create|update|delete|write|remove|insert|upload|modify|mutate/i.test(t.name) &&
    /workout|activit|sleep|running|exercise|training|entreno|sueño|carrera/i.test(t.name+' '+(t.description||'')) &&
    schema?.type==='object' && !schema.required?.length &&
    !['oneOf','anyOf','allOf','$ref','if','dependentRequired','minProperties'].some(k=>schema[k])
}
// Solo contratos locales completos o CSV identificable. Ampliar tras revisar esquemas reales.
export function adapt(result){
  if(result.isError) return
  const candidates=[result.structuredContent,...(result.content||[]).filter(c=>c.type==='text').map(c=>c.text)]
  for(let value of candidates){
    try{
      if(typeof value==='string'){
        if(value.startsWith('title,start_time,')) return parseHevy(value)
        value=JSON.parse(value)
      }
      const part={}
      if(Array.isArray(value?.sleep)||Array.isArray(value?.runs))
        Object.assign(part,parseShortcut({sleep:value.sleep??[],runs:value.runs??[]}))
      if(Array.isArray(value?.workouts)) part.workouts=value.workouts
      if(Object.keys(part).length) return part
    }catch{ /* Probar el siguiente bloque de contenido. */ }
  }
}
function redact(value){
  const auth=read()
  return JSON.parse(JSON.stringify(value,(key,v)=>{
    if(/token|authorization|cookie|secret|password|verifier/i.test(key)) return '[oculto]'
    if(typeof v!=='string') return v
    for(const secret of [auth.access_token,auth.refresh_token]) if(secret) v=v.replaceAll(secret,'[oculto]')
    return v.replace(/Bearer\s+[^\s",]+/gi,'[oculto]').replace(/("(?:[^"]*token|authorization|secret)"\s*:\s*")[^"]*/gi,'$1[oculto]')
  }))
}
export async function download(diagnostic=false){
  const {tools,call}=await client()
  const samples=[],unknown=[],patch={runs:[],nights:[],workouts:[]}
  let inactive=false
  const usable=tools.filter(t=>eligible(t)&&(wanted.includes(t.name)||!tools.some(x=>wanted.includes(x.name))))
  for(const tool of usable){
    try{
      const response=await call(tool)
      if(noPlan(response)) inactive=true
      if(diagnostic){
        samples.push({name:tool.name,sample:JSON.stringify(redact(response)).slice(0,3500)})
        continue
      }
      const part=adapt(response)
      if(!part) throw Error()
      const checked=merge({version:1,runs:[],nights:[],workouts:[],tests:{},profile:{},settings:{weeks:5}},part)
      for(const k of Object.keys(patch)) patch[k].push(...checked[k])
    }catch{unknown.push(tool.name)}
  }
  if(diagnostic) return redact({tools,samples,unknown})
  const warning=inactive?'Tu cuenta de AthleteData no tiene ningún plan activo. Activa la prueba de 7 días en athletedata.health, en Billing, y vuelve a sincronizar.':unknown.length?'No se pudo leer o reconocer la respuesta de '+unknown.join(', ')+'. Descarga el diagnóstico.':
    !tools.some(eligible)?'No hay herramientas de lectura compatibles sin parámetros. Descarga el diagnóstico.':''
  return {patch,warning}
}
