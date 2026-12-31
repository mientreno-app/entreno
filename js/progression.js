import {library,skills,identify,initial} from './plan.js'
import {day,classify} from './sleep.js'
// Conserva las importaciones completas en la copia, pero da prioridad al registro local.
export function sessions(data){
  const exerciseKey=(w,e)=>w.date+':'+(identify(e.name)?.id??'libre:'+e.name.trim().toLowerCase())
  const local=new Set()
  for(const w of data.workouts) if(w.id.startsWith('app-')){
    for(const e of w.exercises) local.add(exerciseKey(w,e))
  }
  return data.workouts.flatMap(w=>{
    if(!w.id.startsWith('hevy-')) return [w]
    const exercises=w.exercises.filter(e=>!local.has(exerciseKey(w,e)))
    return exercises.length?[{...w,exercises}]:[]
  })
}
export function history(data,id,today=day(),name){
  const out=[]
  for(const w of sessions(data)){
    if(w.date>today) continue
    for(const e of w.exercises){
      const match=identify(e.name)
      if(id ? match?.id!==id : !name||e.name!==name) continue
      const sets=e.sets.filter(s=>!['warmup','warm_up'].includes(s.type.toLowerCase()))
      const unit=skills[id]?.unit==='s'?'seconds':'reps'
      const measured=sets.filter(s=>Number.isFinite(s[unit]))
      const values=measured.map(s=>s[unit]),weights=measured.map(s=>s.kg)
      if(values.length) out.push({date:w.date,level:match?.level,values,weights,min:Math.min(...values),best:Math.max(...values)})
    }
  }
  return out
}
export function recovery(data,now=new Date()){
  const nights=new Map(data.nights.map(n=>[n.date,classify(n.hours)]))
  const end=nights.has(day(now))?0:-1
  const recent=[0,1,2].map(i=>nights.get(day(now,end-i)))
  const falling=Object.keys(library).some(id=>{
    const a=history(data,id,day(now)).filter(x=>x.date>=day(now,-28)).slice(-3)
    return a.length===3&&a.every(x=>x.level===a[0].level)&&a[0].best>a[1].best&&a[1].best>a[2].best
  })
  const reason=recent.every(q=>q==='mala')?'Tres noches malas seguidas':falling?'Las marcas han bajado en dos sesiones consecutivas':''
  return {reason,good:!reason&&recent.every(q=>q==='buena')}
}
export function recommend(data,id,sets,now=new Date(),rest=recovery(data,now)){
  const {variants,range:[lo,hi]}=library[id]
  const entries=history(data,id,day(now)).filter(x=>!data.tests.date||x.date>=data.tests.date)
  const last=entries.at(-1)
  let level=last?.level??initial(id,data.tests),target=lo
  let reason=last?'Intenta completar todas las series.':'Empieza con pocas repeticiones y cuida la postura.'
  if(rest.reason){
    sets=Math.ceil(sets*0.6)
    reason=rest.reason+'. Hoy harás menos series. Para antes de agotarte.'
  }else if(last){
    const same=entries.slice(-3).filter(x=>x.level===level&&x.date>=day(now,-28))
    const needed=skills[id]?3:sets
    const previous=entries.slice(0,-1).findLast(x=>x.level===level)
    const lighter=last.weights.some((kg,i)=>(kg??0)<(previous?.weights[i]??0))
    if(last.values.length>=needed && last.min>=hi && lighter){
      target=hi
      reason='Has usado menos peso. Repite las series con el peso anterior antes de subir de nivel.'
    }else if(last.values.length>=needed && last.min>=hi){
      if(level<variants.length-1){
        level++
        reason='Has completado el máximo en todas las series. Prueba el siguiente nivel.'
      }else{
        target=hi
        reason='Ya dominas el último nivel. Mantén la técnica.'
      }
    }else{
      target=Math.min(hi,Math.max(lo,last.min+1))
      reason=last.min>=hi?'Completa todas las series antes de avanzar.':'Intenta sumar una repetición o un segundo a tu serie más corta.'
      if(!skills[id]&&rest.good&&same.length===3&&new Set(same.map(x=>x.date)).size===3&&
        same.every(x=>x.min===last.min&&x.min>=lo&&x.min<hi&&x.values.length===sets&&x.best===last.best)){
        sets++
        reason='Tres sesiones sin mejora y tres noches buenas. Prueba una serie más.'
      }
    }
  }
  return {level,sets,target,reason,name:variants[level][0]}
}
export function longRun(data,now=new Date()){
  const recent=data.runs.filter(r=>r.date>=day(now,-7)&&r.date<day(now))
  const baseline=Math.max(data.tests.km||0,...data.runs.filter(r=>r.date>=day(now,-14)&&r.date<day(now)).map(r=>r.km))
  const longest=Math.max(0,...recent.map(r=>r.km))
  const previous=Math.min(10,baseline)
  const rest=recovery(data,now)
  if(rest.reason) return {km:previous*0.8,reason:rest.reason+'. Acorta la salida.'}
  if(!recent.length||longest<previous||!rest.good||previous>=10) return {km:previous,reason:'Mantén una distancia conocida hasta recuperar bien. El objetivo son 10 km suaves.'}
  return {km:Math.min(10,previous*1.05),reason:'Tras tres noches buenas, añade hasta un 5 % a la salida más larga de los últimos siete días si fue cómoda.'}
}
export function volume(data,now=new Date()){
  const totals={}
  for(const id of Object.keys(library)){
    if(skills[id]) continue
    const n=history(data,id,day(now)).filter(x=>x.date>=day(now,-6)).reduce((a,x)=>a+x.values.length,0)
    for(const m of library[id].muscles) totals[m]=(totals[m]||0)+n
  }
  return totals
}
export function summary(data,now=new Date()){
  const weeks=data.settings.weeks
  const within=x=>x.date>=day(now,1-7*weeks)&&x.date<=day(now)
  const runs=data.runs.filter(within), nights=data.nights.filter(within)
  const lines=['Bloque de '+weeks+' semanas. Prioridad de fuerza y músculo.',
    sessions(data).filter(within).length+' entrenamientos de fuerza.',
    runs.length+' carreras, '+runs.reduce((a,r)=>a+r.km,0).toFixed(1)+' km.',
    nights.length+' noches registradas, '+nights.filter(n=>classify(n.hours)==='mala').length+' malas.']
  for(const [id,e] of Object.entries(library)){
    const entries=history(data,id,day(now)).filter(within)
    const mark=x=>e.variants[x.level][0]+' '+x.best+' '+(skills[id]?.unit||'rep')
    if(entries.length) lines.push(mark(entries[0])+' → '+mark(entries.at(-1)))
  }
  return lines.join('\n')
}
