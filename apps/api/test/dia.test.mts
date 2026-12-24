import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conectar} from '../database.mts';
import {dia,modificar} from '../src/agenda/application/dia.mts';

test('Dos sedes y conflicto posterior a una confirmación',async t=>{
 const base=await conectar('memory://');
 t.after(()=>base.cerrar());
 const fecha='2099-01-02'; // viernes
 await base.db.query("INSERT INTO personal VALUES (1,'test','test')");
 const ejecutar=(accion:string,extra={})=>base.transaccion(cx=>modificar(cx,{fecha,accion,...extra}));
 const registro={inicio:540,sede:'Pachuca',paciente:'Luis Pérez',nacimiento:'1990-01-01'};
 const estado=await ejecutar('crear',registro);
 const id=estado.citas[0].id;
 await assert.rejects(ejecutar('crear',{...registro,paciente:'Otra persona'}),/ocupado/);
 await ejecutar('aprobar',{id});
 const rango={inicio:540,fin:570};
 await assert.rejects(ejecutar('bloquear',rango),/Luis/);
 const cruce=await ejecutar('externo',rango);
 assert.equal(cruce.citas[0].conflicto,true);
 assert.equal(cruce.citas[0].estado,'confirmada');
 await assert.rejects(ejecutar('mover',{id,destino:fecha,inicio:540,sede:'Pachuca'}),/ocupado/);
 const nueva=await ejecutar('mover',{id,destino:fecha,inicio:810,sede:'Actopan'});
 assert.equal(nueva.citas[0].conflicto,false);
 assert.equal(nueva.citas[0].sede,'Actopan');
 assert.ok(!nueva.libres.Pachuca.includes(540));
 await ejecutar('quitar',{id:cruce.bloques[0].id});
 assert.ok((await dia(base.db,fecha)).libres.Pachuca.includes(540));
 await ejecutar('cancelar',{id});
 assert.equal((await dia(base.db,fecha)).citas.length,0);
});
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('Una cita persiste al cerrar y volver a abrir PostgreSQL integrado',async()=>{
 const path=mkdtempSync(join(tmpdir(),'tenimed-db-'));
 const uno=await conectar(path);
 await uno.db.query("INSERT INTO personal VALUES (1,'test','test')");
 const fecha='2099-01-02';
 await uno.transaccion(cx=>modificar(cx,{fecha,accion:'crear',sede:'Pachuca',paciente:'Prueba',nacimiento:'1990-01-01',inicio:540}));
 await uno.cerrar();
 const dos=await conectar(path);
 try{assert.equal((await dia(dos.db,fecha)).citas[0].paciente,'Prueba')}finally{await dos.cerrar()}
});

import {horaConsultorio} from '../../shared/horario.mts';

test('La fecha cambia a medianoche de Hidalgo, no a medianoche UTC',()=>{
 assert.deepEqual(horaConsultorio(new Date('2026-12-21T05:59:59Z')),{hoy:'2026-12-20',minuto:1439});
 assert.deepEqual(horaConsultorio(new Date('2026-12-21T06:00:00Z')),{hoy:'2026-12-21',minuto:0});
});


async function piloto(t:import('node:test').TestContext){
 const base=await conectar('memory://');
 t.after(()=>base.cerrar());
 await base.db.query("INSERT INTO personal VALUES (1,'test','test')");
 const fecha='2026-12-21'; // lunes
 let ahora=new Date('2026-12-21T07:00:00-06:00');
 const reloj=()=>ahora;
 return {fecha,
  avanzar:(valor:string)=>{ahora=new Date(valor+'-06:00')},
  consultar:(f=fecha)=>dia(base.db,f,undefined,reloj),
  ejecutar:(accion:string,extra={})=>base.transaccion(cx=>modificar(cx,{fecha,accion,...extra},reloj))};
}
const registro={sede:'Pachuca',inicio:540,paciente:'Prueba',nacimiento:'1990-01-01'};

test('Admite dos horas exactas de anticipación y expira 30 minutos antes',async t=>{
 const {fecha,avanzar,consultar,ejecutar}=await piloto(t);
 assert.deepEqual((await consultar()).libres.Pachuca,[540,570]);
 assert.deepEqual((await consultar('2026-12-18')).libres,{Pachuca:[],Actopan:[]});
 assert.deepEqual((await consultar('2026-12-23')).libres.Pachuca,[480,510,540,570]);
 await assert.rejects(ejecutar('crear',{...registro,fecha:'2026-12-18'}),/futura/);
 avanzar('2026-12-21T07:00:01');
 await assert.rejects(ejecutar('crear',registro),/anticipación/);
 avanzar('2026-12-21T07:00:00');
 const creada=await ejecutar('crear',registro);
 const {id,vence}=creada.citas[0];
 assert.equal(new Date(vence).toISOString(),'2026-12-21T14:30:00.000Z');
 assert.equal(creada.avisos.length,1);
 avanzar('2026-12-21T08:29:59');
 assert.equal((await consultar()).citas.length,1);
 avanzar('2026-12-21T08:30:00');
 await assert.rejects(ejecutar('aprobar',{id}),/venció/);
 await assert.rejects(ejecutar('mover',{id,destino:fecha,sede:'Actopan',inicio:810}),/venció/);
 assert.equal((await consultar()).expiradas[0].id,id);
 avanzar('2026-12-21T09:00:00');
 await assert.rejects(ejecutar('crear',registro),/futura/);
 assert.deepEqual((await consultar()).futuros.Pachuca,[570]);
});

test('El plazo libera paciente y turno, respeta bloqueos y exige nuevo consentimiento',async t=>{
 const {avanzar,consultar,ejecutar}=await piloto(t);
 const fecha='2026-12-25';
 const {id}=(await ejecutar('crear',{...registro,fecha})).citas[0];
 await assert.rejects(ejecutar('configurar',{plazo:0,anticipacion:1}),/enteras/);
 await ejecutar('configurar',{plazo:6,anticipacion:1});
 avanzar('2026-12-22T05:00:00');
 assert.equal((await consultar()).avisos[0].id,id);
 avanzar('2026-12-22T07:00:00');
 assert.ok((await consultar(fecha)).libres.Pachuca.includes(540));
 const recuperar={...registro,id,fecha,destino:fecha};
 await assert.rejects(ejecutar('recuperar',recuperar),/paciente/);
 const datos={...recuperar,consentimiento:true};
 const bloque=(await ejecutar('externo',{fecha,inicio:540,fin:570})).bloques[0];
 await assert.rejects(ejecutar('recuperar',datos),/ocupado/);
 await ejecutar('quitar',{fecha,id:bloque.id});
 const otra=await ejecutar('crear',{...registro,fecha,paciente:'Otra'});
 assert.equal(new Date(otra.citas[0].vence).toISOString(),'2026-12-22T19:00:00.000Z');
 await assert.rejects(ejecutar('recuperar',datos),/ocupado/);
 const recuperada=await ejecutar('recuperar',{...datos,inicio:570,paciente:'Falso'});
 assert.equal(recuperada.citas[1].paciente,'Prueba');
 assert.equal(recuperada.citas[1].estado,'confirmada');
 assert.equal(recuperada.expiradas[0].recuperada,recuperada.citas[1].id);
 await assert.rejects(ejecutar('recuperar',datos),/recuperación/);
 avanzar('2026-12-26T12:00:00');
 assert.equal((await consultar(fecha)).citas[0].estado,'confirmada');
});

test('Una pendiente vencida otro día no impide reservar y mover no reinicia el plazo',async t=>{
 const {ejecutar,avanzar}=await piloto(t);
 const fecha='2026-12-25';
 const {id,vence,paciente_id}=(await ejecutar('crear',{...registro,fecha})).citas[0];
 avanzar('2026-12-21T09:00:00');
 const movida=await ejecutar('mover',{fecha,id,destino:fecha,sede:'Actopan',inicio:810});
 assert.deepEqual(movida.citas[0].vence,vence);
 avanzar('2026-12-22T07:00:00');
 const nueva=await ejecutar('crear',{...registro,pacienteId:paciente_id,fecha:'2026-12-23'});
 assert.equal(nueva.citas.length,1);
});

test('Una confirmada no expira y solo se mueve a turnos futuros',async t=>{
 const {fecha,ejecutar,avanzar,consultar}=await piloto(t);
 const {id}=(await ejecutar('crear',registro)).citas[0];
 await ejecutar('aprobar',{id});
 avanzar('2026-12-21T09:00:00');
 assert.equal((await consultar()).citas[0].estado,'confirmada');
 await assert.rejects(ejecutar('mover',{id,destino:fecha,sede:'Pachuca',inicio:510}),/futura/);
 const cambio=await ejecutar('mover',{id,destino:fecha,sede:'Pachuca',inicio:570,excepcion:true});
 assert.equal(cambio.citas[0].estado,'confirmada');
 assert.equal(cambio.citas[0].vence,null);
 await ejecutar('cancelar',{id});
 assert.equal((await consultar()).citas.length,0);
});

test('Recuperar el horario original exige que continúe libre y no haya otra cita activa',async t=>{
 const {ejecutar,avanzar}=await piloto(t);
 const fecha='2026-12-25';
 const {id,paciente_id}=(await ejecutar('crear',{...registro,fecha})).citas[0];
 avanzar('2026-12-22T08:00:00');
 const datos={...registro,fecha,id,destino:fecha,consentimiento:true};
 const otra=await ejecutar('crear',{...registro,pacienteId:paciente_id,fecha,inicio:570});
 await assert.rejects(ejecutar('recuperar',datos),/activa/);
 await ejecutar('cancelar',{id:otra.citas[0].id,fecha});
 const resultado=await ejecutar('recuperar',datos);
 assert.equal(resultado.citas[0].inicio,540);
 assert.equal(resultado.citas[0].estado,'confirmada');
 assert.equal(resultado.expiradas[0].id,id);
});

test('Con 48 horas de anticipación, solo el consultorio puede reservar una excepción libre',async t=>{
 const {ejecutar,fecha,consultar}=await piloto(t);
 await ejecutar('configurar',{plazo:24,anticipacion:48});
 const datos={...registro,excepcion:true};
 assert.deepEqual((await consultar()).libres.Pachuca,[]);
 await assert.rejects(ejecutar('crear',datos),/anticipación/);
 await assert.rejects(ejecutar('directa',registro),/excepción/);
 await ejecutar('bloquear',{inicio:480,fin:510});
 await assert.rejects(ejecutar('directa',{...datos,inicio:480}),/ocupado/);
 const directa=await ejecutar('directa',datos);
 assert.equal(directa.citas[0].estado,'confirmada');
 await assert.rejects(ejecutar('directa',{...datos,paciente:'Otra'}),/ocupado/);
 const futura='2026-12-25';
 const {id}=(await ejecutar('crear',{...registro,paciente:'Otra',fecha:futura})).citas[0];
 const cambio={fecha:futura,id,destino:fecha,sede:'Actopan',inicio:810};
 await assert.rejects(ejecutar('mover',cambio),/excepción/);
 const movida=await ejecutar('mover',{...cambio,excepcion:true});
 assert.equal(movida.citas.find(c=>c.id===id).estado,'pendiente');
});

test('Una pendiente adelantada a los próximos 30 minutos requiere confirmación explícita',async t=>{
 const {ejecutar,fecha,avanzar}=await piloto(t);
 const {id}=(await ejecutar('crear',{...registro,fecha:'2026-12-25'})).citas[0];
 avanzar('2026-12-21T08:30:00');
 const datos={...registro,fecha:'2026-12-25',id,destino:fecha,excepcion:true};
 await assert.rejects(ejecutar('mover',datos),/confirmar/);
 const cambio=await ejecutar('mover',{...datos,confirmarAhora:true});
 assert.equal(cambio.citas[0].estado,'confirmada');
});

test('La recuperación cercana exige consentimiento y autorización de la excepción',async t=>{
 const {ejecutar,fecha,avanzar}=await piloto(t);
 const {id}=(await ejecutar('crear',registro)).citas[0];
 avanzar('2026-12-21T08:30:00');
 const datos={...registro,id,destino:fecha,consentimiento:true};
 await assert.rejects(ejecutar('recuperar',datos),/excepción/);
 const cambio=await ejecutar('recuperar',{...datos,excepcion:true});
 assert.equal(cambio.citas[0].estado,'confirmada');
});

test('Homónimos con teléfono compartido tienen folios distintos y una cita activa por folio',async t=>{
 const base=await conectar('memory://');
 t.after(()=>base.cerrar());
 await base.db.query("INSERT INTO personal VALUES (1,'test','test')");
 const {buscarPacientes}=await import('../src/agenda/application/pacientes.mts');
 const alta=(extra={})=>base.transaccion(cx=>modificar(cx,{...registro,accion:'crear',fecha:'2099-01-02',telefono:'+52 771 000 0000',...extra}));
 await assert.rejects(alta({nacimiento:'2025-02-29'}),/nacimiento/);
 await assert.rejects(alta({nacimiento:'2999-01-01'}),/nacimiento/);
 await assert.rejects(alta({paciente:'7710000000'}),/nombre completo/);
 const principal=(await alta()).citas[0].paciente_id;
 await assert.rejects(alta({inicio:570,pacienteId:principal,paciente:'Otro'}),/activa/);
 await assert.rejects(alta({inicio:570}),/similar/);
 await assert.rejects(alta({inicio:570,homonimo:true}),/autorización/);
 const vista=await alta({inicio:570,telefono:'7710000000',homonimo:true,autorizado:true});
 assert.notEqual(vista.citas[1].paciente_id,principal);
 const grupo=await buscarPacientes(base.db,'7710000000');
 assert.deepEqual(grupo.map(p=>p.principal),[true,false]);
 assert.equal((await buscarPacientes(base.db,'P-'+principal))[0].id,principal);
 assert.equal((await buscarPacientes(base.db,'PRUEBA')).length,2);
});

test('Dos pacientes con el mismo nombre y fechas de nacimiento distintas conservan citas independientes',async t=>{
 const {ejecutar,consultar}=await piloto(t);
 const primero=(await ejecutar('crear',registro)).citas[0];
 const segunda=await ejecutar('crear',{...registro,nacimiento:'1995-05-10',inicio:570});
 const otro=segunda.citas[1];
 assert.equal(primero.paciente,otro.paciente);
 assert.notEqual(primero.paciente_id,otro.paciente_id);
 await ejecutar('cancelar',{id:primero.id});
 await ejecutar('crear',{pacienteId:primero.paciente_id,sede:'Actopan',inicio:810});
 const diaActual=await consultar();
 assert.deepEqual(diaActual.citas.map(c=>c.paciente_id),[otro.paciente_id,primero.paciente_id]);
});

test('Migración de nombres anteriores sin mezclar homónimos ni separar recuperaciones',async t=>{
 const {PGlite}=await import('@electric-sql/pglite');
 const {readFileSync}=await import('node:fs');
 const db=new PGlite('memory://');
 t.after(()=>db.close());
 const sql=readFileSync(new URL('../schema.sql',import.meta.url),'utf8');
 await db.exec(sql.split('CREATE TABLE IF NOT EXISTS pacientes')[0]);
 await db.exec(`CREATE UNIQUE INDEX paciente_activo ON turnos(lower(paciente)) WHERE estado IN ('pendiente','confirmada');
 CREATE VIEW agenda_turnos AS SELECT t.*, NULL::timestamptz AS vence FROM turnos t;
 INSERT INTO turnos(fecha,inicio,paciente,sede,estado,origen_id) VALUES
 ('2026-12-21',480,'Ana','Pachuca','expirada',null),
 ('2026-12-21',510,'Ana','Pachuca','confirmada',1),
 ('2026-12-21',540,'Ana','Pachuca','cancelada',null);`);
 await db.exec(sql);
 await db.exec(sql);
 const {rows}=await db.query('SELECT paciente_id FROM turnos ORDER BY id');
 assert.equal(rows.length,3);
 assert.equal(rows[0].paciente_id,rows[1].paciente_id);
 assert.notEqual(rows[0].paciente_id,rows[2].paciente_id);
 assert.equal((await db.query('SELECT id FROM pacientes')).rows.length,2);
});

test('Jornada partida, descansos, traslado y apertura del sábado sin perder los bloqueos',async t=>{
 const {ejecutar,consultar}=await piloto(t);
 const inicial=(await consultar()).horario;
 const primera={dia:1,sede:'Pachuca',inicio:480,fin:540};
 const segunda={...primera,inicio:600,fin:660};
 const tercera={...primera,inicio:720,fin:810,sede:'Actopan'};
 const guardar=(franjas:any[],traslado=60)=>ejecutar('guardarSemana',{horario:{...inicial,franjas,traslado}});
 await assert.rejects(guardar([primera,primera]),/superponen/);
 await assert.rejects(guardar([{...primera,fin:541}]),/intervalo/);
 await assert.rejects(guardar([segunda,tercera],61),/traslado/);
 await assert.rejects(guardar([{...primera,dia:6,fin:1440},{...tercera,dia:0,inicio:0}]),/traslado/);
 await ejecutar('bloquear',{inicio:600,fin:630});
 const vista=await guardar([segunda,primera,tercera,{...primera,dia:6}]);
 assert.deepEqual(vista.futuros.Pachuca,[480,510,630]);
 assert.deepEqual(vista.libres.Pachuca,[630]);
 assert.deepEqual(vista.libres.Actopan,[720,750,780]);
 assert.deepEqual((await consultar('2026-12-26')).libres.Pachuca,[480,510]);
 await assert.rejects(guardar([]),/cambió/);
 await assert.rejects(ejecutar('crear',registro),/fuera de jornada/);
});

test('Un cambio de semana incompatible conserva la agenda y muestra pendientes y confirmadas',async t=>{
 const {ejecutar,consultar}=await piloto(t);
 const horario=(await consultar()).horario;
 await ejecutar('crear',registro);
 await ejecutar('directa',{...registro,fecha:'2026-12-25',paciente:'Segundo'});
 await assert.rejects(ejecutar('guardarSemana',{horario:{...horario,franjas:[]}}),/pendiente[\s\S]*Segundo[\s\S]*confirmada/);
 assert.deepEqual((await consultar()).horario,horario);
 assert.equal((await consultar()).citas.length,1);
 assert.equal((await consultar('2026-12-25')).citas.length,1);
});

test('Apertura privada para reubicar una cita sin publicar turnos ni modificar la semana',async t=>{
 const {ejecutar,consultar}=await piloto(t);
 const fecha='2026-12-26';
 const extra={tipo:'extra',desde:fecha,inicio:540,fin:600,sede:'Pachuca'};
 const sabado=await ejecutar('programar',extra);
 assert.deepEqual(sabado.privados.Pachuca,[540,570]);
 assert.deepEqual(sabado.libres.Pachuca,[]);
 assert.deepEqual((await consultar('2027-01-02')).futuros.Pachuca,[]);
 await assert.rejects(ejecutar('crear',{...registro,fecha}),/privado/);
 const {id}=(await ejecutar('directa',registro)).citas[0];
 const cambio=await ejecutar('mover',{...extra,id,destino:fecha});
 assert.equal(cambio.citas[0].estado,'confirmada');
 const quitar={id:sabado.excepciones[0].id};
 await assert.rejects(ejecutar('retirarExcepcion',quitar),/Prueba/);
 await ejecutar('guardarSemana',{horario:sabado.horario});
 await ejecutar('cancelar',{fecha,id});
 await ejecutar('retirarExcepcion',quitar);
 assert.deepEqual((await ejecutar('programar',{...extra,privado:false})).libres.Pachuca,[540,570]);
});

test('Vacaciones inclusivas por sede con reactivación y protección de turnos',async t=>{
 const {ejecutar,consultar}=await piloto(t);
 const datos={tipo:'vacaciones',sede:'Pachuca',desde:'2026-12-21',hasta:'2026-12-23'};
 const {id}=(await ejecutar('crear',{...registro,fecha:datos.hasta})).citas[0];
 await assert.rejects(ejecutar('programar',datos),/Prueba/);
 await ejecutar('cancelar',{fecha:datos.hasta,id});
 const vista=await ejecutar('programar',datos);
 assert.deepEqual(vista.futuros.Pachuca,[]);
 assert.ok(vista.libres.Actopan.length);
 assert.deepEqual((await consultar(datos.hasta)).futuros.Pachuca,[]);
 await assert.rejects(ejecutar('directa',{...registro,excepcion:true}),/fuera de jornada/);
 assert.equal((await consultar('2026-12-25')).libres.Pachuca.length,4);
 await ejecutar('retirarExcepcion',{id:vista.excepciones[0].id});
 const ambas=await ejecutar('programar',{...datos,sede:'Ambas'});
 assert.deepEqual(ambas.futuros,{Pachuca:[],Actopan:[]});
 await assert.rejects(ejecutar('programar',{tipo:'extra',desde:'2026-12-22',sede:'Pachuca',inicio:540,fin:600}),/vacaciones/);
});

test('Horarios extraordinarios respetan traslados, bloqueos y fechas válidas',async t=>{
 const {ejecutar,consultar}=await piloto(t);
 const horario=(await consultar()).horario;
 await ejecutar('guardarSemana',{horario:{...horario,traslado:60}});
 const extra={tipo:'extra',desde:'2026-12-23',sede:'Pachuca',inicio:720,fin:780};
 await assert.rejects(ejecutar('programar',extra),/traslado/);
 await assert.rejects(ejecutar('programar',{...extra,desde:'2027-02-30'}),/fechas/);
 await assert.rejects(ejecutar('programar',{...extra,inicio:540}),/superpone/);
 await ejecutar('bloquear',{fecha:extra.desde,inicio:720,fin:750});
 const dia=await ejecutar('programar',{...extra,fin:750});
 assert.deepEqual(dia.privados.Pachuca,[]);
 await assert.rejects(ejecutar('guardarSemana',{horario:{...dia.horario,traslado:90}}),/traslado/);
});
