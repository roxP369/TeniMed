import React,{useState} from 'react';
import {X,Plus,Trash2} from 'lucide-react';

const dias=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
const horas=Array.from({length:49},(_,i)=>i*30);
const hora=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+(m%60?'30':'00');

export function Horarios({horario,inicial,enviar,cerrar,alerta,busy}){
 const [sede,elegir]=useState(inicial==='Todas'?'Pachuca':inicial);
 const [borrador,editar]=useState(horario);
 const {franjas,traslado}=borrador;
 const actualizar=lista=>editar({...borrador,franjas:lista});
 function agregar(dia){
   const finAnterior=Math.max(0,...franjas.filter(f=>f.dia===dia&&f.sede===sede).map(f=>f.fin));
   const inicio=finAnterior?Math.min(1410,finAnterior+30):sede==='Pachuca'?480:810;
   actualizar([...franjas,{dia,sede,inicio,fin:Math.min(1440,inicio+120)}]);
 }
 function selector(f,campo,i){
   const etiqueta=(campo==='inicio'?'Inicio':'Fin')+' '+dias[f.dia]+' '+(i+1);
   return <select aria-label={etiqueta} value={f[campo]} onChange={e=>actualizar(franjas.map(x=>x===f?{...x,[campo]:Number(e.target.value)}:x))}>
   {horas.filter(m=>campo==='inicio'?m<1440:m>0).map(m=><option key={m} value={m}>{hora(m)}</option>)}</select>
 }
 return <div className="fondo semana"><form role="dialog" aria-modal="true" aria-label="Horario semanal" onSubmit={e=>{
   e.preventDefault();enviar({accion:'guardarSemana',horario:{...borrador,traslado:Number(traslado)}});
 }}>
 <div className="linea"><h2>Horario semanal</h2><button type="button" aria-label="Cerrar" onClick={cerrar}><X size={18}/></button></div>
 <p>Se repite cada semana. Deja un espacio entre intervalos para descansar. Cada consulta dura 30 minutos.</p>
 <div className="acciones">{['Pachuca','Actopan'].map(s=><button key={s} aria-pressed={sede===s} type="button" onClick={()=>elegir(s)}><i className={s}/>{s}</button>)}</div>
 <div className="jornadas">{[1,2,3,4,5,6,0].map(dia=>{
   const filas=franjas.filter(f=>f.dia===dia&&f.sede===sede);
   return <div className="jornada" key={dia}><strong>{dias[dia]}</strong>
   <div>{!filas.length&&<span className="nota">Cerrado</span>}
   {filas.map((f,i)=><div className="tramo" key={i}>
     {selector(f,'inicio',i)}<span>a</span>{selector(f,'fin',i)}
     <button type="button" aria-label={'Quitar '+dias[dia]+' '+(i+1)} onClick={()=>actualizar(franjas.filter(x=>x!==f))}><Trash2 size={16}/></button>
   </div>)}</div>
   <button type="button" aria-label={'Agregar intervalo '+dias[dia]} onClick={()=>agregar(dia)}><Plus size={17}/></button></div>
 })}</div>
 <label>Traslado mínimo entre sedes (minutos)<input required type="number" min="0" max="1440" value={traslado} onChange={e=>editar({...borrador,traslado:e.target.value})}/></label>
 <p className="nota">Se guardan ambas sedes. Si algún turno vigente queda fuera, tendrás que resolverlo antes de guardar.</p>
 {alerta}<button className="principal" disabled={busy}>Guardar horarios</button>
 </form></div>;
}
