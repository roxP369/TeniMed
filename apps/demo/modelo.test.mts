import test from 'node:test';
import assert from 'node:assert/strict';
import {ejemplo,consultarDia,solicitar,resolver,pacientes} from './modelo.mts';
test('Una solicitud aparta el horario y la cancelación lo libera', async ()=>{
  const a = await solicitar(ejemplo(),'Pachuca',480,pacientes[2],true);
  await assert.rejects(solicitar(a,'Pachuca',480,pacientes[3],true),/Horario/);
  const b = await resolver(a,pacientes[2],true,true);
  assert.equal(b.find(c=>c.inicio===480)?.estado,'confirmada');
  const c = await resolver(b,pacientes[2],false,true);
  assert.deepEqual((await consultarDia(c,'Pachuca',true)).horarios.map(h=>h.inicio),[480,570]);
});
test('El evento añadido tras solicitar impide aprobar sin borrar la solicitud',async()=>{
  const a = await solicitar(ejemplo(),'Pachuca',540,pacientes[2],false);
  await assert.rejects(resolver(a,pacientes[2],true,true),/Conflicto/);
  assert.equal(a.at(-1)?.estado,'pendiente');
});
test('Una cita activa impide solicitar otra en la segunda sede',async()=>{
  await assert.rejects(solicitar(ejemplo(),'Actopan',810,pacientes[0],false),/activa/);
});
test('Rechazar devuelve el espacio a la agenda',async()=>{
  const a = await resolver(ejemplo(),pacientes[0],false,true);
  assert.ok((await consultarDia(a,'Pachuca',true)).horarios.some(h=>h.inicio===510));
});
