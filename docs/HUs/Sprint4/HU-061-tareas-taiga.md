# HU-061 – Tareas de implementación para Taiga

**Historia relacionada:** HU-061 – Calificar y reseñar al aliado.

**Área:** Backend y Frontend.

**Documento de especificación:** `HU-061-calificar-y-resenar-aliado.md`.

**Objetivo:** permitir una reseña única por cita finalizada, mostrar crear o editar según corresponda y evitar ofrecer una segunda creación.

**Tipo:** Historia de usuario (trabajo Backend).

**Épica sugerida:** E16 – Reseñas (referencia del esquema archivado; confirmar que exista y corresponda en Taiga).

**Etiquetas sugeridas:** `backend`, `resenas`, `citas` (confirmar catálogo de Taiga).

**Prioridad:** No especificada en las fuentes; asignar según priorización del producto.

**Estado de preparación:** Reglas de unicidad y estado inicial definidas; el comentario admite hasta 500 caracteres. No se definió una ventana temporal de edición.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño 0, Frontend `?`, Backend `?`. Refinar tras definir los aspectos pendientes de la especificación.

## Tareas

**Estado de planificación:** las tareas implementan escala 1–5, una reseña por cita, estado inicial `PUBLICADO`, edición de todos los campos editables por su tutor y comentario opcional de hasta 500 caracteres.

**Tarea 1: Persistir reseñas con integridad respecto de cita, tutor y aliado**

**Descripción:**

Agregar una migración nueva para la reseña y sus restricciones. La persistencia debe asegurar que tutor y aliado pertenecen a la cita, que exista como máximo una reseña por `cita_id` y que nazca en `PUBLICADO`. No usar la tabla de adopciones ni copiar ciegamente el esquema archivado.

**Alcance:**

Persistencia necesaria para HU-061 y compatibilidad con moderación HU-063. No implementar consultas públicas ni moderación.

**Componentes involucrados:**

`db/migrations/` (migración nueva); `cita` y restricciones activas de `db/migrations/0001_baseline.sql`; esquema final de moderación acordado con HU-063.

**Resultado esperado:**

Modelo activo de reseña con integridad referencial, protección de duplicados y estado inicial `PUBLICADO`.

**Criterios de verificación:**

- Una reseña no puede asociar una cita con un tutor o aliado distintos de los asociados en `cita`.
- La base impide más de una reseña por cita incluso bajo concurrencia; la edición actualiza esa fila existente y la nueva reseña inicia como `PUBLICADO`.
- La migración no modifica migraciones ya aplicadas ni introduce un segundo mecanismo de auditoría.

**Dependencias:** Aprobación de reglas de HU-061 y coordinación del modelo de moderación de HU-063. No depende de una tarea de interfaz.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 2: Crear y editar reseñas de citas finalizadas**

**Descripción:**

Implementar `GET /api/citas/:citaId/resenas/me`, `POST /api/citas/:citaId/resenas` y `PATCH /api/citas/:citaId/resenas/me`. La lectura informa si la cita es elegible y si ya existe reseña. Reutilizar `AuthGuard`, `RolesGuard`, `RequestAutenticada` y `DatabaseService.withUser`; resolver tutor, cita y aliado en el servidor, validar calificación 1–5 y comentario opcional, y permitir editar ambos campos de la reseña existente del tutor.

**Alcance:**

Lectura de estado propio, creación, edición y errores de negocio de HU-061. La creación duplicada se rechaza; la edición nunca crea una segunda reseña.

**Componentes involucrados:**

Nuevo controlador/servicio/repositorio de reseñas (módulo propuesto), `apps/api/src/modules/citas/`, `apps/api/src/modules/identidad/auth.guard.ts`, `apps/api/src/modules/identidad/roles.guard.ts`, `apps/api/src/database/database.service.ts`, esquema compartido Zod que se defina y la migración de la Tarea 1.

**Resultado esperado:**

Operaciones autenticadas y documentadas en OpenAPI que permiten a la interfaz distinguir entre crear y editar, y al tutor gestionar una reseña por cita.

**Criterios de verificación:**

- Solo `TUTOR` puede crear o editar su propia reseña.
- La cita debe pertenecer a la sesión y estar `FINALIZADA`; ese estado basta para confirmar asistencia; no se confía en tutor/aliado enviados por el cliente.
- La calificación acepta solo enteros 1–5; un comentario puede omitirse.
- Crear una reseña ya existente responde conflicto; editar actualiza calificación y comentario de la misma fila; un comentario vacío lo elimina.
- La lectura devuelve la elegibilidad y la reseña propia, o `resena: null` si aún no existe; no revela citas ajenas.

**Dependencias:** Tarea 1 y aprobación de reglas funcionales.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 3: Probar elegibilidad, propiedad, validación y duplicidad de reseñas**

**Descripción:**

Agregar pruebas de API e integración de creación y edición. Cubrir casos válidos, cita no finalizada, cita ajena/inexistente, escala/comentario inválidos, duplicidad, edición propia y concurrencia.

**Alcance:**

Pruebas de HU-061 y documentación de su contrato; no replicar pruebas generales del ciclo de citas ya cubiertas por HU-031/HU-032.

**Componentes involucrados:**

`apps/api/test/` (prueba HU-061 nueva), pruebas pertinentes de citas, migración de reseñas, endpoint y Swagger/OpenAPI.

**Resultado esperado:**

Evidencia automatizada de todos los criterios de aceptación y de que los rechazos no crean reseñas.

**Criterios de verificación:**

- Los casos permitidos crean o actualizan una única reseña asociada a la cita.
- Los casos no autorizados, no finalizados, inválidos o duplicados responden con el error definido y no alteran datos.
- El contrato OpenAPI describe entrada, respuesta y errores aprobados.

**Dependencias:** Tarea 2.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 4: Mostrar crear o editar según la reseña existente**

**Descripción:**

En la vista de citas del tutor, consultar la elegibilidad/estado de reseña. Mostrar “Crear reseña” solo si la cita está `FINALIZADA` y no existe reseña; si ya existe, mostrar “Editar reseña” y no ofrecer una segunda creación. Mientras carga o si falla la consulta, no mostrar crear y presentar el estado de carga/error con opción de reintentar.

**Alcance:**

Interfaz de tutor de la aplicación web de producción. No sustituye la restricción única del backend.

**Componentes involucrados:**

`frontend/web/` (vista de citas del tutor y formulario de reseña), endpoint de consulta de HU-061 y componentes de carga/error existentes.

**Resultado esperado:**

La acción visible corresponde al estado real de la cita y reseña; una reseña existente solo puede editarse.

**Criterios de verificación:**

- Cita no finalizada: no se ofrece crear ni editar.
- Cita finalizada sin reseña: se ofrece crear.
- Cita con reseña: se ofrece editar y no aparece crear.
- Si no se conoce el estado por carga/error, no se ofrece crear; el error se comunica y puede reintentarse.

**Dependencias:** Tarea 2.

**Estimación desglosada por tarea:** `?` SP; Frontend `?`, UX/Diseño 0.

## Dependencias y bloqueos

HU-031/HU-032 proveen el ciclo de vida de cita ya implementado. HU-063 define las acciones posteriores de moderación; el estado inicial `PUBLICADO` está acordado. HU-062 y HU-064 consumen esta reseña y sus reglas de publicación. La interfaz depende de la consulta de existencia para no ofrecer creación duplicada; el backend conserva la restricción única.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Todas las tareas quedan en `?` hasta aprobar límites/contratos y refinar el diseño. Sin responsables asignados.
