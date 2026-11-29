# Reporte de testing — HU-048-I

## 1. Identificación

- **HU:** HU-048-I — Consultar y recibir cambios de estado del pedido como tutor.
- **Especificación:** [HU-048-1-ver-estado-pedidos-tutor.md](HU-048-1-ver-estado-pedidos-tutor.md).
- **Tareas:** [HU-048-1-tareas-taiga.md](HU-048-1-tareas-taiga.md).
- **Fecha:** 2026-11-29 (America/Bogota).
- **Rama / commit:** `dev/Jhonier` / `12c2ee0`.
- **Entorno:** Docker Compose; pruebas HTTP con base simulada; smoke test PostgreSQL en transacción con rollback.
- **Herramientas:** pnpm 10.34.9, Jest, Supertest, PostgreSQL 17, Prettier, ESLint, TypeScript, Nest build.

## 2. Resumen de la auditoría

La implementación reutiliza el detalle de pedido del tutor, filtra por propietario y consulta el historial desde `historial_estado`. HU-047 crea una notificación interna al tutor después del cambio de estado. La especificación confirma el canal interno; no se agrega correo. La suite existente de HU-050 cubre el detalle e historial del tutor, y la nueva prueba HU-047 verifica el destinatario al generar el cambio.

La ejecución final pasó: 43 suites/662 pruebas API, 18/278 shared y 7/29 web. `db:test`, lint y typecheck pasaron. El formato global advierte ocho archivos preexistentes y el build de workspace falla en prerender de Next.js para `/_global-error`. La API y Figma compilaron.

## 3. Matriz de cobertura de criterios

| Criterio                                                                    | Tipo             | Archivo                                                                   | Estado   | Evidencia                                                                                                                                              |
| --------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Tutor consulta solo su pedido, con estado e historial disponible.           | API              | `apps/api/test/hu050-consultar-pedidos.spec.ts`                           | Cubierto | Respuesta del propietario, historial cronológico y 404 para pedido ajeno.                                                                              |
| El tutor recibe comunicación cuando la tienda cambia el estado.             | API              | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`                       | Cubierto | Verifica inserción de notificación dirigida al tutor para las transiciones admitidas.                                                                  |
| Estado comunicado coincide con el cambio guardado y no se avisa a terceros. | API + inspección | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`; `pedidos.service.ts` | Parcial  | La prueba verifica el destinatario; implementación deriva texto y destinatario del resultado del cambio. No consulta un pedido persistido con DB real. |
| No se revela pedido de otro tutor.                                          | API              | `apps/api/test/hu050-consultar-pedidos.spec.ts`                           | Cubierto | Consulta filtrada por tutor autenticado y respuesta 404.                                                                                               |

## 4. Pruebas implementadas o modificadas

| Archivo                                             | Tipo                 | Escenarios                                                           | Acción                                                              |
| --------------------------------------------------- | -------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` | API / notificaciones | Cambio de estado, destinatario tutor y exclusión del cambio repetido | Creado en esta auditoría; prueba dependencia relevante de HU-048-I. |

`apps/api/test/hu050-consultar-pedidos.spec.ts` existía y no fue modificado; es la prueba API del detalle e historial de tutor.

## 5. Resultados de ejecución

| Control              | Resultado                     | Evidencia                                                                                                                                          |
| -------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato global       | Fallido                       | `docker compose run --rm --build --no-deps api pnpm format:check`; ocho advertencias preexistentes. La prueba nueva y los informes pasan Prettier. |
| Lint                 | Aprobado                      | `docker compose run --rm --no-deps api pnpm lint`.                                                                                                 |
| Tipado               | Aprobado                      | `docker compose run --rm --no-deps api pnpm typecheck`.                                                                                            |
| Build                | Fallido parcialmente          | API/Figma compilan; Next falla prerenderizando `/_global-error` por `useContext` sobre null.                                                       |
| Pruebas workspace    | Aprobado                      | `docker compose run --rm --build --no-deps api pnpm test`: API 43/662; shared 18/278; web 7/29; total 68 suites/969 pruebas.                       |
| Pruebas relacionadas | Aprobado                      | Suite HU-050 y HU-047 dentro de la ejecución focal: cuatro suites/29 pruebas aprobadas.                                                            |
| Persistencia SQL     | Aprobado con alcance limitado | `docker compose run --rm --no-deps api pnpm db:test`; `TODAS LAS PRUEBAS PASARON`, con rollback. No prueba llamada HTTP a PostgreSQL.              |
| Cobertura            | Observada                     | En ejecución focal: controladores y repositorio de pedidos al 100% en líneas; servicio 95.31% en líneas. Sin umbral configurado.                   |
| CI                   | No verificado remoto          | Se inspeccionó `.github/workflows/ci.yml`; no hay ejecución remota accesible. El formato/build local fallan.                                       |

## 6. Cobertura de código

Cobertura Jest obtenida con las suites focales de pedidos: servicio `pedidos.service.ts` 95.52% statements, 79.31% branches, 100% functions, 95.31% lines; repositorio `pedidos.repository.ts` 100% statements/functions/lines y 91.66% branches; controlador de tutor 100% en esas métricas. El módulo comercio completo registra 65.72% statements, 40.47% branches, 46.42% functions y 65.35% lines. No existe umbral configurado. Es cobertura focal, no cobertura total de workspace.

## 7. Defectos encontrados

| ID         | Categoría               | Evidencia / resultado                                                                   | Estado                                                                |
| ---------- | ----------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| QA-048I-01 | Integración no cubierta | Las pruebas HTTP usan base simulada. SQL prueba historial y restricciones por separado. | Observación pendiente: incorporar integración API→PostgreSQL aislada. |
| QA-048I-02 | Formato                 | El check global falla por ocho archivos preexistentes.                                  | Pendiente fuera del alcance de esta HU.                               |
| QA-048I-03 | Build                   | Next no prerenderiza `/_global-error` y termina con `useContext` sobre null.            | Pendiente de diagnóstico web/build.                                   |

No se observó defecto funcional en los casos comprobados. La lectura de notificaciones por el usuario queda fuera del alcance descrito; la HU comprueba que la comunicación se genera, no un endpoint lector.

## 8. Modificaciones realizadas

- **Pruebas:** creación de `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` para verificar aviso generado al tutor por HU-047.
- **Fixtures/helpers:** ninguno.
- **Scripts/configuración CI:** ninguno.
- **Documentación:** este reporte.
- **Archivos funcionales:** ninguno.

## 9. Matriz de cumplimiento del DoD

| Elemento                                           | Estado                  | Evidencia                                                                                            |
| -------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------- |
| Tutor obtiene estado e historial solo de su pedido | Aprobado                | Prueba HU-050 verifica detalle, historial y aislamiento.                                             |
| Cambio genera comunicación aprobada                | Aprobado en prueba API  | HU-047 verifica el evento dirigido al tutor; el canal interno está especificado.                     |
| Comunicación y vista mantienen estado coherente    | Parcial                 | Inspección vincula el mensaje al estado devuelto por UPDATE; no existe prueba persistida end-to-end. |
| OpenAPI actualizado                                | Aprobado por inspección | Decoradores de endpoint en controladores; no se automatiza comparación del OpenAPI emitido.          |

## 10. Resultado final

**APROBADA CON OBSERVACIONES.** Hay evidencia automatizada de acceso privado al estado/historial y de generación de notificación interna al tutor. La verificación de estado/aviso usa DB simulada; resta una integración real aislada. El formato global y build web impiden declarar verde el pipeline completo, aunque no son defectos funcionales de esta HU.
