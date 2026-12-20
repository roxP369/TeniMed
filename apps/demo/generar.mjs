import {stripTypeScriptTypes} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
const leer = ruta => readFileSync(new URL(ruta,import.meta.url),'utf8');
const base = '../api/src/agenda/';
const fuentes = [base+'domain/disponibilidad.mts',base+'application/consultar-disponibilidad.mts','modelo.mts'];
const js = fuentes.map(f=>stripTypeScriptTypes(leer(f)).replace(/^import .*$/gm,'').replace(/^export /gm,'')).join('\n');
writeFileSync(new URL('../../TeniMed-Demo.html',import.meta.url),leer('vista.html').replace('/* MODELO */',()=>js));
