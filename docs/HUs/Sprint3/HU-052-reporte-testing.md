# Reporte de testing — HU-052

## 1. Identificación

- **HU:** HU-052 — Enviar y consultar notificaciones internas en la aplicación.
- **Especificación:** `HU-052-notificaciones-internas-app.md`.
- **Tareas:** `HU-052-tareas-taiga.md`.
- **Fecha:** 2026-12-02.
- **Rama / commit evaluado:** `dev/Jhonier` / `4eb4a0a`.
- **Entorno:** Windows, Node.js 22.14.0, Docker Compose y PostgreSQL 17.
- **Herramientas:** Jest, Supertest, SQL de prueba, Prettier, ESLint y TypeScript.

## 2. Resumen de la auditoría

Se contrastaron el endpoint `GET /api/notificaciones`, `NotificacionesService`, los emisores en reservas/cierre/pedidos y la migración `0024_hu052_notificaciones_idempotencia.sql`. Las pruebas cubren consulta privada mediante sesión simulada, campos, listado vacío, falta de sesión, error de consulta e idempotencia lógica. La suite SQL local verifica la restricción persistente de unicidad y la FK.

La API inició correctamente (`/api/health` → `200`) y el GET sin sesión real devolvió `401`. No se realizó un GET autenticado contra PostgreSQL real; el aislamiento de respuesta autenticada se verifica con la prueba de API basada en DB falsa y la consulta SQL filtrada por el usuario de sesión.

No se modificó lógica funcional. No se añadieron pruebas porque la cobertura de las operaciones implementadas ya estaba presente; los eventos dependientes de operaciones inexistentes se reportan como pendientes, no se simularon como implementados.

## 3. Matriz de cobertura de criterios

| Criterio                                                                    | Tipo                  | Evidencia                                                                    | Estado                          | Observaciones                                                                                                             |
| --------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| GET autenticado devuelve solo filas propias                                 | API/SQL inspeccionado | `hu052-notificaciones.spec.ts`                                               | Cubierto con DB falsa           | Comprueba `usuario_id` de sesión en parámetro SQL; no hay lectura autenticada live.                                       |
| Respuesta acordada y orden cronológico inverso                              | API/SQL inspeccionado | `hu052-notificaciones.spec.ts`                                               | Cubierto                        | Comprueba forma/campos, orden y ausencia de `leida_en`.                                                                   |
| Lista vacía válida                                                          | API                   | `hu052-notificaciones.spec.ts`                                               | Cubierto                        | `{ notificaciones: [] }`.                                                                                                 |
| Sesión requerida                                                            | API                   | `hu052-notificaciones.spec.ts`; API live                                     | Cubierto                        | Sin sesión, `401`; no consulta filas en test.                                                                             |
| Error de lectura produce error HTTP                                         | API                   | `hu052-notificaciones.spec.ts`                                               | Cubierto                        | `500` con DB falsa.                                                                                                       |
| Una notificación por evento-destinatario; eventos distintos sí se conservan | Servicio/SQL          | `hu052-notificaciones.spec.ts`, `db/tests/veto_pruebas.sql`                  | Cubierto                        | Se comprueba `ON CONFLICT` y restricción única persistente `usuario_id, evento_clave`.                                    |
| Eventos preexistentes de pedido y cierre de cita                            | API/SQL               | suites de pedidos y `hu032-hu033-cierre-de-cita.spec.ts`, `veto_pruebas.sql` | Cubierto para emisores actuales | Cubre cambios de pedido y finalización/inasistencia.                                                                      |
| Aceptación y rechazo notifican al tutor                                     | Inspección            | `gestion-citas` y `reservas`                                                 | Pendiente por dependencia       | No se encontró una operación backend de aceptación/rechazo a la cual integrar el evento.                                  |
| Cancelación/reprogramación notifica solo a contraparte                      | API/servicio          | `hu031-reservar-cita.spec.ts`                                                | Parcial                         | Cubre cancelación/reprogramación iniciada por tutor. Las operaciones equivalentes iniciadas por aliado no se encontraron. |
| Rechazo no crea además cancelación genérica                                 | Inspección            | búsqueda de transiciones y emisores                                          | Pendiente por dependencia       | No hay operación de rechazo en el Backend actual.                                                                         |
| Error de escritura no revierte operación principal                          | Servicio/API          | pruebas de cierre de cita, pedidos y reserva                                 | Parcial                         | Patrones de notificación con `crearSinRomper`; no todas las transiciones nuevas existen.                                  |
| OpenAPI documenta GET sin incluir HU-054                                    | Inspección            | controlador/módulo `notificaciones`                                          | Cubierto                        | No se modifica `leida_en` ni se marca como leída.                                                                         |

## 4. Pruebas implementadas o modificadas

| Archivo                                            | Tipo                      | Escenarios cubiertos                                          | Acción                          |
| -------------------------------------------------- | ------------------------- | ------------------------------------------------------------- | ------------------------------- |
| `apps/api/test/hu052-notificaciones.spec.ts`       | API/servicio con DB falsa | Campos, aislamiento SQL, vacío, 401, error 500, deduplicación | Existente, ejecutado            |
| `apps/api/test/hu031-reservar-cita.spec.ts`        | API con DB falsa          | Cancelación/reprogramación por tutor y destinatario aliado    | Existente, ejecutado            |
| `apps/api/test/hu032-hu033-cierre-de-cita.spec.ts` | API con DB falsa          | Notificaciones de cierre                                      | Existente, ejecutado            |
| `db/tests/veto_pruebas.sql`                        | SQL integración           | Rechazo de duplicado para igual clave y destinatario          | Existente, ejecutado en Compose |

## 5. Resultados de ejecución

| Control                         | Resultado             | Evidencia                                                                                            |
| ------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------- |
| Formato de repositorio          | Fallido               | `pnpm format:check` → exit 1 por `docs/HUs/HU-051-enviar-correos-eventos.md`, fuera de esta HU.      |
| Lint                            | Aprobado              | `pnpm lint` → exit 0.                                                                                |
| Tipado                          | Aprobado              | `pnpm typecheck` → exit 0.                                                                           |
| Build                           | Aprobado              | `pnpm build` → exit 0.                                                                               |
| Pruebas HU relacionadas         | Aprobado              | 7 suites/120 pruebas inicialmente; suite final HU-052 incluida en la ejecución completa.             |
| Pruebas canónicas del workspace | Aprobado              | `pnpm test` → API 60 suites/771; shared 19/286; web 7/29.                                            |
| PostgreSQL / reglas SQL         | Aprobado local        | PowerShell: `$env:DATABASE_URL = 'postgres://veto:veto@127.0.0.1:5440/veto'; pnpm db:test` → exit 0. |
| API en ejecución                | Aprobado parcialmente | `/api/health` → `200`; GET sin sesión → `401`.                                                       |
| Cobertura API                   | Reportada             | `notificaciones.service.ts`: 96.15% statements, 50% branches, 100% functions, 100% lines.            |
| CI remoto                       | No verificado         | Sin ejecución remota ni push.                                                                        |

No hay umbral de cobertura configurado. No se probó con una sesión autenticada contra la API live.

## 6. Cobertura de código

| Componente              | Statements | Branches | Functions |   Lines |
| ----------------------- | ---------: | -------: | --------: | ------: |
| Módulo `notificaciones` |     97.67% |   50.00% |   100.00% | 100.00% |
| `NotificacionesService` |     96.15% |   50.00% |   100.00% | 100.00% |

La rama no cubierta del servicio corresponde al manejo alternativo de errores de escritura; la cobertura de líneas no prueba transiciones todavía inexistentes.

## 7. Defectos encontrados

| ID        | Categoría                | Descripción / evidencia                                                                                                                                                                                                                                                                                           | Estado                                                                                  |
| --------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| QA-052-01 | Configuración de calidad | El control de formato general falla por la especificación HU-051.                                                                                                                                                                                                                                                 | Pendiente; bloquea CI verde.                                                            |
| QA-052-02 | Dependencia funcional    | No se encontraron operaciones de aceptación/rechazo ni cancelación/reprogramación iniciadas por aliado. No se pueden verificar los eventos de esas ramas.                                                                                                                                                         | Pendiente en HUs responsables.                                                          |
| QA-052-03 | Evidencia de API         | El GET autenticado se prueba con base falsa; la comprobación live solo confirma el `401` anónimo.                                                                                                                                                                                                                 | Observación de integración; falta sesión real de prueba.                                |
| QA-052-04 | Entorno                  | Una primera invocación de `pnpm db:test` heredó el `DATABASE_URL` no local de `.env` y falló por falta de `evento_clave`. El SQL está dentro de `BEGIN`/`ROLLBACK`; el cierre de conexión revierte la transacción. Se detuvo todo acceso externo y la ejecución posterior usó exclusivamente la DB Compose local. | Sin cambios persistentes de prueba esperados en el destino externo; no se repitió allí. |
| QA-052-05 | Seguridad operativa      | Se detectaron valores SMTP en `.env.example`; se vaciaron tras autorización y no se utilizaron.                                                                                                                                                                                                                   | Rotar/revocar la credencial con el proveedor.                                           |

## 8. Modificaciones realizadas

- **Pruebas:** ninguna para HU-052; las pruebas existentes verifican el alcance implementado.
- **Documentación QA:** este informe.
- No se modificó API, migraciones, semillas ni frontend.

## 9. Matriz de cumplimiento del DoD

| DoD                                             | Estado                                  | Evidencia                                                 |
| ----------------------------------------------- | --------------------------------------- | --------------------------------------------------------- |
| GET autenticado, no paginado y aislado          | Cubierto con DB falsa; live anónimo 401 | `hu052-notificaciones.spec.ts`.                           |
| Campos acordados, vacío y sin `leida_en`        | Cubierto                                | Pruebas de contrato.                                      |
| Unicidad persistente por evento-destinatario    | Cubierto                                | Migración 0024 y prueba SQL de duplicado.                 |
| Pedidos y cierre de cita conservados            | Cubierto para eventos existentes        | Suites de pedidos/cierre y SQL.                           |
| Aceptación/rechazo                              | Pendiente de operación responsable      | No encontrados endpoints/servicios.                       |
| Cancelación/reprogramación según actor          | Parcial                                 | Tutor probado; operaciones de aliado ausentes.            |
| Fallo de escritura no revierte cambio principal | Parcial                                 | Patrón `crearSinRomper` y pruebas de emisores existentes. |
| OpenAPI no incluye HU-054                       | Cubierto por inspección                 | El endpoint solo consulta.                                |

## 10. Resultado final

**BLOQUEADA para aprobación integral.** La consulta, aislamiento probado, idempotencia persistente y emisores actuales pasan. Falta integrar/probar eventos cuya operación responsable aún no existe y el control obligatorio de formato del repositorio sigue fallando. No se clasifica como defecto de la HU que esas transiciones no se hayan creado aquí, pues la especificación las delega.

Para cerrar: habilitar una sesión de prueba real aislada, integrar eventos cuando existan sus operaciones responsables y resolver el formato pendiente en un cambio autorizado.
