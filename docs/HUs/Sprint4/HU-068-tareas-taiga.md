# HU-068 – Tareas de implementación para Taiga

**Historia relacionada:** HU-068 – Crear una PQRS.

**Área:** Frontend y Backend.

**Documento de especificación:** `HU-068-crear-pqrs.md`.

**Objetivo:** ofrecer una página autenticada que envía la PQRS por correo sin crear un sistema de casos dentro de Veto.

**Tipo:** Historia de usuario (trabajo Backend).

**Épica sugerida:** Pendiente de seleccionar en Taiga. El esquema archivado relaciona el dominio con E13/E17 (comunicación/administración), pero no determina la épica vigente.

**Etiquetas sugeridas:** `backend`, `pqrs`, `soporte` (confirmar catálogo de Taiga).

**Prioridad:** No especificada en las fuentes; asignar según priorización del producto.

**Estado de preparación:** Inicio de sesión, campos de 500 caracteres y correo al Equipo Veto definidos; falta configurar el buzón y validar la conversación de respuesta.

**Estado inicial en Taiga:** No verificable desde el repositorio; usar la columna equivalente a pendiente/backlog del tablero.

**Sprint / responsable:** Sin asignar.

**Estimación total sugerida:** `?` SP; UX/Diseño 0, Frontend `?`, Backend `?`, condicionada a la configuración del buzón.

## Tareas

**Estado de planificación:** No crear persistencia ni seguimiento de casos en la aplicación. Implementar la página/formulario, envío autenticado al buzón compartido y confirmación/error explícitos. El hilo posterior se gestiona por correo en HU-069.

**Tarea 1: Crear la página informativa y formulario autenticado de PQRS**

**Descripción:**

Crear una página en la aplicación web que explique el canal de PQRS y permita a un usuario con sesión enviar asunto y descripción al Equipo Veto. Mostrar el correo de la cuenta autenticada como remitente no editable. Cada campo tiene máximo 500 caracteres. Mostrar confirmación solo tras respuesta exitosa del endpoint; representar carga y fallo sin decir que el correo fue enviado.

**Alcance:**

Página y formulario. No incluye bandeja, historial, seguimiento ni consulta de estado.

**Componentes involucrados:**

`frontend/web/` (página/formulario), componentes de sesión y cliente API existente.

**Resultado esperado:**

Página que permite enviar una PQRS al usuario autenticado y distingue envío aceptado de error.

**Criterios de verificación:**

- Sin sesión no se puede enviar; la página orienta a iniciar sesión.
- Asunto y descripción son obligatorios y cada uno rechaza más de 500 caracteres.
- El nombre/correo visible coincide con la cuenta autenticada y no puede modificarse desde el formulario.
- Si SMTP no acepta el mensaje, se muestra un error y no una confirmación de envío.

**Dependencias:** Contrato del endpoint de la Tarea 2.

**Estimación desglosada por tarea:** `?` SP; Frontend `?`, UX/Diseño 0.

**Tarea 2: Validar el formulario y enviar el correo a Equipo Veto**

**Descripción:**

Implementar `POST /api/pqrs` con sesión obligatoria, validar asunto y descripción no vacíos de hasta 500 caracteres cada uno, tomar nombre y correo de la sesión, y enviar el mensaje al buzón compartido con `Reply-To` del usuario. No crear caso, ID ni registro de conversación. SMTP aceptado devuelve confirmación; fallo devuelve error explícito.

**Alcance:**

Validación y correo saliente de HU-068. No guardar datos PQRS en base de datos ni crear consulta de estado.

**Componentes involucrados:**

Nuevo módulo liviano propuesto `apps/api/src/modules/pqrs/` (controller/service/module, sin repository); `AuthGuard`, `RequestAutenticada`, validación Zod, `CorreoService`/SMTP y buzón compartido configurado. No requiere migración ni tabla.

**Resultado esperado:**

Endpoint que valida y envía el mensaje al buzón del Equipo Veto; no existe persistencia de casos ni identificador de seguimiento en Veto.

**Criterios de verificación:**

- La sesión determina el remitente; el body no puede sustituir nombre/correo.
- Asunto o descripción vacíos o superiores a 500 caracteres producen `400`.
- La confirmación solo se devuelve tras aceptación SMTP; error SMTP no se presenta como envío completado.
- Los datos del mensaje no se persisten en una tabla PQRS ni se escriben en logs de contenido.

**Dependencias:** Configuración del buzón compartido. La Tarea 1 consume este endpoint.

**Estimación desglosada por tarea:** `?` SP; Backend `?`.

**Tarea 3: Verificar el envío inicial y el manejo de errores**

**Descripción:**

Agregar pruebas unitarias/integración del endpoint y página: sesión requerida, límite y validación de campos, remitente de sesión, destinatario grupal, `Reply-To`, SMTP aceptado y SMTP fallido. Confirmar que no se crea persistencia de casos ni se presenta éxito ante un fallo.

**Alcance:**

Solo pruebas del envío inicial y UX de errores. La gestión de respuestas posteriores se cubre como flujo de correo en HU-069.

**Componentes involucrados:**

`apps/api/test/`, pruebas Frontend existentes, módulo PQRS, `CorreoService`, configuración SMTP y cliente web.

**Resultado esperado:**

Evidencia de que el formulario envía solo con sesión y comunica correctamente el resultado del envío.

**Criterios de verificación:**

- El correo incluye remitente autenticado, asunto y descripción; su respuesta se dirige al usuario.
- SMTP fallido produce error visible; no se confirma envío ni se persiste un caso ficticio.
- El contenido no queda almacenado en el backend ni en logs de aplicación.

**Dependencias:** Tareas 1 y 2; configuración del buzón compartido.

**Estimación desglosada por tarea:** `?` SP; Frontend/Backend `?`.

## Dependencias y bloqueos

HU-069 requiere un buzón compartido operativo para responder y conservar los hilos. HU-068 no crea entidades, migraciones ni seguimiento dentro de la aplicación. La capacidad SMTP existente solo resuelve correo saliente; verificar la dirección del buzón y `Reply-To`. El epic de PQRS no está identificado de manera vigente en las fuentes disponibles.

## Estimación

Escala de referencia: `0, 0.5, 1, 2, 3, 5, 8, 13, 20, 40, 100, ?` SP. Las tareas quedan en `?` hasta configurar el buzón y refinar el flujo de envío. Sin responsables asignados.
