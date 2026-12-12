## HU-063 – Moderar reseñas

**Como:** Integrante del Equipo Veto autenticado.

**Quiero:** revisar y aplicar acciones de moderación a una reseña.

**Para:** controlar su publicación y conservar trazabilidad de la decisión.

### 2. Criterios de aceptación

#### Permisos y acciones

- Solo el rol `EQUIPO_VETO` puede listar y moderar reseñas.
- El Equipo Veto puede publicar (`PUBLICAR`), marcar para revisión (`MARCAR`) u ocultar (`OCULTAR`) una reseña.
- El servidor valida que la reseña exista y que la acción pertenezca a ese conjunto.
- Una reseña nueva inicia con estado `PUBLICADO`.
- Marcar para revisión u ocultar requiere indicar y guardar un motivo no vacío de máximo 500 caracteres. Publicar no requiere motivo.

#### Persistencia, auditoría y visibilidad

- Se persiste el estado final de moderación y se registra quién tomó la decisión y cuándo.
- La actualización del estado y su registro de auditoría ocurren en una misma transacción; si falla cualquiera, no queda una decisión parcial.
- Una reseña `PUBLICADO` se muestra en HU-062/HU-064; `MARCADO` y `OCULTO` no se muestran en las listas. Los conteos/promedio públicos de HU-062 consideran solo `PUBLICADO`; HU-064 cuenta todas las recibidas, pero su promedio usa solo `PUBLICADO`.

### 3. Endpoints

**Listar reseñas para revisión**

`GET /api/admin/moderacion/resenas`

Estado: Implementado en el módulo de moderación administrativa.

Acceso: Sesión obligatoria, rol `EQUIPO_VETO`.

Parámetros: Filtro opcional `estado` (`PUBLICADO`, `MARCADO`, `OCULTO`). No tiene paginación.

Cuerpo: No aplica.

Validaciones: Rol autorizado y estado válido. La respuesta limita los datos al id de reseña, nombre del aliado, calificación, comentario, moderación y fecha; no expone la identidad del tutor.

**Respuesta exitosa:**

La respuesta omite datos personales y ordena de la reseña más reciente a la más antigua:

```json
{
  "resenas": [
    {
      "id": "uuid",
      "aliadoNombre": "Clínica Demo",
      "calificacion": 4,
      "comentario": "Buena atención",
      "moderacion": "MARCADO",
      "creadaEn": "2026-12-01T15:00:00.000Z"
    }
  ]
}
```

**Errores esperados:** `400` filtro inválido; `401` sesión ausente; `403` rol insuficiente; `500` error interno.

**Cambiar la moderación de una reseña**

`PATCH /api/admin/moderacion/resenas/:id`

Estado: Implementado en el módulo de moderación administrativa.

Acceso: Sesión obligatoria, rol `EQUIPO_VETO`.

Parámetros: `id` (UUID de reseña).

Cuerpo: `{ "estado": "PUBLICADO" | "MARCADO" | "OCULTO", "motivo": "..." }`. `motivo` es obligatorio al solicitar `MARCADO` u `OCULTO`, con máximo 500 caracteres; no se requiere al publicar.

Validaciones: UUID, rol, reseña existente, estado permitido y motivo no vacío de hasta 500 caracteres al marcar u ocultar. Se permiten cambios entre cualquiera de los tres estados; cada solicitud genera una decisión auditable, incluso al revertir una decisión anterior. El estado y la auditoría se guardan atómicamente.

**Respuesta exitosa:**

Respuesta confirmada:

```json
{
  "resena": {
    "id": "uuid",
    "moderacion": "PUBLICADO"
  }
}
```

**Errores esperados:** `400` UUID/cuerpo/filtro inválido; `401` sesión ausente; `403` rol insuficiente; `404` reseña inexistente; `500` error interno. Si falla la auditoría, se revierte el cambio de estado.

### 4. Errores HTTP esperados

| Código | Situación                                                                  |
| ------ | -------------------------------------------------------------------------- |
| `400`  | UUID, estado, acción, motivo o filtro inválido según el contrato aprobado. |
| `401`  | Falta una sesión válida.                                                   |
| `403`  | El usuario no es `EQUIPO_VETO`.                                            |
| `404`  | Reseña inexistente.                                                        |
| `500`  | Error interno; la transacción no debe dejar moderación parcial.            |

### 5. Definition of Done (DoD)

- [x] Las reseñas nuevas inician en `PUBLICADO`; Equipo Veto puede publicar, marcar para revisión u ocultar.
- [x] Marcar para revisión y ocultar requieren un motivo no vacío de hasta 500 caracteres; se guarda junto con estado, actor y fecha. Publicar no requiere motivo.
- [x] Solo `EQUIPO_VETO` puede listar y cambiar el estado de reseñas.
- [x] El estado se persiste y la decisión conserva actor y fecha en `accion_admin`, dentro de una transacción.
- [x] Las listas y promedios usan solo reseñas `PUBLICADO`; HU-064 mantiene por separado el conteo total de reseñas recibidas.
- [x] Pruebas cubren permisos, estados, motivo, auditoría, atomicidad y efecto de publicación; OpenAPI describe rutas y errores.

### 6. Consideraciones técnicas

- **Existente:** `apps/api/src/modules/admin/moderacion.controller.ts` ofrece guardas `AuthGuard`/`RolesGuard`, rol `EQUIPO_VETO`, filtro `estado` y operaciones `PATCH` para contenido. `AdminModeracionService.cambiarEstado()` actualiza contenido y registra actor, objetivo, acción y motivo en `accion_admin`, dentro de `DatabaseService.withUser`.
- **Reutilizado:** tipo activo `estado_moderacion` (`PUBLICADO`, `MARCADO`, `OCULTO`), tipo de acción `tipo_accion_admin` (`PUBLICAR`, `MARCAR`, `OCULTAR`), tabla `accion_admin` y validación existente; se extendieron las rutas administrativas sin duplicar la auditoría.
- **Decisiones confirmadas para esta implementación:** los tres estados son reversibles entre sí; el listado solo devuelve id, nombre del aliado, calificación, comentario, estado y fecha, sin paginación ni datos personales del tutor. `accion_admin` conserva el historial inmutable completo de cada decisión.
- **Modelo existente:** `resena` se creó en HU-061 con estado inicial `PUBLICADO`; esta HU reutiliza esa tabla, el enum `estado_moderacion` y `accion_admin` sin migración nueva.
- **Antecedente no normativo:** `docs/archivo/modelo-v1-completo/veto_schema.sql` asocia HU-063 a E17 y propone auditoría administrativa para reseñas, pero está archivado.
- Dependencias: persistencia acordada en HU-061. HU-062 y HU-064 deben compartir el predicado de visibilidad; sus lecturas dependen de que esta política se implemente.

**Pendiente administrativo:** Confirmar en Taiga la asociación de la historia a E16 o E17; esto no cambia el contrato implementado.

### 7. Alcance

**Incluido – Backend y Frontend:**

- Listado para revisión y cambio de moderación, con autenticación y permisos de Equipo Veto.
- Validación de acciones, persistencia, auditoría transaccional, errores, pruebas y OpenAPI.
- Regla común de visibilidad requerida por las consultas dependientes.
- Bandeja de moderación en el panel de Equipo Veto, con filtros por estado y acciones de publicación, revisión y ocultamiento con motivo.

**Excluido:**

- Moderación de servicios, productos, fotografías o medios de adopción, ya atendida por HU-066.
- Crear reseñas o consultar vistas de tutor/aliado (HU-061, HU-062 y HU-064).

**Estimación total de la HU:** `?` SP. Escala: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. Reglas de acciones, transiciones y auditoría acordadas; UX, Diseño y Frontend corresponden a la bandeja integrada al panel; Backend `?`.
