# HU-095 – Enviar correo de confirmación al enviar solicitud de adopción

**Como:** tutor.

**Quiero:** recibir un correo cuando se registre correctamente mi solicitud de adopción.

**Para:** confirmar su recepción y conservar una referencia de la solicitud.

## 2. Criterios de aceptación

### Confirmación de registro

- Solo después de persistir correctamente una nueva solicitud, el sistema intenta enviar un correo al correo vigente asociado al tutor autenticado.
- El correo confirma la recepción en español e identifica legiblemente la adopción solicitada mediante el nombre visible de la mascota (y la especie si es necesario y está disponible). No expone el ID/UUID interno de la solicitud ni de la mascota.
- El asunto y el texto se redactan según el evento. Asunto propuesto: «Recibimos tu solicitud de adopción». Cuerpo propuesto: «Hola, {{nombreTutor}}. Recibimos correctamente tu solicitud de adopción para {{nombreMascota}}. Este correo confirma la recepción de tu solicitud. Equipo Veto».
- El sistema realiza un único intento SMTP después de confirmar la solicitud. Si falla, registra el error y la solicitud ya creada permanece disponible; no reintenta el correo.
- Cualquier fallo posterior al commit al preparar los datos del correo o al enviarlo se registra y no cambia la respuesta exitosa de creación (`201`) ni revierte la solicitud.

### Privacidad e idempotencia

- El destinatario se obtiene del tutor autenticado y de la cuenta persistida, no de un correo arbitrario del cliente.
- El registro de solicitud y el envío de correo son operaciones separadas: un fallo SMTP no revierte ni duplica la solicitud.
- El correo no revela información sensible innecesaria ni datos de la fundación/animal no definidos para el mensaje.

### Contexto del flujo HU-090 implementado

- **Implementado:** HU-090 ya cuenta con un flujo por pasos y el endpoint `POST /api/adopciones/:mascotaId/solicitud`, que crea y persiste la solicitud completa. El envío del correo de HU-095 se integra como efecto secundario post-commit de ese endpoint; no es necesario esperar a que HU-090 se implemente.
- **Pendiente de integración en HU-095:** el contrato de respuesta actual no incluye el nombre visible de la mascota ni el correo del tutor. El Backend debe obtenerlos de relaciones/datos persistidos y de la identidad autenticada para construir el correo, sin añadirlos a la respuesta pública ni confiar en un correo enviado por el cliente.
- **Confirmado:** asunto y contenido se redactan en español, describiendo la recepción de la solicitud y la mascota/adopción por su nombre visible; no incluir IDs/UUID internos. Se puede incluir la especie si ayuda a identificarla y el flujo HU-090 la proporciona.
- **Confirmado:** usar el nombre visible de la mascota como identificador; agregar la especie solo si hace falta para distinguirla.
- **Confirmado:** se hace un único intento de envío. Si falla, se registra el error y no se reintenta automáticamente.

## 3. Endpoint existente relacionado (HU-090)

HU-095 no requiere crear un endpoint separado para enviar el correo. El correo se integra en el endpoint de creación existente de HU-090.

**Enviar solicitud de adopción completa (HU-090)**

Ruta: `POST /api/adopciones/:mascotaId/solicitud`.

Estado: Implementado por HU-090; HU-095 añade el efecto secundario de correo post-commit.

Acceso: Sesión autenticada y rol `TUTOR`. `tutorId` se toma de la sesión.

Parámetros: `mascotaId` (UUID) en la ruta. No recibe body; las respuestas del formulario se guardan previamente por pasos mediante HU-090.

Validaciones: requiere los cuatro pasos completos, una publicación `DISPONIBLE` y que el tutor no tenga ya una solicitud activa para esa mascota. El servicio crea la solicitud y elimina el borrador dentro de la transacción. Los datos para correo se obtienen del tutor autenticado y de la mascota relacionada persistida, no del cliente.

**Respuesta exitosa:** `201 Created`, conserva el contrato actual y no expone el correo ni el nombre de mascota para el envío:

```json
{
  "id": "uuid",
  "mascotaAdopcionId": "uuid",
  "estado": "ENVIADA",
  "creadoEn": "2026-11-30T12:00:00.000Z"
}
```

**Errores esperados:** `400` si faltan pasos o respuestas requeridas; `404` si la publicación no está disponible; `409` si el tutor ya tiene una solicitud activa. Un fallo SMTP después del commit no cambia la respuesta exitosa ni provoca otra inserción.

No se propone endpoint de correo, endpoint de reintento, cola/outbox ni persistencia del estado de entrega. El envío es un intento post-commit y un fallo no cambia el resultado de la creación.

## 4. Errores HTTP esperados

HU-095 no añade errores HTTP. El endpoint existente conserva sus códigos (`201`, `400`, `404`, `409`). Al fallo SMTP se registra el error y se conserva la respuesta exitosa `201` de la solicitud ya persistida.

## 5. Definition of Done (DoD)

- [ ] Se integra el correo en `POST /api/adopciones/:mascotaId/solicitud` después de que la transacción de HU-090 confirma la solicitud.
- [ ] El destinatario es el correo de la cuenta tutor asociada a la sesión y no un dato confiado al cliente.
- [ ] El mensaje en español confirma recepción e identifica la adopción por el nombre visible de la mascota, sin exponer IDs/UUID internos ni datos sensibles.
- [ ] SMTP se intenta una sola vez después del commit; si falla, se registra el error y se conserva la solicitud sin reintentar.
- [ ] Un fallo posterior al commit al consultar/preparar destinatario o contenido también se registra sin cambiar el `201` ni revertir la solicitud.
- [ ] Un fallo SMTP no vuelve a crear la solicitud ni modifica su estado.
- [ ] Pruebas cubren creación exitosa y fallo de correo sin revertir ni duplicar la solicitud.
- [ ] Se conserva el contrato HTTP existente de HU-090; HU-095 no añade una ruta ni expone datos auxiliares del correo.

## 6. Consideraciones técnicas

- **Existente:** `solicitud_adopcion` en `db/migrations/0001_baseline.sql` tiene `id`, `mascota_adopcion_id`, `tutor_id`, datos del formulario, `estado` y `creado_en`. El índice parcial `solicitud_activa_unica` impide solicitudes activas duplicadas por pareja mascota/tutor.
- **Existente:** HU-090 está implementada en `AdopcionController`, `AdopcionService` y `AdopcionRepository`. `POST /api/adopciones/:mascotaId/solicitud` requiere tutor autenticado y crea la solicitud a partir del borrador completo dentro de `DatabaseService.withUser`; la transacción confirma antes de devolver el resultado. La respuesta `SolicitudAdopcionCreada` contiene `id`, `mascotaAdopcionId`, `estado` y `creadoEn`, pero no incluye correo ni nombre visible de mascota.
- **Existente:** `CorreoService` en `apps/api/src/modules/identidad/correo.service.ts` reutiliza Nodemailer y configuración SMTP. Implementa recuperación de contraseña y aviso de pedido cancelado, no confirmación de adopción.
- **Integración HU-095:** en el servicio existente, obtener internamente el correo del tutor autenticado y el nombre visible de la mascota relacionada; realizar el intento SMTP únicamente después de que `withUser` haya hecho commit. Mantener sin cambios el contrato público de respuesta. La restricción de solicitud activa evita una segunda solicitud; el fallo SMTP no debe causar un segundo intento de creación.
- **Entrega:** se realiza un único intento SMTP después del commit. Si falla la preparación de destinatario/contenido o el envío SMTP, se registra el error y no se reintenta; no se requiere cola/outbox ni persistir el estado de entrega. La solicitud debe permanecer creada y su operación no debe devolver un fallo que induzca a repetirla.
- **Seguridad:** usar `usuarioId` de `AuthGuard`, leer el correo de `usuario` relacionado con `solicitud_adopcion.tutor_id`; la petición no debe elegir un destinatario diferente.
- **Transacción:** persistir solicitud y datos del formulario dentro de `DatabaseService.withUser(tutorId, ...)`; enviar el correo después del commit para que un error SMTP no revierta la solicitud.
- **Prueba existente HU-090:** `apps/api/test/hu090-solicitud-adopcion.spec.ts` cubre el formulario por pasos, el envío `201` y el segundo envío de una solicitud activa (`409`), usando base de datos simulada. HU-095 debe añadir pruebas SMTP al flujo existente; no sustituir ni duplicar las pruebas de HU-090.
- **Taiga:** épica **E19 – Mensajería y notificaciones de adopción**. Etiquetas sugeridas: `backend`, `adopcion`, `correo`; validar si existen en Taiga.

## 7. Alcance

**Incluido – Backend:** integrar en el flujo HU-090 existente un intento de correo post-persistencia en español, dirigido al correo del tutor autenticado, con identificación legible de la mascota/adopción sin UUID interno; registrar el fallo sin revertir ni duplicar la solicitud.

**Excluido:** crear un nuevo formulario, endpoint o flujo de solicitud; cambiar el contrato HTTP de HU-090; Frontend, UX/UI y diseño; correo a fundación; reintentos automáticos, cola/outbox y persistencia del estado de entrega.

**Estimación total de la HU:** 3 SP, preliminar para la integración de correo con el flujo existente. Backend: 3; UX: 0; Diseño: 0; Frontend: 0.
