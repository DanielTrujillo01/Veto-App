# HU-048-I – Tareas de implementación para Taiga

**Historia relacionada:** HU-048-I – Consultar y recibir cambios de estado como tutor.
**Área:** Backend. **Documento de especificación:** HU-048-1-ver-estado-pedidos-tutor.md.
**Objetivo:** servir estado/historial propio y notificar cambios al tutor.
**Épica:** E11 – Comercio (confirmar en Taiga). **Etiquetas sugeridas:** Backend, Comercio, Pedidos, Notificaciones (validar etiquetas).
**Prioridad:** pendiente. **Estimación total:** 5 SP Backend; otros roles 0.

**Tarea 1: Definir canal y eventos de comunicación**
**Descripción:** acordar el canal y los destinatarios de la comunicación al tutor, junto con contenido y política de fallo. El requisito fuente solo fija que se genere comunicación cuando cambia el estado.
**Alcance:** decisión funcional; sin implementar canal no aprobado.
**Componentes involucrados:** HU-047, `NotificacionesService`, `notificacion`.
**Resultado esperado:** contrato de comunicación aprobado.
**Criterios de verificación:** decisión documentada, sin asumir canal ni destinatarios que la HU no especifica.
**Dependencias:** Ninguna.
**Estimación:** Backend 0.5 SP.

**Tarea 2: Exponer consulta de pedido e historial del tutor**
**Descripción:** crear endpoint y consulta SQL que obtengan estado actual e historial filtrando por `tutor_id` autenticado.
**Alcance:** lectura; no incluir logística ni pedidos de terceros.
**Componentes involucrados:** nuevo controlador/servicio/repositorio en `apps/api/src/modules/comercio/`; `pedido`, `pedido_item`, `historial_estado`.
**Resultado esperado:** `GET /api/pedidos/:pedidoId` propuesto.
**Criterios de verificación:** solicitud propia responde contrato; ajena/inexistente 404; historial ordenado y consistente.
**Dependencias:** Ninguna.
**Estimación:** Backend 2.5 SP.

**Tarea 3: Integrar notificación a tutor y probar flujo**
**Descripción:** ampliar tipos/servicio de notificación y conectarlo al cambio de estado confirmado; cubrir consistencia.
**Alcance:** canal decidido; no construir lector externo.
**Componentes involucrados:** comercio, `apps/api/src/modules/notificaciones/`, `notificacion`, pruebas API.
**Resultado esperado:** comunicación conforme evento aprobado.
**Criterios de verificación:** estado notificado coincide con persistido; no se avisa a terceros; fallos siguen política acordada.
**Dependencias:** Tarea 1 y HU-047.
**Estimación:** Backend 2 SP.
