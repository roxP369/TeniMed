export class Regla extends Error {}
export function exigir(ok:unknown,mensaje:string){
  if(!ok) throw new Regla(mensaje);
}
