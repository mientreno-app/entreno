export function estimate({neck,waist},height){
  if(waist<=neck) throw Error('Revisa la cinta. La cintura tiene que medir más que el cuello.')
  const fat=495/(1.0324-0.19077*Math.log10(waist-neck)+0.15456*Math.log10(height))-450
  if(!Number.isFinite(fat)||fat<3||fat>60)
    throw Error('La estimación queda fuera del intervalo del 3 al 60 %. Revisa altura, cintura y cuello en centímetros.')
  return {fat,ratio:waist/height}
}

export function proposal({fat,ratio}){
  if(fat>=8&&(fat>20||ratio>0.5)) return ['perder',fat>20?'la grasa estimada supera el 20 %':'la cintura supera la mitad de tu altura']
  if(fat<15) return ['ganar','la grasa estimada está por debajo del 15 %']
  return ['ambas','la grasa estimada está entre el 15 y el 20 % y la cintura no supera la mitad de tu altura']
}

export function effectiveGoal(data){
  if(data.profile?.age<18) return null
  const chosen=data.settings?.goal
  if(chosen&&chosen!=='auto') return chosen
  const last=data.measures?.at(-1)
  return last?proposal(estimate(last,data.profile.height))[0]:null
}

const labels={perder:'perder grasa',ganar:'ganar músculo',ambas:'ganar músculo y perder grasa'}
const targets={
  perder:[-500,-300,'Vigila que bajes alrededor del 0,25 al 0,75 % de tu peso por semana.'],
  ganar:[200,300,'Vigila que subas alrededor del 0,5 al 1 % de tu peso al mes.'],
  ambas:[-200,0,'Busca mantener el peso mientras baja la cintura.']
}
const fmt=n=>n.toLocaleString('es-ES',{maximumFractionDigits:2})
export const warning='Con menos del 8 % de grasa estimada, la app desaconseja perder grasa. Consulta a un profesional.'
export function bodySummary(data){
  const {age,height}=data.profile
  const rows=data.measures,last=rows.at(-1)
  const minor='Si tienes menos de 18 años, consulta a un profesional para adaptar la alimentación y el entreno a tu crecimiento.'
  if(!last) return ['Apunta tu peso y las medidas de cuello y cintura para ver aquí tu evolución.',...(age<18?[minor]:[])]
  const {weight,waist}=last,{fat,ratio}=estimate(last,height)
  const lines=[
    'Grasa estimada (Marina de EE. UU.) aprox. '+Math.round(fat)+' %. Puede desviarse unos 3 o 4 puntos.',
    'Cintura '+fmt(waist)+' cm · Peso '+fmt(weight)+' kg · Cintura/altura '+fmt(ratio)
  ]
  function change(label,row){
    const delta=n=>n.toLocaleString('es-ES',{maximumFractionDigits:1,signDisplay:'exceptZero'})
    lines.push(label+' ('+row.date.split('-').reverse().join('/')+'), grasa '+delta(fat-estimate(row,height).fat)+
      ' puntos, cintura '+delta(waist-row.waist)+' cm y peso '+delta(weight-row.weight)+' kg.')
  }
  if(rows.length===1) lines.push('Con la próxima medida verás cuánto has cambiado.')
  else if(rows.length===2) change('Desde la primera medida, que es la anterior',rows[0])
  else{
    change('Desde la medida anterior',rows.at(-2))
    change('Desde la primera medida',rows[0])
  }
  if(age<18) return [...lines,minor,'El entreno sigue igual.']
  const [suggested,why]=proposal({fat,ratio}),goal=effectiveGoal(data)
  lines.push('Según el criterio de la app, te proponemos '+labels[suggested]+' porque '+why+'.')
  if(data.settings.goal!=='auto') lines.push('Has elegido '+labels[goal]+'.')
  if(fat<8&&goal==='perder') lines.push(warning)
  const maintenance=Math.round((10*weight+6.25*height-5*age+5)*1.5)
  const [low,high,pace]=targets[goal]
  lines.push('Mantenimiento estimado de '+maintenance+' kcal al día. Para tu objetivo, unas '+(maintenance+low)+' a '+(maintenance+high)+' kcal al día.',
    'Proteína diaria de '+Math.round(weight*1.6)+' a '+Math.round(weight*2.2)+' g (1,6 a 2,2 g/kg).',pace,
    goal==='perder'?'Si te estancas, no añadimos una serie extra. La tirada larga sube como máximo un 5 % por semana.':
      'El entreno sigue igual. Si te estancas y descansas bien, puedes sumar una serie. La tirada larga puede subir hasta un 10 % por semana.')
  return lines
}
