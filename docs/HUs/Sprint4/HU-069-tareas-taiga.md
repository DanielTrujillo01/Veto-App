# HU-069 – Tareas para Taiga: atención de PQRS por correo

**Historia relacionada:** HU-069 – Atender PQRS por correo.

**Área:** Operación del correo compartido; sin nueva bandeja ni historial en la aplicación.

**Documento de especificación:** `HU-069-atender-y-dar-seguimiento-pqrs.md`.

**Objetivo:** permitir que Equipo Veto responda los correos de PQRS desde un buzón compartido y conserve allí el hilo completo.

**Tipo:** Historia de usuario / configuración operativa.

**Épica sugerida:** Pendiente de confirmar en Taiga; no inferirla del esquema archivado.

**Etiquetas sugeridas:** `pqrs`, `correo`, `operacion` (confirmar catálogo de Taiga).

**Prioridad:** No especificada.

**Estado de preparación:** El flujo por correo está definido; faltan proveedor, dirección y permisos del buzón.

**Estado inicial en Taiga:** No verificado. Esta versión aún no se ha registrado; al crearla, reemplazar el alcance anterior de bandeja/estados por el flujo de correo.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP, depende de la configuración del proveedor de correo.

## Tareas

**Tarea 1: Configurar un buzón compartido para PQRS**

**Descripción:**

Configurar una dirección compartida de Equipo Veto para recibir los mensajes enviados desde HU-068. Dar acceso únicamente al personal autorizado y permitir responder desde la dirección del equipo, no desde cuentas personales. Confirmar cómo el proveedor conserva los mensajes y organiza las respuestas en hilos.

**Alcance:**

Configuración del correo fuera de la aplicación. No crear usuarios asignados por caso, estados ni una tabla de PQRS.

**Componentes involucrados:**

Proveedor/cuenta corporativa de correo que elija Veto; configuración de destinatario y `Reply-To` del envío de HU-068.

**Resultado esperado:**

Buzón compartido accesible por Equipo Veto, con capacidad de recibir y responder mensajes de PQRS como grupo.

**Criterios de verificación:**

- El correo de prueba enviado desde la página de HU-068 llega al buzón acordado.
- El mensaje muestra el correo del usuario autenticado como remitente de respuesta (`Reply-To`).
- Equipo Veto puede responder desde la dirección compartida.
- El acceso al buzón se limita a integrantes autorizados.
- No se crea una asignación individual ni se guarda el caso en la base de datos de Veto.

**Dependencias:** HU-068 debe configurar el envío al destinatario compartido y el `Reply-To`.

**Estimación desglosada:** `?` SP; depende de las herramientas corporativas disponibles.

**Tarea 2: Verificar la conversación completa en el hilo del buzón**

**Descripción:**

Probar el flujo real: usuario autenticado envía el formulario; Equipo Veto recibe el correo y responde desde el buzón compartido; el usuario responde directamente desde su correo; la respuesta vuelve al buzón y permanece en el mismo hilo. Acordar cómo se revisan rebotes o mensajes no entregados en el proveedor.

**Alcance:**

Verificación operativa de la conversación de correo. La aplicación no recibe, importa ni muestra las respuestas entrantes.

**Componentes involucrados:**

Página y endpoint de HU-068; SMTP saliente; proveedor de correo y buzón compartido configurado en la Tarea 1.

**Resultado esperado:**

El intercambio entre usuario y Equipo Veto se conserva en el proveedor de correo y no requiere una página de seguimiento ni bandeja de casos en Veto.

**Criterios de verificación:**

- El equipo y el usuario pueden responder en ambos sentidos desde sus clientes de correo.
- Las respuestas directas del usuario llegan al buzón compartido y el proveedor las conserva en el hilo.
- Las respuestas del equipo salen desde la dirección compartida.
- Los rebotes o fallos de entrega se observan en las herramientas del proveedor; Veto no presenta un estado de entrega que no conoce.
- No se crean endpoints de consulta, respuestas o estados, ni persistencia del hilo dentro de Veto.

**Dependencias:** Tarea 1 y envío funcional de HU-068.

**Estimación desglosada:** `?` SP; sin cambios de código en Veto para recibir correo.

## Dependencias y bloqueos

HU-068 es necesaria para enviar el mensaje inicial al buzón compartido y dirigir las respuestas al correo de la cuenta autenticada. El `CorreoService` existente es saliente; no debe confundirse con una integración para leer correos entrantes. La dirección/proveedor y los permisos del buzón siguen pendientes.

El alcance anterior de HU-069 que pedía gestionar casos, asignaciones, estados e historial en Veto queda reemplazado por atención en correo. Al registrar en Taiga, usar el DoD actualizado de la especificación.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Mantener `?` hasta conocer el proveedor y el trabajo de configuración requerido. No estimar como desarrollo de backend de tickets.
