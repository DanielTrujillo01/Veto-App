## HU-073 – Reportes de citas del aliado

**Como:** Aliado autenticado.

**Quiero:** consultar reportes de las citas de mi aliado.

**Para:** revisar su actividad de citas dentro de un período.

### 2. Criterios de aceptación

#### Alcance y datos

- El alcance confirmado para HU-073 es exclusivamente el reporte de citas. La solicitud de reducir esta HU a citas porque HU-072 cubre el reporte de ventas confirma que los criterios anteriores de ingresos, servicios, productos más vendidos y pacientes no son requisitos de HU-073.
- El DoD amplio que acompañó la historia modificada queda supersedido por esa aclaración de alcance. Esta versión no se ha registrado en Taiga; al crearla, se debe usar el alcance de citas aquí definido.
- Para un período elegido por el usuario, se devuelve el total de citas y el desglose por estado actual: agendadas (`AGENDADA`), finalizadas (`FINALIZADA`), canceladas (`CANCELADA`) y registradas como inasistencia (`NO_ASISTIO`).
- La interfaz muestra el total y los cuatro conteos, además de un gráfico de barras horizontales cuya longitud representa la proporción de cada estado respecto al total del período. El gráfico usa los mismos conteos del endpoint.
- El total debe ser igual a la suma de esos cuatro conteos. Solo se incluyen esos cuatro estados; las citas `PENDIENTE` aún no hacen parte del reporte. Los resultados se restringen al aliado asociado a la sesión; cada cita se clasifica por el estado vigente al momento de consultar.
- Si el período no contiene citas, se devuelven cero en el total y en cada conteo de estado.
- No incluir ingresos, productos/servicios más vendidos ni pacientes en HU-073. No presentar `cita.precio` como ingreso; las métricas de ventas corresponden a HU-072.
- No se exige mostrar valores monetarios ni calcular una serie temporal en el reporte de citas.

#### Fechas y errores

- El usuario puede elegir todo el historial, un día, una semana, un mes específico o un rango personalizado. Los días de calendario y límites del período se interpretan en la zona horaria `America/Bogota`.
- Para día, semana y rango, el contrato identifica las fechas elegidas; para mes, el año y mes. La semana es calendario lunes–domingo; el rango personalizado incluye ambos días y no tiene límite de negocio adicional.
- Las citas se atribuyen al período por `cita.inicio`, convertido a fecha de calendario en `America/Bogota`. Para todo el historial no se requieren fechas.
- Filtros inválidos, ausencia de sesión, entidad aliada no asociada y errores de consulta deben distinguirse; no convertir errores de lectura en resultados vacíos.

### 3. Endpoints propuestos

**Consultar reporte de citas del aliado autenticado**

`GET /api/aliados/me/reportes/citas`

Estado: Nuevo endpoint propuesto. `GET /api/citas/agenda` devuelve citas operativas del aliado/veterinario autenticado, pero no es un reporte agregado. `GET /api/admin/reportes/dashboard` existe para `EQUIPO_VETO`, no es accesible para aliados.

Acceso: Sesión obligatoria, rol `ALIADO`; obtener el aliado desde `request.usuario.id`.

Parámetros propuestos: discriminador `HISTORICO`, `DIA`, `SEMANA`, `MES` o `RANGO`. `DIA` usa una fecha; `SEMANA`, una fecha de referencia dentro de la semana; `MES`, año y mes; `RANGO`, `desde` y `hasta` (`AAAA-MM-DD`, inclusivos). Calendario `America/Bogota`; no se agrega filtro opcional de estado porque el reporte debe presentar todos los estados.

Cuerpo: No aplica.

Validaciones: combinación de parámetros correspondiente al modo; fechas reales y rango ordenado; resolver límites de calendario en `America/Bogota`; restricción SQL obligatoria por aliado derivado del usuario; incluir los cuatro estados activos y devolver ceros para el período vacío.

**Respuesta exitosa:**

Éxito propuesto `200 OK`:

```json
{
  "periodo": { "tipo": "HISTORICO" },
  "totalCitas": 0,
  "agendadas": 0,
  "finalizadas": 0,
  "canceladas": 0,
  "inasistencias": 0
}
```

Los nombres exactos de las propiedades aún deben alinearse con el contrato compartido; el total y los cuatro conteos son requisitos. Para los modos acotados, `periodo` debe identificar el intervalo de fechas resuelto en `America/Bogota`.

**Errores esperados:** `400` fechas inválidas, incompletas o invertidas; `401` sesión ausente; `403` rol no permitido; `404` cuenta sin aliado asociado; `500` error interno.

### 4. Errores HTTP esperados

| Código | Situación                                                                               |
| ------ | --------------------------------------------------------------------------------------- |
| `400`  | Fecha/formato inválido, incompleto o rango invertido.                                   |
| `401`  | Falta una sesión válida.                                                                |
| `403`  | El usuario no tiene rol `ALIADO`.                                                       |
| `404`  | No existe aliado asociado a la cuenta autenticada.                                      |
| `500`  | Error interno de consulta; no devolver un reporte exitoso con valores cero por defecto. |

### 5. Definition of Done (DoD)

- [ ] La HU y su DoD, al registrarse en Taiga, quedan limitados al reporte de citas; ingresos, servicios, productos más vendidos y pacientes quedan fuera de HU-073 conforme a la aclaración de alcance.
- [ ] Para el período elegido, el reporte devuelve total y conteos de citas `AGENDADA`, `FINALIZADA`, `CANCELADA` y `NO_ASISTIO`, limitados al aliado autenticado.
- [ ] Cada cita se cuenta una vez según su estado vigente al momento de consulta; el total coincide con la suma de los cuatro estados y con las citas fuente en pruebas.
- [ ] Se puede consultar todo el historial, un día, una semana, un mes específico o un rango personalizado, con fechas de calendario en `America/Bogota`.
- [ ] La semana va de lunes a domingo; el rango personalizado incluye sus dos fechas límite; la cita se asigna al período usando `cita.inicio`.
- [ ] Un período sin actividad devuelve cero para total y cada estado.
- [ ] La interfaz presenta un gráfico accesible de barras horizontales para los cuatro estados, proporcional al total del período, incluidos conteos cero.
- [ ] No se calculan ingresos ni se duplican métricas de productos/servicios de HU-072 en este reporte.
- [ ] Pruebas cubren aislamiento, rangos, estados, período vacío y contraste con registros fuente; OpenAPI documenta contrato y errores.

### 6. Consideraciones técnicas

- **Existente:** la vista `v_citas_reporte` en `db/migrations/0001_baseline.sql` ofrece una fila por cita con `inicio`, `estado`, `precio`, servicio, aliado, tutor y mascota. `cita` también almacena `aliado_id` y estado activo.
- **Reutilizable:** `apps/api/src/modules/reportes/DashboardService` ya valida fechas inclusivas en `America/Bogota` y agrega citas/estados, pero `GET /api/admin/reportes/dashboard` en `DashboardController` está protegido por `@Roles('EQUIPO_VETO')` y calcula métricas de Equipo Veto. No abrirlo a aliados ni reutilizar su alcance global; extraer solo lógica SQL compatible si no duplica agregaciones.
- **Existente pero distinto:** `GET /api/citas/agenda` en `CitasController` admite `ALIADO`/`VETERINARIO` y devuelve agenda, no agregados de reporte.
- **No encontrado:** endpoint agregado de citas del aliado. No se requiere tabla nueva: las citas y la vista de reporte ya existen.
- **Confirmado por el usuario:** presentar total de citas por período y desglose de agendadas, finalizadas, canceladas e inasistencias; período vacío devuelve cero.
- **Confirmado por el usuario:** selector de historial completo, día, semana, mes específico o rango personalizado; zona horaria `America/Bogota`.
- **Reglas temporales adoptadas:** fecha de referencia `cita.inicio`; semana calendario lunes–domingo; rango inclusivo; sin límite comercial adicional al rango personalizado. Las fechas se convierten en `America/Bogota`.
- **Alcance confirmado:** HU-073 contiene únicamente reportes de citas; HU-072 cubre ventas. Los criterios amplios anteriores que incluían ingresos, productos/servicios y pacientes se consideran retirados de esta HU y deben corregirse en Taiga.
- Dependencia con HU-072 es coordinación para evitar duplicar ventas; no hace falta que HU-072 implemente ventas para desarrollar una consulta de citas acotada.

**Definiciones aún pendientes:**

- Al registrar la HU en Taiga, usar el DoD corregido y no incorporar los criterios supersedidos de ingresos, servicios, productos más vendidos y pacientes.
- Alinear nombres finales de parámetros/campos con el contrato compartido y decidir el módulo propietario del endpoint sin ampliar acceso a rutas de reportes de Equipo Veto.

### 7. Alcance

**Incluido – Backend y Frontend:**

- Lectura agregada de citas por aliado autenticado y los períodos definidos.
- Validación, aislamiento SQL, respuesta sin datos, errores, pruebas y OpenAPI.
- Interfaz autenticada para elegir período y mostrar total/desglose, con estados de carga, vacío y error.
- Gráfico de barras por estado para complementar el total y desglose.

**Excluido:**

- Ingresos, pedidos/productos vendidos, servicios más solicitados y pacientes, retirados de HU-073 por la aclaración de alcance; las métricas de ventas corresponden a HU-072.
- Series temporales y exportación PDF.

**Estimación total de la HU:** `?` SP hasta refinar el contrato y el alcance. Escala: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. UX 0; Diseño 0; Frontend `?`; Backend `?`.
