import {week} from './plan.js'
import {sessions} from './progression.js'
import {day} from './sleep.js'
import {fullDate} from './days.js'

export const firstOfMonth=(d,offset=0)=>new Date(d.getFullYear(),d.getMonth()+offset,1,12)

export function compliance(data,month,current=day()){
  const first=firstOfMonth(month),end=firstOfMonth(first,1)
  const runs=new Set(data.runs.map(r=>r.date)),strength=new Map()
  let start=data.tests?.date
  for(const date of runs) if(!start||date<start) start=date
  for(const w of sessions(data)){
    const sets=w.exercises.reduce((n,e)=>n+e.sets.filter(s=>!/^warm_?up$/i.test(s.type)).length,0)
    if(!sets) continue
    if(!start||w.date<start) start=w.date
    const entry=strength.get(w.date)??{sets:0,count:0,moved:false}
    entry.sets+=sets
    entry.count++
    const routine=week.findIndex(([name,items])=>items.length&&name===w.title)
    if(routine>=0&&routine!==new Date(w.date+'T12:00:00').getDay()) entry.moved=true
    strength.set(w.date,entry)
  }

  const days=[],until=data.settings?.deloadUntil
  let total=0,sum=0,full=0,partial=0,done=0,planned=0,moved=false
  for(const d=new Date(first);d<end;d.setDate(d.getDate()+1)){
    const date=day(d),i=d.getDay(),run=i===2||i===6
    const light=until>=date&&until<=day(d,6)
    const sets=week[i][1].reduce((n,[,count])=>n+(light?Math.ceil(count*.6):count),0)
    const work=strength.get(date),ran=runs.has(date),active=work||ran
    const cell={date,state:'',mark:'',label:'Pendiente'}
    days.push(cell)
    if(date>current){cell.label='Futuro';continue}
    if(!start||date<start){cell.label='Antes del inicio';continue}
    if(date===current&&!active&&(sets||run)) continue
    done+=work?.count??0
    if(sets) planned++
    if(work&&(!sets||work.count>1||work.moved)) moved=true
    if(!sets&&!run){
      Object.assign(cell,active?{state:'extra',mark:'+',label:'Extra'}:{state:'off',label:'Descanso'})
      continue
    }
    const ratio=sets?Math.min(1,(work?.sets??0)/sets):0
    const score=(ratio+Number(run&&ran))/(Number(!!sets)+Number(run))
    total++
    sum+=score
    if(score===1){
      full++
      Object.assign(cell,{state:'full',mark:'✓',label:'Cumplido'})
    }else if(score>0){
      partial++
      const mark=Math.round(score*100)+'%'
      Object.assign(cell,{state:'part',mark,label:'A medias, '+mark})
    }else if(date<current) Object.assign(cell,{state:'miss',mark:'✕',label:'Sin hacer'})
  }
  const summary=total?Math.round(sum*100/total)+'% · '+full+' de '+total+' días cumplidos · '+partial+' a medias':
    'Aún no hay días que contar este mes.'
  return {days,summary,strengthLine:moved?'Entrenos de fuerza: '+done+' de '+planned+' previstos':''}
}

export function monthCalendar($,add,clear,openDay){
  let selected
  return function render(data,now){
    const first=selected??firstOfMonth(now),current=day(now)
    const {days,summary,strengthLine}=compliance(data,first,current)
    $('month-label').textContent=first.toLocaleDateString('es-ES',{month:'long',year:'numeric'})
    const info=clear('month-summary')
    info.textContent=summary
    if(strengthLine){
      add(info,'br')
      add(info,'span',strengthLine)
    }
    const grid=clear('month-grid')
    days.forEach(({date,state,mark,label},index)=>{
      const button=add(grid,'button',String(index+1),state)
      button.type='button'
      if(!index) button.style.gridColumnStart=String((first.getDay()+6)%7+1)
      add(button,'small',mark)
      button.setAttribute('aria-label',fullDate(date)+', '+label)
      if(date===current) button.setAttribute('aria-current','date')
      button.onclick=()=>openDay(date)
    })
    for(const [id,offset] of [['month-prev',-1],['month-next',1]]){
      $(id).onclick=()=>{
        selected=firstOfMonth(first,offset)
        render(data,new Date())
      }
    }
  }
}
