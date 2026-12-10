# HU-052 – Tareas de implementación para Taiga

**Historia relacionada:** HU-052 – Enviar y consultar notificaciones internas en la aplicación.

**Área:** Backend.

**Documento de especificación:** `HU-052-notificaciones-internas-app.md`.

**Objetivo:** exponer consulta privada no paginada, conservar avisos existentes y notificar aceptación/rechazo, cancelación y reprogramación de citas con destinatarios definidos, evitando duplicados por evento-destinatario.

**Configuración Taiga sugerida:** épica E09 – Notificaciones y comunicaciones; etiquetas sugeridas `backend`, `notificaciones`, `api` (validar catálogo); estimación preliminar 5 SP, revisar por la inclusión de notificaciones de cancelación y reprogramación de citas.

## Tarea 1: Implementar el endpoint no paginado de notificaciones propias

**Descripción:**

Crear la consulta HTTP de notificaciones del usuario autenticado con todos sus registros, en orden cronológico inverso y sin parámetros de paginación/filtros.

**Alcance:**

Solo lectura privada; no escribir/actualizar filas ni incluir la operación de marcar como leída.

**Componentes involucrados:**

Nuevo controlador/consulta dentro de `apps/api/src/modules/notificaciones/`, `NotificacionesService`, `DatabaseService`, `AuthGuard`, tabla `notificacion` e índice `(usuario_id, creado_en DESC)`.

**Resultado esperado:**

`GET /api/notificaciones` devuelve todas y solo las notificaciones del usuario de sesión, sin paginación.

**Criterios de verificación:**

- Sin sesión responde `401`.
- El SQL filtra por `usuario_id` autenticado y ordena por `creado_en DESC`.
- La respuesta vacía es válida y sigue la forma `{ "notificaciones": [] }`.
- Cada elemento contiene `id`, `tipo`, `mensaje`, `referenciaId` y `creadaEn`; no incluye `leidaEn` ni datos privados de las referencias.

**Dependencias:** Ninguna.

**Estimación desglosada por tarea:** 2 SP; Backend 2, otros roles 0.

## Tarea 2: Añadir persistencia de idempotencia por evento destinatario

**Descripción:**

Implementar la regla confirmada de un aviso por cambio de estado y destinatario: agregar una clave estable que identifique el evento de origen y una restricción única que impida insertar dos veces el mismo aviso.

**Alcance:**

No usar solo `tipo` o `referencia_id`, porque una entidad puede producir varios cambios legítimos. La opción propuesta es el identificador de la transición registrada en `historial_estado` combinado con el destinatario. Crear migración nueva; no modificar migraciones aplicadas.

**Componentes involucrados:**

`db/migrations/` (migración nueva propuesta), tabla `notificacion`, `historial_estado` y `NotificacionesService`.

**Resultado esperado:**

Una clave única impide más de una notificación del mismo evento para el mismo destinatario.

**Criterios de verificación:**

- Dos inserciones con igual evento y destinatario no producen dos filas.
- Dos transiciones distintas de una misma cita/pedido producen notificaciones diferentes.
- La migración no altera datos existentes ni requiere editar una ya aplicada.

**Dependencias:** seleccionar la clave técnica estable que represente el evento de origen. La regla funcional y el catálogo de eventos están confirmados; la estrategia persistente se concreta en implementación.

**Estimación desglosada por tarea:** 1 SP; Backend 1, otros roles 0.

## Tarea 3: Aplicar idempotencia en emisores internos existentes

**Descripción:**

Actualizar los puntos existentes que llaman a `NotificacionesService` para suministrar la identidad estable del evento de origen y respetar la restricción única. Reutilizar `crearSinRomper` para conservar el resultado de la operación principal.

**Alcance:**

Conservar los avisos existentes de pedidos y de citas finalizadas/no asistidas. Añadir aceptación (`PENDIENTE → AGENDADA`) y rechazo (`PENDIENTE → CANCELADA` por la acción de rechazo del aliado) para el tutor; incluir en el mensaje el motivo opcional del rechazo cuando exista. Añadir `CITA_CANCELADA` y `CITA_REPROGRAMADA` solo para la otra parte: aliado/veterinario autorizado → tutor; tutor → administrador del aliado. La reprogramación debe mostrar la nueva fecha/hora y cada nueva hora es un evento distinto. No notificar en la app la creación inicial `AGENDADA`/`PENDIENTE`. Rechazo pendiente no genera además una notificación genérica de cancelación.

**Componentes involucrados:**

`apps/api/src/modules/notificaciones/notificaciones.service.ts`, `apps/api/src/modules/gestion-citas/gestion-cita.service.ts`, `apps/api/src/modules/comercio/pedidos.service.ts` y la migración de Tarea 2.

**Resultado esperado:**

Los emisores actuales crean como máximo una notificación por evento y destinatario, manteniendo los avisos de transiciones distintas.

**Criterios de verificación:**

- Cada emisor existente respeta la clave de evento y destinatario.
- Aceptar una cita genera como máximo una notificación `CITA_ACEPTADA` al tutor; rechazarla genera como máximo una `CITA_RECHAZADA` al mismo tutor.
- `CITA_CANCELADA` y `CITA_REPROGRAMADA` notifican solo a la contraparte; el aviso de reprogramación incluye la nueva fecha/hora, cada nueva hora produce una notificación distinta y un rechazo no duplica el aviso como cancelación genérica.
- Motivo de rechazo opcional: se incluye en `mensaje` si la operación lo proporciona; si no, se conserva el aviso de rechazo sin motivo.
- No se crea una notificación nueva por el evento de crear una cita `AGENDADA` o `PENDIENTE`.
- Un cambio a `CANCELADA` por otra causa no se clasifica como rechazo; el evento se determina desde la operación y el actor.
- Reintento del mismo hecho no duplica; cambio de estado posterior sí crea un nuevo aviso.
- El fallo de notificación no deja la operación principal a medias.

**Dependencias:** Tarea 2 y disponibilidad de las operaciones de aceptación, rechazo, cancelación y reprogramación de citas. Si alguna transición aún no existe, su implementación pertenece a la HU responsable y esta tarea integra la notificación allí.

**Estimación desglosada por tarea:** 1 SP; Backend 1, otros roles 0.

## Tarea 4: Agregar pruebas y documentación OpenAPI

**Descripción:**

Probar consulta privada, casos vacíos, errores, generación por cada evento acordado (pedidos, cierres, aceptación, rechazo, cancelación y reprogramación) y duplicados. Documentar método, autenticación, contrato y errores.

**Alcance:**

Pruebas API/servicio y Swagger; no interfaz cliente.

**Componentes involucrados:**

Nuevo `apps/api/test/hu052-notificaciones.spec.ts` propuesto, pruebas de servicios emisores existentes y controladores.

**Resultado esperado:**

Los criterios de aislamiento y publicación del evento tienen cobertura automatizada.

**Criterios de verificación:**

- Un tutor/aliado no recibe notificaciones ajenas mediante el endpoint.
- Fallo de inserción, error de consulta y duplicado se verifican según política.
- OpenAPI no documenta funcionalidades de HU-054 como parte de HU-052.

**Dependencias:** Tareas 2 y 3.

**Estimación desglosada por tarea:** 1 SP; Backend 1, otros roles 0.
