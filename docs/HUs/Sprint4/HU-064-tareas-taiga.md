# HU-064 – Tareas de implementación para Taiga

**Historia relacionada:** HU-064 – Consultar calificaciones recibidas por el aliado.

**Área:** Backend.

**Documento de especificación:** `HU-064-consultar-calificaciones-recibidas-aliado.md`.

**Objetivo:** permitir que el aliado autenticado lea sus reseñas publicadas, consulte el promedio de las publicables y el conteo total recibido.

**Tipo:** Historia de usuario (trabajo Backend).

**Épica sugerida:** E16 – Reseñas (referencia del esquema archivado; confirmar en Taiga).

**Etiquetas sugeridas:** `backend`, `resenas`, `aliados` (confirmar catálogo de Taiga).

**Prioridad:** No especificada; asignar según priorización del producto.

**Estado de preparación:** Propiedad y regla de publicación definidas; falta precisar campos, formato del nombre y paginación.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño/Frontend 0, Backend `?`, pendiente del contrato compartido de reseñas.

## Tareas

**Tarea 1: Exponer reseñas publicables del aliado derivado de la sesión**

**Descripción:**

Implementar `GET /api/aliados/me/resenas` usando el patrón de `GET /api/aliados/me` y `AliadosService.obtenerDeUsuario()`. Consultar las reseñas del aliado determinado por `request.usuario.id`, listar solo `PUBLICADO`, mostrar el nombre y comentario completo del tutor, producir el conteo total de todas las reseñas recibidas y el promedio solo de las publicadas.

**Alcance:**

Solo lectura para el aliado autenticado. No aceptar un `aliadoId` como mecanismo de autorización, ni duplicar lógica de revisión pública, escritura o moderación.

**Componentes involucrados:**

`apps/api/src/modules/aliados/aliados.controller.ts`, `aliados.service.ts` (resolver entidad), módulo/repository de reseñas de HU-061, guardas de identidad, `DatabaseService.withUser`, política de HU-063 y tipos/esquemas de `packages/shared/`.

**Resultado esperado:**

Endpoint nuevo protegido por `ALIADO`, con respuesta de resumen y reseñas del aliado asociado a la sesión.

**Criterios de verificación:**

- Cuenta sin aliado no puede acceder a reseñas de otra entidad.
- La consulta filtra por el aliado resuelto en servidor y solo devuelve reseñas `PUBLICADO`.
- El conteo incluye todas las reseñas, incluidas `MARCADO`/`OCULTO`, aunque la lista solo incluye `PUBLICADO`.
- Cada reseña publicada incluye el nombre del tutor y el comentario completo.
- El promedio se devuelve sin aprobación adicional y usa solo reseñas `PUBLICADO`; si no hay reseñas publicadas, devuelve `null`.
- Orden y paginación corresponden al contrato aprobado.
- Cero reseñas devuelve la forma vacía acordada.

**Dependencias:** HU-061 (persistencia) y HU-063 (moderación); acordar el resumen con HU-062 para evitar duplicar reglas.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 2: Probar aislamiento del aliado y consistencia con moderación**

**Descripción:**

Probar lectura de reseñas con dos aliados, distintos estados de moderación, cuenta sin entidad, rol inválido y conjunto vacío. Verificar que la moderación se refleja en la consulta siguiente.

**Alcance:**

Pruebas de HU-064 y documentación OpenAPI; no repetir cobertura de creación/moderación completa.

**Componentes involucrados:**

`apps/api/test/` (prueba HU-064 nueva), endpoint/repository de reseñas, `AliadosService`, migración/modelo HU-061 y reglas HU-063.

**Resultado esperado:**

Cobertura automatizada de acceso por propietario y reflejo del estado publicable.

**Criterios de verificación:**

- Ninguna reseña de un aliado distinto aparece en la respuesta.
- Las filas marcadas/ocultas se excluyen de la lista; el conteo sí las considera.
- El resumen contiene el total de todas las reseñas y el promedio de las publicadas; si no hay publicadas, el promedio es `null`.
- El contrato OpenAPI indica la sesión y los errores correspondientes.

**Dependencias:** Tarea 1.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

## Dependencias y bloqueos

HU-061 y HU-063 son prerrequisitos de datos. HU-062 y HU-064 deben compartir lista y promedio sobre `PUBLICADO`; HU-064 mantiene un conteo total de todas las reseñas recibidas.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Tareas `?` hasta aprobar contrato y reglas. Sin responsables asignados.
