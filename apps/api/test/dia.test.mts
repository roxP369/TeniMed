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
