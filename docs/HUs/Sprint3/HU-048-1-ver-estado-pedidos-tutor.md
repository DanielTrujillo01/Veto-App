## HU-048-I – Consultar y recibir cambios de estado del pedido como tutor

**Como:** tutor con pedido. **Quiero:** consultar su estado e historial y recibir aviso de cambios. **Para:** conocer su progreso.

### 2. Criterios de aceptación

- Tutor autenticado solo consulta pedidos propios; pedidos ajenos/inexistentes no se revelan.
- Estado actual e historial disponible proceden de `pedido.estado` e `historial_estado` y coinciden.
- Cuando la tienda cambia el estado, el sistema crea una notificación interna para el tutor del pedido. La HU no define correo; esta implementación reutiliza el canal interno ya existente y no agrega correo.

### 3. Endpoints propuestos

**Consultar pedido e historial** `GET /api/pedidos/:pedidoId` — Implementado en `apps/api/src/modules/comercio/pedidos-tutor.controller.ts`; Tutor autenticado; UUID; valida propiedad; respuesta ilustrativa:

```json
{
  "id": "uuid",
  "estado": "PENDIENTE",
  "historial": [
    {
      "estadoAnterior": null,
      "estadoNuevo": "PENDIENTE",
      "cambiadoEn": "2026-01-01T00:00:00Z",
      "cambiadoPor": "uuid"
    }
  ]
}
```

Errores: 401, 404 no propio/inexistente, 400 UUID.
**Notificaciones:** se genera internamente al cambiar el estado desde HU-047, usando `NotificacionesService`; no requiere endpoint nuevo. La consulta/listado de notificaciones sigue fuera de esta HU (HU-052/054).

### 4. Errores HTTP esperados

| Código | Situación                            |
| ------ | ------------------------------------ |
| `400`  | UUID inválido.                       |
| `401`  | Sesión inválida.                     |
| `403`  | La sesión no corresponde a un tutor. |
| `404`  | Pedido ajeno o inexistente.          |
| `500`  | Fallo interno de lectura.            |

### 5. Definition of Done (DoD)

- [x] Tutor obtiene estado e historial solo de su pedido.
- [x] Cambio genera la comunicación aprobada, con estado coherente y sin duplicados.
- [ ] Pruebas de autorización, consistencia e integración; OpenAPI actualizado.

La prueba de integración HTTP usa `DatabaseService` simulado y las reglas SQL se prueban aparte; no hay prueba de extremo a extremo HTTP→PostgreSQL. Ver [reporte de testing](./HU-048-1-reporte-testing.md).

### 6. Consideraciones técnicas

**Existente:** tablas `pedido`, `historial_estado`, trigger `trg_pedido_historial`; `notificacion`, `NotificacionesService` y `NotificacionesModule`; actor trazado con `withUser`.
**Implementado para esta HU:** `GET /api/pedidos/:pedidoId` filtra por el tutor autenticado y retorna estado e historial cronológico; `PEDIDO_ESTADO` se crea para el tutor cuando HU-047 cambia el estado.
La notificación interna incluye el tutor asociado al pedido como destinatario, el UUID del pedido como referencia y el nuevo estado en el mensaje. Se crea después de la actualización; reutiliza `crearSinRomper`, por lo que un fallo al insertar la notificación se registra y no revierte el cambio de estado. El correo no está incluido porque la HU no especifica ese canal.

### 7. Alcance

**Incluido – Backend:** consulta protegida del detalle/historial y comunicación al tutor acordada.
**Excluido:** interfaz, canal externo no aprobado, logística.
**Estimación total:** 5 SP Backend (tentativa); UX 0, Diseño 0, Frontend 0.
