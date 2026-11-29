## HU-049 – Cancelar pedidos antes del despacho

**Como:** tutor. **Quiero:** cancelar mis pedidos antes de que sean despachados. **Para:** detener compras que ya no deseo recibir.

### 2. Criterios de aceptación
- Tutor autenticado cancela solo pedido propio mientras no haya sido despachado.
- Según los estados actuales, PENDIENTE y CONFIRMADO son previos a DESPACHADO y cancelables; DESPACHADO y estados posteriores no son cancelables. El trigger existente permite PENDIENTE/CONFIRMADO→CANCELADO.
- Cambio e incremento de stock de cada ítem son atómicos; trigger existente repone stock al asignar CANCELADO.
- Se registra historial y actor/hora. Se genera notificación conforme HU-048-II al aliado; aviso al tutor depende de HU-048-I y canal aprobado.

### 3. Endpoints propuestos
**Cancelar pedido** `PATCH /api/pedidos/:pedidoId/cancelacion` — Nuevo, Tutor autenticado, `pedidoId` UUID; cuerpo vacío propuesto. Revalidar propiedad/estado en transacción con bloqueo. Respuesta ilustrativa `{"id":"uuid","estado":"CANCELADO"}`. Errores: 400 UUID, 401, 404 ajeno/inexistente, 409 estado no cancelable/conflicto. En caso de rechazo, el error debe permitir informar el estado actual y la causa de que no se pudo cancelar.

### 4. Errores HTTP esperados
| Código | Situación |
|---|---|
| `400` | UUID inválido. |
| `401` | Sesión inválida. |
| `404` | Pedido ajeno/inexistente. |
| `409` | Pedido despachado/finalizado o carrera de estado. |
| `500` | Fallo no traducido de persistencia. |

### 5. Definition of Done (DoD)
- [ ] Cancelación solo de pedido propio y en estados aprobados.
- [ ] Estado, historial y reposición de inventario se confirman o revierten juntos.
- [ ] Notificación a aliado sigue HU-048-II; pruebas cubren no cancelables, propiedad, stock, historial y concurrencia.

### 6. Consideraciones técnicas
`fn_pedido_estado()` admite PENDIENTE/CONFIRMADO→CANCELADO y devuelve cantidades de `pedido_item`; `trg_pedido_historial` inserta `historial_estado`. No duplicar esa lógica. Usar `withUser`, bloqueo de fila y SQL condicionado para evitar doble devolución concurrente. El código inicial de pedido no existe en API. Si el pedido ya está DESPACHADO, no puede cancelarse; devolver estado actual y causa en el conflicto. La cancelación se integra con la notificación al aliado de HU-048-II (interna y correo); HU-048-I define comunicación al tutor, cuyo canal no está indicado.

### 7. Alcance
**Incluido – Backend:** endpoint, autorización, estado, transacción, stock, historial.
**Excluido:** UI, logística, reembolsos/pagos (no modelados), inventario distinto a reposición del trigger.
**Estimación total:** 5 SP Backend tentativa; otros roles 0.
