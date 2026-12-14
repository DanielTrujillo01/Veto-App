## HU-062 – Consultar reseñas publicables de aliados

**Como:** Tutor.

**Quiero:** consultar las calificaciones y reseñas publicables de otros tutores al comparar aliados.

**Para:** contar con información de experiencias previas al elegir un aliado.

### 2. Criterios de aceptación

#### Correspondencia y publicación

- Los datos devueltos corresponden exclusivamente al aliado identificado en la consulta.
- Solo se publican reseñas `PUBLICADO`; las reseñas `MARCADO`, `OCULTO` o en cualquier otro estado no publicable se excluyen.
- La lista, el conteo y cualquier cálculo de resumen consideran únicamente reseñas `PUBLICADO`. Las reseñas `MARCADO`, `OCULTO` o en otro estado no publicable no aparecen ni afectan el resumen.
- Cada reseña publicable muestra el nombre del tutor autor.
- Si no hay reseñas publicables, se devuelve una lista vacía y un conteo de cero.

#### Privacidad y lectura

- El nombre del tutor es visible como parte del requisito aprobado; la forma exacta del nombre (por ejemplo, nombre de perfil o nombre completo) debe precisarse antes de cerrar el contrato.
- La consulta aplica a todos los tipos de aliado que pueden compararse, no solo a clínicas.
- Se incluye promedio para facilitar la comparación visual tipo Maps; se calcula a una cifra decimal y solo considera reseñas `PUBLICADO`. La lista se ordena de la más reciente a la más antigua y no se pagina en esta primera versión.

### 3. Endpoints propuestos

**Consultar reseñas publicables y resumen de un aliado**

`GET /api/aliados/:aliadoId/resenas`

Estado: Endpoint implementado por separado. `GET /api/aliados/:aliadoId` mantiene su contrato; el directorio usa `GET /api/resenas/aliados` y `GET /api/aliados/:aliadoId/resenas` consulta las reseñas y el resumen.

Acceso: Sesión obligatoria, rol `TUTOR`, acorde con el actor de la HU y el acceso vigente al perfil de aliado.

Parámetros: `aliadoId` (UUID). Paginación y orden no definidos.

Cuerpo: No aplica.

Validaciones: UUID válido; visibilidad del aliado según la regla vigente; filtrar lista y resumen a reseñas `PUBLICADO`; mostrar el nombre del tutor conforme al formato aprobado.

**Respuesta exitosa:**

Ejemplo de forma, no contrato aprobado:

```json
{
  "aliadoId": "uuid",
  "cantidadResenas": 3,
  "promedio": 4.5,
  "resenas": [
    {
      "tutorNombre": "Nombre visible del tutor",
      "calificacion": 5,
      "comentario": "..."
    }
  ]
}
```

El conteo, el promedio y la lista usan solo las reseñas publicadas, por lo que el resumen es coherente y no revela valoraciones ocultas. Si no hay reseñas publicadas, el conteo es cero, el promedio es `null` y la lista queda vacía. El directorio entrega aliados con perfil público. Según el acceso vigente de `GET /api/aliados/:aliadoId`, las fundaciones no tienen perfil público comparable y sus reseñas no se exponen aquí. Los identificadores del directorio se usan internamente y no se solicitan al usuario.

**Errores esperados:** `400` UUID o parámetros inválidos; `401` sesión ausente; `403` rol distinto de tutor; `404` aliado inexistente o no visible; `500` error interno.

### 4. Errores HTTP esperados

| Código | Situación                                                          |
| ------ | ------------------------------------------------------------------ |
| `400`  | UUID o parámetros de paginación inválidos según contrato aprobado. |
| `401`  | Falta una sesión válida.                                           |
| `403`  | El usuario autenticado no tiene rol `TUTOR`.                       |
| `404`  | Aliado inexistente o no visible conforme a reglas de publicación.  |
| `500`  | Error interno de consulta.                                         |

### 5. Definition of Done (DoD)

- [x] El contrato muestra el nombre del tutor, el comentario completo, el conteo y el promedio de reseñas publicadas, con orden cronológico descendente.
- [x] La lista y los cálculos del resumen solo consideran reseñas `PUBLICADO`.
- [x] El caso sin reseñas devuelve lista vacía y cantidad cero.
- [x] Moderar u ocultar una reseña cambia su visibilidad en lecturas posteriores.
- [x] Pruebas cubren aislamiento entre aliados, estados moderados, datos vacíos, privacidad y errores; OpenAPI documenta el contrato.

### 6. Consideraciones técnicas

- **Existente:** `GET /api/aliados/:aliadoId` en `apps/api/src/modules/aliados/aliados.controller.ts` está protegido para `TUTOR` y consulta un perfil de aliado, pero no muestra reseñas. `GET /api/aliados/me` corresponde al aliado autenticado, no a una consulta pública.
- **No encontrado:** endpoint, tabla, vista o campo activo de reseñas/calificación de aliados. Las búsquedas de `calificacion` activas son de solicitudes de adopción y no son reutilizables para reseñas.
- **Modelo activo:** la migración `db/migrations/0001_baseline.sql` no contiene `resena`. La propuesta depende del modelo de HU-061 y del estado de moderación acordado en HU-063.
- **Propuesto:** lectura desde servicio/repositorio del módulo de reseñas; aplicar el predicado `PUBLICADO` tanto a la lista como a conteos/promedios. Coordinar con HU-064 para compartir la misma regla de promedio visible.
- **Antecedente no normativo:** el esquema archivado `docs/archivo/modelo-v1-completo/veto_schema.sql` usa E16 para HU-061–064 y propone una vista que agrega solo `PUBLICADO`; no está migrado en el modelo activo ni es una decisión vigente.
- Reutilizar guardas y validación actuales; las reglas de puntuación y moderación deben proceder de HU-061/HU-063, no del esquema archivado.

**Definiciones:**

- El perfil actual mantiene su respuesta; las reseñas se consultan por endpoint separado.
- Se muestra el nombre de perfil del tutor y el comentario completo. La lista usa orden cronológico descendente y no tiene paginación en esta primera versión.
- El aliado debe estar activo y tener perfil público conforme a `GET /api/aliados/:aliadoId`; una fundación, un aliado inexistente o inactivo responde 404.
- El promedio se aprobó para la experiencia de comparación y usa únicamente reseñas `PUBLICADO`.

### 7. Alcance

**Incluido – Backend:**

- Lectura aislada por aliado, filtro de publicación común a lista y resumen.
- Validación de parámetros, privacidad, respuestas vacías, errores, pruebas y OpenAPI.

**Excluido:**

- Componentes de comparación, ficha del aliado y presentación visual.
- Crear, editar o moderar reseñas (HU-061/HU-063).
- Cambiar la autenticación del catálogo completo.

**Estimación total de la HU:** `?` SP. Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. Queda indefinida hasta aprobar acceso, datos personales, agregación y paginación. UX 0; Diseño 0; Frontend 0; Backend `?`.
