# HU-048-II – Tareas de implementación para Taiga

**Historia relacionada:** HU-048-II – Consultar pedidos y recibir cancelaciones como aliado tienda.
**Área:** Backend. **Documento:** HU-048-2-estado-pedidos-aliado.md.
**Objetivo:** aislar listado por tienda y notificar cancelaciones.
**Épica:** E11 – Comercio (confirmar). **Etiquetas sugeridas:** Backend, Comercio, Pedidos, Notificaciones.
**Prioridad:** pendiente. **Estimación total:** 3 SP Backend.

**Tarea 1: Implementar listado privado de pedidos de tienda**
**Descripción:** agregar lectura de pedidos y sus ítems, restringida por relación de administrador y `aliado_id`.
**Alcance:** lectura paginación pendiente; no cambiar estados.
**Componentes involucrados:** nuevo controlador/servicio/repositorio `apps/api/src/modules/comercio/`; guardias, `AliadosService`, `pedido`, `pedido_item`.
**Resultado esperado:** `GET /api/aliados/:aliadoId/pedidos` propuesto.
**Criterios de verificación:** solo tienda propia; respuestas no incluyen registros ajenos.
**Dependencias:** Ninguna.
**Estimación:** Backend 2 SP.

**Tarea 2: Notificar cancelación al aliado y probar destinatario**
**Descripción:** extender el mecanismo existente para notificar al aliado, dentro de la aplicación y por correo, cuando se cancela un pedido desde HU-049.
**Alcance:** avisar solo al aliado de la tienda del pedido cancelado; no notificar al aliado sus propios cambios de estado.
**Componentes involucrados:** `NotificacionesService`, `NotificacionesModule`, `notificacion`, comercio, pruebas.
**Resultado esperado:** aviso interno y correo al usuario de la tienda asociada al pedido cancelado.
**Criterios de verificación:** los dos canales corresponden al mismo pedido/estado y destinatario; no se generan avisos al aliado por sus transiciones propias.
**Dependencias:** HU-049.
**Estimación:** Backend 1 SP.
