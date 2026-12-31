import {day} from './sleep.js'
import {library,skills} from './plan.js'
import {history} from './progression.js'
import {how} from './guide.js'

export const levelNames={
  planche:['Pies apoyados, hombros hacia delante','Rodillas al pecho','Rodillas separadas del pecho','Piernas abiertas','Piernas juntas y estiradas'],
  front:['Rodillas al pecho','Rodillas separadas del pecho','Una pierna estirada','Piernas abiertas','Piernas juntas y estiradas'],
  muscle:skills.muscle.steps
}
export const displayName=({id,level})=>skills[id]?skills[id].name+' · '+levelNames[id][level]:library[id].variants[level][0]
const timed=id=>skills[id]?.unit==='s'
const measures=['planche','dip','push','front','muscle','pull','leg','km']
const titles={dip:'Fondos',push:'Flexiones',pull:'Dominadas',leg:'Sentadilla a una pierna',km:'Carrera de 30 minutos'}
const key='entreno.enCurso'
export function record(draft){
  const exercises=[]
  for(const {id,level,rows} of draft.items){
    const sets=rows.filter(row=>row.ok).map(({value},index)=>({
      index,type:'normal',kg:null,km:null,rpe:null,
      reps:timed(id)?null:value,seconds:timed(id)?value:null
    }))
    if(sets.length) exercises.push({name:library[id].variants[level][0],sets})
  }
  return {id:draft.id,date:draft.date,title:draft.title,exercises}
}
export function workoutScreen({$,add,clear,safe,save,getData}){
  let draft,timer,saving=false
  const screen=$('workout'),next=$('next-exercise'),prev=$('prev-exercise')
  const finish=$('workout-finish'),close=$('workout-close')
  const persist=()=>localStorage.setItem(key,JSON.stringify(draft))
  const discard=()=>localStorage.removeItem(key)
  function show(testing,index,length,id,name,goal,guide){
    screen.hidden=false
    document.querySelector('.tabs').hidden=true
    document.querySelector('main').inert=true
    for(const node of [finish,$('set-head'),$('add-set')]) node.hidden=testing
    $('workout-step').textContent=(index+1)+' de '+length
    $('workout-progress').style.width=(index+1)*100/length+'%'
    $('workout-figure').setAttribute('href','img/ejercicios.svg#'+id)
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
    document.querySelector('.tabs').hidden=false
    document.querySelector('main').inert=false
    draft=null
  }
  function action(fn){
    return safe(async()=>{
      if(saving) return
      saving=true
      screen.inert=true
      try{await fn()}finally{screen.inert=false;saving=false}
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
      stop()
      navigator.vibrate?.(200)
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
  function exercise(){
    const {index,items}=draft,e=items[index],{id,level,target,rows}=e
    const single=['leg','split'].includes(id)||id==='hinge'&&level===1||id==='curl'&&level===2
    const goal=e.sets+' series de '+target+(timed(id)?' segundos':' repeticiones')+(single?' por pierna':'')
    const entries=history(getData(),id)
    const last=entries.findLast(x=>x.level===level)
    const reason=entries.length||e.reason.includes('menos series')?e.reason:''
    show(false,index,items.length,id,displayName(e),goal,[how[id],reason].join(' ').trim())
    $('set-unit').textContent=timed(id)?'Segs':'Reps'
    function row(state,i){
      const line=add($('set-rows'),'div',undefined,'set-row')
      add(line,'span',i+1)
      add(line,'span',last?.values[i]??'—')
      const input=add(line,'input')
      input.type='number'
      input.min=1
      input.max=86400
      input.required=true
      input.inputMode='numeric'
      input.value=state.value??''
      input.setAttribute('aria-label',(timed(id)?'Segundos':'Repeticiones')+' de la serie '+(i+1))
      const button=add(line,'button','✓')
      button.setAttribute('aria-label','Marcar serie '+(i+1))
      function update(){
        line.classList.toggle('ok',state.ok)
        button.setAttribute('aria-pressed',String(state.ok))
        input.readOnly=state.ok
      }
      update()
      input.oninput=()=>{
        state.value=input.value===''?null:input.valueAsNumber
        persist()
      }
      button.onclick=()=>{
        if(!state.ok&&!input.reportValidity()) return
        state.value=input.valueAsNumber
        state.ok=!state.ok
        update()
        if(state.ok){
          draft.until=Date.now()+library[id].rest*1000
          persist()
          countdown()
        }else stop()
      }
    }
    rows.forEach(row)
    $('add-set').onclick=()=>{
      rows.push({value:target,ok:false})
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
    finish.onclick=action(async()=>{
      const workout=record(draft)
      if(!workout.exercises.length){
        if(!confirm('No has marcado ninguna serie. ¿Quieres salir sin guardar?')) return
      }else await save({workouts:[workout]},'Entreno guardado.')
      discard()
      hide()
    })
    close.onclick=()=>{
      if(record(draft).exercises.length&&!confirm('¿Salir y descartar las series marcadas?')) return
      discard()
      hide()
    }
    exercise()
    if(draft.until) countdown()
  }
  function start(title,plan){
    draft={date:day(),id:'app-'+crypto.randomUUID(),title,index:0,until:0,
      items:plan.map(e=>({...e,rows:Array.from({length:e.sets},()=>({value:e.target,ok:false}))}))}
    persist()
    open()
  }
  function resume(){
    let saved
    try{saved=JSON.parse(localStorage.getItem(key))}catch{return discard()}
    if(!saved) return
    if(saved.date!==day()||!getData().tests.date||!saved.items?.[saved.index]||
      getData().workouts.some(w=>w.id===saved.id)||!confirm('Tienes un entreno de hoy sin terminar. ¿Quieres seguir?')) return discard()
    draft=saved
    open()
  }
  return {start,test,resume,discard}
}
