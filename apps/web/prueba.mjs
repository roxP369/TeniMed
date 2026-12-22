import {chromium} from 'playwright-core';
import {mkdtempSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
process.env.PORT='4359';
delete process.env.TENIMED_DATABASE_URL;
process.env.TENIMED_DATA=mkdtempSync(join(tmpdir(),'tenimed-test-'));
await import('../api/server.mts');
let navegador;
try {
 navegador=await chromium.launch({channel:'chrome',headless:true,timeout:15000});
 const page=await navegador.newPage();
 page.setDefaultTimeout(7000);
 page.on('pageerror',e=>console.error(e.message));
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await page.goto('http://127.0.0.1:4359/');
 await page.locator('input[name=clave]').fill(randomBytes(18).toString('hex'));
 await click('Crear acceso local');
 await page.getByLabel('Fecha de agenda').fill('2020-01-03');
 await page.getByText('viernes, 3 de enero',{exact:true}).waitFor();
 if(!await page.getByRole('button',{name:'Nueva solicitud'}).isDisabled() ||
    await page.locator('.horas button').count())throw Error('Se ofrecen turnos en el pasado');
 await page.getByLabel('Fecha de agenda').fill('2099-01-02');
 await page.getByText('viernes, 2 de enero',{exact:true}).waitFor();
 await click('09:00');
 await page.getByLabel('Paciente ficticio').fill('Luis Pérez');
 await click('Guardar solicitud');
 await click('Aprobar');
 await click('Simular evento externo');
 await click('Confirmar');
 await page.getByText('Conflicto de horario',{exact:true}).waitFor();
 await page.setViewportSize({width:375,height:812});
 if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Desbordamiento móvil');
 await click('Mover');
 await page.locator('[role=dialog] select').first().selectOption('Actopan');
 await page.locator('select[name=turno]').selectOption('810');
 await click('Guardar cambio');
 await page.getByText('13:30 · Actopan').waitFor();
 console.log('OK Chrome');
 process.exitCode=0;
} catch(e){console.error(e.message);process.exitCode=1}
finally{await navegador?.close();process.exit(process.exitCode)}
