# HU-073 – Tareas de implementación para Taiga

**Historia relacionada:** HU-073 – Reportes de citas del aliado.

**Área:** Backend y Frontend.

**Documento de especificación:** `HU-073-reportes-de-citas-aliado.md`.

**Objetivo:** entregar un reporte de citas aislado por aliado, reutilizando las fuentes y convenciones activas.

**Épica sugerida:** No identificada en las fuentes vigentes; confirmar la épica de reportes en Taiga.

**Etiquetas sugeridas:** `backend`, `reportes`, `citas`, `aliado` (confirmar catálogo de Taiga).

**Prioridad:** No especificada; asignar según priorización del producto.

**Tipo:** Historia de usuario (trabajo Backend).

**Estado de preparación:** Alcance de citas, estados, opciones de período y reglas de calendario definidos; falta alinear el contrato final de parámetros/campos. Esta versión aún no se ha registrado en Taiga.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño 0, Frontend `?`, Backend `?`, pendiente de refinamiento técnico del contrato.

## Tareas

**Criterio para el registro:** el alcance es citas únicamente; al registrar la HU, usar un DoD sin ingresos, servicios, productos más vendidos ni pacientes. Se incluyen selector de historial, día, semana, mes y rango en `America/Bogota`; la semana es lunes–domingo y el rango incluye ambos extremos.

**Tarea 1: Implementar consulta agregada de citas por aliado y período aprobado**

**Descripción:**

Agregar `GET /api/aliados/me/reportes/citas`, validar los modos `HISTORICO`, `DIA`, `SEMANA`, `MES` y `RANGO`, y resolver el aliado desde la sesión. Interpretar períodos en `America/Bogota` y filtrar por `cita.inicio`. Reutilizar `v_citas_reporte` o extraer la consulta compatible de `DashboardService` sin reutilizar el endpoint administrativo. Devolver total y conteos de `AGENDADA`, `FINALIZADA`, `CANCELADA` y `NO_ASISTIO`.

**Alcance:**

Solo total y desglose de citas por los cuatro estados indicados en los cinco modos de período. No implementar ingresos, ventas, pacientes, PDF o datos de otros aliados; ventas pertenecen a HU-072.

**Componentes involucrados:**

Nuevo endpoint/servicio en `apps/api/src/modules/reportes/` o módulo de reportes de aliado a decidir según propiedad existente; `apps/api/src/modules/reportes/dashboard.service.ts` (lógica de referencia); `apps/api/src/modules/aliados/aliados.service.ts` para resolver entidad; vista `v_citas_reporte`; guardas de identidad; esquema de filtros en `packages/shared/`.

**Resultado esperado:**

Reporte de citas bajo sesión `ALIADO`, filtrado en la consulta por el aliado obtenido desde la cuenta autenticada.

**Criterios de verificación:**

- El usuario no puede consultar otro aliado alterando parámetros.
- El total es la suma de los cuatro conteos de estado y coincide con las citas fuente.
- Un período sin citas devuelve cero para total y cada conteo.
- La respuesta identifica el modo consultado y devuelve el intervalo resuelto para períodos acotados.
- Los parámetros requeridos dependen del modo: fecha para día/semana, año-mes para mes y fechas inclusivas para rango; historial no requiere fechas.
- El filtro usa `cita.inicio` y el calendario `America/Bogota`; la semana va de lunes a domingo y el rango incluye ambos extremos.
- No se agrega filtro de estado que oculte categorías del reporte.
- No se amplía autorización de rutas `admin/reportes`.

**Dependencias:** Alinear nombres de parámetros/campos con el contrato compartido. No requiere que HU-072 implemente primero su reporte de ventas.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 2: Probar aislamiento, período, estados y exactitud de los agregados**

**Descripción:**

Agregar pruebas de API/servicio para dos aliados, los cinco modos, límites de fecha en `America/Bogota`, períodos con/sin datos, entradas inválidas, los cuatro estados y comparación del total/desglose contra registros fuente.

**Alcance:**

Pruebas de reporte de citas HU-073. No duplicar pruebas del dashboard administrativo HU-070/HU-074.

**Componentes involucrados:**

`apps/api/test/` (prueba HU-073 nueva), servicio/controlador de reporte de aliado, `v_citas_reporte`, datos de prueba y Swagger/OpenAPI.

**Resultado esperado:**

Cobertura automatizada de autorización, cálculo y casos límite acordados.

**Criterios de verificación:**

- Conteos/totales cuadran con las citas del aliado y período de prueba.
- Ninguna fila de otro aliado afecta el resultado.
- Cada modo usa sus parámetros correctos y fechas inválidas responden `400`; los filtros respetan `America/Bogota`, semana lunes–domingo y rango inclusivo.
- Errores internos no se convierten en cifras vacías.
- Período sin actividad devuelve cero en total y en los cuatro estados.

**Dependencias:** Tarea 1.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 3: Permitir al aliado elegir período y consultar el reporte**

**Descripción:**

En la aplicación web autenticada del aliado, incorporar la selección de historial completo, día, semana, mes o rango, y mostrar el total junto con los conteos de `AGENDADA`, `FINALIZADA`, `CANCELADA` y `NO_ASISTIO`. Enviar los filtros al endpoint y presentar los valores devueltos; no recalcular totales en el navegador.

**Alcance:**

Interfaz y consumo del reporte de citas HU-073. No incluye ingresos, ventas, agenda detallada, gráficos no definidos ni exportaciones.

**Componentes involucrados:**

`frontend/web/` (experiencia autenticada del aliado), cliente API compartido y componentes/patrones existentes de período, carga, vacío y error.

**Resultado esperado:**

El aliado selecciona un período y ve el total y desglose de citas correspondientes a su cuenta.

**Criterios de verificación:**

- Los filtros por día, semana, mes y rango envían las fechas acordadas en `America/Bogota`; historial no envía fechas.
- El total y desglose mostrados corresponden a la respuesta Backend.
- Período vacío muestra cero; error de consulta se presenta como error y no como un resultado vacío.

**Dependencias:** Tarea 1 y contrato de respuesta.

**Estimación desglosada por tarea:** `?` SP; Frontend `?`, UX/Diseño 0.

## Dependencias y bloqueos

El alcance de HU-073 está confirmado como citas únicamente; esta versión aún no está registrada en Taiga, y el DoD preparado para registrarla no debe recuperar los criterios supersedidos. El total y desglose por `AGENDADA`, `FINALIZADA`, `CANCELADA` y `NO_ASISTIO` son requisitos confirmados por el enum activo `estado_cita`. Los períodos son historial, día, semana, mes y rango, en `America/Bogota`; se usa `cita.inicio`, la semana va de lunes a domingo y el rango incluye ambos extremos. HU-072 cubre ventas, por lo que este reporte no las duplica ni depende de que HU-072 implemente primero.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Tareas `?` hasta refinar el contrato API y la estimación técnica. Sin responsables asignados.
