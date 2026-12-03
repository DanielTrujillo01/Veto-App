# HU-095 – Tareas de implementación para Taiga

**Historia relacionada:** HU-095 – Enviar correo de confirmación al enviar solicitud de adopción.

**Área:** Backend.

**Documento de especificación:** `HU-095-correo-confirmacion-solicitud-adopcion.md`.

**Objetivo:** realizar un único intento de enviar en español una confirmación SMTP después de crear la solicitud, identificando la mascota por su nombre visible y sin exponer IDs internos. Si falla, registrar el error y conservar la solicitud sin reintentar.

**Configuración Taiga sugerida:** épica E19 – Mensajería y notificaciones de adopción; etiquetas sugeridas `backend`, `adopcion`, `correo` (validar catálogo); estimación preliminar 3 SP.

## Tarea 1: Integrar HU-095 con el envío de solicitud existente de HU-090

**Descripción:**

HU-090 ya implementa el formulario por pasos y `POST /api/adopciones/:mascotaId/solicitud`. Conectar HU-095 a ese servicio existente, obtener internamente el correo del tutor autenticado y el nombre visible de la mascota, y confirmar el punto post-commit para el envío. No hace falta persistir el estado del correo ni implementar un outbox.

**Alcance:**

No recrear el formulario, el endpoint ni la lógica de persistencia de HU-090. La respuesta pública existente no contiene el nombre de mascota ni el correo; obtenerlos de datos persistidos/identidad autenticada solo para construir el correo, sin ampliar la respuesta HTTP.

**Componentes involucrados:**

`apps/api/src/modules/adopcion/adopcion.controller.ts`, `adopcion.service.ts`, `adopcion.repository.ts`, tabla `solicitud_adopcion`, restricción `solicitud_activa_unica`, HU-090.

**Resultado esperado:**

El envío de HU-095 queda conectado al flujo actual: tutor autenticado, solicitud creada a partir del borrador completo y datos legibles de mascota/tutor disponibles internamente después del commit.

**Criterios de verificación:**

- `POST /api/adopciones/:mascotaId/solicitud` está protegido para el rol `TUTOR` y usa el tutor autenticado.
- La solicitud y eliminación del borrador ocurren en la transacción HU-090; el correo solo se intenta después del commit.
- Se conserva la respuesta `201` existente (`id`, `mascotaAdopcionId`, `estado`, `creadoEn`); no incluir email ni nombre auxiliar en la respuesta.
- El nombre de mascota y el email se toman de la relación persistida y de la cuenta autenticada, nunca de valores arbitrarios del cliente.

**Dependencias:** Ninguna dependencia de implementación de HU-090; el flujo ya existe. Esta tarea prepara la integración para la Tarea 3.

**Estimación desglosada por tarea:** 0.5 SP para integración/contrato; la implementación de creación se estima en HU-090 y no se cuenta doble aquí.

## Tarea 2: Añadir correo de confirmación al servicio existente

**Descripción:**

Extender `CorreoService` con un mensaje en español para confirmar la recepción de la solicitud, dirigido al correo de la cuenta tutor e identificando la adopción por el nombre visible de la mascota. Se puede incluir la especie si está disponible y ayuda a identificarla.

**Alcance:**

Un mensaje de confirmación. No crear transporte, endpoint público ni flujo de formulario.

**Componentes involucrados:**

`apps/api/src/modules/identidad/correo.service.ts`, configuración SMTP de `.env`, prueba unitaria del servicio.

**Resultado esperado:**

Método de envío reutilizable y verificable con SMTP simulado.

**Criterios de verificación:**

- Destinatario y nombre visible de la mascota corresponden a la solicitud persistida; no se expone el ID/UUID interno de solicitud o mascota.
- Asunto y cuerpo están en español y comunican la recepción de la solicitud. Texto propuesto en la especificación: asunto «Recibimos tu solicitud de adopción» y saludo/cuerpo que menciona el nombre visible de la mascota.
- Contenido no incluye `datos_personales`, `hogar_experiencia` ni `motivacion`.
- Error de SMTP se comunica al integrador y no se oculta sin log.

**Dependencias:** Tarea 1 y lectura interna del nombre visible de la mascota desde la publicación persistida.

**Estimación desglosada por tarea:** 1 SP; Backend 1, otros roles 0.

## Tarea 3: Integrar el envío después del commit y mantener solicitud idempotente

**Descripción:**

Invocar el correo una sola vez después de guardar la solicitud. Si SMTP falla, registrar el error sin lanzar una respuesta que induzca a crear otra solicitud. No reintentar el correo ni repetir la operación de creación.

**Alcance:**

Hook post-commit y manejo de error. No redefinir la regla de solicitudes activas ni crear un segundo registro. No se agrega cola/outbox ni estado persistido de entrega.

**Componentes involucrados:**

`AdopcionService.enviarSolicitud()` existente en `apps/api/src/modules/adopcion/`, `DatabaseService.withUser` y `CorreoService`. No se requiere outbox porque el correo se intenta una sola vez.

**Resultado esperado:**

La solicitud se persiste una vez y un fallo de correo no la revierte ni duplica.

**Criterios de verificación:**

- SMTP solo se invoca después de commit exitoso.
- Se realiza exactamente un intento SMTP después del commit.
- Si SMTP falla, la solicitud permanece creada y el fallo queda registrado; no hay reintento automático.
- La respuesta de creación sigue representando la solicitud persistida y no induce al cliente a volver a crearla por el fallo de correo.

**Dependencias:** Tareas 1 y 2.

**Estimación desglosada por tarea:** 1 SP; Backend 1, otros roles 0.

## Tarea 4: Probar persistencia, destinatario y fallo de entrega

**Descripción:**

Agregar prueba del flujo existente de creación con SMTP simulado para validar destinatario, contenido y fallo de envío sin revertir ni duplicar la fila de solicitud. Reutilizar la cobertura HU-090 para el formulario y la creación HTTP.

**Alcance:**

Pruebas backend del flujo de HU-095; el endpoint de creación mantiene su contrato y documentación en la HU responsable.

**Componentes involucrados:**

Nueva prueba `apps/api/test/hu095-correo-solicitud-adopcion.spec.ts` propuesta; `apps/api/test/hu090-solicitud-adopcion.spec.ts` existente; `CorreoService`.

**Resultado esperado:**

Evidencia automatizada de que correo y operación principal fallan/triunfan de manera independiente.

**Criterios de verificación:**

- El correo solo sale para solicitud creada correctamente.
- El correo se dirige a la cuenta del tutor autenticado.
- Se ejecuta un solo intento SMTP.
- Un fallo SMTP conserva una sola solicitud y registra el error; no hay reintento.

**Dependencias:** Tareas 2 y 3.

**Estimación desglosada por tarea:** 0.5 SP; Backend 0.5, otros roles 0.
