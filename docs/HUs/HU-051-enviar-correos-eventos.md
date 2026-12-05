# HU-051 – Enviar correos para registro, eliminación de cuenta y citas

**Como:** sistema de Veto.

**Quiero:** enviar correos asociados a los eventos de registro, eliminación de cuenta y cita.

**Para:** comunicar al usuario las operaciones relevantes de su cuenta y sus citas.

## 2. Criterios de aceptación

### Envío por evento

- Cuando ocurra cada evento confirmado para esta HU, la API usa el servicio SMTP existente para enviar el correo al destinatario definido para ese evento.
- Un error del proveedor queda registrado con información suficiente para diagnóstico, sin registrar contraseñas, tokens ni contenido sensible.
- El error de envío no revierte ni bloquea la operación principal una vez que esta se haya confirmado.
- No se requiere una cola durable ni reintentos automáticos; se cumple el criterio de registrar el fallo y conservar la operación principal.

### Contenido y privacidad

- Cada correo contiene únicamente la información necesaria para identificar y explicar el evento.
- Los mensajes se redactan en español, con asunto claro y contenido mínimo para el evento. No es obligatorio incluir enlaces; si uno resulta necesario, deberá usar una URL válida configurada por entorno.
- El mensaje no incluye contraseñas, secretos de autenticación, tokens de sesión ni información clínica innecesaria.

### Decisiones confirmadas y límite de alcance

- **Confirmado:** el correo de registro aplica a todos los tipos de cuenta que Veto permita registrar: tutores, aliados (incluidas fundaciones) y veterinarios, también cuando el registro se completa mediante un flujo alternativo que crea una cuenta.
- **Confirmado:** cuando se elimine una cuenta de cualquier tipo, se enviará confirmación al correo que tenía asociado antes de la baja. HU-051 integra el envío en las operaciones de eliminación; no amplía por sí sola el acceso ni la lógica de baja de roles que aún no tengan esa operación.
- **Confirmado:** los asuntos y cuerpos se redactan en español según la información necesaria de cada evento. No se necesita decisión separada de negocio para el texto editorial ni enlaces que no aporten valor.
- **Confirmado:** no se requiere cola durable ni reintento automático. Basta con registrar el fallo y no bloquear la operación principal.
- **Confirmado para citas:** al crear una reserva `AGENDADA`, se envía al tutor el correo de cita confirmada. Si la reserva se crea `PENDIENTE`, se envía al tutor la recepción de la solicitud y al administrador del aliado el aviso de solicitud pendiente. Si después el aliado acepta la cita (`PENDIENTE → AGENDADA`), se envía al tutor un correo de confirmación.
- **Confirmado para rechazo:** cuando el aliado rechaza una cita `PENDIENTE` (transición a `CANCELADA` por la acción de rechazo), se envía al tutor un correo informando que la solicitud fue rechazada. El motivo es opcional; se incluye si la operación lo proporciona. Si no se proporciona, el correo comunica el rechazo sin inventar una razón.
- **Confirmado para cancelación:** si el tutor cancela una cita, se envía un correo al administrador del aliado; si el aliado o veterinario autorizado la cancela, se envía al tutor. El rechazo de una cita `PENDIENTE` se notifica como rechazo al tutor, sin enviar un segundo correo genérico de cancelación.
- **Confirmado para reprogramación:** si el tutor reprograma una cita, se envía un correo al administrador del aliado; si el aliado o veterinario autorizado la reprograma, se envía al tutor. El correo indica la nueva fecha y hora. La reprogramación es un evento propio y no genera además un correo de cancelación por el cambio de fecha.
- **Límite de alcance:** HU-051 envía correos por registro de cuenta, eliminación de cuenta, los eventos de cita confirmada/solicitud pendiente/rechazo descritos arriba, y cancelaciones y reprogramaciones iniciadas por tutor o aliado. No envía correos por finalización ni inasistencia. No crea ni implementa operaciones de ciclo de vida de citas; cuando una operación de aceptación, rechazo, cancelación o reprogramación todavía no exista, la integración del correo depende de la HU que la implemente.

## 3. Endpoints propuestos

Esta HU no requiere un endpoint HTTP nuevo: el envío corresponde a efectos secundarios de las operaciones de registro, baja y gestión de citas. No se debe exponer un endpoint público para enviar correos arbitrarios.

**Registro de cuenta**

Rutas existentes de creación de cuentas, sin cambios de contrato:

- `POST /api/usuarios` — tutor.
- `POST /api/aliados` y `POST /api/aliados/fundaciones` — aliado y fundación.
- `POST /api/aliados/:clinicaId/veterinarios` — veterinario creado por el administrador de clínica.
- El flujo Google que completa un registro nuevo también debe disparar el correo de registro.

Estado: rutas existentes; integración de correo propuesta para todos los flujos de creación de cuenta.

Acceso: según cada ruta existente (público, sesión/administración de aliado o flujo temporal Google).

Parámetros: los propios de cada ruta existente.

Cuerpo: contrato de entrada vigente de la ruta. El destinatario se toma del correo de la cuenta creada y no se devuelve información de credenciales.

Validaciones: se conservan las actuales. El correo se intenta solo después de confirmar la creación.

**Respuesta exitosa:** se conserva la respuesta existente de cada ruta; el envío no cambia sus contratos.

```json
{
  "usuario": {
    "id": "uuid",
    "nombre": "Ana",
    "correo": "ana@example.com",
    "rol": "TUTOR"
  }
}
```

**Errores esperados:** se mantienen los errores actuales del registro (`400`, `409`, `500`). Un fallo SMTP no cambia una respuesta exitosa de registro a error.

**Eliminación de cuenta**

`DELETE /api/identidad/me`

Estado: Existente; integración de correo propuesta.

Acceso: Sesión autenticada según la operación de eliminación de cada tipo de cuenta. La implementación actual de `DELETE /api/identidad/me` permite autoeliminación únicamente a tutores y exige confirmación/reautenticación según el método de acceso. Las operaciones de baja de otros roles pertenecen a sus HUs responsables; cuando existan, también dispararán este correo.

Parámetros: Ninguno.

Cuerpo: contrato actual `EliminarCuenta`.

Validaciones: Capturar el correo y datos mínimos del destinatario antes de anonimizar la cuenta. Enviar después del commit; nunca usar el correo anonimizado `eliminado+...@veto.invalid` como destino. El fallo no debe revertir la baja ni sus efectos asociados.

**Respuesta exitosa:** contrato actual `{ "mensaje": "..." }`.

**Errores esperados:** errores vigentes de autenticación, autorización, validación y cuenta. El fallo SMTP se registra y no se expone como fallo de eliminación.

**Eventos de cita**

No se propone una ruta nueva. La matriz aprobada para correo es:

| Evento                                                 | Destinatario del correo          | Situación en el Backend actual                                                                                                                                                                      |
| ------------------------------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reserva creada con estado `AGENDADA`                   | Tutor                            | Existe `POST /api/reservas`; integrar el envío después del commit.                                                                                                                                  |
| Reserva creada con estado `PENDIENTE`                  | Tutor y administrador del aliado | Existe `POST /api/reservas`; enviar recepción al tutor y aviso de solicitud pendiente al aliado.                                                                                                    |
| Cita aceptada: `PENDIENTE → AGENDADA` por el aliado    | Tutor                            | Si la operación de aceptación aún no existe, integrar el correo en la HU que la implemente.                                                                                                         |
| Cita rechazada: `PENDIENTE → CANCELADA` por el aliado  | Tutor                            | Si la operación de rechazo aún no existe, integrar el correo en la HU que la implemente; incluir el motivo si se proporciona.                                                                       |
| Cita cancelada por el tutor                            | Administrador del aliado         | Integrar el correo en la HU dueña de la operación si aún no existe.                                                                                                                                 |
| Cita cancelada por el aliado/veterinario autorizado    | Tutor                            | Integrar el correo en la HU dueña de la operación si aún no existe. El rechazo de una cita `PENDIENTE` usa el evento de rechazo de la fila anterior y no genera un correo adicional de cancelación. |
| Cita reprogramada por el tutor                         | Administrador del aliado         | Integrar el correo en la HU dueña de la operación si aún no existe; incluir la nueva fecha y hora.                                                                                                  |
| Cita reprogramada por el aliado/veterinario autorizado | Tutor                            | Integrar el correo en la HU dueña de la operación si aún no existe; incluir la nueva fecha y hora.                                                                                                  |
| Finalización o inasistencia                            | Ninguno en HU-051                | No enviar correo por estos eventos en el alcance confirmado de esta HU.                                                                                                                             |

Los correos de cita incluirán una referencia legible y el estado necesario para explicar la confirmación, recepción, rechazo, cancelación o reprogramación. En el rechazo se incluye el motivo solo cuando la operación lo proporciona; en la reprogramación se indica la nueva fecha y hora. No se incluyen observaciones ni recomendaciones clínicas. Las HUs 047–050 son de pedidos y sus reglas de correo no se reutilizan como eventos de cita.

## 4. Errores HTTP esperados

| Código | Situación                                                                                                        |
| ------ | ---------------------------------------------------------------------------------------------------------------- |
| `400`  | Datos de registro o solicitud de eliminación inválidos, según contratos existentes.                              |
| `401`  | Sesión o reautenticación requerida para eliminar la cuenta.                                                      |
| `403`  | Rol no habilitado para autoeliminación, según la política actual.                                                |
| `409`  | Correo de registro duplicado u otro conflicto existente.                                                         |
| `500`  | Fallo interno de la operación principal. Un fallo de correo, por sí solo, no debe producirlo después del commit. |

## 5. Definition of Done (DoD)

- [ ] El registro de cuenta y las operaciones de eliminación existentes para cualquier tipo de cuenta intentan enviar sus correos después de confirmar la operación principal.
- [ ] Una reserva `AGENDADA` envía confirmación al tutor; una reserva `PENDIENTE` envía recepción al tutor y aviso de solicitud pendiente al administrador del aliado.
- [ ] La aceptación posterior de una cita `PENDIENTE` envía confirmación al tutor cuando exista la operación responsable.
- [ ] El rechazo de una cita `PENDIENTE` por el aliado envía un correo al tutor cuando exista la operación responsable; incluye el motivo si se proporciona y no inventa uno si falta.
- [ ] La cancelación iniciada por el tutor envía correo al administrador del aliado; la iniciada por el aliado/veterinario autorizado envía correo al tutor. El rechazo de una cita `PENDIENTE` no genera un segundo correo genérico de cancelación.
- [ ] La reprogramación iniciada por el tutor envía correo al administrador del aliado; la iniciada por el aliado/veterinario autorizado envía correo al tutor e indica la nueva fecha y hora. No se envía además un correo de cancelación por el mismo cambio.
- [ ] No se envían correos por finalización ni inasistencia de citas en esta HU.
- [ ] La HU no crea ni modifica operaciones/endpoints de citas; los correos de aceptación, rechazo, cancelación y reprogramación se integran en la HU que implemente esas operaciones si aún no existen.
- [ ] Se reutiliza/extiende el servicio de correo existente sin duplicar transportes SMTP.
- [ ] El correo se intenta después de confirmar la operación principal y su fallo queda registrado sin revertirla.
- [ ] Todos los flujos existentes de creación de cuenta (tutor, aliado/fundación y veterinario) intentan enviar un correo en español después de persistir la cuenta.
- [ ] Cada operación de baja obtiene el destinatario antes de anonimizar los datos y no filtra credenciales ni secretos. La política y lógica de baja de roles aún no soportados no se implementa en HU-051.
- [ ] Los correos tienen asunto y cuerpo en español, adecuados al evento, sin requerir enlaces innecesarios.
- [ ] No se crean rutas públicas de envío de correo ni se requiere cola durable/reintento automático.
- [ ] Las pruebas cubren éxito, proveedor no disponible/fallido y persistencia de la operación principal.
- [ ] La documentación OpenAPI refleja únicamente los contratos HTTP existentes que cambien.

## 6. Consideraciones técnicas

- **Existente:** `apps/api/src/modules/identidad/correo.service.ts` crea un transporte con Nodemailer desde `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` y `MAIL_FROM`; dispone de `enviarCodigoRecuperacion` y `enviarAvisoPedidoCancelado`, verificación SMTP y logs sin credenciales. La configuración se valida en `apps/api/src/config/env.ts`.
- **Existente:** `IdentidadService.createTutor()` persiste el registro con `DatabaseService.withUser(null, ...)`; `eliminarCuenta()` anonimiza al tutor, elimina sesiones y cancela citas futuras dentro de una transacción. Los controladores están en `apps/api/src/modules/identidad/identidad.controller.ts`.
- **Existente:** otras operaciones de creación de cuenta están en los módulos de aliados/fundaciones/veterinarios y el registro OAuth de Google. La integración de confirmación cubre todos los flujos que efectivamente crean una cuenta, sin asumir que una autenticación de una cuenta ya existente sea un registro.
- **Existente:** reservas y citas se crean en `apps/api/src/modules/reservas/reserva.service.ts`; el aliado cierra citas en `apps/api/src/modules/gestion-citas/gestion-cita.service.ts`.
- **Existente:** el aviso SMTP de pedidos ya se envía después del commit en `apps/api/src/modules/comercio/pedidos.service.ts`; este patrón evita revertir la operación principal. No es una plantilla reutilizable para registro o citas sin definición funcional.
- **Contraste HUs 047–050:** la HU-048-I especifica notificación interna al tutor por cambio de estado de pedido y excluye correo; HU-048-II/HU-049 especifican notificación interna y correo al aliado cuando el tutor cancela un pedido. Son reglas de pedidos y no incorporan acciones de citas a HU-051.
- **Propuesto:** centralizar nuevos mensajes en `CorreoService` (o extraer un módulo común si la dependencia modular lo requiere), sin crear un segundo transporte. `IdentidadModule` ya exporta `CorreoService`; evitar ciclos de módulos al conectarlo con reservas/gestión de citas.
- **Persistencia:** no se encontró tabla de correos/outbox ni estado de entrega. No hace falta migración: el criterio acordado es registrar fallos en logs y mantener la operación principal.
- **Plantillas propuestas en español:**
  - Registro — Asunto: «Tu cuenta de Veto está lista». Cuerpo: «Hola, {{nombre}}. Tu cuenta de Veto se creó correctamente. Ya puedes ingresar con {{correo}}. Por seguridad, nunca compartas tu contraseña por correo. Equipo Veto».
  - Eliminación — Asunto: «Confirmación de eliminación de tu cuenta de Veto». Cuerpo: «Hola, {{nombre}}. Confirmamos que tu cuenta de Veto fue eliminada. Este mensaje se envió a la dirección que estaba asociada a la cuenta antes de eliminarla. Equipo Veto».
  - Reserva `PENDIENTE` — asunto «Recibimos tu solicitud de cita» para el tutor y «Nueva solicitud de cita pendiente» para el administrador del aliado.
  - Reserva `AGENDADA` o aceptación posterior — asunto «Tu cita está confirmada» para el tutor.
  - Rechazo de cita pendiente — asunto y mensaje en español que informan al tutor que la solicitud fue rechazada; incluir el motivo si la operación lo proporciona.
  - Cancelación por el tutor — asunto «Cita cancelada por el tutor» para el administrador del aliado; el mensaje identifica la cita cancelada.
  - Cancelación por el aliado o veterinario autorizado — asunto «Tu cita fue cancelada» para el tutor; el mensaje identifica la cita cancelada.
  - Reprogramación por el tutor — asunto «Cita reprogramada por el tutor» para el administrador del aliado; el mensaje identifica la nueva fecha y hora.
  - Reprogramación por el aliado o veterinario autorizado — asunto «Tu cita fue reprogramada» para el tutor; el mensaje identifica la nueva fecha y hora.
- **Pruebas:** revisar `apps/api/test/hu001-hu007-registro.spec.ts`, pruebas de reserva/cierre y `apps/api/test/hu049-cancelar-pedido-tutor.spec.ts` para reutilizar patrones de simulación SMTP.
- **Taiga:** épica de referencia **E09 – Notificaciones y comunicaciones**. Etiquetas sugeridas: `backend`, `correo`, `notificaciones`; confirmar que existan en el proyecto Taiga.

## 7. Alcance

**Incluido – Backend:** reutilizar el transporte SMTP e integrar correos post-commit en el registro de cuentas, las operaciones de eliminación existentes para cualquier rol, reservas `AGENDADA`/`PENDIENTE`, aceptación/rechazo de una cita pendiente y cancelación/reprogramación de citas con notificación a la contraparte; registrar fallos, proteger datos y probar que el correo no revierta el evento principal.

**Excluido:** Frontend, UX/UI, plantillas visuales; crear o ampliar la política/operaciones de eliminación de cuentas para roles que aún no tengan esa función; correos de recuperación y cancelación de pedidos ya implementados; correos por finalización o inasistencia; creación de operaciones/endpoints de citas. La aceptación, el rechazo, la cancelación y la reprogramación son dependencias de sus HUs responsables si las operaciones todavía no existen. No se construye cola ni reintento automático.

**Estimación total de la HU:** 5 puntos (Fibonacci modificado), estimación preliminar; revisar por la inclusión de correos de cancelación y reprogramación. Backend: 5; UX: 0; Diseño: 0; Frontend: 0.
