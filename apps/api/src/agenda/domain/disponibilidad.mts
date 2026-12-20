/** Minutos desde medianoche de un mismo día local. El fin queda excluido. */
export type Intervalo = Readonly<{ inicio: number; fin: number }>;

function validar({ inicio, fin }: Intervalo) {
  if (!Number.isInteger(inicio) || !Number.isInteger(fin) ||
      inicio < 0 || fin > 1440 || inicio >= fin) {
    throw new RangeError('Intervalo inválido para un día local');
  }
}

export function horariosLibres(
  jornada: Intervalo,
  duracion: number,
  ocupados: readonly Intervalo[],
): Intervalo[] {
  validar(jornada);
  ocupados.forEach(validar);
  if (!Number.isInteger(duracion) || duracion <= 0) {
    throw new RangeError('Se requieren minutos enteros positivos');
  }

  const libres: Intervalo[] = [];
  for (let inicio = jornada.inicio; inicio + duracion <= jornada.fin; inicio += duracion) {
    const fin = inicio + duracion;
    // Si un intervalo termina cuando empieza el otro, ambos caben.
    const hayCruce = ocupados.some(b => inicio < b.fin && b.inicio < fin);
    if (!hayCruce) libres.push({ inicio, fin });
  }
  return libres;
}
