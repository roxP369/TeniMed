import React,{useEffect,useState} from 'react';

export const folio=id=>'P-'+String(id).padStart(5,'0');
const perfil=p=>!p.telefono?'Sin teléfono':p.principal?'Principal':'Secundario';
function Resumen({p}){
 return <span><strong>{p.nombre} · {folio(p.id)}</strong><br/>
 <span className="detalle">{p.nacimiento?.split('-').reverse().join('/')||'Nacimiento por completar'} · {perfil(p)}
 {p.telefono&&' · '+p.telefono}</span></span>;
}

function useBusqueda(api,texto){
 const [datos,guardar]=useState({resultados:[]});
 useEffect(()=>{
   if(texto.length<2)return;
   let activo=true;
   const timer=setTimeout(()=>api({accion:'buscarPacientes',texto}).then(resultados=>{
     if(activo)guardar({texto,resultados});
   }).catch(()=>{if(activo)guardar({texto,resultados:[],error:true})}),250);
   return ()=>{activo=false;clearTimeout(timer)};
 },[api,texto]);
 return datos.texto===texto?datos:{resultados:[],cargando:texto.length>=2};
}

export function Paciente({api,hoy}){
 const [ficha,usar]=useState(null);
 const [nombre,cambiar]=useState(''),[telefono,contacto]=useState(''),[fecha,nacer]=useState('');
 const consulta=nombre.trim().replace(/\s+/g,' ');
 const numero=telefono.replace(/[\s().-]/g,'').replace(/^(?:\+?52)(?=\d{10}$)/,'');
 const nombres=useBusqueda(api,consulta);
 const contactos=useBusqueda(api,numero.length===10?numero:'');
 const resultados=[...new Map([...nombres.resultados,...contactos.resultados].map(p=>[p.id,p])).values()];
 const similar=nombres.resultados.some(p=>p.nombre.toLowerCase()===consulta.toLowerCase()&&(!p.nacimiento||p.nacimiento===fecha));
 const compartido=contactos.resultados.some(p=>p.telefono===numero);
 if(ficha)return <div className="ficha">
   <input type="hidden" name="pacienteId" value={ficha.id}/>
   <Resumen p={ficha}/><button type="button" onClick={()=>usar(null)}>Cambiar paciente</button>
 </div>;
 return <div className="pacientes">
   <label>Paciente ficticio<input name="paciente" pattern=".*\p{L}.*" title="Selecciona una ficha o escribe el nombre del paciente"  autoFocus required minLength={2} maxLength={80} value={nombre}
     onChange={e=>cambiar(e.target.value)} placeholder="Nombre, folio o teléfono" autoComplete="off"/></label>
   <div className="nota">Selecciona una ficha existente o escribe el nombre completo para crear una.</div>
   {(nombres.error||contactos.error)&&<p role="alert">No se pudieron consultar las coincidencias. Vuelve a intentar.</p>}
   {resultados.length>0&&<div className="coincidencias" aria-label="Pacientes encontrados">
     {resultados.map(p=><button type="button" key={p.id} onClick={()=>usar(p)}><Resumen p={p}/></button>)}
   </div>}
   <label>Fecha de nacimiento<input type="date" name="nacimiento" required max={hoy} value={fecha} onChange={e=>nacer(e.target.value)}/></label>
   <label>WhatsApp (opcional)<input type="tel" name="telefono" value={telefono} onChange={e=>contacto(e.target.value)} placeholder="10 dígitos" maxLength={22}/></label>
   {compartido&&<label key={numero+nombre+fecha} className="aceptacion"><input type="checkbox" name="autorizado" required/>Verifiqué la autorización para vincular a este paciente como secundario del número compartido.</label>}
   {similar&&<label key={consulta+fecha} className="aceptacion"><input type="checkbox" name="homonimo" required/>Revisé las coincidencias y confirmo que es otra persona.</label>}
   <label>Correo (opcional)<input type="email" name="correo" maxLength={254} placeholder="Correo de contacto"/></label>
 </div>;
}
