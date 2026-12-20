import {gzipSync} from 'node:zlib';
import {PGlite} from '@electric-sql/pglite';
import {mkdirSync,readdirSync,existsSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Conexion} from './database.mts';

// Solo la primera apertura lee la base antigua. PostgreSQL trabaja sobre una copia.
async function importar(origen:string){
 if(!existsSync(join(origen,'PG_VERSION')))throw Error('La agenda anterior está incompleta. Se conserva sin cambios.');
 const temp=mkdtempSync(join(tmpdir(),'tenimed-import-'));
 try{
  const copia=join(temp,'agenda');
  function copiar(src:string,dest:string){
   mkdirSync(dest);
   for(const item of readdirSync(src,{withFileTypes:true})){
    if(item.name==='postmaster.pid')continue;
    const desde=join(src,item.name),hasta=join(dest,item.name);
    if(item.isDirectory())copiar(desde,hasta);
    else if(item.isFile())writeFileSync(hasta,readFileSync(desde));
    else throw Error('Archivo inesperado en la base anterior');
   }
  }
  copiar(origen,copia);
  const anterior=new PGlite(copia);
  await anterior.waitReady;
  try{return await anterior.dumpDataDir('gzip')}
  finally{await anterior.close()}
 }finally{rmSync(temp,{recursive:true,force:true})}
}

export async function conectarLocal(ruta:string){
 const archivo=join(ruta,'agenda.tar.gz');
 const anterior=join(ruta,'agenda');
 const existe=existsSync(archivo);
 const datos=existe?new Blob([readFileSync(archivo)]):existsSync(anterior)?await importar(anterior):undefined;
 const motor=new PGlite({loadDataDir:datos});
 async function guardar(){
  const blob=await motor.dumpDataDir('none');
  const temporal=archivo+'.'+process.pid+'.tmp';
  try{
   writeFileSync(temporal,gzipSync(new Uint8Array(await blob.arrayBuffer()),{level:1}),{flush:true});
   renameSync(temporal,archivo);
  }finally{rmSync(temporal,{force:true})}
 }
 await motor.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 if(!existe)await guardar();

 // No exponer cambios hasta que la copia esté en disco. Si falla, exigir reinicio.
 let cola=Promise.resolve();
 let fallo=false;
 function ejecutar<T>(fn:()=>Promise<T>){
  const tarea=cola.then(()=>{
   if(fallo)throw Error('Reinicia TeniMed para recuperar la última versión guardada.');
   return fn();
  });
  cola=tarea.then(()=>{},()=>{});
  return tarea;
 }
 const db:Conexion={query:(sql,args)=>ejecutar(()=>motor.query(sql,args))};
 return {db,cerrar:async()=>{await cola;await motor.close()},
  transaccion:<T>(fn:(cx:Conexion)=>Promise<T>)=>ejecutar(async()=>{
   const resultado=await motor.transaction(tx=>fn(tx as Conexion));
   try{await guardar()}catch(e){fallo=true;console.error('No se pudo guardar la agenda. Reinicia TeniMed.');throw e}
   return resultado;
  })};
}
