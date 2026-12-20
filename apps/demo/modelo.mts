import { consultarDisponibilidad } from '../api/src/agenda/application/consultar-disponibilidad.mts';

export const sedes = {
  Pachuca: { inicio: 480, fin: 600 },
  Actopan: { inicio: 810, fin: 1080 }
};
type Sede = keyof typeof sedes;
type Cita = { paciente: string; sede: Sede; inicio: number; estado: 'pendiente' | 'confirmada' };
export const pacientes = ['Ana López','Luis Pérez','Inés Torres','Omar Ruiz','Sofía Cruz','Elena Ortiz'];
export function ejemplo(): Cita[] {
  return [
    { paciente: pacientes[0], sede: 'Pachuca', inicio: 510, estado: 'pendiente' },
    { paciente: pacientes[1], sede: 'Actopan', inicio: 840, estado: 'confirmada' }
  ];
}
export async function consultarDia(citas: Cita[], sede: Sede, evento: boolean) {
  return consultarDisponibilidad({
    jornada: sedes[sede], duracion: 30, bloqueos: [],
    citasVigentes: citas.map(({inicio}) => ({ inicio, fin: inicio + 30 }))
  }, { consultarOcupaciones: async () => evento ? [{ inicio: 540, fin: 570 }] : [] });
}

// Sesión de un día en memoria. La reserva real requerirá una transacción en servidor.
export async function solicitar(citas: Cita[], sede: Sede, inicio: number, paciente: string, evento: boolean) {
  if (!pacientes.includes(paciente) || !Object.hasOwn(sedes,sede)) throw Error('Datos inválidos');
  const disponibles = await consultarDia(citas, sede, evento);
  if (!disponibles.horarios.some(h => h.inicio === inicio)) throw Error('Horario no disponible');
  if (citas.some(c => c.paciente === paciente)) throw Error('Ya hay una cita activa');
  return [...citas, {paciente, sede, inicio, estado: 'pendiente' as const}];
}
export async function resolver(citas: Cita[], paciente: string, aprobar: boolean, evento: boolean) {
  const cita = citas.find(c => c.paciente === paciente);
  if (!cita) throw Error('La solicitud ya no existe');
  const otras = citas.filter(c => c !== cita);
  if (!aprobar) return otras;
  if (cita.estado !== 'pendiente') throw Error('Ya fue aprobada');
  // La propia reserva no debe bloquear su aprobación.
  const libres = await consultarDia(otras,cita.sede,evento);
  if (!libres.horarios.some(h => h.inicio === cita.inicio))
    throw Error('Conflicto con el calendario personal. La solicitud sigue pendiente.');
  return [...otras, {...cita, estado: 'confirmada' as const}];
}
