// Calentamiento según los ejercicios que tocan (ids de plan.js).
const general=['Marcha rápida o comba suave, 2 minutos','Círculos de brazos y hombros, 10 hacia cada lado']
const wrists='Muñecas: a cuatro patas, balancea el peso sobre las manos 10 veces en cada dirección'
const blocks=[
  [['planche','push','dip','pike'],[wrists,'Flexiones de hombros a brazos estirados (solo se mueven las escápulas), 10','Una serie muy fácil de flexiones, 8']],
  [['front','muscle','pull','row'],['Colgado en la barra, baja y sube los hombros sin doblar los codos, 2 series de 8','Rotaciones de hombro con goma, 10','Una serie muy fácil de remo, 8']],
  [['leg','split','curl','hinge'],['Sentadillas a dos piernas, 10','Balanceo de cada pierna, 10 veces','Puente de glúteo, 10','Lleva la rodilla hacia la pared sin levantar el talón, 10 por lado']]
]
export function warmup(ids){
  const steps=blocks.filter(([group])=>group.some(id=>ids.includes(id))).flatMap(([,list])=>list)
  return [...general,...new Set(steps)]
}
