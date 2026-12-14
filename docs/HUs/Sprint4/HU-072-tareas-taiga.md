# HU-072 – Tareas de implementación para Taiga

**Historia relacionada:** HU-072 – Dashboard de ventas del aliado.

**Área:** Backend y Frontend.

**Documento de especificación:** `HU-072-dashboard-ventas-aliado.md`.

**Objetivo:** implementar un dashboard seguro por tipo de aliado con reglas cerradas para demanda, ventas brutas y períodos.

**Tipo:** Historia de usuario (trabajo Backend y Frontend).

**Épica sugerida:** No identificada en las fuentes consultadas; confirmar epic en Taiga.

**Etiquetas sugeridas:** `backend`, `reportes`, `ventas`, `aliado` (confirmar catálogo de Taiga).

**Prioridad:** No especificada; asignar según priorización del producto.

**Estado de preparación:** Hay tres reglas de negocio propuestas y períodos definidos; requieren validación del cliente antes del desarrollo. También falta alinear el contrato final.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño 0, Frontend `?`, Backend `?`; estimar tras validar reglas y contrato.

## Tareas

**Reglas de negocio propuestas para HU-072:** (1) productos se cuentan/venden cuando el pedido transiciona a `ENTREGADO`; el valor bruto usa cantidad por precio histórico y el top cinco se ordena por unidades. (2) solicitudes de servicio cuentan citas `AGENDADA`, `FINALIZADA`, `NO_ASISTIO`; excluyen canceladas; el ingreso usa solo citas `FINALIZADA`; el top cinco se ordena por solicitudes y clínica ve importes separados/total. (3) períodos y fecha de cada métrica usan calendario `America/Bogota`: producto por transición a entregado, demanda por `cita.inicio`, ingreso de servicio por transición a finalizada; semana lunes–domingo y rango inclusivo. Los valores no representan pagos recibidos. Una consulta vacía devuelve cero/listas vacías y un error de consulta se informa explícitamente. Requieren validación del cliente antes del desarrollo.

**Tarea 1: Implementar el reporte de ventas del aliado según reglas aprobadas**

**Descripción:**

Tras aprobar las reglas y el contrato, implementar `GET /api/aliados/me/reportes/ventas`, resolver el aliado desde la sesión y devolver bloques según tipo: tienda, productos entregados; veterinario independiente, servicios; clínica, ambos. Aplicar las tres reglas de negocio de la especificación, incluidos top cinco, fechas de reconocimiento desde `historial_estado`/`cita.inicio`, importe bruto separado y combinado, y los cinco modos de período en `America/Bogota`. No presentar importes como pagos cobrados.

**Alcance:**

Consulta Backend aislada por aliado y respuesta para las métricas aprobadas. No implementar pagos/facturación. Usar semana lunes–domingo y rango inclusivo; no introducir límite comercial de rango no solicitado.

**Componentes involucrados:**

Nuevo endpoint/servicio en `apps/api/src/modules/reportes/` o el módulo propietario que se decida; guardas e identidad de aliado; vistas activas `v_ventas_productos` y `v_citas_reporte`; esquemas en `packages/shared/`. No crear migración salvo que el contrato aprobado demuestre que una fuente de datos necesaria no existe y se autorice su alcance.

**Resultado esperado:**

Endpoint documentado que calcula las métricas aprobadas sobre fuentes verificables y limita filas y agregados al aliado autenticado.

**Criterios de verificación:**

- Los resultados incluyen solo el aliado de la sesión, incluso si hay parámetros de filtro.
- Tienda cuenta unidades de pedidos `ENTREGADO` y usa el tiempo de transición para el período; veterinario cuenta solicitudes no canceladas y clínica contiene ambos bloques.
- El valor bruto suma artículos entregados y `cita.precio` de citas `FINALIZADA`; fecha por transición de estado; en clínica importes separados y total igual a su suma.
- Las listas devuelven hasta cinco elementos por volumen descendente, con desempate por nombre.
- Los datos ausentes y los errores se distinguen según el contrato; un fallo no se presenta como cero.
- Cada modo de período aplica el rango de calendario correcto en `America/Bogota`; fechas/parametrización inválidas se rechazan.
- La respuesta identifica el modo consultado y devuelve el intervalo resuelto para períodos acotados.
- Los importes se etiquetan como valor bruto, no como pagos efectivamente recibidos.

**Dependencias:** Aprobación de las tres reglas de negocio, contrato de API y fuentes activas de pedidos, citas e historial de estados.

**Estimación desglosada por tarea:** `?` SP; Backend `?`; refinar después de aprobar el contrato.

**Tarea 2: Verificar cálculos, aislamiento y respuestas del reporte de ventas**

**Descripción:**

Agregar pruebas de API/servicio y documentar el contrato final en OpenAPI. Preparar datos de más de un aliado y contrastar unidades, citas por estado, valores brutos, fechas de reconocimiento desde el historial, top cinco, empates y los cinco modos de período.

**Alcance:**

Pruebas de HU-072 y documentación de su endpoint. No duplicar las pruebas del dashboard administrativo ni probar estados visuales de carga del Frontend.

**Componentes involucrados:**

`apps/api/test/` (pruebas nuevas para HU-072), servicio/controlador de reporte de aliado, vistas fuente pertinentes, esquemas compartidos y Swagger/OpenAPI.

**Resultado esperado:**

Evidencia automatizada de autorización, aislamiento y exactitud de todas las métricas aprobadas, incluidos períodos sin actividad y errores.

**Criterios de verificación:**

- Ningún registro de otro aliado afecta los resultados.
- Los cálculos coinciden con las tres reglas aprobadas; las citas canceladas no cuentan como solicitudes y los ingresos de servicio solo cuentan finalizadas.
- El top cinco de productos se ordena por unidades; el de servicios, por número de solicitudes; los empates son deterministas y los montos de clínica separados suman el total combinado.
- Los cinco modos de período aplican el intervalo esperado en `America/Bogota`; se cubren fechas límite, períodos vacíos y rangos inválidos.
- Períodos vacíos y fallos de lectura producen respuestas distintas conforme al contrato.
- Los cálculos no implican pago recibido; validar el nombre y semántica de los campos monetarios.
- OpenAPI coincide con parámetros, respuesta y errores implementados.

**Dependencias:** Tarea 1 y el contrato aprobado de métricas.

**Estimación desglosada por tarea:** `?` SP; UX/Diseño/Frontend 0, Backend `?`; refinar después de aprobar el contrato.

**Tarea 3: Mostrar el dashboard y sus estados en la aplicación web**

**Descripción:**

Con el contrato del endpoint disponible, agregar a la experiencia autenticada del aliado un selector de período y los bloques correspondientes al tipo de aliado: productos para `TIENDA`, servicios para `VET_INDEPENDIENTE`, ambos para `CLINICA`. Presentar los rankings y valores brutos recibidos; no calcular ingresos en el navegador ni etiquetarlos como pagos cobrados. Representar por separado carga, ausencia de datos y error, reutilizando los patrones de interfaz existentes.

**Alcance:**

Visualización y selección de período para HU-072. No definir un estilo de gráfico o una composición no acordada, ni implementar pagos, exportaciones o los reportes de citas de HU-073.

**Componentes involucrados:**

`frontend/web/` (pantalla autenticada del aliado), cliente API compartido y componentes/patrones existentes de estado de carga, vacío y error.

**Resultado esperado:**

El aliado puede seleccionar el período y consultar solo las métricas correspondientes a su tipo, entendiendo si hay carga, no hay resultados o ocurrió un error.

**Criterios de verificación:**

- Los modos disponibles son historial, día, semana, mes y rango, según el contrato aprobado.
- La interfaz muestra únicamente productos, servicios o ambos según el tipo de aliado.
- El error de API nunca se presenta como ingresos o ventas en cero; un resultado vacío sí muestra el estado vacío definido.
- Valores e intervalos mostrados corresponden a la respuesta de Backend y a `America/Bogota`.

**Dependencias:** Tarea 1 y contrato de respuesta aprobado.

**Estimación desglosada por tarea:** `?` SP; Frontend `?`, UX/Diseño 0.

## Dependencias y bloqueos

Las tres reglas de negocio están propuestas en la especificación y requieren validación del cliente antes del desarrollo. `v_ventas_productos`, `v_citas_reporte` e `historial_estado` son fuentes reutilizables; no demuestran pagos recibidos ni modelan ajustes de impuestos/descuentos/devoluciones. No depender del endpoint administrativo existente, cuyo acceso es exclusivo de Equipo Veto.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. HU y tareas `?` hasta validar reglas y refinar el contrato API. Sin responsables asignados.
