# HU-063 – Tareas de implementación para Taiga

**Historia relacionada:** HU-063 – Moderar reseñas.

**Área:** Backend.

**Documento de especificación:** `HU-063-moderar-resenas.md`.

**Objetivo:** proporcionar al Equipo Veto operaciones autorizadas y auditables para moderar reseñas.

**Tipo:** Historia de usuario (trabajo Backend).

**Épica sugerida:** E16 – Reseñas (HU-061–064 según esquema archivado); validar la asociación en Taiga. E17 aparece en el esquema archivado para administración/auditoría, por lo que confirmar si se usan dos épicas.

**Etiquetas sugeridas:** `backend`, `resenas`, `moderacion`, `administracion` (confirmar catálogo de Taiga).

**Prioridad:** No especificada; asignar según priorización del producto.

**Estado de preparación:** Reglas acordadas: cualquier transición entre estados es reversible; la bandeja muestra solo los datos mínimos acordados, se filtra por estado y no pagina; las decisiones se conservan en el historial inmutable `accion_admin`.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño/Frontend 0, Backend `?`.

## Tareas

**Tarea 1: Incorporar operaciones administrativas de moderación de reseñas** — Completada

**Descripción:**

Extender el módulo `admin/moderacion` con el listado filtrable y la operación de cambio de moderación para reseñas. Las reseñas nuevas de HU-061 inician en `PUBLICADO`; Equipo Veto puede publicar, marcar para revisión y ocultar, con transiciones reversibles. Marcar y ocultar exigen motivo no vacío, máximo 500 caracteres. Reutilizar la auditoría existente y guardar actor/fecha/acción en la misma transacción que cambia el estado.

**Alcance:**

Solo operaciones Backend de HU-063. No duplicar `accion_admin`, no cambiar moderación de otros recursos y no implementar las lecturas públicas o del aliado.

**Componentes involucrados:**

`apps/api/src/modules/admin/moderacion.controller.ts`, `moderacion.service.ts`, `admin.module.ts`; modelo activo de reseñas definido por HU-061; tabla `accion_admin` y `tipo_accion_admin` de `db/migrations/0001_baseline.sql`; `packages/shared/` para el contrato aprobado.

**Resultado esperado:**

Rutas `GET /api/admin/moderacion/resenas` y `PATCH /api/admin/moderacion/resenas/:id` documentadas y protegidas para `EQUIPO_VETO`.

**Criterios de verificación:**

- Tutor/aliado y sesión ausente no pueden moderar.
- Publicar, marcar y ocultar guardan el estado y conservan actor/fecha; marcar u ocultar sin motivo o con más de 500 caracteres se rechaza; si falla la auditoría, se revierte también el cambio.
- Cualquier cambio entre `PUBLICADO`, `MARCADO` y `OCULTO` se permite; entradas inválidas no modifican datos.
- Se reutiliza el mecanismo de auditoría existente.

**Dependencias:** HU-061 provee la persistencia. Las transiciones reversibles y el historial inmutable en `accion_admin` quedaron confirmados para esta implementación. HU-066 sirvió como patrón técnico.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 2: Probar permisos, auditoría, transiciones y efecto de publicación** — Completada

**Descripción:**

Agregar pruebas de API/integración para el listado y moderación de reseñas, incluyendo acceso no autorizado, estados válidos/inválidos, persistencia de auditoría, fallo transaccional y confirmación de que la política final de publicación queda disponible para HU-062/HU-064.

**Alcance:**

Cobertura de HU-063. No repetir pruebas de creación ni de las lecturas públicas completas.

**Componentes involucrados:**

`apps/api/test/` (prueba HU-063 nueva), controlador/servicio de moderación, modelo de reseñas de HU-061, `accion_admin` y OpenAPI.

**Resultado esperado:**

Evidencia de que decisiones administrativas están protegidas, son trazables y no dejan estados parcialmente actualizados.

**Criterios de verificación:**

- Solo `EQUIPO_VETO` puede listar/modificar.
- Actor, fecha, acción y motivo (cuando corresponde) coinciden con la decisión guardada; un motivo de más de 500 caracteres se rechaza.
- Solo `PUBLICADO` se lista en vistas de tutor/aliado; HU-062 calcula sus conteos/promedio solo sobre `PUBLICADO`, y HU-064 conserva el conteo de todas las reseñas pero calcula su promedio solo sobre `PUBLICADO`.
- Errores no producen cambios parciales.

**Dependencias:** Tarea 1.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

## Dependencias y bloqueos

HU-061 define y persiste el recurso reseña. Las vistas de HU-062/HU-064 muestran solo `PUBLICADO`; HU-062 cuenta solo reseñas publicadas y HU-064 mantiene el total recibido, con promedio solo de publicadas. La asociación del epic E16/E17 sigue pendiente de confirmación en Taiga y no bloquea la implementación técnica.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Estimación y responsables no especificados.
