# TeniMed

**Agenda de traumatología para un médico que atiende en Pachuca y Actopan, Hidalgo.**

TeniMed reúne las solicitudes de ambas sedes en una sola agenda. Cada solicitud aparta un horario de 30 minutos hasta su aprobación, rechazo o vencimiento. El médico puede mover una cita a otra sede sin perder su estado de aprobación.

**Piloto local 0.3.1** · React · Vite · TypeScript · NestJS · PostgreSQL con PGlite

[Ejecutar el piloto](#ejecutar-el-piloto) · [Arquitectura](#arquitectura) · [Pruebas](#pruebas) · [Requisitos](docs/TeniMed-SRS.md)

![Agenda con dos solicitudes pendientes, dos citas confirmadas y nueve horarios disponibles entre Pachuca y Actopan](docs/agenda.png)

## ¿Qué pasa si el médico bloquea las 09:00 después de confirmar una cita?

El resultado depende de dónde se origine el cambio. En ambos casos el médico conserva el control de la cita.

| Situación | Respuesta de TeniMed |
| --- | --- |
| El médico intenta bloquear el horario desde la agenda | Identifica las citas afectadas y rechaza el bloqueo hasta que el médico las resuelva. |
| Aparece un evento externo simulado | Conserva la cita, marca el conflicto y permite moverla, cancelarla o retirar el evento. |
| El evento coincide con una solicitud pendiente | Impide aprobarla mientras persista el conflicto. |
| El médico reprograma la cita | Valida el destino, conserva la aprobación y mantiene ocupado el horario anterior si sigue ahí el evento externo. |

<details>
<summary>Ver el conflicto de las 09:00 en la agenda</summary>

![La alerta identifica la cita de Luis Pérez en Pachuca y el evento simulado de 09:00 a 09:30](docs/conflicto.png)

Para reproducirlo, elige un viernes futuro, registra a Luis Pérez a las 09:00 en Pachuca y aprueba la solicitud. Prueba **Bloquear horario** de 09:00 a 09:30. Después, cierra el diálogo y usa **Simular evento externo** para el mismo intervalo. Pulsa **Mover**, selecciona Actopan a las 13:30 y guarda. Recarga la página para comprobar que se conserva el cambio.

</details>

## Ejecutar el piloto

Usa **solo datos ficticios**. Necesitas Git, Node.js con npm y conexión a internet para instalar las dependencias. La versión probada en Windows es Node.js 25.8.1.

```bash
git clone https://github.com/roxP369/TeniMed.git
cd TeniMed
npm ci
npm run build
npm start
```

Abre [la agenda local](http://127.0.0.1:4317) y crea una contraseña exclusiva de 12 a 128 caracteres. La sesión dura una hora. Para detener el servidor usa Ctrl+C.

En Windows también puedes abrir `Iniciar-TeniMed.cmd` después de clonar o extraer el proyecto. El iniciador instala las dependencias y compila la interfaz si faltan. Mantén abierta la consola.

## Arquitectura

La regla que calcula los horarios libres se puede probar sin levantar el servidor ni conectar un calendario. Los intervalos que se tocan en el límite son compatibles. Por ejemplo, un bloqueo que termina a las 09:00 permite una cita que empieza a esa hora.

| Componente | Responsabilidad |
| --- | --- |
| [Interfaz React](apps/web/src.jsx) | Presenta la agenda, filtra por sede y envía las decisiones del médico. |
| [API NestJS](apps/api/server.mts) | Gestiona el acceso local, la sesión y las peticiones a `/api`. |
| [Operaciones de agenda](apps/api/src/agenda/application/dia.mts) | Comprueba la disponibilidad y coordina las modificaciones dentro de una transacción. |
| [Regla de disponibilidad](apps/api/src/agenda/domain/disponibilidad.mts) | Calcula intervalos libres a partir de la jornada, la duración y las ocupaciones. |
| [Esquema SQL](apps/api/schema.sql) y [almacenamiento local](apps/api/local.mts) | Evitan reservas activas duplicadas y guardan los cambios al reiniciar. |

[Diseño de arquitectura](docs/TeniMed-Arquitectura.md) · [Adaptador para PostgreSQL externo](apps/api/database.mts)

## Pruebas

| Comando | Qué comprueba |
| --- | --- |
| `npm test` | Disponibilidad, conflictos, cancelaciones, duplicados, vencimientos, recuperación, migración y persistencia. |
| `node apps/web/prueba.mjs` | Recorre en Chrome los plazos, la aprobación, el conflicto, el cambio de sede y la recuperación con una base temporal. Requiere Chrome instalado y la interfaz compilada. |

## Alcance del piloto

Hay una cuenta local y dos sedes con horarios de prueba. Usa exclusivamente datos ficticios.

### Fechas especiales

En **Fechas especiales** el consultorio puede abrir una fecha extraordinaria o cerrar una o ambas sedes por vacaciones. Los cambios no modifican la semana habitual.

- Las aperturas son privadas por defecto. Permiten cita directa, reprogramación y recuperación. Para ofrecer los turnos en **Nueva solicitud**, marca la casilla que permite solicitudes. Se mantienen los bloqueos, los traslados y la anticipación mínima.
- Las vacaciones abarcan desde el primer día hasta el último, ambos incluidos. Al día siguiente vuelve a regir la semana habitual. Si una cita o solicitud vigente resulta afectada, se muestra la lista antes de aplicar el cierre.
- La lista de fechas vigentes y próximas permite retirar una programación. Resolver primero cualquier turno que dependa de una apertura. Las vacaciones y las aperturas de una misma sede no pueden coincidir.
- La cuenta local es compartida. La distinción entre personal médico y asistente, el silenciamiento de notificaciones y los mensajes de WhatsApp quedan pendientes.

### Identificación de pacientes

En **Nueva solicitud** o **Cita directa**, busca por nombre, folio (por ejemplo, P-00001) o teléfono mexicano completo. Selecciona la ficha si ya existe. Para crear una, escribe el nombre y la fecha de nacimiento. El teléfono de WhatsApp y el correo son opcionales. La ficha se guarda junto con la cita.

- Cada folio admite una sola cita activa entre ambas sedes. Las coincidencias de nombre y nacimiento requieren revisar si se trata de otra persona.
- El primer perfil asociado al teléfono queda como principal. Para añadir un secundario, el consultorio debe verificar la autorización. No se pide parentesco. El perfil principal no obtiene acceso a los demás perfiles.
- El piloto registra el teléfono manualmente. No hay cuentas de pacientes, mensajes automáticos ni expedientes clínicos.
- La primera apertura asigna folios independientes a los turnos anteriores, salvo las recuperaciones vinculadas al original. Puede haber varios folios antiguos para la misma persona. No se fusionan automáticamente.

### Horario semanal

En **Horarios** elige una sede y usa **+** para añadir intervalos de atención. Los espacios entre intervalos funcionan como descansos. Si quitas todos los intervalos de un día, esa sede estará cerrada ese día de la semana. Los cambios son recurrentes y afectan a ambas sedes al guardar. No uses esta opción para una apertura excepcional de un solo sábado.

- Se conservan los horarios iniciales hasta editarlos. La consulta general dura 30 minutos y el paciente no elige una categoría.
- El traslado mínimo entre sedes empieza en cero minutos. Ajusta el valor para el recorrido habitual. Si faltan minutos entre dos jornadas de distintas sedes, corrige sus límites antes de guardar.
- Al guardar se comprueban las solicitudes vigentes y citas confirmadas en curso o futuras. Si quedan fuera, se muestran los turnos afectados y se mantiene la semana anterior.
- Para una cirugía usa **Bloquear horario** en la fecha correspondiente. El bloqueo manual se aplica a ambas sedes y persiste al reiniciar. El calendario externo sigue siendo una simulación.

### Plazos y recuperación

La agenda usa la hora de Hidalgo (`America/Mexico_City`). En **Plazos** se configuran las dos sedes juntas. El plazo de aprobación predeterminado es de 24 horas y la anticipación mínima es de 2 horas. Ambos admiten de 1 a 168 horas enteras.

- Cada solicitud vence al cumplirse su plazo o 30 minutos antes de la consulta, lo que ocurra primero. El plazo se cuenta desde la creación. Mover una pendiente conserva ese origen y recalcula el límite según la nueva consulta. Las solicitudes de versiones anteriores reciben el plazo de 24 horas desde su creación original.
- **Nueva solicitud** siempre respeta la anticipación mínima. El personal puede reservar un turno futuro libre con **Cita directa** (queda confirmada), **Mover** o **Recuperar**. Si falta menos del mínimo, hay que autorizar una excepción para ese turno. Los horarios marcados con un asterisco abren el registro directo. Se mantienen los bloqueos, los conflictos y la jornada de cada sede.
- Al mover una pendiente se conserva su estado. Si faltan 30 minutos o menos, vencería de inmediato. En ese caso el personal debe confirmar que el paciente aceptó y la cita se guarda confirmada. Las confirmadas nunca expiran. El piloto usa una sola cuenta de consultorio y aún no distingue al médico de sus asistentes.
- Al quedar dos horas aparece un aviso amarillo, y al quedar 30 minutos se vuelve rojo. Los avisos incluyen otras fechas y ambas sedes. La agenda consulta los vencimientos al abrirse, al volver a la pestaña y cada minuto.
- Una solicitud vencida deja de reservar el turno y de impedir otra solicitud del paciente. El historial queda en el día original. La consulta calcula los vencimientos incluso después de un reinicio y la siguiente operación de escritura los registra en la base dentro de la transacción.
- En **Recuperar** se puede elegir otra fecha, sede u hora si el horario anterior ya no está disponible. El consultorio debe verificar con el paciente y marcar su conformidad. Se crea una cita confirmada vinculada a la solicitud original, que solo se puede recuperar una vez.

Google Calendar se simula. La sincronización real, WhatsApp, las notificaciones externas, los permisos por usuario y la recuperación de acceso quedan pendientes. El piloto no está preparado para operar con pacientes reales.

<details>
<summary>Almacenamiento y actualización desde la versión 0.3</summary>

PGlite trabaja en memoria y guarda la base comprimida en `.local/agenda.tar.gz` después de cada cambio. Usa una sola instancia por carpeta y evita compartir o sincronizar `.local`. Si falla el guardado, comprueba permisos y espacio libre, reinicia y verifica el último cambio.

Cierra la versión anterior antes de actualizar. La primera apertura importa una copia de `.local/agenda` y conserva la carpeta original. Si borras el archivo comprimido, podrías volver a los datos anteriores.

Para probar una base PostgreSQL externa vacía, define `TENIMED_DATABASE_URL` en el entorno antes de ejecutar `npm start`. El iniciador de Windows usa exclusivamente la base local.

</details>
