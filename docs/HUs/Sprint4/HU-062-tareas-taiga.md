# HU-062 – Tareas de implementación para Taiga

**Historia relacionada:** HU-062 – Consultar reseñas publicables de aliados.

**Área:** Backend.

**Documento de especificación:** `HU-062-consultar-resenas-publicas-de-aliados.md`.

**Objetivo:** mostrar a tutores reseñas publicadas del aliado y un resumen basado solo en las que pueden ver.

**Tipo:** Historia de usuario (trabajo Backend).

**Épica sugerida:** E16 – Reseñas (referencia del esquema archivado; confirmar en Taiga).

**Etiquetas sugeridas:** `backend`, `resenas`, `aliados` (confirmar catálogo de Taiga).

**Prioridad:** No especificada; asignar según priorización del producto.

**Estado de preparación:** Contrato acordado e implementado. Se muestra el nombre de perfil, comentario completo y promedio de reseñas publicadas; lista cronológica descendente sin paginación. La visibilidad del aliado sigue el perfil público vigente.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño/Frontend 0, Backend `?`, pendiente de aprobación del contrato.

## Tareas

**Tarea 1: Exponer la lectura pública de reseñas y resumen por aliado** — Completada

**Descripción:**

Con el modelo de HU-061 y las reglas de publicación de HU-063 disponibles, implementar `GET /api/aliados/:aliadoId/resenas` para todos los tipos comparables. Resolver el aliado solicitado, listar solo reseñas `PUBLICADO`, mostrar el nombre del tutor y calcular el conteo y el promedio (si se aprueba) únicamente sobre reseñas publicadas. Aplicar orden y paginación aprobados.

**Alcance:**

Lectura de HU-062. No modificar el flujo de escritura ni crear un mecanismo de moderación. No alterar silenciosamente el contrato existente `GET /api/aliados/:aliadoId`.

**Componentes involucrados:**

Módulo de reseñas propuesto, `apps/api/src/modules/aliados/aliados.controller.ts` (referencia de visibilidad/rol), modelo activo de reseñas de HU-061, regla de publicación de HU-063 y `packages/shared/` para el esquema de consulta aprobado.

**Resultado esperado:**

Endpoint que devuelve solo reseñas publicables del aliado pedido y un agregado coherente con esas filas.

**Criterios de verificación:**

- No mezcla reseñas de aliados distintos.
- Excluye todas las reseñas no publicables según la regla única acordada.
- El conteo coincide con el número de reseñas `PUBLICADO`; las reseñas `MARCADO`/`OCULTO` no aparecen ni alteran el conteo o promedio.
- Cada reseña incluye el nombre visible del tutor; el formato del nombre y otros campos siguen el contrato aprobado.
- La lista excluye las reseñas que no estén en `PUBLICADO`.

**Dependencias:** HU-061 (modelo y escala) y HU-063 (estados/visibilidad). Sin dependencias de interfaz.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

**Tarea 2: Verificar aislamiento, moderación, agregados y respuesta vacía** — Completada

**Descripción:**

Agregar pruebas de integración para distintos tipos de aliado y estados `PUBLICADO`, `MARCADO` y `OCULTO`. Comprobar que lista y resumen solo consideran publicadas. Cubrir autorización, nombre visible, parámetros y resultado sin reseñas.

**Alcance:**

Pruebas del contrato de lectura de HU-062. No repetir pruebas de escritura ni de moderación que pertenecen a HU-061/HU-063.

**Componentes involucrados:**

`apps/api/test/` (prueba HU-062 nueva), endpoint y repositorio de reseñas, fixtures/migración de HU-061 y especificación OpenAPI.

**Resultado esperado:**

Pruebas automatizadas que demuestran el filtrado por aliado y visibilidad, y que el conteo total concuerda con las reseñas publicables. Cubrir promedio solo si se aprueba incluirlo.

**Criterios de verificación:**

- Un aliado nunca recibe el conjunto de otro.
- Solo `PUBLICADO` se incluye en la lista, el conteo y el promedio aprobado.
- Cero reseñas publicadas produce la respuesta aprobada con conteo cero y sin promedio numérico; no se exige promedio salvo aprobación expresa.
- Las respuestas de acceso y validación inválidos coinciden con el contrato.

**Dependencias:** Tarea 1.

**Estimación desglosada por tarea:** `?` SP; Backend `?`, UX/Diseño/Frontend 0.

## Dependencias y bloqueos

HU-061 define la fuente de reseñas; HU-063 define las acciones y visibilidad. HU-064 debe reutilizar la regla `PUBLICADO` para lista y promedio, manteniendo el conteo total recibido ya acordado. La consulta aplica a todos los tipos comparables.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Tareas `?` hasta aprobar acceso, privacidad, campos y agregación. Sin responsables asignados.
