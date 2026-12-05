# HU-049 – Tareas de implementación para Taiga

**Historia relacionada:** HU-049 – Cancelar pedidos antes del despacho.
**Área:** Backend. **Documento:** HU-049-cancelar-pedidos-tutor.md.
**Objetivo:** permitir cancelación segura y atómica del pedido propio.
**Épica:** E11 – Comercio (confirmar). **Etiquetas sugeridas:** Backend, Comercio, Pedidos, Inventario.
**Prioridad:** pendiente. **Estimación total:** 5 SP Backend.

**Tarea 1: Implementar cancelación de pedido propio**
**Descripción:** crear endpoint y servicio con verificación de tutor, propiedad y estado; rechazar si ya fue despachado e informar la causa. Actualizar bajo transacción `withUser` para reutilizar trigger de stock e historial.
**Alcance:** cancelar antes del despacho; no modificar reglas de envío ni pagos.
**Componentes involucrados:** `estado_pedido`, `fn_pedido_estado()` baseline; HU-047, HU-048-I/II.
**Resultado esperado:** `PATCH /api/pedidos/:pedidoId/cancelacion` propuesto.
**Criterios de verificación:** solo tutor dueño; PENDIENTE/CONFIRMADO cancelables; DESPACHADO y posteriores rechazan con causa; trigger repone stock una vez.
**Dependencias:** Ninguna.
**Estimación:** Backend 3.5 SP.

**Tarea 2: Integrar avisos y pruebas transaccionales**
**Descripción:** conectar aviso al aliado según HU-048-II y probar actor, historial, reposición, rollback y carreras.
**Alcance:** canales definidos; sin duplicar auditoría.
**Componentes involucrados:** `NotificacionesService`, pruebas API y SQL.
**Resultado esperado:** flujo cancelación verificable de extremo a extremo en backend.
**Criterios de verificación:** cancelación persistida e historial/inventario consistentes; destinatario correcto.
**Dependencias:** Tarea 1; HU-048-II.
**Estimación:** Backend 1.5 SP.
