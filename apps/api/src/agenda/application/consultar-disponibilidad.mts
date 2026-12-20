import { horariosLibres, type Intervalo } from '../domain/disponibilidad.mts';

// Adaptadores ligados al médico y organización autorizados, para el día consultado.
export interface AgendaDelDia {
  jornada: Intervalo;
  duracion: number;
  citasVigentes: readonly Intervalo[];
  bloqueos: readonly Intervalo[];
}

export interface CalendarioPersonal {
  // Solo intervalos del día local. Rechazar la promesa si faltan datos.
  consultarOcupaciones(): Promise<readonly Intervalo[]>;
}

export async function consultarDisponibilidad(agenda: AgendaDelDia, calendario: CalendarioPersonal) {
  const { jornada, duracion, citasVigentes, bloqueos } = agenda;
  const locales = horariosLibres(jornada, duracion, [...citasVigentes, ...bloqueos]);
  if (!locales.length) return { estado: 'sin_cupo', horarios: [] } as const;

  try {
    const externos = await calendario.consultarOcupaciones();
    const horarios = horariosLibres(jornada, duracion, [...citasVigentes, ...bloqueos, ...externos]);
    return { estado: horarios.length ? 'disponible' : 'sin_cupo', horarios } as const;
  } catch (error) {
    if (!(error instanceof CalendarioNoVerificable || error instanceof RangeError)) throw error;
    return { estado: 'requiere_revision', horarios: [] } as const;
  }
}

export class CalendarioNoVerificable extends Error {}
