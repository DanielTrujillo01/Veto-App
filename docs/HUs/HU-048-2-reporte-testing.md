# Reporte de testing — HU-048-II

## 1. Identificación

- **HU:** HU-048-II — Consultar pedidos y recibir cancelaciones como aliado tienda.
- **Especificación:** [HU-048-2-estado-pedidos-aliado.md](HU-048-2-estado-pedidos-aliado.md).
- **Tareas:** [HU-048-2-tareas-taiga.md](HU-048-2-tareas-taiga.md).
- **Fecha:** 2026-11-29 (America/Bogota).
- **Rama / commit:** `dev/Jhonier` / `12c2ee0`.
- **Entorno:** Docker Compose; pruebas API con base simulada; PostgreSQL local solo en prueba transaccional con rollback.
- **Herramientas:** pnpm 10.34.9, Jest, Supertest, PostgreSQL 17, Prettier, ESLint, TypeScript, Nest build.

## 2. Resumen de la auditoría

La consulta de pedidos de tienda prueba autorización, aislamiento por `aliado_id`, ítems y respuesta vacía. La comunicación de cancelación se prueba desde HU-049: se inserta notificación interna al administrador de la tienda y se solicita el correo del mismo destinatario; el servicio de correo se prueba por separado. No se envían avisos al aliado por los cambios ordinarios que él inicia.

La suite workspace pasó con API 43 suites/662 pruebas, shared 18/278 y web 7/29. La prueba SQL pasó con rollback; lint y typecheck pasaron. `format:check` falla por ocho archivos preexistentes y el build de workspace falla en prerender Next.js `/_global-error`; API/Figma compilan.

## 3. Matriz de cobertura de criterios

| Criterio                                                             | Tipo             | Archivo                                             | Estado            | Evidencia                                                                                                                 |
| -------------------------------------------------------------------- | ---------------- | --------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Aliado lista estado actual solo para pedidos de su tienda.           | API              | `apps/api/test/hu048-pedidos-aliado.spec.ts`        | Cubierto          | Query restringida por tienda; caso aliado no administrador devuelve 403; lista vacía retorna `[]`.                        |
| La cancelación notifica al aliado correspondiente.                   | API              | `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts` | Cubierto en parte | Verifica destinatario de notificación interna y llamada al correo con datos del administrador asociado.                   |
| Aviso y consulta muestran el mismo pedido/estado y no exponen otros. | API + inspección | Suites HU-048-II/HU-049                             | Parcial           | El listado y el evento usan misma referencia; API usa mocks y no comprueba estado/canal enlazados contra PostgreSQL real. |
| Cambios ordinarios propios del aliado no notifican a ese aliado.     | API              | `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` | Cubierto          | Destinatario del evento ordinario es el tutor; no se dirige al aliado.                                                    |

## 4. Pruebas implementadas o modificadas

| Archivo                                             | Tipo                             | Escenarios                                               | Acción                                             |
| --------------------------------------------------- | -------------------------------- | -------------------------------------------------------- | -------------------------------------------------- |
| `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` | API / regresión de destinatarios | Notificación ordinaria dirigida al tutor, no a la tienda | Creado en esta auditoría; cubre regla relacionada. |

Las pruebas HU-048-II y HU-049 ya existían y no se modificaron.

## 5. Resultados de ejecución

| Control              | Resultado                     | Evidencia                                                                                                                                                     |
| -------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Formato global       | Fallido                       | `docker compose run --rm --build --no-deps api pnpm format:check`; ocho advertencias preexistentes. La prueba nueva y los informes pasan Prettier.            |
| Lint                 | Aprobado                      | `docker compose run --rm --no-deps api pnpm lint`.                                                                                                            |
| Tipado               | Aprobado                      | `docker compose run --rm --no-deps api pnpm typecheck`.                                                                                                       |
| Build                | Fallido parcialmente          | API/Figma compilados; build Next falla al prerender `/_global-error` con `useContext` sobre null.                                                             |
| Pruebas workspace    | Aprobado                      | API 43/662; shared 18/278; web 7/29; total 68 suites/969 pruebas. `docker compose run --rm --build --no-deps api pnpm test`.                                  |
| Pruebas relacionadas | Aprobado                      | HU-048-II/HU-049 dentro de suite focal conjunta: cuatro suites/29 pruebas aprobadas.                                                                          |
| Persistencia SQL     | Aprobado con alcance limitado | `docker compose run --rm --no-deps api pnpm db:test`, `TODAS LAS PRUEBAS PASARON`, rollback. No se hace llamada HTTP real contra la DB.                       |
| Cobertura            | Observada                     | En ejecución focal conjunta: controladores/repositorio de pedidos 100% líneas; servicio 95.31% líneas; módulo comercio 65.35% líneas. Sin umbral configurado. |
| CI                   | No verificado remoto          | Workflow revisado localmente; no se verificó ejecución remota. Formato/build local no están verdes.                                                           |

## 6. Cobertura de código

Cobertura focal Jest de las cuatro suites de pedidos: `pedidos.controller.ts` 100% statements/branches/functions/lines; `pedidos.repository.ts` 100% statements/functions/lines y 91.66% branches; `pedidos.service.ts` 95.52% statements, 79.31% branches, 100% functions y 95.31% lines. El módulo comercio completo obtiene 65.72% statements, 40.47% branches, 46.42% functions y 65.35% lines. No hay umbral definido; no es cobertura integral de workspace.

## 7. Defectos encontrados

| ID          | Categoría                  | Evidencia / resultado                                                                                                | Estado                                                                                     |
| ----------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| QA-048II-01 | Prueba/integración parcial | La notificación interna y la llamada SMTP se verifican con mocks; el correo no se entrega a Mailpit en la ejecución. | Observación: el canal correo está verificado por prueba unitaria, no por integración SMTP. |
| QA-048II-02 | Integración API/DB         | El endpoint lista vía DB simulada; SQL ejecuta rollback separado.                                                    | Pendiente: integración sobre base de testing aislada.                                      |
| QA-048II-03 | Formato                    | Ocho archivos preexistentes hacen fallar `format:check`.                                                             | Pendiente fuera del alcance de esta HU.                                                    |
| QA-048II-04 | Build                      | Prerender Next falla para `/_global-error`.                                                                          | Pendiente de diagnóstico web/build.                                                        |

No se observó fuga de pedidos en los escenarios comprobados. La garantía de aislamiento se probó mediante autorización y filtro SQL inspeccionado, sin test HTTP→DB real.

## 8. Modificaciones realizadas

- **Pruebas:** creación de `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` para regla de destinatarios de cambio ordinario.
- **Fixtures/helpers:** ninguno.
- **Scripts/CI:** ninguno.
- **Documentación:** este reporte.
- **Archivos funcionales:** ninguno.

## 9. Matriz de cumplimiento del DoD

| Elemento                                                         | Estado                                       | Evidencia                                                                                             |
| ---------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Listado solo de tienda administrada                              | Aprobado en API mockeada                     | Casos de lista, tienda ajena, no aliado y vacío.                                                      |
| Cancelación notifica dentro de aplicación y por correo al aliado | Aprobado por pruebas unitarias/API mockeadas | HU-049 inspecciona destinatario interno y llamada SMTP; servicio de correo tiene prueba de contenido. |
| No se notifica al aliado por transiciones que inicia             | Aprobado en API mockeada                     | HU-047 verifica que la notificación ordinaria va al tutor.                                            |
| Consistencia entre estado y comunicación                         | Parcial                                      | La lógica usa la respuesta del UPDATE; no existe integración real con PostgreSQL/SMTP en pruebas.     |
| OpenAPI                                                          | Aprobado por inspección                      | Decoradores de endpoint documentados en controlador de comercio; no se prueba el documento generado.  |

## 10. Resultado final

**APROBADA CON OBSERVACIONES.** Los criterios funcionales tienen pruebas API/unitarias y la regla de destinatarios está comprobada. Para mayor confianza falta comprobar el flujo integrado contra una base aislada y el envío mediante Mailpit. Formato y build generales fallan por problemas no específicos de esta HU, así que la validación completa del pipeline queda pendiente.
