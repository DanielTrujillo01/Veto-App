## HU-061 – Calificar y reseñar al aliado

**Como:** Tutor autenticado.

**Quiero:** calificar y reseñar al aliado después de una cita finalizada elegible.

**Para:** compartir mi experiencia con otros tutores.

### 2. Criterios de aceptación

#### Elegibilidad y autorización

- Solo una cuenta con rol `TUTOR` puede crear la valoración.
- El servidor obtiene el tutor desde la sesión; no confía en un `tutorId` o `aliadoId` enviado por el cliente.
- La cita debe pertenecer al tutor autenticado y estar en estado `FINALIZADA`; las citas `AGENDADA`, `CANCELADA` o `NO_ASISTIO` no son elegibles. Una cita inexistente o ajena no se revela.
- Para esta HU, el estado `FINALIZADA` es suficiente como confirmación de asistencia; no se requiere una verificación adicional.

#### Validación y unicidad

- La puntuación es un entero entre 1 y 5, inclusive.
- El tutor puede añadir un comentario opcional de hasta 500 caracteres; el servidor lo recorta y valida antes de persistir. Un comentario vacío se guarda como `null`.
- Se permite una sola reseña por cita. Si ya existe, un nuevo intento de creación se rechaza como duplicado; el tutor propietario puede editar la reseña existente, sin crear otra.
- En la cita finalizada que no tiene reseña se ofrece crearla. Cuando ya existe una, no se ofrece crear otra: se presenta la opción de editar la reseña existente. Mientras no se haya podido comprobar el estado, no se ofrece crear una reseña.
- La reseña almacenada queda vinculada de forma íntegra a la cita y al aliado correspondiente a esa cita.
- Una reseña nueva inicia con estado de moderación `PUBLICADO`, según la decisión de HU-063.

### 3. Endpoints propuestos

**Consultar la elegibilidad y reseña propia de una cita**

`GET /api/citas/:citaId/resenas/me`

Estado: Nuevo endpoint propuesto para que la interfaz muestre la acción correcta.

Acceso: Sesión obligatoria, rol `TUTOR`, dueño de la cita.

Respuesta propuesta: `{ "elegible": true, "resena": null }` cuando la cita está finalizada y todavía no tiene reseña; si ya existe, devuelve la reseña propia. Una cita no finalizada devuelve `elegible: false`. Una cita inexistente o ajena no se revela.

**Errores esperados:** `401` sesión ausente; `403` rol distinto de tutor; `404` cita inexistente o ajena; `500` fallo no recuperable.

**Crear una reseña para una cita finalizada**

`POST /api/citas/:citaId/resenas`

Estado: Nuevo endpoint propuesto; no hay una ruta activa de reseñas.

Acceso: Sesión obligatoria, rol `TUTOR`.

Parámetros: `citaId` (UUID).

Cuerpo propuesto: `{ "calificacion": 5, "comentario": "..." }`; `comentario` es opcional.

Validaciones: UUID válido; autor de la cita igual al usuario de sesión; estado `FINALIZADA`; calificación entera entre 1 y 5; comentario opcional de hasta 500 caracteres; restricción única por `cita_id`. El aliado se obtiene de la cita, no del cuerpo.

**Respuesta exitosa:**

Propuesta de respuesta `201 Created`, coherente con la convención actual para creación; código y
propiedades deben confirmarse en el contrato final. El ejemplo no fija campos de moderación:

```json
{
  "resena": {
    "id": "uuid",
    "citaId": "uuid",
    "aliadoId": "uuid",
    "calificacion": 5,
    "comentario": "..."
  }
}
```

**Errores esperados:** `400` UUID/cuerpo/calificación/comentario inválido; `401` sesión ausente o inválida; `403` rol distinto de tutor; `404` cita inexistente o ajena; `409` cita no finalizada o reseña duplicada; `500` fallo no recuperable.

**Editar la reseña existente de una cita**

`PATCH /api/citas/:citaId/resenas/me`

Estado: Nuevo endpoint propuesto; no existe una ruta activa de reseñas.

Acceso: Sesión obligatoria, rol `TUTOR`.

Parámetros: `citaId` (UUID).

Cuerpo: `{ "calificacion": 1, "comentario": "..." }`. Al editar se pueden modificar todos los campos editables de la reseña: la calificación es obligatoria y el comentario es opcional; dejar el comentario vacío lo elimina.

Validaciones: la cita debe pertenecer al tutor autenticado, estar `FINALIZADA` y tener una reseña existente de ese tutor; no se crea una segunda reseña. Se mantienen escala 1–5 y límites de comentario. No se ha definido una ventana temporal de edición.

Errores esperados: `400` UUID/cuerpo inválido; `401` sesión ausente; `403` rol distinto de tutor; `404` cita inexistente/ajena o reseña inexistente; `409` cita no finalizada; `500` fallo no recuperable.

### 4. Errores HTTP esperados

| Código | Situación                                                                                                     |
| ------ | ------------------------------------------------------------------------------------------------------------- |
| `400`  | UUID, puntuación, texto o cuerpo fuera del contrato aprobado.                                                 |
| `401`  | Falta una sesión válida.                                                                                      |
| `403`  | La cuenta autenticada no tiene rol `TUTOR`.                                                                   |
| `404`  | La cita no existe o no pertenece al tutor; evitar revelar citas ajenas.                                       |
| `409`  | Cita no finalizada o ya existe una reseña al intentar crearla. La edición solo actualiza la reseña existente. |
| `500`  | Error interno de persistencia o de la API.                                                                    |

### 5. Definition of Done (DoD)

- [ ] Se valida una puntuación entera de 1 a 5 y un comentario opcional conforme al límite de texto definido.
- [ ] Solo el tutor propietario de una cita `FINALIZADA` puede crear una reseña; el estado finalizado basta para validar asistencia y las citas canceladas o con inasistencia no califican.
- [ ] Se admite una única reseña por cita: la creación duplicada se rechaza y el tutor puede editar todos los campos editables de la reseña existente sin crear otra.
- [ ] En una cita sin reseña se ofrece crearla; tras crearla, la interfaz deja de ofrecer creación y muestra edición. Si no puede comprobar si existe una reseña, no ofrece crearla.
- [ ] La persistencia garantiza integridad cita–tutor–aliado, unicidad por cita e inicia la nueva reseña en `PUBLICADO`, incluso ante solicitudes concurrentes.
- [ ] Se documentan el endpoint, las respuestas y errores en Swagger/OpenAPI.
- [ ] Pruebas cubren autorización, pertenencia, estados de cita, escala, comentario opcional, creación duplicada, edición y persistencia sin cambios parciales.

### 6. Consideraciones técnicas

- **Existente:** `AuthGuard`, `RolesGuard`, `RequestAutenticada` y `DatabaseService.withUser` proporcionan sesión, rol y contexto del actor. Reutilizar estos mecanismos y el patrón de consultas del módulo `apps/api/src/modules/citas/`.
- **Modelo activo:** `cita` contiene `id`, `tutor_id`, `aliado_id` y `estado`; `estado_cita` permite `FINALIZADA`, `NO_ASISTIO` y `CANCELADA` entre otros. La base valida las relaciones de cita con tutor y aliado. La tabla `resena` no existe en migraciones activas.
- **Propuesto:** nueva persistencia y restricción única sobre la cita. Diseñar la relación para asegurar que la cita, el tutor y el aliado no puedan combinarse arbitrariamente. Crear y editar deben ejecutarse con `withUser`; la restricción debe proteger también carreras concurrentes.
- **Propuesto para interfaz:** consultar el estado de elegibilidad y existencia antes de mostrar la acción; el backend continúa rechazando duplicados aunque la interfaz oculte la opción de crear.
- **Moderación:** coordinar el modelo con HU-063 antes de fijar la migración. No crear un mecanismo de auditoría paralelo al vigente.
- El estado inicial es `PUBLICADO`; la visibilidad posterior sigue la moderación de HU-063.
- **Antecedente no normativo:** `docs/archivo/modelo-v1-completo/veto_schema.sql` asociaba E16 con HU-061–064 y proponía `resena`, una reseña única por cita, `calificacion` 1–5, comentario opcional y moderación. El archivo está archivado y no prueba implementación ni aprobación actual; no se debe copiar como esquema vigente.
- No reutilizar `solicitud_adopcion.calificacion`: es la calificación que asigna una fundación a una solicitud de adopción, no una reseña de cita.
- Dependencias funcionales: ciclo de vida de citas HU-031/HU-032; definición compartida de moderación con HU-063; lectura pública/propia de HU-062/HU-064.

**Definición pendiente:**

- No se ha definido una ventana temporal de edición.

### 7. Alcance

**Incluido – Backend y Frontend:**

- Validación de entrada, autorización por sesión y propiedad de cita.
- Regla de cita finalizada, persistencia, protección contra duplicados y edición de la reseña existente.
- Mostrar crear solo si la cita es elegible y no tiene reseña; mostrar editar si ya existe y proteger el estado de error/carga.
- Respuestas de API, errores, pruebas y documentación OpenAPI.

**Excluido:**

- Interfaces, presentación y captura visual de la reseña.
- Consulta pública, moderación y consulta del aliado, que corresponden a HU-062, HU-063 y HU-064.
- Cambios al ciclo de vida de la cita o a las calificaciones de adopción.

**Estimación total de la HU:** `?` SP. Escala de referencia del proyecto: Fibonacci modificada `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. La estimación requiere refinar el contrato de edición. UX/Diseño/Frontend/Backend por estimar.
