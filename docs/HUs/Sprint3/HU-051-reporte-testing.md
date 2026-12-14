# Reporte de testing — HU-051

## 1. Identificación

- **HU:** HU-051 — Enviar correos para registro, eliminación de cuenta y eventos de cita.
- **Especificación:** `HU-051-enviar-correos-eventos.md`.
- **Tareas:** `HU-051-tareas-taiga.md`.
- **Fecha:** 2026-12-02.
- **Rama / commit evaluado:** `dev/Jhonier` / `4eb4a0a`.
- **Entorno:** Windows, Node.js 22.14.0, Docker Compose, PostgreSQL 17 y Mailpit local.
- **Herramientas:** Jest, Supertest, Prettier, ESLint, TypeScript, Docker Compose.

## 2. Resumen de la auditoría

Se revisaron las pruebas del servicio de correo y los flujos de registro, baja de tutor, reservas, cancelación/reprogramación por tutor y adopción. El servicio SMTP es compartido y los fallos de envío se registran sin propagar una excepción. Los flujos de aceptación/rechazo de cita y cancelación/reprogramación iniciadas por aliado no existen actualmente; la especificación los condiciona a las HUs responsables de esas operaciones.

Se añadieron dos pruebas unitarias al servicio para confirmar el mensaje de eliminación al correo previo a anonimizar y distinguir destinatarios/asuntos de cita confirmada y solicitud pendiente. No se modificó lógica funcional.

La API inició con `GET /api/health` → `200`; una consulta anónima a `GET /api/notificaciones` respondió `401`. El SMTP real no se ejercitó desde los flujos de negocio; las pruebas aíslan el transporte mediante mocks.

## 3. Matriz de cobertura de criterios

| Criterio                                                                                            | Tipo           | Evidencia                                                                                         | Estado                    | Observaciones                                                                                                                                                      |
| --------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bienvenida tras crear tutor, aliado, fundación, veterinario y cuenta Google nueva                   | API/servicio   | `hu001-hu007-registro.spec.ts`, `hu078-registro-fundacion.spec.ts`, `hu003-google.spec.ts`        | Cubierto                  | Se comprueban destinatario y momento de creación; no se envía en el login/vínculo de una cuenta existente.                                                         |
| Baja conserva el correo anterior a anonimizar y avisa al tutor                                      | API/servicio   | `identidad-perfil.spec.ts`, `hu051-correo.service.spec.ts`                                        | Cubierto                  | Se prueba la ruta vigente de autoeliminación de tutor; no se amplían bajas de otros roles, según alcance.                                                          |
| Reserva `AGENDADA`: confirmación al tutor; `PENDIENTE`: recepción al tutor y aviso al administrador | API/servicio   | `hu031-reservar-cita.spec.ts`, `hu051-correo.service.spec.ts`                                     | Cubierto                  | Rutas y destinatarios comprobados con SMTP simulado.                                                                                                               |
| Aceptación/rechazo posterior                                                                        | Inspección     | `gestion-cita.service.ts`, `gestion-cita.controller.ts`                                           | Pendiente por dependencia | No se encontró operación backend de aceptación/rechazo que permita integrar o probar estos correos.                                                                |
| Cancelación/reprogramación por tutor                                                                | API/servicio   | `hu031-reservar-cita.spec.ts`, `hu051-correo.service.spec.ts`                                     | Cubierto                  | Incluye destinatario aliado, nueva fecha y notificación interna asociada.                                                                                          |
| Cancelación/reprogramación iniciada por aliado                                                      | Inspección     | módulos `reservas` y `gestion-citas`                                                              | Pendiente por dependencia | No se encontró operación correspondiente en el backend.                                                                                                            |
| No enviar correo por finalización/inasistencia                                                      | Inspección     | `gestion-cita.service.ts`                                                                         | Parcial                   | El servicio de cierre no invoca `CorreoService`; no hay una prueba de regresión explícita para ausencia de correo.                                                 |
| Fallo SMTP no revierte la operación                                                                 | Servicio/API   | `hu051-correo.service.spec.ts`, `hu090-solicitud-adopcion.spec.ts`, `hu031-reservar-cita.spec.ts` | Parcial                   | Se prueba el manejo SMTP en el servicio y persistencia post-commit en flujos relacionados; falta una prueba de transporte fallido acoplada a cada endpoint HU-051. |
| Mensajes en español, destinatario y datos mínimos                                                   | Unitario       | `hu051-correo.service.spec.ts`                                                                    | Parcial                   | Se verifican bienvenida, eliminación, confirmación, recepción, aviso pendiente, cancelación y reprogramación. Las operaciones de rechazo no existen.               |
| Sin endpoint nuevo, cola ni reintento                                                               | Inspección/API | OpenAPI y módulos examinados                                                                      | Cubierto                  | HU-051 agrega efectos secundarios a rutas existentes.                                                                                                              |

## 4. Pruebas implementadas o modificadas

| Archivo                                          | Tipo             | Escenarios                                                                                                         | Acción                         |
| ------------------------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| `apps/api/test/hu051-correo.service.spec.ts`     | Unitario         | Correo de eliminación al destinatario previo; asuntos y destinatarios de confirmación, recepción y aviso pendiente | Modificado; 2 pruebas añadidas |
| `apps/api/test/hu001-hu007-registro.spec.ts`     | API con DB falsa | Registro de tutor, aliado y veterinario                                                                            | Existente, ejecutado           |
| `apps/api/test/hu078-registro-fundacion.spec.ts` | API con DB falsa | Registro de fundación                                                                                              | Existente, ejecutado           |
| `apps/api/test/hu003-google.spec.ts`             | API con DB falsa | Alta Google y no duplicación                                                                                       | Existente, ejecutado           |
| `apps/api/test/identidad-perfil.spec.ts`         | API con DB falsa | Baja de tutor, autenticación y correo anterior                                                                     | Existente, ejecutado           |
| `apps/api/test/hu031-reservar-cita.spec.ts`      | API con DB falsa | Reserva, cancelación y reprogramación iniciadas por tutor                                                          | Existente, ejecutado           |

## 5. Resultados de ejecución

| Control                         | Resultado             | Evidencia                                                                                                                                                    |
| ------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Formato de repositorio          | Fallido               | `pnpm format:check` → exit 1; Prettier señala únicamente `docs/HUs/HU-051-enviar-correos-eventos.md`. No se modificó la especificación funcional durante QA. |
| Formato de prueba añadida       | Aprobado              | `pnpm exec prettier --check apps/api/test/hu051-correo.service.spec.ts` → exit 0.                                                                            |
| Lint                            | Aprobado              | `pnpm lint` → exit 0.                                                                                                                                        |
| Tipado                          | Aprobado              | `pnpm typecheck` → exit 0.                                                                                                                                   |
| Build                           | Aprobado              | `pnpm build` → exit 0.                                                                                                                                       |
| Pruebas HU relacionadas         | Aprobado              | 7 suites, 120 pruebas; en ejecución posterior, prueba HU-051 enfocada: 1 suite, 6 pruebas.                                                                   |
| Pruebas canónicas del workspace | Aprobado              | `pnpm test` → API 60 suites/771 pruebas; shared 19/286; web 7/29.                                                                                            |
| SQL / PostgreSQL                | Aprobado local        | PowerShell: `$env:DATABASE_URL = 'postgres://veto:veto@127.0.0.1:5440/veto'; pnpm db:test` → exit 0.                                                         |
| API en ejecución                | Aprobado parcialmente | Compose: `/api/health` → `200`; GET de notificaciones sin sesión → `401`.                                                                                    |
| Cobertura API                   | Reportada             | 60 suites/771 pruebas; exit 0 con timeout de cobertura 10 s. `CorreoService`: 64.28% statements, 50.70% branches, 73.68% functions, 66% lines.               |
| CI remoto                       | No verificado         | No se ejecutó workflow remoto ni se hizo push.                                                                                                               |

No hay umbrales de cobertura configurados en Jest. El porcentaje de `CorreoService` incluye todos sus métodos, no exclusivamente HU-051.

## 6. Cobertura de código

| Componente       | Statements | Branches | Functions |  Lines |
| ---------------- | ---------: | -------: | --------: | -----: |
| `CorreoService`  |     64.28% |   50.70% |    73.68% | 66.00% |
| `ReservaService` |     85.43% |   72.51% |    85.00% | 86.84% |

No existe umbral configurado; estos valores no sustituyen la trazabilidad funcional. La cobertura de contenido de rechazo y de correos por operaciones de aliado queda pendiente porque esas operaciones no están implementadas.

## 7. Defectos encontrados

| ID        | Categoría                | Descripción / evidencia                                                                                                                                                                                                                                                                                                                                       | Estado                                                                         |
| --------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| QA-051-01 | Configuración de calidad | `pnpm format:check` falla por formato preexistente de la especificación HU-051. La corrección requeriría modificar documentación funcional, fuera del alcance QA autorizado.                                                                                                                                                                                  | Pendiente; bloquea CI verde.                                                   |
| QA-051-02 | Dependencia funcional    | No hay operaciones backend de aceptación/rechazo ni cancelación/reprogramación iniciadas por aliado para conectar los correos definidos.                                                                                                                                                                                                                      | Pendiente en HUs responsables; no se implementaron aquí.                       |
| QA-051-03 | Entorno                  | Una primera ejecución de `pnpm db:test` heredó el `DATABASE_URL` no local de `.env` y falló por falta de `evento_clave`. El SQL de pruebas inicia una transacción y termina con `ROLLBACK`; al cerrarse la conexión fallida, PostgreSQL revierte la transacción abierta. Se detuvieron los comandos hacia ese destino y se repitió solo contra Compose local. | Contenido no confirmado en el destino externo; ninguna otra ejecución externa. |
| QA-051-04 | Seguridad operativa      | Se detectaron valores SMTP en `.env.example` tras iniciar la auditoría. Con autorización, se vaciaron las variables de ejemplo; no se usaron esos valores.                                                                                                                                                                                                    | Retirados del archivo; credenciales deben revocarse/rotarse con el proveedor.  |

## 8. Modificaciones realizadas

- **Pruebas:** `apps/api/test/hu051-correo.service.spec.ts`; se añadieron 2 casos unitarios.
- **Documentación QA:** este informe.
- No se modificó lógica funcional, migraciones, frontend ni workflow CI.

## 9. Matriz de cumplimiento del DoD

| DoD                                                            | Estado                                 | Evidencia                                                                                     |
| -------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------------------- |
| Registros disponibles envían bienvenida                        | Cubierto en flujos existentes          | Registro tutor, aliado, fundación, veterinario y Google nueva cuenta.                         |
| Baja usa correo previo a anonimización                         | Cubierto para tutor                    | `identidad-perfil.spec.ts` y prueba de plantilla.                                             |
| Reserva `AGENDADA`/`PENDIENTE` envía a destinatarios correctos | Cubierto con SMTP simulado             | `hu031-reservar-cita.spec.ts`.                                                                |
| Aceptación, rechazo, cancelación/reprogramación por aliado     | Pendiente por operaciones responsables | No hay rutas/servicios correspondientes encontrados.                                          |
| No correo al cerrar cita                                       | Parcial                                | Inspección del servicio de cierre; falta aserción explícita.                                  |
| Falla de correo conserva operación                             | Parcial                                | Servicio SMTP absorbe/loguea error; pruebas post-commit relacionadas, no todos los endpoints. |
| Sin ruta pública, cola ni reintento                            | Cubierto por inspección                | Contratos/módulos actuales.                                                                   |

## 10. Resultado final

**BLOQUEADA para aprobación integral.** Las pruebas de los eventos actualmente disponibles pasan, pero el formato obligatorio de CI falla por la especificación HU-051 y faltan las operaciones de aceptación/rechazo y acciones de aliado que la propia HU delega a historias responsables. La SMTP real no se ejercitó en los endpoints; el transporte se simula en pruebas.

Para cerrar: corregir el formato de la especificación en un cambio autorizado, integrar estos correos al implementar las operaciones responsables y añadir pruebas API de fallos SMTP con persistencia.
