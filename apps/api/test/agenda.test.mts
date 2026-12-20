import test from 'node:test';
import assert from 'node:assert/strict';
import { horariosLibres } from '../src/agenda/domain/disponibilidad.mts';
import { consultarDisponibilidad, CalendarioNoVerificable } from '../src/agenda/application/consultar-disponibilidad.mts';

const pachuca = { inicio: 480, fin: 600 }; // 08:00–10:00
const cita = { inicio: 510, fin: 540 }; // 08:30–09:00
const bloqueo = { inicio: 580, fin: 600 }; // 09:40–10:00
const agenda = { jornada: pachuca, duracion: 30, citasVigentes: [cita], bloqueos: [] };

test('Pachuca: el bloqueo parcial descarta las 09:30', () => {
  assert.deepEqual(horariosLibres(pachuca, 30, [cita, bloqueo]), [
    { inicio: 480, fin: 510 }, { inicio: 540, fin: 570 },
  ]);
});
test('Un bloqueo desde las 10:00 permite terminar a las 10:00', () => {
  assert.equal(horariosLibres(pachuca, 30, [cita, { inicio: 600, fin: 610 }]).length, 3);
});
test('Actopan: no se ofrece una consulta que terminaría después de las 18:00', () => {
  assert.deepEqual(horariosLibres({ inicio: 810, fin: 1080 }, 60, []).at(-1), { inicio: 990, fin: 1050 });
});
test('Rechaza duraciones e intervalos incorrectos', () => {
  for (const d of [0, -1, 1.5, NaN]) assert.throws(() => horariosLibres(pachuca, d, []), RangeError);
  assert.throws(() => horariosLibres(pachuca, 30, [{ inicio: 540, fin: 510 }]), RangeError);
});
test('La cita y el evento personal dejan libres las 08:00 y las 09:30', async () => {
  const r = await consultarDisponibilidad(agenda, {
    consultarOcupaciones: async () => [{ inicio: 540, fin: 570 }],
  });
  assert.deepEqual(r, { estado: 'disponible', horarios: [
    { inicio: 480, fin: 510 }, { inicio: 570, fin: 600 },
  ] });
});
test('Combina bloqueos, citas y eventos sin ofrecer horarios dudosos', async () => {
  const r = await consultarDisponibilidad({ ...agenda, bloqueos: [bloqueo] }, {
    consultarOcupaciones: async () => [{ inicio: 480, fin: 570 }],
  });
  assert.deepEqual(r, { estado: 'sin_cupo', horarios: [] });
});
test('Un fallo externo requiere revisión, pero no significa agenda llena', async () => {
  const r = await consultarDisponibilidad(agenda, {
    consultarOcupaciones: async () => { throw new CalendarioNoVerificable(); },
  });
  assert.deepEqual(r, { estado: 'requiere_revision', horarios: [] });
});
test('No llama al calendario si toda la jornada ya está bloqueada', async () => {
  const r = await consultarDisponibilidad({ ...agenda, bloqueos: [pachuca] }, {
    consultarOcupaciones: async () => assert.fail('Llamada innecesaria'),
  });
  assert.equal(r.estado, 'sin_cupo');
});
