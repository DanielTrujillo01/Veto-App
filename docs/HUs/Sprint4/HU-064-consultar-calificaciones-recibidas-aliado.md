## HU-064 – Consultar calificaciones recibidas por el aliado

**Como:** Aliado autenticado.

**Quiero:** consultar las calificaciones y reseñas publicables que he recibido.

**Para:** conocer la percepción de los tutores sobre mi aliado.

### 2. Criterios de aceptación

#### Acceso al recurso propio

- Solo una cuenta autenticada con rol `ALIADO` puede consultar esta información.
- El servidor resuelve el aliado desde la cuenta de sesión; no permite consultar la entidad de otro aliado mediante un ID de cliente.
- Si la cuenta no tiene entidad aliada asociada, la API responde según el patrón de recurso inexistente ya usado por aliados.

#### Datos y consistencia

- Se devuelven únicamente reseñas publicables según la regla compartida con HU-062/HU-063.
- Cada reseña muestra el nombre del tutor autor.
- Se muestra completo el comentario de cada reseña publicable.
- El conteo considera todas las reseñas recibidas, incluso las que están marcadas u ocultas; estas últimas no aparecen en la lista.
- Se muestra el promedio sin requerir aprobación adicional y se calcula solo con reseñas `PUBLICADO`, igual que la información que se muestra en HU-062.
- Sin reseñas, se devuelve una colección vacía y un conteo de cero; no se fabrica un promedio ni una calificación.
- Una moderación posterior se refleja en una nueva consulta.

### 3. Endpoints propuestos

**Consultar reseñas publicables del aliado autenticado**

`GET /api/aliados/me/resenas`

Estado: Nuevo endpoint propuesto. `GET /api/aliados/me` existe y retorna el aliado asociado, pero no calificaciones.

Acceso: Sesión obligatoria, rol `ALIADO`.

Parámetros: Sin parámetros de propiedad; paginación/orden pendientes de definición.

Cuerpo: No aplica.

Validaciones: Resolver `aliado.id` mediante la sesión y relación `aliado.usuario_id`; devolver en la lista solo reseñas `PUBLICADO`; no aceptar `aliadoId` del cliente para autorizar; incluir el nombre y comentario completo del tutor/reseña; calcular el conteo total sobre todas las reseñas y el promedio solo sobre `PUBLICADO`.

**Respuesta exitosa:**

Ejemplo ilustrativo:

```json
{
  "resumen": { "cantidadResenas": 2, "promedioPublicado": 5 },
  "resenas": [
    {
      "tutorNombre": "Nombre visible del tutor",
      "calificacion": 5,
      "comentario": "..."
    }
  ]
}
```

El nombre exacto de las propiedades, formato del nombre visible del tutor y paginación están pendientes. El conteo incluye todos los estados; las reseñas y el promedio solo incluyen `PUBLICADO`. Si no hay reseñas publicadas, se devuelve el conteo correspondiente y el promedio como `null` (sin calificación inventada).

**Errores esperados:** `400` parámetros inválidos si se aprueba paginación; `401` sesión ausente; `403` rol no permitido; `404` no existe aliado asociado a la cuenta; `500` error interno.

### 4. Errores HTTP esperados

| Código | Situación                                                 |
| ------ | --------------------------------------------------------- |
| `400`  | Parámetros de consulta inválidos según contrato aprobado. |
| `401`  | Falta una sesión válida.                                  |
| `403`  | El usuario autenticado no tiene rol `ALIADO`.             |
| `404`  | La cuenta no tiene aliado asociado.                       |
| `500`  | Error interno de consulta.                                |

### 5. Definition of Done (DoD)

- [x] La operación obtiene el aliado desde la identidad autenticada y no admite acceso cruzado por IDs.
- [x] La lista incluye reseñas `PUBLICADO` con comentario completo y nombre del tutor; el conteo considera todas las reseñas recibidas, incluidas `MARCADO`/`OCULTO`.
- [x] Se devuelve el promedio sin aprobación adicional; se calcula únicamente con reseñas `PUBLICADO`, y es `null` cuando no hay reseñas publicadas.
- [x] El caso sin reseñas devuelve lista vacía y conteo cero; no presenta promedio ni calificación inventados.
- [x] Una decisión de moderación altera el conjunto consultado en solicitudes posteriores.
- [x] Pruebas cubren rol, aislamiento, moderación, ausencia de registros y error de consulta; OpenAPI documenta el contrato.

### 6. Consideraciones técnicas

- **Existente:** `GET /api/aliados/me` en `apps/api/src/modules/aliados/aliados.controller.ts` exige `ALIADO` y utiliza `request.usuario.id`; `AliadosService.obtenerDeUsuario()` resuelve el aliado asociado. Reutilizar esa relación y guardas.
- **No encontrado:** endpoint propio de reseñas/calificaciones, modelo de reseñas activo o resumen. `db/migrations/0001_baseline.sql` no contiene `resena`.
- **Propuesto:** agregar lectura en el módulo propietario de reseñas, no duplicar un servicio/tabla dentro de `aliados`. Filtrar lista y promedio por `PUBLICADO`; conservar el conteo total de reseñas recibidas y compartir con HU-062 la regla de promedio visible.
- El diseño requiere HU-061 para fuente y HU-063 para moderación. Los comentarios se muestran completos; falta precisar formato del nombre visible y paginación.
- **Antecedente no normativo:** la tabla/vista de reseñas del esquema archivado incluía E16 y agregación de reseñas publicadas; no está aplicada ni es fuente de verdad.
- No hay que modificar el perfil de aliado existente salvo que se decida expresamente otro contrato.

**Decisiones de contrato aplicadas para esta implementación:**

- Se reutiliza el contrato de HU-062: `tutorNombre` es el nombre de perfil, comentario completo, orden descendente por fecha/ID y sin paginación.
- La respuesta usa `resumen.cantidadResenas` (todos los estados), `resumen.promedioPublicado` (solo `PUBLICADO`) y `resenas` (solo `PUBLICADO`); el promedio se redondea a una cifra decimal.
- El endpoint permite cualquier tipo de aliado con entidad asociada, independientemente del estado del aliado; no aplica filtro de estado en esta consulta privada.
- Si la cuenta no tiene aliado asociado, se reutiliza el `404` de `AliadosService.obtenerDeUsuario()`.
- El estado publicable es `PUBLICADO`; cambios de HU-063 se reflejan en la siguiente lectura.

### 7. Alcance

**Incluido – Backend y Frontend:**

- Resolver el aliado autenticado y consultar sus reseñas publicables.
- Calcular el promedio de reseñas publicadas y el conteo total recibido, validar acceso y asegurar consistencia con moderación.
- Errores, pruebas y OpenAPI.
- Vista de calificaciones y reseñas recibidas, enlazada desde la navegación del panel del aliado.

**Excluido:**

- Notificaciones.
- Moderar reseñas o publicar contenido (HU-063).
- Consultar reseñas públicas durante comparación (HU-062).

**Estimación total de la HU:** `?` SP. Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. Indefinida hasta aprobar esquema y contrato compartido. La vista está integrada al panel del aliado; UX, Diseño y Frontend cubren esta experiencia.
