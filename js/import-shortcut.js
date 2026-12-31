import {buildNights, day, instant} from './sleep.js'
export function parseShortcut(input) {
  const data = typeof input==='string' ? JSON.parse(input) : input
  if (!Array.isArray(data?.sleep) || !Array.isArray(data.runs))
    throw Error('El archivo del Atajo debe incluir las listas sleep y runs.')
  return {nights:buildNights(data.sleep),runs:data.runs.map(({start,km,minutes,hr=null})=>{
    const time = instant(start)
    if (![km,minutes].every(n=>Number.isFinite(n)&&n>0) || (hr!==null && !(Number.isFinite(hr)&&hr>0)))
      throw Error('Revisa los km, minutos y pulsaciones de la carrera. Usa números.')
    return {id:'run-'+time,date:day(time),km,minutes,hr}
  })}
}
