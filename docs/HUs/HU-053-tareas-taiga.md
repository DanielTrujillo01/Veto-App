# HU-053 – Tareas de implementación para Taiga

**Historia relacionada:** HU-053 – Enviar recordatorio de cita un día antes.

**Área:** Backend.

**Documento de especificación:** `HU-053-recordatorios-cita.md`.

**Objetivo:** crear una notificación interna 24 horas antes para cada cita confirmada, dirigida al tutor y a la cuenta administradora del aliado asociado.

**Configuración Taiga sugerida:** épica E09 – Notificaciones y comunicaciones; etiquetas `backend`, `citas`, `recordatorios`, `scheduler` (validar catálogo); estimación preliminar 8 SP.

## Tarea 1: Implementar cálculo temporal y elegibilidad del recordatorio

**Descripción:**

Crear lógica Backend que calcula el instante objetivo como `cita.inicio - 24 horas` y considera elegible solo una cita `AGENDADA` cuyo inicio aún no haya llegado. El worker revisa las citas cada 15 minutos.

**Alcance:**

Usar el instante absoluto de `timestamptz`; no convertir a zona local para restar tiempo. Excluir `PENDIENTE`, `FINALIZADA`, `NO_ASISTIO` y `CANCELADA`.

**Componentes involucrados:**

`cita.inicio`, `cita.estado`, `apps/api/src/modules/citas/citas.service.ts` y nuevo servicio de cálculo propuesto en el módulo de recordatorios.

**Resultado esperado:**

Servicio testeable que determina la hora objetivo y si la cita aún debe recordarse.

**Criterios de verificación:**

- El instante objetivo es exactamente 24 horas antes de `inicio`; el worker procesa en la primera revisión posterior, con frecuencia de 15 minutos y hasta 15 minutos de retraso.
- Solo `AGENDADA` califica.
- Si `inicio <= now()`, el recordatorio se omite.

**Dependencias:** Ninguna.

**Estimación desglosada por tarea:** 1 SP; Backend 1, UX/Diseño/Frontend 0.

## Tarea 2: Hacer idempotente el recordatorio por cita, horario y destinatario

**Descripción:**

Aplicar la regla confirmada en HU-052 para que cada usuario reciba una sola notificación por recordatorio. La clave persistente debe distinguir una reprogramación, usando el nuevo instante de inicio como evento diferente, y proteger también ante varias instancias concurrentes.

**Alcance:**

Reutilizar el mecanismo de idempotencia de HU-052. Incorporar en la migración la clave única por cita, hora de inicio vigente y destinatario si el mecanismo común no la cubre; no modificar migraciones aplicadas. No usar estado en memoria como única protección.

**Componentes involucrados:**

`apps/api/src/modules/notificaciones/notificaciones.service.ts`, tabla `notificacion`, `cita.inicio`, mecanismo de idempotencia de HU-052 y `db/migrations/` solo si hiciera falta.

**Resultado esperado:**

Reejecutar o reclamar concurrentemente el mismo recordatorio no inserta otra fila; una reprogramación futura puede generar un nuevo recordatorio.

**Criterios de verificación:**

- Igual cita, instante objetivo y usuario producen como máximo una notificación.
- Un nuevo `cita.inicio` genera una clave distinta.
- Los destinatarios tutor y aliado quedan separados para la unicidad.

**Dependencias:** Tarea 1 y mecanismo de idempotencia definido en HU-052.

**Estimación desglosada por tarea:** 2 SP; Backend 2, UX/Diseño/Frontend 0.

## Tarea 3: Implementar el proceso programado y crear la notificación interna

**Descripción:**

Crear un worker/scheduler interno que revisa las citas elegibles cada 15 minutos, revalida estado e inicio y utiliza `NotificacionesService` para crear un aviso para el tutor y otro para el usuario administrador del aliado. No se requiere una cola externa.

**Alcance:**

Solo canal dentro de la aplicación. No usar SMTP ni crear endpoints para usuarios. El worker reintenta una inserción fallida en la siguiente revisión si la cita sigue `AGENDADA` y futura, y omite el aviso si ya empezó o dejó de ser elegible.

**Componentes involucrados:**

Nuevo módulo/job en `apps/api/src/modules/recordatorios/` (propuesto), `cita`, relación `aliado.usuario_id`, `NotificacionesService` y configuración operativa.

**Resultado esperado:**

Una notificación interna por destinatario al alcanzar el instante objetivo, omitiendo citas no confirmadas, canceladas, reprogramadas con horario anterior o ya iniciadas.

**Criterios de verificación:**

- Se procesa exclusivamente una cita `AGENDADA` cuyo inicio vigente sigue en el futuro.
- Se notifica al tutor y al administrador del aliado de esa cita, sin destinatarios de otras citas.
- El worker revisa cada 15 minutos, reintenta fallos de inserción mientras la cita siga `AGENDADA` y futura, y omite recordatorios cuando ya empezó o dejó de ser elegible.
- Reejecución no duplica avisos y los errores quedan registrados sin modificar la cita.

**Dependencias:** Tareas 1 y 2.

**Estimación desglosada por tarea:** 3 SP; Backend 3, UX/Diseño/Frontend 0.

## Tarea 4: Probar temporalidad, destinatarios, reprogramación y recuperación

**Descripción:**

Agregar pruebas de cálculo, estados elegibles, aislamiento de destinatarios, idempotencia, cancelación/reprogramación y ejecución/reintento del worker según la política confirmada.

**Alcance:**

Pruebas backend unitarias, SQL e integración del job y documentación de configuración; sin UI ni SMTP.

**Componentes involucrados:**

Pruebas nuevas del módulo de recordatorios, `NotificacionesService` y migración en `db/tests/` si aplica.

**Resultado esperado:**

Evidencia automatizada de que el recordatorio aparece en la aplicación una vez para cada destinatario permitido y no queda obsoleto.

**Criterios de verificación:**

- Se cubre la frontera exacta de 24 horas y se excluyen estados no `AGENDADA`.
- Cancelar o reprogramar antes del envío evita el aviso anterior.
- Reinicio, reintento y ejecuciones simultáneas no duplican notificaciones.
- Los errores se registran y no cambian estado ni horario de la cita.

**Dependencias:** Tareas 2 y 3.

**Estimación desglosada por tarea:** 2 SP; Backend 2, UX/Diseño/Frontend 0.
