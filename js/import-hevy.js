import {day} from './sleep.js'
function rows(text) {
  const result = []
  let row=[], field='', quoted=false
  const s=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')+'\n'
  for(let i=0;i<s.length;i++){
    const c=s[i]
    if(c==='"'){
      if(quoted && s[i+1]==='"'){ field+='"'; i++ }
      else quoted=!quoted
    } else if(!quoted && (c===',' || c==='\n')){
      row.push(field.trim())
      field=''
      if(c==='\n'){
        if(row.some(Boolean)) result.push(row)
        row=[]
      }
    } else field+=c
  }
  if(quoted) throw Error('Hay comillas sin cerrar en el CSV.')
  return result
}
function timestamp(value){
  const m=value.match(/^(\d{1,2}) (\p{L}+) (\d{4}),? (\d{1,2}):(\d\d)(?::(\d\d))?$/u)
  if(m){
    const months=['jan feb mar apr may jun jul aug sep oct nov dec','ene feb mar abr may jun jul ago sep oct nov dic']
    const month=Math.max(...months.map(s=>s.split(' ').indexOf(m[2].slice(0,3).toLowerCase())))
    const d=new Date(+m[3],month,+m[1],+m[4],+m[5],+(m[6]||0))
    if(month>=0 && d.getDate()===+m[1] && d.getHours()===+m[4] && d.getMinutes()===+m[5]) return +d
  } else if(/^\d{4}-\d\d-\d\d[ T]/.test(value) && Number.isFinite(Date.parse(value))) return Date.parse(value)
  throw Error('Fecha de inicio de Hevy no válida.')
}
export function parseHevy(text){
  const [header=[],...body]=rows(text)
  const missing=['title','start_time','exercise_title','set_index','reps'].filter(k=>!header.includes(k))
  if(missing.length) throw Error('Faltan columnas de Hevy, revisa '+missing.join(', ')+'.')
  const groups=new Map()
  for(const row of body){
    if(row.length!==header.length) throw Error('Fila del CSV con un número incorrecto de columnas.')
    const r=Object.fromEntries(header.map((k,i)=>[k,row[i]]))
    const time=timestamp(r.start_time), id='hevy-'+time
    if(!r.exercise_title || !r.set_index) throw Error('Falta el ejercicio o el índice de serie.')
    if(!groups.has(id)) groups.set(id,{id,date:day(time),title:r.title,exercises:[]})
    const {exercises}=groups.get(id)
    let exercise=exercises.find(e=>e.name===r.exercise_title)
    if(!exercise) exercises.push(exercise={name:r.exercise_title,sets:[]})
    function num(k){
      if(!r[k]) return null
      const n=Number(r[k].replace(',','.'))
      if(!Number.isFinite(n)) throw Error('Valor de Hevy incorrecto en '+k+'.')
      return n
    }
    const set={index:num('set_index'),type:r.set_type||'normal',kg:num('weight_kg'),reps:num('reps'),
      km:num('distance_km'),seconds:num('duration_seconds'),rpe:num('rpe')}
    if(!exercise.sets.some(s=>s.index===set.index)) exercise.sets.push(set)
  }
  if(!groups.size) throw Error('El CSV no contiene entrenamientos.')
  return {workouts:[...groups.values()]}
}
