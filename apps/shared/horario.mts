const formato = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Mexico_City', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

export function horaConsultorio(instante = new Date()) {
  const partes = Object.fromEntries(formato.formatToParts(instante).map(p => [p.type, p.value]));
  return {
    hoy: `${partes.year}-${partes.month}-${partes.day}`,
    minuto: Number(partes.hour) * 60 + Number(partes.minute),
  };
}

export function esFuturo(fecha: string, inicio: number, ahora: ReturnType<typeof horaConsultorio>) {
  return fecha > ahora.hoy || (fecha === ahora.hoy && inicio > ahora.minuto);
}

export function permiteSolicitud(fecha:string, inicio:number, anticipacion:number, instante=new Date()){
  const limite=horaConsultorio(new Date(+instante+anticipacion*3600000));
  return esFuturo(fecha,inicio,limite) ||
    (fecha===limite.hoy && inicio===limite.minuto && +instante%60000===0);
}
