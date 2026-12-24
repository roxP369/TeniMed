import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {conectar} from '../database.mts';
import {conectarLocal} from '../local.mts';

test('Migra la agenda anterior y conserva los cambios al reiniciar',async t=>{
 const carpeta=mkdtempSync(join(tmpdir(),'tenimed-migracion-'));
 t.after(()=>rmSync(carpeta,{recursive:true,force:true}));
 const origen=join(carpeta,'agenda');
 const anterior=await conectar(origen);
 await anterior.db.query("INSERT INTO personal VALUES (1,'test','test')");
 await anterior.cerrar();
 const pid=join(origen,'postmaster.pid');
 writeFileSync(pid,'bloqueo anterior');
 const base=await conectarLocal(carpeta);
 try{
  assert.equal(readFileSync(pid,'utf8'),'bloqueo anterior');
  assert.equal((await base.db.query('SELECT id FROM personal')).rows.length,1);
  await base.transaccion(cx=>cx.query("WITH ficha AS (INSERT INTO pacientes(nombre) VALUES ('Prueba') RETURNING id) INSERT INTO turnos(fecha,sede,inicio,paciente,estado,paciente_id) SELECT '2099-01-02','Pachuca',540,'Prueba','pendiente',id FROM ficha"));
  await assert.rejects(base.transaccion(async cx=>{
   await cx.query('DELETE FROM turnos');
   throw Error('cancelar');
  }),/cancelar/);
 }finally{await base.cerrar()}
 const otra=await conectarLocal(carpeta);
 try{assert.equal((await otra.db.query('SELECT paciente FROM turnos')).rows[0].paciente,'Prueba')}
 finally{await otra.cerrar()}
});
