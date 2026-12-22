import {consultarDisponibilidad} from './consultar-disponibilidad.mts';
import type {Conexion} from '../../../database.mts';
import {horaConsultorio,esFuturo} from '../../../../shared/horario.mts';

export class Regla extends Error {}
export function exigir(ok:unknown,mensaje:string){
  if(!ok) throw new Regla(mensaje);
}
export function hoyMX(){
  return horaConsultorio().hoy;
}
function semana(fecha:string){
  const d=new Date(fecha+'T12:00:00Z');
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(fecha)&&Number.isFinite(+d)&&d.toISOString().startsWith(fecha),'Fecha inválida');
  return d.getUTCDay();
}
function cruza(inicio:number,b:any){return inicio<b.fin && b.inicio<inicio+30}

export async function dia(db:Conexion,fecha:string,omitir?:number,reloj=horaConsultorio){
  const n=semana(fecha);
  const citas=(await db.query("SELECT id,sede,paciente,inicio,estado FROM turnos WHERE fecha=$1 AND estado IN ('pendiente','confirmada') ORDER BY inicio",[fecha])).rows.filter(c=>c.id!==omitir);
  const bloques=(await db.query('SELECT * FROM bloqueos WHERE fecha=$1 ORDER BY inicio',[fecha])).rows;
  const externos=bloques.filter(b=>b.origen==='externo');
  const libres:Record<string,number[]>={Pachuca:[],Actopan:[]};
  for(const sede of Object.keys(libres)){
    if(sede==='Pachuca'?![1,3,5].includes(n):n===0||n===6) continue;
    const jornada=sede==='Pachuca'?{inicio:480,fin:600}:{inicio:810,fin:1080};
    const r=await consultarDisponibilidad({jornada,duracion:30,
      citasVigentes:citas.map(c=>({inicio:c.inicio,fin:c.inicio+30})),
      bloqueos:bloques.filter(b=>b.origen==='interno')},
      {consultarOcupaciones:async()=>externos});
    libres[sede]=r.horarios.map(h=>h.inicio);
  }
  for(const c of citas)c.conflicto=externos.some(b=>cruza(c.inicio,b));
  const ahora=reloj();
  for(const sede of Object.keys(libres)){
    libres[sede]=libres[sede].filter(inicio=>esFuturo(fecha,inicio,ahora));
  }
  return {fecha,citas,bloques,libres,hoy:ahora.hoy};
}

// Una sola organización y un solo médico durante el piloto.
// El bloqueo de fila serializa los cambios de este profesional.
export async function modificar(db:Conexion,p:any,reloj=horaConsultorio){
  await db.query('SELECT id FROM personal WHERE id=1 FOR UPDATE');
  const {fecha,accion,id,sede,inicio,fin}=p;
  const consultar=(f:string,omitir?:number)=>dia(db,f,omitir,reloj);
  const validarInicio=(f:string,h:number)=>exigir(esFuturo(f,h,reloj()),'El horario ya comenzó. Elige una hora futura.');
  const actual=await consultar(fecha);
  const cita=actual.citas.find(c=>c.id===id);
  if(accion==='bloquear'||accion==='externo'){
    exigir(Number.isInteger(inicio)&&Number.isInteger(fin)&&inicio>=0&&fin<=1440&&inicio<fin,'Revisa el intervalo');
    const afectados=actual.citas.filter(c=>cruza(c.inicio,p));
    if(accion==='bloquear')exigir(!afectados.length,'Primero resuelve las citas de '+afectados.map(c=>c.paciente).join(', ')+'. El horario sigue sin bloquear.');
    await db.query('INSERT INTO bloqueos(fecha,inicio,fin,origen) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',[fecha,inicio,fin,accion==='externo'?'externo':'interno']);
  }else if(accion==='quitar'){
    await db.query('DELETE FROM bloqueos WHERE id=$1 AND fecha=$2',[id,fecha]);
  }else if(accion==='crear'||accion==='mover'){
    const destino=accion==='mover'?p.destino:fecha;
    exigir(accion==='crear'||cita,'La cita ya cambió');
    const vista=accion==='crear'?actual:await consultar(destino,cita.id);
    exigir(Number.isInteger(inicio),'Hora inválida');
    validarInicio(destino,inicio);
    exigir(Object.hasOwn(vista.libres,sede)&&vista.libres[sede].includes(inicio),'Horario ocupado o fuera de jornada');
    if(accion==='mover'){
      await db.query('UPDATE turnos SET sede=$1,inicio=$2,fecha=$3 WHERE id=$4',[sede,inicio,destino,id]);
      return consultar(destino);
    }
    const nombre=typeof p.paciente==='string'?p.paciente.trim().replace(/\s+/g,' '):'';
    exigir(nombre.length>=2&&nombre.length<=80,'Revisa el nombre');
    const existe=await db.query("SELECT id FROM turnos WHERE lower(paciente)=lower($1) AND estado IN ('pendiente','confirmada')",[nombre]);
    exigir(!existe.rows.length,'Este paciente ya tiene una cita activa');
    validarInicio(fecha,inicio);
    await db.query("INSERT INTO turnos(fecha,sede,inicio,paciente,estado) VALUES ($1,$2,$3,$4,'pendiente')",[fecha,sede,inicio,nombre]);
  }else{
    exigir(cita,'Esta cita ya no está activa');
    if(accion==='aprobar'){
      validarInicio(fecha,cita.inicio);
      exigir(!cita.conflicto&&cita.estado==='pendiente','Revisa el conflicto antes de aprobar');
    }
    else exigir(accion==='cancelar','Operación desconocida');
    const estado=accion==='aprobar'?'confirmada':cita.estado==='pendiente'?'rechazada':'cancelada';
    await db.query('UPDATE turnos SET estado=$1 WHERE id=$2',[estado,id]);
  }
  return consultar(fecha);
}
