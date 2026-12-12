# HU-052 – Enviar y consultar notificaciones internas en la aplicación

**Como:** sistema de Veto.

**Quiero:** generar notificaciones internas para usuarios destinatarios y permitir que consulten las propias.

**Para:** comunicar eventos de la aplicación dentro de la cuenta correspondiente.

## 2. Criterios de aceptación

### Persistencia y eventos

- Los eventos enumerados en el catálogo confirmado de esta HU generan un registro asociado al usuario destinatario en `notificacion`.
- Cada notificación presenta el tipo, mensaje, referencia y fecha persistidos disponibles en el modelo actual.
- Un error al crear una notificación no revierte la operación principal en los flujos que ya usan `crearSinRomper`; el fallo queda en logs.
- Un mismo evento lógico produce como máximo una notificación para cada destinatario; un cambio posterior distinto produce su propia notificación.

### Consulta privada

- Un usuario autenticado consulta exclusivamente filas donde `notificacion.usuario_id` corresponda al usuario de sesión.
- Una referencia de cita, pedido u otra entidad no autoriza por sí sola acceso a la entidad referenciada.
- La respuesta no contiene datos privados de otros destinatarios.
- El acceso no autenticado se rechaza.

### Alcance confirmado y catálogo de eventos

- **Confirmado:** el listado no tendrá paginación.
- **Confirmado para citas:** cuando el aliado acepta una cita (`PENDIENTE → AGENDADA`), crear una notificación interna `CITA_ACEPTADA` para el tutor; cuando el aliado rechaza una cita pendiente (transición a `CANCELADA` ejecutada como rechazo), crear `CITA_RECHAZADA` para el tutor. El motivo es opcional; incluirlo en el mensaje cuando la operación lo proporcione. La decisión debe identificarse por la operación/actor que la ejecuta, no inferirse únicamente del estado `CANCELADA`, que también puede representar otra causa. HU-051 cubre además el correo de rechazo al tutor; la notificación interna y el correo son canales complementarios.
- **Catálogo confirmado:** conservar los eventos internos existentes: `PEDIDO_ESTADO` en los cambios ordinarios de pedido para el tutor; `PEDIDO_CANCELADO` cuando el tutor cancela un pedido para el administrador de la tienda; `CITA_FINALIZADA` y `CITA_NO_ASISTIO` cuando aliado/veterinario autorizado cierra una cita para el tutor. Añadir `CITA_ACEPTADA` y `CITA_RECHAZADA` para el tutor. No crear notificaciones internas nuevas cuando una reserva se crea como `AGENDADA` o `PENDIENTE`; para esas reservas HU-051 maneja el correo definido.
- **Confirmado para cancelación y reprogramación de citas:** crear notificación interna solo para la otra parte. Si el aliado o veterinario autorizado cancela o reprograma, notificar al tutor; si el tutor inicia la cancelación o reprogramación, notificar a la cuenta administradora del aliado. No notificar al actor que inició el cambio. Usar los tipos `CITA_CANCELADA` y `CITA_REPROGRAMADA`; para reprogramar, el mensaje identifica la nueva fecha/hora. Un rechazo de cita `PENDIENTE` es `CITA_RECHAZADA`, no debe generar además una notificación genérica `CITA_CANCELADA`. HU-051 envía correo de cancelación o reprogramación a la contraparte según quién inició el cambio; el correo de reprogramación indica la nueva fecha/hora.
- **Contenido mínimo:** a la contraparte se le informa que la cita fue cancelada o reprogramada; en este último caso, se indica la nueva fecha/hora. No incluir un motivo de cancelación que no esté definido. Ejemplos: «El aliado canceló tu cita» al tutor; «La cita fue reprogramada para el [fecha/hora]» al tutor; para una acción iniciada por el tutor, el aviso se dirige al administrador del aliado e identifica el evento y la nueva fecha/hora cuando aplique.
- **Regla de duplicados confirmada:** por cada cambio de estado y destinatario se envía una sola notificación. Si el pedido cambia de `PENDIENTE` a `CONFIRMADO`, el tutor recibe un aviso. Si después cambia a `DESPACHADO`, recibe otro porque ocurrió un cambio nuevo. Si por un reintento el sistema intenta avisar otra vez sobre el cambio a `CONFIRMADO`, no debe crear un segundo aviso. Esta regla evita repetir avisos sin ocultar cambios posteriores.
- **Confirmado para citas:** aceptación, rechazo, cancelación y cada reprogramación son eventos identificables. Cada evento produce como máximo una notificación por destinatario; reprogramaciones sucesivas son eventos distintos. La creación inicial de una cita no genera notificación interna nueva en HU-052.
- **HU-054 fuera de alcance:** esta HU no marca notificaciones como leídas ni modifica `leida_en`. El endpoint de lectura solo consulta las notificaciones.

## 3. Endpoints propuestos

**Consultar las notificaciones propias**

`GET /api/notificaciones`

Estado: Nuevo endpoint propuesto; no se encontró controlador HTTP de notificaciones.

Acceso: Sesión autenticada. El `usuarioId` se obtiene exclusivamente de la sesión.

Parámetros: Ninguno. No admite paginación ni filtros.

Cuerpo: Ninguno.

Validaciones: Filtrar en SQL por el actor autenticado; ordenar por `creado_en DESC` usando el índice existente; no aceptar un `usuarioId` del cliente. La respuesta incluye todas las notificaciones propias.

**Respuesta exitosa confirmada:**

```json
{
  "notificaciones": [
    {
      "id": "uuid",
      "tipo": "CITA_ACEPTADA",
      "mensaje": "Tu cita fue confirmada.",
      "referenciaId": "uuid",
      "creadaEn": "2026-11-29T15:00:00.000Z"
    }
  ]
}
```

**Errores esperados:** `401` sin sesión; `500` por fallo de consulta.

**Creación interna de notificaciones**

No requiere endpoint de cliente. Los módulos de dominio deben invocar `NotificacionesService`; evitar una ruta que permita crear mensajes arbitrarios para otro usuario.

## 4. Errores HTTP esperados

| Código | Situación                                                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `401`  | No existe una sesión válida para consultar las notificaciones.                                                                                                                                   |
| `500`  | Error interno al consultar el listado. Los fallos de escritura de notificación se registran conforme al patrón transaccional del evento y no deben convertirse en fallos del endpoint principal. |

## 5. Definition of Done (DoD)

- [ ] Existe una consulta autenticada que devuelve solo las notificaciones de la sesión vigente.
- [ ] El listado expone los campos acordados de `notificacion`, sin datos de otros usuarios ni detalles no autorizados de entidades referenciadas.
- [ ] Si el usuario no tiene notificaciones, responde `{ "notificaciones": [] }`.
- [ ] Se conservan los eventos internos existentes de pedidos y de citas finalizadas/no asistidas, y se añaden aceptación/rechazo al tutor.
- [ ] `CITA_CANCELADA` y `CITA_REPROGRAMADA` notifican solo a la otra parte: aliado/veterinario a tutor y tutor a administrador del aliado. El aviso de reprogramación identifica la nueva fecha/hora. Rechazo pendiente no produce una notificación genérica de cancelación.
- [ ] Las notificaciones `CITA_ACEPTADA` y `CITA_RECHAZADA` se crean para el tutor correspondiente; el motivo del rechazo es opcional y se incluye cuando se proporcione.
- [ ] No se crean notificaciones internas nuevas al crear una cita `AGENDADA` o `PENDIENTE`.
- [ ] El GET responde con el objeto `{ "notificaciones": [...] }` y los campos `id`, `tipo`, `mensaje`, `referenciaId` y `creadaEn`.
- [ ] Los duplicados se controlan mediante una regla idempotente definida y probada, sin duplicar registros para el mismo evento.
- [ ] Los errores de creación se registran y no revierten indebidamente las operaciones principales.
- [ ] Pruebas cubren aislamiento por usuario, sesión requerida, listado vacío, error de consulta y duplicado.
- [ ] Swagger/OpenAPI documenta el endpoint y sus respuestas.

## 6. Consideraciones técnicas

- **Existente:** tabla `notificacion` de `db/migrations/0001_baseline.sql`: `id`, `usuario_id`, `tipo` (`text`, no enum), `mensaje`, `referencia_id`, `leida_en`, `creado_en`; índice por `(usuario_id, creado_en DESC)`. No se encontró una restricción de idempotencia.
- **Existente:** `apps/api/src/modules/notificaciones/notificaciones.service.ts` crea filas mediante el cliente transaccional y ofrece `crearSinRomper()` con SAVEPOINT y log del fallo. El servicio no lista ni modifica notificaciones.
- **Existente:** `GestionCitaService` notifica al tutor de citas finalizadas/no asistidas. `PedidosService` produce avisos internos para cambio de pedido y cancelación, a los destinatarios definidos en HU-047/049.
- **Estados de pedidos definidos en la base:** `estado_pedido` enum de `db/migrations/0001_baseline.sql`: `PENDIENTE`, `CONFIRMADO`, `DESPACHADO`, `ENTREGADO`, `CANCELADO`. `fn_pedido_estado()` permite `PENDIENTE → CONFIRMADO|CANCELADO`, `CONFIRMADO → DESPACHADO|CANCELADO` y `DESPACHADO → ENTREGADO`; `CANCELADO` y `ENTREGADO` no tienen transición saliente permitida por esa función. El servicio de tienda solo notifica las transiciones ordinarias confirmadas; la cancelación del tutor genera `PEDIDO_CANCELADO` para el usuario administrador de la tienda.
- **Estados de citas definidos tras aplicar todas las migraciones:** `estado_cita` incluye `PENDIENTE` (agregado en `0004_cita_pendiente.sql`), `AGENDADA`, `FINALIZADA`, `NO_ASISTIO` y `CANCELADA`. `0005_confirmacion_de_citas.sql` define estado inicial `PENDIENTE` con confirmación manual o `AGENDADA` con automática y permite `PENDIENTE → AGENDADA` solo por el aliado. La migración documenta rechazo/cancelación mientras está pendiente; el trigger no aplica una comprobación explícita del actor para `PENDIENTE → CANCELADA`. Impide marcar finalizada/inasistencia antes de aceptar y bloquea cambios de citas en estados finales. `0005` registra una reprogramación de fecha en `historial_estado`, sin que necesariamente cambie el estado.
- **Límite entre estado y notificación:** los enums y triggers validan/persisten estados e historial; no generan por sí mismos filas en `notificacion`. El código solo crea actualmente `PEDIDO_ESTADO`, `PEDIDO_CANCELADO`, `CITA_FINALIZADA` y `CITA_NO_ASISTIO` en los puntos de servicio indicados. No se encontró aviso interno actual para aceptación/rechazo. La aceptación y rechazo aprobados aquí deben integrarse en las operaciones responsables; no inferir rechazo por cualquier transición a `CANCELADA`.
- **No encontrado:** `NotificacionesController`, endpoint GET, trigger/job genérico de eventos ni política de deduplicación.
- **Propuesto:** añadir controlador/servicio de lectura bajo `apps/api/src/modules/notificaciones/`, proteger con `AuthGuard`, usar `DatabaseService` y filtrar por `usuarioId` de la sesión; crear esquema/contrato en `packages/shared` si la convención de contratos compartidos lo requiere.
- **Qué significa duplicado:** la tabla permite guardar dos filas con el mismo destinatario, tipo y referencia. Eso no significa que hoy todos los flujos repitan avisos: la API evita crear uno cuando se vuelve a solicitar el mismo estado del pedido y la base impide cerrar una cita finalizada otra vez. Según la regla confirmada, un reintento del mismo cambio no crea otro aviso, pero un cambio posterior sí genera su propio aviso.
- **Idempotencia confirmada; mecanismo técnico recomendado:** garantizar como máximo una notificación por evento y destinatario, incluso ante reintentos o concurrencia. Se recomienda identificar el hecho de origen con un ID estable —idealmente el ID de la fila correspondiente en `historial_estado`— y el destinatario, y respaldarlo con una restricción única persistente. La tabla `notificacion` no conserva hoy ese identificador; garantizarlo frente a carreras requeriría una migración nueva. No usar solo `referencia_id` o `tipo` como clave, porque una cita/pedido puede producir distintos cambios legítimos. Para una transición de cita pendiente, la identidad del evento debe distinguir `CITA_ACEPTADA` de `CITA_RECHAZADA`.
- **Eventos de cita e idempotencia:** la clave persistente debe distinguir aceptación, rechazo, cancelación y cada reprogramación. El motivo opcional del rechazo forma parte del mensaje, no de la identidad del evento.
- **Lectura:** `GET /api/notificaciones` no cambia `leida_en`. Marcar como leída y actualizar ese campo son responsabilidad de HU-054, fuera del alcance.
- Referencias: `docs/prompts/00_context/api-backend.md`, `docs/modelo-de-datos.md`, `apps/api/src/modules/README.md`.
- **Taiga:** épica **E09 – Notificaciones y comunicaciones**. Etiquetas sugeridas: `backend`, `notificaciones`, `api`; validar si existen en Taiga.

## 7. Alcance

**Incluido – Backend:** conservar los avisos existentes de pedidos y cierre de cita; añadir notificaciones internas de aceptación/rechazo, cancelación y reprogramación con los destinatarios confirmados; persistencia idempotente por evento y destinatario; consulta autenticada no paginada y aislada de notificaciones propias; manejo de errores y pruebas.

**Excluido:** Frontend, UX/UI, diseño visual, envío de correo (HU-051/095), actualización de leído (HU-054) y notificaciones internas nuevas al crear una cita.

**Estimación total de la HU:** 5 SP, preliminar y condicionada al mecanismo técnico de idempotencia. Como se añadieron cancelación y reprogramación de citas al alcance, revisar la estimación antes de planificar. Backend: 5; UX: 0; Diseño: 0; Frontend: 0.
