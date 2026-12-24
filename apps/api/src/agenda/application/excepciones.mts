import type {Conexion} from '../../../database.mts';
import {horaConsultorio} from '../../../../shared/horario.mts';
import {exigir} from './regla.mts';

type Franja={inicio:number,fin:number,sede:string};
type Extra=Franja & {desde:string,hasta:string,privado:boolean,tipo:string,id:number};
const aplica=(e:Extra,s:string)=>e.sede==='Ambas'||e.sede===s;
const fechaValida=(f:string)=>typeof f==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(f)&&
  Number.isFinite(Date.parse(f))&&new Date(f).toISOString().startsWith(f);
export async function leerExcepciones(db:Conexion,desde:string):Promise<Extra[]>{
  return (await db.query(`SELECT id,tipo,sede,desde::text,hasta::text,inicio,fin,privado
    FROM excepciones_agenda WHERE hasta >= $1 ORDER BY desde,inicio,id`,[desde])).rows;
}

export function validarExtra(e:Extra,franjas:(Franja & {dia:number})[],extras:Extra[],traslado:number){
  const dia=new Date(e.desde).getUTCDay();
  function comparar(f:Franja,delta:number){
    const hueco=Math.max(e.inicio-f.fin-delta,f.inicio+delta-e.fin);
    exigir(hueco>=0,'El horario extraordinario del '+e.desde+' se superpone con otra jornada.');
    exigir(f.sede===e.sede||hueco>=traslado,'Falta tiempo de traslado para el horario extraordinario del '+e.desde+'.');
  }
  // El traslado puede abarcar la medianoche.
  for(const i of [-1,0,1]){
    for(const f of franjas)if(f.dia===(dia+i+7)%7)comparar(f,i*1440);
  }
  for(const f of extras){
    if(f.tipo==='extra'&&f!==e)comparar(f,(Date.parse(f.desde)-Date.parse(e.desde))/60000);
  }
}

async function proteger(db:Conexion,e:Extra,ahora:Date){
  const {hoy,minuto}=horaConsultorio(ahora);
  const turnos=await db.query(`SELECT fecha,inicio,paciente,paciente_id,sede,estado FROM agenda_turnos
    WHERE fecha BETWEEN $1 AND $2 AND ($3='Ambas' OR sede=$3)
    AND inicio<$4 AND inicio+30>$5 AND (fecha>$6 OR (fecha=$6 AND inicio+30>$7))
    AND (estado='confirmada' OR (estado='pendiente' AND vence>$8)) ORDER BY fecha,inicio`,
    [e.desde,e.hasta,e.sede,e.fin,e.inicio,hoy,minuto,ahora]);
  const avisos=turnos.rows.map(c=>c.fecha+' '+String(Math.floor(c.inicio/60)).padStart(2,'0')+
    (c.inicio%60?':30':':00')+' · '+c.sede+' · '+c.paciente+' (P-'+String(c.paciente_id).padStart(5,'0')+', '+c.estado+')');
  exigir(!avisos.length,'Resuelve estos turnos antes de guardar:\n'+avisos.join('\n'));
}

export async function cambiarExcepcion(db:Conexion,p:any,horario:any,ahora:Date){
  const {hoy,minuto}=horaConsultorio(ahora);
  const ayer=new Date(Date.parse(hoy)-86400000).toISOString().slice(0,10);
  const excepciones=await leerExcepciones(db,ayer);
  if(p.accion==='retirarExcepcion'){
    const actual=excepciones.find(e=>e.id===p.id&&e.hasta>=hoy);
    if(!actual)return exigir(false,'Esta programación ya no está disponible.');
    if(actual.tipo==='extra')await proteger(db,actual,ahora);
    await db.query('DELETE FROM excepciones_agenda WHERE id=$1',[actual.id]);
    return;
  }
  const {desde,sede,tipo}=p;
  exigir(tipo==='extra'||tipo==='vacaciones','Tipo de horario inválido');
  const vacaciones=tipo==='vacaciones';
  const hasta=vacaciones?p.hasta:desde;
  exigir(fechaValida(desde)&&fechaValida(hasta)&&desde>=hoy&&hasta>=desde,'Revisa las fechas seleccionadas.');
  exigir(['Pachuca','Actopan'].includes(sede)||(vacaciones&&sede==='Ambas'),'Sede inválida');
  const inicio=vacaciones?0:p.inicio,fin=vacaciones?1440:p.fin;
  const privado=vacaciones||p.privado!==false;
  const nuevo={id:0,tipo,desde,hasta,sede,inicio,fin,privado};
  if(!vacaciones){
    exigir([inicio,fin].every(m=>Number.isInteger(m)&&m%30===0)&&inicio>=0&&fin<=1440&&inicio<fin&&
      (desde>hoy||inicio>minuto),'Elige un intervalo futuro en pasos de 30 minutos.');
    validarExtra(nuevo,horario.franjas,excepciones,horario.traslado);
  }else await proteger(db,nuevo,ahora);
  for(const e of excepciones){
    if(desde>e.hasta||hasta<e.desde||!(aplica(e,sede)||sede==='Ambas'))continue;
    exigir(!vacaciones&&e.tipo!=='vacaciones','Ya hay vacaciones o una apertura extraordinaria en esas fechas. Revisa la programación.');
  }
  await db.query('INSERT INTO excepciones_agenda(tipo,sede,desde,hasta,inicio,fin,privado) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [tipo,sede,desde,hasta,inicio,fin,privado]);
}
