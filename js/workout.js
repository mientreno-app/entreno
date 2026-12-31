import {adjust,pendingPain,alternatives,repeatedPain,stopForPain} from './adjust.js'
import {fullDate} from './days.js'
import {day} from './sleep.js'
import {library,skills} from './plan.js'
import {history,recommend,recovery} from './progression.js'
import {how,levelHow} from './guide.js'
import {exerciseTools,enableSound,beep} from './tools.js'
import {collect,bestKey,beats,mark} from './stats.js'

export const levelNames={
  planche:['Pies apoyados, hombros hacia delante','Rodillas al pecho','Rodillas separadas del pecho','Piernas abiertas','Piernas juntas y estiradas'],
  front:['Rodillas al pecho','Rodillas separadas del pecho','Una pierna estirada','Piernas abiertas','Piernas juntas y estiradas'],
  muscle:skills.muscle.steps
}
export const displayName=({id,level,name})=>!id?name:skills[id]?skills[id].name+' · '+levelNames[id][level]:library[id].variants[level][0]
const timed=id=>skills[id]?.unit==='s'
const measures=['planche','dip','push','front','muscle','pull','leg','km']
const titles={dip:'Fondos',push:'Flexiones',pull:'Dominadas',leg:'Sentadilla a una pierna',km:'Carrera de 30 minutos'}
const key='entreno.enCurso'
export function record(draft){
  const exercises=[]
  for(const {id,level,rows,name,soft,pain,target} of draft.items){
    const sets=rows.filter(row=>row.ok).map(({value,kg=null},index)=>({
      index,type:'normal',kg,km:null,rpe:null,
      reps:timed(id)?null:value,seconds:timed(id)?value:null
    }))
    if(sets.length||pain) exercises.push({...(soft?{soft,...(id?{target}:{})}:{}),...(pain?{pain}:{}),name:id?library[id].variants[level][0]:name,sets})
  }
  return {id:draft.id,date:draft.date,title:draft.title,exercises,...(draft.effort?{effort:draft.effort}:{}),...(draft.note?{note:draft.note}:{})}
}
export function weightInput(add,parent,value){
  const input=add(parent,'input')
  input.type='number'
  input.min=0
  input.max=500
  input.step='any'
  input.inputMode='decimal'
  input.value=value??''
  return input
}
function prepare(e){
  return {...e,rows:Array.from({length:e.sets},()=>({value:e.target,ok:false}))}
}
export function workoutScreen({$,add,clear,safe,save,getData}){
  const tools=exerciseTools($,()=>draft?.past)
  let bests
  let draft,timer,saving=false
  const screen=$('workout'),next=$('next-exercise'),prev=$('prev-exercise')
  const finish=$('workout-finish'),close=$('workout-close')
  const persist=()=>localStorage.setItem(key,JSON.stringify(draft))
  const discard=()=>localStorage.removeItem(key)
  function show(testing,index,length,id,name,goal,guide){
    screen.hidden=false
    document.querySelector('.tabs').hidden=true
    document.querySelector('main').inert=true
    for(const node of [finish,$('intensity'),$('set-head'),$('add-set'),$('exercise-actions')]) node.hidden=testing
    $('workout-step').textContent=(index+1)+' de '+length
    $('workout-progress').style.width=(index+1)*100/length+'%'
    $('workout-figure').parentElement.toggleAttribute('hidden',!id)
    if(id) $('workout-figure').setAttribute('href','img/ejercicios.svg#'+id)
    $('workout-name').textContent=name
    $('workout-goal').textContent=goal
    $('workout-how').textContent=guide
    prev.textContent=testing?'Saltar':'Anterior'
    prev.disabled=!testing&&!index
    next.textContent=index===length-1?'Terminar':'Siguiente'
    clear('set-rows')
    screen.querySelector('.screen-body').scrollTop=0
    close.focus()
  }
  function hide(){
    clearInterval(timer)
    $('rest').hidden=screen.hidden=true
    tools.wake()
    document.querySelector('.tabs').hidden=false
    document.querySelector('main').inert=false
    draft=null
  }
  function action(fn){
    return safe(async()=>{
      if(saving) return
      saving=true
      screen.inert=true
      try{await fn()}finally{screen.inert=!$('finish-screen').hidden;saving=false}
    })
  }
  function test(){
    const tests=getData().tests
    const index=measures.findIndex(id=>tests[id]==null||skills[id]&&tests[id+'Level']==null)
    if(index<0) return save({tests:{...tests,date:day()}},'Prueba terminada.')
    const id=measures[index],run=id==='km',skill=skills[id]
    const unit=run?'Kilómetros':timed(id)?'Segundos':'Repeticiones'
    show(true,index,measures.length,run?'run':id,skill?.name||titles[id],
      run?'Corre a un ritmo que te permita hablar.':timed(id)?'¿Cuántos segundos aguantas?':'¿Cuántas haces sin perder la postura?',
      (run?'Apunta la distancia que has recorrido.':how[id]+(id==='leg'?' Apunta la pierna más débil.':skill?'':' Hazlo sin ayuda.'))+
      ' Pulsa '+(run?'Terminar':'Siguiente')+' para guardar o Salir para seguir otro día.')
    const box=$('set-rows')
    let select
    if(skill){
      select=add(add(box,'label','Elige la posición o la ayuda que has usado.'),'select')
      levelNames[id].forEach((name,i)=>add(select,'option',name).value=i)
      select.value=tests[id+'Level']??0
    }
    const input=add(add(box,'label',unit),'input')
    input.type='number'
    input.required=true
    input.min=run?'0.01':'0'
    input.step=run?'0.01':'1'
    input.inputMode=run?'decimal':'numeric'
    if(run) input.max=30
    input.value=tests[id]??''
    tools.setup(id,skill?.name||titles[id],skill?.goal,timed(id)?seconds=>{input.value=seconds}:null)
    async function advance(skip){
      if(!skip&&!input.reportValidity()) return
      if(skip&&!confirm('¿Quieres saltar esta prueba? Apuntaré un cero.')) return
      const updated={...tests,[id]:skip?0:input.valueAsNumber}
      if(skill) updated[id+'Level']=skip?0:Number(select.value)
      const done=measures.every(k=>updated[k]!=null&&(!skills[k]||updated[k+'Level']!=null))
      if(done) updated.date=day()
      await save({tests:updated},done?'Prueba terminada. Ya tienes tu rutina.':'')
      if(done) hide()
      else await test()
    }
    prev.onclick=action(()=>advance(true))
    next.onclick=action(()=>advance(false))
    close.onclick=hide
  }
  function stop(){
    clearInterval(timer)
    $('rest').hidden=true
    draft.until=0
    persist()
  }
  function tick(){
    if(!draft?.until) return
    const left=Math.ceil((draft.until-Date.now())/1000)
    if(left<=0){
      if(document.hidden) return
      const recent=Date.now()-draft.until<=3000
      stop()
      if(recent){
        beep(true,true)
        navigator.vibrate?.(200)
      }
      return
    }
    $('rest').hidden=false
    $('rest-time').textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
  }
  function countdown(){
    clearInterval(timer)
    timer=setInterval(tick,500)
    tick()
  }
  document.addEventListener('visibilitychange',tick)
  $('rest-skip').onclick=stop
  function pick(swap){
    const picker=$('picker'),list=clear('picker-list'),form=$('picker-custom')
    const trigger=$(swap?'swap-exercise':'add-exercise')
    function cancel(){
      picker.hidden=true
      screen.inert=false
      trigger.focus()
    }
    function choose(e){
      const {items,index}=draft
      const replace=swap&&!items[index].pain&&!items[index].rows.some(row=>row.ok)
      draft.index=replace?index:index+1
      items.splice(draft.index,replace?1:0,prepare(e))
      stop()
      cancel()
      exercise()
    }
    const now=new Date(draft.date+'T12:00:00'),data=getData(),rest=recovery(data,now)
    for(const id of Object.keys(library)){
      const e={id,...recommend(data,id,3,now,rest)}
      const button=add(add(list,'li'),'button')
      const ns='http://www.w3.org/2000/svg'
      const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
      svg.setAttribute('aria-hidden','true')
      use.setAttribute('href','img/ejercicios.svg#'+id)
      svg.append(use)
      button.append(svg)
      add(button,'span',displayName(e))
      button.onclick=()=>choose(e)
    }
    form.reset()
    const field=form.elements.namedItem('name')
    field.oninput=()=>field.setCustomValidity('')
    field.setCustomValidity('')
    form.onsubmit=event=>{
      event.preventDefault()
      const name=field.value.trim()
      if(!name){
        field.setCustomValidity('Escribe el nombre del ejercicio.')
        return field.reportValidity()
      }
      choose({name,sets:3,target:null,reason:''})
    }
    $('picker-close').onclick=cancel
    picker.onkeydown=event=>{if(event.key==='Escape') cancel()}
    screen.inert=true
    picker.hidden=false
    picker.querySelector('.screen-body').scrollTop=0
    $('picker-close').focus()
  }
  $('swap-exercise').onclick=()=>pick(true)
  $('add-exercise').onclick=()=>pick(false)
  function painDialog(e){
    const panel=$('pain-screen'),zones=$('pain-zones'),result=$('pain-result')
    stop()
    screen.inert=true
    panel.hidden=zones.hidden=false
    result.hidden=true
    $('pain-close').hidden=false
    $('pain-close').focus()
    function back(){
      panel.hidden=true
      screen.inert=false
      exercise()
    }
    $('pain-close').onclick=back
    panel.onkeydown=event=>{if(event.key==='Escape'&&!e.pain) back()}
    for(const button of zones.children) button.onclick=()=>{
      const zone=button.dataset.zone
      stopForPain(e,zone)
      pendingPain(draft,zone,confirm)
      persist()
      zones.hidden=$('pain-close').hidden=true
      result.hidden=false
      const data=getData(),list=clear('pain-list')
      const options=alternatives(e.id,zone)
      $('pain-advice').textContent='Deja este ejercicio. '+
        (repeatedPain(data,draft.date,zone)?'Te ha dolido ahí varios días. Pide a un fisioterapeuta que lo revise. ':'')+
        (options.length?'Prueba otra opción solo si no te duele.':'No tengo alternativas para esa zona.')
      const now=new Date(draft.date+'T12:00:00'),rest=recovery(data,now)
      for(const id of options){
        const alt={id,...recommend(data,id,3,now,rest)}
        add(add(list,'li'),'button',displayName(alt)).onclick=()=>{
          draft.items.splice(++draft.index,0,prepare(alt))
          persist()
          back()
        }
      }
      $('pain-skip').onclick=()=>{
        const last=draft.index===draft.items.length-1
        if(!last) draft.index++
        persist()
        back()
        if(last) finish.onclick()
      }
      $('pain-skip').focus()
    }
  }
  function exercise(){
    const {index,items}=draft,e=items[index],{id,level,target,rows}=e
    const single=['leg','split'].includes(id)||id==='hinge'&&level>=1||id==='curl'&&level===2
    const goal=e.pain?'Ejercicio interrumpido':!id?rows.length+' series de repeticiones':rows.length+' series de '+target+(timed(id)?' segundos':' repeticiones')+(single?' por pierna':'')
    const entries=history(getData(),id,draft.date,e.name)
    const last=entries.findLast(x=>!x.soft&&x.level===level)
    const explain=!e.step&&!e.pain&&(entries.length||e.reason?.includes('dolor')||e.reason?.includes('menos series'))
    const reason=explain?e.reason:''
    show(false,index,items.length,id,displayName(e),goal,[e.warning,levelHow[id]?.[level]??how[id],reason].filter(Boolean).join(' ').trim())
    function intensity(){
      const locked=!id||!!e.pain||!rows.some(r=>!r.ok)
      $('easier').hidden=locked||e.step===-2
      $('harder').hidden=locked||e.step===2
      $('normal').hidden=!e.step||!!e.pain||(!rows.some(r=>!r.ok)&&!e.removed)
      $('pain').hidden=$('add-set').hidden=$('swap-exercise').hidden=!!e.pain
      $('intensity-note').textContent=e.message||''
    }
    function change(direction){
      adjust(draft,index,direction)
      if(direction&&!draft.asked){
        draft.asked=true
        if(confirm('¿Quieres aplicar este cambio también al resto del entreno?')){
          for(let j=items.length-1;j>draft.index;j--) adjust(draft,j,direction)
        }
      }
      persist()
      exercise()
    }
    $('easier').onclick=()=>change(-1)
    $('harder').onclick=()=>change(1)
    $('normal').onclick=()=>change(0)
    $('pain').onclick=()=>painDialog(e)
    intensity()
    $('set-unit').textContent=timed(id)?'Segs':'Reps'
    const controls=[]
    function row(state,i){
      const line=add($('set-rows'),'div',undefined,'set-row')
      add(line,'span',i+1)
      const kg=last?.weights[i]
      add(line,'span',last?.values[i]==null?'—':last.values[i]+(kg==null?'':' x '+String(kg).replace('.',',')+' kg'))
      if(!Object.hasOwn(state,'kg')) state.kg=kg??null
      const weight=weightInput(add,line,state.kg)
      weight.setAttribute('aria-label','Kg de la serie '+(i+1))
      weight.oninput=()=>{
        state.kg=weight.value===''?null:weight.valueAsNumber
        persist()
      }
      const input=add(line,'input')
      input.type='number'
      input.min=timed(id)?0:1
      input.max=86400
      input.required=true
      input.inputMode='numeric'
      input.value=state.value??''
      input.setAttribute('aria-label',(timed(id)?'Segundos':'Repeticiones')+' de la serie '+(i+1))
      const button=add(line,'button','✓')
      button.setAttribute('aria-label','Marcar serie '+(i+1))
      button.disabled=!!e.pain
      function update(){
        line.classList.toggle('ok',state.ok)
        button.setAttribute('aria-pressed',String(state.ok))
        weight.readOnly=input.readOnly=state.ok
      }
      update()
      input.oninput=()=>{
        state.value=input.value===''?null:input.valueAsNumber
        persist()
      }
      button.onclick=()=>{
        if(!state.ok&&(!weight.reportValidity()||!input.reportValidity())) return
        state.kg=weight.value===''?null:weight.valueAsNumber
        state.value=input.valueAsNumber
        state.ok=!state.ok
        update()
        intensity()
        if(state.ok&&!draft.past){
          enableSound()
          draft.until=Date.now()+(library[id]?.rest??90)*1000
          persist()
          countdown()
          const key=bestKey(e)
          if(beats(state,bests.get(key))){
            bests.set(key,{...state})
            $('record-banner').textContent='Nuevo récord: '+mark({...state,unit:timed(id)?'segundos':'repeticiones'})
            $('record-banner').hidden=false
            beep()
            navigator.vibrate?.(80)
          }
        }else stop()
      }
      controls.push({input,button})
    }
    rows.forEach(row)
    tools.setup(id,displayName(e),target,!e.pain&&!draft.past&&timed(id)?seconds=>{
      let i=rows.findIndex(r=>!r.ok)
      if(i<0){
        $('add-set').click()
        i=rows.length-1
      }
      const {input,button}=controls[i]
      input.value=seconds
      input.oninput()
      button.click()
    }:null)
    $('add-set').onclick=()=>{
      if(e.base) e.base.sets++
      rows.push({value:target,ok:false,...(e.step?{original:e.base.target}:{})})
      intensity()
      row(rows.at(-1),rows.length-1)
      persist()
      $('set-rows').lastChild.scrollIntoView({block:'nearest'})
    }
    function move(step){
      draft.index+=step
      persist()
      exercise()
    }
    prev.onclick=()=>move(-1)
    next.onclick=index===items.length-1?finish.onclick:()=>move(1)
  }
  function open(){
    bests=draft.past?new Map():collect(getData()).bests
    for(const item of draft.items) for(const row of item.rows){
      const key=bestKey(item)
      if(row.ok&&beats(row,bests.get(key))) bests.set(key,{...row})
    }
    finish.onclick=action(async()=>{
      const workout=record(draft)
      if(!workout.exercises.length){
        if(!confirm('No has marcado ninguna serie. ¿Quieres salir sin guardar?')) return
      }else{
        stop()
        const panel=$('finish-screen'),field=$('finish-note'),buttons=$('effort').children
        panel.hidden=false
        field.value=draft.note??''
        field.oninput=()=>{draft.note=field.value.trim();persist()}
        function refresh(){
          for(const b of buttons) b.setAttribute('aria-pressed',String(draft.effort===b.dataset.effort))
        }
        for(const b of buttons) b.onclick=()=>{
          draft.effort=draft.effort===b.dataset.effort?undefined:b.dataset.effort
          refresh()
          persist()
        }
        refresh()
        $('finish-back').onclick=()=>{
          panel.hidden=true
          screen.inert=false
          finish.focus()
        }
        $('finish-save').onclick=action(async()=>{
          panel.inert=true
          try{
            await save({workouts:[record(draft)]},'Entreno guardado.')
            discard()
            panel.hidden=true
            hide()
          }finally{panel.inert=false}
        })
        $('finish-back').focus()
        return
      }
      discard()
      hide()
    })
    close.onclick=()=>{
      if(record(draft).exercises.length&&!confirm('¿Salir y descartar lo que has apuntado?')) return
      discard()
      hide()
    }
    exercise()
    if(draft.until) countdown()
  }
  function start(title,plan,date=day()){
    draft={date,past:date<day(),id:'app-'+crypto.randomUUID(),title,index:0,until:0,
      items:plan.map(prepare)}
    persist()
    open()
  }
  function resume(){
    let saved
    try{saved=JSON.parse(localStorage.getItem(key))}catch{return discard()}
    const validItem=e=>e&&Array.isArray(e.rows)&&(e.rows.length||e.pain)&&
      (e.sets==null||Number.isInteger(e.sets)&&e.sets>=0)&&
      e.rows.every(r=>r&&typeof r.ok==='boolean'&&(Number.isFinite(r.value)||r.value===null&&!r.ok))&&
      (e.id?Number.isInteger(e.level)&&library[e.id]?.variants?.[e.level]&&Number.isFinite(e.target):
        typeof e.name==='string'&&e.name.trim())&&
      (e.reason==null||typeof e.reason==='string')
    if(!saved||typeof saved.date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(saved.date)||
      !Number.isFinite(Date.parse(saved.date))||new Date(saved.date).toISOString().slice(0,10)!==saved.date||
      saved.date>day()||typeof saved.id!=='string'||!saved.id.trim()||typeof saved.title!=='string'||
      (saved.until!=null&&!Number.isFinite(saved.until))||
      !Number.isInteger(saved.index)||!Array.isArray(saved.items)||!saved.items[saved.index]||
      !saved.items.every(validItem)||getData().workouts.some(w=>w.id===saved.id)) return discard()
    saved.past=saved.date<day()
    if(!confirm('Tienes un entreno '+(saved.past?'del '+fullDate(saved.date):'de hoy')+' sin terminar. ¿Quieres seguir? Si cancelas, se descartará.')) return discard()
    draft=saved
    if(draft.past) draft.until=0
    open()
    return draft.date
  }
  return {start,test,resume,discard,wake:tools.wake}
}
