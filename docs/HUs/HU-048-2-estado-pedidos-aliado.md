## HU-048-II – Consultar pedidos y recibir cancelaciones como aliado tienda

**Como:** aliado Tienda. **Quiero:** consultar el estado de mis pedidos y recibir aviso de cancelaciones. **Para:** atenderlos oportunamente.

### 2. Criterios de aceptación
- Solo administrador de tienda autenticado lista pedidos de esa tienda; estado y cancelación se consultan desde datos persistidos.
- Al pasar un pedido a cancelado, se notifica al aliado. Según la aclaración funcional del solicitante, el aviso se envía dentro de la aplicación y por correo. El aliado no recibe avisos de los cambios de estado que él mismo realiza.
- No se exponen pedidos de otra tienda; comunicación refleja estado guardado.

### 3. Endpoints propuestos
**Listar pedidos de tienda** `GET /api/aliados/:aliadoId/pedidos` — Nuevo; ALIADO autenticado administrador; aliadoId UUID; paginación/filtros no definidos y quedan por confirmar. Respuesta ilustrativa:
```json
[{"id":"uuid","estado":"CANCELADO","creadoEn":"2026-01-01T00:00:00Z"}]
```
Errores 400, 401, 403, 500.
La notificación se crea desde HU-049/operación que cancela, no por polling ni endpoint adicional. HU-047 no debe generar notificación ordinaria al aliado.

### 4. Errores HTTP esperados
| Código | Situación |
|---|---|
| `400` | Parámetro/filtro inválido. |
| `401` | Sesión inválida. |
| `403` | No administra tienda. |
| `404` | Tienda no accesible. |
| `500` | Fallo interno. |

### 5. Definition of Done (DoD)
- [ ] Listado expone únicamente pedidos de tienda administrada.
- [ ] Cancelación genera aviso dentro de la aplicación y por correo al usuario aliado correcto; los cambios que el aliado realiza no le generan aviso.
- [ ] Pruebas de aislamiento, notificación y consistencia; OpenAPI actualizado.

### 6. Consideraciones técnicas
Existe `NotificacionesService`, pero `TipoDeNotificacion` solo contempla eventos de cita; no hay endpoint de pedidos. Se reutilizan `pedido`, `historial_estado`, `withUser`, guardias y `AliadosService.verificarAdministrador`. La notificación se dirige al usuario que administra la tienda asociada al pedido; el servicio actual permite notificación interna, mientras que correo debe integrarse con el mecanismo de correo que se determine en implementación. El aviso se genera en la cancelación (HU-049); no duplicar operación de mutación ni avisar al aliado por sus propios cambios.

### 7. Alcance
**Incluido – Backend:** listado por tienda y aviso únicamente para cancelación.
**Excluido:** UI, avisos de cambios ordinarios, logística.
**Estimación total:** 3 SP Backend tentativa; UX/Diseño/Frontend 0.
