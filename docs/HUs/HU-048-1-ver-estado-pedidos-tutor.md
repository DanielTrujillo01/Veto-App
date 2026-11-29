## HU-048-I – Consultar y recibir cambios de estado del pedido como tutor

**Como:** tutor con pedido. **Quiero:** consultar su estado e historial y recibir aviso de cambios. **Para:** conocer su progreso.

### 2. Criterios de aceptación
- Tutor autenticado solo consulta pedidos propios; pedidos ajenos/inexistentes no se revelan.
- Estado actual e historial disponible proceden de `pedido.estado` e `historial_estado` y coinciden.
- Cuando cambia el estado, el sistema genera la comunicación prevista para sus destinatarios. El canal y los destinatarios concretos para el tutor no están fijados en el texto fuente y deben confirmarse antes de implementar; no asumir correo, notificación interna o ambos.

### 3. Endpoints propuestos
**Consultar pedido e historial** `GET /api/pedidos/:pedidoId` — Nuevo endpoint propuesto; Tutor autenticado; UUID; valida propiedad; respuesta ilustrativa:
```json
{"id":"uuid","estado":"PENDIENTE","historial":[{"estadoAnterior":null,"estadoNuevo":"PENDIENTE","cambiadoEn":"2026-01-01T00:00:00Z"}]}
```
Errores: 401, 404 no propio/inexistente, 400 UUID.
**Notificaciones:** generación interna en cambio de estado mediante evento/servicio, no endpoint nuevo requerido por esta HU. Lectura/entrega al usuario depende de HU-052/054; no se encontró endpoint de notificaciones.

### 4. Errores HTTP esperados
| Código | Situación |
|---|---|
| `400` | UUID inválido. |
| `401` | Sesión inválida. |
| `404` | Pedido ajeno o inexistente. |
| `500` | Fallo interno de lectura. |

### 5. Definition of Done (DoD)
- [ ] Tutor obtiene estado e historial solo de su pedido.
- [ ] Cambio genera la comunicación aprobada, con estado coherente y sin duplicados.
- [ ] Pruebas de autorización, consistencia e integración; OpenAPI actualizado.

### 6. Consideraciones técnicas
**Existente:** tablas `pedido`, `historial_estado`, trigger `trg_pedido_historial`; `notificacion` y `NotificacionesService.crear/crearSinRomper` (solo tipos de citas actualmente); `NotificacionesModule`; actor trazado con `withUser`.
**No existe:** endpoint/servicio HTTP de pedidos, tipo de notificación de pedido ni lectura de notificaciones en API inventariada.
**Pendiente bloqueante:** canal de comunicación, destinatarios concretos, contenido/tipo, momento y política ante fallo. La HU exige comunicación cuando cambia el estado, pero no define estos detalles. HU-048-I depende de HU-047 para las transiciones de estado. La consulta usa tablas propias del módulo comercio.

### 7. Alcance
**Incluido – Backend:** consulta protegida del detalle/historial y comunicación al tutor acordada.
**Excluido:** interfaz, canal externo no aprobado, logística.
**Estimación total:** 5 SP Backend (tentativa); UX 0, Diseño 0, Frontend 0.
