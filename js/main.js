import {day,classify,labels} from './sleep.js'
import {openStore,backup,restore} from './store.js'
import {parseHevy} from './import-hevy.js'
import {parseShortcut} from './import-shortcut.js'
import * as ad from './athletedata.js'
import {library,skills,week,trial} from './plan.js'
import {recommend,history,volume,longRun,summary,recovery} from './progression.js'

const $=id=>document.getElementById(id)
$('file-warning').remove()
const fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:2})
function add(parent,tag,text,cls){
  const node=document.createElement(tag)
  if(text!==undefined) node.textContent=text
  if(cls) node.className=cls
  parent.append(node)
  return node
}
function clear(id){
  const parent=$(id)
  parent.replaceChildren()
  return parent
}
function notice(text){
  $('notice').textContent=text
  $('notice').hidden=!text
}
const safe=fn=>async event=>{
  try{await fn(event)}
  catch(e){
    notice(e instanceof SyntaxError?'El archivo o la respuesta JSON no tiene un formato válido.':
      e instanceof TypeError?'No se pudo completar la operación. Revisa la conexión y el formato de los datos.':e.message)
    $('notice').scrollIntoView({block:'nearest'})
  }
}
function table(id,headers,rows){
  const root=clear(id)
  if(!rows.length) return add(root,'p','Aún no hay registros.','muted')
  const t=add(root,'table'),head=add(t,'tr')
  headers.forEach(h=>add(head,'th',h))
  for(const row of rows){
    const tr=add(t,'tr')
    row.forEach(v=>add(tr,'td',v))
  }
}
let store,data,busy=false
const tabs=[...document.querySelectorAll('[data-view]')]
for(const tab of tabs) tab.onclick=()=>{
  for(const item of tabs){
    $('view-'+item.dataset.view).hidden=item!==tab
    if(item===tab) item.setAttribute('aria-current','page')
    else item.removeAttribute('aria-current')
  }
  $('title').textContent=tab.textContent
  window.scrollTo(0,0)
}
async function save(patch,message='Guardado.'){
  data=await store.save(patch)
  render()
  notice(message)
}
const testForm=add($('test-banner'),'form')
add(testForm,'h2','Semana 1 · Prueba inicial')
add(testForm,'p','Calienta antes de cada prueba. Mide un máximo limpio por ejercicio, sin llegar a perder la técnica. Descansa 3 min entre intentos. Guarda cada día lo que hayas medido.')
trial.forEach((v,i)=>add(testForm,'p',['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'][i]+' · '+v,'muted'))
function field(key,title,options){
  const label=add(testForm,'label',title)
  const input=add(label,options?'select':'input')
  input.name=key
  if(options) options.forEach((v,i)=>add(input,'option',v).value=i)
  else{
    input.type='number'
    input.step=key==='km'?'0.01':'1'
    input.min=key==='km'?'0.01':'0'
    if(key==='km') input.max=30
  }
}
for(const [id,title] of Object.entries({push:'Flexiones',dip:'Fondos',pull:'Dominadas',leg:'Sentadillas a una pierna'}))
  field(id,title+' (repeticiones sin ayuda)')
for(const [id,s] of Object.entries(skills)){
  field(id+'Level',s.name+' · variante probada',s.steps)
  field(id,'Máximo limpio ('+s.unit+')')
}
field('km','Distancia en 30 min suaves (km)')
add(testForm,'button','Guardar resultados')
testForm.onsubmit=safe(async e=>{
  e.preventDefault()
  const values=Object.fromEntries(new FormData(testForm))
  const tests=Object.fromEntries(Object.entries(values).filter(([,v])=>v!=='').map(([k,v])=>[k,Number(v)]))
  if(Object.values(values).includes('')){
    return save({tests},'Prueba parcial guardada. Completa las demás marcas durante la semana.')
  }
  await save({tests:{...tests,date:day()}},'Prueba guardada. Ya tienes tus niveles iniciales.')
})
function today(now){
  const night=data.nights.find(n=>n.date===day(now)),quality=classify(night?.hours)
  const card=clear('sleep-card')
  card.dataset.quality=quality
  add(card,'span',labels[quality])
  add(card,'strong',night?fmt(night.hours)+' h':'—')
  const root=clear('today'), i=now.getDay()
  $('test-banner').hidden=Boolean(data.tests.date)
  if(!data.tests.date){
    const intro=add(root,'div',undefined,'card')
    add(intro,'h2','Prueba de hoy')
    add(intro,'p',trial[i])
    $('test-banner').before(root)
    return
  }
  const [name,items,run]=week[i], section=add(root,'div',undefined,'card')
  add(section,'h2',name)
  add(section,'p','Durante seis meses prioriza músculo y fuerza. Deja una o dos repeticiones en reserva y corre a ritmo de conversación.','muted')
  const rest=recovery(data,now)
  for(const [id,n] of items){
    const r=recommend(data,id,n,now,rest), ex=library[id]
    const box=add(section,'div',undefined,'exercise')
    add(box,'h3',r.name)
    add(box,'p',r.sets+' × '+r.target+' '+(skills[id]?.unit||'rep')+(['leg','split'].includes(id)?' por lado':'')+' · '+ex.rest+' s de descanso','dose')
    add(box,'p',ex.purpose)
    add(box,'p',ex.muscles.join(', ')+' · Rango '+ex.range.join('–')+'. '+r.reason,'muted')
  }
  if(run) add(section,'p',rest.reason?rest.reason+'. Omite la carrera de hoy.':run,'dose')
  if(i===6){
    const r=longRun(data,now)
    add(section,'p','Hasta '+fmt(r.km)+' km suaves','dose')
    add(section,'p',r.reason)
  }
  if(!items.length&&i!==6) add(section,'p','Hoy toca recuperar para la próxima sesión.')
}
function progress(now){
  const ladders=clear('ladders'),records=[],rest=recovery(data,now)
  for(const [id,s] of Object.entries(skills)){
    const div=add(ladders,'div',undefined,'ladder')
    add(div,'h3',s.name)
    const ol=add(div,'ol'),r=recommend(data,id,3,now,rest)
    s.steps.forEach((step,i)=>{
      const li=add(ol,'li',step)
      if(i===r.level&&data.tests.date) li.setAttribute('aria-current','step')
    })
    add(div,'p','Avanza con 3 series de '+s.goal+' '+s.unit+' limpias en la misma sesión. '+(data.tests.date?r.reason:'Completa la prueba para fijar el nivel.'),'muted')
  }
  for(const [id,ex] of Object.entries(library)){
    const best=new Map()
    for(const x of history(data,id)) best.set(x.level,Math.max(x.best,best.get(x.level)||0))
    for(const [level,n] of best) records.push([ex.variants[level][0],n+' '+(skills[id]?.unit||'rep')])
  }
  table('records',['Ejercicio','Mejor serie'],records)
  const bars=clear('volume')
  for(const [name,n] of Object.entries(volume(data,now))){
    const bar=add(bars,'div',undefined,'bar')
    add(bar,'span',name)
    const fill=add(add(bar,'span',undefined,'track'),'span',undefined,'fill')
    fill.style.width=Math.min(100,n*10)+'%'
    add(bar,'span',n)
  }
  add(bars,'p','Referencia de 10 series. Se cuentan ejercicios reconocidos sin calentamientos ni práctica técnica.','muted')
  table('runs',['Fecha','Km','Min','Pulso'],data.runs.slice(-12).reverse().map(r=>[r.date,fmt(r.km),fmt(r.minutes),r.hr??'—']))
  table('nights',['Despertar','Horas','Cantidad'],data.nights.slice(-14).reverse().map(n=>[n.date,fmt(n.hours),classify(n.hours)]))
  const review=clear('review'),monday=day(now,-((now.getDay()+6)%7))
  const current=x=>x.date>=monday&&x.date<=day(now)
  add(review,'p',data.workouts.filter(current).length+' sesiones de fuerza · '+fmt(data.runs.filter(current).reduce((a,r)=>a+r.km,0))+' km.')
  add(review,'p',rest.reason?rest.reason+'. Reduce hoy las series.':'Mantén el plan mientras completes las series con buena técnica.')
  for(const [id,n] of [['push',3],['pull',3],['leg',4]]){
    if(!data.tests.date) break
    const r=recommend(data,id,n,now,rest)
    add(review,'p',r.name+' · '+r.sets+' × '+r.target+'. '+r.reason)
  }
  const select=add(add(review,'label','Duración del bloque'),'select')
  for(const n of [4,5,6]) add(select,'option',n+' semanas').value=n
  select.value=data.settings.weeks
  select.onchange=safe(()=>save({settings:{weeks:+select.value}}))
  const details=add(review,'details')
  add(details,'summary','Ver resumen del bloque')
  for(const line of summary(data,now).split('\n')) add(details,'p',line)
}
const guidance=add($('profile-form'),'p','','muted')
function render(){
  const now=new Date()
  $('subtitle').textContent=now.toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'})
  today(now)
  progress(now)
  const {age,height,weight}=data.profile
  guidance.textContent=''
  if(age&&height&&weight){
    const base=10*weight+6.25*height-5*age
    guidance.textContent=age<18?'Consulta tus necesidades de crecimiento con un profesional.':
      'Pauta orientativa para adultos. Proteína diaria de '+Math.round(weight*1.4)+' a '+Math.round(weight*2)+' g. Mantenimiento estimado de '+Math.round((base-161)*1.5)+' a '+Math.round((base+5)*1.5)+' kcal al día (Mifflin-St Jeor, ambas fórmulas, actividad moderada).'
  }
}
function fillForms(){
  for(const input of $('profile-form').querySelectorAll('input')) input.value=data.profile[input.name]??''
  const draft=data.tests
  for(const input of testForm.querySelectorAll('input,select')) input.value=draft[input.name]??(input.tagName==='SELECT'?0:'')
}
for(const name of ['profile','run','sleep']){
  const form=$(name+'-form')
  if(name!=='profile') form.elements.date.value=day()
  form.onsubmit=safe(async e=>{
    e.preventDefault()
    const values={}
    for(const [k,v] of new FormData(form)) if(v!=='') values[k]=k==='date'?v:Number(v)
    if(name==='profile') return save({profile:values})
    if(name==='run') await save({runs:[{id:crypto.randomUUID(),hr:null,...values}]})
    else await save({nights:[values]})
    form.reset()
    form.elements.date.value=day()
  })
}
function download(name,value){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([value],{type:'application/json'}))
  a.download=name+'-'+day()+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
$('diagnostic-copy').onclick=safe(async()=>{
  await navigator.clipboard.writeText($('diagnostic-text').value)
  notice('Diagnóstico copiado.')
})
$('backup-export').onclick=safe(()=>download('copia-entreno',backup(data)))
$('copy-summary').onclick=safe(async()=>{
  try{await navigator.clipboard.writeText(summary(data));notice('Resumen copiado.')}
  catch{prompt('Copia el resumen del bloque.',summary(data))}
})
for(const type of ['backup','hevy','shortcut']){
  const input=$(type+'-file')
  input.onchange=safe(async()=>{
    const file=input.files[0]
    input.value=''
    if(!file) return
    const text=await file.text()
    if(type!=='backup') return save(type==='hevy'?parseHevy(text):parseShortcut(text),'Importación completada.')
    restore(text)
    if(!confirm('¿Quieres sustituir todos los datos locales por esta copia?')) return
    data=await store.replace(text)
    fillForms()
    render()
    notice('Copia restaurada.')
  })
}
function status(){
  const on=ad.connected()
  $('ad-status').textContent=busy?'Procesando…':on?'Conectado en modo de lectura.':'Sin conectar.'
  $('ad-connect').disabled=busy||on
  for(const id of ['sync','disconnect']) $('ad-'+id).disabled=busy||!on
  $('ad-diagnose').disabled=busy
}
async function athlete(action){
  if(busy) return
  if(action==='diagnose'&&!ad.connected())
    return notice('Primero pulsa «Conectar» e inicia sesión en AthleteData. Sin sesión no hay nada que descargar.'),$('notice').scrollIntoView({block:'nearest'})
  busy=true
  status()
  try{
    if(action==='connect') return await ad.connect()
    if(action==='disconnect'){await ad.disconnect();return notice('Has desconectado AthleteData.')}
    if(action==='diagnose'){
      notice('Generando el diagnóstico. Puede tardar un par de minutos.')
      const report=JSON.stringify(await ad.download(true),null,2)
      $('diagnostic-text').value=report
      $('diagnostic-box').hidden=false
      download('diagnostico',report)
      return notice('Diagnóstico listo. Si no se ha descargado, cópialo del cuadro. Puede contener datos de salud.')
    }
    const {patch,warning}=await ad.download()
    await save(patch,warning||'Sincronización completada.')
  }finally{busy=false;status()}
}
for(const action of ['connect','disconnect','diagnose','sync']) $('ad-'+action).onclick=safe(()=>athlete(action))
await safe(async()=>{
  store=await openStore()
  data=await store.read()
  fillForms()
  render()
  status()
  await ad.callback()
  if(ad.connected()) await athlete('sync')
})()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>notice('No se pudo activar el modo sin conexión.'))
