## HU-072 – Dashboard de ventas del aliado

**Como:** Aliado autenticado.

**Quiero:** consultar un dashboard de ventas acorde con mi tipo de aliado: productos para una tienda, servicios para un veterinario independiente y ambos para una clínica.

**Para:** conocer los productos/servicios más solicitados y los ingresos correspondientes.

### 2. Criterios de aceptación

#### Reglas de negocio propuestas para aprobación del cliente

1. **Productos:** la venta se considera completada cuando el pedido llega a `ENTREGADO`. El dashboard suma las unidades y el valor bruto de cada línea (`cantidad * precio_unitario`, usando el precio histórico del pedido). El producto se atribuye al período de la transición a `ENTREGADO` registrada en `historial_estado`. No representa dinero efectivamente recibido.
2. **Servicios y rankings:** las solicitudes por servicio cuentan citas `AGENDADA`, `FINALIZADA` y `NO_ASISTIO`; se excluyen `CANCELADA`. El valor bruto del servicio cuenta solo citas `FINALIZADA`, usando `cita.precio` y la fecha de su transición a `FINALIZADA`. Se muestran hasta cinco productos, ordenados por unidades vendidas, y hasta cinco servicios, ordenados por número de citas solicitadas; los empates se ordenan por nombre. En `CLINICA` se muestran ingresos brutos de productos y servicios por separado y su suma combinada.
3. **Períodos y fechas:** se admiten `HISTORICO`, `DIA`, `SEMANA`, `MES` y `RANGO`, interpretados en `America/Bogota`. La semana es lunes–domingo; el mes es calendario; el rango personalizado incluye ambos días y no tiene un límite de negocio adicional. La demanda de servicios se atribuye a `cita.inicio`; el valor de producto y el valor de servicio se atribuyen a sus respectivas transiciones completadas. Todo el historial abarca los registros disponibles.

`FUNDACION` queda fuera del alcance, que cubre `TIENDA`, `VET_INDEPENDIENTE` y `CLINICA`. Impuestos, descuentos, devoluciones y pagos efectivamente recibidos no se calculan porque las fuentes activas no los distinguen.

#### Aislamiento y respuesta

- Antes de implementar, el cliente debe validar estas definiciones y el contrato de consulta. Una vez aprobadas, las consultas se restringen al aliado de la sesión, sin aceptar un ID de otro aliado como autorización.
- Los cálculos deben contrastarse con registros fuente y devolver ausencia de datos separada de errores.
- La interfaz muestra estados distinguibles de carga, ausencia de datos y error; no representa un error como ventas en cero.

### 3. Endpoints propuestos

**Consultar dashboard de ventas del aliado autenticado**

`GET /api/aliados/me/reportes/ventas`

Estado: Nuevo endpoint propuesto; no existe una ruta de ventas para el aliado. Las definiciones de negocio de esta HU requieren validación del cliente antes de desarrollo.

Acceso: Sesión obligatoria, rol `ALIADO`; entidad aliada derivada de la sesión.

Parámetros propuestos: discriminador de período `HISTORICO`, `DIA`, `SEMANA`, `MES` o `RANGO`. `DIA` usa una fecha; `SEMANA`, una fecha de referencia dentro de la semana lunes–domingo; `MES`, año y mes; `RANGO`, fechas `desde` y `hasta` inclusivas. Para `HISTORICO` no se envían fechas. Calendario `America/Bogota`.

Cuerpo: No aplica.

Validaciones: propiedad del aliado; seleccionar métricas según `tipo` (`TIENDA`, `VET_INDEPENDIENTE` o `CLINICA`); validar período y combinación de parámetros; aplicar el intervalo local en `America/Bogota` a la fecha de cada métrica; distinguir ausencia de datos de error.

**Respuesta exitosa:**

Éxito propuesto `200 OK`; respuesta ilustrativa, sujeta a aprobación de contrato:

```json
{
  "periodo": { "tipo": "HISTORICO" },
  "tipoAliado": "CLINICA",
  "productos": { "masVendidos": [], "valorBrutoEntregado": 0 },
  "servicios": { "masSolicitados": [], "valorBrutoFinalizado": 0 },
  "valorBrutoCombinado": 0
}
```

`periodo` identifica el modo seleccionado y, para día/semana/mes/rango, debe incluir el intervalo
de fechas resuelto en `America/Bogota`. Los nombres y forma exactos del contrato se deben aprobar.
Los valores monetarios propuestos no equivalen a pagos recibidos. Para una tienda solo se devuelve
el bloque de productos; para un veterinario independiente, solo el de servicios.

**Errores esperados:** `400` parámetros inválidos tras definirlos; `401` sesión ausente; `403` rol no permitido; `404` cuenta sin aliado asociado; `500` fallo real de consulta (no representar como ventas en cero).

### 4. Errores HTTP esperados

| Código | Situación                                                                  |
| ------ | -------------------------------------------------------------------------- |
| `400`  | Período/filtros malformados cuando el contrato esté aprobado.              |
| `401`  | Falta una sesión válida.                                                   |
| `403`  | El usuario no tiene rol `ALIADO`.                                          |
| `404`  | La cuenta no tiene entidad aliada asociada.                                |
| `500`  | Error interno de cálculo/lectura; no devolver métricas exitosas ficticias. |

### 5. Definition of Done (DoD)

- [ ] Antes del desarrollo, el cliente aprueba o ajusta las tres reglas de negocio descritas: pedidos `ENTREGADO`, citas de servicio no canceladas para demanda y `FINALIZADA` para valor, top cinco ordenado y períodos/fechas locales.
- [ ] Se puede elegir todo el historial, un día, una semana, un mes específico o un rango personalizado; las fechas se interpretan en `America/Bogota`.
- [ ] La semana va de lunes a domingo; el rango personalizado incluye ambos días; la demanda de servicios usa `cita.inicio`; valor de producto/servicio usa la fecha de su transición completada.
- [ ] La API implementa únicamente los bloques correspondientes al tipo autenticado (`TIENDA`, `VET_INDEPENDIENTE`, `CLINICA`) y aísla resultados al aliado de sesión.
- [ ] Los cálculos se contrastan con registros fuente; pedidos cancelados/no entregados y citas canceladas/no finalizadas se excluyen del valor bruto conforme a esta propuesta.
- [ ] En clínica, el valor de productos y servicios aparece separado y combinado. Los nombres indican valor bruto, no pago recibido.
- [ ] Una respuesta sin registros contiene listas vacías/valores cero; un fallo de consulta se comunica como error y no se transforma en un resultado vacío.
- [ ] La interfaz distingue carga, ausencia de datos y error; el error de consulta no se disfraza de cero.
- [ ] Pruebas verifican tipo de aliado, aislamiento, reglas de cálculo, ausencia de datos y errores; OpenAPI documenta el contrato.

### 6. Consideraciones técnicas

- **Existente:** `apps/api/src/modules/reportes/` contiene dashboard operativo exclusivo de `EQUIPO_VETO`, `DashboardService` y pruebas HU-070/071. No se debe conceder a `ALIADO` acceso a `GET /api/admin/reportes/dashboard` ni reutilizar su consulta global como endpoint autorizado.
- **Fuentes activas:** `v_ventas_productos` en `db/migrations/0001_baseline.sql` expone pedido, estado, aliado, producto, cantidad, precio unitario y subtotal; incluye pedidos de distintos estados. `v_citas_reporte` expone cita, estado, precio, aliado y servicio. Las fuentes permiten aplicar las reglas propuestas, pero no registran pagos recibidos.
- **Vacío de modelo:** no hay tablas de pagos/facturas ni columna `entregado_en` en `pedido`. `historial_estado` conserva las transiciones con `cambiado_en`, que se usa para fechar ventas completadas. `cita.precio` es precio guardado al reservar, no prueba de pago.
- **Propuesta de reglas:** `ENTREGADO` define productos completados; las citas no canceladas miden solicitudes de servicio; `FINALIZADA` define servicio realizado; rankings top cinco por unidades/solicitudes; ingreso bruto de productos y servicios separado/combinado en clínicas. No se etiquetan valores como dinero recibido.
- El tipo de aliado activo usa `CLINICA`, `VET_INDEPENDIENTE`, `TIENDA`, `FUNDACION`; esta HU cubre explícitamente los tres primeros y excluye `FUNDACION`.
- Las reglas de negocio son una propuesta de análisis pendiente de aprobación; los nombres definitivos de parámetros/propiedades también deben alinearse con el contrato compartido. No crear migración ni endpoint antes de aprobar el alcance.

**Fuera de la definición actual:** impuestos, descuentos, devoluciones y pagos efectivamente recibidos. Si se necesitan, requieren una fuente transaccional y una historia/decisión adicional. La carga visual corresponde a Frontend; Backend debe distinguir respuesta vacía de error.

### 7. Alcance

**Incluido – Backend y Frontend:**

- Una vez aprobadas las reglas: consulta autenticada, aislamiento por aliado, métricas, manejo de ausencia/error, pruebas y OpenAPI.
- Una vez disponible el contrato: selector de período, bloques de métricas según tipo de aliado y estados visuales de carga, vacío y error. La forma visual exacta no está prescrita.

**Excluido:**

- Un tipo de visualización específico, gráficos o exportaciones no definidos en la HU.
- Crear pagos/facturación u otras fuentes transaccionales sin una HU/decisión expresa.
- Reporte de citas separado (HU-073) y reportes administrativos de Equipo Veto.

**Estimación total de la HU:** `?` SP hasta aprobar reglas y refinar el contrato/consulta histórica. Escala: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. UX 0; Diseño 0; Frontend `?`; Backend `?`.
