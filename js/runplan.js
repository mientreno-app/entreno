import {effectiveGoal} from './body.js'
import {recovery} from './progression.js'
import {day} from './sleep.js'

const monday=date=>{
  const d=new Date(date+'T12:00:00')
  return day(d,-((d.getDay()+6)%7))
}
const weeks=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/604800000)
const round=n=>Math.max(0.1,Math.round(n*10)/10)
export const easyRun=i=>i===2||i===5?'25–35 min a ritmo de conversación'+(i===5?' (opcional)':''):''

export function runPlan(data,now=new Date()){
  const today=day(now),start=monday(today)
  const tests=data.tests?.date>today?{}:data.tests??{}
  const runs=data.runs.filter(r=>r.date<=today).sort((a,b)=>a.date.localeCompare(b.date))
  const origin=monday(tests.date??runs[0]?.date??today)
  const weekAt=date=>Math.max(1,1+weeks(date,origin))
  const weekly=new Map(),pain=new Map()
  const limits=new Map()
  let phase=10,limit=10
  for(const r of runs){
    const key=monday(r.date),prev=weekly.get(key)
    if(!prev) limits.set(key,phase)
    if(r.feel==='comoda'){
      if(phase===10&&r.km>=10) phase=21.1
      else if(phase===21.1&&r.km>=21.1) phase=42.2
    }
    // El logro se ve hoy, pero la nueva distancia se prescribe desde el lunes.
    if(key<start) limit=phase
    if(r.feel==='dolor') pain.set(key,Math.min(pain.get(key)??Infinity,r.km))
    if(!prev||r.km>prev.km||r.km===prev.km&&r.feel==='dura') weekly.set(key,r)
  }

  // Una sola tirada por semana. Reconstruye su objetivo para saber si se completó.
  const increase=effectiveGoal(data)==='perder'?0.05:0.1
  const recent=[]
  function goal(date){
    const last=recent.at(-1),week=weekAt(date)
    const gap=last?weeks(date,last.date):weeks(date,origin)
    const test=tests.km||0
    if(!last&&(!test||gap<=1)) return {km:test,reason:''}
    if(gap>1){
      const base=gap<=3?last?.km??test:Math.min(last?.km??test,test||3)
      const factor=Math.min(gap===2?0.8:0.65,last?.pain?0.7:1,week%4===0?0.75:1)
      return {km:round(base*factor),reason:'Tras la pausa, vuelve con una salida más corta.'+
        (last?.pain?' Si te duele al correr, para.':'')}
    }
    if(last.pain) return {km:round(last.km*0.7),reason:'Reduce la distancia. Si te duele al correr, para.'}
    if(week%4===0) return {km:round(last.km*0.75),reason:'Esta semana haz una tirada más corta.'}
    if(last.hard||!last.completed) return {km:last.km,reason:'Repite una distancia que ya has hecho.'}
    return {km:Math.floor((last.km+Math.min(last.km*increase,last.km<10?1:2))*10+1e-8)/10,
      reason:'Si vas cómodo, alarga un poco la salida.'}
  }
  for(const [date,r] of weekly){
    if(date===start) break
    const target=Math.min(limits.get(date),goal(date).km)
    while(recent.length&&weeks(date,recent[0].date)>=3) recent.shift()
    recent.push({date,km:Math.min(r.km,target||limits.get(date),pain.get(date)??Infinity),
      hard:r.feel==='dura',pain:pain.has(date),completed:r.km>=target})
  }
  let {km,reason}=goal(start)
  km=Math.min(limit,km)
  if(pain.has(start)){
    km=round(Math.min(km||Infinity,pain.get(start))*0.7)
    reason='Si te duele al correr, para.'
  }
  const rest=recovery({workouts:[],nights:[],...data},now)
  if(rest.reason&&km){
    km=round(Math.min(km,recent.at(-1)?.km??km)*0.8)
    reason=rest.reason+'. Acorta la salida.'+(reason.includes('para.')?' Si te duele al correr, para.':'')
  }
  return {phase,week:weekAt(start),km,reason}
}
