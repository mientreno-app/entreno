import {day} from './sleep.js'

// Las fechas del calendario se interpretan a mediodía local, incluso al cambiar de hora.
const noon=date=>new Date(date+'T12:00:00')
export const shiftWeek=(date,n)=>day(noon(date),7*n)
export const fullDate=date=>noon(date).toLocaleDateString('es-ES',{dateStyle:'full'})
const short=date=>noon(date).toLocaleDateString('es-ES',{day:'numeric',month:'short'})

export function calendar(){
  let selected=null
  return {
    select(date,current=day()){ selected=date===current?null:date },
    read(current=day()){
      if(selected===current) selected=null
      const date=selected??current,d=noon(date),weekday=d.getDay()
      const days=Array.from({length:7},(_,j)=>day(d,j-(weekday+6)%7))
      const name=d.toLocaleDateString('es-ES',{weekday:'long'})
      const title=date===current?'Hoy':date===day(noon(current),-1)?'Ayer':
        date===day(noon(current),1)?'Mañana':name[0].toUpperCase()+name.slice(1)+' '+d.getDate()
      return {date,weekday,days,title,isToday:date===current,future:date>current,
        label:short(days[0])+' – '+short(days[6])}
    }
  }
}

export function series(sets){
  const groups=[]
  for(const {kg,reps,seconds} of sets){
    const timed=seconds!=null&&!reps
    const suffix=(timed?' segundos':' reps')+(kg?' con '+kg.toLocaleString('es-ES')+' kg':'')
    if(groups.at(-1)?.suffix!==suffix) groups.push({suffix,values:[]})
    groups.at(-1).values.push((timed?seconds:reps)?.toLocaleString('es-ES')??'—')
  }
  return groups.map(g=>g.values.join(', ')+g.suffix).join(' · ')
}
