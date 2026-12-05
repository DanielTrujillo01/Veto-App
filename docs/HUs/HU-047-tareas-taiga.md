# HU-047 – Tareas de implementación para Taiga

**Historia relacionada:** HU-047 – Cambiar el estado de los pedidos.
**Área:** Backend.
**Documento de especificación:** HU-047-cambiar-estado-pedidos.md.
**Objetivo:** exponer un cambio de estado autorizado y trazable.
**Épica:** E11 – Comercio (asociación por rango HU-044–050 en modelo/migración; confirmar Taiga).
**Etiquetas sugeridas:** Backend, Comercio, Pedidos, Estados. Confirmar catálogo de etiquetas de Taiga.
**Prioridad:** Pendiente de priorización.
**Estimación total sugerida:** 5 SP Backend; UX/Diseño/Frontend 0.

## Tareas

**Tarea 1: Alinear la matriz de transiciones con la definición del negocio**
**Descripción:** confirmar la lista de estados y transiciones permitidas que HU-047 requiere. Comparar esa definición con el enum y trigger existentes, sin asumir que el código actual equivale a aprobación de negocio.
**Alcance:** identificar si el mecanismo actual satisface la matriz aprobada; no conceder al aliado la cancelación que HU-049 atribuye al tutor.
**Componentes involucrados:** `estado_pedido`, `fn_pedido_estado()` en `db/migrations/0001_baseline.sql`; HU-049.
**Resultado esperado:** matriz de estados y transiciones aprobada y aplicable al contrato.
**Criterios de verificación:** cada transición está respaldada por definición del negocio; toda diferencia con el trigger queda identificada.
**Dependencias:** Ninguna.
**Estimación:** Backend 0.5 SP.

**Tarea 2: Implementar operación segura de cambio de estado**
**Descripción:** crear contrato, endpoint y capa de servicio/repositorio; verificar administrador de tienda, propiedad de pedido, transición; hacer actualización transaccional bloqueada y aprovechar triggers.
**Alcance:** solo cambio de estado de pedido, sin duplicar historial ni trigger.
**Componentes involucrados:** `apps/api/src/modules/comercio/`, `comercio.module.ts`, `AliadosService.verificarAdministrador`, `DatabaseService.withUser`, `packages/shared`.
**Resultado esperado:** `PATCH /api/aliados/:aliadoId/pedidos/:pedidoId/estado` (propuesto) documentado en OpenAPI.
**Criterios de verificación:** rol/propiedad se verifican desde sesión; errores respetan API; una carrera no salta transiciones.
**Dependencias:** Tarea 1.
**Estimación:** Backend 3 SP.

**Tarea 3: Verificar reglas e historial de pedidos**
**Descripción:** pruebas API/SQL de estados, accesos, trigger, actor y fecha, incluyendo regresión de stock al cancelar.
**Alcance:** pruebas de HU-047; no crear mecanismo paralelo de auditoría.
**Componentes involucrados:** pruebas `apps/api/test/`, `db/tests/veto_pruebas.sql`, migración base.
**Resultado esperado:** cobertura verificable de criterios y respuestas.
**Criterios de verificación:** permitidas aceptan; inválidas/ajenas rechazan sin mutación; historial refleja actor/fecha.
**Dependencias:** Tarea 2.
**Estimación:** Backend 1.5 SP.
