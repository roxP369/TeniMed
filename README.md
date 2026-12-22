# TeniMed

**Agenda de traumatología para un médico que atiende en Pachuca y Actopan, Hidalgo.**

TeniMed reúne las solicitudes de ambas sedes en una sola agenda. Cada solicitud aparta un horario de 30 minutos y queda pendiente hasta que el médico la aprueba o la rechaza. El médico puede mover una cita a otra sede sin perder su estado de aprobación.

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
| `npm test` | Disponibilidad, conflictos, cancelaciones, duplicados, migración y persistencia. |
| `node apps/web/prueba.mjs` | Recorre en Chrome la aprobación, el conflicto y el cambio de sede con una base temporal. Requiere Chrome instalado y la interfaz compilada. |

## Alcance del piloto

Hay una cuenta local y dos sedes con horarios de prueba. Se usa el nombre para detectar solicitudes duplicadas, por lo que dos homónimos pueden interferir.

La agenda usa la hora de Hidalgo (`America/Mexico_City`). A las 09:00 deja de ofrecer el turno de las 09:00. El servidor comprueba la hora al crear, reprogramar y aprobar. Las solicitudes pasadas siguen visibles para reprogramarlas o rechazarlas. Las citas confirmadas siguen activas hasta su cancelación.

Google Calendar se simula. La sincronización real, WhatsApp, las notificaciones, la expiración de solicitudes, los permisos por usuario y la recuperación de acceso quedan pendientes. El piloto no está preparado para operar con pacientes reales.

<details>
<summary>Almacenamiento y actualización desde la versión 0.3</summary>

PGlite trabaja en memoria y guarda la base comprimida en `.local/agenda.tar.gz` después de cada cambio. Usa una sola instancia por carpeta y evita compartir o sincronizar `.local`. Si falla el guardado, comprueba permisos y espacio libre, reinicia y verifica el último cambio.

Cierra la versión anterior antes de actualizar. La primera apertura importa una copia de `.local/agenda` y conserva la carpeta original. Si borras el archivo comprimido, podrías volver a los datos anteriores.

Para probar una base PostgreSQL externa vacía, define `TENIMED_DATABASE_URL` en el entorno antes de ejecutar `npm start`. El iniciador de Windows usa exclusivamente la base local.

</details>
