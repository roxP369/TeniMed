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
 const registro={inicio:540,sede:'Pachuca',paciente:'Luis Pérez'};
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
 await uno.transaccion(cx=>modificar(cx,{fecha,accion:'crear',sede:'Pachuca',paciente:'Prueba',inicio:540}));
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
const registro={sede:'Pachuca',inicio:540,paciente:'Prueba'};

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
 const {id,vence}=(await ejecutar('crear',{...registro,fecha})).citas[0];
 avanzar('2026-12-21T09:00:00');
 const movida=await ejecutar('mover',{fecha,id,destino:fecha,sede:'Actopan',inicio:810});
 assert.deepEqual(movida.citas[0].vence,vence);
 avanzar('2026-12-22T07:00:00');
 const nueva=await ejecutar('crear',{...registro,fecha:'2026-12-23'});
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
 const {id}=(await ejecutar('crear',{...registro,fecha})).citas[0];
 avanzar('2026-12-22T08:00:00');
 const datos={...registro,fecha,id,destino:fecha,consentimiento:true};
 const otra=await ejecutar('crear',{...registro,fecha,inicio:570});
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
