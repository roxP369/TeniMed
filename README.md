# TeniMed · Agenda local 0.3.1

## Abrir en Windows

Extrae el ZIP en una carpeta propia y abre Iniciar-TeniMed.cmd. En el proyecto existente basta abrir el iniciador en la raíz. Requiere Node 24 LTS actualizado o el entorno probado con Node 25.8.1. El primer arranque desde el ZIP usa internet para instalar las dependencias del archivo de bloqueo. Mantén abierta la consola. Si no se abre el navegador, entra a http://127.0.0.1:4317 cuando aparezca el mensaje de inicio.

La primera persona que entra crea la única contraseña local (12 a 128 caracteres). Usa una contraseña exclusiva y datos ficticios. La sesión dura una hora. Al salir o reiniciar, vuelve a entrar con esa contraseña. No hay recuperación automatizada. Los datos se conservan en .local/agenda.tar.gz. No compartas la carpeta .local. En OneDrive puede sincronizarse, por lo que conviene usar una carpeta local sin sincronización. Para detener el servidor pulsa Ctrl+C.

## Actualizar desde 0.3

Cierra la versión anterior antes de iniciar la nueva. Al abrir por primera vez, TeniMed importa la carpeta .local/agenda desde una copia temporal y conserva la original. A partir de ahí usa el archivo .local/agenda.tar.gz. No lo borres para reiniciar el sistema, pues volverías a los datos anteriores. Mantén una sola instancia por carpeta, incluso si cambias el puerto. No abras la misma base desde dos equipos.

El piloto usa PGlite en memoria y guarda una copia comprimida de la base completa tras cada cambio antes de responder. Esto evita crear archivos de bloqueo de PostgreSQL en OneDrive. Es una solución para pruebas pequeñas. Si falla el guardado, revisa permisos y espacio libre, reinicia y verifica el último cambio.

## Reproducir el conflicto de Luis Pérez

1. Elige un viernes futuro y pulsa 09:00 en Pachuca. Escribe Luis Pérez y guarda la solicitud. Apruébala.
2. Intenta bloquear 09:00–09:30. TeniMed debe advertir que hay una cita y descartar el bloqueo.
3. Cierra el cuadro y pulsa Simular evento externo para el mismo horario. La cita se conserva y aparece la alerta.
4. Pulsa Mover y elige Actopan a las 13:30. La cita conserva la aprobación y el evento sigue ocupando las 09:00. También puedes quitar el evento si el médico resolvió el conflicto en su calendario.
5. Recarga la página para verificar la persistencia. Cancelar exige una confirmación. No se envían mensajes reales.

## Cómo está hecho

- React y Vite en apps/web. La interfaz llama a /api en el mismo servidor NestJS.
- apps/api/src/agenda/application/dia.mts coordina las operaciones y reutiliza la regla de intervalos de domain/disponibilidad.mts. Para mover una cita excluye su propia reserva al comprobar el destino.
- El adaptador database.mts usa PGlite, PostgreSQL integrado. El SQL bloquea la fila del médico durante los cambios y evita horarios activos duplicados. Hay un adaptador pg opcional para una base vacía de pruebas con TENIMED_DATABASE_URL mediante npm start. El iniciador de Windows usa exclusivamente la base local.
- npm run build recompila la interfaz después de editarla. npm test ejecuta las pruebas de lógica y base integrada. node apps/web/prueba.mjs ejecuta el recorrido en Chrome con su propia base temporal tras compilar.
- Por las restricciones de escritura de este equipo los metadatos de Git residen en apps/.git y el árbol de trabajo abarca la raíz. Usa git -C apps status desde la raíz original. El ZIP no contiene el historial.

**Límites del corte actual.** Un solo médico local. Intervalos de 30 minutos de prueba. Se compara el nombre para identificar duplicados y dos homónimos podrían interferir. Los turnos anteriores siguen activos hasta cancelarlos. Se permite gestión manual desde hoy sin validar hora pasada del día actual. No hay atención por WhatsApp, calendario real, expiración, verificación de pacientes, múltiples cuentas, roles, 2FA, recuperación, auditoría completa ni despliegue público. Las reglas del SRS son objetivos del piloto, no garantías de esta entrega. No usar con pacientes reales.
