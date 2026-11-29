## HU-050 – Consultar pedidos asociados y su detalle

**Como:** tutor y aliado Tienda. **Quiero:** consultar los pedidos asociados a mi cuenta, sus productos, precios y cantidades. **Para:** revisar la información comercial disponible.

### 2. Criterios de aceptación
- Tutor solo consulta sus pedidos; aliado solo los de tiendas que administra.
- La información requerida por la HU es estado, producto, precio y cantidad. El precio persistido por ítem es `pedido_item.precio_unitario`; no sustituirlo por el precio actual del catálogo.
- Pedido sin ítems/listado vacío se representa válidamente; no se inventan datos de envío.
- La consulta por detalle verifica propiedad en servidor. El listado contempla el caso sin pedidos y permite consultar el detalle de cada pedido.

### 3. Endpoints propuestos
**Listar pedidos propios** `GET /api/pedidos` — Nuevo, Tutor autenticado; filtro/paginación no definidos.
**Listar pedidos de tienda** `GET /api/aliados/:aliadoId/pedidos` — Nuevo, ALIADO autenticado administrador.
**Detalle pedido** `GET /api/pedidos/:pedidoId` y `GET /api/aliados/:aliadoId/pedidos/:pedidoId` — propuestos. UUID; autorizar por tutor_id/aliado_id. Respuesta ilustrativa:
```json
{"id":"uuid","estado":"PENDIENTE","total":12000,"items":[{"productoId":"uuid","producto":"Alimento","precioUnitario":12000,"cantidad":1}]}
```
Errores 400, 401, 403, 404, 500. Rutas pueden consolidarse tras acordar estilo; no están implementadas.

### 4. Errores HTTP esperados
| Código | Situación |
|---|---|
| `400` | Identificador/filtro inválido. |
| `401` | Sesión inválida. |
| `403` | Rol no habilitado para ruta. |
| `404` | Pedido ajeno/no disponible. |
| `500` | Fallo interno. |

### 5. Definition of Done (DoD)
- [ ] Tutor y aliado obtienen solo sus pedidos y detalle asociado.
- [ ] Respuesta incluye estado, producto, precio histórico unitario y cantidad.
- [ ] Listado vacío y pedido sin ítems se manejan según regla aprobada; logística no se expone.
- [ ] Pruebas de aislamiento, contrato, orden/paginación aprobada y OpenAPI.

### 6. Consideraciones técnicas
Esquema existente: `pedido` incluye tutor_id, aliado_id, estado, total, creado_en; `pedido_item` contiene producto_id, cantidad, precio_unitario; producto conserva FK y productos no se eliminan. La relación permite identificar nombre actual del producto, no snapshot histórico del nombre: confirmar si el detalle requiere el nombre al momento de compra. No hay historial logístico ni endpoints de pedido. Reutilizar un único repositorio y autorización por actor; evitar dos consultas que filtren solo por id. El listado vacío como `[]` es convención natural, contrato por fijar. Sin migración necesaria para los campos indicados.

### 7. Alcance
**Incluido – Backend:** listados y detalles privados con estado, producto, precio y cantidad; listado vacío y detalle accesible según asociación del actor.
**Excluido:** Frontend, envíos/direcciones/tracking, pagos, notificaciones salvo contratos HU-048.
**Estimación total:** 5 SP Backend tentativa; UX/Diseño/Frontend 0.
