import type {Conexion} from '../../../database.mts';
import {leerExcepciones,validarExtra} from './excepciones.mts';
import {exigir} from './regla.mts';
import {horaConsultorio} from '../../../../shared/horario.mts';

type Franja={dia:number,sede:string,inicio:number,fin:number};
type Semana={revision:number,traslado:number,franjas:Franja[]};
const dias=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const minuto=(f:Franja)=>1440*f.dia+f.inicio;
const hora=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

export async function leerSemana(db:Conexion):Promise<Semana>{
  return (await db.query('SELECT revision,traslado,franjas FROM semana_consultorio WHERE id=1')).rows[0];
}

function normalizar({franjas,traslado}:Semana){
  exigir(Number.isInteger(traslado)&&traslado>=0&&traslado<=1440,'Revisa los minutos de traslado');
  exigir(Array.isArray(franjas)&&franjas.length<=336,'Horario semanal inválido');
  const orden=franjas.map(f=>{
    exigir(f&&Number.isInteger(f.dia)&&f.dia>=0&&f.dia<=6&&['Pachuca','Actopan'].includes(f.sede),'Revisa la sede y el día');
    const {dia,sede,inicio,fin}=f;
    exigir([inicio,fin].every(m=>Number.isInteger(m)&&m%30===0)&&inicio>=0&&fin<=1440&&inicio<fin,
      'Revisa el intervalo del '+dias[dia]+' en '+sede+'. Usa múltiplos de 30 minutos.');
    return {dia,sede,inicio,fin};
  }).sort((a,b)=>minuto(a)-minuto(b));
  // Comparar también el último intervalo con el primero de la siguiente semana.
  orden.forEach((a,i)=>{
    const b=orden[(i+1)%orden.length];
    const hueco=minuto(b)+(i===orden.length-1?7*1440:0)-(1440*a.dia+a.fin);
    exigir(hueco>=0,'Se superponen horarios del '+dias[b.dia]+' a las '+hora(b.inicio));
    exigir(a.sede===b.sede||hueco>=traslado,
      'El '+dias[b.dia]+' solo hay '+hueco+' min de traslado entre '+a.sede+' y '+b.sede+'. Se requieren '+traslado+' min.');
  });
  return orden;
}

export async function guardarSemana(db:Conexion,nueva:Semana,actual:Semana,instante:Date){
  exigir(nueva&&nueva.revision===actual.revision,'El horario cambió. Vuelve a abrir Horarios.');
  const franjas=normalizar(nueva);
  const {hoy,minuto}=horaConsultorio(instante);
  const extras=(await leerExcepciones(db,hoy)).filter(e=>e.tipo==='extra');
  for(const e of extras)validarExtra(e,franjas,extras,nueva.traslado);
  const vigentes=await db.query(`SELECT fecha,inicio,sede,paciente,paciente_id,estado FROM agenda_turnos
    WHERE (fecha>$1 OR (fecha=$1 AND inicio+30>$2))
    AND (estado='confirmada' OR (estado='pendiente' AND vence>$3)) ORDER BY fecha,inicio`,[hoy,minuto,instante]);
  const fuera=vigentes.rows.filter(c=>{
    const dia=new Date(c.fecha+'T12:00:00Z').getUTCDay();
    if(extras.some(e=>e.desde===c.fecha&&e.sede===c.sede&&e.inicio<=c.inicio&&c.inicio+30<=e.fin))return false;
    return !franjas.some(f=>f.sede===c.sede&&f.dia===dia&&f.inicio<=c.inicio&&c.inicio+30<=f.fin);
  });
  if(fuera.length){
    const detalles=fuera.map(c=>c.fecha+' '+hora(c.inicio)+' · '+c.sede+' · '+c.paciente+' (P-'+String(c.paciente_id).padStart(5,'0')+', '+c.estado+')');
    exigir(false,'No se guardaron los horarios. Resuelve primero estos turnos:\n'+detalles.join('\n'));
  }
  await db.query('UPDATE semana_consultorio SET revision=revision+1,traslado=$1,franjas=$2::jsonb WHERE id=1',
    [nueva.traslado,JSON.stringify(franjas)]);
}
