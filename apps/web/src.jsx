import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {CalendarDays,Clock3,CalendarPlus,ShieldCheck,LogOut,LockKeyhole,CheckCheck,CalendarX2,ChevronLeft,ChevronRight,X,TriangleAlert,HeartPulse,Inbox} from 'lucide-react';
import '@fontsource-variable/manrope';
import './style.css';
import {Especiales,detalle} from './Especiales.jsx';
import {Horarios} from './Horarios.jsx';
import {Paciente,folio} from './Paciente.jsx';
import {horaConsultorio,esFuturo,permiteSolicitud} from '../shared/horario.mts';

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

async function api(body,fecha=''){
 const r=await fetch('/api'+(fecha?'?fecha='+fecha:''),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 const data=await r.json();
 if(!r.ok)throw Error(data.error);
 return data;
}
function Logo(){return <strong className="logo"><HeartPulse/>TeniMed</strong>}
function Plazo({vence}){
 const m=Math.ceil((Date.parse(vence)-Date.now())/60000);
 const tiempo=m>=60?Math.floor(m/60)+' h '+m%60+' min':m+' min';
 return <span className={'plazo '+(m<=30?'urgente':m<=120?'pronto':'vigente')}>
   <Clock3 size={14}/>{m>0?'Vence en '+tiempo:'Expirada'}
 </span>;
}
function App(){
 const ahora=useHoraConsultorio();
 const [d,set]=useState(null),[err,error]=useState(''),[modal,abrir]=useState(null),[filtro,filtrar]=useState('Todas'),[busy,ocupado]=useState(false);
 async function tarea(fn){
   if(busy)return;
   ocupado(true);error('');
   try{await fn()}catch(e){error(e.message)}finally{ocupado(false)}
 }
 const cargar=f=>tarea(async()=>set(await api(null,f)));
 useEffect(()=>{cargar(fechaLocal())},[]);
 // Refrescar al cambiar el minuto y justo al vencer el próximo plazo.
 useEffect(()=>{
   if(!d?.fecha||busy)return;
   let activo=true;
   const refrescar=()=>api(null,d.fecha).then(v=>{
     if(activo){if(!v.fecha)abrir(null);set(v)}
   }).catch(e=>{if(activo)error(e.message)});
   const siguiente=Math.min(...[...d.citas,...d.avisos].filter(c=>c.vence).map(c=>Date.parse(c.vence)));
   const timer=setTimeout(refrescar,Math.max(500,Math.min(60020-Date.now()%60000,siguiente-Date.now()+50)));
   const volver=()=>{if(!document.hidden)refrescar()};
   document.addEventListener('visibilitychange',volver);
   return ()=>{activo=false;clearTimeout(timer);document.removeEventListener('visibilitychange',volver)};
 },[d,busy]);
 const alerta=err&&<p className="aviso" role="alert">{err}</p>;
 if(!d)return <main><Logo/>{alerta||'Abriendo consultorio…'}</main>;
 if(d.activo===false)return <div className="login"><form onSubmit={e=>{
   e.preventDefault();const clave=e.target.clave.value;
   tarea(async()=>{await api({accion:d.primera?'crearCuenta':'entrar',clave});set(await api(null,fechaLocal()))})
 }}>
 <Logo/><small>CONSULTORIO · PILOTO LOCAL</small><h1>{d.primera?'Configura tu acceso':'Bienvenida de nuevo'}</h1>
 <p>{d.primera?'Elige una contraseña exclusiva para esta prueba local. Guárdala para volver a entrar.':'Entra a la agenda del consultorio.'}</p>
 <label>Contraseña<input name="clave" required type="password" autoComplete={d.primera?'new-password':'current-password'} minLength={12} maxLength={128} placeholder="Mínimo 12 caracteres"/></label>
 {alerta}<button disabled={busy} className="principal"><LockKeyhole size={18}/>{d.primera?'Crear acceso local':'Iniciar sesión'}</button>
 <p className="nota">Usa solo pacientes ficticios. La información queda en este equipo.</p></form></div>;
 const {fecha}=d,{hoy}=ahora;
 const libres=Object.entries(d.futuros).map(([s,horas])=>[s,horas.filter(h=>esFuturo(fecha,h,ahora))]);
 const hayHorarios=libres.some(([,horas])=>horas.length);
 const haySolicitudes=libres.some(([s,horas])=>horas.some(h=>!d.privados[s].includes(h)&&permiteSolicitud(fecha,h,d.reglas.anticipacion)));
 const lista=d.citas.filter(c=>filtro==='Todas'||c.sede===filtro);
 const pendientes=lista.filter(c=>c.estado==='pendiente'),confirmadas=lista.filter(c=>c.estado==='confirmada');
 const expiradas=d.expiradas.filter(c=>filtro==='Todas'||c.sede===filtro);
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
 <div><strong>{c.paciente} · {folio(c.paciente_id)}</strong><div className="detalle">{minutos(c.inicio)} · {c.sede}{c.conflicto&&' · Conflicto'}</div>{c.vence&&<Plazo vence={c.vence}/>}</div></div>{acciones(c)}</article>}
 return <>
 <header><Logo/><div className="acciones"><span className="nota">Piloto local · Datos ficticios</span><button onClick={()=>tarea(async()=>{await api({accion:'salir'});location.reload()})}><LogOut size={17}/>Salir</button></div></header>
 <main>
 <div className="linea"><div><small>TRAUMATOLOGÍA</small><h1>Agenda del consultorio</h1></div>
 <div className="acciones"><button onClick={()=>mostrar('Horario semanal')}><CalendarDays size={17}/>Horarios</button><button onClick={()=>mostrar('Fechas especiales')}>Fechas especiales</button><button onClick={()=>mostrar('Plazos de solicitud')}><Clock3 size={17}/>Plazos</button><button onClick={()=>mostrar('Bloquear horario')}><CalendarX2 size={17}/>Bloquear horario</button><button disabled={!hayHorarios||busy} onClick={()=>mostrar('Cita directa')}>Cita directa</button><button className="principal" disabled={!haySolicitudes||busy} onClick={()=>mostrar('Nueva solicitud')}><CalendarPlus size={18}/>Nueva solicitud</button></div></div>
 <div className="linea controles"><div className="acciones"><button aria-label="Día anterior" onClick={()=>cargar(sumar(fecha,-1))}><ChevronLeft size={17}/></button><input type="date" aria-label="Fecha de agenda" value={fecha} onChange={e=>e.target.value&&cargar(e.target.value)}/><button aria-label="Día siguiente" onClick={()=>cargar(sumar(fecha,1))}><ChevronRight size={17}/></button><button onClick={()=>cargar(hoy)}>Hoy</button></div>
 <div className="acciones">{['Todas','Pachuca','Actopan'].map(s=><button key={s} aria-pressed={s===filtro} onClick={()=>filtrar(s)}>{s!=='Todas'&&<i className={s}/ >}{s}</button>)}</div></div>
 {!modal&&alerta}
 {d.excepciones.filter(e=>e.desde<=fecha&&fecha<=e.hasta).map(e=><p className="aviso" key={e.id}>{detalle(e)}</p>)}
 {d.avisos.length>0&&<section className="avisos" aria-label="Próximos vencimientos">
   <h2>Solicitudes por vencer · Todas las sedes</h2>
   {d.avisos.map(c=><article key={c.id}><strong>{c.paciente} · {folio(c.paciente_id)}</strong>
     <span>{c.fecha.split('-').reverse().join('/')} · {minutos(c.inicio)}</span><Plazo vence={c.vence}/>
     <button onClick={()=>{filtrar('Todas');cargar(c.fecha)}}>Ver día</button></article>)}
 </section>}
 {conflictos.length>0&&<div className="aviso" role="alert"><TriangleAlert size={18}/> <b>Conflicto de horario</b> · {conflictos.map(c=>c.paciente+' · '+folio(c.paciente_id)+' ('+minutos(c.inicio)+', '+c.sede+')').join(', ')}. La cita se conserva. Puedes moverla, cancelarla o retirar el evento simulado. <button onClick={()=>filtrar('Todas')}>Ver todas</button></div>}
 <div className="stats">{[[Clock3,'Por aprobar',pendientes.length],[CheckCheck,'Confirmadas',confirmadas.length],[CalendarDays,'Horarios libres',libres.filter(([s])=>filtro==='Todas'||s===filtro).flatMap(([,h])=>h).length]].map(([Icon,label,n])=><div key={label}><Icon/><span>{label}</span><b>{n}</b></div>)}</div>
 <div className="grid"><div>
 <section><h2>Solicitudes pendientes</h2>{pendientes.map(fila)}{!pendientes.length&&<div className="vacio"><Inbox/>Sin solicitudes pendientes</div>}</section>
 <section><h2>Citas confirmadas</h2>{confirmadas.map(fila)}{!confirmadas.length&&<p>Las citas aprobadas aparecerán aquí.</p>}</section>
 {expiradas.length>0&&<section className="historial"><h2>Solicitudes expiradas</h2>
 {expiradas.map(c=><article key={c.id}><div><strong>{c.paciente} · {folio(c.paciente_id)}</strong>
 <div className="detalle">{minutos(c.inicio)} · {c.sede} · Expiró el {new Date(c.vence).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'short',timeStyle:'short'})}</div></div>
 {c.recuperada?<span className="nota">Recuperada</span>:<button onClick={()=>mostrar('Recuperar solicitud',c)}>Recuperar</button>}</article>)}
 </section>}</div>
 <aside><section><small>DISPONIBILIDAD</small><h2 className="fecha">{titulo}</h2><p className="nota">Anticipación mínima de {d.reglas.anticipacion} h para solicitudes. Los turnos marcados con * requieren autorización del consultorio.</p>
 {libres.filter(([s])=>filtro==='Todas'||s===filtro).map(([s,horas])=><div key={s}><h3><i className={s}/>{s}</h3><div className="horas">{horas.length?horas.map(h=>{
   const normal=permiteSolicitud(fecha,h,d.reglas.anticipacion);
   const privado=d.privados[s].includes(h);
   return <button className={privado?'privado':''} key={h} onClick={()=>mostrar(normal&&!privado?'Nueva solicitud':'Cita directa',{sede:s,inicio:h})}>{minutos(h)}{privado&&' · Privado'}{!normal&&' *'}</button>
 }):'Sin horarios disponibles'}</div></div>)}</section>
 <section><h2>Bloqueos del día</h2>{d.bloques.map(b=><article key={b.id}><div><b>{minutos(b.inicio)} – {minutos(b.fin)}</b><div className="detalle">{b.origen==='externo'?'Evento simulado':'Bloqueo interno'}</div></div><button onClick={()=>ejecutar({accion:'quitar',id:b.id})}>Quitar</button></article>)}
 <p className="nota">Prueba qué ocurre cuando el médico añade un evento en su calendario personal.</p><button onClick={()=>mostrar('Simular evento')}>Simular evento externo</button></section></aside></div>
 </main>
 {modal?.tipo==='Fechas especiales'?<Especiales d={d} filtro={filtro} hoy={hoy} enviar={ejecutar} cerrar={()=>{abrir(null);error('')}} alerta={alerta} busy={busy}/>:modal?.tipo==='Horario semanal'?<Horarios horario={d.horario} inicial={filtro} enviar={ejecutar} cerrar={()=>{abrir(null);error('')}} alerta={alerta} busy={busy}/>:modal&&<Formulario {...modal} ahora={ahora} d={d} filtro={filtro} enviar={ejecutar} cerrar={()=>{abrir(null);error('')}} alerta={alerta} busy={busy}/>}</>
}
function Formulario({tipo,cita,ahora,d,filtro,enviar,cerrar,alerta,busy}){
 const recuperar=tipo==='Recuperar solicitud',configurar=tipo==='Plazos de solicitud';
 const directa=tipo==='Cita directa';
 const inicial=directa?d.futuros:d.libres;
 const [sede,elegir]=useState(cita?.sede||(filtro==='Todas'?Object.keys(inicial).find(s=>inicial[s].length)||'Pachuca':filtro));
 const [turno,seleccionar]=useState((directa||recuperar||tipo==='Nueva solicitud')&&cita?String(cita.inicio):'');
 const [vista,ver]=useState(d);
 const [fecha,cambiar]=useState((recuperar||tipo==='Reprogramar')&&d.fecha<ahora.hoy?ahora.hoy:d.fecha);
 const [fallo,falla]=useState('');
 useEffect(()=>{let valido=true;if(fecha&&fecha!==d.fecha)api(null,fecha).then(v=>{if(valido&&v.libres)ver(v)}).catch(e=>{if(valido)falla(e.message)});return()=>{valido=false}},[fecha,d]);
 const mover=tipo==='Reprogramar',crear=tipo==='Nueva solicitud',bloqueo=tipo==='Bloquear horario'||tipo==='Simular evento';
 const seleccion=crear||directa||mover||recuperar;
 const opciones=fecha===d.fecha?d:vista;
 const horas=opciones.fecha!==fecha?[]:!crear?opciones.futuros[sede].filter(h=>esFuturo(fecha,h,ahora)):
   opciones.libres[sede].filter(h=>permiteSolicitud(fecha,h,d.reglas.anticipacion));
 const elegido=turno!==''&&horas.includes(Number(turno));
 const excepcion=elegido&&!crear&&!permiteSolicitud(fecha,Number(turno),d.reglas.anticipacion);
 const inmediata=excepcion&&mover&&cita.estado==='pendiente'&&!esFuturo(fecha,Number(turno),horaConsultorio(new Date(Date.now()+1800000)));
 function submit(e){
  e.preventDefault();const p=Object.fromEntries(new FormData(e.target));
  const num=t=>{const [h,m]=t.split(':').map(Number);return h*60+m};
  if(configurar)enviar({accion:'configurar',plazo:Number(p.plazo),anticipacion:Number(p.anticipacion)});
  else if(seleccion&&elegido)enviar({accion:recuperar?'recuperar':mover?'mover':directa?'directa':'crear',
    id:cita?.id,sede,inicio:Number(turno),paciente:p.paciente,destino:fecha,
    pacienteId:p.pacienteId?Number(p.pacienteId):undefined,nacimiento:p.nacimiento,telefono:p.telefono,correo:p.correo,
    autorizado:p.autorizado==='on',homonimo:p.homonimo==='on',consentimiento:p.consentimiento==='on',
    excepcion:p.excepcion==='on',confirmarAhora:p.confirmarAhora==='on'});
  else if(bloqueo)enviar({accion:tipo==='Simular evento'?'externo':'bloquear',inicio:num(p.inicio),fin:num(p.fin)});
  else if(!seleccion)enviar({accion:'cancelar',id:cita.id});
 }
 return <div className="fondo"><form role="dialog" aria-label={tipo} onSubmit={submit}><div className="linea"><h2>{tipo}</h2><button type="button" aria-label="Cerrar" onClick={cerrar}><X size={18}/></button></div>
 {cita?.paciente&&<p>{cita.paciente} · {folio(cita.paciente_id)} · {cita.sede} · {minutos(cita.inicio)}</p>}
 {configurar&&<>
 <label>Plazo para aprobar (horas)<input type="number" name="plazo" min="1" max="168" required defaultValue={d.reglas.plazo}/></label>
 <label>Anticipación mínima (horas)<input type="number" name="anticipacion" min="1" max="168" required defaultValue={d.reglas.anticipacion}/></label>
 <p>El plazo se aplica a solicitudes nuevas. Cada solicitud vence como máximo 30 minutos antes de la consulta.</p></>}
 {(mover||recuperar)&&<label>Nueva fecha<input type="date" required min={ahora.hoy} value={fecha} onChange={e=>{cambiar(e.target.value);seleccionar('')}}/></label>}
 {(crear||directa)&&<Paciente api={api} hoy={ahora.hoy}/>}
 {seleccion&&<><label>Consultorio<select value={sede} onChange={e=>{elegir(e.target.value);seleccionar('')}}><option>Pachuca</option><option>Actopan</option></select></label>
 <label>Hora disponible<select name="turno" value={elegido?turno:''} required onChange={e=>seleccionar(e.target.value)}><option value="">{opciones.fecha!==fecha?'Consultando…':horas.length?'Selecciona una hora':'Sin horarios disponibles'}</option>{horas.map(h=><option key={h} value={h}>{minutos(h)}{opciones.privados[sede].includes(h)&&' · Privado'}</option>)}</select></label></>}
 {directa&&<p>La cita se guardará confirmada.</p>}
 {excepcion&&<div className="aviso" key={fecha+sede+turno+d.reglas.anticipacion}>
 <label className="aceptacion"><input name="excepcion" type="checkbox" required/>Autorizo una excepción al mínimo de {d.reglas.anticipacion} h para este turno.</label>
 {inmediata&&<label className="aceptacion"><input name="confirmarAhora" type="checkbox" required/>Faltan 30 minutos o menos. El paciente aceptó y confirmo la cita ahora.</label>}
 </div>}
 {bloqueo&&<><label>Desde<input name="inicio" type="time" defaultValue="09:00" required/></label><label>Hasta<input name="fin" type="time" defaultValue="09:30" required/></label><p>Se aplica a las dos sedes del médico en la fecha seleccionada.</p></>}
 {recuperar&&<>
 {(!d.futuros[cita.sede].includes(cita.inicio))&&<p>El turno original ya no está disponible. Elige otra hora o fecha.</p>}
 <label key={fecha+sede+turno} className="aceptacion"><input name="consentimiento" type="checkbox" required/>El paciente volvió a confirmar la fecha, la sede y la hora elegidas.</label></>}
 {!bloqueo&&!seleccion&&!configurar&&<p>¿Quieres retirar esta cita de la agenda? Esta prueba no enviará mensajes.</p>}
 {alerta}{fallo}<button className="principal" disabled={busy||(seleccion&&!elegido)}>{directa?'Confirmar cita':inmediata?'Mover y confirmar':configurar?'Guardar plazos':recuperar?'Confirmar recuperación':crear?'Guardar solicitud':mover?'Guardar cambio':'Confirmar'}</button></form></div>
}
createRoot(document.getElementById('root')).render(<App/>);
