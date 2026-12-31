export const labels = {
  mala: 'Mala cantidad de sueño', buena: 'Buena cantidad de sueño',
  desmedida: 'Cantidad desmedida de sueño', 'sin dato': 'Sin dato'
}
export function classify(hours) {
  return !Number.isFinite(hours) ? 'sin dato' : hours < 7 ? 'mala' : hours <= 10 ? 'buena' : 'desmedida'
}
export function day(value = new Date(), offset = 0) {
  const d = new Date(value)
  d.setDate(d.getDate() + offset)
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-')
}
export function instant(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(s) ||
      !Number.isFinite(Date.parse(s)) || new Date(s.slice(0,10)).toISOString().slice(0,10)!==s.slice(0,10))
    throw Error('Usa fechas ISO 8601 con zona horaria.')
  return Date.parse(s)
}
export function buildNights(samples) {
  const sessions = []
  const intervals = samples.map(({start,end,state}) => {
    const a = instant(start), b = instant(end)
    if (b<=a || b-a>86400000) throw Error('Revisa la duración de la muestra de sueño.')
    if (['inBed','awake','nap'].includes(state)) return null
    if (!['asleep','asleepUnspecified','core','deep','rem','asleepCore','asleepDeep','asleepREM'].includes(state))
      throw Error('Estado de sueño desconocido. Revisa el Atajo.')
    return [a,b]
  }).filter(Boolean).sort((a,b)=>a[0]-b[0])
  for (const [a,b] of intervals) {
    const last = sessions.at(-1)
    if (!last || a-last.end>90*60000) sessions.push({start:a,end:b,ms:b-a})
    else {
      last.ms += Math.max(0,b-Math.max(a,last.end))
      last.end = Math.max(last.end,b)
    }
  }
  const nights = new Map()
  for (const {start,end,ms} of sessions) {
    const date = day(end), hours = ms/3600000
    if (day(start)===date && new Date(start).getHours()>=8) continue
    if (hours>(nights.get(date)?.hours ?? 0)) nights.set(date,{date,hours})
  }
  return [...nights.values()]
}
