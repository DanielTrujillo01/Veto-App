# Reporte de testing — HU-053

## 1. Identificación

- **HU:** HU-053 — Enviar recordatorio de cita un día antes.
- **Especificación:** `HU-053-recordatorios-cita.md`.
- **Tareas:** `HU-053-tareas-taiga.md`.
- **Fecha:** 2026-12-02.
- **Rama / commit evaluado:** `dev/Jhonier` / `4eb4a0a`.
- **Entorno:** Windows, Node.js 22.14.0, Docker Compose y PostgreSQL 17.
- **Herramientas:** Jest, SQL de prueba, ESLint, Prettier y TypeScript.

## 2. Resumen de la auditoría

Se verificaron consulta de citas elegibles, frecuencia de revisión, destinatarios, revalidación antes de insertar, clave idempotente y manejo de fallos/reintentos. La suite `hu053-recordatorios.spec.ts` cubre esos comportamientos mediante mocks; la base local confirma que la migración de HU-052 y su índice único están aplicados. La API y el worker iniciaron con Compose y la API devolvió `200` en health.

No se esperó 24 horas ni se alteró el reloj del proceso para forzar un recordatorio real. Por ello, el disparo end-to-end con cita persistida y notificaciones leídas por ambos usuarios no queda verificado contra PostgreSQL en ejecución. No se modificó lógica funcional ni se agregaron pruebas redundantes.

## 3. Matriz de cobertura de criterios

| Criterio                                               | Tipo                       | Evidencia                                         | Estado                 | Observaciones                                                                                                                   |
| ------------------------------------------------------ | -------------------------- | ------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Objetivo `inicio - 24 horas`, revisión cada 15 minutos | Unitario/SQL inspeccionado | `hu053-recordatorios.spec.ts`                     | Cubierto               | Aserciones sobre `interval '24 hours'`, cita futura y timer `15 * 60 * 1000`.                                                   |
| Solo citas `AGENDADA`                                  | Unitario/SQL inspeccionado | `hu053-recordatorios.spec.ts`                     | Cubierto               | Estados no elegibles quedan fuera de la consulta.                                                                               |
| Tutor y administrador del aliado como destinatarios    | Unitario                   | `hu053-recordatorios.spec.ts`                     | Cubierto               | No se envía a veterinarios; si ambos roles comparten cuenta, se deduplica destinatario.                                         |
| Revalidar estado/hora antes de crear                   | Unitario/SQL inspeccionado | `hu053-recordatorios.spec.ts`                     | Cubierto               | Comprueba bloqueo y hora vigente; cancelar/reprogramar invalida el candidato anterior.                                          |
| No enviar recordatorio después del inicio              | Unitario/SQL inspeccionado | `hu053-recordatorios.spec.ts`                     | Cubierto por condición | Query y bloqueo requieren `inicio > now()/clock_timestamp()`. No hay prueba real de frontera temporal.                          |
| Idempotencia en reinicio/concurrencia                  | Unitario y SQL             | `hu053-recordatorios.spec.ts`, `veto_pruebas.sql` | Parcial                | La clave depende de cita, inicio y usuario; el índice único protege inserción. No se ejecutó una carrera de dos workers reales. |
| Error registrado y reintento en revisión posterior     | Unitario                   | `hu053-recordatorios.spec.ts`                     | Cubierto               | Simula fallo y revisión siguiente.                                                                                              |
| Cancelada/reprogramada no genera aviso obsoleto        | Unitario                   | `hu053-recordatorios.spec.ts`                     | Cubierto               | Verifica que la revalidación evita inserción.                                                                                   |
| Sin endpoint público ni SMTP                           | Inspección                 | módulo `recordatorios` y controlador              | Cubierto               | Worker interno usa notificaciones persistentes.                                                                                 |

## 4. Pruebas implementadas o modificadas

| Archivo                                      | Tipo            | Escenarios cubiertos                                                                            | Acción               |
| -------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------- | -------------------- |
| `apps/api/test/hu053-recordatorios.spec.ts`  | Unitario        | Elegibilidad temporal, estado, intervalo, destinatarios, reintento, revalidación e idempotencia | Existente, ejecutado |
| `db/tests/veto_pruebas.sql`                  | SQL integración | Restricción única de notificación para igual clave/destinatario                                 | Existente, ejecutado |
| `apps/api/test/hu052-notificaciones.spec.ts` | Servicio        | Inserción con clave de evento                                                                   | Existente, ejecutado |

## 5. Resultados de ejecución

| Control                         | Resultado      | Evidencia                                                                                            |
| ------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| Formato de repositorio          | Fallido        | `pnpm format:check` → exit 1 por formato de la especificación HU-051, no de HU-053.                  |
| Lint                            | Aprobado       | `pnpm lint` → exit 0.                                                                                |
| Tipado                          | Aprobado       | `pnpm typecheck` → exit 0.                                                                           |
| Build                           | Aprobado       | `pnpm build` → exit 0; la imagen API también se construyó con Compose.                               |
| Pruebas canónicas del workspace | Aprobado       | `pnpm test` → API 60 suites/771; shared 19/286; web 7/29.                                            |
| PostgreSQL / reglas SQL         | Aprobado local | PowerShell: `$env:DATABASE_URL = 'postgres://veto:veto@127.0.0.1:5440/veto'; pnpm db:test` → exit 0. |
| Arranque API/worker             | Aprobado       | `docker compose up -d --build api`; `/api/health` respondió `200` con DB arriba.                     |
| Cobertura API                   | Reportada      | `RecordatoriosService`: 91.89% statements, 50% branches, 85.71% functions, 96.77% lines.             |
| CI remoto                       | No verificado  | No se ejecutó workflow remoto ni se hizo push.                                                       |

No existe umbral de cobertura configurado. La prueba SQL local se ejecutó con una URL explícita de Compose para no usar el destino configurado en `.env`.

## 6. Cobertura de código

| Componente              | Statements | Branches | Functions |   Lines |
| ----------------------- | ---------: | -------: | --------: | ------: |
| `RecordatoriosService`  |     91.89% |   50.00% |    85.71% |  96.77% |
| `NotificacionesService` |     96.15% |   50.00% |   100.00% | 100.00% |

No se configuró umbral. La rama no cubierta incluye manejo alternativo de fallos de consulta; la cobertura de unidad no demuestra entrega real por dos instancias concurrentes.

## 7. Defectos encontrados

| ID        | Categoría                | Descripción / evidencia                                                                                                                                                                                                                                                                             | Estado                                                                                             |
| --------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| QA-053-01 | Configuración de calidad | `pnpm format:check` falla por `HU-051-enviar-correos-eventos.md`; es un gate compartido del pipeline.                                                                                                                                                                                               | Pendiente; bloquea CI verde.                                                                       |
| QA-053-02 | Integración              | No se verificó un recordatorio end-to-end contra una cita real que alcance el umbral; el seed existente queda fuera de ventana durante la prueba.                                                                                                                                                   | Observación; requiere fixture temporal aislado o reloj inyectable en una futura mejora de testing. |
| QA-053-03 | Concurrencia             | No se ejecutó una carrera real entre instancias; se verificó la restricción única y clave estable.                                                                                                                                                                                                  | Observación de integración.                                                                        |
| QA-053-04 | Entorno                  | Una primera ejecución SQL heredó el `DATABASE_URL` no local de `.env` y falló por falta de `evento_clave`. El SQL está dentro de `BEGIN`/`ROLLBACK`; al cerrarse la conexión, la transacción abierta se revierte. Se detuvieron las llamadas externas y el reintento fue solo contra Compose local. | No repetido fuera del entorno local.                                                               |
| QA-053-05 | Seguridad operativa      | Se detectaron valores SMTP en `.env.example`; se vaciaron con autorización y no se usaron.                                                                                                                                                                                                          | Rotar/revocar la credencial con el proveedor.                                                      |

## 8. Modificaciones realizadas

- **Pruebas:** ninguna; la suite existente cubre los criterios automatizables del worker.
- **Documentación QA:** este informe.
- No se modificó worker, migraciones, seed ni configuración CI.

## 9. Matriz de cumplimiento del DoD

| DoD                                                    | Estado                         | Evidencia                                                                     |
| ------------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------------- |
| 24 horas exactas y revisión cada 15 minutos            | Cubierto por prueba            | Query y timer en `hu053-recordatorios.spec.ts`.                               |
| Solo citas `AGENDADA`, futuras y vigentes              | Cubierto por prueba/inspección | Query y bloqueo de revalidación.                                              |
| Tutor y administrador del aliado, sin veterinarios     | Cubierto por prueba            | Aserciones de destinatarios.                                                  |
| Reintento de inserción en revisión posterior           | Cubierto por prueba            | Simulación de fallo y revisión siguiente.                                     |
| Idempotencia por cita, inicio y destinatario           | Parcial                        | Clave probada y constraint SQL verificada; falta carrera real multiinstancia. |
| Cancelación/reprogramación invalida el candidato viejo | Cubierto por prueba            | Revalidación devuelve no vigente.                                             |
| Configuración operativa sin secretos                   | Cubierto por inspección        | Intervalo constante; no requiere secreto ni endpoint.                         |

## 10. Resultado final

**BLOQUEADA para aprobación integral del repositorio; HU-053 aprobada funcionalmente con observaciones.** Las pruebas y la base local pasan, pero el gate obligatorio de formato falla en otra especificación y la integración temporal/concurrente no se ejercitó en runtime real. No se encontró un defecto funcional en la lógica disponible.

Para cerrar: resolver el formato del repositorio y, si se requiere evidencia de máximo nivel, añadir fixture/reloj de integración y una prueba de carrera usando PostgreSQL local.
