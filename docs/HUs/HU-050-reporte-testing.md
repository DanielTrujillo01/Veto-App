# Reporte de testing — HU-050

## 1. Identificación

- **HU:** HU-050 — Consultar pedidos asociados y su detalle.
- **Especificación:** [HU-050-consultar-detalle-pedidos.md](HU-050-consultar-detalle-pedidos.md).
- **Tareas:** [HU-050-tareas-taiga.md](HU-050-tareas-taiga.md).
- **Fecha:** 2026-11-29 (America/Bogota).
- **Rama / commit:** `dev/Jhonier` / `12c2ee0`.
- **Entorno:** Docker Compose; pruebas API con base simulada; SQL en PostgreSQL dentro de transacción reversible.
- **Herramientas:** pnpm 10.34.9, Jest, Supertest, PostgreSQL 17, Prettier, ESLint, TypeScript, Nest build.

## 2. Resumen de la auditoría

La suite existente de HU-050 cubre listado privado del tutor, listado vacío, detalle e historial, ausencia de ítems, aislamiento entre tutores, detalle de tienda y restricciones por administrador/pedido de otra tienda. Las consultas construyen producto desde el catálogo actual y precio desde el valor guardado por línea; no se incluye paginación ni logística conforme a las decisiones vigentes. Las pruebas API usan base simulada, no una integración HTTP→PostgreSQL.

La suite workspace pasó con API 43/662, shared 18/278 y web 7/29. También pasaron DB smoke, lint y typecheck. El formato global falla por ocho archivos preexistentes; el build integral se detiene en prerender Next de `/_global-error`; API/Figma compilaron.

## 3. Matriz de cobertura de criterios

| Criterio                                                                | Tipo       | Archivo                                               | Estado                  | Evidencia                                                                                              |
| ----------------------------------------------------------------------- | ---------- | ----------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Tutor y tienda consultan únicamente pedidos asociados.                  | API        | `apps/api/test/hu050-consultar-pedidos.spec.ts`       | Cubierto                | SQL restringida por tutor/tienda autenticados; pedidos ajenos responden 404 y administrador ajeno 403. |
| Respuesta muestra estado, producto, precio y cantidad.                  | API        | `apps/api/test/hu050-consultar-pedidos.spec.ts`       | Cubierto                | Comprueba nombre del catálogo actual, precio guardado y cantidad en listado/detalle.                   |
| Respuesta contempla lista vacía e ítems vacíos y permite abrir detalle. | API        | `apps/api/test/hu050-consultar-pedidos.spec.ts`       | Cubierto                | Lista sin pedidos `[]`; detalle devuelve `items: []`; rutas de detalle tutor/tienda comprobadas.       |
| Sin exposición de logística no modelada.                                | Inspección | `apps/api/src/modules/comercio/pedidos.repository.ts` | Cubierto por inspección | Contrato omite campos logísticos; prueba compara forma exacta de respuesta.                            |

## 4. Pruebas implementadas o modificadas

No se modificó la suite HU-050 durante esta auditoría.

| Archivo                                         | Tipo | Escenarios                                                                                                  | Acción                |
| ----------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------- | --------------------- |
| `apps/api/test/hu050-consultar-pedidos.spec.ts` | API  | Listado tutor vacío/propio, datos de ítems, detalle e historial, pedido ajeno, tienda y administrador ajeno | Existente; ejecutado. |

La prueba nueva HU-047 se ejecutó como regresión de la misma área de pedidos, no como modificación de HU-050.

## 5. Resultados de ejecución

| Control           | Resultado            | Evidencia                                                                                                                                          |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato global    | Fallido              | `docker compose run --rm --build --no-deps api pnpm format:check`; ocho advertencias preexistentes.                                                |
| Lint              | Aprobado             | `docker compose run --rm --no-deps api pnpm lint`.                                                                                                 |
| Tipado            | Aprobado             | `docker compose run --rm --no-deps api pnpm typecheck`.                                                                                            |
| Build             | Fallido parcialmente | API/Figma compilados; Next falla prerenderizando `/_global-error` por `useContext` sobre null.                                                     |
| Pruebas workspace | Aprobado             | API 43/662; shared 18/278; web 7/29; 68 suites/969 pruebas; Docker Compose.                                                                        |
| Pruebas HU-050    | Aprobado             | HU-050 incluida en ejecución focal de cuatro suites/29 pruebas y en toda la suite.                                                                 |
| Persistencia SQL  | Aprobado con límite  | `docker compose run --rm --no-deps api pnpm db:test`: `TODAS LAS PRUEBAS PASARON`, con rollback. No verifica las consultas HTTP contra la DB real. |
| Cobertura         | Observada            | Suites focales: endpoints/repositorio 100% líneas y servicio 95.31% líneas; cobertura agregada comercio 65.35% líneas. Sin umbral configurado.     |
| CI                | No verificado remoto | Workflow inspeccionado; build y formato locales fallan. No se afirma estado remoto.                                                                |

## 6. Cobertura de código

Jest ejecutado con las cuatro suites de pedidos: `pedidos.controller.ts` y `pedidos-tutor.controller.ts` 100% statements/branches/functions/lines; `pedidos.repository.ts` 100% statements/functions/lines, 91.66% branches; `pedidos.service.ts` 95.52% statements, 79.31% branches, 100% functions y 95.31% lines. El módulo comercio completo queda en 65.72% statements, 40.47% branches, 46.42% functions y 65.35% lines. No hay umbral configurado; es cobertura focal.

## 7. Defectos encontrados

| ID        | Categoría          | Evidencia / resultado                                                                         | Estado                                                         |
| --------- | ------------------ | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| QA-050-01 | Integración API/DB | Contratos y filtros se prueban con mock; `db:test` valida reglas SQL sin pasar por endpoints. | Observación pendiente: prueba HTTP integrada con base aislada. |
| QA-050-02 | Formato            | Ocho archivos existentes causan fallo global; no corresponden a cambios de esta HU.           | Pendiente general.                                             |
| QA-050-03 | Build              | Next falla prerender de `/_global-error`; consola también informa claves React ausentes.      | Pendiente de diagnóstico del frontend/build.                   |

No se observó una fuga de pedidos en los casos automatizados. La especificación de precios/nombre vigente está reflejada por la consulta y la respuesta esperada. El listado es deliberadamente no paginado según decisión del solicitante.

## 8. Modificaciones realizadas

- **Pruebas:** no se modificaron pruebas de HU-050; se creó una prueba de HU-047 separada para su endpoint.
- **Fixtures/helpers/scripts/CI:** ninguno.
- **Documentación:** este informe.
- **Archivos funcionales:** ninguno modificado.

## 9. Matriz de cumplimiento del DoD

| Elemento                                          | Estado                          | Evidencia                                                                          |
| ------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------- |
| Tutor/aliado ven solo pedidos asociados           | Aprobado en prueba API mockeada | Pruebas de pertenencia y denegación de tercero.                                    |
| Estado, producto, precio y cantidad               | Aprobado en prueba API mockeada | Contrato exacto de ítems; nombre actual y precio persistido.                       |
| Pedido sin ítems/listado vacío y acceso a detalle | Aprobado                        | Respuestas `[]`, detalle con `items: []`, detalle tienda/tutor.                    |
| Aislamiento sobre persistencia real               | Parcial                         | SQL de repositorio inspeccionada; no hubo prueba endpoint contra DB.               |
| OpenAPI actualizado                               | Aprobado por inspección         | Decoradores en rutas de lista/detalle; no se valida snapshot del esquema generado. |

## 10. Resultado final

**APROBADA CON OBSERVACIONES.** Los contratos, datos solicitados, aislamiento y casos vacíos tienen pruebas automatizadas. Falta comprobar filtros y datos con PostgreSQL real desde la API. El formato global y build web también quedan pendientes y evitan clasificar la verificación CI completa como aprobada.
