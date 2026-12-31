import {day,classify,labels} from './sleep.js'
import {openStore,backup,restore} from './store.js'
import {parseHevy} from './import-hevy.js'
import {parseShortcut} from './import-shortcut.js'
import * as ad from './athletedata.js'
import {library,skills,week} from './plan.js'
import {workoutScreen,displayName,levelNames} from './workout.js'
import {sessions,recommend,history,volume,longRun,summary,recovery} from './progression.js'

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
let timeout
function notice(text,error=false){
  clearTimeout(timeout)
  if(text&&!error) timeout=setTimeout(()=>notice(''),4000)
  $('notice').textContent=text
  $('notice').hidden=!text
  if(text&&$('workout').hidden) $('notice').scrollIntoView({block:'nearest'})
}
const safe=fn=>async event=>{
  try{await fn(event)}
  catch(e){
    notice(e instanceof SyntaxError?'El archivo o la respuesta JSON no tiene un formato válido.':
      e instanceof TypeError?'No se pudo completar la operación. Revisa la conexión y el formato de los datos.':e.message,true)
    if(!$('workout').hidden) $('workout-how').textContent=$('notice').textContent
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
  if(data) render()
  window.scrollTo(0,0)
}
async function save(patch,message='Guardado.'){
  data=await store.save(patch)
  render()
  notice(message)
}
const screen=workoutScreen({$,add,clear,safe,save,getData:()=>data})
$('repeat-test').onclick=safe(async()=>{
  if(!confirm('¿Quieres empezar la prueba de cero? Conservarás tus entrenos.')) return
  await save({tests:{}},'')
  screen.discard()
  tabs[0].click()
  screen.test()
})
for(const kind of ['sleep','run']) $('log-'+kind).onclick=()=>{
  tabs.find(tab=>tab.dataset.view==='datos').click()
  const box=$(kind+'-box')
  box.open=true
  $(kind+'-form').elements.date.value=day()
  box.scrollIntoView({block:'start'})
}
const titles=['Descanso','Pecho, hombros y brazos','Espalda y brazos','Piernas y abdomen','Descanso','Tren superior','Carrera suave']
function today(now){
  const date=day(now),i=now.getDay(),offset=(i+6)%7
  const strip=clear('week-strip')
  const done=new Set([...data.workouts,...data.runs].map(x=>x.date))
  for(let j=0;j<7;j++){
    const d=day(now,j-offset),weekday=(j+1)%7
    const training=week[weekday][1].length||weekday===6
    const li=add(strip,'li','LMXJVSD'[j],done.has(d)?'done':training?'train':'restday')
    add(li,'strong',Number(d.slice(-2)))
    if(d===date) li.setAttribute('aria-current','date')
  }
  const night=data.nights.find(n=>n.date===date),quality=classify(night?.hours)
  $('sleep-card').dataset.quality=quality
  $('sleep-title').textContent=night?labels[quality]:'Sueño'
  $('sleep-text').textContent=night?fmt(night.hours)+' h':'Sin apuntar hoy'
  const [,items,run]=week[i],rest=recovery(data,now)
  const list=clear('today-list'),start=$('start-workout'),testing=!data.tests.date
  $('run-card').hidden=testing||!(i===6||run&&!rest.reason)
  if(i===6){
    const {km,reason}=longRun(data,now)
    $('run-text').textContent=km?'Hasta '+fmt(km)+' km a ritmo suave. '+reason:'Corre a un ritmo que te permita hablar.'
  }else $('run-text').textContent=run||''
  list.hidden=testing||!items.length
  start.hidden=!testing&&!items.length
  $('today-kicker').textContent=testing?'Prueba de nivel':items.length?'Fuerza':'Hoy'
  if(testing){
    $('today-title').textContent='Primero mido tu nivel'
    $('today-info').textContent='Haz una prueba cada vez. Puedes seguir otro día.'
    start.textContent=Object.keys(data.tests).length?'Continuar prueba':'Empezar prueba'
    start.onclick=safe(screen.test)
    return
  }
  const plan=items.map(([id,n])=>({id,...recommend(data,id,n,now,rest)}))
  const seconds=plan.reduce((sum,e)=>sum+e.sets*(40+library[e.id].rest)-library[e.id].rest,300)
  $('today-title').textContent=titles[i]
  $('today-info').textContent=items.length?plan.length+' ejercicios · Unos '+Math.round(seconds/60)+' min':
    i===6?'Hoy descansas de la fuerza.':'Hoy no toca entrenar.'
  start.textContent='Empezar entreno'
  start.onclick=safe(()=>screen.start(titles[i],plan))
  for(const e of plan){
    const li=add(list,'li'),ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
    use.setAttribute('href','img/ejercicios.svg#'+e.id)
    svg.setAttribute('aria-hidden','true')
    svg.append(use)
    li.append(svg)
    add(add(li,'div',displayName(e)),'span',e.sets+' series de '+e.target+(skills[e.id]?.unit==='s'?' segundos':''))
  }
}
function progress(now){
  const ladders=clear('ladders'),records=[],rest=recovery(data,now)
  for(const [id,s] of Object.entries(skills)){
    const div=add(ladders,'div',undefined,'ladder')
    add(div,'h3',s.name)
    const steps=add(div,'div',undefined,'steps'),r=recommend(data,id,3,now,rest)
    const level=data.tests.date?r.level:-1
    s.steps.forEach((_,i)=>add(steps,'i',undefined,i<=level?'on':''))
    add(div,'p',level<0?'Completa la prueba para saber tu nivel.':
      'Nivel '+(level+1)+' de '+s.steps.length+': '+levelNames[id][level])
    add(div,'p',(level===s.steps.length-1?'Para mantenerlo':'Para subir')+', haz 3 series de '+s.goal+
      (s.unit==='s'?' segundos':' repeticiones')+' en el mismo entreno.','muted')
  }
  for(const id of Object.keys(library)){
    const best=new Map()
    for(const x of history(data,id)) best.set(x.level,Math.max(x.best,best.get(x.level)||0))
    for(const [level,n] of best) records.push([displayName({id,level}),n+' '+(skills[id]?.unit||'rep')])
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
  add(bars,'p','La barra se llena con 10 series. No incluye el calentamiento ni los tres retos.','muted')
  table('runs',['Fecha','Km','Min','Pulso'],data.runs.slice(-12).reverse().map(r=>[r.date,fmt(r.km),fmt(r.minutes),r.hr??'—']))
  table('nights',['Despertar','Horas','Cantidad'],data.nights.slice(-14).reverse().map(n=>[n.date,fmt(n.hours),classify(n.hours)]))
  const review=clear('review'),monday=day(now,-((now.getDay()+6)%7))
  const current=x=>x.date>=monday&&x.date<=day(now)
  const workouts=sessions(data).filter(current).length
  const km=data.runs.filter(current).reduce((a,r)=>a+r.km,0)
  const nights=data.nights.filter(current)
  $('stat-workouts').textContent=workouts
  $('stat-km').textContent=fmt(km)
  $('stat-sleep').textContent=nights.length?fmt(nights.reduce((sum,n)=>sum+n.hours,0)/nights.length):'—'
  add(review,'p',data.tests.date?'Esta semana llevas '+workouts+(workouts===1?' entreno':' entrenos')+' de fuerza y '+fmt(km)+' km.':'Completa la prueba para ajustar tu rutina.')
  add(review,'p',rest.reason?rest.reason+'. Hoy haz menos series.':'Cuida la postura en cada serie.')
  if(data.tests.date){
    const r=recommend(data,'pull',3,now,rest)
    add(review,'p',r.name+' · Prueba '+r.sets+' series de '+r.target+' repeticiones.')
  }else add(review,'p','Puedes repartir las pruebas entre varios días.')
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
    screen.discard()
    fillForms()
    render()
    notice('Copia restaurada.')
  })
}
function status(){
  const on=ad.connected()
  $('ad-status').textContent=busy?'Procesando…':on?'Conectado en modo de lectura.':'Sin conectar.'
  $('ad-connect').hidden=on
  $('ad-sync').hidden=$('ad-disconnect').hidden=!on
  $('ad-connect').disabled=busy||on
  for(const id of ['sync','disconnect']) $('ad-'+id).disabled=busy||!on
  $('ad-diagnose').disabled=busy
}
async function athlete(action){
  if(busy) return
  if(action==='diagnose'&&!ad.connected())
    return notice('Primero pulsa «Conectar» e inicia sesión en AthleteData. Sin sesión no hay nada que descargar.',true),$('notice').scrollIntoView({block:'nearest'})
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
  screen.resume()
  let renderedDay=day()
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&renderedDay!==day()){
      renderedDay=day()
      for(const kind of ['run','sleep']) $(kind+'-form').elements.date.value=day()
      render()
    }
  })
  try{await ad.callback()}finally{status()}
  if(ad.connected()) await athlete('sync')
})()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>notice('No se pudo activar el modo sin conexión.'))
