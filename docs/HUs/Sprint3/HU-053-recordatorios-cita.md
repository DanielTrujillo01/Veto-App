# HU-053 – Enviar recordatorio de cita un día antes

**Como:** sistema de Veto.

**Quiero:** programar un recordatorio de cita para el día anterior.

**Para:** que el tutor y la cuenta administradora del aliado reciban el aviso de una cita próxima sin informarles sobre citas ajenas ni enviar recordatorios obsoletos.

## 2. Criterios de aceptación

### Programación y destinatarios

- Para una cita `AGENDADA`, el instante objetivo del recordatorio es exactamente 24 horas antes del instante guardado en `cita.inicio`. Un proceso programado la detecta en su primera revisión posterior a ese instante.
- El recordatorio se genera como notificación interna en la aplicación para el tutor y la cuenta administradora del aliado asociado (`aliado.usuario_id`); no se envía a todos los veterinarios.
- Una cita `PENDIENTE`, `FINALIZADA`, `NO_ASISTIO` o `CANCELADA` no genera recordatorio. La respuesta «sí confirmo» se interpreta aquí como incluir únicamente citas confirmadas (`AGENDADA`).
- No se exponen datos de otras citas o usuarios.

### Vigencia e idempotencia

- Antes de enviar, el proceso comprueba que la cita siga vigente y que su fecha/hora no haya cambiado desde la programación.
- Las citas canceladas y las reprogramadas no producen el recordatorio anterior.
- Un mismo recordatorio no se envía más de una vez por destinatario, incluso ante reinicio/reintento del proceso.
- Los fallos de programación o entrega quedan registrados sin afectar la cita.

### Decisiones confirmadas

- **Confirmado:** el cálculo es 24 horas exactas antes de `cita.inicio`. Como el campo es `timestamptz`, se calcula sobre el instante absoluto; no se necesita una zona IANA para restar esas 24 horas.
- **Confirmado:** el canal es una notificación dentro de la aplicación, dirigida al tutor y a la cuenta administradora del aliado (`aliado.usuario_id`), no a todos los veterinarios.
- **Confirmado (interpretación del «sí confirmo»):** solo se recuerdan citas `AGENDADA`. `PENDIENTE` espera una respuesta del aliado y los demás estados ya no representan una cita próxima vigente.
- **Confirmado:** si el proceso detecta que la cita ya empezó, omite el recordatorio atrasado.
- **Confirmado:** si falla la escritura, se vuelve a intentar en la siguiente revisión mientras la cita siga `AGENDADA` y futura. Si la cita ya empezó o dejó de estar `AGENDADA`, se omite el recordatorio atrasado.
- **Confirmado:** se aplica la regla de idempotencia de HU-052 —una notificación por evento y destinatario— y se usa una clave distinta al cambiar `cita.inicio` por reprogramación, para descartar el aviso del horario anterior y permitir el del nuevo horario.
- **Interacción con HUs hermanas:** un rechazo genera el correo al tutor definido en HU-051 y la notificación interna definida en HU-052. Como la cita rechazada queda `CANCELADA`, no es elegible para recordatorio en HU-053.

### Decisión operativa confirmada

- **Confirmado:** el worker consulta las citas elegibles cada **15 minutos**. No hace falta una cola de trabajos para este caso: la tabla de citas permite recuperar las pendientes de aviso en cada revisión.
- Con una revisión cada 15 minutos, una cita puede recibir el recordatorio hasta 15 minutos después de cumplirse el umbral de 24 horas. Si para entonces la cita ya empezó, se omite el recordatorio atrasado.
- Para tolerar reinicios o varias instancias del Backend, la creación de cada notificación debe tener una clave persistente única por cita, hora de inicio vigente y destinatario. Así, dos workers pueden revisar la misma cita sin generar duplicados. Se recomienda reutilizar la tabla `notificacion` con una migración nueva; no guardar solo un indicador en memoria.

## 3. Endpoints propuestos

Esta HU no requiere endpoint HTTP de usuario. La programación y despacho son procesos internos del Backend; no se encontró un scheduler/worker existente.

**Consulta operativa interna de citas elegibles**

No se propone exponer endpoint. Se recomienda un servicio interno que consulte `cita` por estado y fecha objetivo.

Estado: Nuevo componente de Backend propuesto; no ruta HTTP.

Acceso: Proceso interno, no invocable por usuarios finales.

Parámetros/cuerpo: N/A.

Validaciones: Consultar el estado y la fecha actuales inmediatamente antes de enviar; filtrar destinatarios desde las relaciones persistidas (`tutor_id`, `aliado_id` y `aliado.usuario_id`).

**Respuesta exitosa:** N/A; el aviso creado queda persistido como notificación interna en `notificacion`. No se requiere una cola/outbox aparte para este flujo.

**Errores esperados:** errores de consulta/inserción quedan registrados. Un error de inserción se reintenta en la siguiente revisión si la cita sigue futura. No se altera el estado de la cita.

## 4. Errores HTTP esperados

No aplica: la HU no requiere endpoints HTTP. Los errores son internos del proceso programado y se registran para operación/diagnóstico.

## 5. Definition of Done (DoD)

- [ ] El instante objetivo se calcula como `cita.inicio - 24 horas` para citas `AGENDADA` y el worker consulta cada 15 minutos.
- [ ] Se crea como notificación interna para el tutor y la cuenta administradora del aliado asociado; no se notifica a todos los veterinarios.
- [ ] El worker reintenta errores de inserción en la próxima revisión solo mientras la cita siga `AGENDADA` y no haya empezado; omite avisos posteriores al inicio o para estados no elegibles.
- [ ] Cada cita elegible genera un único recordatorio por destinatario en el tiempo definido.
- [ ] Tutor y administrador del aliado reciben únicamente avisos de citas asociadas a ellos.
- [ ] Una cita cancelada o reprogramada antes del envío no genera el aviso obsoleto.
- [ ] Reinicios/concurrencia del scheduler no duplican recordatorios.
- [ ] Fallos de consulta y creación quedan registrados; la siguiente revisión reintenta la creación solo mientras la cita siga elegible.
- [ ] Pruebas cubren el límite de 24 horas, estado cancelado, cambio de fecha, duplicados y aislamiento de destinatarios.
- [ ] Se documenta la configuración operativa del scheduler sin incluir secretos.

## 6. Consideraciones técnicas

- **Existente:** `cita.inicio` y `fin` son `timestamptz`; la cita relaciona `tutor_id` y `aliado_id`. `historial_estado` registra los cambios de cita. Los flujos de reserva y lectura están en `apps/api/src/modules/reservas/` y `apps/api/src/modules/citas/citas.service.ts`.
- **Existente:** la base almacena `cita.inicio` como `timestamptz`; la regla confirmada es calcular `cita.inicio - interval '24 hours'`. No se requiere una zona IANA para este cálculo de tiempo transcurrido.
- **No encontrado:** `@nestjs/schedule`, `@Cron`, worker, cola de trabajos o tabla de recordatorios/outbox en la API y dependencias revisadas.
- **Confirmado:** implementar un worker/scheduler liviano en el Backend que consulta cada 15 minutos, preferiblemente con el mecanismo de scheduling de NestJS si se incorpora esa dependencia. No se recomienda añadir una cola externa para este volumen/flujo.
- **Persistencia e idempotencia:** el canal permite reutilizar `NotificacionesService` y `notificacion`, pero hoy no hay una clave única para un recordatorio. Se recomienda una migración que garantice unicidad por cita, `cita.inicio` vigente y destinatario; no modificar migraciones aplicadas. Esa restricción persistente evita duplicados ante reinicios, concurrencia o varias réplicas. Una reprogramación usa una clave distinta para el nuevo inicio y el worker descarta la hora anterior.
- **Reprogramación:** antes de despachar el job debe leer `cita.inicio` vigente. El canal confirmado es interno; no se usa `CorreoService`.
- **Integración:** `NotificacionesService` crea filas en `notificacion`, pero no implementa scheduling; el proceso nuevo debe invocarlo y cumplir la idempotencia acordada en HU-052.
- **Pruebas:** incluir reloj controlable, frontera temporal y tests concurrentes. No existe infraestructura de reloj/job identificada actualmente.
- **Taiga:** épica E09 – Notificaciones y comunicaciones. Etiquetas sugeridas: `backend`, `citas`, `recordatorios`, `scheduler`; validar catálogo de Taiga.

## 7. Alcance

**Incluido – Backend:** cálculo/programación, procesamiento seguro, destinatarios autorizados, revalidación del estado/fecha, idempotencia persistente, manejo de fallos y pruebas.

**Excluido:** Frontend, UX/UI, diseño, envío de correos y modificación del ciclo de vida de citas.

**Estimación total de la HU:** 8 SP, preliminar. Backend: 8; UX: 0; Diseño: 0; Frontend: 0.
