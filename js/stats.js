import {estimate} from './body.js'
import {identify,library,skills} from './plan.js'
import {sessions} from './progression.js'
import {day} from './sleep.js'

const fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:3})
const weight=p=>p.kg==null?'':' con '+fmt(p.kg)+' kg'
export const mark=p=>fmt(p.value)+' '+p.unit+weight(p)
export function beats(point,best){
  const kg=point.kg??0,old=best?.kg??0
  return !!best&&point.value>=best.value&&kg>=old&&(point.value>best.value||kg>old)
}
function better(a,b){
  return !b||a.value>b.value||a.value===b.value&&(a.kg??0)>(b.kg??0)
}
export function collect(data){
  const charts=new Map(),records=[],bests=new Map()
  const weeks=new Map()
  let longest=0
  for(const {date,km} of data.runs){
    const d=new Date(date+'T12:00:00')
    const monday=day(d,-((d.getDay()+6)%7))
    weeks.set(monday,(weeks.get(monday)??0)+km)
    if(longest&&km>longest) records.push({date,name:'Carrera más larga',value:km,unit:'km'})
    longest=Math.max(longest,km)
  }
  charts.set('km',{name:'Kilómetros por semana',unit:'km',points:Array.from(weeks,([date,value])=>({date,value}))})
  charts.set('sleep',{name:'Horas de sueño',unit:'horas',points:data.nights.map(n=>({date:n.date,value:n.hours}))})
  if(data.measures?.length){
    for(const [key,name,unit] of [['fat','Grasa estimada','%'],['waist','Cintura','cm'],['weight','Peso','kg']]){
      const points=data.measures.map(row=>({date:row.date,value:key==='fat'?Math.round(estimate(row,data.profile.height).fat*10)/10:row[key]}))
      charts.set(key,{name,unit,points})
    }
  }
  for(const w of sessions(data)){
    const current=new Map()
    for(const e of w.exercises){
      const {id,level}=identify(e.name)??{}
      const name=id?library[id].variants[level][0]:e.name
      for(const s of e.sets){
        if(['warmup','warm_up'].includes(s.type.toLowerCase())) continue
        const seconds=skills[id]?.unit==='s'||(!id&&s.reps==null&&s.seconds!=null)
        const value=seconds?s.seconds:s.reps
        if(value==null) continue
        const unit=seconds?'segundos':'repeticiones'
        const key=id??'libre:'+unit+':'+name
        const p={date:w.date,value,kg:s.kg,unit,name,level}
        if(!charts.has(key)) charts.set(key,{levels:new Map()})
        const chart=charts.get(key)
        if(!chart.levels.has(level)) chart.levels.set(level,new Map())
        const days=chart.levels.get(level)
        if(better(p,days.get(w.date))) days.set(w.date,p)
        Object.assign(chart,{name,unit,level})
        const group=key+'|'+level
        const best=bests.get(group)
        if(beats(p,best)&&(!current.has(group)||beats(p,current.get(group)))) current.set(group,p)
        else if(!best&&better(p,current.get(group))) current.set(group,p)
      }
    }
    for(const [key,p] of current){
      if(bests.has(key)) records.push(p)
      bests.set(key,p)
    }
  }
  for(const chart of charts.values()) if(chart.levels){
    chart.points=[...chart.levels.get(chart.level).values()]
    chart.filtered=chart.levels.size>1
  }
  return {charts,records:records.reverse().sort((a,b)=>b.date.localeCompare(a.date)),bests}
}
export function bestKey({id,name,level}){
  return (id??'libre:repeticiones:'+name)+'|'+level
}
export function renderStats(data,$,add,clear){
  const {charts,records}=collect(data)
  const list=clear('record-list')
  if(!records.length) add(list,'li','Cuando superes una marca anterior, la verás aquí.')
  for(const p of records.slice(0,12)){
    const item=add(list,'li')
    add(add(item,'div',p.name+' · '+mark(p)),'span',p.date.split('-').reverse().join('/'))
  }
  const pick=$('chart-pick'),selected=pick.value
  clear('chart-pick')
  for(const [key,c] of charts) add(pick,'option',c.name).value=key
  if(charts.has(selected)) pick.value=selected
  pick.onchange=()=>{
    const {name,unit,points,filtered}=charts.get(pick.value)
    const box=clear('chart'),note=$('chart-note')
    const first=points[0],last=points.at(-1)
    const period=pick.value==='km'?'otra semana':pick.value==='sleep'?'otra noche':'otro día'
    const prefix=filtered?'Solo se muestra el último nivel ('+name+'). ':''
    if(!first){
      note.textContent=pick.value==='km'?'Apunta una carrera para ver los kilómetros.':'Apunta una noche para ver cuánto has dormido.'
      return
    }
    const weights=points.some(p=>p.kg!=null)
    const label=p=>fmt(p.value)+' '+unit+weight(p)
    note.textContent=prefix+(points.length===1?label(first)+'. Añade datos de '+period+' para ver el cambio.':
      'De '+(weights?label(first):fmt(first.value))+' a '+label(last)+'.')
    function svg(parent,tag,attrs,text){
      const node=document.createElementNS('http://www.w3.org/2000/svg',tag)
      for(const [key,value] of Object.entries(attrs)) node.setAttribute(key,value)
      if(text!=null) node.textContent=text
      parent.append(node)
      return node
    }
    const root=svg(box,'svg',{viewBox:'0 0 320 180',role:'img','aria-label':name+'. '+note.textContent})
    const max=points.reduce((m,p)=>Math.max(m,p.value),1)
    for(const v of [0,max/2,max]){
      const y=145-125*v/max
      svg(root,'line',{class:'gridline',x1:50,x2:300,y1:y,y2:y})
      svg(root,'text',{x:45,y:y+4,'text-anchor':'end'},fmt(v))
    }
    const span=Date.parse(last.date)-Date.parse(first.date)
    const coords=points.map(p=>[span?50+250*(Date.parse(p.date)-Date.parse(first.date))/span:175,145-125*p.value/max])
    svg(root,'polyline',{class:'series',points:coords.join(' ')})
    coords.forEach(([cx,cy],i)=>{
      const p=points[i]
      svg(svg(root,'circle',{class:'point',cx,cy,r:3}),'title',{},p.date+' · '+label(p))
      if(!i||i===points.length-1) svg(root,'text',{x:cx,y:167,'text-anchor':'middle'},p.date.slice(5).split('-').reverse().join('/'))
    })
  }
  pick.onchange()
}
