## HU-048-II – Consultar pedidos y recibir cancelaciones como aliado tienda

**Como:** aliado Tienda. **Quiero:** consultar el estado de mis pedidos y recibir aviso de cancelaciones. **Para:** atenderlos oportunamente.

### 2. Criterios de aceptación

- Solo administrador de tienda autenticado lista pedidos de esa tienda; estado y cancelación se consultan desde datos persistidos.
- Al pasar un pedido a cancelado, se notifica al aliado. Según la aclaración funcional del solicitante, el aviso se envía dentro de la aplicación y por correo. El aliado no recibe avisos de los cambios de estado que él mismo realiza.
- No se exponen pedidos de otra tienda; comunicación refleja estado guardado.

### 3. Endpoints propuestos

**Listar pedidos de tienda** `GET /api/aliados/:aliadoId/pedidos` — Implementado en `apps/api/src/modules/comercio/pedidos.controller.ts`; ALIADO autenticado administrador; `aliadoId` UUID. No se agregan filtros ni paginación porque no están definidos. Respuesta:

```json
[
  {
    "id": "uuid",
    "estado": "PENDIENTE",
    "creadoEn": "2026-11-28T15:00:00.000Z",
    "items": [
      { "productoId": "uuid", "producto": "Alimento", "precioUnitario": 12000, "cantidad": 1 }
    ]
  }
]
```

Devuelve `[]` cuando no hay pedidos. Errores 400, 401, 403, 404 y 500.
La notificación se debe conectar desde la operación que cancela (HU-049), no por polling ni desde el cambio ordinario HU-047. La lista está implementada; la comunicación de cancelación permanece pendiente de esa dependencia.

### 4. Errores HTTP esperados

| Código | Situación                |
| ------ | ------------------------ |
| `400`  | UUID de tienda inválido. |
| `401`  | Sesión inválida.         |
| `403`  | No administra tienda.    |
| `404`  | Tienda no accesible.     |
| `500`  | Fallo interno.           |

### 5. Definition of Done (DoD)

- [ ] Listado expone únicamente pedidos de tienda administrada.
- [ ] Cancelación genera aviso dentro de la aplicación y por correo al usuario aliado correcto; los cambios que el aliado realiza no le generan aviso.
- [ ] Pruebas de aislamiento, notificación y consistencia; OpenAPI actualizado.

### 6. Consideraciones técnicas

**Implementado:** endpoint de listado protegido, con aislamiento por `aliado_id`, estado, fecha y líneas de pedido (producto, precio unitario guardado y cantidad). Reutiliza `withUser` y `AliadosService.verificarAdministrador`.
**Pendiente por dependencia HU-049:** notificar al usuario administrador de la tienda, dentro de la aplicación y por correo, cuando el tutor cancele. No se altera HU-047: sus cambios ordinarios no avisan al aliado. La cancelación aún no tiene una operación HTTP desde la cual emitir ambas comunicaciones.

### 7. Alcance

**Incluido – Backend:** listado por tienda y aviso únicamente para cancelación.
**Excluido:** UI, avisos de cambios ordinarios, logística.
**Estimación total:** 3 SP Backend tentativa; UX/Diseño/Frontend 0.

### 8. Verificación con Docker

La suite automatizada completa del workspace se ejecutó dentro del contenedor de la API:

```bash
docker compose run --rm --build --no-deps api pnpm test
```

**Resultado:** correcto. La suite `test/hu048-pedidos-aliado.spec.ts` pasó dentro de las 40 suites de API (637 pruebas); `shared`: 18 suites y 278 pruebas; web: 7 suites y 29 pruebas. Total: 55 suites y 944 pruebas aprobadas. La imagen también compiló `shared` y la API antes de ejecutar las pruebas.

Las pruebas de humo del esquema PostgreSQL se ejecutaron con la base local de Docker:

```bash
docker compose up -d --wait db
docker compose run --rm --build --no-deps migrate
docker compose run --rm --no-deps -e DATABASE_URL=postgres://veto:veto@db:5432/veto api pnpm db:test
```

**Resultado:** correcto; `db:test` terminó con `TODAS LAS PRUEBAS PASARON` y revierte sus datos de prueba mediante `ROLLBACK`. La ejecución aplicó la migración pendiente `0016_documento_usuario.sql` al volumen local de Docker. HU-048-II no requirió una migración propia.
