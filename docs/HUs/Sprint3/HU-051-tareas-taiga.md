# HU-051 – Tareas de implementación para Taiga

**Historia relacionada:** HU-051 – Enviar correos para registro, eliminación de cuenta y citas.

**Área:** Backend.

**Documento de especificación:** `HU-051-enviar-correos-eventos.md`.

**Objetivo:** integrar correos en los eventos de cuenta y cita definidos, incluidos los avisos de cancelación y reprogramación a la contraparte, reutilizando SMTP y sin implementar operaciones de ciclo de vida de citas ajenas a esta HU.

**Configuración Taiga sugerida:** épica E09 – Notificaciones y comunicaciones; etiquetas sugeridas `backend`, `correo`, `notificaciones` (validar catálogo de etiquetas); estimación total preliminar 5 SP, revisar por la inclusión de correos de cancelación y reprogramación.

## Tarea 1: Añadir plantillas de correo HU-051 a CorreoService

**Descripción:**

Extender el servicio SMTP existente con asuntos y cuerpos en español para registro, eliminación, recepción de reserva pendiente, confirmación, rechazo, cancelación y reprogramación de cita.

**Alcance:**

Reutilizar el transporte configurado con `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` y `MAIL_FROM`; textos concisos y sin datos sensibles. No modificar los correos de recuperación ni cancelación de pedidos, ni agregar cola o reintentos automáticos.

**Componentes involucrados:**

`apps/api/src/modules/identidad/correo.service.ts`, configuración existente y pruebas unitarias del servicio.

**Resultado esperado:**

Métodos de envío de HU-051 probados con transporte SMTP simulado y que no silencien fallos.

**Criterios de verificación:**

- Asunto y texto están en español y corresponden al evento.
- Los mensajes incluyen solo el contexto mínimo (estado/fecha/servicio cuando aplica).
- No incluyen contraseñas, tokens, datos de motivación del formulario de adopción, observaciones ni recomendaciones clínicas. El motivo opcional del rechazo de una cita se maneja según la regla funcional de HU-051.
- Errores SMTP pueden ser registrados por el llamador.

**Dependencias:** Ninguna.

**Estimación desglosada por tarea:** 1 SP; Backend 1, UX/Diseño/Frontend 0.

## Tarea 2: Integrar correos en creación y eliminación de cuentas

**Descripción:**

Invocar el correo de bienvenida tras crear cuentas de tutores, aliados/fundaciones y veterinarios, incluidos los flujos OAuth que crean cuenta. En cada operación de eliminación de cuenta existente, conservar el correo previo a la anonimización y enviar confirmación después del commit. La política y la implementación de bajas para roles que aún no tienen esa operación pertenecen a sus HUs responsables.

**Alcance:**

Solo envío de correos en operaciones de eliminación existentes. La decisión funcional es que todo tipo de cuenta reciba confirmación al eliminarse, pero HU-051 no crea ni amplía operaciones de baja para roles que todavía no la tengan.

**Componentes involucrados:**

`apps/api/src/modules/identidad/identidad.service.ts` y `identidad.controller.ts`; módulos de aliados, registro de fundación, veterinarios y `google-auth.service.ts`; `CorreoService`.

**Resultado esperado:**

Las operaciones de creación de cuenta y eliminación existentes disparan un correo sin alterar su respuesta o persistencia ante fallo SMTP.

**Criterios de verificación:**

- Se cubren todos los flujos que realmente crean una cuenta nueva.
- En un login/vinculación de una cuenta existente no se envía correo de registro.
- Cada operación de baja usa como destinatario el correo anterior a la anonimización.
- El fallo se registra y no revierte la cuenta creada/eliminada.

**Dependencias:** Tarea 1.

**Estimación desglosada por tarea:** 1.5 SP; Backend 1.5, UX/Diseño/Frontend 0.

## Tarea 3: Integrar correos en reserva y cambios de cita ya implementados

**Descripción:**

Después del commit de `POST /api/reservas`, enviar confirmación al tutor si queda `AGENDADA`; si queda `PENDIENTE`, enviar recepción al tutor y aviso de solicitud pendiente al administrador del aliado. Cuando existan las operaciones de aceptar, rechazar, cancelar o reprogramar una cita, enviar el correo correspondiente a la contraparte.

**Alcance:**

Solo efectos de correo sobre operaciones de cita existentes. No crear endpoints/servicios para aceptar, rechazar, cancelar ni reprogramar. La aceptación, rechazo, cancelación o reprogramación y sus correos se integran en la HU responsable de esas operaciones si todavía no existen.

**Componentes involucrados:**

`apps/api/src/modules/reservas/reserva.service.ts`, `apps/api/src/modules/citas/citas.service.ts`, `apps/api/src/modules/gestion-citas/gestion-cita.service.ts`, módulos Nest y `CorreoService`.

**Resultado esperado:**

Los eventos de cita actualmente disponibles envían correo a destinatarios correctos, sin duplicar la operación ni hacer fallar el cambio si SMTP falla.

**Criterios de verificación:**

- Reserva `AGENDADA`: correo de confirmación al tutor.
- Reserva `PENDIENTE`: correo de recepción al tutor y aviso de solicitud al administrador del aliado.
- Aceptación posterior `PENDIENTE → AGENDADA`: correo de confirmación al tutor.
- Rechazo posterior de una cita `PENDIENTE` por el aliado: correo al tutor indicando el rechazo e incluyendo el motivo si se proporciona; si falta, enviar el aviso sin motivo y no inventarlo.
- Cancelación iniciada por el tutor: correo al administrador del aliado; cancelación iniciada por el aliado/veterinario autorizado: correo al tutor.
- El rechazo de una cita `PENDIENTE` no genera además un correo genérico de cancelación.
- Reprogramación iniciada por el tutor: correo al administrador del aliado; reprogramación iniciada por el aliado/veterinario autorizado: correo al tutor, indicando nueva fecha y hora. No generar además un correo de cancelación por el mismo cambio.
- Finalización y `NO_ASISTIO` no envían correo en HU-051.
- Fallo SMTP no revierte la operación principal y deja log diagnóstico.
- No se incorpora lógica de transición en esta HU; los correos de aceptación/rechazo/cancelación/reprogramación se integran donde se implementen esas transiciones.

**Dependencias:** Tarea 1. Para integrar los correos al aceptar/rechazar/cancelar/reprogramar una cita se depende de las HUs que implementen esas operaciones.

**Estimación desglosada por tarea:** 1.5 SP; Backend 1.5, UX/Diseño/Frontend 0.

## Tarea 4: Cubrir la integración con pruebas y actualizar contratos afectados

**Descripción:**

Agregar o actualizar pruebas de correos para cada disparador que se integra en esta HU, comprobando que la operación principal permanezca exitosa si falla SMTP.

**Alcance:**

Pruebas unitarias/API de backend y actualización de Swagger solo si las descripciones existentes necesitan reflejar el efecto. No probar rutas de cita inexistentes como si fueran implementadas.

**Componentes involucrados:**

`apps/api/test/hu001-hu007-registro.spec.ts`, pruebas de reservas/cierre/cancelación, `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts` como patrón SMTP y pruebas nuevas HU-051 si hacen falta.

**Resultado esperado:**

Cobertura de éxito/fallo SMTP, destinatario, evento y preservación del resultado de negocio.

**Criterios de verificación:**

- El correo no se dispara si la operación principal falla.
- Se verifica destinatario y contenido mínimo de cada evento integrado, incluida la contraparte correcta en cancelaciones y reprogramaciones, y la nueva fecha/hora de estas últimas.
- El fallo SMTP queda registrado y no revierte la persistencia.
- No se producen cambios en las rutas/contratos de las operaciones de cita.

**Dependencias:** Tareas 2 y 3.

**Estimación desglosada por tarea:** 1 SP; Backend 1, UX/Diseño/Frontend 0.
