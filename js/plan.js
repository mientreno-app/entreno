export const skills={
  planche:{name:'Planche',steps:['Lean','Tuck','Advanced tuck','Straddle','Full'],goal:12,unit:'s',
    purpose:'Empuja las paralelas con los codos extendidos y separa las escápulas para ganar fuerza de hombro.',muscles:['Hombros']},
  front:{name:'Front lever',steps:['Tuck','Advanced tuck','One leg','Straddle','Full'],goal:12,unit:'s',
    purpose:'Mantén la pelvis alineada y tira de la barra con brazos rectos para fortalecer los dorsales.',muscles:['Espalda','Abdomen']},
  muscle:{name:'Muscle-up',steps:['Transición en barra baja','Con goma fuerte','Con goma ligera','Estricto','Estricto con pausa de 2 s'],goal:4,unit:'rep',
    purpose:'Practica el paso del tirón al fondo sin balanceo para dominar la transición.',muscles:['Espalda','Tríceps']}
}
export const library={}
function add(id,muscles,purpose,variants,range,rest=120){
  library[id]={muscles,purpose,variants:variants.map(v=>v.split('|')),range,rest}
}
add('push',['Pecho','Tríceps'],'Gana fuerza horizontal manteniendo el tronco rígido.',
  ['Flexión inclinada|Incline Push Up','Flexión|Push Up|Push-up|Push Ups','Flexión declinada|Decline Push Up','Flexión arquero'],[6,12])
add('dip',['Pecho','Tríceps'],'Refuerza el empuje vertical con un recorrido que controles.',
  ['Fondo con goma|Assisted Dip|Chest Dip (Assisted)','Fondo en paralelas|Dip|Chest Dip|Triceps Dip|Dips','Fondo en barra recta'],[5,10],150)
add('pike',['Hombros'],'Desarrolla el empuje por encima de la cabeza.',
  ['Flexión pica|Pike Push Up','Pica con pies elevados|Elevated Pike Push Up','Pica profunda en paralelas|Deficit Pike Push Up'],[6,10])
add('pull',['Espalda','Bíceps'],'Mejora la tracción vertical desde suspensión controlada.',
  ['Dominada con goma|Pull Up (Assisted)|Assisted Pull Up','Dominada|Pull Up|Pull-up|Pull Ups','Dominada al pecho|Chest to Bar Pull Up','Dominada arquero|Archer Pull Up'],[4,8],180)
add('row',['Espalda','Bíceps'],'Fortalece la retracción escapular sin encoger los hombros.',
  ['Australian pull up|Inverted Row|Remo inclinado en anillas|Ring Row','Australian pull up con piernas estiradas|Remo invertido','Australian pull up con pies elevados|Feet Elevated Inverted Row|Remo con pies elevados'],[8,12])
add('leg',['Cuádriceps','Glúteos'],'Gana fuerza unilateral y estabilidad de rodilla.',
  ['Sentadilla a una pierna asistida|Assisted Pistol Squat','Sentadilla a una pierna|Pistol Squat','Sentadilla a una pierna con pausa|Paused Pistol Squat'],[5,10])
add('split',['Cuádriceps','Glúteos'],'Suma trabajo de pierna con la pelvis estable.',
  ['Zancada atrás|Reverse Lunge','Sentadilla búlgara|Bulgarian Split Squat','Búlgara con pausa o mochila|Paused Bulgarian Split Squat'],[8,12])
add('curl',['Isquios'],'Empuja el banco con los talones y eleva la cadera para reforzar los isquios.',
  ['Puente de glúteo con talones en el banco','Puente de glúteo con piernas casi estiradas','Puente de glúteo a una pierna con talón en el banco'],[8,12])
add('hinge',['Isquios','Glúteos'],'Practica la extensión de cadera con la espalda neutra.',
  ['Empuje de cadera con la espalda en el banco','Empuje de cadera a una pierna','Empuje de cadera a una pierna con pausa'],[8,12])
add('abs',['Abdomen'],'Controla la pelvis sin impulso al elevar las piernas.',
  ['Rodillas colgado|Hanging Knee Raise','Piernas colgado|Hanging Leg Raise','Pies a la barra|Toes to Bar'],[8,15],90)
for(const [id,s] of Object.entries(skills)){
  add(id,s.muscles,s.purpose,s.steps.map(step=>s.name+' · '+step+'|'+step+' '+s.name+'|'+s.name+' '+step),[Math.ceil(s.goal/2),s.goal],150)
}
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g,'')
const aliases=new Map()
for(const [id,e] of Object.entries(library)) e.variants.forEach((v,level)=>{
  for(const name of v) aliases.set(normalize(name),{id,level})
})
aliases.set(normalize('Muscle-up · Transición en anillas bajas'),{id:'muscle',level:0})
export const identify=name=>aliases.get(normalize(name))
export const week=[
  ['Descanso',[]],
  ['Empuje',[['planche',3],['dip',3],['push',3],['pike',4],['abs',3]]],
  ['Tirón',[['muscle',3],['front',3],['pull',3],['row',3]],'25 min suaves'],
  ['Piernas y abdomen',[['leg',4],['split',4],['curl',4],['hinge',4],['abs',4]]],
  ['Descanso',[]],
  ['Torso',[['planche',3],['front',3],['dip',2],['pull',2],['push',2],['row',2],['pike',4],['abs',2]],'25 min suaves opcionales'],
  ['Tirada larga',[]]
]
// Series técnicas de habilidad separadas del volumen duro.
export const trial=[
  'Descansa y revisa tus marcas.',
  'Mide planche, fondos y flexiones.',
  'Mide front lever, transición de muscle-up y dominadas.',
  'Mide sentadillas a una pierna. Anota el lado más débil.',
  'Descansa.',
  'Repite solo las pruebas que te falten.',
  'Corre 30 min a ritmo de conversación y anota los kilómetros.'
]
export function initial(id,t){
  if(skills[id]) return Math.max(0,(t[id+'Level']??0)-(t[id]<library[id].range[0]?1:0))
  const low=library[id].range[0]
  return t[id]>=low+2 ? 1 : 0
}
