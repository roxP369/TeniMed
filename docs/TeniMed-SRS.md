# TeniMed · Especificación de requisitos de software

**Versión 0.2 · Borrador para validar con el consultorio**  
Responsable del proyecto — Roxana Mariám Peña Zamora  
Piloto — Traumatología en Actopan y Pachuca, Hidalgo

## 1. Qué debe resolver el piloto

Mientras el médico atiende, Teni guía al paciente por WhatsApp para solicitar una cita. El médico decide desde el celular y la persona recibe una respuesta. El personal autorizado puede gestionar las dos sedes desde una agenda común. La prueba clave consiste en completar ese recorrido sin duplicar horarios, exponer datos de otro paciente ni depender de que el médico conteste su teléfono personal.

**Cómo leer el documento.** Las funciones del piloto reflejan el alcance acordado. Las decisiones marcadas P son propuestas operativas para probar con datos ficticios. Las marcadas V requieren validación. Las pruebas descritas son criterios de aceptación pendientes de ejecución.

### Alcance por entrega

| Entrega | Incluye |
|---|---|
| Primera demostración local | Un médico, dos sedes, contactos ficticios, simulador de Teni, disponibilidad, solicitud, aprobación y agenda web adaptable al celular. |
| Piloto completo | Panel de equipo, personalización, asistencia, vacaciones, WhatsApp del consultorio, recordatorios, notificaciones al celular, Google Calendar, controles de acceso y recuperación. |
| Ampliaciones | Lista de espera automatizada, orientación anatómica opcional, audios, aplicación móvil nativa, reportes, autorregistro, cobro mensual y alta de otras clínicas. |

No se registran cirugías, expedientes clínicos, diagnósticos, estudios, recetas ni cobros. Una consulta atendida no acredita un pago. El precio que comunica Teni es informativo. El piloto se hará primero con datos ficticios y sin contratar IA.

## 2. Personas y permisos

Una organización agrupa al equipo y ambas sedes. El número de WhatsApp identifica al contacto. Cada persona que recibe atención tiene su propio registro de paciente. Un contacto puede representar a varias personas mediante relaciones autorizadas.

| Actor | Acceso previsto | Límite |
|---|---|---|
| Administradora de TeniMed | Alta manual de organización y médico, estado de la cuenta y soporte técnico. | Sin lectura ordinaria de pacientes ni conversaciones. |
| Médico administrador | Agenda de ambas sedes, equipo, permisos, horarios, precios y configuración de Teni. | Solo su organización. |
| Asistente | Cuenta individual con acciones y sedes asignadas. Puede compartir agendas de varios médicos en una futura clínica. | Aprobar, editar, gestionar bloqueos o leer conversaciones exige el permiso correspondiente. |
| Contacto autorizado | Solicitar para sí o terceros, consultar, cancelar y cambiar sus citas por WhatsApp. | Verificación antes de mostrar información o aplicar cambios. |
| Teni | Presentar información configurada y ejecutar operaciones autorizadas a través de la aplicación. | No aprueba solicitudes nuevas, interpreta estudios ni publica el número privado del médico. |

**P01.** Para la primera prueba, la asistente ve agenda y registra solicitudes. El médico conserva la aprobación hasta delegarla expresamente. El servidor debe verificar organización, sede, médico y acción en cada operación, incluso si el botón está oculto.

## 3. Horarios y reglas del consultorio

| Sede | Días | Horario local | Identificación visual |
|---|---|---|---|
| Pachuca | Lunes, miércoles y viernes | 08:00–10:00 | Morado, fondo #EDE5FF y texto #6540B5 |
| Actopan | Lunes a viernes | 13:30–18:00 | Naranja, fondo #FFEDD9 y texto #A84300 |

Zona horaria propuesta para el piloto — America/Mexico_City. Sábados y domingos sin horario ordinario. Las sedes muestran nombre y color. Los avatares muestran iniciales con el color de la sede de esa cita. No se importan fotos de WhatsApp.

| Regla | Comportamiento esperado |
|---|---|
| RN01 · Anticipación | Teni ofrece fechas desde hoy + 2 días naturales según el prototipo anterior. V01 confirma si se requieren 48 horas exactas. El médico puede registrar imprevistos el mismo día y queda constancia de la excepción. |
| RN02 · Disponibilidad | La consulta completa debe caber en el horario activo y no cruzarse con bloqueos, solicitudes vigentes o citas confirmadas del médico en ninguna sede. Una cita puede comenzar cuando termina otra. |
| RN03 · Una a la vez | P02 interpreta “una por una” como una sola cita pendiente o confirmada por paciente y médico, incluso entre sedes. El límite no se comparte entre familiares. |
| RN04 · Aprobación | Una solicitud nueva reserva temporalmente el espacio. Solo el médico o una persona con permiso puede aprobarla. P03 propone aviso a las 12 h y expiración a las 24 h, sin penalizar al paciente. |
| RN05 · Cambios | El contacto verificado cancela o cambia una cita confirmada sin otra aprobación médica. El nuevo horario cumple RN01 y RN02. Si falla el cambio conserva el original. Una solicitud aún pendiente sigue pendiente si se modifica. |
| RN06 · Recordatorio | Se ofrece confirmar asistencia, reprogramar o cancelar 24 h antes. El silencio conserva la cita. P04 propone un solo mensaje combinado si se aprueba con menos de 24 h de margen. |
| RN07 · Asistencia | El personal marca atendida o inasistencia tras la consulta. Puede justificar o corregir con auditoría. Las faltas nunca bloquean la atención. Cancelaciones, rechazos y expiraciones no suman faltas. |
| RN08 · Bloqueos | Permitir horas, días, intervalos y recurrencia. Antes de aplicar un bloqueo con conflictos, mostrar citas y solicitudes afectadas para resolverlas. Nunca cancelar de forma silenciosa. |
| RN09 · Vacaciones | Configurar inicio, fin, sedes, silenciamiento y reactivación. El bot informa únicamente que no hay espacios y ofrece fechas posteriores. No revela el motivo ni el viaje. |
| RN10 · Agenda principal | TeniMed conserva la decisión de agenda. Google Calendar refleja altas confirmadas, cambios y cancelaciones. Una falla externa no revierte una operación ya guardada. |
| RN11 · Precios | Configurar el importe por sede y, si se requiere, por servicio. Si falta el importe, ofrecer contacto con el consultorio sin inventar una cifra. |

**Ejemplo de RN01.** Si el paciente escribe el lunes a las 18:00, el miércoles a las 08:00 de Pachuca cumple dos días naturales pero solo han transcurrido 38 horas. Esta diferencia es la decisión V01.

### Estados y liberación del horario

| Estado actual | Acción | Resultado | ¿Ocupa horario? |
|---|---|---|---|
| Sin cita | Enviar solicitud válida | Pendiente | Sí, hasta vencer |
| Pendiente | Aprobar | Confirmada | Sí |
| Pendiente | Rechazar, cancelar o vencer | Rechazada, cancelada o expirada | No |
| Confirmada | Confirmar asistencia | Confirmada con respuesta registrada | Sí |
| Confirmada | Cambiar fecha | Confirmada en el nuevo espacio, con historial del anterior | Solo el nuevo |
| Confirmada | Cancelar | Cancelada | No |
| Confirmada | Registrar resultado | Atendida o inasistencia | No |

El abandono del menú antes de enviar la solicitud no ocupa horario. La aprobación y el vencimiento simultáneos se resuelven en una transacción. Solo una transición puede prevalecer. Los cambios de fecha invalidan los recordatorios anteriores.

**P05 · Vacaciones sin suplente.** Si la ausencia supera el plazo de aprobación, ofrecer una solicitud de aviso al regreso, sin retener horario ni prometer una cita. Con suplente autorizado se aplica el plazo habitual. Esta alternativa evita dejar espacios retenidos durante semanas y sustituye, si se aprueba, la idea inicial de pausar el vencimiento. Las citas ya confirmadas mantienen sus recordatorios al paciente.

## 4. Requisitos funcionales

| ID | Función | Resultado verificable |
|---|---|---|
| RF01 | Acceso y equipo | Iniciar sesión, verificar segundo factor, recuperar acceso, invitar o desactivar cuentas y asignar acciones por médico y sede. |
| RF02 | Parametrización | Editar perfil, foto y logotipo opcionales, especialidad, sedes, direcciones, mapas, precios, horarios, duración y color. Previsualizar los mensajes antes de publicarlos. |
| RF03 | Menú de Teni | Atender a cualquier hora mediante botones o listas. Ofrecer agendar, mis citas, información, especialista y atención personal. Volver, cancelar o reiniciar sin duplicar operaciones. |
| RF04 | Pacientes y contactos | Preguntar para quién es la cita. Verificar la relación antes de reutilizar datos. Registrar nombre, edad, sexo, teléfono de contacto y motivo según el mínimo validado. |
| RF05 | Disponibilidad | Consultar por sede, fecha y médico. Ofrecer alternativas si no hay espacio y volver a comprobar al guardar. |
| RF06 | Solicitudes | Resumir paciente, sede, fecha y hora antes del envío. Indicar que falta aprobación. Permitir aprobar, rechazar o proponer otro horario sujeto a aceptación del contacto. |
| RF07 | Agenda | Crear citas manuales, consultar por día o sede, cambiar fecha y cancelar. Mantener el historial y la consistencia entre sedes. |
| RF08 | Asistencia | Distinguir aprobación médica, intención de asistir y asistencia real. Registrar faltas justificables y correcciones. |
| RF09 | Bloqueos | Aplicar RN08 y RN09. Reanudar notificaciones al terminar el intervalo sin reenviar avisos vencidos. |
| RF10 | Panel móvil y web | Mostrar pendientes, próxima consulta, agenda, calendario, citas del día, atendidos, notificaciones y solicitudes de contacto. Filtrar por sede. Ofrecer acciones según permisos. |
| RF11 | Avisos | Bandeja interna y notificaciones web al celular configurables. Recordatorios por WhatsApp al contacto. Mostrar intentos fallidos y reintentar sin duplicados. |
| RF12 | Agenda externa | Vincular el calendario autorizado. Mantener una correspondencia entre cita y evento. Mostrar estado de sincronización y permitir reintentar. |
| RF13 | Atención personal | Crear una solicitud de contacto para el equipo, indicar recepción al paciente y permitir marcarla resuelta. Conservar solo el contexto necesario. |
| RF14 | Auditoría | Registrar accesos, cambios de permisos, citas, asistencia, bloqueos, precios y configuración con actor, oficina u organización, fecha y acción. |
| RF15 | Ocupación externa | Consultar intervalos ocupados del calendario personal autorizado al ofrecer, reservar, aprobar o reprogramar. Excluir el calendario de publicación de TeniMed. No copiar nombres, asuntos ni ubicaciones personales. |

### Recorrido de Teni

> ¡Hola! Soy Teni, la asistente virtual del consultorio. ¿En qué puedo ayudarte hoy?

1. El contacto selecciona **Agendar** y elige para quién solicita la cita.
2. Teni verifica al contacto antes de mostrar datos previos. Para altas nuevas solicita solo los datos necesarios y presenta el aviso de privacidad.
3. El contacto elige sede, fecha y hora. El bot lee la agenda vigente. El menú admite volver o salir.
4. El contacto completa el motivo entre columna, piernas, brazos o consulta general. Son categorías administrativas. El texto libre se limita a campos que lo requieren.
5. Teni muestra el resumen y pide confirmar el envío. Si otra persona tomó el horario, ofrece alternativas.
6. Al guardar, responde «Recibimos tu solicitud. El consultorio te avisará cuando la apruebe». La confirmación final llega después de la aprobación.
7. **Mis citas** permite revisar, cambiar o cancelar tras verificar autorización. **Atención personal** permite pedir contacto al equipo.

Si llega un estudio o una fotografía, Teni explica que el profesional podrá revisarlo en consulta y ofrece agendar o solicitar contacto. No se descarga ni conserva automáticamente el archivo en TeniMed. Para audios se ofrece volver a las opciones escritas. Los mensajes ambiguos no ejecutan cambios.

## 5. Historias de usuario y pruebas de aceptación

Cada fila describe una prueba reproducible con datos ficticios. Una prueba pasa solo si se observa el resultado completo.

| Historia y requisito | Dado el contexto | Cuando ocurre la acción | Entonces se espera |
|---|---|---|---|
| HU01 · Como asistente quiero ver mi sede. RF01, RF10 | Permiso exclusivo de Actopan | Consulto Pachuca desde la interfaz o directamente por API | No recibo datos ni puedo modificar citas. El intento queda auditado. |
| HU02 · Como médico quiero actualizar precios. RF02 | Precios distintos por sede | Modifico Actopan y consulto ambas sedes con Teni | Solo Actopan cambia. Si falta un importe se ofrece contacto. |
| HU03 · Como familiar quiero agendar para dos personas. RF03, RF04 | Un contacto autorizado representa a dos pacientes | Pide una cita para cada uno y otra para el primero | Se aceptan las dos primeras en horarios diferentes. La tercera ofrece gestionar la existente según P02. |
| HU04 · Como paciente quiero horarios válidos. RF05 | Duración de prueba de 30 min, viernes en Pachuca | Consulto con suficiente anticipación | 09:30 cabe y 10:00 no aparece. Un bloqueo de 09:40 a 10:00 elimina 09:30. |
| HU05 · Como médico quiero evitar duplicados. RF05, RF06 | Dos contactos ven el mismo espacio | Ambos envían al mismo tiempo y se repite un mensaje | Solo hay una reserva. El otro recibe alternativas y el reintento no crea otra cita. |
| HU06 · Como médico quiero decidir desde el celular. RF06, RF10, RF11 | Existe una solicitud vigente | Apruebo y vuelvo a pulsar | Queda una confirmación, un aviso al contacto y un evento externo. |
| HU07 · Como paciente quiero una respuesta clara. RF06, RF11 | Solicitud sin respuesta y P03 activa | Transcurren 12 y luego 24 horas | Se avisa al responsable, luego se libera el espacio y se informa al paciente sin falta. Una aprobación tardía no reactiva la solicitud. |
| HU08 · Como paciente quiero cambiar de horario. RF07 | Cita confirmada | El nuevo espacio se ocupa antes de guardar | La cita y el recordatorio originales se conservan. Al lograr el cambio se libera el anterior sin nueva aprobación. |
| HU09 · Como paciente quiero cancelar. RF07, RF12 | Cita vigente y contacto verificado | Confirmo la cancelación dos veces | Una cancelación, horario libre, recordatorio retirado y eliminación del evento externo pendiente o completada. |
| HU10 · Como médico quiero atender un imprevisto. RF07, RF14 | Hay un espacio libre hoy | Registro una cita manual | Se permite y se audita. Teni no ofrece el mismo privilegio al paciente. |
| HU11 · Como paciente quiero conservar mi cita. RF08, RF11 | Recibo un recordatorio | No respondo | La cita sigue confirmada. No se registra una falta automática. |
| HU12 · Como asistente autorizada quiero corregir asistencia. RF08, RF14 | Una falta se capturó por error | La corrijo | Se actualiza el historial, queda rastro del cambio y la atención sigue disponible. |
| HU13 · Como médico quiero descansar. RF09, RF11 | Programo vacaciones con una cita previa | Intento guardar y luego resuelvo el conflicto | Primero veo la cita afectada. Tras resolverla se bloquea el intervalo, se silencian avisos operativos y se reactivan al volver. |
| HU14 · Como paciente quiero contactar al equipo. RF03, RF13 | Envío una radiografía | Elijo solicitar contacto | Se crea una solicitud para el personal autorizado sin análisis del archivo ni divulgación del teléfono privado. |
| HU15 · Como médico quiero mantener la agenda. RF12 | La consulta de ocupación tuvo éxito pero falla la publicación en Google | Apruebo y posteriormente vuelve la conexión | La cita local permanece confirmada, se muestra el fallo y se sincroniza un solo evento al recuperarse. |
| HU16 · Como paciente quiero privacidad. RF01, RF04 | Un tercero conoce mi nombre y mi sede | Intenta acceder sin relación autorizada | No se revela si tengo citas ni se permite gestionar mis datos. |
| HU17 · Como médico quiero reservar tiempo personal. RF05, RF15 | Pachuca, intervalos de prueba de 30 min, cita a las 08:30 | Google indica ocupación de 09:00 a 09:30 | Teni ofrece 08:00 y 09:30. Si falla la lectura, informa que se requiere revisión. |
| HU18 · Como médico quiero detectar cruces nuevos. RF06, RF07, RF15 | Google añade una ocupación tras ofrecer una hora | Se intenta guardar o aprobar | Avisar y detener la operación. Conservar la cita anterior al reprogramar. Un conflicto detectado en una cita ya aprobada exige revisión sin cancelación automática. |

## 6. Seguridad, continuidad y calidad

Los siguientes controles son objetivos de diseño pendientes de implementar. La columna de prueba indica qué evidencia pedir antes del piloto con datos reales.

| ID | Requisito propuesto | Prueba de aceptación |
|---|---|---|
| RNF01 | Cuentas individuales, Argon2id con sal única, segundo factor TOTP para personal, recuperación de un solo uso y límite de intentos. | Contraseñas iguales producen valores distintos. Se rechazan códigos reutilizados y sesiones revocadas. Probar pérdida del celular. |
| RNF02 | HTTPS con certificado vigente y renovación automática en producción. Cookies de sesión seguras, protección contra solicitudes falsificadas y expiración por inactividad. | Verificar redirección a HTTPS, renovación, cierre de sesión y rechazo de solicitudes sin autorización. |
| RNF03 | Separación por organización en consultas, tareas, exportaciones y mensajes. Permisos por sede y acción, denegados por defecto. | Repetir HU01 con dos organizaciones ficticias e identificadores intercambiados, incluso al ejecutar tareas en segundo plano. |
| RNF04 | Minimizar información en mensajes, registros, respaldos y eventos externos. Cifrar campos sensibles, secretos y copias, con claves separadas de la base. | Revisar una copia, registros y pantalla bloqueada. No deben revelar motivos, teléfonos o credenciales. Ensayar rotación y recuperación de claves. |
| RNF05 | Bitácora restringida con huellas encadenadas y comprobantes protegidos fuera del sistema principal. | En una copia de prueba alterar una entrada y borrar el final de la cadena. Detectar ambos cambios al contrastar el último comprobante externo. |
| RNF06 | Retención por categoría, acceso limitado a conversaciones y eliminación programada, incluidos respaldos según política aprobada. | Simular vencimiento y comprobar eliminación. Revisar permisos y registro de acceso antes y después. |
| RNF07 | Recuperación desde respaldo, monitoreo de fallas y reintentos controlados. | Restaurar en entorno aislado. Comparar agenda, contactos y permisos. Medir tiempo de recuperación y pérdida de datos contra objetivos V06. |
| RNF08 | Web adaptable, navegación por teclado y estados comprensibles sin depender de colores. | Completar HU06 a 360 px de ancho y en escritorio sin desplazamiento horizontal. Distinguir sede por texto y ver foco al navegar. |
| RNF09 | Verificar autenticidad de mensajes entrantes, ignorar duplicados y evitar solapamientos desde la base de datos. | Rechazar evento inválido, repetir HU05 y simular dos reservas entre sedes para el mismo médico. |
| RNF10 | Notificaciones configurables, contenido discreto y bandeja persistente ante permisos denegados. | Probar en el celular del médico con la web cerrada y con notificaciones desactivadas. La solicitud permanece en el panel en ambos casos. |

### Decisiones técnicas propuestas

- Monolito modular con arquitectura hexagonal. Los controladores web y Teni invocan los mismos casos de uso. PostgreSQL, WhatsApp y Calendar se conectan mediante adaptadores.
- React y TypeScript para la web, NestJS para la API, Prisma y PostgreSQL para persistencia. La PWA se prioriza para los avisos móviles. Docker para pruebas locales y datos sintéticos.
- Revisar el código previo de getAvailableSlots y las tablas schedules, appointments y blocked_slots antes de reutilizarlos. El cálculo de horarios se complementa con protección al guardar.
- Para credenciales, evaluar HMAC con secreto adicional solo si se dispone de custodia y plan de rotación. Para campos sensibles, evaluar AES-256-GCM mediante bibliotecas mantenidas. La bitácora encadenada permite detectar alteraciones sin operar una blockchain distribuida.
- Aplicar una máquina de estados a Teni. La IA es opcional para futuras descripciones libres. Sin Llama ni dependencia de un modelo para reservar, cancelar o consultar precios.

## 7. Decisiones abiertas y salida al piloto

| ID | Decisión pendiente | Propuesta para pruebas | Quién valida |
|---|---|---|---|
| V01 | Anticipación y límite para cambios o cancelación | Dos días naturales para reservas y nuevos horarios. Permitir cancelar hasta el inicio. | Médico |
| V02 | Minutos por consulta, precios, direcciones y enlaces de cada sede | Simular 30 minutos. No publicar precios ni direcciones sin confirmación. | Médico |
| V03 | Facultades de la asistente y suplencia | Validar P01 y P05 con y sin delegación. Aclarar si existe una vía para situaciones urgentes y aprobar el mensaje de orientación. | Médico |
| V04 | Límite por paciente y plazos | Revisar P02–P04. Acordar seguimiento de faltas sin sanción automática. | Médico |
| V05 | Verificación de contactos, menores, aviso de privacidad y conservación | Simular autorizaciones. Definir validación, revocación, datos indispensables y plazos antes de usar datos reales. | Consultorio y responsable de privacidad |
| V06 | Operación e integraciones | Validar restauración, costo y dispositivo. Definir pérdida y tiempo máximos aceptables. Probar lectura FreeBusy personal y publicación en calendario separado. Las modificaciones de citas se realizan en TeniMed. | Equipo técnico y médico |

**Siguiente entrega.** Demostrar con dos pacientes ficticios una solicitud en Pachuca, una aprobación desde el celular, un intento de reserva duplicada y un cambio a Actopan. Repetir con la asistente sin permiso de aprobación. Registrar resultados y cambios solicitados.

**Antes de usar datos reales.** Resolver V01–V06, documentar quién acepta cada decisión, ejecutar HU01–HU18 y RNF01–RNF10, corregir fallos que comprometan privacidad o agenda y obtener la conformidad del consultorio.

### Funciones reservadas para una segunda etapa

La lista de espera será voluntaria y por sede. Se propone ofrecer el horario al primer contacto compatible durante 30 minutos. Aceptar genera una solicitud. La excepción para citas de último momento requiere autorización del médico. La orientación anatómica sugerirá una región que el paciente podrá corregir y jamás emitirá diagnósticos. Su protocolo de atención humana requiere revisión del médico.


## 8. Calendario personal en el piloto

**P06.** Si la lectura de ocupaciones falla o es parcial, Teni deriva a revisión y evita ofrecer horas inciertas. La agenda local sigue visible. Los fallos de publicación se reintentan por separado. El médico usa su calendario personal para bloquear tiempo y TeniMed para gestionar pacientes. Los eventos libres no bloquean. Una edición directa en el calendario de publicación no modifica TeniMed. No se promete detección inmediata entre consultas ni sincronización bidireccional completa.
