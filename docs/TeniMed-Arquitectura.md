# TeniMed · Arquitectura del piloto

**Propuesta 0.2** · Basada en [la especificación de requisitos](TeniMed-SRS.md). Esta guía describe el diseño previsto. Existe un primer cálculo local con un calendario simulado.

## Una regla de agenda para dos canales

Teni y el panel web deben ofrecer los mismos espacios cuando el médico, los permisos y la fecha son iguales. La agenda calcula los huecos y vuelve a validar al reservar. Una consulta de disponibilidad nunca garantiza por sí sola la reserva.

Un solo backend NestJS organiza los módulos y los conecta al arrancar. El frontend React y el simulador llaman a la API. PostgreSQL guarda la agenda principal. Un fallo al publicar deja una sincronización pendiente. Si falla la lectura personal se requiere revisión.

## Responsabilidades

| Módulo | Decisiones que le corresponden | Requisitos |
|---|---|---|
| Acceso y equipo | Identidad, organización, permisos por sede y delegación | RF01 |
| Consultorios | Sedes, precios, servicios y configuración del consultorio | RF02 |
| Pacientes | Relación entre contacto y paciente, verificación de acceso | RF04 |
| Agenda | Horarios, excepciones, bloqueos, reservas, cambios y asistencia | RF05–09 |
| Teni | Paso actual de la conversación, opciones y derivación al personal | RF03, RF13 |
| Avisos e integraciones | Recordatorios, silenciamiento, reintentos y Calendar | RF11–12 |
| Auditoría | Registro de acciones y verificación de integridad | RF14 |

El panel RF10 reúne datos mediante consultas autorizadas. Para aprobar una cita usa el caso de uso de Agenda. El cliente nunca decide sus propios permisos.

## Primer recorrido · Consultar disponibilidad

1. **Entrada.** El controlador web o el simulador recibe sede y fecha. Obtiene la organización del contexto autorizado y valida los datos.
2. **Aplicación.** ConsultarDisponibilidad busca el horario y las ocupaciones del médico, incluidos los conflictos de otras sedes. Solo necesita los intervalos ocupados.
3. **Dominio.** Una función pura calcula inicios válidos con la duración configurada. Excluye citas vigentes y bloqueos. Usa intervalos con inicio incluido y fin excluido.
4. **Salida.** El caso de uso devuelve horas disponibles. Cada canal las presenta a su manera sin revelar el motivo del bloqueo ni datos de otras personas.

| Puerto que necesita la aplicación | Adaptador de prueba | Adaptador previsto |
|---|---|---|
| Reloj | Fecha fija para probar los dos días | Reloj del servidor con zona del consultorio |
| Lectura de agenda | Horarios y ocupaciones ficticias en memoria | Consultas Prisma a PostgreSQL |
| Reserva atómica | Repositorio en memoria para pruebas simples | Transacción en PostgreSQL con protección de solapamientos por médico y organización |

El dominio no importa NestJS, Prisma o los SDK de proveedores. La aplicación declara los contratos que necesita. Los adaptadores los implementan. Esta separación permite sustituir los datos ficticios por PostgreSQL sin reescribir las reglas.

## Al confirmar una solicitud

SolicitarCita comprueba autorización, anticipación, solapamiento y límite por paciente. En una transacción guarda la reserva pendiente, el evento de auditoría y el aviso por enviar. Si dos solicitudes compiten por un hueco, únicamente una se confirma como pendiente. La otra recibe alternativas. AprobarCita es una operación posterior con permiso propio.

Cada mensaje entrante se identifica por organización, canal e identificador externo. Un reintento debe recuperar el resultado previo. Las notificaciones y la sincronización se procesan después de guardar, con reintentos independientes.

## Primera práctica · RN02 y HU04

Usa una fecha de viernes que cumpla la anticipación. Pachuca abre de 08:00 a 10:00. Para esta prueba, cada consulta dura 30 minutos y los turnos empiezan cada media hora. Hay una reserva pendiente vigente de 08:30 a 09:00 y un bloqueo de 09:40 a 10:00.

1. Escribe los cuatro inicios candidatos y marca cuáles ofrecería Teni.
2. Explica qué cambia si el bloqueo comienza exactamente a las 10:00.
3. Decide en qué capa debe vivir la regla que impide cruzarse con el bloqueo. Comprueba si seguiría funcionando al sustituir WhatsApp por un formulario web.

**Siguiente prueba de integración.** Enviar dos reservas simultáneas al mismo horario contra PostgreSQL y verificar una sola cita pendiente. La prueba en memoria no valida la concurrencia real.

## Calendario personal · RF15

El puerto CalendarioPersonal entrega solo intervalos ocupados del día para un médico autorizado. El adaptador futuro consultará FreeBusy, excluirá el calendario de publicación, recortará eventos a la jornada local y tratará respuestas parciales como CalendarioNoVerificable. La publicación de citas usa un puerto independiente. Revalidar antes de escribir limita conflictos, sin garantizar atomicidad con Google.

### Prueba local

Desde la raíz del proyecto ejecutar `node --test apps/api/test/agenda.test.mts`. El dominio en `apps/api/src/agenda/domain/disponibilidad.mts` usa minutos desde medianoche y turnos separados por la duración de prueba. La aplicación en `apps/api/src/agenda/application/consultar-disponibilidad.mts` combina los intervalos. Las pruebas inyectan datos ficticios. Quedan pendientes fechas, permisos, conexión real, límites de citas y persistencia concurrente.
