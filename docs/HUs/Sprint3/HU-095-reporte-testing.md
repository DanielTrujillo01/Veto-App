# Reporte de testing — HU-095

## 1. Identificación

- **HU:** HU-095 — Enviar correo de confirmación al enviar solicitud de adopción.
- **Especificación:** `HU-095-correo-confirmacion-solicitud-adopcion.md`.
- **Tareas:** `HU-095-tareas-taiga.md`.
- **Fecha:** 2026-12-02.
- **Rama / commit evaluado:** `dev/Jhonier` / `4eb4a0a`.
- **Entorno:** Windows, Node.js 22.14.0, Docker Compose, PostgreSQL 17 y Mailpit local.
- **Herramientas:** Jest, Supertest, SQL de prueba, ESLint, Prettier y TypeScript.

## 2. Resumen de la auditoría

Se revisaron el flujo HU-090 de creación de solicitud, su transacción, consulta post-commit de destinatario/mascota y `CorreoService`. Las pruebas verifican contenido en español sin UUID, intento único SMTP, registro de fallo, preservación de la solicitud si falla la preparación de datos y el flujo de solicitud completa sin cambiar su respuesta HTTP.

La suite de HU-090 usa DB falsa y SMTP simulado; la prueba SQL local verifica la restricción de solicitud activa duplicada. Mailpit estuvo saludable en Compose, pero no se realizó envío real desde el endpoint ni se consultó su bandeja. La API inició (`/api/health` → `200`); sin sesión, el GET privado de notificaciones respondió `401`.

No se modificó lógica funcional ni se añadieron pruebas porque los criterios principales de HU-095 ya tienen casos unitarios/API en las suites actuales.

## 3. Matriz de cobertura de criterios

| Criterio                                                         | Tipo                  | Evidencia                                                                     | Estado                | Observaciones                                                                                    |
| ---------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------ |
| Correo solo después de persistir solicitud                       | Servicio/API          | `hu095-correo-solicitud-adopcion.spec.ts`, `hu090-solicitud-adopcion.spec.ts` | Cubierto con DB falsa | El orden esperado es creación/commit y luego preparación del correo.                             |
| Destinatario del tutor autenticado, datos de mascota persistidos | API/SQL inspeccionado | `hu090-solicitud-adopcion.spec.ts`, `hu095-correo-solicitud-adopcion.spec.ts` | Cubierto con DB falsa | Query usa identidad persistida; no se toma correo del cliente.                                   |
| Asunto/cuerpo en español, nombre visible, sin UUID               | Unitario              | `hu095-correo-solicitud-adopcion.spec.ts`                                     | Cubierto              | Comprueba asunto, texto y ausencia de IDs de tutor, mascota y solicitud.                         |
| Un solo intento, sin reintento SMTP                              | Unitario/API          | `hu095-correo-solicitud-adopcion.spec.ts`, `hu090-solicitud-adopcion.spec.ts` | Cubierto              | Verifica una invocación y que segundo envío de solicitud no duplica el registro.                 |
| Fallo SMTP/post-commit no cambia 201 ni revierte solicitud       | API/servicio          | `hu090-solicitud-adopcion.spec.ts`, `hu095-correo-solicitud-adopcion.spec.ts` | Cubierto con dobles   | Falla SMTP y preparación; se conserva respuesta/solicitud.                                       |
| Solicitud duplicada activa no se crea                            | SQL/API               | `hu090-solicitud-adopcion.spec.ts`, `veto_pruebas.sql`                        | Cubierto              | Conflicto activo devuelve 409 y restricción SQL evita duplicados.                                |
| No añadir endpoint ni ampliar respuesta                          | API                   | `hu090-solicitud-adopcion.spec.ts`                                            | Cubierto              | Se comprueba el conjunto de campos de respuesta actual.                                          |
| Entrega real a SMTP local                                        | Integración           | Compose Mailpit                                                               | No comprobado         | Mailpit estaba disponible, pero los tests usan transporte falso y no verifican mensaje recibido. |

## 4. Pruebas implementadas o modificadas

| Archivo                                                 | Tipo              | Escenarios cubiertos                                                                    | Acción               |
| ------------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------------- | -------------------- |
| `apps/api/test/hu095-correo-solicitud-adopcion.spec.ts` | Unitario/servicio | Plantilla, privacidad, fallo de SMTP de un intento, fallo preparando correo post-commit | Existente, ejecutado |
| `apps/api/test/hu090-solicitud-adopcion.spec.ts`        | API con DB falsa  | Flujo por pasos, creación, contrato 201, duplicado, respuesta ante correo fallido       | Existente, ejecutado |
| `db/tests/veto_pruebas.sql`                             | SQL integración   | Unicidad de solicitud activa                                                            | Existente, ejecutado |

## 5. Resultados de ejecución

| Control                         | Resultado      | Evidencia                                                                                            |
| ------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| Formato de repositorio          | Fallido        | `pnpm format:check` → exit 1 por formato de `docs/HUs/HU-051-enviar-correos-eventos.md`, no HU-095.  |
| Lint                            | Aprobado       | `pnpm lint` → exit 0.                                                                                |
| Tipado                          | Aprobado       | `pnpm typecheck` → exit 0.                                                                           |
| Build                           | Aprobado       | `pnpm build` → exit 0.                                                                               |
| Pruebas HU relacionadas         | Aprobado       | Suites `hu095`, `hu090` y dependencias incluidas en ejecución enfocada y suite completa.             |
| Pruebas canónicas del workspace | Aprobado       | `pnpm test` → API 60 suites/771; shared 19/286; web 7/29.                                            |
| PostgreSQL / reglas SQL         | Aprobado local | PowerShell: `$env:DATABASE_URL = 'postgres://veto:veto@127.0.0.1:5440/veto'; pnpm db:test` → exit 0. |
| Arranque API / dependencias     | Aprobado       | Compose API health `200`; PostgreSQL y Mailpit saludables.                                           |
| Cobertura API                   | Reportada      | `AdopcionService`: 88.15% statements, 70.70% branches, 96.77% functions, 88.88% lines.               |
| CI remoto                       | No verificado  | Sin ejecución remota ni push.                                                                        |

No existe umbral de cobertura configurado. Los porcentajes de `AdopcionService` corresponden al módulo completo, no solo a las líneas HU-095.

## 6. Cobertura de código

| Componente        | Statements | Branches | Functions |  Lines |
| ----------------- | ---------: | -------: | --------: | -----: |
| `AdopcionService` |     88.15% |   70.70% |    96.77% | 88.88% |
| Módulo adopción   |     91.55% |   77.20% |    96.00% | 92.83% |
| `CorreoService`   |     64.28% |   50.70% |    73.68% | 66.00% |

No hay threshold configurado. Los tests no sustituyen una prueba de SMTP real; la política de un intento y persistencia se verifica con mocks y la suite SQL separada.

## 7. Defectos encontrados

| ID        | Categoría                | Descripción / evidencia                                                                                                                                                                                                                                                              | Estado                                                  |
| --------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| QA-095-01 | Configuración de calidad | `pnpm format:check` falla por la especificación HU-051, lo que deja rojo el gate común de CI.                                                                                                                                                                                        | Pendiente; fuera del alcance funcional HU-095.          |
| QA-095-02 | Integración              | No se validó que Mailpit reciba el correo originado por el endpoint con PostgreSQL real; los tests reemplazan SMTP y DB.                                                                                                                                                             | Observación; no hay fallo de la lógica observado.       |
| QA-095-03 | Entorno                  | La primera ejecución SQL heredó el `DATABASE_URL` no local de `.env` y falló por falta de `evento_clave`. El SQL de pruebas está en transacción con `ROLLBACK`; el cierre de conexión revierte la transacción abierta. La repetición se realizó explícitamente contra Compose local. | No se repitió ningún comando contra el destino externo. |
| QA-095-04 | Seguridad operativa      | Se detectaron valores SMTP en `.env.example`; tras autorización se dejaron vacíos y no se utilizaron.                                                                                                                                                                                | Rotar/revocar la credencial con el proveedor.           |

## 8. Modificaciones realizadas

- **Pruebas:** ninguna para HU-095; se reutilizaron suites existentes.
- **Documentación QA:** este informe.
- No se modificó el servicio de adopción, contrato, migraciones, semillas ni frontend.

## 9. Matriz de cumplimiento del DoD

| DoD                                                 | Estado                | Evidencia                                                              |
| --------------------------------------------------- | --------------------- | ---------------------------------------------------------------------- |
| Envío post-commit en endpoint HU-090                | Cubierto con DB falsa | Orden de operaciones en `hu095-correo-solicitud-adopcion.spec.ts`.     |
| Destinatario persistido del tutor y mascota visible | Cubierto con DB falsa | Query y argumentos verificados en pruebas.                             |
| Mensaje español sin IDs internos                    | Cubierto              | Aserciones del mensaje.                                                |
| Un intento SMTP y sin reintento                     | Cubierto              | `toHaveBeenCalledTimes(1)`; duplicado de solicitud devuelve conflicto. |
| Fallo no revierte ni cambia respuesta               | Cubierto con dobles   | `201` y solicitud conservados ante fallo.                              |
| Sin endpoint/contrato nuevo                         | Cubierto              | Forma de respuesta HU-090 preservada.                                  |
| Transporte real SMTP local                          | Pendiente             | Mailpit saludable, pero no se envió desde la app en esta auditoría.    |

## 10. Resultado final

**BLOQUEADA para aprobación integral del repositorio; HU-095 aprobada funcionalmente con observaciones.** Los tests funcionales relevantes y PostgreSQL local pasan. No se pudo dar sign-off completo porque el control obligatorio de formato falla en otro documento y falta una comprobación real endpoint → PostgreSQL → Mailpit.

Para cerrar: resolver el gate de formato en un cambio autorizado y agregar una prueba de integración aislada que verifique recepción en Mailpit sin cambiar el contrato HTTP.
