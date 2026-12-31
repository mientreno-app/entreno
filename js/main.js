import {calendar,shiftWeek,fullDate,series} from './days.js'
import {day,classify,labels} from './sleep.js'
import {renderStats} from './stats.js'
import {due,exportCopy} from './reminder.js'
import {openStore,backup,restore} from './store.js'
import {parseHevy} from './import-hevy.js'
import {parseShortcut} from './import-shortcut.js'
import * as ad from './athletedata.js'
import {library,skills,week,identify} from './plan.js'
import {weightInput,workoutScreen,displayName,levelNames} from './workout.js'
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
  const {date}=selection.read()
  tabs.find(tab=>tab.dataset.view==='datos').click()
  const box=$(kind+'-box')
  box.open=true
  $(kind+'-form').elements.date.value=date
  box.scrollIntoView({block:'start'})
}
const titles=['Descanso','Pecho, hombros y brazos','Espalda y brazos','Piernas y abdomen','Descanso','Tren superior','Carrera suave']
const selection=calendar()
function choose(date){
  selection.select(date)
  today(new Date())
}
$('week-prev').onclick=()=>choose(shiftWeek(selection.read().date,-1))
$('week-next').onclick=()=>choose(shiftWeek(selection.read().date,1))
$('back-today').onclick=()=>{
  choose(day())
  $('week-strip').querySelector('[aria-pressed="true"]').focus()
}
function renderWeek(view,done,current){
  $('day-title').textContent=view.title
  $('subtitle').textContent=fullDate(view.date)
  $('week-label').textContent=view.label
  $('back-today').hidden=view.isToday
  const strip=$('week-strip')
  view.days.forEach((date,j)=>{
    const li=strip.children[j]??add(strip,'li')
    const button=li.firstElementChild??add(li,'button','LMXJVSD'[j])
    const number=button.firstElementChild??add(button,'strong')
    number.textContent=Number(date.slice(-2))
    const i=(j+1)%7,training=week[i][1].length||i===6
    const completed=date<=current&&done.has(date)
    li.className=completed?'done':training?'train':'restday'
    const state=completed?'actividad registrada':!training?'descanso':
      date<current?'sin actividad registrada':'entreno previsto'
    button.setAttribute('aria-label',fullDate(date)+', '+state)
    button.setAttribute('aria-pressed',String(date===view.date))
    if(date===current) button.setAttribute('aria-current','date')
    else button.removeAttribute('aria-current')
    button.onclick=()=>choose(date)
  })
}
const generic={push:'Flexiones',dip:'Fondos',pike:'Flexiones pica',pull:'Dominadas',row:'Remo',
  leg:'Sentadilla a una pierna',split:'Zancadas',curl:'Curl de piernas',hinge:'Peso muerto rumano',abs:'Elevaciones de piernas'}
function today(now){
  const current=day(now),view=selection.read(current)
  const {date,weekday:i,isToday,future}=view
  reminder()
  const all=sessions(data),saved=all.filter(w=>w.date===date)
  renderWeek(view,new Set([...all,...data.runs].map(x=>x.date)),current)
  const night=data.nights.find(n=>n.date===date),quality=classify(night?.hours)
  $('sleep-card').hidden=future
  $('log-sleep').hidden=future||!!night
  $('sleep-card').dataset.quality=quality
  $('sleep-title').textContent=night?labels[quality]:'Sueño'
  $('sleep-text').textContent=night?fmt(night.hours)+' h':isToday?'Sin apuntar hoy':'Sin apuntar'
  const [,items,run]=week[i],rest=isToday?recovery(data,now):null
  const list=clear('today-list'),start=$('start-workout'),testing=isToday&&!data.tests.date
  const runs=data.runs.filter(r=>r.date===date)
  const plannedRun=i===6?'Tirada larga a ritmo suave':run
  $('run-card').hidden=testing||!(future?plannedRun:runs.length||i===6||run&&!rest?.reason)
  $('log-run').hidden=future||!!runs.length
  if(!future&&runs.length){
    $('run-text').textContent=runs.map(r=>fmt(r.km)+' km · '+fmt(r.minutes)+' min').join(' / ')
  }else if(isToday&&!testing&&i===6){
    const {km,reason}=longRun(data,now)
    $('run-text').textContent=km?'Hasta '+fmt(km)+' km a ritmo suave. '+reason:'Corre a un ritmo que te permita hablar.'
  }else $('run-text').textContent=plannedRun?(date<current?'Sin apuntar. Tocaba: ':'')+plannedRun:''
  list.hidden=testing
  start.className='primary big'
  start.hidden=!isToday||(!testing&&!items.length)
  start.onclick=null
  $('today-kicker').textContent=testing?'Prueba de nivel':items.length?'Fuerza':'Hoy'
  if(testing){
    $('today-title').textContent='Primero mido tu nivel'
    $('today-info').textContent='Haz una prueba cada vez. Puedes seguir otro día.'
    start.textContent=Object.keys(data.tests).length?'Continuar prueba':'Empezar prueba'
    start.onclick=safe(screen.test)
    return
  }
  if(!future&&saved.length){
    $('today-kicker').textContent='Fuerza'
    $('today-title').textContent='Entreno hecho'
    $('today-info').textContent=''
    for(const w of saved){
      const header=add(list,'li')
      add(header,'strong',w.title||'Entreno')
      const button=add(header,'button','Corregir','soft')
      // Editar el registro completo conserva los ejercicios que sessions() oculta.
      button.onclick=()=>editWorkout(data.workouts.find(x=>x.id===w.id),button)
      for(const e of w.exercises) add(add(add(list,'li'),'div',displayName({...identify(e.name),name:e.name})),'span',series(e.sets))
    }
    if(isToday&&items.length){
      start.className='soft big'
      start.textContent='Entrenar otra vez'
      start.onclick=safe(()=>screen.start(titles[i],makePlan()))
    }
    return
  }
  if(!isToday){
    $('today-kicker').textContent=items.length?'Fuerza':'Plan'
    $('today-title').textContent=future?titles[i]:'No apuntaste entreno'
    $('today-info').textContent=future?'Previsto. Las series pueden cambiar según tus marcas y tu sueño.':'Tocaba: '+titles[i]
    list.hidden=!items.length
    for(const [id] of items) add(list,'li',skills[id]?.name??generic[id])
    return
  }
  function makePlan(){
    return items.map(([id,n])=>({id,...recommend(data,id,n,now,rest)}))
  }
  list.hidden=!items.length
  const plan=makePlan()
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
function workoutLabel(w){
  return (w.title||'Entreno')+' · '+new Date(w.date+'T12:00:00').toLocaleDateString('es-ES',{dateStyle:'long'})
}
function renderHistory(){
  const list=clear('history')
  if(!data.workouts.length) add(list,'li','Aún no has guardado ningún entreno.','muted')
  for(const w of data.workouts.slice(-20).reverse()){
    const li=add(list,'li',undefined,'history-row')
    const count=w.exercises.reduce((n,e)=>n+e.sets.length,0)
    add(add(li,'div',workoutLabel(w)),'span',count+(count===1?' serie':' series'))
    const button=add(li,'button','Corregir','soft')
    button.onclick=()=>editWorkout(w,button)
  }
}
function editWorkout(w,trigger){
  const editor=$('editor'),list=clear('editor-list')
  const background=[document.querySelector('main'),document.querySelector('.tabs')]
  const origin=trigger.closest('ul,ol')
  const position=[...origin.querySelectorAll('button')].indexOf(trigger)
  function close(){
    editor.hidden=true
    for(const node of background) node.inert=false
    const buttons=origin.querySelectorAll('button')
    const target=buttons[position]??buttons[buttons.length-1]??
      (origin===$('today-list')?$('week-strip').querySelector('[aria-pressed="true"]'):tabs.find(t=>t.dataset.view==='progreso'))
    target.focus()
  }
  $('editor-date').textContent=workoutLabel(w)
  const groups=w.exercises.map(e=>{
    const box=add(list,'div',undefined,'edit-exercise')
    add(box,'h3',e.name)
    const rows=e.sets.map((set,i)=>{
      const row=add(box,'div',undefined,'edit-set')
      add(row,'span',i+1)
      const weight=weightInput(add,add(row,'label','Kg'),set.kg)
      const timed=set.seconds!=null&&!set.reps
      const unit=timed?'seconds':'reps'
      const input=add(add(row,'label',timed?'Segs':'Reps'),'input')
      input.type='number'
      input.min=0
      input.step=timed?'any':'1'
      if(timed) input.max=86400
      input.inputMode=timed?'decimal':'numeric'
      input.required=set[unit]!=null
      input.value=set[unit]??''
      const remove=add(row,'button','✕')
      remove.setAttribute('aria-label','Quitar la serie '+(i+1)+' de '+e.name)
      remove.onclick=()=>{
        row.remove()
        const remaining=box.querySelectorAll('.edit-set')
        remaining.forEach((line,j)=>{
          line.firstChild.textContent=j+1
          line.querySelector('button').setAttribute('aria-label','Quitar la serie '+(j+1)+' de '+e.name)
        })
        if(!remaining.length) box.remove()
        const target=remaining[0]?.querySelector('button')??$('editor-save')
        target.focus()
      }
      return ()=>row.parentElement?[{...set,kg:weight.value===''?null:weight.valueAsNumber,
        [unit]:input.value===''?null:input.valueAsNumber}]:[]
    })
    return ()=>({name:e.name,sets:rows.flatMap(read=>read())})
  })
  async function commit(replacement){
    if(!replacement&&!confirm('¿Quieres borrar este entreno?')) return
    editor.inert=true
    try{
      data=await store.changeWorkout(w.id,replacement)
      render()
      close()
      notice(replacement?'Entreno corregido.':'Entreno borrado.')
    }catch(error){
      $('editor-date').textContent='No se ha podido guardar. '+error.message
    }finally{editor.inert=false}
  }
  $('editor-save').onclick=()=>{
    for(const input of list.querySelectorAll('input')) if(!input.reportValidity()) return
    const exercises=groups.map(read=>read()).filter(e=>e.sets.length)
    return commit(exercises.length?{...w,exercises}:null)
  }
  $('editor-delete').onclick=()=>commit(null)
  $('editor-close').onclick=close
  editor.onkeydown=event=>{if(event.key==='Escape') close()}
  for(const node of background) node.inert=true
  editor.hidden=false
  editor.querySelector('.screen-body').scrollTop=0
  $('editor-close').focus()
}
function progress(now){
  renderStats(data,$,add,clear)
  renderHistory()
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
function reminder(){
  const now=Date.now()
  const read=k=>Number(localStorage.getItem('entreno.'+k))||null
  if(!read('inicio')) localStorage.setItem('entreno.inicio',now)
  $('backup-card').hidden=!selection.read().isToday||!due(data,now,read('inicio'),read('copia'),read('aplazada'))
}
$('backup-later').onclick=safe(()=>{
  localStorage.setItem('entreno.aplazada',Date.now())
  reminder()
})
$('backup-now').onclick=$('backup-export').onclick=safe(async()=>{
  const value=backup(data)
  const file=new File([value],'copia-entreno-'+day()+'.json',{type:'application/json'})
  if(await exportCopy(navigator,file,()=>download('copia-entreno',value))){
    localStorage.setItem('entreno.copia',Date.now())
    reminder()
  }
})
$('copy-summary').onclick=safe(async()=>{
  try{await navigator.clipboard.writeText(summary(data));notice('Resumen copiado.')}
  catch{prompt('Copia el resumen del bloque.',summary(data))}
})
const pasteForm=$('paste-form')
function manualPaste(message){
  pasteForm.hidden=false
  notice(message,true)
  pasteForm.elements.text.focus()
}
async function importShortcut(text){
  const patch=parseShortcut(text)
  const nights=patch.nights.length,runs=new Set(patch.runs.map(r=>r.id)).size
  await save(patch,'Datos importados. '+nights+(nights===1?' noche y ':' noches y ')+runs+(runs===1?' carrera.':' carreras.'))
  pasteForm.reset()
  pasteForm.hidden=true
}
async function paste(text){
  try{await importShortcut(text)}
  catch(error){
    manualPaste(error instanceof SyntaxError?'El texto no es válido. Pega el resultado completo del Atajo.':
      'No se han guardado los datos. Revisa el texto del Atajo. '+error.message)
  }
}
$('paste-shortcut').onclick=async()=>{
  let text
  try{text=await navigator.clipboard.readText()}
  catch{return manualPaste('No he podido leer el portapapeles. Pega el texto del Atajo en el cuadro.')}
  await paste(text)
}
pasteForm.onsubmit=event=>{
  event.preventDefault()
  return paste(pasteForm.elements.text.value)
}
for(const type of ['backup','hevy','shortcut']){
  const input=$(type+'-file')
  input.onchange=safe(async()=>{
    const file=input.files[0]
    input.value=''
    if(!file) return
    const text=await file.text()
    if(type==='shortcut') return importShortcut(text)
    if(type==='hevy') return save(parseHevy(text),'Importación completada.')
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
    if(!document.hidden) reminder()
    if(!document.hidden&&renderedDay!==day()){
      for(const kind of ['run','sleep']){
        const input=$(kind+'-form').elements.date
        if(input.value===renderedDay) input.value=day()
      }
      renderedDay=day()
      render()
    }
  })
  try{await ad.callback()}finally{status()}
  if(ad.connected()) await athlete('sync')
})()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>notice('No se pudo activar el modo sin conexión.'))
