import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {CalendarDays,Clock3,CalendarPlus,ShieldCheck,LogOut,LockKeyhole,CheckCheck,CalendarX2,ChevronLeft,ChevronRight,X,TriangleAlert,HeartPulse,Inbox} from 'lucide-react';
import '@fontsource-variable/manrope';
import './style.css';
import {horaConsultorio,esFuturo} from '../shared/horario.mts';

const minutos=n=>[Math.floor(n/60),n%60].map(x=>String(x).padStart(2,'0')).join(':');
const fechaLocal=()=>horaConsultorio().hoy;
function useHoraConsultorio(){
 const [ahora,actualizar]=useState(()=>horaConsultorio());
 useEffect(()=>{
   let timer;
   function sincronizar(){
     clearTimeout(timer);
     actualizar(horaConsultorio());
     timer=setTimeout(sincronizar,60000-Date.now()%60000);
   }
   sincronizar();
   document.addEventListener('visibilitychange',sincronizar);
   return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',sincronizar)};
 },[]);
 return ahora;
}
function sumar(d,n){
 const f=new Date(d+'T12:00Z');f.setUTCDate(f.getUTCDate()+n);return f.toISOString().slice(0,10);
}
function habil(d){while([0,6].includes(new Date(d+'T12:00Z').getUTCDay()))d=sumar(d,1);return d}
async function api(body,fecha=''){
 const r=await fetch('/api'+(fecha?'?fecha='+fecha:''),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await r.json();
 if(!r.ok)throw Error(data.error);
 return data;
}
function Logo(){return <strong className="logo"><HeartPulse/>TeniMed</strong>}
function App(){
 const ahora=useHoraConsultorio();
 const [d,set]=useState(null),[err,error]=useState(''),[modal,abrir]=useState(null),[filtro,filtrar]=useState('Todas'),[busy,ocupado]=useState(false);
 async function tarea(fn){
   if(busy)return;
   ocupado(true);error('');
   try{await fn()}catch(e){error(e.message)}finally{ocupado(false)}
 }
 const cargar=f=>tarea(async()=>set(await api(null,f)));
 useEffect(()=>{cargar(habil(fechaLocal()))},[]);
 const alerta=err&&<p className="aviso" role="alert">{err}</p>;
 if(!d)return <main><Logo/>{alerta||'Abriendo consultorio…'}</main>;
 if(d.activo===false)return <div className="login"><form onSubmit={e=>{
   e.preventDefault();const clave=e.target.clave.value;
   tarea(async()=>{await api({accion:d.primera?'crearCuenta':'entrar',clave});set(await api(null,habil(fechaLocal())))})
 }}>
 <Logo/><small>CONSULTORIO · PILOTO LOCAL</small><h1>{d.primera?'Configura tu acceso':'Bienvenida de nuevo'}</h1>
 <p>{d.primera?'Elige una contraseña exclusiva para esta prueba local. Guárdala para volver a entrar.':'Entra a la agenda del consultorio.'}</p>
 <label>Contraseña<input name="clave" required type="password" autoComplete={d.primera?'new-password':'current-password'} minLength={12} maxLength={128} placeholder="Mínimo 12 caracteres"/></label>
 {alerta}<button disabled={busy} className="principal"><LockKeyhole size={18}/>{d.primera?'Crear acceso local':'Iniciar sesión'}</button>
 <p className="nota">Usa solo pacientes ficticios. La información queda en este equipo.</p></form></div>;
 const {fecha}=d,{hoy}=ahora;
 const libres=Object.entries(d.libres).map(([s,horas])=>[s,horas.filter(h=>esFuturo(fecha,h,ahora))]);
 const hayHorarios=libres.some(([,horas])=>horas.length);
 const lista=d.citas.filter(c=>filtro==='Todas'||c.sede===filtro);
 const pendientes=lista.filter(c=>c.estado==='pendiente'),confirmadas=lista.filter(c=>c.estado==='confirmada');
 const conflictos=d.citas.filter(c=>c.conflicto);
 const titulo=new Date(fecha+'T12:00Z').toLocaleDateString('es-MX',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
 const ejecutar=p=>tarea(async()=>{set(await api({fecha,...p}));abrir(null);filtrar('Todas')});
 function mostrar(tipo,cita){error('');abrir({tipo,cita})}
 const acciones=c=><div className="acciones">
 {c.estado==='pendiente'&&!c.conflicto&&esFuturo(fecha,c.inicio,ahora)&&<button disabled={busy} className="principal" onClick={()=>ejecutar({accion:'aprobar',id:c.id})}>Aprobar</button>}
 <button onClick={()=>mostrar('Reprogramar',c)}>Mover</button>
 <button className="cancelar" onClick={()=>mostrar(c.estado==='pendiente'?'Rechazar':'Cancelar cita',c)}>{c.estado==='pendiente'?'Rechazar':'Cancelar'}</button></div>;
 function fila(c){return <article key={c.id} className={c.conflicto?'cruce':''}><div className="identidad">
 <b className={'avatar '+c.sede}>{c.paciente.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase()}</b>
 <div><strong>{c.paciente}</strong><div className="detalle">{minutos(c.inicio)} · {c.sede}{c.estado==='pendiente'&&!esFuturo(fecha,c.inicio,ahora)&&' · Horario pasado'}{c.conflicto&&' · Conflicto'}</div></div></div>{acciones(c)}</article>}
 return <>
 <header><Logo/><div className="acciones"><span className="nota">Piloto local · Datos ficticios</span><button onClick={()=>tarea(async()=>{await api({accion:'salir'});location.reload()})}><LogOut size={17}/>Salir</button></div></header>
 <main>
 <div className="linea"><div><small>TRAUMATOLOGÍA</small><h1>Agenda del consultorio</h1></div>
 <div className="acciones"><button onClick={()=>mostrar('Bloquear horario')}><CalendarX2 size={17}/>Bloquear horario</button><button className="principal" disabled={!hayHorarios||busy} onClick={()=>mostrar('Nueva solicitud')}><CalendarPlus size={18}/>Nueva solicitud</button></div></div>
 <div className="linea controles"><div className="acciones"><button aria-label="Día anterior" onClick={()=>cargar(sumar(fecha,-1))}><ChevronLeft size={17}/></button><input type="date" aria-label="Fecha de agenda" value={fecha} onChange={e=>e.target.value&&cargar(e.target.value)}/><button aria-label="Día siguiente" onClick={()=>cargar(sumar(fecha,1))}><ChevronRight size={17}/></button><button onClick={()=>cargar(hoy)}>Hoy</button></div>
 <div className="acciones">{['Todas','Pachuca','Actopan'].map(s=><button key={s} aria-pressed={s===filtro} onClick={()=>filtrar(s)}>{s!=='Todas'&&<i className={s}/ >}{s}</button>)}</div></div>
 {!modal&&alerta}
 {conflictos.length>0&&<div className="aviso" role="alert"><TriangleAlert size={18}/> <b>Conflicto de horario</b> · {conflictos.map(c=>c.paciente+' ('+minutos(c.inicio)+', '+c.sede+')').join(', ')}. La cita se conserva. Puedes moverla, cancelarla o retirar el evento simulado. <button onClick={()=>filtrar('Todas')}>Ver todas</button></div>}
 <div className="stats">{[[Clock3,'Por aprobar',pendientes.length],[CheckCheck,'Confirmadas',confirmadas.length],[CalendarDays,'Horarios libres',libres.filter(([s])=>filtro==='Todas'||s===filtro).flatMap(([,h])=>h).length]].map(([Icon,label,n])=><div key={label}><Icon/><span>{label}</span><b>{n}</b></div>)}</div>
 <div className="grid"><div>
 <section><h2>Solicitudes pendientes</h2>{pendientes.map(fila)}{!pendientes.length&&<div className="vacio"><Inbox/>Sin solicitudes pendientes</div>}</section>
 <section><h2>Citas confirmadas</h2>{confirmadas.map(fila)}{!confirmadas.length&&<p>Las citas aprobadas aparecerán aquí.</p>}</section></div>
 <aside><section><small>DISPONIBILIDAD</small><h2 className="fecha">{titulo}</h2>
 {libres.filter(([s])=>filtro==='Todas'||s===filtro).map(([s,horas])=><div key={s}><h3><i className={s}/>{s}</h3><div className="horas">{horas.length?horas.map(h=><button key={h} onClick={()=>mostrar('Nueva solicitud',{sede:s,inicio:h})}>{minutos(h)}</button>):'Sin horarios disponibles'}</div></div>)}</section>
 <section><h2>Bloqueos del día</h2>{d.bloques.map(b=><article key={b.id}><div><b>{minutos(b.inicio)} – {minutos(b.fin)}</b><div className="detalle">{b.origen==='externo'?'Evento simulado':'Bloqueo interno'}</div></div><button onClick={()=>ejecutar({accion:'quitar',id:b.id})}>Quitar</button></article>)}
 <p className="nota">Prueba qué ocurre cuando el médico añade un evento en su calendario personal.</p><button onClick={()=>mostrar('Simular evento')}>Simular evento externo</button></section></aside></div>
 </main>
 {modal&&<Formulario {...modal} ahora={ahora} d={d} filtro={filtro} enviar={ejecutar} cerrar={()=>{abrir(null);error('')}} alerta={alerta} busy={busy}/>}</>
}
function Formulario({tipo,cita,ahora,d,filtro,enviar,cerrar,alerta,busy}){
 const [sede,elegir]=useState(cita?.sede||(filtro==='Todas'?'Pachuca':filtro));
 const [vista,ver]=useState(d);
 const [fecha,cambiar]=useState(tipo==='Reprogramar'&&d.fecha<ahora.hoy?ahora.hoy:d.fecha);
 const [fallo,falla]=useState('');
 useEffect(()=>{let valido=true;if(fecha)api(null,fecha).then(v=>{if(valido&&v.libres)ver(v)}).catch(e=>{if(valido)falla(e.message)});return()=>{valido=false}},[fecha]);
 const mover=tipo==='Reprogramar',crear=tipo==='Nueva solicitud',bloqueo=tipo==='Bloquear horario'||tipo==='Simular evento';
 const horas=vista.fecha===fecha?vista.libres[sede].filter(h=>esFuturo(fecha,h,ahora)):[];
 function submit(e){
  e.preventDefault();const p=Object.fromEntries(new FormData(e.target));
  const num=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
  if(bloqueo)enviar({accion:tipo==='Simular evento'?'externo':'bloquear',inicio:num(p.inicio),fin:num(p.fin)});
  else if(crear||mover)enviar({accion:mover?'mover':'crear',id:cita?.id,sede,inicio:Number(p.turno),paciente:p.paciente,destino:fecha});
  else enviar({accion:'cancelar',id:cita.id});
 }
 return <div className="fondo"><form role="dialog" aria-label={tipo} onSubmit={submit}><div className="linea"><h2>{tipo}</h2><button type="button" aria-label="Cerrar" onClick={cerrar}><X size={18}/></button></div>
 {cita?.paciente&&<p>{cita.paciente} · {cita.sede} · {minutos(cita.inicio)}</p>}
 {mover&&<label>Nueva fecha<input type="date" required min={ahora.hoy} value={fecha} onChange={e=>cambiar(e.target.value)}/></label>}
 {crear&&<label>Paciente ficticio<input name="paciente" autoFocus required minLength={2} maxLength={80} placeholder="Nombre y apellido"/></label>}
 {(crear||mover)&&<><label>Consultorio<select value={sede} onChange={e=>elegir(e.target.value)}><option>Pachuca</option><option>Actopan</option></select></label>
 <label>Hora disponible<select key={sede+fecha+vista.fecha} name="turno" required defaultValue={crear&&sede===cita?.sede&&horas.includes(cita.inicio)?cita.inicio:''}><option value="">{vista.fecha!==fecha?'Consultando…':horas.length?'Selecciona una hora':'Sin horarios disponibles'}</option>{horas.map(h=><option key={h} value={h}>{minutos(h)}</option>)}</select></label></>}
 {bloqueo&&<><label>Desde<input name="inicio" type="time" defaultValue="09:00" required/></label><label>Hasta<input name="fin" type="time" defaultValue="09:30" required/></label><p>Se aplica a las dos sedes del médico en la fecha seleccionada.</p></>}
 {!bloqueo&&!mover&&!crear&&<p>¿Quieres retirar esta cita de la agenda? Esta prueba no enviará mensajes.</p>}
 {alerta}{fallo}<button className="principal" disabled={busy||((crear||mover)&&!horas.length)}>{crear?'Guardar solicitud':mover?'Guardar cambio':'Confirmar'}</button></form></div>
}
createRoot(document.getElementById('root')).render(<App/>);
