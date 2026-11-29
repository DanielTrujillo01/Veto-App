# HU-050 – Tareas de implementación para Taiga

**Historia relacionada:** HU-050 – Consultar pedidos asociados y su detalle.
**Área:** Backend. **Documento:** HU-050-consultar-detalle-pedidos.md.
**Objetivo:** consultar listados/detalles de pedidos aislados por tutor o tienda.
**Épica:** E11 – Comercio (confirmar). **Etiquetas sugeridas:** Backend, Comercio, Pedidos, Consultas.
**Prioridad:** pendiente. **Estimación total:** 5 SP Backend.

**Tarea 1: Definir contrato de listados y detalle**
**Descripción:** definir contrato de listado y detalle con los datos exigidos por HU-050: estado, producto, precio y cantidad, y respuesta del listado sin pedidos.
**Alcance:** concretar forma de respuesta API; no agregar campos de envío no solicitados.
**Componentes involucrados:** HU-050; tablas `pedido`, `pedido_item`, `producto`.
**Resultado esperado:** contrato API fijado.
**Criterios de verificación:** campos y aislamiento por tutor/tienda definidos para ambos roles.
**Dependencias:** Ninguna.
**Estimación:** Backend 0.5 SP.

**Tarea 2: Implementar consultas de pedidos y detalle con autorización**
**Descripción:** agregar lecturas para tutor y administrador de tienda con filtros de propiedad en SQL; devolver estado y líneas con precio guardado/cantidad.
**Alcance:** lectura únicamente; se puede compartir repositorio interno, no controles de autorización.
**Componentes involucrados:** nuevo controlador/servicio/repositorio en `apps/api/src/modules/comercio/`; `pedido`, `pedido_item`, `producto`, `AliadosService`.
**Resultado esperado:** rutas GET definidas en especificación (a consolidar).
**Criterios de verificación:** tutor/aliado acceden a propios; ajenos 404; los importes vienen de pedido_item, no del precio actual.
**Dependencias:** Tarea 1.
**Estimación:** Backend 3 SP.

**Tarea 3: Añadir pruebas y OpenAPI**
**Descripción:** verificar lista vacía, varias líneas, detalle, aislamiento entre actores y contrato documentado.
**Alcance:** solo backend.
**Componentes involucrados:** `apps/api/test/`, Swagger del módulo comercio.
**Resultado esperado:** cobertura de aceptación y especificación de rutas.
**Criterios de verificación:** casos tutor, tienda, ajeno, inexistente y sin resultados.
**Dependencias:** Tarea 2.
**Estimación:** Backend 1.5 SP.
