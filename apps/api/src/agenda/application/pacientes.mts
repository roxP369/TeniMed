import type {Conexion} from '../../../database.mts';
import {exigir} from './regla.mts';

const limpiar=(v:unknown)=>typeof v==='string'?v.trim().replace(/\s+/g,' '):'';
function numero(valor:string){
  const limpio=valor.replace(/[\s().-]/g,'');
  return /^(?:\+?52)?\d{10}$/.test(limpio)?limpio.slice(-10):'';
}

export async function buscarPacientes(db:Conexion,valor:unknown){
  const texto=limpiar(valor);
  exigir(texto.length<=80 && (texto.length>=2||/^\d$/.test(texto)),'Escribe el nombre, teléfono o folio');
  const folio=texto.replace(/^P-?/i,'').replace(/^0+/,'');
  const resultado=await db.query(
    "SELECT id,nombre,nacimiento::text,telefono,principal FROM pacientes "+
    "WHERE id::text=$1 OR telefono=$2 OR strpos(lower(nombre),lower($3))>0 "+
    "ORDER BY (id::text=$1) DESC, principal DESC,nombre,id LIMIT 20",
    [folio,numero(texto)||null,texto]);
  return resultado.rows;
}

export async function identificar(db:Conexion,p:any,hoy:string){
  if(p.pacienteId!==undefined){
    exigir(Number.isInteger(p.pacienteId)&&p.pacienteId>0,'Folio inválido');
    const ficha=(await db.query('SELECT id,nombre FROM pacientes WHERE id=$1',[p.pacienteId])).rows[0];
    exigir(ficha,'No se encontró el paciente');
    return ficha;
  }
  const nombre=limpiar(p.paciente), nacimiento=limpiar(p.nacimiento);
  const fecha=new Date(nacimiento+'T12:00:00Z');
  exigir(nombre.length>=2&&nombre.length<=80&&/\p{L}/u.test(nombre)&&!/^P-?\d+$/i.test(nombre),'Selecciona un paciente o escribe su nombre completo');
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(nacimiento)&&nacimiento>='0001-01-01'&&nacimiento<=hoy&&
    Number.isFinite(+fecha)&&fecha.toISOString().startsWith(nacimiento),'Revisa la fecha de nacimiento');
  const telefono=numero(limpiar(p.telefono))||null;
  exigir(!limpiar(p.telefono)||telefono,'Usa un teléfono de México de 10 dígitos');
  const correo=limpiar(p.correo)||null;
  exigir(!correo||(correo.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)),'Revisa el correo');
  const iguales=await db.query('SELECT id FROM pacientes WHERE lower(nombre)=lower($1) AND (nacimiento=$2 OR nacimiento IS NULL)',[nombre,nacimiento]);
  exigir(!iguales.rows.length||p.homonimo===true,'Hay un registro similar. Busca el folio o confirma que es otra persona.');
  const compartido=telefono && (await db.query('SELECT id FROM pacientes WHERE telefono=$1 LIMIT 1',[telefono])).rows.length;
  exigir(!compartido||p.autorizado===true,'El teléfono ya tiene un perfil. Confirma la autorización para compartirlo.');
  return (await db.query('INSERT INTO pacientes(nombre,nacimiento,telefono,correo,principal) VALUES ($1,$2,$3,$4,$5) RETURNING id,nombre',
    [nombre,nacimiento,telefono,correo,Boolean(telefono&&!compartido)])).rows[0];
}
