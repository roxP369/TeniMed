import {PGlite} from '@electric-sql/pglite';
import pg from 'pg';
import {readFileSync} from 'node:fs';

export type Conexion = {query:(sql:string,args?:any[])=>Promise<{rows:any[]}>};
export async function conectar(ruta:string,url?:string){
  const sql=readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
  if(!url){
    const db=new PGlite(ruta);
    await db.exec(sql);
    return {db:db as Conexion, cerrar:()=>db.close(),
      transaccion:<T>(fn:(cx:Conexion)=>Promise<T>)=>db.transaction(tx=>fn(tx as Conexion))};
  }
  const pool=new pg.Pool({connectionString:url});
  await pool.query(sql);
  return {db:pool as Conexion,cerrar:()=>pool.end(),
    async transaccion<T>(fn:(cx:Conexion)=>Promise<T>){
      const cx=await pool.connect();
      try{
        await cx.query('BEGIN');
        const result=await fn(cx);
        await cx.query('COMMIT');
        return result;
      }catch(e){await cx.query('ROLLBACK');throw e}
      finally{cx.release()}
    }};
}
