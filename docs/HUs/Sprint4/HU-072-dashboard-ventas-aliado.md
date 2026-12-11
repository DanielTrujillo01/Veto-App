## HU-072 – Dashboard de ventas del aliado

**Como:** Aliado autenticado.

**Quiero:** consultar un dashboard de ventas acorde con mi tipo de aliado: productos para una tienda, servicios para un veterinario independiente y ambos para una clínica.

**Para:** conocer los productos/servicios más solicitados y los ingresos correspondientes.

### 2. Criterios de aceptación

#### Reglas de negocio y visualización

1. **Productos:** la venta se considera completada cuando el pedido llega a `ENTREGADO`. El dashboard suma las unidades y el valor bruto de cada línea (`cantidad * precio_unitario`, usando el precio histórico del pedido). El producto se atribuye al período de la transición a `ENTREGADO` registrada en `historial_estado`. No representa dinero efectivamente recibido.
2. **Servicios y rankings:** las solicitudes por servicio cuentan citas `AGENDADA`, `FINALIZADA` y `NO_ASISTIO`; se excluyen `CANCELADA`. El valor bruto del servicio cuenta solo citas `FINALIZADA`, usando `cita.precio` y la fecha de su transición a `FINALIZADA`. Se muestran hasta cinco productos, ordenados por unidades vendidas, y hasta cinco servicios, ordenados por número de citas solicitadas; los empates se ordenan por nombre. En `CLINICA` se muestran ingresos brutos de productos y servicios por separado y su suma combinada.
3. **Períodos y fechas:** se admiten `HISTORICO`, `DIA`, `SEMANA`, `MES` y `RANGO`, interpretados en `America/Bogota`. La semana es lunes–domingo; el mes es calendario; el rango personalizado incluye ambos días y no tiene un límite de negocio adicional. La demanda de servicios se atribuye a `cita.inicio`; el valor de producto y el valor de servicio se atribuyen a sus respectivas transiciones completadas. Todo el historial abarca los registros disponibles.
4. **Rankings:** los rankings de productos y servicios se representan con barras horizontales. El eje Y identifica producto o servicio; el eje X muestra unidades vendidas o solicitudes, con origen en cero, marcas numéricas y el valor de cada barra. La escala se ajusta al máximo del top cinco y las barras son proporcionales a la cantidad representada.
5. **Evolución temporal:** un gráfico separado muestra el valor bruto por fecha. El eje X usa fechas locales y el eje Y valores en COP. Productos se atribuyen a la transición a `ENTREGADO`; servicios, a la transición a `FINALIZADA`. En clínicas, las barras apiladas distinguen ambos conceptos y muestran el total combinado. Se incluyen buckets sin actividad con valor cero.
6. **Granularidad automática:** `DIA` se agrupa por hora; `SEMANA`, `MES` y rangos de hasta 31 días, por día; rangos de 32 a 180 días, por semana; rangos mayores e `HISTORICO`, por mes. Las etiquetas de fecha se interpretan en `America/Bogota`.
7. **Comparación:** para períodos acotados se comparan ingresos brutos y actividad con el intervalo equivalente anterior: día anterior, semana anterior, mes calendario anterior o, para `RANGO`, el mismo número de días inmediatamente anterior. Se comparan unidades entregadas y valor bruto de productos; solicitudes y valor bruto finalizado de servicios; y valor combinado en clínicas. `HISTORICO` no muestra comparación. Si el período anterior no tiene actividad, la interfaz no inventa una variación porcentual.

`FUNDACION` queda fuera del alcance, que cubre `TIENDA`, `VET_INDEPENDIENTE` y `CLINICA`. Impuestos, descuentos, devoluciones y pagos efectivamente recibidos no se calculan porque las fuentes activas no los distinguen.

#### Aislamiento y respuesta

- El aliado se resuelve desde la sesión; no se acepta un ID de otro aliado como autorización.
- Los cálculos deben contrastarse con registros fuente y devolver ausencia de datos separada de errores.
- La interfaz muestra estados distinguibles de carga, ausencia de datos y error; no representa un error como ventas en cero.

### 3. Endpoint

**Consultar dashboard de ventas del aliado autenticado**

`GET /api/aliados/me/reportes/ventas`

Estado: Implementado.

Acceso: Sesión obligatoria, rol `ALIADO`; entidad aliada derivada de la sesión.

Parámetros: discriminador de período `HISTORICO`, `DIA`, `SEMANA`, `MES` o `RANGO`. `DIA` usa una fecha; `SEMANA`, una fecha de referencia dentro de la semana lunes–domingo; `MES`, año y mes; `RANGO`, fechas `desde` y `hasta` inclusivas. Para `HISTORICO` no se envían fechas. Calendario `America/Bogota`.

Cuerpo: No aplica.

Validaciones: propiedad del aliado; seleccionar métricas según `tipo` (`TIENDA`, `VET_INDEPENDIENTE` o `CLINICA`); validar período y combinación de parámetros; aplicar el intervalo local en `America/Bogota` a la fecha de cada métrica; distinguir ausencia de datos de error.

**Respuesta exitosa:**

Éxito `200 OK`; respuesta ilustrativa:

```json
{
  "periodo": { "tipo": "MES", "desde": "2026-12-01", "hasta": "2026-12-31", "granularidad": "DIA" },
  "tipoAliado": "CLINICA",
  "productos": { "masVendidos": [], "unidadesVendidas": 0, "valorBrutoEntregado": 0 },
  "servicios": { "masSolicitados": [], "solicitudes": 0, "valorBrutoFinalizado": 0 },
  "valorBrutoCombinado": 0,
  "serieTemporal": [
    {
      "periodo": "2026-12-01",
      "valorBrutoProductos": 0,
      "valorBrutoServicios": 0,
      "valorBrutoCombinado": 0
    }
  ],
  "comparacion": {
    "periodo": { "desde": "2026-11-01", "hasta": "2026-11-30" },
    "productos": { "unidadesVendidas": 0, "valorBrutoEntregado": 0 },
    "servicios": { "solicitudes": 0, "valorBrutoFinalizado": 0 },
    "valorBrutoCombinado": 0
  }
}
```

`periodo` identifica el modo y la granularidad aplicados; para día/semana/mes/rango incluye el
intervalo resuelto en `America/Bogota`. `serieTemporal` tiene valores cero para buckets vacíos y
solo incluye las series aplicables al tipo de aliado. `comparacion` aparece únicamente para
períodos acotados. Los valores monetarios son brutos y no equivalen a pagos recibidos. Para una
tienda solo se devuelve el bloque/serie de productos; para un veterinario independiente, solo los
de servicios.

**Errores esperados:** `400` período/fechas inválidos; `401` sesión ausente; `403` rol o tipo de aliado no permitido; `404` cuenta sin aliado asociado; `500` fallo real de consulta (no representar como ventas en cero).

### 4. Errores HTTP esperados

| Código | Situación                                                                  |
| ------ | -------------------------------------------------------------------------- |
| `400`  | Período, fecha o combinación de filtros inválidos.                         |
| `401`  | Falta una sesión válida.                                                   |
| `403`  | El usuario no tiene rol `ALIADO`.                                          |
| `404`  | La cuenta no tiene entidad aliada asociada.                                |
| `500`  | Error interno de cálculo/lectura; no devolver métricas exitosas ficticias. |

### 5. Definition of Done (DoD)

- [ ] Se aplican las reglas de negocio descritas: pedidos `ENTREGADO`, citas no canceladas para demanda y `FINALIZADA` para valor, top cinco ordenado y períodos/fechas locales.
- [ ] Se puede elegir todo el historial, un día, una semana, un mes específico o un rango personalizado; las fechas se interpretan en `America/Bogota`.
- [ ] La semana va de lunes a domingo; el rango personalizado incluye ambos días; la demanda de servicios usa `cita.inicio`; valor de producto/servicio usa la fecha de su transición completada.
- [ ] La evolución temporal usa agrupación automática: hora para un día, día hasta 31 días, semana hasta 180 días y mes para rangos mayores o todo el historial; cada bucket incluye el valor bruto y los períodos sin actividad valen cero.
- [ ] Para períodos acotados se muestran comparaciones con el intervalo anterior equivalente; todo el historial no presenta una comparación engañosa.
- [ ] La API implementa únicamente los bloques correspondientes al tipo autenticado (`TIENDA`, `VET_INDEPENDIENTE`, `CLINICA`) y aísla resultados al aliado de sesión.
- [ ] Los cálculos se contrastan con registros fuente; pedidos no entregados y citas no finalizadas se excluyen del valor bruto.
- [ ] En clínica, el valor de productos y servicios aparece separado y combinado. Los nombres indican valor bruto, no pago recibido.
- [ ] Los rankings muestran categorías en el eje Y y cantidades en el eje X con escala numérica desde cero, marcas y valores por barra; se mantienen nombres y orden del top cinco.
- [ ] La serie de ingresos usa fechas en el eje X y COP en el eje Y; clínicas distinguen visualmente productos y servicios.
- [ ] Una respuesta sin registros contiene listas vacías/valores cero; un fallo de consulta se comunica como error y no se transforma en un resultado vacío.
- [ ] La interfaz distingue carga, ausencia de datos y error; el error de consulta no se disfraza de cero.
- [ ] Pruebas verifican tipo de aliado, aislamiento, reglas de cálculo, ausencia de datos y errores; OpenAPI documenta el contrato.

### 6. Consideraciones técnicas

- **Existente:** `apps/api/src/modules/reportes/` contiene dashboard operativo exclusivo de `EQUIPO_VETO`, `DashboardService` y pruebas HU-070/071. No se debe conceder a `ALIADO` acceso a `GET /api/admin/reportes/dashboard` ni reutilizar su consulta global como endpoint autorizado.
- **Fuentes activas:** `v_ventas_productos` en `db/migrations/0001_baseline.sql` expone pedido, estado, aliado, producto, cantidad, precio unitario y subtotal; incluye pedidos de distintos estados. `v_citas_reporte` expone cita, estado, precio, aliado y servicio. Las fuentes permiten aplicar las reglas definidas, pero no registran pagos recibidos.
- **Vacío de modelo:** no hay tablas de pagos/facturas ni columna `entregado_en` en `pedido`. `historial_estado` conserva las transiciones con `cambiado_en`, que se usa para fechar ventas completadas. `cita.precio` es precio guardado al reservar, no prueba de pago.
- **Reglas implementadas:** `ENTREGADO` define productos completados; las citas no canceladas miden solicitudes de servicio; `FINALIZADA` define servicio realizado; rankings top cinco por unidades/solicitudes; ingreso bruto de productos y servicios separado/combinado en clínicas. No se etiquetan valores como dinero recibido.
- El tipo de aliado activo usa `CLINICA`, `VET_INDEPENDIENTE`, `TIENDA`, `FUNDACION`; esta HU cubre explícitamente los tres primeros y excluye `FUNDACION`.
- No se crea una fuente de pagos: la serie y las comparaciones usan los valores brutos disponibles en las transiciones y precios guardados.

**Fuera de la definición actual:** impuestos, descuentos, devoluciones, pagos efectivamente recibidos e ingresos brutos individuales por producto o servicio. La serie temporal compara importes agregados por fecha, no ingresos por ítem.

### 7. Alcance

**Incluido – Backend y Frontend:**

- Consulta autenticada, aislamiento por aliado, métricas, serie temporal, comparación, manejo de ausencia/error, pruebas y OpenAPI.
- Selector de período, bloques de métricas según tipo de aliado, rankings con barras horizontales y ejes, gráfico de evolución, comparación y estados visuales de carga, vacío y error.

**Excluido:**

- Ingresos individuales por producto/servicio y exportaciones no definidas en la HU.
- Crear pagos/facturación u otras fuentes transaccionales sin una HU/decisión expresa.
- Reporte de citas separado (HU-073) y reportes administrativos de Equipo Veto.

**Estimación total de la HU:** `?` SP hasta aprobar reglas y refinar el contrato/consulta histórica. Escala: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. UX 0; Diseño 0; Frontend `?`; Backend `?`.
