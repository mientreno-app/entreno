import {estimate} from './body.js'
const empty=()=>({version:1,protectedHevy:[],workouts:[],runs:[],nights:[],measures:[],profile:{},tests:{},settings:{weeks:5,goal:'auto'}})
const number=Number.isFinite
const between=(a,b)=>n=>number(n)&&n>=a&&n<=b
const optional=f=>v=>v===null||f(v)
const string=v=>typeof v==='string' && v.trim().length>0
const date=v=>typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) && number(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
const array=f=>v=>Array.isArray(v)&&v.every(f)
const shape=(schema,partial=false)=>v=>v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).every(k=>Object.hasOwn(schema,k)) &&
  Object.entries(schema).every(([k,f])=>partial&&!Object.hasOwn(v,k)||f(v[k]))
const count=n=>Number.isInteger(n)&&n>=0
const set=shape({index:count,type:string,kg:optional(number),reps:optional(count),seconds:optional(between(0,86400)),
  km:optional(between(0,1000)),rpe:optional(between(0,10))})
const absent=f=>v=>v===undefined||f(v)
const choice=(...values)=>absent(v=>values.includes(v))
const exercise=shape({name:string,sets:array(set),target:absent(between(0,86400)),soft:absent(v=>typeof v==='boolean'),
  pain:choice('muneca','codo','hombro','espalda','pierna','otra')})
const schemas={
  measures:shape({date,weight:between(30,250),neck:between(20,70),waist:between(40,200)}),
  workouts:shape({id:string,date,title:v=>typeof v==='string',exercises:array(exercise),
    effort:choice('facil','justo','duro'),note:absent(v=>typeof v==='string'&&v.length<=300)}),
  nights:shape({date,hours:between(0,24)}),
  runs:shape({date,id:string,km:between(0.001,1000),minutes:between(0.01,10000),feel:choice('comoda','dura','dolor'),hr:optional(between(1,300))})
}
const level=n=>count(n)&&n<=4
const marks={push:count,pull:count,dip:count,leg:count,planche:count,front:count,muscle:count,
  km:between(0,30),plancheLevel:level,frontLevel:level,muscleLevel:level}
const complete=shape({date,...marks}), partial=shape(marks,true)
const valid=shape({version:v=>v===1,
  protectedHevy:v=>array(id=>string(id)&&/^hevy--?\d+$/.test(id))(v)&&new Set(v).size===v.length,
  ...Object.fromEntries(Object.entries(schemas).map(([k,f])=>[k,array(f)])),
  profile:shape({age:between(12,100),height:between(120,230),weight:between(30,250)},true),
  tests:v=>partial(v)||complete(v),
  settings:shape({goal:choice('auto','perder','ganar','ambas'),deloadUntil:absent(date),deloadDismissed:absent(date),weeks:n=>Number.isInteger(n)&&between(4,6)(n)})})
const key=(k,r)=>k==='nights'||k==='measures'?r.date:r.id
function check(data){
  if(data && typeof data==='object' && !Array.isArray(data)) data={protectedHevy:[],measures:[],...data}
  if(!valid(data) || Object.keys(schemas).some(k=>new Set(data[k].map(r=>key(k,r))).size!==data[k].length))
    throw Error('Datos no válidos. Comprueba el formato, los valores y la versión de la copia.')
  if(data.measures.length&&!data.profile.age) throw Error('Indica tu edad para guardar las medidas.')
  for(const row of data.measures) estimate(row,data.profile.height)
  return {...data,settings:{goal:'auto',...data.settings}}
}
export function merge(current,patch){
  const next={...current,...patch}
  const locked=new Set(current.protectedHevy)
  for(const k of Object.keys(schemas)){
    if(!Object.hasOwn(patch,k)) continue
    const incoming=k==='workouts'?patch[k].filter(w=>!locked.has(w.id)):patch[k]
    const map=new Map([...current[k],...incoming].map(r=>[key(k,r),r]))
    next[k]=[...map.values()].sort((a,b)=>a.date.localeCompare(b.date))
  }
  return check(next)
}
export function backup(data){
  const fields=Object.keys(empty()).filter(k=>Object.hasOwn(data,k))
  return JSON.stringify(check(Object.fromEntries(fields.map(k=>[k,data[k]]))),null,2)
}
export function restore(text){
  return merge(empty(),check(JSON.parse(text)))
}
export async function openStore(factory=globalThis.indexedDB){
  let db, memory=empty()
  if(factory) db=await new Promise((resolve,reject)=>{
    const req=factory.open('entreno',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('local')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  function transact(update){
    if(!db){
      if(update) memory=structuredClone(update(memory))
      return Promise.resolve(structuredClone(memory))
    }
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('local',update?'readwrite':'readonly')
      const table=tx.objectStore('local'), req=table.get('data')
      let data
      req.onsuccess=()=>{
        try{
          data=check(req.result??empty())
          if(update) table.put(data=update(data),'data')
        }catch(e){reject(e);tx.abort()}
      }
      tx.oncomplete=()=>resolve(data)
      tx.onabort=()=>reject(tx.error)
    })
  }
  function changeWorkout(id,replacement=null){
    return transact(data=>{
      if(!data.workouts.some(w=>w.id===id)||replacement&&replacement.id!==id)
        throw Error('No se encuentra el entreno.')
      const workouts=data.workouts.flatMap(w=>w.id!==id?[w]:replacement?[replacement]:[])
      const protectedHevy=new Set(data.protectedHevy)
      if(id.startsWith('hevy-')) protectedHevy.add(id)
      return check({...data,workouts,protectedHevy:[...protectedHevy]})
    })
  }
  function remove(kind,id){
    return transact(data=>{
      if(kind==='measures'){
        if(data.measures.at(-1)?.date!==id) throw Error('Solo puedes borrar la última medida.')
        const measures=data.measures.slice(0,-1),profile={...data.profile}
        if(measures.length) profile.weight=measures.at(-1).weight
        else delete profile.weight
        return {...data,measures,profile}
      }
      if(!['runs','nights'].includes(kind)) throw Error('Tipo de registro desconocido.')
      return {...data,[kind]:data[kind].filter(row=>key(kind,row)!==id)}
    })
  }
  return {remove,changeWorkout,read:()=>transact(),save:patch=>transact(d=>merge(d,patch)),replace:text=>transact(()=>restore(text))}
}
