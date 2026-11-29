# Reporte de testing — HU-047

## 1. Identificación

- **HU:** HU-047 — Cambiar el estado de los pedidos.
- **Especificación:** [HU-047-cambiar-estado-pedidos.md](HU-047-cambiar-estado-pedidos.md).
- **Tareas:** [HU-047-tareas-taiga.md](HU-047-tareas-taiga.md).
- **Fecha:** 2026-11-29 (America/Bogota).
- **Rama / commit:** `dev/Jhonier` / `12c2ee0`.
- **Entorno:** Docker Compose; suite API con base simulada; smoke test SQL con PostgreSQL local transaccional.
- **Herramientas:** pnpm 10.34.9, Jest, Supertest, PostgreSQL 17, Prettier, ESLint, TypeScript, Nest build.

## 2. Resumen de la auditoría

Inicialmente no existía una prueba API dedicada a HU-047. Se agregó una suite Supertest que cubre transiciones autorizadas, transiciones inválidas, autorización, validación y notificación al tutor. Las pruebas API usan una base simulada; la prueba SQL real existente verifica los triggers de transición e historial dentro de una transacción que termina en `ROLLBACK`.

La ejecución final pasó: 43 suites/662 pruebas API, 18 suites/278 pruebas compartidas y 7 suites/29 pruebas web. El lint y el typecheck pasaron. `format:check` falla por ocho archivos preexistentes, ninguno de ellos es la nueva prueba. El build integral falla durante prerender de Next.js en `/_global-error`; las compilaciones de API y Figma finalizaron.

## 3. Matriz de cobertura de criterios

| Criterio                                                                                          | Tipo             | Archivo                                                                          | Estado   | Evidencia                                                                                                              |
| ------------------------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| La tienda administrada cambia PENDIENTE→CONFIRMADO, CONFIRMADO→DESPACHADO y DESPACHADO→ENTREGADO. | API              | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`                              | Cubierto | Tres casos HTTP 200; servicio verifica administrador y pedido asociado.                                                |
| Transiciones no permitidas se rechazan sin mutar el pedido.                                       | API + SQL        | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`; `db/tests/veto_pruebas.sql` | Cubierto | Saltos y estados finales responden 409; SQL rechaza PENDIENTE→ENTREGADO y reactivación.                                |
| Usuario no autorizado o pedido de otra tienda se rechaza.                                         | API              | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`                              | Cubierto | Tutor, aliado no administrador, sesión ausente y asociación ajena se prueban.                                          |
| Estado persiste y queda atribuido con fecha/hora en historial.                                    | SQL + inspección | `db/tests/veto_pruebas.sql`; `db/migrations/0001_baseline.sql`                   | Parcial  | Trigger probado por SQL para historial, actor y fecha; falta prueba de integración HTTP→PostgreSQL para este endpoint. |
| Cambio informa al tutor; el aliado no se notifica por su propio cambio.                           | API              | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`                              | Cubierto | Comprueba destinatario `tutor_id` en inserción de notificación y ausencia de evento para petición idempotente.         |

## 4. Pruebas implementadas o modificadas

| Archivo                                             | Tipo               | Escenarios                                                                                                                                               | Acción                    |
| --------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` | API / autorización | 3 transiciones válidas, 4 inválidas, cancelación por aliado, idempotencia, propiedad, rol, sesión, UUID y estado inválidos, destinatario de notificación | Creado en esta auditoría. |

Las suites `hu048-pedidos-aliado.spec.ts`, `hu049-cancelar-pedido-tutor.spec.ts` y `hu050-consultar-pedidos.spec.ts` ya existían y no se modificaron.

## 5. Resultados de ejecución

| Control               | Resultado            | Evidencia                                                                                                                                                                                                                                                                                                  |
| --------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato global        | Fallido              | `docker compose run --rm --build --no-deps api pnpm format:check`; advierte ocho archivos preexistentes: especificación HU-047, especificación/tareas HU-048-I, tareas HU-048-II/HU-049/HU-050, `docs/prompts/05_commit.md` y `frontend/web/next-env.d.ts`. La prueba nueva y los informes pasan Prettier. |
| Lint global           | Aprobado             | `docker compose run --rm --no-deps api pnpm lint`.                                                                                                                                                                                                                                                         |
| Tipado                | Aprobado             | `docker compose run --rm --no-deps api pnpm typecheck`.                                                                                                                                                                                                                                                    |
| Build                 | Fallido parcialmente | API y Figma compilan; `pnpm build` falla en Next.js al prerenderizar `/_global-error` (`useContext` sobre null), después de warnings de claves React.                                                                                                                                                      |
| Pruebas unitarias/API | Aprobado             | `docker compose run --rm --build --no-deps api pnpm test`: 43 suites/662 pruebas API; shared 18/278; web 7/29. Total: 68 suites/969 pruebas aprobadas.                                                                                                                                                     |
| Prueba API HU-047     | Aprobado             | `pnpm --filter @veto/api exec jest --runInBand --runTestsByPath test/hu047-cambiar-estado-pedido.spec.ts`: 10 casos aprobados en la suite focal; la ejecución focal conjunta de las 4 HUs pasó 4 suites/29 pruebas.                                                                                        |
| Integración HTTP→DB   | Pendiente            | Las pruebas de API mockean `DatabaseService`; no se ejecutó la API contra pedidos persistidos de PostgreSQL.                                                                                                                                                                                               |
| SQL / base de datos   | Aprobado             | `docker compose run --rm --no-deps api pnpm db:test`: `TODAS LAS PRUEBAS PASARON`; el script usa `ROLLBACK`.                                                                                                                                                                                               |
| Cobertura             | Observada            | Ejecución focal de cuatro archivos: comercio 65.72% statements, 40.47% branches, 46.42% functions, 65.35% lines. Detalle en sección 6. Sin umbral configurado.                                                                                                                                             |
| CI                    | No verificado remoto | Workflow local inspeccionado; no se consultó una ejecución remota. Build y formato local fallan, por tanto la cadena CI completa no está aprobada.                                                                                                                                                         |

## 6. Cobertura de código

Cobertura obtenida ejecutando conjuntamente las cuatro suites de pedidos con Jest `--coverage` (no es cobertura integral del workspace ni un umbral configurado).

| Componente relacionado        | Statements | Branches | Functions |  Lines |
| ----------------------------- | ---------: | -------: | --------: | -----: |
| `pedidos.controller.ts`       |       100% |     100% |      100% |   100% |
| `pedidos-tutor.controller.ts` |       100% |     100% |      100% |   100% |
| `pedidos.repository.ts`       |       100% |   91.66% |      100% |   100% |
| `pedidos.service.ts`          |     95.52% |   79.31% |      100% | 95.31% |
| Módulo comercio completo      |     65.72% |   40.47% |    46.42% | 65.35% |

No hay umbral de cobertura definido en la configuración revisada. La cobertura de líneas no reemplaza la validación de persistencia real.

## 7. Defectos encontrados

| ID        | Categoría                         | Evidencia / resultado                                                                                                                                                                  | Estado                                                                  |
| --------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| QA-047-01 | Falta de prueba                   | No había prueba API específica para el endpoint de cambio de estado.                                                                                                                   | Corregido en testing: suite creada.                                     |
| QA-047-02 | Cobertura de integración limitada | El endpoint se prueba con `DatabaseService` simulado; el trigger se valida aparte mediante SQL con rollback. No se comprueba transacción HTTP/API contra PostgreSQL.                   | Pendiente como observación de calidad.                                  |
| QA-047-03 | Calidad de formato                | `format:check` informa ocho archivos existentes fuera del archivo de prueba añadido.                                                                                                   | Pendiente; fuera del alcance funcional y no se alteraron esos archivos. |
| QA-047-04 | Build/entorno                     | Build de workspace falla en prerender Next.js `/_global-error` por `Cannot read properties of null (reading 'useContext')`. La compilación API concluyó al construir la imagen Docker. | Pendiente de diagnóstico por el responsable de web/build.               |

No se observó un defecto funcional en los escenarios cubiertos. Las transiciones de negocio se dan por las indicadas en la especificación y el trigger actual; la definición del negocio debe seguir siendo la fuente autorizada de la matriz.

## 8. Modificaciones realizadas

- **Pruebas:** se creó `apps/api/test/hu047-cambiar-estado-pedido.spec.ts`.
- **Fixtures/helpers:** no se modificaron.
- **Scripts/configuración CI:** no se modificaron.
- **Documentación:** este informe.
- **Archivos funcionales:** ninguno modificado.

## 9. Matriz de cumplimiento del DoD

| Elemento                                               | Estado                  | Evidencia                                                                                                                      |
| ------------------------------------------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Tienda administrada cambia solo pedido asociado        | Aprobado en prueba API  | Casos autorizado, usuario de otra tienda y tutor.                                                                              |
| Transiciones permitidas y errores por inválidas        | Aprobado                | Casos HTTP y restricciones SQL existentes.                                                                                     |
| Estado persistido e historial actor/fecha              | Parcial                 | Trigger probado vía SQL; falta flujo HTTP conectado a DB real.                                                                 |
| Pruebas de rol, propiedad, transiciones y concurrencia | Parcial                 | Rol/propiedad/transiciones cubiertos; carrera real no se prueba concurrentemente. Bloqueo `FOR UPDATE` inspeccionado.          |
| OpenAPI documenta contrato y errores                   | Aprobado por inspección | Decoradores `ApiOperation`/`ApiResponse` en `pedidos.controller.ts`; no hay prueba automatizada de documento OpenAPI generado. |

## 10. Resultado final

**APROBADA CON OBSERVACIONES.** Los comportamientos de HU-047 tienen cobertura API y el mecanismo SQL de historial/transiciones pasa sus pruebas. Quedan como observaciones la falta de integración HTTP→PostgreSQL y que la cadena integral de calidad no está verde por el formato preexistente y el fallo de prerender web. Para obtener aprobación plena, añadir prueba de integración aislada contra PostgreSQL y resolver esos dos controles generales. La base local no se reseteó y las pruebas SQL finalizaron con rollback.
