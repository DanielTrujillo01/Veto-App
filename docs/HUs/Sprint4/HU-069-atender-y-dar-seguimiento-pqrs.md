## HU-069 – Atender PQRS por correo

**Como:** Equipo Veto.

**Quiero:** recibir y responder las PQRS desde un buzón compartido de correo.

**Para:** mantener la conversación y su historial en el correo, sin crear una bandeja de casos dentro de Veto.

### 2. Criterios de aceptación

#### Recepción y respuesta

- La solicitud enviada desde HU-068 llega al buzón compartido de Equipo Veto, con el asunto, descripción y correo del usuario autenticado.
- El Equipo Veto revisa y responde desde ese buzón; no se asigna ni se responde desde una bandeja dentro de Veto.
- El usuario puede responder directamente al correo. Esa respuesta llega al buzón compartido y el proveedor de correo conserva el hilo. El Equipo Veto continúa la conversación desde el mismo hilo.
- Para mantener el hilo, el envío inicial usa como `Reply-To` el correo de la cuenta del usuario, y el equipo responde desde la dirección compartida, no desde una cuenta personal.
- Veto no importa ni almacena correos entrantes, respuestas, casos o hilos en su base de datos. El proveedor/buzón de correo es el registro operativo.
- No hay estado formal, radicado, consulta de avance o asignación individual dentro de la aplicación. La atención se sigue en el hilo del buzón; cualquier etiqueta/estado interno del proveedor depende de su configuración.
- La dirección/proveedor del buzón compartido debe configurarse y los usuarios autorizados del Equipo Veto deben poder atenderlo.

### 3. Endpoints y manejo de correo

HU-069 no agrega endpoints ni una interfaz administrativa. HU-068 envía el correo inicial por `POST /api/pqrs`; las respuestas posteriores se reciben y envían desde el cliente/proveedor de correo compartido. El correo entrante no pasa por la API de Veto.

La integración depende de que el buzón compartido reciba respuestas dirigidas a su dirección y conserve los hilos. Confirmar proveedor, permisos del equipo y comportamiento de `Reply-To` antes de considerar completa la configuración.

### 4. Errores y contingencias

| Situación                                                       | Comportamiento esperado                                                                                            |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| El buzón no está configurado o SMTP no acepta el correo inicial | HU-068 muestra error; no confirma el envío. El equipo no tendrá el mensaje en su buzón.                            |
| Un correo del equipo rebota o no se entrega                     | La entrega y el rebote se gestionan desde el proveedor de correo; Veto no mantiene estado de entrega.              |
| El usuario responde desde su correo                             | El mensaje llega al buzón compartido por `Reply-To` y se conserva en el hilo; la aplicación no lo importa.         |
| El equipo responde desde una cuenta personal                    | Se rompe el uso consistente del hilo compartido; el procedimiento debe exigir responder desde el buzón del equipo. |

### 5. Definition of Done (DoD)

- [ ] Las solicitudes de la página de HU-068 llegan al buzón compartido con datos de contacto y texto del formulario.
- [ ] Las respuestas al usuario se redactan y envían desde el buzón compartido de Equipo Veto.
- [ ] `Reply-To` permite que una respuesta directa del usuario llegue al buzón y siga el hilo existente.
- [ ] La conversación y sus fechas/remitentes permanecen en el proveedor de correo; la aplicación no crea casos, estados, asignaciones ni historial.
- [ ] El equipo no responde desde cuentas personales para no separar el hilo del buzón compartido.
- [ ] Se prueba el flujo real correo inicial → respuesta del Equipo Veto → respuesta del usuario, incluyendo buzón no configurado y rebote/error.

### 6. Consideraciones técnicas

- **Existente:** `CorreoService` usa SMTP para enviar correos salientes en otros flujos. No recibe, lee ni importa respuestas entrantes; HU-068 solo necesita usarlo para enviar al buzón.
- **No encontrado:** integración de recepción de correo, mailbox compartido configurado, módulo, tabla o endpoint de casos PQRS. Esta HU no crea esos recursos dentro de Veto.
- El buzón/proveedor compartido conserva la conversación, fechas, remitentes y respuestas. La configuración de permisos, alias y threading pertenece al proveedor de correo.
- El backend debe fijar `Reply-To` al correo del usuario autenticado al enviar el formulario; no debe aceptar una dirección de remitente arbitraria del cliente.
- **Alcance de soporte:** esta versión cubre PQRS por correo. Si “soporte” debe usar el mismo canal, confirmarlo antes de añadirlo; no se inventan categoría, estados ni un flujo adicional.

**Definiciones pendientes:**

- Confirmar proveedor y dirección del buzón compartido, permisos de acceso del Equipo Veto y política del proveedor para conservar hilos y rebotes.
- Confirmar si el canal incluye también solicitudes de soporte, además de PQRS.
- Acordar límites operativos del envío y texto de ayuda de la página de HU-068.

### 7. Alcance

**Incluido – Operación del correo:**

- Recibir, responder y conservar el hilo de PQRS en el buzón compartido de Equipo Veto.
- Atender respuestas directas de usuario desde ese mismo hilo, fuera de la aplicación.
- Mantener remitente de equipo, fechas y destinatarios en el historial del proveedor.

**Excluido:**

- Bandeja de casos, persistencia de conversación, estados, asignaciones y consulta de avance dentro de Veto.
- Integración entrante que lea/importa correo a la aplicación.
- Desarrollo de páginas/formularios y envío inicial, cubiertos por HU-068.
- SLA, adjuntos, WhatsApp o soporte por un flujo distinto no definido.

**Estimación total de la HU:** `?` SP. Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?`. Depende de la configuración operativa del buzón y su proveedor; no requiere una bandeja o historial nuevo en Veto.
