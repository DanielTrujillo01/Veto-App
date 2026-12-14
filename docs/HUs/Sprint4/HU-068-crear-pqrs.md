## HU-068 – Crear una PQRS

**Como:** Usuario autenticado.

**Quiero:** enviar una PQRS desde una página informativa y continuar la conversación por correo.

**Para:** ponerme en contacto con Equipo Veto sin necesitar una bandeja de casos dentro de Veto.

### 2. Criterios de aceptación

#### Registro y validación

- Se requiere iniciar sesión. El remitente y su correo se obtienen de la cuenta autenticada; el formulario no permite suplantar otro remitente.
- La página explica el canal y ofrece un formulario con asunto y descripción obligatorios. Cada campo admite como máximo 500 caracteres; se rechazan los campos vacíos o que excedan el límite. No se requiere categoría/tipo.
- Al enviar, el sistema remite un correo al buzón compartido de Equipo Veto. El correo contiene el asunto, la descripción y los datos de contacto de la cuenta autenticada; la dirección del buzón debe configurarse.
- El correo permite responder directamente al usuario por medio de `Reply-To` con el correo de su cuenta. El intercambio posterior se gestiona en el buzón y cliente de correo, no en una bandeja de Veto.
- La aplicación no crea ni conserva un caso, identificador de seguimiento o historial de mensajes en su base de datos. El hilo del proveedor de correo es el registro operativo.
- Si el envío no es aceptado por SMTP, la página muestra un error claro y no afirma que la solicitud fue enviada. El fallo se registra sin guardar el contenido del mensaje en logs de aplicación.
- Cuando SMTP acepta el envío, la página confirma que el mensaje fue enviado al servicio de correo; esto no garantiza que el destinatario lo haya leído o que no haya rebotado después.

#### Privacidad e integridad

- No existe consulta de casos ni acceso a mensajes de otros usuarios desde la aplicación.
- No se incluyen adjuntos, referencias a cita/pedido, estados, radicado o seguimiento dentro de Veto.

### 3. Endpoints propuestos

**Registrar una PQRS**

`POST /api/pqrs`

Estado: Nuevo endpoint propuesto; no existe un módulo ni endpoint PQRS activo.

Acceso: Sesión obligatoria. Se admite una cuenta activa con correo asociado; el remitente se deriva de la sesión.

Parámetros: Sin parámetros de ruta.

Cuerpo propuesto: `{ "asunto": "...", "descripcion": "..." }`. Ambos campos son obligatorios, no vacíos tras recortar espacios y de máximo 500 caracteres cada uno. `tipo` no se solicita.

Validaciones: validar sesión, asunto y descripción; tomar nombre/correo del usuario desde la sesión; enviar al buzón configurado con `Reply-To` igual al correo de la cuenta. No persiste el contenido en una tabla PQRS.

**Respuesta exitosa:**

Respuesta propuesta `200 OK` luego de que SMTP acepte el mensaje. No se genera un caso ni radicado:

```json
{ "confirmacion": "Mensaje enviado al correo de Equipo Veto" }
```

La confirmación solo indica aceptación por el servicio de correo, no lectura/entrega final. No se
devuelve identificador de caso porque el seguimiento ocurre en el hilo de correo.

**Errores esperados:** `400` campos inválidos; `401` sesión ausente; `503` servicio de correo no disponible; `500` fallo interno no recuperable.

### 4. Errores HTTP esperados

| Código | Situación                                                                                   |
| ------ | ------------------------------------------------------------------------------------------- |
| `400`  | Asunto/descripción vacíos o mayores a 500 caracteres.                                       |
| `401`  | Falta una sesión válida.                                                                    |
| `503`  | SMTP no acepta el mensaje; la interfaz debe permitir reintentar y no afirmar envío exitoso. |
| `500`  | Error interno; no se informa envío exitoso si no se obtuvo aceptación de SMTP.              |

### 5. Definition of Done (DoD)

- [ ] Solo una cuenta autenticada puede enviar; el nombre y correo provienen de esa cuenta.
- [ ] La página informativa incluye el formulario; asunto y descripción son obligatorios y tienen límite de 500 caracteres cada uno.
- [ ] El endpoint envía el mensaje al buzón compartido del Equipo Veto con `Reply-To` del usuario; la aplicación no persiste casos ni mensajes.
- [ ] La página muestra confirmación solo cuando SMTP acepta el correo; si falla, informa el error y permite reintentar.
- [ ] El usuario puede continuar la conversación respondiendo al correo recibido; el equipo la gestiona desde el buzón compartido.
- [ ] No se implementan radicado, consulta de estado, historial ni asignación dentro de Veto.
- [ ] Se documentan errores, permisos y contrato en Swagger/OpenAPI.
- [ ] Pruebas cubren autenticación, límites de texto, remitente derivado de sesión, correo aceptado/fallido y ausencia de guardado de contenido/caso.

### 6. Consideraciones técnicas

- **Existente:** API NestJS usa sesión por cookie, `AuthGuard`, `RolesGuard`, `RequestAutenticada`, `validar()`/Zod y errores estándar; escrituras a nombre de un usuario usan `DatabaseService.withUser`. El `CorreoService` existente usa `nodemailer` y la configuración `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` y `MAIL_FROM`; ya se reutiliza para correos de cuentas, citas y solicitudes de adopción.
- **No encontrado:** página/canal PQRS, buzón configurado o integración entrante. La migración `db/migrations/0001_baseline.sql` y posteriores no implementan una bandeja PQRS.
- **Reutilizable:** `CorreoService`/SMTP permite envío saliente; requiere configurar el buzón de Equipo Veto y establecer el `Reply-To` del usuario. SMTP no recibe ni archiva respuestas entrantes en Veto.
- **Implementación backend:** el destinatario se configura mediante `PQRS_DESTINO`; Docker local lo dirige a `equipo@veto.local` en Mailpit. No se persiste un caso ni el contenido en la base de datos.
- **Propuesto:** página informativa y endpoint de envío autenticado, sin migración ni tabla de casos. Las respuestas y el hilo se conservan en el proveedor de correo compartido.
- **Antecedente no normativo:** `docs/archivo/modelo-v1-completo/veto_schema.sql` asociaba PQRS a E13/E17 y proponía categorías `PETICION`, `QUEJA`, `RECLAMO`, `SUGERENCIA`, asunto, descripción, referencias opcionales, estado `RECIBIDA` y radicado numérico. Sus tablas no están en el esquema activo y sus valores no deben asumirse aprobados.
- **Dependencia:** HU-069 configura y opera la bandeja compartida donde se responde y conserva el hilo. No se comparte modelo de casos en la aplicación.
- Asunto y descripción obligatorios de máximo 500 caracteres cada uno.

**Decisiones pendientes que bloquean contrato y estimación:**

- Configurar la dirección del buzón compartido y confirmar el proveedor/cuenta que atenderá respuestas.
- Definir manejo operativo de rebotes y correos no entregados; la app solo conoce la aceptación SMTP, no la lectura final.
- Validar que el `Reply-To` permita responder al usuario desde el hilo compartido y que el equipo use esa bandeja.

### 7. Alcance

**Incluido – Frontend y Backend:**

- Página informativa y formulario autenticado de PQRS.
- Validación y envío al buzón compartido usando la identidad/correo de la sesión, confirmación y errores explícitos.

**Excluido:**

- Persistir casos/conversaciones, radicados, bandeja administrativa, asignaciones, estados y consulta de avance dentro de Veto.
- Importar correo entrante a la aplicación. La conversación se conserva en el proveedor de correo y se atiende desde el buzón compartido.
- Adjuntos, categorías, WhatsApp o compromisos de tiempo no definidos.

**Estimación total de la HU:** `?` SP. Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. UX/Diseño/Frontend/Backend por estimar; confirmar buzón y proveedor antes de estimar el envío end-to-end.
