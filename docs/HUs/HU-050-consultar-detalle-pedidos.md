## HU-050 – Consultar pedidos asociados y su detalle

**Como:** tutor y aliado Tienda. **Quiero:** consultar los pedidos asociados a mi cuenta, sus productos, precios y cantidades. **Para:** revisar la información comercial disponible.

### 2. Criterios de aceptación

- Tutor solo consulta sus pedidos; aliado solo los de tiendas que administra.
- La información requerida por la HU es estado, producto, precio y cantidad. El precio persistido por ítem es `pedido_item.precio_unitario` y se muestra como precio histórico; el nombre se consulta desde el producto relacionado y refleja el nombre actualizado del catálogo.
- Pedido sin ítems/listado vacío se representa válidamente; no se inventan datos de envío.
- La consulta por detalle verifica propiedad en servidor. El listado contempla el caso sin pedidos y permite consultar el detalle de cada pedido.

### 3. Endpoints

- **Listar pedidos propios** `GET /api/pedidos` — Tutor autenticado; devuelve `[]` si no tiene pedidos.
- **Listar pedidos de tienda** `GET /api/aliados/:aliadoId/pedidos` — Ya implementado en HU-048-II para el aliado administrador.
- **Detalle de pedido propio** `GET /api/pedidos/:pedidoId` — Ruta existente de HU-048-I, ampliada con los datos del pedido.
- **Detalle de pedido de tienda** `GET /api/aliados/:aliadoId/pedidos/:pedidoId` — Aliado autenticado que administra la tienda.

Las rutas de detalle validan asociación con el tutor o tienda en la consulta. Listados sin paginación ni filtros, que no están definidos por la HU; ordenan del pedido más reciente al más antiguo siguiendo la convención ya usada para tienda. El detalle devuelve:

```json
{
  "id": "uuid",
  "estado": "PENDIENTE",
  "total": 48000,
  "creadoEn": "2026-11-28T15:00:00.000Z",
  "items": [
    {
      "productoId": "uuid",
      "producto": "Nombre actual del catálogo",
      "precioUnitario": 24000,
      "cantidad": 2
    }
  ]
}
```

El detalle del tutor conserva también `historial` de HU-048-I. Errores: 400 UUID inválido, 401 sin sesión, 403 rol o tienda no administrada, 404 pedido inexistente o ajeno, 500 error interno.

### 4. Errores HTTP esperados

| Código | Situación                      |
| ------ | ------------------------------ |
| `400`  | Identificador/filtro inválido. |
| `401`  | Sesión inválida.               |
| `403`  | Rol no habilitado para ruta.   |
| `404`  | Pedido ajeno/no disponible.    |
| `500`  | Fallo interno.                 |

### 5. Definition of Done (DoD)

- [x] Tutor y aliado obtienen solo sus pedidos y detalle asociado.
- [x] Respuesta incluye estado, nombre actual del producto, precio histórico unitario y cantidad.
- [x] Listado vacío y pedido sin ítems devuelven listas vacías; logística no se expone.
- [x] Pruebas de aislamiento, contrato y OpenAPI.

### 6. Consideraciones técnicas

Esquema existente normalizado: `pedido` incluye tutor_id, aliado_id, estado, total y creado_en; `pedido_item.producto_id` referencia `producto`, y cada ítem conserva cantidad y precio_unitario. Mostrar el nombre vigente desde `producto.nombre`; mostrar el precio guardado en `pedido_item.precio_unitario`. No se requiere migración. Reutilizar el listado de tienda existente y el historial de HU-048-I; agregar el listado del tutor y el detalle privado para tienda. No hay historial logístico. El listado vacío y los ítems vacíos se representan como `[]`.

### 7. Alcance

**Incluido – Backend:** listados y detalles privados con estado, nombre actual del producto, precio histórico y cantidad; listado vacío y detalle accesible según asociación del actor.
**Excluido:** Frontend, envíos/direcciones/tracking, pagos, notificaciones salvo contratos HU-048.
**Estimación total:** 5 SP Backend tentativa; UX/Diseño/Frontend 0.

### 8. Verificación con Docker

Suite automatizada completa del workspace:

```bash
docker compose run --rm --build --no-deps api pnpm test
```

Resultado de la auditoría actual: API, 43 suites y 662 pruebas; `shared`, 18 suites y 278 pruebas; web, 7 suites y 29 pruebas. Total: 68 suites y 969 pruebas aprobadas. La imagen también compiló `shared` y la API.

La prueba de humo de base de datos se ejecutó con:

```bash
docker compose run --rm --build --no-deps -e DATABASE_URL=postgres://veto:veto@db:5432/veto api pnpm db:test
```

Resultado: `TODAS LAS PRUEBAS PASARON`. HU-050 no requirió migraciones.
