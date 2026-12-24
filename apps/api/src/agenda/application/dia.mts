import {consultarDisponibilidad} from './consultar-disponibilidad.mts';
import type {Conexion} from '../../../database.mts';
import {horaConsultorio,esFuturo,permiteSolicitud} from '../../../../shared/horario.mts';

export class Regla extends Error {}
export function exigir(ok:unknown,mensaje:string){
  if(!ok) throw new Regla(mensaje);
}
export function hoyMX(){return horaConsultorio().hoy}
function semana(fecha:string){
  const d=new Date(fecha+'T12:00:00Z');
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(fecha)&&Number.isFinite(+d)&&d.toISOString().startsWith(fecha),'Fecha inválida');
  return d.getUTCDay();
}
function cruza(inicio:number,b:any){return inicio<b.fin && b.inicio<inicio+30}
const relojReal=()=>new Date();

export async function dia(db:Conexion,fecha:string,omitir?:number,reloj=relojReal){
  const n=semana(fecha);
  const reglas=(await db.query('SELECT plazo,anticipacion FROM reglas_agenda WHERE id=1')).rows[0];
  const turnos=(await db.query(`
    SELECT t.id,t.sede,t.paciente,t.inicio,t.estado,t.vence,r.id AS recuperada
    FROM agenda_turnos t LEFT JOIN turnos r ON r.origen_id=t.id
    WHERE t.fecha=$1 AND t.estado IN ('pendiente','confirmada','expirada')
    ORDER BY t.inicio,t.id`,[fecha])).rows.filter(c=>c.id!==omitir);
  const bloques=(await db.query('SELECT * FROM bloqueos WHERE fecha=$1 ORDER BY inicio',[fecha])).rows;
  // La lectura también funciona tras horas con el servidor apagado, sin escribir en disco.
  const instante=reloj();
  const ahora=horaConsultorio(instante);
  for(const c of turnos){
    if(c.estado==='pendiente' && +new Date(c.vence)<=+instante)c.estado='expirada';
  }
  const expiradas=turnos.filter(c=>c.estado==='expirada');
  const citas=turnos.filter(c=>c.estado!=='expirada');
  const externos=bloques.filter(b=>b.origen==='externo');
  const libres:Record<string,number[]>={Pachuca:[],Actopan:[]};
  const futuros:Record<string,number[]>={Pachuca:[],Actopan:[]};
  for(const sede of Object.keys(libres)){
    if(sede==='Pachuca'?![1,3,5].includes(n):n===0||n===6) continue;
    const jornada=sede==='Pachuca'?{inicio:480,fin:600}:{inicio:810,fin:1080};
    const r=await consultarDisponibilidad({jornada,duracion:30,
      citasVigentes:citas.map(c=>({inicio:c.inicio,fin:c.inicio+30})),
      bloqueos:bloques.filter(b=>b.origen==='interno')},
      {consultarOcupaciones:async()=>externos});
    futuros[sede]=r.horarios.map(h=>h.inicio).filter(h=>esFuturo(fecha,h,ahora));
    libres[sede]=futuros[sede].filter(h=>permiteSolicitud(fecha,h,reglas.anticipacion,instante));
  }
  for(const c of citas)c.conflicto=externos.some(b=>cruza(c.inicio,b));
  const avisos=(await db.query(`
    SELECT id,fecha,inicio,paciente,vence FROM agenda_turnos
    WHERE estado='pendiente' AND vence>$1 AND vence<=$2 ORDER BY vence,id`,
    [instante,new Date(+instante+7200000)])).rows;
  return {fecha,citas,expiradas,bloques,libres,futuros,reglas,avisos,hoy:ahora.hoy};
}

export async function modificar(db:Conexion,p:any,reloj=relojReal){
  await db.query('SELECT id FROM personal WHERE id=1 FOR UPDATE');
  // Liberar los dos índices únicos en todas las fechas antes de reservar.
  await db.query(`UPDATE turnos SET estado='expirada' WHERE id IN
    (SELECT id FROM agenda_turnos WHERE estado='pendiente' AND vence<=$1)`,[reloj()]);
  const {fecha,accion,id,sede,inicio,fin}=p;
  const consultar=(f:string,omitir?:number)=>dia(db,f,omitir,reloj);
  const actual=await consultar(fecha);
  const cita=actual.citas.find(c=>c.id===id);
  const vencida=actual.expiradas.find(c=>c.id===id);
  const vigente=()=>{
    exigir(cita && (!cita.vence || +new Date(cita.vence)>+reloj()),'La solicitud venció o la cita ya cambió. Actualiza la agenda.');
  };
  if(accion==='configurar'){
    const {plazo,anticipacion}=p;
    exigir([plazo,anticipacion].every(h=>Number.isInteger(h)&&h>=1&&h<=168),'Usa horas enteras de 1 a 168');
    await db.query('UPDATE reglas_agenda SET plazo=$1,anticipacion=$2 WHERE id=1',[plazo,anticipacion]);
  }else if(accion==='bloquear'||accion==='externo'){
    exigir(Number.isInteger(inicio)&&Number.isInteger(fin)&&inicio>=0&&fin<=1440&&inicio<fin,'Revisa el intervalo');
    const afectados=actual.citas.filter(c=>cruza(c.inicio,p));
    if(accion==='bloquear')exigir(!afectados.length,'Primero resuelve las citas de '+afectados.map(c=>c.paciente).join(', ')+'. El horario sigue sin bloquear.');
    await db.query('INSERT INTO bloqueos(fecha,inicio,fin,origen) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',[fecha,inicio,fin,accion==='externo'?'externo':'interno']);
  }else if(accion==='quitar'){
    await db.query('DELETE FROM bloqueos WHERE id=$1 AND fecha=$2',[id,fecha]);
  }else if(['crear','directa','mover','recuperar'].includes(accion)){
    const mover=accion==='mover',recuperar=accion==='recuperar';
    if(mover)vigente();
    if(recuperar){
      exigir(vencida&&!vencida.recuperada,'La solicitud no está disponible para recuperación');
      exigir(p.consentimiento===true,'Confirma primero con el paciente');
    }
    const destino=mover||recuperar?p.destino:fecha;
    const vista=mover||recuperar?await consultar(destino,mover?cita.id:undefined):actual;
    const opciones=vista.futuros;
    const validar=(ahora:Date)=>{
      exigir(Number.isInteger(inicio)&&typeof sede==='string','Horario inválido');
      exigir(esFuturo(destino,inicio,horaConsultorio(ahora)),'El horario ya comenzó. Elige una hora futura.');
      exigir(Object.hasOwn(opciones,sede)&&opciones[sede].includes(inicio),'Horario ocupado o fuera de jornada');
      if(!permiteSolicitud(destino,inicio,vista.reglas.anticipacion,ahora)){
        exigir(accion!=='crear','Se requieren al menos '+vista.reglas.anticipacion+' h de anticipación');
        exigir(p.excepcion===true,'Autoriza la excepción de anticipación para este turno');
      }
    };
    validar(reloj());
    if(mover){
      vigente();
      // Una pendiente vencería de inmediato si faltan 30 minutos o menos.
      const inmediata=cita.estado==='pendiente'&&!esFuturo(destino,inicio,horaConsultorio(new Date(+reloj()+1800000)));
      if(inmediata)exigir(p.confirmarAhora===true,'El paciente debe confirmar el cambio antes de reservar este turno');
      await db.query('UPDATE turnos SET sede=$1,inicio=$2,fecha=$3,estado=$4 WHERE id=$5',
        [sede,inicio,destino,inmediata?'confirmada':cita.estado,id]);
      return consultar(destino);
    }
    const nombre=recuperar?vencida.paciente:typeof p.paciente==='string'?p.paciente.trim().replace(/\s+/g,' '):'';
    exigir(nombre.length>=2&&nombre.length<=80,'Revisa el nombre');
    const existe=await db.query("SELECT id FROM turnos WHERE lower(paciente)=lower($1) AND estado IN ('pendiente','confirmada')",[nombre]);
    exigir(!existe.rows.length,'Este paciente ya tiene una cita activa');
    const creado=reloj();
    validar(creado);
    await db.query(`INSERT INTO turnos(fecha,sede,inicio,paciente,estado,creado,plazo,origen_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[destino,sede,inicio,nombre,accion==='crear'?'pendiente':'confirmada',creado,vista.reglas.plazo,recuperar?id:null]);
    return consultar(destino);
  }else{
    vigente();
    if(accion==='aprobar'){
      exigir(!cita.conflicto&&cita.estado==='pendiente','Revisa el conflicto antes de aprobar');
    }else exigir(accion==='cancelar','Operación desconocida');
    const estado=accion==='aprobar'?'confirmada':cita.estado==='pendiente'?'rechazada':'cancelada';
    await db.query('UPDATE turnos SET estado=$1 WHERE id=$2',[estado,id]);
  }
  return consultar(fecha);
}
