import {bodySummary,estimate,warning} from './body.js'
import {calendar,shiftWeek,fullDate,series} from './days.js'
import {monthCalendar} from './compliance.js'
import {day,classify,labels} from './sleep.js'
import {renderStats} from './stats.js'
import {due,exportCopy} from './reminder.js'
import {openStore,backup,restore} from './store.js'
import {parseHevy} from './import-hevy.js'
import {parseShortcut} from './import-shortcut.js'
import {warmup} from './warmup.js'
import {library,skills,week,identify} from './plan.js'
import {weightInput,workoutScreen,displayName,levelNames} from './workout.js'
import {sessions,recommend,history,volume,deload,summary,recovery} from './progression.js'

import {zones} from './adjust.js'
import {runPlan,easyRun} from './runplan.js'

const efforts={facil:'Fácil',justo:'Justo',duro:'Muy duro'}
const feelings={comoda:'Cómoda',dura:'Me costó',dolor:'Con molestias'}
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
function deletion(kind,row,first=false){
  return safe(async()=>{
    const run=kind==='runs'
    const what=run?(first?'la primera carrera':'la carrera')+' de '+fmt(row.km)+' km y '+fmt(row.minutes)+' min':'la noche de '+fmt(row.hours)+' h'
    if(!confirm('¿Quieres borrar '+what+' del '+fullDate(row.date)+'?')) return
    data=await store.remove(kind,run?row.id:row.date)
    render()
    notice('Registro borrado.')
  })
}
function table(id,headers,rows,records){
  const root=clear(id)
  if(!rows.length) return add(root,'p','Aún no hay registros.','muted')
  const t=add(root,'table'),head=add(t,'tr')
  if(records) headers.push('')
  headers.forEach(h=>add(head,'th',h))
  for(const [i,row] of rows.entries()){
    const tr=add(t,'tr')
    row.forEach(v=>add(tr,'td',v))
    if(records) add(add(tr,'td'),'button','Borrar','link danger').onclick=deletion(id,records[i])
  }
}
let store,data
const tabs=[...document.querySelectorAll('[data-view]')]
for(const tab of tabs) tab.onclick=()=>{
  if(tab.dataset.view==='datos') for(const kind of ['sleep','run']) $(kind+'-form').elements.date.value=day()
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
const titles=['Descanso','Pecho, hombros y brazos','Espalda y brazos','Piernas y abdomen','Descanso','Tren superior','Tirada larga']
const selection=calendar()
const renderMonth=monthCalendar($,add,clear,date=>{
  selection.select(date)
  tabs.find(tab=>tab.dataset.view==='hoy').click()
  $('day-title').tabIndex=-1
  $('day-title').focus()
})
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
    const i=(j+1)%7,training=week[i][1].length||i===6||easyRun(i)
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
  leg:'Sentadilla a una pierna',split:'Zancadas',curl:'Puente de glúteo',hinge:'Empuje de cadera',abs:'Elevaciones de piernas'}
function dialog(name,trigger){
  const panel=$(name+'-screen'),close=$(name+'-close')
  const background=[document.querySelector('main'),document.querySelector('.tabs')]
  function cancel(){
    panel.hidden=true
    for(const node of background) node.inert=false
    screen.wake()
    trigger.focus()
  }
  close.onclick=cancel
  panel.onkeydown=event=>{if(event.key==='Escape') cancel()}
  for(const node of background) node.inert=true
  panel.hidden=false
  panel.querySelector('.screen-body').scrollTop=0
  close.focus()
  screen.wake()
  return cancel
}
function refreshDay(current,trigger){
  if(current===day()) return false
  choose(day())
  alert('Ha cambiado el día. Se ha actualizado la rutina de hoy.')
  if(!trigger.hidden) trigger.click()
  return true
}
function begin(title,plan,date,trigger){
  if(date<day()) return screen.start(title,plan,date)
  const list=clear('warmup-list')
  for(const step of warmup(plan.map(e=>e.id))){
    const label=add(list,'label',undefined,'warm')
    add(label,'input').type='checkbox'
    add(label,'span',step)
  }
  const cancel=dialog('warmup',trigger)
  $('warmup-go').onclick=safe(()=>{
    cancel()
    if(!refreshDay(date,trigger)) screen.start(title,plan,date)
  })
}
function routines(date,trigger){
  const current=day()
  $('routine-date').textContent=fullDate(date)
  const list=clear('routine-list'),now=new Date(date+'T12:00:00'),rest=recovery(data,now)
  const cancel=dialog('routine',trigger)
  for(const [name,items] of week){
    if(!items.length) continue
    const plan=makePlan(items,now,rest)
    const button=add(add(list,'li'),'button')
    const box=add(button,'span')
    add(box,'strong',name)
    add(box,'span',plan.map(displayName).join(', '))
    button.onclick=safe(()=>{
      cancel()
      if(!refreshDay(current,trigger)) begin(name,plan,date,trigger)
    })
  }
}
function makePlan(items,now,rest){
  return items.map(([id,n])=>({id,...recommend(data,id,n,now,rest)}))
}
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
  const unload=deload(data,now)
  $('deload-card').hidden=!isToday||!unload.offer
  $('deload-yes').onclick=safe(()=>save({settings:{...data.settings,deloadUntil:day(now,6)}},'Empieza tu semana de descarga.'))
  $('deload-no').onclick=safe(()=>save({settings:{...data.settings,deloadDismissed:current}},'De acuerdo.'))
  if(isToday&&unload.active) $('week-label').textContent+=' · Semana de descarga'
  const [,items]=week[i],rest=isToday?recovery(data,now):null
  const list=clear('today-list'),start=$('start-workout'),testing=isToday&&!data.tests.date
  const runs=data.runs.filter(r=>r.date===date)
  const other=$('other-workout')
  other.hidden=future||!data.tests.date
  other.textContent=isToday?'Elegir otro entreno':'Apuntar un entreno de este día'
  const onDay=(button,action)=>safe(()=>{
    if(!refreshDay(current,button)) return action()
  })
  other.onclick=onDay(other,()=>routines(date,other))
  $('delete-sleep').hidden=future||!night
  $('delete-sleep').onclick=night?deletion('nights',night):null
  $('delete-run').hidden=future||!runs.length
  $('delete-run').onclick=runs.length?deletion('runs',runs[0],runs.length>1):null
  const plannedRun=i===6?'Tirada larga':easyRun(i)
  $('run-card').hidden=!runs.length&&(testing||!plannedRun)
  $('log-run').hidden=future||!!runs.length
  if(runs.length){
    $('run-text').textContent=runs.map(r=>[fmt(r.km)+' km',fmt(r.minutes)+' min',feelings[r.feel],
      r.feel==='dolor'?'Si te duele al correr, para.':''].filter(Boolean).join(' · ')).join(' / ')
  }else if(i===6&&date>=current){
    $('run-text').textContent=longText(runPlan(data,new Date(date+'T12:00:00')))
  }else $('run-text').textContent=(date<current?'Sin apuntar. Tocaba: ':'')+plannedRun
  list.hidden=testing&&!saved.length
  start.className='primary big'
  start.hidden=!isToday||(!testing&&!items.length)
  start.onclick=null
  $('today-kicker').textContent=testing?'Prueba de nivel':items.length?'Fuerza':'Hoy'
  if(testing&&!saved.length){
    $('today-title').textContent='Primero mido tu nivel'
    $('today-info').textContent='Haz una prueba cada vez. Puedes seguir otro día.'
    start.textContent=Object.keys(data.tests).length?'Continuar prueba':'Empezar prueba'
    start.onclick=onDay(start,screen.test)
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
      if(w.effort||w.note) add(list,'li',[efforts[w.effort],w.note].filter(Boolean).join(' · '))
      for(const e of w.exercises) add(add(add(list,'li'),'div',displayName({...identify(e.name),name:e.name})),'span',[series(e.sets),e.pain?'Dolor en '+zones[e.pain]:e.soft?'Menos intensidad':''].filter(Boolean).join(' · '))
    }
    if(testing){
      start.textContent='Continuar prueba'
      start.onclick=onDay(start,screen.test)
    }else if(isToday&&items.length){
      start.className='soft big'
      start.textContent='Entrenar otra vez'
      start.onclick=onDay(start,()=>begin(titles[i],makePlan(items,now,rest),date,start))
    }
    return
  }
  if(!isToday){
    $('today-kicker').textContent=items.length?'Fuerza':'Plan'
    $('today-title').textContent=future||(!plannedRun&&!items.length)?titles[i]:'No apuntaste entreno'
    $('today-info').textContent=!items.length&&(future||!plannedRun)?'':future?'Previsto. Las series pueden cambiar según tus marcas y tu sueño.':'Tocaba: '+titles[i]
    list.hidden=!items.length
    for(const [id] of items) add(list,'li',skills[id]?.name??generic[id])
    return
  }
  list.hidden=!items.length
  const plan=makePlan(items,now,rest)
  const seconds=plan.reduce((sum,e)=>sum+e.sets*(40+library[e.id].rest)-library[e.id].rest,300)
  $('today-title').textContent=titles[i]
  $('today-info').textContent=items.length?plan.length+' ejercicios · Unos '+Math.round(seconds/60)+' min':
    i===6?'Hoy descansas de la fuerza.':'Hoy no toca entrenar.'
  start.textContent='Empezar entreno'
  start.onclick=onDay(start,()=>begin(titles[i],plan,date,start))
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
    add(box,'h3',e.name+(e.pain?' · Dolor en '+zones[e.pain]:''))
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
        if(!remaining.length&&!e.pain) box.remove()
        const target=remaining[0]?.querySelector('button')??$('editor-save')
        target.focus()
      }
      return ()=>row.parentElement?[{...set,kg:weight.value===''?null:weight.valueAsNumber,
        [unit]:input.value===''?null:input.valueAsNumber}]:[]
    })
    return ()=>({...e,sets:rows.flatMap(read=>read())})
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
    const exercises=groups.map(read=>read()).filter(e=>e.sets.length||e.pain)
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
function longText({km,reason}){
  return (km?'Hasta '+fmt(km)+' km':'Corre suave')+' a ritmo de conversación. '+reason
}
function progress(now){
  renderMonth(data,now)
  const plan=runPlan(data,now),box=clear('run-plan')
  add(box,'h3','Objetivo: '+fmt(plan.phase)+' km cómodos · Semana '+plan.week)
  add(box,'p','Tirada del sábado: '+longText(plan))
  add(box,'p','Martes: '+easyRun(2)+'. Viernes: '+easyRun(5)+'.')
  add(box,'p','Primero, 10 km en unos seis meses. Después, media maratón (21,1 km) y maratón (42,2 km). Avanza cuando completes cada distancia sin dolor y sin que te cueste.')
  add(box,'p','Tu prioridad es ganar músculo y fuerza. Preparar una maratón puede dificultarlo.','muted')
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
  add(bars,'p','La barra se llena con 10 series. No incluye el calentamiento, los tres retos ni los ejercicios en los que bajaste la intensidad o sentiste dolor.','muted')
  const runs=data.runs.slice(-12).reverse(),recentNights=data.nights.slice(-14).reverse()
  table('runs',['Fecha','Km','Min','Pulso','Sensación'],runs.map(r=>[r.date,fmt(r.km),fmt(r.minutes),r.hr??'—',feelings[r.feel]??'—']),runs)
  table('nights',['Despertar','Horas','Cantidad'],recentNights.map(n=>[n.date,fmt(n.hours),classify(n.hours)]),recentNights)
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
  select.onchange=safe(()=>save({settings:{...data.settings,weeks:+select.value}}))
  const details=add(review,'details')
  add(details,'summary','Ver resumen del bloque')
  for(const line of summary(data,now).split('\n')) add(details,'p',line)
}
function render(){
  const now=new Date()
  today(now)
  progress(now)
  const box=clear('body-summary'),last=data.measures.at(-1)
  if(last) add(box,'strong',fullDate(last.date))
  for(const line of bodySummary(data)) add(box,'p',line)
  if(last) add(box,'button','Borrar última medida','link danger').onclick=safe(async()=>{
    if(!confirm('¿Borras la medida del '+fullDate(last.date)+'?')) return
    data=await store.remove('measures',last.date)
    fillForms()
    render()
    notice('Medida borrada.')
  })
}
function updateGoalField(){
  const {age,goal}=$('profile-form').elements
  if(!age||!goal) return
  goal.disabled=age.value!==''&&Number(age.value)<18
  if(goal.disabled) goal.value='auto'
}
$('profile-form').oninput=updateGoalField
function fillForms(){
  const values={...data.profile,...data.measures.at(-1),goal:data.settings.goal}
  for(const input of $('profile-form').querySelectorAll('input,select')) input.value=values[input.name]??''
  updateGoalField()
}
$('measure-now').onclick=$('body-edit').onclick=()=>{
  tabs.find(tab=>tab.dataset.view==='datos').click()
  fillForms()
  $('body-box').open=true
  $('body-box').scrollIntoView({block:'start'})
}
$('measure-later').onclick=safe(()=>{
  localStorage.setItem('entreno.medirDesde',day(new Date(),7))
  reminder()
})
for(const name of ['profile','run','sleep']){
  const form=$(name+'-form')
  if(name!=='profile') form.elements.date.value=day()
  form.onsubmit=safe(async e=>{
    e.preventDefault()
    const values={}
    for(const [k,v] of new FormData(form)) if(v!=='') values[k]=k==='date'||k==='feel'||k==='goal'?v:Number(v)
    if(name==='profile'){
      const {age,height,weight,neck,waist,goal}=values
      const row={date:day(),weight,neck,waist}
      const {fat}=estimate(row,height)
      const minor=age<18
      await save({profile:{age,height,weight},measures:[row],settings:{...data.settings,goal:minor?'auto':goal}},
        minor?'Medidas guardadas. Consulta a un profesional para adaptar tu entreno y alimentación a tu crecimiento.':
        'Medidas guardadas. Consulta el resumen en Progreso.')
      fillForms()
      if(!minor&&goal==='perder'&&fat<8) notice(warning,true)
      return
    }
    if(name==='run') await save({runs:[{id:crypto.randomUUID(),hr:null,...values}]})
    else{
      if(data.nights.some(n=>n.date===values.date)&&!confirm('¿Sustituir la noche del '+fullDate(values.date)+'?')) return
      await save({nights:[values]})
    }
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
function reminder(){
  const last=data.measures.at(-1)
  $('measure-card').hidden=!selection.read().isToday||!data.tests.date||data.tests.date>day()||
    !!(last&&last.date>day(new Date(),-30))||localStorage.getItem('entreno.medirDesde')>day()
  $('measure-title').textContent=last?'Toca volver a medirte':'Mídete con la cinta'
  $('measure-text').textContent=last?'Tu última medida es del '+fullDate(last.date)+'. Apunta la de hoy para ver qué ha cambiado.':
    'Apunta tu peso, cuello y cintura para ver tu evolución en Progreso.'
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
try{localStorage.removeItem('athlete')}catch{}
try{sessionStorage.removeItem('pending')}catch{}
await safe(async()=>{
  store=await openStore()
  data=await store.read()
  fillForms()
  render()
  const resumed=screen.resume()
  if(resumed) choose(resumed)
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
})()
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>notice('No se pudo activar el modo sin conexión.'))
