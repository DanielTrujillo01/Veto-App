## HU-049 – Cancelar pedidos antes del despacho

**Como:** tutor. **Quiero:** cancelar mis pedidos antes de que sean despachados. **Para:** detener compras que ya no deseo recibir.

### 2. Criterios de aceptación

- Tutor autenticado cancela solo pedido propio mientras no haya sido despachado.
- Según los estados actuales, PENDIENTE y CONFIRMADO son previos a DESPACHADO y cancelables; DESPACHADO y estados posteriores no son cancelables. El trigger existente permite PENDIENTE/CONFIRMADO→CANCELADO.
- Cambio e incremento de stock de cada ítem son atómicos; trigger existente repone stock al asignar CANCELADO.
- Se registra historial y actor/hora. Se notifica al aliado conforme HU-048-II. El tutor que inicia la cancelación no recibe notificación de su propio cambio; puede consultar el estado actualizado.

### 3. Endpoints propuestos

**Cancelar pedido** `PATCH /api/pedidos/:pedidoId/cancelacion` — Implementado en `apps/api/src/modules/comercio/pedidos-tutor.controller.ts`; Tutor autenticado, `pedidoId` UUID; no requiere cuerpo. Comprueba propiedad y estado con bloqueo de fila en transacción. Respuesta `{"id":"uuid","estado":"CANCELADO"}`. Errores: 400 UUID, 401, 403 rol, 404 ajeno/inexistente, 409 estado no cancelable/conflicto. El error 409 incluye `estadoActual` y `causa`.

### 4. Errores HTTP esperados

| Código | Situación                                                                    |
| ------ | ---------------------------------------------------------------------------- |
| `400`  | UUID inválido.                                                               |
| `401`  | Sesión inválida.                                                             |
| `403`  | La cuenta no tiene rol de tutor.                                             |
| `404`  | Pedido ajeno/inexistente.                                                    |
| `409`  | Estado no cancelable o conflicto concurrente; incluye estado actual y causa. |
| `500`  | Fallo no traducido de persistencia.                                          |

### 5. Definition of Done (DoD)

- [x] Cancelación solo de pedido propio en `PENDIENTE` o `CONFIRMADO`; `DESPACHADO`, `ENTREGADO` y `CANCELADO` se rechazan con estado actual y causa.
- [x] Estado, historial y reposición de inventario usan una transacción y los triggers existentes; no se duplicó lógica ni se añadió migración.
- [x] Aviso interno y correo al administrador de tienda integrado con HU-048-II. El correo se intenta después del commit; el fallo SMTP no revierte la cancelación y queda registrado.
- [x] Pruebas cubren propiedad, estados no cancelables, respuesta de conflicto, actualización condicionada, aviso al destinatario y formato del correo.

### 6. Consideraciones técnicas

`fn_pedido_estado()` admite PENDIENTE/CONFIRMADO→CANCELADO y devuelve cantidades de `pedido_item`; `trg_pedido_historial` inserta `historial_estado` con el actor/hora. No duplicar esa lógica. Se reutilizan `withUser`, bloqueo de fila y SQL condicionado para evitar doble devolución concurrente. Si el pedido está DESPACHADO, ENTREGADO o CANCELADO, se rechaza con estado actual y causa. La notificación interna al usuario de la tienda se crea en la transacción y el correo se envía después del commit. El envío de correo es best effort: si SMTP falla, la cancelación y la notificación interna se conservan y se registra el error; el repositorio no dispone de una cola/outbox de reintento. No se notifica al tutor por la cancelación que él mismo inició, según la regla funcional confirmada de avisar al actor que no realizó el cambio.

### 7. Alcance

**Incluido – Backend:** endpoint, autorización, estado, transacción, stock, historial.
**Excluido:** UI, logística, reembolsos/pagos (no modelados), inventario distinto a reposición del trigger.
**Estimación total:** 5 SP Backend tentativa; otros roles 0.

### 8. Verificación con Docker

Suite automatizada completa del workspace:

```bash
docker compose run --rm --build --no-deps api pnpm test
```

Resultado de la auditoría actual: API, 43 suites y 662 pruebas; `shared`, 18 suites y 278 pruebas; web, 7 suites y 29 pruebas. Total: 68 suites y 969 pruebas aprobadas. La construcción también compiló `shared` y la API.

Pruebas del modelo de datos:

```bash
docker compose run --rm --no-deps -e DATABASE_URL=postgres://veto:veto@db:5432/veto api pnpm db:test
```

Resultado: `TODAS LAS PRUEBAS PASARON`, incluida la verificación de que cancelar devuelve el stock y registra estado, actor y fecha. La prueba SQL usa `ROLLBACK`; no se agregó una migración para HU-049.
