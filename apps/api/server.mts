import 'reflect-metadata';
import {buscarPacientes} from './src/agenda/application/pacientes.mts';
import {NestFactory} from '@nestjs/core';
import {Controller,Module,Get,Post,Req,Res} from '@nestjs/common';
import {randomBytes,timingSafeEqual,argon2} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {conectarLocal} from './local.mts';
import {conectar} from './database.mts';
import {dia,modificar,hoyMX,Regla} from './src/agenda/application/dia.mts';

const puerto=Number(process.env.PORT||4317);
const ruta=resolve(process.env.TENIMED_DATA||'.local');
mkdirSync(ruta,{recursive:true});
let base:Awaited<ReturnType<typeof conectar>>;
const sesiones=new Map<string,number>();
let intentos:number[]=[];
const hash=async (clave:string,salt:string)=>await promisify(argon2)('argon2id',{
  message:clave,nonce:Buffer.from(salt,'hex'),memory:19456,passes:2,parallelism:1,tagLength:32
});
class AgendaController{
 async api(req:any,res:any){
  res.set('Cache-Control','no-store');
  const token=/\btm=([a-f0-9]+)/.exec(req.headers.cookie||'')?.[1]||'';
  const activo=(sesiones.get(token)||0)>Date.now();
  const p=req.body||{};
  const error=(texto:string,status=400)=>res.status(status).json({error:texto});
  try{
    if(req.method==='GET'){
      const primera=!(await base.db.query('SELECT id FROM personal')).rows.length;
      if(!activo)return res.json({primera,activo:false});
      return res.json(await dia(base.db,req.query.fecha||hoyMX()));
    }
    if(req.headers.origin!=='http://'+req.headers.host||!req.is('application/json'))return error('Origen inválido',403);
    if(p.accion==='salir'){
      sesiones.delete(token);res.clearCookie('tm');return res.json({});
    }
    if(p.accion==='crearCuenta'||p.accion==='entrar'){
      intentos=intentos.filter(t=>Date.now()-t<60000);
      if(intentos.length>=8)return error('Espera un minuto para volver a intentar',429);
      intentos.push(Date.now());
      const registro=(await base.db.query('SELECT * FROM personal WHERE id=1')).rows[0];
      if(typeof p.clave!=='string'||p.clave.length<12||p.clave.length>128)return error('Usa entre 12 y 128 caracteres');
      if(!registro&&p.accion==='crearCuenta'){
        const salt=randomBytes(16).toString('hex');
        const clave=await hash(p.clave,salt);
        await base.transaccion(cx=>cx.query('INSERT INTO personal(id,salt,clave) VALUES (1,$1,$2)',[salt,clave.toString('hex')]));
      }else if(!registro||p.accion!=='entrar'||!timingSafeEqual(await hash(p.clave,registro.salt),Buffer.from(registro.clave,'hex'))){
        return error('Revisa tus datos de acceso');
      }
      const sid=randomBytes(32).toString('hex');
      sesiones.set(sid,Date.now()+3600000);
      res.cookie('tm',sid,{httpOnly:true,sameSite:'strict',maxAge:3600000});
      return res.json({ok:true});
    }
    if(!activo)return error('Inicia sesión de nuevo',401);
    if(p.accion==='buscarPacientes')return res.json(await buscarPacientes(base.db,p.texto));
    return res.json(await base.transaccion(cx=>modificar(cx,p)));
  }catch(e){
    if(e instanceof Regla)return error(e.message,409);
    console.error(e instanceof Error?e.name:'Error');
    return error('No se guardó la operación. Actualiza e intenta de nuevo.',500);
  }
 }
 get(q:any,r:any){return this.api(q,r)}
}
Controller('api')(AgendaController);
for(const [key,decorar] of [['get',Get],['api',Post]] as const){
  const proto=AgendaController.prototype;
  Req()(proto,key,0);Res()(proto,key,1);
  decorar()(proto,key,Object.getOwnPropertyDescriptor(proto,key)!);
}
class Piloto{}
Module({controllers:[AgendaController]})(Piloto);
const app=await NestFactory.create(Piloto,{cors:false,logger:['warn']});
app.use((req:any,res:any,next:any)=>{
 if(!['localhost:'+puerto,'127.0.0.1:'+puerto].includes(req.headers.host))return res.sendStatus(403);
 if(!base)return res.status(503).set('Retry-After','2').send('<meta http-equiv="refresh" content="2">Abriendo TeniMed...');
 res.set('X-Frame-Options','DENY');next();
});
app.useStaticAssets(resolve('apps/web/dist'));
function abrir(){
 if(process.platform==='win32' && process.argv.includes('--abrir')){
  void import('node:child_process').then(({execFile})=>{
   execFile('rundll32.exe',['url.dll,FileProtocolHandler','http://127.0.0.1:'+puerto]);
  });
 }
}
// Reservar el puerto antes de abrir PGlite evita que un doble clic abra dos escritores.
try{
 await app.listen(puerto,'127.0.0.1');
}catch(e){
 if(e.code!=='EADDRINUSE')throw e;
 console.log('El puerto ya esta ocupado. Si TeniMed esta abierto, usa http://127.0.0.1:'+puerto);
 process.exit(0);
}
try{
 const url=process.env.TENIMED_DATABASE_URL;
 base=url?await conectar(ruta,url):await conectarLocal(ruta);
}catch(e){
 await app.close();
 console.error('No se pudo abrir la agenda. Comprueba los permisos de escritura y que no haya otra instancia abierta.');
 if(!process.env.TENIMED_DATABASE_URL)console.error('Carpeta:',ruta);
 console.error(e instanceof Error?e.message:'Error de inicio');
 process.exit(1);
}
console.log('TeniMed local http://127.0.0.1:'+puerto);
abrir();
let cerrando=false;
export async function cerrar(){
 if(cerrando)return;
 cerrando=true;
 await app.close();
 await base.cerrar();
}
for(const evento of ['SIGINT','SIGTERM','SIGBREAK','SIGHUP']){
 process.on(evento,()=>cerrar().catch(e=>{console.error(e.message);process.exitCode=1}));
}
