# Reporte de testing — HU-049

## 1. Identificación

- **HU:** HU-049 — Cancelar pedidos antes del despacho.
- **Especificación:** [HU-049-cancelar-pedidos-tutor.md](HU-049-cancelar-pedidos-tutor.md).
- **Tareas:** [HU-049-tareas-taiga.md](HU-049-tareas-taiga.md).
- **Fecha:** 2026-11-29 (America/Bogota).
- **Rama / commit:** `dev/Jhonier` / `12c2ee0`.
- **Entorno:** Docker Compose; Supertest con `DatabaseService` simulado; PostgreSQL local para pruebas SQL transaccionales.
- **Herramientas:** pnpm 10.34.9, Jest, Supertest, PostgreSQL 17, Prettier, ESLint, TypeScript, Nodemailer.

## 2. Resumen de la auditoría

La suite existente cubre cancelación en PENDIENTE/CONFIRMADO, estados no cancelables, propiedad, conflicto de actualización y destinatario interno/correo. Una prueba unitaria inspecciona el contenido del correo. El smoke test SQL verifica que el trigger restituya el stock y registre estado/actor/fecha, además de impedir cancelar después de DESPACHADO.

Pasaron las pruebas workspace: 43 suites/662 pruebas API, 18/278 shared y 7/29 web; también `db:test`, lint y typecheck. El formato global falla por ocho archivos preexistentes. El build workspace falla en prerender Next.js `/_global-error`; API y Figma sí compilaron. No se restableció la base de datos ni se añadieron pedidos demo.

## 3. Matriz de cobertura de criterios

| Criterio                                                                      | Tipo             | Archivo                                                          | Estado   | Evidencia                                                                                                                            |
| ----------------------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Tutor cancela pedido propio antes del despacho.                               | API              | `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts`              | Cubierto | PENDIENTE y CONFIRMADO responden 200 y CANCELADO.                                                                                    |
| Despachado/posteriores rechazan y comunican causa; pedido ajeno no se revela. | API              | `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts`              | Cubierto | DESPACHADO, ENTREGADO, CANCELADO → 409 con estado/causa; ajeno → 404.                                                                |
| Actualización, historial e inventario siguen reglas acordadas.                | SQL + inspección | `db/tests/veto_pruebas.sql`; `db/migrations/0001_baseline.sql`   | Parcial  | SQL prueba reposición de stock e historial atribuible. No ejercita desde API una transacción real ni rollback ante fallo intermedio. |
| Aviso al aliado relacionado.                                                  | API + unitario   | `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts`              | Cubierto | Verifica destinatario interno, correo y contenido del mensaje. SMTP está mockeado.                                                   |
| Cancelación concurrente no se aplica dos veces.                               | API + inspección | `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts`; repositorio | Parcial  | Simula UPDATE condicional sin filas y verifica 409; no crea concurrencia real entre transacciones.                                   |

## 4. Pruebas implementadas o modificadas

No se añadieron ni modificaron pruebas propias de HU-049 en esta auditoría. Archivo existente y ejecutado:

| Archivo                                             | Tipo          | Escenarios cubiertos                                                             | Acción                            |
| --------------------------------------------------- | ------------- | -------------------------------------------------------------------------------- | --------------------------------- |
| `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts` | API y unidad  | Estados cancelables/no cancelables, propiedad, conflictos, notificación y correo | Existente; ejecutado sin cambios. |
| `db/tests/veto_pruebas.sql`                         | Base de datos | Transición, stock, actor, historial, fecha, estados finales                      | Existente; ejecutado sin cambios. |

La prueba nueva HU-047 comprueba la regla vinculada de que una transición iniciada por tienda avisa al tutor y no al aliado.

## 5. Resultados de ejecución

| Control           | Resultado            | Evidencia                                                                                                                              |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Formato global    | Fallido              | Ocho archivos preexistentes detectados por `docker compose run --rm --build --no-deps api pnpm format:check`.                          |
| Lint              | Aprobado             | `docker compose run --rm --no-deps api pnpm lint`.                                                                                     |
| Tipado            | Aprobado             | `docker compose run --rm --no-deps api pnpm typecheck`.                                                                                |
| Build             | Fallido parcialmente | Error Next en prerender `/_global-error`: `Cannot read properties of null (reading 'useContext')`; API/Figma compilan.                 |
| Pruebas workspace | Aprobado             | API 43/662, shared 18/278, web 7/29; total 68 suites/969 pruebas; `docker compose run --rm --build --no-deps api pnpm test`.           |
| Pruebas HU-049    | Aprobado             | Suite HU-049 incluida en ejecución focal y full; casos de notificación/correo y estados pasaron.                                       |
| Base de datos     | Aprobado             | `docker compose run --rm --no-deps api pnpm db:test`: todas las pruebas pasaron; el script ejecuta `ROLLBACK`.                         |
| Cobertura         | Observada            | Ejecución focal combinada: `pedidos.service.ts` 95.52% statements, 79.31% branches, 100% functions, 95.31% lines. Sin umbral definido. |
| CI remoto         | No verificado        | Workflow inspeccionado, sin resultado remoto disponible; dos checks globales no pasan localmente.                                      |

## 6. Cobertura de código

Jest focal de cuatro HUs: `pedidos-tutor.controller.ts` y `pedidos.controller.ts` 100% en statements, branches, functions y lines; `pedidos.repository.ts` 100% statements/functions/lines y 91.66% branches; `pedidos.service.ts` 95.52% statements, 79.31% branches, 100% functions y 95.31% lines. Comercio completo: 65.72% statements, 40.47% branches, 46.42% functions y 65.35% lines. No existe umbral configurado; los resultados no equivalen a cobertura integral del workspace.

## 7. Defectos encontrados

| ID        | Categoría           | Evidencia / resultado                                                                                                                                                          | Estado                                                                         |
| --------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| QA-049-01 | Integración         | La prueba HTTP usa DB mock; la prueba SQL del trigger corre aparte. No se prueba un rollback de API+stock bajo fallo intermedio contra PostgreSQL.                             | Observación pendiente; no se detectó incumplimiento en las pruebas ejecutadas. |
| QA-049-02 | Integración externa | SMTP mockeado; no se ejercitó Mailpit. La especificación establece que fallo de correo no debe revertir cancelación, pero ese camino no está cubierto por la suite encontrada. | Falta prueba automatizada del manejo de fallo SMTP best effort.                |
| QA-049-03 | Formato/build       | Formato global falla en archivos preexistentes; Next build falla en `/_global-error`.                                                                                          | Pendiente general, no se modificó lógica funcional.                            |

## 8. Modificaciones realizadas

- **Pruebas:** se creó `apps/api/test/hu047-cambiar-estado-pedido.spec.ts` para cobertura HU-047 y regla transversal de destinatario.
- **Pruebas HU-049:** sin cambios.
- **Fixtures/helpers/scripts/CI:** sin cambios.
- **Documentación:** este informe.
- **Archivos funcionales:** ninguno modificado.

## 9. Matriz de cumplimiento del DoD

| Elemento                                                  | Estado                   | Evidencia                                                                                     |
| --------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| Solo tutor propietario cancela antes de DESPACHADO        | Aprobado en API mockeada | Estados permitidos responden 200; pedido ajeno 404.                                           |
| Estados despachado/posteriores se rechazan con causa      | Aprobado                 | Tres estados no cancelables responden 409 y exponen estado/causa.                             |
| Estado, historial y stock cambian en la misma transacción | Parcial                  | SQL verifica trigger y rollback global de script; no prueba unidad atómica del endpoint real. |
| Notificación al aliado según HU-048-II                    | Aprobado por mock        | Destinatario, referencia y llamada a correo comprobados.                                      |
| Pruebas de acceso y conflicto                             | Aprobado parcialmente    | Propiedad, rol y actualización condicional comprobados; carrera concurrente real pendiente.   |

## 10. Resultado final

**APROBADA CON OBSERVACIONES.** Los criterios de cancelación, estados límite y destinatarios pasan pruebas y el trigger SQL de stock/historial supera los casos existentes. Falta mayor evidencia integrada para atomicidad y concurrencia reales y para el fallo SMTP best effort. El formato global y el build web impiden considerar aprobada la cadena CI completa; no se identificó defecto funcional reproducible de HU-049.
