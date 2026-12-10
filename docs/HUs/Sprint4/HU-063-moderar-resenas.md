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

### 3. Endpoints propuestos

**Listar reseñas para revisión**

`GET /api/admin/moderacion/resenas`

Estado: Nuevo endpoint propuesto; el módulo actual de administración lista otros contenidos, no reseñas.

Acceso: Sesión obligatoria, rol `EQUIPO_VETO`.

Parámetros: Filtro opcional `estado` solo si el equipo aprueba reutilizar los estados activos; paginación y filtros por definir.

Cuerpo: No aplica.

Validaciones: Rol autorizado; validar filtros; limitar el resultado y los datos personales conforme a la política de revisión.

**Respuesta exitosa:**

Ejemplo ilustrativo; campos y formato de paginación pendientes:

```json
{ "resenas": [] }
```

**Errores esperados:** `400` filtro inválido; `401` sesión ausente; `403` rol insuficiente; `500` error interno.

**Cambiar la moderación de una reseña**

`PATCH /api/admin/moderacion/resenas/:id`

Estado: Nuevo endpoint propuesto, siguiendo el patrón existente de `PATCH /api/admin/moderacion/servicios/:id`.

Acceso: Sesión obligatoria, rol `EQUIPO_VETO`.

Parámetros: `id` (UUID de reseña).

Cuerpo propuesto: `{ "estado": "PUBLICADO" | "MARCADO" | "OCULTO", "motivo": "..." }`. `motivo` es obligatorio al solicitar `MARCADO` u `OCULTO`, con máximo 500 caracteres; no se requiere al publicar.

Validaciones: UUID, rol, reseña existente, acción permitida y motivo no vacío de hasta 500 caracteres al marcar u ocultar; guardar estado, motivo, actor y fecha de auditoría atómicamente.

**Respuesta exitosa:**

Forma ilustrativa; estado y propiedades no definitivos:

```json
{
  "resena": {
    "id": "uuid",
    "estadoModeracion": "..."
  }
}
```

**Errores esperados:** `400` UUID/cuerpo inválido; `401` sesión ausente; `403` rol insuficiente; `404` reseña inexistente; `409` transición no permitida/concurrente si se define así; `500` error interno.

### 4. Errores HTTP esperados

| Código | Situación |
| ------ | --------- |
| `400` | UUID, estado, acción, motivo o filtro inválido según el contrato aprobado. |
| `401` | Falta una sesión válida. |
| `403` | El usuario no es `EQUIPO_VETO`. |
| `404` | Reseña inexistente. |
| `409` | Conflicto de estado o concurrencia si se define como conflicto de negocio. |
| `500` | Error interno; la transacción no debe dejar moderación parcial. |

### 5. Definition of Done (DoD)

- [ ] Las reseñas nuevas inician en `PUBLICADO`; Equipo Veto puede publicar, marcar para revisión u ocultar.
- [ ] Marcar para revisión y ocultar requieren un motivo no vacío de hasta 500 caracteres; se guarda junto con estado, actor y fecha. Publicar no requiere motivo.
- [ ] Solo `EQUIPO_VETO` puede listar y cambiar el estado de reseñas.
- [ ] El estado se persiste y la decisión conserva actor y fecha en la auditoría existente o mecanismo aprobado, dentro de una transacción.
- [ ] Las listas y promedios usan solo reseñas `PUBLICADO`; HU-064 mantiene por separado el conteo total de reseñas recibidas.
- [ ] Pruebas cubren permisos, estados, motivo, auditoría, atomicidad y efecto de publicación; OpenAPI describe rutas y errores.

### 6. Consideraciones técnicas

- **Existente:** `apps/api/src/modules/admin/moderacion.controller.ts` ofrece guardas `AuthGuard`/`RolesGuard`, rol `EQUIPO_VETO`, filtro `estado` y operaciones `PATCH` para contenido. `AdminModeracionService.cambiarEstado()` actualiza contenido y registra actor, objetivo, acción y motivo en `accion_admin`, dentro de `DatabaseService.withUser`.
- **Reutilizable:** tipo activo `estado_moderacion` (`PUBLICADO`, `MARCADO`, `OCULTO`), tipo de acción `tipo_accion_admin` (`PUBLICAR`, `MARCAR`, `OCULTAR`), tabla `accion_admin` y validación común. El controlador/servicio actual no implementa reseñas; se extendería sin duplicar la auditoría.
- **Pendiente:** transiciones/reversibilidad, campos del listado y si debe conservarse historial completo además de `accion_admin`. La nueva reseña inicia `PUBLICADO`; el estado actual debe residir en la futura reseña de HU-061. El motivo tiene máximo 500 caracteres.
- **No encontrado:** tabla activa de reseñas, controlador o endpoint de moderación de reseñas. Requiere coordinar el modelo con HU-061; una migración debe pertenecer a esa definición conjunta y no duplicarse aquí.
- **Antecedente no normativo:** `docs/archivo/modelo-v1-completo/veto_schema.sql` asocia HU-063 a E17 y propone auditoría administrativa para reseñas, pero está archivado.
- Dependencias: persistencia acordada en HU-061. HU-062 y HU-064 deben compartir el predicado de visibilidad; sus lecturas dependen de que esta política se implemente.

**Definiciones aún pendientes:**

- Definir transiciones/reversibilidad. El estado inicial es `PUBLICADO`; tanto `MARCAR` como `OCULTAR` requieren motivo de hasta 500 caracteres.
- Definir qué información puede ver Equipo Veto en el listado, si habrá filtros/paginación y si la decisión necesita historial completo además de `accion_admin`.
- La lista visible y los promedios usan `PUBLICADO`; HU-064 cuenta todas las reseñas recibidas.
- Confirmar la asociación Taiga: el esquema archivado atribuye reseñas a E16 y auditoría administrativa a E17; no confirma qué epic usar para esta historia.

### 7. Alcance

**Incluido – Backend:**

- Listado para revisión y cambio de moderación, con autenticación y permisos de Equipo Veto.
- Validación de acciones, persistencia, auditoría transaccional, errores, pruebas y OpenAPI.
- Regla común de visibilidad requerida por las consultas dependientes.

**Excluido:**

- Moderación de servicios, productos, fotografías o medios de adopción, ya atendida por HU-066.
- Interfaces y experiencia de moderación.
- Crear reseñas o consultar vistas de tutor/aliado (HU-061, HU-062 y HU-064).

**Estimación total de la HU:** `?` SP. Escala: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. Bloqueada por definición de acciones, transiciones y auditoría. UX 0; Diseño 0; Frontend 0; Backend `?`.
