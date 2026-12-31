const dayMs=86400000
export function due(data,now,first,last,later){
  return !!(data.workouts.length||data.runs.length||data.nights.length)&&
    now-(last??first)>=7*dayMs&&(later==null||now-later>=dayMs)
}
export async function exportCopy(nav,file,download){
  const payload={files:[file]}
  try{
    if(nav.share&&nav.canShare?.(payload)){
      await nav.share(payload)
      return true
    }
  }catch(error){
    if(error.name==='AbortError') return false
  }
  download()
  return true
}
