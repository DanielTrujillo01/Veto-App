## HU-047 – Cambiar el estado de los pedidos

**Como:** aliado de tipo Tienda.
**Quiero:** cambiar los pedidos entre los estados que el negocio autorice.
**Para:** gestionar los pedidos de la tienda.

### 2. Criterios de aceptación

#### Cambio y autorización

- Solo una sesión con rol ALIADO que administre una tienda puede cambiar el estado de un pedido asociado a esa tienda. La tienda se obtiene de la relación autenticada, nunca se confía en el aliadoId del cuerpo.
- El aliado tienda puede confirmar pedidos `PENDIENTE`, despachar pedidos `CONFIRMADO` y marcar como `ENTREGADO` pedidos `DESPACHADO`, conforme a la matriz de transiciones actualmente definida en la base.
- La tienda no cambia a `CANCELADO`: HU-049 asigna esa operación al tutor.
- Transiciones inválidas no cambian el pedido y responden conflicto de negocio.
- El estado queda persistido y se registra fecha/hora cuando corresponda. La base actual registra cambios en `historial_estado` mediante trigger.

### 3. Endpoints propuestos

**Cambiar estado de un pedido**
`PATCH /api/aliados/:aliadoId/pedidos/:pedidoId/estado`
Estado: Implementado en `apps/api/src/modules/comercio/pedidos.controller.ts`.
Acceso: ALIADO autenticado, administrador de la tienda indicada.
Parámetros: `aliadoId`, `pedidoId` UUID.
Cuerpo: `{ "estado": "CONFIRMADO" }`; los estados destino se validan con el enum compartido y la matriz de transiciones del servicio.
Validaciones: administrador de tienda activa; pedido asociado a esa tienda; transición permitida; `CANCELADO` se rechaza para el aliado porque la cancelación corresponde al tutor en HU-049. El pedido se bloquea durante la transacción para evitar carreras.
**Respuesta exitosa (HTTP 200):**

```json
{ "id": "uuid", "estado": "CONFIRMADO" }
```

**Errores esperados:** 400 UUID/estado mal formado; 401 sesión ausente; 403 rol/permisos; 404 pedido ajeno o inexistente; 409 transición inválida/concurrencia.

### 4. Errores HTTP esperados

| Código | Situación                                                           |
| ------ | ------------------------------------------------------------------- |
| `400`  | UUID o estado inválido.                                             |
| `401`  | Sesión ausente o inválida.                                          |
| `403`  | Rol/pertenencia insuficiente.                                       |
| `404`  | Pedido no accesible para la tienda.                                 |
| `409`  | Transición no autorizada por estado actual o conflicto concurrente. |

### 5. Definition of Done (DoD)

- [x] Endpoint autenticado cambia estado solo para pedido de la tienda administrada.
- [ ] Transiciones aplicadas según matriz aprobada y errores de validación/conflicto siguen formato API.
- [x] Estado e historial quedan en una transacción atribuida mediante `withUser`; inventario respeta trigger existente.
- [ ] Pruebas cubren rol, propiedad, transiciones permitidas/prohibidas, concurrencia y persistencia de historial.
- [x] OpenAPI describe contrato y errores.

La matriz de transiciones aplicada y el contrato OpenAPI están documentados; permanece pendiente la aprobación explícita de negocio de la matriz. Las pruebas cubren rol, propiedad, transiciones y restricciones de historial/fecha con prueba SQL, pero no una carrera real de dos solicitudes ni integración HTTP contra PostgreSQL. Ver [reporte de testing](HU-047-reporte-testing.md).

### 6. Consideraciones técnicas

**Existente:** `estado_pedido`, `pedido`, `historial_estado`, `trg_pedido_historial` y `fn_pedido_estado()` en `db/migrations/0001_baseline.sql`; `DatabaseService.withUser`; `AuthGuard`, `RolesGuard`; `AliadosService.verificarAdministrador`; módulo `comercio`.
**Implementado:** `PedidosController`, `PedidosService`, `PedidosRepository` y el esquema Zod compartido `cambiarEstadoPedidoSchema`. El servicio verifica administrador con `AliadosService.verificarAdministrador`, bloquea el pedido con `SELECT ... FOR UPDATE`, valida transición y actualiza en `DatabaseService.withUser`. PostgreSQL registra historial/actor/fecha y valida nuevamente la transición mediante el trigger existente.
**Matriz usada por la API:** PENDIENTE→CONFIRMADO, CONFIRMADO→DESPACHADO y DESPACHADO→ENTREGADO. El trigger también acepta cancelación desde PENDIENTE/CONFIRMADO, pero esta operación API la rechaza para la tienda porque HU-049 define cancelación por tutor. Al completar un cambio ordinario se crea una notificación interna para el tutor; el aliado no recibe notificación de los cambios que inicia. La aprobación de negocio de la matriz no está documentada y queda pendiente de confirmación.
No hay timestamps por transición en `pedido`; el historial ya aporta `cambiado_en`. Sin logística en el modelo.

### 7. Alcance

**Incluido – Backend:** autorización, cambio de estado, validación de transición, persistencia e historial.
**Excluido:** UI; consulta e historial (HU-048-I/II); cancelación iniciada por tutor (HU-049); logística.
**Estimación total de la HU:** 5 SP Backend; UX 0, Diseño 0, Frontend 0. Estimación sugerida, pendiente de planificación.
