import {library,skills} from './plan.js'
import {day} from './sleep.js'

export const zones={muneca:'muñeca',codo:'codo',hombro:'hombro',espalda:'espalda',pierna:'rodilla o cadera',otra:'otra zona'}
const upper=['muneca','codo','hombro','espalda']
const lower=['pierna','espalda']
const loads={
  push:[...upper,'pierna'],dip:upper,pike:[...upper,'pierna'],pull:upper,row:[...upper,'pierna'],
  leg:[...lower,'muneca','codo','hombro'],split:lower,curl:[...lower,'hombro'],
  hinge:[...lower,'muneca','codo','hombro'],abs:[...upper,'pierna'],
  planche:[...upper,'pierna'],front:[...upper,'pierna'],muscle:upper
}
export function pendingPain(draft,zone,ask){
  if(zone==='otra') return
  const affected=draft.items.filter(e=>loads[e.id]?.includes(zone)&&!e.pain&&e.rows.length&&!e.rows.some(r=>r.ok))
  if(!affected.length) return
  const current=draft.items[draft.index]
  if(ask('¿Quitar los ejercicios pendientes que cargan la zona de '+zones[zone]+'? '+affected.map(e=>library[e.id].variants[e.level][0]).join(', '))){
    draft.items=draft.items.filter(e=>!affected.includes(e))
    draft.index=draft.items.indexOf(current)
  }else for(const e of affected) e.warning='Este ejercicio carga la zona de '+zones[zone]+'. Si te duele, para.'
}
export function alternatives(id,zone){
  if(zone==='otra'||!Object.hasOwn(zones,zone)) return []
  return Object.keys(library).filter(key=>key!==id&&loads[key]&&!loads[key].includes(zone))
}
export function repeatedPain(data,date,zone){
  const start=day(new Date(date+'T12:00:00'),-13)
  return data.workouts.some(w=>w.date>=start&&w.date<date&&w.exercises.some(e=>e.pain===zone))
}
export function stopForPain(e,zone){
  e.pain=zone
  e.soft=true
  e.rows=e.rows.filter(r=>r.ok)
  e.sets=e.rows.length
  e.message='Has parado por dolor en '+zones[zone]+'.'
}

// El bloque ya hecho conserva su variante. Solo el bloque pendiente sigue ajustándose.
export function adjust(draft,index,direction){
  const e=draft.items[index]
  if(!e.id||e.pain||(!e.rows.some(r=>!r.ok)&&(direction||!e.removed))) return
  const base=e.base??={level:e.level,target:e.target,sets:e.rows.length}
  const step=direction&&Math.sign(e.step)===direction?e.step+direction:direction
  if(Math.abs(step)>2) return
  const timed=skills[e.id]?.unit==='s'
  const delta=step<0?-2:step>0?(timed?2:1):0
  let level=base.level,count=base.sets,target=Math.max(1,base.target+delta)
  if(step===-2){
    if(level>0) level--
    else count=Math.max(1,count-1)
  }
  if(step===2){
    if(skills[e.id]) target+=delta
    else if(level+1<library[e.id].variants.length) level++
    else count++
  }
  if(step<0) e.soft=true
  const done=e.rows.filter(r=>r.ok)
  const changed=level!==e.level
  if(changed&&done.length){
    const fixed={...e,rows:done,sets:done.length,message:'Series ya hechas con esta variante.'}
    delete fixed.base
    delete fixed.removed
    delete fixed.step
    draft.items.splice(index,0,fixed)
    if(draft.index>=index) draft.index++
    base.sets=Math.max(0,base.sets-done.length)
    count-=done.length
    e.rows=e.rows.filter(r=>!r.ok)
  }
  if(!step) delete e.soft
  count=Math.max(count,e.rows.filter(r=>r.ok).length)
  while(e.rows.length>count) e.removed=e.rows.splice(e.rows.findLastIndex(r=>!r.ok),1)[0]
  while(e.rows.length<count){
    e.rows.push(e.removed??{ok:false,value:base.target})
    delete e.removed
  }
  for(const row of e.rows) if(!row.ok){
    if(!Object.hasOwn(row,'original')) row.original=row.value
    row.value=step?target:row.original
    if(!step) delete row.original
    if(changed){
      if(!Object.hasOwn(row,'originalKg')) row.originalKg=row.kg??null
      row.kg=level===base.level?row.originalKg:null
      if(level===base.level) delete row.originalKg
    }
  }
  const pending=e.rows.filter(r=>!r.ok).length
  const extra=count-base.sets
  const prefix=changed?'Cambio de variante. ':extra>0?'Una serie más. ':extra<0?'Una serie menos. ':''
  const message=!step?'Has vuelto al plan inicial.':!pending?'Has quitado la última serie pendiente.':
    prefix+pending+(pending===1?' serie pendiente de ':' series pendientes de ')+target+(timed?' segundos.':' repeticiones.')
  Object.assign(e,{step,level,target,sets:count,message})
}
