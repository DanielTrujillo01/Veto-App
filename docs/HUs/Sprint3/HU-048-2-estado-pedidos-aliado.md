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
La notificación de cancelación se genera en la operación de HU-049, no por polling ni desde el cambio ordinario HU-047. No existe una operación de cancelación propia de HU-048-II.

### 4. Errores HTTP esperados

| Código | Situación                |
| ------ | ------------------------ |
| `400`  | UUID de tienda inválido. |
| `401`  | Sesión inválida.         |
| `403`  | No administra tienda.    |
| `404`  | Tienda no accesible.     |
| `500`  | Fallo interno.           |

### 5. Definition of Done (DoD)

- [x] Listado expone únicamente pedidos de tienda administrada.
- [x] Cancelación genera aviso dentro de la aplicación y por correo al usuario aliado correcto; los cambios que el aliado realiza no le generan aviso.
- [x] Pruebas de aislamiento, notificación y consistencia; OpenAPI actualizado.

### 6. Consideraciones técnicas

**Implementado:** endpoint de listado protegido, con aislamiento por `aliado_id`, estado, fecha y líneas de pedido (producto, precio unitario guardado y cantidad). Reutiliza `withUser` y `AliadosService.verificarAdministrador`.
**Implementado mediante la dependencia HU-049:** cuando el tutor cancela, el sistema notifica internamente al usuario administrador de la tienda y envía correo. El envío SMTP ocurre después del commit; un fallo queda registrado y no revierte la cancelación. Los cambios ordinarios de HU-047 notifican al tutor y no al aliado que los inicia. El correo y la notificación interna se verifican con mocks/unit tests; el envío SMTP contra Mailpit no se comprobó en QA.

### 7. Alcance

**Incluido – Backend:** listado por tienda y aviso únicamente para cancelación.
**Excluido:** UI, avisos de cambios ordinarios, logística.
**Estimación total:** 3 SP Backend tentativa; UX/Diseño/Frontend 0.

### 8. Verificación con Docker

La suite automatizada completa del workspace se ejecutó dentro del contenedor de la API:

```bash
docker compose run --rm --build --no-deps api pnpm test
```

**Resultado de la auditoría actual:** 43 suites y 662 pruebas API; 18 suites y 278 pruebas de `shared`; 7 suites y 29 pruebas web. Total: 68 suites y 969 pruebas aprobadas. La imagen Docker compiló `shared` y API antes de ejecutar la suite.

Las pruebas de humo del esquema PostgreSQL se ejecutaron con la base local de Docker:

```bash
docker compose up -d --wait db
docker compose run --rm --build --no-deps migrate
docker compose run --rm --no-deps -e DATABASE_URL=postgres://veto:veto@db:5432/veto api pnpm db:test
```

**Resultado:** correcto; `db:test` terminó con `TODAS LAS PRUEBAS PASARON` y revierte sus datos de prueba mediante `ROLLBACK`. La ejecución aplicó la migración pendiente `0016_documento_usuario.sql` al volumen local de Docker. HU-048-II no requirió una migración propia.
