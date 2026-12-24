import React,{useState} from 'react';
import {X} from 'lucide-react';

const fecha=f=>f.split('-').reverse().join('/');
const hora=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+(m%60?'30':'00');
const horas=Array.from({length:49},(_,i)=>i*30);
export function detalle(e){
 return e.tipo==='vacaciones'?'Vacaciones · '+e.sede+' · '+fecha(e.desde)+' – '+fecha(e.hasta):
   (e.privado?'Privado':'Público')+' · '+e.sede+' · '+fecha(e.desde)+' · '+hora(e.inicio)+' – '+hora(e.fin);
}

export function Especiales({d,filtro,hoy,enviar,cerrar,alerta,busy}){
 const [tipo,elegir]=useState('extra');
 const [desde,cambiar]=useState(d.fecha<hoy?hoy:d.fecha);
 const [retirar,confirmar]=useState(null);
 const vacaciones=tipo==='vacaciones';
 const lista=d.excepciones.filter(e=>e.hasta>=hoy);
 function guardar(event){
   event.preventDefault();
   const p=Object.fromEntries(new FormData(event.target));
   enviar({accion:'programar',tipo,desde,hasta:p.hasta,sede:p.sede,inicio:Number(p.inicio),fin:Number(p.fin),privado:p.publico!=='on'});
 }
 return <div className="fondo semana"><form role="dialog" aria-modal="true" aria-label="Fechas especiales" onSubmit={guardar}>
 <div className="linea"><h2>Fechas especiales</h2><button type="button" aria-label="Cerrar" onClick={cerrar}><X size={18}/></button></div>
 <div className="acciones">{['extra','vacaciones'].map(t=><button type="button" key={t} aria-pressed={tipo===t} onClick={()=>{elegir(t);confirmar(null)}}>{t==='extra'?'Horario extraordinario':'Vacaciones'}</button>)}</div>
 <p>{vacaciones?'El cierre incluye ambos días. La agenda vuelve a abrir automáticamente según el horario semanal.':'Abre una sola fecha sin cambiar la semana. Los turnos privados se reservan desde el consultorio.'}</p>
 <label>Sede<select key={tipo} name="sede" defaultValue={filtro==='Todas'?(vacaciones?'Ambas':'Pachuca'):filtro}>
 {vacaciones&&<option>Ambas</option>}<option>Pachuca</option><option>Actopan</option></select></label>
 <label>{vacaciones?'Primer día':'Fecha extraordinaria'}<input type="date" min={hoy} required value={desde} onChange={e=>cambiar(e.target.value)}/></label>
 {vacaciones?<label>Último día<input type="date" name="hasta" key={desde} min={desde} defaultValue={desde} required/></label>:<>
 <div className="rango">{['inicio','fin'].map((k,i)=><label key={k}>{i?'Fin':'Inicio'}<select name={k} defaultValue={i?780:540}>
 {horas.slice(i,i+48).map(m=><option key={m} value={m}>{hora(m)}</option>)}</select></label>)}</div>
 <label key={desde} className="aceptacion"><input name="publico" type="checkbox"/>Permitir también solicitudes de pacientes para esta apertura</label></>}
 {alerta}
 <button className="principal" disabled={busy||retirar!==null}>{vacaciones?'Guardar vacaciones':'Guardar apertura'}</button>
 {lista.length>0&&<><h3>Programación vigente y próxima</h3>
 {lista.map(e=><article key={e.id}><span>{detalle(e)}</span>
 {retirar===e.id?<div className="acciones"><button type="button" disabled={busy} onClick={()=>enviar({accion:'retirarExcepcion',id:e.id})}>Confirmar retiro</button>
 <button type="button" onClick={()=>confirmar(null)}>Volver</button></div>:
 <button type="button" disabled={busy} onClick={()=>confirmar(e.id)}>Retirar</button>}</article>)}</>}
 </form></div>;
}
